# Il telefono: tutto quello che sul computer si fa coi tasti, la rotella e il mouse, fatto solo con le dita e guardando che cosa succede in acqua. Dita vere (Input.dispatchTouchEvent, anche tre insieme), telefono in piedi e coricato, timoniere e prodiere, 29er e 49er.
# telefono.py [parti]   parti: comandi casi lezione menu fogli misure parole vita scimmia (nessuna: tutte)   PORTA=8125   MISURE=390x844,844x390 solo quegli schermi   LINGUA=de-DE   TUTTO=1 scrive anche le righe buone   SOLO='390x844 49er prodiere' una combinazione sola dei comandi   FOTO=cartella
# RETE=http://127.0.0.1:8181 (npm run locale, o PORTA=8181 node server/node.mjs) aggiunge la parte «rete»: un telefono e un computer nella stessa stanza, e un telefono e un computer sulla stessa barca
import asyncio, json, os, random, sys, time
from playwright.async_api import async_playwright
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync']
BASE = os.environ.get('URL') or 'http://localhost:' + os.environ.get('PORTA', '8125'); RETE = os.environ.get('RETE'); FOTO = os.environ.get('FOTO'); LINGUA = os.environ.get('LINGUA', 'it-IT')
PARTI = ['comandi', 'casi', 'lezione', 'menu', 'fogli', 'misure', 'parole', 'vita', 'scimmia']; SCHERMI = (os.environ.get('MISURE') or '390x664,375x629,375x548,360x640,414x715,430x740,412x839,390x844+59+0+34+0,430x932+59+0+34+0,375x667,844x342+0+47+21+47,812x325+0+44+21+44,932x380+0+59+21+59,667x331,802x293,640x360,844x390+0+59+21+59,932x430+0+59+21+59,667x375,820x1180,1180x820').split(',') # quello che si vede davvero: nel browser con le sue barre, a tutto schermo, e fra parentesi di piu' i margini della tacca (sopra, destra, sotto, sinistra)
def schermo(d): w, h = map(int, d.split('+')[0].split('x')); return w, h, [int(x) for x in d.split('+')[1:]] or None
bene = male = 0
def va(c, n, i=''):
    global bene, male
    if c: bene += 1
    else: male += 1
    if not c or os.environ.get('TUTTO'): print(('  ok   ' if c else '  NO   ') + n, i if i != '' else '', flush=True)

# ---------- dita ----------
class Dita: # quelle che toccano adesso: numero del dito -> dove sta
    def __init__(s, cdp): s.c = cdp; s.g = {}
    async def _m(s, tipo, P): await s.c.send('Input.dispatchTouchEvent', {'type': tipo, 'touchPoints': P})
    def _p(s): return [{'x': x, 'y': y, 'id': i, 'radiusX': 12, 'radiusY': 12, 'force': 1} for i, (x, y) in s.g.items()]
    async def giu(s, i, x, y): s.g[i] = (x, y); await s._m('touchStart', s._p())
    async def muovi(s, i, x, y, passi=4):
        x0, y0 = s.g[i]
        for k in range(1, passi + 1): s.g[i] = (x0 + (x - x0) * k / passi, y0 + (y - y0) * k / passi); await s._m('touchMove', s._p())
    async def su(s, i): # nel touchEnd si elenca chi si alza, non chi resta
        q = s.g.pop(i, None)
        if q: await s._m('touchEnd', [{'x': q[0], 'y': q[1], 'id': i}] if s.g else [])
    async def via(s): # il sistema se le riprende tutte: una telefonata
        if s.g: s.g = {}; await s._m('touchCancel', [])
    async def tocca(s, x, y, i=0): await s.giu(i, x, y); await s.su(i)

# ---------- nella pagina ----------
AIUTI = r"""()=>{ const v=__v, D=Math.PI/180, $=i=>document.getElementById(i); let P=null; const T=window.__t={};
 T.pronto=(async()=>{ const m=n=>import(new URL('js/'+n+'.js',location.href)); P=await m('ponte'); const {cadeInMare}=await m('inacqua'),{alMondo}=await m('cavo'); T.getta=chi=>{ const b=v.S.b,p=alMondo(b,chi==='crew'?-.8:-1.4,1.6*b.windSide,.2),s=Math.sin(b.psi),c=Math.cos(b.psi); cadeInMare(b,chi,p[0],p[1],b.u*s*.8,b.u*c*.8); }; })();
 T.stato=()=>{ const S=v.S,b=S.b; return {state:v.state,role:S.role,aftH:b.aftH,aftC:b.aftC,helm:b.helmPos,crew:b.crewPos,trap:b.trap,trapH:b.trapH,trapPhase:b.trapPhase,w:b.windSide,man:Object.keys(S.manual).filter(k=>S.manual[k]),lato:!!S.pesoLato,tu:!!S.pesoTu,rud:b.cmd.rud,main:b.cmd.main,sMain:b.sMain,jib:b.cmd.jib,sJib:b.sJib,gen:b.cmd.gen,sGen:b.sGen,out:b.out,vang:b.vang,cun:b.cun,der:b.der,mode:b.mode,holder:b.holder,hoist:b.hoist,genSu:!!b.cmd.gen_up,farf:!!b.cmd.farf,ask:S.ask,twa:Math.abs(b.TWA)/D,psi:b.psi,tec:S.ai.tec,orbx:v.orb.x,orby:v.orb.y,orbz:v.orb.z,cfg:{sound:v.cfg.sound,vis:v.cfg.vis,aiuto:v.cfg.aiuto},tune:document.body.classList.contains('tune'),uomo:{helm:!!b.uomo.helm,crew:!!b.uomo.crew},io:{...S.inp,corpi:undefined},msg:S.msg?.txt||''}; };
 // vento fermo, e la barca gia' all'andatura che serve
 T.gioca=async o=>{ await T.pronto; const {twa=0,gen=false,sec=3,vento=11,...c}=o; if(c.barca&&c.barca!=='29er') await v.prepara(c.barca,true); if(v.state!=='menu') v.toMenu(); Object.assign(v.cfg,{mode:'libera',regata:'flotta',role:'timoniere',holder:'crew',help:'normale',mate:'esperto',ui:'ess',barca:'29er',percorso:'bastone',luogo:'garda',rivali:3,laps:1,len:180,aiuto:true,danni:true,vis:7,visto:{timoniere:1,prodiere:1},preset:'mio',auto:undefined},c); v.cfg.wind=v.cfg.mio={nome:'',mean:vento,gust:0,lull:0,gustFreq:0,lullFreq:0,shift:0,waves:.3}; v.begin(true); for(let i=0;i<4000&&v.state!=='play';i++) await new Promise(r=>setTimeout(r,20)); v.hold(true); const S=v.S,b=S.b, mira=a=>s=>{ const q=s.b,e=Math.abs(q.TWA)-q.r*q.windSide*.5-a*D; return {rud:Math.abs(e)>3*D?Math.sign(e)*(Math.sign(q.TWA)||1)*.8:0}; };
  if(twa){ b.psi+=(Math.abs(b.TWA)-twa*D)*b.windSide; b.TWA=twa*D*b.windSide; b.u=4; if(S.role==='prodiere'){ S.ai.goal.mode=twa>95?'lasco':'bolina'; S.ai.goal.twa=twa*D; } v.step(sec,mira(twa)); if(gen){ S.hoistKey(); v.step(9,mira(twa)); } } else v.step(sec,{}); v.S.msgs.length=0; return T.stato(); };
 T.passa=s=>{ v.tick(s); };
 // dove sono io sul ponte, in pixel della pagina, e quanti pixel fa un metro
 T.io=()=>{ const r=document.querySelector('#tP canvas').getBoundingClientRect(),Z=P.area(v.S,r.width,r.height),c=P.corpo(v.S.b,P.mio(v.S)); return c?[r.left+Z.X(c.y),r.top+Z.Y(c.x),Z.k]:null; };
 T.posto=q=>{ const e=document.querySelector(q); if(!e||!e.getClientRects().length) return null; const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,s=document.elementFromPoint(x,y); return [x,y,r.width,r.height,!!s&&(s===e||e.contains(s))]; };
 // un punto del lago dove non c'e' niente da toccare
 T.lago=(d=0)=>{ for(const [a,b] of [[.5,.42],[.45,.5],[.55,.36],[.35,.45],[.6,.5],[.5,.3]]) { const x=innerWidth*a,y=innerHeight*b; if([0,d,-d].every(k=>document.elementFromPoint(x+k,y)===$('c'))) return [x,y]; } return null; };
 // Quanto e' grande il posto dove il dito prende ogni cosa da toccare, se sta tutta nello schermo, se al centro c'e' lei, se due si pestano. sa: i margini della tacca. info: quello che si legge e basta, che non deve finire sotto a un comando
 T.misura=(o={})=>{ const W=innerWidth,H=innerHeight,su=o.root?document.querySelector(o.root):document,R=[]; if(!su) return {n:0,R:['manca '+o.root]};
  const vede=e=>{ if(!e.getClientRects().length||!e.checkVisibility()) return false; for(let q=e;q&&q!==document;q=q.parentElement){ const s=getComputedStyle(q); if(s.visibility==='hidden'&&q===e||+s.opacity<.06) return false; } return true; };
  const nome=e=>(e.id?'#'+e.id:'.'+String(e.className||e.tagName).split(' ')[0])+(e.dataset.v?`[${e.dataset.v}]`:e.dataset.r?`[r=${e.dataset.r}]`:e.dataset.k?`[${e.dataset.k}${e.dataset.d}]`:'')+'«'+(e.textContent||e.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ').slice(0,22)+'»';
  const scorre=e=>{ for(let q=e.parentElement;q&&q!==document.body;q=q.parentElement) if(/(auto|scroll)/.test(getComputedStyle(q).overflowY)&&q.scrollHeight>q.clientHeight+2) return q; return null; };
  const Q=[...su.querySelectorAll('button,input,select,summary,a[href],.pad,#rep .l')].filter(e=>vede(e)&&!e.disabled&&getComputedStyle(e).pointerEvents!=='none');
  for(const e of Q){ const sc=scorre(e); if(sc) e.scrollIntoView({block:'center',inline:'nearest'}); const r=e.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,pr=[],mio=(x,y)=>{ const t=document.elementFromPoint(x,y); return !!t&&(t===e||e.contains(t)||t.tagName==='LABEL'&&t.contains(e)); };
   if(!mio(cx,cy)){ const t=document.elementFromPoint(cx,cy); pr.push('coperto da '+(t?nome(t):'niente')); } else { let l=0,d=0,s=0,g=0; while(l<24&&mio(cx-l-1,cy)) l++; while(d<24&&mio(cx+d+1,cy)) d++; while(s<24&&mio(cx,cy-s-1)) s++; while(g<24&&mio(cx,cy+g+1)) g++; if(l+d+1<43) pr.push('largo '+(l+d+1)); if(s+g+1<43) pr.push('alto '+(s+g+1)+' (il riquadro '+Math.round(r.height)+')'); }
   if(r.left<-.5||r.right>W+.5) pr.push('esce di lato '+Math.round(r.left)+'..'+Math.round(r.right)); if(!sc&&(r.top<-.5||r.bottom>H+.5)) pr.push('esce sopra o sotto '+Math.round(r.top)+'..'+Math.round(r.bottom)); const S=o.sa; if(S&&!sc&&(r.left<S.left-.5||r.right>W-S.right+.5||r.top<S.top-.5||r.bottom>H-S.bottom+.5)) pr.push('sotto la tacca o la barra');
   if(pr.length) R.push(nome(e)+' '+[r.left,r.top,r.width,r.height].map(Math.round).join(',')+': '+pr.join('; ')); }
  const sopra=(p,q)=>{ const w=Math.min(p.right,q.right)-Math.max(p.left,q.left),h=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top); return w>1.5&&h>1.5?Math.round(w)+'x'+Math.round(h):''; }, B=Q.filter(e=>!scorre(e)&&!e.closest('#rep .l')).map(e=>[e,e.getBoundingClientRect()]);
  for(let i=0;i<B.length;i++) for(let j=i+1;j<B.length;j++){ const [a,p]=B[i],[b,q]=B[j]; if(a.contains(b)||b.contains(a)) continue; const k=sopra(p,q); if(k) R.push(nome(a)+' e '+nome(b)+' si pestano per '+k); }
  for(const s of o.info||[]) for(const e of document.querySelectorAll(s)) { if(!vede(e)||!(e.textContent.trim()||e.tagName==='CANVAS')) continue; const r=e.getBoundingClientRect(); if(r.left<-1||r.right>W+1||r.top<-1||r.bottom>H+1) R.push(s+' esce dallo schermo '+[r.left,r.top,r.right,r.bottom].map(Math.round)); for(const [b,q] of B){ if(b.contains(e)) continue; const k=sopra(r,q); if(k) R.push(s+'«'+e.textContent.trim().slice(0,24)+'» sotto '+nome(b)+' per '+k); } }
  const F=(o.info?['#lege','#kn','#spd span','#nav dl','#race','#map','#rosa','#gust','#danni','#top','#act',...(document.body.classList.contains('tune')?[]:['#trim'])]:[]).map(s=>[s,document.querySelector(s)]).filter(([s,e])=>e&&vede(e)&&e.offsetWidth&&(e.textContent.trim()||e.tagName==='CANVAS')&&(s!=='#trim'||e.querySelector('canvas,b'))).map(([s,e])=>[s,e.getBoundingClientRect(),e]); for(let i=0;i<F.length;i++) for(let j=i+1;j<F.length;j++){ if(F[i][2].contains(F[j][2])) continue; const k=sopra(F[i][1],F[j][1]); if(k) R.push(F[i][0]+' e '+F[j][0]+' si coprono per '+k); }
  return {n:Q.length,R}; };
 // parole che escono dal loro pulsante o dal loro riquadro
 T.scritte=root=>{ const w=document.createTreeWalker(document.querySelector(root),NodeFilter.SHOW_TEXT),L=new Set(); let x; while((x=w.nextNode())){ const t=x.nodeValue.trim(),p=x.parentElement; if(!t||!p.checkVisibility()||!p.getClientRects().length) continue; const s=getComputedStyle(p); if(s.visibility==='hidden') continue; const B=p.closest('button,.pad,.tr,#race,#aiuto,#msg,#lez,#nav dl,.rordine,#danni li')||null; if(!B) continue; const R=document.createRange(); R.selectNodeContents(x); const b=B.getBoundingClientRect(); for(const r of R.getClientRects()){ if(r.width<1) continue; const d=Math.max(r.right-b.right,b.left-r.left),e=Math.max(r.bottom-b.bottom,b.top-r.top); if(d>1.5||e>6) L.add((B.id||B.className)+'«'+t.slice(0,30)+'» esce di '+Math.round(Math.max(d,e))); if(r.right>innerWidth+1||r.left<-1) L.add('fuori dallo schermo: '+t.slice(0,30)); } if(p.scrollWidth>p.clientWidth+2&&s.overflowX!=='visible'&&p.clientWidth) L.add('tagliata: '+t.slice(0,30)); } const N=[...document.querySelectorAll('#trim .tr')].filter(e=>e.checkVisibility()&&e.getClientRects().length); for(const r of N){ const a=r.querySelector('b').getBoundingClientRect(),q=r.querySelector('em'); const R=document.createRange(); R.selectNodeContents(r.querySelector('b')); const z=R.getBoundingClientRect(); if(q.checkVisibility()&&getComputedStyle(q).visibility!=='hidden'&&z.right>q.getBoundingClientRect().left+1&&Math.abs(z.top-q.getBoundingClientRect().top)<12) L.add('si toccano: '+r.textContent.trim().slice(0,30)); } return [...L]; };
 return T.pronto; }"""

