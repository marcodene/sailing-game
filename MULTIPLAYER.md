# Multiplayer for "Ventinove sul Garda"

Investigation and working prototype, 24 December 2026, branch `rete`. Prototype in `proto-rete/`.
Every web fact carries its source and date in section 10. "Measured" means measured here, on this machine. "Inferred" is my reasoning.

## Short answer

**Can it stay a browser game? Yes. Can it work with nothing but browsers? Not properly.** The game keeps running in the browser and nobody installs anything. But two browsers cannot find each other by themselves, and they cannot keep a list of open lobbies. Something small on the internet has to do that job.

**Do we need a server?** Not a machine to rent and look after. A small free online service is enough. It keeps the lobbies, hands out the 6-character codes, gives everybody the same clock and start gun, passes boat positions around, and acts as referee when two boats touch.

**Can the current Claude page do it?** Not in the way you asked. The page is not allowed to talk to other sites, and direct browser-to-browser links are switched off there. Claude has its own live channel for pages, but only people you invite by email, each with a Claude account (adults only), can use it. "Public, everyone can join" is impossible there.

**What does it cost?** Nothing at your size. The free plan covers about 20 races a day with 12 boats, about 40 with 6 boats, 130 with 2. Beyond that it is 5 dollars a month.

**What I recommend.** Put the game page and the lobbies together on Cloudflare (Workers with Durable Objects, free plan). You create two free accounts and press "deploy" once. I build the rest. The Claude page stays as your private copy.

**What is already proven.** Two real Chrome pages created and joined a lobby by code and raced each other with the game's own physics, over an emulated line with 40, 100 and 200 ms ping and 2% of packets lost:

| Ping to the server | Where I see your boat, compared with where it really is (95% of the time within) | Data sent per player |
|---|---|---|
| 40 ms | 4 mm | 1 kB/s |
| 100 ms | 9 mm | 1 kB/s |
| 200 ms | 21 mm | 1 kB/s |

The trick is that each browser re-runs the game's physics for the other boats, starting from the last position received. The usual technique (showing the others slightly in the past) is off by 0.7 m at 100 ms when sailing upwind and by 1.3 m across all points of sail, which would make collisions unfair. At 18 knots a boat covers 93 cm in a tenth of a second.

**The real limit is drawing, not the network.** One full 3D boat with its crew is about 124,000 triangles and 1.5 ms of processor time on this machine. Start with 4 to 6 boats. More boats need simplified models for the distant ones.

---

## 1. Inside a Claude page (artifact)

Source of this section: the documentation tools of the claude-artifacts server, runtime contract 0.2.111, read today, and the Help Center.

### What the documentation says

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

### What I infer

- A **friends-only** version could work inside Claude: boat states of 64 bytes at 15 per second fit the budget easily, and the referee would run in the host's browser.
- It cannot give a lobby that "everyone can see and join".
- Many 29er sailors are teenagers. They could not take part at all.
- The delay of `room` is not documented anywhere I looked, and `room` is described only in the tool documentation, not on the public pages. It could change.

### Dead ends

The game page cannot use an outside server through any documented route except a plain link that opens another site. So the Claude page can carry a "play with others" link to the public site, nothing more.

### Not tested

I was told not to publish anything, so `room` was not tried. A test needs one throwaway private page. You could do it alone: the documentation says two tabs of the same person count as two participants.

## 2. No server of our own (browser to browser)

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

## 3. A small service: the options

Case used for the sums: 8-minute race plus 5 minutes in the lobby, 15 states a second per boat, a few hundred races a month. Prices read on 24 December 2026; sources and page dates in section 10.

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

### A risk to know: Cloudflare and Italy

The Italian communications authority fined Cloudflare about 14 million euro in January 2026 over the anti-piracy system. The company then threatened to end free services for users in Italy. A Rome court upheld the fine on 17 July 2026 and Cloudflare announced an appeal. I found no report that the threat was carried out. Separately, by Cloudflare's own account, that anti-piracy system has blocked innocent sites that shared an address with a pirate one.

This is why the lobby code does not depend on Cloudflare. The same file passes the same 16 network tests on a plain Node server. Moving would mean a different address and a new deployment, not a rewrite.

