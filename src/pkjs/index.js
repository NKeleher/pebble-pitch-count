// The phone's part: a proxy for the watch's fetch() calls to the relay, so
// the watch talks to Dugout Relief itself.
const moddableProxy = require("@moddable/pebbleproxy");
Pebble.addEventListener("ready", moddableProxy.readyReceived);
Pebble.addEventListener("appmessage", moddableProxy.appMessageReceived);
