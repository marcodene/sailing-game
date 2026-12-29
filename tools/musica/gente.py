# La gente che guarda: dalle registrazioni libere (CREDITS.md) ai ritagli puliti, tutti in fila in data/suoni/gente.mp3, e la tavola di dove comincia ognuno dentro js/tifo.js. uso: python gente.py cartella_delle_registrazioni
# Ogni ritaglio: solo la voce (il fondo tolto quanto basta), stessa forza, niente scatti ai bordi. Le voci singole hanno anche delle sorelle: stesso grido, altra gola e altra melodia (WORLD), perche' un gruppo di persone non sembri una persona sola ripetuta
import sys, os, re, subprocess, numpy as np
from scipy.signal import butter, sosfiltfilt, stft, istft
from sintesi import SR, sec, lufs
from monta import mp3, DOVE
QUI = os.path.dirname(os.path.abspath(__file__)); REG = sys.argv[1] if len(sys.argv) > 1 else '/tmp/b4musica/orig'
# genere: [(file, da, a, taglia sotto a tanti Hz, quanto fondo togliere 0..1)]
C = {
    'mani': [('roc/clap.mp3', a, a + d, 250, 0) for a, d in ((.115, .075), (.205, .085), (.455, .10), (.725, .10), (.975, .11), (1.255, .085), (1.505, .065), (1.735, .055))] + [(f'oga_hand_clap_{i}.wav', 0, .16, 250, 0) for i in (1, 2, 3)],
    'batti': [('esc/5-221568-A-22.wav', .05, 3.65, 300, 0), ('esc/3-138114-A-22.wav', .55, 4.75, 300, 0), ('kar/applause.mp3', .25, 3.75, 350, 0)],
    'urla': [('roc/hoo.mp3', .03, 1.03, 160, 0), ('roc/hoo.mp3', 1.05, 2.26, 160, 0)],
    'coro': [('roc/yay.mp3', .06, 1.22, 160, 0), ('kar/cheer.mp3', .04, 2.95, 160, 0), ('quendel/crowd-soft.m4a', 8.3, 12.1, 160, 0), ('quendel/crowd-finish.m4a', 5.1, 9.1, 160, 0)], # niente parole: controllati con un riconoscitore del parlato. Tolto un pubblico di pugilato in cui si capiva «yeah»
    'ooh': [('kar/ooh.mp3', .15, 3.35, 140, 0), ('kok/ooh.mp3', .1, 2.9, 140, 0)],
    'risa': [('roc/laugh.mp3', .06, 1.47, 160, 0), ('kar/laugh.mp3', .15, 2.2, 160, 0)],
    'fischi': [('../reg/ss14/whistle_1.ogg', 0, .87, 900, .5), ('../reg/ss14/whistle_2.ogg', 0, .70, 900, .5), ('oga_attention_whistle.wav', .08, .64, 900, .5), ('oga_wolf_whistle.wav', .33, 1.27, 600, .5)],
    'trombe': [('gab/football_horn.mp3', 0, .77, 180, 0), ('gab/football_horn.mp3', 1.22, 2.68, 180, 0), ('kar/airhorn.mp3', .06, 2.1, 180, 0)],
    'nave': [('jup_ship_horn_01.mp3', .27, 2.95, 70, 0)],
    'via': [('kar/airhorn_pol.mp3', 0, 1.79, 200, 0)],
    'gabbiani': [('../reg/mt/sounds_seagull_01.ogg', 2.42, 5.08, 700, .9), ('gulls/amb1.wav', 0, 1.95, 700, .9), ('gulls/amb2.wav', .30, .98, 700, .9), ('gulls/big2.wav', 2.05, 3.55, 1200, .9)],
    'motore': [('red/boats_outboard.flac', 10., 13.4, 45, 0)],
}
# le sorelle delle voci singole: (quale, altezza, gola, quanto si muove la melodia, durata)
SORELLE = [(0, .62, .84, .8, .95), (0, .80, .92, 1.3, 1.1), (1, .58, .82, 1.5, .8), (1, .74, .90, .5, .9), (0, 1.22, 1.10, 1.2, .85), (1, 1.12, 1.05, 1.9, .7)]


def leggi(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(REG, f), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], stdout=subprocess.PIPE, check=True).stdout, np.float32).astype(float)


def pulisci(x, fondo, k, noto=None):
    """toglie il fondo: in ogni banda quello che sta vicino al suo livello piu' basso si abbassa"""
    if not k: return x
    f, t, Z = stft(x, SR, nperseg=1024, noverlap=768); A = np.abs(Z); N = np.percentile(np.abs(stft(noto, SR, nperseg=1024, noverlap=768)[2]) if noto is not None and len(noto) > 3000 else A, 12 if noto is None else 50, axis=1, keepdims=True) * 1.8
    g = np.clip((A - N * k) / (A + 1e-9), 1 - k * .97, 1); from scipy.ndimage import uniform_filter; g = uniform_filter(g, (3, 3)); return istft(Z * g, SR, nperseg=1024, noverlap=768)[1][:len(x)]


