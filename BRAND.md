# Dugout Relief — Brand Guide (Pebble Watch Companion)

Aligned with the Dugout Relief parent brand (Rev 33, December 13, 2026) and
tailored for the Pebble Time 2 and Pebble Time Round 2 watch app (December 21,
2026). Unbuilt claims must be marked **Planned**; never publish planned claims
as fact.

## 1. Brand Overview

**Product name:** Dugout Relief (double meaning on purpose: relief from
game-day admin and the relief pitcher brought in when the starter is done).
**Watch app subtitle:** Pitch counts on your wrist.
**Category:** Game-day pitch and innings counter for Pebble smartwatches,
companion to the Dugout Relief web app (`dugoutrelief.com`).
**Audience:** Volunteer youth baseball and softball coaches, especially parent
coaches in rec and Little League programs coaching after work. Core divisions
are Coach Pitch through Majors, with older divisions (Intermediate, Junior, and
Senior, up to league age 16) supported. Softball is a full sport, not an
add-on: copy names both wherever pitching comes up.
**Target watches:** Pebble Time 2 (`emery`) and Pebble Time Round 2 (`gabbro`),
running Pebble SDK 3 / Alloy.
**League scope:** Little League regular-season pitching limits and rest days
pushed from Dugout Relief (or the coach's own numbers entered under **Other**
in the web app). The watch checks only the limits and rest bands Dugout Relief
sends; never claim automatic support for other leagues or tournament rules.
**Rest days:** All baseball divisions (Minors–Senior) count rest from the first
pitch to the pitcher's last batter, not the final pitch total (Little League
threshold rule). Softball counts innings pitched, so rest bands do not apply.
**Mission:** Keep the pitch and innings counts honest on your wrist, so coaches
can keep their eyes on the game.
**Price:** Free. No account, no subscription, no ads. See section 10a.

## 2. Brand Promise

**Shared brand headline:** Fair and fun for the kids. Easier for you.
**Watch headline:** Pitch counts on your wrist.

Removes the pocket-check juggle during live innings: count every pitch by feel
on your watch, know when a rest bracket or daily limit is coming up, and keep
Dugout Relief up to date automatically.

**The contract**

- Pair your watch to Dugout Relief once with an 8-digit code in Dugout Relief
  Settings. No account needed.
- Count pitches by feel on physical buttons while watching the pitcher. Distinct
  haptics confirm every pitch and warn before a rest threshold or daily limit.
- Watch and web app stay in step during the game. Pitcher changes, innings,
  limits, and rest bands come from Dugout Relief; every pitch counted on the
  wrist flows straight back to the Dugout's Pitching view.
- Works with no signal in the dugout. Counts save to the watch immediately,
  queue safely while offline, and send once signal returns. Also works
  standalone without linking.
- Privacy holds on the wrist: the watch relay carries uniform numbers (such as
  `#12`), counts, innings, limits, and the score, never a roster. Short names only if the
  team's owner turns them on.

## 3. Positioning

**For** volunteer coaches of youth baseball and softball teams **who** track
pitch counts in the dugout while coaching the game, **Dugout Relief on Pebble**
is a wrist pitch and innings counter **that** tracks balls, strikes, outs,
Little League rest thresholds, and daily limits by feel, and keeps the Dugout
Relief web app current—without pulling out a phone.

**Shared position with the Dugout Relief web app:** Dugout Relief builds fair
lineups, guards arm health, and shows a season you can read from the scorebook
you already keep (working alongside GameChanger rather than replacing it). The
watch app owns one slice of that job—counting live pitches and protecting the
pitcher's arm—while leaving lineups, the full Bullpen, and season stats on
the phone or laptop where a larger screen belongs.

**What the watch app does not build:** lineup editing, roster management,
season stats, live play-by-play scorekeeping,
parent messaging, player ratings, accounts, or engagement clutter (no badges,
streaks, or feeds).

## 4. Core Values

