// L'Alto Garda vero: rilievo TINITALY e ortofoto della Provincia di Trento, gia' illuminati fuori linea col sole del gioco (tools/terra.py).
// Maglia a raggi: le colonne partono dal centro del lago, le righe si infittiscono dove dal lago si vede di piu'.
import * as THREE from '../vendor/three.module.min.js';
const R0 = 1000, PI = Math.PI;
let D = null; const presi = {}, pronti = {}; // D: i dati del luogo dove si e' adesso
const image = async (u, k, asp = 4) => { const r = await fetch(u); if (!r.ok) throw new Error('manca ' + u); const b = await r.blob(), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; return createImageBitmap(b, k ? { ...o, resizeWidth: k, resizeHeight: k / asp, resizeQuality: 'medium' } : o); };
const b16 = (t, col) => { const s = atob(t), n = s.length >> 1, o = new Uint16Array(n); for (let i = 0; i < n; i++) o[i] = s.charCodeAt(i * 2) | s.charCodeAt(i * 2 + 1) << 8; for (let i = col; i < n; i++) o[i] += o[i - col]; return o; };
export const leggi = j => { const w = j.nv + 1; return { ...j, d: Float32Array.from(b16(j.d, w), v => j.da * Math.exp(j.db * v)), z: Float32Array.from(b16(j.z, w), v => v * j.zb - j.za), case: b16(j.case, 1e9), alberi: b16(j.alberi, 1e9) }; }; // terra.json con distanze e quote in metri
export const usa = dir => { D = pronti[dir] || D; }; // il luogo di cui rispondono height e shoreline
export function loadTerra(dir = 'data/', leggera = false, su = () => { }) { // scarica una volta sola; leggera: texture a meta' misura; su(0..1): quanto e' arrivato
  let n = 0; const c = p => p.then(v => (su(++n / 19), v)); return presi[dir] ??= (async () => { const [j, ...im] = await Promise.all([fetch(dir + 'terra.json').then(r => r.json()), ...['_alberi', '_cielo', ...[...Array(8).keys()].flatMap(k => [k, k + 'c'])].map(k => k === '_cielo' && dir !== 'data/' ? Promise.resolve(null) : image(dir + 'terra' + k + '.webp', leggera && typeof k === 'number' ? (dir === 'data/' ? 2048 : 1024) : 0, dir === 'data/' ? 4 : 2))].map(c)); const Q = pronti[dir] = { ...leggi(j), im }; D ||= Q; return Q; })().catch(e => { delete presi[dir]; throw e; });
}
// raggio alla posizione q lungo il giro: base e direzione (x est, y nord)
function ray(q, D) { const [sx, s, n] = D.seg, L = n - s, a = PI * R0, P = 2 * (L + a); q = ((q % P) + P) % P; if (q < L) return [sx, s + q, -1, 0]; q -= L; if (q < a) { const t = q / R0 - PI / 2; return [sx, n, Math.sin(t), Math.cos(t)]; } q -= a; if (q < L) return [sx, n - q, 1, 0]; const t = PI / 2 + (q - L) / R0; return [sx, s, Math.sin(t), Math.cos(t)]; }
function where(x, y, D) { const [sx, s, n] = D.seg, L = n - s, a = PI * R0; if (y >= s && y <= n) return x < sx ? [y - s, sx - x] : [L + a + n - y, x - sx]; const N = y > n, dx = x - sx, dy = y - (N ? n : s), t = Math.atan2(dx, dy); return [N ? L + (t + PI / 2) * R0 : 2 * L + a + ((t < 0 ? t + 2 * PI : t) - PI / 2) * R0, Math.hypot(dx, dy)]; }
export const height = (x, y) => (D ? quota(x, y, D) : -1); // quota in metri sul lago; negativa in acqua
export function quota(x, y, D) {
  const [q, r] = where(x, y, D), Q = D.q, w = D.nv + 1; let a = 0, b = D.nu; while (b - a > 1) { const m = (a + b) >> 1; Q[m] <= q ? a = m : b = m; } const f = (q - Q[a]) / (Q[a + 1] - Q[a]);
  const col = c => { const o = c * w; if (r <= D.d[o]) return -1.6; let i = 0, j = D.nv; while (j - i > 1) { const m = (i + j) >> 1; D.d[o + m] <= r ? i = m : j = m; } const g = Math.min(1, (r - D.d[o + i]) / (D.d[o + i + 1] - D.d[o + i])); return D.z[o + i] * (1 - g) + D.z[o + i + 1] * g; }; return col(a) * (1 - f) + col(a + 1) * f;
}
export const CREDITI = [ // da mostrare nel gioco: lo chiedono le licenze
  'Ortofoto Digitale 2015 - PAT e rilievo LiDAR 2014/2018: Ufficio Sistemi Informativi - Servizio Geologico (Provincia Autonoma di Trento), CC BY 2.5 IT e CC BY 4.0, rielaborati',
  'Quote: TINITALY 1.1, INGV, doi.org/10.13127/tinitaly/1.1, CC BY 4.0, rielaborate',
  'Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017), CC BY 4.0',
  'San Francisco: ortofoto NAIP (USDA) e rilievo 3DEP, U.S. Geological Survey, pubblico dominio; edifici: Building Footprints, DataSF, PDDL',
  'Nazaré: Ortofotos 2018 e MDT 2 m do litoral, Direção-Geral do Território (DGT), CC BY 4.0, rielaborati; quote: Terrain Tiles, Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers, ETOPO1 (NOAA)'];