## 4. Where the page lives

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

## 5. How the network play works

### Who decides what

| Thing | Who decides |
|---|---|
| My boat: movement, sails, capsizes | My browser, with the full physics |
| Your boat on my screen | My browser re-runs the physics from your last state, up to this instant |
| Wind and waves | Nobody sends them. Same settings, same seed, same race time give the same wind everywhere |
| Clock, start gun, lobby, roster | The service |
| Did two boats touch, how hard | The service (referee), from both positions at the same physics step |
| Damage and the 360 | The referee's verdict; each browser applies it to its own boat |

This is known as state synchronisation: both sides run the simulation and the messages only correct it. It suits this game because boats are heavy and smooth, and `js/physics.js` has no graphics in it.

### Rates and size

- Physics: 120 steps a second, counted from the gun. Step 0 is the gun, for everyone.
- Sending: 15 states a second. Measured at 100 ms ping: 10 a second is almost as good (8 mm against 7), 5 a second still fine (11 mm).
- One state is **64 bytes**:

| Bytes | Content |
|---|---|
| 2 | type, boat number (the service rewrites it, so nobody can speak for another boat) |
| 4 | physics step |
| 8 | position, 1 mm |
| 4 | heading, heel, 0.006 degrees |
| 8 | speed forward and sideways, turning and rolling speed |
| 4 | boom angle and speed |
| 8 | rudder, three sheets, outhaul, vang, helm and crew position |
| 6 | trapeze, hoist, weight aft, planing, planing reserve, push |
| 9 | gennaker angle, swap, shade, luff curl, airflow memory |
| 9 | commands being held: rudder, sheets, bodies, pump |
| 2 | flags: who holds the main, on the plane, passing the sheet, trapeze phase, gennaker side, capsized, righting |

Per player, measured: 960 bytes a second of boat data up. With internet headers about 1.8 kB/s up, and 2 kB/s down for each other boat. With 12 boats: 10.6 kB/s of data down, 15.7 kB/s with headers. Encryption adds about 22 bytes a message (inferred, my test had none).

Still to add: 4 to 6 bytes for damage (hull, main, jib, gennaker, mast).

### Fair start

Eight quick time checks on entry, then one every 2 seconds. The check with the shortest round trip wins, and corrections are applied gently, at most 10 ms a second, so time never jumps. Measured error: 1.4 ms at worst. On a real line the error is half the difference between the up and down delays, which my emulator did not include. The service announces the instant of the gun, and each browser fires its own. An early start is judged on your own boat and your own clock, so ping gives no advantage.

### Collisions between boats of different players

I tested 100 crossings at each ping, with clock errors of up to 16 ms and a last-second swerve at full rudder:

| Ping | Screens disagree, our method | Screens disagree, usual method | Referee errors |
|---|---|---|---|
| 40 ms | 1 in 100 | 8 in 100 | 0 |
| 100 ms | 1 in 100 | 9 in 100 | 0 |
| 200 ms | 2 in 100 | 13 in 100 | 0 |

The rule that came out of the tests:

1. Both browsers see the touch, on the same physics step or one step apart in all ten runs that ended in a contact. Each one pushes its own boat **and** its copy of the other boat at once. No waiting.
2. The browser that sees it tells the referee: "I touched boat 3 at step 1167".
3. The referee checks the two positions it knows at that step, with each hull enlarged by 35 cm for tolerance, works out the closing speed, and sends one verdict to everybody.
4. Only the verdict causes damage and penalties. If no verdict arrives, it was a bump without consequences.

Two alternatives failed in testing. Waiting for the verdict before pushing the boats left them up to 1.1 m apart on the two screens for a moment (200 ms ping). Letting the referee discover contacts alone missed one, because the boats had already bounced between two states.

**What the collision work must respect** (for whoever is writing it now):

- The function that finds a contact must take two poses and give point, direction and closing speed. No drawing code, no `Math.random`.
- Damage must be a function of a small event: step, point, direction, closing speed, part, seed. Then every browser bends the same hull in the same way, and a late arrival can replay the list.
- The effect on a boat must be one function that can be applied to my boat or to a copy of yours.
- Fault can be decided by the referee from the same data: tack side, windward or leeward, overlap.
- The 360 can be checked from the headings that already travel in the states.

