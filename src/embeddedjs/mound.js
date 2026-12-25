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
import { cancel, ring, since } from "clock";
import * as game from "game";
import * as haptics from "haptics";
import { C, F, render, text, width } from "ink";
import * as link from "link";
import * as shape from "shape";
import Time from "time";

const PITCH = game.PITCH, EV = game.EV, SPORT = game.SPORT;

const TINT = { red: 0xff0000, orange: 0xff5500, none: 0 }; // none: the coach's own colour
const STALE_GAME_MS = 6 * 60 * 60 * 1000; // a game left this long is probably over
const IDLE_LIGHT_MS = 15 * 60 * 1000; // turn backlight off if forgotten open after a game
// A tap counts when it is deliberate: held this long, and barely moved.
const TAP_MIN_MS = 30; // a quick tap is 50-120 ms; shorter is a brush
const TAP_MAX_MS = 800;
const TAP_SLOP = 16;
const SWIPE_X = 60; // across at least this far, and drifting less than SWIPE_Y
const SWIPE_Y = 40;
const PROMPT = { NONE: 0, OUT: 1, INNING: 2, NEW_GAME: 3, RESET: 4, ENDED: 5, PITCHER: 6, UNLINK: 7 };
// Each prompt says what S does, as the bar labels it, and what else happens.
// Back answers "not yet". One line each, in PROMPT's order,
// as text: arrays would cost the watch more memory.
const PROMPT_WORDS = `
Out? Press S/Safe? Next pitch/Out
Three outs/Press S to bat/Bat
New game?/Press S to start/Start
Reset game?/Press S to reset/Yes
Game ended?/Press S to close/Close
New pitcher?/Press S to start/Start
Unlink phone?/Press S to unlink/Yes`;
const promptWords = () => PROMPT_WORDS.split("\n")[prompt].split("/");
const KEY = { up: 0, select: 1, down: 2 };
const ACT = { TURN: 0, HBP: 1, OUT: 2, MINUS: 3, PITCHER: 4, PHONE: 5, NEW: 6, UNLINK: 7, RESET: 8, PICK: 9, RUN: 10 };

const L = shape.layout;
let menu = null; // { title, items: [[label, act, arm]], at }
let prompt = PROMPT.NONE;
let notice = "";
let flash = null; // [key, words]: what a touch counted, beside its letter
let promptAt = 0;
const timers = {}; // prompt, notice, flash, anim, idle
let tinted = false;
let limited = false; // at the limit when last drawn
let lightOn = false;
let lastQuiet = -1;
let looked = Date.now() / 1000; // when the time limits were last checked: what was due by then isn't news

// Keep the light on during active play, but release it after 15 min idle.
function wake() {
	if (!lightOn) {
		watch.light(true);
		lightOn = true;
	}
	cancel(timers.idle);
	timers.idle = ring(IDLE_LIGHT_MS, () => {
		lightOn = false;
		watch.light(false);
	});
}

// ── What to say ──────────────────────────────────────────────────────────────
const plural = (v, one, many) => `${v} ${v === 1 ? one : many}`;
const restWords = (days) => (days ? plural(days, "rest day", "rest days") : "no rest day");

// Our half, with the order from Dugout Relief: who's up, not the count.
const atBat = () => game.play.batting && game.batters.length > 0;
// The batter `by` after the one up: their name, "#7", or "batter 3".
function batter(by) {
	const i = (game.play.up + by) % game.batters.length, no = game.batters[i];
	return link.nameOf(no, i + 1) || (no ? `#${no}` : `batter ${i + 1}`);
}
// The pitcher's name, or "#12"; "" for one with neither.
const pitcherName = () => link.nameOf(game.pitcher.name.slice(1), 0) || game.pitcher.name;

