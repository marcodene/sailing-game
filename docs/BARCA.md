# One physics, any boat

There is one `Boat` (`js/physics.js`). What makes a 29er different from an ILCA is its sheet: one object in `js/barche/`, `new Boat({ scheda })`, the 29er if nothing is said. `b.scheda` is the sheet, `b.scheda.id` its name, `b.K` the numbers worked out from it once and shared by all boats of that class (`js/scheda.js`).

| File | What it computes, for every boat |
|---|---|
| `js/vele.js` | force on a strip of sail, shape of the mainsail from its controls |
| `js/pale.js` | any foil anywhere: daggerboard, rudder, horizontal foils with a flap; free surface, spray, stall |
| `js/carena.js` | the hull from its sections: Archimedes at any heel, trim and wave, friction, waves, planing, lateral force |
| `js/moto.js` | sums forces and weights, one step forward in six degrees of freedom, wand of a foiler, capsize and recovery of a single-hander |
| `js/barche/*.js` | the sheets. `forme.js` (sections, wave table, sail strips) is written by `tools/schede.mjs` from the drawn boats |

The 29er keeps the curves tuned by hand on it (`scafo.tipo: 'curve'`) and must stay the same to the last digit: `node test/identica.mjs`. The other boats have `scafo.tipo: 'formule'`: nothing in them is a curve of that boat. Only the 29er can be sailed in the game today.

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

`js/regola.js` (advice, green zones) already reads any sheet and is right within 5% on ILCA, Optimist and 49er. The computer sailor `js/ai.js` runs on any sheet but its habits are those of a 29er crew: it does not know how to sail the others yet.

## Laws and where they come from

| Law | Source | Calibrated on |
|---|---|---|
| Buoyancy, righting moment | the sections, cut by the water around each slice | nothing |
| Friction | ITTC-57, form factor 1.032 [Day 2019] | nothing |
| Wave drag | Michell's integral with the sources on the real side of the hull; how it grows with weight and trim comes from the same integral | one factor, function of Froude number only, from the Laser in the tank, 2-9 kn [Day & Nixon 2014]. Same factor for every boat |
| Planing (from Froude 0.8 to 1.15) | Savitsky 1964, spray of Savitsky, DeLorme & Datla 2007, plus the drag of a curved bottom | nothing |
| Wet transom | base drag plus lost pressure when it runs dry | stern-down Laser: +30% at 4.5 kn |
| Foils | lifting line, stall as on the 29er; free surface, strut spray, junction [Day, Cocard & Troll 2019] | nothing |
| Sail `tasca` | the 29er's sail law with lower maximum lift | Laser rig in a wind tunnel, CL 1.30-1.36 at 28.5° (Flay 1992, in [Day 2017]) |
| Capsize angle | where hull, boat weight and hiked crew stop righting (`K.fine`) | nothing |

No number was moved to match a boat speed.

## Results
Flat water unless said. "Short sea" is the lake's own for that wind (15, 27, 42 cm). The test sailor makes no tactical choices and does not steer on waves.

### Laser hull in the tank, 160 kg, newton
| Knots | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| tank (rebuilt) | 6.7 | 16.3 | 33.7 | 68.1 | 114.8 | 154.9 | 190 | 220.8 |
| computed | 6.6 | 16.1 | 32.7 | 69.0 | 114.4 | 154.9 | 190.3 | 218.2 |

Not calibrated: ten kilos less or more, -5.2% and +5.1% (tank -5.4, +4.5); weight aft at 4.5 knots, +47% (tank "over 30%"), at 8.5 knots +2% (tank -3%).

### ILCA 7 against GPS
Knots, error in brackets. Upwind and reach against the mean of all sailors (distance over time), VMG against the mean of all.

| Wind | Water | Upwind speed | Upwind VMG | Reach, 115° | Downwind VMG |
|---|---|---|---|---|---|
| under 8 (6.3) | measured | 3.73 | 2.5, top ten 2.7 | 4.31, top ten 4.4 | 3.3 |
| | flat | 3.92 (+5%) | 2.78 (+11%) | 4.39 (+2%) | 3.01 (-9%) |
| | short sea | 3.89 (+4%) | 2.62 (+5%) | 4.26 (-1%) | 3.70 (+12%) |
| 8-12 (10) | measured | 4.48 | 3.2, top ten 3.3 | 5.81, top ten 6.1 | 4.7 |
| | flat | 4.99 (+11%) | 3.66 (+15%) | 6.03 (+4%) | 4.44 (-5%) |
| | short sea | 4.66 (+4%) | 3.26 (+2%) | 5.87 (+1%) | 5.12 (+9%) |
| over 12 (15) | measured | 4.92 | 3.7, top ten 3.8 | 8.48, top ten 9.5 | 7.8 |
| | flat | 5.23 (+6%) | 4.02 (+9%) | 10.76 (+27%) | 6.13 (-21%) |
| | short sea | 4.83 (-2%) | 3.37 (-9%) | 10.49 (+24%; +10% on the top ten) | 6.75 (-14%) |

