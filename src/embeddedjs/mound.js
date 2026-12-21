// ── The Mound ────────────────────────────────────────────────────────────────
// One huge number: the pitcher's count (innings in softball). Under it the
// limit, drawn as a track the count fills (an arc on round watches) with a
// notch at each rest band, and one plain sentence about what comes next.
//
// Buttons:  Up = Ball, Select = Strike, Down = Foul.
//   Long Up = Undo. Long Select = In play. Long Down = menu. Back = exit.
//   The bar says so under each letter, and fills the key while it's held.
// Touch, never the only way: a tap level with a button's letter (B, S, F),
// anywhere across the screen, is that pitch; a swipe across is In play.
//
// Natives.* are the C calls in src/c/natives.c.
import * as game from "game";
import * as haptics from "haptics";
import { C, F, TONE, render, text, toneColor, width } from "ink";
import * as link from "link";
import * as shape from "shape";

const { PITCH, EV, SPORT } = game;

const TINT = { red: 0xff0000, orange: 0xff5500, white: 0xffffff };
const STALE_GAME_S = 6 * 60 * 60; // a game left this long is probably over
// A tap counts when it is deliberate: held this long, and barely moved.
const TAP_MIN_MS = 30; // a quick tap is 50-120 ms; shorter is a brush
const TAP_MAX_MS = 800;
const TAP_SLOP = 16;
const SWIPE_X = 60; // across at least this far, and drifting less than SWIPE_Y
const SWIPE_Y = 40;
const PROMPT = { NONE: 0, OUT: 1, INNING: 2, NEW_GAME: 3 };
// Each prompt says what S does, as the bar labels it, and what else happens.
// Back answers "not yet".
const PROMPT_WORDS = [, ["Out? Press S", "Safe? Next pitch"], ["Three outs", "Press S to bat"], ["New game?", "Press S to start"]];
// What a press of S does now, under its letter; "Play" (holding it) otherwise.
const S_NOW = [, "Out", "Bat", "Start"];
const ZONE_LABEL = ["Ball", "Strike", "Foul"];
const KEY = { up: 0, select: 1, down: 2 };

const L = shape.layout(render.width, render.height);
let menu = null; // { items: [[label, run]], at }
let prompt = PROMPT.NONE;
let notice = "";
let flash = null; // [key, words]: what a touch counted, beside its letter
let promptAt = 0;
const timers = {}; // prompt, notice, flash, anim
let tinted = false;
let drawn = false;
let lastQuiet = -1;

// ── What to say ──────────────────────────────────────────────────────────────
const plural = (v, one, many) => `${v} ${v === 1 ? one : many}`;
// Dugout Relief's words: "1 rest day", "2 rest days", "no rest day".
const restWords = (days) => (days ? plural(days, "rest day", "rest days") : "no rest day");
const heard = () => game.pitcher.limit > 0; // Dugout Relief has told us about the pitcher

// Two short lines and how loud to say them. `tight`: the shorter wording, for
// a line that doesn't fit.
function sentence(tight) {
	const finish = tight ? "Finish batter" : "Finish the batter";
	const p = game.play, pr = game.pitcher;
	if (p.batting) return ["We're batting", "Press S to field", TONE.NORMAL];
	if (link.code) return [`Code ${link.code.slice(0, 4)} ${link.code.slice(4)}`, tight ? "Dugout Settings" : "Dugout Relief Settings", TONE.NORMAL];
	if (!link.linked()) return ["Getting a code", "", TONE.NORMAL];
	if (!heard()) return ["Open Dugout Relief", "for limits", TONE.NORMAL];
	if (!link.live) return ["Start the game", "in Dugout Relief", TONE.NORMAL];
	if (pr.sport === SPORT.SOFTBALL) {
		const left = pr.limit - p.inningsPitched;
		if (left <= 0) return ["At the limit", "Finish the inning", TONE.ERROR];
		return [plural(left, "inning left", "innings left"), "", left === 1 ? TONE.WARN : TONE.NORMAL];
	}
	if (p.count >= pr.limit) return ["At the limit", p.batterOpen ? finish : "Change pitchers", TONE.ERROR];
	// Little League: the batter can be finished, and rest goes by the count
	// when they came up.
	if (game.bandCrossedMidBatter()) return [finish, `Still ${restWords(game.restDays(p.batterFirst))}`, TONE.WARN];
	const band = game.nextBand(p.count);
	const toLimit = pr.limit - p.count;
	const to = band && band.pitch - p.count < toLimit ? band.pitch - p.count : toLimit;
	return [to === toLimit ? `${to} to the limit` : `${to} to ${restWords(band.days)}`, "", to <= 2 ? TONE.WARN : TONE.NORMAL];
}

