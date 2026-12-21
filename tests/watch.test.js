import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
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
globalThis.localStorage = ls;
const game = await import("../src/embeddedjs/game.js");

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
	assert.equal(game.bandCrossedMidBatter(), 0);
	game.pitch(game.PITCH.BALL); // pitch 21, still same batter
	assert.equal(game.bandCrossedMidBatter(), 21);
	assert.equal(game.restDays(game.play.batterFirst), 0);

	// Finish to 40 pitches
	while (game.play.count < 40) game.pitch(game.PITCH.BALL);
	assert.equal(game.play.count, 40);
	assert.equal(game.restDays(40), 2);
	assert.equal(game.nextBand(40).pitch, 51);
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
	assert.equal(saved.p[0], 3);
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
});