Flat water is faster than life upwind and slower downwind; waves explain both. Best upwind angle 40-43° in waves (Day 2017: 40-46°).

### The same formulas on the 29er
Hull and foils from the formulas instead of the tuned curves, same sails, same computer sailor, flat water. Today / formulas.

| Wind | 5 | 7 | 9 | 11 | 13 | 16 | 20 |
|---|---|---|---|---|---|---|---|
| Upwind VMG | 2.47 / 2.30 | 2.98 / 3.03 | 3.60 / 3.89 | 4.37 / 4.53 | 4.72 / 4.82 | 5.68 / 4.79 | 6.12 / 5.19 |
| Gennaker VMG | 3.14 / 3.16 | 3.91 / 4.10 | 6.30 / 5.76 | 9.06 / 8.81 | 10.80 / 10.48 | 13.39 / 13.15 | 16.26 / 16.25 |
| 90°, no gennaker | 4.2 / 4.5 | 5.3 / 5.7 | 7.0 / 7.4 | 11.6 / 9.4 | 13.2 / 12.7 | 14.6 / 14.0 | 16.0 / 15.7 |

Force on the hull, 220 kg, newton:

| Knots | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 12 | 14 | 16 | 18 | 20 | 22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| tuned, displacing | 58 | 108 | 155 | 194 | 246 | 370 | 505 | | | | | | |
| tuned, planing | | | | 167 | 181 | 196 | 221 | 285 | 358 | 442 | 535 | 638 | 751 |
| formulas, level | 37 | 65 | 120 | 175 | 225 | 269 | 293 | 320 | 406 | 483 | 567 | 660 | 755 |
| formulas, weight 35 cm aft | 69 | 122 | 194 | 226 | 251 | 296 | 315 | 315 | 349 | 404 | 475 | 566 | 679 |

The hull's righting moment from the 29er's sections is about three quarters of the tuned one.

### Other boats, flat water, best trims
| Boat | Wind | Upwind: speed, VMG | Off the wind: speed, VMG | To compare |
|---|---|---|---|---|
| 49er | 5 | 4.7, 3.51 | 6.0, 4.41 | nothing measured in print as numbers |
| | 8 | 6.4, 4.72 | 12.7, 8.47 | |
| | 11 | 6.8, 5.25 | 15.2, 11.96 | |
| | 15 | 7.6, 5.58 | 18.1, 14.76 | |
| Optimist | 6.5 | 2.2, 1.56 | run 2.22, reach 2.66 | GPS, best quarter: upwind VMG 1.6, run 3.1, reach 3.3 |
| | 10 | 3.1, 2.31 (short sea 1.81) | 3.27, 3.61 | 1.6, 3.4, 3.8 |
| | 13.5 | 3.4, 2.59 (short sea 2.28) | 3.80, 4.22 | 1.9, 4.0, 4.0 |
| Moth | 10 | 11.7, 7.95 | 18.4, 11.4 | |
| | 15 | 13.3, 9.02 | 23.0, 17.3 | 2008 prediction, "as seen on the water": upwind about 12 |
| | 22 | 14.8, 9.23 | 28.5, 22.2 | about 25 |

The Moth leaves the water at 4.1 m/s (a real one: about 3.5), flies level at 0.6-0.8 m, comes down when the wind drops, and goes fastest upwind heeled 20° to windward, as real ones do: nobody told it to.

Eleven boats, one second of play: the general formulas cost no more than the 29er's curves.

