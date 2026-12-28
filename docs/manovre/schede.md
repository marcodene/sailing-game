# Le altre manovre

**Stato: approvate da Marco il 27 dicembre 2026 e animate.** [Come sono fatte](#come-sono-fatte) dice in quale file sta ogni gesto, che cosa e' catturato e che cosa e' misurato. L'uscita al trapezio ha la [sua scheda](uscita-trapezio.md).

**V** = visto nei video indicati. *S* = stima nostra, perche' nei video non si vede. "Gioco" = tempi misurati nella fisica attuale, che non cambia.
I video sono stati solo guardati su YouTube, non scaricati.

## In breve
| | Manovra | Parte per primo | Nei video | Gioco |
|---|---|---|---|---|
| 1 | [Rientro dal trapezio](#1-rientro-dal-trapezio) | le ginocchia | 1,4-1,7 s | 1,0 s |
| 2 | [Virata](#2-virata) | il prodiere | 6,1 s da appeso ad appeso | circa 6 s |
| 3 | [Strambata col gennaker](#3-strambata-col-gennaker) | il prodiere | 5,6 s, boma a 2,9 | boma a 3,1 s, poi fuori quando la vela tira |
| 4 | [Cinghie](#4-cinghie) | il bacino | 0,5-1 s per sporgersi | segue il peso |
| 5 | [Scotte](#5-scotte) | la mano di prua | 1,0-1,2 s a bracciata | segue la cima |
| 6 | [Passaggio della randa](#6-passaggio-della-randa) | chi la cede | 0,4 e 1,3 s | 1,0 s |
| 7 | [Issata del gennaker](#7-issata-del-gennaker) | il prodiere | 3-4,5 s | 3,0 s |
| 8 | [Ammainata del gennaker](#8-ammainata-del-gennaker) | il prodiere | 2,7-4,5 s | 3,2 s |
| 9 | [Passo del gatto](#9-passo-del-gatto) | le mani al bordo | 3,6 s | 0,85-1,45 s |
| 10 | [Scuffia](#10-scuffia) | i piedi verso il bordo alto | 1,9-6,5 s da 45 a 90 gradi | 2,4 s |
| 11 | [Caduta](#11-caduta) | il bacino | 1,2-2 s, poi sott'acqua 1,3-2,2 s | 0,8 s |
| 12 | [Nuoto](#12-nuoto) | - | 2,1 s a ciclo lo stile, 1,1 s la rana | 1,0 s lo stile, 1,1 s la rana |
| 13 | [Raddrizzata](#13-raddrizzata) | le mani alla scotta | 5-8 s | 6-7,5 s |
| 14 | [Risalita](#14-risalita) | le mani | 5-6,5 s | 2,3-2,9 s |

## Deciso: un passaggio solo
Corpo e peso restano sempre assieme, e in una virata o in una strambata ognuno attraversa la barca una volta sola. L'ha deciso Marco. Ho cambiato il computer che manda i pesi (`js/ai.js`); la fisica e' la stessa di prima.

| Passaggi del prodiere | Prima | Adesso |
|---|---|---|
| Virata, timone al computer (196 prove) | 3-5 | 1 (2 in due prove, a 4 nodi) |
| Strambata, timone al computer (112 prove) | 4-9 | 1, mai di piu' |
| Virata, timone a chi gioca da tastiera (96 prove) | 3-5 | 1 (3 in una prova) |
| Strambata, timone a chi gioca da tastiera (36 prove) | 4-7 | 1 fino a 10 nodi, di solito 1-3 a 14 (una volta 5) |

- Il timoniere passa una volta sola in tutte le prove. Nessuna scuffia.
- Come ci si riesce: la prua gira al passo dei pesi, il prodiere passa per primo e il timoniere subito dopo, le vele tengono piatta la barca. Appena di la' ci si ferma, e si va fuori solo quando le vele tirano.
- Anche la barca ci guadagna: una virata costa da 2 a 5 metri invece che da 4 a 7, una strambata col gennaker al massimo 27 invece di 38.
- Il bacino disegnato sta di solito a 2-4 cm dal suo peso, quasi sempre entro 7 in strambata ed entro 14 in virata. Appena sganciato dal trapezio puo' arrivare per un attimo a 27. Prima stava di solito a 10 cm, e nei passaggi a 24.
- Se timona una persona e gira male, il prodiere puo' ancora tornare indietro: succede quando la barca gli sta cadendo addosso.
- Fra onde giganti, con una persona al timone, il prodiere segue la barca e puo' passare piu' volte: dietro ogni cresta il vento sparisce e la prua va e viene. Con un passaggio solo si scuffiava molto di piu': a Nazare', 44 volte contro 8 in ottanta uscite.
- Lo controlla `test/passaggi.test.mjs`.

## Deciso: movimenti catturati come base
Dall'archivio della [Carnegie Mellon](http://mocap.cs.cmu.edu) vengono movimenti veri, liberi anche per prodotti commerciali. Pose, tempi e contatti sono poi corretti con i video di queste schede.

| Gesto | Clip |
|---|---|
| Sedersi e alzarsi nei passaggi | 13_04, 13_05 |
| Passi accovacciati, in virata e in strambata | 139_14 |
| Nuoto | 126_10 stile, 125_01 rana |
| Salire sulla deriva, scavalcare il bordo, passo del gatto, risalire a bordo | 81_14: scende da un muretto all'indietro. Per salire si legge al contrario |
| Cadere all'indietro | 90_18 |

Per trapezio, cinghie, scotte, drizza, appesi al bordo e in piedi sulla deriva nell'archivio non c'e' niente di simile: sono a mano dai video. Se arrivano le tue riprese, li sostituiscono. Come si passa dalle clip al gioco: `tools/mosse`.

## Regole per tutte
- La fisica decide quando e dove. Se un gesto vero dura di piu', tolgo le pause e i gesti di contorno: non accelero il movimento.
- Un piede appoggiato non scivola. In barca ce n'e' sempre almeno uno.
- Mani sulla cima, sulla maniglia o sul bordo finche' il gesto lo chiede. Una scotta passa di mano solo quando l'altra l'ha presa.
- Le ginocchia cedono per prime a onde e raffiche, poi il busto. La testa resta la piu' ferma.
- In prima persona niente davanti agli occhi e niente scatti: la testa segue le stesse pose, piu' smorzate.

![Chi si muove e quando, in virata e in strambata](virata-strambata-tempi.png)

---

## 1. Rientro dal trapezio
Video: [29er Tacking, 0:04-0:07](https://www.youtube.com/watch?v=WDsfxPvdznM&t=4s), il prodiere di fronte. [Racing 29ers in the Gorge, 1:57-1:59](https://www.youtube.com/watch?v=U8zUK0tWQXU&t=117s), vento forte. [Ovington #4, 0:24-0:26](https://www.youtube.com/watch?v=tAiA_BStIuo&t=24s), da dietro.

| Fase | Video | Gioco | Piedi | Mani | Bacino e ginocchia | Busto e testa |
|---|---|---|---|---|---|---|
| Si raccoglie | 0,4 s | 0,35 | fermi sul bordo | prua alla maniglia, braccio teso sopra la testa | ginocchia da 20 a 90 gradi | busto quasi verticale |
| Si tira su | 0,5 s | 0,35 | fermi | il braccio si piega, pugno davanti al viso | sopra il bordo | occhi verso l'albero |
| In piedi sul bordo | 0,3 s | 0,20 | fermi | maniglia all'altezza del petto | gambe quasi distese: il cavo si allenta e **l'anello cade da solo** | dritto |
| Entra | 0,5 s | 0,10 piu' il primo passo | uno dentro, poi l'altro | lascia la maniglia, braccio aperto di lato per l'equilibrio | scende verso il fondo | si china in avanti |

- Se non deve attraversare, si siede sul bordo invece di alzarsi (**V** Ovington, 0:25).
- Non si vede: quale piede entra per primo sul 29er. Metto quello di poppa, come nel video [Learn to Trapeze, 2:49](https://www.youtube.com/watch?v=Sz2Am0xcI5k&t=169s).

## 2. Virata
Video: [Ovington #4, 0:23-0:31](https://www.youtube.com/watch?v=tAiA_BStIuo&t=23s), intera. [29er Tacking, 1:24-1:29](https://www.youtube.com/watch?v=WDsfxPvdznM&t=84s) e [1:02-1:06](https://www.youtube.com/watch?v=WDsfxPvdznM&t=62s), da poppa. [29er crewing tips, 0:10-0:33](https://www.youtube.com/watch?v=xdxhskGcOBI&t=10s), i passi del prodiere a terra.

**Prodiere**

| Fase | Video | Piedi | Mani | Bacino | Busto e testa |
|---|---|---|---|---|---|
| Rientra e cede la randa | 0-1,0 s | sul bordo | maniglia; l'altra porge la scotta | seduto sul bordo | girato verso prua |
| Si alza ed entra | 1,0-2,0 | dentro, uno alla volta | prua al cavo o alla sartia | sale, poi scende | verso l'albero |
| Passa vicino all'albero | 2,0-3,2 | quello di prua fa un passo largo, circa 1 m, fino alla cinghia nuova; l'altro lo segue | prua verso lo strozzascotte del fiocco | 45-50 cm dal fondo | tronco orizzontale, sguardo in basso |
| Lato nuovo | 3,2-5,1 | piedi sotto di se' | una alla maniglia nuova | sul bordo | si raddrizza |
| Esce | 5,1-6,1 | come nella scheda dell'uscita | | | |

**Timoniere**

| Fase | Video | Piedi | Mani | Bacino | Busto e testa |
|---|---|---|---|---|---|
| Si accoscia | 0,6-2,2 s | sotto di se', larghi 40-60 cm, talloni alti | stick nella mano di poppa, randa nell'altra | basso, sul bordo vecchio | in avanti |
| Passa, 0,2-1 s dopo il prodiere | 2,2-3,0 | due passi da 0,4 s: prima quello piu' vicino al lato nuovo | lo stick va avanti, verso il lato nuovo | si alza mentre il tronco resta orizzontale | **guarda a prua**: la schiena e' verso poppa |
| Lato nuovo | 3,0-4,5 | fermi, larghi 40 cm | stick ancora nella mano vecchia, dietro la schiena | si siede | appoggiato fuori |
| Cambia mano | 4,5-4,9 | fermi | l'altra mano prende lo stick **dietro la schiena**, poi la vecchia va alla randa | seduto | si gira verso il centro |

- Gioco a 13 nodi: rientro 0-1,0; il prodiere passa fra 1,4 e 2,3, il timoniere fra 1,9 e 2,7; boma a 2,0; aggancio a 3,3; tutto fuori a 5,8, man mano che le vele tirano.
- Cambio di mano: in un video 1 s dopo il passaggio, nell'altro 1,5. Nel gioco appena arrivato sul lato nuovo.
- Con poco vento, senza trapezio: 3,5 s da seduto a seduto. Sul lato nuovo il timoniere sta in piedi per un secondo, poi si siede (**V** 29er Tacking, 1:25-1:28).
- Non si vede: il piede di poppa del prodiere mentre passa sotto la randa. Lo prendo dal video a terra.

## 3. Strambata col gennaker
Video: [Ovington #5, 0:50-0:55](https://www.youtube.com/watch?v=FV-vw4wbwj4&t=50s), da poppa, e [0:55-1:01](https://www.youtube.com/watch?v=FV-vw4wbwj4&t=55s), di lato. [2niner, 1:36-1:42](https://www.youtube.com/watch?v=geeq6rAbhRQ&t=96s), in planata, e [0:25-0:39](https://www.youtube.com/watch?v=geeq6rAbhRQ&t=25s), con poco vento.

**Prodiere**

| Fase | Video | Piedi | Mani | Bacino | Busto e testa |
|---|---|---|---|---|---|
| Rientra | 0-0,7 s | sul bordo | maniglia e scotta vecchia | si tira su | verso il gennaker |
| In piedi, sgonfia la vela | 0,7-1,5 | sul bordo, poi dentro | **pugno con la scotta vecchia sopra la testa** | alto | occhi alla vela |
| Si china al centro | 1,5-2,4 | larghi, uno per lato | un braccio teso indietro con la scotta vecchia, l'altra mano cerca la nuova alla base dell'albero | mezza altezza | tronco 60-90 gradi |
| Passa col boma | 2,4-3,4 | un passo, poi l'altro | due bracciate sulla scotta nuova | 45-50 cm dal fondo | testa sotto il boma |
| In piedi sul lato nuovo | 3,4-4,6 | vicini al bordo | tira la scotta nuova e la tiene | alto | a prua, spalla a spalla col timoniere |
| Al trapezio | 4,6-5,6 | sul bordo | maniglia, poi le due mani sulla scotta davanti al petto | fuori | occhi alla vela |

**Timoniere**

| Fase | Video | Piedi | Mani | Bacino | Busto e testa |
|---|---|---|---|---|---|
| Si accoscia | 0,3-1,3 s | sul bordo vecchio | stick di traverso, avanti | basso | in avanti |
| In mezzo | 1,3-2,6 | ancora sul lato vecchio | una mano alla randa vicino al boma: **lo porta lui dall'altra parte** | mezza altezza | tronco 45-60 gradi |
| Passa | 2,6-3,4 | due passi | stick dietro | basso, testa appena sotto il boma | verso prua |
| Si alza e cambia mano | 3,4-4,6 | larghi 40 cm | cambio dietro la schiena, 1,4 s dopo il boma | alto, poi si siede | si gira verso il centro |

- Con poco vento restano in piedi tutti e due tre o quattro secondi, e il prodiere accompagna il gennaker con le mani guardando in alto (**V** 2niner, 0:29-0:34).
- Gioco a 13 nodi: il prodiere passa fra 1,3 e 2,4, il timoniere fra 1,7 e 3,4; boma a 3,1. Poi restano fermi sul lato nuovo finche' la vela tira: il prodiere va sul bordo verso 6-7 s e si aggancia a circa 10, con piu' vento prima.
- Non si vede: in quale mano finisce la scotta vecchia dopo il passaggio, e dove guarda il prodiere in planata. Metto che la lascia quando la nuova e' in tiro, e che guarda la vela.

## 4. Cinghie
Video: [29er upwind trim, 0:27-0:34](https://www.youtube.com/watch?v=SQI5CDo2ODw&t=27s). [Top Hiking Tips, RYA, 0:26-1:14](https://www.youtube.com/watch?v=yDGYMVGU2j0&t=26s), a secco e di fianco. [Ease Hike Trim, 0:24-0:29](https://www.youtube.com/watch?v=1KelF-R04jQ&t=24s), la raffica su un Laser.

| Posa | Piedi | Mani | Bacino e ginocchia | Busto e testa |
|---|---|---|---|---|
| Seduto | sotto la cinghia | stick di traverso davanti al bacino, pugno sulla coscia; randa davanti allo sterno | sul bordo, ginocchia 80-90 gradi | dritto |
| Fuori | spingono la cinghia, punte in su | uguali | 15-25 cm oltre il bordo, ginocchia 20-30 | 50-60 gradi sopra l'orizzontale |
| Al massimo | uguali | uguali | bordo a meta' coscia, ginocchia 15-20 | 25-40 gradi, mento in avanti |

- Fuori va prima il bacino, poi il busto. Al rientro il contrario.
- **Raffica**: lasca la randa (0,6-0,8 s), si sporge (0,5-1 s, il busto scende di 15-20 gradi), ricazza mentre il busto risale (0,8-1 s).
- Onda: il corpo resta fermo rispetto allo scafo, con lo spruzzo piega il collo.
- Non si vede: i piedi sotto la cinghia sul 29er. Li prendo dal video a secco.

## 5. Scotte
Video: [29er upwind trim, 0:32-0:34](https://www.youtube.com/watch?v=SQI5CDo2ODw&t=32s), la randa del timoniere. [Ovington #4, 0:42-0:44](https://www.youtube.com/watch?v=tAiA_BStIuo&t=42s), la stessa da vicino. [Ovington #5, 0:36-0:40](https://www.youtube.com/watch?v=FV-vw4wbwj4&t=36s), il gennaker dal trapezio.

| Cima | Gesto | Tempo | Corsa |
|---|---|---|---|
| Randa, timoniere alle cinghie | la mano di prua va verso il boma a braccio teso, stringe, torna al fianco. Il busto si alza di 10 gradi quando allunga e ridiscende quando tira | 1,0-1,2 s | 50-55 cm |
| Gennaker, dal trapezio | una mano dal fianco al viso, l'altra tiene. Gomiti larghi, occhi all'orlo della vela. Con vento forte due mani ferme al petto | 1,0 s | 50-60 cm |
| Fiocco | una mano allo strozzascotte sul fondo, passando | 0,3-0,5 s (*S*) | corta |

- Nel gioco le braccia avanzano quando la cima scorre, come oggi. Cambiano corsa, ritmo e partecipazione del busto.
- Quando si lascia andare, la cima scorre nella mano socchiusa: la mano non corre avanti e indietro (*S*).
- Non si vede: due mani alternate sulla randa di un 29er. Il ritmo lo prendo dalla drizza, 0,4-0,45 s (*S*).

## 6. Passaggio della randa
Video: [Ovington #4, 0:25](https://www.youtube.com/watch?v=tAiA_BStIuo&t=25s), dal prodiere al timoniere prima della virata, e [0:42-0:46](https://www.youtube.com/watch?v=tAiA_BStIuo&t=42s), dal timoniere al prodiere dopo.

| Verso | Gesti | Video | Gioco |
|---|---|---|---|
| Al timoniere | il prodiere, seduto sul bordo, porge la scotta con la mano di poppa. Il timoniere la prende con quella di prua, la tiene alta all'altezza della spalla, poi la porta al petto. Lo stick non cambia mano | 0,4 s | 1,0 s |
| Al prodiere | il timoniere tira una bracciata e la tiene al fianco. **La mano di poppa del prodiere passa dietro la schiena del timoniere** e prende la cima dietro il suo fianco. Il timoniere accompagna un'altra bracciata, poi lascia | 1,3 s | 1,0 s |

- Parte sempre chi cede. Per un attimo la tengono in due.
- Se il prodiere e' dentro la barca, passaggio davanti, all'altezza del petto (*S*).

## 7. Issata del gennaker
Video: [29er roll on a hoist, 0:02-0:10](https://www.youtube.com/watch?v=PwmRqZvN3F4&t=2s). [Racing 29ers in the Gorge, 0:05-0:10](https://www.youtube.com/watch?v=U8zUK0tWQXU&t=5s), vento forte. [29er Sailing 2016, 2:32-2:36](https://www.youtube.com/watch?v=JHedfT29oCk&t=152s).

| Fase | Video | Gioco | Prodiere | Timoniere |
|---|---|---|---|---|
| Va all'albero | 1-1,5 s | prima della drizza | passi bassi, testa sotto il boma | si alza |
| Tira la drizza | 3-4,5 s | 3,0 s | piedi larghi 50-60 cm, ginocchia 20-30 gradi, **tronco orizzontale**. Mano su mano: dal davanti del petto fin dietro il ginocchio, 0,4 s a bracciata, circa 7 | in piedi dietro di lui, gambe larghe, ginocchia morbide, stick dietro, randa davanti |
| Prende la scotta | 0,5 s | subito dopo | si raddrizza, occhi alla vela | poggia |
| Va al bordo ed esce | 1,1-1,6 s | quando lo dice la fisica | una mano alla scotta, l'altra alla maniglia | si siede |

- Non si vede: la presa sulla drizza da vicino.

## 8. Ammainata del gennaker
Video: [Racing 29ers in the Gorge, 1:57-2:02](https://www.youtube.com/watch?v=U8zUK0tWQXU&t=117s), vento forte. [29er Sailing 2016, 1:20-1:27](https://www.youtube.com/watch?v=JHedfT29oCk&t=80s), poco vento. [Musto Skiff Training 5, 1:17-1:29](https://www.youtube.com/watch?v=AKsmvZUkN60&t=77s), le braccia.

| Fase | Video | Gioco | Prodiere | Timoniere |
|---|---|---|---|---|
| Apre lo strozzatore | 0,4-0,8 s | 0,4 | chino alla base dell'albero, una mano giu', piedi larghi | in piedi dietro, gambe larghe |
| Mezza alzata | 0,3-0,6 s | 0,2 | prende la cima di recupero | tiene la barca dritta |
| Recupera | 2,0-2,9 s | 2,6 | tronco 60-90 gradi, mano su mano: ogni braccio tira **fin dietro la schiena**, 0,35-0,6 s a bracciata | uguale |
| Mette a posto | 0,6-1 s | dopo | si china di nuovo alle scotte, poi si accuccia | orza |

- La vela sparisce nella bocca insieme all'ultima bracciata.
- Non si vede: dove cade la cima recuperata. Resta com'e' oggi.

## 9. Passo del gatto
Video: [29er fail compilation, 1:32-1:37](https://www.youtube.com/watch?v=EEUJpcmaJXc&t=92s), 29er da vicino e a ritmo vero. [29er capsize at the Gorge, 0:06-0:17](https://www.youtube.com/watch?v=hSwe9ENA42k&t=6s), tutti e due. [Dry capsizing a Laser, 0:32-0:37](https://www.youtube.com/watch?v=ucJxQmIeGFg&t=32s), il piu' chiaro.

| Fase | Video | Gioco | Piedi | Mani | Bacino | Busto e testa |
|---|---|---|---|---|---|---|
| Mani al bordo | 0,3 s | 0,15 | sul fondo, spingono | due, larghe come le spalle | sale al bordo | petto sopra il bordo |
| Lancia la prima gamba | 0,4 s | 0,25 | quello di poppa passa sopra | ferme | sul bordo | quasi sdraiato |
| A cavallo | 0,4 s | 0,15 | uno fuori, sul fondo dello scafo | ferme | seduto sul bordo | si raddrizza, guarda la deriva |
| Primo piede alla deriva | 1,0 s | 0,3-0,9 | scende lungo lo scafo e trova la deriva | ferme | scende fuori | verso lo scafo |
| Seconda gamba | 1,3 s | nei primi 0,9 s della raddrizzata | passa sopra, la suola lungo lo scafo e il ginocchio in fuori, e raggiunge l'altra | ferme fino all'ultimo | sopra la deriva | dritto |

- La fisica gli da' da 0,85 a 1,45 s: in quel tempo arriva con un piede sulla deriva e le mani sul bordo. La seconda gamba passa mentre comincia a tirare.
- Se arriva tardi, resta sul bordo e cade: stessa partenza, poi la scheda 11.
- Non si vede: con certezza quale gamba parte per prima sul 29er. Sul Laser e' quella di poppa.

## 10. Scuffia
Video: [Ovington #6, 0:16-0:25](https://www.youtube.com/watch?v=YK_8QPIlXLw&t=16s), sottovento, e [1:22-1:25](https://www.youtube.com/watch?v=YK_8QPIlXLw&t=82s), sopravvento. [29er fail compilation, 0:12-0:15](https://www.youtube.com/watch?v=EEUJpcmaJXc&t=12s).

| Sbandamento | Gioco | Che cosa fanno |
|---|---|---|
| 20-45 gradi | prima | si alzano verso il bordo alto, piedi larghi, braccia aperte, una mano cerca il bordo |
| 45-63 | 0,6 s | accovacciati sul bordo alto, due mani sul bordo |
| 63-80 | 0,7-0,95 s | i piedi perdono la coperta, restano appesi alle mani, gambe che scalciano |
| oltre 80 | | lasciano la presa, prima il timoniere: scheda 11 |
| **Sopravvento** | 1,0 s | la barca gli viene addosso: spalle in acqua, gambe ancora sul bordo, scotta e stick in mano; lasciano dopo 1-1,5 s |

- Si muovono insieme, senza aspettarsi (**V** 0:12). Stick e scotta si lasciano solo quando le mani servono al bordo.
- Non si vede: le mani sotto il bordo mentre restano appesi (*S*).

## 11. Caduta
Video: [Ovington #6, 0:17-0:21](https://www.youtube.com/watch?v=YK_8QPIlXLw&t=17s). [29er Fail, 0:06-0:09](https://www.youtube.com/watch?v=DZptejiArQc&t=6s), il timoniere dalle cinghie. [29er fail compilation, 1:39-1:45](https://www.youtube.com/watch?v=EEUJpcmaJXc&t=99s), uguale, e [1:16-1:23](https://www.youtube.com/watch?v=EEUJpcmaJXc&t=76s), il prodiere dal trapezio.

| Fase | Video | Gioco | Corpo |
|---|---|---|---|
| Perde l'equilibrio | 0,3-0,4 s | 0,2 | il bacino scende sotto i piedi, un braccio cerca un appoggio, l'altro si apre |
| Cade | 0,6-1,2 s | 0,6 | all'indietro, **i piedi si staccano per ultimi**, gambe che salgono |
| Entra in acqua | 0,2 s | 0,1 | di bacino e schiena; spruzzo alto 1,5 m che dura 1,3 s |
| Sott'acqua | 1,3-2,2 s | 0,5 | spariscono testa e braccia, poi il giubbino lo riporta su |
| Riemerge | 0,5-0,9 s | mentre comincia a nuotare | testa e spalle, una mano toglie l'acqua dagli occhi |

- Se la barca lo lancia, cade in avanti: braccia tese, entra di mani (**V** Ovington, il prodiere).
- Dal trapezio resta attaccato al cavo: acqua al petto, un braccio alto, scia. Se la barca si rialza lo tira su.

## 12. Nuoto
Video: [Swimming in a PFD, 0:29-0:35](https://www.youtube.com/watch?v=Feq1OUH1xEY&t=29s), stile col giubbino. [Head up breaststroke, 0:01-0:09](https://www.youtube.com/watch?v=HftjmOORLEI&t=1s), rana. [29er fail compilation, 1:41-1:45](https://www.youtube.com/watch?v=EEUJpcmaJXc&t=101s), in acqua accanto alla barca.

| | Prodiere, stile a testa alta | Timoniere, rana a testa alta |
|---|---|---|
| Testa | sempre fuori, guarda dove va | sempre fuori |
| Braccia | tornano larghe e basse sull'acqua, entrano 40-50 cm davanti alla fronte | si aprono 60 cm per lato, poi giunte sotto il mento |
| Gambe | distese, battono sotto il pelo dell'acqua | calcio a rana mentre le braccia si allungano |
| Corpo | 15 gradi sotto l'orizzontale, spalle che ruotano di 20 | 20-30 gradi sotto l'orizzontale |
| Ciclo nel video | 2,1 s | 1,1 s |
| Ciclo nel gioco | 1,0 s: 1,55 m a ciclo, la fisica lo vuole a 1,55 m/s | 1,1 s: 1,10 m a ciclo, a 1,0 m/s |

- Il ritmo segue la strada fatta: la mano in acqua non slitta. Se rallenta, rallentano anche le bracciate.
- Fermo: quasi verticale, spalle a filo, gambe a bicicletta, mani sullo scafo se ci arriva.

## 13. Raddrizzata
Video: [Ovington #6, 1:28-1:41](https://www.youtube.com/watch?v=YK_8QPIlXLw&t=88s), 29er. [Musto Skiff Training 9, 0:42-0:53](https://www.youtube.com/watch?v=NVb1tzJsJt0&t=42s), lo scavalcamento da vicino. [29er capsize recovery, 0:29-0:38](https://www.youtube.com/watch?v=zeiMm7MaQG0&t=29s), i tempi con vento.

| Fase | Barca | Video | Gioco | Piedi | Mani | Bacino e busto |
|---|---|---|---|---|---|---|
| Prende la scotta | 90 gradi | 1-2 s | 0,3 | sulla deriva, vicini, accanto allo scafo | dal bordo alla scotta del gennaker | dritto |
| Si appende | 90-75 | 3-4 s | 1,6 | a 40-50 cm dallo scafo | braccia tese, una tira e l'altra bilancia | indietro 10-15 gradi, ginocchia 20-40 |
| L'albero si stacca | 75-60 | 1-2 s | 1,3 | la deriva affonda, acqua alle caviglie | quella avanti passa **dalla scotta al bordo** | si avvicina allo scafo |
| Scavalca | 60-30 | 2-5 s | 1,8-2,6 | **uno sale lungo lo scafo fino al bordo, in un secondo, ginocchio in fuori; l'altro e' ancora sulla deriva** | una al bordo, una alla scotta | accosciato sopra il bordo |
| Dentro | 30-15 | 1-2 s | 0,8 | il secondo si stacca, un passo in coperta | al bordo e al ginocchio | basso, verso il centro |

- **Chi timona si fa raccogliere** (**V** Ovington, 1:38, e [29er Righting Techniques, 3:04-3:16](https://www.youtube.com/watch?v=II5UqnOrl2I&t=184s); perche' lo fa: [FONTI.md](../FONTI.md)). Resta al suo posto, seduto nell'acqua fra coperta e boma, i piedi sotto la cinghia bassa e lo sguardo al bordo alto. La mano di poppa tiene lo stick ritto accanto a se', con la barra all'orza; l'altra tiene la scotta.
- La barca gli gira sotto: il fianco basso gli arriva da sotto e lo porta su seduto, mentre lui resta fermo. Sotto i 30 gradi si accoscia e va verso il centro; lo stick gli passa dietro la schiena, nella stessa mano. La mano la cambia dopo, seduto, come in una virata.
- Col gennaker in acqua prima sta in piedi nel pozzetto e tira la vela nella calza, poi torna a sedersi.
- Non si vede: come arriva in fondo sul 29er, il video si ferma a cavallo del bordo. Dal Musto Skiff prendo il resto. E dove tiene lo stick chi si fa raccogliere (*S*): ritto al suo fianco, perche' lo snodo della barra e' li' accanto.

## 14. Risalita
Video: [29er Righting Techniques, 2:32-2:38](https://www.youtube.com/watch?v=II5UqnOrl2I&t=152s), sulla deriva, e [2:21-2:27](https://www.youtube.com/watch?v=II5UqnOrl2I&t=141s), dal bordo. [Capsize a 2 person sailboat, 3:53-4:07](https://www.youtube.com/watch?v=ou3eYAd7JlA&t=233s), da poppa.

| Dove | Gesti, in ordine | Video | Gioco |
|---|---|---|---|
| Sulla deriva, dall'acqua | mani sullo scafo e petto sulla deriva; un ginocchio; accucciato; una mano al bordo e spinge con le gambe; in piedi | 5,2 s | 2,3 s |
| Da poppa, il timoniere | mani sullo specchio; un calcio e il busto e' fuori; **pancia sullo specchio, gambe che battono**; un ginocchio; carponi verso il centro; si siede | 6,5 s | 2,9 s |
| Dal bordo | mani sul bordo; salta di pancia; scivola dentro di testa; una gamba; accucciato | 5,0 s | 2,8 s |

- Nel gioco dura la meta': niente soste e niente seconda spinta. Restano mani, pancia, ginocchio, in piedi.
- Acqua che cola dal corpo e spruzzi alle gambe mentre batte.
- Non si vede: la risalita da poppa su un 29er. Lo specchio e' piu' basso e aperto di quello del video, quindi e' piu' facile (*S*).

---

## Come sono fatte

| Gesti | Dove |
|---|---|
| Virata, strambata, passi, drizza: il gesto intero | `js/mosse.js`, coi dati di `js/mosse_dati.js` |
| Corpo, piedi, mani e scotte in barca, passaggio della randa, cinghie, raffiche | `js/motion.js` |
| Uscita e rientro dal trapezio | `js/trapezio.js` |
| Scuffia, caduta, nuoto, passo del gatto, raddrizzata, risalite | `js/mare.js`, coi dati di `js/acqua_dati.js` |
| Due persone in due metri: ci si scosta per non attraversarsi, lo stick gira attorno ai corpi, e nella scuffia nessuno passa dentro scafo e boma | `js/ingombri.js` |
| Dal gesto alle ossa: gambe, braccia, testa | `js/sailor3d.js` |
| Vestiti: quello che un capo copre si muove con lui, e non lo buca quando ci si piega | `tools/velista/strati.py` |

**Che cosa segue la fisica.** Dove sta il peso, quando si sgancia, quando passa il boma, quanta cima scorre, quanto strada fa chi nuota: il gesto va avanti con quello, non con un orologio suo. Se la barca aspetta, aspetta anche il corpo.

**Che cosa e' misurato** (stessa partita, prima e dopo):

| | Prima | Adesso |
|---|---|---|
| Scatto piu' grande di un punto del corpo in 1/240 s, 17 manovre in barca | 4,3 cm | 1,7 cm |
| Lo stesso, 11 fra scuffie, cadute e risalite | 34,7 cm | 2,8 cm |
| Fra onde di 22 metri, quante volte al minuto un punto del corpo scatta di oltre 2 cm | 130-190 | 0-4 |
| Tremolio: fotogrammi in cui un punto va avanti e indietro di oltre 3 mm, in 45 scene fra mezzo minuto e un minuto | 21.119 | 76 |
| Per quanto due corpi si attraversano di oltre 3 cm, media di 12 manovre | 0,33 s | 0,13 s |
| Per quanto lo stick attraversa un corpo di oltre 3 cm, media di 12 manovre | 2,9 s | 0,2 s |
| In una scuffia, per quanto un corpo passa di oltre 3 cm dentro lo scafo, media di 9 | 5,1 s | 0,7 s |
| In una scuffia, per quanto lo stick attraversa chi timona di oltre 3 cm, media di 9 | 7,9 s | 0,3 s |
| Moto della barca, se a bordo non c'e' il marinaio del computer | | identico, istante per istante |
| Un fotogramma, con una barca e con sei (qui disegna il processore, vale solo il confronto) | 994 e 1229 ms | 1031 e 1223 ms |
| Muovere barca e velisti durante una strambata | 1,2 ms | 1,5 ms |
| Triangoli di prodiere e timoniere | 35.722 e 34.555 | 34.933 e 34.135 |

Quello che resta: per un attimo lo stick contro il bacino o la spalla di chi timona mentre cambia lato, fino a 8 cm, e il braccio che porge la randa contro la gamba del prodiere, fino a 11. Cadendo in acqua, per un paio di decimi una gamba o il busto possono passare dentro il bordo o il boma, fino a 15 cm. Lo misura `node test/movimenti.test.mjs`, a ogni modifica.

**Perche' tremavano.** Il computer regola barra, scotte e pesi trenta volte al secondo, lo schermo ne disegna sessanta: un fotogramma si' e uno no la mano partiva e si fermava. Adesso il disegno segue la media di quei comandi. La fisica non cambia.

**Scelte fatte dove nei video non si vede**
- Rientro dal trapezio: entra per primo il piede di poppa.
- Strambata: il prodiere lascia la scotta vecchia quando la nuova e' in tiro, e in planata guarda la vela.
- Passo del gatto: parte per prima la gamba di poppa, come sul Laser.
- Appesi al bordo: due mani larghe 38 cm, gambe che scalciano, viso verso la coperta.
- Timoniere in acqua a poppa: si tiene allo specchio dalla parte dell'albero, di fianco al timone, che a barca coricata sporge a pelo d'acqua.
- Risalita da poppa: ci si tira su in diagonale verso il centro, dove la coperta e' piatta.
- Chi si fa raccogliere: tiene lo stick ritto al suo fianco, dalla parte di poppa.
