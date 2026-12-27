# foto e filmati dell'acqua in scene ripetibili; con CONTRO anche il confronto con un'altra copia del gioco: stessa scena, stesso istante, stessa inquadratura
#   python3 test/acqua_foto.py foto uscita.jpg salto 14.05,14.45 quarto,lato
#   python3 test/acqua_foto.py film uscita.mp4 planata 14.5 19 gioco [rallenta]
#   python3 test/acqua_foto.py film uscita.mp4 scuffia 9 26 cade   (scene: planata salto bolina trapezio mare scuffia gennaker spezza sei poppa)
# Serve il gioco su http://localhost:8125 (o PORTA=...). CONTRO=http://localhost:8130/index.html mette accanto l'altra copia, a sinistra o sopra. Scene e inquadrature: test/acqua_scena.js
import asyncio, base64, os, subprocess, sys
import cv2, numpy as np
from playwright.async_api import async_playwright
BASE='http://localhost:'+os.environ.get('PORTA','8125'); W,H=(int(x) for x in os.environ.get('MISURA','960x540').split('x')); Q=os.environ.get('QUALITA','media'); PAGINE={**({'altra':os.environ['CONTRO']} if os.environ.get('CONTRO') else {}),'questa':BASE+'/index.html'}
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']
async def apri(p,copia,scena,t0=99):
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=await b.new_context(locale='it-IT',viewport={'width':192,'height':108}); await c.add_init_script('window.__hold=1'); g=await c.new_page(); g.on('pageerror',lambda e:print('ERRORE',str(e)[:500]))
    await g.goto(PAGINE[copia]); await g.wait_for_function("window.__v&&document.getElementById('load').hidden",timeout=120000)
    await g.evaluate("async ([s,t0])=>{ const m=await import('./test/acqua_scena.js'); window.Z=m.scena(); Z.guarda('quarto'); __v.render(0); if(s==='sei'||s==='poppa') Z.sei('minima',s==='poppa'); else Z.via(s,'minima',Math.min(Z.CASI[s][1],Math.max(1,t0-3))); }",[scena,t0]); return b,g
async def fino(g,t,vista): # avanza in piccolo e in fretta fino all'istante t
    await g.evaluate("([t,v])=>{ Z.fissa=v==='gioco'?null:v; if(!Z.fissa) __v.C.fix=null; }",[t,vista])
    while await g.evaluate("t=>{ const n=Math.min(20,Math.round((t-__v.S.b.t)*60)); if(n>0) Z.passo(n); return Math.round((t-__v.S.b.t)*60)>0; }",t): pass
async def grande(g,si): await g.evaluate("q=>{ __v.cfg.quality=q; __v.setQ(); }",Q if si else 'minima'); await g.set_viewport_size({'width':W if si else 192,'height':H if si else 108}); await asyncio.sleep(.35)
im=lambda s: cv2.imdecode(np.frombuffer(base64.b64decode(s.split(',')[1]),np.uint8),1)
SCATTO="v=>{ for(let i=0;i<2;i++){ if(v==='gioco'){ __v.C.fix=null; } else Z.guarda(v); __v.render(0); } return __v.R.domElement.toDataURL('image/jpeg',.93); }"
async def foto(uscita,scena,istanti,viste):
    righe={}
    async with async_playwright() as p:
        for copia in PAGINE:
            b,g=await apri(p,copia,scena,min(istanti))
            for t in istanti:
                await fino(g,t,viste[0]); await grande(g,True)
                for v in viste: righe.setdefault((t,v),[]).append(im(await g.evaluate(SCATTO,v)))
                await grande(g,False)
            await b.close()
    cv2.imwrite(uscita,np.vstack([np.hstack([z for f in r for z in (np.full((H,8,3),255,np.uint8),f)][1:]) for r in righe.values()]),[cv2.IMWRITE_JPEG_QUALITY,92]); print(uscita,list(righe))
async def film(uscita,scena,da,a,vista,rallenta=1): # l'altra copia sopra, questa sotto, 30 immagini al secondo
    passo=1/30/rallenta; tic=round(passo*120); n=round((a-da)/passo); parti=[]
    async with async_playwright() as p:
        for copia in PAGINE:
            f=f'{uscita}.{copia}.mp4'; b,g=await apri(p,copia,scena,da); await fino(g,da,vista); await grande(g,True); ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','mjpeg','-r','30','-i','-','-c:v','libx264','-crf','14','-preset','veryfast','-pix_fmt','yuv420p',f],stdin=subprocess.PIPE)
            for i in range(n): s=await g.evaluate(f"()=>{{ for(let i=0;i<{tic};i++) Z.tic(); __v.esiti?.(); __v.S.ev.length=0; Z.disegna({tic/120}); return __v.R.domElement.toDataURL('image/jpeg',.95); }}"); ff.stdin.write(base64.b64decode(s.split(',')[1]))
            ff.stdin.close(); ff.wait(); await b.close(); parti.append(f); print(copia,n,'immagini',flush=True)
    if len(parti)==1: subprocess.run(['ffmpeg','-y','-loglevel','error','-i',parti[0],'-c:v','libx264','-crf','20','-preset','slow','-pix_fmt','yuv420p','-movflags','+faststart',uscita],check=True); os.remove(parti[0]); return
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',parti[0],'-i',parti[1],'-filter_complex','[0]pad=iw:ih+8:0:0:white[a];[a][1]vstack','-c:v','libx264','-crf','20','-preset','slow','-pix_fmt','yuv420p','-movflags','+faststart',uscita],check=True); [os.remove(f) for f in parti]
if __name__=='__main__':
    a=sys.argv; asyncio.run(foto(a[2],a[3],[float(x) for x in a[4].split(',')],a[5].split(',')) if a[1]=='foto' else film(a[2],a[3],float(a[4]),float(a[5]),a[6],int(a[7]) if len(a)>7 else 1))