// The link to Dugout Relief, in a word or two. Not "sync": in Dugout Relief
// that's the account feature.
function statusWords() {
	if (link.state === link.STATE.OFFLINE) return "No signal"; // how many wait shows under the count
	if (link.code || (link.state === link.STATE.WAITING && !heard())) return "Not linked";
	if (link.state === link.STATE.WAITING) return "Connecting";
	if (link.waiting()) return "Sending";
	return Natives.quiet_time() ? "Quiet Time" : "Up to date";
}

// What hasn't reached Dugout Relief, longest first: "3 waiting, last sent
// 4m ago". Said when the link is down, or a change has been on its way for a
// minute. null when there's nothing to say.
function waitingWords() {
	if (!link.waiting() || !link.linked()) return null;
	const age = link.appTime ? Math.floor((Date.now() - link.appTime) / 1000) : -1;
	if (link.state !== link.STATE.OFFLINE && age < 60) return null;
	const behind = game.play.count - link.appCount;
	const short = behind > 0 ? `${behind} waiting` : "Changes waiting"; // an undo, an inning
	if (age < 60) return [short];
	const ago = age < 3600 ? `${Math.floor(age / 60)}m ago` : `${Math.floor(age / 3600)}h ago`;
	return [`${short}, last sent ${ago}`, `${short}, ${ago}`, short];
}

// ── Motion ───────────────────────────────────────────────────────────────────
// Short, and never in the way: one animation at a time, and the next action
// replaces it. Its parts, each with its length:
//   key: that key lights.  slide: a prompt or notice slides
//   up into place.  sweep: the bar fills red at the limit.  hold: that key
//   fills while held.  drain: Out on the play? shows its time running out.
const MS = { key: 120, slide: 200, sweep: 300, hold: 500, drain: 2500 };
let anim = null;

function animate(fx) {
	const prev = anim;
	let ms = 0;
	for (const k in fx) if (fx[k] !== undefined && MS[k]) ms = Math.max(ms, MS[k]);
	anim = ms ? { ...fx, ms, start: Date.now() } : null;
	// Hold starting from rest, or releasing a hold early, only touches the button zone.
	const holdOnly =
		!menu &&
		((!prev && anim?.hold !== undefined && ms === MS.hold) || (!anim && prev?.hold !== undefined && prev.ms === MS.hold));
	frame(!holdOnly);
}

