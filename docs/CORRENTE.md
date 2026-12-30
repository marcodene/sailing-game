# Places and current

Three places: Garda, San Francisco (the City Front, in front of the St. Francis Yacht Club) and Nazaré. San Francisco has a tide: ebb, slack or flood. Nazaré has the ocean swell. Garda is as it always was, to the last digit (`node test/identica.mjs`).

| File | What it does |
|---|---|
| `js/luoghi.js` | One sheet per place: origin, how the game is turned, race area, limits, shoreline, usual wind and sea, landmarks. No graphics: the online service reads it too |
| `js/corrente.js` | The current in a point at an instant, and what it does to wind, waves and boat |
| `js/correnti/sanfrancisco.js` | The computed grids (written by a program, do not edit) |
| `tools/corrente/` | The program that computes them |
| `js/stratega.js` | How the computer sailors race in moving water |
| `js/scansa.js` | How they keep clear of each other in a fleet: 49er everywhere, 29er outside Garda |
| `js/acquaviva.js` | What you see of it: marks that lean, their wake, foam lines, water detail that drifts |
| `js/maree.js` | The faint arrows on the small map and on the map of the analysis, as on a tide chart: as long as the way the water makes in 26 seconds, redrawn twice a second |

Tests: `test/luoghi.test.mjs`, `test/corrente.test.mjs`, `test/rete/corrente.mjs`; `LUOGO=sanfrancisco MAREA=crescente node test/rete/urti.mjs` for collisions online in the current.

## The physics
The boat sails in the water. Its speeds, the wind it feels, its weights, sails and wake are those seen by somebody drifting with the water. Only marks, line, committee boat and shore stand on the ground. So three things change, and nothing else:

1. **Wind.** What the sails, the instrument and the tell-tales get is the true wind minus the current. With 3 knots of ebb against 17 knots of wind you sail in 20, with 3 of flood in 14.
2. **Position.** It moves with the boat speed plus the current. The same for people in the water, a capsized boat, spray, wakes and dirty air.
3. **Crossing from one stream to another.** A boat that enters faster water keeps for a moment the speed it had over the ground. For a boat that moves at **u** through water that changes from place to place, the extra acceleration is −(**u**·∇)**U**. It is zero for a drifting boat and in a uniform current.

The proof: the same boat sailed twice, in moving water seen from the shore and in still water seen by who drifts with it. After 90 to 150 seconds the two differ by less than a thousandth of a millimetre. Upwind, with gennaker, 29er and 49er, waves, ocean swell, a man overboard picked up again, a capsize.

## The current of San Francisco
Computed, not drawn by hand. `tools/corrente/marea.py` solves the shallow water equations for one tide on a 50 m grid from the ocean to San Pablo Bay, with coast and depths simplified by hand, then keeps two moments of each tide. A game starts at the first and gets to the second in 45 minutes.

It is compared with 22 NOAA stations (table 2: ratio to the speed at the entrance, delay). Mean error of the ratios 0.26. Near the race area:

| Station | Flood NOAA / here | Ebb NOAA / here |
|---|---|---|
| Bridge, 0.5 mi E | 0.9 / 0.98 | 0.7 / 0.78 |
| Bridge, 0.8 mi E | 0.9 / 0.76 | 0.7 / 0.81 |
| Fort Point, 0.5 nmi E | 0.2 / 0.22 | 0.4 / 0.16 |
| Harding Rock, 0.3 nmi S | 0.8 / 0.78 | 0.8 / 0.95 |
| Alcatraz, 0.2 mi W | 0.8 / 0.57 | 0.6 / 1.08 |
| Alcatraz, S | 0.5 / 0.37 | 0.6 / 0.80 |

What a sailor finds, knots and direction it goes to (true):

| | Ebb | Slack | Flood |
|---|---|---|---|
| Middle of the bridge | 2.7, 210° | 1.7, 105° | 2.3, 75° |
| Channel, towards Alcatraz | 1.9, 270° | 0.1 | 2.2, 65° |
| 400 m off the Wave Organ | 2.5, 275° | 0.7, 275° | 1.3, 90° |
| Start line | 1.2, 300° | 0.4, 265° | 1.2, 120° |
| 130 m to the right of the course (channel) | 1.5 | 0.4 | 1.6 |
| 130 m to the left (beach) | 0.5 | 0.3 | 0.9 |
| Under the beach at Crissy Field | 0.6, **95°** | 0.2 | 0.8, **260°** |

The last row is the famous one: behind Fort Point and behind the Wave Organ the water turns back. In the flood go up the beach, in the ebb stay out. The slack is the end of the flood, when the ebb has already started along the shore, as sailors tell.

**Estimates**: depths (±30%); the edge of the flood, moved 620 m towards the city because the model makes the eddy of Crissy Field too wide; the overall factors (ebb 1.12, slack 0.6, flood 1.2) that bring the channel to a normal tide, 2 to 3 knots. Top speeds are cut at 3.3 knots.

In the file: a cubic B-spline every 75 m, one byte per number, 14 kB per tide. Speed and its slope are smooth. One reading takes about 0.15 µs.

## Waves in the current
Against the current waves get shorter, higher and steeper, until they break. With it they get longer and lower. The rule is conservation of wave action: c/c₀ = (1+√(1+4u/c₀))/2, wavelength ∝ (c/c₀)², height ∝ 1/√(r(r+2u/c₀)), with r = c/c₀. The wave train is one for the whole race area (its size is that of the current at the start line) and moves with the water; its height changes from place to place, so the river can be seen from far away.

Usual afternoon, 17 knots:

