# Si ascolta la pagina vera. Prima dal vivo: un tocco, il menu, la partenza, lo sparo, la pausa, l'arrivo, il replay, l'interruttore, e che cosa suona in ogni momento. Poi sul nastro (test/orecchio.js): livelli, picchi, buchi, giunture. In rete: due pagine e il servitore vero. uso: PORTA=8125 python3 test/orecchio.py [vivo] [rete] [nastro] [gente]
import asyncio, sys, os, json, base64, subprocess, numpy as np
from scipy.signal import lfilter, butter, sosfiltfilt
from playwright.async_api import async_playwright
P='http://localhost:'+os.environ.get('PORTA','8125'); ok=ko=0
def prova(n,c,d=''):
    global ok,ko
    if c: ok+=1
    else: ko+=1
    print('  ok  ' if c else '  NO  ',n,d,flush=True)
def kw(x,sr): # pesatura K (ITU-R BS.1770)
    f0,G,Q=1681.974450955533,3.999843853973347,.7071752369554196; K=np.tan(np.pi*f0/sr); V=10**(G/20); W=V**.4996667741545416; a=1+K/Q+K*K; y=lfilter([(V+W*K/Q+K*K)/a,2*(K*K-V)/a,(V-W*K/Q+K*K)/a],[1,2*(K*K-1)/a,(1-K/Q+K*K)/a],x,axis=0)
    f0,Q=38.13547087602444,.5003270373238773; K=np.tan(np.pi*f0/sr); a=1+K/Q+K*K; return lfilter([1,-2,1],[1,2*(K*K-1)/a,(1-K/Q+K*K)/a],y,axis=0)
def lufs(x,sr):
    y=kw(x,sr)**2; s=np.cumsum(np.vstack([np.zeros((1,y.shape[1])),y]),0); W,H=int(.4*sr),int(.1*sr); i=np.arange(0,len(x)-W+1,H); L=-.691+10*np.log10(((s[i+W]-s[i])/W).sum(1)+1e-12); L=L[L>-70]
    if not len(L): return -99.
    L=L[L>10*np.log10(np.mean(10**(L/10)))-10]; return round(float(10*np.log10(np.mean(10**(L/10)))),1)
db=lambda v: round(float(20*np.log10(v+1e-9)),1)
def giuntura(x,sr,t,w=.004): # gli acuti nel punto dove il cerchio si chiude, contro quelli dei vicini: uno schiocco si vede qui
    h=sosfiltfilt(butter(4,5000,'hp',fs=sr,output='sos'),x.mean(1)[int((t-.3)*sr):int((t+.3)*sr)]); g=lambda d: np.sqrt(np.mean(h[int((.3+d-w/2)*sr):int((.3+d+w/2)*sr)]**2))+1e-7; v=[g(d) for d in np.arange(-.12,.121,w) if abs(d)>w]; return db(g(0)/max(v))
