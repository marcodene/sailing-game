// Un filo a parte per il server di casa (node.mjs): rifa' le regate del giorno una alla volta, senza fermare le stanze
import { parentPort } from 'node:worker_threads';
import { rifai } from '../js/giorno.js';
let coda = Promise.resolve(); parentPort.on('message', ({ id, p }) => { coda = coda.then(async () => { try { const { t, fermo, nastro } = await rifai(p); parentPort.postMessage({ id, r: { t, fermo, nastro } }); } catch (e) { parentPort.postMessage({ id, e: String(e?.message || e) }); } }); });
