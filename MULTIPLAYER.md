# Online play

The "Online" entry of the menu: races, free sailing or challenges between people on different computers, up to 6 boats, private rooms with a code or public ones. Races have 1 to 6 laps, and a room can sail a series of up to 8 races with one standings table.
Two friends can also sail **the same boat**, one at the helm and one as crew, each from his own computer.
"Measured" means measured on the development machine: two or three real Chrome pages, no graphics card, servers running locally. The first version also ran on the real site on 24 December 2026: two pages, about 40 ms round trip, 10 states a second, no errors.

## How it works in one page

- Every page sails its own boat with the full physics, exactly as offline. Ten times a second it sends its state (118 bytes).
- The other boats are re-computed here with the same physics (`js/physics.js`), from the last state received up to this instant. So you see a boat where it is now, not where it was when it sent the message.
- Wind and waves are never sent: same settings, same seed and same race time give the same wind on every page.
- Time is one shared count of physics steps, 120 a second. Step 0 is the gun.
- The service keeps rooms, codes and clock, passes the states on, and is the referee. It knows no physics.

| Thing | Who decides |
|---|---|
| My boat, my sails (also when they rip by themselves), marks, early start | My page |
| Computer boats (0 to 3) | The page of the host; if it leaves the race, the next person's page takes them over |
| Damage and blame in a contact between two boats | The referee, once for everybody |
| Room, settings, start, results | The service; only the host can command it |

**A contact.** Both pages see it and push the two boats at once. Damage and blame are only proposed. The first page to report a contact becomes its reporter; the referee checks the report against the positions it knows, finds who had to keep clear with `precedenza()` of `js/urti.js` on the positions of 1.5 s before, and sends one verdict. Every page applies the same list of damage in the same order, so dents, holes and torn sails are identical everywhere. The service keeps that list: whoever reloads gets it again.

**When something goes wrong**

| Case | What happens |
|---|---|
| Line drops | The page keeps sailing and reconnects by itself with a secret token. The others see the boat stop after 0.75 s without news, and it no longer counts as an obstacle |
| Page reloaded | Same seat, same boat, same damage, same penalties; the lost seconds are re-computed with the computer at the helm (10 s at most) |
| Page hidden or menu open | The race goes on and the computer sails. A Worker keeps the time when the browser stops the page |
| Host gone for 4 s | Someone else becomes host. Seat lost after 60 s in a race, 20 s in the room |
| Service restarted | Room, race and damage come back from storage, the pages reconnect |
| Line down just as the race closes | The results sheet comes up when the line is back: the room remembers the last one until the next start |
| Back when another race is already on | Races: in again, late. Challenges: in the room, until the next one |
| Quota used up or service unreachable | "Online non disponibile adesso". The rest of the game is untouched |
| No `<meta name="rete">` in the page | The entry does not appear and nothing is loaded. This is the copy inside Claude |

## Two people in one boat, on two computers

In the room: **Different boats / Same boat**, then **Helm / Crew**. With three or more people, "Same boat" asks with whom. Choosing the role of the other swaps the two. Two people in one boat take one place; pairs stay together for the next race.

- One page **carries** the boat: the real physics runs there and that is the boat everybody sees. It is the helm's page, because the tiller cannot wait for a round trip.
- The crew's page **mirrors** it. On every state it restarts from there and re-runs the physics up to now with the commands the crew has given meanwhile. So weight, trapeze and sheets answer at once, also on a slow line.
- The crew's commands travel in a 16-byte message, up to 24 a second while something moves and 4 a second otherwise. The service passes them only to the page that carries the boat. One-shot actions (give the mainsheet, pump, passo del gatto, right the boat) are numbered and repeated for one second: they count once, even if the line drops in between.
- What nobody has touched is still trimmed by the computer, as in single player.
- The mainsheet: who has it gives it at once with G; who does not have it asks, and the other sees the call. T and Space of the helm are calls to the crew (trapeze, kite). The crew's arrows and X are calls to the helm.

| Case | What happens |
|---|---|
| Crew opens the menu, hides the page, drops or leaves | The computer does the crew's work within a second; the crew gets it back on return |
| Helm opens the menu or hides the page | The boat passes at once to the crew's page, with the computer at the helm |
| Helm's line drops, or stays open but silent | The same after 2 to 3 seconds |
| Helm comes back, also after reloading | Gets the boat back from where it is |
| Both away | The computer sails it |

**Measured**, whole simulated races with two imitated people who only press the keys of their role (`node test/rete/insieme.mjs`), ping of each page to the service:

| Ping | Position, the two pages, 95% within | Heel, 95% within | Own command on the crew's page | The same command on the helm's page |
|---|---|---|---|---|
| 40 ms | 2 mm | 0.2° | next frame | 50 to 65 ms |
| 120 ms | 7 mm | 0.9° | next frame | 130 to 150 ms |
| 250 ms | 31 mm | 3.9° | next frame | 260 to 280 ms |

