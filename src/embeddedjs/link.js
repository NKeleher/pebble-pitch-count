// The watch's link to Dugout Relief: the relay on dugoutrelief.com, which the
// phone carries. The page and the watch can't reach each other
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
// to a new pitcher; the higher number wins. A pick made here goes in every
// message until Dugout Relief has it; if both changed at once, its own stands.
//
// Our side, the inning, the batter's count, outs, who's up and the score go
// both ways too. Dugout Relief's are taken once it has all of ours; set aside, they
// aren't heard, and it says them again.
import { cancel, ring } from "clock";
import * as game from "game";
import * as haptics from "haptics";
import Message from "pebble/message";

// The emulator's scripts swap in http://localhost:8000.
const BASE = "https://dugoutrelief.com/api/v1/watch/";

export const STATE = { WAITING: 0, OK: 1, OFFLINE: 2 };
// What Dugout Relief changed, for the screen to say once.
export const NEWS = { NONE: 0, BATTER: 1, INNING: 2, SIDE: 3, COUNT: 4, EXTRA: 5, PITCHER: 6, ENDED: 7 };

const RETRY_FIRST_MS = 1000;
const RETRY_MAX_MS = 30000;
const POLL_FIRST_MS = 3000; // a poll that failed waits this long, then twice as long each time
const POLL_WAIT_S = 25;

let seq = 0;
let acked = 0;
export let state = STATE.WAITING;
let inFlight = 0; // the send on its way: its request number
let retryMs = RETRY_FIRST_MS;
let retryTimer = null;
let pollMs = POLL_FIRST_MS;
let endRest; // ends the poll's wait early
export let appCount = 0; // the count Dugout Relief last confirmed...
export let appTime = 0; // ...and when (ms); 0 nothing yet
let after = 0; // the relay's last message number seen
// The relay numbers both directions with one counter. A page message numbered
// before the watch's last post that got through was written before the page
// could have seen it: its total is out of date.
let lastPost = 0;
// The newest page message the watch acted on: what it tells the page it has
// heard. A page count set aside (the watch had its own on the way) isn't, so
// the page sends it again.
let applied = 0;
let pageInning = 0; // last inning seen from the page; unchanged echoes don't clobber local advance
let pageSoftball = -1; // last softball innings total seen from the page
let pageEnded = 0; // 1 once we've handled the page's ended flag for this game
let saidPlay = false; // told a page that sends no at-bat that we keep one
let onChange;
// Who can come in, from Dugout Relief, best first: "7/85/0/21:1,36:2;4/75/12/"
// is each one's number, limit, count so far and rest bands.
export let arms = "";
// Changes made here it hasn't confirmed: "3/7/42/2;4/-12/0/0" is the pitcher
// number, who came in ("-": the one before taken back), and the pitches and
// last inning of the one who came out.
let changes = "";
// Short names, when the team's owner agreed to send them: "12=Hank;@3=Ava" is
// by number, or by spot in the order for one with none of their own; "@0" is
// such a pitcher. "" otherwise.
let names = "";
// The game's time limits, as game.timeLeft() reads them; "" without any.
export let limits = "";
const CHANGES_MAX = 4; // the relay takes one more, for a pick taken back
let id = ""; // the relay's link, and the watch's token for it
let token = "";
export let code = ""; // shown until the page claims the link
export let live = true; // false: the page has no game under way
export let tap = localStorage.getItem("tap") !== "0";

// Saved as a list: a name for each would cost the watch's memory. Until 1.4.0
// it was an object with these in the same order, so both read the same way.
// Only ever add to the end.
function load() {
	try {
		const s = Object.values(JSON.parse(localStorage.getItem("link") ?? "[]"));
		seq = s[0] | 0;
		acked = Math.min(s[1] | 0, seq);
		appCount = s[2] | 0;
		appTime = s[3] || 0;
		id = s[4] || "";
		token = s[5] || "";
		code = s[6] || ""; // an unclaimed link stays unclaimed after a restart
		// Where the watch was on the relay: from 0, an old page count would
		// count as new and undo pitches already sent.
		after = s[7] | 0;
		lastPost = s[8] | 0;
		applied = s[9] | 0;
		pageInning = s[10] | 0;
		pageSoftball = s[11] ?? -1;
		pageEnded = s[12] | 0;
		arms = s[13] || "";
		changes = s[14] || "";
		names = s[15] || "";
		limits = s[16] || "";
	} catch {}
}

