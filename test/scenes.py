# scene richieste, ognuna preparata con la fisica vera e fotografata
import json,sys
D="(Math.PI/180)"
pre="const v=__v,D=Math.PI/180; const P=(o)=>{ Object.assign(v.cfg,{mode:o.mode||'libera',role:o.role||'timoniere',holder:o.holder||'crew',help:o.help||'normale',mate:'esperto',quality:'media'}); v.cfg.wind={mean:o.kn||12,gust:.3,gustFreq:o.g??0,lull:.3,lullFreq:o.l??0,shift:3,waves:o.w??.45}; v.setQ(); v.begin(true); v.hold(true); }; const kb=(a)=>s=>{const b=s.b,e=Math.abs(b.TWA-b.r*.5)-a*D;return {rud:Math.abs(e)>4*D?Math.sign(e)*(Math.sign(b.TWA)||1):0}}; const info=()=>{const b=v.S.b;return JSON.stringify({kn:+b.speedKn.toFixed(1),twa:+(b.TWA/D).toFixed(0),heel:+(b.heelLee/D).toFixed(0),trap:+b.trap.toFixed(2),gen:+b.hoist.toFixed(2),plane:+b.plane.toFixed(2),ear:+b.ear.toFixed(2),holder:b.holder,mode:b.mode,msg:v.S.msg&&v.S.msg.txt,rem:v.S.reminder})}; v.orb.x=0;v.orb.y=0;v.orb.z=1;v.forces=false;v.fp=false;"
S={
"bolina":"P({kn:9}); v.step(14,kb(45)); info()",
"cinghie":"P({kn:13}); v.step(14,kb(45)); v.orb.x=-.55; v.orb.z=.62; info()",
"trapezio":"P({kn:13,role:'prodiere'}); v.step(16,{}); v.orb.x=-.9; v.orb.z=.55; info()",
"trap_uscita":"P({kn:13,holder:'helm'}); v.step(12,kb(46)); v.S.trapKey(); v.step(1.05,kb(46)); v.orb.x=-.8; v.orb.z=.55; info()",
"passaggio":"P({kn:10,holder:'helm'}); v.step(12,kb(46)); v.S.pass(); v.step(.5,kb(46)); v.orb.x=-.3; v.orb.z=.55; info()",
"promemoria":"P({kn:10,holder:'helm'}); v.step(7.5,kb(46)); info()",
"raffica":"P({kn:13,g:1}); let t=0; const f=kb(46); while(!(v.S.b.w.g>.2)&&t++<400) v.step(.1,f); v.step(1.0,f); info()",
"buco":"P({kn:13,l:1,g:.2}); let t2=0; const f2=kb(46); v.step(8,f2); while(!(v.S.b.w.g<-.2)&&t2++<600) v.step(.1,f2); v.step(.6,f2); info()",
"virata":"P({kn:12}); v.step(14,kb(45)); let k=0; while(Math.abs(v.S.b.TWA)>3*D&&k++<60) v.step(.1,{rud:1}); v.orb.z=.8; info()",
"gennaker":"P({kn:12,holder:'helm',role:'prodiere'}); v.S.ai.goal={mode:'lasco',side:1,twa:130*D,hold:false}; v.S.ask=130*D; v.step(5,{}); v.S.hoistKey(); v.step(16,{}); info()",
"orecchia":"P({kn:11,holder:'helm',role:'prodiere'}); v.S.ai.goal={mode:'lasco',side:1,twa:130*D,hold:false}; v.S.ask=130*D; v.step(5,{}); v.S.hoistKey(); v.step(15,{}); let q=0; while(v.S.b.ear<.75&&q++<60) v.step(.1,{sheet:-1}); v.orb.x=-1.9; v.orb.z=1.0; info()",
"strambata":"P({kn:12,holder:'helm',role:'prodiere'}); v.S.ai.goal={mode:'lasco',side:1,twa:130*D,hold:false}; v.S.ask=130*D; v.step(5,{}); v.S.hoistKey(); v.step(14,{}); v.S.turnKey(); let z=0; while(v.S.b.boom<0&&z++<120) v.step(.05,{}); v.orb.z=.8; info()",
"scuffia":"P({kn:16,holder:'helm'}); v.S.manual.main=true; v.step(6,kb(46)); v.S.manual.main=true; v.S.b.cmd.main=1; let y=0; while(v.S.b.mode==='sail'&&y++<200){v.S.b.cmd.main=1; v.S.b.cmd.trap=false; v.step(.1,{sheet:1,rud:-.3});} v.step(3.5,{}); info()",
"raddrizza":"P({kn:13}); v.step(6,kb(46)); v.S.b.phi=-1.2; v.S.b.p=-1; v.step(5,{}); v.S.righting(); v.step(6.2,{}); v.orb.x=2.6; info()",
"occhi":"P({kn:13}); v.step(14,kb(45)); v.fp=true; v.step(.2,kb(45)); info()",
"forze":"P({kn:13}); v.step(14,kb(45)); v.forces=true; v.orb.x=-.4; info()",
}
import os
S["ess_bolina"]="P({kn:12}); v.step(14,kb(45)); info()"
S["ess_lasco"]="P({kn:12,holder:'helm'}); v.S.b.psi=50*D; v.S.b.TWA=130*D; v.S.b.u=4; v.step(3,kb(130)); v.S.hoistKey(); v.step(9,kb(130)); v.S.planeKey(); v.step(4,kb(130)); info()"
S["ess_rotta"]="P({kn:14}); v.step(12,kb(45)); const Q=v.S.b; Q.dn.strappa('main',2,.55,'albero',Q.ev); Q.dn.colpo(-.4,.88,0,-1,520,false,Q.ev); v.step(9,kb(48)); info()"
S["str1"]="P({kn:13}); v.step(13,kb(45)); const Q=v.S.b; Q.dn.strappa('main',1,.45,'carico',Q.ev); Q.dn.str.main[1]=.45; const z0=Q.dn.vela; Q.dn.vela=()=>{}; v.step(1.2,kb(46)); v.orb.z=.8; info()"
S["str2"]="P({kn:13}); v.step(13,kb(45)); const Q=v.S.b; Q.dn.strappa('main',2,1,'carico',Q.ev); v.step(2.2,kb(48)); v.orb.z=.8; v.orb.x=.9; info()"
S["str3"]=S["ess_lasco"].replace("; info()","; { const Q=v.S.b; Q.dn.strappa('gen',1,.8,'carico',Q.ev); v.step(1.0,kb(130)); v.orb.z=.95; v.orb.x=-.9; } info()") if "ess_lasco" in S else ""
FA="P({kn:9}); v.step(10,kb(60)); const Q=v.S.b; Q.dn.colpo(-.5,%s.886,0,%s1,60,false,Q.ev); Q.dn.colpo(.75,%s.52,-.35,%s.93,250,false,Q.ev); Q.dn.colpo(-1.45,%s.88,0,%s1,640,false,Q.ev); v.step(.4,kb(60)); "
S["fal1"]=FA%("-","","-","","-","")+"v.C.fix=[-.3,.75,-4.6,-.3,.25,-.6,34]; info()"
S["fal2"]=FA%("","-","","-","","-")+"v.C.fix=[-.3,.75,4.6,-.3,.25,.6,34]; info()"
S["fal3"]=FA%("-","","-","","-","")+"v.C.fix=[-1.45,.55,-2.6,-1.45,.25,-.8,30]; info()"
S["fal4"]=FA%("-","","-","","-","")+"v.C.fix=[1.0,.55,-2.3,.75,.25,-.5,30]; info()"
S["urt1"]="v.cfg.mode='regata'; P({mode:'regata',kn:10}); const A=v.S.b,B=v.S.rb; v.step(4,kb(50)); B.x=A.x+Math.sin(A.psi)*7.5+Math.cos(A.psi)*-5.2; B.y=A.y+Math.cos(A.psi)*7.5-Math.sin(A.psi)*-5.2; B.psi=A.psi+1.45; B.u=2.6; A.u=3.4; let q=0; v.step(2.4,()=>({})); v.orb.z=.95; v.orb.x=.9; info()"
S["boa1"]="v.cfg.mode='regata'; P({mode:'regata',kn:10}); const A=v.S.b,W=v.S.race.windMark; v.S.rb.x+=60; v.S.rb.y+=60; A.psi=.7; A.x=W[0]-Math.sin(A.psi)*6-Math.cos(A.psi)*1.1; A.y=W[1]-Math.cos(A.psi)*6+Math.sin(A.psi)*1.1; A.u=3; v.step(2.0,()=>({})); v.orb.z=.8; v.orb.x=-.4; JSON.stringify([v.S.ost, info()])"
S["palo1"]="P({kn:9}); v.step(8,kb(60)); const Q=v.S.b; Q.dn.palo=1; Q.dn.ver++; v.step(.5,kb(60)); v.step(2,kb(60)); v.C.fix=[4.3,1.0,-2.6*v.S.b.windSide*(1),2.0,.1,0,38]; info()"
S["pm0"]="document.body.classList.add('quieto'); P({kn:14,holder:'helm'}); v.S.b.psi=50*D; v.S.b.TWA=130*D; v.S.b.u=4; v.step(3,kb(130)); v.S.hoistKey(); v.step(9,kb(128)); info()"
S["pm1"]="v.S.planeKey(); v.step(1.0,kb(128)); info()"
S["pm2"]="v.step(1.0,kb(128)); info()"
S["pm3"]="v.step(1.5,kb(128)); info()"
S["pm4"]="v.step(2.5,kb(128)); info()"
S["trap_n"]="P({kn:13}); v.step(14,kb(45)); v.orb.x=-2.2; v.orb.z=.8; info()"
S["menu1"]="v.toMenu(); v.hold(true); v.render(.016); document.querySelector('#panel').scrollTop=0; ''"
S["menu2"]="document.getElementById('fonti').open=true; document.querySelector('#panel').scrollTop=9999; ''"
S["reg1"]="v.cfg.mode='regata'; P({mode:'regata',kn:12}); v.step(26,()=>({})); info()"
S["reg2"]="v.S.solo=1; v.S.ai.solo=true; Object.assign(v.S.ai.ctl,{rud:true,helmY:true,main:true,out:true,vang:true,crewY:true,jib:true,gen:true,hoist:true}); v.step(45,s=>{ s.race.steer(s.me,s.ai,s.clock,s.rb); return {}; }); info()"
S["v22"]="P({kn:21,w:.8}); v.step(14,kb(52)); info()"
S["v22b"]="v.orb.x=2.6; v.orb.z=.9; info()"
S["senza"]="v.cfg.mode='esercizi'; v.cfg.ex='senza'; v.cfg.role='timoniere'; v.cfg.quality='media'; v.begin(); let q=0; v.step(9,s=>{ q+=1/120; return q<1.2?{sheet:1}:{}; }); info()"
S["equil"]="P({kn:13}); v.step(14,kb(45)); v.act('forces'); v.step(.2,kb(45)); info()"
S["planata"]="P({kn:12,holder:'helm'}); v.S.b.psi=50*D; v.S.b.TWA=130*D; v.S.b.u=4; v.step(3,kb(130)); v.S.hoistKey(); v.step(9,kb(130)); v.S.planeKey(); v.step(4,kb(130)); info()"
S["plan_bolina"]="P({kn:17}); v.step(12,kb(46)); v.S.planeKey(); v.step(7,kb(52)); v.orb.x=-.6; v.orb.z=.7; info()"
S["plan_attesa"]="P({kn:12,holder:'helm'}); v.S.b.psi=50*D; v.S.b.TWA=130*D; v.S.b.u=4; v.step(3,kb(130)); v.S.hoistKey(); v.step(9,kb(130)); v.orb.z=.7; info()"
S["scuf_1"]=S["scuffia"].replace("v.step(3.5,{})","v.step(.7,{}); v.orb.z=.7; v.orb.x=.5")
S["scuf_0"]=S["scuffia"].replace("v.step(3.5,{})","v.step(.25,{}); v.orb.z=.8; v.orb.x=.7")
S["scuf_2"]=S["scuffia"].replace("v.step(3.5,{})","v.step(3.5,{}); v.orb.z=.6; v.orb.x=1.4")
S["volti"]=S["trapezio"].replace("v.orb.x=-.9; v.orb.z=.55","v.orb.x=-2.4; v.orb.y=-.05; v.orb.z=.32")
S["chiazze"]="P({kn:12,g:.9,l:.6}); v.step(9,kb(48)); v.orb.y=.35; v.orb.z=2.6; v.orb.x=-2.4; info()"
S["raf_avanti"]="P({kn:12,g:1}); let t=0; const f=kb(47); v.step(6,f); while(t++<900&&!(v.S.ai.nextEv&&v.S.ai.nextEv.kind===\"raffica\"&&v.S.ai.nextEv.eta<3.6&&v.S.ai.nextEv.eta>2.2)) v.tick(.1); v.step(.6,f); info()"
S["raf_rosso"]=S["raf_avanti"].replace("P({kn","const wm=v.world.waterMat; wm.fragmentShader=wm.fragmentShader.replace('col=haze(col,-V','col=mix(col,vec3(1.,0.,0.),clamp(gv*2.,0.,1.)); col=mix(col,vec3(0.,1.,0.),clamp(-gv*2.,0.,1.)); col=haze(col,-V'); wm.needsUpdate=true; P({kn",1)
def cu(base,who,dx,dy,dz,f=32):
    return base.rsplit("; info()",1)[0]+"; const RR=()=>{ v.shot(); const T=v.model."+who+", E=T.eye.clone().applyMatrix4(v.model.root.matrixWorld), c=v.cam; c.fov=%g; c.updateProjectionMatrix(); c.position.set(E.x+(%g),E.y+(%g),E.z+(%g)); c.up.set(0,1,0); c.lookAt(E.x,E.y-.12,E.z); c.updateMatrixWorld(); v.R.setRenderTarget(null); v.R.render(v.world.scene,c); }; window.RR=RR; info()"%(f,dx,dy,dz)