function frame(full) {
	if (timers.anim) clearTimeout(timers.anim);
	timers.anim = null;
	const now = Date.now(), prev = anim, elapsed = prev ? now - prev.start : 0;
	if (prev && elapsed >= prev.ms) anim = null;

	if (full === true || menu) {
		redraw();
	} else {
		const sNow = S_NOW[prompt] ?? (game.play.batting ? "Field" : null);
		if (!anim) {
			if (!prev || prev.slide || prev.sweep || prev.drain || !shape.drawButtons(L, -1, 1, sNow)) redraw();
		} else if (anim.hold !== undefined) {
			shape.drawButtons(L, anim.hold, Math.min(1, elapsed / MS.hold), sNow);
		} else {
			let redrawn = false;
			if (anim.key !== undefined && elapsed >= MS.key) {
				anim.key = undefined;
				if (!shape.drawButtons(L, -1, 1, sNow)) {
					redraw();
					redrawn = true;
				}
			}
			if (!redrawn) {
				if (anim.slide) {
					if (elapsed >= MS.slide) anim.slide = 0;
					redraw();
				} else if (anim.sweep && elapsed < MS.sweep) {
					if (!shape.drawGauge?.(L, TONE.ERROR, eased(MS.sweep))) redraw();
				} else if (anim.drain && prompt === PROMPT.OUT) {
					const s = L.sentence, rx = L.round ? s.x - 6 : s.x, dw = (L.round ? s.w + 12 : s.w) - 20, dy = s.y + s.h - 6;
					render.begin(rx + 10, dy, dw, 3);
					render.fillRectangle(C.ink, rx + 10, dy, dw, 3);
					render.fillRectangle(C.track, rx + 10, dy, Math.round(dw * Math.max(0, 1 - (now - promptAt) / MS.drain)), 3);
					render.end();
				} else redraw();
			}
		}
	}

	if (anim) {
		// 33 ms (~30 fps) only while hold/slide/sweep move; 250 ms for drain; exact ms for static key flash.
		const delay =
			anim.hold !== undefined || (anim.slide && elapsed < MS.slide) || (anim.sweep && elapsed < MS.sweep)
				? 33
				: anim.drain
					? 250
					: Math.max(1, anim.ms - elapsed);
		timers.anim = setTimeout(frame, delay);
	}
}

// 0 to 1 over `ms`, slowing into place.
const eased = (ms) => 1 - (1 - Math.min(1, (Date.now() - anim.start) / ms)) ** 3;

