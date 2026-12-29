// Solidi semplici messi insieme in una maglia sola: ponti, torri, fari, isole. Si costruiscono in coordinate di gioco (x est, y nord, z in alto, metri) e si disegnano con un materiale solo, che sa fare facciate, acciaio, mattoni e tegole.
import * as THREE from '../../vendor/three.module.min.js';
// che cosa e' la superficie: dice allo shader quale disegno metterci (FACCIATE)
export const T = { liscio: 0, casa: 1, palazzo: 2, uffici: 3, vetro: 4, capannone: 5, mattoni: 6, acciaio: 7, cemento: 8, tegole: 9, calce: 10, roccia: 11, erba: 12, tetto: 13, traliccio: 14, carcere: 15 };
const nrm = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
export class Forme {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.k = []; this.i = []; }
  get triangoli() { return this.i.length / 3; }
  // un vertice: posto, normale, colore lineare 0..1, ombra di contatto, misure della parete (lungo, alto, larga, alta), tipo, seme
  v(p, n, c, ao, s, t, g) { const k = this.p.length / 3; this.p.push(p[0], p[2], -p[1]); this.n.push(n[0], n[2], -n[1]); this.c.push(Math.sqrt(c[0]), Math.sqrt(c[1]), Math.sqrt(c[2]), ao); this.s.push(...s); this.k.push(t, g); return k; }
  // quadrilatero a b c d in giro; s0..s1 lungo a-b, t0..t1 da a-b a d-c
  quad(a, b, c, d, col, o = {}) { const n = o.n || nrm(a, b, c), W = o.W ?? Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), H = o.H ?? Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), s0 = o.s0 ?? 0, t0 = o.t0 ?? 0, s1 = s0 + W, t1 = t0 + H, t = o.t ?? 0, g = o.g ?? 0, ao = o.ao ?? 1, as = o.aoSu ?? ao, WW = o.WW ?? s1, HH = o.HH ?? t1, i = this.v(a, n, col, ao, [s0, t0, WW, HH], t, g); this.v(b, n, col, ao, [s1, t0, WW, HH], t, g); this.v(c, n, col, as, [s1, t1, WW, HH], t, g); this.v(d, n, col, as, [s0, t1, WW, HH], t, g); this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  tri(a, b, c, col, o = {}) { const n = o.n || nrm(a, b, c), t = o.t ?? 0, g = o.g ?? 0, ao = o.ao ?? 1, i = this.v(a, n, col, ao, [0, 0, 9, 9], t, g); this.v(b, n, col, ao, [1, 0, 9, 9], t, g); this.v(c, n, col, ao, [0, 1, 9, 9], t, g); this.i.push(i, i + 1, i + 2); }
  // pareti e tetto piano su una pianta qualunque (giro antiorario visto dall'alto)
  prisma(P, z0, z1, col, o = {}) {
    const n = P.length, H = z1 - z0; let area = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; } if (area < 0) P = [...P].reverse();
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], q = o.su ? (o.su[i]) : a, r = o.su ? o.su[(i + 1) % n] : b; this.quad([a[0], a[1], z0], [b[0], b[1], z0], [r[0], r[1], z1], [q[0], q[1], z1], o.colori ? o.colori[i] : col, { t: o.t, g: o.g, t0: o.t0 ?? 0, HH: o.HH ?? (o.t0 ?? 0) + H, H, ao: o.ao ?? 1, aoSu: o.aoSu ?? 1 }); }
    if (o.tetto !== null) { const Q = o.su || P, c = o.tetto || col, m = Q.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0]); for (let i = 0; i < n; i++) { const a = Q[i], b = Q[(i + 1) % n]; this.tri([a[0], a[1], z1], [b[0], b[1], z1], [m[0], m[1], z1], c, { n: [0, 0, 1], t: o.tt ?? 0, g: o.g }); } }
  }
  pianta(cx, cy, hx, hy, r = 0) { const c = Math.cos(r), s = Math.sin(r); return [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([a, b]) => [cx + a * c - b * s, cy + a * s + b * c]); }
  // scatola: centro, mezze misure, quota del piede, altezza, giro. falde: tetto a due falde alto quanto detto, col colmo lungo il lato lungo
  scatola(cx, cy, z0, hx, hy, h, r, col, o = {}) {
    const P = this.pianta(cx, cy, hx, hy, r); if (!o.falde) { this.prisma(P, z0, z0 + h, col, o); return; } this.prisma(P, z0, z0 + h, col, { ...o, tetto: null }); const lx = hx >= hy, zz = z0 + h, e = o.gronda ?? .4, Q = this.pianta(cx, cy, hx + e, hy + e, r), c = Math.cos(r), s = Math.sin(r), rit = o.padiglione ? Math.min(hx, hy) * o.padiglione : 0, M = (a, b, z) => [cx + a * c - b * s, cy + a * s + b * c, z], top = o.tetto || col, z1 = zz + o.falde, q = Q.map(p => [p[0], p[1], zz - .05]), T0 = { t: o.tt ?? T.tegole, g: o.g };
    const a = lx ? M(-hx - e + rit, 0, z1) : M(0, -hy - e + rit, z1), b = lx ? M(hx + e - rit, 0, z1) : M(0, hy + e - rit, z1); if (lx) { this.quad(q[0], q[1], b, a, top, T0); this.quad(q[2], q[3], a, b, top, T0); this.tri(q[1], q[2], b, rit ? top : col, T0); this.tri(q[3], q[0], a, rit ? top : col, T0); } else { this.quad(q[1], q[2], b, a, top, T0); this.quad(q[3], q[0], a, b, top, T0); this.tri(q[0], q[1], a, rit ? top : col, T0); this.tri(q[2], q[3], b, rit ? top : col, T0); }
  }
  // solido di rotazione: profilo [[raggio, quota], ...]; k lati
  giro(cx, cy, prof, k, col, o = {}) { const a0 = o.a0 || 0, P = (r, z, i) => [cx + Math.cos(a0 + i / k * 6.283185) * r, cy + Math.sin(a0 + i / k * 6.283185) * r, z]; for (let j = 0; j + 1 < prof.length; j++) { const [r0, z0, cc] = prof[j], [r1, z1] = prof[j + 1], C = cc || col; for (let i = 0; i < k; i++) { const m = (i + .5) / k * 6.283185 + a0, l = Math.hypot(r0 - r1, z1 - z0) || 1, n = o.spigoli ? null : [Math.cos(m) * (z1 - z0) / l, Math.sin(m) * (z1 - z0) / l, (r0 - r1) / l], w = 6.283185 * Math.max(r0, r1) / k; this.quad(P(r0, z0, i), P(r0, z0, i + 1), P(r1, z1, i + 1), P(r1, z1, i), C, { t: o.t, g: o.g, n, W: w, s0: i * w, WW: w * k, t0: z0 - prof[0][1], HH: prof[prof.length - 1][1] - prof[0][1], ao: o.ao }); } } }
  // tubo lungo una strada di punti [x,y,z]
  tubo(S, r, k, col, o = {}) { let su = null; const giri = S.map((p, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l; const u = Math.abs(d[2]) > .98 ? [1, 0, 0] : [0, 0, 1]; let x = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; const m = Math.hypot(...x); x = x.map(q => q / m); const y = [x[1] * d[2] - x[2] * d[1], x[2] * d[0] - x[0] * d[2], x[0] * d[1] - x[1] * d[0]], R = typeof r === 'function' ? r(i / (S.length - 1)) : r; return Array.from({ length: k }, (_, j) => { const w = j / k * 6.283185, c = Math.cos(w), s = Math.sin(w), n = [0, 1, 2].map(q => x[q] * c + y[q] * s); return [p.map((q, e) => q + n[e] * R), n]; }); }); for (let i = 0; i + 1 < S.length; i++) for (let j = 0; j < k; j++) { const j2 = (j + 1) % k, A = [giri[i][j], giri[i][j2], giri[i + 1][j2], giri[i + 1][j]], b = this.p.length / 3; for (const [p, n] of A) this.v(p, n, col, o.ao ?? 1, [0, 0, 9, 9], o.t ?? 0, o.g ?? 0); this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); } }
  // trave dritta fra due punti: larga w (in piano), alta h
  trave(a, b, w, h, col, o = {}) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy) || 1e-6, L = Math.hypot(l, dz), px = -dy / l * w / 2, py = dx / l * w / 2, ux = -dx * dz / (l * L) * h / 2, uy = -dy * dz / (l * L) * h / 2, uz = l / L * h / 2, K = (p, s, t) => [p[0] + px * s + ux * t, p[1] + py * s + uy * t, p[2] + uz * t], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const [s, t] = C[i], [q, r] = C[(i + 1) % 4]; this.quad(K(a, s, t), K(b, s, t), K(b, q, r), K(a, q, r), col, { ao: o.ao, t: o.t, g: o.g }); } if (o.capi) { this.quad(K(a, -1, -1), K(a, 1, -1), K(a, 1, 1), K(a, -1, 1), col, o); this.quad(K(b, -1, -1), K(b, 1, -1), K(b, 1, 1), K(b, -1, 1), col, o); } }
  // rete chiusa in giro (N punti per anello, M + 1 anelli dal piede alla cima), con le normali morbide e un colore per punto: scogli
  rete(P, N, M, C, o = {}) { const q = (i, j) => P[Math.max(0, Math.min(M, j)) * N + (i + N) % N], k0 = this.p.length / 3; for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) { const a = q(i + 1, j), b = q(i - 1, j), c = q(i, j + 1), d = q(i, j - 1), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); this.v(q(i, j), l > 1e-6 ? n.map(x => x / l) : [0, 0, 1], C[j * N + i], 1, [i, j, 9, 9], o.t ?? 0, o.g ?? 0); if (j < M) { const e = k0 + j * N + i, f = k0 + j * N + (i + 1) % N; this.i.push(e, f, f + N, e, f + N, e + N); } } }
  maglia(mat) {
    const g = new THREE.BufferGeometry(), N = this.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); const n = new Int8Array(N * 4); for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) n[i * 4 + j] = Math.round(this.n[i * 3 + j] * 127); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true));
    g.setAttribute('cA', new THREE.BufferAttribute(Uint8Array.from(this.c, x => Math.max(0, Math.min(255, Math.round(x * 255)))), 4, true)); g.setAttribute('uS', new THREE.BufferAttribute(new Float32Array(this.s), 4)); g.setAttribute('tK', new THREE.BufferAttribute(new Float32Array(this.k), 2)); g.setIndex(new THREE.BufferAttribute(N > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m;
  }
}
// i disegni delle superfici. s: metri lungo la parete, t: metri dal piede, D: larghezza e altezza della parete, k: tipo, g: seme, px: metri per pixel. Torna l'albedo; vt: quanto e' vetro (specchia il cielo), ao: ombra propria
export const FACCIATE = /* glsl */`
varying vec3 vP,vN; varying vec4 vC,vS; flat varying vec2 vK;
float rnd(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float riga(float x,float a,float b,float px){ return smoothstep(a-px*.5,a+px*.5,x)*smoothstep(b+px*.5,b-px*.5,x); } // dentro a..b, sfumato quanto un pixel
vec3 facciata(float k,vec3 al,float s,float t,vec2 D,float g,float px,out float vt,inout float ao){ vt=0.; float n1=texture2D(uNoise,vec2(s,t)*.043+g*7.).r-.5, n2=texture2D(uNoise,vec2(s*.21,t*.037)+g*3.).r-.5;
  if(k<.5) return al*(1.+.10*n1);
  if(k<1.5){ // casa di San Francisco: lotti stretti, bovindo, garage sotto, cornicione
    float m=max(1.,floor(D.x/7.6+.5)), w=D.x/m, l=floor(s/w), x=s-l*w, r=rnd(vec2(l,g*91.)), r2=rnd(vec2(l+7.,g*37.)), pn=max(1.,floor((D.y-.9)/3.05)), hp=(D.y-.9)/pn, f=floor(t/hp), y=t-f*hp, lod=smoothstep(1.5,.35,px); al*=.86+.24*r; al=mix(al,al*vec3(1.06,.98,.86),step(.7,r2));
    float bw=mix(2.2,3.0,r), bx=abs(x-w*mix(.36,.64,step(.5,r2))), bov=riga(bx,-1.,bw*.5,px)*step(1.,f), win=0., por=0.;
    if(f>.5||pn<1.5){ float q=abs(bx-.62); win=max(riga(q,-1.,.48,px),riga(abs(x-w*mix(.84,.16,step(.5,r2))),-1.,.45,px)*step(5.2,w))*riga(y,.80,2.35,px); } else { por=riga(abs(x-w*.36),-1.,1.35,px)*riga(t,-1.,2.25,px); win=riga(abs(x-w*.80),-1.,.50,px)*riga(t,-1.,2.2,px); }
    float corn=riga(t,D.y-.55,D.y+1.,px), sotto=riga(t,D.y-1.25,D.y-.55,px*1.5); vec3 c=al*(1.+.10*bov); c*=1.-.30*riga(abs(bx-bw*.5),-1.,.10,px)*step(1.,f); c=mix(c,vec3(.030,.036,.045),win*.88); c=mix(c,mix(vec3(.42,.40,.36),vec3(.16,.10,.07),step(.55,r)),por*.85); c*=1.-.34*sotto; c=mix(c,al*1.18,corn); c*=1.-.35*riga(x,-1.,.12,px); vt=win*lod*.8;
    vec3 M=al*.76+vec3(.004,.005,.006); vt=mix(.12,vt,lod); ao*=.80+.20*smoothstep(0.,3.,t); return mix(M,c,lod)*(1.+.16*n1); }
  if(k<2.5){ // palazzo d'appartamenti: finestre a file, marcapiani
    float w=3.1+.7*fract(g*13.), hp=3.0, x=abs(fract(s/w)-.5)*w, y=fract(t/hp)*hp, lod=smoothstep(1.9,.45,px), b=step(.5,fract(g*7.)); float win=riga(x,-1.,mix(.72,1.12,b),px)*riga(y,.85,2.35,px); vec3 c=al*(1.-.16*riga(y,2.72,3.2,px)); float r=rnd(floor(vec2(s/w,t/hp))+g*50.); c=mix(c,mix(vec3(.028,.034,.044),vec3(.20,.19,.17),step(.82,r)),win*.90); vt=win*.9*lod; vt=mix(.20,vt,lod); c=mix(c,al,riga(t,D.y-1.1,D.y+1.,px)); ao*=.82+.18*smoothstep(0.,6.,t); return mix(al*.66,c,lod)*(1.+.12*n2); }
  if(k<3.5){ // uffici: pilastri verticali e vetro scuro
    float w=1.55+1.6*fract(g*17.), hp=3.9, x=abs(fract(s/w)-.5)*w, y=fract(t/hp)*hp, lod=smoothstep(2.6,.6,px); float win=riga(x,-1.,w*.33,px)*riga(y,.95,3.3,px); vec3 c=mix(al,vec3(.030,.037,.048),win*.92); vt=mix(.40,win,lod); c=mix(c,al*.8,riga(t,D.y-3.4,D.y+1.,px)); return mix(mix(al,vec3(.030,.037,.048),.52),c,lod)*(1.+.10*n2); }
  if(k<4.5){ // vetro a tutta parete
    float w=1.5, hp=4.1, x=abs(fract(s/w)-.5)*w, y=fract(t/hp)*hp, lod=smoothstep(2.6,.6,px); float tel=max(1.-riga(x,-1.,w*.5-.09,px),1.-riga(y,.30,hp,px)*1.); vec3 c=mix(vec3(.030,.042,.055),al,tel*.8); vt=mix(.80,1.-tel,lod); return mix(mix(vec3(.030,.042,.055),al,.24),c,lod); }
  if(k<5.5){ // capannone sul molo: finestroni in alto, portoni
    float w=6.1, x=abs(fract(s/w)-.5)*w, lod=smoothstep(2.4,.5,px); float win=riga(x,-1.,2.25,px)*riga(t,D.y*.56,D.y*.86,px); float qx=abs(fract(s/w*3.)-.5)*w/3., qy=abs(fract(t/.8)-.5)*.8; float tel=max(riga(qx,w/6.-.10,9.,px),riga(qy,.34,9.,px)); float por=riga(x,-1.,1.9,px)*riga(t,-1.,D.y*.40,px)*step(.45,rnd(vec2(floor(s/w),g*9.))); vec3 c=mix(al,vec3(.065,.080,.090),win*(1.-.55*tel)); c=mix(c,al*.45,por); c=mix(c,al*1.05,riga(t,D.y-.6,D.y+1.,px)); vt=win*.5*lod; return mix(al*.80,c,lod)*(1.+.12*n2); }
  if(k<6.5){ // mattoni con archi, a piani
    float w=6.4, hp=4.6, x=abs(fract(s/w)-.5)*w, y=fract(t/hp)*hp, lod=smoothstep(1.8,.5,px); float r0=1.15, ar=step(y,1.9)*riga(x,-1.,r0,px)+step(1.9,y)*smoothstep(r0+px*.5,r0-px*.5,length(vec2(x,y-1.9))); vec3 c=al*(.86+.28*texture2D(uNoise,vec2(s*.9,t*2.7)).r); c=mix(c,vec3(.020,.016,.014),ar*step(.6,y)*.92); c*=1.-.25*riga(y,4.25,4.6,px); return mix(al*.80,c,lod)*(1.+.22*n2); }
  if(k<7.5){ // acciaio verniciato: lamiere, colature di sale; e' lucido, e in ombra rimanda il cielo (ao oltre uno)
    float x=abs(fract(s/1.07)-.5)*1.07, y=abs(fract(t/3.2)-.5)*3.2; float gi=max(riga(x,.500,9.,px),riga(y,1.56,9.,px)); al*=1.-.18*gi*smoothstep(.5,.08,px); ao*=1.45; return al*(1.+.16*n2+.08*n1); }
  if(k<8.5){ // cemento
    float y=abs(fract(t/1.5)-.5)*1.5; al*=1.-.10*riga(y,.71,9.,px)*smoothstep(.6,.1,px); return al*(1.+.30*n2+.14*n1); }
  if(k<9.5){ float y=fract(t/.42); al*=1.-.20*riga(y,.0,.22,px/.42)*smoothstep(.35,.10,px); return al*(1.+.34*n1+.20*(texture2D(uNoise,vec2(s*.9,t*.33)).r-.5)); }
  if(k<10.5){ // casa a calce di mare: finestre piccole con la fascia di colore, zoccolo
    float w=2.9+1.1*fract(g*19.), hp=2.9, x=abs(fract(s/w+.13)-.5)*w, y=fract(t/hp)*hp, f=floor(t/hp), lod=smoothstep(1.5,.32,px), r=rnd(vec2(floor(s/w+.13),f+g*70.)); float por=step(f,.5)*step(.62,r); float hw=.46+.10*step(.5,fract(g*5.)), win=riga(x,-1.,hw,px)*mix(riga(y,.95,2.2,px),riga(y,-1.,2.2,px),por), fas=riga(x,-1.,hw+.16,px)*mix(riga(y,.80,2.36,px),riga(y,-1.,2.36,px),por)-win; float h=fract(g*31.); vec3 fc=h<.35?vec3(.55,.36,.07):h<.6?vec3(.07,.17,.36):h<.75?vec3(.09,.24,.16):al*.72; vec3 c=mix(al,fc,max(fas,0.)*.8*step(.35,fract(g*11.))); c=mix(c,mix(vec3(.030,.034,.040),vec3(.10,.17,.12),step(.72,r)),win*.9); c=mix(c,mix(fc,al*.7,.4),riga(t,-1.,.75,px)*step(.55,fract(g*23.))*.7); c=mix(c,al*1.04,riga(t,D.y-.35,D.y+1.,px)); vt=win*.5*lod; ao*=.80+.20*smoothstep(0.,3.,t); return mix(al*.80,c,lod)*(1.+.10*n1); }
  if(k<11.5){ float a=texture2D(uNoise,vP.xz*.021+vP.y*.013).r-.5, b=texture2D(uNoise,vec2(vP.x+vP.z,vP.y*3.1)*.043).r-.5, c=texture2D(uNoise,vec2(vP.x-vP.z,vP.y*2.2)*.17).r-.5; return al*max(.35,1.+.8*a+.9*b+.7*c*smoothstep(1.2,.2,px)); }
  if(k<12.5) return al*(1.+.5*n1);
  if(k<13.5){ // tetto piano: ghiaia, parapetto, comignoli
    float r=texture2D(uNoise,vec2(s,t)*.19+g*5.).r-.5; return al*(1.+.35*r+.2*n1); }
  if(k<14.5) return al*(1.+.1*n1);
  { // carcere: file di finestroni alti, tre piani
    float w=2.75, x=abs(fract(s/w)-.5)*w, lod=smoothstep(1.7,.4,px); float win=riga(x,-1.,.62,px)*riga(t,D.y*.20,D.y*.80,px)*(1.-.35*riga(abs(fract(t/2.6)-.5)*2.6,1.18,9.,px)); vec3 c=mix(al,vec3(.045,.050,.055),win*.8); c=mix(c,al*1.05,riga(t,D.y-.8,D.y+1.,px)); return mix(al*.76,c,lod)*(1.+.30*n2+.16*n1); }
}`;
// il materiale di tutte le forme di un luogo. G: { SKY, HAZEF, LUCE } come testo
export function materia(shared, G) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: shared, vertexShader: /* glsl */`attribute vec4 cA,uS; attribute vec2 tK; varying vec3 vP,vN; varying vec4 vC,vS; flat varying vec2 vK; void main(){ vP=position; vN=normal; vC=vec4(cA.rgb*cA.rgb,cA.a); vS=uS; vK=tK; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: G.SKY + G.HAZEF + G.LUCE + FACCIATE + /* glsl */`
      void main(){ vec3 V=vP-cameraPosition; float dist=length(V); V/=dist; vec3 n=normalize(vN); if(dot(n,V)>0.) n=-n; float px=max(length(dFdx(vP)),length(dFdy(vP))), ao=vC.a, vt; vec3 al=facciata(vK.x,vC.rgb,vS.x,vS.y,vS.zw,vK.y,px,vt,ao); vec3 c=luce(al,n,1.,ao); if(vt>.01){ vec3 r=reflect(V,n); r.y=abs(r.y)+.02; float F=.05+.95*pow(1.-abs(dot(V,n)),5.); c=mix(c,skyBase(r)*.85,vt*F*.9); }
        gl_FragColor=vec4(haze(c,V,dist),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}
