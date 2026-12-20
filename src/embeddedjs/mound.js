// ── The Mound ────────────────────────────────────────────────────────────────
// One huge number: the pitcher's count (innings in softball). Under it the
// limit, drawn as a track the count fills (an arc on round watches) with a
// notch at each rest band, and one plain sentence about what comes next.
//
// Buttons:  Up = Ball, Select = Strike, Down = Foul.
//   Long Up = Undo. Long Select = In play. Long Down = menu. Back = exit.
// Touch, never the only way: a tap level with a button's letter (B, S, F),
// anywhere across the screen, is that pitch.
//
// A port of the C app's mound.c, drawn with Poco: Piu can't draw the arc.
import Poco from "commodetto/Poco";
import parseBMF from "commodetto/parseBMF";
import parseRLE from "commodetto/parseRLE";
import * as game from "game";
import * as haptics from "haptics";
import * as link from "link";
import * as natives from "natives";

const { PITCH, EV, SPORT } = game;

const render = new Poco(screen);
const rgb = (r, g, b) => render.makeColor(r, g, b);

// Dugout Relief's tokens, nearest Pebble colours.
const C = {
	paper: rgb(255, 255, 255),
	ink: rgb(0, 0, 0),
	fill: rgb(0, 85, 85), // Relief Green (GColorMidnightGreen)
	warn: rgb(170, 85, 0), // Warning (GColorWindsorTan)
	error: rgb(170, 0, 0), // Error Red (GColorDarkCandyAppleRed)
	muted: rgb(85, 85, 85),
	track: rgb(170, 170, 170),
};
const TINT = { red: 0xff0000, orange: 0xff5500, white: 0xffffff };

const OUT_PROMPT_MS = 2500;
const STALE_GAME_S = 6 * 60 * 60; // a game left this long is probably over
const FLASH_MS = 300;
const NOTICE_MS = 2000;
// A tap counts when it is deliberate: held this long, and barely moved.
const TAP_MIN_MS = 30; // a quick tap is 50-120 ms; shorter is a brush
const TAP_MAX_MS = 800;
const TAP_SLOP = 16;
const ACTION_BAR_W = 34; // Pebble Time 2's ActionBarLayer width
const ARC_START = 210;
const ARC_SWEEP = 300;

const TONE = { NORMAL: 0, WARN: 1, ERROR: 2 };
const PROMPT = { NONE: 0, OUT: 1, INNING: 2, NEW_GAME: 3 };
const LETTER = ["B", "S", "F"];
const ZONE_LABEL = ["Ball", "Strike", "Foul"];
const ZONE_PITCH = [PITCH.BALL, PITCH.STRIKE, PITCH.FOUL];

// ── Fonts ────────────────────────────────────────────────────────────────────
function bmfFont(name, size) {
	const font = parseBMF(new Resource(`${name}-${size}.fnt`));
	font.bitmap = parseRLE(new Resource(`${name}-${size}-alpha.bm4`));
	return font;
}
const COUNT_PX = 100;
const F = {
	count: bmfFont("BigShoulders", COUNT_PX),
	status: new render.Font("Gothic-Bold", 14),
	row: new render.Font("Gothic-Bold", 18),
	name: new render.Font("Gothic-Bold", 24),
	of: new render.Font("Gothic-Regular", 18),
	sentence: new render.Font("Gothic-Bold", screen.round ? 24 : 28),
	sentenceSmall: new render.Font("Gothic-Bold", 18),
	letter: new render.Font("Gothic-Bold", screen.round ? 24 : 28),
	menu: new render.Font("Gothic-Bold", 24),
};

const lineH = (f) => f.height;
const TEXT_TOP = (lh) => Math.floor(lh / 5); // Gothic sits a little below a box's top
const width = (s, f) => (s ? render.getTextWidth(s, f) : 0);

// Text in a box, as Pebble's graphics_draw_text places it: `top` is the box's
// top, the line is cut with "…" when it's too wide.
function text(s, f, color, x, top, w, align = "left") {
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
	render.drawText(line, f, color, lx, top + (f.height - f.ascent - 2), );
}

// ── Layout, from the screen's own bounds ─────────────────────────────────────
let L = null;

function isqrt(v) {
	return v <= 0 ? 0 : Math.floor(Math.sqrt(v));
}

// Half the circle's width across a band of rows, inside radius r.
function halfChord(r, cy, top, bottom) {
	let d = Math.max(Math.abs(top - cy), Math.abs(bottom - cy));
	if (top < cy && bottom > cy) d = 0;
	return d >= r ? 0 : isqrt(r * r - d * d);
}

