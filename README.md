# Dugout Relief for Pebble

Pitch counts on your wrist.

Dugout Relief on Pebble is a free pitch and innings counter for volunteer youth
baseball and softball coaches, built for **Pebble Time 2 (`emery`)** and
**Pebble Time Round 2 (`gabbro`)**. Install it from the
[Pebble Appstore](https://apps.repebble.com/ecef4eab430b42a09f56faa1), then pair
it with the [Dugout Relief](https://dugoutrelief.com) web app using an 8-digit
code—no account required—or use it standalone offline in the dugout.

| To the limit, and a new pitcher | Finish the batter | At bat | Softball innings |
| :---: | :---: | :---: | :---: |
| ![Pebble Time 2: three pitches to the limit, a new pitcher, three outs, then our batters](screenshots/emery_1-game.gif) | ![Pebble Time 2: finish the batter](screenshots/emery_3-finish-batter.png) | ![Pebble Time 2: who's at bat, on deck and in the hole](screenshots/emery_4-at-bat.png) | ![Pebble Time 2: softball innings](screenshots/emery_5-softball.png) |
| ![Pebble Time Round 2: the same half inning](screenshots/gabbro_1-game.gif) | ![Pebble Time Round 2: finish the batter](screenshots/gabbro_3-finish-batter.png) | ![Pebble Time Round 2: who's at bat, on deck and in the hole](screenshots/gabbro_4-at-bat.png) | ![Pebble Time Round 2: softball innings](screenshots/gabbro_5-softball.png) |

## What it does

- **Eyes-free counting:** Count balls, strikes, fouls, and balls in play by feel
  on physical buttons, with distinct haptic ticks for each pitch type and
  optional touch input.
- **Arm-health limits and rest days:** Displays the daily pitch limit as a
  notched gauge (`emery` bar or `gabbro` circular arc) with plain-English
  countdowns (`3 to 1 rest day`), Little League finish-the-batter detection
  (`Finish the batter / Still no rest day`), escalating vibrations, and color
  backlight tints on Pebble Time 2.
- **Baseball and softball:** Automatically switches to innings pitched and
  innings left (`of 6 innings`, `Finish the inning`) for softball teams.
- **Works with no signal:** Every pitch saves immediately to the watch, queues
  safely when cell signal or Bluetooth drops, and sends once the link returns.
  Shows how many pitches are waiting and how long since the last confirmed send.
- **Score and time:** Add runs from the menu or on the phone. With a time limit
  set in Dugout Relief, shows the minutes left and buzzes as it comes near, with
  or without signal.
- **Private by default:** No account needed. The watch link carries uniform
  numbers (such as `#12`), counts, innings, sport, pitching limits, the score,
  and time limits. Short
  names (`Hank`, `Sam H.`) cross it only if the team's owner turns them on in
  Dugout Relief.
- **Glanceable launcher status:** Updates Pebble's App Glance subtitle with the
  live count (`#12: 18 of 85` or `No game under way`).

## Controls

| Input | Short press | Long press (500 ms) |
| --- | --- | --- |
| **Up (`B`)** | Ball | Undo (up to 12 steps) |
| **Select (`S`)** | Strike (or confirm active prompt / take the field while batting) | In play (opens `Out? Press S` prompt for 2.5 s) |
| **Down (`F`)** | Foul | Open Menu |
| **Back** | Dismiss prompt ("not yet") or exit app | — |

**Optional touch:** When Pebble Settings > Touch and Dugout Relief's tap toggle
are enabled (and not batting or in the menu), tapping level with `B`, `S`, or
`F` counts that pitch, and swiping horizontally across the glass records
`In play`.

While your team bats and the watch is linked, it shows who's up, on deck and in
the hole. Down is the next batter, Up the one before (hold it for Undo), and
Select takes the field.
The batter's count, outs, inning and who's up stay the same on your phone and
the watch, whichever one you use. Extra innings start on the phone.

**Menu actions:** `We're batting` / `Take the field`, `We scored` / `They
scored`, `Hit by pitch`,
`Out, no pitch`, `Take off 1 pitch` (baseball), `New pitcher`, `New game` or
`Reset game`, and `Unlink phone` (when linked).

## Linking with Dugout Relief

1. Open **Dugout Relief** on your Pebble. While unlinked, the watch displays an
   8-digit code.
2. On your phone or laptop, open **Dugout Relief Settings** at
   [dugoutrelief.com](https://dugoutrelief.com) and enter the code.
3. Start a game in Dugout Relief. The watch automatically receives the pitcher's
   uniform number, sport, daily limit, rest brackets, and inning, and sends
   every counted pitch straight back to the Dugout's Pitching view.

When linked, `New pitcher` lists who can come in, best first, by uniform number
and what each has left. Pick one and count on; Dugout Relief makes the same
change when it's next open. Holding Up before the first pitch takes the pick
back. Anyone else comes in on your phone, and the watch follows.

## Development

Built with Pebble SDK 3, Moddable XS / Alloy (`projectType: "moddable"`), a
small C FFI layer, and PebbleKit JS.

You need [just](https://just.systems) and [Homebrew](https://brew.sh). Then:

```bash
just pre-install   # once: Node, uv, and the Pebble SDK
just install       # npm packages
just dev           # build, and open the app on a Pebble Time 2 emulator
just dev gabbro    # the same on a Pebble Time Round 2
just logs          # follow the emulator's log (or: just logs gabbro)
just stop          # stop the emulators
just check         # everything CI runs
```

Without Homebrew, install Node.js, [uv](https://docs.astral.sh/uv/), and the
Pebble SDK yourself. On Linux, the emulator also needs the SDL2 and PulseAudio
libraries (`sudo apt install libsdl2-2.0-0 libpulse0`). `just` lists the other
commands.

## Project layout

```text
src/
  embeddedjs/
    main.js         # Watch entry point and button wiring
    mound.js        # Single live screen (The Mound), prompts, touch, menu
    game.js         # Pitching rules, batter/inning state, localStorage
    link.js         # Relay protocol, offline queue, AppMessage bridge
    clock.js        # Every timer in the app, on one system timer
    haptics.js      # Vibration patterns and limit repeat timer
    ink.js          # 64-color palette, fonts, text layout helper
    shape-rect.js   # Pebble Time 2 (emery) layout and action bar
    shape-round.js  # Pebble Time Round 2 (gabbro) circular arc layout
    manifest.json   # Moddable Alloy module, font, and FFI manifest
    assets/         # BigShoulders.ttf (digits 0-9 bitmap source) + OFL.txt
  c/
    mdbl.c          # Pebble C entrypoint starting the Moddable VM
    natives.c       # C FFI for backlight tint, Quiet Time, touch, App Glance
  pkjs/
    index.js        # Phone HTTP bridge forwarding watch requests to the relay
tests/
  watch.test.js     # Node unit tests for game.js, link.js, and pkjs
resources/images/   # Launcher menu icon
store/              # Pebble Appstore icons and banners
screenshots/        # Emulator captures for emery and gabbro
```

## Documentation

- [`PRODUCT.md`](PRODUCT.md) — Product scope, users, constraints, and principles
- [`BRAND.md`](BRAND.md) — Shared Dugout Relief brand guide, voice, and guardrails
- [`DESIGN.md`](DESIGN.md) — Pebble watch design system, tokens, layout, and haptics
- [`AGENTS.md`](AGENTS.md) — Technical and design rules for coding agents

## License

MIT License — see [`LICENSE`](LICENSE). The bundled `BigShoulders.ttf` font is
licensed under the SIL Open Font License — see
[`src/embeddedjs/assets/OFL.txt`](src/embeddedjs/assets/OFL.txt).
