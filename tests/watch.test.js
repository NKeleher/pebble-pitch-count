import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import vm from "node:vm";

function makeStorage(opts = {}) {
	const store = new Map();
	let failNext = opts.failNext ?? 0;
	return {
		store,
		reads: 0,
		writes: 0,
		setFailNext(n) {
			failNext = n;
		},
		getItem(k) {
			this.reads++;
			return store.get(k) ?? null;
		},
		setItem(k, v) {
			this.writes++;
			if (failNext > 0) {
				failNext--;
				throw new Error("QuotaExceededError");
			}
			store.set(k, String(v));
		},
	};
}

const ls = makeStorage();
// The link is saved as a list, in this order.
const LINK = ["seq", "acked", "appCount", "appTime", "id", "token", "code", "after", "lastPost", "applied", "pageInning", "pageSoftball", "pageEnded", "arms", "changes", "names", "limits"];
const savedLink = () => Object.fromEntries(JSON.parse(ls.getItem("link")).map((v, i) => [LINK[i], v]));
globalThis.localStorage = ls;
const game = await import("../src/embeddedjs/game.js");

test("game.js: our half, who's up through innings, undo and a new order", () => {
	const up = () => game.batters[game.play.up];
	game.newGame(true);
	game.setOrder("12,7,,4");
	game.pitch(game.PITCH.BALL);
	game.endFielding();
	assert.equal(up(), "12");
	game.step(1);
	assert.equal(up(), "7");
	game.step(-1);
	game.step(-1);
	assert.equal(up(), "4", "wraps round");
	game.step(1);
	game.step(1);

	// Field: the last out was #7's, so the batter with no number leads off.
	game.takeField();
	assert.equal(game.play.up, 2);
	// Pressed by mistake: #7 is still up.
	game.undo();
	assert.equal(game.play.batting, 1);
	assert.equal(up(), "7");
	// Batting undone: who's up stays for when we bat again.
	game.undo();
	assert.equal(game.play.batting, 0);
	assert.equal(up(), "7");

	// So does taking back the pitch before it.
	game.undo();
	assert.equal(game.play.count, 0);
	assert.equal(up(), "7");

	// Whoever is up stays up when the order changes, by number...
	game.setOrder("4,12,7,9");
	assert.equal(up(), "7");
	// ...and gone, it's whoever has the spot; past the end, the top.
	game.setOrder("4,12,9");
	assert.equal(up(), "9");
	game.setOrder("4,12");
	assert.equal(up(), "4");
	// Two with one number: the spot.
	game.step(1);
	game.setOrder("12,12,4");
	assert.equal(game.play.up, 1);

	// A pick taken back after our batters went on: they stay where they are.
	game.newGame(false);
	game.setPitcher("#12", 85, "", game.SPORT.BASEBALL);
	game.pickPitcher("7/85/0/");
	game.step(1);
	assert.equal(game.takeBackPick(), true);
	assert.equal(game.play.up, 1);

	// Another game starts at the top, whether or not the order changed.
	game.setOrder("4,12,7", true);
	assert.equal(up(), "4");
	game.step(1);
	game.setOrder("4,12,7", true);
	assert.equal(up(), "4");
	game.setOrder("12,12,4");
	game.step(1);
	assert.equal(game.play.up, 0, "#4 stayed up, then the top");
	game.step(1);

	// Kept through a restart.
	game.load();
	assert.equal(game.play.up, 1);
	assert.equal(game.batters.join(","), "12,12,4");
	game.setOrder("");
	assert.equal(game.batters.length, 0);

	// A game saved by 1.2.0, updated in the middle of it: its undo too.
	ls.setItem("game", JSON.stringify({ v: 2, p: [5, 4, 1, 0, 1, 2, 0, 1, 1, 0, 1], u: [[4, 4, 0, 0, 1, 2, 0, 1, 1, 0, 1]], r: ["#12", 85, "", 0, 3], t: 1 }));
	game.load();
	assert.equal(game.play.count, 5);
	assert.equal(game.play.inning, 2);
	assert.equal(game.play.up, 0);
	assert.equal(game.undo(), true);
	assert.equal(game.play.count, 4);
	assert.equal(game.play.balls, 0);
});

test("game.js: batting first, the inning is the phone's while we bat", () => {
	game.newGame(true);
	game.setOrder("12,7,4");
	// Fielding first after all: no one has batted.
	game.endFielding();
	game.takeField();
	assert.equal(game.play.up, 0);
	assert.equal(game.play.inning, 1);
	game.pitch(game.PITCH.BALL);

	// Batted around, back to the leadoff batter: they made the last out.
	game.newGame(true);
	game.endFielding();
	for (let i = 0; i < 3; i++) game.step(1);
	assert.equal(game.play.up, 0);
	game.takeField();
	assert.equal(game.play.up, 1);
	// A Next taken back: still no one has batted.
	game.newGame(true);
	game.endFielding();
	game.step(1);
	game.step(-1);
	game.takeField();
	assert.equal(game.play.up, 0);
	game.pitch(game.PITCH.BALL);

	// The phone goes to inning 2 first: we're up, and Field makes it inning 2.
	assert.equal(game.adoptInning(2, 1), true);
	assert.equal(game.play.batting, 1);
	assert.equal(game.lastInning(), 1);
	assert.equal(game.adoptInning(2, 1), false, "already there");
	game.takeField();
	assert.equal(game.play.inning, 2);
	// The phone's inning 2 only now, or again: we're already in the field.
	game.pitch(game.PITCH.BALL);
	const { count } = game.play;
	assert.equal(game.adoptInning(2, 1), false);
	assert.equal(game.play.batting, 0);
	assert.equal(game.play.count, count);
	game.undo();

	// The watch first: the phone's inning 3 changes nothing.
	game.pitch(game.PITCH.BALL);
	game.endFielding();
	game.step(1);
	assert.equal(game.adoptInning(3, 1), false);
	assert.equal(game.play.batting, 1);
	// Next inning undone on the phone: back in the field.
	assert.equal(game.adoptInning(2, -1), true);
	assert.equal(game.play.batting, 0);
	assert.equal(game.play.inning, 2);

	// Home: the phone's next inning takes the field, as Field does.
	game.endFielding();
	const { up } = game.play;
	assert.equal(game.adoptInning(3, 0), true);
	assert.equal(game.play.batting, 0);
	assert.equal(game.play.up, (up + 1) % 3);
});

// The Appstore finds our app (store/LISTING.md) by this: another makes a second app.
test("package.json: the Appstore app's UUID", () => {
	const { pebble } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
	assert.equal(pebble.uuid, "a4f1a98d-9fc9-4fd5-8bdb-73e7d3d45fc1");
});

test("game.js: 40-pitch game, walks, Ks, fouls, in-play, 3 outs, Little League rest threshold", () => {
	game.newGame(true);
	game.setPitcher("#12", 85, "21:1,36:2,51:3,66:4", game.SPORT.BASEBALL);
	const writesAfterSet = ls.writes;
	// Unchanged pitcher metadata skips flash write
	game.setPitcher("#12", 85, "21:1,36:2,51:3,66:4", game.SPORT.BASEBALL);
	assert.equal(ls.writes, writesAfterSet);

	// 4 balls -> walk resets batter
	for (let i = 0; i < 4; i++) assert.equal(game.pitch(game.PITCH.BALL), 0);
	assert.equal(game.play.count, 4);
	assert.equal(game.play.balls, 0);
	assert.equal(game.play.batterOpen, 0);

	// 2 strikes + 2 fouls stay at 2 strikes, 3rd strike -> K (1 out)
	game.pitch(game.PITCH.STRIKE);
	game.pitch(game.PITCH.STRIKE);
	game.pitch(game.PITCH.FOUL);
	game.pitch(game.PITCH.FOUL);
	assert.equal(game.play.strikes, 2);
	assert.equal(game.pitch(game.PITCH.STRIKE), 0);
	assert.equal(game.play.outs, 1);

	// In play -> ASK_OUT -> out (2 outs)
	assert.equal(game.pitch(game.PITCH.IN_PLAY), game.EV.ASK_OUT);
	assert.equal(game.out(), 0);
	assert.equal(game.play.outs, 2);

	// Strikeout for 3rd out -> THREE_OUTS
	game.pitch(game.PITCH.STRIKE);
	game.pitch(game.PITCH.STRIKE);
	assert.equal(game.pitch(game.PITCH.STRIKE), game.EV.THREE_OUTS);
	game.endFielding();
	assert.equal(game.play.batting, 1);
	assert.equal(game.pitch(game.PITCH.BALL), 0); // ignored while batting
	game.takeField();
	assert.equal(game.play.inning, 2);

	// Reach pitch 20 (batter starts at 20), next pitch 21 crosses 21-pitch band mid-batter
	while (game.play.count < 19) game.pitch(game.PITCH.IN_PLAY);
	game.pitch(game.PITCH.BALL); // pitch 20, batterFirst = 20
	assert.equal(game.bandCrossedMidBatter(), false);
	game.pitch(game.PITCH.BALL); // pitch 21, still same batter
	assert.equal(game.bandCrossedMidBatter(), true);
	assert.equal(game.restDays(game.play.batterFirst), 0);

	assert.equal(game.atLimit(), false);

	// Finish to 40 pitches
	while (game.play.count < 40) game.pitch(game.PITCH.BALL);
	assert.equal(game.play.count, 40);
	assert.equal(game.restDays(40), 2);
	assert.equal(game.nextBand(40).pitch, 51);
	game.adoptCount(85);
	assert.equal(game.atLimit(), true);
	game.newGame(true);
	assert.equal(game.atLimit(), false, "no limit, none reached");
});