class Tel:
    async def apri(s, p, w, h, init='', url=None, tacca=None, dpr=1, **ctx):
        s.b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS); s.er = []; s.w, s.h = w, h
        s.x = await s.b.new_context(**{'locale': LINGUA, 'viewport': {'width': w, 'height': h}, 'has_touch': True, 'is_mobile': True, 'device_scale_factor': dpr, **ctx}); await s.x.add_init_script('window.__hold=1;' + init); s.g = await s.x.new_page()
        s.g.on('pageerror', lambda e: s.er.append('PAGINA ' + str(e)[:500])); s.g.on('console', lambda m: s.er.append(m.type + ' ' + m.text[:300]) if m.type in ('error', 'warning') and not any(q in m.text for q in ('GPU stall', 'ERR_', '404', 'preload')) else None)
        await s.g.goto(url or BASE + '/index.html'); await s.g.wait_for_function("window.__v&&document.getElementById('load').hidden", timeout=200000); s.cdp = await s.x.new_cdp_session(s.g); s.d = Dita(s.cdp); await s.js(AIUTI); await s.js("()=>{__v.hold(true);__v.cfg.sound=false;__v.cfg.quality='bassa';__v.setQ()}"); await s.taccato(tacca); return s
    async def taccato(s, q): # la tacca, l'orologio e la barra di casa di un iPhone: sopra, destra, sotto, sinistra
        s.sa = dict(zip(('top', 'right', 'bottom', 'left'), q)) if q else None; await s.cdp.send('Emulation.setSafeAreaInsetsOverride', {'insets': {**s.sa, **{k + 'Max': v for k, v in s.sa.items()}} if q else {}})
    async def misura(s, w, h): s.w, s.h = w, h; await s.g.set_viewport_size({'width': w, 'height': h}); await s.g.wait_for_timeout(220)
    async def js(s, f, a=None): return await s.g.evaluate(f, a)
    async def stato(s): return await s.js('()=>__t.stato()')
    async def passa(s, sec, n=1):
        for _ in range(n): await s.js('s=>__t.passa(s)', sec / n)
    async def tocca(s, q, i=5): # un pulsante, col dito: torna falso se li' sopra c'e' qualcos'altro
        p = await s.js('q=>__t.posto(q)', q)
        if not p: return False
        await s.d.tocca(p[0], p[1], i); return p[4]
    async def tira(s, q, dx, dy, sec, i=0): # si trascina un cursore e lo si tiene
        x, y = (await s.js('q=>__t.posto(q)', q))[:2]; await s.d.giu(i, x, y); await s.d.muovi(i, x + dx, y + dy); await s.passa(sec); await s.d.su(i)
    async def corpo(s, avanti, dritta, sec, i=1): # ci si trascina sul ponte, metri
        p = await s.js('()=>__t.io()')
        if not p: return False
        await s.d.giu(i, p[0], p[1]); await s.d.muovi(i, p[0] + dritta * p[2], p[1] - avanti * p[2], 6); await s.passa(sec); await s.d.su(i); return True
    async def vedi(s, n, root, info=None):
        r = await s.js('o=>__t.misura(o)', {'root': root, 'sa': s.sa, 'info': info or []}); va(not r['R'], f'{s.w}x{s.h} {n}: {r["n"]} cose da toccare', '; '.join(r['R'][:6])); await s.foto(n)
    async def foto(s, n):
        if FOTO: await s.g.screenshot(path=f'{FOTO}/{n}_{s.w}x{s.h}.jpg'.replace(' ', '_'), type='jpeg', quality=85)
    async def chiudi(s, n): va(not s.er, n + ': nessun errore nella pagina', s.er[:4]); await s.b.close()

# ---------- in acqua: ogni comando, col dito, e che cosa ha fatto ----------
async def comandi(p):
    t = await Tel().apri(p, 390, 844)
    for w, h in ((390, 844), (844, 390)):
        await t.misura(w, h)
        for barca in ('29er', '49er'):
            for ruolo in ('timoniere', 'prodiere'):
                    if os.environ.get('SOLO', '') in f'{w}x{h} {barca} {ruolo}': await uno(t, f'{w}x{h} {barca} {ruolo}: ', barca, ruolo)
    await t.chiudi('comandi')
