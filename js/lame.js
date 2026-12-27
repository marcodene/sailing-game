// La lama d'acqua: il velo continuo che lo scafo stacca dal pelo del lago, prima che si rompa in gocce. E' il baffo di prua quando si va piano, il ventaglio ai due lati quando si plana.
// Ogni istante ogni fetta di scafo lancia un filo d'acqua, dal punto e con la velocita' che misura il contatto (js/scafo.js). Qui si ricorda l'ultimo mezzo secondo e si tende una superficie fra i fili: da se' si alza sulle onde, si apre in planata, resta da una parte sola quando la barca sbanda.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
const ETA = [0, .025, .055, .09, .13, .175, .225, .28, .345, .42, .50], NE = ETA.length, STO = 44, KD = .9; // eta' dei fili in secondi, fotogrammi ricordati, quanto li frena l'aria
export class Lame {
  constructor(scene, world, barche = 3, n = 32) {
    this.n = n; this.barche = barche; const nv = barche * 2 * n * NE, g = this.g = new THREE.BufferGeometry(), at = (k, a) => { const b = new THREE.BufferAttribute(new Float32Array(nv * k), k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(a, b); return b.array; }; this.p = at(3, 'position'); this.no = at(3, 'normal'); this.a = at(4, 'aL'); this.al = at(1, 'aA'); this.sv = at(1, 'aV'); // aA: quanto e' alto sull'acqua; aV: con che velocita' e' partito
    const ix = []; for (let q = 0; q < barche * 2; q++) for (let i = 0; i < n - 1; i++) for (let j = 0; j < NE - 1; j++) { const a = (q * n + i) * NE + j, b = a + NE; ix.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(ix); this.passo = (n - 1) * (NE - 1) * 6 * 2;
    this.posti = Array.from({ length: barche }, () => ({ di: null, k: 0, m: 0, t: new Float64Array(STO), P: new Float32Array(STO * n * 6), V: new Float32Array(STO * n * 6), I: new Float32Array(STO * n * 2) }));
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { uNoise: world.wu.uNoise, uSun: world.wu.uSun }, vertexShader: 'attribute vec4 aL; attribute float aA,aV; varying float vA,vV; varying vec4 vL; varying vec3 vP,vN; void main(){ vL=aL; vA=aA; vV=aV; vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uSun; varying float vA,vV; varying vec4 vL; varying vec3 vP,vN; void main(){ float eta=vL.z, k=smoothstep(.0,.24,vL.w); if(k<.01) discard;
        // il disegno viaggia col filo: e' legato a dove e quando l'acqua si e' staccata
        float q=eta/.5, n1=texture2D(uNoise,vec2(vL.x*.71,vL.y*.47)).r; vec2 u=vec2(vL.x+(n1-.5)*.22*q,vL.y); float n2=texture2D(uNoise,u*vec2(1.9,.83)+.3).r, n3=texture2D(uNoise,u*vec2(4.7,2.1)+.7).r, n4=texture2D(uNoise,u*vec2(10.3,5.3)+.2).r, n5=texture2D(uNoise,u*vec2(23.,12.7)+.4).r;
        float n=n1*.20+n2*.30+n3*.26+n4*.15+n5*.09, so=mix(.36,.70,smoothstep(.0,.60,q))+(1.-k)*.30, velo=smoothstep(so-.05,so+.13,n);              // intero alla radice, poi si buca e si sfrangia
        float grana=smoothstep(.52,.66,n5*.65+n4*.35)*smoothstep(so-.17,so+.02,n)*smoothstep(.04,.22,q); // gocce attorno agli orli
        vec3 V=normalize(cameraPosition-vP), N=normalize(vN); if(dot(N,V)<0.) N=-N; N=normalize(N+vec3(n3-.5,n4-.5,n2-.5)*1.7); float f=.03+.97*pow(1.-max(dot(N,V),0.),5.), so1=max(dot(N,uSun),0.), tr=pow(max(dot(-V,uSun),0.),4.), sp=pow(max(dot(N,normalize(V+uSun)),0.),70.);
        float svelta=smoothstep(4.2,7.6,vV); // un getto veloce si sbriciola subito: in planata il velo e' bianco gia' alla radice
        float bolle=velo*clamp(smoothstep(.0,.09-.06*svelta,eta)*(.30+.45*svelta+1.0*n4)+(n5-.5)*.5,0.,1.); vec3 acqua=mix(vec3(.030,.120,.120),vec3(.50,.62,.72),f), spuma=vec3(.46,.55,.61)*(.58+.42*N.y)+vec3(1.,.90,.72)*(.55*so1+.55*tr+.05); spuma*=.74+.55*n5;
        float av=velo*(.12+.40*f+sp*.5)*smoothstep(.55,.10,q), ab=max(bolle*(.66+.22*svelta),grana*(.62+.20*svelta)), a=(ab+av*(1.-ab))*smoothstep(.96,.50,q)*smoothstep(.02,.07,vA)*smoothstep(.10,.45,length(cameraPosition-vP)); if(a<.01) discard; gl_FragColor=vec4(mix(acqua+vec3(1.,.9,.7)*sp*1.8,spuma,ab/max(ab+av*(1.-ab),.001)),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.m.frustumCulled = false; this.m.renderOrder = 5; scene.add(this.m); g.setDrawRange(0, 0);
  }
  reset() { for (const q of this.posti) { q.di = null; q.m = 0; } this.g.setDrawRange(0, 0); }
  // lista: [barca, contatto] delle barche vicine, la mia per prima. vento: [est, nord] m/s
  update(dt, lista, vento) {
    const { n, p, a, no } = this, wx = vento[0] * .25, wz = -vento[1] * .25; let viva = 0;
    for (let q = 0; q < this.barche; q++) {
      const S = this.posti[q], L = lista[q], o0 = q * 2 * n * NE; if (!L || !L[1].ok) { S.m = 0; if (S.vivo) { for (let i = 0; i < 2 * n * NE; i++) a[(o0 + i) * 4 + 3] = 0; S.vivo = false; } continue; }
      const [b, c] = L; if (S.di !== b) { S.di = b; S.m = 0; } if (dt > 0 || !S.m) { S.k = (S.k + STO - 1) % STO; S.m = Math.min(STO, S.m + 1); S.t[S.k] = b.t; S.P.set(c.P, S.k * n * 6); S.V.set(c.V, S.k * n * 6); S.I.set(c.I, S.k * n * 2); } S.vivo = true; viva = q + 1;
      for (let j = 0; j < NE; j++) { // per ogni eta' si cerca nel passato il momento in cui il filo si e' staccato
        const t0 = b.t - ETA[j]; let h = 0; while (h < S.m - 1 && S.t[(S.k + h) % STO] > t0) h++; const A = (S.k + Math.max(0, h - 1)) % STO, B = (S.k + h) % STO, f = S.t[A] > S.t[B] ? clamp((S.t[A] - t0) / (S.t[A] - S.t[B]), 0, 1) : 0, tn = lerp(S.t[A], S.t[B], f), et = b.t - tn, corto = S.t[B] > t0 + .012 && h === S.m - 1, e = (1 - Math.exp(-KD * et)) / KD;
        for (let i = 0; i < 2 * n; i++) { const u = i * 3, v = (o0 + i * NE + j), w = v * 3, y0 = lerp(S.P[A * n * 6 + u + 1], S.P[B * n * 6 + u + 1], f), I = lerp(S.I[A * n * 2 + i], S.I[B * n * 2 + i], f); p[w] = lerp(S.P[A * n * 6 + u], S.P[B * n * 6 + u], f) + lerp(S.V[A * n * 6 + u], S.V[B * n * 6 + u], f) * e + wx * (et - e); p[w + 2] = lerp(S.P[A * n * 6 + u + 2], S.P[B * n * 6 + u + 2], f) + lerp(S.V[A * n * 6 + u + 2], S.V[B * n * 6 + u + 2], f) * e + wz * (et - e); let y = y0 + lerp(S.V[A * n * 6 + u + 1], S.V[B * n * 6 + u + 1], f) * e - 4.9 * et * et, k = corto ? 0 : I; const sotto = y0 - y; if (sotto > 0) { k *= 1 - smooth(0, .10, sotto); y = y0 - Math.min(sotto, .04); } p[w + 1] = y + .012; this.al[v] = j ? Math.max(0, y - y0) + .03 * (1 - j / NE) : .08; this.sv[v] = Math.hypot(S.V[B * n * 6 + u], S.V[B * n * 6 + u + 1], S.V[B * n * 6 + u + 2]); // un velo steso sull'acqua non e' piu' un velo
         
          a[v * 4] = c.s.X[i % n] + (i < n ? 0 : 7.3); a[v * 4 + 1] = (tn * 4.6) % 97; a[v * 4 + 2] = et; a[v * 4 + 3] = k; } }
      for (let i = 0; i < 2 * n; i++) { const l = i < n ? 0 : n, i0 = Math.max(l, i - 1), i1 = Math.min(l + n - 1, i + 1); for (let j = 0; j < NE; j++) { const A = (o0 + i0 * NE + j) * 3, B = (o0 + i1 * NE + j) * 3, C = (o0 + i * NE + Math.max(0, j - 1)) * 3, E = (o0 + i * NE + Math.min(NE - 1, j + 1)) * 3, ax = p[B] - p[A], ay = p[B + 1] - p[A + 1], az = p[B + 2] - p[A + 2], bx = p[E] - p[C], by = p[E + 1] - p[C + 1], bz = p[E + 2] - p[C + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, m = Math.hypot(x, y, z) || 1, w = (o0 + i * NE + j) * 3, s = y < 0 ? -1 / m : 1 / m; no[w] = x * s; no[w + 1] = y * s; no[w + 2] = z * s; } }
    }
    this.g.setDrawRange(0, viva * this.passo); const A = this.g.attributes; A.position.needsUpdate = A.normal.needsUpdate = A.aL.needsUpdate = A.aA.needsUpdate = A.aV.needsUpdate = true;
  }
}