Every parent Dugout Relief value carries directly onto the watch:

**Arm health.** Pitching limits (pitches in baseball, innings in softball),
rest-day brackets, and Little League's finish-the-batter rule are the entire
point of the screen.

**The coach decides.** The watch warns plainly (`Finish the batter`,
`At the limit`) and asks when a ball is put in play (`Out? Press S`). The coach
calls outs, decides when to bat or field, and handles pitching changes.

**Coach-centric.** Built for standing at the fence after work. Eyes-free
physical buttons, tactile feedback, sunlit e-paper legibility, and one screen
with nothing to hunt through.

**Focused.** Handles one of Dugout Relief's four game-day jobs—who threw too
much—and stops. No tabs, no setup wizard on the wrist, no pull-back design.

**Private by default, local first.** Rosters are children's data. The watch
needs no account and works standalone offline. When linked via 8-digit code,
the `dugoutrelief.com` relay carries only anonymous game-day state (uniform
number, counts, batter-start pitch, inning, sport, limits, and rest bands)—
never rosters, and short names only if the team's owner turns them on. **Two words, never mixed:** "link" is the watch's
connection to Dugout Relief (`Not linked`, `Unlink phone`, `Up to date`);
"online sync" is the web app's encrypted account feature across a coach's
devices. Never call the watch link "sync".

**Honest.** Plain numbers, plain words, and plain link status (`No signal`,
`3 waiting, last sent 4m ago`). Limits are defaults from Dugout Relief that
coaches still check against their league.

## 5. Visual Identity

The Pebble watch app carries the same visual identity as the Dugout Relief web
app—scoreboard numerals, sunlight-first legibility, flat geometry, and the
Coach at the plate mark—translated cleanly onto Pebble's 64-color transflective
e-paper displays (`emery` and `gabbro`).

### Color

**Off-watch brand palette (launcher icon, store icons, store banners, and web
app):**

| Name          | Hex       | Use                                                             |
| ------------- | --------- | --------------------------------------------------------------- |
| Baseball Blue | `#1B4965` | Primary brand ground on icons, store banners, and web controls. |
| Infield Dirt  | `#D4A574` | Infield diamond in the mark; web status tags. Fill only, never text. |
| Relief Green  | `#1A6E63` | Positive web state; parent hue of the watch's `#005555`.        |
| Warning       | `#8A4B08` | Web attention state; parent hue of the watch's `#AA5500`.       |
| Error Red     | `#B93A2C` | Web limit/conflict state; parent hue of the watch's `#AA0000`.  |
| Neutral Dark  | `#2C3E50` | Web body text.                                                  |
| Neutral Light | `#ECF0F1` | Web page ground; home plate fill in the brand mark.             |

**On-watch 64-color e-paper palette (`src/embeddedjs/ink.js`):**

Pebble's reflective 64-color screen supports four levels per RGB channel (`0`,
`85`, `170`, `255`). Light mode is the only mode: pure white paper and pure
black ink give the highest possible contrast in direct noon sunlight, while
Dugout Relief's status hues map to their nearest solid Pebble colors with zero
dithering.

| Token   | Hex       | Pebble Color              | Parent Mapping | Watch Use                                                        |
| ------- | --------- | ------------------------- | -------------- | ---------------------------------------------------------------- |
| `paper` | `#FFFFFF` | White                     | Neutral Light  | Main Mound canvas; inverted text on action bar, prompts, menu.   |
| `ink`   | `#000000` | Black                     | Neutral Dark   | Primary count, names, notches, Time 2 action bar, prompt cards.  |
| `fill`  | `#005555` | `GColorMidnightGreen`     | Relief Green   | Normal gauge fill, active key feedback, full-screen menu ground. |
| `warn`  | `#AA5500` | `GColorWindsorTan`        | Warning        | Near-limit warning, finish-the-batter rest warning, offline text. |
| `error` | `#AA0000` | `GColorDarkCandyAppleRed` | Error Red      | Daily limit reached: gauge fill/sweep, headline count, sentence. |
| `muted` | `#555555` | Dark Gray                 | Neutral Muted  | Link status, `of 85`, dimmed count while batting, inactive keys. |
| `track` | `#AAAAAA` | Light Gray                | Neutral Line   | Unfilled gauge track, hairline dividers, secondary dark-bg text. |

