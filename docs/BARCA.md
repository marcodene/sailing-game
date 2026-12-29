# One physics, any boat

There is one `Boat` (`js/physics.js`). What makes a 29er different from an ILCA is its sheet: one object in `js/barche/`, `new Boat({ scheda })`, the 29er if nothing is said. `b.scheda` is the sheet, `b.scheda.id` its name, `b.K` the numbers worked out from it once and shared by all boats of that class (`js/scheda.js`).

| File | What it computes, for every boat |
|---|---|
| `js/vele.js` | force on a strip of sail, shape of the mainsail from its controls |
| `js/pale.js` | any foil anywhere: daggerboard, rudder, horizontal foils with a flap; free surface, spray, stall |
| `js/carena.js` | the hull from its sections: Archimedes at any heel, trim and wave, friction, waves, planing, lateral force |
| `js/moto.js` | sums forces and weights, one step forward in six degrees of freedom, wand of a foiler, capsize and recovery of a single-hander |
| `js/barche/*.js` | the sheets. `forme.js` (sections, wave table, sail strips) is written by `tools/schede.mjs` from the drawn boats |

The 29er keeps the curves tuned by hand on it (`scafo.tipo: 'curve'`) and must stay the same to the last digit: `node test/identica.mjs`. The other boats have `scafo.tipo: 'formule'`: nothing in them is a curve of that boat, except one number of the 49er (below). The 29er and the 49er can be sailed in the game, the others only in the tests.

## Writing a new boat
1. **Shape.** Add its sections to `tools/schede.mjs`, run it, get `forme.js`: slices, wave table, wetted surface, sail strips. Weight in `fa(...)`: boat rigged plus crew.
2. **Sheet.** Copy `ilca7.js` (one person) or `49er.js` (two, jib, gennaker). Every field is explained in `29er.js`. Needed:

| Field | From |
|---|---|
| `comandi` | the controls that boat really has, named as in `b.cmd` |
| `mBoat`, `mMan`, `L`, `beam`, mast, bow, stern | class rules, builder |
| `xg`, `rollio.zg`, `rollio.I`, `imbarda`, `beccheggio` | add up the parts (hull, mast, boom, sail, foils): weight, place, distance squared; plus the air that moves with the sail, `1.225 π/4 c a z²` for each strip |
| `main`, `jib`, `gen` strips, `alb`, `str`, `gx` | drawn sail plan |
| `randa.AR` | lifting line of that sail above the deck: 3.2-4 for a mainsail with a free foot, not the 6 of the 29er, which is tuned |
| `randa.tipo` | `tasca` for a sail sleeved or laced on the mast, nothing for full battens |
| `pale` | position, top, bottom, mean chord, section drag. `ali: true` for a horizontal foil |
| `yCinghie`, `yTrap`, `zMan`, `xTim`, `xPro` | how far out, how high and where along the boat the crew's weight can be |
| `aria` | windage: person side-on 0.3 m², front 0.5, topsides, spars |
3. **Check.** `node test/velocita.mjs` has a test sailor (`test/marinaio.mjs`: holds a course, hikes, eases) and finds the best trims. Compare with measured speeds before touching any number. Add the boat to `test/classe.test.mjs`.

`js/regola.js` (advice, green zones) already reads any sheet and is right within 5% on ILCA, Optimist and 49er. The computer sailor `js/ai.js` runs on any sheet; its habits are those of a 29er crew where the sheet has no `marinaio`, as for ILCA, Optimist and Moth.

## Laws and where they come from

