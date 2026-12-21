// The phone's part: a proxy for the watch's fetch() calls to the relay, so
// the watch talks to Dugout Relief itself.
//
// The proxy says "ready" both when it starts and when the watch says it, and
// on a real phone the second can land as the watch sends its first request:
// the watch's outbox is busy and the app aborts (output_begin failed). So say
// it once, and again only if that one didn't reach the watch.
const moddableProxy = require("@moddable/pebbleproxy");
const READY = 15025;

let said = false;
let asked = false;
function sayReady() {
	if (said) return;
	said = true;
	moddableProxy.sendAppMessage({ [READY]: 1 }, null, () => {
		said = false;
		if (asked) sayReady();
	});
}

Pebble.addEventListener("ready", sayReady);
Pebble.addEventListener("appmessage", (e) => {
	if (e.payload[READY] === undefined) return moddableProxy.appMessageReceived(e);
	asked = true;
	sayReady();
});
