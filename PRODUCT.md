# Product

<!-- impeccable:product-schema 1 -->

## Platform

pebble

## Users

Primary users: Volunteer youth baseball and softball coaches, especially parent
coaches in rec and Little League programs managing teams after work. Core
divisions are Coach Pitch through Majors, with older divisions (Intermediate,
Junior, and Senior, up to league age 16) supported.

Operating scene: Standing in the dugout or coaching from the fence in bright
sunlight, watching the pitcher without pulling a phone out of a pocket between
pitches. Eyes stay on the field; pitches are counted by feel on physical
buttons, confirmed by distinct vibrations on the wrist, and checked in a quick
glance at high-contrast e-paper.

## Product Purpose

Dugout Relief on Pebble puts Dugout Relief's live pitch and innings counting on
the coach's wrist ("Pitch counts on your wrist"). It keeps the pitcher's count,
Little League rest-day thresholds, and daily limits in step with the Dugout
Relief web app (`dugoutrelief.com`), and also works standalone when unlinked or
offline.

Success means a coach can count every pitch eyes-free, feel rest-band and
daily-limit warnings the instant they happen, see Little League's
finish-the-batter rest status in one sunlit glance, and never manually re-enter
counts into the web app after the game.

## Positioning

Dugout Relief on Pebble is the wrist companion to the Dugout Relief web app,
sharing its arm-health focus, plain coach-to-coach voice, and local-first
privacy. Unlike generic tally-clicker watch apps, it understands youth baseball
and softball pitching rules—balls, strikes, fouls, balls in play, outs, innings,
Little League's first-pitch-to-last-batter rest threshold, and softball innings
limits—and keeps the web app's Dugout Pitching view current with no account, no
subscription, and no player names crossing the link unless the team's
owner turns on short ones.

## Operating Context

- **Live dugout use:** Worn on the wrist during games in direct sunlight, with
  busy hands, noisy fields, and unreliable dugout cell signal.
- **Linked to Dugout Relief (primary workflow):** The watch requests a link from
  the `dugoutrelief.com` relay via the phone companion (`src/pkjs/index.js`) and
  displays an 8-digit pairing code. The coach enters that code once in Dugout
  Relief Settings (no account required). From then on, pitches counted on the
  watch update the web app's Dugout Pitching view, and pitcher changes, innings,
  uniform numbers, sport, daily limits, and rest bands flow from the web app to
  the watch.
- **Resilient offline queueing:** Every pitch, out, inning change, and undo
  persists immediately to watch flash (`localStorage`). When phone connection or
  cell signal drops, unsent changes queue safely with monotonic sequence numbers
  and flush once the link returns, showing how many pitches are waiting and how
  long since the last confirmed send.
- **Standalone use:** Works without linking to the web app as a local pitch,
  ball-strike, out, and inning counter with undo history and manual pitcher or
  game resets.
- **Web companion boundary:** Lineup fairness checks, defensive rotations,
  the full Bullpen, and season stats live in the Dugout Relief web app. When
  linked, it tells the watch who can come in (up to 8, best first, by uniform
  number) with each one's limit and rest bands. `New pitcher` lists them; a pick
  counts at once, with or without signal, and Dugout Relief makes the same
  change when it's next open. Anyone else comes in on the phone. It also sends
  the batting order, by uniform number, and whether the team bats first. Who's
  up goes both ways.
- **Privacy on the link:** No rosters or accounts cross the watch relay, and no
  child names unless the team's owner turns on short ones in Dugout Relief
  (`Hank`, `Sam H.`; never a full last name). Otherwise only anonymous game-day state passes: uniform number (such as `#12`),
  pitch count, current batter's starting pitch, inning, sport, daily limit,
  rest-band thresholds, who can come in, and the batting order, all by uniform
  number, the score, and the game's time limits.

## Capabilities and Constraints

- **Single-screen live counter (The Mound):** Displays the pitcher's uniform
  number (`#12`), link state (`Up to date`, `Sending`, `Connecting`,
  `Not linked`, `No signal`, or `Quiet Time`), a 100px pitch or innings count,
  limit readout (`of 85` or `of 6 innings`), limit gauge with rest-band notches,
  one plain next-step sentence, and a balls-strikes-outs-inning row.
- **At bat (linked):** While the team bats, the same screen shows the batter's
  number (`Batter 3` with no number), who's on deck and in the hole. Up and
  Down go back and on through the order. `Take the field` moves on by one, so
  the next batter leads off. An away game opens here.