def buco(x,sr,sotto=-62): # il silenzio piu' lungo, in millesimi
    r=np.sqrt(np.convolve((x**2).mean(1),np.ones(sr//100)/(sr//100),'same')); m=n=0
    for q in (r[::sr//1000]<10**(sotto/20)): n=n+1 if q else 0; m=max(m,n)
    return m

# il primo tocco: quanto si ferma la pagina mentre il pezzo si apre (il disegno e' fermo: qui non c'e' scheda grafica) e dopo quanto si sente
TOCCO=r"""()=>{ const v=__v, M=v.musica; v.hold(true); const G=window.__g={buchi:[],t0:0,suona:0,start:0}; let p=performance.now(); const C=new MessageChannel(); C.port1.onmessage=()=>{ const t=performance.now(); if(G.t0) G.buchi.push(t-p); p=t; if(G.t0&&!G.suona){ M.passo(v.state,v.S,false); if(M.adesso) G.suona=t-G.t0; } if(!G.fine) C.port2.postMessage(0); }; const s=v.snd.start.bind(v.snd); v.snd.start=a=>{ const t=performance.now(); s(a); G.start=Math.max(G.start,performance.now()-t); }; addEventListener('pointerdown',()=>{ G.t0=performance.now(); },{capture:true,once:true}); C.port2.postMessage(0); return M.file.ora?.byteLength; }"""
VIVO=r"""async()=>{ const v=__v, M=v.musica, out=[], sl=ms=>new Promise(r=>setTimeout(r,ms)), fino=async(f,s=90)=>{ const t=performance.now(); while(!f()&&performance.now()-t<s*1000) await sl(40); return !!f(); }; const dico=(n,c,d='')=>out.push([n,!!c,String(d)]);
 const c=v.snd.c, A=c.createAnalyser(); A.fftSize=8192; M.nasce===undefined; const db=()=>{ const x=new Float32Array(8192); A.getFloatTimeDomainData(x); let s=0; for(const q of x) s+=q*q; return 10*Math.log10(s/8192+1e-12); };
 dico('dopo il primo tocco suona il menu',await fino(()=>M.adesso==='menu:ora'),M.adesso); M.mare.connect(A); await sl(3000); dico('e si sente davvero',db()>-60,db().toFixed(1)+' dBFS');
 document.getElementById('bgo').click(); dico('si salpa: la musica della partenza',await fino(()=>M.adesso==='via:via'),M.adesso+' '+v.state); await sl(1500); const s=-v.S.clock, p=M.a?.p; dico('attaccata al conto',Math.abs((30-s)-p)<.4,(30-s).toFixed(2)+' '+(+p).toFixed(2));
 v.tick(-v.S.clock-2.5); dico('dopo un salto del conto ci torna sopra',await fino(()=>M.adesso==='via:via'&&v.S.clock<-.7&&Math.abs(30+v.S.clock-M.a.p)<.4),v.S.clock.toFixed(2)); v.tick(-v.S.clock-.25); dico('allo sparo tace',await fino(()=>v.S.clock>0)&&await fino(()=>!M.adesso),M.adesso+' '+v.S.clock.toFixed(2)); await sl(800); dico('in regata silenzio',db()<-90,db().toFixed(0));
 v.act('pause'); dico('in pausa il giro calmo',await fino(()=>M.adesso==='pausa:molo'),M.adesso); await sl(1500); dico('piano',db()>-75&&db()<-34,db().toFixed(1)); v.act('pause'); dico('si riprende: silenzio',await fino(()=>!M.adesso),M.adesso);
 v.hold(true); const S=v.S; S.pilota(true); let n=0; while(!S.over&&n++<120*1200){ S.step(1/120,{}); S.ev.length=S.msgs.length=0; S.msg=null; } const come=S.over?.posto; S.endT=1.15; v.hold(false); dico('arrivo',await fino(()=>v.state==='end')&&await fino(()=>/^fine:(vinta|piazzata|ultima)$/.test(M.adesso)),M.adesso+' posto '+come); await sl(1200); dico('si sente',db()>-55,db().toFixed(1));
 v.replay.apri(true); dico('nel replay niente musica',v.state==='replay'&&await fino(()=>!M.adesso),v.state+' '+M.adesso); v.replay.esci(); dico('di nuovo al foglio: solo il giro calmo',await fino(()=>M.adesso==='fine:molo'),M.adesso);
 v.toMenu(); const nasc=si=>{ Object.defineProperty(document,'visibilityState',{get:()=>si?'hidden':'visible',configurable:true}); document.dispatchEvent(new Event('visibilitychange')); }; dico('al menu tocca all\'altro pezzo',await fino(()=>M.adesso==='menu:peler'),M.adesso); const q=[...document.querySelectorAll('#x_musica button')]; dico('l\'interruttore c\'e\'',q.length===2,q.map(b=>b.textContent).join()); q[1].click(); dico('spenta tace',await fino(()=>!M.adesso),M.adesso); q[0].click(); dico('riaccesa suona',await fino(()=>M.adesso?.startsWith('menu:')),M.adesso);
 nasc(true); dico('scheda nascosta: silenzio',await fino(()=>!M.adesso),M.adesso); await sl(600); dico('e non riparte',!M.adesso&&db()<-80,db().toFixed(0)); nasc(false); dico('scheda di nuovo davanti: riprende',await fino(()=>M.adesso?.startsWith('menu:')),M.adesso);
 q[1].click(); await sl(500); document.getElementById('bgo').click(); await fino(()=>v.state==='play'); await sl(1500); dico('musica spenta e suono acceso: niente musica, il vento si\'',!M.adesso&&v.snd.out.gain.value>.2,M.adesso+' '+v.snd.out.gain.value.toFixed(2)); q[0].click(); dico('accesa a meta\' del conto entra',await fino(()=>M.adesso==='via:via'),M.adesso); v.toMenu(); await sl(900);
 v.cfg.eq='due'; v.cfg.mode='regata'; v.begin(true); if(!document.getElementById('due-carta').hidden) v.due.via(); dico('in due: la partenza',v.S.duo&&await fino(()=>M.adesso==='via:via'),M.adesso+' '+v.state); v.tick(-v.S.clock+1); dico('in due: allo sparo silenzio',await fino(()=>!M.adesso),M.adesso); v.hold(true); const D=v.S; D.pilota(true); n=0; while(!D.over&&n++<120*1200){ D.step(1/120,{timoniere:{},prodiere:{}}); D.ev.length=D.msgs.length=0; D.msg=null; } D.endT=1.15; v.hold(false); dico('in due: arrivo',await fino(()=>v.state==='end')&&await fino(()=>/^fine:/.test(M.adesso)),M.adesso); v.toMenu(); v.cfg.eq='solo'; v.act('mute'); return out; }"""

async def vivo(p):
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']); c=await b.new_context(locale='it-IT',viewport={'width':420,'height':260}); g=await c.new_page(); er=[]
    await c.add_init_script("localStorage.setItem('ventinove-1',JSON.stringify({visto:{timoniere:1,prodiere:1,due:1},quality:'bassa',mode:'regata',rivali:1,len:180,laps:1,help:'normale'}))")
    g.on('pageerror',lambda e:er.append('PAGINA '+str(e)[:500])); g.on('console',lambda m:er.append(m.type+' '+m.text[:300]) if m.type in ('error','warning') and 'GPU stall' not in m.text and 'ERR_' not in m.text and '404' not in m.text else None)
    await g.goto(P+'/index.html'); await g.wait_for_function("window.__v&&document.getElementById('load').hidden",timeout=200000); prova('prima di un tocco nessun suono',await g.evaluate('!__v.snd.c&&!__v.musica.adesso'))
    print('  ora.mp3:',await g.evaluate("new Promise(r=>{ const k=setInterval(()=>{ if(__v.musica.file.ora!==undefined){ clearInterval(k); r(1); } },100); }).then("+TOCCO+")"),'byte'); await g.mouse.click(3,3); await g.wait_for_function('__g.suona>0',timeout=60000); await g.wait_for_timeout(1500); r=await g.evaluate("()=>{ __g.fine=1; const b=__g.buchi.sort((a,b)=>b-a); __v.hold(false); return [__g.suona,__g.start,b.slice(0,4)]; }"); print('  dal tocco al suono',round(r[0]),'ms; accendere i suoni',round(r[1],1),'ms; fermate piu\' lunghe della pagina',[round(q,1) for q in r[2]],'ms'); prova('il primo tocco non ferma la pagina',r[2][0]<400,r[2][0]); print('  contesto:',await g.evaluate("__v.snd.c?.state+' '+__v.snd.c?.sampleRate"))
    for n,c_,d in await g.evaluate(VIVO): prova(n,c_,d)
    prova('nessun errore nella pagina',not er,er[:4]); await b.close()

async def registratore(p):
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); g=await b.new_page(); g.on('pageerror',lambda e:print('PAGINA',str(e)[:400])); await g.goto(P+'/CREDITS.md')
    async def prendi(js): r=await g.evaluate("async js=>{ const O=await import('/test/orecchio.js'); return await (new Function('O','return ('+js+')'))(O); }",js); x=np.frombuffer(base64.b64decode(r.pop('pcm')),np.int16).reshape(-1,r['can'])/16384.; return r,x
    return b,prendi

async def nastro(p):
    b,prendi=await registratore(p)
    r,x=await prendi("O.scena('via')"); sr=r['sr']; V,M=x[:,:2],x[:,2:4]; A=[(lufs(V[a*sr:(a+5)*sr],sr),lufs(M[a*sr:(a+5)*sr],sr)) for a in range(0,30,5)]; print('  partenza, 12 nodi. Vento e acqua / musica, ogni 5 s:',A); prova('la musica della partenza sta sempre almeno 4 LU sotto a vento e acqua',all(m<v-4 for v,m in A)); prova('e cresce',A[-1][1]>A[0][1]+5); prova('allo sparo si ferma: niente dopo 60 ms',np.abs(M[int(30.03*sr):]).max()<1e-4,db(np.abs(M[int(30.03*sr):]).max())); prova('niente passa il tetto',np.abs(x.sum(1)).max()<1 and np.abs(V+M).max()<.9,db(np.abs(V+M).max())); prova('un solo pezzo, nessun salto',[d[1] for d in r['diario']]==['via:via',None] and not r['salti'],r['diario'])
    r,x=await prendi("O.scena('fine')"); V,M=x[:,:2],x[:,2:4]; print('  arrivo:',[lufs(M[a*sr:(a+4)*sr],sr) for a in range(1,41,4)]); prova('arrivo: tetto',np.abs(V+M).max()<.9,db(np.abs(V+M).max())); prova('arrivo: dal pezzo al giro calmo senza buchi',buco(M[int(1.2*sr):],sr)<60,buco(M[int(1.2*sr):],sr)); t0=r['diario'][0][0]+12+24; prova('il giro calmo si richiude senza schiocchi',giuntura(M,sr,t0)<6,giuntura(M,sr,t0))
    r,x=await prendi("O.scena('menu')"); sr=r['sr']; print('  menu:',lufs(x[:190*sr],sr),'LUFS, poi',r['diario']); prova('menu fra -31 e -24 LUFS',-31<lufs(x[:190*sr],sr)<-24); prova('due giri senza buchi',buco(x[int(1.5*sr):int(192*sr)],sr)<80,buco(x[int(1.5*sr):int(192*sr)],sr)); t0=r['diario'][0][0]+97.95918; prova('il giro si richiude senza schiocchi',giuntura(x,sr,t0)<6,giuntura(x,sr,t0)); prova('poi tocca all\'altro',[d[1] for d in r['diario']]==['menu:ora',None,'menu:peler']); prova('menu: tetto',np.abs(x).max()<.9,db(np.abs(x).max()))
    await b.close()

# in rete: Anna apre la stanza, Bruno entra col codice; il conto alla rovescia lo tiene il servitore
async def rete(p):
    porta=str(int(os.environ.get('PORTA','8125'))+10); s=subprocess.Popen(['node','server/node.mjs'],env={**os.environ,'PORTA':porta},stdout=subprocess.PIPE); s.stdout.readline(); b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']); er=[]
    try:
        async def apri(n,u):
            g=await (await b.new_context(viewport={'width':420,'height':260},locale='it-IT')).new_page(); g.on('pageerror',lambda e:er.append(n+' '+str(e)[:300])); await g.add_init_script("window.__hold=true; if(!localStorage.getItem('ventinove-1')) localStorage.setItem('ventinove-1',JSON.stringify({quality:'bassa',lang:'it',mode:'online',nome:%s}))"%json.dumps(n)); await g.goto(u); await g.wait_for_function("window.__v&&__v.state==='menu'&&__v.online",timeout=240000); return g
        A=await apri('Anna',f'http://127.0.0.1:{porta}/'); await A.locator('.rcasa .rdue button').nth(0).click(); await A.wait_for_selector('.rcodice'); cod=await A.inner_text('.rcodice b'); B=await apri('Bruno',f'http://127.0.0.1:{porta}/#{cod}'); await B.wait_for_selector('.rcodice'); await B.click('[data-f=pronto]'); await A.wait_for_timeout(600); await A.evaluate("__v.online.filo.manda({t:'conf',conf:{conto:15,vento:{mean:12,gust:0,lull:0,shift:0,waves:.3}}})"); await A.wait_for_timeout(400); await A.click('[data-f=via]')
        GIRA="""()=>{ const v=__v, M=v.musica, D=window.__d=[]; let era; setInterval(()=>{ const S=v.S; if(S.flotta.corri&&S.flotta.rete) S.flotta.corri({},performance.now()); for(const e of S.ev||[]) M.sente(e); if(S.ev) S.ev.length=0; M.passo(v.state,S,true); const a=M.adesso; if(a!==era) D.push([+(S.clock||0).toFixed(2),era=a]); },16); v.S.flotta.assente=true; v.S.pilota(true); }"""
        for g in (A,B): await g.wait_for_function("__v.S.flotta.rete&&__v.state==='play'",timeout=60000); await g.evaluate(GIRA)
        await A.wait_for_timeout(9000); await B.evaluate("__v.act('pause')"); await B.wait_for_timeout(1500); m=await B.evaluate("[__v.state,__v.musica.adesso,__v.S.clock]"); prova('in rete, menu di pausa aperto durante il conto: la musica della partenza continua',m[0]=='pause' and m[1]=='via:via' or m[2]>0,m); await B.evaluate("__v.act('pause')"); await A.wait_for_function('__v.S.clock>2',timeout=30000)
        for n,g in (('Anna',A),('Bruno',B)): d=await g.evaluate("[__d,__v.musica.salti||0,__v.S.clock]"); prova(f'in rete {n}: partenza e silenzio allo sparo',[q[1] for q in d[0] if q[1] and not q[1].startswith('menu')]==['via:via'] and d[0][-1][1] is None and abs(d[0][-1][0])<.2,d)
        prova('in rete nessun errore',not er,er[:3])
    finally: await b.close(); s.terminate()

# la gente: ogni modo di farsi sentire dalle barche a sessanta metri, poi una partenza e un arrivo di circolo e di un mondiale
async def gente(p):
    b,prendi=await registratore(p); forte=lambda x,sr: max(lufs(x[i:i+int(.6*sr)],sr) for i in range(0,len(x)-int(.6*sr),int(.2*sr)))
    r,x=await prendi("O.scena('modi')"); sr=r['sr']; V=lufs(x[:,:2],sr)
    for i,n in enumerate(('onda','urlo','incita','ooh','bravi','festa','arriva','cortese')): g=x[i*8*sr:(i+1)*8*sr,4:6]; f=forte(g,sr); prova(f'{n}: si sente, e resta dietro alla barca',V-12<f<V+(3 if n=='festa' else 1.5),(round(f,1),V))
    prova('gente: niente passa il tetto',np.abs(x[:,:2]+x[:,4:6]).max()<.95,db(np.abs(x[:,:2]+x[:,4:6]).max()))
    for q in (1,3):
        r,x=await prendi("O.scena('via',{sec:12,gente:true,S:()=>O.regata({pubblico:%d},26)})"%q); f=forte(x[4*sr:8*sr,4:6],sr); v=lufs(x[4*sr:8*sr,:2],sr); prova(f'livello {q}: allo sparo un\'onda di voci',v-13<f<v+4,(f,v)); prova(f'livello {q}: prima dello sparo e dopo dieci secondi silenzio',np.abs(x[:int(3.8*sr),4:6]).max()<.02 and np.abs(x[11*sr:,4:6]).max()<.02)
    await b.close()

async def main():
    async with async_playwright() as p:
        q=sys.argv[1:] or ['vivo','rete','nastro','gente']
        if 'vivo' in q: print('dal vivo'); await vivo(p)
        if 'rete' in q: print('in rete'); await rete(p)
        if 'nastro' in q: print('sul nastro'); await nastro(p)
        if 'gente' in q: print('la gente'); await gente(p)
    print(f'\n{ok} superati, {ko} falliti'); sys.exit(1 if ko else 0)
asyncio.run(main())
