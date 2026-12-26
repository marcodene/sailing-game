# L'acqua mossa da chi la tocca

Prototipo: planata, salto e atterraggio della propria barca. La fisica comanda: qui si legge e basta, niente torna alla barca. Le prove sono in `test/contatto.test.mjs`.

## Chi fa che cosa

| File | Che cosa fa |
|---|---|
| `js/contatto.js` | Chi tocca l'acqua: sette sezioni di scafo per lato, deriva, timone. Per ognuna posizione, bordo bagnato, immersione, newton, velocita' e colpo quando rientra. Niente grafica |
| `js/scia.js` | Le onde mosse da quel peso, la schiuma, la scia lontana. Tre griglie ferme rispetto al lago |
| `js/lame.js` | I due fogli d'acqua ai fianchi, dal punto in cui lo scafo incontra l'acqua |
| `js/fx.js` | Le altre gocce. Quelle che ricadono sull'acqua vera lasciano schiuma |
| `js/audio.js` | Il fruscio segue quanto scafo tocca e quanto sono forti le lame |

## Contatto
I carichi per sezione sono quelli di `galleggia()` in `physics.js`, rifatti da fuori con le stesse formule. Di bolina a 8-12 nodi la somma e' il peso della barca entro il 2%. In aria e' zero.
Il bordo bagnato viene dal contorno della sezione (chiglia, spigolo, falchetta) con lo sbandamento vero: a 15 gradi l'acqua arriva a circa 60 cm da una parte e 20 dall'altra.
Se `physics.js` cambia le formule del galleggiamento va cambiata anche `carico29`: la prova sul peso se ne accorge.

**Una barca nuova** e' una riga in `SCAFI`: sezioni, pale, posizione di poppa e prua, e la funzione che dice quanto regge ogni sezione. Il resto non cambia.

## Onde
Griglia di 128 caselle da 37,5 cm attorno alla barca. Ogni lunghezza d'onda corre alla sua velocita' (acqua profonda, `w^2 = g k`), con un errore sotto il 5% fra 1,2 e 8 metri. Il filtro e' la somma di tre prodotti di filtri corti: 34 letture per casella in due passaggi, senza letture dalla scheda grafica.
A spingere e' il peso di ogni sezione, in metri d'acqua. Da qui vengono da soli il solco, la V, le onde trasversali e l'anello dell'atterraggio. Dove lo scafo tocca, l'acqua non scende mai sotto il suo fondo.

## Schiuma
Nasce dallo specchio, dal bordo bagnato, dal colpo dell'atterraggio e da tutto quello che ricade. Resta nel mondo, si sfilaccia e svanisce in qualche secondo. Oltre i venti metri la continua la scia lontana, un nastro disegnato in una mappa di 180 metri che lo shader dell'acqua legge insieme al resto. In aria il nastro si interrompe.

## Qualita'

| | Computer | Telefono | Avvio di emergenza |
|---|---|---|---|
| Onde | 128 | 128 | 96 |
| Schiuma | 384 | 256 | 192 |
| Scia lontana | 512 | 256 | 256 |
| Spruzzi delle lame (scheda grafica) | 4600 | 2200 | 1000 |
| Gocce (processore) | 2700 | 1350 | 675 |

Se serve tempo, si toglie in quest'ordine: spruzzi delle lame, onde a 30 passi al secondo, schiuma a 256.

## Confrontare e misurare
- `index.html?acqua=prima` rimette l'acqua di prima. Serve solo ai confronti: quando il prototipo sara' approvato si toglie, insieme alla classe `Field`.
- `test/misura.html` apre le due versioni, le misura a turno sulle stesse scene e dice i millisecondi. Va aperta da un servitore locale (`python3 -m http.server 8000`, poi `http://localhost:8000/test/misura.html`).
- `test/acqua_foto.py` fa foto e filmati prima e dopo, dalla stessa inquadratura.

## Che cosa manca
Corpi in acqua e al trapezio, boma, scuffia, scie lunghe delle altre barche. Per ora fanno quello che facevano prima; la barca piu' vicina muove gia' onde e schiuma con il suo contatto.
