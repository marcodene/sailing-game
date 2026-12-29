# Il laboratorio dei suoni della musica: oscillatori, filtri, corde, lamelle, voci, batteria, sale ed echi, e il banco finale.
# Tutto nasce qui, in numeri: niente brani campionati. Della batteria sono veri solo i colpi singoli (campioni.py: CC0).
# Un pezzo che gira (giro=True) e' un cerchio: le code della fine rientrano all'inizio, prima di ogni passaggio che non sia lineare.
import numpy as np, math
from numba import njit
from scipy.signal import fftconvolve, butter, sosfilt, sosfiltfilt, firwin2, resample_poly
import pyloudnorm as pyln

SR = 44100
SEMI = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def nota(s):
    """'F#4' -> 66"""
    if not isinstance(s, str): return s
    k = SEMI[s[0]]; i = 1
    while s[i] in '#b': k += 1 if s[i] == '#' else -1; i += 1
    return 12 * (int(s[i:]) + 1) + k


def hz(m): return 440. * 2 ** ((nota(m) - 69) / 12)
def db(x): return 10 ** (x / 20)
def sec(x): return int(round(x * SR))


# ---------- oscillatori ----------
NT = 4096
def _tavole(tipo):
    T = []
    for o in range(11): # una tavola per ottava da 20 Hz: dentro solo le armoniche che ci stanno
        fmax = 20 * 2 ** (o + 1); H = max(1, int(SR / 2.05 / fmax)); H = min(H, NT // 2 - 1); h = np.arange(1, H + 1)
        if tipo == 'sega': a = 1 / h
        elif tipo == 'quadra': a = np.where(h % 2 == 1, 1 / h, 0)
        elif tipo == 'triang': a = np.where(h % 2 == 1, np.where(h % 4 == 1, 1., -1.) / h ** 2, 0)
        elif tipo == 'morbida': a = 1 / h ** 1.6
        S = np.zeros(NT // 2 + 1, complex); S[1:H + 1] = -1j * a * NT / 2; t = np.fft.irfft(S, NT); T.append(np.r_[t, t[0]])
    T = np.array(T); return T / np.abs(T[0]).max()
TAV = {k: _tavole(k) for k in ('sega', 'quadra', 'triang', 'morbida')}


@njit(fastmath=True, cache=True)
def _osc(tab, f, ph, out, gl, gr):
    N = tab.shape[1] - 1; M = tab.shape[0] - 1; k = 0
    for i in range(len(f)):
        if i & 63 == 0:
            k = int(math.log2(max(f[i], 20.) / 20.)); k = min(max(k, 0), M)
        p = ph * N; j = int(p); r = p - j; v = tab[k, j] + (tab[k, j + 1] - tab[k, j]) * r
        out[i, 0] += v * gl; out[i, 1] += v * gr
        ph += f[i] / 44100.
        if ph >= 1.: ph -= 1.


def unisono(f, n, tipo='sega', voci=5, cent=9, largo=.9, seme=0, deriva=1.5):
    """voci quasi uguali, sparse da sinistra a destra, ognuna con la sua lenta deriva: il suono grande e caldo. f: Hz o curva di Hz"""
    r = np.random.default_rng(seme); F = np.full(n, float(f)) if np.isscalar(f) else np.asarray(f, float)[:n]; o = np.zeros((n, 2)); tab = TAV[tipo]; t = np.arange(n) / SR
    for v in range(voci):
        q = 0 if voci == 1 else 2 * v / (voci - 1) - 1; d = cent * (abs(q) ** 1.15) * np.sign(q); w = deriva * np.sin(2 * np.pi * (.13 + .21 * r.random()) * t + 6.28 * r.random())
        a = (q * largo * (1 if v % 2 else -1) + 1) * np.pi / 4; _osc(tab, F * 2 ** ((d + w) / 1200), r.random(), o, np.cos(a), np.sin(a))
    return o / np.sqrt(voci)


# ---------- filtri ----------
@njit(fastmath=True, cache=True)
def _svf(x, fc, q, tipo, out):
    ch = x.shape[1]
    for c in range(ch):
        s1 = 0.; s2 = 0.; k = 1. / q; g = a1 = a2 = a3 = 0.
        for i in range(x.shape[0]):
            if i & 15 == 0:
                w = min(max(fc[i], 15.), 20500.); g = math.tan(math.pi * w / 44100.); a1 = 1. / (1. + g * (g + k)); a2 = g * a1; a3 = g * a2
            v3 = x[i, c] - s2; v1 = a1 * s1 + a2 * v3; v2 = s2 + a2 * s1 + a3 * v3; s1 = 2. * v1 - s1; s2 = 2. * v2 - s2
            out[i, c] = v2 if tipo == 0 else v1 * k if tipo == 1 else x[i, c] - k * v1 - v2


def filtro(x, fc, q=.707, tipo='basso', poli=2):
    """filtro che si muove: fc numero o curva. poli 2 o 4"""
    y = x if x.ndim == 2 else x[:, None]; F = np.full(len(y), float(fc)) if np.isscalar(fc) else np.asarray(fc, float); T = {'basso': 0, 'banda': 1, 'alto': 2}[tipo]
    for p in range(poli // 2):
        o = np.zeros_like(y); _svf(np.ascontiguousarray(y), F, q if p == poli // 2 - 1 else .54 if poli == 4 else .707, T, o); y = o
    return y if x.ndim == 2 else y[:, 0]


def passa(x, lo=None, hi=None, ord=2):
    if lo: x = sosfilt(butter(ord, lo / (SR / 2), 'high', output='sos'), x, axis=0)
    if hi: x = sosfilt(butter(ord, min(hi, SR * .49) / (SR / 2), 'low', output='sos'), x, axis=0)
    return x


def campana(x, f, g, q=1.):
    """equalizzatore a campana, g in dB"""
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); b = np.array([1 + al * A, -2 * np.cos(w), 1 - al * A]); a = np.array([1 + al / A, -2 * np.cos(w), 1 - al / A]); return sosfilt(np.r_[b / a[0], 1, a[1:] / a[0]][None], x, axis=0)


def mensola(x, f, g, alta=True):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / 2 * np.sqrt(2); c = np.cos(w); s = 2 * np.sqrt(A) * al; e = 1 if alta else -1
    b = A * np.array([(A + 1) + e * (A - 1) * c + s, -2 * e * ((A - 1) + e * (A + 1) * c), (A + 1) + e * (A - 1) * c - s]); a = np.array([(A + 1) - e * (A - 1) * c + s, 2 * e * ((A - 1) - e * (A + 1) * c), (A + 1) - e * (A - 1) * c - s])
    return sosfilt(np.r_[b / a[0], 1, a[1:] / a[0]][None], x, axis=0)


# ---------- inviluppi ----------
def adsr(tenuta, a=.005, d=.2, s=.6, r=.3, curva=4.):
    """tenuta: secondi col dito giu'. Torna l'inviluppo intero, rilascio compreso"""
    na, nt, nr = max(1, sec(a)), sec(tenuta), sec(r * 1.6); t = np.arange(nt) / SR; e = np.where(t < a, (1 - np.exp(-3 * t / a)) / (1 - np.exp(-3.)), s + (1 - s) * np.exp(-(np.maximum(0, t - a)) * curva / max(d, 1e-4))); v = e[-1] if nt else 0
    x = np.arange(nr) / max(1, nr); return np.r_[e, v * np.exp(-5.5 * x) * (1 - x) ** .5]


def sfuma(x, a=.002, b=.01):
    n = len(x); A, B = min(n, sec(a)), min(n, sec(b)); y = x.copy(); w = np.sin(np.linspace(0, np.pi / 2, A)) ** 2 if A else 0; z = np.cos(np.linspace(0, np.pi / 2, B)) ** 2 if B else 0
    if A: y[:A] = (y[:A].T * w).T
    if B: y[-B:] = (y[-B:].T * z).T
    return y


def stereo(x, pan=0.):
    a = (pan + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.4142 if x.ndim == 1 else x * np.array([np.cos(a), np.sin(a)]) * 1.4142


# ---------- strumenti ----------
def tappeto(note, dur, taglio=1300, apre=1.5, cent=10, tipo='sega', att=.7, ril=1.6, seme=0, q=.8):
    """tappeto caldo: ogni nota cinque seghe scordate, un filtro che respira"""
    E = adsr(dur, att, 1., .85, ril, 1.5); n = len(E); t = np.arange(n) / SR; o = np.zeros((n, 2))
    for i, m in enumerate(note): o += unisono(hz(m), n, tipo, 5, cent, .95, seme * 97 + i * 13 + 1, 2.2) * (1 - .06 * i)
    fc = taglio * (1 + (apre - 1) * np.sin(np.pi * np.minimum(1, t / max(dur, .1))) ** 1.5); return filtro(o, fc, q, 'basso', 4) * E[:, None] / len(note) ** .6


def pizzico(m, dur, vel=1., taglio=3800, base=260, dec=.16, seme=0, tipo='sega', cent=6, coda=.22, q=1.1):
    """nota corta di sintetizzatore: il filtro si apre e si richiude subito"""
    E = adsr(min(dur, .12), .0015, .26, .25, coda, 5); n = len(E); t = np.arange(n) / SR; x = unisono(hz(m), n, tipo, 3, cent, .75, seme, 1.) + .22 * unisono(hz(m) / 2, n, 'quadra', 1, 0, 0, seme + 5, 0)
    fc = base + hz(m) * .9 + taglio * 1.5 * (.35 + .65 * vel) * (.72 * np.exp(-t / dec) + .28 * np.exp(-t / (dec * 3.2))); return filtro(x, fc, q * 1.25, 'basso', 4) * E[:, None] * vel


@njit(fastmath=True, cache=True)
def _ks(ecc, per, g, b, n):
    N = int(per); fr = per - N; ap = (1 - fr) / (1 + fr); buf = np.zeros(N + 2); L = N + 1; o = np.zeros(n); lp = 0.; x1 = 0.; y1 = 0.; w = 0
    for i in range(n):
        e = ecc[i] if i < len(ecc) else 0.
        r = buf[(w - N) % L]; lp = (1 - b) * r + b * lp; y = ap * lp + x1 - ap * y1; x1 = lp; y1 = y; v = e + g * y; buf[w] = v; w = (w + 1) % L; o[i] = v
    return o


def corda(m, dur, vel=1., scuro=.35, sustain=2.2, posto=.18, seme=0):
    """corda pizzicata, pulita, come una chitarra elettrica senza distorsore: un colpo di rumore che gira nella corda e perde gli acuti"""
    r = np.random.default_rng(seme); f = hz(m); n = sec(dur + .5); w0 = 2 * np.pi * f / SR; per = SR / f - np.arctan2(scuro * np.sin(w0), 1 - scuro * np.cos(w0)) / w0; ne = int(SR / f); e = r.standard_normal(ne); e = filtro(np.r_[e, np.zeros(200)], 900 + 5200 * vel, .7)[:ne + 60]; k = max(1, int(ne * posto)); e = np.r_[e, np.zeros(k)] - np.r_[np.zeros(k), e]; e -= e.mean()
    g = 10 ** (-3 / (f * sustain)); y = _ks(e, per, min(g, .9995), scuro, n); y = passa(y, 90); w = np.ones(n); s = sec(dur); c = sec(.18); w[s:s + c] = np.linspace(1, 0, len(w[s:s + c])) ** 2; w[s + c:] = 0; y = campana(campana(y, 210, 3, 1.2), 2600, 2, 1); return y * w / (np.abs(y).max() + 1e-9) * vel


def lamella(m, dur=1.4, vel=1., legno=1., seme=0):
    """lamella intonata (kalimba, marimba): poche vibrazioni che si spengono, le acute prima, e il tocco del dito"""
    r = np.random.default_rng(seme); f = hz(m); n = sec(dur); t = np.arange(n) / SR; k = (440 / f) ** .35; o = np.zeros(n)
    for q, a, d in ((1, 1, .62 * k), (2.004, .16, .34 * k), (3.98, .24 * vel, .17), (5.42, .30 * vel, .11), (9.1, .16 * vel, .05), (14.2, .08 * vel, .025)):
        if f * q < 18000: o += a * np.sin(2 * np.pi * f * q * (1 + .0006 * r.standard_normal()) * t + .3 * r.random()) * np.exp(-t / d)
    c = passa(r.standard_normal(n), 900, 5200) * np.exp(-t / .004) * .22 * vel * legno; o = (o + c) * np.minimum(1, t / .0008); return sfuma(o, 0, .08) * vel


def vetro(m, dur, vel=1., ind=1.6, seme=0, rapporto=3.0):
    """campanella morbida: una vibrazione che ne muove un'altra (FM), brillante all'attacco e poi pura"""
    f = hz(m); E = adsr(dur, .002, .9, .18, .7, 3); n = len(E); t = np.arange(n) / SR; k = ind * vel * np.exp(-t / .22) + .06; o = np.sin(2 * np.pi * f * t + k * np.sin(2 * np.pi * f * rapporto * t)) + .25 * np.sin(2 * np.pi * f * 2.001 * t) * np.exp(-t / .5); return o * E * vel


def fischio(NN, bpm16, vel=1., porta=.035, vib=5.2, seme=0, tipo='triang', soffio=.02, att=.03, ril=.25):
    """voce sola che lega le note (portamento e vibrato che arriva tardi). NN: [(passo, nota, passi)] in sedicesimi; bpm16: campioni per sedicesimo"""
    r = np.random.default_rng(seme); fine = max(p + d for p, _, d in NN); n = int(fine * bpm16) + sec(ril * 2); f = np.zeros(n); g = np.zeros(n); da = np.zeros(n); NN = sorted(NN)
    for i, (p, m, d) in enumerate(NN):
        a = int(p * bpm16); b = int((p + d) * bpm16); q = NN[i + 1][0] if i + 1 < len(NN) else None; legato = q is not None and abs(q - (p + d)) < 1e-6; f[a:] = hz(m); u = np.arange(len(g[a:b])) / SR; pre = i and abs(NN[i - 1][0] + NN[i - 1][2] - p) < 1e-6
        g[a:b] = np.minimum(1, .72 + .28 * np.minimum(1, u / .05)) if pre else 1 - np.exp(-u / att * 2.2); da[a:b] = u
        if not legato: c = np.arange(n - b) / SR; e = np.exp(-c / ril * 3); g[b:] = (g[b - 1] if b else 0) * e
    f[:int(NN[0][0] * bpm16)] = hz(NN[0][1]); k = 1 - np.exp(-1 / (porta * SR)); L = np.log(f); L = sosfilt([[k, 0, 0, 1, k - 1, 0]], L - L[0]) + L[0]; t = np.arange(n) / SR; v = np.clip((da - .18) / .35, 0, 1) * .0042; F = np.exp(L) * (1 + v * np.sin(2 * np.pi * vib * t + r.random()))
    g = passa(np.r_[np.zeros(200), g], None, 60, 1)[200:]; x = unisono(F, n, tipo, 3, 5, .5, seme, .8) + soffio * stereo(filtro(r.standard_normal(n), F * 2, 2.5, 'banda')) * 6; return x * g[:, None] * vel


def coro(note, dur, vel=1., vocale='a', att=.5, ril=1.2, seme=0, voci=7):
    """un coro lontano: tante gole un po' stonate, ognuna col suo vibrato, e le risonanze della bocca"""
    FM = {'a': ((760, 1.), (1180, .55), (2750, .20), (3500, .10)), 'o': ((430, 1.), (800, .45), (2600, .08), (3300, .05)), 'u': ((330, 1.), (700, .25), (2500, .04), (3200, .03))}[vocale]; E = adsr(dur, att, 1, .9, ril, 1.5); n = len(E); r = np.random.default_rng(seme); t = np.arange(n) / SR; S = np.zeros((n, 2))
    for i, m in enumerate(note):
        for v in range(voci):
            c = 9 * r.standard_normal() * .8; w = 1 + .0045 * np.sin(2 * np.pi * (4.6 + 1.2 * r.random()) * t + 6.28 * r.random()) * np.clip(t / .8, 0, 1); a = (1.8 * r.random() - .9 + 1) * np.pi / 4; _osc(TAV['morbida'], hz(m) * 2 ** (c / 1200) * w, r.random(), S, np.cos(a), np.sin(a))
    S += passa(r.standard_normal((n, 2)), 1500, 6000) * .10; o = np.zeros_like(S)
    for f, a in FM: o += filtro(S, f * (1 + .01 * np.sin(2 * np.pi * .3 * t + f)), 5.5, 'banda') * a * 2.2
    return (o + .10 * S) * E[:, None] * vel / np.sqrt(len(note) * voci)


def rodi(m, dur, vel=1., seme=0):
    """piano elettrico: lamina e campanello in FM, con un filo di tremolo da una parte all'altra"""
    f = hz(m); E = adsr(dur, .002, 1.6, .22, .35, 2.2); n = len(E); t = np.arange(n) / SR; o = np.sin(2 * np.pi * f * t + (1.35 * vel ** 1.4 * np.exp(-t / .55) + .22) * np.sin(2 * np.pi * f * t)) + .20 * vel * np.exp(-t / .12) * np.sin(2 * np.pi * f * 14.02 * t) * (f * 14 < 15000) + .12 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / .8)
    w = .28 * np.sin(2 * np.pi * 1.7 * t); return np.stack([o * (1 + w), o * (1 - w)], 1) * E[:, None] * vel * (220 / f) ** .15


def basso(m, dur, vel=1., taglio=520, morso=.5, seme=0, ril=.07, dec=.25):
    """basso: sotto una vibrazione pura, sopra una sega filtrata che si richiude. La seconda e la terza armonica lo fanno sentire anche dalle casse di un portatile"""
    f = hz(m); E = adsr(dur, .004, .5, .72, ril, 3); n = len(E); t = np.arange(n) / SR; w = 2 * np.pi * f * t; s = np.sin(w) + .42 * np.sin(2 * w + .4) * (.55 + .45 * np.exp(-t / .3)) + .20 * np.sin(3 * w + .9) * (.4 + .6 * np.exp(-t / .2)); s = np.tanh(1.2 * s) / np.tanh(1.2)
    x = unisono(f, n, 'sega', 2, 6, 0, seme, .5)[:, 0] * .7 + unisono(f, n, 'quadra', 1, 0, 0, seme + 3, 0)[:, 0] * .3; y = filtro(x, taglio * .8 + taglio * 2.4 * vel * np.exp(-t / dec) + f, 1.1, 'basso', 4); return stereo((s * .72 + y * morso * 1.5) * E * vel)


# ---------- batteria e rumori ----------
def cassa(dur=.34, f0=47, colpo=.55, seme=0, lungo=.15):
    n = sec(dur); t = np.arange(n) / SR; f = f0 + 96 * np.exp(-t / .024) + 420 * np.exp(-t / .0035); ph = 2 * np.pi * np.cumsum(f) / SR; b = np.sin(ph) * np.minimum(1, t / .0012) * np.where(t < .05, 1, np.exp(-(t - .05) / lungo)); r = np.random.default_rng(seme); c = passa(r.standard_normal(n), 1500, 7500) * np.exp(-t / .0028) * colpo + passa(r.standard_normal(n), 220, 900) * np.exp(-t / .012) * colpo * .5
    return sfuma(np.tanh(1.45 * (b + c * .5)) / np.tanh(1.45), 0, .05)


def mani(n_mani=4, coda=.13, seme=0, centro=1250):
    """battito di mani della batteria elettronica: tre o quattro mani quasi insieme e la stanza dietro"""
    r = np.random.default_rng(seme); n = sec(.5); t = np.arange(n) / SR; e = np.zeros(n)
    for k in range(n_mani): u = t - k * .0098 * (1 + .12 * r.standard_normal()); e = np.maximum(e, np.where(u >= 0, np.exp(-np.maximum(u, 0) / (.0042 if k < n_mani - 1 else coda * .55)), 0) * (.75 if k < n_mani - 1 else 1))
    x = np.stack([filtro(r.standard_normal(n), centro * (1 + .03 * s), 1.1, 'banda') + .35 * passa(r.standard_normal(n), 2500, 9000) for s in (-1, 1)], 1); return sfuma(x * e[:, None], 0, .05) / 1.6


def tamburo(f=180, dur=.32, piega=.35, pelle=.35, seme=0):
    """tamburo a mano: due vibrazioni della pelle che scendono appena, e il palmo"""
    r = np.random.default_rng(seme); n = sec(dur); t = np.arange(n) / SR; F = f * (1 + piega * np.exp(-t / .018)); p = 2 * np.pi * np.cumsum(F) / SR; o = np.sin(p) * np.exp(-t / (dur * .28)) + .4 * np.sin(1.59 * p) * np.exp(-t / (dur * .14)) + .22 * np.sin(2.14 * p) * np.exp(-t / (dur * .09)); return sfuma(o + pelle * passa(r.standard_normal(n), 700, 4200) * np.exp(-t / .006), .0004, .05)


def uovo(dur=.09, vel=1., seme=0):
    """uovo di semi: il fruscio sale piano e cade"""
    r = np.random.default_rng(seme); n = sec(dur); u = np.arange(n) / n; e = np.where(u < .38, (u / .38) ** 1.6, np.exp(-(u - .38) * 7)); return sfuma(passa(r.standard_normal((n, 2)), 4800, 12500) * e[:, None] * vel, .001, .01) * .5


def onda(dur, picco=.55, f0=300, f1=2600, seme=0, larg=1.):
    """un'onda che arriva e se ne va: rumore che si apre e si richiude"""
    r = np.random.default_rng(seme); n = sec(dur); u = np.arange(n) / n; e = np.where(u < picco, (u / picco) ** 2.2, (1 - (u - picco) / (1 - picco)) ** 1.7); x = r.standard_normal((n, 2)); m = x.mean(1, keepdims=True); x = m + (x - m) * larg; return filtro(x, f0 + (f1 - f0) * e, .6, 'basso', 4) * e[:, None]


def salita(dur, f0=350, f1=9000, seme=0, curva=2.):
    """rumore che sale verso il colpo"""
    r = np.random.default_rng(seme); n = sec(dur); u = np.arange(n) / n; F = f0 * (f1 / f0) ** (u ** 1.2); return sfuma(filtro(r.standard_normal((n, 2)), F, 1.6, 'banda') * (u ** curva)[:, None] * 1.6, .01, .004)


def tonfo(dur=1.6, f0=36, seme=0):
    n = sec(dur); t = np.arange(n) / SR; f = f0 + 40 * np.exp(-t / .09); return sfuma(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (dur * .3)) * np.minimum(1, t / .004), 0, .2)


# ---------- sale ed echi: risposte che si convolvono, cosi' il cerchio si chiude esatto ----------
def sala(rt=2.4, pre=.022, alti=.42, bassi=.9, lo=170, hi=11000, seme=1, prime=14, tardi=1.):
    """una sala fatta di rumore che si spegne, piu' in fretta in alto, con qualche riflesso subito"""
    r = np.random.default_rng(seme); n = sec(rt * 1.25 + pre); t = np.arange(n) / SR; o = np.zeros((n, 2)); K = [60, 180, 400, 900, 2000, 4500, 9000, 16000]
    for i in range(len(K) - 1):
        a, b = K[i], K[i + 1]; c = np.sqrt(a * b); u = np.interp(np.log(c), np.log([100, 700, 9000]), [bassi, 1, alti]); w = sosfilt(butter(2, [a / (SR / 2), min(.98, b / (SR / 2))], 'band', output='sos'), r.standard_normal((n, 2)), axis=0); o += w * np.exp(-6.91 * t / (rt * u))[:, None]
    o *= (np.minimum(1, t / .018) ** .8)[:, None] * tardi; p = sec(pre); o = np.r_[np.zeros((p, 2)), o[:-p]] if p else o
    for k in range(prime): d = sec(pre * .4 + .006 + .075 * r.random() ** 1.4); g = 5.5 * (1 - .75 * k / prime) * r.choice([-1, 1]) * r.random(); o[d, r.integers(2)] += g
    o = passa(o, lo, hi); o = sfuma(o, 0, rt * .2); return o / np.sqrt((o ** 2).sum() / 2)


def eco(passo, ritorno=.45, colpi=9, lo=300, hi=4200, incrocia=True, primo=1.):
    """eco che rimbalza da sinistra a destra, ogni volta piu' scuro. passo in secondi"""
    n = sec(passo * (colpi + .3)) + 400; o = np.zeros((n, 2)); k = np.zeros(300); k[0] = 1; g = primo
    for i in range(colpi):
        k = passa(k, lo, hi, 1); s = sec(passo * (i + 1)); o[s:s + 300, (i % 2) if incrocia else 0] += k * g
        if not incrocia: o[s:s + 300, 1] += k * g
        g *= ritorno
    return o


class Pezzo:
    """il nastro: L campioni, a cerchio o con la coda. Ogni bus e' una pista stereo"""
    def __init__(s, bpm, battute, giro=True, coda=3., quarti=4):
        s.bpm = bpm; s.q = SR * 60 / bpm; assert not giro or abs(s.q - round(s.q)) < 1e-9, 'campioni per quarto non interi'
        s.s16 = s.q / 4; s.bat = s.q * quarti; s.L = int(round(s.bat * battute)); s.giro = giro; s.N = s.L if giro else s.L + sec(coda); s.bus = {}; s.rng = np.random.default_rng(int(bpm * 10))

    def __getitem__(s, k):
        if k not in s.bus: s.bus[k] = np.zeros((s.N, 2))
        return s.bus[k]

    def a(s, battuta, passo=0., swing=0.):
        """battuta da 1, passo in sedicesimi. swing: i sedicesimi pari arrivano in ritardo di questa frazione"""
        q = s.s16 * swing if int(round(passo)) % 2 else 0; return int(round((battuta - 1) * s.bat + passo * s.s16 + q))

    def metti(s, k, x, dove, g=1., pan=None):
        b = s[k]; x = stereo(x, pan or 0) if x.ndim == 1 else (stereo(x, pan) if pan else x); i = 0
        if s.giro:
            dove %= s.L
            while i < len(x): m = min(len(x) - i, s.L - dove); b[dove:dove + m] += x[i:i + m] * g; i += m; dove = 0
        else:
            if dove < 0: i = -dove; dove = 0
            m = min(len(x) - i, s.N - dove)
            if m > 0: b[dove:dove + m] += x[i:i + m] * g

    def conv(s, x, ir):
        """risposta stereo su un segnale stereo; a cerchio se il pezzo gira"""
        y = np.stack([fftconvolve(x[:, c], ir[:, c]) for c in (0, 1)], 1)
        if not s.giro: return y[:s.N]
        o = np.zeros((s.L, 2));
        for i in range(0, len(y), s.L): q = y[i:i + s.L]; o[:len(q)] += q
        return o

    def manda(s, x, ir, mono=False):
        m = x.mean(1, keepdims=True).repeat(2, 1) if mono else x; return s.conv(m, ir)

    def in_giro(s, f, x, prima=6.):
        """un passaggio che ha memoria (compressore, filtro) fatto girare un pezzo prima, cosi' la giuntura non si sente"""
        if not s.giro: return f(x)
        n = min(s.L, sec(prima)); return f(np.r_[x[-n:], x, x[:sec(.05)]])[n:n + s.L]

    def passa(s, x, lo=None, hi=None, ord=2):
        """il taglio di una pista: anche i filtri devono fare il giro, se no alla giuntura si sente uno scatto"""
        return s.in_giro(lambda y: passa(y, lo, hi, ord), x, 1.)

    def ondeggia(s, x, prof=.0035, base=.011, giri=None, mix=.5, voci=2):
        """chorus: copie che arrivano un po' prima e un po' dopo. giri: quante oscillazioni in tutto il pezzo (intere, cosi' il cerchio si chiude)"""
        N = len(x); giri = giri or max(1, int(round(.55 * N / SR))); i = np.arange(N); o = x * (1 - mix * .5)
        for v in range(voci):
            for c in (0, 1):
                d = (base + prof * np.sin(2 * np.pi * (giri + v * 7) * i / N + c * np.pi / 2 + v * 2.1)) * SR; p = i - d; a = np.floor(p).astype(int); r = p - a
                if s.giro: o[:, c] += mix / voci * 1.2 * (x[a % N, c] * (1 - r) + x[(a + 1) % N, c] * r)
                else: w = (a >= 0) & (a < N - 1); o[w, c] += mix / voci * 1.2 * (x[a[w], c] * (1 - r[w]) + x[a[w] + 1, c] * r[w])
        return o

    def pompa(s, colpi, giu=5., torna=.20, prima=.004):
        """la curva che abbassa tutto il resto a ogni colpo di cassa: respira, non schiaccia"""
        g = np.zeros(s.N); n = sec(torna * 2.2); u = np.arange(n) / SR; c = np.minimum(1, u / prima) * np.exp(-(np.maximum(0, u - .03) / torna) ** 1.6)
        for d, v in colpi:
            for k in ((0, s.L, -s.L) if s.giro else (0,)): a = d + k; i = max(0, -a); m = min(n - i, s.N - max(a, 0));
            if False: pass
            a = d % s.L if s.giro else d; m = min(n, s.N - a)
            if m > 0: g[a:a + m] = np.maximum(g[a:a + m], c[:m] * v)
            if s.giro and m < n: g[:n - m] = np.maximum(g[:n - m], c[m:] * v)
        return 10 ** (-giu * g / 20)


# ---------- banco ----------
def lufs(x): return pyln.Meter(SR).integrated_loudness(x)
def a_lufs(x, L, da=None, a=None):
    """porta una pista al volume voluto, misurandola dove suona"""
    y = x[da:a]; q = lufs(y); return x * db(L - q) if q > -70 else x


def compressore(x, soglia=-18, rapporto=2., att=.02, ril=.15, ginocchio=6., recupera=0., para=0.):
    return _comp(np.ascontiguousarray(x), soglia, rapporto, 1 - math.exp(-1 / (att * SR)), 1 - math.exp(-1 / (ril * SR)), ginocchio) * db(recupera) * (1 - para) + x * para


@njit(fastmath=True, cache=True)
def _comp(x, th, ra, ka, kr, w):
    o = np.zeros_like(x); e = 0.; g = 0.
    for i in range(x.shape[0]):
        p = x[i, 0] ** 2 * .5 + x[i, 1] ** 2 * .5; e += (p - e) * .004; l = 10. * math.log10(e + 1e-12); d = l - th
        r = 0. if d < -w / 2 else (d + w / 2) ** 2 / (2 * w) * (1 - 1 / ra) if d < w / 2 else d * (1 - 1 / ra); g += (r - g) * (ka if r > g else kr); q = 10. ** (-g / 20.); o[i, 0] = x[i, 0] * q; o[i, 1] = x[i, 1] * q
    return o


def scalda(x, k=1.3):
    """nastro: curva morbida, a frequenza doppia per non piegare gli acuti"""
    y = resample_poly(x, 2, 1, axis=0); y = np.tanh(k * y) / k; return resample_poly(y, 1, 2, axis=0)[:len(x)]


@njit(cache=True)
def _tetto(p, ant, kr):
    n = len(p); g = np.ones(n); q = 1.
    for i in range(n):
        m = 1.
        for j in range(i, min(n, i + ant), 4):
            if p[j] < m: m = p[j]
        q = m if m < q else q + (m - q) * kr; g[i] = q
    return g


def tetto(x, max_db=-1.5, ant=.004, ril=.09):
    """limitatore che guarda avanti e misura i picchi veri (quattro volte la frequenza)"""
    M = db(max_db); u = np.abs(resample_poly(x, 4, 1, axis=0)).max(1); u = u[:len(x) * 4].reshape(-1, 4).max(1); p = np.minimum(1, M / np.maximum(u, 1e-9)); a = sec(ant); p = np.array(p); g = _tetto(p, a, 1 - math.exp(-1 / (ril * SR))); w = np.hanning(a + 2)[1:-1]; w /= w.sum(); g = np.convolve(np.r_[np.full(a, g[0]), g], w)[a // 2:a // 2 + len(x)]; return x * np.minimum(g, 1)[:, None]


# l'equilibrio che hanno i dischi: terzi d'ottava rispetto a 1 kHz. Media di nove brani elettronici liberi misurati qui, vicina alla pendenza nota dei dischi pubblicati
BANDE = np.array([40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000.])
META = np.array([-3, .5, 3, 4.2, 4.4, 4.4, 3.8, 3.3, 3.2, 3, 2.6, 2, 1.4, .8, 0, -.8, -1.6, -2.3, -3, -3.9, -5, -6.3, -7.8, -9.5, -11.5, -14, -18.])


def terzi(x):
    from scipy.signal import welch
    f, P = welch(x.mean(1) if x.ndim > 1 and False else x[:, 0], SR, nperseg=8192); Q = welch(x[:, 1], SR, nperseg=8192)[1]; P = (P + Q) / 2; r = np.array([10 * np.log10(P[(f >= b / 2 ** (1 / 6)) & (f < b * 2 ** (1 / 6))].sum() + 1e-16) for b in BANDE]); return r


def riequilibra(pz, x, quanto=.6, massimo=4., meta=None, da=None, a=None):
    """filtro a fase lineare che avvicina l'equilibrio del pezzo a quello dei dischi, senza mai spostare una banda piu' di `massimo` dB"""
    M = META if meta is None else meta; T = terzi(x[da:a]); w = np.where((BANDE > 90) & (BANDE < 9000), 1, .4); d = M - T; d -= (d * w).sum() / w.sum(); d = np.convolve(np.r_[d[0], d, d[-1]], [.25, .5, .25], 'valid'); g = np.clip(d * quanto, -massimo, massimo); fr = np.r_[0, 20, BANDE, 20000, SR / 2] / (SR / 2); h = firwin2(4097, fr, db(np.r_[g[0] - 6, g[0] - 2, g, g[-1], g[-1]])); y = np.stack([fftconvolve(x[:, c], h) for c in (0, 1)], 1)
    if pz.giro: o = np.zeros_like(x); y = y[2048:]; o += np.r_[y[:pz.L]]; e = y[pz.L:]; o[:len(e)] += e; p = np.stack([fftconvolve(x[:, c], h) for c in (0, 1)], 1)[:2048]; o[-2048:] += p; return o, g
    return y[2048:2048 + len(x)], g


def stringi(x, sotto=130):
    """i bassi al centro: sotto questa frequenza le due casse suonano uguale"""
    m = x.mean(1); s = (x[:, 0] - x[:, 1]) / 2; s = sosfiltfilt(butter(2, sotto / (SR / 2), 'high', output='sos'), np.r_[s[-20000:], s, s[:20000]])[20000:-20000] if len(s) > 40000 else sosfiltfilt(butter(2, sotto / (SR / 2), 'high', output='sos'), s); return np.stack([m + s, m - s], 1)


def allarga(x, k=1.15):
    m = x.mean(1, keepdims=True); return m + (x - m) * k


def maestro(pz, x, volume=-16., picco=-1.5, eq=.6, colla=True, meta=None, da=None, a=None, dici=True):
    """dal banco al disco: equilibrio, colla, nastro, bassi al centro, volume, tetto"""
    x = pz.in_giro(lambda y: passa(y, 28), x); x, g = riequilibra(pz, x, eq, 4., meta, da, a); x = stringi(x); x = a_lufs(x, -18)
    if colla: x = pz.in_giro(lambda y: compressore(y, -19, 1.8, .03, .18, 8), x)
    x = pz.in_giro(lambda y: scalda(y, .9), x, .5)
    for _ in range(3): x = a_lufs(x, volume); x = pz.in_giro(lambda y: tetto(y, picco), x, 1.)
    if dici: print('  equilibrio corretto di', ' '.join(f'{v:+.0f}' for v in g), '| volume', round(lufs(x), 1), 'LUFS');
    return x
