// Scene ripetibili per guardare e misurare l'acqua: stesso vento, stesse onde, stessa barca portata dal computer. Le usano misura.html e acqua_foto.py.
// w: la finestra dove gira il gioco (aperta con __hold, cosi' il gioco non va avanti da solo)
export function scena(w = window) {
  const v = w.__v, D = Math.PI / 180, caso = s => { let q = s; w.Math.random = () => (q = (q * 16807) % 2147483647) / 2147483647; };
  const TUTTO = { rud: true, helmY: true, main: true, out: true, vang: true, crewY: true, jib: true, gen: true, hoist: true };
  const CASI = {
    planata: [{ kn: 18, twa: 135, gen: 1, aft: .9, seed: 4, seme: 4242 }, 14], // onde del lago
    salto: [{ kn: 20, twa: 135, gen: 1, aft: .9, onda: 1, ogni: 3, seed: 4, seme: 31415 }, 10.5], // onde di 1 m ogni 3 s: in aria a 13,9 s, atterra a 14,1
    bolina: [{ kn: 16, twa: 45, seed: 4, seme: 4242 }, 14]
  };
  const VISTE = { lato: [-.4, 6.2, .75, -.4, 0, .25, 44], quarto: [-6.4, 3.2, 1.7, .2, .2, .2, 48], basso: [-5.2, 1.6, .55, 0, .5, .25, 46], alto: [-6, .02, 17, -6.01, 0, 0, 52], dietro: [-9.5, 1.2, 3.0, 0, 0, .4, 50], mezzo: [-13, 7, 5, -3, 0, 0, 46] }; // avanti, sottovento, alto; dove guarda; campo
  const Z = {
    CASI, VISTE, fissa: null, o: {},
    via(nome, q = 'media') {
      const [o, sec] = CASI[nome]; caso(o.seed); Object.assign(v.cfg, { mode: 'libera', role: 'timoniere', holder: 'crew', help: 'esperto', mate: 'esperto', quality: q, danni: false, eq: 'solo', vis: 0 });
      v.cfg.wind = { mean: o.kn, gust: .1, gustFreq: 0, lull: .1, lullFreq: 0, shift: 2, waves: .65, ...(o.onda ? { onda: o.onda, ogni: o.ogni } : {}) }; v.setQ(); const R = w.Math.random; w.Math.random = () => o.seme / 99999; v.begin(false); w.Math.random = R; v.hold(true); caso(o.seed);
      const S = v.S, b = S.b, a = S.ai; a.solo = true; Object.assign(a.ctl, TUTTO); a.ctl.aft = o.aft == null; a.goal = { mode: o.twa > 100 ? 'lasco' : 'bolina', side: 1, twa: null, hold: false }; b.psi = (180 - o.twa) * D; b.TWA = o.twa * D; b.u = o.gen ? 5 : 3; b.helmY = b.cmd.helmY = .9; b.crewY = b.cmd.crewY = .85; b.boom = -(o.twa > 100 ? 50 : 8) * D;
      if (o.gen) { b.holder = 'helm'; b.hoist = 1; b.cmd.gen_up = true; b.curl = [0, 0, 0]; a.hoistWant = true; } b.aft = b.cmd.aft = o.aft ?? 0; b.posa(S.waves); this.o = o; w.document.getElementById('hud').style.opacity = 0; this.regata = false; for (let i = 0; i < sec * 120; i++) this.tic(); S.ev.length = 0; return this.info(); },
    // sei barche: una regata di bolina con cinque rivali messi attorno alla mia
    sei(q = 'media') {
      caso(4); Object.assign(v.cfg, { mode: 'regata', role: 'timoniere', holder: 'crew', help: 'esperto', mate: 'esperto', rival: 'buono', rivali: 5, quality: q, danni: false, eq: 'solo', vis: 0 }); v.cfg.wind = { mean: 16, gust: .1, gustFreq: 0, lull: .1, lullFreq: 0, shift: 2, waves: .6 }; v.setQ(); const R = w.Math.random; w.Math.random = () => .04242; v.begin(false); w.Math.random = R; v.hold(true); caso(4);
      const S = v.S; S.ai.solo = true; Object.assign(S.ai.ctl, TUTTO); this.o = {}; this.regata = true; w.document.getElementById('hud').style.opacity = 0; for (let i = 0; i < 120 * 40; i++) this.tic(); S.ev.length = 0; const b = S.b, L = b.windSide, f = [Math.sin(b.psi), Math.cos(b.psi)], s = [f[1], -f[0]];
      [[2, -8], [-9, 5], [11, 4], [-12, -7], [16, -14]].forEach(([a, l], i) => { const q = S.altri[i]?.b; if (q) Object.assign(q, { x: b.x + f[0] * a + s[0] * l * L, y: b.y + f[1] * a + s[1] * l * L, psi: b.psi, u: b.u, v: b.v, phi: b.phi, heave: b.heave, pitch: b.pitch, boom: b.boom, TWA: b.TWA, mode: 'sail' }); }); return this.info(); },
    tic() { const S = v.S, h = 1 / 120; if (this.regata) { S.step(h, {}); return; } S.t += h; S.ai.step(h); if (this.o.aft != null) S.b.cmd.aft = this.o.aft; S.b.step(h, S.field, S.waves); S.b.ev.length = 0; },
    fisica() { this.tic(); this.tic(); v.S.ev.length = 0; }, disegna(dt = 1 / 60) { if (this.fissa) this.guarda(this.fissa); v.render(dt); },
    passo(n = 1) { for (let i = 0; i < n; i++) { this.fisica(); this.disegna(); } return this.info(); },
    info() { const b = v.S.b; return { t: +b.t.toFixed(2), nodi: +b.speedKn.toFixed(1), aria: +b.aria.toFixed(2), bagnato: +b.bag.toFixed(2), modo: b.mode, altre: v.S.altri.map(q => Math.round(Math.hypot(q.b.x - b.x, q.b.y - b.y))) }; },
    guarda(nome) { if (nome === 'gioco') { v.C.fix = null; return; } const q = VISTE[nome], b = v.S.b, M = v.model.root; M.updateMatrixWorld(); const I = M.matrixWorld.clone().invert(), F = [Math.sin(b.psi), Math.cos(b.psi)], S = [F[1], -F[0]], l = -b.windSide, V = (f, s, h) => { const p = M.position.clone().set(b.x + F[0] * f + S[0] * s * l, b.wave.h + h, -(b.y + F[1] * f + S[1] * s * l)).applyMatrix4(I); return [p.x, p.y, p.z]; }; v.C.fix = [...V(q[0], q[1], q[2]), ...V(q[3], q[4], q[5]), q[6]]; }
  };
  return Z;
}
