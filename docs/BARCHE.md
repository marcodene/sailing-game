# Le altre barche: 49er, ILCA 7, Optimist

Per ora sono solo oggetti: modello 3D e scheda con le misure. Il gioco non le usa ancora. Le prove sono in `test/barche.test.mjs`.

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

## Rifarle

Serve Python col modulo `bpy` di Blender 5, piu' numpy, scipy, trimesh, embreex e opencv.

```
python tools/barche/49er.py
python tools/barche/ilca7.py
python tools/barche/optimist.py
```

Meno di un minuto l'una. `BOZZA=1 SENZA=1` davanti al comando le fa in fretta, con ombre e immagini grezze.