The boat on the crew's page does not shake more than on the helm's page. Three real pages on one machine: 3 mm and 0.2°.

## 29er or 49er

The host picks the boat, for races and free sailing; everybody in the room sails that class, computer boats included. It is a setting of the room (`conf.barca`), never part of the states that travel, and it cannot change during a series. Challenges are always sailed in a 29er. The 3D model of the 49er (1.4 MB) downloads in the background as soon as the host picks it, so nobody waits at the start.

On a 49er the helm goes on the wire too: his trapeze and its phase travel in the state and in the crew's commands (`PROTOCOLLO` 15, 118 bytes a state).

## Courses and the team relay

The host picks the course too (`conf.percorso`): windward-leeward, trapezoid, slalom, long distance on Lake Garda, team relay. In a club series it can change from one race to the next. The marks never travel: every page and the service build them from the course, the length, the laps and the boat (`js/tracciati.js`).

- The state is still 118 bytes. The leg has one more name, `lasco` (a reach). On the new courses the byte of the lap carries the number of the leg; the receiver knows which it is from the room.
- **Relay**: teams of two boats, one leg each. Four boats, or six when there are more than four people; computers fill the empty places. The service draws the teams, one person per team first, and writes `sq` (team) and `turno` (first or second leg) next to each boat. Who has a computer as mate sails the second leg.
- The second boat may cross the start only after its mate has finished: its own clock starts from the arrival the service has confirmed. Until the news comes the page uses an estimate; if a boat crossed after the real arrival but before the news, it is not early.
- If a mate leaves or retires the other can go at once, but the team stays behind the complete ones. The race ends when every second boat has finished, computers included, because only then is there a winner. In a series the place of the team counts for both boats.

Tested with `node test/rete/percorsi.mjs` (pages on a simulated line, late and lossy) and with two real pages, `python3 test/rete/pagine_percorsi.py`.

## Free sailing together

The host chooses **Race / Free sailing** in the room. Same wind and waves for everybody; no start, marks, finish, results or penalties, no computer boats.

- It starts at once. Who comes later presses **Set sail** and starts about twenty metres from the others, or steps aboard if his mate is already sailing.
- **Back to the room** takes my boat off the lake; I can go in again. If my mate stays aboard, the computer takes my place.
- Boats still collide and break, as the damage setting says. Each crew can put its own boat back in order; the service then forgets the old damage, so late arrivals see a sound boat.
- It ends when the host presses **End for everyone** or when nobody is left. No time limit while someone is sailing. In the public list it reads "free sailing".
- Inside, it is a race without rules: the room is in the same state (`regata`) with `conf.tipo = 'libera'`.

Tested with `node test/rete/libera.mjs` (41 checks, among them a quarter of an hour with nobody at the keyboard and over an hour of room time) and with three real pages, `python3 test/rete/pagine_libera.py`.

## Challenges together

The host chooses **Challenge** and picks one: the ones for a single player, and the three for two people when every boat has two aboard, from one keyboard or from two computers. The perfect start is not there: online, that is the race itself.

- Everybody starts the same challenge at the same instant, after three seconds of waiting with the boat already trimmed. Each boat has its own **lane** beside the others, 40 to 110 m away, with its own marks. The gusts are the same in every lane and are those of the offline challenge, so medals and personal records count the same. The sea is one, so each lane has its own waves.
- Everybody has the boat of the offline challenge: same strength of mast and sails, damage always on, whatever the host has set.
- No computer boats, no dirty air, no penalties. Whoever wanders into another lane can still collide.
- Top right, how far everybody is: marks, gybes, knots, metres or points, once a second.
- At the end everybody reads the same table, best result first. When the last one has finished the host can start it again for all with one key, unless it is a challenge for two and some boat has lost its second person.
- The result comes from the page that carries the boat; on two computers the other page waits for it, so both people read the same number and the same synchrony marks.
- Reloading the page ends that attempt: marks and gybes already done were in the page. A line that drops does not: the page goes on by itself and reports when it is back.
- A boat carried by the computer for more than five seconds (menu open, page hidden, mate gone) has no result.
- **Races** works here too: a series of challenges with one table. Between one and the next the host can change the challenge.
- In a series, if nobody manages it the race does not count and is sailed again. Points: no result DNF, left RET.
- Changing or adding a challenge in `js/sfide.js` needs a new `PROTOCOLLO`: a page still open from before would sail a different one.
- Inside, it is again the state `regata`, with `conf.tipo = 'sfida'` and `conf.sfida` its name. The service does not know the challenges: it sorts by a key the page sends, lower is better. A challenge closes by itself after four minutes at most.

Tested with `node test/rete/sfide.mjs` (three boats, line drops, reloads, a mate who vanishes, a series; with nobody at the keys the online boat is within 3 cm of the offline one after twelve seconds) and with three real pages, `python3 test/rete/pagine_sfida.py`.

