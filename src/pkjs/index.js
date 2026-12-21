// The phone's part: a proxy for the watch's fetch() calls to the relay, so
// the watch talks to Dugout Relief itself.
//
// The watch starts by saying "ready", and its first request goes out the
// moment the phone says it back. If that reply lands before the watch has
// heard its own "ready" was received, its outbox is still busy and the app
// aborts (output_begin failed, uncaught in Alloy). So the phone doesn't
// speak first: it answers the watch's "ready" a moment later, and only says
// it unasked if the watch's was missed (sent before this script started).
const moddableProxy = require("@moddable/pebbleproxy");
const READY = 15025;

let said = false;
let tries = 0;
function sayReady() {
	if (said) return;
	said = true;
	moddableProxy.sendAppMessage({ [READY]: 1 }, null, () => {
		said = false;
		if (++tries < 3) setTimeout(sayReady, 1000);
	});
}

Pebble.addEventListener("ready", () => setTimeout(sayReady, 3000));
Pebble.addEventListener("appmessage", (e) => {
	if (e.payload[READY] === undefined) return moddableProxy.appMessageReceived(e);
	setTimeout(sayReady, 500);
});