### When things go wrong

| Case | What happens | Status |
|---|---|---|
| Line drops | Others keep computing the boat for 0.75 s, then it stops, and after 3 s it fades. The browser reconnects by itself with a secret token and gets the same seat | Tested: back in 0.55 s, 0.94 s at 100 ms ping |
| Page reloaded mid-race | Same seat, and the boat continues from the last known state | Tested: 0.26 to 0.43 s with the flat test page. The 3D game adds its loading time |
| Away more than a minute | Seat lost, race not finished | Tested in the rules |
| Host leaves | Whoever has been in the lobby longest becomes host; the race goes on, because the host has no special role in it | Tested |
| Arrives late | Watches until the next start, sees everyone at once | Tested |
| Service restarts | Lobbies are restored from storage, players reconnect | Rules tested, real restart not |
| Pause | None in a race. Opening the menu hands the boat to the computer | To build |
| Tab in the background | Chrome slows hidden pages to one timer tick a second, then one a minute. The clock must move to a Web Worker | To build and test on your Mac |
| Different game version | Entry refused with "reload the page" | Tested |

### Cheating

Each browser is trusted with its own boat, so a determined cheat could move it by magic. The referee already notes impossible jumps, checks contacts and rewrites boat numbers. The host can remove people. That is right for friends. Prize racing would need the whole physics on the server.

### Two people on the same boat

It works with the same pieces. The helm's browser owns the boat. The crew sends commands marked with the step at which they take effect, slightly in the future. Measured with a scripted crew:

| Ping between the two | Crew command takes effect after | Position error on the crew's screen (95%) | Heel error (95%) |
|---|---|---|---|
| 40 ms | 67 ms | 1 mm | 0.7 degrees |
| 100 ms | 133 ms | 5 mm | 1.7 degrees |
| 200 ms | 242 ms | 10 mm | 3.1 degrees |

In the game it fits the existing split: `Session` already divides commands between helm and crew (`OWN`, `ai.ctl`). A remote person simply replaces the computer for that half. Voice matters here, and I suggest an ordinary call beside the game.

Order of work: one human per boat first (A), two on one boat second (B).

## 6. The lobby

**Flow.** Name → create (private or public) or join (code, link, or list) → choose boat and role → ready → host starts → 30 s countdown → race → results → same lobby again.

**The code.** Six characters from 28: `23456789BCDFGHJKMNPQRSTVWXYZ`. No 0, 1, I, L, O, U, which get confused, and no vowels, so the codes practically never spell a word. That is 482 million codes. The service checks that a new code is free, so no collisions. Lower case, spaces and dashes are accepted.

**Guessing.** Ten wrong codes a minute per address, then a one-minute stop. With 10 private lobbies open, one person guessing without a break would need about 6 years for an even chance.

**Expiry.** An empty lobby closes after about a minute; an absent player loses the seat after 20 s in the lobby or 60 s in a race.

**Link.** `https://…/#K7MPQ4`. The part after `#` is not sent to the server with the page request.

**Host controls.** Wind (same sliders as today), course length, laps, countdown, number of boats, remove a player, hand over the host role, start. Start is enabled when everyone is ready. All values are forced within limits by the service.

**Refusals, each with its own sentence:** wrong code, full, other version, removed by the host, too many attempts.

**Public lobbies: names and minors.** This is a youth class, so assume children. In public lobbies names come from a fixed list (winds and towns of the Garda), with no free text and no chat, only ready-made calls. Then there is nothing to moderate. Private lobbies allow free names of 16 characters, cleaned of invisible characters and always shown as plain text.

**Personal data.** The name typed, the seat token, and the internet address that any site sees. Nothing is needed after the lobby closes. Players do not see each other's address, unlike with browser-to-browser links. If the site becomes really public it needs a short privacy note. Durable Objects can be told to stay inside the European Union.

**An empty list is the likely problem.** At first there will rarely be anyone in the public list. Offer to fill the race with computer boats, which the host's browser can sail. To build.

## 7. Recommendation

One Cloudflare Worker that serves the page and the lobbies.