// ── Drawing ──────────────────────────────────────────────────────────────────
function drawMound() {
	const pr = game.pitcher, p = game.play;
	let [a, b, tone] = sentence(false);
	render.begin();
	render.fillRectangle(C.paper, 0, 0, render.width, render.height);
	shape.gauge(L, tone, anim?.sweep ? eased(MS.sweep) : 1);
	const held = anim ? Date.now() - anim.start : 0;
	const sNow = S_NOW[prompt] ?? (p.batting ? "Field" : null);
	if (anim && anim.hold !== undefined) shape.buttons(L, anim.hold, Math.min(1, held / MS.hold), sNow);
	else shape.buttons(L, anim && anim.key !== undefined && held < MS.key ? anim.key : -1, 1, sNow);

	// Name, and the link in words.
	const name = pr.name || (pr.number ? "New pitcher" : "Pitcher");
	const align = L.round ? "center" : "left";
	let status = L.round ? `Inn ${p.inning} · ${statusWords()}` : statusWords();
	let nx = L.name.x, nw = L.name.w, sx = L.status.x, sw = L.status.w;
	if (!L.round) {
		const w = width(status, F.status) + 2;
		sx += sw - w;
		sw = w;
		nw = sx - nx - 4;
		// All well and no room: the name wins. Trouble always shows.
		if (link.state === link.STATE.OK && !link.waiting() && width(name, F.row) > nw) {
			status = "";
			nw = L.status.x + L.status.w - nx;
		}
	}
	// A name that won't fit beside the status steps down a size before it's cut.
	const nf = width(name, F.name) > nw ? F.row : F.name;
	text(name, nf, C.ink, nx, L.name.y + (nf === F.row ? 3 : 0), nw, align);
	text(status, F.status, C.ink, sx, L.status.y, sw, L.round ? "center" : "right");

	const num = String(game.headline());
	render.drawText(num, F.count, tone === TONE.ERROR ? C.error : p.batting ? C.muted : C.ink, L.count.x + ((L.count.w - width(num, F.count)) >> 1), L.count.y);

	// "of 85", and what Dugout Relief has when it's behind: how old it is
	// matters more than "of 85", which the bar also shows.
	const of = heard() ? (pr.sport === SPORT.SOFTBALL ? `of ${pr.limit} innings` : `of ${pr.limit}`) : "";
	let line = of;
	const ww = waitingWords();
	if (ww) {
		const short = ww.at(-1);
		const tries = [of ? `${of} · ${ww[0]}` : ww[0], ...ww.slice(0, -1), of ? `${of} · ${short}` : short, short];
		line = tries.find((t) => width(t, F.of) <= L.of.w) ?? short;
	}
	text(line, F.of, ww && link.state === link.STATE.OFFLINE ? C.warn : C.ink, L.of.x, L.of.y, L.of.w, "center");

	// The sentence: what comes next, in Warning or Error when it matters.
	const s = L.sentence, lh = s.h >> 1;
	let sf = L.fSentence;
	if (width(a, sf) > s.w || width(b, sf) > s.w) sf = F.sentenceSmall;
	if (width(a, sf) > s.w || width(b, sf) > s.w) [a, b] = sentence(true); // still too wide: the shorter wording...
	while (width(a, sf) > s.w && a.includes(" ")) {
		// ...then carry words down a line.
		const sp = a.lastIndexOf(" ");
		const moved = b ? `${a.slice(sp + 1)} ${b}` : a.slice(sp + 1);
		if (width(moved, sf) > s.w) break;
		b = moved;
		a = a.slice(0, sp);
	}
	const sc = tone === TONE.NORMAL ? C.ink : toneColor(tone);
	text(a, sf, sc, s.x, b ? s.y : s.y + (lh >> 1) - 2, s.w, "center");
	text(b, sf, sc, s.x, s.y + lh - 2, s.w, "center");

	// Balls-strikes, then three out dots, filled or outlined; the inning at
	// the right (on Round 2 it's with the status).
	if (L.showRow) {
		const r = L.row, bs = `${p.balls}-${p.strikes}`, bw = width(bs, F.row);
		let x = L.round ? r.x + ((r.w - bw - 40) >> 1) : r.x;
		if (!L.round) text(`Inning ${p.inning}`, F.row, C.ink, r.x, r.y, r.w, "right");
		text(bs, F.row, C.ink, x, r.y, bw + 4);
		x += bw + 12;
		const cy = r.y + (r.h >> 1) + 2;
		for (let i = 0; i < 3; i++) {
			render.drawCircle(C.ink, x + i * 12, cy, 4, 0, 360);
			if (i >= p.outs) render.drawCircle(C.paper, x + i * 12, cy, 3, 0, 360);
		}
	}

	// A touch says what it counted, beside its letter, for a moment.
	if (flash) {
		const l = shape.letterAt(L, flash[0]);
		const x = (L.round ? l.x - 12 : L.contentW - 4) - 70;
		render.drawRoundRect(x, l.y - 13, 70, 26, C.ink, 6);
		text(flash[1], F.row, C.paper, x, l.y - 13, 70, "center");
	}

	// Prompts and notices slide up over the sentence.
	const up = anim?.slide ? Math.round((1 - eased(MS.slide)) * 12) : 0;
	if (prompt) {
		const [pa, pb] = PROMPT_WORDS[prompt];
		// On Round 2 the box also covers "of 85", which would peek out above it.
		const rx = L.round ? s.x - 6 : s.x, rw = L.round ? s.w + 12 : s.w;
		const ry = (L.round ? L.of.y + 2 : s.y) + up, rh = L.round ? s.y + s.h - L.of.y - 2 : s.h;
		render.drawRoundRect(rx, ry, rw, rh, C.ink, 6);
		text(pa, width(pa, L.fSentence) > rw - 4 ? F.sentenceSmall : L.fSentence, C.paper, rx, ry - 3, rw, "center");
		text(pb, F.status, C.paper, rx, ry + (rh >> 1) + 4, rw, "center");
		// Out on the play? runs out: an empty bar is "not out".
		if (prompt === PROMPT.OUT) {
			const left = Math.max(0, 1 - (Date.now() - promptAt) / MS.drain);
			render.fillRectangle(C.track, rx + 10, ry + rh - 6, Math.round((rw - 20) * left), 3);
		}
	} else if (notice) {
		const y = s.y + ((s.h - 30) >> 1) + up;
		render.drawRoundRect(s.x, y, s.w, 30, C.ink, 6);
		text(notice, F.sentenceSmall, C.paper, s.x, y + 1, s.w, "center");
	}
	render.end();
}

