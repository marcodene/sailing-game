# Il replay nella pagina vera: si apre dalla pausa e a fine regata, si va avanti e indietro, si esce e la partita e' quella di prima; poi si salva un video piccolo e si guarda se il file e' buono (serve ffprobe).
# replay.py [cartella dove lasciare il video]
import asyncio, sys, json, os, subprocess
from playwright.async_api import async_playwright
DOVE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/replay_prova'
AIUTI = r"""window.D=Math.PI/180; window.svelto=(sec,inp)=>{ for(let i=0;i<Math.round(sec*120);i++){ __v.S.step(1/120,inp||{}); __v.S.ev.length=0; } }; window.foto=()=>{ const S=__v.S,b=S.b; return [b.x,b.y,b.psi,b.phi,b.u,b.t,S.t,S.clock,...S.altri.map(q=>q.b.x)].join(); }; window.parti=o=>{ Object.assign(__v.cfg,{eq:'solo',mode:'libera',role:'timoniere',holder:'crew',help:'normale',mate:'esperto',quality:'bassa',rivali:1,aiuto:false,preset:'mio'},o); __v.cfg.mio=__v.cfg.wind={mean:16,gust:.3,gustFreq:0,lull:.3,lullFreq:0,shift:3,waves:.45}; __v.setQ(); __v.begin(true); __v.hold(true); };"""
async def main():
    os.makedirs(DOVE, exist_ok=True); bene = 0; male = []
    def va(c, t):
        nonlocal bene
        if c: bene += 1
        else: male.append(t); print('NO ', t)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        c = await b.new_context(locale='it-IT', viewport={'width': 640, 'height': 360}, accept_downloads=True); await c.add_init_script('window.__hold=1'); g = await c.new_page(); g.set_default_timeout(0); er = []; giu = []
        g.on('pageerror', lambda e: er.append('PAGINA ' + str(e)[:500])); g.on('console', lambda m: er.append(m.type + ' ' + m.text[:300]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text and 'ERR_' not in m.text and '404' not in m.text else None); g.on('download', lambda d: giu.append(d))
        await g.goto('http://localhost:' + os.environ.get('PORTA', '8125') + '/index.html'); await g.wait_for_function("window.__v&&document.getElementById('load').hidden", timeout=120000)
        if os.environ.get('BARCA'): await g.evaluate("b=>__v.prepara(b).then(()=>{__v.cfg.barca=b;return 1})", os.environ['BARCA']) # un'altra classe: BARCA=49er
        await g.evaluate(AIUTI)
        # una scuffia, poi la pausa
        await g.evaluate("()=>{ parti({holder:'helm',role:'prodiere'}); const S=__v.S; S.ai.goal={mode:'lasco',side:1,twa:130*D,hold:false}; S.ask=130*D; svelto(4); S.hoistKey(); svelto(12); let n=0; while(n++<4000&&S.b.mode==='sail'){ S.b.extK=S.b.windSide*(__v.cfg.barca==='49er'?3600:1100); svelto(1/120); } S.b.extK=0; svelto(7); window.P0=foto(); window.S0=S; __v.act('pause'); }")
        va(await g.evaluate("()=>!document.getElementById('pvedi').hidden"), 'Rivedi nella pausa'); await g.click('#pvedi')
        i = json.loads(await g.evaluate("()=>{ const r=__v.replay,m=r.regia.momenti.find(m=>m.tipo==='scuffia'); return JSON.stringify({st:__v.state,t:r.t,m:m&&m.t,corre:r.corre,hud:getComputedStyle(document.getElementById('hud')).display,pausa:getComputedStyle(document.getElementById('pause')).display,segni:document.querySelectorAll('#rep .l b.f').length}); }"))
        va(i['st'] == 'replay' and i['corre'], 'si apre e parte'); va(i['m'] and 3 < i['m'] - i['t'] < 5, 'comincia qualche secondo prima della scuffia'); va(i['hud'] == 'none' and i['pausa'] == 'none', 'sullo schermo resta solo il lago'); va(i['segni'] == 1, 'la scuffia e\' segnata sulla linea del tempo')
        t = lambda: g.evaluate("()=>__v.replay.t")
        await g.keyboard.press('Space'); a = await t(); await g.keyboard.press('ArrowLeft'); va(abs(a - 5 - await t()) < .01, 'freccia: cinque secondi indietro'); await g.keyboard.press('ArrowRight'); va(abs(a - await t()) < .01, 'e cinque avanti'); await g.keyboard.press('v'); va(await g.evaluate("()=>__v.replay.regia.modo") == 'drone', 'V cambia telecamera')
        va(await g.evaluate("()=>{ const r=__v.replay; r.corre=true; const a=r.t; for(let i=0;i<4;i++) __v.render(r.avanza(.05)); return Math.abs(r.t-a-.2)<1e-6&&!r.finta.over; }"), 'il tempo corre'); r = await g.evaluate("()=>{ const l=__v.replay.linea.getBoundingClientRect(); return [l.left,l.top+l.height/2,l.width]; }"); await g.mouse.click(r[0] + r[2] * .25, r[1]); va(abs(await g.evaluate("()=>{ const r=__v.replay; return (r.t-r.dal)/(r.al-r.dal); }") - .25) < .03, 'un clic sulla linea del tempo porta li\'')
        # ogni camera, a colpi: mai sott'acqua, mai NaN, barca nell'immagine
        va(await g.evaluate("()=>{ const v=__v,r=v.replay,V=v.cam.position.clone(); let male=0; for(const m of ['regia','drone','acqua','prua','costa','giro']){ r.regia.scegli(m); for(let k=0;k<5;k++){ r.salta(r.dal+(r.al-r.dal)*(k+.5)/5,true); v.render(1e-4); const c=v.cam.position, h=v.world.pelo(c.x,-c.z,r.t); if(!Number.isFinite(c.x+c.y+c.z+v.cam.fov)||c.y<h+.1) male++; v.cam.updateMatrixWorld(); V.copy(v.model.root.position); V.y+=1; V.project(v.cam); if(m!=='prua'&&(Math.abs(V.x)>1||Math.abs(V.y)>1.05||V.z>1)) male++; } } return male; }") == 0, 'telecamere sopra l\'acqua e con la barca nell\'immagine')
        await g.keyboard.press('Escape'); va(await g.evaluate("()=>__v.state==='pause'&&__v.S===S0&&foto()===P0&&!document.body.classList.contains('replay')"), 'Esc: di nuovo in pausa, partita identica'); va(await g.evaluate("()=>{ __v.act('pause'); svelto(1); return __v.state==='play'&&foto()!==P0; }"), 'e si riprende a giocare')
        # il video
        await g.evaluate("()=>{ __v.act('pause'); const r=__v.replay; r.apri(); r.clip.scala=1/3; r.clip.fps=30; r.salta(r.regia.momenti.find(m=>m.tipo==='scuffia').t); r.clip.apri(); const m=r.regia.momenti.find(m=>m.tipo==='scuffia').t; r.giro=[m-.6,m+1]; r.clip.segna(); }"); va(await g.evaluate("()=>document.querySelectorAll('#rep .l em').length") == 2, 'i due capi del video'); d = json.loads(await g.evaluate("async()=>{ const c=__v.replay.clip, l=c.lunghezza(...__v.replay.giro); await c.fai(); return JSON.stringify({fase:c.fase,l,n:c.immagini,s:c.tempo,muto:c.muto,nome:c.file&&c.file.name,aperto:__v.snd?0:1}); }"))
        va(d['fase'] == 'fatto', 'il video si fa'); print(f"    video: {d['n']} immagini per {d['l']:.1f} s, fatto in {d['s']:.0f} s")
        for _ in range(40):
            if giu: break
            await asyncio.sleep(.25)
        if giu:
            f = DOVE + '/' + giu[0].suggested_filename; await giu[0].save_as(f); q = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', f], capture_output=True, text=True).stdout or '{}'); S = {s['codec_type']: s for s in q.get('streams', [])}; V = S.get('video', {}); print('    ' + f, V.get('codec_name'), V.get('width'), V.get('height'), V.get('nb_frames'), S.get('audio', {}).get('codec_name'))
            va(f.endswith(os.environ.get('BARCA', '29er') + '-scuffia.mp4') and V.get('codec_name') == 'h264' and V.get('width') == 640 and V.get('height') == 360, 'mp4 H.264 della misura giusta'); va(int(V.get('nb_frames', 0)) == d['n'] and abs(float(V.get('duration', 0)) - d['l']) < .1, 'immagini e durata giuste'); va(d['muto'] or 'audio' in S, 'col suono'); va(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'null', '-'], capture_output=True, text=True).stderr == '', 'si legge tutto senza errori')
        else: va(False, 'il file si scarica')
        va(await g.evaluate("()=>{ const r=__v.replay; r.esci(); const uno=__v.state==='replay'&&!r.clip.fase&&!document.querySelector('#rep em'); r.esci(); return uno&&__v.state==='pause'; }"), 'indietro un passo alla volta: dal video al replay, dal replay alla pausa')
        # annullare
        va(await g.evaluate("async()=>{ const r=__v.replay; r.apri(); r.clip.apri(); r.clip.passo=async n=>{ if(n>1) r.clip.chiudi(); }; await r.clip.fai(); const c=r.clip; delete c.passo; const ok=c.fase==='scegli'&&!c.file&&!c.guasto; r.esci(); r.esci(); return ok&&__v.state==='pause'; }"), 'si annulla a meta\'')
        # fine regata
        va(await g.evaluate("()=>{ parti({mode:'regata'}); svelto(8); __v.S.over={time:100,win:true,posto:1,caps:0}; __v.finish(); const q=[...document.querySelectorAll('#ebtn button')].find(q=>q.textContent==='Rivedi'); if(!q) return false; const p=foto(); q.click(); const si=__v.state==='replay'; __v.replay.esci(); return si&&__v.state==='end'&&foto()===p&&getComputedStyle(document.getElementById('end')).display!=='none'; }"), 'Rivedi a fine regata, e ritorno')
        # una partita nuova mentre si guarda
        va(await g.evaluate("()=>{ __v.replay.apri(true); __v.begin(true); __v.hold(true); svelto(1); return __v.state==='play'&&!document.body.classList.contains('replay')&&!__v.replay.attivo; }"), 'una partita nuova chiude il replay')
        for e in dict.fromkeys(er): print('CONSOLE', e)
        va(not er, 'nessun errore nella pagina'); print(f'{bene} superati, {len(male)} falliti'); await b.close(); sys.exit(1 if male else 0)
asyncio.run(main())