**Pebble Time 2 backlight tints (`src/embeddedjs/mound.js`):**
On Pebble Time 2's color backlight, warnings extend off the e-paper into the
light itself: the coach's own backlight color in normal play, orange
(`0xFF5500`) when a pitcher crosses a rest band, and red (`0xFF0000`) at the
daily limit—going back to the coach's color once the warning passes or the app
exits.

Rules: status is never color alone; every color state pairs with explicit words,
gauge position, and distinct haptics. Infield Dirt (`#D4A574`) stays on the
brand mark and off-watch assets, never as text.

### Typography

The watch app shares Dugout Relief's stadium-scoreboard character while
respecting watch RAM and low-DPI e-paper rendering:

- **Big Shoulders Display** — the shared Dugout Relief display voice. On the
  watch, bundled as a single 100px monochrome bitmap (`BigShoulders-100.fnt`,
  digits `0`–`9` only; SIL Open Font License in `src/embeddedjs/assets/OFL.txt`)
  for the giant pitch or innings count. In Pebble Appstore banners, sets the
  "Dugout Relief" wordmark.
- **Pebble Gothic (`Gothic-Bold` / `Gothic-Regular`, 14, 18, 24, and 28px)** —
  on-watch body, status, sentence, menu, and button-key font. Replaces web
  Libre Franklin on the watch so small text stays pixel-crisp on 200×228 and
  260×260 e-paper without burning watch RAM.
- **Libre Franklin** — used on Pebble Appstore banners (`Pitch counts on your
  wrist`) and throughout the Dugout Relief web app.

**Case rule:** Sentence case everywhere on screen (`Finish the batter`,
`At the limit`, `Take the field`, `Up to date`, `No signal`, `Out? Press S`).
Only the single-letter physical key indicators (`B`, `S`, `F`) are uppercase,
functioning as hardware chrome beside the buttons.

### Logo

**Coach at the plate** (shared with the Dugout Relief web app). Solid Infield
Dirt infield diamond on a Baseball Blue tile, with Neutral Light home plate at
the foot (point filling the bottom corner) and Baseball Blue mound just above.
Reads as the infield diamond first (shared by baseball and softball) and a
coach standing at the plate second.

- Three parts only: infield, mound, and plate. Holds cleanly down to the
  launcher menu icon (`resources/images/menu-icon.png`).
- Store assets: `store/icon-80.png`, `store/icon-144.png`,
  `store/banner-emery.png`, `store/banner-gabbro.png`.
- Always sits on its own Baseball Blue tile; no extra chrome or team logo
  replacement.

### Imagery, Motion, and Haptics

- **Graphics:** Pure geometric primitives drawn directly by Poco—linear bar or
  300° arc gauge with rest-band notches, 3 out circles (filled vs. outlined),
  and flat rounded cards for prompts. No stock photography, no cartoons, no
  decorative icons.
- **Store banners:** Real emulator captures of the watch face beside the Coach
  at the plate mark, "Dugout Relief" in Big Shoulders Display, and "Pitch
  counts on your wrist" in Libre Franklin on a flat Baseball Blue (`#1B4965`)
  background.
- **Motion:** Functional and short—key tap highlight (120 ms), hold-to-trigger
  fill (500 ms), prompt slide-up (200 ms), limit red sweep (300 ms), and the
  2.5 s draining timer bar on `Out? Press S`. Never decorative, never blocks
  the next button press.
- **Haptics (`src/embeddedjs/haptics.js`):** Part of the brand voice on the
  wrist—calm, short confirmation ticks per pitch type, escalating cleanly for
  near-threshold, rest-band crossing, and daily limit (repeating once after
  20 s until acknowledged).

