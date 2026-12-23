// Round 2: the Mound inside a ring, the limit drawn as an arc and the button
// letters on its right. Pebble Time 2 has shape-rect.js; the manifest gives
// each watch its own as "shape".
import * as game from "game";
import { arrow, C, F, render, text } from "ink";

const INSET = 6, THICK = 14; // the ring
const ARC_START = 210, ARC_SWEEP = 300; // degrees from 12 o'clock, clockwise

// Half the circle's width across a band of rows, inside radius r.
function halfChord(r, cy, top, bottom) {
	const d = top < cy && bottom > cy ? 0 : Math.max(Math.abs(top - cy), Math.abs(bottom - cy));
	return d >= r ? 0 : Math.floor(Math.sqrt(r * r - d * d));
}

// The screen is always 260 x 260: where everything goes, in pixels. Each row is
// as wide as the ring allows there, and stops short of the button letters.
export const layout = {
	round: true,
	contentW: 260,
	row: { x: 80, y: 27, w: 100, h: 22 },
	name: { x: 64, y: 41, w: 132 },
	count: { x: 0, y: 53, w: 260 },
	of: { x: 52, y: 152, w: 156 },
	sentence: { x: 69, y: 171, w: 122, h: 52 },
	wide: { x: 60, y: 171, w: 140, h: 52 }, // notices, and the sentence at bat, when there's no ring
	prompt: { x: 70, y: 156, w: 120, h: 65 },
	status: { x: 65, y: 228, w: 130 }, // in the arc's gap
};
const CENTER = 130, GLYPH_R = 96; // the ring's middle, and the letters' distance from it

// Cached rest-band notch endpoints so gauge() never runs trig per frame.
let notchBands = null, notchLimit = 0, notches = [];

// The limit as an arc the count fills: a pie in the track colour, the filled
// part over it, and a paper pie on top that leaves a ring. A notch at each
// rest band.
export function gauge(color, sweep) {
	const pr = game.pitcher, cx = CENTER, cy = CENTER, outer = cx - INSET;
	// A degree wider in a darker gray, under the track: it alone is too pale to
	// see where it ends in the sun.
	render.drawCircle(C.muted, cx, cy, outer, ARC_START - 1, ARC_START + ARC_SWEEP + 1);
	render.drawCircle(C.track, cx, cy, outer, ARC_START, ARC_START + ARC_SWEEP);
	const deg = pr.limit ? Math.floor((ARC_SWEEP * Math.min(game.headline(), pr.limit) * sweep) / pr.limit) : 0;
	if (deg > 0) render.drawCircle(color, cx, cy, outer, ARC_START, ARC_START + deg);
	render.drawCircle(C.paper, cx, cy, outer - THICK, 0, 360);
	if (!pr.limit || pr.sport) return;
	if (pr.bands !== notchBands || pr.limit !== notchLimit) {
		notchBands = pr.bands;
		notchLimit = pr.limit;
		notches = [];
		const o = outer + 2, i = outer - THICK - 1;
		pr.bands.forEach((b) => {
			if (b.pitch >= pr.limit) return;
			const a = ((ARC_START + (ARC_SWEEP * b.pitch) / pr.limit) * Math.PI) / 180;
			const sin = Math.sin(a), cos = Math.cos(a);
			notches.push(Math.round(cx + o * sin), Math.round(cy - o * cos), Math.round(cx + i * sin), Math.round(cy - i * cos));
		});
	}
	for (let i = 0; i < notches.length; i += 4) render.drawLine(notches[i], notches[i + 1], notches[i + 2], notches[i + 3], C.ink, 3);
}

// Where button letter z (0 B, 1 S, 2 F) sits: on the ring beside its button.
export const letterAt = (z) => ({
	x: CENTER + Math.floor((GLYPH_R * 87) / 100),
	y: CENTER + Math.floor(((z - 1) * GLYPH_R) / 2),
});

// Letter z; key `lit` gets a Relief Green disc behind its own, `fill` of its size.
function key(z, lit, fill, sNow, sOnly) {
	const c = letterAt(z), r = z === lit ? Math.round(16 * fill) : 0;
	if (r > 0) render.drawCircle(C.fill, c.x, c.y, r, 0, 360);
	if (sOnly === 2 && z !== 1) return arrow(c.x, c.y, z, r >= 10 ? C.paper : C.ink);
	const col = r >= 10 ? C.paper : z === 1 && sNow ? C.ink : sOnly === 1 ? C.track : C.muted;
	text("BSF"[z], F.letter, col, c.x - 12, c.y - (F.letter.height >> 1) - 5, 24, "center");
	// At bat, no sentence says what S does.
	if (z === 1 && sOnly === 2) text(sNow, F.status, C.ink, c.x - 18, c.y + 6, 36, "center");
}

export function buttons(lit, fill, sNow, sOnly) {
	for (let z = 0; z < 3; z++) key(z, lit, fill, sNow, sOnly);
}

export function drawButtons(lit, fill, sNow, sOnly) {
	if (lit < 0) return false; // full redraw restores the inner arc edge behind the disc
	const c = letterAt(lit);
	render.begin(c.x - 17, c.y - 17, 34, 34);
	key(lit, lit, fill, sNow, sOnly);
	render.end();
	return true;
}

// How far a menu row stays in from the glass's edge.
export const menuInset = (y, rowH) => Math.max(12, (render.width >> 1) - halfChord(render.width >> 1, render.height >> 1, y, y + rowH) + 10);

export function onGlass(p) {
	const dx = p.x - CENTER, dy = p.y - CENTER, r = CENTER - 2;
	return dx * dx + dy * dy <= r * r;
}