## Race of the day

Menu: **Race**, then **Race of the day**. No room and no code: everybody sails it alone, as many times as he likes, from midnight to midnight in Rome.

- Wind, gusts, waves and course come from the date (`js/giorni.js`): same date, same race on every page. Seven kinds of day, all seven every week in a different order. About five minutes a race; twelve at most.
- Same boat, same mate and same damage for everybody. Role, who holds the mainsheet, help level and which controls the computer handles are free. Three rankings: helm, crew, two on one keyboard.
- One line a person, his best. The menu shows the first five and yours.
- The **ghost** is the first of the ranking, or your own best when there is no service. It does not touch the water, cast shadows or make dirty air, and it fades out within a few metres of your boat. Under the clock, how many seconds it is ahead or behind, counted along the course.

**A time cannot be made up.** The page sends the commands, not the time: which key was down at which physics step (9 to 36 kB). The service sails the whole race again with the same physics (`rifai` in `js/giorno.js`), and the time in the ranking is the one it finds. The ghost comes from there too. A changed page can only send other commands, and they are sailed with the real rules. What this does not stop is a program that sails well.

| Case | What happens |
|---|---|
| Nobody touched the controls (fewer than ten commands after the start) | Not in the ranking: the computer sailed |
| Started before midnight | Twenty minutes to arrive in that day's ranking |
| The page is older than the service and the race comes out different | "The game has changed: reload the page" |
| Service unreachable, quota used up | The time stays on the sheet, with a key to send it again |
| No `<meta name="rete">` in the page (the copy inside Claude) | Same race, no ranking; your own best and your own ghost, kept in the browser |
| More than fifteen arrivals in ten minutes from one address | Wait |

**What is kept, and for how long.** Name, time and the ghost of the first, for eight days, then everything is deleted. Whoever opens the menu can read names and times. A page is recognised by a random number in its browser; the service keeps only a hash of it and never sends it out. Internet addresses are used to count arrivals, in memory, and are not stored.

**Inside.** One Durable Object a day keeps rankings and ghosts (`Giornata` in `server/giornata.js`, the same code for Cloudflare and Node). Six more do the sailing, so the ranking answers while a race is being checked. Without Cloudflare: `GIORNI=folder npm run locale`; the folder keeps the rankings.

**Measured on the real service** (28 December 2026, preview of the branch): a race of 290 to 311 s is sailed again in 5 to 7 s, four at the same time in 5 to 10 s, and the time is the same to the millisecond. A ghost is 210 to 255 kB. Cost of one arrival on the free plan: 4 requests and about 1 GB-second of the 13,000 a day.

Tested with `node test/giorno.test.mjs` (conditions, time, package, ranking), `node test/rete/giorno.mjs [address]` (against a real service) and `python3 test/rete/pagine_giorno.py` (real pages).

## Club series: several races, one table

The host picks **Races**, 1 to 8. One race is as before. From two up the room keeps the standings, by crew, until the last race; then a small podium and **Copy the results**, a clean text to paste in a message.

**Scoring** (`js/punti.js`, no network inside, the career can use it too): the Low Point System of the Racing Rules of Sailing 2025-2028, Appendix A.

| Rule | Here |
|---|---|
| A4, A7 | 1, 2, 3...; boats finishing together share the points. Finishing times are to 0.01 s |
| A5.2, A10 | No finish: one point more than the crews entered. DNC never seen, DNS never started, OCS over early and never back, RET retired, DNF still at sea when the race closes |
| A2.1 | Worst score out from four races up, one only: the default of the Italian federation and of the 29er class. Of two equal worst scores, the earlier |
| A8.1, A8.2 | Ties: best scores without the discard, then last race, discard included. Still equal: same place |
| 35, 90.3 (a) | A race counts if one boat finishes. If nobody does, it is sailed again |

- **A crew is a boat.** Two people in one boat, on two computers or on one keyboard, are one crew for the whole series and may swap roles. One person with the computer is a crew. Computer boats sail every race with the same name. Everybody keeps the same colours.
- **Between races** the host can change wind, course and laps. The number of races can only go down; **End the series** closes it at once. Every race has a new wind seed.
- **Computer boats never make people wait.** When the last crew has finished, those still at sea take the place they hold then, as 29er race officers may do with tail-enders. If the race is cut (time limit, or stopped by the host), everyone at sea is DNF.

| Case | What happens |
|---|---|
| Line drops, page reloaded, tab closed | Same seat, crew and points. If the seat in the room is lost (20 s, 60 s in a race) the boat is still kept for ten minutes |
| Back from another computer | In a private room the same name is enough, if the first one is gone |
| Dropped just before the start | The boat is on the line anyway: a minute to come back |
| Late arrival | Joins from the next race; the ones already sailed count as DNC. Or steps aboard with someone who is alone |
| Leaves for good | Stays in the table, DNC from then on |
| The host drops | Someone else commands until he is back. If he leaves on purpose, for good |
| Nobody left, long break | The room waits three hours |
| Service restarted, even in mid-race | Same race, same table |
| A line hangs and lets go when the next race has begun | The old news is thrown away: every message carries the start it belongs to, and a position more than 3 s ahead of the clock is from another race |