## Putting the 49er in the game: what is left
Done: sheet, speeds, trim advice, damage, collision outline with the wings, dirty air, capsize and recovery (the 29er's sequence: up in 30-35 s from its side, 110-130 s from upside down).

1. **Which boat.** Four `new Boat(` have no sheet: `session.js`, `flotta.js`, `rete/gara.js`, `registro.js`. One table id → sheet, and the id in the settings of the game and of the online room, not in the state.
2. **Drawing.** The model is on the graphics branch (`data/barche/49er`). Twelve modules read the 29er's numbers from `physics.js`: boat3d, contatto, flusso, forma, fx, main, motion, registro, sails, telo, ui, vento3d. `P` becomes `b.scheda`, `FETTE` becomes `b.K.fette`, `grasso`, `svergC`, `immersa`, `bordoY` come from `b.K`. Strips are the same (4, 2, 3); hull slices are 11, not 7, and `contatto.js` and `registro.js` size their arrays when they load. `contatto.js` also repeats the lift of a slice with the 29er's constants: for the others they are `LEGGI` in `carena.js`.
3. **Helm on the wire.** The physics has one trapeze, the crew's (`b.trap`). The 49er's helm is a helm who can hike to 2.25 m. To draw him hooking on and swinging out he needs his own `trap` and phase in `Boat.bodies`.
4. **Online.** The 113 bytes are enough, but `helmY` travels as a byte times 65, so at most 1.95 m: the helm at 2.25 would be cut. Times 50 gives 2.54 m in steps of 2 cm; it is a new protocol number. Boats with one sail send zeros for the missing strips.
5. **Habits of the computer sailor.** Run as it is on a 49er, `Computer` leaves the helm at 0.76 m and sails at 4 knots, heeled 24°, in 9 knots of wind (it can do about 6.5). Written for the 29er's cockpit: the helm's seats (`POSTI`: 0.06, 0.42, 0.76; here about 0.06, 0.60, 1.22, 2.25), the crew's seat 0.88 (5 times in `ai.js`, 8 in `duo.js`, 4 in `session.js`, 2 in `recupero.js`: it is `scheda.dentro`, 1.38 here), the trapeze at 1.8 (`scheda.yTrap`, 2.40), when to put the second man on the wire, the best angles `upTWA` and `dnTWA` (here 36-39° and 131-144° on flat water). Off the 29er `b.onPlane` works, `b.pl` (what is missing to plane) does not.
6. **Speeds it expects.** `possibile` in the sheet is 1.25 times the 29er's, a guess: when the computer can sail it, `test/polare.mjs` gives the real table.

An ILCA needs 1, 2 and 6, and less of 5: `Computer` already holds it upwind at 4.9 knots in 10 of wind, but luffs too much in 14 (2.3 knots). Its capsize states are in `b.solo`, not in `b.mob`: whoever draws or sends the people must read them there.

## What is weak
- Laser tank curve: the paper prints it as a graph. Here it is rebuilt with the paper's own formula and stated error, so ±3% of doubt under the calibration.
- GPS data give a range of wind, not its mean, and no waves. 6.3, 10 and 15 knots are the middle of each range, a guess.
- Between 8 and 11 knots, before full planing, the formulas ask a skiff for 20-40% more force than the hand curves of the 29er. So 29er and 49er plane upwind two or three knots of wind later. No tank data on a skiff in numbers to say who is right.
- The 49er has no measured speeds in print to compare with (the only GPS study shows them in graphs). Its jib and mainsail use the tuned aspect ratios of the 29er.
- ILCA downwind in light air, 5-10% slow on flat water; with 15 knots on a reach a little fast.
- The Optimist's measured upwind VMG hardly changes with wind (children, tacks, Baltic chop); the model gives 10-20% more above 8 knots.
- Weights and inertias of ILCA, 49er, Optimist and Moth are sums of estimated parts. The Moth's hull shape is an estimate.
- Moth: 10-20% faster than the 2008 prediction, which was for a boat 10 kg heavier; it needs 9-10 knots to take off because nobody pumps.
- Jibs are self-tacking, as on 29er and 49er. The 49er's helm on the wire is a helm who hikes further (`yCinghie`), with no hook or wire. The Optimist's sprit tension is missing.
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
- Findlay & Turnock 2008, velocity prediction of a foiling Moth: <https://eprints.soton.ac.uk/63963/1/Findlay_Turnock_Moth_VPP.pdf>
- Day, Cocard & Troll 2019, Moth T-foil in the tank: <https://strathprints.strath.ac.uk/67655/1/Day_etal_CSYS2019_Experimental_measurement_and_simplified_prediction_of_T_foil.pdf>
- Shapes, weights and sail plans of 49er, ILCA 7 and Optimist: class rules and builders, listed with the 3D models (`data/barche/`, graphics branch).
- Michell 1898 and Savitsky 1964 are used from their published formulas, not read again for this work.
