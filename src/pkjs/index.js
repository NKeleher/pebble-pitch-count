// The phone's part: makes the watch's calls to the relay. Each request comes
// from the watch as one message ("req") and goes back as one ("res"). Not
// pebbleproxy: on a Pebble Time 2 its requests stall after their first
// message.
//
// The watch may write only once the phone has said something, and that reply
// must land after the watch's own "ready" was received, or its outbox is
// busy and the app aborts. So the phone answers the watch's "ready" a moment
// later, and says it unasked only if the watch's was missed.
const READY = 15025;

// One message to the watch at a time: more at once can fail.
const queue = [];
let sending = false;
function send(reply, failed) {
	queue.push({ reply, failed });
	if (!sending) next();
}
function next() {
	const m = queue.shift();
	if (!m) {
		sending = false;
		return;
	}
	sending = true;
	Pebble.sendAppMessage({ res: JSON.stringify(m.reply) }, next, () => {
		if (m.failed) m.failed();
		next();
	});
}

// The watch's inbox is 2 KB. A poll that fell behind can hold up to 20 of
// the page's messages; each is the whole state, so the newest is enough. A
// game that ended before it still ended, unless the next one is under way.
const ROOM = 1100;
// The whole reply, in bytes: an accented letter takes two, and each quote is
// escaped.
const REPLY_MAX = 1900;
const bytes = (s) => unescape(encodeURIComponent(s)).length;
function fit(text) {
	try {
		const d = JSON.parse(text);
		if (d.messages && d.messages.length > 1) {
			const last = d.messages[d.messages.length - 1];
			if (last.body.live === false && d.messages.some((m) => m.body.ended)) last.body.ended = true;
			d.messages = [last];
			text = JSON.stringify(d);
		}
	} catch (err) {}
	return text.length <= ROOM && bytes(JSON.stringify({ n: 1e9, s: 200, b: text })) <= REPLY_MAX ? text : ""; // never overflow the watch's 2 KB inbox
}

let said = false;
let tries = 0;
function sayReady() {
	if (said) return;
	said = true;
	send({ n: 0 }, () => {
		said = false;
		setTimeout(sayReady, 1000 * Math.min(++tries, 5));
	});
}

Pebble.addEventListener("ready", () => setTimeout(sayReady, 3000));
Pebble.addEventListener("appmessage", (e) => {
	if (e.payload[READY] !== undefined) {
		tries = 0;
		return setTimeout(sayReady, 500);
	}
	let q;
	try {
		q = JSON.parse(e.payload.req);
	} catch (err) {
		return;
	}
	const x = new XMLHttpRequest();
	x.open(q.m, q.u);
	if (q.t) x.setRequestHeader("Authorization", `Bearer ${q.t}`);
	if (q.b) x.setRequestHeader("Content-Type", "application/json");
	x.timeout = q.m === "GET" ? 33000 : 9000; // just before the watch gives up (link.js, request)
	x.onload = () => send({ n: q.n, s: x.status, b: x.status >= 200 && x.status <= 299 ? fit(x.responseText) : "" });
	x.onerror = x.ontimeout = () => send({ n: q.n, s: 0 });
	x.send(q.b || null);
});