| | Channel | Race area | Under the beach |
|---|---|---|---|
| Ebb | 0.72 m, steep, breaking | 0.58 m | 0.37 m |
| Slack | 0.49 | 0.54 | 0.50 |
| Flood | 0.35 | 0.48 | 0.60 |

*Estimates*: only 70% of the current counts, because part of the sea is born inside the stream; no steeper than 0.066 (height over length); no more than 25% higher than in the race area.

## The computer sailors
The head that races in still water is right for moving water too, if it sees the boat where the current will have taken it when it gets to the mark. That is all `nellAcqua` does: laylines, last tack, rounding, start and gybes come out right by themselves, and the shift goes to zero as the mark gets close. On top of it:

- **Which side.** Every five seconds they try the leg along seven lanes between the two laylines and count the seconds, with the current of each lane. If one side is worth at least 2.5 s they go there. Beginners believe it a little, experts all the way.
- **Marks come at you.** For avoiding, a mark moves at the speed of the current.
- **Start.** They wait up-current by as much as the water will carry them before the gun. A current across the course also turns the wind felt on the water, by three degrees or so: their path to the line turns with it, about the point where they will cross.
- **Shore.** They tack when less than four seconds of water are left.
- **Strong wind (29er, above 13 knots).** After the windward mark they bear away at the pace at which the weights come in: 26 degrees a second, 18 from 20 knots up. If the boat comes down on top of them they stop, then luff a few degrees. Who has just tacked does not finish hooking out: he comes back in. A penalty turn is done in two pieces, tack and gybe, with the boat flat in between. At the leeward mark they do not gybe twice in thirty metres. The 49er already did all this. On Garda the 29er does not, because old races must come out identical: one word turns it on there too (`garbo` in `js/ai.js`).
- **Short of the layline.** Who comes to the windward mark on starboard two to six metres short pinches just enough to lay it: at 13 knots six degrees higher cost two seconds and give seven metres every forty. If that is not enough, two short tacks while still far. Going under the mark and coming back costs ten seconds.

## In a fleet
Two 49ers on opposite tacks close at 25 knots. `js/scansa.js` looks ten seconds ahead, ten times a second:

- **What the others will do, not what they are doing.** Who is turning finishes the turn along a measured path (29er and 49er, tack and gybe, 13 and 18 knots, 48 times each: one second straight on, then four at half speed). Who rounds the windward mark bears away, who rounds the leeward mark heads up, who drops the gennaker stops. When it is not sure, two futures, and one must stay clear of both.
- **Water between hulls**, not between centres: more if they close fast, more if it is far in time (0.7 m a second, up to four; less while rounding the leeward mark), because a forecast at eight seconds is wrong by three metres. So they move early and little.
- **One course judged over half a second**, not on the instant, and a side once chosen is kept for three and a half seconds.
- **Who has right of way** holds the course, acts only when the other no longer can, and expects him to duck.
- **Before a tack or a gybe** the whole path is checked; who has decided says so, and two neighbours do not turn together. A gybe that closes up while being prepared is dropped.
- **Penalty turns** wait for a free space and look around again between the tack and the gybe.
- **The committee boat** is a hull of eight metres, not a point.
- Close-hauled in a crowd at the windward mark, a port-tack boat passes well below the mark and tacks behind the row of those coming from the right.

Eighteen races of eleven boats, three seeds each, the release before and this one, per race:

| | Hits above 8 kn | Retired | Capsizes per boat | Penalties per boat | First / median / last, s |
|---|---|---|---|---|---|
| 49er Garda, 13 kn | 3.0 → 0.3 | 1.7 → 0.3 | 0.15 → 0 | 0.60 → 0.30 | 225/268/414 → 218/275/344 |
| 49er Garda, 17 kn | 3.3 → 0.3 | 2.3 → 0.3 | 0.36 → 0.12 | 0.61 → 0.36 | 238/268/443 → 233/298/382 |
| 49er San Francisco, 13 kn | 6.7 → 0.3 | 3.3 → 0.7 | 0.36 → 0.12 | 0.85 → 0.09 | 226/296/452 → 224/259/307 |
| 49er San Francisco, trapezoid, 13 kn | 5.3 → 0.7 | 3.0 → 0 | 0.36 → 0.15 | 1.00 → 0.42 | 283/330/470 → 291/346/474 |
| 29er San Francisco, 18 kn | 2.7 → 0.3 | 0 → 0 | 0.06 → 0.21 | 0.33 → 0.21 | 248/284/365 → 247/302/375 |
| 29er San Francisco, 19 kn | 4.0 → 0 | 0.7 → 0 | 0.09 → 0.33 | 0.51 → 0.24 | 253/288/459 → 245/291/401 |

Cost with eleven boats: 94 → 97 ms of processor for a second of game.

On Garda the 29er keeps its old head (`Race.evita`), digit by digit.

## Nazaré
Long swell from 300° true, 2.5 m every 12 s if you do not choose; the two sliders move it. The wind sea comes from the wind, about 40° across, with 60 km of fetch. In front of Praia do Norte the sea floor rises: the swell grows up to 1.75 times and breaks where it is higher than 0.78 of the depth, 100 to 200 m from the beach with a normal day, much further out with a big one. South of the lighthouse there is the canyon: deep water, no breaking.

A swell this long and gentle is a hill that leans two degrees. In the race area boats and sailors go as on a lake, and what counts is the wind sea; where the sea floor lifts it, it becomes a big wave again (`Waves.grande`: zero below a steepness of 0.036, one above 0.06, the steepness being π times height over length).

## Online
The room keeps place and tide (`conf.luogo`, `conf.marea`). No page sends the current: every page computes the same one from place, tide, position and race clock.
