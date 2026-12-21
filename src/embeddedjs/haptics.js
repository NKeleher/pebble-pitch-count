// Every pitch is felt, so the coach needn't look; warnings are longer and
// cancel any tick still playing. At the limit the pattern comes back once
// after 20 s, until any press or tap says the coach has seen it.
import Vibes from "pebble/vibes";

const TICK = [[30], [30, 90, 30], [60], [120], [120]]; // ball, strike, foul, in play, hit by pitch
export const PAT = { UNDO: [30, 60, 30, 60, 30], NEAR: [80, 120, 80], BAND: [300, 150, 300] };
const LIMIT = [500, 200, 500, 200, 500];

let repeat = null;
let ticksOn = localStorage.getItem("ticks") !== "0";

export function buzz(pattern) {
	// A new pattern is ignored while one runs: stop the old one first.
	Vibes.cancel();
	Vibes.pattern(pattern);
}

export function setTicks(on) {
	const next = !!on;
	if (next === ticksOn) return;
	ticksOn = next;
	try {
		localStorage.setItem("ticks", next ? "1" : "0");
	} catch {}
}

export function tick(type) {
	if (ticksOn) buzz(TICK[type]);
}

export function limit() {
	buzz(LIMIT);
	acknowledge();
	repeat = setTimeout(() => buzz(LIMIT), 20000);
}

export function acknowledge() {
	if (repeat) clearTimeout(repeat); // Moddable's Timer.clear wants a timer
	repeat = null;
}
