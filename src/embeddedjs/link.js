// The watch's link to Dugout Relief: the relay on dugoutrelief.com, which the
// phone's pebbleproxy carries. The page and the watch can't reach each other
// on the phone, so both post there and long-poll for the other.
//
// Linking: the watch asks the relay for a link and shows its eight-digit code;
// the coach types it into Dugout Relief (Settings, Game day). Then each side
// has its own token. No account.
//
// Every change on the watch (a pitch, an undo, a new pitcher) gets the next
// number (seq). The watch sends its latest state with that number, one request
// at a time, and keeps it until the relay has it, so a dropped request or a
// closed app loses nothing: the next send carries the latest state again.
// Numbers make resends safe.
//
// The message says "pitcher number P's count is now N". Either side may move
// to a new pitcher; the higher number wins.
import * as game from "game";
import * as haptics from "haptics";

// The emulator's scripts swap in localhost:8000 over http.
const RELAY = { host: "dugoutrelief.com", secure: true };
const PATH = "api/v1/watch/"; // no leading slash: the proxy adds one

export const STATE = { WAITING: 0, OK: 1, OFFLINE: 2 };
// What Dugout Relief changed, for the screen to say once.
export const NEWS = { NONE: 0, COUNT: 1, PITCHER: 2 };

const RETRY_FIRST_MS = 1000;
const RETRY_MAX_MS = 30000;
const POLL_WAIT_S = 25;

let seq = 0;
let acked = 0;
export let state = STATE.WAITING;
let inFlight = false;
let retryMs = RETRY_FIRST_MS;
let retryTimer = null;
export let appCount = 0; // the count Dugout Relief last confirmed...
export let appTime = 0; // ...and when (ms); 0 nothing yet
let after = 0; // the relay's last message number seen
// The relay numbers both directions with one counter. A page message numbered
// before the watch's last post that got through was written before the page
// could have seen it: its total is out of date.
let lastPost = 0;
let onChange;
let id = ""; // the relay's link, and the watch's token for it
let token = "";
export let code = ""; // shown until the page claims the link
export let live = true; // false: the page has no game under way

function load() {
	try {
		const s = JSON.parse(localStorage.getItem("link") ?? "{}");
		seq = s.seq | 0;
		acked = Math.min(s.acked | 0, seq);
		appCount = s.appCount | 0;
		appTime = s.appTime || 0;
		id = s.id || "";
		token = s.token || "";
		code = s.code || ""; // an unclaimed link stays unclaimed after a restart
	} catch {
		seq = acked = appCount = appTime = 0;
	}
}

function save() {
	localStorage.setItem("link", JSON.stringify({ seq, acked, appCount, appTime, id, token, code }));
}

/** Linked to a page that claimed the code. */
export const linked = () => !!id && !code;

function confirmed(count) {
	appCount = count;
	appTime = Date.now();
	save();
}

function setState(s) {
	if (state === s) return;
	state = s;
	onChange();
}

function scheduleRetry() {
	if (retryTimer) return;
	retryTimer = setTimeout(() => {
		retryTimer = null;
		sendLatest();
	}, retryMs);
	retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
}

// The raw HTTP client, not fetch(): fetch splits the proxied header lines on
// ":" and a line without one crashes the VM where no catch can reach it.
// headersMask keeps every header but content-length away from that path.
// One client for sends and one for the long-poll, so a held poll never holds
// up a pitch.
const clients = {};
// The runtime closes its phone channel when its last client closes, and a
// new channel opened while the old one is busy throws "not writable" where
// no catch can reach. An idle client, never closed, keeps the channel open
// while the two lanes are dropped and remade.
let keeper;
// A send gives up soon, so a relay that's gone shows as No signal; a poll
// waits out the relay's hold.
const TIMEOUT_MS = { send: 10000, poll: (POLL_WAIT_S + 10) * 1000 };

function request(lane, method, path, body) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		let status = 0;
		let watchdog = setTimeout(() => fail("timeout"), TIMEOUT_MS[lane]);
		function finish(err, value) {
			if (!watchdog) return;
			clearTimeout(watchdog);
			watchdog = null;
			if (err) reject(new Error(String(err)));
			else resolve(value);
		}
		function fail(e) {
			try {
				clients[lane]?.close();
			} catch {}
			clients[lane] = null; // a stuck client is dropped; the next request makes a new one
			finish(e);
		}
		try {
			const io = RELAY.secure ? device.network.https : device.network.http;
			keeper ??= new io.io({ ...io, ...RELAY });
			clients[lane] ??= new io.io({ ...io, ...RELAY, onError: fail });
			const out = body ? ArrayBuffer.fromString(JSON.stringify(body)) : null;
			const headers = new Map();
			if (token) headers.set("authorization", `Bearer ${token}`);
			if (out) {
				headers.set("content-type", "application/json");
				headers.set("content-length", out.byteLength);
			}
			clients[lane].request({
				method,
				path: PATH + path,
				headers,
				headersMask: ["content-length"],
				onHeaders(s) {
					status = s;
				},
				onWritable() {
					// Throwing here would abort the VM: a write the link refuses
					// fails this request instead, and the next try sends it again.
					try {
						if (out) this.write(out);
					} catch (e) {
						fail(e);
					}
				},
				onReadable(count) {
					if (count) chunks.push(String.fromArrayBuffer(this.read()));
				},
				onDone() {
					// A reply the link lost on its way back (no status, no body) is
					// a failure too: the next try sends it again.
					if (!(status >= 200 && status <= 299)) return finish(`http ${status}`);
					const text = chunks.join("");
					try {
						finish(null, JSON.parse(text));
					} catch (e) {
						finish(e);
					}
				},
				onError: fail,
			});
		} catch (e) {
			fail(e);
		}
	});
}

