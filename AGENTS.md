# AGENTS.md

Instructions for AI coding agents working in `pebble-pitch-count` (Dugout Relief
for Pebble).

## Canonical docs — read before changing behavior, UI, or copy

- [`PRODUCT.md`](PRODUCT.md) — Product purpose, target watches, controls,
  privacy boundary, and non-goals.
- [`BRAND.md`](BRAND.md) — Shared Dugout Relief brand identity, voice, word
  choices, and public-copy guardrails.
- [`DESIGN.md`](DESIGN.md) — Pebble 64-color tokens, typography, `emery` and
  `gabbro` layouts, components, motion, and haptic patterns.

Do not duplicate or contradict rules in those files; keep them aligned when
making intentional product or visual changes.

## Architecture and module map

Pebble SDK 3 + Moddable XS / Alloy watchapp (`package.json`:
`projectType: "moddable"`, `enableMultiJS: true`), targeting `emery` (Pebble
Time 2, 200×228 rectangular) and `gabbro` (Pebble Time Round 2, 260×260
circular).

| Path | Responsibility |
| --- | --- |
| `src/embeddedjs/main.js` | Watch entry point; initializes `game`, `mound`, `link`, and hardware button handlers. |
| `src/embeddedjs/mound.js` | Single live screen (`The Mound`), next-event sentence, prompts, notices, menu, touch, backlight, App Glance updates. |
| `src/embeddedjs/game.js` | Pure game/rules engine (balls, strikes, fouls, outs, innings, Little League finish-the-batter rest threshold, softball innings) and flash persistence. Must stay free of Pebble-only imports so Node tests run directly. |
| `src/embeddedjs/link.js` | Watch-to-relay protocol (`dugoutrelief.com/api/v1/watch/`), offline queue, state reconciliation, and AppMessage bridge. |
| `src/embeddedjs/clock.js` | Every timer in the app (`ring`, `cancel`), on one system timer. |
| `src/embeddedjs/haptics.js` | Vibration patterns (`pebble/vibes`) and 20 s daily-limit repeat timer. |
| `src/embeddedjs/ink.js` | Poco `render`, 64-color tokens `C`, fonts `F`, `width()`, and `text()` truncation helper. |
| `src/embeddedjs/shape-rect.js` | `emery` positions in pixels (`layout`), horizontal notched gauge, and 34px right Action Bar. |
| `src/embeddedjs/shape-round.js` | `gabbro` positions in pixels (`layout`), 300° outer arc gauge with cached radial notches, and perimeter `B`/`S`/`F` glyphs. |
| `src/embeddedjs/manifest.json` | Maps platform module `"shape"` (`shape-rect` vs. `shape-round`), compiles `BigShoulders-100` bitmap digits, declares C FFI functions. |
| `src/c/mdbl.c` | C `main()` launching the Moddable machine with `fxBuildFFI`. |
| `src/c/natives.c` | Minimal C FFI exposed as `Natives.*` (`light_color`, `quiet_time`, `touch_enabled`, `glance_put`, `glance_show`). |
| `src/pkjs/index.js` | Phone-side PebbleKit JS bridge performing `XMLHttpRequest` calls for watch `req`/`res` messages. |
| `tests/watch.test.js` | Node test suite covering `game.js`, `link.js`, and `src/pkjs/index.js`. |

Never edit generated or build-output files (`src/c/mc.ffi.c`, `build/`,
`.lock-waf*`).

## Hardware and protocol invariants

- **Watch RAM budget:** Every KB of embedded JS costs ~2 KB of watch RAM once
  loaded. Keep modules lean, avoid extra abstractions or dependencies, cache
  per-pitcher geometry (such as trig notch endpoints in `shape-round.js`), and
  keep `BigShoulders-100` restricted to digits `0`–`9`.
  Keep fixed lists as text to split (`PROMPT_WORDS`, the patterns in
  `haptics.js`): an array costs 16 bytes an item for as long as the app runs.
  Peak heap stays under 110,000 B on both watches after 40 pitches.
  Read arrays by index, not `const [a, b] =` or `for...of`: those compile to
  the whole iterator protocol.
- **Minified build:** `npm run build` writes shortened copies of the modules to
  `src/embeddedjs/min/` (`scripts/minify.mjs`), which the manifest builds from,
  then runs `pebble build`. Names are loaded into RAM too, so this saves about
  15 KB on Pebble Time 2. It also turns exported tables of numbers
  (`game.PITCH`) into plain numbers, and gives the property names in its `OWN`
  list one letter each. Add a new property of ours there; never one that is
  sent, saved, looked up by a string, or known to the engine (the build refuses
  one that `link.js` reads from a message). Commit them with the source: CloudPebble builds
  from `main` and runs no scripts. CI fails if they're out of date. Don't
  bundle the modules into one: it overflows the engine's stack.
