// Dugout Relief on the wrist: the pitcher's count, kept in step with the app.
// Pebble Time 2 and Round 2 (Alloy). The Mound is the only screen; the menu
// opens over it. Every KB of code here costs about 2 KB of the watch's RAM:
// the bundle is loaded into it, and each function is an object once loaded.
import Button from "pebble/button";
import * as game from "game";
import * as link from "link";
import * as mound from "mound";

game.load();
mound.start();
link.start(mound.refresh);

// Short presses count; long Up is Undo, long Select In play, long Down the
// menu.
new Button({
	types: ["up", "select", "down"],
	single: true,
	long: { delay: 500 },
	onPush(down, type, recognizer) {
		if (!down) return;
		if (recognizer === "long") mound.longPress(type);
		else mound.click(type);
	},
});

// Back is ours too, so it can answer "not yet" to a prompt; it exits when
// there's nothing to dismiss. Back can't take a long press, so it has a
// Button of its own.
new Button({
	type: "back",
	single: true,
	onPush(down, type) {
		if (down) mound.click(type);
	},
});
