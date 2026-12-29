// San Francisco vista dall'acqua, fra il ponte e Alcatraz. Terra ed edifici dai dati aperti (tools/luoghi.py), ponte e monumenti costruiti qui.
import * as THREE from '../../vendor/three.module.min.js';
import { Terra } from '../terra.js';
import { Forme, materia, T } from './forme.js';
import { Citta } from './citta.js';
import { ponte, veli } from './goldengate.js';
export async function fai({ world, L, l, G, gruppo, shared, leggera, dir, tick, sole }) {
  const terra = await new Terra(gruppo, shared, G, leggera, dir).build(k => tick(.8 * k)), D = terra.D;
  const citta = new Citta(D, shared, G, leggera); gruppo.add(citta.m);
  const F = new Forme(), mat = materia(shared, G); ponte(F); const corpo = F.maglia(mat); gruppo.add(corpo); veli(shared, G, gruppo);
  const cielo = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: shared, vertexShader: world.skyM.material.vertexShader, fragmentShader: G.SKY + G.HAZEF + 'varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d); c+=vec3(1.,.95,.86)*smoothstep(.99965,.9999,dot(d,uSun))*18.; gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
  await tick(1); return { cielo, terra, citta, corpo, get triangoli() { return terra.tris + citta.triangoli + F.triangoli; } };
}
