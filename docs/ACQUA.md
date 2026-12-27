# L'acqua mossa da chi la tocca

Scafo in planata, salti, corpi, scuffia, vele e altre barche muovono l'acqua con una regola sola. La fisica comanda: qui si legge e basta, niente torna alla barca, quindi in rete tutto resta uguale. Le prove sono in `test/contatto.test.mjs`.

## Chi fa che cosa

| File | Che cosa fa |
|---|---|
| `js/contatto.js` | Chi tocca l'acqua: scafo per sezioni, deriva, timone, i due corpi, albero, vele, boma, bordi. Per ognuno posizione, quanto e' sotto, newton, velocita' e colpo quando entra. Niente grafica |
| `js/scia.js` | Le onde mosse da quel peso, i solchi stretti, la schiuma, la scia lunga di tutte le barche. Tre griglie ferme rispetto al lago |
| `js/lame.js` | I fogli d'acqua: fianchi dello scafo, corona attorno a chi cade, ventaglio davanti a chi e' trascinato, acqua che scappa da sotto una vela |
| `js/fx.js` | Le gocce sciolte e quelle che colano. Quelle che ricadono sull'acqua lasciano schiuma |
| `js/sailor3d.js` | `punti`: quindici punti di ogni corpo, dalla posa che si disegna |
| `js/telo.js`, `js/caduto.js` | Le reti di punti delle vele che non tiene piu' niente, e il pezzo d'albero spezzato: il contatto li legge da li' |
| `js/audio.js` | Il fruscio segue quanto scafo tocca, le lame e i corpi trascinati; il tonfo segue l'energia di chi cade |
| `js/main.js` | `contatti`: chi c'e' in questo fotogramma. `asciuga`: partita nuova o salto nel tempo, si ricomincia da capo |

## Contatto
**Scafo.** I carichi per sezione sono quelli di `galleggia()` in `physics.js`, rifatti da fuori con le stesse formule. Di bolina a 8-12 nodi la somma e' il peso della barca entro il 2%. In aria e' zero.
Il bordo bagnato viene dal contorno della sezione (chiglia, spigolo, falchetta) con lo sbandamento vero: a 15 gradi l'acqua arriva a circa 60 cm da una parte e 20 dall'altra.
Se `physics.js` cambia le formule del galleggiamento va cambiata anche `carico29`: la prova sul peso se ne accorge.

**Scafo coricato.** Di ogni sezione si taglia il contorno col pelo dell'acqua, a qualunque angolo. Il peso e' quello della barca (90 kg) piu' chi c'e' sopra.

**Tutto il resto** e' fatto di pezzi: segmenti con uno spessore. Dodici per corpo, cinque di albero, nove strisce di vela, sei riquadri per il gennaker in acqua, due di boma, due di bordo, uno di deriva. Una funzione sola (`bagna`) dice quanto ognuno e' sotto e che colpo da' entrando. Un corpo che cade a 4 m/s da' all'acqua circa il suo peso per la sua velocita'; chi galleggia fermo non la muove.

**I corpi, dovunque siano.** I dodici pezzi vengono dalla posa che si disegna, quindi valgono per chi e' al trapezio, appeso al filo, attaccato allo scafo, a nuoto nel lago o seduto al suo posto durante la scuffia: non serve un caso per ognuno. L'acqua che corre attorno a un corpo si chiede dove sta lui: a trenta metri dalla barca, su onde alte, la differenza arriva a 1 m/s. Un piede che sale svelto appena sotto il pelo dell'acqua lo rompe (`calcio`, in watt): da li' vengono gli spruzzi di chi nuota.

**Le vele che non tiene piu' niente.** A barca coricata il gennaker galleggia finche' uno non lo tira nella calza; con l'albero spezzato cadono in acqua anche randa e fiocco. Dove stanno lo sa solo la rete di punti che si disegna, quindi si leggono da li' (`sciolte`), a riquadri: una tela distesa tocca tutta, una ammucchiata quasi niente. Il pezzo d'albero caduto si legge allo stesso modo. Finche' la randa e' sull'albero si usa invece l'angolo del boma, che e' della fisica, con la velocita' con cui il boma gira.

**Una barca nuova** e' una riga in `SCAFI`: sezioni, pale, peso, attrezzatura, posizione di poppa e prua, e la funzione che dice quanto regge ogni sezione. Il resto non cambia.

