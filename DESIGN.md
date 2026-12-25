---
name: Dugout Relief (Pebble)
description: Pitch counts on your wrist. Companion pitch and innings counter for
  Pebble Time 2 and Pebble Time Round 2, carrying the Dugout Relief brand onto
  sunlit e-paper.
colors:
  paper: "#ffffff"
  ink: "#000000"
  relief-green: "#005555"
  warning: "#aa5500"
  error: "#aa0000"
  muted: "#555555"
  track: "#aaaaaa"
  backlight-default: "#ffffff" # stands for the coach's own backlight color, which the app restores
  backlight-band: "#ff5500"
  backlight-limit: "#ff0000"
  brand-blue: "#1b4965"
  brand-dirt: "#d4a574"
  brand-green: "#1a6e63"
  brand-paper: "#ecf0f1"
typography:
  count:
    fontFamily: "Big Shoulders Display"
    fontSize: "100px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "normal"
  sentence-rect:
    fontFamily: "Gothic-Bold"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "normal"
  sentence-round:
    fontFamily: "Gothic-Bold"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "normal"
  name:
    fontFamily: "Gothic-Bold"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "normal"
  menu:
    fontFamily: "Gothic-Bold"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "normal"
  row:
    fontFamily: "Gothic-Bold"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "normal"
  of:
    fontFamily: "Gothic-Regular"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "normal"
  status:
    fontFamily: "Gothic-Bold"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "normal"
  store-wordmark:
    fontFamily: "Big Shoulders Display, Libre Franklin, sans-serif"
    fontSize: "48px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "normal"
  store-subtitle:
    fontFamily: "Libre Franklin, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: "normal"
rounded:
  gauge-rect: "0px"
  prompt: "6px"
  menu-item: "8px"
  full: "999px"
spacing:
  notch-bleed: "3px"
  pad-rect: "6px"
  inset-round: "6px"
  bar-h: "8px"
  menu-inset-rect: "10px"
  arc-thick: "14px"
  action-bar-w: "34px"
  menu-row-h: "36px"
components:
  action-bar:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    width: "{spacing.action-bar-w}"
  action-bar-active:
    backgroundColor: "{colors.relief-green}"
    textColor: "{colors.paper}"
  gauge-track:
    backgroundColor: "{colors.track}"
    height: "{spacing.bar-h}"
  gauge-fill:
    backgroundColor: "{colors.relief-green}"
    height: "{spacing.bar-h}"
  prompt-card:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.prompt}"
  notice-toast:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.prompt}"
    height: "30px"
  touch-flash:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.prompt}"
    width: "70px"
    height: "26px"
  menu-surface:
    backgroundColor: "{colors.relief-green}"
    textColor: "{colors.paper}"
  menu-row-selected:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.relief-green}"
    rounded: "{rounded.menu-item}"
    height: "{spacing.menu-row-h}"
---

# Design System: Dugout Relief (Pebble)

## Overview

**Creative North Star: "The Wrist Scoreboard & Sunlit Mound"**

Dugout Relief on Pebble extends the Dugout Relief web app's "Dugout Workbench &
Sunlit Scoreboard" onto the coach's wrist. Rather than shrinking a phone
interface onto a watch, it strips game-day pitching down to one ultra-legible
scoreboard surface (`The Mound`) built for Pebble's 64-color transflective
e-paper displays: Pebble Time 2 (`emery`, 200×228 rectangular) and Pebble Time
Round 2 (`gabbro`, 260×260 circular).

Every visual choice balances two commitments: instant family recognition with
Dugout Relief—the same giant condensed Big Shoulders Display count, the same
calm Relief Green / Warning / Error Red state grammar, the same plain
coach-to-coach wording, and the same Coach at the plate mark—and total honesty
toward Pebble hardware. Pure white paper, pure black ink, solid undithered
colors, crisp physical-button affordances, and distinct haptic patterns keep
the coach's eyes on the pitcher rather than the screen.

**Key Characteristics:**
- **Sunlight-First E-Paper:** Pure white canvas and pure black ink hold razor
  contrast in noon sun without needing the backlight.
- **Scoreboard Anchor:** One 100px Big Shoulders Display numeral commands the
  entire watch face, answering the main question in a half-second glance.
- **Hardware-Native Geometry:** Rectangular Pebble Time 2 uses a right-edge
  action bar and horizontal notched track; circular Pebble Time Round 2 wraps
  the gauge into a 300° outer arc with chord-fitted centered typography.
