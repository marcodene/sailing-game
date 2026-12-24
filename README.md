# Sailing Game

A sailing game that runs in the browser. You sail a 29er skiff on the northern end of Lake Garda, as helm or as crew. The computer does the other job, or a friend does it on the same keyboard.

The physics is a real model: sail forces with their true centres, heel, leeway, planing, capsize and righting, wind shadow, gusts, waves. Hulls dent and break, sails rip.

## Run it

There is nothing to install or build. Serve the folder and open it:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. It needs WebGL 2 (any recent browser).

## Main keys

| Key | Helm | Crew |
|---|---|---|
| ← → | tiller | ask to head up or bear away |
| W S | mainsheet | the sheet in your hand |
| A D | body weight | body weight |
| T | trapeze | trapeze |
| G | pass the mainsheet | pass the mainsheet |
| Space | gennaker up or down | gennaker up or down |
| P | plane | plane |
| Tab | change role | change role |

Press H in the game for a reminder, Esc for the full list.

## What is where

| Folder | Content |
|---|---|
| `js/physics.js`, `wind.js`, `danni.js`, `urti.js` | Boat, wind and waves, damage, collisions. No graphics, 120 steps a second, repeatable |
| `js/ai.js`, `session.js`, `flotta.js` | The computer sailor, rules of the race, lessons and exercises, other boats |
| `js/world.js`, `water.js`, `terra.js`, `boat3d.js`, `hull3d.js`, `sails.js`, `sailor3d.js`, `motion.js`, `mare.js`, `fx.js`, `post.js` | Everything you see |
| `js/ui.js`, `input.js`, `audio.js`, `lingua.js`, `lingue/` | Interface, controls, sound, languages |
| `data/` | Boat, crew and terrain, made by the scripts in `tools/` |
| `vendor/` | three.js |
| `test/` | Tests and tools for pictures |

Names and comments in the code are in Italian.

## Tests

```
node test/physics.test.mjs    # speeds, angles, planing, capsize, balance of the boat
node test/session.test.mjs    # rules, lessons, messages
node test/gioco.test.mjs      # whole games played by a simulated person
node test/race.mjs            # races at 8, 12 and 16 knots
```

`test/scenes.py` with `test/play.py` takes pictures of the real page. It needs Python, Playwright and Chrome.

## Credits

See [CREDITS.md](CREDITS.md).
