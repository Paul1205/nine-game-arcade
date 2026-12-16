# Nine-game arcade

Nine small, original browser games behind one launcher. Every game is a single self-contained HTML file with no build step, no dependencies and no network requests.

## Play

Open `index.html` in a browser, or serve the folder with any static server:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000. Each game also runs on its own: open any file in `games/` directly.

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
| Crater | `games/artillery.html` | Artillery on destructible ground for 2–4 tanks, any mix of humans and CPUs (three difficulties). Tanks drive on limited fuel; five weapons including the Dirt Bomb and the Digger; a shop between rounds. Five sceneries (dusk, desert, tundra, volcano, the low-gravity moon) and weather that changes how shells fly: gusts, rain and snow drag, sun thermals, lightning in storms. |
| Sandglass | `games/sand.html` | Falling-sand toy: sand, water, oil, fire, lava, plants, acid and more. |

## Notes

- Scores and progress are saved in the browser's `localStorage`; the launcher reads them to show your records beside each game.
- Everything works with touch, mouse and keyboard, from phone to desktop widths.