function layoutRect(w, h) {
	const cw = w - ACTION_BAR_W, pad = 6;
	const l = { round: false, w, h, contentW: cw, center: { x: cw >> 1, y: h >> 1 } };
	l.fSentence = F.sentence;
	const nh = lineH(F.name), sh = lineH(F.status), oh = lineH(F.of);
	const rh = lineH(F.row);
	let lh = lineH(l.fSentence);
	const capTop = COUNT_PX / 5, cap = (COUNT_PX * 4) / 5;
	const barH = 10;

	// Top: the name, and the link at its right, as wide as its longest word.
	const stw = width("Connecting", F.status) + 4;
	let y = -TEXT_TOP(nh);
	l.name = { x: pad, y, w: cw - pad * 2 - stw - 2, h: nh + 4 };
	l.status = { x: cw - pad - stw, y: y + nh - sh - 2, w: stw, h: sh + 4 };
	y += nh;

	// The count, right under the name.
	const gap = 2;
	l.count = { x: 0, y: y + gap - capTop, w: cw, h: COUNT_PX + 8 };
	y += gap + cap + 2;
	l.of = { x: 0, y: y - TEXT_TOP(oh), w: cw, h: oh + 4 };
	y += oh - TEXT_TOP(oh) + 5; // the band notches stand 3 px above the bar
	l.bar = { x: pad + 2, y, w: cw - pad * 2 - 4, h: barH };
	y += barH;

	// The sentence takes the space left above the bottom row; the row goes first.
	let sentH = lh * 2;
	let rowY = h - rh - 2;
	l.showRow = rowY - y >= sentH;
	if (!l.showRow) rowY = h;
	if (rowY - y < sentH) {
		l.fSentence = F.sentenceSmall;
		lh = lineH(l.fSentence);
		sentH = lh * 2;
	}
	const spare = Math.max(0, rowY - y - sentH);
	l.sentence = { x: 2, y: y + (spare >> 1) - TEXT_TOP(lh) + 2, w: cw - 4, h: sentH + 4 };
	l.row = { x: pad, y: rowY - TEXT_TOP(rh) - 1, w: cw - pad * 2, h: rh + 4 };
	return l;
}

function layoutRound(w, h) {
	const cx = w >> 1, cy = h >> 1;
	const l = { round: true, w, h, contentW: w, center: { x: cx, y: cy } };
	l.fSentence = F.sentence;
	l.ringInset = 6;
	l.ringThick = 14;
	const inner = (w >> 1) - l.ringInset - l.ringThick; // the arc's inside edge
	l.glyphR = inner - 14;
	// Between the button letters (60° to 120°), text stops short of them.
	const glyphTop = cy - (l.glyphR >> 1) - 12, glyphBottom = cy + (l.glyphR >> 1) + 12;
	const glyphHalf = Math.floor((l.glyphR * 87) / 100) - 5;
	const nh = lineH(F.name), sh = lineH(F.status), oh = lineH(F.of);
	const rh = lineH(F.row);
	let lh = lineH(l.fSentence);
	const capTop = COUNT_PX / 5, cap = (COUNT_PX * 4) / 5;

	// Width a row of glyphs from gy to gy+gh may use: the circle's, and short
	// of the button letters where it passes them.
	const fit = (gy, gh) => {
		let hw = halfChord(inner - 2, cy, gy, gy + gh);
		if (gy + gh > glyphTop && gy < glyphBottom && hw > glyphHalf) hw = glyphHalf;
		return hw * 2;
	};

	// Top row (count and outs): as high as the arc allows.
	const rowNeed = 80;
	let gy = l.ringInset + l.ringThick;
	while (fit(gy, (rh * 3) >> 2) < rowNeed && gy < cy) gy++;
	l.row = { x: cx - (rowNeed >> 1) - 10, y: gy - TEXT_TOP(rh), w: rowNeed + 20, h: rh + 4 };
	gy += ((rh * 3) >> 2) + 2;

	const nw = fit(gy, (nh * 3) >> 2);
	l.name = { x: cx - (nw >> 1), y: gy - TEXT_TOP(nh), w: nw, h: nh + 4 };
	gy += nh + 1;

	l.count = { x: 0, y: gy - capTop, w, h: COUNT_PX + 8 };
	gy += cap + 2;

	// Bottom: the link and inning in the arc's gap, as low as the screen allows.
	const statusNeed = 130;
	let sy = h - sh;
	while (halfChord((w >> 1) - 2, cy, sy, sy + ((sh * 3) >> 2)) * 2 < statusNeed && sy > cy) sy--;
	l.status = { x: cx - (statusNeed >> 1), y: sy - TEXT_TOP(sh), w: statusNeed, h: sh + 4 };

	const ow = fit(gy, (oh * 3) >> 2);
	l.of = { x: cx - (ow >> 1), y: gy - TEXT_TOP(oh), w: ow, h: oh + 4 };
	gy += ((oh * 3) >> 2) + 2;

	// The sentence: what's left between "of 85" and the status.
	const room = sy - 2 - gy;
	if (room < lh * 2) {
		l.fSentence = F.sentenceSmall;
		lh = lineH(l.fSentence);
	}
	const top = gy + Math.max(0, (room - lh * 2) >> 1);
	const sw = fit(top, lh * 2 - TEXT_TOP(lh));
	l.sentence = { x: cx - (sw >> 1), y: top - TEXT_TOP(lh), w: sw, h: lh * 2 + 4 };
	l.showRow = true;
	return l;
}

