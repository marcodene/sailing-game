# «Pelèr»: il vento della mattina. La maggiore, 100 al minuto, 40 battute = 96 secondi, a cerchio. Piu' lento e arioso di «Ora», con cui si alterna.
# 1-8 alba: piano elettrico e corde | 9-16 il tema, tempo a meta' | 17-24 il tema con la seconda voce | 25-28 si ferma il vento | 29-36 tutto | 37-40 si torna all'alba
from sintesi import *
from campioni import colpo

BPM = 100
A = {'Dmaj9': ('D2', ['F#3', 'A3', 'C#4', 'E4'], 'D3'), 'Eadd9': ('E2', ['G#3', 'B3', 'E4', 'F#4'], 'E3'), 'C#m7': ('C#2', ['G#3', 'B3', 'C#4', 'E4'], 'C#3'), 'F#m9': ('F#1', ['A3', 'C#4', 'E4', 'G#4'], 'F#3'), 'Aadd9': ('A1', ['A3', 'B3', 'C#4', 'E4'], 'E3'), 'E/G#': ('G#1', ['G#3', 'B3', 'E4', 'B4'], 'E3'), 'Bm9': ('B1', ['A3', 'C#4', 'D4', 'F#4'], 'B2'), 'E9sus': ('E2', ['A3', 'B3', 'D4', 'F#4'], 'E3')}
GIRO = ['Dmaj9', 'Eadd9', 'C#m7', 'F#m9', 'Dmaj9', 'Eadd9', 'Aadd9', 'E/G#']; ARMONIA = GIRO * 3 + ['Bm9', 'C#m7', 'Dmaj9', 'E9sus'] + GIRO + ['Dmaj9', 'Eadd9', 'Dmaj9', 'E9sus']
# il tema comincia sempre un quarto dopo, come chi risponde
TEMA = [[(4, 'E5', 3), (7, 'C#5', 3), (10, 'B4', 2), (12, 'C#5', 4)], [(0, 'B4', 6), (6, 'A4', 2), (8, 'E4', 7)], [(4, 'E5', 3), (7, 'C#5', 3), (10, 'B4', 2), (12, 'E5', 4)], [(0, 'F#5', 6), (6, 'E5', 2), (8, 'C#5', 7)],
        [(4, 'F#5', 3), (7, 'E5', 3), (10, 'C#5', 2), (12, 'E5', 4)], [(0, 'B4', 6), (6, 'C#5', 2), (8, 'B4', 4), (12, 'G#4', 4)], [(0, 'A4', 8), (8, 'E4', 4), (12, 'A4', 4)], [(0, 'B4', 11)]]
SECONDA = {'E5': 'C#5', 'C#5': 'A4', 'B4': 'G#4', 'A4': 'E4', 'F#5': 'C#5', 'G#4': 'E4', 'E4': 'B3'}
PONTE = [(0, 'F#5', 6), (6, 'E5', 2), (8, 'D5', 8), (16, 'E5', 6), (22, 'C#5', 2), (24, 'B4', 8), (32, 'C#5', 6), (38, 'E5', 2), (40, 'A5', 8), (48, 'F#5', 6), (54, 'E5', 2), (56, 'B4', 7)]