// The page forgot the watch (or the relay did, after months unused): start
// over with a new code.
const gone = (e) => e.message === "http 401" || e.message === "http 404";
function unlink() {
	id = token = code = "";
	save();
	onChange();
}

// Send the latest state if the relay doesn't have it and nothing is on its way.
async function sendLatest() {
	if (inFlight || seq <= acked || !linked()) return;
	if (!watch.connected.pebblekit) {
		setState(STATE.OFFLINE);
		scheduleRetry();
		return;
	}
	const p = game.play;
	// heard: the page's last message read, so it can tell a count made before
	// a change on the phone (which wins) from one made after.
	const sent = { seq, count: p.count, batterFirst: p.batterFirst, pitcherNo: game.pitcher.number, heard: after };
	inFlight = true;
	try {
		const posted = await request("send", "POST", `links/${id}/messages`, { op: "count", ...sent });
		inFlight = false;
		if (typeof posted?.seq === "number") lastPost = Math.max(lastPost, posted.seq);
		if (sent.seq > acked && sent.seq <= seq) {
			acked = sent.seq;
			confirmed(sent.count);
		}
		retryMs = RETRY_FIRST_MS;
		state = STATE.OK;
		onChange();
		sendLatest(); // anything newer that came while this was on its way
	} catch (e) {
		inFlight = false;
		trace(`send ${sent.seq} failed: ${e}\n`);
		if (gone(e)) return unlink();
		setState(STATE.OFFLINE);
		scheduleRetry();
	}
}

// What Dugout Relief says about the pitcher. It numbers pitchers as the watch
// does: a higher number is a change made on the phone; a lower one means it
// hasn't seen the watch's change yet, so what it says is about the pitcher
// before. Returns what changed, for the screen to say.
function received(b, relaySeq) {
	let news = NEWS.NONE;
	live = b.live !== false;
	const mine = game.pitcher.number;
	const theirs = typeof b.pitcherNo === "number" ? b.pitcherNo : mine;
	// Softball's total is innings, which the watch counts itself.
	const total = typeof b.total === "number" && b.sport !== "softball" ? b.total : null;
	let settled = acked === seq && !inFlight && relaySeq > lastPost;
	if (theirs > mine) {
		const count = total ?? 0;
		game.adoptPitcher(theirs, count);
		// The watch's unsent changes were about the pitcher before.
		acked = seq;
		confirmed(count);
		news = NEWS.PITCHER;
		settled = true;
	}
	if (typeof b.limit === "number" && theirs >= mine) {
		game.setPitcher(
			b.uniform ? `#${b.uniform}` : "",
			b.limit,
			typeof b.bands === "string" ? b.bands : null,
			b.sport === "softball" ? game.SPORT.SOFTBALL : game.SPORT.BASEBALL,
		);
	}
	// Its count wins when the watch has nothing of its own still on the way.
	if (total !== null && theirs >= mine && settled) {
		if (game.adoptCount(total) && news === NEWS.NONE) news = NEWS.COUNT;
		confirmed(total);
	}
	if (typeof b.tapCount === "boolean") localStorage.setItem("tap", b.tapCount ? "1" : "0");
	if (typeof b.ticks === "boolean") haptics.setTicks(b.ticks);
	return news;
}

// Long-poll what the page says. The relay holds each request up to 25 s, so
// this costs one request a wait, not one a second.
async function poll() {
	for (;;) {
		if (!watch.connected.pebblekit) {
			setState(STATE.OFFLINE);
			await sleep(3000);
			continue;
		}
		try {
			if (!id) {
				// Not linked: ask for a link and its code.
				const made = await request("send", "POST", "links");
				if (!made.id) throw new Error("no link"); // a reply lost on the way
				({ id, token, code } = made);
				trace(`code ${code}\n`);
				after = lastPost = 0;
				save();
				onChange();
			}
			const data = await request("poll", "GET", `links/${id}/messages?after=${after}&wait=${POLL_WAIT_S}`);
			if (typeof data.latest !== "number") throw new Error("no reply"); // lost on the way
			setState(STATE.OK); // a poll answered: the relay is there
			const shown = code;
			code = data.paired ? "" : data.code || "";
			if (code !== shown) {
				save();
				trace(`code ${code || "claimed"}\n`);
				onChange();
				sendLatest(); // just linked: what the watch has counted
			}
			if (data.latest < after) {
				after = 0; // the relay restarted: its numbers began again
				lastPost = 0;
				continue;
			}
			const msgs = data.messages ?? [];
			let news = NEWS.NONE;
			for (const m of msgs) {
				after = Math.max(after, m.seq);
				news = Math.max(news, received(m.body ?? {}, m.seq)); // a new pitcher outranks a count
			}
			if (msgs.length) onChange(news);
			sendLatest();
			await sleep(msgs.length ? 0 : 250); // never 0 ms on an empty answer: it would spin
		} catch (e) {
			trace(`poll failed: ${e}\n`);
			if (gone(e)) {
				unlink();
				continue;
			}
			setState(STATE.OFFLINE);
			await sleep(e.message === "http 429" ? 60000 : 3000); // too many tries: a minute
		}
	}
}

function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export function start(changed) {
	onChange = changed;
	load();
	watch.addEventListener("connected", () => {
		if (watch.connected.pebblekit) sendLatest();
	});
	poll();
	sendLatest();
}

/** The game changed on the watch: send it. */
export function changed() {
	seq++;
	save();
	onChange();
	sendLatest();
}

/** Changes the relay doesn't have yet. */
export const waiting = () => seq - acked;

/** The menu's Unlink: here at once, and on the relay when it can be reached. */
export function forget() {
	if (linked()) request("send", "DELETE", `links/${id}`).catch(() => {});
	unlink();
}
