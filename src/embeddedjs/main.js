// Alloy spike: the questions phase 0 has to answer, one screen.
//  1. Big Shoulders at 100 px, anti-aliased, in any colour (BMF alpha font).
//  2. The gauge: a bar on emery, a 300° ring on gabbro (drawCircle pies).
//  3. Buttons: short = ball/strike/foul, long Select = in play.
//  4. Touch: raw samples turned into taps in three bands.
//  5. Vibes patterns.
//  6. FFI: backlight colour, Quiet Time, the launcher glance.
//  7. Cost: draw time per pitch, memory (instrumentation flag in mdbl.c).
import Poco from "commodetto/Poco";
import parseBMF from "commodetto/parseBMF";
import parseRLE from "commodetto/parseRLE";
import Button from "pebble/button";
import Vibes from "pebble/vibes";

const render = new Poco(screen);
const W = render.width, H = render.height, ROUND = screen.round;

function bmfFont(name, size) {
	const font = parseBMF(new Resource(`${name}-${size}.fnt`));
	font.bitmap = parseRLE(new Resource(`${name}-${size}-alpha.bm4`));
	return font;
}
const countFont = bmfFont("BigShoulders", 100);
const small = new render.Font("Gothic-Bold", 18);

const paper = render.makeColor(255, 255, 255);
const ink = render.makeColor(0, 0, 0);
const track = render.makeColor(170, 170, 170);
const green = render.makeColor(0, 85, 85);      // GColorMidnightGreen
const red = render.makeColor(170, 0, 0);
const LIMIT = 10, BAR_W = ROUND ? 0 : W - 40;

let count = 0, last = "ready", drawMs = 0;

function draw() {
	const t0 = Date.now();
	render.begin();
	render.fillRectangle(paper, 0, 0, W, H);
	const fill = count >= LIMIT ? red : green;
	if (ROUND) {
		// 300° ring with its gap at the bottom: from 210° to 150° (+360).
		const cx = W >> 1, cy = H >> 1, r = (W >> 1) - 6, t = 14;
		const from = 210, sweep = 300, used = Math.min(sweep, Math.round(sweep * count / LIMIT));
		render.drawCircle(track, cx, cy, r, from, from + sweep);
		if (used > 0) render.drawCircle(fill, cx, cy, r, from, from + used);
		render.drawCircle(paper, cx, cy, r - t, 0, 360);
	} else {
		const y = 150, x = 20;
		render.fillRectangle(track, x, y, BAR_W, 10);
		render.fillRectangle(fill, x, y, Math.min(BAR_W, Math.round(BAR_W * count / LIMIT)), 10);
	}
	const num = String(count);
	const nw = render.getTextWidth(num, countFont);
	render.drawText(num, countFont, count >= LIMIT ? red : ink, (W - nw) >> 1, ROUND ? 60 : 30);
	const lw = render.getTextWidth(last, small);
	render.drawText(last, small, ink, (W - lw) >> 1, ROUND ? 190 : 175);
	const info = `${drawMs} ms  QT ${safe(() => Natives.quiet_time(), "?")}`;
	render.drawText(info, small, ink, (W - render.getTextWidth(info, small)) >> 1, ROUND ? 30 : 4);
	render.end();
	drawMs = Date.now() - t0;
}

function safe(fn, fallback) {
	try { return fn(); } catch (e) { trace(`ffi error ${e}\n`); return fallback; }
}

function pitch(kind) {
	count++;
	last = kind;
	if (count === LIMIT) {
		Vibes.pattern([500, 200, 500, 200, 500]);
		safe(() => Natives.light_color(0xFF0000));
		watch.light(true);
	} else {
		Vibes.pattern(kind === "Strike" ? [30, 60, 30] : kind === "Foul" ? [60] : kind === "In play" ? [120] : [30]);
	}
	draw();
	trace(`pitch ${kind} -> ${count}, drew in ${drawMs} ms\n`);
	const text = `Spike: ${count} of ${LIMIT}`;
	safe(() => {
		for (let i = 0; i < text.length; i++) Natives.glance_put(i, text.charCodeAt(i));
		Natives.glance_show(text.length);
	});
}

// Buttons: short presses count; a long Select is in play.
new Button({
	types: ["up", "select", "down"],
	single: true,
	long: { delay: 600 },
	onPush(down, type, recognizer) {
		if (!down) return;
		if (recognizer === "long") {
			if (type === "select") pitch("In play");
			return;
		}
		pitch(type === "up" ? "Ball" : type === "select" ? "Strike" : "Foul");
	},
});

// Touch: a sample list per change; an empty list means the finger lifted.
if (device.sensor.Touch) {
	let start = null, startMs = 0, moved = false;
	new device.sensor.Touch({
		onSample() {
			const points = this.sample();
			if (!points) return;
			const p = points[0];
			if (p) {
				if (!start) { start = { x: p.x, y: p.y }; startMs = Date.now(); moved = false; }
				else if (Math.abs(p.x - start.x) > 16 || Math.abs(p.y - start.y) > 16) moved = true;
				return;
			}
			if (start) {
				const held = Date.now() - startMs;
				const s = start;
				start = null;
				trace(`touch at ${s.x},${s.y} held ${held} ms moved ${moved}\n`);
				if (moved || held < 30 || held > 800) return;
				pitch(s.y < H / 3 ? "Ball" : s.y < (2 * H) / 3 ? "Strike" : "Foul");
			}
		},
	});
}

// The relay, straight from the watch through the phone's proxy.
async function relayCheck() {
	if (!watch.connected.pebblekit) { setTimeout(relayCheck, 1000); return; }
	try {
		const t0 = Date.now();
		const res = await fetch("http://localhost:8000/api/v1/watch-spike/spike/messages", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ dir: "w2p", body: { op: "count", seq: 1, count: 7 } }),
		});
		trace(`relay POST ${res.status} ${await res.text()} in ${Date.now() - t0} ms\n`);
		const got = await fetch("http://localhost:8000/api/v1/watch-spike/spike/messages?dir=w2p&after=0");
		trace(`relay GET ${got.status} ${(await got.text()).slice(0, 120)}\n`);
	} catch (e) {
		trace(`relay error ${e}\n`);
	}
}
relayCheck();

watch.light(true);
draw();
trace(`spike ready ${W}x${H} round=${ROUND} first draw ${drawMs} ms\n`);
