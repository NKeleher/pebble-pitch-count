// The game as the watch keeps it: the current pitcher's count, the batter at
// the plate, outs and inning. Every pitch adds one to the count Dugout Relief
// sees; what kind of pitch it was stays here, where it marks where each batter
// started (Little League sets rest by the first pitch to the last batter).
//
// Pitches count only while we field. Three outs hands the game to our
// batters, and nothing counts until the coach takes the field again.
//
// A port of the C app's game.c, function for function. No screen, no clock
// but Date.now(), no storage but `store`: Node can run it in tests.

export const PITCH = Object.freeze({ BALL: 0, STRIKE: 1, FOUL: 2, IN_PLAY: 3, HIT_BY_PITCH: 4 });

// What a change led to, for the screen and the haptics.
export const EV = Object.freeze({
	NONE: 0,
	BATTER_DONE: 1 << 0,
	WALK: 1 << 1,
	STRIKEOUT: 1 << 2,
	ASK_OUT: 1 << 3, // a ball in play: ask whether it was an out
	THREE_OUTS: 1 << 4,
	IGNORED: 1 << 5, // we're batting: nothing counted
});

export const SPORT = Object.freeze({ BASEBALL: 0, SOFTBALL: 1 });

const MAX_BANDS = 6;
const NAME_LEN = 15; // characters
const COUNT_MAX = 999;
const UNDO_MAX = 12;
// Bump when the saved shape changes: older saves are then dropped, not misread.
const VERSION = 1;
const KEY = "game";

function freshPlay() {
	return {
		count: 0, // pitches by the current pitcher, this game
		batterFirst: 0, // pitch number of the current (or last) batter's first pitch; 0 none
		balls: 0,
		strikes: 0,
		outs: 0,
		inning: 1, // the innings we field, from 1
		inningsPitched: 0, // softball: innings this pitcher threw in
		batterOpen: false, // a batter has seen a pitch and is still up
		pitchedThisInning: false,
		batting: false, // our half at the plate: pitches don't count
		fieldedYet: false, // we've fielded this game (the first Take the field keeps inning 1)
	};
}

// What Dugout Relief says about the pitcher. limit 0: not heard yet.
function freshPitcher() {
	return { name: "", limit: 0, bands: [], sport: SPORT.BASEBALL, number: 0 };
}

let play = freshPlay();
let undoStack = [];
let pitcher = freshPitcher();
let changedAt = 0; // ms; 0 never

// localStorage on the watch; a Map-backed stand-in elsewhere (tests).
let store = globalThis.localStorage ?? {
	map: new Map(),
	getItem(k) { return this.map.has(k) ? this.map.get(k) : null; },
	setItem(k, v) { this.map.set(k, String(v)); },
	removeItem(k) { this.map.delete(k); },
};

/** For tests: a fresh store. */
export function useStore(s) {
	store = s;
}

function save() {
	changedAt = Date.now();
	store.setItem(KEY, JSON.stringify({ v: VERSION, play, undo: undoStack, pitcher, changedAt }));
}

function savePitcher() {
	store.setItem(KEY, JSON.stringify({ v: VERSION, play, undo: undoStack, pitcher, changedAt }));
}

export function load() {
	play = freshPlay();
	undoStack = [];
	pitcher = freshPitcher();
	changedAt = 0;
	let saved = null;
	try {
		saved = JSON.parse(store.getItem(KEY) ?? "null");
	} catch {
		saved = null;
	}
	if (!saved || saved.v !== VERSION) {
		store.removeItem(KEY);
		return;
	}
	play = { ...freshPlay(), ...saved.play };
	if (!play.inning) play.inning = 1;
	undoStack = Array.isArray(saved.undo) ? saved.undo.slice(-UNDO_MAX) : [];
	pitcher = { ...freshPitcher(), ...saved.pitcher };
	if (!Array.isArray(pitcher.bands)) pitcher.bands = [];
	changedAt = saved.changedAt || 0;
}

export const getPlay = () => play;
export const getPitcher = () => pitcher;

function pushUndo() {
	if (undoStack.length === UNDO_MAX) undoStack.shift();
	undoStack.push({ ...play });
}

function endBatter() {
	play.balls = 0;
	play.strikes = 0;
	play.batterOpen = false; // batterFirst keeps the last batter's start
}

function addOut() {
	if (play.outs < 3) play.outs++;
	return play.outs >= 3 ? EV.THREE_OUTS : EV.NONE;
}

export function pitch(type) {
	if (play.batting) return EV.IGNORED;
	pushUndo();
	play.fieldedYet = true;
	if (play.count < COUNT_MAX) play.count++;
	if (!play.batterOpen) {
		play.batterFirst = play.count;
		play.batterOpen = true;
	}
	if (!play.pitchedThisInning) {
		play.pitchedThisInning = true;
		play.inningsPitched++;
	}
	let ev = EV.NONE;
	switch (type) {
		case PITCH.BALL:
			if (++play.balls >= 4) {
				endBatter();
				ev = EV.BATTER_DONE | EV.WALK;
			}
			break;
		case PITCH.STRIKE:
			if (++play.strikes >= 3) {
				endBatter();
				ev = EV.BATTER_DONE | EV.STRIKEOUT | addOut();
			}
			break;
		case PITCH.FOUL:
			if (play.strikes < 2) play.strikes++;
			break;
		case PITCH.IN_PLAY:
			endBatter();
			ev = EV.BATTER_DONE | EV.ASK_OUT;
			break;
		case PITCH.HIT_BY_PITCH:
			endBatter();
			ev = EV.BATTER_DONE;
			break;
	}
	save();
	return ev;
}

