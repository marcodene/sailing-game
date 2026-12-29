# Onde, pesi e boma

Che cosa fa la fisica (`js/physics.js`, `js/wind.js`) e con quali numeri. Le prove sono in `test/onde.test.mjs`.

## Onde
Quattro onde lunghe piu' tre corte, con altezza e periodo dell'Ora a Torbole (misure: Favaretto e altri, Water 2022, 14, 1087). La barca galleggia su sette fette di scafo: ogni fetta spinge in su per quanto e' immersa, frena i sussulti e, correndo, porta. Da qui vengono da sole la discesa sulla faccia dell'onda, i salti e la prua che si infila.

- Un'onda lunga 13 m e alta 80 cm porta la barca a 9 nodi con 8 nodi di vento; senza onda ne farebbe 2.
- Con 14 nodi in poppa senza gennaker, muovendo i pesi col ritmo dell'onda si guadagna il 5% di velocita' lungo il vento rispetto a stare fermi.
- Con 20 nodi e il gennaker la barca supera le onde e salta 5-7 volte al minuto.

## Un altro mare
- Dove l'acqua corre (San Francisco) le onde vanno con lei: contro corrente piu' corte, piu' alte e piu' ripide finche' si rompono, a favore piu' lunghe e piu' basse. La regola e i numeri: `docs/CORRENTE.md`.
- Nell'oceano (Nazaré) l'onda lunga non viene col vento: arriva da 300 gradi veri, due metri e mezzo ogni dodici secondi se non si sceglie altro, e il mare del vento le passa sopra di traverso. I due cursori muovono lei. Davanti a Praia do Norte il fondale sale: l'onda cresce fino a 1,75 volte e si rompe.
- Dappertutto le onde sono una somma sola: la barca, chi nuota, le boe e l'acqua disegnata leggono le stesse (`Waves`, `ONDE_GLSL` in `js/wind.js`). Quanto valgono in un punto lo dice `monta`.

## Pesi avanti e indietro
Ognuno ha il suo posto lungo la barca (`aftH`, `aftC`: -1 a prua, 1 a poppa).

| | A prua | Al centro | A poppa |
|---|---|---|---|
| 4 nodi, bolina | 3,2 kn | 3,1 | 2,5 |
| 10 nodi, bolina | 5,6 | 5,5 | 4,8 |
| 14 nodi, gennaker | 10, ogni tanto infila la prua | 10,5 | 15, in planata |
| 20 nodi, gennaker | infila la prua e scuffia | infila la prua | 18,7, in planata |

La planata non ha un tasto: parte quando la barca e' veloce, piatta, coi pesi indietro e le vele tirano abbastanza.
Quando la prua affonda e non si plana, l'onda di prua sale (`GAL.baffo`) e la tira giu' ancora di piu'.
Con meno di 5 nodi le vele pendono: qualche grado sottovento le mette in forma (+3% di velocita' al vento a 3,5 nodi).

## Boma
Boma, bozzelli e randa pesano 9 kg, piu' l'aria che la vela sposta. Mentre girano spingono lo scafo dall'altra parte; quando la scotta li ferma lo scafo si prende il colpo.

| Strambata | I due passano col boma | In ritardo di 1,2 s | Restano dov'erano |
|---|---|---|---|
| 8-12 nodi | 2-4 gradi | 13-15 gradi | |
| 16-20 nodi | 1-3 gradi | | scuffia |

Con la barca molto sbandata la varea tocca l'acqua: frena e tira la prua sottovento.