async def uno(t, n, barca, ruolo):
    helm = ruolo == 'timoniere'; o = {'barca': barca, 'role': ruolo, 'holder': 'helm' if helm else 'crew'}; G = lambda **q: t.js('o=>__t.gioca(o)', {**o, **q}); lungo, lato, filo = ('aftH', 'helm', 'trapH') if helm else ('aftC', 'crew', 'trap')
    # timone, o rotta da chiedere. Il cursore va da una parte e dall'altra e lasciato torna in mezzo
    a = await G(twa=60)
    if helm:
        await t.tira('#tL', 70, 0, .35); b = await t.stato(); await t.tira('#tL', -70, 0, .7); c = await t.stato(); va(b['rud'] > a['rud'] + .05 and c['rud'] < b['rud'] - .1, n + 'timone a destra e a sinistra', (a['rud'], b['rud'], c['rud']))
        await t.d.giu(0, *(await t.js("()=>__t.posto('#tL')"))[:2]); await t.d.muovi(0, t.d.g[0][0] + 14, t.d.g[0][1]); await t.passa(.3); p1 = (await t.stato())['io'].get('rudAbs') or 0; await t.d.muovi(0, t.d.g[0][0] + 70, t.d.g[0][1]); await t.passa(.3); p2 = (await t.stato())['io'].get('rudAbs') or 0; await t.d.su(0); va(0 < p1 < .3 < p2, n + 'timone poco e tanto', (p1, p2))
    else:
        for v, q in ((70, 'a destra'), (-70, 'a sinistra')): a = await G(twa=60); await t.tira('#tL', v, 0, 2.5); b = await t.stato(); va(a['ask'] is None and b['ask'] is not None and (b['ask'] - a['twa'] / 57.3) * -v * a['w'] > .02, n + 'chiede di girare ' + q, (a['ask'], b['ask'], a['w']))
    # la scotta che si ha in mano
    a = await G(twa=60); await t.tira('#tR', 0, 60, .5); b = await t.stato(); await t.tira('#tR', 0, -60, .9); c = await t.stato(); va(b['main'] < a['main'] - .08 and c['main'] > b['main'] + .08, n + 'randa: lasca e cazza', (a['main'], b['main'], c['main']))
    a = await G(twa=60); await t.tira('#tR', 0, 12, .5); b = await t.stato(); va(0 < a['main'] - b['main'] < .12, n + 'randa: un filo', (a['main'], b['main']))
    if not helm:
        a = await G(twa=60, holder='helm'); await t.tira('#tR', 0, 60, .5); b = await t.stato(); await t.tira('#tR', 0, -60, .9); c = await t.stato(); va(b['jib'] < a['jib'] - .08 and c['jib'] > b['jib'] + .08, n + 'a mani libere: fiocco lasca e cazza', (a['jib'], b['jib'], c['jib']))
        a = await G(twa=130, gen=True, holder='helm'); await t.tira('#tR', 0, 60, .5); b = await t.stato(); await t.tira('#tR', 0, -60, .9); c = await t.stato(); va(a['hoist'] > .9 and b['gen'] < a['gen'] - .08 and c['gen'] > b['gen'] + .08, n + 'gennaker: lasca e cazza', (a['hoist'], a['gen'], b['gen'], c['gen']))
    # il peso: avanti, indietro, dentro, fuori. Si prende solo quello che si trascina
    a = await G(twa=60); await t.corpo(-.8, 0, 1.3); b = await t.stato(); va(b[lungo] > a[lungo] + .5 and 'aft' in b['man'] and not b['lato'], n + 'verso poppa, e solo quello', (a[lungo], b[lungo], b['man'])); await t.corpo(1.3, 0, 1.7); c = await t.stato(); va(c[lungo] < b[lungo] - .6, n + 'verso prua', (b[lungo], c[lungo]))
    a = await G(twa=60); await t.corpo(0, -.8 * a['w'], 3.2); b = await t.stato(); va((a[lato] - b[lato]) * a['w'] > .5 and b['lato'], n + 'dentro', (a[lato], b[lato])); await t.corpo(0, .8 * a['w'], 2.4); c = await t.stato(); va((c[lato] - b[lato]) * a['w'] > .4, n + 'fuori', (b[lato], c[lato]))
    if not helm or barca == '49er': a = await G(twa=60); await t.corpo(0, -1.2 * a['w'], 3.5); await t.corpo(0, 2.2 * a['w'], 4); b = await t.stato(); va(b[filo] > .7, n + 'oltre il bordo: al trapezio', b[filo])
    if barca == '29er': a = await G(twa=60, holder='helm'); p = await t.js('()=>__t.io()'); await t.d.giu(1, p[0], p[1]); await t.d.muovi(1, p[0], p[1] - 3.4 * p[2], 8); await t.passa(4); await t.d.su(1); b = await t.stato(); va(b['aftC'] < -1.6, n + 'prodiere davanti all’albero', (a['aftC'], b['aftC'])); await t.corpo(-1.5, 0, 2) if not helm else None
    a = await G(twa=60); await t.corpo(-.6, 0, .8); b = await t.stato(); k = await t.tocca('#tauto'); await t.passa(.3); c = await t.stato(); await t.tocca('#tauto'); await t.passa(.3); d = await t.stato(); va(k and b['tu'] and not c['tu'] and d['tu'], n + 'AUTO: il peso al computer, e di nuovo a me', (b['tu'], c['tu'], d['tu']))
    # i pulsanti, mentre l'altro pollice tiene il timone
    async def premi(q, sec, con=True):
        if con: x, y = (await t.js("()=>__t.posto('#tL')"))[:2]; await t.d.giu(0, x, y); await t.passa(.05)
        k = await t.tocca(q); await t.passa(sec)
        if con: await t.d.su(0)
        return k
    a = await G(twa=60); k = await premi('#bpass', 2.2); b = await t.stato(); await premi('#bpass', 2.2); c = await t.stato(); va(k and b['holder'] != a['holder'] and c['holder'] == a['holder'], n + 'passa e riprende la randa', (a['holder'], b['holder'], c['holder']))
    a = await G(twa=60, vento=8); L = [a['trapPhase']]; k = True # fuori puo' averlo gia' mandato il computer: allora il primo tocco lo conferma, come il tasto T
    for _ in range(3): k = await premi('#btrap', 2.6) and k; L.append((await t.stato())['trapPhase'])
    va(k and 'in' in L[1:] and any(x != 'in' for x in L[1:]), n + 'trapezio: fuori e dentro', L)
    a = await G(twa=125, holder='helm', sec=10 if helm else 3); k = await premi('#bgen', 9); # col timoniere il computer lo issa da se': si aspetta che sia su
    b = await t.stato(); await premi('#bgen', 9); c = await t.stato(); va(k and b['genSu'] != a['genSu'] and c['genSu'] == a['genSu'] and abs(b['hoist'] - b['genSu']) < .1 and abs(c['hoist'] - c['genSu']) < .1, n + 'issa e ammaina il gennaker', (a['hoist'], b['hoist'], c['hoist']))
    if not helm: a = await G(twa=48, sec=5); k = await premi('#bturn', 9); b = await t.stato(); va(k and b['w'] == -a['w'], n + 'chiede la virata', (a['w'], b['w']))
    a = await G(twa=60); k = await premi('#brole', .3); b = await t.stato(); await premi('#brole', .3); c = await t.stato(); va(k and b['role'] != ruolo and c['role'] == ruolo, n + 'cambia ruolo e torna', (b['role'], c['role']))
    # le regolazioni: − e + tenuti premuti
    a = await G(twa=60); k = await t.tocca('#btune'); await t.passa(.1); va(k and (await t.stato())['tune'], n + 'si apre Regola'); righe = await t.js("()=>[...document.querySelectorAll('#trim .pm button')].filter(b=>b.getClientRects().length&&+b.dataset.d>0).map(b=>b.dataset.k)"); attese = {'out', 'vang', 'cun', 'der'} if helm else {'jib', 'cun', 'der'}; va(attese <= set(righe), n + 'ci sono tutte le regolazioni', righe)
    for r in righe:
        c0 = await t.stato(); esiti = []
        for d in ('-1', '1'):
            q = f'#trim .pm button[data-k={r}][data-d="{d}"]'; await t.js("q=>document.querySelector(q).scrollIntoView({block:'nearest'})", q); x = await t.js('q=>__t.posto(q)', q); await t.d.giu(2, x[0], x[1]); await t.passa(.8); await t.d.su(2); await t.passa(.1); c1 = await t.stato(); esiti.append(c1[r] - c0[r]); c0 = c1
        va(esiti[0] < -.03 and esiti[1] > .03 and r in c0['man'], n + 'regola ' + r, [round(e, 2) for e in esiti])
    k = await t.tocca('#tutti'); await t.passa(.2); b = await t.stato(); va(k and not [m for m in b['man'] if m != 'main'], n + 'tutto in automatico', b['man']); k = await t.tocca('#tchiudi'); va(k and not (await t.stato())['tune'], n + 'si chiude Regola')
    # la vista: girare attorno, avvicinare, rimettere dritta, dagli occhi
    a = await G(twa=60); x, y = await t.js('()=>__t.lago(60)') or (0, 0); await t.d.giu(3, x, y); await t.d.muovi(3, x + 60, y + 10); await t.js('()=>{__v.tick(.05);__v.render(.016)}'); await t.d.su(3); b = await t.stato(); va(abs(b['orbx'] - a['orbx']) > .05, n + 'un dito sul lago: ci si guarda attorno', (a['orbx'], b['orbx']))
    await t.d.giu(3, x - 15, y); await t.d.giu(4, x + 15, y); await t.d.muovi(4, x + 55, y); await t.js('()=>{__v.tick(.05);__v.render(.016)}'); await t.d.su(4); await t.d.su(3); c = await t.stato(); va(c['orbz'] < b['orbz'] - .02 or c['orbz'] > b['orbz'] + .02, n + 'due dita: si avvicina', (b['orbz'], c['orbz']))
    await t.g.wait_for_timeout(450); await t.d.tocca(x, y, 3); await t.g.wait_for_timeout(90); await t.d.tocca(x, y, 3); d = await t.stato(); va(d['orbx'] == 0 and d['orbz'] == 1, n + 'due colpetti: la vista torna dritta', (d['orbx'], d['orbz']))
    k = await t.tocca('#bcam'); await t.js('()=>{__v.tick(.05);__v.render(.016)}'); p1 = await t.js('()=>[__v.C.fp,__v.occhi.mx]'); await t.d.giu(3, x, y); await t.d.muovi(3, x + 60, y); await t.js('()=>{__v.tick(.05);__v.render(.016);__v.render(.016)}'); await t.d.su(3); p2 = await t.js('()=>[__v.C.fp,__v.occhi.mx]'); await t.tocca('#bcam'); await t.js('()=>{__v.tick(.05);__v.render(.016)}'); p3 = await t.js('()=>[__v.C.fp]'); va(k and p1[0] and p2[1] != p1[1] and not p3[0], n + 'dagli occhi, girando la testa, e di nuovo fuori', (p1, p2, p3))
    # la pausa: quello che coi tasti e' una lettera
    a = await G(twa=60); k = await t.tocca('#bpause'); b = await t.stato(); va(k and b['state'] == 'pause', n + 'pausa')
    for f, leggi in (('mute', "()=>__v.cfg.sound"), ('vento', "()=>__v.cfg.vis"), ('tec', "()=>__v.S.ai.tec"), ('forces', "()=>__v.S.forze")):
        await t.js("q=>document.querySelector(q).scrollIntoView({block:'center'})", f'#paltro [data-f={f}]'); q0 = await t.js(leggi); k = await t.tocca(f'#paltro [data-f={f}]'); q1 = await t.js(leggi); va(k and q0 != q1 and await t.js('()=>__v.state') == 'pause', n + 'dalla pausa: ' + f, (q0, q1))
    q0 = await t.js("()=>__v.cfg.aiuto"); await t.js("()=>document.getElementById('pcons').scrollIntoView({block:'center'})"); k = await t.tocca('#pcons'); va(k and await t.js("()=>__v.cfg.aiuto") != q0, n + 'dalla pausa: consigli'); await t.tocca('#pcons')
    cose = await t.js("()=>[...document.querySelectorAll('#phelp [data-a]')].map(b=>[b.dataset.a,b.dataset.r])"); giusti = 0
    for x, r in cose:
        q = f'#phelp [data-a="{x}"][data-r="{r}"]'; await t.js("q=>document.querySelector(q).scrollIntoView({block:'center'})", q); f0 = await t.js("([a,r])=>!!__v.S.dati.fisso(a,r||undefined)", [x, r]); k = await t.tocca(q); f1 = await t.js("([a,r])=>!!__v.S.dati.fisso(a,r||undefined)", [x, r]); await t.tocca(q); giusti += k and f1 != f0 and await t.js("([a,r])=>!!__v.S.dati.fisso(a,r||undefined)", [x, r]) == f0
    va(cose and giusti == len(cose), n + 'dalla pausa: ogni comando si da’ al computer e si riprende', (giusti, len(cose)))
    await t.js("()=>document.querySelector('#paltro [data-f=role]').scrollIntoView({block:'center'})"); k = await t.tocca('#paltro [data-f=role]'); b = await t.stato(); va(k and b['state'] == 'play' and b['role'] != ruolo, n + 'dalla pausa: cambia ruolo', (b['state'], b['role'])); await t.tocca('#bpause'); await t.js("()=>document.getElementById('presume').scrollIntoView({block:'center'})"); k = await t.tocca('#presume'); va(k and (await t.stato())['state'] == 'play', n + 'riprende')
    # tre dita insieme, un dito che scivola fuori, il sistema che se le riprende
    if helm:
        a = await G(twa=60); L, Rr, P = (await t.js("()=>__t.posto('#tL')")), (await t.js("()=>__t.posto('#tR')")), (await t.js('()=>__t.io()')); await t.d.giu(0, L[0], L[1]); await t.d.giu(1, Rr[0], Rr[1]); await t.d.giu(2, P[0], P[1]); await t.d.muovi(0, L[0] + 40, L[1]); await t.d.muovi(1, Rr[0], Rr[1] + 50); await t.d.muovi(2, P[0], P[1] + .7 * P[2]); await t.passa(.6); b = await t.stato(); va(b['rud'] > a['rud'] + .02 and b['main'] < a['main'] - .05 and b['aftH'] > a['aftH'] + .3, n + 'tre dita insieme: timone, scotta e peso', (b['rud'], b['main'], b['aftH']))
        await t.d.muovi(0, L[0] + 40, L[1] - 130); await t.passa(.3); va(((await t.stato())['io'].get('rudAbs') or 0) > .05, n + 'il pollice scivola fuori dal timone e lo tiene lo stesso'); await t.d.via(); await t.passa(.2); c = await t.stato(); va(not c['io'].get('rudAbs') and not c['io'].get('sheet') and not await t.js("()=>document.querySelectorAll('.pad.giu').length"), n + 'tolte dal sistema: i cursori tornano al loro posto')
        x, y = (await t.js("()=>__t.posto('#tR')"))[:2]; await t.d.giu(1, x, y); await t.d.muovi(1, x, y + 50); await t.passa(.2); await t.misura(t.h, t.w); await t.passa(.3); c = await t.stato(); await t.js("()=>dispatchEvent(new Event('orientationchange'))"); await t.passa(.2); d = await t.stato(); await t.d.via(); va(d['state'] == 'play' and not d['io'].get('sheet'), n + 'girato il telefono la partita va avanti, e nessun comando resta premuto', (c['io'].get('sheet'), d['io'].get('sheet'))); await t.misura(t.h, t.w)

