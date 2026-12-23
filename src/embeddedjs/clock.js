// All the app's timers, on one system timer. Use these, never setTimeout.
//
// On SDK 4.44, setting or clearing a timer while any timer is overdue leaves an
// extra system timer behind for good: ours, or the engine's own, every 100 ms.
// A slow draw or save is enough, and so is setTimeout in a timer's callback.
// The extras go off together, and at 32 the system closes the app, mid-game:
// with setTimeout, Round 2's emulator got there in 33 to 44 pitches. So: one
// timer, made once, repeating (never overdue while it runs), and moved as
// seldom as possible. The engine's can still leave one now and then.
import Time from "time";
import Timer from "timer";

const HOUR = 3600000;
let list = [], timer = null, timerAt = 0, busy = false;

// Milliseconds from now; ticks wrap, so | 0.
const until = (at) => (at - Time.ticks) | 0;

/** Milliseconds since `at`, a Time.ticks. For anything short, never Date.now():
 *  on SDK 4.44 it can drop back a second for up to 100 ms as each one turns. */
export const since = (at) => -until(at);

function arm() {
	let ms = HOUR;
	for (let i = 0; i < list.length; i++) ms = Math.min(ms, until(list[i].at));
	ms = Math.max(ms, 5);
	timerAt = Time.ticks + ms;
	if (timer) Timer.schedule(timer, ms, HOUR);
	else timer = Timer.set(fire, ms, HOUR);
}

function fire() {
	busy = true;
	const due = list.filter((t) => until(t.at) <= 0);
	list = list.filter((t) => !due.includes(t));
	for (let i = 0; i < due.length; i++) due[i].fn?.();
	busy = false;
	arm();
}

export function ring(ms, fn) {
	const t = { at: Time.ticks + ms, fn };
	list.push(t);
	if (!busy && (!timer || (until(timerAt) > 1 && ms < until(timerAt)))) arm();
	return t;
}

export function cancel(t) {
	if (!t) return;
	t.fn = null; // due at this same moment
	list = list.filter((x) => x !== t);
}