test("game.js: a run alone is a game under way, and theirs says we fielded", () => {
	game.newGame(true);
	assert.equal(game.inProgress(), false);
	game.run();
	assert.equal(game.inProgress(), true);
	game.endFielding();
	game.takeField();
	assert.equal(game.play.inning, 2);

	// Taken back, we're batting first: inning 1 is next.
	game.newGame(true);
	game.run();
	game.undo();
	game.endFielding();
	game.takeField();
	assert.equal(game.play.inning, 1);
});

test("game.js: runs for whoever is at bat, undone, kept through a pick, and from Dugout Relief", () => {
	game.newGame(true);
	assert.equal(game.score(), "0-0");
	game.run();
	assert.equal(game.score(), "0-1", "in the field: theirs");
	game.pitch(game.PITCH.BALL);
	game.endFielding();
	game.run();
	assert.equal(game.score(), "1-1", "at bat: ours");
	game.undo();
	assert.equal(game.score(), "0-1");

	// A run since a pick stays when the pick is taken back.
	game.pickPitcher("7/85/0/21:1,36:2");
	game.adoptScore("0-1"); // our own, back again: the pick can still be taken back
	game.run();
	game.undo();
	assert.equal(game.takeBackPick(), true);
	assert.equal(game.score(), "0-1");

	// Saved, and an older save has none.
	game.load();
	assert.equal(game.score(), "0-1");
	const saved = JSON.parse(ls.getItem("game"));
	ls.setItem("game", JSON.stringify({ ...saved, p: saved.p.split(",").slice(0, 13).join(","), u: [] }));
	game.load();
	assert.equal(game.score(), "0-0");

	// Dugout Relief's: ours from before can't be undone back over it.
	game.run();
	game.adoptScore("12-10");
	assert.equal(game.score(), "12-10");
	assert.equal(game.undo(), false);
	game.newGame(true);
	assert.equal(game.score(), "0-0");
});

// The same cases as dugout-relief's scripts/check-game-clock.mjs.
test("game.js: one time limit at a time, each warning once", () => {
	const start = 1_800_000_000, at = (min) => start + min * 60;
	const limits = (noNew, stop, ...warn) => [noNew && at(noNew), stop && at(stop), warn.join()].join();
	const said = (l) => {
		const out = [];
		for (let m = 1; m <= 130; m++) {
			const due = game.timeLeft(l, at(m - 1), at(m))[1];
			if (due) out.push(`${m}: ${due}`);
		}
		return out;
	};
	const both = limits(105, 120, 30, 15, 5);
	assert.deepEqual(said(both), [
		"75: No new inning in 30 min",
		"90: No new inning in 15 min",
		"100: No new inning in 5 min",
		"105: No new inning",
		"115: Hard stop in 5 min",
		"120: Time's up",
	]);
	assert.deepEqual(said(limits("", 60, 10)), ["50: Hard stop in 10 min", "60: Time's up"]);
	assert.deepEqual(said(limits(20, "")), ["20: No new inning"], "no warnings ticked");
	assert.deepEqual(said(""), []);
	assert.equal(game.timeLeft(both, at(70), at(93))[1], "No new inning in 12 min", "two missed: said as of now");
	assert.equal(game.timeLeft(both, at(70), at(107))[1], "No new inning");
	const shows = (l, m) => game.timeLeft(l, at(m), at(m))[0];
	assert.equal(shows(both, 0), "105 min");
	assert.equal(shows(both, 105), "Last inning · 15 min");
	assert.equal(shows(limits("", 60), 45), "Stop 15 min");
	assert.equal(shows(both, 121), "Time's up");
	assert.equal(shows(limits(1, ""), 9), "Last inning");
	assert.equal(shows("", 0), undefined);
});

test("game.js: batting first keeps inning 1, undo/minusOne, offline newGame clears limits", () => {
	game.newGame(true);
	game.setPitcher("#7", 6, "", game.SPORT.SOFTBALL);
	game.endFielding(); // bat top of 1st before fielding
	game.takeField();
	assert.equal(game.play.inning, 1);

	game.pitch(game.PITCH.STRIKE);
	assert.equal(game.headline(), 1); // 1 inning pitched in softball
	assert.equal(game.minusOne(), true);
	assert.equal(game.play.count, 0);
	assert.equal(game.minusOne(), false);
	assert.equal(game.undo(), true);
	assert.equal(game.play.count, 1);

	// Offline newGame clears stale limits & bands
	game.newGame(true);
	assert.equal(game.pitcher.limit, 0);
	assert.deepEqual(game.pitcher.bands, []);
	assert.equal(game.pitcher.sport, game.SPORT.BASEBALL);
});

test("game.js: a new game's first pitcher is no new pitcher, unless Dugout Relief must hear of it", () => {
	game.newGame(true);
	game.newPitcher();
	assert.equal(game.pitcher.number, 1);
	game.newGame(true);
	assert.equal(game.pitcher.number, 0);
	game.newPitcher();
	game.newGame(false);
	assert.equal(game.pitcher.number, 2);
});

test("game.js: adoptCount and adoptPitcher clamp negative/float values; load() writes nothing and quota fallback preserves count", () => {
	game.newGame(true);
	game.setPitcher("#12", 85, "21:1,36:2", game.SPORT.BASEBALL);
	game.pitch(game.PITCH.BALL);
	assert.equal(game.adoptCount(-5), true);
	assert.equal(game.play.count, 0);
	assert.equal(game.adoptCount(14.9), true);
	assert.equal(game.play.count, 14);
	assert.equal(game.adoptPitcher(game.pitcher.number + 1, -3), true);
	assert.equal(game.play.count, 0);

	// Quota error drops undoStack and retries without throwing
	game.pitch(game.PITCH.STRIKE);
	game.pitch(game.PITCH.STRIKE);
	ls.setFailNext(1);
	assert.doesNotThrow(() => game.pitch(game.PITCH.BALL));
	assert.equal(game.play.count, 3);
	const saved = JSON.parse(ls.store.get("game"));
	assert.equal(saved.p.split(",")[0], "3");
	assert.deepEqual(saved.u, []);

	// load() does not write back to localStorage
	const w0 = ls.writes;
	game.load();
	assert.equal(ls.writes, w0);
	assert.equal(game.play.count, 3);
});