# ---------- quello che capita ----------
async def casi(p):
    t = await Tel().apri(p, 390, 844); G = lambda **q: t.js('o=>__t.gioca(o)', q)
    for w, h in ((390, 844), (844, 390)):
        await t.misura(w, h); n = f'{w}x{h} '
        # scuffia: si aspetta il pulsante e la si raddrizza
        await G(role='timoniere'); await t.js("()=>{const v=__v;let k=0;while(k++<900&&v.S.b.mode==='sail'){v.S.b.extK=-v.S.b.windSide*1500;v.step(1/30,{});}v.S.b.extK=0;let q=0;while(q++<40&&document.getElementById('bright').hidden)v.tick(.5)}"); b = await t.stato(); k = await t.tocca('#bright'); await t.passa(.5); q = await t.js('()=>!!__v.S.b.wantR||__v.S.b.mode!=="capsized"'); va(b['mode'] == 'capsized' and k and q, n + 'dopo la scuffia: raddrizza', (b['mode'], k, q))
        # il passo del gatto, nel momento in cui si puo'
        for _ in range(8): # dura un attimo, e non ogni volta che ci si rovescia
            await G(role='prodiere'); r = await t.js("()=>{const v=__v;let k=0;while(k++<900&&!v.S.gattoOra&&v.S.b.mode==='sail'){v.S.b.extK=-v.S.b.windSide*1500;v.step(1/60,{});}v.S.b.extK=0;for(let i=0;i<4;i++)v.tick(1/60);return [v.S.gattoOra,document.getElementById('bgat').hidden]}")
            if r[0] and not r[1]: break
        if r[0]: k = await t.tocca('#bgat'); await t.passa(.1); va(k and await t.js('()=>!!__v.S.b.gat'), n + 'passo del gatto', (r, k))
        else: va(False, n + 'passo del gatto: non e’ mai arrivato il momento', r)
        # farfalla: si apre e si chiude dallo stesso pulsante
        await G(role='timoniere', twa=172, vento=8, sec=9); r = await t.js("()=>{const v=__v,D=Math.PI/180,m=s=>{const b=s.b,e=Math.abs(b.TWA)-172*D;return {rud:Math.abs(e)>2*D?Math.sign(e)*(Math.sign(b.TWA)||1)*.6:0}};let i=0;while(i++<40&&!v.S.farfOra)v.step(.5,m);v.tick(.1);return !!v.S.farfOra}"); k = await t.tocca('#bfarf'); await t.passa(.6); a = await t.stato(); k2 = await t.tocca('#bfarf'); await t.passa(.4); b = await t.stato(); va(r and k and a['farf'] and k2 and not b['farf'], n + 'farfalla: si apre e si chiude', (r, k, a['farf'], k2, b['farf']))
        # tecnica al lasco: dal pannello
        await G(role='timoniere', holder='helm', twa=130, gen=True); a = await t.stato(); await t.tocca('#btune'); await t.passa(.2); k = await t.tocca('#btec'); await t.passa(.1); b = await t.stato(); va(k and a['tec'] != b['tec'], n + 'tecnica al lasco', (a['tec'], b['tec'])); await t.tocca('#tchiudi')
        # danni: si ripara
        await G(role='timoniere'); await t.js("()=>{const v=__v,Q=v.S.b;Q.dn.strappa('main',1,.7,'carico',Q.ev);Q.dn.colpo(-.5,.88,0,-1,600,false,Q.ev);v.step(1,{});v.tick(.2)}"); k = await t.tocca('#brip'); await t.passa(.3); va(k and not await t.js("()=>__v.S.b.dn.elenco().length"), n + 'ripara la barca', k)
        # in acqua: si nuota coi due cursori, e a schermo c'e' scritto
        await G(role='timoniere'); r = await t.js("()=>{const v=__v,b=v.S.b;__t.getta('helm');v.tick(.3);return [!!b.uomo.helm,document.querySelector('#tL span').textContent,document.querySelector('#tR span').textContent]}")
        if r[0]: await t.tira('#tL', 60, 0, .3); a = await t.js('()=>__v.S.b.uomo.helm?.gira'); await t.d.giu(0, *(await t.js("()=>__t.posto('#tR')"))[:2]); await t.d.muovi(0, t.d.g[0][0], t.d.g[0][1] - 60); await t.passa(.2); f = await t.js('()=>__v.S.b.uomo.helm?.forza'); await t.d.su(0); va(r[1] == r[2] and f == 1, n + 'in acqua: si nuota', (r, a, f))
        # senza timone: scotte e peso tengono la rotta
        await G(role='timoniere', holder='helm', twa=80); await t.js("()=>{const b=__v.S.b;b.dn.timone=1;b.dn.ver++;b.noRud=true;__v.tick(.4)}"); L = await t.js("()=>[document.querySelector('#tL span').textContent,document.querySelector('#tR span').textContent]"); a = await t.stato(); await t.tira('#tL', 70, 0, .5); await t.tira('#tR', 0, 60, .5); b = await t.stato(); va(L[0] != L[1] and (b['jib'] != a['jib'] or b['io'].get('jib')) and b['main'] != a['main'], n + 'timone rotto: fiocco, randa e peso', (L, a['jib'], b['jib'], a['main'], b['main']))
        # una sfida: riprova subito, dal pulsante in alto
        await t.js("()=>{__v.toMenu();__v.cfg.mode='sfide';__v.cfg.sfide.sel='partenza';__v.begin(true)}"); await t.g.wait_for_function("__v.state==='play'", timeout=60000); await t.js("()=>{__v.hold(true);__v.tick(1)}"); s0 = await t.js("()=>{window.__s0=__v.S;return document.getElementById('bcapo').hidden}"); k = await t.tocca('#bcapo'); await t.g.wait_for_timeout(200); await t.js("()=>__v.hold(true)"); va(not s0 and k and await t.js("()=>__v.S!==window.__s0&&__v.state==='play'"), n + 'sfida: riprova subito', (s0, k)); await t.js("()=>{__v.toMenu();__v.cfg.mode='libera'}")
    # schermo intero: dal pulsante in alto, e dalla pausa si torna indietro
    await t.misura(390, 844); await G(role='timoniere'); k = await t.tocca('#bfull'); await t.g.wait_for_timeout(500); a = await t.js("()=>[!!document.fullscreenElement,__v.state]"); await t.js("()=>__v.act('pause')"); await t.g.wait_for_timeout(100); await t.tocca('#pfull'); await t.g.wait_for_timeout(500); b = await t.js("()=>!!document.fullscreenElement"); va(k and a == [True, 'play'] and not b, 'schermo intero, e ritorno', (k, a, b)); await t.js("()=>{if(__v.state==='pause')__v.act('pause')}")
    # tasti e dita sulla stessa macchina: si usa quello che si ha in mano
    await t.misura(1180, 820); await G(role='timoniere', twa=60); await t.g.keyboard.down('d'); await t.passa(.1); await t.g.keyboard.up('d'); a = await t.js("()=>[document.body.classList.contains('touch'),document.getElementById('touch').hidden]"); x, y = (.5 * t.w, .4 * t.h); await t.d.tocca(x, y); b = await t.js("()=>[document.body.classList.contains('touch'),document.getElementById('touch').hidden,__v.state]"); va(a == [False, True] and b == [True, False, 'play'], 'tavoletta con la tastiera: un tasto porta i tasti, un dito riporta i cursori', (a, b))
    await t.js("()=>{__v.toMenu();__v.tocco.passa(false);document.querySelector('#oMode [data-v=libera]').click();menu.scrollTop=0}"); x, y = (await t.js("()=>__t.posto('#oMode [data-v=regata]')"))[:2]; await t.d.tocca(x, y); await t.g.wait_for_timeout(700); a = await t.js("()=>[document.querySelector('#oMode [data-v=regata]').getAttribute('aria-checked'),__v.tocco.on]"); va(a == ['true', True], 'schermo che si tocca, dal menu: il primo tocco sceglie, e poi cambia mano', a)
    await t.chiudi('casi')

