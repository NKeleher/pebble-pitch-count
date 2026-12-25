// The game as the watch keeps it: the current pitcher's count, the batter at
// the plate, outs and inning. Every pitch adds one to the count Dugout Relief
// sees; what kind of pitch it was stays here, where it marks where each batter
// started (Little League sets rest by the first pitch to the last batter).
//
// Pitches count only while we field. Three outs hands the game to our
// batters, and nothing counts until the coach takes the field again.
//
// No screen, no clock
// but Date.now(), no storage but localStorage: Node can run it in tests.
//
// Read arrays by index, not `const [a, b] =` or `for...of`: on the watch
// those compile to the whole iterator protocol, and code is kept in memory.

export const PITCH = { BALL: 0, STRIKE: 1, FOUL: 2, IN_PLAY: 3, HIT_BY_PITCH: 4 };

// What a change led to, for the screen to ask about.
export const EV = { ASK_OUT: 1, THREE_OUTS: 2 }; // ASK_OUT: a ball in play, was it an out?

export const SPORT = { BASEBALL: 0, SOFTBALL: 1 };

const NAME_LEN = 15; // characters
const COUNT_MAX = 999;
const UNDO_MAX = 12;
// Bump when the saved shape changes: older saves are then dropped, not misread.
// A key added at the end of PLAY_KEYS needs none: older saves read 0 there.
const VERSION = 2;
// localStorage on the watch is one 8 KB file: a play is saved as numbers in
// this order, so the game and its undo history fit many times over. Yes and no
// are 1 and 0.
const PLAY_KEYS = Object.keys({
	count: 0,
	batterFirst: 0,
	balls: 0,
	strikes: 0,
	outs: 0,
	inning: 0,
	inningsPitched: 0,
	batterOpen: 0,
	pitchedThisInning: 0,
	batting: 0,
	fieldedYet: 0,
	up: 0,
	batted: 0,
	runs: 0,
}); // not strings: the build shortens names, and these must match
// count: pitches by the current pitcher, this game. batterFirst: the pitch
// number of the current (or last) batter's first pitch. inning: the innings we
// field, from 1. inningsPitched: softball, innings this pitcher threw in.
// batterOpen: a batter has seen a pitch and is still up. batting: our half at
// the plate, pitches don't count. fieldedYet: the first Take the field keeps
// inning 1. up: who's at bat, from 0, or who leads off while we field.
// batted: how far `up` has gone from the leadoff batter; 0, no one has batted.
// runs: ours times 100, plus theirs: one number costs less memory than two.
const unpack = (a) => {
	const p = {};
	for (let i = 0; i < PLAY_KEYS.length; i++) p[PLAY_KEYS[i]] = +a?.[i] || 0;
	p.inning ||= 1;
	return p;
};
// "12,8,1,0,...": a play as text takes a tenth of the memory of an object.
const pack = (p) => PLAY_KEYS.map((k) => +p[k]).join(",");
const KEY = "game";

export let play = unpack();
let undoStack = []; // packed, newest last
let before = null; // the game before a pick, until the new pitcher throws
// What Dugout Relief says about the pitcher. limit 0: not heard yet.
export const pitcher = { name: "", limit: 0, bands: [], sport: SPORT.BASEBALL, number: 0 };
let bandsRaw = "";
// Who bats, from Dugout Relief: uniform numbers in order, "" for none.
export let batters = [];
export let changedAt = 0; // ms; 0 never
// 1: we bat first each inning (the away team), so batting starts one.
let away = 0;

function write(touch) {
	if (touch) changedAt = Date.now();
	const { name, limit, sport, number } = pitcher;
	const dump = () =>
		JSON.stringify({
			v: VERSION,
			p: pack(play),
			u: undoStack,
			r: [name, limit, bandsRaw, sport, number, away],
			o: batters.join(","),
			t: changedAt,
		});
	try {
		localStorage.setItem(KEY, dump());
	} catch {
		undoStack = [];
		try {
			localStorage.setItem(KEY, dump());
		} catch {}
	}
}

