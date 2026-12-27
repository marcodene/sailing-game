# In due: two people, one computer

One person helms, the other crews, on the same boat. Menu → **In due** → **Vela libera**, **Regata** or **Sfide** → **Salpate** → a card shows the keyboard in two colours → each presses their own Shift → off. In an online room choose **In due** as your role: the two of you race against the others.
The logic is in `js/duo.js` (no DOM, also runs in node), the screen in `js/duoui.js` and `duo.css`.

## Three challenges for two

In **Sfide** the first three are only for two people: six tacks, a hoist-gybe-drop-head-up around two marks, ninety seconds of gusts with the boat flat. The score goes from 0 to 100 and is read from the boat, not from the keys (`Coppia` in `js/sfide.js`): how much time passes between one person's move and the other's (45 points), whether it happens at the right moment for the boat (15), how flat she stays (22), how much speed she keeps (18). In the gusts the score is the share of time she is flat, times the average answer to a gust, times the progress to windward. A drilled pair makes about 90, one person doing both jobs 0 to 26. The end sheet says which of the two arrives later, and by how much. The numbers are in `node test/sfide_tara.mjs virate,giro,piatti`.

## Keys

Letters as printed on an Italian keyboard. The code uses key positions, so other layouts get the same shape.

| | Left half: Prodiere (amber) | Right half: Timoniere (teal) |
|---|---|---|
| Main job | **A D** weight; past the rail = trapeze | **L À** or **← →** rudder |
| Sheet in hand | **W** in, **S** out: main, gennaker when it is up, otherwise jib | **P** in, **Ò** out, or **↑ ↓**: main |
| Top corners | **Q** or **E** gennaker up/down, step over in a capsize | **O È** weight |
| Bottom row | **Z X** weight aft, forward | **, .** weight aft, forward |
| Outer Shift | offer or take the main; righting needs both | same |
| Only if wanted | **1 2** cunningham, **3 4** daggerboard | **9 0** outhaul, **' Ì** vang |

- **Tab** on the card swaps the roles; people keep their seats and each half keeps its shape. **Esc** pauses. Keys between the halves do nothing, except **N** (what shows the wind) and **Y** (wing on wing, when it is offered).
- Weight moves by stops: tap = one stop, hold = keep moving. In a tack or gybe one tap takes you across.
- Gamepads are picked up on their own (first pad to the right-hand person, second to the left). "Mouse al timone" gives the helm the mouse: move = rudder, wheel = sheet, click = main.

**Why this split.** The two hands sit 8 keys apart (S to Ò, about 152 mm); WASD plus IJKL would be 6 keys (about 114 mm). The nearest keys of the two people, E and O, have five dead columns between them. Each person needs one hand. The main changes hands on Shift because both people press it at the busiest moment, and Shift is the key least likely to get lost. No key of one person can move anything of the other's.

## What keyboards can and cannot do