At most 12 crews in one series, counting those who left. The page works out the table by itself: the service sends only crews and finishing orders, and only when they change. Tokens never leave the service.

Tested: `node test/torneo.test.mjs` recomputes five published results sheets (80 boats) cell by cell, plays a scripted five-race series with everything that can go wrong, 400 random series with checks after every move (12,000 were run once: 1.9 million moves, 20,765 restarts, no fault) and one whole series with the real boats over slow lines. `python3 test/rete/pagine_torneo.py` plays two races in four real pages: a pair on two computers, a phone that reloads in mid-race, a late arrival, the service killed and restarted during the last race.

## Files

| File | Role |
|---|---|
| `js/rete/messaggi.js` | What travels: the 113-byte state (with who is on the trapeze wire or in the water), the 16-byte "hand" of a crew on another computer, cleaning of incoming damage lists |
| `js/rete/insieme.js` | Two people in one boat from two computers |
| `js/rete/stanza.js` | Rules of rooms, codes and public list. No network, clock or disk inside |
| `js/rete/torneo.js` | A series: crews, races sailed, who comes back, when it ends |
| `js/punti.js` | Low-point scoring. No network, no page |
| `js/tabellone.js`, `tabellone.css` | The standings sheet, the podium, the text to copy. No network |
| `js/rete/arbitro.js` | The referee |
| `js/rete/filo.js` | Connection, shared clock, reconnection |
| `js/rete/fantasma.js` | A boat of someone else, re-computed here |
| `js/rete/gara.js` | The race: `FlottaRete` replaces `Flotta` of `js/flotta.js`. Lanes and results of a challenge |
| `js/rete/schermi.js`, `rete.css` | Screens, names over the boats, order, connection sign |
| `js/lontane.js` | Simplified drawing of other boats, also offline |
| `server/worker.js`, `wrangler.jsonc` | Cloudflare: one Durable Object per room, one for the list |
| `server/node.mjs` | The same on one computer |
| `server/costruisci.mjs` | `npm run build`: copies a fixed list of files to `dist/` and adds the tag |

## Run, test, publish

- Play at home: `npm install`, then `npm run locale` and open http://127.0.0.1:8080. With `HOST=0.0.0.0` other computers in the house can join; with `MEMORIA=rooms.json` rooms survive a restart.
- Rules, wire, whole races, collisions and two people in one boat: `npm run prove-rete`. Against another server: `node test/rete/server.mjs http://127.0.0.1:8080`.
- Whole races without a browser: `node test/rete/gara.mjs 6 100`, forced collisions: `node test/rete/urti.mjs 16`. Series: `node test/torneo.test.mjs`, in real pages `python3 test/rete/pagine_torneo.py` (it starts its own service).
- Real pages: `PORTA=8151 npm run locale`, then `python3 test/rete/pagine.py`. Two people in one boat, with pictures: `PORTA=8131 npm run locale`, then `python3 test/rete/pagine_insieme.py`. Through a slow line that loses packets: `test/rete/lontano.sh 100 2`.
- Cloudflare's own runtime on this machine: `npm run prova-cloudflare`.
- Publish: Cloudflare, Workers & Pages, import the repository `sailing-game`, build command `npm run build`, deploy command `npx wrangler deploy`. The Worker must be called `sailing-game`, as in `wrangler.jsonc`. Every other branch gets a preview at an address of its own, open to anyone who has it (deploy command for the other branches: `npx wrangler preview`). Its rooms are its own too: the `previews` block in `wrangler.jsonc` repeats the two Durable Objects, and nothing done there reaches the real rooms.
- Address: https://flatisfast.marcodenegri.com, a custom domain of the Worker, attached in Cloudflare (the Worker's settings, Domains & Routes) and not written in `wrangler.jsonc`. The first address, on `workers.dev`, stays on: whoever opens it is taken to the new one with the settings, records and career the browser had saved there (`js/trasloco.js`); if the new one does not answer, the game starts at the old one as before. Rooms and rankings are the same from both. For a copy of your own, `CASA=https://your.address/ npm run build` writes your address in the page (shared links, canonical).

## Measured

**Where I see your boat, compared with where it really is at the same step**

| Line | Middle value | 95% within | Worst |
|---|---|---|---|
| Two real pages, same machine | 0 mm | 1 mm | 0.00 m |
| Three real pages and a computer boat | 0 mm | 1 mm | 0.04 m |
| Two real pages, 108 ms ping, 2% of packets lost | 1 mm | 4 mm | 0.02 m |