# ---------- la prima lezione, tutta col dito ----------
async def lezione(p):
    t = await Tel().apri(p, 390, 844, init='window.__lez=1;')
    for w, h in ((390, 844), (844, 390)):
        await t.misura(w, h)
        for ruolo in ('timoniere', 'prodiere'):
            await t.js("r=>{const v=__v;if(v.state!=='menu')v.toMenu();v.hold(true);v.cfg.visto={};v.cfg.role=r;v.cfg.mode='libera';v.cfg.barca='29er';v.begin(true);v.hold(true)}", ruolo); await t.passa(.5); giri = 0; visti = []
            while giri < 30:
                giri += 1; st = await t.js("()=>__v.S.lez?[__v.S.lez[0].k,__v.S.lez[0].cur?.gesti||[],document.querySelectorAll('#hud .guida').length,document.querySelector('#lez p b').textContent]:null")
                if not st: break
                if st[1] and st[0] not in [q[0] for q in visti]: visti.append(st)
                v = (await t.stato())['w']
                for q in st[1]:
                    if q in ('sin', 'des'): await t.tira('#tL', 70 if q == 'des' else -70, 0, .6)
                    elif q in ('orza', 'poggia'): await t.tira('#tL', (50 if q == 'orza' else -50) * v, 0, 2)
                    elif q in ('cazza', 'lasca'): await t.tira('#tR', 0, -60 if q == 'cazza' else 60, .6)
                    elif q == 'trapezio': await t.tocca('#btrap'); await t.passa(3)
                    elif q == 'fuori': await t.corpo(0, 1.5 * v, 3)
                    elif q == 'dentro': await t.corpo(0, -1.6 * v, 2.5)
                    elif q == 'issa': await t.tocca('#bgen'); await t.passa(6, 12)
                    elif q in ('poppa', 'prua'): await t.corpo(-1 if q == 'poppa' else 1, 0, 2.5)
                await t.passa(1.2)
            va(giri < 30 and all(q[2] for q in visti) and any('poppa' in q[1] for q in visti), f'{w}x{h} lezione da {ruolo}: finita col dito, ogni passo mostra dove toccare, e c’e’ il peso a poppa', [q[3] for q in visti])
    await t.js("()=>{const v=__v;v.toMenu();v.cfg.visto={};v.begin(true);v.hold(true)}"); await t.passa(.3); k = await t.tocca('#lsalta'); await t.passa(.2); va(k and await t.js('()=>!__v.S.lez'), 'la lezione si salta'); await t.chiudi('lezione')

# ---------- il menu: ogni scelta si tocca, e resta scelta ----------
async def menu(p):
    t = await Tel().apri(p, 390, 844, tacca=(59, 0, 34, 0))
    async def scegli(q, dove):
        n = await t.js("q=>[...document.querySelectorAll(q)].filter(b=>b.checkVisibility()&&!b.disabled).length", q)
        for i in range(n):
            r = await t.js("([q,i])=>{const b=[...document.querySelectorAll(q)].filter(b=>b.checkVisibility()&&!b.disabled)[i];if(!b)return null;b.scrollIntoView({block:'center'});b.id||=('x'+Math.random()).replace('.','');const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,s=document.elementFromPoint(x,y);window.__nome=b.textContent.trim();return [x,y,b.contains(s),b.getAttribute('aria-checked'),b.getAttribute('role')]}", [q, i])
            if not r: continue
            await t.d.tocca(r[0], r[1]); await t.g.wait_for_timeout(30); s = await t.js("([q,i])=>{const b=[...document.querySelectorAll(q)].filter(b=>b.checkVisibility()&&!b.disabled).find(b=>b.textContent.trim()===window.__nome);return b?b.getAttribute('aria-checked'):null}", [q, i]); va(r[2] and (s == 'true' if r[4] == 'radio' else s != r[3]), 'menu, ' + dove + ': ' + (await t.js('()=>window.__nome')), (r, s))
            if r[4] == 'checkbox': await t.d.tocca(r[0], r[1]); await t.g.wait_for_timeout(30)
    for i in ('oLang', 'oBarca', 'oMode', 'oLuogo', 'oRole', 'oHold', 'oWind'): await t.js("()=>document.querySelector('#oMode [data-v=libera]').click()"); await scegli(f'#{i} button', i)
    await t.js("()=>{document.querySelector('#oLang [data-v=it]').click()}"); await t.g.wait_for_timeout(300); await t.js("()=>document.querySelector('#oMode [data-v=regata]').click()"); await scegli('#oAvv button', 'avversari'); await scegli('#oPer button', 'percorso'); await t.js("()=>{document.querySelector('#oPer [data-v=bastone]').click();avvb.scrollIntoView({block:'center'})}"); k = await t.tocca('#avvb'); va(k and await t.js("()=>document.querySelectorAll('#avvl li').length===10&&!avvl.hidden"), 'menu: chi sono gli avversari')
    for d in ('wd', 'more'): await t.js("()=>document.querySelector('#oMode [data-v=libera]').click()"); await t.js("d=>{const e=document.getElementById(d);e.open=false;e.firstElementChild.scrollIntoView({block:'center'})}", d); k = await t.tocca(f'#{d} summary'); await t.g.wait_for_timeout(60); va(k and await t.js("d=>document.getElementById(d).open", d), 'menu: si apre ' + d)
    for i in await t.js("()=>[...document.querySelectorAll('#opts .seg')].map(e=>e.id)"): await scegli(f'#{i} button', i)
    for k in await t.js("()=>[...document.querySelectorAll('#sliders input')].map(e=>e.id)"): # i cursori del vento si trascinano
        await t.js("k=>document.getElementById(k).scrollIntoView({block:'center'})", k); x, y, w, h = await t.js("k=>{const r=document.getElementById(k).getBoundingClientRect();return [r.left,r.top+r.height/2,r.width,r.height]}", k); a = await t.js("k=>+document.getElementById(k).value", k); await t.d.giu(0, x + w * .5, y); await t.d.muovi(0, x + w * (.9 if a < await t.js("k=>(+document.getElementById(k).max+ +document.getElementById(k).min)/2", k) else .1), y, 6); await t.d.su(0); await t.g.wait_for_timeout(40); b = await t.js("k=>+document.getElementById(k).value", k); va(a != b, 'menu, vento: ' + k, (a, b))
    # la mia barca: ogni pagina, una scelta, si gira col dito e si avvicina con due
    await t.js("()=>{document.querySelector('#oMode [data-v=libera]').click();menu.scrollTop=0}"); k = await t.tocca('#bmia'); await t.g.wait_for_timeout(200); va(k and await t.js("()=>__v.mia.aperta"), 'si apre «La mia barca»')
    for i in range(await t.js("()=>document.querySelectorAll('.mparti button').length")):
        q = f'.mparti button:nth-child({i + 1})'; k = await t.tocca(q); await t.g.wait_for_timeout(80); await t.vedi('la mia barca ' + str(i + 1), '#mia'); va(k and await t.js("q=>document.querySelector(q).getAttribute('aria-checked')==='true'", q), 'la mia barca: pagina ' + str(i + 1))
    a = await t.js("()=>[__v.mia.az,__v.mia.el,__v.mia.zoom]"); await t.d.giu(0, 200, 220); await t.d.muovi(0, 280, 250, 6); await t.d.su(0); b = await t.js("()=>[__v.mia.az,__v.mia.el,__v.mia.zoom]"); await t.d.giu(0, 180, 220); await t.d.giu(1, 220, 220); await t.d.muovi(1, 320, 220, 6); await t.d.su(1); await t.d.su(0); c = await t.js("()=>[__v.mia.az,__v.mia.el,__v.mia.zoom]"); va(abs(b[0] - a[0]) > .1 and abs(b[1] - a[1]) > .02 and c[2] < b[2] - .1, 'la mia barca: gira con un dito, si avvicina con due', (a, b, c)); a = 0
    for i in (0, 1, 0, 1): await t.d.giu(0, 120, 220); await t.d.muovi(0, 250 if i else 30, 220); await t.d.su(0); q = f'.mparti button:nth-child({i + 1})'; await t.tocca(q); await t.g.wait_for_timeout(120); a += await t.js("q=>document.querySelector(q).getAttribute('aria-checked')==='true'", q)
    va(a == 4, 'la mia barca: dopo uno strappo il primo tocco conta', a); await t.js("()=>__v.mia.chiudi()")
    # si salpa davvero col dito
    k = await t.tocca('#bgo'); await t.g.wait_for_function("__v.state==='play'", timeout=60000); va(k, 'Salpa'); await t.chiudi('menu')

# ---------- ogni pagina, a ogni misura ----------
INFO = ['#lege', '#kn', '#nav dd', '#race', '#map', '#rosa', '#gust', '#danni li', '#aiuto', '#tell canvas', '#las']
ACQUA = { # come ci si arriva. Ognuna e' una partita vera, ferma in quel momento
    'bolina': dict(role='timoniere', twa=48), 'regata': dict(mode='regata', role='timoniere', holder='helm', sec=5, rivali=3), 'prodiere': dict(role='prodiere', twa=60), 'gennaker': dict(role='timoniere', holder='helm', twa=130, gen=True), 'dettagliata': dict(mode='regata', role='timoniere', holder='helm', ui='det', twa=48), 'dettagliata gennaker': dict(role='prodiere', holder='helm', ui='det', twa=130, gen=True), '49er prodiere': dict(role='prodiere', barca='49er', twa=60)}
async def misure(p):
    t = await Tel().apri(p, 390, 844)
    for dim in SCHERMI:
        w, h, tacca = schermo(dim); await t.misura(w, h); await t.taccato(tacca)
        for n, o in ACQUA.items():
            await t.js('o=>__t.gioca(o)', o); await t.passa(.2); await t.vedi(n, '#hud', INFO)
            if n in ('gennaker', 'prodiere'): await t.tocca('#btune'); await t.passa(.2); await t.vedi(n + ' regola', '#hud'); await t.tocca('#tchiudi')
            if n == 'gennaker': await t.js("()=>__v.act('pause')"); await t.vedi('pausa', '#pause'); await t.js("()=>__v.act('pause')")
            if n in ('bolina', 'regata'): await t.js("()=>{document.getElementById('lege').hidden=false}"); await t.vedi(n + ', aria sulle vele', '#hud', INFO); await t.passa(.2)
            if n == 'bolina': await t.js("()=>{const v=__v,Q=v.S.b;Q.dn.strappa('main',1,.7,'carico',Q.ev);Q.dn.strappa('jib',1,.5,'carico',Q.ev);Q.dn.colpo(-.5,.88,0,-1,600,false,Q.ev);v.step(1,{});v.tick(.3)}"); await t.vedi('danni', '#hud', INFO)
        await t.js("()=>{const v=__v;v.toMenu();v.cfg.visto={};window.__lez=1;v.begin(true);v.hold(true);v.tick(.4)}"); await t.vedi('lezione', '#hud'); await t.js("()=>{window.__lez=0;__v.toMenu();__v.cfg.visto={timoniere:1,prodiere:1};__v.cfg.mode='sfide';__v.cfg.sfide.sel='partenza';__v.begin(true)}"); await t.g.wait_for_function("__v.state==='play'", timeout=60000); await t.js("()=>{__v.hold(true);__v.tick(1)}"); await t.vedi('sfida', '#hud', INFO)
        await t.js("()=>{const v=__v;let k=0;while(k++<900&&v.S.b.mode==='sail'){v.S.b.extK=-v.S.b.windSide*1500;v.step(1/30,{});}v.S.b.extK=0;let q=0;while(q++<40&&document.getElementById('bright').hidden)v.tick(.5);v.tick(.2)}"); await t.vedi('scuffia', '#hud'); await t.js("()=>__v.toMenu()")
        for m in ('libera', 'regata', 'sfide', 'carriera', 'giorno'): await t.js("m=>{document.querySelector(`#oMode [data-v=${m}]`).click();more.open=wd.open=m==='libera';menu.scrollTop=0}", m); await t.vedi('menu ' + m, '#menu')
        await t.js("()=>{document.querySelector('#oMode [data-v=libera]').click();document.getElementById('bmia').click()}"); await t.g.wait_for_timeout(120); await t.vedi('la mia barca', '#mia'); await t.js("()=>__v.mia.chiudi()")
    await t.chiudi('misure')