function relayout() {
	const u = render.unobstructed;
	const h = u?.height ?? render.height;
	L = screen.round ? layoutRound(render.width, render.height) : layoutRect(render.width, h);
}

// ── What to say ──────────────────────────────────────────────────────────────
const plural = (v, one, many) => `${v} ${v === 1 ? one : many}`;

// Dugout Relief's words: "1 rest day", "2 rest days", "no rest day".
const restWords = (days) => (days === 0 ? "no rest day" : plural(days, "rest day", "rest days"));

// Two short lines and how loud to say them. `tight`: the shorter wording, for
// a line that doesn't fit.
function sentence(tight) {
	const finish = tight ? "Finish batter" : "Finish the batter";
	const p = game.getPlay(), pr = game.getPitcher();
	if (p.batting) return { a: "We're batting", b: "Select: we field", tone: TONE.NORMAL };
	if (!link.heard()) return { a: "Open Dugout Relief", b: "for limits", tone: TONE.NORMAL };
	if (pr.sport === SPORT.SOFTBALL) {
		const left = pr.limit - p.inningsPitched;
		if (left <= 0) return { a: "At the limit", b: "Finish the inning", tone: TONE.ERROR };
		return { a: plural(left, "inning left", "innings left"), b: "", tone: left === 1 ? TONE.WARN : TONE.NORMAL };
	}
	if (p.count >= pr.limit) {
		return { a: "At the limit", b: p.batterOpen ? finish : "Change pitchers", tone: TONE.ERROR };
	}
	if (game.bandCrossedMidBatter()) {
		// Little League: the batter can be finished, and rest goes by the count
		// when they came up.
		return { a: finish, b: `Still ${restWords(game.restDays(p.batterFirst))}`, tone: TONE.WARN };
	}
	const band = game.nextBand(p.count);
	const toBand = band ? band.pitch - p.count : 0;
	const toLimit = pr.limit - p.count;
	if (band && toBand < toLimit) {
		return { a: `${toBand} to ${restWords(band.days)}`, b: "", tone: toBand <= 2 ? TONE.WARN : TONE.NORMAL };
	}
	return { a: `${toLimit} to the limit`, b: "", tone: toLimit <= 2 ? TONE.WARN : TONE.NORMAL };
}

// The link to Dugout Relief, in a word or two. Not "sync": in Dugout Relief
// that's the account feature.
function statusWords() {
	switch (link.getState()) {
		case link.STATE.OFFLINE:
			return "No signal"; // how many are waiting shows under the count
		case link.STATE.WAITING:
			return link.heard() ? "Connecting" : "Not linked";
	}
	if (link.waiting()) return "Sending";
	if (natives.quietTime()) return "Quiet Time";
	return "Up to date";
}

function ageWords(s) {
	if (s < 60) return "just now";
	if (s < 3600) return `${Math.floor(s / 60)}m ago`;
	return `${Math.floor(s / 3600)}h ago`;
}

// What hasn't reached Dugout Relief: "3 waiting, last sent 4m ago". Said when
// the link is down, or a change has been on its way for a minute. null when
// there's nothing to say.
function waitingWords() {
	if (!link.waiting()) return null;
	const sent = link.appCountAge();
	if (link.getState() !== link.STATE.OFFLINE && (!sent || sent.age < 60)) return null;
	const behind = game.getPlay().count - (sent ? sent.count : 0);
	const shorter = behind > 0 ? `${behind} waiting` : "Changes waiting"; // an undo, an inning
	if (sent && sent.age >= 60) {
		const ago = ageWords(sent.age);
		return { full: `${shorter}, last sent ${ago}`, mid: `${shorter}, ${ago}`, shorter };
	}
	return { full: shorter, mid: shorter, shorter };
}