**Collisions.** The verdict arrives 70 to 100 ms after the contact on a fast line and about 190 ms after at 108 ms ping. In the forced crossings (port against starboard, simulated at 40, 100 and 200 ms) every contact got one verdict, the same damage on both pages, and the blame went to the port-tack boat every time.

**Recovery.** Cut line: back in 0.3 s, 0.7 s at 108 ms ping. Reload: same place and same damage, in the time the game takes to load. Service killed in mid-race and started again: four pages back in 4.7 s, half of it the service being off. The same on Cloudflare's own runtime, killed with no warning: same race, same table. A finish crossed while the line is down is told on return, with its own time.

**Cost of one 8-minute race on the free plan** (30 s of countdown included). Measured for 40 s with simulated keyboard players and scaled up:

| People | Messages received | Requests, of 100,000 a day | Races a day |
|---|---|---|---|
| 2 | 11,054 | 556 | 179 |
| 4 | 21,777 | 1,094 | 91 |
| 6 | 33,629 | 1,688 | 59 |

Time counted is about 65 GB-seconds a race, of 13,000 a day. Computer boats add no requests: they travel in the message of the page that sails them. A quiet room sleeps. Looking at the list of open rooms costs 6 requests a minute.

**Cost of a series** is the cost of its races. Same race before and after series existed: 8,230 messages in, 24,712 out, 0.3 kB more out of 3.8 MB. In a five-race series the table is 24 messages of about 290 bytes: 7 kB out of 19.8 MB. It never adds an incoming message. The room is written to storage about 19 times a race (14 before), 3 kB at most. Between races it sleeps.

| People | Requests, five races of 8 minutes | Series a day on the free plan |
|---|---|---|
| 2 | 2,780 | 35 |
| 4 | 5,470 | 18 |
| 6 | 8,440 | 11 |

Computed from the table above, times five. Time counted: 325 GB-seconds a series, of 13,000 a day.

**Drawing one more boat**

| | Processor time a frame | Triangles | Draw calls |
|---|---|---|---|
| Before, at any distance and even out of view | 1.05 ms | 120,620 | 67 |
| Now, up to about 26 m | the same | 120,620 | 67 |
| Now, 26 to 60 m | 0.31 ms | 18,438 | 45 |
| Now, beyond 60 m | 0.15 ms | 7,330 | 21 |
| Now, out of view | 0 | 0 | 0 |

A picture with five other boats at 14, 28, 45, 70 and 120 m, all passes together: the extra triangles went from 2.16 to 0.48 million.

## Weak points

- Never tried: two people far apart, bad Wi-Fi, phones in a race, Safari, Firefox. On a line slower in one direction the clock error grows by half the difference.
- Hidden pages were tested by telling the page that it is hidden: the test browser never says so by itself.
- Each page is trusted with its own boat. The referee checks contacts and distances, but a determined cheat could still move his boat. Right for friends, not for prizes.
- If a page freezes, the others see its boat stop and then jump to where it is.
- People who enter during a race wait in the room; they cannot watch it.
- On the Node server rooms live in memory: a restart closes them, unless `MEMORIA` names a file.
- A series asks for trust: in a private room whoever types the name of an absent crew gets his boat. No protests, no redress, no race officer: a finish cannot be corrected by hand.
- Two people in one boat: above 250 ms ping the crew sees the heel corrected by a few degrees when the helm steers hard. If the helm's line drops, the boat sails without news for 2 to 3 seconds before the crew's page takes it.

# Research of 24 December 2026

Why Cloudflare, and what else was considered, written before building. Every web fact carries its source and date in the last section.

### R1. Inside a Claude page (artifact)

Source of this section: the documentation tools of the claude-artifacts server, runtime contract 0.2.111, read today, and the Help Center.

#### What the documentation says

| Question | Documented |
|---|---|
| Reach our own server | No. The page guide states: "fetch, XMLHttpRequest and WebSocket to other hosts are blocked." |
| Direct browser-to-browser (WebRTC) | Listed among the things the viewer's frame refuses. Web Workers do work. |
| Live channel between viewers | Yes, a capability called `room`. Push, not polling. Each open page publishes one small object (4 KiB at most) that everyone else receives, merged and sent about 30 times a second. Short messages and that object share a budget of about 40 sends a second. Nothing is stored and messages may be lost. |
| Separate groups | Up to 16 named rooms per page. Names are not secret. Good enough for lobbies with a code. |
| Who can connect | Signed-in people only: members of the organisation that owns the page and, where the platform admits them, guests invited by email. Visitors with only the public link, or signed out, never connect. |
| Who may send | Anyone in the room may publish their own object. Named messages are for editors, or for contributors if the page opens them, and contributors exist only in Team and Enterprise. So guests would use the object only. |
| Shared database (`db`) | Exists: 256 KiB per document, 25,000 documents, 100 MB, live updates with a slow 30 s fallback. Outsiders with the link can read when signed in but never write. On a personal plan only you and invited editors write. |
| Invitations | Pro, Max and Ultra owners can invite up to 50 outside people per page. A free Claude account is enough for the guest. |
| Age | Claude accounts are for people over 18 (Help Center, 20 Nov 2026). |
| Public page | Opens without an account, but `room` is absent and `db` is read-only at best. |

