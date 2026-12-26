# giro veloce di tutta la pagina a schermo piccolo: ogni modalita' parte, avanza e si disegna senza errori
import asyncio, sys, json, os
from playwright.async_api import async_playwright
JS="""async()=>{ const v=__v, out=[], T0=performance.now(); const prova=async(n,f)=>{ try{ await f(); out.push(n+' ok'); }catch(e){ out.push(n+' ERRORE '+(e.stack||e).toString().slice(0,300)); } };
 v.hold(true); v.cfg.quality='bassa'; v.setQ();
 const go=(o)=>{ Object.assign(v.cfg,o); v.begin(true); v.hold(true); v.step(1.2,()=>({})); v.shot(); };
 for(const ui of ['ess','det']) for(const role of ['timoniere','prodiere']) { await prova('libera '+role+' '+ui,()=>go({ui,mode:'libera',role,holder:'crew'})); await prova('regata '+role+' '+ui,()=>go({ui,mode:'regata',role})); }
 v.cfg.ui='ess'; for(const mode of ['libera','regata']) await prova('in due '+mode,()=>{ v.cfg.eq='due'; v.cfg.mode=mode; v.begin(true); if(document.getElementById('due-carta').hidden) throw new Error('manca la carta dei tasti'); v.due.via(); v.hold(true); if(!v.S.duo) throw new Error('non sono in due'); v.step(1.2,()=>({timoniere:{},prodiere:{}})); v.shot(); }); v.cfg.eq='solo'; v.cfg.mode='libera';
 await prova('scuffia',()=>{ go({mode:'libera',role:'timoniere'}); let n=0; while(n++<400&&v.S.b.mode==='sail'){ v.S.b.extK=-v.S.b.windSide*1500; v.step(1/30,{}); } v.S.b.extK=0; for(let i=0;i<12;i++){ v.step(3,{}); if(i===2) v.S.righting(); v.shot(); } out.push('dopo la scuffia: '+v.S.b.mode); });
 await prova('danni',()=>{ go({mode:'libera'}); const Q=v.S.b; Q.dn.colpo(-.5,.88,0,-1,600,false,Q.ev); Q.dn.strappa('main',1,.7,'carico',Q.ev); Q.dn.palo=1; Q.dn.ver++; v.step(1,{}); v.shot(); v.act('ripara'); v.step(.5,{}); v.shot(); });
 await prova('pausa',()=>{ v.act('pause'); v.act('pause'); v.act('keys'); v.act('cam'); v.step(.3,{}); v.shot(); v.act('cam'); v.act('forces'); v.shot(); v.act('forces'); });
 const rivedi=(fine)=>{ const S=v.S, b=S.b, foto=()=>[b.x,b.y,b.psi,b.phi,b.u,b.t,S.t,S.b===b,S.altri.length].join(), prima=foto(), st=v.state, r=v.replay; if(!r.apri(fine)) throw new Error('il replay non si apre'); if(v.state!=='replay') throw new Error('stato '+v.state); for(let i=0;i<8;i++){ v.act('cam'); v.render(r.avanza(.03)); } r.indietro(-3); v.render(r.avanza(.03)); r.momento(-1); r.momento(1); r.velocita(); v.render(r.avanza(.03)); r.esci(); if(v.state!==st) throw new Error('non torna: '+v.state); if(v.S!==S||foto()!==prima) throw new Error('partita diversa dopo il replay'); };
 await prova('rivedi',()=>{ go({mode:'regata',role:'timoniere'}); v.step(5,{}); v.act('pause'); if(document.getElementById('pvedi').hidden) throw new Error('manca Rivedi'); rivedi(); v.act('pause'); v.step(.3,{}); });
 await prova('rivedi in due',()=>{ v.cfg.eq='due'; v.cfg.mode='libera'; v.begin(true); v.due.via(); v.hold(true); v.step(5,()=>({timoniere:{},prodiere:{}})); v.act('pause'); rivedi(); v.cfg.eq='solo'; });
 await prova('menu',()=>{ v.toMenu(); v.hold(true); v.render(.016); });
 return out.join('\\n')+'\\n'+Math.round((performance.now()-T0)/1000)+' s'; }"""
async def main(w,h,mob):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
        c=await b.new_context(locale=os.environ.get('LINGUA','it-IT'),viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob); await c.add_init_script('window.__hold=1'); g=await c.new_page(); er=[]
        g.on('pageerror',lambda e:er.append('PAGINA '+str(e)[:600])); g.on('console',lambda m:er.append(m.type+' '+m.text[:400]) if m.type in ('error','warning') and 'GPU stall' not in m.text and 'ERR_' not in m.text and '404' not in m.text else None)
        await g.goto('http://localhost:'+os.environ.get('PORTA','8125')+'/index.html'); await g.wait_for_function("window.__v&&document.getElementById('load').hidden",timeout=120000); r=await g.evaluate(JS); print('\n'.join(x for x in r.split('\n') if os.environ.get('TUTTO') or not x.endswith(' ok'))); print(len([x for x in r.split('\n') if x.endswith(' ok')]),'ok;','errori:',er[:8]); await b.close()
asyncio.run(main(int(sys.argv[1]) if len(sys.argv)>1 else 400,int(sys.argv[2]) if len(sys.argv)>2 else 225,len(sys.argv)>3))