- **Multi-Channel Calm:** Color, plain words, gauge notches, haptics, and
  Pebble Time 2 backlight tint work together so a coach never misses a rest
  threshold or daily limit.

## Colors

Dugout Relief's web palette is translated directly to the nearest solid entries
in Pebble's 64-color palette (`src/embeddedjs/ink.js`, 2 bits per channel:
`0`, `85`, `170`, `255`) so Poco renders flat, crisp fills with zero dithering.
Store assets and launcher icons retain the parent web hex values.

### Primary & Canvas

- **E-Paper White** (`paper`, `#ffffff`): Primary canvas on The Mound, inverted
  text on the Time 2 action bar, prompt cards, notices, and the selected menu
  pill. Pure white replaces the web app's `#ecf0f1` because reflective e-paper
  relies on ambient light rather than emissive brightness.
- **Scoreboard Black** (`ink`, `#000000`): Primary count numerals, pitcher
  identifier, balls-strikes-outs row, rest-band notches, Time 2 action bar,
  prompt cards, notices, and touch flashes. Replaces web `#2c3e50` for maximal
  edge sharpness on low-DPI pixels.

### Status & Gauge Tones

- **Relief Green** (`relief-green`, `#005555`, `GColorMidnightGreen`): Pebble
  counterpart to web Relief Green (`#1a6e63`). Fills the gauge during normal
  progress, highlights active/held buttons, and grounds the full-screen Menu
  overlay so the menu is unmistakable in a quick glance.
- **Warning Amber** (`warning`, `#aa5500`, `GColorWindsorTan`): Pebble
  counterpart to web Warning (`#8a4b08`). Colors the gauge and sentence when
  within 2 pitches of a rest band or limit (or 1 inning left in softball),
  when crossing a rest band mid-batter (`Finish the batter`), and when link
  status or waiting counts report `No signal`.
- **Error Red** (`error`, `#aa0000`, `GColorDarkCandyAppleRed`): Pebble
  counterpart to web Error Red (`#b93a2c`). Reserved strictly for reaching the
  daily pitch or innings limit: turns the 100px headline count, gauge sweep,
  and sentence red.

### Neutrals

- **Muted Slate** (`muted`, `#555555`): The gauge track's outline (`emery`) and
  end caps (`gabbro`), link status (`Up to date`, `Sending`,
  `Connecting`, `Not linked`, `Quiet Time`), `of 85` denominator, dimmed count
  while batting, Round 2 resting `B`/`S`/`F` letters, and inactive action-bar
  labels/dividers.
- **Gauge Track** (`track`, `#aaaaaa`): Unfilled gauge track, hairline row
  divider on Time 2, secondary text on dark surfaces (hold labels on the action
  bar, prompt sub-lines, draining timer bar), and inactive Round 2 letters when
  `sOnly` is active. On white it is 2.3:1, so it never marks an edge alone: the
  gauge is outlined in Muted Slate (7.5:1).
- **Inactive keys** sit below 3:1 on purpose (`muted` on black, `track` on
  white). They do nothing while dimmed, which WCAG 1.4.11 exempts, and the
  64-color palette has no gray between.

### Backlight Tints (Pebble Time 2)

- **Default** (`backlight-default`): The coach's own backlight color (white
  unless they changed it), during normal play and upon exiting the app.
- **Band Orange** (`backlight-band`, `#ff5500`): Tints the backlight when a
  pitcher crosses a Little League rest-day band; returns to the default once
  play moves past the warning.
- **Limit Red** (`backlight-limit`, `#ff0000`): Tints the backlight when the
  pitcher reaches the daily limit and persists until the count drops below the
  limit or a new pitcher/game begins. Off while we bat, when no one is
  pitching; back when we take the field.

### Brand & Store Palette (Shared with Web)

- **Baseball Blue** (`brand-blue`, `#1b4965`): Background tile of the Coach at
  the plate launcher icon (`resources/images/menu-icon.png`), store icons
  (`store/icon-80.png`, `store/icon-144.png`), and Pebble Appstore banners
  (`store/banner-emery.png`, `store/banner-gabbro.png`).
- **Infield Dirt** (`brand-dirt`, `#d4a574`): Infield diamond inside the Coach
  at the plate mark. Fill only; never used as text.
- **Web Neutral Light** (`brand-paper`, `#ecf0f1`): Home plate fill inside the
  brand mark.

### Named Rules