/** An out with no pitch, or "yes" to Out? */
export function out() {
	if (play.batting) return EV.IGNORED;
	pushUndo();
	const ev = addOut();
	save();
	return ev;
}

/** A pitch counted by mistake; false at 0. */
export function minusOne() {
	if (play.count === 0) return false;
	pushUndo();
	play.count--;
	if (play.batterFirst > play.count) {
		// The pitch taken off was the batter's first: no batter has started.
		play.batterFirst = play.count;
		if (play.batterOpen && play.balls === 0 && play.strikes === 0) play.batterOpen = false;
	}
	save();
	return true;
}

/** Three outs: our batters are up. */
export function endFielding() {
	if (play.batting) return;
	pushUndo();
	play.batting = true;
	play.fieldedYet = true;
	play.outs = 0;
	endBatter();
	save();
}

export function takeField() {
	if (!play.batting) return;
	pushUndo();
	play.batting = false;
	// A team that bats first fields inning 1 next; everyone else moves on.
	if (play.fieldedYet) play.inning++;
	play.outs = 0;
	endBatter();
	play.pitchedThisInning = false;
	save();
}

// A new pitcher can't be undone: Dugout Relief may already have taken the
// change, and the two would then disagree about who is pitching.
function resetPitcherPlay() {
	play.count = 0;
	play.batterFirst = 0;
	play.batterOpen = false;
	play.inningsPitched = 0;
	play.pitchedThisInning = false;
	undoStack = [];
}

/** Also drops the undo history. The batter's balls and strikes carry over. */
export function newPitcher() {
	resetPitcherPlay();
	pitcher.number++;
	pitcher.name = ""; // Dugout Relief names them once it knows
	save();
}

export function newGame() {
	play = freshPlay();
	undoStack = [];
	pitcher.number++;
	pitcher.name = "";
	save();
}

/** Seconds since the game last changed, or -1 when it never has. */
export function idleSeconds() {
	return changedAt ? Math.floor((Date.now() - changedAt) / 1000) : -1;
}

/** A count, an out or an inning is in play: worth a "New game?". */
export function inProgress() {
	return play.count > 0 || play.inning > 1 || play.outs > 0 || play.batting;
}

export const canUndo = () => undoStack.length > 0;

export function undo() {
	if (!undoStack.length) return false;
	play = undoStack.pop();
	save();
	return true;
}

// Dugout Relief's view. Adopting its count drops the undo history, since the
// watch's earlier states no longer describe the pitcher's game. Both return
// true when something changed.
export function adoptCount(count) {
	count = Math.min(count, COUNT_MAX);
	if (count === play.count) return false;
	play.count = count;
	if (play.batterFirst > play.count) play.batterFirst = play.count;
	undoStack = [];
	save();
	return true;
}

/** Dugout Relief changed pitchers itself (on the phone). */
export function adoptPitcher(number, count) {
	if (number <= pitcher.number) return false;
	resetPitcherPlay();
	play.count = Math.min(count, COUNT_MAX);
	pitcher.number = number;
	pitcher.name = "";
	save();
	return true;
}

/** bands: "21:1,36:2,51:3,66:4": the pitch where rest goes up, and to how many days. */
export function setPitcher(name, limit, bands, sport) {
	if (typeof name === "string") pitcher.name = [...name].slice(0, NAME_LEN).join("");
	pitcher.limit = limit;
	pitcher.sport = sport;
	if (typeof bands === "string") {
		pitcher.bands = bands
			.split(",")
			.map((b) => b.split(":").map((n) => Number.parseInt(n, 10) || 0))
			.filter(([pitch]) => pitch > 0)
			.slice(0, MAX_BANDS)
			.map(([pitch, days]) => ({ pitch, days }))
			.sort((a, b) => a.pitch - b.pitch);
	}
	savePitcher();
}

/** Rest days a count would mean (pitch-count leagues). */
export function restDays(pitches) {
	let days = 0;
	for (const b of pitcher.bands) if (pitches >= b.pitch) days = b.days;
	return days;
}

/** The next band above `count`, or null when none is left. */
export function nextBand(count) {
	return pitcher.bands.find((b) => b.pitch > count) ?? null;
}

/** The highest band the current batter has crossed since their first pitch, or 0. */
export function bandCrossedMidBatter() {
	if (!play.batterOpen) return 0;
	let crossed = 0;
	for (const b of pitcher.bands) if (play.batterFirst < b.pitch && b.pitch <= play.count) crossed = b.pitch;
	return crossed;
}

/** The number the big display shows: pitches, or innings in softball. */
export function headline() {
	return pitcher.sport === SPORT.SOFTBALL ? play.inningsPitched : play.count;
}
