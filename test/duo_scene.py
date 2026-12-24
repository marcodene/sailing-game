# Scene del gioco in due nella pagina vera: due persone simulate premono tasti veri (KeyboardEvent) mentre la partita avanza.
# uso: python3 test/duo_scene.py /tmp/duo/a.json [scene...]; poi PORTA=8160 python3 test/play.py /tmp/duo/a.json. Variabili: L, A = misure della finestra
import json,sys,os
pre="""const v=__v,D=Math.PI/180,$=i=>document.getElementById(i),M=await import('/test/duo_persone.mjs'); v.setQ();
const W=o=>({mean:12,gust:.3,gustFreq:0,lull:.3,lullFreq:0,shift:3,waves:.45,...o});
const via=(g,o={})=>{ Object.assign(v.cfg,{mode:'due',help:o.help||'normale',mate:'esperto',quality:'media',len:o.len||180,wind:W(o.w),seed:o.seed||3}); v.cfg.duo.gioco=g; v.cfg.duo.ruolo=o.inv?{sx:'timoniere',dx:'prodiere'}:{sx:'prodiere',dx:'timoniere'}; v.begin(true); if(o.carta) return; $('due-via').click(); v.hold(true); };
const tasto=(c,su)=>window.dispatchEvent(new KeyboardEvent(su?'keydown':'keyup',{code:c,key:c,bubbles:true,cancelable:true}));
const gente=(piano,o={})=>{ const g={k:v.due.tast,get s(){return v.S},piano:{lato:v.S.b.windSide,twa:46*D,gen:false,trapezio:true,randaAlProdiere:true,aspetta:false,...piano},giu:new Set(),tasto:(c,su)=>tasto(c,su)}; const p={sx:new M.Persona(g,'sx',{rit:.30,seme:14}),dx:new M.Persona(g,'dx',{rit:.34,seme:32}),g}; Object.assign(p.sx,o.sx); Object.assign(p.dx,o.dx); p.vai=(sec,fino)=>{ for(let i=0;i<sec*60&&v.state==='play';i++){ if(o.regia) M.regista(g); p.sx.step(1/60); p.dx.step(1/60); v.tick(1/60); v.due.frame(v.state,1/60); if(fino&&fino(v.S)) break; } return p; }; return p; };
const foto=()=>{ v.model.reset(); v.shot(); for(let i=0;i<6;i++) v.due.frame(v.state,.02); }; const info=()=>{const b=v.S.b;return JSON.stringify({kn:+b.speedKn.toFixed(1),twa:+(b.TWA/D).toFixed(0),heel:+(b.heelLee/D).toFixed(0),trap:+b.trap.toFixed(2),gen:+b.hoist.toFixed(2),holder:b.holder,mode:b.mode,state:v.state,t:+v.S.t.toFixed(0),lampo:v.S.duo?.lampo?.txt,scuffie:v.S.duo?.st.scuffie.length,manovre:v.S.duo?.st.manovre.length})}; const poppa=()=>{ const b=v.S.b; b.psi=(b.w.twd-134*D); b.TWA=134*D; b.u=4; }; """
S={
"duo_menu":"document.querySelector('#oMode [data-v=due]').click(); v.shot(); return 1",
"duo_carta":"via('regata',{carta:1}); v.shot(); v.due.frame(v.state,.02); return 1",
"duo_carta_tasti":"via('regata',{carta:1}); v.shot(); for(const c of ['KeyA','KeyW','Quote','Semicolon','KeyG','ShiftLeft']) tasto(c,true); v.due.frame(v.state,.02); return 1",
"duo_bolina":"via('libera'); const p=gente({}); p.vai(9); foto(); return info()",
"duo_offre":"via('libera'); const p=gente({}); p.vai(8); v.S.duo.randa('prodiere'); p.dx.sordo=true; p.vai(.7); foto(); return info()",
"duo_insieme":"via('libera'); const p=gente({}); p.vai(8); p.g.piano.lato*=-1; p.vai(12,s=>s.duo.lampo&&s.duo.lampo.t<s.duo.t-.25); foto(); return info()",
"duo_lasco":"via('libera',{w:{mean:11.5}}); poppa(); const p=gente({twa:133*D,gen:true}); p.vai(22,s=>s.b.onPlane&&s.b.hoist>.98&&s.t>17); v.S.duo.azione('prodiere','voce'); p.vai(.25); foto(); return info()",
"duo_scuffia":"via('libera',{w:{mean:16}}); const p=gente({}); p.vai(4); p.sx.sordo=p.dx.sordo=true; let y=0; while(v.S.b.mode==='sail'&&y++<200) v.step(.1,{timoniere:{rud:-.4},prodiere:{sheet:1,peso:-1}}); v.step(3.2,{timoniere:{},prodiere:{}}); v.S.duo.azione('prodiere','randa'); v.S.duo.azione('timoniere','voce'); v.step(.2,{timoniere:{},prodiere:{}}); foto(); return info()",
"duo_gatto":"via('libera',{w:{mean:13}}); const p=gente({}); p.vai(6); let n=0; while(n++<300&&!v.S.gattoOra){ v.S.b.extK=-v.S.b.windSide*1500; v.step(1/30,{timoniere:{},prodiere:{}}); } v.step(.10,{timoniere:{},prodiere:{}}); foto(); return info()",
"duo_cambio":"via('cambio'); const p=gente({}); p.vai(3); v.S.duo.scambia(); p.vai(.35); foto(); return info()",
"duo_virate":"via('virate',{inv:1}); const p=gente({}); p.vai(9); foto(); return info()",
"duo_pausa":"via('libera',{inv:1}); const p=gente({}); p.vai(4); foto(); v.act('pause'); v.due.frame(v.state,.02); return 1",
"duo_gara":"via('regata',{seed:4}); const p=gente({},{regia:1}); p.vai(520,s=>s.over); const o=JSON.stringify(v.S.over); v.tick(1.5); v.due.frame(v.state,.02); v.render(.01); return info()+o",
"duo_sei":"via('virate',{seed:4}); const p=gente({}); let k=0; p.vai(200,s=>{ const m=s.duo.M; if(!(p.dx.m.giro)&&!m&&s.b.speedKn>4.6&&s.duo.sfida.via>=0&&p.dx.t>(p.pros||0)){ p.g.piano.lato=-s.b.windSide; p.pros=p.dx.t+3; } return s.over; }); const o=JSON.stringify(v.S.over); v.tick(1.5); v.due.frame(v.state,.02); v.render(.01); return info()+o",
}
names=[n for n in sys.argv[2:]] or list(S); w,h=int(os.environ.get('L',1280)),int(os.environ.get('A',720))
json.dump({"w":w,"h":h,"scenes":[[n,"(async()=>{"+pre+S[n]+" })()",400] for n in names]},open(sys.argv[1],'w'))
