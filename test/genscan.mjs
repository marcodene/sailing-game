import { steady } from './probe.mjs';
for (const twa of [128,136,142]) for(const kn of [9,13]) { console.log('twa',twa,'kn',kn,[.15,.2,.25,.3,.35,.4,.45,.5,.55,.6].map(s=>{const g=steady({kn,twa,gen:true,sg:s,T:50});return s+':'+g.u+'('+g.curl.split(',')[2]+')'}).join(' '), 'adv', (g=>g.u+' s'+g.s+' c'+g.curl)(steady({kn,twa,gen:true,T:50}))); }