| Fact | Source | What I did |
|---|---|---|
| Only two keys at once are guaranteed on a basic keyboard; a third may be ignored | [Deskthority](https://deskthority.net/wiki/Rollover%2C_blocking_and_ghosting), [Wikipedia](https://en.wikipedia.org/wiki/Key_rollover), [Microsoft](https://www.microsoft.com/appliedsciences/content/projects/AntiGhostingExplained.aspx) | Taps instead of holds in manoeuvres |
| Keyboards are usually built to detect Shift alongside other keys | [Wikipedia](https://en.wikipedia.org/wiki/Key_rollover) | Hand-over and righting on Shift |
| Apple keyboards vary: a lost Tab+W+Space could not be reproduced by Apple on a built-in MacBook Pro keyboard, but was on a Magic Keyboard | [Apple forum](https://developer.apple.com/forums/thread/730674) | Must be tried on the real machine |
| The usual advice is WASD plus arrows, and testing on a cheap keyboard | [dev.to](https://dev.to/imagebear/the-hidden-complexity-of-two-player-browser-games-a-practical-guide-to-keyboard-input-4gea) | Arrows work too |
| Chrome 69+ and Edge 79+ can tell which letters are printed; Firefox and Safari cannot | [caniuse](https://caniuse.com/mdn-api_keyboard_getlayoutmap) | Elsewhere: guess from the language, then learn from the keys pressed |
| Holding a letter opened the Mac accent menu in a native game | [Stardew forum](https://forums.stardewvalley.net/threads/when-holding-down-movement-arrow-keys-mac-accents-pop-up-in-the-top-left-corner.55909/latest) | [Chrome's Mac code](https://chromium.googlesource.com/chromium/src.git/+/master/content/app_shim_remote_cocoa/render_widget_host_view_cocoa.mm) suggests it stays closed when no text field has focus; not tried on a Mac |
| With both Shifts down some browsers misreport a release: [older Chromium on the Mac](https://android.googlesource.com/platform/external/chromium_org/third_party/WebKit/+/1e20218/Source/web/mac/WebInputEventFactory.mm) sends a second press, [Windows](https://forum.gdevelop.io/t/holding-down-both-shift-keys-prevents-detection-of-one-being-released/41506) can stay silent | see links | Both cases handled, tested in node only |
| Windows: five Shift presses open Sticky Keys, right Shift held 8 s opens Filter Keys. macOS has the five-press shortcut as an option | [Microsoft](https://support.microsoft.com/help/13810), [Apple](https://support.apple.com/guide/mac-help/mchlae61a6de/mac) | Known risk on Windows |

Pressing Cmd releases every key and does not open Save or Print; closing the tab asks first.

## Fun

- The main is offered and taken: 3.2 s to answer. Within 0.45 s it is "Al volo!" and the hand-over is quicker.
- Bodies crossing within 0.5 s in a tack or gybe give "Insieme!", within 0.15 s "Perfetti!". Otherwise the screen says who was late, and by how much.
- Both must press to right the boat. Crossing in opposite directions bumps heads.
- A report card with marks, one award each, and whose fault the capsizes were. Both Shifts start the rematch with roles swapped.

**Left out:** a harmony bar (clutter; it is two thin lines under "Insieme!"), a split screen (it is one boat), random mishaps and button sequences (they would break the physics), and jib, outhaul and vang as duties (too many fingers; the computer trims them). Colours only mark who is who: the makers of *Lovers in a Dangerous Spacetime* tried colour-locked jobs and [dropped them as confusing](https://gamedeveloper.com/design/co-op-communication-in-i-lovers-in-a-dangerous-spacetime-i-). From [*Overcooked*](https://gamedeveloper.com/design/road-to-the-igf-ghost-town-games-i-overcooked-i-) I took equal responsibility and the need to talk.

**Help you cannot see:** legs and hands react by themselves around the stop you chose (crew ±30 cm, helm ±14 cm, a little sheet). Without it the simulated pair finished 1 race in 12 (see the last table). It is stronger on "principiante" and half on "esperto".

## From other controls or the network

`umani: { timoniere, prodiere }` says which roles are people. Feed `step()` with `{ timoniere: { rud, sheet, peso, … }, prodiere: { sheet, peso } }` and send single presses to `session.duo.azione(role, 'randa' | 'gennaker')`, in order and once each. `Duo` does not care where they come from, and the same inputs give an identical race (checked on two seeds).

## Tests

| Test | Result |
|---|---|
| `test/duo.test.mjs` | 56 of 56 |
| `test/duo_mani.py`: real Chrome with real key and mouse events | 30 of 30 |
| `test/fumo.py` | 14 ok, no errors |

`node test/duo_numeri.mjs` repeats the tables below (key combinations: `node test/duo_matrici.mjs`). Short course, rival "buono", help "normale". Two simulated people see the boat 0.25–0.40 s late and press real key codes. They follow a fixed tactic and never hesitate, so this shows that the controls are enough, not that people will manage.

| 48 races | Finished | Won | Time | Capsizes |
|---|---|---|---|---|
| Brezza | 12/12 | 2 | 380 s | 6 |
| Medio | 11/12 | 5 | 269 s | 13 |
| Fresco | 12/12 | 7 | 210 s | 12 |
| Rafficato | 11/12 | 4 | 252 s | 19 |

158 tacks, 55 gybes, 61% "insieme", 61 hoists, 48 hand-overs. Keys down at once: none 76%, one 19%, two 3.8%, three or more 1.0% of the time. Upwind the pair makes 90–93% of the computer crew's VMG.

| Bad keyboards, 12 races each (medio, fresco) | Tapping | Holding |
|---|---|---|
| Hears everything | 12 finished, 15 capsizes | 11, 15 |
| Wired like the visible rows and columns | 12, 19 | 12, 12 |
| Random wiring | 11, 16 | 11, 13 |
| Never more than two keys | 12, 11 | 11, 33 |

A few capsizes more or less are chance; only the last cell stands out.

| Share of key combinations that lose a key (random wiring / visible rows and columns) | This split | WASD + arrows | WASD + IJKL |
|---|---|---|---|
| Rudder + crew weight | 0 / 0 | 0 / 0 | 0 / 0 |
| Tack, both weights | 3.6% / 0 | 4.0% / 0 | 3.5% / 0 |
| Gybe, both weights | 4.3% / **100%** | 3.5% / 0 | 4.4% / **100%** |
| Main while steering and moving | 0 / 0 | 3.8% / 0 | 3.9% / 0 |

The gybe is the weak spot on keyboards wired like the visible rows: steer it with the arrows, or tap.

| Reflexes, 12 races | Finished | Capsizes |
|---|---|---|
| Normale | 11 | 18 |
| No body reflexes | 11 | 79 |
| No body or hand reflexes | 1 | 160 |
| Principiante / Esperto | 12 / 12 | 9 / 20 |

## Not verified

- A real MacBook keyboard: which keys it loses, Cmd and both Shifts on macOS, the accent menu. **One minute on the card settles the first.** Hold together L O A, then À È D (gybes), L È D, À O A (tacks): a key that stays dark was not heard, and then the arrows are the better rudder.
- Real people. Whether it is fun, whether 15 cm between hands is enough on a laptop, whether the time windows feel right.
- Real gamepads (faked ones work), mouse feel, Safari, Firefox, speed on a real graphics card.
- An Italian keyboard: test Chrome reports a US one, so the Italian letters in the pictures are set by the script.
- The translations into seven languages are mine; no native speaker has read them.

## Weak points

- Simulated people take the main as soon as they see it offered: 48 of 48 "al volo". That says nothing about real pairs.
- 2 of the 48 races were not finished: 7 capsizes and a missed mark in one, 10 capsizes and penalties in the other.
- Not offered on touch screens.
- One reason to keep off J and K was an [Apple thread](https://discussions.apple.com/thread/2561394) about an old MacBook Pro where J, L and Ò failed together while L, Ò and À worked. It now redirects to Apple's support home, so I could not read it again.

## Open questions

1. Should the timoniere start on the right? The last choice is remembered.
2. Is a 3.2 s offer long enough? One number, `OFFERTA` in `js/duo.js`.
