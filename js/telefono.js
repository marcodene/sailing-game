// Un telefono vero, dove una pagina non e' sola: lo schermo che non si deve spegnere mentre si naviga, un'altra applicazione e ritorno, il suono che il sistema toglie, la scheda grafica persa e ridata, la tastiera a schermo sopra i campi, la schermata Home.
// Vale solo dove si gioca col dito (body.touch): sul computer qui non succede niente. I comandi stanno in js/tocco.js.
import { T } from './lingua.js';
const $ = i => document.getElementById(i), html = document.documentElement;
// aperta dalla schermata Home: e' gia' a tutto schermo e non c'e' niente da chiedere
export const daCasa = () => navigator.standalone === true || matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches && !(document.fullscreenElement || document.webkitFullscreenElement);

// I riflessi del paesaggio li disegna una volta sola la scheda grafica: persa lei, si rifanno. Quelli degli altri luoghi quando ci si torna. Tutto il resto (figure, forme, colori) three.js lo rimanda da se', e onde e schiuma nascono a ogni fotogramma
export function riaccendi(W) { for (const id in W.posti) { W.posti[id].env = null; W.posti[id].campo ||= [0, 0]; } const p = W.posto; W.envMap(p); W.wu.uEnv.value = p.env.texture; W.scene.environment = p.amb; W.mirDirty = true; W.field.first = true; }

export class Telefono {
  // a: { tocco, snd, cfg, store, stato(), pausa(), rete(), stanza(), dentro(): c'e' un pannello aperto sul menu?, indietro(), schermo: c'e' lo schermo intero? }
  constructor(a) {
    this.a = a; this.luce = null; this.alta = 0; this.chiesta = -1e9; this.tornata = -1e9; if (daCasa()) document.body.classList.add('app');
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.via(); else this.torna(); }); setInterval(() => this.passo(), 1000);
    for (const n of ['touchend', 'pointerup', 'keydown']) addEventListener(n, () => { this.suono(); if (n !== 'keydown') this.tappa(); }, true); addEventListener('popstate', () => this.indietro());
    const V = window.visualViewport; if (V) for (const n of ['resize', 'scroll']) V.addEventListener(n, () => this.tastiera()); document.addEventListener('focusin', e => { this.tastiera(); if (this.alta) e.target.scrollIntoView({ block: 'center' }); setTimeout(() => this.tastiera(), 350); }); document.addEventListener('focusout', () => setTimeout(() => { this.tastiera(); if (this.on && !this.scrive) scrollTo(0, 0); }, 60)); // chiusa la tastiera, Safari lascia la pagina spostata
    const quanto = () => innerWidth + 'x' + innerHeight; let misura = quanto(); addEventListener('resize', () => { misura = quanto(); }); addEventListener('orientationchange', () => { for (const t of [260, 800]) setTimeout(() => { if (this.on && misura !== quanto()) dispatchEvent(new Event('resize')); }, t); }); this.casa(); // girato il telefono, qualcuno dice la misura nuova solo dopo
  }
  get on() { return this.a.tocco.on; }

  // ---------- un'altra applicazione, una telefonata, lo schermo bloccato ----------
  // Da soli la partita si ferma e al ritorno c'e' la pausa. In rete la regata va avanti, la barca la tiene il computer (js/rete/schermi.js)
  via() { if (!this.on) return; if (this.a.stato() === 'play' && !this.a.rete()) this.a.pausa(); const s = this.a.snd; if (s.quando === null) s.c?.suspend?.().catch?.(() => { }); this.spegni(); }
  torna() { if (!this.on) return; this.tornata = performance.now(); this.suono(); this.passo(); }
  // il sistema tiene fermo il suono finche' non si tocca: si ritenta a ogni dito che si alza
  suono() { const s = this.a.snd, c = s.c; if (!this.on || !c || s.quando !== null || document.hidden || c.state === 'running' || c.state === 'closed') return; c.resume?.().catch?.(() => { }); }

  // ---------- il tasto «indietro» di Android, o il dito che striscia dal bordo ----------
  // Si porterebbe via la pagina, e con lei la regata: qui e' un passo indietro nel gioco, come Esc. Dal menu si esce davvero. La tappa si mette da parte a ogni dito che si alza, perche' il browser conta solo quelle nate da un gesto
  tappa() { if (this.guardia || !this.on || this.a.stato() === 'menu' && !this.a.stanza() && !this.a.dentro()) return; try { history.pushState({ gioco: 1 }, ''); this.guardia = true; } catch { } }
  indietro() {
    if (!this.guardia) return; this.guardia = false; if (!this.on) return; if (this.a.stato() === 'menu' && !this.a.stanza() && location.hash.length > 1) try { history.replaceState(null, '', location.pathname + location.search); } catch { } // la tappa di prima puo' avere ancora il codice della stanza da cui si e' usciti
    this.a.indietro();
  }

  // ---------- lo schermo resta acceso ----------
  // finche' si naviga, si rivede o si aspetta gli altri in una stanza; in pausa e nel menu fa come vuole il telefono
  passo() {
    const s = this.a.stato(), vuole = this.on && !document.hidden && (/^(play|replay|load)$/.test(s) || !!this.a.stanza()), W = navigator.wakeLock, t = performance.now(); if (!vuole) { this.spegni(); return; } if (this.luce || !W || t - this.chiesta < 5000) return;
    this.chiesta = t; W.request('screen').then(l => { if (document.hidden) { l.release(); return; } this.luce = l; l.addEventListener('release', () => { if (this.luce === l) this.luce = null; }); }, () => { });
  }
  spegni() { const l = this.luce; this.luce = null; this.chiesta = -1e9; l?.release().catch(() => { }); }

  // ---------- la tastiera a schermo ----------
  get scrive() { const e = document.activeElement; return !!e && (e.tagName === 'TEXTAREA' || e.tagName === 'INPUT' && !/^(range|checkbox|radio)$/.test(e.type)); }
  // il menu finisce dove comincia lei, e il campo in cui si scrive sta in mezzo a quello che resta
  tastiera() {
    const V = window.visualViewport, h = this.on && this.scrive && V && V.scale < 1.02 ? Math.max(0, Math.round(html.clientHeight - V.height - V.offsetTop)) : 0, su = h > 110, era = this.alta; if (era === (su ? h : 0)) return; this.alta = su ? h : 0; html.style.setProperty('--tas', this.alta + 'px'); document.body.classList.toggle('scrive', su); if (su && !era) document.activeElement.scrollIntoView({ block: 'center' });
  }

  // ---------- iPhone ----------
  // Li' una pagina non puo' riempire lo schermo da sola: si puo' solo aprirla dalla schermata Home. Lo si dice una volta, al posto del pulsante, e solo dove la pagina si puo' davvero mettere li'
  casa() { const { cfg, schermo } = this.a; if (schermo || cfg.casa || daCasa() || !/iPhone|iPod/.test(navigator.userAgent) || !document.querySelector('link[rel=manifest]')) return; const p = this.riga = document.createElement('p'); p.id = 'casa'; p.dataset.t = ''; p.textContent = T(p._t = 'Per lo schermo intero: Condividi, poi «Aggiungi alla schermata Home»'); $('mfull').after(p); }
  // si salpa: la riga si e' vista
  salpa() { if (!this.riga) return; this.riga.remove(); this.riga = null; this.a.cfg.casa = 1; this.a.store(); }
}