// Two short lines and their gauge colour (`C.fill`, `C.warn`, or `C.error`).
function sentence(tight) {
	const finish = tight ? "Finish batter" : "Finish the batter";
	const p = game.play, pr = game.pitcher;
	if (atBat()) return [`On deck ${batter(1)}`, game.batters.length > 2 ? `${tight ? "Then" : "In the hole"} ${batter(2)}` : "", C.fill];
	if (p.batting) return ["We're batting", "Press S to field", C.fill];
	if (link.code) return [`Code ${link.code.slice(0, 4)} ${link.code.slice(4)}`, tight ? "Dugout Settings" : "Dugout Relief Settings", C.fill];
	if (!link.linked()) return ["Getting a code", "", C.fill];
	if (!link.live) return ["Start the game", "in Dugout Relief", C.fill];
	if (!pr.limit) return ["Open Dugout Relief", "for limits", C.fill];
	if (pr.sport === SPORT.SOFTBALL) {
		const left = pr.limit - p.inningsPitched;
		if (left <= 0) return ["At the limit", "Finish the inning", C.error];
		return [plural(left, "inning left", "innings left"), "", left === 1 ? C.warn : C.fill];
	}
	if (p.count >= pr.limit) return ["At the limit", p.batterOpen ? finish : "Change pitchers", C.error];
	// Little League: the batter can be finished, and rest goes by the count
	// when they came up.
	if (game.bandCrossedMidBatter()) return [finish, `Still ${restWords(game.restDays(p.batterFirst))}`, C.warn];
	const band = game.nextBand(p.count);
	const toLimit = pr.limit - p.count;
	const to = band && band.pitch - p.count < toLimit ? band.pitch - p.count : toLimit;
	return [to === toLimit ? `${to} to the limit` : `${to} to ${restWords(band.days)}`, "", to <= 2 ? C.warn : C.fill];
}

// The link to Dugout Relief, in a word or two. Not "sync": in Dugout Relief
// that's the account feature.
function statusWords() {
	if (link.state === link.STATE.OFFLINE) return "No signal"; // how many wait shows under the count
	if (link.code || (link.state === link.STATE.WAITING && !game.pitcher.limit)) return "Not linked";
	if (link.state === link.STATE.WAITING) return "Connecting";
	if (link.waiting()) return "Sending";
	return Natives.quiet_time() ? "Quiet Time" : game.play.runs ? `Us ${game.score()}` : "Up to date";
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
	anim = ms ? { ...fx, ms, start: Time.ticks } : null;
	frame(prev || anim?.hold === undefined); // a hold on its own draws only its key
}

// What a press of S does, when it isn't Strike; and whether Up and Down do
// nothing (1), or move through the order (2).
const selectNow = () => promptWords()[2] ?? (game.play.batting ? "Field" : null);
const keysOff = () => (prompt > PROMPT.OUT ? 1 : atBat() ? 2 : game.play.batting);