**The Pure Paper Rule.** On-watch surfaces always use `#ffffff` paper and
`#000000` ink for the live Mound view—never gray backgrounds and never a
dark-mode default—so reflective e-paper stays readable in direct sunlight.
**The 64-Color Fidelity Rule.** Every on-watch color token must be an exact
Pebble 64-color value (`00`, `55`, `aa`, `ff` per channel) so fills never
dither.
**The Red At The Limit Rule.** Inherited from the Dugout Relief web app: Error
Red (`#aa0000`) and the red backlight tint appear only at the daily limit and
never before it; Relief Green and Warning Amber carry every step on the way.
**The Multi-Channel Status Rule.** Inherited from the Dugout Relief web app:
status never relies on color alone; every warning pairs color with explicit
plain-English copy, gauge position, and distinct haptics.

## Typography

The watch carries Dugout Relief's scoreboard display voice through a custom
bitmap of **Big Shoulders Display** while delegating all prose, labels, and
chrome to Pebble's built-in **Gothic** system fonts (`src/embeddedjs/ink.js`)
to stay sharp at small pixel sizes and preserve scarce watch RAM. Off-watch
store banners pair **Big Shoulders Display** with **Libre Franklin**, matching
the web app.

**Display Count Font:** Big Shoulders Display (`BigShoulders-100.fnt`,
compiled monochrome bitmap from `src/embeddedjs/assets/BigShoulders.ttf`,
characters `0`–`9` only)\
**Watch UI Font:** Pebble system `Gothic-Bold` and `Gothic-Regular`\
**Store Graphics Fonts:** Big Shoulders Display + Libre Franklin

### Hierarchy

- **Count** (`F.count`, Big Shoulders Display, 100px monochrome bitmap): The
  current pitcher's pitch count (or innings pitched in softball). Always
  centered in the content area.
- **Sentence** (`F.sentence`, Gothic-Bold, 28px on Time 2 / 24px on Round 2):
  The single plain-English next-step message (`3 to 1 rest day`,
  `Finish the batter`, `At the limit`, `6 innings left`) and primary prompt
  title (`Out? Press S`).
- **Letter** (`F.letter`, Gothic-Bold, 28px on Time 2 / 24px on Round 2): The
  three physical button letters (`B`, `S`, `F`).
- **Name** (`F.name`, Gothic-Bold, 24px): Pitcher identifier (`#12`, or `Hank`
  with short names on; `Pitcher`, `New pitcher`). At bat, the batter's name.
- **Menu** (`F.menu`, Gothic-Bold, 24px): Full-screen menu item labels, and the
  `New pitcher` list (`#7 · 85 left`, `#7 · 6 innings`, `Others on phone`).
- **Row / Sentence Small** (`F.row` & `F.sentenceSmall`, Gothic-Bold, 18px):
  Balls-strikes (`0-0`), inning (`Inning 1`), touch flash pills (`Ball`,
  `Strike`, `Foul`, `In play`), notice toast text, and fallback size when a
  pitcher name, sentence, or menu item is too wide for 24–28px.
- **Of** (`F.of`, Gothic-Regular, 18px): Limit denominator (`of 85`,
  `of 6 innings`) and offline waiting line (`3 waiting, last sent 4m ago`).
- **Status** (`F.status`, Gothic-Bold, 14px): Link status (`Up to date`,
  `No signal`, `Quiet Time`, or the score, `Us 3-5`), Round 2 bottom status (`Inn 1 · Up to date`),
  Time 2 action-bar hold captions (`Undo`, `Play`, `Menu`, `Out`, `Bat`,
  `Start`, `Field`), and menu header counter (`1 / 7`, in white). Prompt
  sub-lines (`Safe? Next pitch`) are 18px, and step down to this only if they
  don't fit.

### Text Fitting & Graceful Degradation

Every text slot uses `text()` in `src/embeddedjs/ink.js` (top-aligned box
placement matching Pebble's `graphics_draw_text`, with `…` truncation only as a
final fallback):

- **Pitcher name:** Steps down from `F.name` (24px) to `F.row` (18px) before
  truncating. On Time 2, if the link is healthy (`OK` and nothing waiting) and
  the name still collides with the status, the status yields so the name wins;
  problem states (`No signal`, `Sending`, `Connecting`, `Not linked`) always
  stay visible.