const toneColor = (t) => (t === TONE.ERROR ? C.error : t === TONE.WARN ? C.warn : C.fill);

// ── Drawing ──────────────────────────────────────────────────────────────────
function circle(color, cx, cy, r) {
	render.drawCircle(color, cx, cy, r, 0, 360);
}

// Balls-strikes, then three out dots: filled or outlined.
function drawRow() {
	const p = game.getPlay(), r = L.row;
	const bs = `${p.balls}-${p.strikes}`;
	const dotR = 4, gap = dotR * 2 + 4, dotsW = gap * 3 - 4;
	const bsW = width(bs, F.row);
	let x;
	if (L.round) {
		x = r.x + ((r.w - (bsW + 8 + dotsW)) >> 1); // round: just the count and outs
	} else {
		x = r.x;
		text(`Inning ${p.inning}`, F.row, C.ink, r.x, r.y, r.w, "right");
	}
	text(bs, F.row, C.ink, x, r.y, bsW + 4);
	x += bsW + 8;
	const cy = r.y + (r.h >> 1) + 2;
	for (let i = 0; i < 3; i++) {
		const cx = x + dotR + i * gap;
		circle(C.ink, cx, cy, dotR);
		if (i >= p.outs) circle(C.paper, cx, cy, dotR - 1);
	}
}

function drawBar(tone) {
	const pr = game.getPitcher(), r = L.bar;
	render.fillRectangle(C.track, r.x, r.y, r.w, r.h);
	if (!pr.limit) return;
	const v = game.headline();
	const fill = v >= pr.limit ? r.w : Math.floor((r.w * v) / pr.limit);
	if (fill > 0) render.fillRectangle(toneColor(tone), r.x, r.y, fill, r.h);
	if (pr.sport !== SPORT.BASEBALL) return;
	// A notch at each rest band, standing proud of the track.
	for (const b of pr.bands) {
		if (b.pitch >= pr.limit) continue;
		const x = r.x + Math.floor((r.w * b.pitch) / pr.limit);
		render.fillRectangle(C.ink, x - 1, r.y - 3, 2, r.h + 6);
	}
}

// Degrees from 12 o'clock, clockwise, as Pebble draws arcs.
function polar(cx, cy, r, deg) {
	const a = (deg * Math.PI) / 180;
	return { x: Math.round(cx + r * Math.sin(a)), y: Math.round(cy - r * Math.cos(a)) };
}

function drawArc(tone) {
	const pr = game.getPitcher();
	const cx = L.center.x, cy = L.center.y;
	const outer = (L.w >> 1) - L.ringInset;
	render.drawCircle(C.track, cx, cy, outer, ARC_START, ARC_START + ARC_SWEEP);
	if (pr.limit) {
		const v = game.headline();
		const sweep = v >= pr.limit ? ARC_SWEEP : Math.floor((ARC_SWEEP * v) / pr.limit);
		if (sweep > 0) render.drawCircle(toneColor(tone), cx, cy, outer, ARC_START, ARC_START + sweep);
	}
	circle(C.paper, cx, cy, outer - L.ringThick); // the ring: a pie with its middle cut out
	if (!pr.limit || pr.sport !== SPORT.BASEBALL) return;
	const out = outer + 2, inn = outer - L.ringThick - 1;
	for (const b of pr.bands) {
		if (b.pitch >= pr.limit) continue;
		const a = ARC_START + (ARC_SWEEP * b.pitch) / pr.limit;
		const p0 = polar(cx, cy, out, a), p1 = polar(cx, cy, inn, a);
		render.drawLine(p0.x, p0.y, p1.x, p1.y, C.ink, 3);
	}
}

// Where button letter z (0 B, 1 S, 2 F) sits: the action bar's thirds on
// Pebble Time 2, the arc beside the buttons on Round 2.
function letterAt(z) {
	if (!L.round) return { x: L.contentW + (ACTION_BAR_W >> 1), y: (L.h >> 1) + Math.floor(((z - 1) * L.h * 24) / 100) };
	return { x: L.center.x + Math.floor((L.glyphR * 87) / 100), y: L.center.y + Math.floor(((z - 1) * L.glyphR) / 2) };
}

