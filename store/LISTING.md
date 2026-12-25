# Pebble Appstore Listing — Dugout Relief

Copy-paste reference for the Pebble Appstore
([CloudPebble](https://cloudpebble.repebble.com) Publish pane and [Developer
Dashboard](https://developer.repebble.com)). Copy follows
[`BRAND.md`](../BRAND.md) §6, §10, and §11.

## Basic Info

- **App Name:** `Dugout Relief`
- **Pebble Appstore URL:** `https://apps.repebble.com/ecef4eab430b42a09f56faa1`
- **Appstore ID:** `ecef4eab430b42a09f56faa1`
- **Category:** `Tools & Utilities` (CLI key: `tools`)
- **Website URL:** `https://dugoutrelief.com`
- **Source Code URL:** `https://github.com/NKeleher/pebble-pitch-count`
- **Companion App:** *(none — Dugout Relief is a web app)*
- **UUID (immutable):** `a4f1a98d-9fc9-4fd5-8bdb-73e7d3d45fc1`
- **Watchapp Type (immutable):** Watchapp (`watchface: false`)
- **Target Platforms:** `emery` (Pebble Time 2), `gabbro` (Pebble Time Round 2)

## Description

<!-- description:start -->
Pitch counts on your wrist for volunteer youth baseball and softball coaches.

Count balls, strikes, fouls, and balls in play by feel on physical buttons while
keeping your eyes on the pitcher. Distinct vibrations confirm each pitch and
warn before Little League rest-day brackets and daily limits.

Pair once with Dugout Relief (dugoutrelief.com) using an 8-digit code—no account
required. Counts and batter-start markers flow straight back to your dugout
Pitching view, and you can bring in the next pitcher from your wrist. While your
team bats, see who's up, on deck, and in the hole. Balls, strikes, outs, and the
batter stay the same on your phone and your watch. So does the score, and if
your game has a time limit, the watch shows the minutes left and buzzes as it
comes near. Pitcher changes on your
phone, innings, daily limits, rest bands, and sport (baseball pitches or
softball innings) update automatically on your watch. Only uniform numbers,
counts, limits, and the score cross the link, unless the team's owner turns on short names.

Works with no signal in the dugout: every pitch saves immediately to the watch,
queues safely when signal drops, and sends once the link returns. Also works
standalone without linking.

Controls: - Up: Ball (hold for Undo) - Select: Strike (hold for In play) - Down:
Foul (hold for Menu) - Optional touch when enabled in Pebble Settings

Built for Pebble Time 2 and Pebble Time Round 2. Free, with no account or ads.
Limits come from Dugout Relief defaults or your own settings—always confirm with
your league rules. <!-- description:end -->

## Release Notes

### `1.5.0`

The score and the time left.

- Add a run from the menu: We scored at bat, They scored in the field. Hold Up to
  take it back. It stays the same on your phone.
- Set a time limit in Dugout Relief (Settings, Game day) and the watch shows the
  minutes left. It buzzes 30, 15, and 5 minutes before, with or without signal.

### `1.4.1`

Easier on the battery, and easier to read.

- Uses less battery when there's no signal or no phone nearby.
- Pitches counted on your phone no longer keep the watch's light on. The limit,
  a third out, and changes of inning, side, or pitcher still turn it on.
- Touch is fully off when it's off in Pebble Settings.
- Holding Up or Down does nothing while the watch waits for an answer, so a
  question can't be skipped by accident. Out? still allows both. To undo a third
  out, press Back, then hold Up.
- Fixed: with no phone linked, the first pitcher of a new game was called "New
  pitcher".
- More room above the count on Pebble Time 2, and a clearer limit bar on both
  watches.

### `1.4.0`

Your phone and your watch now keep the same at-bat. Balls, strikes, outs, the
inning, and who's up match on both, and you can change them on either.

- Switch between batting and the field on one, and the other follows.
- When a pitch counted on your phone reaches the limit, the watch gives its
  limit alarm too.
- Quicker pitching changes in baseball: at the limit, once the batter is done,
  the menu opens on New pitcher.
- Moving through the batting order no longer buzzes, so it can't feel like a
  pitch.
- Unlink phone now asks first. So does New pitcher when no phone is linked.
- Easier to read, with more room for names on Pebble Time Round 2.
- Fixed: a tap on the screen could be missed.

Sharing the at-bat needs a linked phone with a game started in Dugout Relief.
Extra innings start on the phone.

### `1.3.0`

See names instead of numbers, if you want them.

- Turn on "Show names on the watch" in Dugout Relief: Settings, Game day. It's
  off by default, and on a synced team only the owner can change it.
- Short names only: a first name or nickname, with a last initial if two match.
- Names show for the pitcher, the New pitcher list, and who's at bat, on deck,
  and in the hole.
- Names pass through Dugout Relief's server, which could read them, and are
  deleted within 12 hours. Turn them off any time to go back to numbers.

Needs a linked phone.

### `1.2.0`

- Bring in the next pitcher from your watch: Menu, then New pitcher. Dugout
  Relief lists who can come in, best first, with what each has left.
- Works with no signal: the change and both pitch counts are sent when you're
  back in range.
- Picked the wrong one? Hold Up before the first pitch to take it back.

Uses less memory.

### `1.1.0`

- Reset game: clear the watch's game without sending anything to Dugout Relief.
  It's in the menu when a game is under way on an unlinked watch, or when a
  linked watch has counts that haven't been sent yet.
- Game ended: when you end the game in Dugout Relief, the watch asks if you want
  to close it there too.
- Clearer message on a linked watch when no game is under way: "Start the game
  in Dugout Relief".

### `1.0.0`

Initial release for Pebble Time 2 and Pebble Time Round 2. Count baseball
pitches with Little League finish-the-batter rest brackets and track softball
innings, standalone offline or linked to dugoutrelief.com with an 8-digit code.

## Visual Assets

  | Asset                                    | File                             | Dimensions | Where uploaded                         |
  | ---                                      | ---                              | ---        | ---                                    |
  | Small icon                               | `store/icon-80.png`              | `80×80`    | CloudPebble / Developer Dashboard / CI |
  | Large icon                               | `store/icon-144.png`             | `144×144`  | CloudPebble / Developer Dashboard / CI |
  | Emery banner                             | `store/banner-emery.png`         | `720×320`  | Developer Dashboard (Edit listing)     |
  | Gabbro banner                            | `store/banner-gabbro.png`        | `720×320`  | Developer Dashboard (Edit listing)     |
  | Emery GIF and screenshots (5, in order)  | `screenshots/emery_*`            | `200×228`  | CloudPebble / Developer Dashboard      |
  | Gabbro GIF and screenshots (5, in order) | `screenshots/gabbro_*`           | `260×260`  | CloudPebble / Developer Dashboard      |
  | Launcher menu icon                       | `resources/images/menu-icon.png` | `25×25`    | Bundled in `.pbw` (`package.json`)     |

## Publishing Notes

- **Primary route (CloudPebble):** CloudPebble auto-pulls from `main`. Run
  **Build**, open **Publish**, paste the fields above, upload icons and
  screenshots, and click **Publish to App Store**. Then open the Developer
  Dashboard link from the confirmation page -> **Edit** -> add `Website URL`
  (`https://dugoutrelief.com`) and the two `720×320` banners.
- **Alternative route (CI):** Run the manual **Publish to Pebble Appstore**
  workflow (`.github/workflows/publish.yml`) from `main` with `release_notes`
  set. It uploads to the Appstore ID above, so it can't make a second app, and
  needs no secret: the Developer Dashboard trusts it under **Settings**,
  **Publish from GitHub Actions**. It doesn't send screenshots: change them in
  the dashboard (**Edit**), five for each watch, the GIF counting as one.
- **One app only:** CloudPebble finds the app by UUID, and a UUID the account
  doesn't have makes a second app. Check that Settings shows the UUID above and
  that Publish says **Publish Update**. If not, stop and pull from GitHub.
- **Future releases:** Bump `version` in `package.json` before publishing
  (`1.0.1`, `1.1.0`, etc.); each version number can only be published once.
