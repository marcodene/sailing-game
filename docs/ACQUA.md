# La barca in acqua

Baffo di prua, spruzzi, scia e schiuma non sono disegni che partono a una certa velocita': vengono da dove lo scafo tocca le onde, momento per momento. Solo grafica: legge la barca e le onde, non cambia la fisica. Le prove sono in `test/contatto.test.mjs`.

## Dal contatto al resto

1. **Il contatto** (`js/scafo.js`). Lo scafo disegnato e' tagliato in 32 fette. Per ognuna, da una parte e dall'altra: fin dove arriva l'acqua, quanta fetta e' immersa, quanto in fretta la parte immersa cresce o cala. Conta tutto quello che muove la barca rispetto all'acqua: corsa, sbandamento, beccheggio, sussulti, onde.
2. **La superficie** (`js/water.js`). Attorno alla barca c'e' un quadrato di 48 metri in cui l'acqua si muove davvero, con onde d'acqua profonda. Lo scafo la schiaccia quanto e' affondato e la spinge di lato quanto ne sposta. Da qui, senza altre regole: baffo, incavo lungo i fianchi, solco dietro lo specchio, onda di poppa, ventaglio della scia.
3. **La lama** (`js/lame.js`). Dove il bordo dell'acqua corre in fuori sullo scafo, l'acqua parte al doppio di quella velocita', lungo la pelle dello scafo. E' un velo continuo lungo mezzo secondo, poi si buca. Se il getto e' lento e' trasparente; sopra i 4 metri al secondo comincia a sbriciolarsi e in planata e' bianco gia' alla radice.
4. **Le gocce** (`js/fx.js`). Partono dal velo, con la sua velocita'. In planata sono circa il doppio, a parita' d'acqua: un getto veloce si rompe piu' fine. Peso e aria fanno il resto. Dove ricadono lasciano schiuma. Quelle che arrivano in faccia, in prima persona, sono le stesse.
5. **La schiuma.** Nasce dove il velo si stacca, dove il solco si richiude dietro lo specchio e dove cadono le gocce. Sul lago sparisce presto: ne resta un terzo dopo due secondi e mezzo.

Nel quadrato di 48 metri entrano due scafi: il mio e il piu' vicino, entro 26 metri. Le altre barche lanciano velo e gocce finche' sono vicine (30 e 45 metri) e lasciano la schiuma su una carta di 170 metri di lago vista dall'alto.

## Che cosa cambia con che cosa

| | Si vede |
|---|---|
| Piano, acqua piatta | Onde lisce, nessuno spruzzo |
| Piu' veloce | Il baffo cresce circa col quadrato della velocita', poi si rompe |
| Sbandata | Quasi tutta l'acqua parte dal fianco sottovento |
| Planata | La prua esce, l'acqua parte da meta' barca, dai due lati; lo specchio resta asciutto e lascia un solco |
| Onde di prua | Spruzzi a colpi, uno per onda |
| Prua sotto | L'acqua corre sulla coperta e si apre sull'albero |

## Numeri misurati

Media di dieci secondi con tre venti diversi, equipaggio di 130 kg. L'acqua lanciata e' in un'unita' nostra: serve solo a confrontare le righe.

| | Nodi di barca | Acqua lanciata | Litri immersi | Da dove parte, in media |
|---|---|---|---|---|
| Bolina, 6 nodi di vento | 3,8 | 0,02 | 213 | 2,6 m dallo specchio |
| Bolina, 13 nodi | 6,5 | 0,15 | 230 | 2,5 m |
| Gennaker, 13 nodi | 10,7 | 0,33 | 216 | 3,3 m |
| Planata, 14 nodi | 15,5 | 0,43 | 124 | 2,0 m |

La barca pesa 220 kg: finche' naviga immersa lo scafo disegnato sposta giusto il suo peso, in planata ne basta poco piu' di meta' e il resto lo regge la corsa.

| Baffo di prua, acqua piatta | 3 nodi | 5 nodi | 7 nodi |
|---|---|---|---|
| Formula di Noblesse | 6,2 cm | 12,3 cm | 18,9 cm |
| Nel gioco | 5,9 cm | 10,1 cm | 13,4 cm |

A sette nodi la superficie resta piu' bassa della formula: sopra quella velocita' la cresta si rompe, e il pezzo che manca e' nel velo e nelle gocce. Le onde lasciate dallo scafo corrono alla velocita' giusta, con un errore sotto il 4% da mezzo metro a venti metri di lunghezza.

Tempo di un fotogramma rispetto a prima. La misura e' fatta senza scheda grafica, col processore che disegna tutto: vale il confronto, non il numero.

| | Una barca | Sei barche | Planata |
|---|---|---|---|
| Qualita' media | uguale | +2% | +4% |
| Qualita' bassa | +7% | +3% | +8% |

## Quello che manca

- Le onde fatte dagli scafi non spingono le altre barche: la fisica resta quella di prima.
- La superficie non si puo' arrotolare: il ricciolo del baffo lo fanno velo e gocce.
- Quando la barca e' scuffiata schiuma e schizzi vengono da corpi, vele e scafo che cadono (`js/mare.js`), non da questo contatto.