## 6. Voice & Tone

**Direct.** Coach to coach, plain words that fit a 200px screen.
**Calm.** Game day is busy; never shout, even at the pitch limit.
**Confident, not absolute.** State the count and what comes next; never pretend
to override the coach.
**Action-oriented.** Name the exact key when a decision is needed (`Press S`).

| Context        | Don't say                           | Do say                                     |
| -------------- | ----------------------------------- | ------------------------------------------ |
| Store subtitle | "Smart wearable pitch analytics"    | "Pitch counts on your wrist"               |
| Next threshold | "Rest threshold approaching"        | "3 to 1 rest day"                          |
| Mid-batter     | "Threshold crossed mid-AB"          | "Finish the batter / Still no rest day"    |
| Pitch limit    | "MAX PITCHES EXCEEDED!"             | "At the limit / Finish the batter"         |
| Softball limit | "Inning quota reached"              | "At the limit / Finish the inning"         |
| Ball in play   | "Record defensive out?"             | "Out? Press S / Safe? Next pitch"          |
| Three outs     | "Half-inning complete"              | "Three outs / Press S to bat"              |
| Offline queue  | "Sync error: 3 pending events"      | "3 waiting, last sent 4m ago"              |
| Pitcher swap   | "Substitution confirmed"            | "#7 pitching"                              |

**Do:** active voice, short words, plain numbers, sentence case, name the exact
button (`Press S`), show what happens if you do nothing (`Safe? Next pitch`).
**Don't:** sports clichés, corporate buzzwords, all-caps warnings, exclamation
marks, emoji, or ambiguous abbreviations when plain words fit.

### Sounding like a person

Check every public sentence (in-app strings, store listing, release notes, and
companion web copy) against the Dugout Relief rules:

- **Read aloud as coach to coach at the fence.** If nobody would say it,
  rewrite it.
- **Specific example over adjective.** "Buzzes two pitches before a rest
  bracket" beats "smart arm-health alerts".
- **Cut machine tells:** avoid "It's not X, it's Y", abstract two-part slogans,
  and filler adverbs (`actually`, `truly`, `genuinely`).
- **Banned in public copy:** `seamless`, `powerful`, `robust`, `intelligence`,
  `insights`, `unlock`, `elevate`, `empower`, `supercharge`, `game-changer`,
  `effortless`, `delve`, `leverage`, `ecosystem`, `journey`.
