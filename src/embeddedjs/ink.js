// What every screen draws with: the screen, Dugout Relief's colours, the
// fonts, and text placed as Pebble places it.
import Poco from "commodetto/Poco";
import parseBMF from "commodetto/parseBMF";
import parseRLE from "commodetto/parseRLE";

export const render = new Poco(screen);
const rgb = (r, g, b) => render.makeColor(r, g, b);

// Dugout Relief's tokens, nearest Pebble colours.
export const C = {
	paper: rgb(255, 255, 255),
	ink: rgb(0, 0, 0),
	fill: rgb(0, 85, 85), // Relief Green (GColorMidnightGreen)
	warn: rgb(170, 85, 0), // Warning (GColorWindsorTan)
	error: rgb(170, 0, 0), // Error Red (GColorDarkCandyAppleRed)
	muted: rgb(85, 85, 85),
	track: rgb(170, 170, 170),
};

export const TONE = { NORMAL: 0, WARN: 1, ERROR: 2 };
export const toneColor = (t) => (t === TONE.ERROR ? C.error : t === TONE.WARN ? C.warn : C.fill);

export const COUNT_PX = 100;
const count = parseBMF(new Resource(`BigShoulders-${COUNT_PX}.fnt`));
count.bitmap = parseRLE(new Resource(`BigShoulders-${COUNT_PX}-alpha.bm4`));
const big = screen.round ? 24 : 28;
export const F = {
	count,
	status: new render.Font("Gothic-Bold", 14),
	row: new render.Font("Gothic-Bold", 18),
	name: new render.Font("Gothic-Bold", 24),
	of: new render.Font("Gothic-Regular", 18),
	sentence: new render.Font("Gothic-Bold", big),
	sentenceSmall: new render.Font("Gothic-Bold", 18),
	letter: new render.Font("Gothic-Bold", big),
	menu: new render.Font("Gothic-Bold", 24),
};

export const TEXT_TOP = (lh) => Math.floor(lh / 5); // Gothic sits a little below a box's top
export const width = (s, f) => (s ? render.getTextWidth(s, f) : 0);

// Text in a box, as Pebble's graphics_draw_text places it: `top` is the box's
// top, the line is cut with "…" when it's too wide.
export function text(s, f, color, x, top, w, align) {
	if (!s) return;
	let line = s;
	if (width(line, f) > w) {
		const chars = [...s];
		while (chars.length && width(`${chars.join("")}…`, f) > w) chars.pop();
		line = `${chars.join("").trimEnd()}…`;
	}
	const lw = width(line, f);
	const lx = align === "center" ? x + ((w - lw) >> 1) : align === "right" ? x + w - lw : x;
	// Poco's y is where the capitals start; the box top is that less the cap offset.
	render.drawText(line, f, color, lx, top + (f.height - f.ascent - 2));
}

export const circle = (color, cx, cy, r) => render.drawCircle(color, cx, cy, r, 0, 360);
