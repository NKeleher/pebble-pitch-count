// What every screen draws with: the screen, Dugout Relief's colours, the
// fonts, and text placed as Pebble places it.
import Poco from "commodetto/Poco";
import parseBMF from "commodetto/parseBMF";
import parseRLE from "commodetto/parseRLE";

export const render = new Poco(screen);

// Dugout Relief's tokens, nearest Pebble colours.
export const C = {
	paper: render.makeColor(255, 255, 255),
	ink: render.makeColor(0, 0, 0),
	fill: render.makeColor(0, 85, 85), // Relief Green (GColorMidnightGreen)
	warn: render.makeColor(170, 85, 0), // Warning (GColorWindsorTan)
	error: render.makeColor(170, 0, 0), // Error Red (GColorDarkCandyAppleRed)
	muted: render.makeColor(85, 85, 85),
	track: render.makeColor(170, 170, 170),
};

const count = parseBMF(new Resource("BigShoulders-100.fnt"));
count.bitmap = parseRLE(new Resource("BigShoulders-100-alpha.bm4"));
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

export const width = (s, f) => (s ? render.getTextWidth(s, f) : 0);

// Text in a box, as Pebble's graphics_draw_text places it: `top` is the box's
// top, the line is cut with "…" when it's too wide.
export function text(s, f, color, x, top, w, align) {
	if (!s) return;
	let line = s, lw = width(line, f);
	if (lw > w) {
		let n = s.length;
		while (n > 0) {
			line = `${s.slice(0, --n).trimEnd()}…`;
			lw = width(line, f);
			if (lw <= w) break;
		}
	}
	const lx = align === "center" ? x + ((w - lw) >> 1) : align === "right" ? x + w - lw : x;
	// Poco's y is where the capitals start; the box top is that less the cap offset.
	render.drawText(line, f, color, lx, top + (f.height - f.ascent - 2));
}