test("pkjs: sayReady keeps retrying past 3 failures and fit() never overflows 2 KB inbox", () => {
	const src = readFileSync(new URL("../src/pkjs/index.js", import.meta.url), "utf8");
	const listeners = {};
	const sent = [];
	const timeouts = [];
	let failSends = 4;

	class FakeXHR {
		open(m, u) {
			this.m = m;
			this.u = u;
		}
		setRequestHeader() {}
		send() {
			FakeXHR.last = this;
		}
	}

	const sandbox = {
		Pebble: {
			addEventListener(ev, fn) {
				listeners[ev] = fn;
			},
			sendAppMessage(payload, ok, err) {
				if (failSends > 0) {
					failSends--;
					err();
				} else {
					sent.push(payload);
					ok();
				}
			},
		},
		XMLHttpRequest: FakeXHR,
		setTimeout(fn, ms) {
			timeouts.push({ fn, ms });
		},
	};
	vm.runInNewContext(src, sandbox);

	// Trigger ready -> fails 4 times -> 5th attempt succeeds (would have stopped at 3 before)
	listeners.ready();
	while (timeouts.length && sent.length === 0) timeouts.shift().fn();
	assert.equal(sent.length, 1);
	assert.deepEqual(JSON.parse(sent[0].res), { n: 0 });

	// Non-2xx 4 KB HTML body is dropped cleanly
	listeners.appmessage({ payload: { req: JSON.stringify({ n: 1, m: "GET", u: "https://dugoutrelief.com/api/v1/watch/x" }) } });
	FakeXHR.last.status = 502;
	FakeXHR.last.responseText = "<html>" + "x".repeat(4000) + "</html>";
	FakeXHR.last.onload();
	const r1 = JSON.parse(sent.at(-1).res);
	assert.equal(r1.s, 502);
	assert.equal(r1.b, "");

	// 20-message poll trims to newest message and stays under 2048 B serialized
	const bigPoll = {
		latest: 20,
		messages: Array.from({ length: 20 }, (_, i) => ({ seq: i + 1, body: { total: i + 1, limit: 85, uniform: "12", bands: "21:1,36:2,51:3,66:4" } })),
	};
	listeners.appmessage({ payload: { req: JSON.stringify({ n: 2, m: "GET", u: "https://dugoutrelief.com/api/v1/watch/x" }) } });
	FakeXHR.last.status = 200;
	FakeXHR.last.responseText = JSON.stringify(bigPoll);
	FakeXHR.last.onload();
	const raw2 = sent.at(-1).res;
	assert.ok(Buffer.byteLength(raw2, "utf8") < 2048, `reply ${raw2.length} exceeds 2 KB inbox`);
	const r2 = JSON.parse(raw2);
	assert.equal(JSON.parse(r2.b).messages.length, 1);
	assert.equal(JSON.parse(r2.b).messages[0].seq, 20);

	// Only the newest goes to the watch, but a game that ended before it still
	// ended, unless the next one is under way.
	const newest = (...bodies) => {
		listeners.appmessage({ payload: { req: JSON.stringify({ n: 3, m: "GET", u: "https://dugoutrelief.com/api/v1/watch/x" }) } });
		FakeXHR.last.status = 200;
		FakeXHR.last.responseText = JSON.stringify({ latest: 9, messages: bodies.map((body, i) => ({ seq: i + 1, body })) });
		FakeXHR.last.onload();
		const { messages } = JSON.parse(JSON.parse(sent.at(-1).res).b);
		assert.equal(messages.length, Math.min(1, bodies.length));
		return messages[0]?.body;
	};
	const arms = "123/85/100/21:1,36:2,51:3,66:4;".repeat(8).slice(0, -1);
	assert.deepEqual(newest({ live: true, arms }, { live: false, ended: true }, { live: true, arms }, { live: false }), { live: false, ended: true });
	assert.deepEqual(newest({ live: false, ended: true }, { live: true, total: 0 }), { live: true, total: 0 });
	assert.deepEqual(newest({ live: false }), { live: false });
	assert.equal(newest(), undefined);

	// The phone gives up just before the watch does: 35 s for a poll, 10 s else.
	for (const [m, watchMs] of [["GET", 35000], ["POST", 10000], ["DELETE", 10000]]) {
		listeners.appmessage({ payload: { req: JSON.stringify({ n: 4, m, u: "https://dugoutrelief.com/api/v1/watch/x" }) } });
		assert.ok(FakeXHR.last.timeout < watchMs && FakeXHR.last.timeout >= watchMs - 2000, `${m}: ${FakeXHR.last.timeout}`);
	}

	// Bytes, not characters: accents and escaped quotes count for more.
	const reply = (text) => {
		listeners.appmessage({ payload: { req: JSON.stringify({ n: 5, m: "GET", u: "https://dugoutrelief.com/api/v1/watch/x" }) } });
		FakeXHR.last.status = 200;
		FakeXHR.last.responseText = text;
		FakeXHR.last.onload();
		const raw = sent.at(-1).res;
		assert.ok(Buffer.byteLength(raw, "utf8") <= 1900, `${Buffer.byteLength(raw, "utf8")} bytes`);
		return JSON.parse(raw).b;
	};
	const some = JSON.stringify({ names: "12=Zoë;7=José" });
	assert.equal(reply(some), some);
	assert.equal(reply(JSON.stringify({ names: "é".repeat(1000) })), "", "under 1100 characters, over 1900 bytes");
	assert.equal(reply(JSON.stringify(Array(270).fill("é"))), "", "accents and quotes");
	assert.equal(reply("x".repeat(1101)), "");
});

test("game.js: the at-bat goes to Dugout Relief and comes back, home and away", () => {
	const B = game.PITCH.BALL, S = game.PITCH.STRIKE;
	const now = () => [game.atBat(), game.inning()];
	game.setOrder("");
	game.newGame(true);
	assert.deepEqual(now(), ["0/0/0/0/99", 1], "no order: no one it knows");
	game.setOrder("12,7,,4");
	game.adoptCount(10);
	// Home: we field first. Its pitches move ours, and Undo stops there.
	game.pitch(B);
	assert.equal(game.adoptPlay("0/1/0/0/0", 1), 0, "our own come back: nothing new");
	assert.equal(game.undo(), true, "and Undo is kept");
	assert.equal(game.adoptPlay("0/2/1/0/0", 1), 1);
	assert.equal(game.undo(), false);
	game.adoptCount(13);
	assert.equal(game.adoptPlay("0/2/2/0/0", 1), 1);
	assert.equal(game.play.batterFirst, 8, "the same batter keeps their first pitch");
	game.adoptCount(14);
	assert.equal(game.adoptPlay("0/0/0/1/0", 1), 1);
	assert.equal(game.play.batterOpen, 0);
	game.adoptCount(16);
	assert.equal(game.adoptPlay("0/1/1/1/0", 1), 1);
	assert.equal(game.play.batterFirst, 15, "another batter came up two pitches ago");
	// Its sides: we bat, in the same inning; then take the field in the next.
	assert.equal(game.adoptPlay("1/0/0/0/0", 1), 3);
	assert.deepEqual(now(), ["1/0/0/0/0", 1]);
	game.step(1);
	assert.equal(game.atBat(), "1/0/0/0/1");
	assert.equal(game.adoptPlay("1/0/0/0/3", 1), 1, "who's up alone");
	game.takeField();
	assert.deepEqual(now(), ["0/0/0/0/0", 2], "the next one leads off");
	assert.equal(game.adoptPlay("0/0/0/0/0", 4), 2, "the inning alone");
	assert.equal(game.adoptPlay("1/0/0/0/0", 3), 3, "and back");
	assert.deepEqual(now(), ["1/0/0/0/0", 3]);

	// Away: batting starts the inning.
	game.newGame(true);
	game.adoptPlay("1/0/0/0/0", 1, true);
	assert.deepEqual(now(), ["1/0/0/0/0", 1]);
	game.takeField();
	assert.deepEqual(now(), ["0/0/0/0/0", 1], "no one batted: the top still leads off");
	game.pitch(S);
	game.endFielding();
	assert.deepEqual(now(), ["1/0/0/0/0", 2]);
	assert.equal(game.lastInning(), 1);
	game.takeField();
	assert.deepEqual(now(), ["0/0/0/0/1", 2]);
	assert.equal(game.adoptPlay("1/0/0/0/2", 5, true), 3);
	assert.equal(game.play.inning, 4, "the last one we fielded");
	assert.equal(game.adoptPlay("0/0/0/0/3", 5, true), 3);
	assert.equal(game.play.inning, 5);
	game.load();
	game.endFielding();
	assert.equal(game.inning(), 6, "a restart keeps that we bat first");

	// Batting first after all, chosen here before a pitch.
	game.newGame(true);
	game.endFielding();
	assert.equal(game.inning(), 1);
	game.takeField();
	game.pitch(B);
	game.endFielding();
	assert.equal(game.inning(), 2);

	// The batter's first pitch, when more than one came at once. A walk, then
	// two balls: another batter, though neither number went down.
	const heard = (count, play) => {
		const added = count - game.play.count;
		game.adoptCount(count);
		return game.adoptPlay(play, 1, false, added);
	};
	game.newGame(true);
	heard(20, "0/1/0/0/0");
	assert.equal(game.play.batterFirst, 20);
	assert.equal(heard(25, "0/2/0/0/0"), 1);
	assert.equal(game.play.batterFirst, 24);
	heard(29, "0/2/0/0/0");
	assert.equal(game.play.batterFirst, 28, "the same count again, on another batter");
	// Fouls with two strikes, one at a time: the same batter, and quiet.
	heard(31, "0/2/2/0/0");
	assert.equal(heard(32, "0/2/2/0/0"), 1);
	assert.equal(heard(33, "0/2/2/0/0"), 1);
	assert.equal(game.play.batterFirst, 28);
	heard(34, "0/3/2/0/0");
	heard(33, "0/2/2/0/0");
	assert.equal(game.play.batterFirst, 28, "a ball undone there keeps it");
	assert.equal(heard(40, "0/2/2/0/0"), 0, "a typed count is a correction, not a pitch");
	heard(41, "0/0/0/1/0");
	const first = game.play.batterFirst;
	heard(41, "1/1/1/0/0");
	assert.equal(game.play.batterFirst, first, "a count at our bat isn't our pitcher's");

	// We bat first, said with an at-bat that's no news: kept through a restart.
	game.newGame(true);
	game.pitch(B);
	assert.equal(game.adoptPlay(game.atBat(), 1, true), 0);
	game.load();
	game.endFielding();
	assert.equal(game.inning(), 2);

	// A place past our order is left alone.
	game.newGame(true);
	game.setOrder("");
	assert.equal(game.adoptPlay("0/1/0/0/0", 1), 1);
	game.pitch(B);
	assert.equal(game.adoptPlay("0/2/0/0/0", 1), 0, "without an order too, our own is no news");
	assert.equal(game.undo(), true);
	game.adoptPlay("1/0/0/0/6", 1);
	assert.equal(game.play.up, 0);
});