- **One at-bat (linked):** Balls, strikes, outs, our side, the inning, and who's
  up are the same on the phone and the watch; either can change them. Dugout
  Relief wins a clash, but no pitch counted here is lost to one. An extra
  inning starts on the phone.
- **Score:** Runs for each side, added from the menu (`We scored` at bat, `They
  scored` in the field) or on the phone, shown as `Us 3-5` in place of `Up to
  date`. Undo (hold Up, at bat too) takes one back. No innings, no players, gone with the game.
- **Time left (linked):** With a time limit set in Dugout Relief, the line under
  the count adds `22 min` (or `Last inning · 12 min`, once no new inning can start). The
  watch counts down on its own, so it works with no signal.
- **Buttons-first controls (optional touch):**
  - Short press: Up = Ball (`B`), Select = Strike (`S`, or confirm active prompt
    / `Take the field` while batting), Down = Foul (`F`), Back = answer "not
    yet" to a prompt or exit the app.
  - Long press (500 ms): Up = `Undo` (12-step history), Select = `In play`
    (opens a 2.5 s `Out? Press S` prompt), Down = open `Menu`. None of them
    works under any other prompt: answer it, or press Back, first.
  - Optional touch (honors Pebble Settings > Touch and Dugout Relief's tap
    toggle; disabled while batting or in Menu): tap aligned with `B`, `S`, or
    `F` counts that pitch; horizontal swipe across glass records `In play`.
- **Menu actions:** `We're batting` / `Take the field`, `We scored` / `They
  scored`, `Hit by pitch`,
  `Out, no pitch`, `Take off 1 pitch` (baseball), `New pitcher` (linked, a list
  of who can come in; `Change pitcher on phone` until Dugout Relief has sent
  one), `New game` or `Reset game`, and `Unlink phone` (linked). What can't be undone asks first. Undo right
  after a pick brings the last pitcher back.
- **Rules & game tracking:** Baseball pitch counts with Little League
  finish-the-batter rest threshold (`Finish the batter / Still X rest day(s)`),
  3-strike strikeouts, 4-ball walks, 2-strike foul cap, 3-out inning prompt
  (`Three outs / Press S to bat`), batting-first inning-1 handling, 6-hour
  stale-game check (`New game?`), and softball innings-pitched tracking.
