// Nazaré vista dal mare, davanti al faro. Terra, case e riva dai dati aperti (tools/luoghi.py); forte, faro, santuario e moli fatti a mano nelle loro misure (nazare_cose.js).
import * as THREE from '../../vendor/three.module.min.js';
import { Terra } from '../terra.js';
import { Forme, materia } from './forme.js';
import { Citta } from './citta.js';
import { nastro } from './isola.js';
import { riva } from './riva.js';
import { VOLTA } from './luce.js';
import { cose, TOLTI, QF } from './nazare_cose.js';
export async function fai({ world, L, l, G, gruppo, shared, leggera, dir, tick }) {
  const terra = await new Terra(gruppo, shared, G, leggera, dir).build(k => tick(.8 * k)), D = terra.D; let tris = terra.tris, citta = null;
  if (D.edifici) { citta = new Citta(D, shared, G, leggera, (x, y) => TOLTI.some(([a, b, r]) => Math.hypot(x - a, y - b) < r)); gruppo.add(citta.m); tris += citta.triangoli; } await tick(.9);
  const rupe = D.rupe ? await nastro(D.rupe, dir, shared, G, leggera) : null; if (rupe) { gruppo.add(rupe); tris += rupe.triangoli; }
  const F = new Forme(); cose(F, L); gruppo.add(F.maglia(materia(shared, G))); tris += F.triangoli;
  const cielo = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: shared, vertexShader: world.skyM.material.vertexShader, fragmentShader: G.SKY + G.HAZEF + VOLTA(l) });
  await tick(1); return { cielo, terra, citta, riva: await riva(D, dir), triangoli: tris, suolo: (x, y) => (x > -1317 && x < -1277 && y > 169 && y < 194 ? QF + 7.2 : rupe?.suolo(x, y) ?? null) }; // sulla terrazza del forte si sta in cima alle mura, sul ciglio sopra il nastro
}
