# sequenze ravvicinate della sola barca: python3 test/seq.py uscita.jpg scena t0 passo n vista[,vista] [zoom]
import asyncio, sys, json, base64, io
import numpy as np, cv2
from playwright.async_api import async_playwright
import importlib.util, os
src=open(os.path.join(os.path.dirname(__file__),'scenes.py')).read().split("names=sys.argv")[0]; ns={}; exec(src,ns); S=ns['S']; pre=ns['pre']
S.update({
 'tack':"P({kn:13}); v.step(14,kb(45)); const T0=Math.sign(v.S.b.TWA); window.F=s=>{const b=s.b; if(!window.done&&Math.sign(b.TWA)===T0) return {rud:.9}; window.done=1; return kb(46)(s)}",
 'tack8':"P({kn:8,holder:'helm'}); v.step(12,kb(45)); const T0=Math.sign(v.S.b.TWA); window.F=s=>{const b=s.b; if(!window.done&&Math.sign(b.TWA)===T0) return {rud:.9}; window.done=1; return kb(46)(s)}",
 'gybe':S['strambata'].split("v.S.turnKey()")[0]+"v.S.turnKey(); window.F={}",
 'uscita':"P({kn:13,holder:'helm'}); v.step(12,kb(46)); v.S.trapKey(); window.F=kb(46)",
 'issata':S['gennaker'].split("v.S.hoistKey()")[0]+"v.S.hoistKey(); window.F={}",
 'passa':"P({kn:10,holder:'helm'}); v.step(12,kb(46)); v.S.pass(); window.F=kb(46)",
 'fermo':"P({kn:13}); v.step(14,kb(45)); window.F=kb(45)", 'leggero':"P({kn:7,holder:'helm'}); v.step(14,kb(45)); window.F=kb(45)",
 'scuf':S['scuffia'].split("v.step(3.5,{})")[0]+"window.F={}", 'raddr':S['raddrizza'].split("v.step(6.2,{})")[0]+"window.F={}",
 'gat':"P({kn:13}); v.step(9,kb(46)); let n=0; while(n++<200&&!v.S.gattoOra){ v.S.b.extK=-v.S.b.windSide*1500; v.step(1/60,{}); } v.step(.15,{}); v.S.gattoKey(); window.F=s=>{ s.b.extK=s.b.mode==='sail'&&!s.b.capsizes?-s.b.windSide*1500:0; return {}}",
 'scufB':"P({kn:14}); v.step(9,kb(46)); let n=0; while(n++<400&&v.S.b.mode==='sail'){ v.S.b.extK=-v.S.b.windSide*1500; v.step(1/60,{}); } v.S.b.extK=0; window.F=s=>{ if(s.b.mode==='capsized'&&s.b.capT>3) s.righting(); return {}}",
 'stretto':"P({kn:12}); v.step(12,kb(45)); window.F=s=>{const b=s.b,a=Math.abs(b.TWA)/D; return {rud:a>24?.35:a<20?-.3:0}}", 'lasca':"P({kn:12,holder:'helm'}); v.step(12,kb(60)); v.S.touch('main'); window.F=s=>{ s.b.cmd.main=.12; return kb(62)(s)}",
 'trav_vl':"P({kn:12,holder:'helm'}); v.step(12,kb(95)); v.S.touch('vang'); window.F=s=>{ s.b.cmd.vang=0; return kb(95)(s)}", 'trav_vc':"P({kn:12,holder:'helm'}); v.step(12,kb(95)); v.S.touch('vang'); window.F=s=>{ s.b.cmd.vang=1; return kb(95)(s)}",
 'plan':S['planata'].replace("; info()","; window.F=kb(130)")})