#### What I infer

- A **friends-only** version could work inside Claude: boat states of 64 bytes at 15 per second fit the budget easily, and the referee would run in the host's browser.
- It cannot give a lobby that "everyone can see and join".
- Many 29er sailors are teenagers. They could not take part at all.
- The delay of `room` is not documented anywhere I looked, and `room` is described only in the tool documentation, not on the public pages. It could change.

#### Dead ends

The game page cannot use an outside server through any documented route except a plain link that opens another site. So the Claude page can carry a "play with others" link to the public site, nothing more.

#### Not tested

I was told not to publish anything, so `room` was not tried. A test needs one throwaway private page. You could do it alone: the documentation says two tabs of the same person count as two participants.

### R2. No server of our own (browser to browser)

WebRTC sends data straight from one browser to the other. It still needs three outside helpers:

| Helper | What it does | Free choices | Weak point |
|---|---|---|---|
| Signalling | Introduces the two browsers | PeerJS shared cloud (library last updated Jun 2025); Trystero over public relays (0.27.0, Nov 2026) | Nobody guarantees the shared services. PeerJS itself advises your own server for heavy use. |
| STUN | Tells a browser its public address | Cloudflare, Google | None in practice |
| TURN | Relays the data when a direct link is impossible | Metered, 20 GB a month; Cloudflare, 1,000 GB a month | Needs an account |

**How often the direct link fails.** No recent public figure exists for home and mobile networks together. What there is: Twilio puts direct success near 85% (undated); callstats counted 22% of calls needing a relay (2015 and early 2016); an academic campaign with 4.4 million attempts measured 70% success for a similar technique (Oct 2025); BlogGeek gives a range of 0 to 50% depending on the audience (Oct 2026). School and phone networks are the bad end.

My inference: with a 15% failure rate per link, a race of four where everyone talks to everyone works without a relay about 4 times out of 10 (0.85 to the sixth power, assuming independent failures).

**Public list without a server.** Possible with Trystero: hosts announce themselves in a known public room. Anybody can write there, so it can be filled with rubbish and nobody can clean it.

**Other costs.** Players see each other's internet address, which is unpleasant with strangers. There is no neutral referee. If the host leaves mid-race, everything must be renegotiated.

**Is it worth it for speed?** No. My tests show that lost packets on an ordinary connection cost only millimetres here, because each browser keeps computing the other boats during the gap.

### R3. A small service: the options

Case used for the sums: 8-minute race plus 5 minutes in the lobby, 15 states a second per boat, a few hundred races a month. Prices read on 24 December 2026; sources and page dates in R5.

| Service | What it gives | Free tier, for this case | Paid | Near Italy | Our code | Verdict |
|---|---|---|---|---|---|---|
| **Cloudflare Workers + Durable Objects** | One small program per lobby, WebSocket, storage, and hosting of the page | 100,000 requests a day, 20 incoming messages count as one, outgoing messages free: 21 races a day with 12 boats, 43 with 6, 131 with 2 | 5 dollars a month, enough for hundreds of races | Western Europe on request. Objects asked for from Frankfurt landed in Zurich, Amsterdam, Paris or Frankfurt (tracker, Jan 2026) | 34 dense lines around the shared lobby code, written and tested locally | **Recommended** |
| PartyKit / PartyServer | A friendlier layer over the same Durable Objects (0.5.10, Aug 2026) | Same as above | Same | Same | Slightly less | Not needed: the layer saves little |
| Node server on Render | Our program on a shared machine | Yes, but it sleeps after 15 minutes without traffic and takes about a minute to wake | 7 dollars a month | Frankfurt | 22 dense lines, written and tested | **Fallback** |
| Node server on Hetzner | A small virtual machine | None | 5.49 euro a month plus VAT (since 15 Jun 2026) | Nuremberg, Falkenstein | Same, plus updates and security to look after | Fallback for someone who likes servers |
| Node server on Fly.io | Same idea | None for new accounts, only a short trial | From about 2 to 3 dollars a month (inferred for Frankfurt) | Frankfurt; Paris and Amsterdam close in early 2027 | Same | Possible |
| Colyseus | Complete game-server framework (0.18.12, Nov 2026) | The software is free, its cloud is not | From 15 dollars a month per location | Not confirmed | A lot to learn, replaces what I already wrote | Too much |
| Supabase Realtime | Message channels | 2 million messages a month, and each delivery counts: about 8 races of 6 boats. Also limited to 100 messages a second; 6 boats make 540 | 25 dollars a month | Frankfurt, Zurich, Paris | Little, but no referee | Wrong tool |
| Firebase Realtime Database | Shared live data | 100 people at once, 10 GB a month: roughly 250 races of 6 boats (inferred, at 180 bytes a message) | Pay per GB | Belgium | Security rules, no referee | Possible, second choice without own code |
| Ably | Message channels | 6 million messages a month, 50 a second per channel: too few for 6 boats at 10 a second | From 29 dollars a month | Not checked | Little, no referee | Tight |
| Pusher | Message channels | 200,000 messages a day, 10 a second per player | 49 dollars a month | Not checked | Needs a server for private channels (inferred) | No |
| Playroom Kit | Ready-made lobby screens and shared state for browser games | Price not found on its documentation | Not found | Not checked | Little | Not judged: price unknown, and our own lobby already works |

