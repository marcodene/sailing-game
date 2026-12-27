// Il 29er senza le sue curve messe a mano: stesse vele, stessi pesi, stesse persone, ma scafo e pale dalle formule che valgono per tutte le barche (js/moto.js, carena.js, pale.js). Serve a vedere quanto vanno vicino al 29er di oggi le stesse formule con cui torna l'ILCA: test/classe.test.mjs e docs/BARCA.md
import { S29 } from '../js/barche/29er.js'; import { FORME } from '../js/barche/forme.js';
const { board, rud, scafo, ...resto } = S29;
export const S29F = { ...resto, id: '29er-formule', nome: '29er con le formule', xg: -.10,
  pale: [ { che: 'deriva', x: board.x, alto: -.11, basso: -.99, c: .34, cd0: .0095, sp: .03, attaccata: true, resta: board.resta }, { che: 'timone', x: rud.x, alto: -.05, basso: -.65, c: .208, cd0: .0095, sp: .022, scia: .95 } ], // stessa superficie, stesso allungamento e stessa profondita' del centro di oggi
  scafo: { tipo: 'formule', forma: FORME['29er'], gal: { sf: scafo.gal.sf, sg: scafo.gal.sg } }, rollio: { ...S29.rollio }, imbarda: 140, beccheggio: 250, albero: { ...S29.albero, sezione: .0026 } };