# ---------- otto lingue: nessuna parola esce dal suo pulsante ----------
async def parole(p):
    t = await Tel().apri(p, 390, 844)
    for l in ('it', 'en', 'es', 'fr', 'de', 'zh', 'ja', 'ko'):
        await t.js("l=>{if(__v.state!=='menu')__v.toMenu();document.querySelector(`#oLang [data-v=${l}]`).click()}", l); await t.g.wait_for_function("l=>document.documentElement.lang===l", arg=l, timeout=20000); await t.g.wait_for_timeout(100)
        for w, h in ((360, 640), (390, 844), (640, 360), (844, 390), (802, 293), (667, 331)):
            await t.misura(w, h); brutte = []
            for o in (dict(role='timoniere', holder='helm', mode='regata', rivali=3, twa=60), dict(role='prodiere', holder='helm', twa=130, gen=True), dict(role='timoniere', holder='crew', ui='det', twa=48)):
                await t.js('o=>__t.gioca(o)', o); await t.passa(.2); brutte += await t.js("()=>__t.scritte('#hud')"); await t.tocca('#btune'); await t.passa(.2); brutte += await t.js("()=>__t.scritte('#trim')"); await t.tocca('#tchiudi')
            await t.js("()=>__v.act('pause')"); brutte += await t.js("()=>__t.scritte('#pause')"); await t.js("()=>__v.act('pause')"); va(not brutte, f'{l} {w}x{h}: ogni parola al suo posto', sorted(set(brutte))[:8]); await t.foto('lingua_' + l)
    await t.chiudi('parole')

# ---------- i fogli: fine, analisi, replay, video, sfida, carriera, regata del giorno ----------
CORRI = "()=>{const v=__v,S=v.S;for(let i=0;i<60;i++)S.step(1/120,{});S.pilota(true);let n=0;while(!S.over&&n++<54000){S.step(1/120,{});S.ev.length=S.msgs.length=0;S.msg=null;}v.tick(1.6);if(v.state!=='end')v.finish();let k=0;while(v.folla.resto&&k++<20000)v.folla.avanti();}"
async def fogli(p):
    t = await Tel().apri(p, 390, 844); T = {(390, 844): (59, 0, 34, 0), (844, 390): (0, 59, 21, 59)}
    async def salpa(modo, altro=''): await t.js("m=>{__v.toMenu();document.querySelector(`#oMode [data-v=${m}]`).click();" + altro + "__v.begin(true)}", modo); await t.g.wait_for_function("__v.state==='play'", timeout=90000); await t.js("()=>__v.hold(true)")
    async def bottone(n): return await t.js("n=>{const b=[...document.querySelectorAll('#ebtn button,#analisi button')].find(b=>b.checkVisibility()&&b.textContent.trim()===n);if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}", n)
    for (w, h), sa in T.items():
        await t.misura(w, h); await t.taccato(sa); n = f'{w}x{h} '
        await t.js("()=>{Object.assign(__v.cfg,{role:'timoniere',holder:'crew',rivali:3,laps:1,len:110,percorso:'bastone',barca:'29er',luogo:'garda',visto:{timoniere:1,prodiere:1}})}"); await salpa('regata'); await t.js(CORRI); await t.vedi('fine regata', '#end'); await t.g.wait_for_timeout(500)
        q = await bottone('Analisi')
        if q: await t.d.tocca(*q); await t.g.wait_for_timeout(600); await t.vedi('analisi', '#analisi'); q = await bottone('Indietro'); await t.d.tocca(*q); await t.g.wait_for_timeout(100); va(await t.js("()=>!__v.analisi.visibile"), n + 'analisi: indietro')
        else: va(False, n + 'manca Analisi')
        q = await bottone('Rivedi'); await t.d.tocca(*q); await t.js("()=>{const v=__v,r=v.replay;for(let i=0;i<4;i++)v.render(r.avanza(.03));r.mostra()}"); va(await t.js("()=>__v.state==='replay'"), n + 'si apre il replay'); await t.vedi('replay', '#rep')
        R = "()=>{const r=__v.replay;r.mostra();return {t:r.t,corre:r.corre,vel:r.vel,cam:r.regia?.modo,suono:__v.cfg.sound,fase:r.clip.fase||null,z:__v.orb.z,x:__v.orb.x,fermo:document.body.classList.contains('fermo')}}"
        for r, f in (('batti', lambda a, b: a['corre'] != b['corre']), ('meno', lambda a, b: b['t'] < a['t']), ('prima', lambda a, b: b['t'] < a['t'] + 1), ('dopo', lambda a, b: b['t'] > a['t']), ('piu', lambda a, b: b['t'] > a['t'] or b['t'] > 100), ('vel', lambda a, b: a['vel'] != b['vel']), ('cam', lambda a, b: a['cam'] != b['cam']), ('muto', lambda a, b: a['suono'] != b['suono'])): a = await t.js(R); k = await t.tocca(f'#rep [data-r={r}]'); b = await t.js(R); va(k and f(a, b), n + 'replay: ' + r, (a, b))
        x, y, l, _ = await t.js("()=>{__v.replay.mostra();const r=document.querySelector('#rep .l').getBoundingClientRect();return [r.left,r.top+r.height/2,r.width,0]}"); await t.d.giu(0, x + l * .8, y); await t.d.muovi(0, x + l * .3, y, 6); await t.js("()=>{const v=__v;v.render(v.replay.avanza(.03))}"); await t.d.su(0); b = await t.js("()=>{const r=__v.replay;return (r.t-r.dal)/(r.al-r.dal)}"); va(abs(b - .3) < .08, n + 'replay: si trascina il tempo', b)
        a = await t.js("()=>{const r=__v.replay;r.regia.scegli('timoniere');r.regia.scegli('regia');r.nascondi();return document.body.classList.contains('fermo')}"); await t.g.wait_for_timeout(350); await t.d.tocca(w * .5, h * .35); b = await t.js("()=>document.body.classList.contains('fermo')"); va(a and not b, n + 'replay: un tocco fa tornare la striscia', (a, b)); a = []
        for r in ('batti', 'piu', 'esci'): await t.js('()=>__v.replay.mostra()'); x, y = (await t.js('q=>__t.posto(q)', f'#rep [data-r={r}]'))[:2]; f0 = await t.js(R); await t.js('()=>__v.replay.nascondi()'); await t.g.wait_for_timeout(350); await t.d.tocca(x, y); await t.g.wait_for_timeout(120); f1 = await t.js(R); a.append(await t.js("()=>__v.state==='replay'") and not f1['fermo'] and f1['corre'] == f0['corre'] and f1['t'] == f0['t'])
        va(all(a), n + 'replay: la striscia nascosta torna, e il bottone che era li’ sotto non si preme', a); a = 0
        for i in range(4): await t.js('()=>__v.replay.mostra()'); f0 = await t.js(R); await t.d.giu(0, w * .4, h * .35); await t.d.muovi(0, w * (.7 if i % 2 else .1), h * .35); await t.d.su(0); await t.js('()=>__v.replay.mostra()'); await t.tocca('#rep [data-r=batti]'); await t.g.wait_for_timeout(120); a += (await t.js(R))['corre'] != f0['corre']
        va(a == 4, n + 'replay: dopo uno strappo il primo tocco conta', a)
        GIRO = "()=>{const v=__v,r=v.replay;v.render(r.avanza(.03));const l=r.regia.libera;return [r.regia.modo,l?.az??0,l?.r??0]}"; x, y = w * .4, h * .3; await t.d.giu(0, x, y); await t.d.muovi(0, x + 40, y); a = await t.js(GIRO); await t.d.muovi(0, x + 110, y + 10); b = await t.js(GIRO); await t.d.su(0); await t.d.giu(0, x, y); await t.d.giu(1, x + 30, y); await t.js(GIRO); await t.d.muovi(1, x + 120, y); c = await t.js(GIRO); await t.d.su(1); await t.d.su(0); va(b[0] == 'libera' and abs(b[1] - a[1]) > .1 and c[2] < b[2] - .3, n + 'replay: un dito gira attorno, due avvicinano', (a, b, c)); await t.js("()=>__v.replay.regia.scegli('regia')")
        k = await t.js("()=>{__v.replay.mostra();const q=document.querySelector('#rep [data-r=video]');return !q.hidden}")
        if k: await t.tocca('#rep [data-r=video]'); await t.js("()=>{const v=__v,r=v.replay;for(let i=0;i<3;i++)v.render(r.avanza(.03));r.mostra()}"); va((await t.js(R))['fase'] == 'scegli', n + 'video: si sceglie il pezzo'); await t.vedi('video', '#rep'); g0 = await t.js("()=>{__v.replay.mostra();return [...__v.replay.giro]}"); x, y = await t.js("()=>{const r=document.querySelector('#rep em[data-q=\"0\"]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}"); await t.d.giu(0, x, y); await t.d.muovi(0, x + 40, y, 4); await t.d.su(0); g1 = await t.js("()=>[...__v.replay.giro]"); va(g1[0] > g0[0] + .1, n + 'video: si accorcia col dito', (g0, g1)); f0 = await t.js("()=>{__v.replay.mostra();return __v.replay.clip.verticale}"); await t.tocca('#rep [data-v=forma]'); va(await t.js("()=>__v.replay.clip.verticale") != f0, n + 'video: orizzontale o verticale'); await t.tocca('#rep [data-v=forma]'); await t.tocca('#rep [data-r=esci]')
        await t.js("()=>__v.replay.mostra()"); await t.tocca('#rep [data-r=esci]'); va(await t.js("()=>__v.state") == 'end', n + 'replay: si esce')
        await salpa('sfide', "__v.cfg.sfide.sel='partenza';"); await t.js(CORRI); await t.vedi('fine sfida', '#end')
        await salpa('carriera'); await t.js(CORRI); await t.vedi('fine prova di carriera', '#end')
        await salpa('giorno'); await t.js(CORRI); await t.vedi('fine regata del giorno', '#end')
    await t.chiudi('fogli')