export function load() {
	let saved = null;
	try {
		saved = JSON.parse(localStorage.getItem(KEY));
	} catch {}
	if (saved?.v !== VERSION) return;
	// Before 1.3.0 these were arrays: String() makes them the same text.
	play = unpack(String(saved.p).split(","));
	undoStack = saved.u.map(String);
	changedAt = saved.t || 0;
	batters = saved.o ? saved.o.split(",") : [];
	const r = saved.r;
	pitcher.number = r[4] | 0;
	away = r[5] | 0;
	setPitcher(r[0], r[1], r[2], r[3], false);
}

function dropHistory() {
	undoStack = [];
	before = null;
}

function pushUndo() {
	if (undoStack.length === UNDO_MAX) undoStack.shift();
	undoStack.push(pack(play));
}

function endBatter() {
	play.balls = 0;
	play.strikes = 0;
	play.batterOpen = 0; // batterFirst keeps the last batter's start
}

/** Ignored while we bat: the screen says so before it gets here. */
export function pitch(type) {
	if (play.batting) return 0;
	pushUndo();
	before = null;
	play.fieldedYet = 1;
	if (play.count < COUNT_MAX) play.count++;
	if (!play.batterOpen) {
		play.batterFirst = play.count;
		play.batterOpen = 1;
	}
	if (!play.pitchedThisInning) {
		play.pitchedThisInning = 1;
		play.inningsPitched++;
	}
	let ev = 0;
	if (type === PITCH.BALL) {
		if (++play.balls >= 4) endBatter(); // a walk
	} else if (type === PITCH.STRIKE) {
		if (++play.strikes >= 3) {
			endBatter(); // a strikeout
			if (play.outs < 3) play.outs++;
			if (play.outs >= 3) ev = EV.THREE_OUTS;
		}
	} else if (type === PITCH.FOUL) {
		if (play.strikes < 2) play.strikes++;
	} else {
		endBatter(); // in play, or hit by pitch
		if (type === PITCH.IN_PLAY) ev = EV.ASK_OUT;
	}
	write(1);
	return ev;
}

/** An out with no pitch, or "yes" to Out? */
export function out() {
	if (play.batting) return 0;
	pushUndo();
	if (play.outs < 3) play.outs++;
	write(1);
	return play.outs >= 3 ? EV.THREE_OUTS : 0;
}

/** A run for whoever is at bat. */
export function run() {
	pushUndo();
	play.runs += play.batting ? 100 : 1;
	write(1);
}

/** The runs, ours first: "3-5". */
export const score = () => `${(play.runs / 100) | 0}-${play.runs % 100}`;

/** Dugout Relief's runs, as score() writes them. */
export function adoptScore(text) {
	if (text === score()) return;
	const a = text.split("-");
	play.runs = a[0] * 100 + +a[1];
	dropHistory();
	write(1);
}

/** Time left, from Dugout Relief's limits: "1800000000,1800000900,30,15,5" is
 *  no new inning after, the hard stop (seconds since 1970, "" for none; the stop
 *  is always the later), and the minutes to warn at. Only the next limit
 *  counts. Returns what to show, and what came due since `was`; nothing
 *  without limits. The same rules as Dugout Relief's gameClock.ts. */
export function timeLeft(limits, was, now) {
	const a = limits.split(","), stop = +a[1];
	let at = +a[0], words = "No new inning", show = "", past = 0, due;
	if (stop && now >= at) {
		if (at > was) due = words;
		past = at;
		at = stop;
		words = "Hard stop";
		// Past no new inning, it's the last one, and says so until the stop.
		show = past ? "Last inning · " : "Stop ";
	}
	if (!at) return [];
	const left = `${Math.ceil((at - now) / 60)} min`, on = at > now;
	const all = on ? `${words} in ${left}` : stop ? "Time's up" : words;
	for (let i = 1; i < a.length; i++) {
		const t = at - (i > 1 ? a[i] * 60 : 0);
		if (t > was && t <= now && t > past) due = all;
	}
	return [on ? show + left : stop ? all : "Last inning", due];
}

