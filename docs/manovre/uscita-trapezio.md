# Uscita al trapezio del prodiere: scheda

**Stato: bozza, da approvare prima di animare.** Nella richiesta non c'erano ancora i video con minuto e secondo. Percio' l'ordine dei gesti viene da testi scritti, i tempi dalla fisica del gioco, le posizioni sono una proposta misurata sul modello del gioco. Nessun secondo qui sotto viene da un video.

**F** = scritto in una fonte. *S* = stima mia. **V** = da controllare sul video.

![Le sei pose chiave, viste da prua](uscita-trapezio-pose.jpg)

Le pose sono ferme, fatte con il nuovo corpo. Non sono un'animazione e nel gioco non ci sono.

## In breve
- Si muovono, nell'ordine: mano di prua, mano di poppa, bacino, piede di prua, piede di poppa, busto.
- Dura 1,44 s: 0,35 di aggancio e 1,09 di uscita. Poi circa 0,4 s per assestarsi (*S*).
- Il piede di poppa lascia il fondo solo quando quello di prua e' gia' sul bordo. C'e' sempre un piede appoggiato.
- Il timoniere resta seduto e porta la barca (**V**).

## Le sei fasi
Bacino: distanza dalla mezzeria e altezza sopra il bordo. Il bordo e' a 0,88 m dalla mezzeria. Ginocchia: quanto sono piegate, 0 = gamba dritta.

| Fase | Secondi | Mani | Piedi | Bacino | Ginocchia prua / poppa | Busto e testa |
|---|---|---|---|---|---|---|
| 1 Aggancio | 0,00-0,35 | Prua alla maniglia (**F**). Poppa porta l'anello sul gancio (*S*) | Tutti e due sul fondo | 0,93 m, +9 cm: seduto sul bordo | 80 / 95 | Busto dritto, occhi al gancio (**V**) |
| 2 Peso sul cavo | 0,35-0,60 | Prua alla maniglia. Poppa sul bordo, dietro l'anca, e spinge (**F**) | Il piede di prua si alza a 0,45 (*S*) | 1,04 m, +7 cm: scivola fuori e il cavo lo regge (**F**) | 112 / 82 | Schiena indietro (**F**), occhi di nuovo a prua |
| 3 Piede di prua sul bordo | 0,60-0,78 | Poppa lascia il bordo a 0,66 (*S*) | Prua sul bordo a 0,62, subito dietro la sartia (**F**). Poppa si stacca a 0,74 (*S*) | 1,20 m, +12 cm | 140 / 72 | Testa piu' fuori del bacino (**F**) |
| 4 Spinta | 0,78-1,08 | Prua ancora alla maniglia | Poppa sul bordo a 0,95, 31 cm dietro l'altro (*S*) | 1,45 m, +22 cm | 105 / 112 | Busto a 55 gradi (*S*) |
| 5 Distensione | 1,08-1,44 | Prua ancora alla maniglia, braccio disteso | Fermi | 1,71 m, +32 cm | 45 / 55 | Busto a 46 gradi (*S*) |
| 6 Assetto | da 1,44 | Prua lascia la maniglia a 1,50, a gambe distese (*S*, **V**) | Si avvicinano a 28 cm (*S*) | 1,76 m, +37 cm | 6 / 26: quella di prua quasi dritta (**F**) | Corpo in linea, 20-30 gradi sopra l'orizzontale (*S*) |

**Se il prodiere ha gia' la randa in mano:** la mano di poppa tiene la scotta e non spinge sul bordo. Aggancia quella di prua, che a 0,30 s passa alla maniglia (*S*, **V**). A 1,50 s torna sulla scotta.

## Che cosa non va oggi
Misurato nel gioco, con 13 nodi di vento.
- Fra 0,65 e 0,82 s i due piedi sono in aria insieme.
- Il piede di prua arriva sul bordo a 0,82 s, quando il corpo e' gia' fuori.
- Alla fine le ginocchia restano piegate di 56 gradi tutte e due, col bacino basso (12 cm sopra il bordo).
- La mano che aggancia si ferma 8 cm sopra l'anello. Con la randa in mano non aggancia nessuno.
- Durante l'uscita il baricentro del corpo resta fino a 14 cm piu' dentro di quello della fisica. Nelle pose proposte lo scarto massimo e' 6 cm.

## Come si adatta alla fisica
- La fisica resta com'e': 0,35 s di aggancio, poi il peso va da 0,88 a 1,80 m a velocita' costante. La scheda divide quel tempo.
- Sul numero della fisica (`crewPos`) va il baricentro del corpo, non il bacino come oggi. Cosi' le gambe si possono stendere senza spostare il peso.
- Se si annulla durante l'aggancio, le mani tornano indietro. Se ci si ferma a meta' (`trapExt`), le gambe restano piegate in proporzione.
- Onde e raffiche arrivano dopo la fase 3: prima le ginocchia, poi il busto.

## Da decidere guardando i video
1. Prima ci si aggancia e poi si esce, come nel gioco, o si esce appesi alla maniglia e ci si aggancia fuori? Nel 505 alcuni equipaggi forti fanno la seconda cosa.
2. Quanto dura davvero ogni fase.
3. Dove va la mano di poppa: bordo, scotta o anello.
4. Quando la mano di prua lascia la maniglia.
5. Quando il timoniere passa la randa: la guida del 29er dice a uscita finita.

## Fonti
- **29er** corpo poco sopra l'orizzontale; la randa passa al prodiere quando e' stabile dietro la sartia. <https://www.29er.org.uk/29ermedia/docs/29er%20Best%20Practice%20Guide-v1.pdf>
- **29er** il prodiere sta sul bordo, subito dietro le sartie. <https://www.29erkv.de/downloads/29er_rigging_manual.pdf>
- 505: ci si aggancia, ci si appoggia indietro sul cavo, piede di prua sul bordo dietro la sartia, spinta, poi l'altro piede; gamba di prua piu' dritta. <https://usa505.org/library/improve-your-505-sailing/trapezing-technique/>
- Fireball: si spinge con la gamba di prua, altrimenti si cade in avanti; gancio all'altezza dell'ombelico. <https://www.fireball-international.com/media/1867/Fireball%20Articles%202008%20Crewing.pdf>
- Forum di istruttori: sempre prima il piede di prua; il braccio di poppa spinge sul bordo; gamba di prua dritta, l'altra piegata. <https://forums.sailinganarchy.com/threads/teaching-beginners-to-trapeze.215693/>
- Guida australiana per istruttori, letta solo in anteprima: testa indietro, piu' fuori delle anche. <https://cdn.revolutionise.com.au/site/unx1ewl9zwwbkvwb.pdf>
- Non trovato: quanti secondi dura ogni gesto.
