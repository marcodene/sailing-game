# Dirty air: what the other boats do to your wind

The model is in `js/aria.js`. The tests are in `test/aria.test.mjs` (`node test/aria.test.mjs tabella` prints every position).

## Why it happens
A sail works by pushing the air sideways. Two things stay in the air behind it:

1. **The wind is bent.** The air behind a boat has been pushed to windward, so for a boat sailing there on the same tack the wind comes more from the bow (a header). It is also a little slower. This is most of the trouble upwind.
2. **The wind is slow and shaky.** Drag takes speed out of the air. Upwind it is little. On a dead run, with the sails across the wind, it is almost everything: that is the classic wind shadow.

## Where
- Along the **apparent** wind of the boat that makes it, not the true wind. Upwind that means behind and to leeward. Behind a planing 29er with gennaker it goes out sideways, because the apparent wind is so far forward.
- About one boat length wide. The windward edge is worse than the leeward edge: that is the "backwind" of a boat ahead and to leeward.
- About 10 boat lengths in light air, about 6 when it blows.
- A boat with flapping sails does little. A capsized boat, or one without mast, leaves nothing at sail height.
- Ahead and to leeward of another boat you lose nothing (safe leeward). She loses.

## What you lose in the game
Percent of boat speed / percent of progress to the mark, in the middle of the wake.

| Boat lengths | 1 | 2 | 4 | 8 |
|---|---|---|---|---|
| Upwind, 8 knots | 8 / 15 | 7 / 13 | 5 / 9 | 2 / 4 |
| Upwind, 18 knots | 3 / 5 | 2 / 4 | 2 / 2 | 1 / 1 |
| Dead run, 8 knots | 12 / 13 | 9 / 10 | 6 / 6 | 3 / 3 |
| Gennaker, 12 knots | 39 / 45 | 22 / 26 | 5 / 6 | 2 / 2 |
| Gennaker, 16 knots | 15 / 18 | 15 / 17 | 2 / 3 | 1 / 1 |

With the gennaker the big number is the plane: close to another boat you fall off it.

## How to escape
Metres lost in one minute against clean air, measured in the game with real boats.

| You are | Stay | Tack or gybe | Bear away for 8 s | Head up for 8 s |
|---|---|---|---|---|
| Upwind 8 knots, middle | 9.4 | **2.0** | 7.0 | 11.6 |
| Upwind 10 knots, middle | 13.2 | **2.6** | 6.8 | 14.4 |
| Upwind 10 knots, windward edge | 13.1 | **2.7** | 10.1 | 11.3 |
| Upwind 18 knots, middle | 5.3 | 4.5 | 6.7 | **4.1** |
| Gennaker 9 knots | 30.7 | **15.2** | 26.5 | 35.0 |
| Gennaker 16 knots | 11.3 | 8.8 | **7.8** | 16.3 |

- Light or medium wind, upwind: tack to a clear lane. If you cannot tack, bear away and go through fast.
- On the windward edge (another boat ahead and to leeward): tack or pinch. Do not bear away into it.
- Strong wind, upwind: it hardly matters. The dirty air is short and weak, a tack costs a few metres, and every choice ends within 3 metres of the others.
- Gennaker near the planing limit (8 to 11 knots): gybe at once.
- Gennaker in strong wind: go lower for a few seconds.

## The model
Each boat leaves one horseshoe vortex and one slow wake, both computed at every step from her real state: apparent wind, heel, and the force her sails are making now. No randomness and no memory of the past, so online every page finds the same numbers. Nothing new travels on the wire.

- **Vortex** (bends the wind): strength = side force / (air density x apparent wind x height), with its mirror image under the water. Height 4.7 m, three quarters of the rig.
- **Slow wake** (takes speed): the drag that is not already in the vortex, spread over a width that grows with distance.
- The effects of several boats add up, but never take more than three quarters of the wind.
- Each boat listens at two heights. Every strip of sail gets its own wind, so forces, telltales and instruments all feel it. In dirty air the wind also shakes, two or three times a second.
- Cost: ten boats, 50 to 90 microseconds for each picture on the screen (measured on the slow test machine).

`Scie.vento(x, y, z, wind, skip)` gives, for any point and height, the wind there, the part lost (`perso`) and the turn (`giro`).

## What the sources say, and what the game does

| | Source | Game |
|---|---|---|
| Header behind a boat, upwind | 3 to 6 degrees (Auckland, CFD checked with a wind tunnel) | 4.8, 3.7, 2.4 degrees at 1, 2, 4 lengths, 10 knots |
| Very close | more than 8 degrees, speed down more than 60% (Southampton, CFD) | 5 degrees at one length upwind, 7 at two lengths behind a gennaker. The speed loss is averaged over the size of a sail, so it is smaller |
| Width | about 1 length (Southampton) | half strength at about 1 length on each side |
| Length | 10 lengths in light air, 6 in wind (Horton, rule of thumb) | 3% lost at 10 lengths in 8 knots, 1.4% at 6 lengths in 18 |
| How much slower | 10 to 20% (Dellenbaugh, rule of thumb) | 9 to 15% within 4 lengths in 8 knots |
| Shadow on a run | 5 knots left out of 7 (Dellenbaugh, example) | 5.3 left out of 7 at half a length, 5.7 at one length |
| Ahead and to leeward | up to 5% more drive (Auckland) | about 1% more wind |

**My estimates**, not found written anywhere: how fast the bend fades (38 m in light air, 20 m in strong wind), how fast the wake widens, how still the air is just behind sails set across the wind, the size of the vortex core (2.2 m), how much the wind shakes. They were chosen once so that the wake ends where the rules of thumb say, then left alone.

**Not found**: measurements on a 29er or a 49er. The Auckland wind-tunnel paper itself (Richards and others) could not be opened; its numbers come from a later Auckland report that uses them.

## The sailors and the player
- Computer sailors compare, twice a second, the metres they would lose in the next 40 seconds by staying, tacking or gybing, bearing away and heading up. They act only if it pays for a while, never twice in a row, and they look for a clear lane before a tack they had already planned. A beginner notices after 5 seconds, an expert after 1.5.
- In a duel they lose less than a computer sailor who ignores dirty air. In a whole race with six boats it changes little: the boats spread out quickly, dirty air fills 2 to 3% of the time, one boat in ten tacks for clear air, contacts stay the same and the finishing order does not change in a measurable way.
- The player hears at most one short call, about 2 seconds after getting covered and then not for 35 seconds: tack, bear away, head up or gybe. Never at expert level.
- On the small map a pale tail shows where the dirty air of each near boat goes.
- To cover someone: be close, ahead and to windward, and look at your own apparent wind, not at the true wind.