- **Flash `localStorage` (8 KB file):** `game.js` packs game state and up to 12
  undo snapshots as comma-separated numbers under key `"game"`. Bump `VERSION`
  if the saved schema changes; a key added at the end of `PLAY_KEYS` needs none. Preserve the quota-error fallback
  (drops `undoStack` before retrying so the live count is never lost), skip
  flash writes when pitcher metadata is unchanged, and never write during
  `load()`.
- **Saved link (`link.js`):** key `"link"` is a list, read by position. Only add
  to the end: older versions' saves are read the same way.
- **Timers (`clock.js`):** Never call `setTimeout`, `clearTimeout` or
  `setInterval`. On SDK 4.44 they leave system timers behind, and at 32 the
  system closes the app mid-game. Use `ring(ms, fn)` and `cancel(timer)`.
- **C FFI boundary (`src/c/natives.c`):** Only integer arguments (`uint32_t`,
  `int32_t`) may cross JS↔C on SDK 4.44; string and buffer arguments crash the
  generated FFI glue. Pass text byte-by-byte as `glance_put`/`glance_show` does.
- **AppMessage and phone relay (`link.js`, `src/pkjs/index.js`):**
  - Do not switch back to `pebbleproxy` HTTP client; its requests stall on
    Pebble Time 2 after the first message.
  - Keep AppMessage buffers bounded (`input: 2048`, `output: 1024`) and trim
    multi-message poll responses under `ROOM` (`1100` bytes) in `src/pkjs/index.js`
    so replies never overflow the watch's 2 KB inbox. The whole reply is also
    held under `REPLY_MAX` (`1900`) in UTF-8 bytes: names have accents.
  - Preserve the `READY` (`15025`) startup handshake so the phone answers before
    the watch writes.
  - Preserve sequence reconciliation (`seq`, `acked`, `lastPost`, `applied`,
    `heard`, `pitcherNo`, `pageInning`, `pageSoftball`): offline watch pitches
    must never be overwritten by stale page snapshots, unchanged inning echoes
    must not snap local inning advances back, and higher `pitcherNo` always wins.
  - Take the page's `play` and `inning` only once it has everything of ours
    (`settled`), and otherwise leave `applied` alone: the page then says them
    again. `game.inning()` is the page's number; `play.inning` is the last inning
    we fielded, one behind it while an away team bats.
  - Never commit a `localhost` relay override in `src/embeddedjs/link.js`;
    `BASE` must stay `https://dugoutrelief.com/api/v1/watch/`.
- **Privacy:** The watch link carries uniform numbers (`#12`), counts,
  `batterFirst`, pitching changes, inning, sport, limits, rest bands, who can
  come in (`arms`), who bats (`order`, `batsFirst`), and the at-bat (`play`:
  side, balls, strikes, outs, who's up), the score (`score`), and the game's
  time limits (`noNew`, `stop`, `warnAt`). Child names only in
  `names`, which Dugout Relief sends only once the team's owner agrees: short
  ones, shown on screen (`link.nameOf`), never sent back, never in the
  launcher's line, and dropped when a message comes without them.

## UI, accessibility, and copy rules

- **Both watch shapes:** Every layout, font, prompt, or copy change must fit
  both `emery` (200×228) and `gabbro` (260×260). On `gabbro`, respect chord
  widths and stop horizontal text short of the right-edge `B`/`S`/`F` glyphs.
- **64-color fidelity:** Use only exact Pebble 64-color values (`0`, `85`, `170`,
  `255` per channel) from `src/embeddedjs/ink.js`. Keep `#FFFFFF` paper and
  `#000000` ink on The Mound; reserve Error Red (`#AA0000`) and red backlight
  strictly for reaching the daily limit.
- **Partial redraws:** Use bounded `render.begin(x, y, w, h)` updates for
  high-frequency animations (500 ms button hold fill, 2500 ms `Out?` drain bar).
- **Buttons first:** Physical buttons must reach every action. Keep touch
  optional and gated by `Natives.touch_enabled()`, `link.tap`, `!menu`, and
  `!game.play.batting`.
- **Copy discipline (see `BRAND.md` §6):** American spelling, serial comma,
  sentence case, both baseball (pitches) and softball (innings), no emoji, no
  exclamation marks, no hype buzzwords. Never call the watch relay "sync"—use
  `link`, `Not linked`, `Unlink phone`, `Up to date`, `Sending`, and
  `No signal`.

## Verification before finishing

1. `just check` passes: Knip, unit tests, and a build for both watches. CI runs
   the same thing, then fails if `src/embeddedjs/min/` isn't committed. While
   working, `just test` takes seconds.
2. Update `knip.json` if you add or move entry or project modules.
3. For a UI change, look at both emulators: `just dev emery` and
   `just dev gabbro`, then `just screen emery` saves `build/emery.png`. If an
   install fails or hangs, run `just stop` and try again.
4. Keep unrelated working-tree files untouched unless asked.
