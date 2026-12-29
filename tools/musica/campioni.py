# I colpi veri della batteria: campioni liberi (CC0) di Freesound, presi dal pacchetto npm di Sonic Pi (menegass) e da FSD50K (Samulis, marvman).
# Non stanno nel deposito: `python campioni.py <cartella>` li scarica. Chi li ha fatti e dove: CREDITS.md
import sys, os, io, tarfile, subprocess, urllib.request, numpy as np
DA = os.environ.get('CAMPIONI', '/tmp/b4musica/camp')
SONIC = 'https://registry.npmjs.org/supersonic-scsynth-samples/-/supersonic-scsynth-samples-0.107.2.tgz'
GIOCHI = 'https://registry.npmjs.org/game-sound-effects/-/game-sound-effects-0.2.6.tgz'
COLPI = ['drum_cymbal_closed', 'drum_cymbal_open', 'drum_cymbal_pedal', 'drum_cymbal_soft', 'drum_splash_soft', 'drum_snare_soft', 'drum_snare_hard', 'drum_tom_lo_soft', 'drum_tom_mid_soft', 'drum_tom_hi_soft', 'perc_snap', 'hat_raw', 'hat_gem', 'drum_bass_soft']


def scarica(dove):
    os.makedirs(dove, exist_ok=True)
    for u, f in ((SONIC, [f'package/samples/{n}.flac' for n in COLPI]), (GIOCHI, [f'package/public/sounds/freesound/tambourine-{i}.mp3' for i in (1, 2, 4)])):
        with tarfile.open(fileobj=io.BytesIO(urllib.request.urlopen(u).read())) as t:
            for n in f: open(os.path.join(dove, os.path.basename(n)), 'wb').write(t.extractfile(n).read())


_v = {}
def colpo(n, giri=1., taglia=None, normale=True):
    """un colpo a 44100 stereo; giri: velocita' del nastro (1.05 = piu' acuto)"""
    k = (n, round(giri, 4), taglia)
    if k not in _v:
        f = next(os.path.join(DA, n + e) for e in ('.flac', '.mp3', '.wav') if os.path.exists(os.path.join(DA, n + e))); p = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', f'aresample=44100,asetrate={int(44100 * giri)},aresample=44100', '-ac', '2', '-f', 'f32le', '-'], stdout=subprocess.PIPE, check=True); x = np.frombuffer(p.stdout, np.float32).reshape(-1, 2).astype(float)
        a = np.abs(x).max(1); i = int(np.argmax(a > a.max() * .02)); x = x[max(0, i - 20):]
        if taglia: m = int(taglia * 44100); x = x[:m].copy(); c = min(len(x), int(.03 * 44100)); x[-c:] *= np.linspace(1, 0, c)[:, None] ** 2
        x = x / np.abs(x).max() if normale else x; _v[k] = x
    return _v[k]


if __name__ == '__main__': scarica(sys.argv[1] if len(sys.argv) > 1 else DA)
