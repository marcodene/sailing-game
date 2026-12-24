# misura i movimenti: piedi che scivolano, gambe tirate, mani lontane dalla presa, giunture che scattano, testa contro il boma
import asyncio, sys, json
import importlib.util; spec=importlib.util.spec_from_file_location('seq','test/seq.py'); q=importlib.util.module_from_spec(spec); spec.loader.exec_module(q)
from playwright.async_api import async_playwright
JS="""(sec)=>{ const v=__v, m=v.model, P=m.people, dt=1/30, R={}; const K=(k,x,why)=>{ const o=R[k]||(R[k]={max:0,n:0,over:0,at:''}); o.n++; if(x>o.max){o.max=x;o.at=why;} }; let last=null; const V=m.helm.eye; let yr={h:0,c:0}, ly={h:0,c:0}, dir={h:0,c:0}, ext={h:0,c:0}, rev={h:0,c:0}, big=[];
 for(let i=0;i<sec*30;i++){ const S=v.S, b=S.b; if(window.ctl) window.ctl(S,i*dt); v.step(dt,window.F||{}); if(b.mode!=='sail'||!P.helm.ok){ last=null; continue; } const now={}, at=`${(i*dt).toFixed(2)}s y${b.helmY.toFixed(2)}/${b.crewY.toFixed(2)} tr${b.trap.toFixed(2)}${b.trapPhase} twa${(b.TWA*57.3).toFixed(0)} g${b.hoist.toFixed(1)}`;
  for(const [n,C] of [['h',P.helm],['c',P.crew]]){ const s=C.s; for(const e of ['L','R']){ now[n+'knee'+e]=s.knees[e].clone(); now[n+'elb'+e]=s.elbows[e].clone(); now[n+'mano'+e]=s.hands[e].clone(); now[n+'piede'+e]=s.sole[e].clone(); K('presa_'+n, C.h[e].t>=1?s.err[e]:0, e+C.h[e].id+' '+at); const j=C.jointOf(e,C.q.hip), L=j.distanceTo(C.f[e].p); K('gamba_'+n, Math.max(0,L-s.leg), e+' on'+C.f[e].on+' '+at); if(C.f[e].on&&!C.f[e].edge){ now[n+'pianta'+e]=C.f[e].p.clone(); } }
   now[n+'testa']=s.top.clone(); now[n+'bacino']=C.q.hip.clone(); const y=n==='h'?b.helmY:b.crewY, d=Math.sign(y-ly[n]); if(Math.abs(y-ly[n])>.002){ if(dir[n]&&d!==dir[n]){ const A=Math.abs(y-ext[n]); if(A>.25){rev[n]++;} ext[n]=y;} dir[n]=d; } ly[n]=y;
   // testa e boma: distanza dal tubo quando il boma le passa vicino
   const T=s.top, bx=T.x-m.boom.position.x, L=-bx/Math.cos(b.boom); if(L>.1&&L<2.25){ const bz=Math.sin(b.boom)*L, dz=Math.abs(T.z-bz); if(dz<.16) K('boma_'+n, Math.max(0,T.y-1.25), at); } }
  if(last) for(const k in now) if(last[k]){ const sp=now[k].distanceTo(last[k])/dt; if(k.includes('pianta')) K('scivola', sp*dt, k+' '+at); else { K('vel_'+k.slice(1).replace(/[LR]$/,''), sp, k+' '+at); if(sp>7) big.push(k+' '+sp.toFixed(1)+' '+at); } } last=now; }
 const o={}; for(const k in R) o[k]=+R[k].max.toFixed(3)+' | '+R[k].at; o.inversioni=rev; o.passi=[P.helm.steps,P.crew.steps]; o.scatti=big.slice(0,8); return o; }"""
async def main(names):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
        c=await b.new_context(viewport={'width':200,'height':120}); await c.add_init_script('window.__hold=1'); pg=await c.new_page(); er=[]; pg.on('pageerror',lambda e:er.append(str(e)[:500]))
        await pg.goto('http://localhost:'+__import__('os').environ.get('PORTA','8125')+'/index.html'); await pg.wait_for_function("window.__v&&document.getElementById('load').hidden",timeout=100000)
        for nm,js,sec in names:
            await pg.evaluate("(()=>{window.F=null;window.done=0;window.ctl=null;"+q.pre+js+"; const W=v.world; W.update=()=>{}; })()"); r=await pg.evaluate(JS,sec); print('==',nm); [print('  ',k,v) for k,v in r.items()]
        print(er[:5]); await b.close()
S=q.S
T="window.F=s=>{const b=s.b; const T=Math.floor(s.b.t/9)%2?1:-1; const e=wrap(b.w.twd-T*46*D-b.psi); return {rud:Math.max(-.9,Math.min(.9,e*2.2-b.r*.8))}}".replace('wrap','((a)=>Math.atan2(Math.sin(a),Math.cos(a)))')
A=[('virate 13 nodi',"P({kn:13}); v.step(2,kb(45)); "+T,60),('virate 7 nodi',"P({kn:7,holder:'helm'}); v.step(2,kb(45)); "+T,50),('bolina raffiche',"P({kn:12,g:1,l:.6}); window.F=kb(46)",50),
 ('poppa e strambate',S['gennaker'].split("v.S.hoistKey()")[0]+"v.S.hoistKey(); window.F={}; window.ctl=(s,t)=>{ if(Math.floor(t/12)!==Math.floor((t-1/30)/12)&&t>10) s.turnKey(); if(Math.abs(t-50)<.02) s.hoistKey(); }",62)]
asyncio.run(main([a for a in A if len(sys.argv)<2 or any(x in a[0] for x in sys.argv[1:])]))