- **Next-event sentence:** Tries `F.sentence` (28px/24px), steps down to
  `F.sentenceSmall` (18px), swaps to tighter phrasing (`Finish batter`,
  `Dugout Settings`), and finally wraps whole words onto line 2 rather than
  clipping.
- **Notices:** Step down from 18px to 14px before truncating. On Round 2 they
  get a wider box (`layout.wide`), and so does the sentence at bat, when there
  is no ring.
- **Waiting line:** Tries combinations from most informative to shortest
  (`of 85 · 3 waiting, last sent 4m ago` → `3 waiting, last sent 4m ago` →
  `3 waiting, 4m ago` → `of 85 · 3 waiting` → `3 waiting`) until one fits.
- **Round 2 menu:** Steps down from 24px to 18px when a row approaches the
  circular rim; unselected rows that still exceed the chord width are omitted
  rather than clipped to fragments.

### Named Rules

**The Sentence-Case Headline Rule.** Inherited from the Dugout Relief web app:
all sentences, prompts, notices, and menu labels use sentence case. Only the
hardware key glyphs (`B`, `S`, `F`) are uppercase.
**The Bitmap Digit Budget Rule.** Custom bitmap fonts on the watch bundle only
the exact characters rendered (`0`–`9` in `BigShoulders-100`) to keep binary
size and watch RAM lean.

## Layout

The watch app has exactly one live screen (`The Mound`) and one modal list
(`Menu`). Platform geometry is split cleanly at build time via
`src/embeddedjs/manifest.json`: `emery` loads `shape-rect.js` and `gabbro`
loads `shape-round.js`.

### Pebble Time 2 (`emery`, 200×228 rectangular)

