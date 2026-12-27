# Movimenti catturati

Tre script che trasformano pochi secondi di movimenti veri nei dati che legge il gioco. Si rifanno solo se cambiano i velisti, i tempi della fisica o le clip.

| Script | Scrive | Clip | Letto da |
|---|---|---|---|
| `componi.py` | `js/mosse_dati.js` | 13_04 e 13_05 (sedersi, alzarsi), 139_14 (passi accovacciati) | `js/mosse.js`: virata, strambata, passi |
| `acqua.py` | `js/acqua_dati.js` | 126_10 (stile), 125_01 (rana), 81_14 (scendere da un muretto; al contrario, salirci), 90_18 (cadere all'indietro) | `js/mare.js`: nuoto, risalite, scavalcare il bordo, caduta |
| `cattura.py` | - | legge un file `.bvh` e lo riduce a bacino, torace, sguardo, ginocchia, piedi e mani, in metri del nostro velista | gli altri due |

I file `.bvh` non stanno nel repository. Vengono dall'archivio della [Carnegie Mellon](http://mocap.cs.cmu.edu), nella conversione di B. Hahne: servono solo i sette qui sopra, in una cartella qualsiasi.

```
cd tools/mosse
BVH=/dove/sono/i/bvh python3 componi.py
BVH=/dove/sono/i/bvh python3 acqua.py
```

Serve solo numpy. Dal catturato vengono come si inclinano bacino e busto, il dondolio a ogni passo, la forma del passo, il giro delle braccia. Da `docs/manovre/schede.md` vengono l'ordine dei gesti, i tempi e dove si guarda. Dove sta il corpo lo dice sempre la fisica, e i contatti (piedi, mani, bordo, cime) li mette il gioco.
