// Pebble Time 2: the Mound on a rectangle, with a black action bar for the
// button letters and a bar for the limit. Round 2 has shape-round.js; the
// manifest gives each watch its own as "shape".
import * as game from "game";
import { arrow, C, F, render, text, width } from "ink";

const BAR_W = 34; // the system ActionBarLayer's width on Pebble Time 2

export function layout(w, h) {
	const cw = w - BAR_W, pad = 6;
	const l = { w, h, contentW: cw, fSentence: F.sentence };
	const nh = F.name.height, sh = F.status.height, oh = F.of.height, rh = F.row.height;
	let lh = l.fSentence.height;

	// Top: the name, and the link at its right, as wide as its longest word.
	const stw = width("Connecting", F.status) + 4;
	let y = -((nh / 5) | 0) + 1;
	l.name = { x: pad, y, w: cw - pad * 2 - stw - 2 };
	l.status = { x: cw - pad - stw, y: y + nh - sh - 1, w: stw };
	y += nh + 2;

	// The count, cleanly separated from the header.
	l.count = { x: 0, y: y - 16, w: cw };
	y += 84;
	const ot = (oh / 5) | 0;
	l.of = { x: 0, y: y - ot, w: cw };
	y += oh - ot + 5; // the band notches stand 3 px above the bar
	l.bar = { x: pad + 2, y, w: cw - pad * 2 - 4, h: 8 };
	y += 10;

	// The sentence takes the space left above the bottom row; the row goes first.
	let rowY = h - rh - 3;
	l.showRow = rowY - y >= lh * 2;
	if (!l.showRow) rowY = h;
	if (rowY - y < lh * 2) {
		l.fSentence = F.sentenceSmall;
		lh = l.fSentence.height;
	}
	const spare = Math.max(0, rowY - 4 - y - lh * 2);
	l.sentence = { x: 3, y: y + (spare >> 1) - ((lh / 5) | 0) + 2, w: cw - 6, h: lh * 2 + 4 };
	l.row = { x: pad, y: rowY - ((rh / 5) | 0), w: cw - pad * 2, h: rh + 4 };
	l.ruleY = rowY - 4;
	return l;
}

// The limit as a track the count fills, a notch at each rest band.
// `sweep`: how much of the fill to draw (0 to 1, the limit's red sweep).
export function gauge(l, color, sweep) {
	const pr = game.pitcher, r = l.bar;
	render.fillRectangle(C.track, r.x, r.y, r.w, r.h);
	if (!pr.limit) return;
	const fill = Math.floor((r.w * Math.min(game.headline(), pr.limit) * sweep) / pr.limit);
	if (fill > 0) render.fillRectangle(color, r.x, r.y, fill, r.h);
	if (pr.sport) return; // softball: no bands
	pr.bands.forEach((b) => {
		if (b.pitch < pr.limit) render.fillRectangle(C.ink, r.x + Math.floor((r.w * b.pitch) / pr.limit) - 1, r.y - 3, 2, r.h + 6);
	});
}

// Where button letter z (0 B, 1 S, 2 F) sits: the action bar's thirds.
export const letterAt = (l, z) => ({ x: l.contentW + (BAR_W >> 1), y: (l.h >> 1) + Math.floor(((z - 1) * l.h * 25) / 100) });

// Each key: its letter, and under it what holding it does, or for S, `sNow`:
// what a press does during a prompt, in white. Key `lit` fills Relief Green
// from the bottom, `fill` of the way (1: lit). `sOnly`: B and F are inactive
// (1), or arrows through the batting order (2).
const HOLD = ["Undo", "Play", "Menu"], STEP = ["Prev", , "Next"];
export function buttons(l, lit, fill, sNow, sOnly) {
	render.fillRectangle(C.ink, l.contentW, 0, BAR_W, render.height);
	const keyH = Math.floor((l.h * 25) / 100) - 6;
	const y0 = letterAt(l, 0).y, y1 = letterAt(l, 1).y, y2 = letterAt(l, 2).y;
	// Subtle dividers separate the three physical button pairs.
	render.fillRectangle(C.muted, l.contentW + 7, (y0 + y1) >> 1, BAR_W - 14, 1);
	render.fillRectangle(C.muted, l.contentW + 7, (y1 + y2) >> 1, BAR_W - 14, 1);
	for (let z = 0; z < 3; z++) {
		const c = letterAt(l, z);
		if (z === lit) {
			const h = Math.round(keyH * fill);
			render.fillRectangle(C.fill, l.contentW + 2, c.y + (keyH >> 1) - h, BAR_W - 4, h);
		}
		const step = sOnly === 2 && STEP[z];
		const dim = sOnly && z !== 1 && !step;
		const now = z === 1 ? sNow : step;
		if (step) arrow(c.x, c.y - 6, z, C.paper);
		else text("BSF"[z], F.letter, dim ? C.muted : C.paper, c.x - 12, c.y - (F.letter.height >> 1) - 8, 24, "center");
		text(now || HOLD[z], F.status, dim ? C.muted : z === lit || now ? C.paper : C.track, l.contentW, c.y + 6, BAR_W, "center");
	}
}

export function drawButtons(l, lit, fill, sNow, sOnly) {
	render.begin(l.contentW, 0, BAR_W, render.height);
	buttons(l, lit, fill, sNow, sOnly);
	render.end();
	return true;
}