/** A pitch counted by mistake; false at 0. */
export function minusOne() {
	if (play.count === 0) return false;
	pushUndo();
	play.count--;
	if (play.batterFirst > play.count) {
		// The pitch taken off was the batter's first: no batter has started.
		play.batterFirst = play.count;
		if (!play.balls && !play.strikes) play.batterOpen = 0;
	}
	write(1);
	return true;
}

/** Three outs: our batters are up. */
export function endFielding() {
	if (play.batting) return;
	pushUndo();
	play.batting = 1;
	// Batting first, before a pitch, an out or a run of theirs, isn't fielding:
	// inning 1 is next.
	if (play.outs || play.runs % 100) play.fieldedYet = 1;
	// Softball's page goes by its schedule: it says when we bat first.
	if (!play.fieldedYet && !pitcher.sport) away = 1;
	play.outs = 0;
	endBatter();
	write(1);
}

export function takeField() {
	if (!play.batting) return;
	pushUndo();
	leadOff();
	play.batting = 0;
	// A team that bats first fields inning 1 next; everyone else moves on.
	if (play.fieldedYet) play.inning++;
	play.outs = 0;
	endBatter();
	play.pitchedThisInning = 0;
	write(1);
}

/** The batter `by` places on (-1: back) is up. Not one to undo: going back is. */
export function step(by) {
	const n = batters.length;
	play.up = (play.up + by + n) % n;
	play.batted += by;
	write(1);
}

// The last out was most likely the batter's: the next one leads off. Not when
// we field first after all, and no one has batted.
function leadOff() {
	if (batters.length && (play.fieldedYet || play.batted)) step(1);
}

/** The order from Dugout Relief. Whoever is up stays up, by number; without
 *  one, or once they've left, the spot does. `another` game starts at the top. */
export function setOrder(raw, another) {
	if (raw === batters.join(",") && !another) return;
	const next = raw ? raw.split(",") : [];
	const moved = (p) => {
		if (another) {
			p.up = p.batted = 0;
			return p;
		}
		const no = batters[p.up], at = next.indexOf(no);
		if (no && at >= 0 && at === next.lastIndexOf(no)) p.up = at;
		else if (next.length && p.up >= next.length) p.up = 0;
		return p;
	};
	moved(play);
	undoStack = undoStack.map((s) => pack(moved(unpack(s.split(",")))));
	batters = next;
	write(0);
}

// A new pitcher can't be undone: Dugout Relief may already have taken the
// change, and the two would then disagree about who is pitching.
function resetPitcherPlay() {
	play.count = 0;
	play.batterFirst = 0;
	play.batterOpen = 0;
	play.inningsPitched = 0;
	play.pitchedThisInning = 0;
	dropHistory();
}

/** Also drops the undo history. The batter's balls and strikes carry over. */
export function newPitcher() {
	resetPitcherPlay();
	pitcher.number++;
	pitcher.name = ""; // Dugout Relief names them once it knows
	write(1);
}

function bringIn(name, limit, bands) {
	pitcher.number++;
	setPitcher(name, limit, bands, pitcher.sport, false);
	write(1);
}

/** Bring in a pitcher Dugout Relief said can come in: "7/85/0/21:1,36:2". */
export function pickPitcher(arm) {
	const a = arm.split("/");
	const was = [play, undoStack, pitcher.name, pitcher.limit, bandsRaw];
	play = { ...play };
	resetPitcherPlay();
	before = was;
	play[pitcher.sport === SPORT.SOFTBALL ? "inningsPitched" : "count"] = +a[2];
	bringIn(`#${a[0]}`, +a[1], a[3]);
}

/** Take a pick back, before a pitch. A change of its own to Dugout Relief,
 *  which may already have the pick: so the number goes up again. */
export function takeBackPick() {
	if (!before || undoStack.length) return false;
	const was = before;
	before = null;
	was[0].up = play.up; // our batters went on meanwhile
	was[0].batted = play.batted;
	was[0].runs = play.runs;
	play = was[0];
	undoStack = was[1];
	bringIn(was[2], was[3], was[4]);
	return true;
}

/** The last inning this pitcher threw in; 0 for none. */
export function lastInning() {
	if (before) return 0;
	return play.pitchedThisInning ? play.inning : play.count ? play.inning - 1 : 0;
}