def aria(x, k):
    """all'aperto e da lontano: via il rimbombo delle sale, che sta sotto ai 400 Hz e lo copre il vento, e un po' piu' chiare le voci"""
    X = np.fft.rfft(x, len(x) * 2); f = np.fft.rfftfreq(len(x) * 2, 1 / SR); g = np.interp(np.log2(np.maximum(f, 20)), np.log2([60, 120, 250, 450, 900, 1800, 3000, 6000, 14000]), [-16, -13, -9, -5, 0, 2.5, 4, 3, 0]) * k; return np.fft.irfft(X * 10 ** (g / 20))[:len(x)]
ARIA = {'coro': 1, 'ooh': .9, 'batti': .8, 'urla': .5, 'risa': .6}


def bordi(x, a=.004, b=.03):
    n, m = min(sec(a), len(x) // 4), min(sec(b), len(x) // 3); x = x.copy(); x[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2; x[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2; return x


def forte(x): # la forza del mezzo secondo piu' forte: cosi' un colpo di mani e un coro si possono confrontare
    from sintesi import lufs; n = sec(.4); y = np.r_[np.zeros(n), x, np.zeros(n)]; import pyloudnorm as p; M = p.Meter(SR, block_size=.4); return max(M.integrated_loudness(np.stack([y[i:i + n + 8]] * 2, 1)) for i in range(0, len(y) - n - 8, sec(.1)))


def sorella(x, alto, gola, muove, dura):
    import pyworld as w; x = np.ascontiguousarray(x.astype(np.float64)); f0, t = w.harvest(x, SR, f0_floor=150, f0_ceil=1100); f0 = w.stonemask(x, f0, t, SR); sp, ap = w.cheaptrick(x, f0, t, SR), w.d4c(x, f0, t, SR); n = sp.shape[1]; i = np.clip(np.arange(n) / gola, 0, n - 1); a = np.floor(i).astype(int); b = np.minimum(a + 1, n - 1); r = i - a
    sp = np.ascontiguousarray(sp[:, a] * (1 - r) + sp[:, b] * r); ap = np.ascontiguousarray(ap[:, a] * (1 - r) + ap[:, b] * r); v = f0 > 0; m = np.exp(np.mean(np.log(f0[v]))); g = np.where(v, m * alto * (np.maximum(f0, 1) / m) ** muove, 0); k = np.clip(np.arange(int(len(g) * dura)) / dura, 0, len(g) - 1).astype(int)
    return w.synthesize(np.ascontiguousarray(g[k]), sp[k], ap[k], SR)


def ritagli():
    out = []
    for gen, L in C.items():
        G = []
        for f, a, b, sotto, k in L:
            x = leggi(f); y = x[max(0, sec(a)):sec(b)]; y = sosfiltfilt(butter(2, sotto, 'hp', fs=SR, output='sos'), y); y = pulisci(y, None, k); G.append(y)
        if gen == 'urla': G += [sorella(bordi(G[q]), *p) for q, *p in SORELLE]
        if gen == 'motore': # gira in cerchio: la fine sfuma nell'inizio
            y = G[0]; n = sec(.4); w = np.sin(np.linspace(0, np.pi / 2, n)); c = y[:-n].copy(); c[:n] = c[:n] * w + y[-n:] * w[::-1]; G = [c]
        for y in G:
            if gen in ARIA: y = aria(y, ARIA[gen])
            y = y if gen == 'motore' else bordi(y, .001 if gen == 'mani' else .006, .02 if gen == 'mani' else .06); q = 10 ** ((-16 - forte(y)) / 20) if gen != 'mani' else .8 / np.abs(y).max(); p = np.abs(y).max() * q; y = np.tanh(y * q * 1.05) / 1.05 if p > .85 else y * q; y *= min(1, .9 / np.abs(y).max()); out.append((gen, y))
    return out


if __name__ == '__main__':
    R = ritagli(); x, T, p = [np.zeros(sec(.05))], {}, sec(.05)
    for g, y in R:
        T.setdefault(g, []).append([round(p / SR, 4), round(len(y) / SR, 4)]); v = np.zeros(sec(.05)); x += [y, v]; p += len(y) + len(v)
    x = np.concatenate(x); b = mp3(x[:, None], 'gente', int(os.environ.get('KB', 56)), 1); import soundfile as sf; sf.write('/tmp/b4musica/gente.wav', x, SR, subtype='FLOAT')
    riga = 'export const CLIP = { tutto: %s, ' % round(len(x) / SR, 5) + ', '.join(f"{g}: {str(v).replace(' ', '')}" for g, v in T.items()) + ' };'; f = os.path.join(QUI, '../../js/tifo.js')
    if os.path.exists(f): t = open(f, encoding='utf-8').read(); t = re.sub(r'^export const CLIP = .*$', lambda _: riga, t, count=1, flags=re.M); open(f, 'w', encoding='utf-8').write(t)
    print(riga); print(len(R), 'ritagli', round(len(x) / SR, 1), 's', b, 'byte')