### What you do

1. Decide whether you are happy with the game being on a public address. It can stay unadvertised, but anyone with the address can open it.
2. Create a free Cloudflare account at cloudflare.com, with your own password.
3. Create a GitHub account if you have none, make an empty private repository called `ventinove`, and connect GitHub to Claude in the connector settings, with access to that repository. (In this session GitHub is not connected.)
4. When I tell you the code is there: Cloudflare, Workers & Pages, Create application, GitHub, choose `ventinove`, Save and Deploy.
5. Open the address it gives you (`ventinove.your-name.workers.dev`), create a private lobby, send the link to a friend, and tell me the ping shown on screen.

From then on each version I push goes online by itself. No domain and no payment are needed. If you prefer to avoid GitHub, the alternative is Node on your Mac and one command in the Terminal for each new version.

### What I build without you

| Step | Content | Size |
|---|---|---|
| 1 | Move the prototype modules into `js/rete/`, replace the single rival with a list of rivals, run the game on the shared race time | Medium |
| 2 | Lobby screens in the menu, eight languages | Medium |
| 3 | Several 3D boats: simplified distant boats and crews, measured on your Mac | Large, the uncertain one |
| 4 | Contacts and damage through the referee, together with the collision work | Medium |
| 5 | Hidden tab, menu without pause, reload, computer boats in the fleet | Medium |
| 6 | Worker, publishing files, load test with fake players | Small, mostly done |
| 7 | Two people on one boat | Medium |

For scale: the prototype and its tests took me under an hour in this session. I expect each medium step to be similar, and step 3 to take two or three times that, because it needs trials on your screen.

### Notes for whoever joins this to the game

- Wind and waves depend on `b.t`. Today each boat starts from 0 while the race clock starts from −30. In a race with others `b.t` must be the shared race time.
- `main.js` limits a slow frame to 0.1 s, so a stalled page simply loses time. In a race the boat must catch up with the shared step instead (the prototype runs up to 1,200 steps in one frame).
- The rival is a single object in `session.js` (`rb`, `rai`, `rv`, `contact()`) and in `main.js` (`S.rb`, `rival`, `rwake`, `boats()`, `effects`). It has to become a list.
- `physics.js`, `wind.js`, `ai.js` and `session.js` never call `Math.random` or a real clock today, only seeded numbers and the step count. It must stay so.
- `pause()` cannot stop the boat, and `shore()` cannot move it.

### Fallback

- **If Cloudflare is not acceptable or stops serving Italy:** the same lobby code on a Node server, Render in Frankfurt (free but sleepy, 7 dollars to stay awake) or Hetzner. Already passes the same tests.
- **If you do not want any site outside Claude:** a friends-only version in the Claude page through `room`, for up to 50 invited adults with Claude accounts. It needs a live test first, because the delay is unknown.

### Main risks

1. Drawing many boats at full detail. Mitigation: 4 to 6 boats first.
2. The Cloudflare dispute in Italy. Mitigation: portable code, tested on two platforms.
3. Collision code that is not repeatable from one browser to the other. Mitigation: the rules in section 5, given to its author now.
4. A free quota that stops everything until midnight UTC. Far away at your size.
5. Real networks. Everything here ran on one machine.

## 8. Prototype and results

In `proto-rete/`. It draws the race from above, flat, on purpose: it tests the network, not the picture.

| File | Role |
|---|---|
| `stanza.js` | Lobby and code rules, no network inside |
| `messaggi.js` | The 64-byte state |
| `fantasma.js` | The other boat, re-computed here |
| `arbitro.js` | The referee |
| `rete.js` | Connection, clock, reconnection |
| `server-node.mjs` | Local server (page 8150, lobbies 8151) |
| `cloudflare/worker.js` | The same lobbies as Durable Objects |
| `index.html`, `pagina.js` | Test page |
| `prove/` | Tests |

Run it: `cd proto-rete && npm install && node server-node.mjs`, then open `http://127.0.0.1:8150/proto-rete/` in two windows. Arrows steer, W and S trim; add `?auto=1` to let the computer sail.

