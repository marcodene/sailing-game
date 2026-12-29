// San Francisco vista dall'acqua, fra il ponte e Alcatraz. Terra, edifici e riva dai dati aperti (tools/luoghi.py), ponte, isola e monumenti costruiti a mano nelle loro misure, nebbia che entra dal Golden Gate (luce.js).
import * as THREE from '../../vendor/three.module.min.js';
import { Terra } from '../terra.js';
import { Forme, materia } from './forme.js';
import { Citta } from './citta.js';
import { isola } from './isola.js';
import { riva } from './riva.js';
import { VOLTA } from './luce.js';
import { ponte, veli } from './goldengate.js';
import { monumenti, alcatraz, bayBridge, TOLTI } from './monumenti_sf.js';
export async function fai({ world, L, l, G, gruppo, shared, leggera, dir, tick }) {
  const terra = await new Terra(gruppo, shared, G, leggera, dir).build(k => tick(.8 * k)), D = terra.D, via = TOLTI(L); let tris = terra.tris;
  const citta = new Citta(D, shared, G, leggera, (x, y, h) => via.some(([a, b, r, q, su = -1e9]) => h > q && y > su && Math.hypot(x - a, y - b) < r)); gruppo.add(citta.m); tris += citta.triangoli; await tick(.85);
  for (const q of D.isole || []) { const m = await isola(q, dir, shared, G, leggera); gruppo.add(m); tris += m.triangoli; }
  const F = new Forme(), mat = materia(shared, G); ponte(F); alcatraz(F); monumenti(F, L); bayBridge(F, L); gruppo.add(F.maglia(mat)); tris += F.triangoli; veli(shared, G, gruppo); await tick(.95);
  const cielo = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: shared, vertexShader: world.skyM.material.vertexShader, fragmentShader: G.SKY + G.HAZEF + VOLTA(l) });
  await tick(1); return { cielo, terra, citta, riva: await riva(D, dir), triangoli: tris };
}
