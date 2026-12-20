// The watch's link to Dugout Relief: straight to the relay with fetch(), which
// the phone's pebbleproxy carries.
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

// The emulator's phone runs on the computer, so localhost reaches the dev
// server. For a watch, the laptop's address on the network the phone is on.
const RELAY = "http://localhost:8000";
const BASE_PATH = "/api/v1/watch-spike/spike";

export const STATE = Object.freeze({ WAITING: 0, OK: 1, OFFLINE: 2 });
export const NEWS = Object.freeze({ NONE: 0, COUNT: 1, PITCHER: 2 });

const RETRY_FIRST_MS = 1000;
const RETRY_MAX_MS = 30000;
const POLL_WAIT_S = 25;

let seq = 0;
let acked = 0;
let state = STATE.WAITING;
let inFlight = false;
let retryMs = RETRY_FIRST_MS;
let retryTimer = null;
let appCount = 0; // the count Dugout Relief last confirmed...
let appTime = 0; // ...and when (ms); 0 nothing yet
let news = NEWS.NONE;
let after = 0; // the relay's last message number seen
// The relay numbers both directions with one counter. A page message numbered
// before the watch's last post that got through was written before the page
// could have seen it: its total is out of date.
let lastPost = 0;
let polling = false;
let onChange = () => {};

function load() {
	try {
		const s = JSON.parse(localStorage.getItem("link") ?? "{}");
		seq = s.seq | 0;
		acked = Math.min(s.acked | 0, seq);
		appCount = s.appCount | 0;
		appTime = s.appTime || 0;
	} catch {
		seq = acked = appCount = appTime = 0;
	}
}

function save() {
	localStorage.setItem("link", JSON.stringify({ seq, acked, appCount, appTime }));
}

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
const RELAY_URL = new URL(RELAY);
const clients = {};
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
			const io = device.network[RELAY_URL.protocol === "https:" ? "https" : "http"];
			clients[lane] ??= new io.io({
				...io,
				host: RELAY_URL.hostname,
				port: Number(RELAY_URL.port) || (RELAY_URL.protocol === "https:" ? 443 : 80),
				onError: fail,
			});
			const out = body ? ArrayBuffer.fromString(JSON.stringify(body)) : null;
			const headers = new Map();
			if (out) {
				headers.set("content-type", "application/json");
				headers.set("content-length", out.byteLength);
			}
			clients[lane].request({
				method,
				path: `${RELAY_URL.pathname.replace(/\/$/, "")}${BASE_PATH}${path}`,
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

// Send the latest state if the relay doesn't have it and nothing is on its way.
async function sendLatest() {
	if (inFlight || seq <= acked) return;
	if (!watch.connected.pebblekit) {
		setState(STATE.OFFLINE);
		scheduleRetry();
		return;
	}
	const p = game.getPlay();
	const sent = { seq, count: p.count, batterFirst: p.batterFirst, pitcherNo: game.getPitcher().number };
	inFlight = true;
	try {
		const posted = await request("send", "POST", "/messages", { dir: "w2p", body: { op: "count", ...sent, sentAt: Date.now() } });
		inFlight = false;
		if (typeof posted?.seq === "number") lastPost = Math.max(lastPost, posted.seq);
		if (sent.seq > acked && sent.seq <= seq) {
			acked = sent.seq;
			confirmed(sent.count);
		}
		retryMs = RETRY_FIRST_MS;
		setState(STATE.OK);
		onChange();
		sendLatest(); // anything newer that came while this was on its way
	} catch (e) {
		inFlight = false;
		trace(`send ${sent.seq} failed: ${e}\n`);
		setState(STATE.OFFLINE);
		scheduleRetry();
	}
}

// What Dugout Relief says about the pitcher. It numbers pitchers as the watch
// does: a higher number is a change made on the phone; a lower one means it
// hasn't seen the watch's change yet, so what it says is about the pitcher
// before.
function received(b, relaySeq) {
	const mine = game.getPitcher().number;
	const theirs = typeof b.pitcherNo === "number" ? b.pitcherNo : mine;
	const total = typeof b.total === "number" ? b.total : null;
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
			typeof b.name === "string" ? b.name : null,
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
}

// Long-poll what the page says. The relay holds each request up to 25 s, so
// this costs one request a wait, not one a second.
async function poll() {
	if (polling) return;
	polling = true;
	for (;;) {
		if (!watch.connected.pebblekit) {
			setState(STATE.OFFLINE);
			await sleep(3000);
			continue;
		}
		try {
			const data = await request("poll", "GET", `/messages?dir=p2w&after=${after}&wait=${POLL_WAIT_S}`);
			setState(STATE.OK); // a poll answered: the relay is there
			if (data.latest < after) {
				after = 0; // the relay restarted: its numbers began again
				lastPost = 0;
				continue;
			}
			const msgs = data.messages ?? [];
			for (const m of msgs) {
				after = Math.max(after, m.seq);
				received(m.body ?? {}, m.seq);
			}
			if (msgs.length) onChange();
			sendLatest();
			await sleep(msgs.length ? 0 : 250); // never 0 ms on an empty answer: it would spin
		} catch (e) {
			trace(`poll failed: ${e}\n`);
			setState(STATE.OFFLINE);
			await sleep(3000);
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
export const getState = () => state;
/** Dugout Relief has told us about the pitcher. */
export const heard = () => game.getPitcher().limit > 0;
export const tapToCount = () => localStorage.getItem("tap") !== "0";

/** The count Dugout Relief last confirmed and its age in seconds, or null before the first. */
export function appCountAge() {
	return appTime ? { count: appCount, age: Math.floor((Date.now() - appTime) / 1000) } : null;
}

/** What Dugout Relief changed since the last call, once. */
export function takeNews() {
	const n = news;
	news = NEWS.NONE;
	return n;
}