// The buttons' letters: a black bar on Pebble Time 2, the ring on Round 2.
function drawButtons() {
	const lh = lineH(F.letter);
	if (!L.round) render.fillRectangle(C.ink, L.contentW, 0, ACTION_BAR_W, render.height);
	for (let z = 0; z < 3; z++) {
		const c = letterAt(z);
		text(LETTER[z], F.letter, L.round ? C.muted : C.paper, c.x - 12, c.y - (lh >> 1) - (L.round ? 5 : 4), 24, "center");
	}
}

function drawCount(num, color) {
	const r = L.count;
	const w = width(num, F.count);
	render.drawText(num, F.count, color, r.x + ((r.w - w) >> 1), r.y);
}

// The tapped band says what it counted, beside its letter, for a moment.
function drawFlash() {
	if (flashZone < 0) return;
	const l = letterAt(flashZone);
	const right = L.round ? l.x - 12 : L.contentW - 4;
	const r = { x: right - 64, y: l.y - 13, w: 64, h: 26 };
	render.drawRoundRect(r.x, r.y, r.w, r.h, C.ink, 6);
	text(ZONE_LABEL[flashZone], F.row, C.paper, r.x, r.y, r.w, "center");
}

function drawNotice() {
	if (!notice || prompt !== PROMPT.NONE) return;
	const s = L.sentence, h = 30;
	const y = s.y + ((s.h - h) >> 1);
	render.drawRoundRect(s.x, y, s.w, h, C.ink, 6);
	text(notice, F.sentenceSmall, C.paper, s.x, y + 1, s.w, "center");
}

function drawPrompt() {
	if (prompt === PROMPT.NONE) return;
	const a = prompt === PROMPT.OUT ? "Out on the play?" : prompt === PROMPT.INNING ? "Three outs" : "New game?";
	const b = prompt === PROMPT.OUT ? "Select: out" : prompt === PROMPT.INNING ? "Select: we bat" : "Select: new game";
	let r = { ...L.sentence };
	if (L.round) {
		// The box also covers "of 85", which would peek out above it.
		const top = L.of.y + 2;
		r = { x: r.x - 6, y: top, w: r.w + 12, h: r.y + r.h - top };
	}
	render.drawRoundRect(r.x, r.y, r.w, r.h, C.ink, 6);
	const lh = r.h >> 1;
	const af = width(a, L.fSentence) > r.w - 4 ? F.sentenceSmall : L.fSentence;
	text(a, af, C.paper, r.x, r.y - 3, r.w, "center");
	text(b, F.status, C.paper, r.x, r.y + lh + 4, r.w, "center");
}

function drawMound() {
	const pr = game.getPitcher(), p = game.getPlay();
	let s = sentence(false);
	render.begin();
	render.fillRectangle(C.paper, 0, 0, render.width, render.height);

	if (L.round) drawArc(s.tone);
	else drawBar(s.tone);
	drawButtons();

	// Name, and the link in words.
	const name = pr.name || (pr.number ? "New pitcher" : "Pitcher");
	const words = statusWords();
	let status = L.round ? `Inn ${p.inning} · ${words}` : words;
	const nameR = { ...L.name };
	let statusR = { ...L.status };
	if (!L.round) {
		const sw = width(status, F.status) + 2;
		const right = statusR.x + statusR.w;
		statusR = { ...statusR, x: right - sw, w: sw };
		nameR.w = statusR.x - nameR.x - 4;
		// All well and no room: the name wins. Trouble always shows.
		if (link.getState() === link.STATE.OK && !link.waiting() && width(name, F.row) > nameR.w) {
			status = "";
			nameR.w = L.status.x + L.status.w - nameR.x;
		}
	}
	// A name that won't fit beside the status steps down a size before it's cut.
	let nf = F.name;
	if (width(name, nf) > nameR.w) {
		nf = F.row;
		nameR.y += 3;
	}
	text(name, nf, C.ink, nameR.x, nameR.y, nameR.w, L.round ? "center" : "left");
	text(status, F.status, C.ink, statusR.x, statusR.y, statusR.w, L.round ? "center" : "right");

	drawCount(String(game.headline()), s.tone === TONE.ERROR ? C.error : p.batting ? C.muted : C.ink);

	// "of 85", and what Dugout Relief has when it's behind.
	{
		let of = "";
		if (link.heard()) of = pr.sport === SPORT.SOFTBALL ? `of ${pr.limit} innings` : `of ${pr.limit}`;
		const r = L.of;
		let color = C.ink, line = of;
		const ww = waitingWords();
		if (ww) {
			// How old it is matters more than "of 85", which the bar also shows.
			const tries = [[of, ww.full], ["", ww.full], ["", ww.mid], [of, ww.shorter], ["", ww.shorter]];
			for (const [o, t] of tries) {
				line = o ? `${o} · ${t}` : t;
				if (width(line, F.of) <= r.w) break;
			}
			if (link.getState() === link.STATE.OFFLINE) color = C.warn;
		}
		text(line, F.of, color, r.x, r.y, r.w, "center");
	}

	// The sentence: what comes next, in Warning or Error when it matters.
	const sc = s.tone === TONE.NORMAL ? C.ink : toneColor(s.tone);
	const sr = L.sentence, lh = sr.h >> 1;
	let sf = L.fSentence;
	const tooWide = (f) => width(s.a, f) > sr.w || width(s.b, f) > sr.w;
	if (tooWide(sf)) sf = F.sentenceSmall;
	if (tooWide(sf)) s = sentence(true); // still too wide: the shorter wording...
	let a = s.a, b = s.b;
	while (width(a, sf) > sr.w && a.includes(" ")) {
		// ...then carry words down a line.
		const sp = a.lastIndexOf(" ");
		const moved = `${a.slice(sp + 1)}${b ? " " : ""}${b}`;
		if (width(moved, sf) > sr.w) break;
		b = moved;
		a = a.slice(0, sp);
	}
	if (b) {
		text(a, sf, sc, sr.x, sr.y, sr.w, "center");
		text(b, sf, sc, sr.x, sr.y + lh - 2, sr.w, "center");
	} else {
		text(a, sf, sc, sr.x, sr.y + (lh >> 1) - 2, sr.w, "center");
	}

	if (L.showRow) drawRow();
	drawFlash();
	drawNotice();
	drawPrompt();
	render.end();
}