# ---------- la vita di un telefono: altra applicazione, scheda grafica, suono, schermo acceso, tastiera a schermo ----------
NASCOSTA = "window.__nasc=false;Object.defineProperty(document,'hidden',{get:()=>window.__nasc});Object.defineProperty(document,'visibilityState',{get:()=>window.__nasc?'hidden':'visible'});window.__via=v=>{window.__nasc=v;document.dispatchEvent(new Event('visibilitychange'))};"
async def vita(p):
    t = await Tel().apri(p, 390, 844, init=NASCOSTA); await t.js("()=>{__v.cfg.sound=true;__v.cfg.visto={timoniere:1,prodiere:1};document.querySelector('#oMode [data-v=regata]').click()}"); await t.tocca('#bgo'); await t.g.wait_for_timeout(700); await t.js("()=>__v.hold(true)"); va(await t.js("()=>__v.state==='play'&&__v.snd.c?.state==='running'"), 'il suono parte col primo tocco'); await t.g.wait_for_timeout(1300); va(await t.js("()=>!navigator.wakeLock||!!__v.telefono.luce"), 'mentre si naviga lo schermo resta acceso')
    await t.passa(6); await t.js("()=>{__v.telefono.tornata=performance.now();__v.R.forceContextLoss()}"); await t.g.wait_for_timeout(400); a = await t.js("()=>[__v.state,document.getElementById('load').hidden]"); await t.js("()=>__v.R.forceContextRestore()"); await t.g.wait_for_function("__v.state!=='load'", timeout=90000); b = await t.js("()=>[__v.state,document.getElementById('load').hidden,document.getElementById('pause').hidden]"); va(a == ['load', False] and b == ['pause', True, False], 'scheda grafica persa e ridata: si riparte dalla pausa', (a, b)); await t.tocca('#presume'); await t.js("()=>{__v.hold(true);for(let i=0;i<4;i++)__v.render(.016)}")
    va(await t.js("()=>{const g=__v.R.getContext(),w=g.drawingBufferWidth,h=g.drawingBufferHeight,B=new Uint8Array(4*64);__v.render(.016);g.readPixels(w>>1,h*.7|0,8,8,g.RGBA,g.UNSIGNED_BYTE,B);let s=0;for(let i=0;i<256;i++)s+=B[i];return g.getError()===0&&s>64*255+500}"), 'e si disegna di nuovo')
    await t.js("()=>__via(true)"); await t.g.wait_for_timeout(300); a = await t.js("()=>[__v.state,__v.snd.c.state,!!__v.telefono.luce]"); await t.js("()=>__via(false)"); await t.g.wait_for_timeout(300); b = await t.js("()=>[__v.state,__v.snd.c.state]"); va(a == ['pause', 'suspended', False] and b == ['pause', 'running'], 'un’altra applicazione e ritorno: pausa, zitto, e di nuovo il suono', (a, b))
    # «indietro»: dall'acqua alla pausa, e la pagina resta. Dalla pausa, se nel frattempo si e' toccato, di nuovo in acqua
    await t.tocca('#presume'); await t.js('()=>__v.hold(true)'); a = await t.js('()=>[__v.state,history.length]'); await t.g.go_back(); await t.g.wait_for_timeout(200); b = await t.js('()=>[__v.state,!!window.__v]'); await t.d.tocca(195, 30); await t.g.go_back(); await t.g.wait_for_timeout(200); c = await t.js('()=>__v.state'); await t.js("()=>{__v.hold(true);if(__v.state==='play')__v.act('pause')}"); va(a[0] == 'play' and b == ['pause', True] and c == 'play', '«indietro» del telefono: pausa, e la partita non si perde', (a, b, c))
    await t.js("()=>__v.snd.c.suspend()"); await t.g.wait_for_timeout(150); await t.d.tocca(200, 20); await t.g.wait_for_timeout(300); va(await t.js("()=>__v.snd.c.state") == 'running', 'suono fermato dal sistema: riparte al primo dito')
    await t.js("""()=>{__v.act('pause');__v.toMenu();const i=document.createElement('input');i.type='text';i.id='prova';document.getElementById('panel').append(i);Object.defineProperty(visualViewport,'height',{get:()=>508,configurable:true});i.focus();visualViewport.dispatchEvent(new Event('resize'))}"""); await t.g.wait_for_timeout(500); a = await t.js("()=>{const r=document.getElementById('prova').getBoundingClientRect(),m=document.getElementById('menu').getBoundingClientRect();return [r.top,r.bottom,m.bottom]}"); await t.js("()=>{delete visualViewport.height;const e=document.getElementById('prova');e.blur();e.remove();visualViewport.dispatchEvent(new Event('resize'))}"); await t.g.wait_for_timeout(300); va(a[0] > 0 and a[1] < 508 and abs(a[2] - 508) < 2 and await t.js("()=>document.getElementById('menu').getBoundingClientRect().bottom") == 844, 'tastiera a schermo: il campo resta sopra, e poi il menu torna intero', a)
    va(await t.js("()=>{const s=getComputedStyle(document.documentElement);return s.touchAction==='none'&&s.overscrollBehaviorY==='none'&&getComputedStyle(document.body).userSelect==='none'&&/viewport-fit=cover/.test(document.querySelector('meta[name=viewport]').content)}"), 'niente ingrandimento, rimbalzo o selezione, e la pagina arriva sotto la tacca'); e = await t.js("()=>{const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});document.getElementById('c').dispatchEvent(e);return e.defaultPrevented}"); va(e, 'niente menu della pressione lunga'); await t.chiudi('vita')
    # iPhone: niente schermo intero, e una riga che dice come fare. Una volta sola
    t = await Tel().apri(p, 390, 664, init="delete Element.prototype.requestFullscreen;delete Element.prototype.webkitRequestFullscreen;delete Element.prototype.webkitRequestFullScreen;document.addEventListener('DOMContentLoaded',()=>{if(document.querySelector('link[rel=manifest]'))return;const l=document.createElement('link');l.rel='manifest';l.href='data:application/json,{}';document.head.append(l)});", user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'); a = await t.js("()=>[!!document.getElementById('casa'),mfull.hidden,bfull.hidden,pfull.hidden]"); await t.js("()=>{__v.cfg.visto={timoniere:1,prodiere:1};__v.begin(true);__v.toMenu()}"); va(a == [True] * 4 and not await t.js("()=>!!document.getElementById('casa')"), 'iPhone: al posto dello schermo intero si dice come aprirlo dalla schermata Home, una volta', a); await t.chiudi('iPhone')

# ---------- una scimmia con le dita ----------
async def scimmia(p):
    n, seme, sec = (int(x) for x in (os.environ.get('SCIMMIA') or '6,1,40').split(',')); R = random.Random(seme); t = await Tel().apri(p, 390, 844, init=NASCOSTA); rotto = r"()=>{const r=/undefined|NaN|\[object|\{\d\}|Infinity|null/,w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),B=[];let t;while((t=w.nextNode())){const p=t.parentElement;if(!p||/^(SCRIPT|STYLE)$/.test(p.tagName))continue;if(r.test(t.nodeValue))B.push((p.id||p.closest('[id]')?.id)+': '+t.nodeValue.trim().slice(0,80));}const b=__v.S.b;for(const k of ['x','y','u','v','phi','psi'])if(!Number.isFinite(b[k]))B.push('b.'+k+'='+b[k]);return B}"
    tocchi = 0; brutti = set(); await t.js("()=>__v.prepara('49er',true)")
    for g in range(n):
        o = dict(barca=R.choice(['29er', '49er']), role=R.choice(['timoniere', 'prodiere']), holder=R.choice(['helm', 'crew']), mode=R.choice(['libera', 'regata', 'sfide']), ui=R.choice(['ess', 'det']), help=R.choice(['principiante', 'normale', 'esperto']), vento=R.choice([5, 10, 16, 24]), rivali=R.choice([1, 3, 5]), twa=R.choice([0, 60, 110, 135]), percorso=R.choice(['bastone', 'trapezio', 'slalom'])); o['sec'] = 1; w, h, tacca = schermo(R.choice(SCHERMI)); await t.misura(w, h); await t.taccato(tacca); await t.js("o=>{if(o.mode==='sfide')__v.cfg.sfide.sel=o.s;return __t.gioca(o)}", {**o, 's': R.choice(['partenza', 'slalom', 'velocita'])}); fatto = 0; t.d.g = {}
        while fatto < sec:
            q = R.random(); libere = [i for i in range(4) if i not in t.d.g]
            try:
                if q < .42 and libere: # un dito nuovo: quasi sempre su qualcosa, a volte a caso
                    e = await t.js("k=>{const Q=[...document.querySelectorAll('button,.pad,summary,#rep .l')].filter(e=>e.getClientRects().length&&e.checkVisibility()&&!/^(bfull|mfull|pfull)$/.test(e.id)&&e.dataset.v!=='fai'&&e.dataset.v!=='scarica');if(!Q.length)return null;const r=Q[Math.floor(k*Q.length)].getBoundingClientRect();return [r.left+r.width*(.2+.6*((k*97)%1)),r.top+r.height*(.2+.6*((k*31)%1))]}", R.random()) if R.random() < .8 else None; x, y = e or (R.uniform(2, w - 2), R.uniform(2, h - 2)); x = min(max(x, 1), w - 1); y = min(max(y, 1), h - 1); tocchi += 1; await t.d.giu(libere[0], x, y)
                    if R.random() < .5: await t.d.su(libere[0])
                elif q < .74 and t.d.g: i = R.choice(list(t.d.g)); x, y = t.d.g[i]; await t.d.muovi(i, min(max(x + R.uniform(-90, 90), 1), w - 1), min(max(y + R.uniform(-90, 90), 1), h - 1), 2)
                elif q < .92 and t.d.g: await t.d.su(R.choice(list(t.d.g)))
                elif q < .94: await t.d.via()
                elif q < .955: await t.d.via(); w, h = h, w; await t.misura(w, h); await t.js("()=>dispatchEvent(new Event('orientationchange'))")
                elif q < .965: await t.js("()=>{__via(true);__via(false)}")
            except Exception as e: brutti.add('dito: ' + str(e)[:160])
            s = await t.js("s=>{const v=__v;if(v.state==='play')v.tick(s);if(v.state==='replay')v.render(v.replay.avanza(.03));return v.state}", .25); fatto += .25
            if R.random() < .08: await t.js("()=>__v.render(.016)")
            if s in ('pause', 'replay') and R.random() < .12: await t.js("()=>{if(__v.state==='replay')__v.replay.esci();if(__v.state==='pause')document.getElementById('presume').click()}")
            if s in ('menu', 'end'): break
            if fatto % 5 == 0: brutti |= set(await t.js(rotto))
        await t.d.via(); brutti |= set(await t.js(rotto)); await t.js("()=>{if(__v.state==='replay'){__v.replay.esci();__v.replay.esci()}if(__v.state!=='menu')__v.toMenu();__v.mia.chiudi?.()}")
    va(not brutti, f'scimmia con le dita: {n} partite, {tocchi} tocchi', sorted(brutti)[:8]); await t.chiudi('scimmia')

# ---------- in rete: un telefono e un computer nella stessa stanza, poi sulla stessa barca ----------
GIRA = "()=>{ let p=performance.now(); clearInterval(window.__giro); window.__giro=setInterval(()=>{ const t=performance.now(),dt=(t-p)/1000; p=t; const S=__v.S,F=S.flotta,I=__v.tocco.I; if(!F.rete) return; F.corri(__v.state==='play'?I.read(S.role,S,dt):{},t); const v=F.trucca?.(dt); for(const q of S.altri) q.fantasma?.sciogli(dt); v?.(); S.ev.length=0; },16); }"
async def rete(p):
    if not RETE: return va(False, 'rete: manca RETE=http://127.0.0.1:8181')
    dep = "if(!localStorage.getItem('ventinove-1'))localStorage.setItem('ventinove-1',JSON.stringify({quality:'bassa',lang:'it',mode:'online',nome:'%s',visto:{timoniere:1,prodiere:1}}));"
    t = await Tel().apri(p, 390, 844, url=RETE + '/', init=NASCOSTA + dep % '', tacca=(59, 0, 34, 0)); c = await Tel().apri(p, 900, 600, url=RETE + '/', init=dep % 'Giulia', has_touch=False, is_mobile=False)
    for q in (t, c): await q.g.wait_for_function("__v.online&&__v.state==='menu'", timeout=90000)
    await t.vedi('online', '#menu'); x, y = (await t.js("()=>{const e=document.getElementById('rnome');e.scrollIntoView({block:'center'});return __t.posto('#rnome')}"))[:2]; await t.d.tocca(x, y); await t.cdp.send('Input.insertText', {'text': 'Marta'}); va(await t.js("()=>__v.cfg.nome") == 'Marta' and await t.js("()=>document.activeElement.id") == 'rnome', 'in rete: il nome si scrive con la tastiera a schermo')
    k = await t.tocca('.rcasa .rdue button'); await t.g.wait_for_selector('.rcodice'); cod = await t.js("()=>document.querySelector('.rcodice b').textContent"); await c.g.fill('#rcod', cod); await c.g.keyboard.press('Enter'); await c.g.wait_for_selector('.rcodice'); await t.g.wait_for_timeout(600); va(k and await t.js("()=>__v.online.S0.gente.length") == 2, 'in rete: stanza creata col dito, l’altro entra')
    for w, h, sa in ((390, 844, (59, 0, 34, 0)), (360, 640, None), (844, 390, (0, 59, 21, 59)), (640, 360, None)): await t.misura(w, h); await t.taccato(sa); await t.vedi('stanza', '#menu')
    await t.misura(390, 844); await t.taccato((59, 0, 34, 0))
    async def dito(q, n=0): # un bottone della stanza, il numero n fra quelli uguali
        r = await t.js("([q,n])=>{const e=document.querySelectorAll(q)[n];if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}", [q, n]); await t.d.tocca(*r); await t.g.wait_for_timeout(500)
    async def parte(): # si aspettano le due pagine in acqua; la fisica va da se', si disegna ogni tanto
        await c.g.click('[data-f=pronto]'); await t.g.wait_for_timeout(500); await t.js("()=>__v.online.filo.manda({t:'conf',conf:{conto:5,computer:2,barche:4,vento:{mean:11,gust:0,lull:0,shift:0,waves:.3}}})"); await t.g.wait_for_timeout(500); await dito('[data-f=via]')
        for q in (t, c): await q.g.wait_for_function("__v.S.flotta.rete&&__v.state==='play'", timeout=90000); await q.js("()=>__v.hold(true)"); await q.js(AIUTI); await q.js(GIRA)
        await t.g.wait_for_timeout(7000); await t.js("()=>{for(let i=0;i<40;i++)__v.render(.05)}")
    async def esce():
        await t.js("()=>__v.act('pause')"); await t.g.wait_for_timeout(300); s = await t.js("()=>[__v.state,document.querySelector('#pause h2').textContent,document.getElementById('pagain').hidden]"); await dito('#pmenu'); await c.js("()=>{__v.act('pause');document.getElementById('pmenu').click()}"); await t.g.wait_for_timeout(900); return s
    await parte(); va(await t.js("()=>!document.querySelector('.rordine').hidden&&document.querySelectorAll('.rordine li').length===4"), 'in regata, in rete: chi e’ davanti si vede anche sul telefono', await t.js("()=>document.querySelector('.rordine').textContent")); await t.vedi('regata in rete', '#hud', INFO + ['.rordine li.io'])
    a = await c.js("()=>{const q=__v.S.altri.find(q=>q.nome==='Marta');return [q.b.aftH,q.b.helmPos]}"); await tieni(t, -.9, 0, 2.5); b = await c.js("()=>{const q=__v.S.altri.find(q=>q.nome==='Marta');return [q.b.aftH,q.b.helmPos]}"); va(b[0] > a[0] + .4, 'in rete: il peso spostato col dito lo vede l’altro', (a, b))
    await t.js("()=>__via(true)"); await t.g.wait_for_timeout(700); s = await t.js("()=>[__v.state,__v.S.flotta.assente]"); await t.js("()=>__via(false)"); await t.g.wait_for_timeout(700); s2 = await t.js("()=>[__v.state,__v.S.flotta.assente]"); va(s == ['play', True] and s2 == ['play', False], 'in rete: un’altra applicazione e ritorno, la barca intanto la tiene il computer', (s, s2)); await t.js("()=>{window.__w0=__v.online.filo.ws;window.__w0.onmessage=()=>{};__via(true);__via(false)}"); va(await aspetta(t, '__v.online.filo.su&&__v.online.filo.ws!==window.__w0&&__v.online.filo.silenzio<1', 20), 'in rete: al ritorno il filo e’ morto senza dirlo, e si riapre da se’'); s = await esce(); va(s[0] == 'pause' and s[2] and await t.js("()=>__v.state==='menu'"), 'in rete: pausa e ritorno alla stanza', s)
    # la stessa barca: il telefono fa il prodiere, il computer il timoniere. Poi si scambiano
    await t.g.wait_for_timeout(600); await t.js("()=>{if(__v.online.S0.stato==='regata')__v.online.filo.manda({t:'fine'})}"); await t.g.wait_for_timeout(900); await dito("[data-r] button[data-v=stessa],.rsala .seg button[data-v=stessa]"); va(await t.js("()=>new Set(__v.online.S0.gente.map(p=>p.barca)).size") == 1, 'stessa barca, scelto col dito')
    for ruolo in ('prodiere', 'timoniere'):
        await dito(f".rsala .seg button[data-v={ruolo}]"); await t.g.wait_for_timeout(300); await parte(); await aspetta(t, '!!__v.S.insieme', 20); io, altro = ('crew', 'aftC') if ruolo == 'prodiere' else ('helm', 'aftH'); s = await t.js("()=>[__v.S.role,!!__v.S.insieme,__v.S.flotta.porto,document.getElementById('brole').hidden]"); va(s[0] == ruolo and s[1], f'stessa barca: il telefono fa il {ruolo}', s); await t.vedi('stessa barca ' + ruolo, '#hud', INFO)
        L = "()=>{const b=__v.S.b;return {aftH:b.aftH,aftC:b.aftC,trap:b.trap,main:b.cmd.main,sMain:b.sMain,rud:b.rud,holder:b.holder,w:b.windSide,twa:Math.abs(b.TWA)*57.3}}"; a = await c.js(L); await tieni(t, -.9, 0, 2.5); b = await c.js(L); va(b[altro] > a[altro] + .4, f'stessa barca, {ruolo}: il peso a poppa arriva all’altra pagina', (a[altro], b[altro]))
        if ruolo == 'prodiere': await tieni(t, 0, 2.2 * a['w'], 4); b = await c.js(L); va(b['trap'] > .7, 'stessa barca: il prodiere esce al trapezio col dito, e di la’ si vede', b['trap'])
        else: x, y = (await t.js("()=>__t.posto('#tL')"))[:2]; a = await c.js(L); await t.d.giu(0, x, y); await t.d.muovi(0, x + 60, y); await t.g.wait_for_timeout(700); b = await c.js(L); await t.d.su(0); va(abs(b['rud'] - a['rud']) > .03, 'stessa barca: il timone col dito, e di la’ si vede', (a['rud'], b['rud']))
        # la scotta la passa chi ce l'ha; chi non ce l'ha la chiede, e l'altro lo legge
        mio = 'crew' if ruolo == 'prodiere' else 'helm'; await aspetta(t, '!!__v.S.insieme&&__v.S.b.passT<=0', 20); a = await c.js(L)
        if a['holder'] != mio: k = await t.tocca('#bpass'); va(k and await aspetta(c, '/^Passa la randa/.test(__v.S.msg?.txt||"")', 8), 'stessa barca: chi non ha la randa la chiede col dito, e l’altro lo legge', await c.js('()=>__v.S.msg?.txt')); await c.js('()=>__v.S.pass()'); await aspetta(t, f'__v.S.b.holder==="{mio}"&&__v.S.b.passT<=0', 12)
        await c.js("()=>__v.S.pass()"); k = await aspetta(t, '/^Passa la randa/.test(__v.S.msg?.txt||"")', 8); q = await t.js('()=>__v.S.msg?.txt'); va(k and '(' not in (q or ''), 'stessa barca: la randa la chiede l’altro, e sul telefono si legge senza tasti', q)
        k = await t.tocca('#bpass'); b = await aspetta(c, f'__v.S.b.holder!=="{mio}"', 12); va(k and b, 'stessa barca: la randa passa di mano col dito', (a['holder'], k, b)); await esce(); await t.g.wait_for_timeout(500); await t.js("()=>{if(__v.online.S0.stato==='regata')__v.online.filo.manda({t:'fine'})}"); await t.g.wait_for_timeout(900)
    for q in (t, c): await q.js("()=>clearInterval(window.__giro)")
    await t.chiudi('rete, telefono'); await c.chiudi('rete, computer')
async def aspetta(t, js, sec): # vero appena succede: con la macchina carica un'attesa fissa mente
    t0 = time.time()
    while time.time() - t0 < sec:
        if await t.js('()=>' + js): return True
        await t.g.wait_for_timeout(150)
    return False
async def tieni(t, avanti, dritta, sec, i=1): # come corpo, ma col tempo vero: in rete la regata non aspetta
    p = await t.js('()=>__t.io()'); await t.d.giu(i, p[0], p[1]); await t.d.muovi(i, p[0] + dritta * p[2], p[1] - avanti * p[2], 6); await t.g.wait_for_timeout(int(sec * 1000)); await t.d.su(i)

async def main():
    quali = [a for a in sys.argv[1:] if a in PARTI + ['rete']] or PARTI + (['rete'] if RETE else [])
    async with async_playwright() as p:
        for q in quali: t0 = time.time(); b0, m0 = bene, male; await globals()[q](p); print(f'{q}: {bene - b0} giuste, {male - m0} sbagliate, {round(time.time() - t0)} s', flush=True)
    print(f'{bene} giuste, {male} sbagliate'); sys.exit(1 if male else 0)
asyncio.run(main())