S["viso_p"]=cu(S["trapezio"],"crew",-1.3,.15,-1.0)
S["viso_t"]=cu(S["cinghie"],"helm",-1.2,.2,-1.1)
S["viso_g"]=cu(S["planata"],"helm",1.6,.3,1.2,50)
S["occhi_gp"]=S["orecchia"].replace("v.orb.x=-1.9; v.orb.z=1.0;","v.fp=true; v.step(.2,{});")
S["bassa"]=S["planata"].replace("; info()","; v.cfg.quality='bassa'; document.querySelector('#x_quality [data-v=bassa]').click(); info()")
S["occhi_p"]=S["trapezio"].replace("; info()","; v.fp=true; v.step(.2,{}); info()")
S["occhi_gen"]=S["planata"].replace("; info()","; v.fp=true; v.step(.2,{}); info()")
S["rovescia"]=S["scuffia"].replace("v.step(3.5,{})","v.step(3,{}); let w0=0; while(Math.abs(v.S.b.phi)<2.6&&w0++<80) v.tick(1); v.step(1.5,{}); v.orb.z=.7; v.orb.x=.6")
S["vento18"]="P({kn:18,w:.7}); v.step(14,kb(50)); v.orb.x=-.6; v.orb.y=.05; info()"
S["orecchia_n"]=S["orecchia"].replace("v.orb.x=-1.9; v.orb.z=1.0;","")
S["via"]="Object.assign(v.cfg,{mode:'regata',role:'timoniere',holder:'crew',help:'normale',mate:'esperto',quality:'media',len:260}); v.cfg.wind={mean:12,gust:.3,gustFreq:.5,lull:.25,lullFreq:.3,shift:4,waves:.45}; v.begin(true); v.hold(true); v.tick(28); v.step(5,kb(48)); v.orb.x=-.5; info()"
S["boa"]="Object.assign(v.cfg,{mode:'regata',role:'prodiere',holder:'crew',help:'normale',mate:'esperto',quality:'media',len:180}); v.cfg.wind={mean:12,gust:.3,gustFreq:.5,lull:.25,lullFreq:.3,shift:4,waves:.45}; v.begin(true); v.hold(true); let g0=0; while(v.S.me.leg!=='poppa'&&g0++<300) v.tick(1); v.step(1.5,{}); info()"
S["gen_vicino"]=S["gennaker"].replace("; info()","; v.orb.z=.55; v.orb.x=-.6; info()")
S["gen_prua"]=S["gennaker"].replace("; info()","; v.orb.z=.55; v.orb.x=2.3; info()")
S["bol_lato"]=S["cinghie"].replace("v.orb.x=-.55; v.orb.z=.62","v.orb.x=-1.2; v.orb.z=.6")
S["bol_sotto"]=S["cinghie"].replace("v.orb.x=-.55; v.orb.z=.62","v.orb.x=1.9; v.orb.z=.7")
def vele(o,va,ox=-.35,oz=.62,oy=0,kn=11,tw=45,extra=''): return "P({kn:%g}); v.step(10,kb(%g)); v.S.touch('out'); v.S.touch('vang'); v.S.b.cmd.out=%g; v.S.b.cmd.vang=%g; v.step(3,kb(%g)); %s v.orb.x=%g; v.orb.z=%g; v.orb.y=%g; info()"%(kn,tw,o,va,tw,extra,ox,oz,oy)
S['v_tl_vl']=vele(0,0); S['v_tl_vc']=vele(0,1); S['v_tc_vl']=vele(1,0); S['v_tc_vc']=vele(1,1)
S['r_out']="P({kn:11}); v.step(10,kb(45)); v.step(1.6,s=>({...kb(45)(s),out:-1})); v.orb.x=-.3; info()"
S['r_vang']="P({kn:11}); v.step(10,kb(45)); v.step(1.6,s=>({...kb(45)(s),vang:1})); v.orb.x=-.3; info()"
def acqua(base,ox,oz,oy): return base.rsplit("; info()",1)[0]+"; v.orb.x=%g; v.orb.z=%g; v.orb.y=%g; info()"%(ox,oz,oy)
B12="P({kn:12}); v.step(13,kb(45)); info()"; B7="P({kn:7,holder:'helm'}); v.step(13,kb(45)); info()"
S['a_b1']=acqua(B12,-.9,.42,-.05); S['a_b2']=acqua(B12,1.2,.42,-.04); S['a_b3']=acqua(B12,2.6,.45,-.02); S['a_b4']=acqua(B12,.1,.40,.05); S['a_l1']=acqua(B7,-1.0,.42,-.05)
S['a_p1']=acqua(S["planata"],-.9,.42,-.04); S['a_p2']=acqua(S["planata"],1.3,.45,-.02); S['a_p3']=acqua(S["planata"],0,.42,.08); S['a_p4']=acqua(S["planata"],2.6,.5,-.02)
S['v_alto']=vele(.2,.3,-.2,.7,1.05); S['v_lato']=vele(.4,.5,-1.45,.75,-.05); S['v_sotto']=vele(.4,.5,1.6,.75,-.05); S['v_prua']=vele(.4,.5,2.6,.8,.0)
S['v_stretto']=vele(.4,.5,-.35,.62,0,11,45,"v.step(1.2,{rud:.35}); v.step(.5,kb(33));")
S['v_lascata']="P({kn:11,holder:'helm'}); v.step(10,kb(50)); v.S.touch('main'); v.S.b.cmd.main=.1; v.step(1.5,kb(55)); v.orb.x=-.5; v.orb.z=.7; info()"
S["lasco_onda"]="P({kn:10,holder:'helm'}); v.S.b.psi=50*D; v.S.b.TWA=130*D; v.S.b.u=4; v.S.ai.tec='onda'; v.step(3,kb(125)); v.S.hoistKey(); v.step(9,kb(122)); v.S.planeKey(); let n=0; const f=s=>kb(s.ai.onda==='poggia'?141:121)(s); while(n++<200&&!(v.S.ai.onda==='poggia'&&v.S.b.onPlane)) v.step(.2,f); v.step(1.2,f); info()"
S["gatto_b"]="P({kn:13}); v.step(9,kb(46)); let n=0; while(n++<200&&!v.S.gattoOra){ v.S.b.extK=-v.S.b.windSide*1500; v.step(1/30,{}); } v.step(.12,{}); info()"
S["peso_tu"]="P({kn:12}); v.step(9,kb(46)); v.step(.4,{body:1}); info()"
S["menu"]="v.menu&&v.menu(); info()"
names=sys.argv[2:] or list(S); w,h=(1280,720)
if os.environ.get('NOHUD'): pre+="document.getElementById('hud').style.opacity=0; "

json.dump({"w":w,"h":h,"scenes":[[n,"(()=>{"+pre+S[n].rsplit('; info()',1)[0]+("; RR(); return info(); })()" if n.startswith('viso') else "; v.shot(); return info(); })()"),300] for n in names]},open(sys.argv[1],'w'))