// ── The menu: a list on Relief Green, Up and Down to move, Select to choose ──
let menu = null; // { items: [{label, run}], at }

function menuItems() {
	const items = [];
	if (game.getPlay().batting) {
		items.push({ label: "Take the field", run: takeField });
	} else {
		items.push({ label: "We're batting", run: endFielding });
		items.push({ label: "Hit by pitch", run: () => pitch(PITCH.HIT_BY_PITCH) });
		items.push({ label: "Out, no pitch", run: outNoPitch });
	}
	items.push({ label: "Take off 1 pitch", run: takeOffOne });
	items.push({ label: "New pitcher", run: newPitcher });
	items.push({ label: "New game", run: () => showPrompt(PROMPT.NEW_GAME) });
	return items;
}

function drawMenu() {
	const rowH = 36, n = menu.items.length;
	const W = render.width, H = render.height;
	// The chosen row stays in the middle; the rest scroll past it.
	const midY = (H - rowH) >> 1;
	render.begin();
	render.fillRectangle(C.fill, 0, 0, W, H);
	for (let i = 0; i < n; i++) {
		const y = midY + (i - menu.at) * rowH;
		if (y + rowH < 0 || y > H) continue;
		const inset = screen.round ? Math.max(12, (W >> 1) - halfChord(W >> 1, H >> 1, y, y + rowH) + 10) : 8;
		if (i === menu.at) render.drawRoundRect(inset - 4, y, W - (inset - 4) * 2, rowH, C.paper, 8);
		text(menu.items[i].label, F.menu, i === menu.at ? C.fill : C.paper, inset, y + 2, W - inset * 2, screen.round ? "center" : "left");
	}
	render.end();
}

function openMenu() {
	menu = { items: menuItems(), at: 0 };
	redraw();
}

function closeMenu() {
	menu = null;
	redraw();
}

function redraw() {
	if (menu) drawMenu();
	else drawMound();
	updateGlance();
}

// ── Prompts and notices ──────────────────────────────────────────────────────
let prompt = PROMPT.NONE;
let promptTimer = null;
let notice = "";
let noticeTimer = null;
let flashZone = -1;
let flashTimer = null;

function clearPrompt() {
	if (promptTimer) clearTimeout(promptTimer);
	promptTimer = null;
	prompt = PROMPT.NONE;
}

function showPrompt(p) {
	clearPrompt();
	prompt = p;
	if (p === PROMPT.OUT) {
		promptTimer = setTimeout(() => {
			promptTimer = null;
			if (prompt === PROMPT.OUT) prompt = PROMPT.NONE; // no answer: not an out
			redraw();
		}, OUT_PROMPT_MS);
	}
	redraw();
}