function save() {
	try {
		localStorage.setItem("link", JSON.stringify([seq, acked, appCount, appTime, id, token, code, after, lastPost, applied, pageInning, pageSoftball, pageEnded, arms, changes, names, limits]));
	} catch {}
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
	retryTimer = ring(retryMs, () => {
		retryTimer = null;
		sendLatest();
	});
	retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
}

// Each request goes to the phone as one message and comes back as one: the
// phone's part (src/pkjs/index.js) makes the call. Not pebbleproxy's HTTP
// client: on a Pebble Time 2 its requests stall after their first message.
// The phone may send one message at a time, so requests wait their turn here.
const replies = new Map(); // request number -> its reply's handler
const outbox = [];
let canWrite = false;
let lastReq = 0;
// Small buffers: unsized, each takes 8 KB of the app's memory. The phone
// keeps a reply under 2 KB (src/pkjs/index.js).
const phone = new Message({
	keys: ["req", "res"],
	input: 2048,
	output: 1024,
	onReadable() {
		let r;
		try {
			r = JSON.parse(this.read().get("res"));
		} catch {
			return;
		}
		replies.get(r.n)?.(r); // n 0: the phone's "ready", nothing to answer
	},
	onWritable() {
		canWrite = true;
		flush();
	},
	onSuspend() {
		canWrite = false;
	},
});
function flush() {
	while (outbox.length && !replies.has(outbox[0].n)) outbox.shift(); // drop timed-out requests
	if (!canWrite || !outbox.length) return;
	canWrite = false;
	const next = outbox.shift();
	try {
		phone.write(new Map([["req", next.j]]));
	} catch {
		outbox.unshift(next); // the link refused it: try again soon
		ring(500, () => {
			if (!watch.connected.pebblekit) return;
			canWrite = true;
			flush();
		});
	}
}

// A send gives up soon, so a relay that's gone shows as No signal; a poll
// waits out the relay's hold.
function request(method, path, body) {
	return new Promise((resolve, reject) => {
		const n = ++lastReq;
		const timer = ring(method === "GET" ? (POLL_WAIT_S + 10) * 1000 : 10000, () => {
			replies.delete(n);
			reject(new Error("timeout"));
		});
		replies.set(n, (r) => {
			cancel(timer);
			replies.delete(n);
			if (!(r.s >= 200 && r.s <= 299)) return reject(new Error(`http ${r.s}`));
			try {
				resolve(r.b ? JSON.parse(r.b) : {});
			} catch (e) {
				reject(e);
			}
		});
		outbox.push({
			n,
			j: JSON.stringify({
				n,
				m: method,
				u: BASE + path,
				t: token,
				b: body ? JSON.stringify(body) : "",
			}),
		});
		flush();
	});
}

