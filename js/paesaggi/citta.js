// Gli edifici veri di una citta', uno per scatola: pianta, quota e altezza dai rilievi, facciata disegnata nello shader (forme.js, FACCIATE). Una sola chiamata di disegno.
import * as THREE from '../../vendor/three.module.min.js';
import { FACCIATE, T } from './forme.js';
export const b16 = t => { const s = atob(t), n = s.length >> 1, o = new Uint16Array(n); for (let i = 0; i < n; i++) o[i] = s.charCodeAt(i * 2) | s.charCodeAt(i * 2 + 1) << 8; return o; };
export class Citta {
  // D: i dati del luogo (terra.json): edifici in ordine di quanto si vedono, dieci numeri a testa. senza(x,y): dove c'e' gia' un monumento fatto a mano
  constructor(D, shared, G, leggera, senza = () => false) {
    const teg = D.tegole || [[.245, .112, .070], [.215, .128, .094]], v3 = a => `vec3(${a.join(',')})`, C = b16(D.edifici), k = D.colonne, [XA, YA, KP] = D.pos, N = C.length / k, A = [], B = [], K = []; for (let i = 0; i < N; i++) { const o = i * k, x = C[o] / KP - XA, y = C[o + 1] / KP - YA; if (senza(x, y, C[o + 3] / 100)) continue; A.push(x, C[o + 2] / 50 - 30, -y, C[o + 3] / 100); B.push(C[o + 4] / 100, C[o + 5] / 100, C[o + 6] / 1e4, C[o + 7]); K.push(C[o + 8] >> 8, C[o + 8] & 255, C[o + 9] >> 8, C[o + 9] & 255); }
    this.n = A.length / 4; const P = [], q = (...v) => { for (const j of [0, 1, 2, 0, 2, 3]) P.push(...v[j]); }, W = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const u = W[i], v = W[(i + 1) % 4]; q([...u, i], [...v, i], [...v, i + 10], [...u, i + 10]); } // terzo numero: quale parete, +10 in cima
    const e = W.map(v => [v[0], v[1], 20]), c0 = [-1, 0, 21], c1 = [1, 0, 21]; q(e[0], e[1], c1, c0); q(e[2], e[3], c0, c1); P.push(...e[1], ...e[2], ...c1, ...e[3], ...e[0], ...c0); // tetto: piano, o a padiglione se e' di tegole
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Uint8Array(K), 4, true)); g.instanceCount = this.n; this.g = g;
    this.mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: shared, vertexShader: /* glsl */`attribute vec4 iA,iB,iC; varying vec3 vP,vN; varying vec4 vC,vS; flat varying vec2 vK;
      void main(){ vec2 h=iB.xy; float c=cos(iB.z), s=sin(iB.z), k=floor(iB.w/2048.), teg=mod(floor(iB.w/256.),8.), se=mod(iB.w,256.)/255.; float w=position.z; vec2 l=position.xy*h; vec3 n; float y; vK=vec2(k,se); vec3 muro=iC.rgb*iC.rgb; float lum=iC.a*iC.a;
        if(w<19.5){ float su=step(9.5,w), i=w-10.*su; y=mix(-7.,iA.w+(teg>.5?0.:.55*step(2.5,iA.w)),su); vec2 m=i<.5?vec2(0.,-1.):i<1.5?vec2(1.,0.):i<2.5?vec2(0.,1.):vec2(-1.,0.); n=vec3(m.x*c-m.y*s,0.,-(m.x*s+m.y*c)); bool lungo=abs(m.y)>.5; float L=2.*(lungo?h.x:h.y); vS=vec4((lungo?l.x+h.x:l.y+h.y),y,L,iA.w); vC=vec4(muro,1.); }
        else { float col=w-20.; vK.x=teg>.5?${T.tegole}.:${T.tetto}.; vec3 tc=teg>.5?mix(${v3(teg[0])},${v3(teg[1])},fract(se*7.))*(.78+.5*se):vec3(lum)*vec3(1.,.985,.95); if(teg>.5){ bool lx=h.x>=h.y; float m=min(h.x,h.y), M=max(h.x,h.y), al=min(m*.42,5.4), r=max(0.,M-m*.85); if(col>.5){ l=lx?vec2(position.x*r,0.):vec2(0.,position.x*r); y=iA.w+al*.62; } else { l=(lx?position.xy:vec2(-position.y,position.x))*(h+.5); y=iA.w-al*.38-.05; } n=vec3(0.,1.,0.); } else { l=vec2(position.x*h.x,(col>.5?0.:position.y)*h.y); y=iA.w; n=vec3(0.,1.,0.); } vS=vec4(l,9.,9.); vC=vec4(tc,1.); }
        vP=vec3(iA.x+l.x*c-l.y*s,iA.y+y,iA.z-(l.x*s+l.y*c)); vN=n; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: G.SKY + G.HAZEF + G.LUCE + FACCIATE + /* glsl */`varying vec3 vP,vN; varying vec4 vC,vS; flat varying vec2 vK;
      void main(){ vec3 V=vP-cameraPosition; float dist=length(V); V/=dist; vec3 n=normalize(vN); if(vK.x>8.5&&vK.x<9.5){ n=normalize(cross(dFdx(vP),dFdy(vP))); if(n.y<0.) n=-n; } else if(dot(n,V)>0.) n=-n; float px=max(length(dFdx(vP)),length(dFdy(vP))), ao=1., vt; vec3 al=facciata(vK.x,vC.rgb,vS.x,vS.y,vS.zw,vK.y,px,vt,ao); vec3 c=luce(al,n,1.,ao); if(vt>.01){ vec3 r=reflect(V,n); r.y=abs(r.y)+.02; float F=.05+.95*pow(1.-abs(dot(V,n)),5.); c=mix(c,skyBase(r)*.85,vt*F*.9); }
        gl_FragColor=vec4(haze(c,V,dist),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.m = new THREE.Mesh(g, this.mat); this.m.frustumCulled = false; this.m.matrixAutoUpdate = false; if (leggera) g.instanceCount = Math.min(this.n, 3500); this.triangoli = g.instanceCount * 14;
  }
}