function frame(full) {
	cancel(timers.anim);
	const prev = anim, elapsed = prev ? since(prev.start) : 0;
	if (prev && elapsed >= prev.ms) anim = null;

	if (full || menu) {
		redraw();
	} else {
		const sNow = selectNow(), sOnly = keysOff();
		if (!anim) {
			if (!prev || prev.slide || prev.sweep || prev.drain || !shape.drawButtons(-1, 1, sNow, sOnly)) redraw();
		} else if (anim.hold !== undefined) {
			shape.drawButtons(anim.hold, Math.min(1, elapsed / MS.hold), sNow, sOnly);
		} else if (anim.drain && prompt === PROMPT.OUT && !anim.slide && !anim.sweep && (anim.key === undefined || elapsed < MS.key)) {
			const pb = L.prompt ?? L.sentence, dx = pb.x + 10, dw = pb.w - 20, dy = pb.y + pb.h - 6;
			render.begin(dx, dy, dw, 3);
			render.fillRectangle(C.ink, dx, dy, dw, 3);
			render.fillRectangle(C.track, dx, dy, Math.round(dw * Math.max(0, 1 - since(promptAt) / MS.drain)), 3);
			render.end();
		} else {
			if (anim.slide && elapsed >= MS.slide) anim.slide = 0;
			if (anim.key !== undefined && elapsed >= MS.key) anim.key = undefined;
			redraw();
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
		timers.anim = ring(delay, frame);
	}
}

// 0 to 1 over `ms`, slowing into place.
const eased = (ms) => 1 - (1 - Math.min(1, since(anim.start) / ms)) ** 3;

// ── Drawing ──────────────────────────────────────────────────────────────────
function drawMound() {
	const pr = game.pitcher, p = game.play;
	let words = sentence(false), a = words[0], b = words[1];
	const tone = words[2];
	render.begin();
	render.fillRectangle(C.paper, 0, 0, render.width, render.height);
	const over = game.atLimit(); // red whatever the sentence is about
	if (!atBat()) shape.gauge(over ? C.error : tone, anim?.sweep ? eased(MS.sweep) : 1);
	const held = anim ? since(anim.start) : 0;
	const sNow = selectNow(), sOnly = keysOff(), up = atBat();
	if (anim && anim.hold !== undefined) shape.buttons(anim.hold, Math.min(1, held / MS.hold), sNow, sOnly);
	else shape.buttons(anim && anim.key !== undefined && held < MS.key ? anim.key : -1, 1, sNow, sOnly);

	// Name, and the link in words.
	const no = up && game.batters[p.up];
	const name = up ? link.nameOf(no, p.up + 1) || (no ? "At bat" : `Batter ${p.up + 1}`) : pitcherName() || (pr.number ? "New pitcher" : "Pitcher");
	const align = L.round ? "center" : "left";
	let status = L.round && !up ? `Inn ${game.inning()} · ${statusWords()}` : statusWords();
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
	text(status, F.status, link.state === link.STATE.OFFLINE ? C.warn : C.muted, sx, L.status.y, sw, L.round ? "center" : "right");

	// A batter's number in Relief Green: not a count. Their spot, in gray,
	// when they have none.
	const num = up ? no || String(p.up + 1) : String(game.headline());
	render.drawText(num, F.count, up ? (no ? C.fill : C.muted) : over ? C.error : p.batting ? C.muted : C.ink, L.count.x + ((L.count.w - width(num, F.count)) >> 1), L.count.y);

	// "of 85", and what Dugout Relief has when it's behind: how old it is
	// matters more than "of 85", which the bar also shows.
	const of = pr.limit && !up ? (pr.sport === SPORT.SOFTBALL ? `of ${pr.limit} innings` : `of ${pr.limit}`) : "";
	let line = of;
	// All well, the time left, if this game has a limit.
	const ww = waitingWords(), more = ww ?? game.timeLeft(link.limits, 0, Date.now() / 1000).slice(0, 1);
	if (more[0]) {
		const short = more.at(-1);
		const tries = [of ? `${of} · ${more[0]}` : more[0], ...more.slice(0, -1), of ? `${of} · ${short}` : short, short];
		line = tries.find((t) => width(t, F.of) <= L.of.w) ?? short;
	}
	if (!prompt || !L.prompt) text(line, F.of, ww && link.state === link.STATE.OFFLINE ? C.warn : C.muted, L.of.x, L.of.y, L.of.w, "center");

	// The sentence: what comes next, in Warning or Error when it matters.
	const s = (up && L.wide) || L.sentence;
	if (!prompt && !notice) {
		let sf = F.sentence;
		if (width(a, sf) > s.w || width(b, sf) > s.w) sf = F.sentenceSmall;
		if (width(a, sf) > s.w || width(b, sf) > s.w) (words = sentence(true)), (a = words[0]), (b = words[1]); // still too wide: the shorter wording...
		while (width(a, sf) > s.w && a.includes(" ")) {
			// ...then carry words down a line.
			const sp = a.lastIndexOf(" ");
			const moved = b ? `${a.slice(sp + 1)} ${b}` : a.slice(sp + 1);
			if (width(moved, sf) > s.w) break;
			b = moved;
			a = a.slice(0, sp);
		}
		const sc = tone === C.fill ? C.ink : tone;
		// Lines sit one font height apart, centered in the box.
		const y = s.y + ((s.h - sf.height * (b ? 2 : 1)) >> 1) - (b ? 2 : 3);
		text(a, sf, sc, s.x, y, s.w, "center");
		text(b, sf, sc, s.x, y + sf.height, s.w, "center");
	}

	// Balls-strikes, then three out dots, filled or outlined; the inning at
	// the right (on Round 2 it's with the status).
	if (!up) {
		const r = L.row, bs = `${p.balls}-${p.strikes}`, bw = width(bs, F.row);
		if (L.ruleY) render.fillRectangle(C.track, r.x, L.ruleY, r.w, 1);
		let x = L.round ? r.x + ((r.w - bw - 40) >> 1) : r.x;
		if (!L.round) text(`Inning ${game.inning()}`, F.row, C.ink, r.x, r.y, r.w, "right");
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
		const l = shape.letterAt(flash[0]);
		const x = (L.round ? l.x - 12 : L.contentW - 4) - 70;
		render.drawRoundRect(x, l.y - 13, 70, 26, C.ink, 6);
		text(flash[1], F.row, C.paper, x, l.y - 13, 70, "center");
	}

	// Prompts and notices slide up over the sentence.
	const rise = anim?.slide ? Math.round((1 - eased(MS.slide)) * 12) : 0;
	if (prompt) {
		const w = promptWords(), pa = w[0], pb = w[1];
		const box = L.prompt ?? s;
		const rx = box.x, rw = box.w, ry = box.y + rise, rh = box.h;
		render.drawRoundRect(rx, ry, rw, rh, C.ink, 6);
		const pf = width(pa, F.sentence) > rw - 8 ? F.sentenceSmall : F.sentence;
		const innerH = prompt === PROMPT.OUT ? rh - 8 : rh;
		const sf = width(pb, F.row) > rw - 8 ? F.status : F.row;
		const pairH = pf.height + sf.height - 4;
		const py = ry + ((innerH - pairH) >> 1) - 4;
		text(pa, pf, C.paper, rx, py, rw, "center");
		text(pb, sf, C.track, rx, py + pf.height - 2, rw, "center");
		// Out on the play? runs out: an empty bar is "not out".
		if (prompt === PROMPT.OUT) {
			const left = Math.max(0, 1 - since(promptAt) / MS.drain);
			render.fillRectangle(C.track, rx + 10, ry + rh - 6, Math.round((rw - 20) * left), 3);
		}
	} else if (notice) {
		const n = L.wide ?? s, y = n.y + ((n.h - 30) >> 1) + rise;
		const small = width(notice, F.sentenceSmall) > n.w - 8;
		render.drawRoundRect(n.x, y, n.w, 30, C.ink, 6);
		text(notice, small ? F.status : F.sentenceSmall, C.paper, n.x, y + (small ? 4 : 1), n.w, "center");
	}
	render.end();
}

// The menu: a list on Relief Green, Up and Down to move, Select to choose.
// Round 2 centers the chosen row in the widest chord; Time 2 fills 5 rows cleanly.
function drawMenu() {
	const rowH = 36, W = render.width, H = render.height, headH = L.round ? 38 : 26;
	render.begin();
	render.fillRectangle(C.fill, 0, 0, W, H);
	const pos = `${menu.at + 1} / ${menu.items.length}`;
	if (L.round) {
		// As wide as the glass is there: "New pitcher · 1 / 9" fits, and Dugout
		// Relief lists no more than that.
		text(`${menu.title} · ${pos}`, F.status, C.paper, 61, 20, 138, "center");
	} else {
		text(menu.title, F.status, C.paper, 10, 5, W - 20, "left");
		text(pos, F.status, C.paper, 10, 5, W - 20, "right");
		render.fillRectangle(C.track, 10, headH - 2, W - 20, 1);
	}
	const first = Math.max(0, Math.min(menu.at - 2, menu.items.length - 5));
	for (let i = 0; i < menu.items.length; i++) {
		const label = menu.items[i][2] ? armLabel(menu.items[i][2]) : menu.items[i][0];
		const y = L.round ? ((H - rowH) >> 1) + (i - menu.at) * rowH : headH + 6 + (i - first) * rowH;
		if (y < headH || y + rowH > H - (L.round ? 14 : 4)) continue;
		const inset = shape.menuInset(y, rowH), w = W - inset * 2;
		// A label too wide for its row drops a size; on the round edge, where
		// even that won't fit, the row is left out rather than cut to "Tak…".
		const f = width(label, F.menu) <= w ? F.menu : F.row;
		if (i !== menu.at && width(label, f) > w) continue;
		if (i === menu.at) render.drawRoundRect(inset - 4, y, w + 8, rowH, C.paper, 8);
		text(label, f, i === menu.at ? C.fill : C.paper, inset, y + (f === F.menu ? -1 : 4), w, L.round ? "center" : "left");
	}
	render.end();
}

// The launcher's line under the app's name: the count without opening it, so
// a number, never a name.
// Text goes to C a byte at a time: string arguments crash the FFI glue.
let glanced = "";
function glance() {
	const p = game.play, pr = game.pitcher, who = pr.name || "Pitcher";
	let line = plural(p.count, "pitch", "pitches");
	if (!game.inProgress()) line = "No game under way";
	else if (pr.limit) line = `${who}: ${game.headline()} of ${pr.limit}${pr.sport === SPORT.SOFTBALL ? " innings" : ""}`;
	if (line === glanced) return;
	glanced = line;
	const bytes = new Uint8Array(ArrayBuffer.fromString(line)); // UTF-8
	for (let i = 0; i < bytes.length; i++) Natives.glance_put(i, bytes[i]);
	Natives.glance_show(bytes.length);
}

function redraw() {
	limited = game.atLimit();
	if (menu) drawMenu();
	else drawMound();
}

// A prompt, notice or flash, cleared after `ms` (never, without it).
function later(name, ms) {
	cancel(timers[name]);
	timers[name] = ms
		? ring(ms, () => {
				if (name === "prompt") prompt = PROMPT.NONE;
				else if (name === "notice") notice = "";
				else flash = null;
				redraw();
			})
		: null;
}

function showPrompt(p, fx) {
	prompt = p;
	promptAt = Time.ticks;
	// No answer to Out? in 2.5 s: not an out.
	later("prompt", p === PROMPT.OUT ? MS.drain : 0);
	animate(p ? { ...fx, slide: 1, drain: p === PROMPT.OUT || undefined } : { ...fx });
}

function say(msg) {
	notice = msg;
	later("notice", 2000);
	animate({ slide: 1 });
}

// Warnings light the screen, tinted on Pebble Time 2's colour backlight, so a
// glance in the sun reads them. Back to the coach's own colour once they pass.
function light(tint) {
	if (!tint && !tinted) return;
	Natives.light_color(tint);
	tinted = !!tint;
}

// ── Actions ──────────────────────────────────────────────────────────────────
// Every change: clear any prompt, tell Dugout Relief, refresh glance, then
// show it with `fx` (Motion).
function finish(ev, fx = {}) {
	prompt = PROMPT.NONE;
	later("prompt", 0);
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
	const pr = game.pitcher, limit = pr.limit, soft = pr.sport === SPORT.SOFTBALL;
	const before = game.headline(), ev = game.pitch(type), now = game.headline();
	// Softball alarms again at each inning past the limit.
	if (limit && now > before && now >= limit && (soft || before < limit)) {
		haptics.limit();
		light(TINT.red);
		fx.sweep = 1;
	} else if (limit && pr.bands.some((b) => before < b.pitch && b.pitch <= now)) {
		haptics.buzz(haptics.PAT.BAND);
		light(TINT.orange);
	} else if (limit && now > before && Math.min(game.nextBand(now)?.pitch ?? limit, limit) - now === (soft ? 1 : 2)) {
		haptics.buzz(haptics.PAT.NEAR);
	} else {
		haptics.tick(type);
		if (!limit || now < limit) light(TINT.none);
	}
	finish(ev, fx);
}

// A count that went back, here or on the page: red only while still at the
// limit; a band's orange passes. Not while we bat: no one is pitching.
function relight() {
	const over = game.atLimit();
	if (!over) haptics.acknowledge(); // under the limit again: its alarm is over
	light(over && !game.play.batting ? TINT.red : TINT.none);
}

// Our half to theirs, or back.
function turn() {
	if (game.play.batting) game.takeField();
	else game.endFielding();
	finish(0);
	relight();
}

// Undo and Take off 1 pitch: nothing to take back is said, not felt.
function takeBack(ok, none) {
	if (!ok) return say(none);
	haptics.buzz(haptics.PAT.UNDO);
	finish(0);
	relight();
}

function outNoPitch() {
	haptics.tick(PITCH.FOUL);
	finish(game.out());
}

function openMenu() {
	const items = game.play.batting
		? [["Take the field", ACT.TURN]]
		: [
				["We're batting", ACT.TURN],
				["Hit by pitch", ACT.HBP],
				["Out, no pitch", ACT.OUT],
			];
	items.splice(1, 0, [game.play.batting ? "We scored" : "They scored", ACT.RUN]);
	// Softball counts innings: Undo takes one back.
	if (!game.pitcher.sport) items.push(["Take off 1 pitch", ACT.MINUS]);
	// Linked, Dugout Relief says who can come in. Until it has, changes are made
	// there; the line stays, so the coach knows where it went.
	const pitcherRow = items.length;
	if (!link.linked() || link.canPick()) items.push(["New pitcher", ACT.PITCHER]);
	else items.push(["Change pitcher on phone", ACT.PHONE]);
	// Offer Reset game in place of New game while counts haven't reached Dugout Relief.
	if ((!link.linked() && game.inProgress()) || (link.linked() && link.waiting() > 0)) items.push(["Reset game", ACT.RESET]);
	else items.push(["New game", ACT.NEW]);
	if (link.linked()) items.push(["Unlink phone", ACT.UNLINK]);
	// The sentence says "Change pitchers": start there.
	const p = game.play;
	show("Menu", items, game.atLimit() && !game.pitcher.sport && !p.batterOpen && !p.batting ? pitcherRow : 0);
}

function show(title, items, at = 0) {
	menu = { title, items, at };
	anim = null;
	redraw();
}

// One who can come in, with what they have left. Worked out as it's drawn:
// names may be turned off while the list is open.
function armLabel(arm) {
	const a = arm.split("/"), no = a[0], limit = a[1], count = a[2];
	const left = game.pitcher.sport === SPORT.SOFTBALL ? plural(limit - count, "inning", "innings") : `${limit - count} left`;
	const who = link.nameOf(no) || `#${no}`;
	return +limit ? `${who} · ${left}` : who;
}

// Brings in `arm`; without one, takes a pick back: false when there's none.
function change(arm) {
	const was = game.play.count, inning = game.lastInning();
	if (arm) game.pickPitcher(arm);
	else if (!game.takeBackPick()) return false;
	link.picked((arm ? "" : "-") + game.pitcher.name.slice(1), was, inning);
	const name = pitcherName();
	haptics.tick(PITCH.IN_PLAY);
	finish(0);
	relight();
	say(arm ? `${name} pitching` : `Back to ${name || "pitcher"}`);
	return true;
}

// ── Buttons ──────────────────────────────────────────────────────────────────
export function click(type) {
	wake();
	haptics.acknowledge();
	if (menu) {
		const id = menu.items[menu.at][1], arm = menu.items[menu.at][2];
		if (type === "up") menu.at = Math.max(0, menu.at - 1);
		else if (type === "down") menu.at = Math.min(menu.items.length - 1, menu.at + 1);
		else menu = null; // Select runs the item, Back just closes
		if (type !== "select") return redraw();
		if (id === ACT.TURN) turn();
		else if (id === ACT.HBP) pitch(PITCH.HIT_BY_PITCH);
		else if (id === ACT.OUT) outNoPitch();
		else if (id === ACT.RUN) {
			game.run();
			finish(0);
			say(`Us ${game.score()}`);
		}
		else if (id === ACT.MINUS) takeBack(game.minusOne(), "Count is 0");
		else if (id === ACT.NEW) showPrompt(PROMPT.NEW_GAME);
		else if (id === ACT.RESET) showPrompt(PROMPT.RESET);
		else if (id === ACT.UNLINK) showPrompt(PROMPT.UNLINK);
		else if (id === ACT.PITCHER && !link.linked()) showPrompt(PROMPT.PITCHER);
		// Dugout Relief may have changed the list while it was open.
		else if (id === ACT.PICK && link.arms.split(";").includes(arm)) change(arm);
		else if (id !== ACT.PHONE && link.canPick()) {
			// Who can come in, best first.
			const items = link.arms.split(";").map((arm) => ["", ACT.PICK, arm]);
			items.push(["Others on phone", ACT.PHONE]);
			show("New pitcher", items);
		}
		else say("Change on phone");
		return;
	}
	if (type === "select") {
		if (prompt === PROMPT.OUT) return outNoPitch();
		if (prompt === PROMPT.INNING) return turn();
		if (prompt === PROMPT.PITCHER) { game.newPitcher(); light(TINT.none); return finish(0); }
		if (prompt === PROMPT.UNLINK) { showPrompt(PROMPT.NONE); return link.forget(); }
		if (prompt === PROMPT.NEW_GAME) { game.newGame(!link.linked()); link.newGame(); light(TINT.none); return finish(0); }
		if (prompt) {
			const ended = prompt === PROMPT.ENDED;
			game.resetGame(ended || !link.linked());
			const unsent = link.discard(!ended);
			light(TINT.none);
			haptics.buzz(haptics.PAT.UNDO);
			prompt = PROMPT.NONE;
			later("prompt", 0);
			glance();
			return say(ended ? "Game closed" : unsent ? "Nothing sent" : "Game reset");
		}
		if (game.play.batting) return turn();
		return pitch(PITCH.STRIKE, KEY.select);
	}
	if (type === "back") {
		if (prompt) return showPrompt(PROMPT.NONE); // "not yet"
		cancel(timers.idle);
		light(TINT.none); // everything is saved as it happens
		watch.light(false);
		return watch.exit();
	}
	if (keysOff() === 2) {
		game.step(type === "up" ? -1 : 1);
		link.changed(); // no buzz: at bat, one would feel like a pitch counted
		return animate({ key: KEY[type] });
	}
	if (prompt <= PROMPT.OUT) pitch(type === "up" ? PITCH.BALL : PITCH.FOUL, KEY[type]);
}

/** A key going down or up: a long press's key fills until it counts. */
export function press(type, down) {
	if (!down) {
		if (anim?.hold !== undefined) animate({}); // let go early: just a click
		return;
	}
	// Only where the hold does something: not under the menu, or a prompt that
	// waits for S or Back.
	if (menu || prompt > PROMPT.OUT || (type === "select" && game.play.batting)) return;
	animate({ hold: KEY[type] });
}

export function longPress(type) {
	// Any press lights the screen and quiets the limit's alarm, as in click(),
	// even one that does nothing else.
	wake();
	haptics.acknowledge();
	if (menu || prompt > PROMPT.OUT) return;
	if (type === "up") change() || takeBack(game.undo(), "Nothing to undo");
	else if (type === "down") openMenu();
	else {
		if (!game.play.batting) showFlash(KEY.select, "In play");
		pitch(PITCH.IN_PLAY);
	}
}

// ── Touch ────────────────────────────────────────────────────────────────────
function showFlash(key, words) {
	flash = [key, words];
	later("flash", 400);
}

// The band a point is in (0 Ball, 1 Strike, 2 Foul): the full width, split
// halfway between the letters, so a tap on or beside a letter is that pitch.
function tapped(p) {
	if (shape.onGlass && !shape.onGlass(p)) return;
	wake();
	const y1 = shape.letterAt(1).y;
	const z = p.y < (shape.letterAt(0).y + y1) >> 1 ? 0 : p.y < (y1 + shape.letterAt(2).y) >> 1 ? 1 : 2;
	haptics.acknowledge();
	if (prompt > PROMPT.OUT) return;
	showFlash(z, z ? (z > 1 ? "Foul" : "Strike") : "Ball");
	pitch(z, z); // the same numbers as PITCH and KEY
}

// The sensor uses power: it runs only while the watch's own Touch setting and
// Dugout Relief both have taps on.
let touch = null;
function setTouch() {
	const want = link.tap && !!Natives.touch_enabled();
	if (want === !!touch || !device.sensor?.Touch) return;
	if (!want) {
		touch.close();
		touch = null;
		return;
	}
	let start = null, last = null, moved = false;
	touch = new device.sensor.Touch({
		onSample() {
			const p = this.sample()?.[0];
			if (p) {
				last = p;
				// Not under the menu, and not in a pocket during our at-bats.
				if (!start) {
					if (!menu && !game.play.batting && Natives.touch_enabled()) start = { x: p.x, y: p.y, at: Time.ticks };
					moved = false;
				} else if (Math.abs(p.x - start.x) > TAP_SLOP || Math.abs(p.y - start.y) > TAP_SLOP) {
					moved = true; // a drag or a brush, not a tap
				}
				return;
			}
			if (!start) return; // the finger lifted
			const s = start, held = since(s.at);
			start = null;
			if (held < TAP_MIN_MS || held > TAP_MAX_MS || menu) return;
			if (!moved) tapped(s);
			// A swipe across, like the ball leaving the bat: In play.
			else if (Math.abs(last.x - s.x) >= SWIPE_X && Math.abs(last.y - s.y) < SWIPE_Y) longPress("select");
		},
	});
}

// ── Start ────────────────────────────────────────────────────────────────────
/** The link heard something: say what Dugout Relief changed, once. */
export function refresh(news) {
	setTouch();
	glance();
	if (!news) return redraw();
	const p = game.play, hit = game.atLimit() && !limited;
	// A quiet pitch on the phone doesn't hold the light on.
	if (news !== link.NEWS.BATTER || hit || p.outs > 2) wake();
	if (news <= link.NEWS.SIDE || news === link.NEWS.EXTRA) {
		if (news > link.NEWS.BATTER) menu = null; // it goes by our side
		if (news > link.NEWS.BATTER || prompt <= PROMPT.INNING) {
			prompt = PROMPT.NONE;
			later("prompt", 0);
		}
		// A pitch on the phone is seen, not felt, unless it reaches the limit.
		if (news === link.NEWS.BATTER) {
			relight();
			if (hit) haptics.limit();
			const fx = { sweep: hit || undefined };
			return p.outs > 2 && !p.batting && !prompt ? showPrompt(PROMPT.INNING, fx) : animate(fx);
		}
	}
	haptics.acknowledge();
	if (news === link.NEWS.ENDED) {
		menu = null; // it would hide the prompt, which is asked once
		relight();
		haptics.buzz(haptics.PAT.BAND);
		return showPrompt(PROMPT.ENDED);
	}
	// A new pitcher may come in at theirs: not news to buzz for.
	if (hit && news !== link.NEWS.PITCHER) haptics.limit();
	else haptics.tick(PITCH.IN_PLAY);
	if (news === link.NEWS.PITCHER) {
		menu = null; // who can come in changed too
		prompt = PROMPT.NONE;
		later("prompt", 0);
	}
	relight();
	say([, , `Inning ${game.inning()}`, p.batting ? "Batting" : "In the field", "Count from Dugout", "Extras on phone", "New pitcher"][news]);
}

export function start() {
	// The light stays on while active: a coach glances between pitches,
	// and a dark screen means a press or tap just to read it.
	wake();
	if (game.inProgress() && game.changedAt && Date.now() - game.changedAt > STALE_GAME_MS) prompt = PROMPT.NEW_GAME;
	setTouch();
	watch.addEventListener("minutechange", () => {
		setTouch(); // the watch's setting has no event of its own
		const qt = Natives.quiet_time(), now = Date.now() / 1000, due = game.timeLeft(link.limits, looked, now)[1];
		looked = now;
		if (due) {
			wake();
			haptics.buzz(haptics.PAT.TIME);
			say(due);
		}
		if (qt === lastQuiet && !link.limits && !(link.waiting() && link.linked())) return;
		lastQuiet = qt;
		redraw();
		glance();
	});
}