- **Alerts & glanceability:** Distinct haptic ticks per pitch type (can be
  toggled off in Dugout Relief), escalating haptics at 2 pitches from a band or
  limit (1 inning left in softball), rest-band crossing, and daily limit
  (repeating once after 20 s until acknowledged); its own pattern and a notice as
  a time limit comes near and arrives (while the app is open); RGB backlight tint on Pebble
  Time 2 (orange at band crossing, red at daily limit while we field, the coach's own color otherwise);
  backlight stays on during active play and releases after 15 minutes idle
  (pitches counted on the phone don't hold it on);
  launcher App Glance displays live count (`#12: 18 of 85` or
  `No game under way`).
- **Hardware & technical constraints:**
  - Built on Pebble SDK 3 with Moddable XS / Alloy (`src/embeddedjs/`), minimal
    C FFI (`src/c/natives.c`), and PebbleKit JS phone relay (`src/pkjs/index.js`).
  - Target platforms: Pebble Time 2 (`emery`, 200×228 rectangular 64-color
    e-paper with color backlight) and Pebble Time Round 2 (`gabbro`, 260×260
    circular 64-color e-paper).
  - Tight memory and transport budgets: every KB of watch JS consumes ~2 KB RAM;
    watch `localStorage` is one 8 KB file (compact array serialization with
    automatic undo-drop fallback on quota errors); AppMessage buffers are capped
    at 2048 B inbox / 1024 B outbox (phone trims backlog polls to the latest
    snapshot under 1100 B).
  - Typography budget: one monochrome 100px bitmap font (`BigShoulders-100`,
    digits `0`–`9` only) paired with built-in Pebble `Gothic` system fonts.
- **Terminology:** Shares Dugout Relief's vocabulary (`under way`, `rest day` /
  `rest days`, `No signal`, `Up to date`). Never calls the watch relay "sync"
  (in Dugout Relief, "online sync" refers exclusively to the encrypted
  multi-device account feature); calls it the **link**.
- **Deliberate non-goals:** No lineup editing, no roster management, no
  judging who should pitch (Dugout Relief says who can), no season statistics, no live play-by-play
  scorekeeping, no parent messaging, and no account sign-in on the watch.

## Brand Commitments

- **Name:** Dugout Relief (same name as the web app; Pebble Appstore subtitle:
  *"Pitch counts on your wrist"*).
- **Voice & tone:** Shared with the Dugout Relief web app—direct, calm, honest,
  coach-to-coach, plain words, sentence case, American spelling, serial comma,
  no hype, no emoji, and no exclamation marks.
- **Shared visual identity:** Carries the Dugout Relief **Coach at the plate**
  mark (Infield Dirt diamond on Baseball Blue tile with Neutral Light home
  plate), **Big Shoulders Display** scoreboard numerals, and sunlight-first
  palette mapped faithfully onto Pebble's 64-color e-paper hardware.
- **Binding references:** [`BRAND.md`](file:///home/Niall/code/pebble-pitch-count/BRAND.md)
  and [`DESIGN.md`](file:///home/Niall/code/pebble-pitch-count/DESIGN.md).

## Evidence on Hand

- Watch brand guide (aligned to parent Dugout Relief brand):
  [`BRAND.md`](file:///home/Niall/code/pebble-pitch-count/BRAND.md)
- Watch design system and Pebble tokens:
  [`DESIGN.md`](file:///home/Niall/code/pebble-pitch-count/DESIGN.md)
- Pebble package, build, and Alloy module manifests:
  [`package.json`](file:///home/Niall/code/pebble-pitch-count/package.json),
  [`src/embeddedjs/manifest.json`](file:///home/Niall/code/pebble-pitch-count/src/embeddedjs/manifest.json),
  [`wscript`](file:///home/Niall/code/pebble-pitch-count/wscript)
- Production watchapp, C FFI, and phone relay source:
  [`src/embeddedjs/`](file:///home/Niall/code/pebble-pitch-count/src/embeddedjs),
  [`src/c/natives.c`](file:///home/Niall/code/pebble-pitch-count/src/c/natives.c),
  [`src/pkjs/index.js`](file:///home/Niall/code/pebble-pitch-count/src/pkjs/index.js)
- Automated game, link, and phone-bridge tests:
  [`tests/watch.test.js`](file:///home/Niall/code/pebble-pitch-count/tests/watch.test.js)
- Launcher icon, Pebble Appstore assets, and emulator screenshots:
  [`resources/images/menu-icon.png`](file:///home/Niall/code/pebble-pitch-count/resources/images/menu-icon.png),
  [`store/`](file:///home/Niall/code/pebble-pitch-count/store),
  [`screenshots/`](file:///home/Niall/code/pebble-pitch-count/screenshots)

## Product Principles

1. **Eyes on the Field:** Physical buttons and distinct haptics let a coach
   count every pitch by feel without looking at the wrist or reaching for a
   phone.
2. **Arm Health First:** Daily limits, rest-day brackets, and Little League's
   finish-the-batter threshold are always the clearest signal on screen, in
   haptics, and in backlight tint.
3. **One Brand, Right Surface:** Carries Dugout Relief's calm voice, scoreboard
   identity, and honest design while staying strictly focused on live counting;
   lineups, the Bullpen, and season stats stay on the web app.
4. **Local-First & Resilient:** Works standalone with no signal, persists every
   change immediately, queues updates safely across drops, and carries no
   player names unless the team's owner turns on short ones.
5. **Glanceable in Direct Sun:** Maximum-contrast black-on-white e-paper, giant
   scoreboard numerals, one plain next-step sentence, and zero chrome clutter.

## Accessibility & Inclusion

- **Buttons-first operation:** Every action is reachable via Pebble's four
  physical buttons; touch input is strictly optional and respects system and
  app touch settings.
- **Direct-sunlight contrast:** Pure white (`#FFFFFF`) e-paper canvas with pure
  black (`#000000`) primary text and solid, undithered 64-color status tones.
- **Multi-channel alerts:** Status never relies on color alone; every warning
  combines explicit words, gauge position/notches, distinct vibration patterns,
  and (on Pebble Time 2) backlight color tint. Active Quiet Time is detected
  and shown on screen (`Quiet Time`) so the coach knows vibrations may be muted.
- **Graceful text fitting:** Names and status sentences step down in font size
  or wrap onto two lines across rectangular (`emery`) and circular (`gabbro`)
  screens before truncating.
