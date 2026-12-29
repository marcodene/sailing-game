# Dal disco al gioco: rende tutti i pezzi (se manca il .wav), li comprime in mp3 e scrive data/suoni. uso: python monta.py [--rifai] [pezzi...]
# I pezzi che girano hanno un pezzetto del cerchio in piu' prima e dopo: cosi' la giuntura e' perfetta qualunque ritardo aggiunga il decodificatore del browser (js/musica.js)
import sys, os, subprocess, numpy as np, soundfile as sf
from sintesi import SR, sec, lufs, sfuma
QUI = os.path.dirname(os.path.abspath(__file__)); DOVE = os.path.join(QUI, '../../data/suoni'); LAVORO = os.environ.get('LAVORO', '/tmp/b4musica'); PRE, POST = .15, .20
PEZZI = {'ora': (True, 88), 'peler': (True, 88), 'via': (True, 96), 'molo': (True, 80), 'vinta': (False, 96), 'piazzata': (False, 96), 'ultima': (False, 88), 'campione': (False, 96)}


def wav(n):
    f = f'{LAVORO}/{n}.wav'
    if '--rifai' in sys.argv or not os.path.exists(f): subprocess.run([sys.executable, 'gara.py', n] if n not in ('ora', 'peler') else [sys.executable, n + '.py', f], cwd=QUI, check=True)
    return sf.read(f, always_2d=True)[0]


def mp3(x, f, kb, canali=2):
    os.makedirs(DOVE, exist_ok=True); p = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-ac', str(canali), '-c:a', 'libmp3lame', '-compression_level', '0', '-abr', '1', '-b:a', f'{kb}k', '-map_metadata', '-1', '-id3v2_version', '0', os.path.join(DOVE, f + '.mp3')]; subprocess.run(p, input=np.clip(x, -1, 1).astype(np.float32).tobytes(), check=True); return os.path.getsize(os.path.join(DOVE, f + '.mp3'))


if __name__ == '__main__':
    tot = 0
    for n in [a for a in sys.argv[1:] if a in PEZZI] or PEZZI:
        x = wav(n); giro, kb = PEZZI[n]; L = len(x) / SR
        if n == 'via': y = np.r_[x[sec(8) - sec(PRE):sec(8)], x, np.zeros((sec(POST), 2))] # davanti c'e' la fine del pezzetto che gira
        elif giro: y = np.r_[x[-sec(PRE):], x, x[:sec(POST)]]
        else: y = np.r_[np.zeros((sec(.02), 2)), sfuma(x, 0, .8)]
        b = mp3(y, n, kb); tot += b; print(f"  {n}: {{ lungo: {L:.5f}, tutto: {len(y) / SR:.5f}, lufs: {lufs(x):.1f} }}, // {b} byte")
    print('totale', tot)