def fai():
    P = Pezzo(BPM, 40); r = P.rng; sw = .17; casse = []; B1 = P.bat / SR
    for b in range(1, 41):
        bas, n, sotto = A[ARMONIA[b - 1]]; M = [nota(q) for q in n]; pieno = 29 <= b <= 36
        # tappeto e archi d'aria
        ap = np.interp(b, [1, 8, 9, 24, 25, 28, 29, 36, 40], [900, 1300, 1000, 1500, 1200, 2400, 1900, 1900, 900]); P.metti('tappeto', tappeto([sotto] + n, B1 * 1.02, ap, 1.4, 10, 'morbida' if b < 9 else 'sega', .4, 1.2, b), P.a(b) - sec(.08)); P.metti('aria', tappeto([m + 12 for m in M[-3:]], B1, 3600, 1.1, 13, 'triang', .6, 1.6, b + 90), P.a(b))
        if 25 <= b <= 36: P.metti('coro', coro(M[-3:], B1 * .98, 1, 'o' if b < 29 else 'a', .5, 1.0, b), P.a(b) - sec(.05))
        # piano elettrico: accordo lungo e un ritocco in levare
        for p, d, v in ((0, 9, .85), (10, 5, .55)) if b % 2 else ((0, 6, .8), (7, 3, .5), (10, 5, .62)):
            for i, m in enumerate([nota(sotto)] + M): P.metti('rodi', rodi(m, d * P.s16 / SR * .95, v * (.9 + .15 * r.random()), i), P.a(b, p, sw) + i * sec(.006) + int(r.normal(0, 60)), 1, (i - 2) * .16)
        # corda: arpeggio largo
        if not 25 <= b <= 27:
            sc = [nota(sotto)] + M + [M[0] + 12, M[1] + 12]; J = (0, 2, 4, 3, 5, 4, 2, 3) if b % 2 else (0, 3, 2, 5, 4, 6, 3, 4)
            for k, p in enumerate((0, 2, 5, 6, 8, 11, 12, 14) if b > 8 else (0, 3, 6, 8, 11, 14)): P.metti('corda', corda(sc[J[k]], .42, .55 + .35 * r.random(), .38, 1.7, .17, b * 9 + k), P.a(b, p, sw) + int(r.normal(0, 80)), 1, .5 * np.sin(k * 1.9 + b))
        if b >= 17 and not 25 <= b <= 26 or b in (15, 16): # spruzzi alti
            S = [0, 2, 1, 3, 2, 4, 3, 5]; sc = sorted(M + [M[0] + 12, M[1] + 12])
            for i in range(16):
                if (i * 5 + b) % 7 in (0, 3): continue
                P.metti('spruzzi', pizzico(sc[S[i % 8]] + 12, .09, [.9, .4, .6, .45][i % 4] * (.9 + .2 * r.random()), np.interp(b, [15, 24, 27, 28, 29, 36, 40], [900, 2200, 1200, 4200, 3000, 3000, 700]), 240, .10, b * 16 + i, 'sega', 8, .15), P.a(b, i, sw), 1, .6 * np.sin(i * 2.1 + b * .7))
        # basso: note lunghe che scivolano in levare
        if b >= 5 and b <= 38 and b not in (25, 26):
            m = nota(bas); G = ((0, 0, 6), (6, 0, 1.5), (10, 0, 3.5), (14, 7, 1.6)) if not pieno else ((0, 0, 2.6), (3, 0, 2.4), (6, 12, 1.5), (8, 0, 1.6), (10, 0, 2.6), (13, 7, 1.1), (14, 12, 1.5))
            if b < 9 or b > 36: G = ((0, 0, 14),)
            for p, i, d in G: q = m + i; q -= 12 if q > 50 else 0; P.metti('basso', basso(q, d * P.s16 / SR * .93, .95 if p == 0 else .78, 380 if b < 9 else 620 if pieno else 520, .75, b * 5 + p, .1, .3), P.a(b, p, sw))
    def tema(b0, forte=1., due=False, voce=False, corde=True, fin=8):
        for k in range(fin):
            for i, (p, m, d) in enumerate(TEMA[k]):
                t = P.a(b0 + k, p, sw) + int(r.normal(0, 60)); v = (.95 if p in (0, 4, 12) else .8) * forte * (.95 + .1 * r.random()); L = d * P.s16 / SR
                if corde: P.metti('tema', stereo(corda(m, max(.35, L), v, .22, 2.4, .13, k * 9 + i)) + 0, t)
                P.metti('tema', stereo(lamella(m, 1.4, v, .8, k * 7 + i)) * .55, t); P.metti('vetro', vetro(nota(m), L * .9, v * .8, 1.3, 0, 2.0), t)
                if due: P.metti('tema2', corda(SECONDA[m], max(.3, L), v * .75, .3, 2., .2, k * 13 + i), t, 1, -.4)
        if voce: P.metti('voce', fischio([(k * 16 + p, m, d) for k in range(fin) for p, m, d in TEMA[k]], P.s16, 1, .032, 5.0, b0, 'triang', .025, .03, .3), P.a(b0))
    tema(9); tema(17, 1., True); tema(29, 1., True, True); tema(37, .75, False, False, True, 2)
    P.metti('voce', fischio(PONTE, P.s16, 1, .06, 4.9, 4, 'triang', .035, .07, .6) * 1.1, P.a(25))
    for b0 in (18, 20, 22, 30, 32, 34): # l'eco lontana del tema
        for p, m in ((11, 'E5'), (13, 'B5'), (14, 'A5')) if b0 % 4 == 2 else ((11, 'C#5'), (13, 'E5'), (14, 'B5')): P.metti('risposta', vetro(nota(m) + (12 if b0 > 28 else 0), .4, .8, 2.0, p, 3.0), P.a(b0, p, sw), 1, .55 if p % 2 else -.55)
    # batteria
    K = cassa(.38, 46, .42, 2, .15); K2 = colpo('drum_bass_soft', .97); C = [mani(4, .16, 20 + s, 1150) for s in range(4)]; RS = colpo('drum_snare_soft', .96); SN = colpo('perc_snap', .98, .25); H = [colpo('hat_raw', q, .10) for q in (.95, .98, 1.01)]; HV = [colpo('drum_cymbal_closed', q) for q in (.97, 1.01)]; HO = colpo('drum_cymbal_open', 1., .34); HA = [.9, .25, .6, .42, .75, .25, .7, .35]
    for b in range(5, 39):
        fermo = 25 <= b <= 27; pieno = 29 <= b <= 36; dolce = b < 9 or b > 36
        for p in ([] if dolce or b in (25, 26, 28) else [0] if b == 27 else [0, 3, 6, 10] if pieno and b % 2 else [0, 6, 10, 13] if pieno else [0, 7, 10] if b % 2 else [0, 10, 11]): d = P.a(b, p, sw); casse.append((d, 1)); P.metti('cassa', K, d); P.metti('cassa', K2, d, .22)
        for p in ([] if fermo or b == 28 else [8] if not pieno and not dolce else [4, 12]):
            d = P.a(b, p) + int(r.normal(0, 50)); P.metti('rullante', SN, d - sec(.003), .9 if dolce else .5)
            if not dolce: P.metti('rullante', RS, d, .75); P.metti('rullante', C[(b + p) % 4], d, .55)
        if not fermo:
            for i in range(16):
                if (dolce or not pieno) and i % 2 and (i + b) % 4 != 3: continue
                v = HA[i % 8] * (.5 if dolce else .8 if not pieno else 1) * (.85 + .3 * r.random()); d = P.a(b, i, sw) + int(r.normal(0, 80)); P.metti('piatti', H[r.integers(3)], d, v * .55, .3); P.metti('piatti', HV[r.integers(2)], d, v * .45, .3)
            for i in range(16): P.metti('uova', uovo(.11, (.9 if i % 4 == 2 else .48) * (.85 + .3 * r.random()), b * 16 + i + 7), P.a(b, i, sw), 1, -.45)
            if pieno: [P.metti('piatti', HO, P.a(b, i, sw), .34, .25) for i in (2, 10)]
        if b >= 13 and not fermo and not dolce:
            for p, f, v in ((2, 230, .5), (5, 175, .7), (9, 230, .6), (11, 300, .4), (15, 175, .6)): P.metti('tamburi', tamburo(f, .30, .28, .25, b * 3 + p), P.a(b, p, sw) + int(r.normal(0, 100)), v * (.8 + .35 * r.random()), .5 if f > 200 else -.5)
    for b, F in ((8, ((12, 'drum_tom_mid_soft', .5), (14, 'drum_tom_lo_soft', .7))), (16, ((10, 'drum_tom_hi_soft', .45), (12, 'drum_tom_mid_soft', .5), (14, 'drum_tom_lo_soft', .7))), (28, ((4, 'drum_tom_hi_soft', .35), (6, 'drum_tom_hi_soft', .4), (8, 'drum_tom_mid_soft', .5), (10, 'drum_tom_mid_soft', .55), (12, 'drum_tom_lo_soft', .7), (13, 'drum_tom_lo_soft', .6), (14, 'drum_tom_lo_soft', .8)))):
        for p, t, v in F: P.metti('toni', colpo(t, .9), P.a(b, p, sw), v, {'h': -.3, 'm': 0, 'l': .35}[t[9]])
    for b, d in ((1, 3), (3.5, 3), (24.5, 3), (37, 3), (39, 3)): P.metti('mare', onda(d * B1, .45, 250, 2300, int(b * 10) + 3), P.a(b))
    P.metti('mare', salita(B1, 400, 5500, 15, 2.4) * .45, P.a(8)); P.metti('mare', salita(B1 * 1.6, 350, 8000, 17, 2.2) * .5, P.a(29) - sec(B1 * 1.6)); P.metti('mare', salita(B1, 400, 5000, 18, 2.4) * .35, P.a(16))
    CR = colpo('drum_cymbal_soft', .92); SP = colpo('drum_splash_soft', .96)
    for b, v in ((9, .7), (17, .7), (25, .5), (29, 1.), (33, .5), (37, .6)): P.metti('crash', CR, P.a(b), v, -.2); P.metti('crash', SP, P.a(b), v * .8, .3); P.metti('tonfo', tonfo(1.7, 36), P.a(b), .6 * v)
    return mescola(P, casse)