VW={'poppa':(-3.6,2.0,.0,-.7,.55,0),'dritta':(-1.0,1.6,3.9,-.7,.7,0),'sinistra':(-1.0,1.6,-3.9,-.7,.7,0),'prua':(3.4,1.9,.5,-.6,.6,0),'alto':(-1.0,4.6,.02,-.8,.3,0),'sopravento':'W','sottovento':'L','dietro34':'Q','vela':(-5.6,2.4,-2.6,-.4,3.1,0),'vela2':(-5.6,2.4,2.6,-.4,3.1,0),'mani':'M','crew':'C','schiena':'B','piedi':'F','fuori':'X1','dietro':'X2','davanti':'X3','quarto':'X4'}
async def main(out,scene,t0,dt,n,views,zoom=1.,w=int(os.environ.get('W',460)),h=int(os.environ.get('H',400)),cols=None):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
        c=await b.new_context(locale='it-IT',viewport={'width':w,'height':h}); await c.add_init_script('window.__hold=1'); pg=await c.new_page(); er=[]; pg.on('pageerror',lambda e:er.append(str(e)[:500])); pg.on('console',lambda m:er.append(m.text[:400]) if m.type=='error' and 'ERR_' not in m.text and '404' not in m.text else None)
        await pg.goto('http://localhost:'+__import__('os').environ.get('PORTA','8125')+'/index.html'); await pg.wait_for_function("(window.__v&&document.getElementById('load').hidden)||/storto/.test(document.getElementById('loadt').textContent)",timeout=100000)
        await pg.evaluate("(()=>{"+pre+S[scene].rsplit('; info()',1)[0]+"; v.step(%g,window.F); const W=v.world; for(const o of [W.waterM,W.terra.g]) o.visible=false; v.spray.m.visible=false; })()"%max(t0,.02))
        im=[]
        for i in range(n):
            for vw in views:
                q=VW[vw]; r=await pg.evaluate("""([q,z,adv,w,h])=>{const v=__v; if(adv>0) v.step(adv,window.F); const W=v.world; W.waterM.visible=W.terra.g.visible=false; const m=v.model, s=v.S.b.windSide; let a=q; if(q==='W') a=[-1.1,1.5,s*3.9,-.75,.75,s*.3]; if(q==='L') a=[-1.1,1.9,-s*3.6,-.75,.6,s*.35]; if(q==='Q') a=[-3.6,1.9,s*2.2,-.8,.65,s*.3]; const c=v.cam; if(q==='M'){const p=m.people.helm.chest; a=[p.x+1.5,p.y+.5,p.z-s*1.3,p.x,p.y-.15,p.z];} if(q==='C'){const p=m.people.crew.chest; a=[p.x+1.9,p.y+.75,p.z-s*1.2,p.x-.05,p.y-.15,p.z];} if(q==='B'){const p=m.people.helm.chest; a=[p.x-1.5,p.y+.45,p.z+s*.9,p.x,p.y-.15,p.z];} if(typeof q==='string'&&q[0]==='X'){ if(!window.PL){ const Mh=m.rig.gen.m.constructor, Pg=m.rig.gen.g.constructor, Mb=m.vane.children.find(x=>x.material&&x.material.type==='MeshBasicMaterial').material.constructor; const p=window.PL=new Mh(new Pg(40,40),new Mb({color:0x2c7f87,transparent:true,opacity:.62})); p.rotation.x=-Math.PI/2; p.renderOrder=-1; W.scene.add(p);} } if(q==='F'){const p=m.people.helm.hip; a=[-2.6,1.9,-s*1.5,-.9,.25,0];} c.fov=38/z; c.aspect=w/h; c.updateProjectionMatrix(); m.root.updateMatrixWorld(); const P=m.helm.eye.clone().set(a[0],a[1],a[2]).applyMatrix4(m.root.matrixWorld), L=m.helm.eye.clone().set(a[3],a[4],a[5]).applyMatrix4(m.root.matrixWorld); if(typeof q==='string'&&q[0]==='X'){ const B=v.S.b, sd=B.capSide||1, O=m.root.position, f=[Math.sin(B.psi),-Math.cos(B.psi)], t=[Math.cos(B.psi),Math.sin(B.psi)], w=(x,s,y)=>{P.set(O.x+f[0]*x+t[0]*s, y, O.z+f[1]*x+t[1]*s);}; const K={X1:[-1.6,-sd*5.2,2.0,-.2,-sd*.5,.35],X2:[-5.6,sd*1.2,2.2,-.8,sd*.2,.3],X3:[2.6,-sd*4.6,1.5,0,-sd*.6,.3],X4:[-4.2,-sd*3.4,1.7,-.9,-sd*.3,.35]}[q]; w(K[3],K[4],K[5]); L.copy(P); w(K[0],K[1],K[2]); PL.position.set(O.x,B.wave.h,O.z); } if(window.PL) PL.visible=typeof q==='string'&&q[0]==='X'; c.position.copy(P); c.up.set(0,1,0); c.lookAt(L); c.updateMatrixWorld(); W.sun.target.position.copy(L); W.sun.position.copy(L).addScaledVector(v.spray.u.uSun.value,30); v.R.setRenderTarget(null); v.R.shadowMap.needsUpdate=true; v.R.setPixelRatio(1); v.R.setSize(w,h,false); v.R.render(W.scene,c); const b=v.S.b; return [v.R.domElement.toDataURL('image/jpeg',.9), `${b.mode} ${(Math.abs(b.phi)*57.3).toFixed(0)}° ${b.mob?b.mob.helm.st+'/'+b.mob.crew.st:''} h ${b.helmY.toFixed(2)} c ${b.crewY.toFixed(2)} tr ${b.trap.toFixed(2)} ${b.trapPhase} ${b.holder}`]}""",[q,zoom,dt if vw==views[0] and i else 0,w,h])
                a=cv2.imdecode(np.frombuffer(base64.b64decode(r[0].split(',')[1]),np.uint8),1); cv2.putText(a,'%.2f %s'%(t0+i*dt,r[1]),(6,16),0,.42,(255,255,255),1,cv2.LINE_AA); im.append(a)
        cols=cols or (len(views) if len(views)>1 else min(n,5)); 
        if len(views)>1 and n*len(views)>8: cols=len(views)*2
        while len(im)%cols: im.append(np.zeros_like(im[0]))
        cv2.imwrite(out,np.vstack([np.hstack(im[k:k+cols]) for k in range(0,len(im),cols)]),[cv2.IMWRITE_JPEG_QUALITY,88]); print(er[:6]); await b.close()
if __name__=='__main__':
    a=sys.argv; asyncio.run(main(a[1],a[2],float(a[3]),float(a[4]),int(a[5]),a[6].split(','),float(a[7]) if len(a)>7 else 1.))