**How the line was emulated.** A small program (`prove/cavo.py`) delays and drops real network packets between Chrome and the server in an isolated network space, so lost packets are really retransmitted by Linux. "Ping" is the round trip player to server; a state therefore takes one full ping to go from player to player.

**Two real Chrome pages**, 40 s of race and 22 s of crossing for each ping, 2% of packets lost. Where two values are given, they are the two players.

| | Ping 40 ms | Ping 100 ms | Ping 200 ms |
|---|---|---|---|
| Position error, mean | 3 mm | 3 mm | 4 to 8 mm |
| Position error, 95% | 3 to 4 mm | 7 to 9 mm | 14 to 21 mm |
| Position error, worst in the race | 0.11 m | 0.11 m | 0.25 m |
| Heading error, 95% | 0.2 degrees | 0.5 degrees | 1.4 degrees |
| Heel error, 95% | 0.1 degrees | 0.5 degrees | 1.4 degrees |
| Clock error, worst | 0.9 ms | 0.7 ms | 1.4 ms |
| Boat data sent | 959 B/s | 959 B/s | 959 B/s |
| Sent, with internet headers | 1.8 kB/s | 1.8 kB/s | 2.3 kB/s |
| Received for one other boat, with headers | 2.0 to 2.3 kB/s | 1.9 to 2.1 kB/s | 2.0 to 2.1 kB/s |
| Crossing: worst gap between the screens after a hit | 0.12 m | 0.30 m | 0.39 m |
| Crossing: referee's verdict arrives after | 50 to 58 ms | 100 to 208 ms | 200 to 408 ms |

For comparison, the same race at 100 ms drawn "in the past": 0.67 m (95%), and the two screens saw the contact 108 ms apart.

**Statistics over many races** (no browser, computer-sailed, 6 races of 150 s per row, 2% loss, 15 states a second, position error in metres):

| Ping | Method | Mean | 95% | Worst |
|---|---|---|---|---|
| 40 ms | re-computed physics | 0.001 | 0.003 | 0.04 |
| 40 ms | straight-line guess | 0.006 | 0.018 | 0.14 |
| 40 ms | shown in the past | 0.46 | 0.90 | 1.29 |
| 100 ms | re-computed physics | 0.002 | 0.007 | 0.03 |
| 100 ms | straight-line guess | 0.012 | 0.033 | 0.13 |
| 100 ms | shown in the past | 0.65 | 1.27 | 1.82 |
| 200 ms | re-computed physics | 0.005 | 0.016 | 0.13 |
| 200 ms | straight-line guess | 0.023 | 0.065 | 0.24 |
| 200 ms | shown in the past | 0.98 | 1.91 | 2.76 |

With brutal keyboard input (about 60 full-rudder jabs in 150 s, 16 capsizes in the six races) the re-computed physics stayed within 0.005 m at 100 ms and 0.013 m at 200 ms, 95% of the time.

**Fleet.** One real page with 11 simulated players at 100 ms: 60 frames a second, 0.7 ms per frame spent on the other eleven boats.

**Rules and wire.** 35 lobby rules checked; 16 network checks (reconnection, host change, late entry, removal, version, guessing, flooding) pass on Node and on Cloudflare's own runtime, run locally without an account.

## 9. Open points and weak points

**Needs you or an account**

- Real ping from Italy to the service.
- `room` in a Claude page: delay, and whether guests are really admitted on your plan.
- Whether Cloudflare asks for a card.
- How many 3D boats your Mac draws at 60 frames a second.

**Not tested**

- Real internet, Wi-Fi, phones, encryption.
- Lines slower in one direction than in the other: the clock error would grow by half the difference.
- Safari and Firefox. Tiny differences in their mathematics should be absorbed by the corrections.
- Hidden tabs: the test browser never reports itself hidden.
- A real restart of the service during a race.
- Human crews: the two-person test used a script.

**Simplified in the prototype**

- The push after a contact is a stand-in for the real collision model.
- No penalties, no damage, no computer boats, no seat for the crew in the page.
- After a capsize, the swimmers' exact positions on other screens may differ for a moment: only the boat is corrected.
- `Session.shore()` moves a boat back to the middle of the lake. In a race with others that looks like a jump and needs another solution.

## 10. Sources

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
