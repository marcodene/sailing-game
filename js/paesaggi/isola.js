// Terra vicina a maglia fitta, col colore gia' illuminato fuori linea: Alcatraz (tools/luoghi.py, tappa alcatraz) e la rupe di Nazaré, un nastro lungo il ciglio (tappa rupe)
import * as THREE from '../../vendor/three.module.min.js';
import { b16 } from './citta.js';
const foto = async (url, leggera) => { const r = await fetch(url); if (!r.ok) throw new Error('manca ' + url); const b = await r.blob(), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; let im = await createImageBitmap(b, o); if (leggera) { const [w, h] = [im.width >> 1, im.height >> 1]; im.close?.(); im = await createImageBitmap(b, { ...o, resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); } const t = new THREE.Texture(im); t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
// il colore cotto piu' una grana ancorata alla roccia, per quando si passa vicino
const materia = (t, luce, shared, G) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, tI: { value: t }, uK: { value: luce } }, vertexShader: 'varying vec3 vP,vN; varying vec2 vT; void main(){ vP=position; vN=normal; vT=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: G.SKY + G.HAZEF + /* glsl */`varying vec3 vP,vN; varying vec2 vT; uniform sampler2D tI; uniform float uK;
    void main(){ vec3 V=vP-cameraPosition; float d=length(V); V/=d; vec3 c=texture2D(tI,vT).rgb*uK, n=normalize(vN); float r=1.-abs(n.y); vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; float px=max(length(dFdx(vP)),length(dFdy(vP))), g=0.; for(int i=0;i<2;i++){ float f=i<1?.031:.11, k=smoothstep(.35/f*.02,.06/f*.02,px); g+=k*(w.x*texture2D(uNoise,vP.zy*vec2(1.,1.6)*f).r+w.y*texture2D(uNoise,vP.xz*f).r+w.z*texture2D(uNoise,vP.xy*vec2(1.,1.6)*f).r-.5)*(i<1?.9:.8); } c*=max(.3,1.+g*(.45+1.3*smoothstep(.15,.5,r))); gl_FragColor=vec4(haze(c,V,d),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
const maglia = (P, U, I, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere(); const M = new THREE.Mesh(g, m); M.matrixAutoUpdate = false; M.triangoli = I.length / 3; return M; };
export async function isola(q, dir, shared, G, leggera) {
  const t = await foto(dir + q.img, leggera), Z = b16(q.z), { nx, ny, lx, ly } = q, c = Math.cos(q.giro), s = Math.sin(q.giro), P = new Float32Array((nx + 1) * (ny + 1) * 3), U = new Float32Array((nx + 1) * (ny + 1) * 2), I = []; for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) { const u = (i / nx - .5) * lx, v = (.5 - j / ny) * ly; P[k * 3] = q.x + u * c - v * s; P[k * 3 + 1] = Z[k] / 100 - 10; P[k * 3 + 2] = -(q.y + u * s + v * c); U[k * 2] = i / nx; U[k * 2 + 1] = j / ny; if (i < nx && j < ny) { const a = k, b = k + nx + 1; if (Math.max(Z[a], Z[a + 1], Z[b], Z[b + 1]) > 1000) I.push(a, b, a + 1, a + 1, b, b + 1); } }
  return maglia(P, U, I, materia(t, q.luce, shared, G));
}
// nastro: posti scritti uno per uno, nx lungo la riva e ny dal pianoro all'acqua
export async function nastro(q, dir, shared, G, leggera) {
  const t = await foto(dir + q.img, leggera), X = b16(q.x), Y = b16(q.y), Z = b16(q.z), { nx, ny } = q, P = new Float32Array(X.length * 3), U = new Float32Array(X.length * 2), I = []; for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) { P[k * 3] = X[k] / 16 - 4000; P[k * 3 + 1] = Z[k] / 100 - 10; P[k * 3 + 2] = 4000 - Y[k] / 8; U[k * 2] = i / nx; U[k * 2 + 1] = j / ny; if (i < nx && j < ny) { const a = k, b = k + nx + 1; if (Math.max(Z[a], Z[a + 1], Z[b], Z[b + 1]) > 960) I.push(a, b, a + 1, a + 1, b, b + 1); } }
  return maglia(P, U, I, materia(t, q.luce, shared, G));
}