The free quota resets at midnight UTC. If a day goes over it, new operations fail until then.

One room in use for a whole day costs about 11,000 of the 13,000 free "GB-seconds", so the second free limit allows around 28 hours of open lobbies a day in total.

**Accounts.** Cloudflare and GitHub accounts must belong to you. I did not find a statement on whether Cloudflare asks for a payment card at sign-up. If it does, stop and tell me: the Render fallback has the same question.

#### A risk to know: Cloudflare and Italy

The Italian communications authority fined Cloudflare about 14 million euro in January 2026 over the anti-piracy system. The company then threatened to end free services for users in Italy. A Rome court upheld the fine on 17 July 2026 and Cloudflare announced an appeal. I found no report that the threat was carried out. Separately, by Cloudflare's own account, that anti-piracy system has blocked innocent sites that shared an address with a pirate one.

This is why the lobby code does not depend on Cloudflare. The same rules pass the same tests on a plain Node server. Moving would mean a different address and a new deployment, not a rewrite.

### R4. Where the page lives

Game size measured: 42 files, 4.5 MB, about 2 MB after compression. Every host below can carry it.

| Host | Free limits | Lobbies on the same address | Note |
|---|---|---|---|
| **Cloudflare Workers** | 20,000 files, 25 MiB each; downloads of page files are free and not counted | **Yes** | One address, one deploy, no cross-site permissions |
| Cloudflare Pages | 20,000 files, 25 MiB each, 500 builds a month | With extra setup | No advantage here |
| GitHub Pages | 1 GB, 100 GB a month, and only public repositories on the free plan | No | The repository itself must be public |
| Netlify | 300 credits a month: 20 per GB, 15 per deploy, hard stop | No | About 7 GB a month after a few deploys |
| itch.io | 1,000 files, 500 MB | No | Good shop window later. Runs in a frame, so the lobby server must accept that origin |

**What changes in the project.**

- Nothing in the 3D or physics code: all paths are already relative.
- A `wrangler.jsonc` file, the Worker file, and a list of files to publish (no tests, no tools).
- The Claude page keeps working as today, and can gain a link to the public site.
- Before going public, check what we are allowed to show: licence and credits of the satellite and terrain data that the mountain work is adding, and the boat's name and numbers.

### R5. Sources

All requested on 24 December 2026. "Page date" is the date shown by the page itself, when there is one. For some pages the reading tool returned a stored copy that was older: GitHub Pages and Fly.io prices from 27 October, Trystero from 4 December, Netlify from 10 December, Twilio from 12 December. The others were at most a day or two old, or gave no copy date.