## Onde
Griglia di 128 caselle da 37,5 cm attorno alla barca. Ogni lunghezza d'onda corre alla sua velocita' (acqua profonda, `w^2 = g k`), con un errore sotto il 5% fra 1,2 e 8 metri. Il filtro e' la somma di tre prodotti di filtri corti: 34 letture per casella in due passaggi, senza letture dalla scheda grafica.
A spingere e' il peso di ogni sezione, in metri d'acqua. Da qui vengono da soli il solco, la V, le onde trasversali, l'anello dell'atterraggio e quello di chi cade. Dove lo scafo tocca, l'acqua non scende mai sotto il suo fondo.
Se chi gioca e' rimasto nel lago la griglia lo segue: scorre verso di lui e lo tiene entro 14 metri dal centro, senza cancellare niente.
Gambe e piedi sono troppo stretti per questa griglia: il loro solco sta in quella della schiuma, da 12,5 cm, e si vede solo come pendenza.

## Schiuma
Nasce dallo specchio, dal bordo bagnato, dai colpi, dai corpi che corrono, dal filo dove l'acqua taglia una vela che affonda, e da tutto quello che ricade. Resta nel mondo, si sfilaccia e svanisce in qualche secondo. La scia lunga e' un nastro per barca, disegnato in una mappa di 300 metri che lo shader dell'acqua legge insieme al resto. In aria il nastro si interrompe.

## Le altre barche
Stesso contatto della mia, con meno cose man mano che sono lontane:

| Distanza | Che cosa muovono |
|---|---|
| fino a 26 m | anche i corpi (14 m a qualita' minima) |
| fino a 30 m | onde e schiuma nella griglia fine |
| fino a 42 m | lame d'acqua, solo le piu' vicine: tre su computer, una su telefono |
| fino a 190 m | scia lunga |

La scia lunga comincia subito dietro la loro poppa e porta anche la schiuma dove le lame ricadrebbero, disegnate o no.

## Replay
Il replay passa dallo stesso contatto: lo legge dalla barca rifatta dal nastro (`registro.js`) e le prove controllano che sia uguale a quello della partita. Quando si salta nel tempo l'acqua ricomincia da capo, la scia lunga degli ultimi quattordici secondi si rifa' un punto alla volta (`ricorda`) e l'ultimo secondo e mezzo si simula davvero.

## Qualita'

| | Computer | Telefono | Avvio di emergenza |
|---|---|---|---|
| Onde | 128 | 128 | 96 |
| Schiuma | 384 | 256 | 192 |
| Scia lunga | 1024 | 512 | 256 |
| Spruzzi delle lame (scheda grafica) | 4600 | 2200 | 1000 |
| Lame di altre barche | 3, 700 spruzzi l'una | 1, 400 spruzzi | nessuna |
| Gocce (processore) | 2700 | 1350 | 675 |

Se serve tempo, si toglie in quest'ordine: lame delle altre barche, spruzzi delle lame, onde a 30 passi al secondo, schiuma a 256.

## Confrontare e misurare
- `test/misura.html` apre il gioco, misura sei scene e dice i millisecondi. Va aperta da un servitore locale (`python3 -m http.server 8000`, poi `http://localhost:8000/test/misura.html`). Con `?contro=../prima/index.html` misura a turno anche un'altra copia del gioco, messa in quella cartella, e dice la differenza.
- `test/acqua_foto.py` fa foto e filmati; con `CONTRO=` mette accanto un'altra copia, dalla stessa inquadratura.
- `test/acqua_scena.js` tiene le scene ripetibili: planata, salto, bolina, trapezio, uomo in mare, scuffia, scuffia col gennaker, albero spezzato, sei barche di bolina e in poppa.
- L'acqua di prima (classe `Field`, nastri `Wake`, schizzi a copione) non c'e' piu'. L'ultima versione che le aveva tutte e due e' il commit `f57f1bb`: li' `index.html?acqua=prima` rimette la vecchia, e `test/misura.html` le confronta da sola.

## Che cosa manca
- Lo scafo sul fianco muove l'acqua ma non ha un filo di schiuma attorno.
- Il gennaker in acqua muove l'acqua ma non se ne riempie: quanto pesa lo dice la fisica (`zuppa`), non la forma della tela.
- L'acqua che resta in coperta e scorre via dallo specchio non c'e'.