// The menu: a list on Relief Green, Up and Down to move, Select to choose.
// The chosen row stays in the middle; the rest scroll past it.
function drawMenu() {
	const rowH = 36, W = render.width, H = render.height;
	render.begin();
	render.fillRectangle(C.fill, 0, 0, W, H);
	menu.items.forEach(([label], i) => {
		const y = ((H - rowH) >> 1) + (i - menu.at) * rowH;
		if (y + rowH < 0 || y > H) return;
		const inset = shape.menuInset(y, rowH), w = W - inset * 2;
		// A label too wide for its row drops a size; on the round edge, where
		// even that won't fit, the row is left out rather than cut to "Tak…".
		const f = width(label, F.menu) <= w ? F.menu : F.row;
		if (i !== menu.at && width(label, f) > w) return;
		if (i === menu.at) render.drawRoundRect(inset - 4, y, w + 8, rowH, C.paper, 8);
		text(label, f, i === menu.at ? C.fill : C.paper, inset, y + (f === F.menu ? 2 : 7), w, L.round ? "center" : "left");
	});
	render.end();
}

// The launcher's line under the app's name: the count without opening it.
// Text goes to C a byte at a time: string arguments crash the FFI glue.
let glanced = "";
function glance() {
	const p = game.play, pr = game.pitcher, who = pr.name || "Pitcher";
	let line = plural(p.count, "pitch", "pitches");
	if (!game.inProgress()) line = "No game under way";
	else if (pr.limit) line = `${who}: ${game.headline()} of ${pr.limit}${pr.sport === SPORT.SOFTBALL ? " innings" : ""}`;
	if (line === glanced) return;
	glanced = line;
	const bytes = new Uint8Array(ArrayBuffer.fromString(line)); // UTF-8, so names keep their accents
	for (let i = 0; i < bytes.length; i++) Natives.glance_put(i, bytes[i]);
	Natives.glance_show(bytes.length);
}

function redraw() {
	if (menu) drawMenu();
	else drawMound();
}

// A prompt, notice or flash, cleared after `ms` (never, without it).
function later(name, ms, done) {
	if (timers[name]) clearTimeout(timers[name]);
	timers[name] = ms
		? setTimeout(() => {
				timers[name] = null;
				done();
				redraw();
			}, ms)
		: null;
}

function showPrompt(p, fx) {
	prompt = p;
	promptAt = Date.now();
	// No answer to Out? in 2.5 s: not an out.
	later("prompt", p === PROMPT.OUT ? MS.drain : 0, () => (prompt = PROMPT.NONE));
	animate(p ? { ...fx, slide: 1, drain: p === PROMPT.OUT || undefined } : { ...fx });
}

const clearPrompt = () => showPrompt(PROMPT.NONE);

function say(msg) {
	notice = msg;
	later("notice", 2000, () => (notice = ""));
	animate({ slide: 1 });
}

// Warnings light the screen, tinted on Pebble Time 2's colour backlight, so a
// glance in the sun reads them. Back to white once they pass.
function light(tint) {
	if (tint === TINT.white && !tinted) return;
	Natives.light_color(tint);
	tinted = tint !== TINT.white;
}

// ── Actions ──────────────────────────────────────────────────────────────────
// Every change: clear any prompt, change the game, tell Dugout Relief, then
// show it with `fx` (Motion).
function act(change, fx = {}) {
	prompt = PROMPT.NONE;
	later("prompt", 0);
	const ev = change();
	link.changed();
	glance();
	if (ev & EV.THREE_OUTS) showPrompt(PROMPT.INNING, fx);
	else if (ev & EV.ASK_OUT) showPrompt(PROMPT.OUT, fx);
	else animate(fx);
}