| Law | Source | Calibrated on |
|---|---|---|
| Buoyancy, righting moment | the sections, cut by the water around each slice | nothing |
| Friction | ITTC-57, form factor 1.032 [Day 2019] | nothing |
| Wave drag | Michell's integral with the sources on the real side of the hull; how it grows with weight and trim comes from the same integral | one factor, function of Froude number only, from the Laser in the tank, 2-9 kn [Day & Nixon 2014]. Same factor for every boat |
| Planing (from Froude 0.8 to 1.15) | Savitsky 1964, spray of Savitsky, DeLorme & Datla 2007, plus the drag of a curved bottom | nothing |
| Wet transom | base drag plus lost pressure when it runs dry, from a transom-draft Froude number of 2.8 to 3.9 (cargo catamarans: dry at 2.4-2.5 [Haase 2016]) | stern-down Laser: over 30% at 4.5 kn |
| A slice going under | it has to set more water in motion, speed times the growth of its added mass; its push is square to the bottom, so it also drives or brakes the boat (von Karman 1929, Zarnick 1978) | nothing |
| Flared bow | going under, each slice is wider than the one ahead: at speed it throws water out and down | half of the slender-body value: the 29er made of formulas buries its bow when the tuned one does |
| Foils | lifting line, stall as on the 29er; free surface, strut spray, junction [Day, Cocard & Troll 2019] | nothing |
| Sail `tasca` | the 29er's sail law with lower maximum lift | Laser rig in a wind tunnel, CL 1.30-1.36 at 28.5° (Flay 1992, in [Day 2017]) |
| Capsize angle | where hull, boat weight and hiked crew stop righting (`K.fine`) | nothing |

No number was moved to match a boat speed, except `scafo.tara` of the 49er: see «49er: tempi della classe».

## Results
Flat water unless said. "Short sea" is the lake's own for that wind (15, 27, 42 cm). The test sailor makes no tactical choices and does not steer on waves.

### Laser hull in the tank, 160 kg, newton
| Knots | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| tank (rebuilt) | 6.7 | 16.3 | 33.7 | 68.1 | 114.8 | 154.9 | 190 | 220.8 |
| computed | 6.6 | 16.1 | 32.7 | 69.0 | 114.4 | 154.9 | 190.3 | 218.2 |

Not calibrated: ten kilos less or more, -5.2% and +5.1% (tank -5.4, +4.5); weight aft at 4.5 knots, +33% (tank "over 30%"), at 8.5 knots +2% (tank -3%).

### ILCA 7 against GPS
Knots, error in brackets. Upwind and reach against the mean of all sailors (distance over time), VMG against the mean of all.

| Wind | Water | Upwind speed | Upwind VMG | Reach, 115° | Downwind VMG |
|---|---|---|---|---|---|
| under 8 (6.3) | measured | 3.73 | 2.5, top ten 2.7 | 4.31, top ten 4.4 | 3.3 |
| | flat | 3.92 (+5%) | 2.78 (+11%) | 4.39 (+2%) | 3.01 (-9%) |
| | short sea | 3.90 (+4%) | 2.49 (-1%) | 4.22 (-2%) | 3.23 (-2%) |
| 8-12 (10) | measured | 4.48 | 3.2, top ten 3.3 | 5.81, top ten 6.1 | 4.7 |
| | flat | 4.99 (+11%) | 3.67 (+15%) | 6.03 (+4%) | 4.45 (-5%) |
| | short sea | 4.69 (+5%) | 3.29 (+3%) | 5.89 (+1%) | 5.45 (+16%) |
| over 12 (15) | measured | 4.92 | 3.7, top ten 3.8 | 8.48, top ten 9.5 | 7.8 |
| | flat | 5.23 (+6%) | 4.02 (+9%) | 10.76 (+27%) | 6.13 (-21%) |
| | short sea | 5.03 (+2%) | 3.54 (-4%) | 10.47 (+23%; +10% on the top ten) | 6.82 (-13%) |

Flat water is faster than life upwind and slower downwind; waves explain both. Best upwind angle 40-43° in waves (Day 2017: 40-46°).

### The same formulas on the 29er
Hull and foils from the formulas instead of the tuned curves, same sails, same computer sailor, flat water. Today / formulas.

| Wind | 5 | 7 | 9 | 11 | 13 | 16 | 20 |
|---|---|---|---|---|---|---|---|
| Upwind VMG | 2.47 / 2.29 | 2.98 / 3.11 | 3.61 / 4.03 | 4.37 / 4.53 | 4.72 / 4.82 | 5.68 / 4.81 | 6.11 / 5.19 |
| Gennaker VMG | 3.12 / 3.30 | 3.88 / 4.27 | 6.28 / 5.61 | 9.06 / 8.80 | 10.80 / 10.48 | 13.40 / 13.15 | 16.28 / 16.25 |
| 90°, no gennaker | 4.2 / 4.7 | 5.3 / 5.9 | 7.0 / 7.4 | 11.6 / 9.4 | 13.2 / 12.7 | 14.6 / 14.0 | 16.0 / 15.6 |

