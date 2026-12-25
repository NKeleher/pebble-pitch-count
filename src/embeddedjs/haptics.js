// Every pitch is felt, so the coach needn't look; warnings are longer and
// cancel any tick still playing. At the limit the pattern comes back once
// after 20 s, until any press or tap says the coach has seen it.
import { cancel, ring } from "clock";
import Vibes from "pebble/vibes";

// As text: an array keeps 16 bytes of the watch's memory for each number.
const TICK = "30/30,90,30/60/120/120"; // ball, strike, foul, in play, hit by pitch
export const PAT = { UNDO: "30,60,30,60,30", NEAR: "80,120,80", BAND: "300,150,300", TIME: "100,100,100,100,400" };
const LIMIT = "500,200,500,200,500";

let repeat = null;
let ticksOn = localStorage.getItem("ticks") !== "0";

export function buzz(pattern) {
	// A new pattern is ignored while one runs: stop the old one first.
	Vibes.cancel();
	Vibes.pattern(pattern.split(",").map(Number));
}

export function setTicks(on) {
	if (on === ticksOn) return;
	ticksOn = on;
	try {
		localStorage.setItem("ticks", on ? "1" : "0");
	} catch {}
}

export function tick(type) {
	if (ticksOn) buzz(TICK.split("/")[type]);
}

export function limit() {
	buzz(LIMIT);
	acknowledge();
	repeat = ring(20000, () => buzz(LIMIT));
}

export function acknowledge() {
	cancel(repeat);
}
