# prova la pagina vera a varie misure: ui.py nome:largh:alt:mobile:scena ...
import asyncio,sys,json,subprocess
sys.path.insert(0,'test'); import importlib.util
from play import run
J={'menu':"(()=>{__v.shot(); return 1})()",'menu_tut':"(()=>{const b=[...document.querySelectorAll('#oMode button')]; b[3].click(); __v.shot(); return 1})()",'menu_det':"(()=>{document.querySelectorAll('details').forEach(d=>d.open=true); document.getElementById('menu').scrollTop=1e4; __v.shot(); return 1})()",
'gioco':"(()=>{const v=__v,D=Math.PI/180; Object.assign(v.cfg,{mode:'libera',role:'timoniere',holder:'helm',help:'normale',mate:'esperto',quality:'media',preset:'medio'}); v.begin(true); v.hold(true); v.step(7.5,{}); v.shot(); return 1})()",
'regata':"(()=>{const v=__v; Object.assign(v.cfg,{mode:'regata',role:'prodiere',holder:'crew',help:'normale',mate:'esperto'}); v.begin(true); v.hold(true); v.step(52,{}); v.shot(); return JSON.stringify([v.S.clock,v.S.me.leg,v.S.b.mode])})()",
'tut':"(()=>{const v=__v; Object.assign(v.cfg,{mode:'tutorial',step:9}); v.begin(true); v.hold(true); v.step(4,{}); v.shot(); return 1})()",
'pausa':"(()=>{const v=__v; Object.assign(v.cfg,{mode:'libera'}); v.begin(true); v.act('pause'); return v.state})()",
'fine':"(()=>{const v=__v; Object.assign(v.cfg,{mode:'regata'}); v.begin(true); v.S.over={time:371.2,win:true,rival:380.4,caps:1}; v.S.endT=5; v.finish&&v.finish(); return v.state})()"}
async def main():
    for a in sys.argv[1:]:
        n,w,h,m,s=a.split(':'); await run([[n,J[s],300]],int(w),int(h),m=='1')
asyncio.run(main())
