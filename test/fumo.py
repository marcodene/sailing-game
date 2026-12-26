# giro veloce di tutta la pagina a schermo piccolo: ogni modalita' parte, avanza e si disegna senza errori
import asyncio, sys, json, os
from playwright.async_api import async_playwright
JS="""async()=>{ const v=__v, out=[], T0=performance.now(); const prova=async(n,f)=>{ try{ await f(); out.push(n+' ok'); }catch(e){ out.push(n+' ERRORE '+(e.stack||e).toString().slice(0,300)); } };
 v.hold(true); v.cfg.quality='bassa'; v.setQ();
 const go=(o)=>{ Object.assign(v.cfg,o); v.begin(true); v.hold(true); v.step(1.2,()=>({})); v.shot(); };
 for(const ui of ['ess','det']) for(const role of ['timoniere','prodiere']) { await prova('libera '+role+' '+ui,()=>go({ui,mode:'libera',role,holder:'crew'})); await prova('regata '+role+' '+ui,()=>go({ui,mode:'regata',role})); }
 v.cfg.ui='ess'; for(const mode of ['libera','regata']) await prova('in due '+mode,()=>{ v.cfg.eq='due'; v.cfg.mode=mode; v.begin(true); if(document.getElementById('due-carta').hidden) throw new Error('manca la carta dei tasti'); v.due.via(); v.hold(true); if(!v.S.duo) throw new Error('non sono in due'); v.step(1.2,()=>({timoniere:{},prodiere:{}})); v.shot(); }); v.cfg.eq='solo'; v.cfg.mode='libera';
 await prova('flotta',()=>{ go({mode:'regata',role:'timoniere',rivali:10,laps:1,len:110,ui:'ess'}); for(let i=0;i<14;i++) v.render(.016); const F=v.flotta.filter(q=>q&&q.viva); if(v.S.altri.length!==10||F.length!==10) throw new Error(v.S.altri.length+' barche, '+F.length+' modelli'); if(F.filter(q=>q.piena).length>2) throw new Error('troppi modelli interi'); if(!/11/.test(document.getElementById('race').textContent)) throw new Error('la barra non dice di quanti'); });
 await prova('arrivo con dieci avversari',()=>{ const S=v.S; S.pilota(true); let n=0; while(!S.me.done&&n++<900) v.step(.5,{}); if(!S.me.done) throw new Error('non arriva'); v.finish(); let k=0; while(v.folla.resto&&k++<4000) v.render(.016); const L=[...document.querySelectorAll('#eclas li')]; if(L.length!==11) throw new Error(L.length+' righe'); if(v.folla.resto) throw new Error('la classifica non finisce'); if(L.some(l=>/…|undefined|NaN/.test(l.textContent))) throw new Error(L.map(l=>l.textContent).join(' ')); });
 await prova('chi sono',()=>{ v.toMenu(); v.hold(true); const b=document.getElementById('avvb'); b.click(); if(document.querySelectorAll('#avvl li').length!==10) throw new Error('non sono dieci'); b.click(); v.cfg.mode='libera'; v.cfg.rivali=5; v.cfg.len=260; });
 await prova('scuffia',()=>{ go({mode:'libera',role:'timoniere'}); let n=0; while(n++<400&&v.S.b.mode==='sail'){ v.S.b.extK=-v.S.b.windSide*1500; v.step(1/30,{}); } v.S.b.extK=0; for(let i=0;i<12;i++){ v.step(3,{}); if(i===2) v.S.righting(); v.shot(); } out.push('dopo la scuffia: '+v.S.b.mode); });
 await prova('danni',()=>{ go({mode:'libera'}); const Q=v.S.b; Q.dn.colpo(-.5,.88,0,-1,600,false,Q.ev); Q.dn.strappa('main',1,.7,'carico',Q.ev); Q.dn.palo=1; Q.dn.ver++; v.step(1,{}); v.shot(); v.act('ripara'); v.step(.5,{}); v.shot(); });
 await prova('pausa',()=>{ v.act('pause'); v.act('pause'); v.act('keys'); v.act('cam'); v.step(.3,{}); v.shot(); v.act('cam'); v.act('forces'); v.shot(); v.act('forces'); });
 await prova('menu',()=>{ v.toMenu(); v.hold(true); v.render(.016); });
 return out.join('\\n')+'\\n'+Math.round((performance.now()-T0)/1000)+' s'; }"""
async def main(w,h,mob):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
        c=await b.new_context(locale=os.environ.get('LINGUA','it-IT'),viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob); await c.add_init_script('window.__hold=1'); g=await c.new_page(); er=[]
        g.on('pageerror',lambda e:er.append('PAGINA '+str(e)[:600])); g.on('console',lambda m:er.append(m.type+' '+m.text[:400]) if m.type in ('error','warning') and 'GPU stall' not in m.text and 'ERR_' not in m.text and '404' not in m.text else None)
        await g.goto('http://localhost:'+os.environ.get('PORTA','8125')+'/index.html'); await g.wait_for_function("window.__v&&document.getElementById('load').hidden",timeout=120000); r=await g.evaluate(JS); print('\n'.join(x for x in r.split('\n') if os.environ.get('TUTTO') or not x.endswith(' ok'))); print(len([x for x in r.split('\n') if x.endswith(' ok')]),'ok;','errori:',er[:8]); await b.close()
asyncio.run(main(int(sys.argv[1]) if len(sys.argv)>1 else 400,int(sys.argv[2]) if len(sys.argv)>2 else 225,len(sys.argv)>3))
