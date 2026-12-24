# Scene in prima persona nella pagina vera: dagli occhi del timoniere e del prodiere, in ogni situazione, con l'acqua che arriva davvero.
# uso: python3 test/occhi.py /tmp/occhi/a.json [scene...]; poi PORTA=8160 python3 test/play.py /tmp/occhi/a.json (le foto vanno in /tmp/s). Variabili: L, A = misure della finestra; Q = media, bassa, piena; TEL=1 telefono
import json,sys,os
pre="""const v=__v,D=Math.PI/180; const P=(o)=>{ Object.assign(v.cfg,{mode:o.mode||'libera',eq:'solo',role:o.role||'timoniere',holder:o.holder||'crew',help:'normale',mate:'esperto',quality:'QUAL'}); v.cfg.wind={mean:o.kn||12,gust:.3,gustFreq:o.g??0,lull:.3,lullFreq:0,shift:3,waves:.45,...(o.onda?{onda:o.onda}:{})}; v.setQ(); v.begin(true); v.hold(true); };
const kb=(a)=>s=>{const b=s.b,e=Math.abs(b.TWA-b.r*.5)-a*D;return {rud:Math.abs(e)>4*D?Math.sign(e)*(Math.sign(b.TWA)||1):0}}; const info=()=>{const b=v.S.b;return JSON.stringify({kn:+b.speedKn.toFixed(1),twa:+(b.TWA/D).toFixed(0),heel:+(b.heelLee/D).toFixed(0),trap:+b.trap.toFixed(2),gen:+b.hoist.toFixed(2),mode:b.mode,mob:b.mob?b.mob.helm.st+'/'+b.mob.crew.st:'',gocce:v.gocce.n,velo:+v.gocce.velo.toFixed(2)})};
// fotogrammi veri senza disegnare: fisica, corpi, occhio, schizzi, gocce
const gira=(sec,inp,f)=>{ const R=v.R,rr=R.render; R.render=()=>{}; try{ for(let i=0;i<Math.round(sec*60);i++){ for(let k=0;k<2;k++) v.S.step(1/120,(typeof inp==='function'?inp(v.S):inp)||{}); if(f) f(v.S,i); v.render(1/60); v.S.ev.length=0; } } finally { R.render=rr; } }; const scatta=()=>{ const w=v.world; for(let i=0;i<3;i++){ w.foam.update(v.R,.4,w.foamTh); w.cA.update(v.R,v.S.b.t+i*.4-.8); } v.render(1/60); v.render(1/60); return info(); };
// il mouse porta lo sguardo dove si vuole: az gradi dal vento (positivi sopravvento), el gradi in su; oppure sul compagno
const verso=(sec,inp,az,el)=>gira(sec,inp,()=>{ const o=v.occhi; if(o.azV===undefined) return; let e=v.S.b.psi+az*D*v.S.b.windSide-o.azV; e-=Math.round(e/6.2832)*6.2832; o.mx+=e*.1; o.my+=(el*D-o.elV)*.1; o.fermo=0; }); const amico=(sec,inp,chi)=>gira(sec,inp,()=>{ const o=v.occhi; if(o.azV===undefined) return; const p=v.model[chi].eye.clone().applyMatrix4(v.model.root.matrixWorld).sub(o.p); let e=Math.atan2(p.x,-p.z)-o.azV; e-=Math.round(e/6.2832)*6.2832; o.mx+=e*.1; o.my+=(Math.atan2(p.y-.32,Math.hypot(p.x,p.z))-o.elV)*.1; o.fermo=0; });
const lasco=(o={})=>{ if(o.pro){ P({kn:o.kn||14,holder:'helm',role:'prodiere',g:o.g}); v.S.ai.goal={mode:'lasco',side:1,twa:130*D,hold:false}; v.S.ask=130*D; v.step(5,{}); } else { P({kn:o.kn||14,holder:'helm',g:o.g}); v.S.b.psi=50*D; v.S.b.TWA=130*D; v.S.b.u=4; v.step(3,kb(130)); } }; const rovescia=()=>{ let y=0; while(v.S.b.mode==='sail'&&y++<240) gira(1/60,s=>{ s.b.p=-1.7*s.b.windSide; return {}; }); }; const su=s=>{ if(s.b.capT>3) s.righting(); return {}; }; v.fp=false; v.forces=false; """.replace('QUAL',os.environ.get('Q','media'))
S={
"oc_leggero":"P({kn:4}); v.step(12,kb(48)); v.fp=true; gira(3,kb(48));",
"oc_bolina_t":"P({kn:13}); v.step(12,kb(45)); v.fp=true; gira(5,kb(45));",
"oc_bolina_p":"P({kn:13,role:'prodiere'}); v.step(14,{}); v.fp=true; gira(5,{});",
"oc_bagnato":"P({kn:20,g:.5}); v.step(9,kb(50)); v.fp=true; gira(9,kb(50));",
"oc_amico":"P({kn:13,holder:'helm'}); v.step(12,kb(45)); v.fp=true; amico(2,kb(45),'crew');",
"oc_dal_trapezio":"P({kn:13,role:'prodiere'}); v.step(14,{}); v.fp=true; amico(2,{},'helm');",
"oc_mani":"P({kn:13,holder:'helm'}); v.step(12,kb(45)); v.fp=true; verso(1.6,kb(45),-20,-48);",
"oc_petto":"P({kn:13,role:'prodiere'}); v.step(14,{}); v.fp=true; verso(1.6,{},-60,-72);",
"oc_dietro":"P({kn:13}); v.step(12,kb(45)); v.fp=true; verso(1.8,kb(45),110,-5);",
"oc_virata_t":"P({kn:12}); v.step(12,kb(45)); v.fp=true; gira(1,kb(45)); let k=0; while(Math.abs(v.S.b.TWA)>3*D&&k++<200) gira(1/60,{rud:1});",
"oc_virata_p":"P({kn:12,role:'prodiere'}); v.step(12,{}); v.fp=true; gira(1,{}); v.S.turnKey(); let k=0; while(Math.abs(v.S.b.TWA)>3*D&&k++<400) gira(1/60,{});",
"oc_passa":"P({kn:11,holder:'helm',role:'prodiere'}); v.step(10,{}); v.fp=true; gira(1,{}); v.S.pass(); gira(.75,{});",
"oc_issa":"lasco({pro:1,kn:12}); v.fp=true; v.S.hoistKey(); gira(1.15,{});",
"oc_gennaker_t":"lasco(); v.S.hoistKey(); v.step(9,kb(130)); v.fp=true; gira(3,kb(130));",
"oc_gennaker_p":"lasco({pro:1}); v.S.hoistKey(); v.step(13,{}); v.fp=true; gira(3,{});",
"oc_planata":"lasco({pro:1,kn:18,g:.5}); v.S.hoistKey(); v.step(8,{}); v.fp=true; gira(10,s=>({fore:s.t<15?-1:0}));",
"oc_strambata":"lasco({pro:1,kn:12}); v.S.hoistKey(); v.step(12,{}); v.fp=true; gira(1,{}); v.S.turnKey(); let k=0; const s0=Math.sign(v.S.b.boom); while(Math.sign(v.S.b.boom)===s0&&k++<600) gira(1/60,{}); gira(.1,{});",
"oc_prua":"P({kn:6,holder:'helm',role:'prodiere'}); v.step(8,{}); v.S.touch('aft'); v.S.b.cmd.aftC=-2; v.step(6,{}); v.fp=true; gira(2,{});",
"oc_onde":"P({kn:28,onda:3}); v.step(6,kb(52)); v.fp=true; gira(8,kb(52));",
"oc_sole":"P({kn:13}); v.step(12,kb(45)); v.fp=true; verso(2,kb(45),(238-v.S.b.psi/D)*v.S.b.windSide,2);",
"oc_secchiata":"P({kn:13}); v.step(12,kb(45)); v.fp=true; gira(1,kb(45)); v.gocce.secchiata(1); gira(.45,kb(45));",
"oc_cade":"P({kn:14,holder:'helm'}); v.step(8,kb(46)); v.fp=true; gira(.5,kb(46)); rovescia(); gira(1.3,{});",
"oc_sotto":"P({kn:14,holder:'helm'}); v.step(8,kb(46)); v.fp=true; gira(.5,kb(46)); rovescia(); let k=0; while(v.gocce.sotto<.9&&k++<300) gira(1/60,{});",
"oc_pelo":"P({kn:14,holder:'helm'}); v.step(8,kb(46)); v.fp=true; gira(.5,kb(46)); rovescia(); let k=0,f=0; while(k++<400){ gira(1/60,{}); const l=v.gocce.linea; if(v.gocce.sotto>.5) f=1; if(f&&l.w&&Math.abs(l.x)<.12) break; }",
"oc_riemerge":"P({kn:14,holder:'helm'}); v.step(8,kb(46)); v.fp=true; gira(.5,kb(46)); rovescia(); let k=0,f=0; while(k++<500){ gira(1/60,{}); if(v.gocce.sotto>.5) f=1; if(f&&v.gocce.velo>.9) break; } gira(.35,{});",
"oc_poppa":"P({kn:14,holder:'helm'}); v.step(8,kb(46)); v.fp=true; gira(.5,kb(46)); rovescia(); gira(5.4,su);",
"oc_deriva":"P({kn:14,holder:'helm',role:'prodiere'}); v.step(8,{}); v.fp=true; gira(.5,{}); rovescia(); gira(9,su);",
"oc_fuori":"P({kn:13}); v.step(12,kb(45)); v.fp=true; gira(3,kb(45)); v.fp=false; gira(1,kb(45));",
}
names=[n for n in sys.argv[2:]] or list(S); tel=os.environ.get('TEL'); w,h=int(os.environ.get('L',844 if tel else 1500)),int(os.environ.get('A',390 if tel else 860))
json.dump({"w":w,"h":h,"mobile":bool(tel),"scenes":[[n,"(()=>{"+pre+S[n]+" return scatta(); })()",300] for n in names]},open(sys.argv[1],'w'))