// `key`: the key that counted it, to light.
function pitch(type, key) {
	if (game.play.batting) return say("Not counted");
	const fx = { key };
	act(() => {
		const pr = game.pitcher, before = game.headline(), countBefore = game.play.count;
		const ev = game.pitch(type);
		const now = game.headline(), count = game.play.count;
		if (pr.limit && pr.sport === SPORT.SOFTBALL) {
			if (now !== before && now >= pr.limit) {
				haptics.limit();
				light(TINT.red);
				fx.sweep = 1;
			} else if (now !== before && pr.limit - now === 1) {
				haptics.buzz(haptics.NEAR);
			} else {
				haptics.tick(type);
				if (now < pr.limit) light(TINT.white);
			}
		} else if (pr.limit) {
			if (countBefore < pr.limit && count >= pr.limit) {
				haptics.limit();
				light(TINT.red);
				fx.sweep = 1;
			} else if (pr.bands.some((b) => countBefore < b.pitch && b.pitch <= count)) {
				haptics.buzz(haptics.BAND);
				light(TINT.orange);
			} else if (Math.min(game.nextBand(count)?.pitch ?? pr.limit, pr.limit) - count === 2) {
				haptics.buzz(haptics.NEAR);
			} else {
				haptics.tick(type);
				if (count < pr.limit) light(TINT.white);
			}
		} else {
			haptics.tick(type);
			light(TINT.white);
		}
		return ev;
	}, fx);
}

// A count that went back, here or on the page: red only while still at the
// limit; a band's orange passes.
function relight() {
	const pr = game.pitcher;
	const at = pr.sport === SPORT.SOFTBALL ? game.headline() : game.play.count;
	light(pr.limit && at >= pr.limit ? TINT.red : TINT.white);
}

// Undo and Take off 1 pitch: nothing to take back is said, not felt.
function takeBack(change, none) {
	if (!change()) return say(none);
	haptics.buzz(haptics.UNDO);
	act(() => 0);
	relight();
}

const outNoPitch = () =>
	act(() => {
		haptics.tick(PITCH.FOUL);
		return game.out();
	});

// A new pitcher or game starts calm.
const fresh = (change) =>
	act(() => {
		change();
		light(TINT.white);
	});

function openMenu() {
	const items = game.play.batting
		? [["Take the field", () => act(game.takeField)]]
		: [
				["We're batting", () => act(game.endFielding)],
				["Hit by pitch", () => pitch(PITCH.HIT_BY_PITCH)],
				["Out, no pitch", outNoPitch],
			];
	items.push(["Take off 1 pitch", () => takeBack(game.minusOne, "Count is 0")]);
	// Linked, pitching changes are made in Dugout Relief: it knows who's next.
	// The line stays, so the coach knows where it went.
	if (!link.linked()) items.push(["New pitcher", () => fresh(game.newPitcher)]);
	else items.push(["Change pitcher on phone", () => say("Change on phone")]);
	items.push(["New game", () => showPrompt(PROMPT.NEW_GAME)]);
	if (link.linked()) items.push(["Unlink phone", link.forget]);
	menu = { items, at: 0 };
	anim = null;
	redraw();
}

// ── Buttons ──────────────────────────────────────────────────────────────────
// Three outs and New game? wait for an answer: only Select and Back (not yet).
const blocked = () => prompt === PROMPT.INNING || prompt === PROMPT.NEW_GAME;

export function click(type) {
	haptics.acknowledge();
	if (menu) {
		const item = menu.items[menu.at];
		if (type === "up") menu.at = Math.max(0, menu.at - 1);
		else if (type === "down") menu.at = Math.min(menu.items.length - 1, menu.at + 1);
		else menu = null; // Select runs the item, Back just closes
		redraw();
		if (type === "select") item[1]();
		return;
	}
	if (type === "select") {
		if (prompt === PROMPT.OUT) return outNoPitch();
		if (prompt === PROMPT.INNING) return act(game.endFielding);
		if (prompt === PROMPT.NEW_GAME) return fresh(game.newGame);
		if (game.play.batting) return act(game.takeField);
		return pitch(PITCH.STRIKE, KEY.select);
	}
	if (type === "back") {
		if (prompt) return clearPrompt(); // "not yet"
		light(TINT.white); // everything is saved as it happens
		watch.light(false);
		return watch.exit();
	}
	if (!blocked()) pitch(type === "up" ? PITCH.BALL : PITCH.FOUL, KEY[type]);
}