- **Two-zone split:** 166px content column on the left (`contentW = 166`,
  6px horizontal margin) and a 34px full-height black Action Bar docked to the
  right edge (`BAR_W = 34`, matching Pebble's system ActionBarLayer width).
- **Vertical stack (top to bottom):**
  1. **Header row:** Pitcher identifier left (`x: 6`), link status right.
  2. **Headline count:** 100px Big Shoulders digits centered in the 166px column.
  3. **Denominator / waiting line:** 18px regular centered directly beneath the
     count (`of 85` or waiting message).
  4. **Limit gauge:** 8px tall horizontal bar (`x: 8`, `w: 150`), with 2px wide
     black rest-band notches extending 3px above and 3px below (`h: 14`).
  5. **Next-event sentence:** Centered 2-line region filling the space between
     the gauge and bottom rule; prompts and notices slide directly over this
     region.
  6. **Bottom row:** 1px `track` hairline rule above `0-0` + 3 out dots (left)
     and `Inning N` (right).

### Pebble Time Round 2 (`gabbro`, 260×260 circular)

- **Outer ring gauge:** 300° clockwise arc from 210° (7 o'clock) to 510°
  (5 o'clock), inset 6px from the bezel, 14px thick, leaving a 60° open gap at
  the bottom for status text. Rest-band notches cut radially across the ring
  (3px thick, extending 2px outside and 1px inside).
- **Chord-fitted vertical stack (centered):**
  1. **Top row:** `0-0` + 3 out dots tucked as high as an 80px chord permits.
  2. **Pitcher identifier:** Centered inside the inner chord (`#12`).
  3. **Headline count:** 100px Big Shoulders digits centered on the dial.
  4. **Denominator / waiting line:** Centered below the count.
  5. **Next-event sentence:** Centered 2-line block between `of 85` and the
     bottom status; prompts fit cleanly inside the inner arc chord (`L.prompt`).
  6. **Bottom status:** `Inn 1 · Up to date` centered in the arc's 60° bottom
     gap (minimum 130px chord).
- **Perimeter key glyphs:** `B`, `S`, and `F` sit on the right inner arc at
  `GLYPH_R` (96px) from the center (60°–120°), aligned vertically with the watch's three
  right-side buttons. Every horizontal text box between 60° and 120° stops
  short of the glyphs so copy never collides with `B`, `S`, or `F`.

### Partial Redraw & Battery Discipline

High-frequency visual updates (`hold` key fill at ~30 fps / 33 ms and the
`Out?` draining bar at 250 ms) draw only their bounded dirty rectangle via
`render.begin(x, y, w, h)` whenever possible, avoiding full-frame redraws
during held keys. Trigonometric notch endpoints on Round 2 are cached per
pitcher band set so `gauge()` never recalculates `sin`/`cos` per frame.

### Named Rules

**The One-Screen Rule.** Every live game-day question is answered on The Mound
without scrolling or tab-switching; secondary actions live behind long-press
Down (`Menu`).
**The Chord-Safe Round Rule.** On circular screens, every text row, prompt box,
and menu item must fit its horizontal chord—and stop short of the right-edge
button letters—so nothing clips into the bezel or arc. The screen never changes
size, so `layout` holds the fitted pixels; menu rows still work theirs out.
**The Decision Point Rule.** Inherited from the Dugout Relief web app: prompts
(`Out? Press S`, `Three outs`, `New game?`) appear only at the exact moment a
decision is needed and vanish immediately afterward; never add standing chrome
for occasional paths.

## Elevation & Depth

Like the Dugout Relief web app, the Pebble watch app is strictly flat—zero drop
shadows, zero gradients, zero translucency. On a 64-color e-paper screen,
depth is communicated purely through polarity inversion and full-surface color
changes:

- **Layer 0 (Base Mound):** White paper (`#ffffff`) with black ink (`#000000`).
- **Layer 1 (Transient overlays):** Prompts (`Out? Press S`, `Three outs`,
  `New game?`), toast notices (`Not counted`, `New pitcher`, `Inning 2`), and
  touch flashes (`Ball`, `Strike`, `Foul`, `In play`) invert to solid black
  rounded cards (`#000000`) with white ink, sliding up 12px over 200ms into
  place over the sentence slot.
- **Layer 2 (Full-screen Menu):** Shifts the entire canvas to solid Relief
  Green (`#005555`) with white labels and an inverted white pill (`#ffffff`)
  marking the active row.

### Named Rules

**The Zero Ambient Shadow Rule.** Inherited from the Dugout Relief web app:
communicate focus and overlays through solid contrast flips and clean edges,
never shadows or blur.

## Shapes

The form language pairs sharp structural gauges with friendly, functional
rounded overlays:

- **Sharp (`0px`):** Rectangular gauge bar and rest-band notches on Time 2,
  full-bleed right Action Bar, and hairline dividers.
- **Prompt & Notice Radius (`6px`):** All transient inverted overlays on The
  Mound—decision prompts, 30px-tall notice toasts, and 70×26px touch flash
  badges.
- **Menu Pill Radius (`8px`):** The selected row highlight inside the Relief
  Green Menu.
- **Circular (`999px` / arcs):** The 300° Round 2 limit arc, 4px-radius out
  indicator dots (solid black = out; 1px black outline over white = open), and
  the expanding 16px-radius Relief Green disc behind Round 2 button letters on
  press or hold.

## Components

### Limit Gauge (`shape.gauge`)

The visual anchor of arm health, paired directly with the 100px count.
- **Geometry:** 8px horizontal bar (`emery`) or 300° outer arc, 14px thick
  (`gabbro`).
- **States:** Track in `#aaaaaa`, edged in `#555555` so its full length reads in
  the sun: a 1px outline on `emery` around the unfilled part (the fill, 5:1 or
  more on white, covers the rest), a 1° cap at each end of the arc on
  `gabbro`; fill in Relief Green (`#005555`) normally,
  Warning Amber (`#aa5500`) near a threshold or mid-batter crossing, and Error
  Red (`#aa0000`) at the limit (animating a 300 ms eased sweep when crossing
  the daily limit). It stays red, with the count, for as long as they're at
  the limit: while we bat, and after the game ends on the phone.
- **Rest-band notches:** Drawn in `#000000` at each Little League baseball rest
  threshold below the daily limit (2px vertical ticks overhanging 3px on
  `emery`; 3px radial ticks on `gabbro`). Omitted in softball or when no limit
  is set.

### Action Bar (`emery`) & Perimeter Keys (`gabbro`)

Physical button signifiers tied directly to Pebble's Up, Select, and Down
hardware keys.
- **Default labels:** `B` / `Undo`, `S` / `Play`, `F` / `Menu` on `emery`
  (28px letters in white over 14px captions in `#aaaaaa`, separated by 1px
  `#555555` dividers on a 34px black bar); `B`, `S`, `F` letters alone on
  `gabbro` (24px `#555555`).
- **Context overrides (`sNow` / `sOnly`):** During prompts or batting, Select's
  caption switches to its immediate action (`Out`, `Bat`, `Start`, `Field`) in
  high-contrast ink/white. When only Select is valid (`Three outs`, `New game?`,
  or batting), `B` and `F` dim to `#555555` (`emery`) or `#aaaaaa` (`gabbro`).
  Under a prompt that waits for an answer, holding them does nothing either,
  beyond what any press does (lights the screen, stops the limit's repeat):
  Back first, then hold Up to undo a third out. `Out?` leaves all three working.
- **At bat:** With a batting order, `B` and `F` become up and down arrows
  (`Prev`, `Next` on `emery`). The batter's number is the 100px headline in
  Relief Green, so it isn't read as a count; a batter with no number shows
  their spot in Neutral Muted, named in the header (`Batter 3`). `Field` sits
  under `S` on both watches. No gauge,
  `of 85` or balls-strikes-outs row.
- **Press & hold feedback:** A short press lights the key in Relief Green
  (`#005555`) for 120 ms. Holding a key animates a Relief Green fill rising
  from the bottom of the key cell (`emery`) or an expanding Relief Green disc
  up to 16px radius (`gabbro`) over 500 ms until the long-press action fires.

### Next-Event Sentence

One plain-English status message (up to two centered lines) evaluated in strict
priority order (`sentence()` in `src/embeddedjs/mound.js`):

1. Batting half-inning → `"On deck #7"` / `"In the hole #4"` (`fill`; "Then"
   for "In the hole" where it won't fit), or with no order from Dugout Relief
   `"We're batting"` / `"Press S to field"`
2. Unclaimed link code → `"Code 1234 5678"` / `"Dugout Relief Settings"` (`fill`)
3. Requesting code → `"Getting a code"` (`fill`)
4. Linked, no active game → `"Start the game"` / `"in Dugout Relief"` (`fill`)
5. Linked, no limits yet → `"Open Dugout Relief"` / `"for limits"` (`fill`)
6. Softball at limit → `"At the limit"` / `"Finish the inning"` (`error`)
7. Softball active → `"N innings left"` (`warn` at 1 left, else `fill`)
8. Baseball at limit → `"At the limit"` / `"Finish the batter"` (or `"Change pitchers"`) (`error`)
9. Baseball band crossed mid-batter → `"Finish the batter"` / `"Still N rest day(s)"` (`warn`)
10. Baseball active → `"N to the limit"` or `"N to M rest day(s)"` (`warn` at ≤2 away, else `fill`)

Normal-state text renders in black (`#000000`); warning and error states tint
the text in `#aa5500` or `#aa0000`. Two lines sit one font height apart, centered
in the box, at either size.

### Prompts & Notices

Inverted `#000000` rounded cards (`6px` radius) sliding up 12px over 200 ms on
top of the sentence area:
- **`Out? Press S` / `Safe? Next pitch`:** Triggered by `In play` (long Select
  or horizontal swipe). Includes a 3px-tall `#aaaaaa` bar along the bottom edge
  that drains over 2500 ms; letting it run out, pressing Back, or counting the
  next pitch answers "safe".
- **`Three outs` / `Press S to bat`:** Triggered on the 3rd out; stays open
  until Select (switches to batting) or Back ("not yet"). A third out counted on
  the phone opens it too.
- **`New game?` / `Press S to start`:** Triggered from Menu or on launch when
  an in-progress game has sat idle for more than 6 hours.
- **`New pitcher?` / `Press S to start`** and **`Unlink phone?` / `Press S to
  unlink`:** Triggered from Menu; neither can be undone. Linked, `New pitcher`
  opens the list instead.
- **Notice toast:** Single-line 30px card shown for 2000 ms for confirmations
  and remote changes (`Not counted`, `Nothing to undo`, `Count is 0`,
  `Change on phone`, `New pitcher`, `#7 pitching`, `Back to #12`, `Inning N`,
  `Batting`, `In the field`, `Extras on phone`, `Count from Dugout`, `Us 3-5`,
  `No new inning in 15 min`, `Hard stop in 5 min`, `Time's up`).
- **A pitch or batter from the phone:** Quiet. The numbers move, with no buzz
  and no toast over the sentence, unless it reaches the limit: that buzzes,
  sweeps, and lights red as it does here. Nor does it turn the backlight on or
  keep it on, unless it reaches the limit or makes the third out. A change of side
  or inning is felt and said once, and closes an open menu or prompt.

### Touch Flash Pill

When touch input is enabled and a coach taps a `B`/`S`/`F` band (30–800 ms
hold, ≤16px movement, inside glass radius on Round 2) or swipes horizontally
(≥60px X, <40px Y), a 70×26px inverted `#000000` pill (`6px` radius) flashes
beside the corresponding button letter for 400 ms displaying `Ball`, `Strike`,
`Foul`, or `In play`.

### Menu Overlay

Full-screen Relief Green (`#005555`) list opened by long-pressing Down:
- **Header:** `Menu` + `1 / N` on `emery` (26px header with 1px `#aaaaaa`
  rule); centered `Menu · 1 / N` on `gabbro` (38px header,
  138px wide: the chord there).
- **Rows:** 36px row height, white labels (`F.menu` 24px, stepping to 18px if
  needed); selected row sits on a `#ffffff` rounded pill (`8px` radius) with
  `#005555` text. `emery` shows a 5-row scrolling window; `gabbro` centers the
  selected item on the widest horizontal chord.
- **Navigation:** Up/Down move selection, Select runs the item, Back closes.
  It opens on the first row, or on `New pitcher` while the sentence says
  `Change pitchers`.

### Balls-Strikes & Out Dots Row

Displays `B-S` (e.g., `3-0`) in `F.row` (18px bold black) followed by three
4px-radius circles spaced 12px apart (filled black = out; white center with
black ring = open). Positioned at the bottom beside `Inning N` on `emery`, and
at the top inside the arc on `gabbro`.

### App Glance & Store Presence

- **App Glance (`src/c/natives.c`):** Updates Pebble's launcher subtitle on
  every state change: `#12: 18 of 85` (baseball), `#7: 2 of 6 innings`
  (softball), `N pitches` (unlinked), or `No game under way`.
- **Icons & Banners:** Launcher icon (`resources/images/menu-icon.png`) and
  store icons (`store/icon-80.png`, `store/icon-144.png`) show the Coach at the
  plate mark on Baseball Blue (`#1b4965`). Store banners
  (`store/banner-emery.png`, `store/banner-gabbro.png`) place the mark,
  "Dugout Relief" (Big Shoulders Display), and "Pitch counts on your wrist"
  (Libre Franklin) on `#1b4965` beside an actual device render of The Mound.

### Haptic & Backlight Vocabulary (`src/embeddedjs/haptics.js`)

| Event                  | Vibration Pattern (ms)         | Backlight (Time 2) | Notes                                  |
| ---------------------- | ------------------------------ | ------------------ | -------------------------------------- |
| Ball                   | `[30]`                         | Default            | Optional via `ticks` toggle            |
| Strike                 | `[30, 90, 30]`                 | Default            | Double-tick distinguishes from Ball    |
| Foul                   | `[60]`                         | Default            | Also used for `Out, no pitch`          |
| In play / Hit by pitch | `[120]`                        | Default            | Also confirms remote update from phone |
| At bat: any button     | None                           | Default            | A buzz means a pitch or a warning      |
| Undo / Take off 1      | `[30, 60, 30, 60, 30]`         | Re-evaluated       | Triple-tick; skipped if nothing to undo |
| Near band or limit     | `[80, 120, 80]`                | Default            | 2 pitches away (baseball) / 1 inn left |
| Time limit near or up  | `[100, 100, 100, 100, 400]`    | Default            | Two short, one long; turns the light on |
| Rest band crossed      | `[300, 150, 300]`              | Orange (`#ff5500`) | Cancels any tick in progress           |
| Daily limit reached    | `[500, 200, 500, 200, 500]`    | Red (`#ff0000`)    | Repeats once after 20 s until button/tap |

Active play keeps the backlight awake and automatically releases it after 15
minutes idle (`IDLE_LIGHT_MS`). Active means here: a button, a tap, or news worth
a buzz, not each pitch counted on the phone.

## Do's and Don'ts

### Do:

- **Do** keep pure white (`#ffffff`) canvas and pure black (`#000000`) primary
  ink on The Mound for maximum direct-sunlight contrast.
- **Do** use only exact Pebble 64-color tokens from `src/embeddedjs/ink.js` so
  every gauge, pill, and background renders solid with zero dithering.
- **Do** pair every warning color with explicit plain-English text, gauge
  position, and a distinct haptic pattern (plus Time 2 backlight tint).
- **Do** keep every feature reachable by physical buttons alone; treat touch as
  an optional accelerator gated by Pebble's Touch setting and Dugout Relief's
  `tapCount` toggle.
- **Do** verify both `emery` (200×228 rectangular) and `gabbro` (260×260
  circular) geometry—including chord width and right-edge `B`/`S`/`F` clearance
  on Round 2—before shipping layout or copy changes.
- **Do** use sentence case for every message, prompt, and menu row, and follow
  Dugout Relief's shared vocabulary (`rest day`, `under way`, `No signal`,
  `Up to date`, `link` rather than `sync`).
- **Do** use partial redraws (`render.begin(x, y, w, h)`) for high-frequency
  animations like the 500 ms button hold fill and the 2.5 s `Out?` drain bar.

### Don'ts:

- **Don't** use Error Red (`#aa0000`) or red backlight before the pitcher
  actually reaches the daily limit (The Red At The Limit Rule).
- **Don't** add ambient drop shadows, gradients, decorative icons, or a second
  navigation tab to the watch app.
- **Don't** use Infield Dirt (`#d4a574`) as text on store graphics or try to
  force dithered web hex values onto Pebble's 64-color screen.
- **Don't** bundle full character sets in custom bitmap fonts; keep
  `BigShoulders-100` restricted to `0`–`9` to stay within Pebble RAM limits.
- **Don't** transmit or render full player names over the watch link; use the
  uniform number (`#12`), the short name Dugout Relief sends once the team's
  owner agrees (`Hank`, `Sam H.`), or the generic fallback (`Pitcher`).
- **Don't** call the watch relay "sync", or promise lineup editing or
  season stats on the wrist.
- **Don't** leave prompts or backlight awake indefinitely: `Out?` drains after
  2.5 s, notices clear after 2 s, limit repeat stops on any input, and idle
  backlight releases after 15 minutes.

---

## Appendix: Watch Architecture & Parent Brand Alignment

### Cross-Surface Alignment (Web vs. Pebble)

| Dimension        | Dugout Relief Web App                      | Dugout Relief Pebble Watch App                |
| ---------------- | ------------------------------------------ | --------------------------------------------- |
| Role             | Lineups, Bullpen, Pitching, Schedule, Stats | Live pitch & innings counting on the wrist    |
| Mark             | Coach at the plate (`#1b4965` / `#d4a574`) | Same mark on launcher icon & store banners    |
| Display numerals | Big Shoulders Display (56px / 96px live)   | Big Shoulders Display (100px bitmap `0`–`9`)  |
| UI body font     | Libre Franklin (14px–18px)                 | Pebble `Gothic` (14px–28px); Libre Franklin on banners |
| Canvas & ink     | `#ecf0f1` / `#ffffff` & `#2c3e50` (+ dark) | `#ffffff` paper & `#000000` ink (light only)  |
| Status colors    | `#1a6e63` / `#8a4b08` / `#b93a2c`          | `#005555` / `#aa5500` / `#aa0000` (64-color)  |
| Hardware alerts  | On-screen alerts & wake lock               | Haptic patterns, Time 2 RGB backlight, Glance |

### Watch Runtime & Transport Constraints

- **RAM budget:** Built on Moddable XS / Alloy (`src/embeddedjs/`); every KB of
  JavaScript consumes ~2 KB of watch RAM once loaded. Keep modules compact,
  avoid heavy abstractions, and cache derived geometry (such as Round 2 notch
  coordinates).
- **Storage budget:** Watch `localStorage` is one 8 KB file (`game.js` packs
  game state and up to 12 undo frames into numeric arrays under key `game`,
  version `2`; if a write hits quota, undo history is dropped first so the live
  count is never lost).
- **Phone relay (`src/embeddedjs/link.js` + `src/pkjs/index.js`):** Uses direct
  AppMessage JSON (`req`/`res`, 2048 B inbox / 1024 B outbox) rather than
  `pebbleproxy`. Outbound posts carry `{ seq, count, batterFirst, pitcherNo,
  heard }` to `https://dugoutrelief.com/api/v1/watch/links/{id}/messages` with
  exponential retry (1 s to 30 s). A failed poll waits longer each time too
  (3 s to 30 s), until the phone reconnects or a post gets through. Inbound 25 s
  long-polls trim multi-message
  backlogs under 1100 B on the phone and reconcile counts, pitcher numbers
  (higher `pitcherNo` wins), innings, sport, limits, and rest bands without
  clobbering unsent offline pitches.
- **Native FFI (`src/c/natives.c`):** Only integer arguments cross the JS↔C
  boundary on SDK 4.44 (`light_color`, `quiet_time`, `touch_enabled`, and
  byte-by-byte `glance_put` / `glance_show`).
