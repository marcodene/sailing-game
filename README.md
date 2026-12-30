[![Flat is Fast: a 49er sailing flat on Lake Garda, both crew out on the trapeze](icone/anteprima.jpg)](https://flatisfast.marcodenegri.com)

# Flat is Fast

**Play it: [flatisfast.marcodenegri.com](https://flatisfast.marcodenegri.com)**. Free, on a computer or a phone, nothing to install.

A sailing game that runs in the browser. You sail a 29er or a 49er skiff on the northern end of Lake Garda, in the tide of San Francisco or on the ocean swell of Nazaré, as helm or as crew. The computer does the other job, or a friend does it on the same keyboard. Races are against up to ten named opponents, each with their own way of sailing. Nine challenges of one to three minutes give bronze, silver and gold: six for anybody, three for two people, scored on how well they move together. Online, up to six boats race, sail together or try the same challenge, and two friends can sail the same boat from two computers. A room can also sail a club series: several races, low-point scoring with a discard, standings by crew to paste in a message.

A career goes from the club of Torbole to the World Championship: five championships of three to eight races, with a discard, always against the same people, and one of them becomes your rival. Everything you do on the water raises one level, which opens new sails, colours and wetsuits for «La mia barca»: how the boat looks, never how fast it goes.

Every day there is a race of the day: same wind, same waves and same course for everybody, one boat against the clock, with the ghost of the fastest. The times in the ranking are not the ones the page sends: the service sails the race again from the commands and keeps its own.

The physics is a real model: sail forces with their true centres, heel, leeway, planing, capsize and righting, wind shadow, gusts, waves. Hulls dent and break, sails rip. On the trapeze you can drop into the water, lose your feet and end up swimming: the boat has to come back for you. Capsize with the gennaker up and it stays in the water until one of you pulls it in: only then does the boat come up.

Any game can be watched again with cameras that pick themselves, and saved as a video.

## If you want to help

You do not need to write code. The most useful thing is a sailor saying «the real boat would not do that».

- **Something feels wrong, or breaks.** [Open an issue](https://github.com/marcodene/sailing-game/issues): boat, place, wind, what you did, what happened, what the real boat would have done. In any language.
- **Your language.** One file each in [`lingue/`](lingue): if sailors where you live say it another way, correct it.
- **Numbers from the water.** Speeds and angles from a GPS, on a 29er, a 49er or any other boat: [docs/BARCA.md](docs/BARCA.md) says what the game does now and which measurements it was checked against.
- **Another boat.** The same page explains how to write one. The 3D models of an ILCA 7 and an Optimist are already here, waiting for somebody.
- **Code.** Pull requests are welcome. Run the tests below for the part you touch; `node test/identica.mjs` says whether the 29er still sails exactly as before.

Or [buy me a coffee](https://buymeacoffee.com/marcodenegri). Made by [Marco De Negri](https://www.linkedin.com/in/denegrimarco).

## Run it

There is nothing to install or build. Serve the folder and open it:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. It needs WebGL 2 (any recent browser).

With online play, on your own network:

```
npm install
npm run locale
```

Then open http://127.0.0.1:8080. To put it on the internet, import this repository in Cloudflare (Workers & Pages, build command `npm run build`, deploy command `npx wrangler deploy`). It fits the free plan. [MULTIPLAYER.md](MULTIPLAYER.md) explains how it works and what it costs.

## Main keys

| Key | Helm | Crew |
|---|---|---|
| ← → | tiller | ask to head up or bear away |
| W S | mainsheet | the sheet in your hand |
| A D | body weight; on the 49er, past the wing, out on the trapeze | body weight, trapeze |
| T | calls the crew out or in | trapeze |
| G | pass the mainsheet | pass the mainsheet |
| Space | gennaker up or down | gennaker up or down |
| ↑ ↓ | both weights forward or aft | both weights forward or aft |
| ↑ again | crew to the bow, in front of the mast | crew to the bow |
| 1 2, 3 4 | outhaul, vang | outhaul, vang |
| 5 6, 7 8 | cunningham, daggerboard | cunningham, daggerboard |
| Y | when running: jib wing on wing | when running: jib wing on wing |
| N | what shows the wind: dial, air, ribbons | same |
| B | weight: me or automatic | weight: me or automatic |
| Tab | change role | change role |
| In a challenge: Enter | start again at once | same (two on one keyboard: both Shifts, at the end) |
| In the water: ← →, W, S | turn, swim hard, stop | same |
| In the replay: Space, ← →, Shift ← →, V, Esc | pause, 5 seconds, moments, camera, exit | same |

On a phone or a tablet there are no keys. The left thumb holds the tiller, the right one the sheet, and between them there is the boat seen from above: drag yourself forward, aft, or out on the trapeze. One finger on the water looks around, two bring the camera closer. Everything the keyboard does is there, except two people on one screen: [docs/TELEFONO.md](docs/TELEFONO.md).

Planing starts by itself when speed, heel, weight and sails are right. Weight too far forward in a breeze buries the bow; too far aft drags the transom. In light wind it pays forward and slightly to leeward.

Wind goes from 2 to 50 knots, waves from flat to ocean rollers of 30 metres. Above 25 knots expect capsizes and torn sails.

Press H in the game for a reminder, Esc for the full list. Two people on one keyboard have their own keys, shown on a card before the start: see [DUO.md](DUO.md).

## What is where

| Folder | Content |
|---|---|
| `js/physics.js`, `wind.js`, `danni.js`, `urti.js` | Boat, wind and waves, damage, collisions. No graphics, 120 steps a second, repeatable |
| `js/barche/`, `scheda.js`, `vele.js`, `pale.js`, `carena.js`, `moto.js` | What makes one boat different from another (the sheets), and the laws that are the same for all: sails, foils, hull, motion |
| `js/luoghi.js`, `corrente.js`, `correnti/`, `stratega.js`, `scansa.js`, `luoghiui.js`, `acquaviva.js`, `tools/corrente/` | The places (one sheet each), the tidal current of San Francisco, how the computer sailors race in it and keep clear of each other in a fleet, how it looks. The first five have no graphics |
| `js/paesaggi/`, `data/luoghi/`, `tools/luoghi.py`, `tools/luoghi_dati.py` | What you see around the water at San Francisco and Nazaré: land, city, bridge, fog, cliff, light. About 3 MB each, downloaded only when the place is chosen: [docs/PAESAGGI.md](docs/PAESAGGI.md) |
| `js/corpi.js`, `cavo.js`, `inacqua.js`, `recupero.js` | Bodies in the water, hanging on the trapeze wire, swimming, picked up again |
| `js/ai.js`, `session.js`, `flotta.js`, `personaggi.js` | The computer sailor, rules of the race, other boats and who sails them |
| `js/tracciati.js`, `percorsi.js`, `percorsiui.js`, `staffetta.js` | The courses besides windward-leeward: trapezoid, slalom, long distance along the real shores of the lake, team relay. Where the marks are, when a mark is really rounded, how the computer sails each leg, the small drawings in the menu, the teams. The first has no physics: the server reads it too |
| `js/registro.js`, `regia.js`, `replay.js`, `clip.js`, `mp4.js` | Recorder, camera direction, replay, video |
| `js/analisi.js`, `analisiui.js` | After a race: where the seconds were lost and why. No graphics in the first |
| `js/duo.js`, `duoui.js` | Two people on one keyboard |
| `js/sfide.js`, `sfideui.js` | The nine challenges: conditions, how each is measured, medals, synchrony. No graphics in the first |
| `js/rete/`, `server/` | Online races: messages, rooms, series, referee, screens; the service for Cloudflare and for Node |
| `icone/`, `manifest.webmanifest`, `server/testa.html`, `js/trasloco.js` | The face of the online version: icon, what a shared link shows, the game on the home screen of a phone; and the move from the old address, with settings, records and career |
| `js/giorni.js`, `giorno.js`, `giornoui.js` | The race of the day: conditions from the date, exact time, the package of commands, the check, the ranking, the ghost |
| `js/punti.js`, `js/tabellone.js` | Scoring of a series of races (Racing Rules of Sailing, Appendix A), the final of the 49er Worlds, and its results sheet. No network |
| `js/carriera.js`, `carrieraui.js` | The career: five championships from the club to the Worlds, the calendar from a seed, points, who goes up, the rival, what is saved. No graphics in the first |
| `js/livelli.js`, `livelliui.js` | The level of the player: what everything is worth, and the thin line on the end sheet. It only opens ways to dress the boat |
| `js/aspetto.js`, `barcaui.js`, `tele.js`, `bandiere.js` | «La mia barca»: how your boat looks, as one short string (`ITA2947-2a4`), the panel where you choose it, the designs on the sails, the flags. The first has no page and no three.js: the server cleans the string with it |
| `js/forma.js` | The shape of the sails at this instant, read from the physics. No graphics: `sails.js` only draws it |
| `js/disegni.js` | What the drawing needs to know of each boat, 29er and 49er: attachments, heights, seats, steps, cameras |
| `js/world.js`, `water.js`, `terra.js`, `boat3d.js`, `hull3d.js`, `sails.js`, `vele49.js`, `sailor3d.js`, `motion.js`, `mosse.js`, `trapezio.js`, `ingombri.js`, `mare.js`, `lontane.js`, `leggera.js`, `telo.js`, `fx.js`, `post.js` | Everything you see |
| `js/contatto.js`, `scia.js`, `lame.js` | What touches the water, and how the water answers: waves, foam, sheets of spray |
| `js/ui.js`, `input.js`, `audio.js`, `lingua.js`, `lingue/` | Interface, controls, sound, languages |
| `js/tocco.js`, `ponte.js`, `telefono.js`, `tocco.css` | Playing with the fingers: tiller, sheet, buttons, the deck where you drag yourself; and what a real phone does to a page (screen going off, another app, back gesture, on-screen keyboard). `ponte.js` has no page |
| `js/musica.js`, `data/suoni/`, `tools/musica/` | The music: which piece, when, how loud (menu, last 30 seconds, finish, pause; never in a race, in the replay or in the videos). Original pieces, rendered to files by the Python scripts in `tools/musica` |
| `js/tribuna.js`, `pubblico.js`, `tifo.js`, `data/gente.json` | The people watching (option `pubblico`, 0 to 3): where their boats stay, how they get out of the way and when they cheer; what you see; what you hear, from real recordings (`CREDITS.md`). The race never knows they are there |
| `data/` | Boats, crew and terrain, made by the scripts in `tools/`. The 49er (`49er.json` and two pictures, 1.4 MB) is downloaded only when somebody chooses it |
| `data/barche/` | 3D models and measures of 49er, ILCA 7 and Optimist. The game uses the first, the other two not yet: [docs/BARCHE.md](docs/BARCHE.md) |
| `vendor/` | three.js |
| `test/` | Tests and tools for pictures |

Names and comments in the code are in Italian.

How waves, weight and the boom work, with the numbers: [docs/ONDE.md](docs/ONDE.md). Places, tide and current, and how the computer sailors use them: [docs/CORRENTE.md](docs/CORRENTE.md). How the water answers the boat: [docs/ACQUA.md](docs/ACQUA.md). What the sources say about the boat's controls: [docs/FONTI.md](docs/FONTI.md). How to write another boat, and how close the ones written so far are to real measurements: [docs/BARCA.md](docs/BARCA.md); their 3D models: [docs/BARCHE.md](docs/BARCHE.md). Movements of the sailors, gesture by gesture, and how to film references: [docs/manovre](docs/manovre).

## Tests

```
node test/physics.test.mjs    # speeds, angles, planing, capsize, balance of the boat
node test/classe.test.mjs     # the general boat: ILCA 7 against tank and GPS, the 29er with the same formulas, 49er, Optimist, a foiling Moth
node test/due_trapezi.test.mjs # the 49er in the game: helm on the wire too, alone, with one person, in two, contact, races, mirrored, online; a word runs one group
node test/identica.mjs        # the 29er is the same as before, to the last digit, in 51 scenes; it says where it stops being so
node test/disegno29.mjs       # the 29er is drawn as before, to the last digit, in 16 scenes: bones, sails, ropes, water touched
node test/disegno49.test.mjs  # the 49er you see: sails and water as the physics says, far boats, replay, size of the download
node test/velocita.mjs        # speeds and resistance of every boat: the tables of docs/BARCA.md
node test/mille.mjs 49er 16   # many races sailed by the computer alone: mean time, capsizes and where, one class against another
node test/luoghi.test.mjs     # the places: sheets, real coordinates, shoreline, the same on Garda
node test/paesaggi.test.mjs   # the land of the new places: weight, heights, colours, water everywhere one can sail, spectators on dry ground
node test/corrente.test.mjs   # the current: a boat in moving water is the same boat in still water seen by who drifts; the field, the waves, marks, computer sailors; a word runs one group
node test/rete/corrente.mjs   # online in the current: every page finds the same water
node test/onde.test.mjs       # surfing, nosedives, jumps, weight fore and aft, weight of the boom
node test/randa.test.mjs      # mainsail with the gennaker up: tell-tales, advice, the computer's rudder
node test/forma.test.mjs      # the sails you see have the shape the physics is computing; every trim advice has something to see
node test/session.test.mjs    # rules, messages
node test/musica.test.mjs     # the music: what plays when, never two pieces, countdowns of any length end at the gun, silence in the race, missing files
node test/pubblico.test.mjs   # the people watching: outside the course, never hit, the race does not notice, when and from where they are heard
node test/gioco.test.mjs      # whole games played by a simulated person
node test/duo.test.mjs        # two people on one keyboard
node test/ponte.test.mjs      # the deck under the finger: where you drag yourself is where you go, with the same commands as the keys
python3 test/telefono.py      # the real page with real fingers, on every screen size and in eight languages
python3 test/riprova.py       # a piece of the game does not arrive: the page tries again by itself, and says so if it never comes
node test/sfide.test.mjs      # the challenges: same conditions every time, every ending, medals are earned and gold is possible
node test/sfide_tara.mjs      # table: who gets which medal, computer and simulated people, alone and in two
node test/carriera.test.mjs   # the career: calendar, points, discard, final, ties, going up, retired, rival, broken and old saves, four careers side by side
node test/carriera_tara.mjs   # how hard each championship is: whole championships with somebody else in the player's place
node test/livelli.test.mjs    # the levels: what counts, how long it takes, what opens
node test/aspetto.test.mjs    # how your boat looks: the string, what is still closed, tape and race of the day, and the physics does not know
node test/lingue.test.mjs     # every text in every language
node test/occhi.test.mjs      # first person: the eye stays in the head, nothing cuts through the face, water on the lens
node test/trapezio.test.mjs   # on the trapeze: feet, hands, wire and weight, measured on the real body; 29er crew, 49er crew and helm
node test/passaggi.test.mjs   # tacks and gybes: each sailor crosses the boat once, and the body stays on its weight
node test/movimenti.test.mjs  # how the two sailors move: nobody passes through the other, nobody jumps from one instant to the next or trembles from frame to frame, on board and in the water; in a capsize the helm keeps the tiller in hand and nobody passes through the hull
node test/barche.test.mjs     # the other boats: parts, pivots, weight, deck, crew places and sails agree with their data sheets
node test/contatto.test.mjs   # what touches the water: weight, heel, jumps, landings, bodies, capsizes; reading it never changes the physics
node test/race.mjs            # races at 8, 12 and 16 knots
node test/percorsi.test.mjs   # the courses: angles, marks passed on the right and on the wrong side, gates, finish, relay changeover, the computer finishes every course; a word runs one group
node test/giri.mjs trapezio 49er 8,14 1-3 5 # many races on one course, boat, winds, seeds, boats: arrivals, times, capsizes, marks missed, penalties
node test/rete/percorsi.mjs   # the courses online: the same legs on every page, a page reloaded, relay teams, a series; a word runs one group
node test/personaggi.test.mjs # ten opponents: who they are, starts, marks, ranking
node test/bustine.test.mjs    # bodies in the water: forces, wire, swimming, recovery
node test/registro.test.mjs   # the recorder gives back the same game
node test/analisi.test.mjs    # the analysis tells the truth: the same race with one mistake at a time, good sailors, a person at the keyboard
node test/analisi_giudice.mjs # table: every mistake, every wind, true seconds against the seconds it says (first `corri`, then `tabella`)
node test/trasloco.test.mjs   # moving from the old address: nothing earned is lost, doing it twice changes nothing
node test/torneo.test.mjs     # club series: published results recomputed, crews, drops, restarts, a whole series
npm run prove-rete            # rooms, referee, whole online races
```

`test/orecchio.py` listens to the real page: what plays at each moment, live and online, then levels, peaks, gaps and loop joints on a tape. `test/scenes.py` with `test/play.py` takes pictures of the real page. `test/occhi.py` does the same through the eyes of the sailors, `test/acqua_foto.py` takes pictures and films of the water in repeatable scenes, `test/scuffia.py` capsizes in nine ways and watches every frame, live and in the replay, `test/sfide_mani.py`, `test/carriera_mani.py` and `test/barca_mani.py` play the challenges, a whole championship and «La mia barca» with real keys and clicks. They need Python, Playwright and Chrome. `test/misura.html` measures the cost of a frame on your own machine; both can put another copy of the game beside this one.

## Licence

The code is under the [MIT licence](LICENSE). Pictures of the land, captured movements, sounds, fonts and three.js come from other people and keep their own licences: they are all listed, one by one, in [CREDITS.md](CREDITS.md).
