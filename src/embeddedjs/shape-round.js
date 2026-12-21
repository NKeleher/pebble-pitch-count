// Round 2: the Mound inside a ring, the limit drawn as an arc and the button
// letters on its right. Pebble Time 2 has shape-rect.js; the manifest gives
// each watch its own as "shape".
import * as game from "game";
import { C, COUNT_PX, F, TEXT_TOP, circle, render, text, toneColor } from "ink";

const INSET = 6, THICK = 14; // the ring
const ARC_START = 210, ARC_SWEEP = 300; // degrees from 12 o'clock, clockwise

// Half the circle's width across a band of rows, inside radius r.
function halfChord(r, cy, top, bottom) {
	const d = top < cy && bottom > cy ? 0 : Math.max(Math.abs(top - cy), Math.abs(bottom - cy));
	return d >= r ? 0 : Math.floor(Math.sqrt(r * r - d * d));
}

// The circle is the whole screen, whatever Quick View leaves.
export function layout(w) {
	const h = w, cx = w >> 1, cy = h >> 1;
	const l = { round: true, w, h, contentW: w, fSentence: F.sentence };
	const inner = cx - INSET - THICK; // the arc's inside edge
	l.glyphR = inner - 14;
	// Between the button letters (60° to 120°), text stops short of them.
	const glyphTop = cy - (l.glyphR >> 1) - 12, glyphBottom = cy + (l.glyphR >> 1) + 12;
	const glyphHalf = Math.floor((l.glyphR * 87) / 100) - 5;
	const nh = F.name.height, sh = F.status.height, oh = F.of.height, rh = F.row.height;
	let lh = l.fSentence.height;

	// Width a row of glyphs from gy to gy+gh may use: the circle's, and short
	// of the button letters where it passes them.
	const fit = (gy, gh) => {
		let hw = halfChord(inner - 2, cy, gy, gy + gh);
		if (gy + gh > glyphTop && gy < glyphBottom && hw > glyphHalf) hw = glyphHalf;
		return hw * 2;
	};
	const centred = (gy, gh, top) => {
		const fw = fit(gy, gh);
		return { x: cx - (fw >> 1), y: top, w: fw };
	};

	// Top row (count and outs): as high as the arc allows.
	let gy = INSET + THICK;
	while (fit(gy, (rh * 3) >> 2) < 80 && gy < cy) gy++;
	l.row = { x: cx - 50, y: gy - TEXT_TOP(rh), w: 100, h: rh + 4 };
	gy += ((rh * 3) >> 2) + 2;

	l.name = centred(gy, (nh * 3) >> 2, gy - TEXT_TOP(nh));
	gy += nh + 1;

	l.count = { x: 0, y: gy - COUNT_PX / 5, w };
	gy += (COUNT_PX * 4) / 5 + 2;

	// Bottom: the link and inning in the arc's gap, as low as the screen allows.
	let sy = h - sh;
	while (halfChord(cx - 2, cy, sy, sy + ((sh * 3) >> 2)) * 2 < 130 && sy > cy) sy--;
	l.status = { x: cx - 65, y: sy - TEXT_TOP(sh), w: 130 };

	l.of = centred(gy, (oh * 3) >> 2, gy - TEXT_TOP(oh));
	gy += ((oh * 3) >> 2) + 2;

	// The sentence: what's left between "of 85" and the status.
	const room = sy - 2 - gy;
	if (room < lh * 2) {
		l.fSentence = F.sentenceSmall;
		lh = l.fSentence.height;
	}
	const top = gy + Math.max(0, (room - lh * 2) >> 1);
	l.sentence = { ...centred(top, lh * 2 - TEXT_TOP(lh), top - TEXT_TOP(lh)), h: lh * 2 + 4 };
	l.showRow = true;
	return l;
}

// Cached rest-band notch endpoints so gauge() never runs trig per frame.
let notchBands = null, notchLimit = 0, notches = [];

// The limit as an arc the count fills: a pie in the track colour, the filled
// part over it, and a paper pie on top that leaves a ring. A notch at each
// rest band.
export function gauge(l, tone, sweep) {
	const pr = game.pitcher, cx = l.w >> 1, cy = l.h >> 1, outer = cx - INSET;
	render.drawCircle(C.track, cx, cy, outer, ARC_START, ARC_START + ARC_SWEEP);
	const deg = pr.limit ? Math.floor((ARC_SWEEP * Math.min(game.headline(), pr.limit) * sweep) / pr.limit) : 0;
	if (deg > 0) render.drawCircle(toneColor(tone), cx, cy, outer, ARC_START, ARC_START + deg);
	circle(C.paper, cx, cy, outer - THICK);
	if (!pr.limit || pr.sport) return;
	if (pr.bands !== notchBands || pr.limit !== notchLimit) {
		notchBands = pr.bands;
		notchLimit = pr.limit;
		notches = [];
		const o = outer + 2, i = outer - THICK - 1;
		for (const b of pr.bands) {
			if (b.pitch >= pr.limit) continue;
			const a = ((ARC_START + (ARC_SWEEP * b.pitch) / pr.limit) * Math.PI) / 180;
			const sin = Math.sin(a), cos = Math.cos(a);
			notches.push(Math.round(cx + o * sin), Math.round(cy - o * cos), Math.round(cx + i * sin), Math.round(cy - i * cos));
		}
	}
	for (let i = 0; i < notches.length; i += 4) render.drawLine(notches[i], notches[i + 1], notches[i + 2], notches[i + 3], C.ink, 3);
}

// Where button letter z (0 B, 1 S, 2 F) sits: on the ring beside its button.
export const letterAt = (l, z) => ({
	x: (l.w >> 1) + Math.floor((l.glyphR * 87) / 100),
	y: (l.h >> 1) + Math.floor(((z - 1) * l.glyphR) / 2),
});

// Key `lit` gets a Relief Green disc behind its letter, `fill` of its size.
export function buttons(l, lit, fill) {
	for (let z = 0; z < 3; z++) {
		const c = letterAt(l, z);
		const r = z === lit ? Math.round(16 * fill) : 0;
		if (r > 0) circle(C.fill, c.x, c.y, r);
		text("BSF"[z], F.letter, r >= 10 ? C.paper : C.muted, c.x - 12, c.y - (F.letter.height >> 1) - 5, 24, "center");
	}
}

export function drawButtons(l, lit, fill) {
	if (lit < 0) return false; // full redraw restores the inner arc edge behind the disc
	const c = letterAt(l, lit), r = Math.round(16 * fill);
	render.begin(c.x - 17, c.y - 17, 34, 34);
	if (r > 0) circle(C.fill, c.x, c.y, r);
	text("BSF"[lit], F.letter, r >= 10 ? C.paper : C.muted, c.x - 12, c.y - (F.letter.height >> 1) - 5, 24, "center");
	render.end();
	return true;
}

// How far a menu row stays in from the glass's edge.
export const menuInset = (y, rowH) => Math.max(12, (render.width >> 1) - halfChord(render.width >> 1, render.height >> 1, y, y + rowH) + 10);

export function onGlass(l, p) {
	const dx = p.x - (l.w >> 1), dy = p.y - (l.h >> 1), r = (l.w >> 1) - 2;
	return dx * dx + dy * dy <= r * r;
}