function clear(number, clearLimits) {
	play = unpack();
	dropHistory();
	away = 0;
	pitcher.number = number;
	pitcher.name = "";
	if (clearLimits) setPitcher("", 0, "", SPORT.BASEBALL, false);
}

/** Not linked (`clearLimits`), the count of pitchers starts over: the first is
 *  no "New pitcher". Linked, Dugout Relief must see a number it hasn't. */
export function newGame(clearLimits) {
	clear(clearLimits ? 0 : pitcher.number + 1, clearLimits);
	write(1);
}

/** Throw away the watch's saved game without sending anything to Dugout Relief. */
export function resetGame(clearLimits) {
	clear(0, clearLimits);
	changedAt = 0;
	write(0);
}

/** A count, an out or an inning is in play: worth a "New game?". */
export function inProgress() {
	return !!(play.count || play.inningsPitched || play.inning > 1 || play.outs || play.batting || play.runs);
}

export function undo() {
	if (!undoStack.length) return false;
	const was = play;
	play = unpack(undoStack.pop().split(","));
	// Who's up is only taken back with the Take the field that moved it on.
	if (was.batting || !play.batting) {
		play.up = was.up;
		play.batted = was.batted;
	}
	write(1);
	return true;
}

// Dugout Relief's view. Adopting its count or inning drops the undo history,
// since the watch's earlier states no longer describe the pitcher's game.
export function adoptCount(count) {
	if (pitcher.sport === SPORT.SOFTBALL) {
		const inns = Math.min(Math.ceil(count - 1e-6), COUNT_MAX);
		const partial = inns > Math.floor(count + 1e-6) ? 1 : 0;
		const changed = inns !== play.inningsPitched;
		const nextFielded = inns > 0 ? 1 : play.fieldedYet;
		const nextPitched = changed ? partial : partial || play.pitchedThisInning;
		if (!changed && nextFielded === play.fieldedYet && nextPitched === play.pitchedThisInning) return false;
		play.inningsPitched = inns;
		play.fieldedYet = nextFielded;
		play.pitchedThisInning = nextPitched;
		if (changed) dropHistory();
		write(changed ? 1 : 0);
		return changed;
	}
	count = Math.max(0, Math.min(count | 0, COUNT_MAX));
	if (count === play.count) {
		if (count > 0 && !play.fieldedYet) {
			play.fieldedYet = 1;
			write(0);
		}
		return false;
	}
	play.count = count;
	if (count > 0) play.fieldedYet = 1;
	if (play.batterFirst > play.count) play.batterFirst = play.count;
	dropHistory();
	write(1);
	return true;
}

/** The inning as Dugout Relief numbers it: `play.inning` is the last one we
 *  fielded, and an away team at bat has begun the next. */
export const inning = () => play.inning + (away && play.batting && play.fieldedYet ? 1 : 0);

/** The at-bat for Dugout Relief: side (1: batting), balls, strikes, outs and
 *  who's up, from 0. 99 without an order: no one it knows. */
export const atBat = () => [play.batting, play.balls, play.strikes, play.outs, batters.length ? play.up : 99].join("/");

/** Dugout Relief's at-bat, as atBat() writes it, in its inning. After its
 *  count, which that changed by `added`. Returns what changed: 0 nothing, 1
 *  the batter, 2 the inning, 3 the side. */