test("game.js: adoptInning (forward, backward, same-inning) and softball innings adoption", () => {
	game.newGame(true);
	game.setPitcher("#12", 85, "21:1,36:2", game.SPORT.BASEBALL);
	game.pitch(game.PITCH.BALL);
	game.pitch(game.PITCH.STRIKE);
	// Same inning keeps live count and batter state intact
	assert.equal(game.adoptInning(1), false);
	assert.equal(game.play.balls, 1);
	assert.equal(game.play.strikes, 1);

	// Forward inning change resets outs/batting/batter
	game.endFielding();
	assert.equal(game.play.batting, 1);
	assert.equal(game.adoptInning(3), true);
	assert.equal(game.play.inning, 3);
	assert.equal(game.play.batting, 0);
	assert.equal(game.play.outs, 0);

	// Backward edit works and clamps invalid values
	assert.equal(game.adoptInning(2), true);
	assert.equal(game.play.inning, 2);
	assert.equal(game.adoptInning(0), true);
	assert.equal(game.play.inning, 1);

	// Softball: adoptCount updates inningsPitched (headline + innings left), inProgress, and inning flags
	game.newGame(true);
	game.setPitcher("#7", 6, "", game.SPORT.SOFTBALL);
	assert.equal(game.inProgress(), false);
	assert.equal(game.adoptCount(2), true);
	assert.equal(game.headline(), 2);
	assert.equal(game.inProgress(), true);
	assert.equal(game.play.fieldedYet, 1);
	assert.equal(game.play.pitchedThisInning, 0);

	// Partial softball total marks pitchedThisInning so the next pitch does not double-count
	assert.equal(game.adoptCount(2.3333), true);
	assert.equal(game.headline(), 3);
	assert.equal(game.play.pitchedThisInning, 1);
	game.pitch(game.PITCH.STRIKE);
	assert.equal(game.headline(), 3);

	// After adoptInning clears pitchedThisInning, re-importing the same partial total reconciles it
	assert.equal(game.adoptInning(3), true);
	assert.equal(game.play.pitchedThisInning, 0);
	assert.equal(game.adoptCount(2.3333), false);
	assert.equal(game.play.pitchedThisInning, 1);
	game.pitch(game.PITCH.BALL);
	assert.equal(game.headline(), 3);

	// Reducing to an integer count resets pitchedThisInning
	assert.equal(game.adoptCount(1), true);
	assert.equal(game.headline(), 1);
	assert.equal(game.play.pitchedThisInning, 0);

	// Softball pitching change with partial total sets inningsPitched, fieldedYet, and pitchedThisInning
	game.newGame(true);
	game.setPitcher("#8", 6, "", game.SPORT.SOFTBALL);
	assert.equal(game.adoptPitcher(game.pitcher.number + 1, 2.3333, true), true);
	assert.equal(game.headline(), 3);
	assert.equal(game.inProgress(), true);
	assert.equal(game.play.fieldedYet, 1);
	assert.equal(game.play.pitchedThisInning, 1);
	assert.equal(game.play.count, 0);
	game.pitch(game.PITCH.STRIKE);
	assert.equal(game.headline(), 3);
	game.endFielding();
	game.takeField();
	assert.equal(game.play.inning, 2);

	// resetGame clears play, undoStack, changedAt, and pitcher.number (and limits when requested)
	game.resetGame(false);
	assert.equal(game.inProgress(), false);
	assert.equal(game.changedAt, 0);
	assert.equal(game.pitcher.number, 0);
	assert.equal(game.pitcher.limit, 6);
	assert.equal(game.undo(), false);
	game.resetGame(true);
	assert.equal(game.pitcher.limit, 0);
	assert.equal(game.pitcher.sport, game.SPORT.BASEBALL);
});

test("clock.js: many timers on one system timer, never moved once due", async () => {
	let sys = null, made = 0;
	globalThis.__ticks = 0;
	const move = (first, repeat) => {
		assert.ok(!sys.at || sys.at > globalThis.__ticks, "not moved once due");
		assert.ok(first > 0 && repeat > 0);
		sys.at = globalThis.__ticks + first;
		sys.repeat = repeat;
	};
	globalThis.__Timer = {
		set(fn, first, repeat) {
			made++;
			sys = { fn };
			move(first, repeat);
			return sys;
		},
		schedule: (_t, first, repeat) => move(first, repeat),
	};
	const js = (code) => ({ url: `data:text/javascript,${code}//clock`, shortCircuit: true });
	const hooks = registerHooks({
		resolve: (s, c, next) =>
			s === "time" ? js("export default { get ticks() { return globalThis.__ticks | 0; } };") : s === "timer" ? js("export default globalThis.__Timer;") : next(s, c),
	});
	const run = (ms) => {
		const end = globalThis.__ticks + ms;
		while (sys && sys.at <= end) {
			globalThis.__ticks = Math.max(globalThis.__ticks, sys.at);
			sys.at += sys.repeat; // as Moddable does, before the callback
			sys.fn();
		}
		globalThis.__ticks = end;
	};
	try {
		const { ring, cancel, since } = await import("../src/embeddedjs/clock.js?own");
		const rang = [];
		ring(100, () => rang.push("b"));
		ring(20, () => rang.push("a"));
		const gone = ring(50, () => rang.push("never"));
		ring(30, () => ring(30, () => rang.push("set by another"))); // at 60
		cancel(gone);
		run(200);
		assert.deepEqual(rang, ["a", "set by another", "b"]);

		// Two due together, the first cancelling the second.
		let second;
		ring(10, () => cancel(second));
		second = ring(10, () => rang.push("never"));
		run(50);
		assert.equal(rang.length, 3);

		// Set after a slow save, with one overdue: the overdue one sees to both.
		ring(10, () => rang.push("overdue"));
		globalThis.__ticks += 25;
		ring(5, () => rang.push("after it"));
		run(40);
		assert.deepEqual(rang.slice(3), ["overdue", "after it"]);

		// The watch's ticks pass 2^31.
		globalThis.__ticks = 2 ** 31 - 10;
		sys.at = globalThis.__ticks + 5;
		run(6);
		const before = globalThis.__ticks - 100;
		ring(40, () => rang.push("past the wrap"));
		run(60);
		assert.equal(since(before), 160);
		assert.equal(rang.at(-1), "past the wrap");
		assert.equal(made, 1);
	} finally {
		hooks.deregister();
	}
});

