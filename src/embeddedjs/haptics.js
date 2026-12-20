// Every pitch is felt, so the coach needn't look; warnings are longer and
// cancel any tick still playing. At the limit the pattern comes back once
// after 20 s, until any press or tap says the coach has seen it.
import Vibes from "pebble/vibes";

const LIMIT_REPEAT_MS = 20000;
const TICKS_KEY = "ticks";

const TICK = [[30], [30, 90, 30], [60], [120], [120]]; // ball, strike, foul, in play, hit by pitch
const UNDO = [30, 60, 30, 60, 30];
const NEAR = [80, 120, 80];
const BAND = [300, 150, 300];
const LIMIT = [500, 200, 500, 200, 500];

let repeat = null;

function play(pattern) {
	// A new pattern is ignored while one runs: stop the old one first.
	Vibes.cancel();
	Vibes.pattern(pattern);
}

export function ticksOn() {
	return localStorage.getItem(TICKS_KEY) !== "0";
}

export function setTicks(on) {
	localStorage.setItem(TICKS_KEY, on ? "1" : "0");
}

export function tick(type) {
	if (ticksOn()) play(TICK[type] ?? TICK[0]);
}

export const undo = () => play(UNDO);
export const nearBand = () => play(NEAR);
export const band = () => play(BAND);

export function limit() {
	play(LIMIT);
	if (repeat) clearTimeout(repeat);
	repeat = setTimeout(() => {
		repeat = null;
		play(LIMIT);
	}, LIMIT_REPEAT_MS);
}

export function acknowledge() {
	if (repeat) {
		clearTimeout(repeat);
		repeat = null;
	}
}