- **No emoji, no exclamation marks, no Title Case headings.**
- **American spelling, serial comma:** `color`, `center`, `favorite`, and a
  comma before `and`/`or` in lists of three or more ("balls, strikes, and
  fouls").
- **No invented numbers or quotes.** Claims need a real source.

### Both sports

Baseball counts pitches; softball counts innings. Never write as if every coach
counts pitches. Where one sentence covers both, say "pitch and innings counts"
or "pitching limits". On the watch, softball automatically switches the display
to innings (`of 6 innings`, `6 innings left`, `Finish the inning`) and omits
baseball rest-band notches.

### Words we use

One word per idea across watch and web app:

| Idea                           | Say                                           | Not                           |
| ------------------------------ | --------------------------------------------- | ----------------------------- |
| Watch connection to web app    | link, linked, Not linked, Unlink phone        | sync, synced, pair/unpair*    |
| Connection healthy             | Up to date                                    | Synced, Connected             |
| Connection down                | No signal                                     | Offline, Disconnected         |
| Unsent watch updates           | 3 waiting, last sent 4m ago                   | 3 unsynced, queue pending     |
| No active game (App Glance)    | No game under way                             | No game in progress           |
| Days off after pitching        | rest day, rest days (`3 to 1 rest day`)       | days of rest, days off        |
| Crossing band mid-batter       | Finish the batter / Still 1 rest day          | Finish AB / Threshold active  |
| Crossing limit                 | At the limit                                  | Limit exceeded, Maxed out     |
| Switching halves               | We're batting / Take the field                | Offense / Defense             |
| The score                      | Us 3-5, We scored, They scored                | Home, Away, Runs              |
| Time running out               | No new inning in 15 min, Last inning · 13 min | Alarm, Countdown              |
| Correcting a miscounted pitch  | Take off 1 pitch (menu), Undo (long Up)       | Decrement, Revert             |
| Pitcher identity on watch      | `#12`, or `Hank` if turned on; Pitcher        | child's full name             |

*\*In store or setup copy, "pair with an 8-digit code" is clear once; in-app
status and menu controls use "link" / "Not linked" / "Unlink phone" and never
"sync".*

## 7. Message Pillars

Publish only **Built** claims.

1. **Count pitches without looking down.** Built: physical buttons for Ball
   (`Up`), Strike (`Select`), and Foul (`Down`); long-press `Undo`, `In play`,
   and `Menu`; optional tap and horizontal swipe (honoring system Touch
   settings and Dugout Relief's tap switch); distinct haptic ticks per pitch
   type so your eyes stay on the pitcher.
2. **Arm health on your wrist.** Built: Little League daily limits and rest
   brackets drawn as notches on the gauge, plain countdown to the next rest
   band or limit (`3 to 1 rest day`), automatic finish-the-batter rest tracking
   (`Finish the batter / Still no rest day`), softball innings tracking
   (`6 innings left`, `Finish the inning`), escalating haptics with a 20-second
   limit repeat, and Pebble Time 2 color backlight tint (orange at rest bands,
   red at limit).
3. **Built for sunlight and no signal.** Built: black-on-white transflective
   e-paper layout for both Pebble Time 2 (rectangular) and Pebble Time Round 2
   (circular), 100px Big Shoulders count, launcher App Glance subtitle,
   automatic 15-minute idle backlight timeout, immediate flash persistence,
   offline queueing with waiting count and age, and full standalone mode when
   unlinked.
4. **In step with Dugout Relief, private by default.** Built: 8-digit linking
   code entered in Dugout Relief Settings, no account required, automatic
   updates of counts and batter-start markers to the web app's Dugout Pitching
   view (stays in step with Dugout Relief), automatic updates when the coach
   changes pitchers or innings on the phone, and uniform numbers only
   over the relay unless the team's owner turns on short names.

## 8. Feature & Surface Names

Use exact in-app names.

| Name                    | Where                           | Role                                              | Status |
| ----------------------- | ------------------------------- | ------------------------------------------------- | ------ |
| Dugout Relief           | Watch launcher & Pebble Appstore | App name (shared with web app)                    | Built  |
| The Mound               | Main watch screen (internal)    | Single live screen for count, gauge, and prompts  | Built  |
| Menu                    | Long-press Down                 | Game-state and link actions on Relief Green       | Built  |
| App Glance              | Pebble launcher subtitle        | Live count (`#12: 18 of 85`) without opening app  | Built  |
| Dugout Relief Settings  | Web app (referenced on watch)   | Where the coach enters the 8-digit watch code     | Built  |
| Dugout (Pitching view)  | Web app companion surface       | Receives watch counts; says who can come in       | Built  |

## 9. Personality: The Reliable Coach

Experienced volunteer who has stood behind the dugout fence trying to track
pitches while coaching third base. Plain, practical, calm, never overselling.
Partner, not vendor.

## 10. Store & Companion Messaging

- **Appstore name:** Dugout Relief
- **Banner subtitle:** Pitch counts on your wrist
- **Short description (≤155 chars):** Count youth baseball pitches and softball
  innings from your Pebble. Keeps limits, rest days, and Dugout Relief up to
  date. No account needed.
- **Longer store summary:** Count balls, strikes, fouls, and balls in play by
  feel on your Pebble while keeping your eyes on the game. Pair with Dugout
  Relief using an 8-digit code—no account needed—to see your pitcher's daily
  limit, Little League rest-day brackets, and finish-the-batter warnings right
  on your wrist, or use it standalone with no signal. Works on Pebble Time 2 and
  Pebble Time Round 2 for both baseball and softball.
- **Social proof:** None yet. Do not invent testimonials or ratings.

## 10a. Price

**What is true today:** Free. No account, no trial, no card, no subscription.

Carries the parent Dugout Relief price commitment: the local-first web app and
watch companion stay free with no account required. Never use "subscription",
"monthly", "premium", or "pro".

## 11. Guardrails

**We say:** pitch counts on your wrist, baseball pitches and softball innings,
works with no signal, stays in step with Dugout Relief, no account needed, only
uniform numbers cross the link.

**We never say:**

- "Syncs with Dugout Relief" or "cloud sync" for the watch relay (use "links
  to" or "stays in step with"; "online sync" is the web app's encrypted account
  feature).
- "Your data never leaves the watch" when linked (the relay on
  `dugoutrelief.com` carries anonymous counts, limits, and uniform numbers; say
  "uniform numbers only, unless the team's owner turns on short names" and "works standalone offline").
- "Guaranteed rule compliance" (limits come from Dugout Relief defaults or the
  coach's own settings and should always be checked against local league rules).
- That the watch edits lineups, shows season stats,
  or replaces the Dugout Relief web app.
- Support for older Pebble models (`aplite`, `basalt`, `chalk`, `diorite`)
  unless built and tested in `targetPlatforms`.
- "AI-powered", "smart analytics", or banned buzzwords (section 6).

## 12. Accessibility

Physical buttons reach every feature (touch is optional and respects Pebble's
system Touch setting and Dugout Relief's tap toggle); black-on-white reflective
e-paper maximizes sunlight legibility; every alert pairs plain words, gauge
state, and distinct haptics (plus Pebble Time 2 backlight tint); Quiet Time is
detected and shown on screen.

## 13. Implementation in the Watch App

- **App identity & targets:** `package.json` (`displayName: "Dugout Relief"`,
  `targetPlatforms: ["emery", "gabbro"]`, `projectType: "moddable"`).
- **Palette & fonts:** `src/embeddedjs/ink.js` (`C` 64-color tokens, `F` fonts,
  `BigShoulders-100.fnt` compiled from `src/embeddedjs/assets/BigShoulders.ttf`
  in `src/embeddedjs/manifest.json`).
- **Screen, copy, and motion:** `src/embeddedjs/mound.js`,
  `src/embeddedjs/shape-rect.js` (`emery`), `src/embeddedjs/shape-round.js`
  (`gabbro`).
- **Rules & local persistence:** `src/embeddedjs/game.js` (`localStorage` key
  `game`, version 2 compact array format).
- **Haptics & hardware FFI:** `src/embeddedjs/haptics.js`, `src/c/natives.c`
  (`light_color`, `quiet_time`, `touch_enabled`, `glance_put`/`glance_show`).
- **Phone relay link:** `src/embeddedjs/link.js` and `src/pkjs/index.js`
  talking to `https://dugoutrelief.com/api/v1/watch/`.
- **Launcher & store assets:** `resources/images/menu-icon.png`,
  `store/icon-80.png`, `store/icon-144.png`, `store/banner-emery.png`,
  `store/banner-gabbro.png`, and emulator captures in `screenshots/`.

## 14. Revision History & Maintenance

- **Watch Rev 1 (December 21, 2026):** Adapted the Dugout Relief Brand Guide
  (parent Rev 33, December 13, 2026) for the Pebble Time 2 and Pebble Time
  Round 2 watch app, preserving the shared Dugout Relief identity, voice,
  guardrails, Coach at the plate mark, and Big Shoulders Display numerals while
  grounding palette, typography, copy, and implementation details in the
  deployed Alloy watchapp.

Review quarterly alongside the parent Dugout Relief Brand Guide so terminology,
voice, and visual tokens never drift between web and watch.