function say(msg) {
	notice = msg;
	if (noticeTimer) clearTimeout(noticeTimer);
	noticeTimer = setTimeout(() => {
		noticeTimer = null;
		notice = "";
		redraw();
	}, NOTICE_MS);
	redraw();
}

// Warnings light the screen, tinted on Pebble Time 2's colour backlight, so a
// glance in the sun reads them. Back to white once they pass.
let tinted = false;

function lightWarning(tint) {
	natives.lightColor(tint);
	tinted = true;
}

function lightCalm() {
	if (!tinted) return;
	natives.lightColor(TINT.white);
	tinted = false;
}

// ── Actions ──────────────────────────────────────────────────────────────────
function afterEvents(ev) {
	if (ev & EV.THREE_OUTS) showPrompt(PROMPT.INNING);
	else if (ev & EV.ASK_OUT) showPrompt(PROMPT.OUT);
}

function pitch(type) {
	if (game.getPlay().batting) {
		say("Not counted");
		return;
	}
	const pr = game.getPitcher();
	const before = game.headline();
	const countBefore = game.getPlay().count;
	const ev = game.pitch(type);
	const p = game.getPlay();

	let warned = false;
	if (pr.limit && pr.sport === SPORT.SOFTBALL) {
		const now = game.headline();
		if (now !== before && now >= pr.limit) {
			haptics.limit();
			lightWarning(TINT.red);
			warned = true;
		} else if (now !== before && pr.limit - now === 1) {
			haptics.nearBand();
			warned = true;
		}
	} else if (pr.limit) {
		if (countBefore < pr.limit && p.count >= pr.limit) {
			haptics.limit();
			lightWarning(TINT.red);
			warned = true;
		} else {
			warned = pr.bands.some((b) => countBefore < b.pitch && b.pitch <= p.count);
			if (warned) {
				haptics.band();
				lightWarning(TINT.orange);
			} else {
				const band = game.nextBand(p.count);
				const next = band && band.pitch < pr.limit ? band.pitch : pr.limit;
				if (next - p.count === 2) {
					haptics.nearBand();
					warned = true;
				}
			}
		}
	}
	if (!warned) {
		haptics.tick(type);
		if (!pr.limit || p.count < pr.limit) lightCalm();
	}
	afterEvents(ev);
	link.changed();
	redraw();
}

function undo() {
	if (!game.undo()) {
		say("Nothing to undo");
		return;
	}
	clearPrompt();
	haptics.undo();
	link.changed();
	redraw();
}

function takeOffOne() {
	if (!game.minusOne()) {
		say("Count is 0");
		return;
	}
	clearPrompt();
	haptics.undo();
	link.changed();
	redraw();
}

function endFielding() {
	clearPrompt();
	game.endFielding();
	link.changed();
	redraw();
}

function takeField() {
	clearPrompt();
	game.takeField();
	link.changed();
	redraw();
}

function newGame() {
	clearPrompt();
	game.newGame();
	lightCalm();
	link.changed();
	redraw();
}

function newPitcher() {
	clearPrompt();
	game.newPitcher();
	lightCalm();
	link.changed();
	redraw();
}

function outNoPitch() {
	if (game.getPlay().batting) {
		say("Not counted");
		return;
	}
	const ev = game.out();
	haptics.tick(PITCH.FOUL);
	afterEvents(ev);
	link.changed();
	redraw();
}

// ── Buttons ──────────────────────────────────────────────────────────────────
// Three outs and New game? wait for an answer: only Select and Back (not yet).
const blockedByPrompt = () => prompt === PROMPT.INNING || prompt === PROMPT.NEW_GAME;

function exitApp() {
	updateGlance();
	natives.lightColor(TINT.white);
	watch.light(false);
	watch.exit();
}

function menuButton(type) {
	if (type === "up") menu.at = Math.max(0, menu.at - 1);
	else if (type === "down") menu.at = Math.min(menu.items.length - 1, menu.at + 1);
	else if (type === "select") {
		const item = menu.items[menu.at];
		menu = null;
		item.run();
	} else if (type === "back") menu = null;
	redraw();
}

function click(type) {
	haptics.acknowledge();
	if (menu) return menuButton(type);
	switch (type) {
		case "up":
			if (blockedByPrompt()) return;
			clearPrompt();
			return pitch(PITCH.BALL);
		case "select":
			if (prompt === PROMPT.OUT) {
				clearPrompt();
				return outNoPitch();
			}
			if (prompt === PROMPT.INNING) return endFielding();
			if (prompt === PROMPT.NEW_GAME) return newGame();
			if (game.getPlay().batting) return takeField();
			return pitch(PITCH.STRIKE);
		case "down":
			if (blockedByPrompt()) return;
			clearPrompt();
			return pitch(PITCH.FOUL);
		case "back":
			if (prompt !== PROMPT.NONE) {
				// "not yet"
				clearPrompt();
				return redraw();
			}
			return exitApp(); // everything is saved as it happens
	}
}