test("link.js: page inning changes (baseball + softball + offline heard race)", async () => {
	// Resolve Alloy bare specifiers and mock Pebble runtime globals for link.js.
	const origSetTimeout = globalThis.setTimeout;
	const trackedTimers = new Set();
	globalThis.setTimeout = (fn, ms, ...args) => {
		const t = origSetTimeout((...a) => {
			trackedTimers.delete(t);
			fn(...a);
		}, ms, ...args);
		trackedTimers.add(t);
		if (typeof t?.unref === "function") t.unref();
		return t;
	};
	const bareMap = {
		time: "data:text/javascript,export default { get ticks() { return Math.round(performance.now()); } };",
		timer: `data:text/javascript,${encodeURIComponent("let id, f; export default { set(fn, ms) { f = fn; id = setTimeout(f, ms); return 1; }, schedule(_t, ms) { clearTimeout(id); id = setTimeout(f, ms); } };")}`,
		clock: new URL("../src/embeddedjs/clock.js", import.meta.url).href,
		game: new URL("../src/embeddedjs/game.js", import.meta.url).href,
		haptics: new URL("../src/embeddedjs/haptics.js", import.meta.url).href,
	};
	let phoneHooks = null;
	let reconnected = null;
	const sentReqs = [];
	globalThis.trace = () => {};
	globalThis.watch = {
		connected: { pebblekit: true },
		addEventListener(name, fn) {
			if (name === "connected") reconnected = fn;
		},
	};
	globalThis.__mockPebbleMessage = class FakeMessage {
		constructor(opts) {
			phoneHooks = opts;
			queueMicrotask(() => opts.onWritable?.());
		}
		read() {
			return new Map([["res", this._res]]);
		}
		write(map) {
			const req = JSON.parse(map.get("req"));
			sentReqs.push(req);
			queueMicrotask(() => phoneHooks.onWritable?.());
			globalThis.__onWatchReq?.(req, (status, body) => {
				this._res = JSON.stringify({ n: req.n, s: status, b: body ? JSON.stringify(body) : "" });
				phoneHooks.onReadable.call(this);
			});
		}
	};
	globalThis.__mockPebbleVibes = { cancel() {}, pattern() {} };

	const hooks = registerHooks({
		resolve(specifier, context, nextResolve) {
			if (specifier in bareMap) return { url: bareMap[specifier], shortCircuit: true };
			if (specifier === "pebble/message") return { url: "data:text/javascript,export default globalThis.__mockPebbleMessage;", shortCircuit: true };
			if (specifier === "pebble/vibes") return { url: "data:text/javascript,export default globalThis.__mockPebbleVibes;", shortCircuit: true };
			return nextResolve(specifier, context);
		},
	});

	try {
		// Seed a claimed link so poll() starts immediately on GET messages: as
		// 1.3.1 saved it, which an update must still read.
		ls.setItem("link", JSON.stringify({ seq: 0, acked: 0, appCount: 0, appTime: 0, id: "L1", token: "T1", code: "", after: 0, lastPost: 0, applied: 0, pageInning: 0, pageSoftball: -1, pageEnded: 0, arms: "", changes: "", names: "9=Zed" }));
		game.newGame(true);
		const pNo = game.pitcher.number;

		const inbox = [];
		let relaySeq = 0;
		let waitReply = null;
		const pushFromPage = (body) => {
			inbox.push({ seq: ++relaySeq, body });
			if (waitReply) {
				const fn = waitReply;
				waitReply = null;
				fn(200, { latest: relaySeq, paired: true, messages: inbox.splice(0) });
			}
		};

		const postedToRelay = [];
		globalThis.__onWatchReq = (req, reply) => {
			if (req.m === "POST") {
				const body = JSON.parse(req.b);
				const seq = ++relaySeq;
				postedToRelay.push({ seq, body });
				reply(200, { seq });
			} else if (req.m === "GET") {
				if (inbox.length) reply(200, { latest: relaySeq, paired: true, messages: inbox.splice(0) });
				else waitReply = reply;
			}
		};

		const newsLog = [];
		const link = await import("../src/embeddedjs/link.js");
		const waitFor = async (pred) => {
			for (let i = 0; i < 60; i++) {
				if (pred()) return;
				await new Promise((r) => origSetTimeout(r, 10));
			}
			assert.fail("timed out waiting for watch state");
		};
		link.start((n) => {
			if (n) newsLog.push(n);
		});
		assert.equal(link.nameOf("9"), "Zed", "read from 1.3.1's save");

		// 1. Page sends initial baseball state at inning 1, count 10
		pushFromPage({ live: true, pitcherNo: pNo, inning: 1, total: 10, uniform: "12", limit: 85, bands: "21:1,36:2", sport: "baseball" });
		await waitFor(() => game.play.count === 10 && game.play.inning === 1);

		// 2. Page changes inning forward (1 -> 2) and backward (2 -> 1)
		pushFromPage({ live: true, pitcherNo: pNo, inning: 2, total: 10, uniform: "12", limit: 85, bands: "21:1,36:2", sport: "baseball" });
		await waitFor(() => game.play.inning === 2);
		assert.equal(newsLog.at(-1), link.NEWS.INNING);
		pushFromPage({ live: true, pitcherNo: pNo, inning: 1, total: 10, uniform: "12", limit: 85, bands: "21:1,36:2", sport: "baseball" });
		await waitFor(() => game.play.inning === 1);

		// 3. Watch advances locally to inning 2; unchanged page echo (inning: 1) does NOT snap watch back
		game.endFielding();
		game.takeField();
		assert.equal(game.play.inning, 2);
		pushFromPage({ live: true, pitcherNo: pNo, inning: 1, total: 10, uniform: "12", limit: 85, bands: "21:1,36:2", sport: "baseball" });
		await new Promise((r) => origSetTimeout(r, 40));
		assert.equal(game.play.inning, 2);

		// 4. Offline race: watch goes offline, counts 2 pitches (10 -> 12), page changes inning to 3
		globalThis.watch.connected.pebblekit = false;
		game.pitch(game.PITCH.BALL);
		link.changed();
		game.pitch(game.PITCH.BALL);
		link.changed();
		assert.equal(game.play.count, 12);
		// Page queues inning 3 while watch is offline (older relaySeq than watch's upcoming POST)
		pushFromPage({ live: true, pitcherNo: pNo, inning: 3, total: 10, uniform: "12", limit: 85, bands: "21:1,36:2", sport: "baseball" });
		// Watch comes back online: POST lands at newer relaySeq, poll receives older inning-3 message
		globalThis.watch.connected.pebblekit = true;
		link.changed(); // nudge sendLatest immediately
		await waitFor(() => game.play.inning === 3 && postedToRelay.some((p) => p.body.count === 12));
		// Watch adopted inning 3 AND did not lose its 2 offline pitches!
		assert.equal(game.play.count, 12);
		// If the page also edited count (heard < pageChange), its newer snapshot overwrites watch count
		pushFromPage({ live: true, pitcherNo: pNo, inning: 3, total: 14, uniform: "12", limit: 85, bands: "21:1,36:2", sport: "baseball" });
		await waitFor(() => game.play.count === 14);

		// 5. Softball: page moves to inning 4 with partial total (2.3333 -> 3 of 6) on pitcher change;
		// pitchedThisInning is reconciled even though adoptInning ran after adoptPitcher.
		pushFromPage({ live: true, pitcherNo: pNo + 1, inning: 4, total: 2.3333, uniform: "7", limit: 6, bands: "", sport: "softball" });
		await waitFor(() => game.pitcher.sport === game.SPORT.SOFTBALL && game.play.inning === 4 && game.headline() === 3);
		assert.equal(game.play.pitchedThisInning, 1);
		game.pitch(game.PITCH.STRIKE);
		assert.equal(game.headline(), 3);

		// When a snapshot changes both inning and softball total, INNING outranks COUNT so prompts clear.
		pushFromPage({ live: true, pitcherNo: pNo + 1, inning: 5, total: 4, uniform: "7", limit: 6, bands: "", sport: "softball" });
		await waitFor(() => game.play.inning === 5 && game.headline() === 4);
		assert.equal(newsLog.at(-1), link.NEWS.INNING);
		assert.equal(game.play.pitchedThisInning, 0);

		// 6. Reset game (#5): offline pitches are discarded without sending anything to relay.
		const postsBeforeReset = postedToRelay.length;
		globalThis.watch.connected.pebblekit = false;
		game.pitch(game.PITCH.BALL);
		link.changed();
		game.pitch(game.PITCH.STRIKE);
		link.changed();
		assert.ok(link.waiting() > 0);
		game.resetGame(false);
		link.discard(true);
		assert.equal(link.waiting(), 0);
		assert.equal(game.inProgress(), false);
		globalThis.watch.connected.pebblekit = true;
		// Non-live snapshot after reset does not emit a bogus New pitcher or Ended notice.
		const newsCountBeforeIdle = newsLog.length;
		pushFromPage({ live: false, pitcherNo: pNo + 1 });
		await waitFor(() => link.live === false);
		assert.equal(postedToRelay.length, postsBeforeReset);
		assert.equal(newsLog.length, newsCountBeforeIdle);

		// 7. Game ended notification: fires once when live game ends on the page, not on echoes.
		pushFromPage({ live: true, pitcherNo: pNo + 2, inning: 2, total: 15, uniform: "9", limit: 85, bands: "21:1,36:2", sport: "baseball" });
		await waitFor(() => link.live === true && game.play.count === 15);
		pushFromPage({ live: false, pitcherNo: pNo + 2, ended: true });
		await waitFor(() => newsLog.at(-1) === link.NEWS.ENDED);
		const endedNewsLen = newsLog.length;
		// Duplicate ended echo does not re-trigger the prompt (e.g., if coach pressed Back).
		pushFromPage({ live: false, pitcherNo: pNo + 2, ended: true });
		await new Promise((r) => origSetTimeout(r, 40));
		assert.equal(newsLog.length, endedNewsLen);
		// Confirming close resets the watch cleanly without re-sending anything.
		game.resetGame(true);
		link.discard(false);
		assert.equal(game.inProgress(), false);
		assert.equal(postedToRelay.length, postsBeforeReset);
		// Re-arms once a new game goes live, and a same-poll ended+live batch delivers PITCHER (not ENDED).
		inbox.push({ seq: ++relaySeq, body: { live: false, pitcherNo: pNo + 2, ended: true } });
		pushFromPage({ live: true, pitcherNo: pNo + 3, inning: 1, total: 0, uniform: "4", limit: 75, bands: "21:1", sport: "baseball" });
		await waitFor(() => link.live === true && game.pitcher.number === pNo + 3);
		assert.equal(newsLog.at(-1), link.NEWS.PITCHER);

		// 8. Reset takes back a send still waiting for the phone...
		const settle = () => new Promise((r) => origSetTimeout(r, 40));
		await settle();
		const postsBeforeQueued = postedToRelay.length;
		phoneHooks.onSuspend();
		game.pitch(game.PITCH.BALL);
		link.changed();
		game.resetGame(false);
		assert.equal(link.discard(true), true);
		phoneHooks.onWritable();
		await settle();
		assert.equal(postedToRelay.length, postsBeforeQueued);
		// ...without showing No signal, and the next pitch still goes.
		assert.equal(link.state, link.STATE.OK);
		game.pitch(game.PITCH.BALL);
		link.changed();
		await waitFor(() => postedToRelay.length === postsBeforeQueued + 1 && link.waiting() === 0);
		assert.equal(postedToRelay.at(-1).body.count, 1);
		// One that already left can't be taken back, and discard says so.
		const answer = globalThis.__onWatchReq;
		let late = null;
		globalThis.__onWatchReq = (req, reply) => (req.m === "POST" ? (late = reply) : answer(req, reply));
		game.pitch(game.PITCH.BALL);
		link.changed();
		game.resetGame(false);
		assert.equal(link.discard(true), false);
		globalThis.__onWatchReq = answer;
		late(200, { seq: ++relaySeq });
		await settle();

		// 9. Old messages replayed after a reset don't bring the game back.
		const newsBeforeReplay = newsLog.filter((n) => n === link.NEWS.ENDED).length;
		inbox.push({ seq: ++relaySeq, body: { live: true, pitcherNo: pNo + 9, inning: 4, total: 31, uniform: "4", limit: 75, bands: "21:1", sport: "baseball" } });
		inbox.push({ seq: ++relaySeq, body: { live: false, pitcherNo: pNo + 9, ended: true } });
		pushFromPage({ live: false, pitcherNo: pNo + 9 });
		await waitFor(() => link.live === false);
		await settle();
		assert.equal(game.inProgress(), false);
		assert.equal(newsLog.filter((n) => n === link.NEWS.ENDED).length, newsBeforeReplay);
		// With a game still open here, it does ask.
		pushFromPage({ live: true, pitcherNo: pNo + 10, inning: 1, total: 5, uniform: "4", limit: 75, bands: "21:1", sport: "baseball" });
		await waitFor(() => game.play.count === 5);
		pushFromPage({ live: false, pitcherNo: pNo + 10, ended: true });
		await waitFor(() => newsLog.at(-1) === link.NEWS.ENDED);

		// 10. Picking the next pitcher from the list Dugout Relief sent.
		const pick = (arm) => {
			const was = game.play.count, inning = game.lastInning();
			game.pickPitcher(arm);
			link.picked(game.pitcher.name.slice(1), was, inning);
			link.changed();
		};
		const unpick = () => {
			const was = game.play.count;
			assert.equal(game.takeBackPick(), true);
			link.picked(`-${game.pitcher.name.slice(1)}`, was, 0);
			link.changed();
		};
		const last = () => postedToRelay.at(-1).body;
		const ARMS = "7/85/0/21:1,36:2;4/75/12/21:1";
		const n = game.pitcher.number + 5;
		const onPage = (over) => ({ live: true, pitcherNo: n, inning: 2, total: 20, uniform: "12", limit: 85, bands: "21:1", sport: "baseball", arms: ARMS, ...over });
		pushFromPage(onPage());
		await waitFor(() => game.pitcher.number === n && link.canPick());
		// Short names, only while Dugout Relief sends them.
		const called = () => [link.nameOf("12", 0), link.nameOf("7"), link.nameOf("4"), link.nameOf("", 3), link.nameOf("", 0)];
		assert.deepEqual(called(), ["", "", "", "", ""]);
		pushFromPage(onPage({ names: "12=Hank;7=Sam H.;@3=Zoë" }));
		await waitFor(() => link.nameOf("7") === "Sam H.");
		assert.deepEqual(called(), ["Hank", "Sam H.", "", "Zoë", ""]);
		assert.equal(link.nameOf("2", 9), "", "not 12's");
		assert.equal(link.nameOf("5", 3), "Zoë", "a shared number: by spot");
		assert.equal(game.pitcher.name, "#12", "picks still go by number");
		assert.equal(savedLink().names, "12=Hank;7=Sam H.;@3=Zoë", "kept through a restart");
		pushFromPage(onPage());
		await waitFor(() => !link.nameOf("12"));
		assert.deepEqual(called(), ["", "", "", "", ""]);
		assert.equal(savedLink().names, "", "turned off: gone from the watch");
		pushFromPage(onPage({ names: "@0=Ava;12=Hank" }));
		await waitFor(() => link.nameOf("", 0) === "Ava");
		// An older page that doesn't say who can come in: no picking.
		pushFromPage(onPage({ arms: undefined, names: "@0=Ava;12=Hank" }));
		await waitFor(() => !link.canPick());
		pushFromPage(onPage({ names: "@0=Ava;12=Hank" }));
		await waitFor(() => link.canPick());

		game.pitch(game.PITCH.STRIKE);
		link.changed();
		await waitFor(() => link.waiting() === 0);
		// With no signal: it takes effect here, and goes when the phone is back.
		globalThis.watch.connected.pebblekit = false;
		pick("4/75/12/21:1");
		assert.deepEqual([game.pitcher.name, game.pitcher.limit, game.play.count, game.pitcher.number], ["#4", 75, 12, n + 1]);
		assert.equal(game.play.strikes, 1, "the batter's count carries over");
		assert.equal(link.nameOf("4", 0), "", "not the pitcher before's name");
		assert.equal(link.nameOf("12"), "Hank");
		assert.equal(link.arms, "7/85/0/21:1,36:2", "not offered again");
		game.pitch(game.PITCH.BALL);
		link.changed();
		const saved = savedLink();
		assert.equal(saved.changes, `${n + 1}/4/21/2`, "a restart keeps it");
		assert.equal(saved.arms, link.arms);
		globalThis.watch.connected.pebblekit = true;
		reconnected();
		await waitFor(() => link.waiting() === 0);
		assert.deepEqual([last().pitcherNo, last().count, last().changes], [n + 1, 13, `${n + 1}/4/21/2`]);

		// Said with every count until Dugout Relief has it, and an older
		// message about the pitcher before changes nothing here.
		const heardBefore = last().heard;
		pushFromPage(onPage({ total: 22 }));
		await settle();
		assert.equal(game.pitcher.name, "#4");
		game.pitch(game.PITCH.BALL);
		link.changed();
		await waitFor(() => link.waiting() === 0);
		assert.equal(last().changes, `${n + 1}/4/21/2`);
		assert.equal(last().heard, heardBefore, "a tap for the pitcher before isn't heard, so it stands there");
		const quiet = newsLog.length;
		pushFromPage(onPage({ pitcherNo: n + 1, uniform: "4", total: 14, limit: 75, arms: "7/85/0/21:1,36:2" }));
		await settle();
		assert.ok(newsLog.slice(quiet).every((x) => !x), "its own pick isn't news");
		game.pitch(game.PITCH.BALL);
		link.changed();
		await waitFor(() => link.waiting() === 0);
		assert.equal(last().changes, undefined, "confirmed: not said again");

		// Taken back before a pitch: the pitcher before, with their undo.
		pick("7/85/0/21:1,36:2");
		game.out();
		assert.equal(game.takeBackPick(), false, "the out is undone first");
		game.undo();
		unpick();
		assert.deepEqual([game.pitcher.name, game.play.count, game.pitcher.number], ["#4", 15, n + 3]);
		await waitFor(() => link.waiting() === 0);
		assert.equal(last().changes, `${n + 2}/7/15/2;${n + 3}/-4/0/0`);
		assert.equal(game.undo(), true);
		link.changed();
		// Not after a pitch.
		pick("7/85/0/21:1,36:2");
		game.pitch(game.PITCH.BALL);
		link.changed();
		assert.equal(game.takeBackPick(), false);

		// Both changed at once, to different players: Dugout Relief's stands.
		await waitFor(() => link.waiting() === 0);
		pushFromPage(onPage({ pitcherNo: n + 4, uniform: "9", total: 3 }));
		await waitFor(() => game.pitcher.name === "#9");
		assert.equal(newsLog.at(-1), link.NEWS.PITCHER);
		assert.equal(game.play.count, 3);
		assert.equal(savedLink().changes, "");

		// The same in softball, where the pick has thrown nothing: Dugout Relief's
		// innings, and nothing left to take back.
		const softball = { sport: "softball", bands: "" };
		pushFromPage(onPage({ ...softball, pitcherNo: n + 5, total: 1 }));
		await waitFor(() => game.pitcher.number === n + 5);
		pick("7/85/0/");
		await waitFor(() => link.waiting() === 0);
		pushFromPage(onPage({ ...softball, pitcherNo: n + 6, uniform: "9", total: 3 }));
		await waitFor(() => game.pitcher.name === "#9");
		assert.equal(game.play.inningsPitched, 3);
		assert.equal(game.takeBackPick(), false);

		// Taken back after Dugout Relief had the pick: the one now in isn't offered.
		pushFromPage(onPage({ pitcherNo: n + 7 }));
		await waitFor(() => game.pitcher.number === n + 7);
		pick("4/75/12/21:1");
		await waitFor(() => link.waiting() === 0);
		pushFromPage(onPage({ pitcherNo: n + 8, uniform: "4", total: 12, limit: 75, arms: "7/85/0/;12/85/20/" }));
		await waitFor(() => link.arms.includes("12/"));
		unpick();
		assert.equal(game.pitcher.name, "#12");
		assert.equal(link.arms, "7/85/0/");

		// New game: the last one's picks and list go with it.
		await waitFor(() => link.waiting() === 0);
		game.newGame(false);
		link.newGame();
		link.changed();
		assert.equal(link.canPick(), false);
		await waitFor(() => link.waiting() === 0);
		assert.equal(last().changes, undefined);
		pushFromPage(onPage({ pitcherNo: game.pitcher.number + 1 }));
		await waitFor(() => link.canPick());

		// Four unconfirmed: the rest on the phone. One can still be taken back.
		globalThis.watch.connected.pebblekit = false;
		for (const no of [1, 2, 3, 5]) {
			assert.equal(link.canPick(), true);
			pick(`${no}/85/0/`);
		}
		assert.equal(link.canPick(), false);
		unpick();
		assert.equal(savedLink().changes.split(";").length, 5);
		// Unlinking drops them.
		link.forget();
		assert.equal(savedLink().changes, "");
		globalThis.watch.connected.pebblekit = true;

		// Unlinked with a count on its way and a poll waiting: what comes back is
		// the old link's. The new one numbers its messages from 1.
		ls.setItem("link", "{}");
		let lateCount = null, links = 0;
		globalThis.__onWatchReq = (req, reply) => {
			if (req.m === "DELETE") return reply(204, null);
			if (req.m === "POST" && req.u.endsWith("/links")) return reply(200, { id: `N${++links}`, token: "T", code: "12345678" });
			if (req.m === "POST") lateCount = reply;
			else if (inbox.length) reply(200, { latest: relaySeq, paired: true, messages: inbox.splice(0) });
			else waitReply = reply;
		};
		if (waitReply) waitReply(404, null);
		const linkedNow = (no) => waitFor(() => links === no && waitReply);
		relaySeq = 0;
		await linkedNow(1);
		const m = game.pitcher.number + 1;
		pushFromPage(onPage({ pitcherNo: m, total: 20 }));
		await waitFor(() => link.linked() && game.pitcher.number === m && waitReply);
		game.pitch(game.PITCH.BALL);
		link.changed();
		await waitFor(() => lateCount);
		link.forget();
		pushFromPage(onPage({ pitcherNo: m + 1, total: 50 }));
		await linkedNow(2);
		assert.equal(game.pitcher.number, m, "the old link's news changes nothing");
		assert.equal(link.arms, "");
		lateCount(200, { seq: 300 });
		await settle();
		relaySeq = 0;
		lateCount = null;
		// A newly linked page hears once, unasked, that the watch keeps sides.
		const told = async () => {
			await waitFor(() => lateCount);
			lateCount(200, { seq: ++relaySeq });
			lateCount = null;
			await waitFor(() => link.waiting() === 0 && waitReply);
		};
		pushFromPage(onPage({ pitcherNo: m, total: 30 }));
		await waitFor(() => game.play.count === 30);
		await told();
		// Nor does the new link wait for the old one's count to come back.
		game.pitch(game.PITCH.BALL);
		link.changed();
		await waitFor(() => lateCount && waitReply);
		const oldLinks = lateCount;
		lateCount = null;
		link.forget();
		waitReply(404, null);
		waitReply = null;
		await linkedNow(3);
		relaySeq = 0;
		pushFromPage(onPage({ pitcherNo: m, total: 40 }));
		await waitFor(() => game.play.count === 40);
		await told();
		oldLinks(401, null);
		await settle();
		assert.equal(savedLink().id, "N3");

		// The next game is away: it opens at bat, once.
		pushFromPage({ live: false, pitcherNo: m, ended: true });
		await waitFor(() => savedLink().pageEnded === 1 && waitReply);
		game.resetGame(false);
		link.discard(false);
		const away = { batsFirst: true, order: "12,7,,4" };
		pushFromPage(onPage({ pitcherNo: m + 1, total: 0, inning: 1, ...away }));
		await waitFor(() => game.play.batting === 1 && waitReply);
		assert.deepEqual(game.batters, ["12", "7", "", "4"]);
		game.takeField();
		link.changed();
		pushFromPage(onPage({ pitcherNo: m + 1, total: 0, inning: 1, limit: 75, ...away }));
		await waitFor(() => game.pitcher.limit === 75 && waitReply);
		assert.equal(game.play.batting, 0, "in the field: it stays there");
		pushFromPage(onPage({ pitcherNo: m + 1, total: 0, inning: 2, ...away }));
		await waitFor(() => game.play.batting === 1 && waitReply);

		// A page that sends the at-bat. An older one is told once that we keep it.
		{
			const mock = globalThis.__onWatchReq;
			const posts = [];
			let page = null; // a post held back
			globalThis.__onWatchReq = (req, reply) => {
				if (req.m !== "POST" || req.u.endsWith("/links")) return mock(req, reply);
				posts.push(JSON.parse(req.b));
				if (page) page = reply;
				else reply(200, { seq: ++relaySeq });
			};
			const no = m + 2;
			const sent = () => waitFor(() => link.waiting() === 0 && waitReply);
			const at = (play, inning, total, more = {}) => pushFromPage(onPage({ pitcherNo: no, total, inning, play, ...more }));
			lateCount?.(200, { seq: ++relaySeq });
			await sent();
			at("0/0/0/0/0", 3, 30, { order: "12,7,,4" });
			await waitFor(() => game.play.count === 30 && game.inning() === 3 && waitReply);
			game.pitch(game.PITCH.BALL);
			link.changed();
			await sent();
			assert.deepEqual([posts.at(-1).play, posts.at(-1).inning, posts.at(-1).count], ["0/1/0/0/0", 3, 31]);

			// A pitch there: the batter's count moves with the total, one piece of news.
			newsLog.length = 0;
			at("0/1/1/0/0", 3, 32, { order: "12,7,,4" });
			await waitFor(() => game.play.count === 32 && waitReply);
			assert.deepEqual([game.play.balls, game.play.strikes], [1, 1]);
			assert.deepEqual(newsLog, [link.NEWS.BATTER]);
			// A tap of +1 there leaves the batter's count, as a foul with two
			// strikes does. A typed count is a correction, and said.
			at("0/1/1/0/0", 3, 33, { order: "12,7,,4" });
			await waitFor(() => game.play.count === 33 && waitReply);
			assert.deepEqual(newsLog, [link.NEWS.BATTER, link.NEWS.BATTER]);
			at("0/1/1/0/0", 3, 38, { order: "12,7,,4" });
			await waitFor(() => game.play.count === 38 && waitReply);
			assert.equal(newsLog.at(-1), link.NEWS.COUNT);
			at("0/1/1/0/0", 3, 33, { order: "12,7,,4" });
			await waitFor(() => game.play.count === 33 && waitReply);

			// Its switch of sides reaches us with a pitch of ours on the way: set
			// aside, not heard, and no pitch lost. Said again, it's taken.
			page = true;
			game.pitch(game.PITCH.FOUL);
			link.changed();
			await waitFor(() => page !== true);
			const heardBefore = posts.at(-1).heard;
			at("1/0/0/0/0", 3, 33, { order: "12,7,,4" });
			await waitFor(() => waitReply);
			assert.equal(game.play.batting, 0);
			const held = page;
			page = null;
			held(200, { seq: ++relaySeq });
			await sent();
			game.pitch(game.PITCH.BALL);
			link.changed();
			await sent();
			assert.deepEqual([posts.at(-1).heard, posts.at(-1).count], [heardBefore, 35]);
			at("1/0/0/0/0", 3, 35, { order: "12,7,,4" });
			await waitFor(() => game.play.batting === 1 && waitReply);
			assert.equal(newsLog.at(-1), link.NEWS.SIDE);
			assert.equal(game.play.count, 35);

			// Who's up is sent. So is the next inning, which it may not have: it says
			// where it stayed.
			game.step(1);
			link.changed();
			await sent();
			assert.equal(posts.at(-1).play, "1/0/0/0/1");
			game.takeField();
			link.changed();
			await sent();
			assert.deepEqual([posts.at(-1).play, posts.at(-1).inning], ["0/0/0/0/2", 4]);
			at("1/0/0/0/1", 3, 35, { order: "12,7,,4" });
			await waitFor(() => game.play.batting === 1 && waitReply);
			assert.equal(newsLog.at(-1), link.NEWS.EXTRA);
			assert.equal(game.atBat(), "1/0/0/0/1");
			// Taken, then taken back there: only a change of sides.
			game.takeField();
			link.changed();
			await sent();
			at("0/0/0/0/2", 4, 35, { order: "12,7,,4" });
			await waitFor(() => savedLink().pageInning === 4 && waitReply);
			at("1/0/0/0/1", 3, 35, { order: "12,7,,4" });
			await waitFor(() => game.play.batting === 1 && waitReply);
			assert.equal(newsLog.at(-1), link.NEWS.SIDE);

			// Runs go both ways, quietly, and the time limits come from the phone.
			game.run();
			link.changed();
			await sent();
			assert.equal(posts.at(-1).score, "1-0");
			const news = newsLog.length;
			at("1/0/0/0/1", 3, 35, { order: "12,7,,4", score: "1-2", noNew: 1800000000, warnAt: "30,15,5" });
			await waitFor(() => game.score() === "1-2" && waitReply);
			assert.ok(newsLog.slice(news).every((n) => !n), "seen, not said");
			assert.equal(link.limits, "1800000000,,30,15,5");
			assert.equal(savedLink().limits, link.limits);
			at("1/0/0/0/1", 3, 35, { order: "12,7,,4", stop: 1800000900, warnAt: "" });
			await waitFor(() => link.limits === ",1800000900," && waitReply);
			assert.equal(game.score(), "1-2", "a page that sends no score changes nothing");
			at("1/0/0/0/1", 3, 35, { order: "12,7,,4" });
			await waitFor(() => !link.limits && waitReply);
			// From before a new pitcher number here: the last game's limits.
			const number = game.pitcher.number++;
			pushFromPage(onPage({ pitcherNo: number, total: 35, stop: 1800000900 }));
			await waitFor(() => waitReply);
			await new Promise((resolve) => origSetTimeout(resolve, 50));
			assert.equal(link.limits, "");
			game.pitcher.number = number;

			// Softball: an inning begun there with an out in it is the one we're in.
			const soft = (inning, total) => pushFromPage(onPage({ pitcherNo: no + 1, sport: "softball", bands: "", total, inning, play: "0/0/0/1/0" }));
			await sent();
			soft(1, 1);
			await waitFor(() => game.pitcher.number === no + 1 && waitReply);
			await sent();
			soft(2, 4 / 3);
			await waitFor(() => game.play.inning === 2 && waitReply);
			assert.deepEqual([game.play.inningsPitched, game.play.pitchedThisInning], [2, 1]);
			game.pitch(game.PITCH.BALL);
			assert.equal(game.play.inningsPitched, 2, "the same inning, once");
			// Its next inning with the same total.
			link.changed();
			await sent();
			soft(3, 4 / 3);
			await waitFor(() => game.play.inning === 3 && waitReply);
			assert.equal(game.play.inningsPitched, 2);
			globalThis.__onWatchReq = mock;
		}
		link.forget();
		assert.equal(game.batters.length, 0, "unlinked: no order");

		// Stop background polling cleanly so no ref'd timer keeps Node alive
		globalThis.watch.connected.pebblekit = false;
		if (waitReply) waitReply(404, null);
		await new Promise((r) => origSetTimeout(r, 20));
	} finally {
		for (const t of trackedTimers) clearTimeout(t);
		trackedTimers.clear();
		hooks.deregister();
	}
});

