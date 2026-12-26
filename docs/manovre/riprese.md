# Video di riferimento: quali gesti e come filmarli

Servono due cose diverse: video in acqua per l'ordine dei gesti e i tempi, video a terra per ricavare il movimento.

**Aggiornamento.** Ordine e tempi di tutte le manovre ci sono gia': vengono da video pubblici, vedi le [schede](schede.md). Le tue riprese servono a sostituire i movimenti fatti a mano. Le piu' utili sono quattro, perche' nessun archivio libero le ha: trapezio, cinghie, scotte, drizza.

## Per la prova: uscita al trapezio
### A terra, barca ferma (per il movimento)
Barca armata sul carrello e legata a terra. Una o due persone tengono il lato opposto per tutta la prova: il prodiere fuori al trapezio la rovescia.

1. Telefono su treppiede, fermo. Mai a mano, mai in movimento.
2. Due posizioni, a 5-6 m. **A**: di fianco, sopravvento, perpendicolare alla barca, a 1,2 m da terra. **B**: di tre quarti da poppa, sopravvento, a 1,6 m. Con un telefono solo si ripete tutto dalla seconda posizione.
3. 60 fotogrammi al secondo (120 se c'e'), 1080p o 4K, obiettivo 1x e non il grandangolo, stabilizzazione spenta, fuoco ed esposizione bloccati.
4. Tutto il corpo nell'inquadratura per tutto il gesto, piedi compresi. Nessuno davanti.
5. Meglio il prodiere da solo in campo: BlendCap segue una persona sola.
6. Cinque uscite e cinque rientri. Due secondi fermi prima e dopo ognuno. Un battito di mani all'inizio, se i telefoni sono due.
7. Vestiti aderenti, di colore diverso dallo scafo. Nastro colorato sulla mano e sul piede di prua.
8. Sei pezzi di nastro sulla barca, ben visibili: le due lande delle sartie, base dell'albero, punta della prua, i due spigoli dello specchio. Con le distanze fra loro in centimetri. Servono per allineare il 29er 3D a quello del video.

### In acqua (per ordine e tempi)
Da un gommone a 5-10 m, sopravvento e un po' a poppa, bolina con 10-15 nodi. 60 fotogrammi al secondo, barca ed equipaggio interi. Cinque uscite e cinque rientri. Qui la camera si puo' muovere.

## Per le altre manovre, dopo la prova
Stesse regole. A terra dove si puo', in acqua per i tempi.

| Gesto | Dove | Da vedere bene |
|---|---|---|
| Rientro dal trapezio | terra e acqua | quale piede entra per primo, quando si sgancia |
| Virata, con il prodiere da trapezio a trapezio | acqua, da poppa e da prua | piedi sul fondo, passaggio sotto il boma, cambio di mano allo stick |
| Strambata | acqua, da poppa | mani al boma o alla scotta, piedi |
| Cinghie | terra, di fianco | piedi sotto la cinghia, bacino, busto |
| Scotte: randa e fiocco | terra, da vicino | mani una sull'altra, lunghezza di ogni bracciata |
| Passaggio della randa | terra e acqua | chi lascia per primo, dove si incontrano le mani |
| Issata e ammainata del gennaker | terra e acqua | numero di bracciate, piedi, dove guarda il prodiere |
| Passo del gatto | acqua | da dove si scavalca il bordo, mani, primo piede sulla deriva |
| Scuffia e caduta | acqua | come lasciano la barca, mani, entrata in acqua |
| Nuoto | acqua, anche in piscina con il giubbino | bracciata, testa, gambe |
| Raddrizzata | acqua, da prua e di lato | mani alla cima, piedi sulla deriva, quanto si appendono |
| Risalita a bordo | acqua, da poppa | mani, ginocchio o pancia, ordine dei due |

## Che cosa mandare
- File originali, non passati da WhatsApp. Il modello del telefono, per ricostruire la prospettiva.
- La conferma che chi si vede e' d'accordo a usare il suo movimento nel gioco. Per i minorenni serve quella dei genitori.
- Volti, nomi e numeri velici restano fuori: del video uso solo il movimento.

## Estrarre il movimento
- [BlendCap](https://github.com/Arcomade/BlendCap): Windows o Linux, consigliata una scheda NVIDIA da almeno 6 GB. Una persona alla volta. Esce un file BVH.
- [Kinesia](https://github.com/flyaurelien/kinesia): Linux e una scheda NVIDIA da circa 32 GB. Segue piu' persone. Vuole la camera ferma e i piedi visibili.
- Il BVH si allinea poi allo scafo, e mani e piedi si correggono con l'IK.
