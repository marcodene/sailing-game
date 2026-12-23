import { steady } from './probe.mjs';
const s = r => `${r.u.toFixed(1)} kn heel ${r.h} pl ${r.pl} push ${Math.round(r.psh)} need ${Math.round(r.nd)} ${r.cap}`;
console.log('BOLINA'); for (const kn of [8, 10, 12, 14, 16, 18, 20]) for (const twa of [44, 50, 56]) console.log(kn, twa, '| dislocamento', s(steady({ kn, twa })), '| planata', s(steady({ kn, twa, plan: true })));
console.log('TRAVERSO senza gennaker'); for (const kn of [8, 12, 16]) for (const twa of [90, 115]) console.log(kn, twa, '|', s(steady({ kn, twa })), '|', s(steady({ kn, twa, plan: true })));
console.log('GENNAKER'); for (const kn of [6, 8, 10, 12, 15, 18]) for (const twa of [125, 135, 145]) console.log(kn, twa, '|', s(steady({ kn, twa, gen: true })), '|', s(steady({ kn, twa, gen: true, plan: true })));
