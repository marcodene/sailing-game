# The phone

Everything the computer does with keys, wheel, mouse and gamepad, and how the phone does it. The only thing left out on purpose is two people on one screen.

The proof is `test/telefono.py`: real fingers (Chrome DevTools touch events, up to three at once), upright and lying down, helm and crew, 29er and 49er. Each command is given with a finger and checked by what the boat does.

Files: `js/ponte.js` (the deck: sums and drawing, no page), `js/tocco.js` (fingers, pads, buttons, gestures), `js/telefono.js` (the phone itself: other apps, screen, sound, lost graphics, back gesture, on-screen keyboard), `tocco.css`. The game receives the same commands the keys give (`body`, `fore`, `sheet`...), so the tape, the race of the day re-sailed by the server and the online protocol know nothing about fingers.

## What you can do

| | Computer | Phone before | Phone now |
|---|---|---|---|
| Steer; as crew, ask to turn | ← → | pad, worked | same pad |
| Main or gennaker sheet | W S, wheel | pad, worked | same pad; how far you drag is how fast it runs (Shift, wheel) |
| Jib sheet, crew with free hands | E Q | only inside Regola | the same sheet pad |
| Move in and out | A D | slider, not clear, could not be given back | drag yourself on the deck |
| **Move fore and aft** | ↑ ↓ | **missing** | drag yourself on the deck |
| Crew to the bow, in front of the mast (29er) | ↑ held | missing | drag him past the mast |
| Out on the wire | D held, T | button only | drag past the rail, or the button |
| Weight back to the computer | B | small grey text | AUTO, green when the computer has it |
| Pass the main, trapeze, hoist, tack, change role, right the boat, cat step | G T Space X Tab R | dead while the other thumb held the rudder | work with any number of fingers down |
| Goose-wing | Y | could be opened, not closed | same button closes it |
| Outhaul, vang, cunningham, board | 1 to 8 | cramped panel over the thumbs | − and + held down, thumbs stay free |
| Downwind technique, everything automatic | L, Z | hidden, missing | Regola, pause |
| Sound, visible wind, forces | M, N, F | menu only, menu only, missing | pause, one tap each, without leaving the race |
| Advice, first person, full screen | K, V, I | worked | same (iPhone: see below) |
| Look around, recentre | drag, double click | worked, nobody said it | one finger, two taps; drawn in the pause page |
| Zoom | Shift + wheel | missing | two fingers |
| Retry a challenge at once | Enter | missing | ↻ at the top |
| Give a command to the computer | click in pause | worked, 32 px high | 48 px, with the control drawn beside it |
| List of commands | H, pause page | names of keys | drawings of the pads and gestures |
| First lesson | keys | could not be finished | finished with fingers; the control to touch lights up and shows the gesture |
| Swimming, broken rudder | same keys | worked, nobody said how | the pads change name |
| VMG and wind in numbers, jib telltales, load on the sheet, who is ahead online | on screen | hidden | on screen |
| Heel, heeling and righting moments | gauge | small gauge over the sail | on the deck, under the thumb |
| Sound in the replay | M (did nothing, on the computer too: fixed) | missing | button |
| Shorten a clip, drag the timeline | mouse | handles 26 px | handles 48 px; lying down the timeline has its own row |
| «La mia barca»: turn and zoom | drag, wheel | turn only | one finger, two fingers |
| Analysis: a mistake lit on the chart | hover | while pressed | stays lit, the chart stays in view |
| Rooms, tournaments, shared boat | mouse | worked, small targets | everything at least 44 px |

Every control is on screen, at least 44 px, not covered, not touching another one, clear of notch and home bar. Measured on the water, in the menus, in the pause and in «La mia barca» at 360x640, 375x667, 390x844, 430x932, the same turned, 820x1180 and 1180x820, and at what is left inside a browser with its bars: 390x664 upright, eight sizes lying down from 658x320 to 874x352, the lowest 802x293; results, analysis, replay and clip at 390x844 and 844x390; rooms at four phone sizes. No word leaves its button in eight languages at six phone sizes. The scoreboard of a tournament was not measured.

## Real phones

- **Fingers.** Three at once; a finger that slides out keeps its control; a call or a notification that takes the touch away lets everything go. No zoom on double tap, no selection, no long-press menu, no bounce.
- **A tap after a swipe.** Chrome takes a quick drag as a fling, and spends the next tap to stop it: on an empty page 12 taps out of 12 were lost. Wherever you drag (pads, view, timeline, clip, your boat) the game takes the finger as soon as it lands, so the next tap counts. For the same reason a tap that brings back the hidden strip of the replay no longer presses the button under it: before, it could leave the replay.
- **Another app, a call, the screen locked.** Alone the race pauses and the sound stops; back on the page you find the pause. Online the race goes on and the computer keeps the boat.
- **Back** (Android button, swipe from the edge) is a step back in the game, like Esc. From the menu it leaves the page.
- **Graphics card lost** (phones take it away in the background): the game stays in memory, what was on the card is made again, and you restart from the pause. Twice in half a minute, it says so and restarts lighter.
- **Screen** stays on while you sail, watch a replay or wait in a room.
- **On-screen keyboard**: the menu ends where the keyboard starts, the field stays in the middle.
- **Sharpness**: at the same quality level a small screen is drawn up to 1.5 times finer, about the pixels of a laptop; if frames drop it goes down by itself, as low as before.
- **Lying down inside the browser**, with its bars, only 290 to 350 points of height are left. There the chart goes to the top corner, the buttons take two rows and the rudder pad is lower; deck and sheet keep their size. In the menu «Salpa» stands on the right.
- **iPhone** has no full screen for web pages: the menu says once how to open the game from the Home Screen, where it fills the screen.
- **Tablet with a keyboard, laptop with a touch screen**: both work. The controls on screen follow the hand you use.

## Still different from the computer

- Two people on the same screen: only on a computer.
- Fore and aft: on the phone the computer moves you until you touch yourself; on the computer, from the Normal level up, it is yours from the start.
- Trims: − and + in a panel that opens over the buttons; on the computer eight keys, always ready.
- The gauge's side view of the boat: the deck shows where you both are, and the bow turns red when it is about to go under.
- Online order: on phones three lines (the one ahead, you, the one behind); whole on tablets.
- Detailed interface on small phones: the telltales keep the drawing and the word, not the sentence that explains it.
- Clips are made at the quality the phone is using, not at the highest.
- Less spray and a coarser wake, as before.

## Not checked without a real phone

- How it feels: thumb reach, size of the dot, reading it in the sun.
- Speed, heat and battery. Here there is no phone graphics chip: only the work of the processor was measured.
- Safari itself. Everything ran in Chrome with an iPhone's size, notch and name. The Home Screen, the swipe from the edge, the keyboard and sound after a call follow Apple's own rules.
- The edge swipe of Android next to the rudder pad: it should pause the race, not lose it.
- Wake lock in a page opened from the iPhone Home Screen: older iOS versions ignored it.