/** A key going down or up: a long press's key fills until it counts. */
export function press(type, down) {
	if (!down) {
		if (anim?.hold !== undefined) animate({}); // let go early: just a click
		return;
	}
	// Only where the hold does something: not under a prompt or the menu.
	if (menu || prompt || (type === "select" && game.play.batting)) return;
	animate({ hold: KEY[type] });
}

export function longPress(type) {
	haptics.acknowledge();
	if (menu) return;
	if (type === "up") takeBack(game.undo, "Nothing to undo");
	else if (type === "down") openMenu();
	else if (!blocked()) {
		if (!game.play.batting) showFlash(KEY.select, "In play");
		pitch(PITCH.IN_PLAY);
	}
}

// ── Touch ────────────────────────────────────────────────────────────────────
function showFlash(key, words) {
	flash = [key, words];
	later("flash", 400, () => (flash = null));
}

// The band a point is in (0 Ball, 1 Strike, 2 Foul): the full width, split
// halfway between the letters, so a tap on or beside a letter is that pitch.
function tapped(p) {
	if (!shape.onGlass(L, p)) return;
	const y = (z) => shape.letterAt(L, z).y;
	const z = p.y < (y(0) + y(1)) >> 1 ? 0 : p.y < (y(1) + y(2)) >> 1 ? 1 : 2;
	haptics.acknowledge();
	if (blocked()) return;
	showFlash(z, ZONE_LABEL[z]);
	pitch(z === 0 ? PITCH.BALL : z === 1 ? PITCH.STRIKE : PITCH.FOUL, z);
}

function startTouch() {
	let start = null, last = null, moved = false;
	new device.sensor.Touch({
		onSample() {
			const p = this.sample()?.[0];
			if (p) {
				last = p;
				// Not under the menu, and not in a pocket during our at-bats.
				if (!start) {
					if (!menu && link.tap && !game.play.batting && Natives.touch_enabled()) start = { x: p.x, y: p.y, at: Date.now() };
					moved = false;
				} else if (Math.abs(p.x - start.x) > TAP_SLOP || Math.abs(p.y - start.y) > TAP_SLOP) {
					moved = true; // a drag or a brush, not a tap
				}
				return;
			}
			if (!start) return; // the finger lifted
			const s = start, held = Date.now() - s.at;
			start = null;
			if (held < TAP_MIN_MS || held > TAP_MAX_MS || menu) return;
			if (!moved) tapped(s);
			// A swipe across, like the ball leaving the bat: In play.
			else if (Math.abs(last.x - s.x) >= SWIPE_X && Math.abs(last.y - s.y) < SWIPE_Y) {
				haptics.acknowledge();
				if (blocked()) return;
				showFlash(KEY.select, "In play");
				pitch(PITCH.IN_PLAY);
			}
		},
	});
}

// ── Start ────────────────────────────────────────────────────────────────────
/** The link heard something: say what Dugout Relief changed, once. */
export function refresh(news) {
	glance();
	if (!news) return redraw();
	haptics.acknowledge();
	haptics.tick(PITCH.IN_PLAY);
	if (news === link.NEWS.PITCHER) prompt = PROMPT.NONE;
	relight();
	say(news === link.NEWS.PITCHER ? "New pitcher" : "Count from Dugout");
}

export function start() {
	// The light stays on for the whole game: a coach glances between pitches,
	// and a dark screen means a press or tap just to read it.
	watch.light(true);
	if (game.inProgress() && game.changedAt && Date.now() - game.changedAt > STALE_GAME_S * 1000) prompt = PROMPT.NEW_GAME;
	if (device.sensor?.Touch) startTouch();
	watch.addEventListener("minutechange", () => {
		const qt = Natives.quiet_time();
		if (!drawn) {
			drawn = true;
			lastQuiet = qt;
			redraw();
			glance();
		} else if (qt !== lastQuiet || (link.waiting() && link.linked())) {
			lastQuiet = qt;
			redraw();
		}
	});
}
