# Le altre barche: 49er, ILCA 7, Optimist

Il 49er e' nel gioco (vedi sotto). ILCA 7 e Optimist per ora sono solo oggetti: modello 3D e scheda con le misure. Le prove dei modelli sono in `test/barche.test.mjs`.

## I file

In `data/barche/<id>/`:

| File | Contiene |
|---|---|
| `<id>.glb` | La barca a pezzi separati, pronta per three.js |
| `<id>.blend` | Gli stessi pezzi per Blender 5, ognuno con l'origine nel perno |
| `<id>.json` | Misure, pesi, posti dell'equipaggio, attacchi di vele, scotte e trapezi, contorni delle vele, scafo a fette, quote della coperta |

| | Persone | Triangoli senza vele | Galleggia con |
|---|---|---|---|
| 49er | 2 | 43.172 | 298 kg |
| ILCA 7 | 1 | 34.328 | 166 kg |
| Optimist | 1 | 29.459 | 93 kg |

## Come sono fatti

- **Coordinate del gioco**: x prua, y alto, z dritta, in metri. L'origine e' in mezzeria, a meta' lunghezza, sul pelo dell'acqua con l'equipaggio a bordo: lo scafo sotto lo zero sposta giusto il peso totale.
- **Parti**: i nomi di sempre (`hull`, `board`, `rudder`, `mast`, `boom`, `pole`, `car`, `handle`, `ring`), solo quelle che servono. Il nodo sta nel suo perno: per muovere una parte basta girarla o spostarla. Attorno a che cosa gira e di quanto scorre e' scritto in `modello.parti`.
- **Tre casi particolari.** Nell'Optimist `pole` e' il picco, l'asta che regge la penna della vela. Nell'ILCA `car` e' il bozzello che scorre sul traveller. Nel 49er `handle` e `ring` sono modellati una volta: i quattro posti sono in `trapezi`.
- **Vele**: `main`, `jib` e `gen` nel .glb sono ferme, di riferimento. Per farle muovere col vento ci sono i contorni, gli angoli, le corde e le stecche in `vele`.
- **Colori**: la coperta ha le sue tre immagini (colore, ruvidita', rilievo), dipinte dall'alto. Il resto ha tinte piene. Nel colore dei vertici i primi tre numeri sono la tinta, il quarto l'ombra degli angoli, come in `data/boat.json`.
- **Quote della coperta**: `quote` e' una griglia vista dall'alto, un byte per punto fra `lo` e `hi`, come in `data/boat.json`.
- Nessun logo, nessun marchio, nessun numero velico vero.

## Da dove vengono le misure

Accanto a ogni misura c'e' scritto `regola di classe`, `fonte pubblica` o `stima`, e in cima alla scheda ci sono gli indirizzi.

| | Regole | Fonti pubbliche | Stime |
|---|---|---|---|
| 49er | 8 | 9 | 13 |
| ILCA 7 | 8 | 9 | 8 |
| Optimist | 9 | 9 | 5 |

Le stime vengono da foto guardate, non copiate. Le piu' importanti:

- **49er**: forma delle sezioni, ali, altezza dei bordi. Il progettista la descrive a parole, i piani non sono pubblici.
- **ILCA 7**: pozzetto e posizione dell'albero lungo la barca.
- **Optimist**: quasi tutto viene dalle regole e dai piani del 1948.
- **Posti dell'equipaggio**: stimati per tutte e tre. Andranno provati con i corpi veri.

La vela dell'ILCA risulta di 8,4 m2 contro i 7,06 dichiarati. Il numero dichiarato e' circa inferitura per base diviso due, senza la curva della balumina; il modello segue le larghezze massime scritte nelle regole.

## Il 49er nel gioco

| File | Contiene |
|---|---|
| `data/49er.json`, `49er_deck.webp`, `49er_deck_m.webp` | Il modello come lo legge il gioco: 1,41 MB, 0,69 compressi. Si scarica la prima volta che si sceglie il 49er. Lo scrive `tools/barche/49er.py` |
| `js/disegni.js` | Una scheda del disegno per barca, `D29` e `D49`: attacchi, quote, bordo su cui si appoggiano i piedi, posti, passi dei velisti, scuffia e risalita, telecamere del replay. `arma(id)` la mette in `BD` (js/hull3d.js), e da li' la legge tutto quello che disegna |
| `js/vele49.js` | Le tre vele: contorni, stecche, pannelli, finestre, sigla. La forma viene dalla fisica come sul 29er (`js/forma.js`) |

La fisica sta in `js/barche/49er.js`: qui ci sono solo le cose che si vedono.

- **Due trapezi.** `js/trapezio.js` vale per tutti e due i velisti: a ognuno il suo `Appeso` (il corpo) e il suo `Cavo` (anello, maniglia, filo).
- **Due stick.** Quello che non serve sta appoggiato sulla sua ala. In virata il timoniere lascia il vecchio attraversando e prende il nuovo quando ci e' seduto accanto: in mezzo la barra e' libera.
- **Ali.** Si sale e si scende con due passi in piu'; il busto passa dietro la sartia; dopo la scuffia il prodiere scavalca l'ala a cavalcioni, dietro la sartia.
- **Il 29er e' rimasto uguale**, cifra per cifra: `node test/disegno29.mjs`. Le correzioni che servivano solo alle ali sono dietro `BD.trap.ala` o `BD.posti.ala`.

Prove: `test/disegno49.test.mjs` (vele, acqua, barche lontane, nastro); `trapezio`, `passaggi` e `movimenti` girano su tutte e due le barche, o su una sola: `node test/trapezio.test.mjs 49er`.

Per disegnarne un'altra servono: la sua scheda in `js/disegni.js`, i file in `data/`, le vele. Chi va da solo o non ha ali prende le regole del 29er.

## Rifarle

Serve Python col modulo `bpy` di Blender 5, piu' numpy, scipy, trimesh, embreex e opencv.

```
python tools/barche/49er.py
python tools/barche/ilca7.py
python tools/barche/optimist.py
```

Meno di un minuto l'una. `BOZZA=1 SENZA=1` davanti al comando le fa in fretta, con ombre e immagini grezze.
