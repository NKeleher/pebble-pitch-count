// Pebble Time 2: the Mound on a rectangle, with a black action bar for the
// button letters and a bar for the limit. Round 2 has shape-round.js; the
// manifest gives each watch its own as "shape".
import * as game from "game";
import { C, COUNT_PX, F, TEXT_TOP, render, text, toneColor, width } from "ink";

const BAR_W = 34; // the system ActionBarLayer's width on Pebble Time 2

export function layout(w, h) {
	const cw = w - BAR_W, pad = 6;
	const l = { w, h, contentW: cw, fSentence: F.sentence };
	const nh = F.name.height, sh = F.status.height, oh = F.of.height, rh = F.row.height;
	let lh = l.fSentence.height;

	// Top: the name, and the link at its right, as wide as its longest word.
	const stw = width("Connecting", F.status) + 4;
	let y = -TEXT_TOP(nh);
	l.name = { x: pad, y, w: cw - pad * 2 - stw - 2 };
	l.status = { x: cw - pad - stw, y: y + nh - sh - 2, w: stw };
	y += nh;

	// The count, right under the name.
	l.count = { x: 0, y: y + 2 - COUNT_PX / 5, w: cw };
	y += 2 + (COUNT_PX * 4) / 5 + 2;
	l.of = { x: 0, y: y - TEXT_TOP(oh), w: cw };
	y += oh - TEXT_TOP(oh) + 5; // the band notches stand 3 px above the bar
	l.bar = { x: pad + 2, y, w: cw - pad * 2 - 4, h: 10 };
	y += 10;

	// The sentence takes the space left above the bottom row; the row goes first.
	let rowY = h - rh - 2;
	l.showRow = rowY - y >= lh * 2;
	if (!l.showRow) rowY = h;
	if (rowY - y < lh * 2) {
		l.fSentence = F.sentenceSmall;
		lh = l.fSentence.height;
	}
	const spare = Math.max(0, rowY - y - lh * 2);
	l.sentence = { x: 2, y: y + (spare >> 1) - TEXT_TOP(lh) + 2, w: cw - 4, h: lh * 2 + 4 };
	l.row = { x: pad, y: rowY - TEXT_TOP(rh) - 1, w: cw - pad * 2, h: rh + 4 };
	return l;
}

// The limit as a track the count fills, a notch at each rest band.
// `sweep`: how much of the fill to draw (0 to 1, the limit's red sweep).
export function gauge(l, tone, sweep) {
	const pr = game.pitcher, r = l.bar;
	render.fillRectangle(C.track, r.x, r.y, r.w, r.h);
	if (!pr.limit) return;
	const fill = Math.floor((r.w * Math.min(game.headline(), pr.limit) * sweep) / pr.limit);
	if (fill > 0) render.fillRectangle(toneColor(tone), r.x, r.y, fill, r.h);
	if (pr.sport) return; // softball: no bands
	for (const b of pr.bands) {
		if (b.pitch < pr.limit) render.fillRectangle(C.ink, r.x + Math.floor((r.w * b.pitch) / pr.limit) - 1, r.y - 3, 2, r.h + 6);
	}
}

// Where button letter z (0 B, 1 S, 2 F) sits: the action bar's thirds.
export const letterAt = (l, z) => ({ x: l.contentW + (BAR_W >> 1), y: (l.h >> 1) + Math.floor(((z - 1) * l.h * 24) / 100) });

// Each key: its letter, and under it what holding it does, or for S, `sNow`:
// what a press does during a prompt, in white. Key `lit` fills Relief Green
// from the bottom, `fill` of the way (1: lit).
const HOLD = ["Undo", "Play", "Menu"];
export function buttons(l, lit, fill, sNow) {
	render.fillRectangle(C.ink, l.contentW, 0, BAR_W, render.height);
	const keyH = Math.floor((l.h * 24) / 100) - 4;
	for (let z = 0; z < 3; z++) {
		const c = letterAt(l, z);
		if (z === lit) {
			const h = Math.round(keyH * fill);
			render.fillRectangle(C.fill, l.contentW + 2, c.y + (keyH >> 1) - h, BAR_W - 4, h);
		}
		text("BSF"[z], F.letter, C.paper, c.x - 12, c.y - (F.letter.height >> 1) - 10, 24, "center");
		const now = z === 1 && sNow;
		text(now || HOLD[z], F.status, z === lit || now ? C.paper : C.track, l.contentW, c.y + 8, BAR_W, "center");
	}
}

export function drawButtons(l, lit, fill, sNow) {
	render.begin(l.contentW, 0, BAR_W, render.height);
	buttons(l, lit, fill, sNow);
	render.end();
	return true;
}

export function drawGauge(l, tone, sweep) {
	const r = l.bar;
	render.begin(r.x, r.y - 3, r.w, r.h + 6);
	gauge(l, tone, sweep);
	render.end();
	return true;
}

export const menuInset = () => 8;
export const onGlass = () => true;
