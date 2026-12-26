// La vista da fuori quando in acqua c'e' chi gioca: gli si sta dietro, bassi, e davanti si vede la barca da raggiungere. Entrando e uscendo la telecamera ci arriva in un secondo, senza salti.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, smooth, wrap } from './wind.js';
const P = new THREE.Vector3(), T = new THREE.Vector3();
// chi si e' in acqua, o niente
export const inAcqua = S => (S && !S.demo && !S.duo && S.b.uomo[S.role === 'timoniere' ? 'helm' : 'crew']) || null;
// cam la telecamera, C il suo stato, orb quanto la si e' girata a mano, u chi nuota, b la barca, h quota dell'acqua li'
export function guardaNuoto(cam, C, orb, u, b, h, dt) {
  const N = C.nu ||= { x: u.x, y: u.y, h, a: u.psi, u }; if (N.u !== u) Object.assign(N, { x: u.x, y: u.y, h, a: u.psi, u }); const k = r => 1 - Math.exp(-dt * r); N.x += (u.x - N.x) * k(6); N.y += (u.y - N.y) * k(6); N.h += (h - N.h) * k(3); N.a = wrap(N.a + wrap(u.psi - N.a) * k(1.3));
  const a = N.a + orb.x, el = clamp(.26 + orb.y, .04, 1.3), r = 6.2 * orb.z, s = Math.sin(a), c = Math.cos(a), su = smooth(3, 9, Math.hypot(b.x - u.x, b.y - u.y)); cam.fov = 54; cam.updateProjectionMatrix(); P.set(N.x - s * Math.cos(el) * r, N.h + .35 + Math.sin(el) * r, -(N.y - c * Math.cos(el) * r)); cam.position.copy(P); cam.up.set(0, 1, 0); cam.lookAt(T.set(N.x + s * 2.2 * su, N.h + .45 + .5 * su, -(N.y + c * 2.2 * su)));
}
// si passa piano da una vista all'altra. nuoto: quale delle due
export function passaggio(cam, C, nuoto, dt) {
  if (C.vNuoto === undefined || !C.vp) { C.vNuoto = nuoto; C.vp = cam.position.clone(); C.vq = cam.quaternion.clone(); C.vm = 0; return; } if (C.vNuoto !== nuoto) { C.vNuoto = nuoto; C.vm = C.vp.distanceTo(cam.position) < 60 ? 1 : 0; C.vp0 = C.vp.clone(); C.vq0 = C.vq.clone(); }
  if (C.vm > 0) { C.vm = Math.max(0, C.vm - dt / 1.1); const k = smooth(0, 1, C.vm); cam.position.lerp(C.vp0, k); cam.quaternion.slerp(C.vq0, k); } C.vp.copy(cam.position); C.vq.copy(cam.quaternion);
}
