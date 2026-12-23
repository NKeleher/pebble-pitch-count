# Pebble Appstore Listing — Dugout Relief

Copy-paste reference for the Pebble Appstore ([CloudPebble](https://cloudpebble.repebble.com) Publish pane and [Developer Dashboard](https://developer.repebble.com)). Copy follows [`BRAND.md`](../BRAND.md) §6, §10, and §11.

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

Count balls, strikes, fouls, and balls in play by feel on physical buttons while keeping your eyes on the pitcher. Distinct vibrations confirm each pitch and warn before Little League rest-day brackets and daily limits.

Pair once with Dugout Relief (dugoutrelief.com) using an 8-digit code—no account required. Counts and batter-start markers flow straight back to your dugout Pitching view, and you can bring in the next pitcher from your wrist. While your team bats, see who's up, on deck, and in the hole. Balls, strikes, outs, and the batter stay the same on your phone and your watch. Pitcher changes on your phone, innings, daily limits, rest bands, and sport (baseball pitches or softball innings) update automatically on your watch. Only uniform numbers, counts, and limits cross the link, unless the team's owner turns on short names.

Works with no signal in the dugout: every pitch saves immediately to the watch, queues safely when signal drops, and sends once the link returns. Also works standalone without linking.

Controls:
- Up: Ball (hold for Undo)
- Select: Strike (hold for In play)
- Down: Foul (hold for Menu)
- Optional touch when enabled in Pebble Settings

Built for Pebble Time 2 and Pebble Time Round 2. Free, with no account or ads. Limits come from Dugout Relief defaults or your own settings—always confirm with your league rules.
<!-- description:end -->

## Release Notes (`1.0.0`)

Initial release for Pebble Time 2 and Pebble Time Round 2. Tracks baseball pitches, Little League finish-the-batter rest brackets, and softball innings, standalone or linked to dugoutrelief.com with an 8-digit code.

## Visual Assets

| Asset | File | Dimensions | Where uploaded |
| --- | --- | --- | --- |
| Small icon | `store/icon-80.png` | `80×80` | CloudPebble / Developer Dashboard / CI |
| Large icon | `store/icon-144.png` | `144×144` | CloudPebble / Developer Dashboard / CI |
| Emery banner | `store/banner-emery.png` | `720×320` | Developer Dashboard (Edit listing) |
| Gabbro banner | `store/banner-gabbro.png` | `720×320` | Developer Dashboard (Edit listing) |
| Emery screenshots (5) | `screenshots/emery_*.png` | `200×228` | CloudPebble / Developer Dashboard / CI |
| Gabbro screenshots (5) | `screenshots/gabbro_*.png` | `260×260` | CloudPebble / Developer Dashboard / CI |
| Launcher menu icon | `resources/images/menu-icon.png` | `25×25` | Bundled in `.pbw` (`package.json`) |

## Publishing Notes

- **Primary route (CloudPebble):** CloudPebble auto-pulls from `main`. Run **Build**, open **Publish**, paste the fields above, upload icons and screenshots, and click **Publish to App Store**. Then open the Developer Dashboard link from the confirmation page -> **Edit** -> add `Website URL` (`https://dugoutrelief.com`) and the two `720×320` banners.
- **Alternative route (CI):** Run the manual **Publish to Pebble Appstore** workflow (`.github/workflows/publish.yml`) from `main` with `release_notes` set. It uploads to the Appstore ID above, so it can't make a second app, and needs no secret: the Developer Dashboard trusts it under **Settings**, **Publish from GitHub Actions**. Change screenshots in the dashboard.
- **One app only:** CloudPebble finds the app by UUID, and a UUID the account doesn't have makes a second app. Check that Settings shows the UUID above and that Publish says **Publish Update**. If not, stop and pull from GitHub.
- **Future releases:** Bump `version` in `package.json` before publishing (`1.0.1`, `1.1.0`, etc.); each version number can only be published once.