def mescola(P, casse):
    B = P.bus; q = lambda a, b: (P.a(a), P.a(b)); c0, c1 = q(29, 37); t0, t1 = q(9, 17); duck = P.pompa(casse, 4.2, .20); lieve = P.pompa(casse, 2.2, .18)
    lunga = sala(3.3, .034, .36, .85, 220, 8500, 21); media = sala(1.7, .020, .5, .8, 260, 10500, 22); stanza = sala(.5, .005, .7, .7, 200, 13000, 23, 18); e38 = eco(P.s16 * 3 / SR, .48, 9, 380, 3400); e14 = eco(P.q / SR, .40, 7, 450, 2800)
    for k, lo, hi in (('tappeto', 190, None), ('aria', 700, None), ('coro', 320, None), ('spruzzi', 300, None), ('corda', 150, None), ('rodi', 130, None), ('tema', 260, None), ('tema2', 260, None), ('risposta', 500, None), ('voce', 350, None), ('vetro', 350, None), ('mare', 160, None), ('piatti', 420, None), ('uova', 2500, None), ('rullante', 130, None), ('crash', 500, None), ('basso', 30, 5200)): B[k] = P.passa(B[k], lo, hi)
    B['tappeto'] = P.ondeggia(B['tappeto'], .0032, .011, mix=.5); B['rodi'] = P.ondeggia(B['rodi'], .0018, .008, mix=.35, voci=1)
    LIV = {'cassa': (-20, c0, c1), 'rullante': (-22.5, c0, c1), 'piatti': (-30, c0, c1), 'uova': (-33.5, c0, c1), 'tamburi': (-29, c0, c1), 'toni': (-29, *q(28, 29)), 'crash': (-30, *q(29, 31)), 'tonfo': (-31, *q(29, 31)), 'basso': (-21, c0, c1), 'tema': (-20.5, c0, c1), 'vetro': (-29.5, c0, c1), 'tema2': (-27, c0, c1), 'voce': (-26, c0, c1), 'risposta': (-29, c0, c1), 'corda': (-25.5, c0, c1), 'rodi': (-23.5, c0, c1), 'spruzzi': (-27.5, c0, c1), 'tappeto': (-26, c0, c1), 'aria': (-33, c0, c1), 'coro': (-28.5, c0, c1), 'mare': (-31, *q(1, 4))}
    for k, (L, a, b) in LIV.items(): B[k] = a_lufs(B[k], L, a, b)
    aut = lambda bb, vv: np.interp(np.arange(P.L), [P.a(b) for b in bb], db(np.array(vv, float)))[:, None]
    B['rodi'] = B['rodi'] * aut([1, 8.9, 9, 25, 28.9, 29, 37, 40.99], [-.5, 0, 0, 1.5, 1, 0, 0, -.5]); B['tappeto'] = B['tappeto'] * aut([1, 8.9, 9, 25, 28.9, 29, 37, 40.99], [-2.5, -1, 0, 2.5, 1.5, 0, 0, -2.5]); B['corda'] = B['corda'] * aut([1, 8.9, 9, 29, 37, 40.99], [0, 1, 0, 0, 0, 0]); B['aria'] = B['aria'] * aut([1, 8.9, 9, 25, 29, 37, 40.99], [2, 2, 1, 5, 1, 2, 2])
    ritmo = B['cassa'] + B['rullante'] + B['piatti'] + B['uova'] + B['tamburi'] + B['toni'] + B['crash']; ritmo = ritmo + P.manda(B['rullante'] + .5 * B['tamburi'] + .35 * B['toni'] + .15 * B['piatti'], stanza) * .42 + P.manda(B['rullante'] + B['toni'] + .4 * B['crash'], media) * .16; ritmo = P.in_giro(lambda y: compressore(y, -20, 3., .012, .12, 6, 1.5, .45), ritmo)
    armonia = B['tappeto'] + B['aria'] + B['coro'] + B['spruzzi'] + B['corda'] + B['rodi']; canto = B['tema'] + B['vetro'] + B['tema2'] + B['voce'] + B['risposta']
    spazio = P.manda(B['tappeto'] * .5 + B['aria'] * .9 + B['coro'] * .9 + B['rodi'] * .35 + B['spruzzi'] * .6 + B['corda'] * .45 + canto * .55, lunga) * .62; echi = P.manda(B['spruzzi'] * .55 + B['tema'] * .5 + B['risposta'] * .8 + B['corda'] * .35, e38, True) * .5 + P.manda(B['voce'] * .7 + B['vetro'] * .3, e14, True) * .42; echi = echi + P.manda(echi, media) * .35
    return P, ritmo + B['basso'] * duck[:, None] + (armonia + spazio + echi * .9) * (.3 + .7 * duck[:, None]) + canto * (.6 + .4 * lieve[:, None]) + B['mare'] + B['tonfo']


if __name__ == '__main__':
    import sys, soundfile as sf
    P, x = fai(); x = maestro(P, x, -16, -1.5, .6, da=P.a(9), a=P.a(37)); sf.write(sys.argv[1] if len(sys.argv) > 1 else '/tmp/b4musica/peler.wav', x, SR, subtype='FLOAT'); print('salto alla giuntura', np.abs(x[0] - x[-1]).max().round(4), 'tipico', np.percentile(np.abs(np.diff(x, axis=0)), 99).round(4))
