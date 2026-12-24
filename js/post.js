// Dopo il disegno: bagliore del sole sull'acqua, curva di luce, leggera vignettatura. A qualita' bassa resta solo la curva di luce.
import * as THREE from '../vendor/three.module.min.js';
const HF = THREE.HalfFloatType, V = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  constructor(r) {
    this.r = r; this.rt = null; this.s = new THREE.Scene(); this.c = new THREE.Camera(); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.s.add(this.q); const M = (f, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: V, fragmentShader: f, depthTest: false, depthWrite: false });
    this.down = M('uniform sampler2D t; uniform vec2 px; uniform float th; varying vec2 vU; vec3 S(vec2 o){ vec3 c=min(texture2D(t,vU+o*px).rgb,vec3(24.)); if(th>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th*2.6,l); c/=1.+.10*l; } return c; } void main(){ gl_FragColor=vec4(S(vec2(0.))*.25+(S(vec2(1.,1.))+S(vec2(-1.,1.))+S(vec2(1.,-1.))+S(vec2(-1.,-1.)))*.125+(S(vec2(2.,0.))+S(vec2(-2.,0.))+S(vec2(0.,2.))+S(vec2(0.,-2.)))*.0625,1.); }', { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = M('uniform sampler2D t,b; uniform vec2 px; varying vec2 vU; void main(){ vec3 c=texture2D(t,vU).rgb*.30; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); c+=texture2D(t,vU+o*px).rgb*.175; } gl_FragColor=vec4(texture2D(b,vU).rgb+c*.9,1.); }', { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } });
    this.fin = M(`uniform sampler2D t,b; uniform float k; uniform vec4 mv; varying vec2 vU; void main(){ vec3 c=texture2D(t,vU).rgb; if(mv.z>.004){ vec2 q=(vU-.5)*vec2(1.25,1.); float e=smoothstep(.09,.44,dot(q,q))*mv.z; vec2 s=(vU-mv.xy)*e; float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); for(int i=0;i<6;i++) c+=texture2D(t,vU-s*((float(i)+j)/6.)).rgb; c/=7.; } c+=texture2D(b,vU).rgb*k; vec2 d=vU-.5; c*=1.-dot(d,d)*.42; float l=dot(c,vec3(.25,.65,.10)); c=mix(vec3(l),c,1.05); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; }`, { t: { value: null }, b: { value: null }, k: { value: .16 }, mv: { value: this.mv = new THREE.Vector4(.5, .5, 0, 0) } }); // mv: punto da cui il mondo scorre, e quanto
  }
  setSize(w, h, samples, glow = true) { if (this.rt && this.rt.width === w && this.rt.height === h && this.rt.samples === samples && this.glow === glow) return; this.glow = glow; this.rt?.dispose(); this.m?.forEach(x => x.dispose()); this.n?.forEach(x => x.dispose()); this.rt = new THREE.WebGLRenderTarget(w, h, { type: HF, samples }); this.m = []; this.n = []; if (!glow) return; for (let i = 0; i < 5; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); const o = { type: HF, depthBuffer: false }; this.m.push(new THREE.WebGLRenderTarget(w, h, o)); this.n.push(new THREE.WebGLRenderTarget(w, h, o)); } }
  warm() { const s = new THREE.Scene(); for (const m of [this.down, this.up, this.fin]) s.add(new THREE.Mesh(this.q.geometry, m)); return s; }
  pass(m, rt) { this.q.material = m; this.r.setRenderTarget(rt); this.r.render(this.s, this.c); }
  render(scene, cam) {
    const { r, rt, m, n, down: D, up: U, fin: F } = this; r.setRenderTarget(rt); r.render(scene, cam); if (!this.glow) { F.uniforms.t.value = rt.texture; F.uniforms.b.value = rt.texture; F.uniforms.k.value = 0; this.pass(F, null); return; } F.uniforms.k.value = .16; let src = rt.texture, w = rt.width, h = rt.height;
    for (let i = 0; i < m.length; i++) { D.uniforms.t.value = src; D.uniforms.px.value.set(1 / w, 1 / h); D.uniforms.th.value = i ? 0 : 1.7; this.pass(D, m[i]); src = m[i].texture; w = m[i].width; h = m[i].height; }
    for (let i = m.length - 2; i >= 0; i--) { U.uniforms.t.value = src; U.uniforms.b.value = m[i].texture; U.uniforms.px.value.set(1 / m[i + 1].width, 1 / m[i + 1].height); this.pass(U, n[i]); src = n[i].texture; }
    F.uniforms.t.value = rt.texture; F.uniforms.b.value = src; this.pass(F, null);
  }
}