| Subject | Source | Page date |
|---|---|---|
| Artifact capabilities, page rules | Tools `describe_capabilities` (room, db, user) and `guide` (pages) of the claude-artifacts server | contract 0.2.111 |
| Artifact constraints, public links | https://code.claude.com/docs/en/artifacts | none |
| Sharing, invitations, limits | https://support.claude.com/en/articles/9547008-share-artifacts | "yesterday" |
| Minimum age for Claude | https://support.claude.com/en/articles/15171100 | 20 Nov 2026 |
| Durable Objects prices | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 23 Dec 2026 |
| Durable Objects limits | https://developers.cloudflare.com/durable-objects/platform/limits/ | 22 Dec 2026 |
| Durable Objects and WebSocket | https://developers.cloudflare.com/durable-objects/best-practices/websockets/ | 22 Dec 2026 |
| Where objects are created, EU option | https://developers.cloudflare.com/durable-objects/reference/data-location/ | 26 Jun 2026 |
| Observed locations from Frankfurt | https://wdol-9kf.pages.dev/colo/FRA | data of 20 Jan 2026 |
| Workers prices | https://developers.cloudflare.com/workers/platform/pricing/ | 21 Dec 2026 |
| Workers limits | https://developers.cloudflare.com/workers/platform/limits/ | 22 Dec 2026 |
| Page files on Workers | https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ | 12 Nov 2026 |
| Deploy from GitHub | https://developers.cloudflare.com/workers/ci-cd/builds/ | 28 Oct 2026 |
| Free address | https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ | 6 Nov 2026 |
| Pages limits | https://developers.cloudflare.com/pages/platform/limits/ | 28 Nov 2026 |
| Fine and threat | https://technewsday.com/cloudflare-threatens-to-pull-out-of-italy-after-e14m-piracy-shield-fine/ | 13 Jan 2026 |
| Court decision | https://www.key4biz.it/pirateria-tar-conferma-la-multa-di-14-milioni-a-cloudflare/581236/ | 17 Jul 2026 |
| Innocent sites blocked (Cloudflare's own account) | https://blog.cloudflare.com/standing-up-for-the-open-internet/ | 16 Mar 2026 |
| PartyServer | https://cdn.jsdelivr.net/npm/partyserver@0.5.6/README.md and the npm registry | Aug 2026 |
| Colyseus | https://colyseus.io/pricing/ and the npm registry | 2026 |
| Supabase limits | https://supabase.com/docs/guides/realtime/limits | 16 Dec 2026 |
| Supabase message counting | https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages | 18 Nov 2026 |
| Supabase plans, regions | https://supabase.com/pricing , https://supabase.com/docs/guides/platform/regions | none |
| Firebase | https://firebase.google.com/pricing , https://firebase.google.com/docs/database/locations | none, 18 Dec 2026 |
| Ably | https://ably.com/pricing , https://ably.com/docs/platform/pricing/limits | none |
| Pusher | https://pusher.com/channels/pricing/ , https://pusher.com/docs/channels/using_channels/events/ | none |
| Render | https://render.com/docs/free , https://render.com/pricing , https://render.com/docs/regions | none |
| Fly.io | https://docs.fly.io/about/pricing (copy of 27 Oct 2026), https://fly.io/changelog/2027-region-consolidation/ | none |
| Hetzner | https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/ | prices from 15 Jun 2026 |
| Playroom Kit | https://playroom-docs.vercel.app/api-reference/js/insertCoin | none |
| PeerJS | https://peerjs.com/client/faq , https://peerjs.com/server/cloud | none |
| Trystero | https://github.com/dmotz/trystero and the npm registry | 11 Nov 2026 |
| Direct connection rates | https://www.twilio.com/en-us/stun-turn ; https://webrtchacks.com/usage-stats/ (8 Apr 2016) ; https://arxiv.org/abs/2510.27500 (31 Oct 2025) ; https://bloggeek.me/webrtcglossary/turn/ (Oct 2026) | as shown |
| TURN | https://developers.cloudflare.com/realtime/sfu/pricing/ (22 Sep 2026), https://www.metered.ca/tools/openrelay/ | as shown |
| GitHub Pages | https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits | none |
| Netlify | https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/ | 8 Dec 2026 |
| itch.io | https://itch.io/docs/creators/html5 | none |
| State synchronisation | https://gafferongames.com/post/state_synchronization/ | 5 Jan 2015 |
| Hidden pages in Chrome | https://developer.chrome.com/blog/timer-throttling-in-chrome-88 | 18 Jan 2021 |

### Sources for the scoring

Read on 27 December 2026.

| Subject | Source |
|---|---|
| Racing Rules of Sailing 2025-2028, Appendix A, rules 35 and 90.3 | https://static.cal-sailing.org/files/2025-2028-RRS-with-Changes-and-Corrections.pdf (a club's copy) |
| What changed in scoring in 2025 | https://ussailing.org/wp-content/uploads/2025/01/Changes-to-RRS-2025-2028-that-affect-Race-Admin.pdf |
| Discards, Italian federation: none up to three races, one from four | https://federvela.it/wp-content/uploads/2026/02/Norme-per-lattivita-sportiva-Nazionale.pdf , B.5.2 |
| Discards and tail-enders, 29er class: one discard once four races are completed; boats still racing may be given the place they hold | https://www.29er.org/assets/29erMedia/29er RACE MANAGEMENT GUIDELINES 2024-2.pdf |
| A 29er regatta at Riva: one discard after the fourth race, a second after the eighth | https://www.fragliavelariva.it/wp-content/uploads/2023/01/BDR-9er-2023-04122022.pdf |
| Published results recomputed by the tests (numbers only, no names) | 29er Triple Crown 2018: https://www.sailwave.com/results/Lough_Ree_29er_Triple_Crown_Event_2018.htm ; ILCA Grand Prix: https://www.sailwave.com/results/DRSC%20ILCA%20Lakeland%20and%20Border%20Grand%20Prix.htm ; Poole Week 2025, two fleets: https://www.sailwave.com/results/Parkstone/pooleweek2025OrangeDivision.html ; RS200, 29 March 2025: https://hisc.co.uk/media/18433/rs200-29th-march.html |
