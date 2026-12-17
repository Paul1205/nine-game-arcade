# Nine-game arcade

Nine small, original browser games behind one launcher. Every game is a single self-contained HTML file with no build step, no dependencies and no network requests.

## Play

Open `index.html` in a browser, or serve the folder with any static server:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000. Each game also runs on its own: open any file in `games/` directly.

**Install it as an app.** On the live site (or any http(s) server) the arcade is an installable web app: use *Install app* in Chrome or Edge, or *Share → Add to Home Screen* on iPhone and iPad. After one online visit every game works offline. When online it always fetches the latest version; the offline copy is whatever you last loaded.

## Games

| Game | File | What it is |
|---|---|---|
| Gravity Well | `games/gravity-well.html` | One-button arcade: flip gravity to slingshot a probe past planets and moons. |
| Chain Reaction | `games/chain-reaction.html` | One spark a night: wake a firefly swarm in a single cascade. 12 hand-picked nights plus endless. |
| Word Ladder Sprint | `games/word-ladder.html` | Change one letter at a time to reach the goal word. 90-second sprint or a daily puzzle. |
| Lantern | `games/lantern.html` | A dark maze where shadows freeze in your light. Manage your oil, throw flares. |
| Hex Defense | `games/hex-defense.html` | Tower defense where you build the maze the enemies walk. 20 waves. |
| Merchant's Ledger | `games/merchants-ledger.html` | Trading sim: six towns, seven goods, sixty days. |
| Ember Hollow | `games/deckbuilder.html` | Roguelike deckbuilder: ten depths, one deck. |
| Crater | `games/artillery.html` | Artillery on destructible ground for 2–4 tanks, any mix of humans and CPUs (three difficulties). Tanks drive on limited fuel and lean over edges, which can crumble under them; blasts make the ground cave in, and falling earth hurts; six weapons including the Dirt Bomb, the Digger and the Quake; a shop between rounds. Five sceneries (dusk, desert, tundra, volcano, the low-gravity moon) and weather that changes how shells fly: gusts, rain and snow drag, sun thermals, lightning in storms, and rain that fills craters with water (a tank in a pool takes half the blast; deep water stops it driving). Challenge mode: 12 levels and a daily challenge against target tanks on a seeded field, the same for everyone, with a share button. Any shot can be watched again in slow motion. |
| Sandglass | `games/sand.html` | Falling-sand toy: sand, water, oil, fire, lava, plants, acid and more. |

## Notes

- Scores and progress are saved in the browser's `localStorage`; the launcher reads them to show your records beside each game.
- **Back up or move records:** the link under the intro (or at the bottom of the game list on phones) gives a code, or a `.json` file, holding every arcade key in `localStorage` (prefixes listed in `KEEP` in `index.html`). Load it on another device to carry scores, unlocked levels and saved games over. Records for the same games are replaced; nothing else on the site is touched. Add a new game's storage prefix to `KEEP`.
- `sw.js` is the service worker; `manifest.webmanifest` and `icons/` make the arcade installable. Add any new game file to the `FILES` list in `sw.js` so it is cached for offline play.
- Everything works with touch, mouse and keyboard, from phone to desktop widths.
- **Gamepads** (any controller the browser reports with the standard layout; press a button once so the browser notices it):

  | Game | Controls |
  |---|---|
  | Crater | stick/d-pad: angle and power · A: fire, start, next · X: weapon · LB/RB: drive · Y: replay · Start: Enter · Select: menu |
  | Gravity Well | any face button: flip (or hold, in hold mode) · Start: pause |
  | Lantern | stick/d-pad: walk · A: flare · Start: pause |
  | Chain Reaction | stick/d-pad: aim · A: spark · Y: retry/replay · Start: pause |

## Tests

`tests/run.js` is a browser smoke test (Playwright with Chromium). It runs on every pull request through `.github/workflows/tests.yml` and checks:

- every game loads and takes taps and keys without a script error, on a phone held upright, a phone sideways and a desktop;
- every title screen's start button can be reached on a phone held sideways in the browser (the tightest layout, about 740×240 inside the launcher), either on screen or by scrolling;
- nothing scrolls sideways, the launcher opens every game, and `sw.js` and the manifest only name files that exist;
- records survive a round trip through the backup code, junk codes are rejected, and keys from other sites on the same origin stay out;
- a simulated gamepad starts, drives, aims and fires in Crater, and starts or moves in Gravity Well, Chain Reaction and Lantern;
- Crater plays five whole CPU matches (2, 3 and 4 tanks, several sceneries and weathers) through a hook that only exists with `?test` in the URL, then starts the next round.
- Crater's challenges: the daily is identical on every run and changes with the date; all 12 levels play to an end; the replay restores the field exactly; water halves blast damage and deep water blocks driving.

To run it locally:

```bash
cd tests && npm install && npx playwright install chromium && node run.js
```
