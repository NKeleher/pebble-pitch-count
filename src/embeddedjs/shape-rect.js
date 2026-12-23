// Pebble Time 2: the Mound on a rectangle, with a black action bar for the
// button letters and a bar for the limit. Round 2 has shape-round.js; the
// manifest gives each watch its own as "shape".
import * as game from "game";
import { arrow, C, F, render, text, width } from "ink";

const H = 228;
const BAR_W = 34; // the system ActionBarLayer's width on Pebble Time 2

// The screen is always 200 x 228: where everything goes, in pixels.
export const layout = {
	contentW: 200 - BAR_W,
	name: { x: 6, y: -3, w: 81 },
	status: { x: 89, y: 6, w: 71 }, // as wide as its longest word, "Connecting"
	count: { x: 0, y: 9, w: 166 },
	of: { x: 0, y: 104, w: 166 },
	bar: { x: 8, y: 127, w: 150, h: 8 }, // the band notches stand 3 px above it
	sentence: { x: 3, y: 139, w: 160, h: 60 },
	ruleY: 203,
	row: { x: 6, y: 204, w: 154, h: 22 },
};

// The limit as a track the count fills, a notch at each rest band.
// `sweep`: how much of the fill to draw (0 to 1, the limit's red sweep).
export function gauge(color, sweep) {
	const pr = game.pitcher, r = layout.bar;
	// Outlined: the track alone is too pale to see where it ends in the sun. The
	// fill covers its part of the outline: it's dark enough on its own.
	render.fillRectangle(C.muted, r.x, r.y, r.w, r.h);
	render.fillRectangle(C.track, r.x + 1, r.y + 1, r.w - 2, r.h - 2);
	if (!pr.limit) return;
	const fill = Math.floor((r.w * Math.min(game.headline(), pr.limit) * sweep) / pr.limit);
	if (fill > 0) render.fillRectangle(color, r.x, r.y, fill, r.h);
	if (pr.sport) return; // softball: no bands
	pr.bands.forEach((b) => {
		if (b.pitch < pr.limit) render.fillRectangle(C.ink, r.x + Math.floor((r.w * b.pitch) / pr.limit) - 1, r.y - 3, 2, r.h + 6);
	});
}

// Where button letter z (0 B, 1 S, 2 F) sits: the action bar's thirds.
export const letterAt = (z) => ({ x: layout.contentW + (BAR_W >> 1), y: (H >> 1) + Math.floor(((z - 1) * H * 25) / 100) });

// Each key: its letter, and under it what holding it does, or for S, `sNow`:
// what a press does during a prompt, in white. Key `lit` fills Relief Green
// from the bottom, `fill` of the way (1: lit). `sOnly`: B and F are inactive
// (1), or arrows through the batting order (2).
const HOLD = ["Undo", "Play", "Menu"], STEP = ["Prev", , "Next"];
export function buttons(lit, fill, sNow, sOnly) {
	render.fillRectangle(C.ink, layout.contentW, 0, BAR_W, H);
	const keyH = Math.floor((H * 25) / 100) - 6;
	const y0 = letterAt(0).y, y1 = letterAt(1).y, y2 = letterAt(2).y;
	// Subtle dividers separate the three physical button pairs.
	render.fillRectangle(C.muted, layout.contentW + 7, (y0 + y1) >> 1, BAR_W - 14, 1);
	render.fillRectangle(C.muted, layout.contentW + 7, (y1 + y2) >> 1, BAR_W - 14, 1);
	for (let z = 0; z < 3; z++) {
		const c = letterAt(z);
		if (z === lit) {
			const h = Math.round(keyH * fill);
			render.fillRectangle(C.fill, layout.contentW + 2, c.y + (keyH >> 1) - h, BAR_W - 4, h);
		}
		const step = sOnly === 2 && STEP[z];
		const dim = sOnly && z !== 1 && !step;
		const now = z === 1 ? sNow : step;
		if (step) arrow(c.x, c.y - 6, z, C.paper);
		else text("BSF"[z], F.letter, dim ? C.muted : C.paper, c.x - 12, c.y - (F.letter.height >> 1) - 8, 24, "center");
		text(now || HOLD[z], F.status, dim ? C.muted : z === lit || now ? C.paper : C.track, layout.contentW, c.y + 6, BAR_W, "center");
	}
}

export const menuInset = () => 10;

export function drawButtons(lit, fill, sNow, sOnly) {
	render.begin(layout.contentW, 0, BAR_W, H);
	buttons(lit, fill, sNow, sOnly);
	render.end();
	return true;
}