Force on the hull, 220 kg, newton:

| Knots | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 12 | 14 | 16 | 18 | 20 | 22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| tuned, displacing | 58 | 108 | 155 | 194 | 246 | 370 | 505 | | | | | | |
| tuned, planing | | | | 167 | 181 | 196 | 221 | 285 | 358 | 442 | 535 | 638 | 751 |
| formulas, level | 37 | 65 | 120 | 175 | 225 | 269 | 293 | 320 | 406 | 483 | 567 | 660 | 755 |
| formulas, weight 35 cm aft | 69 | 118 | 159 | 201 | 251 | 296 | 315 | 315 | 349 | 404 | 475 | 566 | 679 |

The hull's righting moment from the 29er's sections is about three quarters of the tuned one.

In waves (the lake's own), VMG upwind of the computer sailor, tuned / formulas: 2.63 / 2.70, 3.63 / 3.87, 4.39 / 4.37, 4.63 / 4.57 at 7, 11, 16 and 20 knots. Waves cost the tuned hull 6-9% and the formulas 10-13%; before 29 December the formulas lost 14-21%, see the next chapter but one.

### Other boats, flat water, best trims
| Boat | Wind | Upwind: speed, VMG | Off the wind: speed, VMG | To compare |
|---|---|---|---|---|
| 49er | 5 | 4.7, 3.53 | 8.0, 5.74 | target times of the class, below |
| | 8 | 7.9, 5.66 | 12.6, 9.72 | |
| | 11 | 8.5, 6.40 | 15.1, 12.39 | |
| | 15 | 10.7, 7.04 | 18.3, 14.85 | |
| Optimist | 6.5 | 2.2, 1.56 | run 2.22, reach 2.69 | GPS, best quarter: upwind VMG 1.6, run 3.1, reach 3.3 |
| | 10 | 3.1, 2.31 (short sea 2.01) | 3.27, 3.61 | 1.6, 3.4, 3.8 |
| | 13.5 | 3.4, 2.59 (short sea 2.30) | 3.80, 4.22 | 1.9, 4.0, 4.0 |
| Moth | 10 | 11.7, 7.95 | 18.4, 11.4 | |
| | 15 | 13.3, 9.02 | 23.0, 17.3 | 2008 prediction, "as seen on the water": upwind about 12 |
| | 22 | 14.8, 9.23 | 28.5, 22.2 | about 25 |

The Moth leaves the water at 4.1 m/s (a real one: about 3.5), flies level at 0.6-0.8 m, comes down when the wind drops, and goes fastest upwind heeled 20° to windward, as real ones do: nobody told it to.

Eleven boats, one second of play: the general formulas cost no more than the 29er's curves.

## 49er: tempi della classe
The classes give race officers the minutes a good crew takes for one mile made good, tacks, gybes and marks included: 49er, July 2016 (v9) and March 2019 (v10); 29er, race management guidelines of 2024. The figures of the 49er were read by the lead of this work, the two PDFs were not opened again while writing the code.

| Wind, kn | 49er class, upwind: 2016, 2019 | 49er class, downwind | 29er class, up, down | Game, 49er, up, down | Game, 29er, up, down |
|---|---|---|---|---|---|
| 5-8 | 15, 15 | 11, 10 | 20, 12 | 13.7, 8.8 | 21.0, 16.4 |
| 8-12 | 11, 12 | 7, 7 | 15, 8 | 10.7, 5.5 | 16.0, 8.0 |
| 12-15 | 9, 9.5 | 6, 5.5 | 13, 6 | 10.1, 4.3 | 13.6, 5.5 |
| over 15 | 9, 10 | 5.5, 5.5 | 12, 6 | 10.0, 3.9 | 11.8, 4.9 |

Minutes per mile. The game: the computer sailor going straight at 6.5, 10, 13.5 and 17 knots on lake waves, no manoeuvres. Upwind both boats are within 10% of their last chart. Downwind both are quicker than the charts, the 49er more: a leg there is made of hoists, gybes and drops too, and the GPS of a World Cup (Hyères 2018, means over whole legs read from the graphs of the paper) says 7.9 knots and 4.9 of VMG upwind, 11.5 and 8.25 downwind in 8-12 knots, where the computer sailor straight makes 8.9, 5.6, 14.1, 10.8. `test/classe.test.mjs` holds these ratios, and holds the 49er ahead of the 29er upwind and downwind from 6 to 20 knots.

One number of its sheet was moved to meet them, `scafo.tara.gobba: .25`: how much is left of the wave drag between Froude 0.36 and 0.56, the hump before planing. The factor that corrects Michell's integral comes from a Laser, four metres long and heavy for its length; on a hull of five metres that weighs as much with its crew it is too much.

**What was wrong until 29 December 2026.** From 16 knots up a 49er lost to a 29er. A second number of the sheet, `piena: 1.85`, made it nearly twice as heavy to drive when planing: it stood for a speed downwind that the formulas gave too high, and it was hiding three things missing from the laws of `js/carena.js`, which made every hull built from sections slow in waves and quick to bury its bow:
- a slice that goes under has to set more water in motion. Without that push the waves sucked the hull down, 110-146 kg on average on the 49er at 12-18 knots;
- the push of the moving water is square to the bottom, so it has a part along the boat;
- a bow that flares lifts when it goes under at speed.

With the three laws in, `piena` is gone and the 49er meets its class upwind. Checked on what they were not made for: Laser with the weight aft, ILCA against GPS in 15 knots (VMG from -9 to -4%), a Musto Skiff towed in regular waves 4 cm high: waves of 1, 1.5 and 2 m add 17, 12 and 9.5% of drag, the tank says 11, 7 and 4 [Day 2019].

Estimates: windage of hull, wings and rig 0.70 m², of a body on the wire 0.22; a wet foredeck costs 0.3 of the formula (smooth deck, thin bow). Halving that last one, or dividing it by four, changes nothing that can be seen in the capsizes at 23-25 knots.

## The 49er in the game
Alone, with the computer in the other place, two people at one keyboard, against ten computers, online, in the recorder: `node test/due_trapezi.test.mjs`.

1. **Which boat.** `js/barche/tutte.js`, id to sheet. The id is in the settings of the game (`barca`), of the online room and of the tape, not in the state. A name nobody knows is a 29er.
2. **Two wires.** `b.trap`, `trapPhase`, `cavo` are the crew's, the same names with an H the helm's. They hook on from the edge of the wing, swing out, come in; both can lose their feet. `b.helmPos` and `b.crewPos` say where the weight is, wire included. `K.dueFili` comes from `trapezi: 2` in the sheet; a 29er never goes that way, so it stays the same to the last digit.
3. **Habits of the computer sailor.** All in the sheet, `marinaio`: angles by wind, both bodies sharing the weight, how fast it eases when the boat heels, when to hoist and drop, how far to come out of a gybe. Found by sailing it, in the sea and gusts of the game. It carries the gennaker up to 25 knots of wind, and gybes with it up. Upwind, as soon as the sails ask for all the weight there is (about 8 knots), both stay on the wire and the sheet holds the heel at 4-5° (`fuori`, `Computer.tieni`): legs bend only if the boat falls to windward, and past 9° that way the older rules take over and they come in. It holds with a person at the tiller or at the bow, as long as the computer has the sheet: «chi ha la randa» in the test.
4. **Speeds it expects.** `possibile`, measured with `node test/polare.mjs <folder> 49er`.
5. **Trims.** `js/regola.js` halves its step six times instead of four when it looks for the sheet, and lets the sheet follow the gusts at 92% instead of 70%: with this much sail a fifth of a degree of boom is a hundred newton metres, and with the 29er's numbers the green band of the vang was a finger wide and jumped from 0.13 to 0.75 between 15 and 16 knots. Now who follows the window goes from 2% slower to 6% faster than the trims found by trying them one by one, at five courses and four winds. One case stays wrong: at 110° in 18 knots without gennaker, holding exactly the sheet it asks for, the boat drops off the plane.

6. **One in the water.** `js/recupero.js` reads from the sheet how a boat stops (`marinaio.uomo`). A 49er left with one sailor and two big sails kept going where a 29er stops, went past the swimmer at 5 knots and started again: at 13 knots half the rescues took more than 100 seconds. Now she luffs at once, sheets free, held at 24° from the wind by a little main, bearing off if she runs backwards, and waits for him: in the middle 10-15 seconds from 6 to 17 knots, 63 at worst in 184 falls upwind, the same with a person holding the tiller. Fallen at full speed under the gennaker he is 40-60 metres behind, and it takes 40-60 seconds, as for a 29er.

Races sailed by the computer, one lap of 260 metres. First, one boat at a time on the same course in the same wind, 12 to 24 races per wind and kind of waves (0.45 and 0.65 on the slider): mean seconds and capsizes a race. `node test/mille.mjs 49er 16,20 1-24 .45,.65`.

| Wind, kn | 49er, small waves | Capsizes | 49er, bigger waves | Capsizes | 29er, small waves | Capsizes | 29er, bigger waves | Capsizes |
|---|---|---|---|---|---|---|---|---|
| 6 | 414 | 0 | 422 | 0 | 500 | 0 | 506 | 0 |
| 9 | 246 | 0 | 273 | 0.1 | 370 | 0 | 378 | 0.1 |
| 12 | 209 | 0 | 219 | 0 | 276 | 0 | 286 | 0 |
| 16 | 195 | 0.1 | 194 | 0 | 220 | 0.1 | 225 | 0 |
| 20 | 186 | 0.04 | 189 | 0.04 | 209 | 0.3 | 216 | 0.4 |
| 23 | 203 | 0.3 | 199 | 0.3 | 252 | 2.4 | 241 | 2.0 |
| 25 | 321 | 2.9 | 234 | 0.9 | 323 | 5.9 | 287 | 3.9 |

Then five boats together in the presets of the game, six races per wind, the same six for both classes: seconds of the first, the middle and the last to finish, capsizes and penalties per boat.

| Wind, kn | 49er | Capsizes | Penalties | 29er | Capsizes | Penalties |
|---|---|---|---|---|---|---|
| 6 | 379, 425, 783 | 0 | 0.3 | 471, 533, 667 | 0 | 0.5 |
| 9 | 230, 281, 431 | 0.1 | 0.4 | 361, 411, 445 | 0 | 0.2 |
| 12 | 207, 256, 504 | 0 | 0.4 | 273, 311, 349 | 0 | 0.1 |
| 16 | 195, 225, 481 | 0.2 | 0.3 | 214, 253, 290 | 0.3 | 0.1 |
| 20 | 181, 228, 568 | 0.3 | 0.5 | 205, 237, 328 | 0.8 | 0.3 |
| 23 | 188, 243, not all | 1.8 | 0.4 | 205, 251, not all | 4.1 | 0.5 |

With thirty boats a middle time at 20 knots is good to about ten seconds: eight other races gave 207 and 234.

What taught it not to capsize, each found by reading the last seconds before a capsize:
- both bodies share the need off the wind and move together; when the bow digs in they crouch at once, and whoever holds the gennaker sheet lets it run until the bow is up again (`tuffo`). In six runs of 150 seconds at 18 knots going straight: from 9.3 to 11.2 knots towards the mark;
- in a broach the gennaker goes first, then the main;
- a boat coming back upright fast, with both still outside, falls over the other way: they come in, and the main is taken back, while she is still returning;
- bearing away to gybe without the gennaker, the main holds her up: sheeted at once it knocks her down, let go it drops her to windward;
- the 360 is a tack and a gybe like all the others, same way round, with the boat back on her feet in between: who is beating tacks first, who is running gybes first (`giroDue`). 3 capsizes in 95 at 16 and 20 knots; no second gybe within five seconds of the first;
- upwind the sheet cannot be let go first: with two bodies coming in and going out at every gust the boat rocked 6-7° each way and lost 15% of its speed at 16 knots. Bodies out and still, sheet quick;
- quick means quick: the rivals had lost the 0.18 seconds of this boat and steered with the 0.30 of a 29er, because dressing them with a character took their reflexes from the common table (`indossa`);
- who has decided to gybe does not think again while the gennaker comes down: the best angle changes with it, and he used to hoist again, go past the layline and start over;
- in the last metres before the leeward mark, gennaker coming down, straight for the mark even if it is low, not two gybes in thirty metres;
- after a gybe in 18 knots, heading up 20° to get going throws the bow into the next wave: 10° (`scalda`);
- the halyard is reached only from inside the boat: the crew stays in the middle until the gennaker is all the way down. He used to go and sit out too early, and a boat sailed a whole leg with it 3% up. Leaving more room to the other boats was tried on twenty boats at 12 and 16 knots: no difference, left out;
- stuck head to wind the main is let go: sheeted, it keeps her there.

What made it quick in more wind (29 December), measured one at a time:
- **the start.** How far the boat goes in the half minute before the gun (`sale`) was still the 29er's table, a third short: it came to the line early, waited, slid down on the pin. With its own numbers the penalties at 16 knots go from 0.8 to 0.2 a boat and the middle time from 239 to 213 seconds;
- **a rudder that does not stall.** When the stern swings the water meets the blade already at an angle, and the usual tiller on top of that stalls it: it was how the boat broached after a gybe. Now the tiller keeps the blade within 17° of its own water (`morde`). At 20 knots with the gennaker, 6 capsizes in 34 gybes before, 2 in 35 after. With it the angles that pay come up too: 143-146° at 20-24 knots, they were 150-159;
- **weight.** After the stern has passed, whoever has already crossed does not sit there while the boat falls on him; both go out as soon as she heels the new way, even before the boom comes over. At 20 knots none in 72 gybes with the gennaker, 14 metres each (it was 52). Upwind nobody goes aft for the bow any more: it cost 8% at 20 knots and 15% at 24. Bearing away in a blow they go aft before, not after;
- **the windward mark.** At 20 knots it went past the mark on the wrong side in one race out of four, a quarter of a minute each time: just after the last tack a 49er is slow for three seconds and slides. It tacks 4 metres later at 18 knots, 8 at 24: once in 96 races at 20 knots, 6 in 48 at 23. Then it bore away in a second with both still out, and fell in to windward. Now it turns at 26° a second, less while she leans to windward: at 23 knots 0.31 capsizes a race instead of 0.77;
- **turning.** From a reach she comes up to the wind slowly, and stops while she heels; tacks only once she is close-hauled; in the first seven seconds after a capsize, in over 17 knots, she gets going on a reach before bearing away;
- **stillness.** Under the gennaker the helm went in and out 65 times a minute at 13 knots. As long as the boat behaves, up to 18 knots, the helm now follows the average and stays put, the crew balances: 3 times a minute, same speed;
- **others.** Who has to go back behind the starting line keeps clear of the committee boat: one race in 48 never ended, hitting it again at every try. With the gennaker up in a blow nobody is avoided by luffing: it was a broach every time. Near a mark no surfing: 13° off course for a wave ended on the mark.

Gybes that end in the water, computer sailor alone, waves of the game:

| Wind, kn | 20 | 22 | 23 | 24 | 25 | 26 |
|---|---|---|---|---|---|---|
| gennaker up | 0 of 72 | 6 of 107 | 18 of 97 | 16 of 96 | 33 of 80 | 42 of 67 |
| gennaker down | 1 of 112 | 5 of 139 | 22 of 109 | 28 of 131 | | |

### What the analysis after a race says on a 49er
`js/analisi.js` takes the best angles and speeds from `possibile`, the weights, the hoist and the wires from the sheet, and two tables of its own, one row per boat: `TIENE`, how much of the polar a good crew holds among gusts and waves, and `GIUSTI`, the seconds a well done start, tack, gybe or rounding costs. Both come from races of the computer: `BARCA=49er node test/analisi_giudice.mjs corri <folder> pulita 6,8,10,12,14,16,20 1,2,3,4,5,6`, then `node test/analisi_giudice.mjs misure <folder>`. To be done again when the boat changes; a boat without a row gets the 29er's.

The judge sails the same race twice, same wind, once with one mistake added. True: seconds lost at the finish. Told: seconds the analysis gives to that cause. First: how often it is the biggest cause of all. 8, 12 and 16 knots, three seeds; pairs in which only one of the two capsized by itself are left out.

| Mistake | Races | True | Told | First |
|---|---|---|---|---|
| main eased 20% / 8% | 7 / 6 | 73.0 / 17.2 | 51.5 / 10.1 | 7 / 3 |
| jib eased | 6 | 27.3 | 20.0 | 6 |
| gennaker eased / too tight | 6 / 6 | 73.3 / 47.3 | 45.2 / 24.9 | 6 / 6 |
| daggerboard up | 7 | 39.0 | 31.9 | 7 |
| ripped main | 3 | 308.5 | 200.3 | 3 |
| crew / helm never on the wire | 7 / 6 | 18.8 / 28.6 | 12.1 / 10.0 | 3 / 4 |
| dirty air for a minute | 7 | 12.9 | 8.6 | 5 |
| start 10 s late | 6 | 9.1 | 10.7 | 4 |
| ten tacks instead of two | 6 | 40.6 | 30.2 | 5 |
| stuck head to wind | 8 | 26.4 | 11.3 | 5 |
| gennaker up late / down early | 6 / 8 | 9.1 / 11.4 | 6.5 / 8.5 | 4 / 3 |
| capsize upwind / downwind | 7 / 7 | 22.2 / 24.7 | 20.9 / 31.0 | 6 / 7 |
| a 360 | 7 | 79.5 | 55.6 | 6 |
| layline overstood upwind | 7 | 16.7 | 7.2 | 2 |
| 8° too wide upwind | 9 | 8.9 | 3.5 | 2 |
| 10° too low / 12° too high downwind | 7 / 5 | 10.7 / 0.0 | 5.1 / 2.1 | 3 / 1 |
| weight forward downwind | 5 | 19.9 | 0.6 | 0 |
| heeled 13° on purpose (also at 10 knots) | 10 | 76.3 | 23.5 | 6 |

Weight forward costs nothing at 8 knots; from 12 up it costs capsizes, and those rows do say "bow under, weight too far forward". From 12 knots the computer can only heel her by easing the main, and there the analysis says the main. Well sailed: in twelve races at 8 and 12 knots not one row about angles, sails or weight; seven say something about a rounding or a layline. The sum of the seconds is never wrong by more than 0.25 s.

What it found out about the computer sailor in the night of 28 December, all mended since: upwind from 14 knots one of the two stayed in; with the gennaker it gybed 40-60 m past the layline; it tacked 10-14 m above the windward mark, or passed below it.

An ILCA needs its `possibile` measured and its own `marinaio`: `Computer` already holds it upwind at 4.9 knots in 10 of wind, but luffs too much in 14 (2.3 knots). Its capsize states are in `b.solo`, not in `b.mob`: whoever draws or sends the people must read them there.

## What is weak
- Laser tank curve: the paper prints it as a graph. Here it is rebuilt with the paper's own formula and stated error, so ±3% of doubt under the calibration.
- GPS data give a range of wind, not its mean, and no waves. 6.3, 10 and 15 knots are the middle of each range, a guess.
- Between 8 and 11 knots, before full planing, the formulas ask a skiff for 20-40% more force than the hand curves of the 29er. A 29er made of formulas planes upwind two or three knots of wind later than the tuned one; the 49er has its own number for that, `gobba`. No tank data on a skiff in numbers to say who is right.
- 49er against 29er: well ahead at every wind up to 23 knots, about level at 25, where both capsize several times a race. The 29er class does not race above 25 knots of average wind, 22 in a rough sea. Nothing was done to make the 29er of the game slower: it is within 10% of its class.
- In a fleet the 49er pays more than the 29er for the others: one collision every three boats at 20 knots, most of them at the two marks, where someone bearing away meets someone beating. And from 23 knots a 360 often ends in the water, so a boat that owes one may never finish.
- 49er over 24 knots: what throws it in the water, with every sheet let out, is the bow. Broad on, slow and just out of a manoeuvre, main and jib still push 2000 newton four metres up, boom on the shroud: easing does nothing there. Vang off and cunningham on take away a quarter; tried on the computer sailor, no fewer capsizes.
- The 360 of the 29er sailed by the computer is still the old one, in one go: from 16 knots up half of them end in the water.
- The 49er downwind is quicker than the class charts by a third, the 29er by a tenth. The GPS of Hyères is closer to the game, but gives no wind above 13 knots.
- 49er jib and mainsail use the tuned aspect ratios of the 29er; pull upwards of jib and gennaker, weights, inertias and windage are estimates.
- The analysis on a 49er tells about two thirds of what is lost, a sitting helm and a too tight gennaker about half or less. In a race that short one bad rounding hides a small mistake.
- Getting a 49er up again takes 22 to 36 seconds from its side (29er 7 to 18) and 39 to 90 from upside down (29er 14 to 28): 120 capsizes each, 6 to 20 knots of wind. Nothing found in print to say whether it is right.
- ILCA downwind in light air, 5-10% slow on flat water; with 15 knots on a reach a little fast.
- The Optimist's measured upwind VMG hardly changes with wind (children, tacks, Baltic chop); the model gives 10-20% more above 8 knots.
- Weights and inertias of ILCA, 49er, Optimist and Moth are sums of estimated parts. The Moth's hull shape is an estimate.
- Moth: 10-20% faster than the 2008 prediction, which was for a boat 10 kg heavier; it needs 9-10 knots to take off because nobody pumps.
- Jibs are self-tacking, as on 29er and 49er. The Optimist's sprit tension is missing.
- Single-hander recovery is the minimum: falls or steps over, climbs on the board, climbs in. Times are estimates.

## Sources
- Day & Nixon 2014, *Measurement and prediction of the resistance of a Laser sailing dinghy*: <https://strathprints.strath.ac.uk/46407/7/Day_Nixon_IJSCT_2014_Measurement_and_prediction_of_the_resistance_of_a_laser_sailing.pdf>
- Day 2017, *Performance prediction for sailing dinghies*: <https://strathprints.strath.ac.uk/59980/1/Day_OE_2017_Performance_prediction_for_sailing_dinghies.pdf>
- Day and others 2019, skiff at model and full scale: <https://strathprints.strath.ac.uk/69827/1/Day_etal_JST_2019_Hydrodynamic_testing_of_a_high_performance_skiff_at_model_and_full_scale.pdf>
- Viola and others 2014, skiff hull: <https://www.pure.ed.ac.uk/ws/files/17316375/Viola_etal_2014OE.pdf>
- Delft series coefficients: <https://repository.tudelft.nl/file/File_b89cddac-c130-429c-9b24-b71e453a1061>
- Laser, GPS in 63 World Cup and Olympic races: <https://pmc.ncbi.nlm.nih.gov/articles/PMC9719898>
- Optimist, GPS of 203 sailors in 11 races: <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10801571/>
- 49er, GPS at Hyères 2018 (graphs only): <https://www.cambridge.org/core/journals/journal-of-navigation/article/gps-to-assess-an-olympic-regatta-49er-and-49erfx-classes/4336D8F027A475ED8F02CA438DC2A54B>
- 49er, target times of the class, v10, March 2019: <https://old.49er.org/wp-content/uploads/2020/04/49er-speed-chart-1.pdf>
- 49er, target times of the class, v9, July 2016: <https://49er.org/wp-content/uploads/2018/11/Target-Time-for-49er.pdf>
- 29er, race management guidelines 2024, speed charts and wind limits: <https://www.29er.org/assets/29erMedia/29er%20RACE%20MANAGEMENT%20GUIDELINES%202024-2.pdf>
- Haase and others 2016, when a transom runs dry: <https://discovery-pp.ucl.ac.uk/id/eprint/1520219/1/Thomas_str111HaaseTransomVentilation_final.pdf>
- Zarnick 1978, a planing boat in waves, slice by slice: <https://www.archive.org/download/nonlinearmathema00zarn/nonlinearmathema00zarn_bw.pdf>
- Findlay & Turnock 2008, velocity prediction of a foiling Moth: <https://eprints.soton.ac.uk/63963/1/Findlay_Turnock_Moth_VPP.pdf>
- Day, Cocard & Troll 2019, Moth T-foil in the tank: <https://strathprints.strath.ac.uk/67655/1/Day_etal_CSYS2019_Experimental_measurement_and_simplified_prediction_of_T_foil.pdf>
- Shapes, weights and sail plans of 49er, ILCA 7 and Optimist: class rules and builders, listed with the 3D models (`data/barche/`, graphics branch).
- Michell 1898 and Savitsky 1964 are used from their published formulas, not read again for this work.
