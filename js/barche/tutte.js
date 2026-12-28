// Le barche che si possono scegliere nel gioco: dal nome alla scheda. Il nome sta nelle impostazioni della partita (Session: o.barca) e della stanza in rete, mai nello stato che viaggia: tutte le barche di una partita sono della stessa classe.
// Per aggiungerne una: la scheda (docs/BARCA.md), una riga qui, il modello da disegnare
import { S29 } from './29er.js';
import { S49 } from './49er.js';
export const SCHEDE = { '29er': S29, '49er': S49 }, BARCHE = Object.keys(SCHEDE);
export const scheda = id => (Object.hasOwn(SCHEDE, id) ? SCHEDE[id] : S29); // un nome che non c'e', o che manca: il 29er