export const shoreline = () => (D ? D.riva : []); // poligono chiuso dell'acqua [[x, y], ...] in coordinate di gioco, per la mappa
export class Terra {
  // shared: uSun, uNoise, uLow; glsl: { SKY, HAZEF }; leggera: telefoni e avvii prudenti
  constructor(scene, shared, glsl, leggera = false, dir = 'data/') { this.leggera = leggera; this.dir = dir; this.scene = scene; this.shared = shared; this.glsl = glsl; this.g = new THREE.Group(); this.tris = 0; }
  async build(tick = async () => { }) { // tick(0..1): lascia respirare la pagina
    const D = this.D = await loadTerra(this.dir, this.leggera, k => tick(k * .5)); await tick(.5); const nu = D.nu / D.ns, nv = D.nv, w = nv + 1, idx = new Uint32Array(nu * nv * 6); let k = 0; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j, b = a + w; idx[k++] = a; idx[k++] = a + 1; idx[k++] = b + 1; idx[k++] = a; idx[k++] = b + 1; idx[k++] = b; }
    const index = new THREE.BufferAttribute(idx, 1); this.mats = [];
    for (let s = 0; s < D.ns; s++) {
      const pos = new Float32Array((nu + 1) * w * 3), uv = new Float32Array((nu + 1) * w * 2); let p = 0, u = 0; for (let i = 0; i <= nu; i++) { const c = s * nu + i, [bx, by, dx, dy] = ray(D.q[c], D); for (let j = 0; j <= nv; j++) { const o = c * w + j, r = D.d[o]; pos[p++] = bx + dx * r; pos[p++] = D.z[o]; pos[p++] = -(by + dy * r); uv[u++] = i / nu; uv[u++] = j / nv; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); g.computeBoundingSphere();
      const t = this.tex(D.im[2 + s * 2]), tc = this.tex(D.im[3 + s * 2]); t.format = THREE.RedFormat; t.anisotropy = 16; // luminanza fitta (1 byte), colore a parte
      const MIS = `${D.cw || 4096}.,${D.ch || 1024}.`, m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...this.shared, tA: { value: t }, tB: { value: tc }, uK: { value: D.luce } }, vertexShader: 'varying vec3 vP,vN; varying vec2 vT; void main(){ vP=position; vN=normal; vT=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
        fragmentShader: this.glsl.SKY + this.glsl.HAZEF + '\n' + /* glsl */`varying vec3 vP,vN; varying vec2 vT; uniform sampler2D tA,tB; uniform float uK;
          float N(vec2 p){ return texture2D(uNoise,p).r; }
          float G(vec2 p, float f){ vec2 q=vec2(p.x*.83+p.y*.56,p.y*.83-p.x*.56)*3.37; return mix(N(p)+N(q)-1.,N(p*2.)+N(q*2.)-1.,f); }
          void main(){ vec3 V=vP-cameraPosition; float dist=length(V); vec3 c; float Y;
            if(uLow>.5){ vec2 dx=dFdx(vT)*vec2(${MIS}), dy=dFdy(vT)*vec2(${MIS}); float l=max(0.,.25*log2(max(dot(dx,dx),1e-6)*max(dot(dy,dy),1e-6))); c=textureLod(tB,vT,max(0.,l-1.5)).rgb; Y=textureLod(tA,vT,l).r; } // senza anisotropia
            else { c=texture2D(tB,vT).rgb; Y=texture2D(tA,vT,-.4).r; }
            c=max(c+Y-dot(c,vec3(.299,.587,.114)),0.); c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c))*uK;
            // da vicino la texture non basta: grana ancorata al terreno, sempre larga qualche pixel (mai piu' fine, quindi non sfarfalla)
            if(uLow<.5){ float px=max(length(dFdx(vP)),1e-4), tp=length(dFdx(vT)*vec2(${MIS})), k=smoothstep(.95,.22,tp); if(k>0.){ float l=log2(.019/px), s=exp2(floor(l)), f=fract(l); vec3 w=pow(abs(normalize(vN)),vec3(5.)); w/=w.x+w.y+w.z; float d=0.;
              if(w.x>.04) d+=w.x*G(vP.zy*s,f); if(w.y>.04) d+=w.y*G(vP.xz*s,f); if(w.z>.04) d+=w.z*G(vP.xy*s,f); c*=1.+k*d*1.7; } }
            c=haze(c,V/dist,dist); gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }` });
      const M = new THREE.Mesh(g, m); this.mats.push(m); this.g.add(M); this.tris += nu * nv * 2; await tick(.5 + .5 * (s + 1) / D.ns);
    }
    if (D.alberi.length) this.alberi(); if (D.case.length) this.case(); if (D.barche) this.barche(); this.scene.add(this.g); return this;
  }
  tex(im, srgb) { const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }
  // cielo con le nuvole rese fuori linea; sky: la sfera di World
  cielo(sky) {
    const D = this.D, t = this.tex(D.im[1]); t.wrapS = THREE.RepeatWrapping; this.rif = { value: 0 }; const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...this.shared, tC: { value: t }, uRif: this.rif }, vertexShader: sky.material.vertexShader, fragmentShader: this.glsl.SKY + this.glsl.HAZEF + '\n' + /* glsl */`varying vec3 vD; uniform sampler2D tC; uniform float uRif;
      void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d); float s=max(dot(d,uSun),0.); vec2 p=d.xz/(max(d.y,0.)+.16);
        if(uLow<.5){ float ci=smoothstep(.50,.92,cloudN(p*vec2(.050,.12)+.2))*.34*smoothstep(.12,.50,d.y); c=mix(c,vec3(1.0,.985,.96)*(1.+.5*pow(s,8.)),ci); }
        float el=asin(clamp(d.y,0.,1.))/1.0821; if(el<1.&&d.y>0.){ vec2 u=vec2(atan(d.x,-d.z)/6.2831853,1.-pow(el,.66667)); vec4 q=textureLod(tC,u,uRif*3.6); float e=0.; if(uLow<.5&&q.r>.01&&q.r<.999) e=(texture2D(uNoise,p*.9).r-.5)*.55+(texture2D(uNoise,p*2.7+.4).r-.5)*.35; float a=clamp(q.r+e*4.*q.r*(1.-q.r)*.62,0.,1.); vec3 n=mix(vec3(.36,.44,.56),vec3(.60,.70,.84),q.b)+vec3(1.18,1.06,.90)*q.g*1.6*.92*(1.+e*.35); n=haze(n,d,min(2250./max(d.y,.03),46000.)*.8); c=mix(c,n,smoothstep(.02,.95,a)*(1.-.45*uRif)); }
        c+=vec3(1.,.93,.8)*smoothstep(.99965,.9999,dot(d,uSun))*18.; gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }); sky.material.dispose(); sky.material = m; this.mats.push(m);
  }
  riflesso(v) { this.rif.value = v ? 1 : 0; } // mentre si riprende la mappa dei riflessi le nuvole sono piu' morbide: sull'acqua mossa i bordi netti diventano macchie
  // alberi lungo la riva e nelle piane: sagome girate verso chi guarda, con normali vere
  alberi() {
    const D = this.D, nuovo = !!D.pos, A = D.alberi, n = nuovo && this.leggera ? Math.min(4500, A.length / 7) : A.length / 7, a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const o = i * 7, [x, y] = D.pos ? [A[o] / D.pos[2] - D.pos[0], A[o + 1] / D.pos[2] - D.pos[1]] : [A[o] / 9 - 3500, A[o + 1] / 7 - 4500], h = A[o + 3] / 100, r = A[o + 4] >> 8, pi = A[o + 6] >> 8, r2 = (r * 37 % 256) / 256; a.set([x, Math.min(A[o + 2] / 10 - 100, quota(x, y, D) - (pi || nuovo ? 0 : .26 * h)), -y, h], i * 4); const q = v => (v / 255) ** 2 * .25; b.set([q(A[o + 4] & 255), q(A[o + 5] >> 8), q(A[o + 5] & 255), r / 255], i * 4);
      const est = x > 400; c[i * 2] = nuovo ? pi % 8 : pi && h < 6.2 ? (r2 < .8 ? 5 : 2) : r2 < (est ? .16 : .06) ? 4 : r2 < .30 ? 0 : r2 < .46 ? 1 : r2 < .70 ? 2 : r2 < .80 ? 3 : r2 < .84 ? 6 : 7; c[i * 2 + 1] = (A[o + 6] & 255) / 255; }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(c, 2)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { ...this.shared, tT: { value: this.tex(D.im[0]) } }, vertexShader: /* glsl */`attribute vec4 iA,iB; attribute vec2 iC; varying vec3 vP,vC,vR; varying vec4 vT; varying float vL,vY;
        void main(){ vec3 d=cameraPosition-iA.xyz; d.y=0.; d=normalize(d); vec3 r=vec3(d.z,0.,-d.x); float t=iC.x, f=fract(iB.w*7.3)<.5?-1.:1.; float w=(t==4.?1.15:t==1.?.95:.82)*(.88+.24*iB.w); vR=r*f; vec3 p=iA.xyz+r*position.x*f*iA.w*w+vec3(0.,position.y*iA.w-.4,0.)+d*(.5+.3*iA.w); vP=p; vY=position.y; vL=iC.y;
          vec2 u=vec2(position.x*.5+.5,1.-position.y)*.246+.002; vec2 c=vec2(mod(t,4.),floor(t/4.))*.25; vT=vec4(c+u,c+u+vec2(0.,.5)); float k=.74+.52*fract(iB.w*13.7); vec3 al=iB.rgb*1.25*k; float gr=dot(al,vec3(.25,.65,.1));${nuovo ? '' : ' if(t==4.) al=vec3(.030,.048,.020)*(.8+.5*k)*.75; if(t==5.) al=mix(al,vec3(.115,.125,.080)*k,.6); if(t==3.||t==6.) al=mix(al,vec3(.034,.054,.024)*k,.6);'} vC=al*vec3(1.+.25*(fract(iB.w*5.1)-.5),1.,1.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: this.glsl.SKY + this.glsl.HAZEF + (this.glsl.LUCE || '') + '\n' + /* glsl */`varying vec3 vP,vC,vR; varying vec4 vT; varying float vL,vY; uniform sampler2D tT;
        void main(){ float a=texture2D(tT,vT.zw).r; float w=max(fwidth(a),.02); a=clamp((a-.42)/w+.5,0.,1.); if(a<(uLow>.5?.5:.06)) discard; vec3 t=texture2D(tT,vT.xy).rgb; vec3 V=vP-cameraPosition; float dist=length(V); V/=dist; vec2 q=t.xy*2.-1.; vec3 F=normalize(vec3(-V.x,.08,-V.z)); vec3 n=normalize(vR*q.x+vec3(0.,1.,0.)*q.y+F*sqrt(max(0.,1.-dot(q,q)))); float d=dot(n,uSun);
          float L=pow(max((d+.25)/1.25,0.),1.2)*vL; float bk=pow(max(dot(V,uSun),0.),2.)*vL*(.35+.65*(1.-t.b));${nuovo ? ' vec3 am=cieloSu(n)*t.b*(.45+.55*vY);' : ' vec3 am=mix(vec3(.09,.12,.11),vec3(.25,.37,.55),n.y*.5+.5)*t.b*(.45+.55*vY);'}
          vec3 c=vC*(${nuovo ? 'SOLE' : 'vec3(3.15,2.62,1.95)'}*(L*(.35+.65*t.b)*1.05+bk*.45*vec3(1.3,1.5,.6))+am*1.1); if(vY<.09&&t.b>0.) c*=.7; gl_FragColor=vec4(haze(c,V,dist),a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }); const M = new THREE.Mesh(g, m); M.frustumCulled = false; this.mats.push(m); this.g.add(M); this.tris += n * 2; this.nAlberi = n;
  }
  // case: pianta, altezza e tetto dall'ortofoto; finestre e persiane nel colore
  case() {
    const D = this.D, C = D.case, k = 11, n = C.length / k, a = new Float32Array(n * 4), b = new Float32Array(n * 4), w = new Float32Array(n * 3), t = new Float32Array(n * 3), pal = [[.60, .42, .17], [.62, .47, .27], [.70, .64, .52], [.60, .33, .20], [.68, .56, .34], [.46, .22, .14], [.74, .72, .66], [.55, .49, .40], [.62, .38, .29], [.50, .44, .34], [.70, .54, .22], [.76, .75, .71]];
    for (let i = 0; i < n; i++) { const o = i * k; a.set([C[o] / 9 - 3500, C[o + 2] / 10 - 100, -(C[o + 1] / 7 - 4500), C[o + 3] / 100], i * 4); b.set([C[o + 4] / 100, C[o + 5] / 100, C[o + 6] / 1e4, (i * .618) % 1], i * 4); w.set(pal[C[o + 7] % 12], i * 3); t.set([0, 1, 2].map(j => (C[o + 8 + j] / 255) ** 2 * .5), i * 3); }
    // cassa piu' tetto a padiglione: z = 0 a terra, 1 gronda, 2 colmo
    const P = [], q = (...v) => { for (const j of [0, 1, 2, 0, 2, 3]) P.push(...v[j]); }, W = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const u = W[i], v = W[(i + 1) % 4]; q([...u, 0], [...v, 0], [...v, 1], [...u, 1]); } const e = W.map(v => [v[0], v[1], 1.5]), c0 = [-1, 0, 2], c1 = [1, 0, 2]; q(e[0], e[1], c1, c0); q(e[2], e[3], c0, c1); P.push(...e[1], ...e[2], ...c1, ...e[3], ...e[0], ...c0);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); for (const [m, v, s] of [['iA', a, 4], ['iB', b, 4], ['iW', w, 3], ['iT', t, 3]]) g.setAttribute(m, new THREE.InstancedBufferAttribute(v, s)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.shared, vertexShader: /* glsl */`attribute vec4 iA,iB; attribute vec3 iW,iT; varying vec3 vP,vC,vT; varying vec4 vS; varying float vF;
        void main(){ vec2 h=iB.xy; bool lx=h.x>=h.y; float m=min(h.x,h.y), M=max(h.x,h.y), z=position.z; vec2 l; float y; float roof=step(1.25,z); if(z<1.25){ l=position.xy*h; y=z*iA.w-(1.-z)*3.; } else if(z<1.75){ l=position.xy*(h+.55); y=iA.w-.12; } else { float r=max(0.,M-m*.92); l=lx?vec2(position.x*r,0.):vec2(0.,position.x*r); y=iA.w+m*.40; }
          if(z>1.25&&z<1.75&&!lx) l=vec2(-position.y,position.x)*(h+.55); float c=cos(iB.z), s=sin(iB.z); vec2 w=vec2(l.x*c-l.y*s,l.x*s+l.y*c); vP=vec3(iA.x+w.x,iA.y+y,iA.z+w.y); vS=vec4(l,y,iA.w); vF=roof; vC=iW; vT=iT; if(iB.w<.0) vC*=1.; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: this.glsl.SKY + this.glsl.HAZEF + '\n' + /* glsl */`varying vec3 vP,vC,vT; varying vec4 vS; varying float vF;
        void main(){ vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); vec3 V=vP-cameraPosition; float dist=length(V); V/=dist; if(dot(n,V)>0.) n=-n; vec3 al; float ao=1.; float px=max(length(dFdx(vP)),length(dFdy(vP)));
          if(vF>.5){ al=mix(vT*.95,vec3(.27,.115,.062),.55); al*=.86+.30*texture2D(uNoise,vP.xz*.045).r+.12*sin((vS.x+vS.y)*9.)*smoothstep(.35,.1,px); }
          else { float u=abs(n.x*cos(0.)+0.)>2.?0.:0.; vec2 T=normalize(vec2(-n.z,n.x)); float s=dot(vP.xz,T), t=vS.z; al=vC*(.90+.2*texture2D(uNoise,vP.xz*.02+vP.y*.013).r); float fl=fract((t-.4)/3.05), cx=abs(fract(s/2.9)-.5)*2.9, k=smoothstep(1.5,.45,px); float w=smoothstep(.50+px*.5,.50-px*.5,cx)*smoothstep(.30-px*.15,.30+px*.15,fl)*smoothstep(.80+px*.15,.80-px*.15,fl)*step(.4,t); float ps=smoothstep(1.02+px*.5,1.02-px*.5,cx)*smoothstep(.29-px*.15,.29+px*.15,fl)*smoothstep(.81+px*.15,.81-px*.15,fl)*step(.4,t)-w; float hs=fract(dot(vC,vec3(17.3,9.1,31.7)));
            vec3 pc=hs<.4?vec3(.06,.12,.07):hs<.7?vec3(.16,.09,.05):vec3(.34,.32,.28); w=mix(.17,w,k); ps=mix(.16,max(ps,0.),k); al=mix(mix(al,pc,ps),vec3(.035,.042,.05),w); ao=.55+.45*smoothstep(0.,4.,t); ao*=1.-.45*smoothstep(vS.w-1.1,vS.w-.2,t); }
          float L=max(dot(n,uSun),0.); vec3 am=mix(vec3(.12,.135,.13),vec3(.27,.38,.54),n.y*.5+.5)*ao; vec3 c=al*(vec3(3.15,2.62,1.95)*L*(vF>.5?1.:.9)+am*1.15); gl_FragColor=vec4(haze(c,V,dist),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }); const M = new THREE.Mesh(g, m); M.frustumCulled = false; this.mats.push(m); this.g.add(M); this.tris += n * 14; this.nCase = n;
  }
  // barche ormeggiate nei porti, dove stanno nell'ortofoto: scafi bianchi e alberi sottili
  barche() {
    const D = this.D, B = D.barche || [], O = [[-.5, .40], [.12, .5], [.5, 0], [.12, -.5], [-.5, -.40]], pos = [], mast = []; for (const [x, y, l, a] of B) { const c = Math.cos(a), s = Math.sin(a), w = l * .33, P = ([u, v], h, k = 1) => [x + (u * c * l - v * s * w) * k + 0, h, -(y + u * s * l + v * c * w)], T = (...v) => { for (const q of v) pos.push(...q); };
      for (let i = 0; i < 5; i++) { const p = O[i], q = O[(i + 1) % 5]; T(P(p, -.1), P(q, -.1), P(q, .95), P(p, -.1), P(q, .95), P(p, .95)); } for (let i = 1; i < 4; i++) T(P(O[0], .9), P(O[i], .9), P(O[i + 1], .9)); if (l > 5.4) mast.push(...P([.08, 0], .9), ...P([.08, 0], l * 1.22 + 1)); }
    const vs = 'varying vec3 vP; varying float vH; void main(){ vP=position; vH=position.y; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', G = p => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), M = (f, o) => { const m = new THREE.ShaderMaterial({ ...o, uniforms: this.shared, vertexShader: vs, fragmentShader: this.glsl.SKY + this.glsl.HAZEF + (this.glsl.LUCE || '') + '\nvarying vec3 vP; varying float vH; void main(){ vec3 V=vP-cameraPosition; float d=length(V); V/=d; ' + f + '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' }); this.mats.push(m); return m; };
    const h = new THREE.Mesh(G(pos), M('vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); if(dot(n,V)>0.) n=-n; vec3 c=vec3(.66,.67,.66)*(vH<.22?.35:1.); ' + (this.glsl.LUCE ? 'c=luce(c,n,1.,1.);' : 'c*=vec3(3.15,2.62,1.95)*max(dot(n,uSun),0.)+mix(vec3(.12,.15,.16),vec3(.28,.39,.54),n.y*.5+.5);') + ' gl_FragColor=vec4(haze(c,V,d),1.);', { side: THREE.DoubleSide })), a = new THREE.LineSegments(G(mast), M('gl_FragColor=vec4(haze(vec3(1.05,1.0,.92),V,d),clamp(.13/(d*.0008),.10,.9));', { transparent: true, depthWrite: false })); h.frustumCulled = a.frustumCulled = false; this.g.add(h, a); this.tris += pos.length / 9; this.nBarche = B.length;
  }
}
