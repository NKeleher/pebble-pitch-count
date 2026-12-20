// The C calls in src/c/natives.c, each with a safe answer when they fail.
// Text goes over a byte at a time: string arguments crash the FFI glue.

function call(fn, fallback) {
	try {
		return fn();
	} catch (e) {
		trace(`native call failed: ${e}\n`);
		return fallback;
	}
}

/** Tint the backlight (Pebble Time 2): 0xRRGGBB. White is the watch's own. */
export const lightColor = (rgb) => call(() => Natives.light_color(rgb));

export const quietTime = () => call(() => Natives.quiet_time() !== 0, false);

export const touchEnabled = () => call(() => Natives.touch_enabled() !== 0, true);

let lastGlance = "";

/** The line under the app's name in the launcher. */
export function glance(text) {
	if (text === lastGlance) return;
	lastGlance = text;
	call(() => {
		const bytes = new Uint8Array(ArrayBuffer.fromString(text)); // UTF-8, so names keep their accents
		for (let i = 0; i < bytes.length; i++) Natives.glance_put(i, bytes[i]);
		Natives.glance_show(bytes.length);
	});
}