function longPress(type) {
	haptics.acknowledge();
	if (menu) return;
	if (type === "up") return undo();
	if (type === "select") {
		if (blockedByPrompt()) return;
		clearPrompt();
		return pitch(PITCH.IN_PLAY);
	}
	if (type === "down") return openMenu();
}

// ── Touch ────────────────────────────────────────────────────────────────────
const touchOn = () => link.tapToCount() && natives.touchEnabled();

// The band a point is in (0 Ball, 1 Strike, 2 Foul): the full width, split
// halfway between the letters, so a tap on or beside a letter is that pitch.
function zoneAt(p) {
	const ab = (letterAt(0).y + letterAt(1).y) >> 1, bc = (letterAt(1).y + letterAt(2).y) >> 1;
	if (L.round) {
		const dx = p.x - L.center.x, dy = p.y - L.center.y, r = (L.w >> 1) - 2;
		if (dx * dx + dy * dy > r * r) return -1; // off the glass's edge
	}
	return p.y < ab ? 0 : p.y < bc ? 1 : 2;
}

function tapped(at) {
	const z = zoneAt(at);
	if (z < 0) return;
	haptics.acknowledge();
	if (blockedByPrompt() || game.getPlay().batting) return;
	clearPrompt();
	flashZone = z;
	if (flashTimer) clearTimeout(flashTimer);
	flashTimer = setTimeout(() => {
		flashTimer = null;
		flashZone = -1;
		redraw();
	}, FLASH_MS);
	pitch(ZONE_PITCH[z]);
}

function startTouch() {
	if (!device.sensor?.Touch) return;
	let start = null, startMs = 0, moved = false;
	new device.sensor.Touch({
		onSample() {
			const points = this.sample();
			if (!points) return;
			const p = points[0];
			if (p) {
				// Not under the menu, and not in a pocket during our at-bats.
				if (!start) {
					if (menu || !touchOn() || game.getPlay().batting) return;
					start = { x: p.x, y: p.y };
					startMs = Date.now();
					moved = false;
				} else if (Math.abs(p.x - start.x) > TAP_SLOP || Math.abs(p.y - start.y) > TAP_SLOP) {
					moved = true; // a drag or a brush, not a tap
				}
				return;
			}
			if (!start) return; // the finger lifted
			const s = start, held = Date.now() - startMs;
			start = null;
			if (moved || held < TAP_MIN_MS || held > TAP_MAX_MS || menu) return;
			tapped(s);
		},
	});
}

// ── Glance ───────────────────────────────────────────────────────────────────
// The launcher's line under the app's name: the count without opening it.
function updateGlance() {
	const p = game.getPlay(), pr = game.getPitcher();
	const who = pr.name || "Pitcher";
	let line;
	if (!game.inProgress()) line = "No game under way";
	else if (pr.sport === SPORT.SOFTBALL && pr.limit) line = `${who}: ${game.headline()} of ${pr.limit} innings`;
	else if (pr.limit) line = `${who}: ${p.count} of ${pr.limit}`;
	else line = plural(p.count, "pitch", "pitches");
	natives.glance(line);
}

// ── Start ────────────────────────────────────────────────────────────────────
/** What Dugout Relief changed: say so, once. */
export function refresh() {
	switch (link.takeNews()) {
		case link.NEWS.COUNT:
			haptics.acknowledge();
			haptics.tick(PITCH.IN_PLAY);
			say("Count from Dugout");
			return;
		case link.NEWS.PITCHER:
			clearPrompt();
			haptics.acknowledge();
			haptics.tick(PITCH.IN_PLAY);
			lightCalm();
			say("New pitcher");
			return;
	}
	redraw();
}

export function start() {
	relayout();
	// The light stays on for the whole game: a coach glances between pitches,
	// and a dark screen means a press or tap just to read it.
	watch.light(true);
	if (game.inProgress() && game.idleSeconds() > STALE_GAME_S) prompt = PROMPT.NEW_GAME;
	startTouch();
	watch.addEventListener("resize", () => {
		relayout();
		redraw();
	});
	watch.addEventListener("minutechange", redraw); // "4m ago" moves on; fires once now, the first draw
}

export { click, longPress };