export function adoptPlay(text, inn, batsFirst, added = 0) {
	const was = away;
	away = batsFirst ? 1 : 0;
	const a = text.split("/"), bat = +a[0], balls = +a[1], strikes = +a[2], n = batters.length;
	if (!n) a[4] = 99; // as atBat() has it: our own coming back isn't news
	// When this batter came up, seen from their count. A new one, for certain or
	// maybe: more came than they've seen, so the last pitch before was someone
	// else's. Maybe not (fouls), but a later start never shows too little rest.
	const seen = balls + strikes, start = Math.max(1, play.count - seen + 1);
	if (seen && !bat) {
		if (added < 0) play.batterFirst = Math.min(play.batterFirst || start, start);
		else if (!play.batterOpen || balls < play.balls || strikes < play.strikes || added > seen) play.batterFirst = start;
	}
	const same = inning() === inn;
	if (same && a.join("/") === atBat()) {
		if (added || away !== was) write(0);
		return added === 1 ? 1 : 0; // a foul with two strikes, or +1
	}
	const turned = bat !== play.batting;
	dropHistory();
	if (a[4] < n) {
		// One back is Previous; anything else went on, past the end or not.
		const on = (a[4] - play.up + n) % n;
		play.up = +a[4];
		play.batted += on === n - 1 && n > 2 ? -1 : on;
	}
	const last = bat && away && inn > 1 ? inn - 1 : inn;
	if (last !== play.inning) play.pitchedThisInning = 0;
	play.inning = last;
	if (bat || inn > 1) play.fieldedYet = bat && away && inn === 1 ? 0 : 1;
	play.batterOpen = seen ? 1 : 0;
	play.balls = balls;
	play.strikes = strikes;
	play.outs = +a[3];
	play.batting = bat;
	write(1);
	return turned ? 3 : same ? 1 : 2;
}

/** The inning changed on a page that sends no at-bat (forward or back). `turn`,
 *  only when we bat first: 1, it went on, so we're up, and Take the field is
 *  what adds the inning here; -1, it went back, so we're in the field. Going
 *  on to a half that's already begun or over here is old news. */
export function adoptInning(inn, turn) {
	inn = Math.max(1, Math.min(inn | 0, 99));
	const bat = turn > 0 ? 1 : 0, last = inn - bat;
	if (turn) away = 1;
	if (bat ? play.inning + (play.batting && play.fieldedYet) >= inn : last === play.inning && !(turn && play.batting)) return false;
	if (!bat && play.batting && inn > play.inning) leadOff();
	if (last !== play.inning) play.pitchedThisInning = 0;
	play.inning = last;
	if (inn > 1) play.fieldedYet = 1;
	play.outs = 0;
	play.batting = bat;
	endBatter();
	dropHistory();
	write(1);
	return true;
}

/** Dugout Relief changed pitchers itself (on the phone). The same number: its
 *  own stands over a pick made here. */
export function adoptPitcher(number, count, softball) {
	if (number < pitcher.number) return false;
	resetPitcherPlay();
	pitcher.number = number;
	pitcher.name = "";
	pitcher.sport = softball ? SPORT.SOFTBALL : SPORT.BASEBALL;
	adoptCount(count);
	write(1);
	return true;
}

/** bands: "21:1,36:2,51:3,66:4": the pitch where rest goes up, and to how many days. */
export function setPitcher(name, limit, bands, sport, persist = true) {
	const nextName = name.slice(0, NAME_LEN);
	let changed = nextName !== pitcher.name || limit !== pitcher.limit || sport !== pitcher.sport;
	pitcher.name = nextName;
	pitcher.limit = limit;
	pitcher.sport = sport;
	if (typeof bands === "string" && bands !== bandsRaw) {
		bandsRaw = bands;
		changed = true;
		pitcher.bands = (bands ? bands.split(",") : []).map((part) => {
			const a = part.split(":");
			return { pitch: +a[0], days: +a[1] };
		}).sort((a, b) => a.pitch - b.pitch);
	}
	if (changed && persist) write(0);
}

/** Rest days a count would mean (pitch-count leagues). */
export const restDays = (pitches) => pitcher.bands.findLast((b) => pitches >= b.pitch)?.days ?? 0;

/** The next band above `count`, if any is left. */
export const nextBand = (count) => pitcher.bands.find((b) => b.pitch > count);

/** The current batter has crossed a band since their first pitch. */
export const bandCrossedMidBatter = () => !!play.batterOpen && pitcher.bands.some((b) => play.batterFirst < b.pitch && b.pitch <= play.count);

/** The pitcher has reached their limit for the day. */
export const atLimit = () => pitcher.limit > 0 && headline() >= pitcher.limit;

/** The number the big display shows: pitches, or innings in softball. */
export function headline() {
	return pitcher.sport === SPORT.SOFTBALL ? play.inningsPitched : play.count;
}
