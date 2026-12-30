// Tastiera, rotella, gamepad, tocco -> un solo stato di comandi
import { clamp } from './wind.js';
import { impara } from './lingua.js';
export class Input {
  constructor(el, act) {
    this.k = new Set(); this.wheel = 0; this.act = act; this.pad = {}; this.gp = {}; this.look = { x: 0, y: 0 }; this.zoom = 0; this.enabled = false; const K = this.k;
    const one = { g: 'pass', t: 'trap', ' ': 'hoist', x: 'turn', tab: 'role', c: 'role', r: 'right', v: 'cam', f: 'forces', z: 'auto', escape: 'pause', enter: 'enter', h: 'keys', m: 'mute', i: 'full', b: 'peso', l: 'tec', n: 'vento', y: 'farf', k: 'consigli' };
    // cifre e gruppo W A S D Q E contano per dove stanno (su una tastiera francese W e' il tasto con scritto Z), le altre lettere per quello che c'e' scritto
    const key = e => { if (/^(Digit|Numpad)\d$/.test(e.code)) return e.code.slice(-1); const f = /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : '', c = e.key.toLowerCase(); if (f && e.key.length === 1) impara(e.code, e.key); return !f || 'wasdqe'.includes(f) || 'wasdqe'.includes(c) || !/^[a-z]$/.test(c) ? f || c : c; };
    addEventListener('keydown', e => { const k = key(e), tag = e.target.tagName; if (e.ctrlKey || e.metaKey || e.altKey) return; if (!this.enabled) { const scelto = e.target.getAttribute?.('aria-checked') === 'true'; if (k === 'enter' && (scelto || tag !== 'BUTTON' && tag !== 'SUMMARY')) { if (scelto) e.preventDefault(); act('enter'); } if (k === 'escape') act('pause'); return; } if (one[k] || /^arrow/.test(k)) e.preventDefault(); if (e.repeat) return; K.add(k); if (one[k]) act(one[k]); if (tag === 'BUTTON') e.target.blur(); });
    addEventListener('keyup', e => { K.delete(key(e)); }); addEventListener('blur', () => K.clear());
    el.addEventListener('wheel', e => { if (!this.enabled) return; e.preventDefault(); if (e.shiftKey) this.zoom += clamp(e.deltaY || e.deltaX, -90, 90) * .004; else this.wheel += -clamp(e.deltaY, -120, 120) * .00036; }, { passive: false });
    let dr = null; el.addEventListener('pointerdown', e => { dr = { id: e.pointerId, x: e.clientX, y: e.clientY }; el.setPointerCapture?.(e.pointerId); }); el.addEventListener('pointermove', e => { if (!dr || e.pointerId !== dr.id) return; this.look.x += e.clientX - dr.x; this.look.y += e.clientY - dr.y; dr.x = e.clientX; dr.y = e.clientY; }); const up = e => { if (dr && e.pointerId === dr.id) dr = null; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('dblclick', () => act('recenter'));
    // con un dito gia' appoggiato (il pollice sul timone) il browser non fa nascere il clic degli altri: i pulsanti in acqua si premono quando il dito si alza, uno per uno
    document.getElementById('hud')?.addEventListener('touchend', e => { for (const t of e.changedTouches) { const b = t.target.closest?.('button'); if (!b) continue; e.preventDefault(); const r = b.getBoundingClientRect(); if (t.clientX > r.left - 14 && t.clientX < r.right + 14 && t.clientY > r.top - 14 && t.clientY < r.bottom + 14) b.click(); } }, { passive: false });
  }
  // cursori a schermo: x per timone e peso, y per la scotta (spostamento relativo)
  release() { this.pad.body = null; if (this.bodyKnob) this.bodyKnob.style.transform = ''; } // il cursore del peso non deve trascinare nessuno dopo un cambio
  bindPads(L, B, R) {
    this.bodyKnob = B.querySelector('i');
    const mk = (el, axis, spring, name) => { const n = el.querySelector('i'); let id = null, s0 = 0; const set = (v, vis) => { this.pad[name] = v; n.style.transform = axis === 'x' ? `translateX(${vis * (el.clientWidth / 2 - 30)}px)` : `translateY(${vis * (el.clientHeight / 2 - 34)}px)`; }; el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; el.setPointerCapture(id); s0 = axis === 'x' ? e.clientX : e.clientY; mv(e); }); const mv = e => { if (e.pointerId !== id) return; const r = el.getBoundingClientRect(); if (axis === 'x') { const v = clamp((e.clientX - r.left - r.width / 2) / (r.width / 2 - 30), -1, 1); set(v, v); } else { const v = clamp((e.clientY - s0) / 60, -1, 1); set(-v, v); } }; el.addEventListener('pointermove', mv); const up = e => { if (e.pointerId !== id) return; id = null; if (spring) set(null, 0); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); };
    mk(L, 'x', true, 'rud'); mk(B, 'x', false, 'body'); mk(R, 'y', true, 'sheet');
  }
  idlePad() { // fuori dal gioco: Start riprende, A conferma
    if (this.noPad) return; let g = null; try { g = [...(navigator.getGamepads?.() || [])].find(Boolean); } catch { this.noPad = true; } if (!g) return; for (const [i, a] of [[9, 'pause'], [0, 'confirm']]) { const d = (g.buttons[i]?.value || 0) > .5; if (d && !this.gp[i]) this.act(a); this.gp[i] = d; }
  }
  read(role) {
    const q = this.altro?.(); if (q) return q; // in due i comandi li raccoglie js/duoui.js, uno per ruolo
    const K = this.k, h = (a, b) => (K.has(a) ? 1 : 0) - (K.has(b) ? 1 : 0), o = { fine: K.has('shift'), sheet: h('w', 's'), body: h('d', 'a'), sheetD: this.wheel }; this.wheel = 0; const lr = h('arrowright', 'arrowleft'); o.fore = h('arrowup', 'arrowdown'); o.cun = h('6', '5'); o.der = h('8', '7');
    if (role === 'timoniere') { o.rud = lr; o.out = h('2', '1'); o.vang = h('4', '3'); } else { o.jib = h('e', 'q'); o.course = lr; }
    const p = this.pad; if (p.rud != null) { if (role === 'timoniere') o.rudAbs = Math.sign(p.rud) * Math.abs(p.rud) ** 1.4; else o.course = Math.abs(p.rud) > .25 ? Math.sign(p.rud) : 0; } if (p.sheet) o.sheet = p.sheet; if (p.body != null) { o.bodyAbs = p.body; } for (const k of ['jib', 'out', 'vang', 'cun', 'der']) if (p[k]) o[k] = p[k];
    let g = null; if (!this.noPad) try { g = [...(navigator.getGamepads?.() || [])].find(Boolean); } catch { this.noPad = true; } // in certi riquadri il browser vieta il gamepad
    if (g) { const dz = v => (Math.abs(v) < .14 ? 0 : (Math.abs(v) - .14) / .86 * Math.sign(v)), a = g.axes, B = i => g.buttons[i]?.value || 0; const x = dz(a[0] || 0), bx = dz(a[2] || 0); if (x) { if (role === 'timoniere') o.rudAbs = Math.sign(x) * Math.abs(x) ** 1.5; else o.course = Math.sign(x); } if (bx) o.body = bx; { const y = dz(a[3] || 0); if (y) o.fore = -y; } if (B(7) || B(6)) o.sheet = B(7) - B(6); if (role === 'timoniere') { o.vang = o.vang || B(12) - B(13); o.out = o.out || B(15) - B(14); } else o.jib = o.jib || B(5) - B(4); const one = { 0: 'trap', 1: 'pass', 2: 'hoist', 3: 'role', 9: 'pause', 8: 'cam', 10: 'right', 11: 'turn' }; for (const i in one) { const d = B(i) > .5; if (d && !this.gp[i]) this.act(one[i]); this.gp[i] = d; } }
    return o;
  }
}