// The page forgot the watch (or the relay did, after months unused): start
// over with a new code.
const gone = (e) => e.message === "http 401" || e.message === "http 404";
function unlink() {
	discard();
	id = token = code = "";
	inFlight = 0;
	saidPlay = false;
	game.setOrder("");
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
	const to = id;
	const sent = { seq, count: p.count, batterFirst: p.batterFirst, pitcherNo: game.pitcher.number, heard: applied, play: game.atBat(), inning: game.inning(), score: game.score(), ...(changes && { changes }) };
	const send = request("POST", `links/${id}/messages`, { op: "count", ...sent });
	inFlight = lastReq;
	try {
		const posted = await send;
		if (id !== to) return; // unlinked since: this was the old link's
		inFlight = 0;
		lastPost = Math.max(lastPost, posted.seq | 0);
		if (sent.seq > acked && sent.seq <= seq) {
			acked = sent.seq;
			confirmed(sent.count);
		}
		retryMs = RETRY_FIRST_MS;
		rouse();
		state = STATE.OK;
		onChange();
		sendLatest(); // anything newer that came while this was on its way
	} catch (e) {
		if (id !== to) return;
		inFlight = 0;
		if (sent.seq <= acked) return sendLatest(); // discarded: only what came since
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
	names = (live && b.names) || "";
	const mine = game.pitcher.number;
	const theirs = typeof b.pitcherNo === "number" ? b.pitcherNo : mine;
	// From before a new game here, the last one's limits: the next message has this one's.
	if (!live || theirs >= mine) limits = live && (b.noNew || b.stop) ? [b.noNew, b.stop, b.warnAt].join() : "";
	const softball = b.sport === "softball";
	const total = typeof b.total === "number" ? b.total : null;
	if (theirs < mine) unnamePitcher();
	let settled = acked === seq && !inFlight && relaySeq > lastPost;
	if (live) {
		game.setOrder(b.order || "", pageEnded);
		if (pageEnded) pageEnded = pageInning = 0;
		// The same number for someone else: both changed at once, and its own stands.
		if (theirs > mine || (theirs === mine && changes && (b.uniform ? `#${b.uniform}` : "") !== game.pitcher.name)) {
			const count = total ?? 0;
			game.adoptPitcher(theirs, count, softball);
			pageSoftball = softball && total !== null ? total : -1;
			// The watch's unsent changes were about the pitcher before.
			acked = seq;
			confirmed(softball ? 0 : count);
			news = NEWS.PITCHER;
			settled = true;
		}
		// What it has by now needn't be said again.
		changes = changes.split(";").filter((c) => Number.parseInt(c, 10) > theirs).join(";");
		if (theirs >= mine) arms = b.arms || "";
	} else if (b.ended === true) {
		if (!pageEnded && game.inProgress()) news = NEWS.ENDED;
		pageEnded = 1;
	}
	if (!live) arms = "";
	if (typeof b.limit === "number" && theirs >= mine) {
		game.setPitcher(
			b.uniform ? `#${b.uniform}` : "",
			b.limit,
			b.bands,
			softball ? game.SPORT.SOFTBALL : game.SPORT.BASEBALL,
		);
	}
	let inningChanged = false;
	if (!b.play && typeof b.inning === "number" && b.inning >= 1 && theirs >= mine) {
		const inn = b.inning | 0;
		if (inn !== pageInning) {
			if (game.adoptInning(inn, b.batsFirst && pageInning ? inn - pageInning : 0)) {
				inningChanged = true;
				if (!news) news = NEWS.INNING;
			} else if (b.batsFirst && inn === 1 && !total && !game.inProgress()) game.endFielding();
			pageInning = inn;
		}
	}
	// Baseball counts follow the page once settled.
	const { count, inning } = game.play;
	if (!softball && total !== null && theirs >= mine && settled) {
		if (game.adoptCount(total) && !news) news = NEWS.COUNT;
		confirmed(total);
	}
	// The at-bat, after the count its pitches made.
	if (b.play && theirs >= mine && settled) {
		// Past its last inning, it stays where it was: extra innings start there.
		const extra = b.inning === pageInning && game.inning() > b.inning;
		const did = game.adoptPlay(b.play, b.inning, b.batsFirst, game.play.count - count);
		// The same numbers: NEWS.BATTER, INNING and SIDE.
		if (did && news < NEWS.PITCHER) news = extra ? NEWS.EXTRA : did;
		pageInning = b.inning;
		inningChanged = game.play.inning !== inning;
	}
	if (b.score && theirs >= mine && settled) game.adoptScore(b.score); // seen, not said
	// Softball innings follow the page, once we're in the inning they're for.
	if (softball && total !== null && theirs >= mine && (total !== pageSoftball || inningChanged)) {
		pageSoftball = total;
		if (game.adoptCount(total) && !news) news = NEWS.COUNT;
	}
	// It keeps sides once it hears that the watch does: said once, unasked.
	if (live && !b.play && settled && !saidPlay) {
		saidPlay = true;
		seq++;
	}
	// A count for the pitcher before a pick isn't taken here, so isn't heard.
	if (!(theirs < mine && changes) && (((softball || total === null) && !b.play) || theirs < mine || settled)) applied = Math.max(applied, relaySeq);
	if (typeof b.tapCount === "boolean" && b.tapCount !== tap) {
		tap = b.tapCount;
		try {
			localStorage.setItem("tap", tap ? "1" : "0");
		} catch {}
	}
	if (typeof b.ticks === "boolean") haptics.setTicks(b.ticks);
	return news;
}

// Long-poll what the page says. The relay holds each request up to 25 s, so
// this costs one request a wait, not one a second.
async function poll() {
	for (;;) {
		if (!watch.connected.pebblekit) {
			setState(STATE.OFFLINE);
			await rest();
			continue;
		}
		try {
			if (!id) {
				// Not linked: ask for a link and its code.
				const made = await request("POST", "links");
				if (!made.id) throw new Error("no link"); // a reply lost on the way
				({ id, token, code } = made);
				trace(`code ${code}\n`);
				after = lastPost = applied = 0;
				save();
				state = STATE.OK; // the relay answered: not "No signal" beside the code
				onChange();
			}
			const data = await request("GET", `links/${id}/messages?after=${after}&wait=${POLL_WAIT_S}`);
			if (!id) continue; // unlinked while it waited
			if (typeof data.latest !== "number") throw new Error("no reply"); // lost on the way
			setState(STATE.OK); // a poll answered: the relay is there
			pollMs = POLL_FIRST_MS;
			const shown = code;
			code = data.paired ? "" : data.code || "";
			if (code !== shown) {
				save();
				trace(`code ${code || "claimed"}\n`);
				onChange();
				sendLatest();
			}
			if (data.latest < after) {
				after = lastPost = applied = 0; // the relay restarted: its numbers began again
				continue;
			}
			const msgs = data.messages ?? [];
			if (msgs.length) {
				// Each says where the page stands now, so only the newest counts:
				// an older one could bring back a game reset here. The phone sends
				// no other, and says on it if a game ended before it.
				const { seq: n, body } = msgs[msgs.length - 1];
				after = Math.max(after, n);
				const news = received(body, n);
				save();
				onChange(news);
			}
			sendLatest();
			await sleep(msgs.length ? 0 : 250); // never 0 ms on an empty answer: it would spin
		} catch (e) {
			trace(`poll failed: ${e}\n`);
			if (gone(e)) {
				unlink();
				continue;
			}
			setState(STATE.OFFLINE);
			await (e.message === "http 429" ? sleep(60000) : rest()); // too many tries: a minute
		}
	}
}

function sleep(ms) {
	return new Promise((resolve) => ring(ms, resolve));
}

// The poll's wait with no phone or no signal: longer each time, so a game with
// neither doesn't wake the watch every 3 s. Still a timer, in case "connected"
// is missed.
function rest() {
	return new Promise((resolve) => {
		endRest = resolve; // the timer left behind then does nothing
		ring(pollMs, resolve);
		pollMs = Math.min(pollMs * 2, RETRY_MAX_MS);
	});
}

// The phone or the relay is back: poll now.
function rouse() {
	pollMs = POLL_FIRST_MS;
	endRest?.();
}

export function start(changed) {
	onChange = changed;
	load();
	watch.addEventListener("connected", () => {
		if (!watch.connected.pebblekit) return;
		retryMs = RETRY_FIRST_MS;
		rouse();
		sendLatest();
	});
	poll();
	sendLatest();
}

/** The game changed on the watch: send it. Caller redraws. */
export function changed() {
	seq++;
	save();
	sendLatest();
}

/** Dugout Relief said who can come in, and can take another change. */
export const canPick = () => !!arms && changes.split(";").length < CHANGES_MAX;

/** A change just made in game.js: `to` came in ("-12": came back) for one with
 *  `was` pitches. changed() sends it. */
export function picked(to, was, inning) {
	changes += `${changes && ";"}${game.pitcher.number}/${to}/${was}/${inning}`;
	// Their count goes on here: not offered again until Dugout Relief has it.
	arms = arms.split(";").filter((a) => !a.startsWith(`${to.replace("-", "")}/`)).join(";");
	pageSoftball = game.play.inningsPitched; // said already: not news
	unnamePitcher();
}

// "@0" was the pitcher before.
function unnamePitcher() {
	names = names.replace(/@0=[^;]*;?/, "");
}

/** The short name for number `no`, or else for that spot; "" without one. */
export function nameOf(no, spot) {
	for (let i = 0; i < 2; i++) {
		const key = i ? `@${spot}` : no;
		const at = key ? `;${names}`.indexOf(`;${key}=`) : -1;
		if (at >= 0) return names.slice(at + key.length + 1).split(";")[0];
	}
	return "";
}

/** A new game here: the last one's picks and list go with it.
 *  changed() sends it. */
export function newGame() {
	arms = changes = names = limits = "";
}

/** Changes the relay doesn't have yet. */
export const waiting = () => seq - acked;

/** Drop unsent changes without telling the relay. Caller redraws. False when
 *  one had already left for the phone: that can't be called back.
 *  rewind=true (Reset game): also zero cursors so the next poll catches up fresh.
 *  rewind=false (Game ended confirmed): keep after/pageEnded so it won't re-prompt. */
export function discard(rewind = true) {
	cancel(retryTimer);
	retryTimer = null;
	retryMs = RETRY_FIRST_MS;
	acked = seq;
	// A send still waiting for the phone is taken back too.
	const i = outbox.findIndex((r) => r.n === inFlight);
	const left = inFlight && i < 0;
	if (i >= 0) {
		outbox.splice(i, 1);
		replies.get(inFlight)?.({ s: 0 });
	}
	appCount = appTime = 0;
	arms = changes = names = limits = "";
	if (rewind) {
		after = lastPost = applied = pageInning = pageEnded = 0;
		pageSoftball = -1;
	}
	save();
	return !left;
}

/** The menu's Unlink: here at once, and on the relay when it can be reached. */
export function forget() {
	if (linked()) request("DELETE", `links/${id}`).catch(() => {});
	unlink();
}