test("link.js: a failing poll waits longer each time, until the phone or the relay is back", async () => {
	// The clock is ours: each wait is listed, and ends when we say.
	let rings = [];
	globalThis.__ring = (ms, fn) => {
		const t = { ms, fn };
		rings.push(t);
		return t;
	};
	globalThis.__cancel = (t) => {
		rings = rings.filter((r) => r !== t);
	};
	let hooks = null, connected = null, status = 0;
	globalThis.trace = () => {};
	globalThis.watch = {
		connected: { pebblekit: true },
		addEventListener(_name, fn) {
			connected = fn;
		},
	};
	const asked = [];
	globalThis.__mockPebbleMessage = class {
		constructor(opts) {
			hooks = opts;
			queueMicrotask(() => opts.onWritable());
		}
		write(map) {
			const req = JSON.parse(map.get("req"));
			asked.push(req.m);
			queueMicrotask(() => {
				hooks.onWritable();
				const s = req.m === "POST" ? 200 : status;
				hooks.onReadable.call({ read: () => new Map([["res", JSON.stringify({ n: req.n, s, b: s === 200 ? '{"seq":1}' : "" })]]) });
			});
		}
	};
	const js = (code) => `data:text/javascript,${encodeURIComponent(code)}//backoff`;
	const map = {
		clock: js("export const ring = (ms, fn) => globalThis.__ring(ms, fn); export const cancel = (t) => globalThis.__cancel(t);"),
		game: new URL("../src/embeddedjs/game.js", import.meta.url).href,
		haptics: js("export const setTicks = () => {};"),
		"pebble/message": js("export default globalThis.__mockPebbleMessage;"),
	};
	const resolver = registerHooks({
		resolve: (specifier, context, next) => (specifier in map ? { url: map[specifier], shortCircuit: true } : next(specifier, context)),
	});
	const settle = () => pause(5); // not the global: the test above makes it let Node exit
	// The poll's wait, the last timer set once all is quiet; and end it.
	const wait = async () => {
		await settle();
		return rings.at(-1).ms;
	};
	const pass = () => rings.pop().fn();
	try {
		ls.setItem("link", JSON.stringify([0, 0, 0, 0, "L1", "T1", "", 0, 0, 0, 0, -1, 0, "", "", ""]));
		const link = await import("../src/embeddedjs/link.js?backoff");
		link.start(() => {});
		const waits = [];
		for (let i = 0; i < 6; i++) {
			waits.push(await wait());
			pass();
		}
		assert.deepEqual(waits, [3000, 6000, 12000, 24000, 30000, 30000], "no signal");
		assert.equal(await wait(), 30000);

		// The phone is gone, then back: asked again at once, from 3 s.
		globalThis.watch.connected.pebblekit = false;
		pass();
		assert.equal(await wait(), 30000);
		const before = asked.length;
		connected();
		assert.equal(await wait(), 30000, "still gone");
		assert.equal(asked.length, before);
		globalThis.watch.connected.pebblekit = true;
		connected();
		assert.equal(await wait(), 3000);
		assert.equal(asked.length, before + 1);
		pass();
		assert.equal(await wait(), 6000);

		// So does a count that gets through.
		link.changed();
		assert.equal(await wait(), 3000);
		assert.deepEqual(asked.slice(-2), ["POST", "GET"]);

		// Too many tries: the phone coming back doesn't cut that short.
		status = 429;
		pass();
		assert.equal(await wait(), 60000);
		connected();
		assert.equal(await wait(), 60000);
	} finally {
		resolver.deregister();
	}
});
