# «Ora»: il vento del pomeriggio. Re maggiore, 117,6 al minuto, 48 battute = 97,96 secondi, a cerchio.
# 1-8 l'acqua si muove: tappeto e spruzzi | 9-16 il tema | 17-24 il tema con la risposta | 25-32 ponte, si sale | 33-40 tutto | 41-48 si torna a riva
from sintesi import *
from campioni import colpo

BPM = 117.6
# accordi: nome, basso, tappeto. Il tema sta sopra: le note forti sono sempre dell'accordo o le sue tensioni buone (nona, sesta, settima maggiore)
A = {'Gmaj9': ('G1', ['G3', 'D4', 'F#4', 'A4', 'B4']), 'D/F#': ('F#1', ['F#3', 'A3', 'D4', 'E4', 'A4']), 'Bm7': ('B1', ['B3', 'D4', 'F#4', 'A4']), 'Aadd9': ('A1', ['A3', 'E4', 'A4', 'B4', 'C#5']), 'Em9': ('E2', ['E3', 'G3', 'B3', 'D4', 'F#4']), 'A9sus': ('A1', ['A3', 'D4', 'E4', 'G4', 'B4']), 'F#m7': ('F#1', ['F#3', 'A3', 'C#4', 'E4']), 'A/C#': ('C#2', ['A3', 'C#4', 'E4', 'A4']), 'Bm9': ('B1', ['F#3', 'A3', 'C#4', 'D4', 'F#4'])}
GIRO = ['Gmaj9', 'D/F#', 'Bm7', 'Aadd9', 'Gmaj9', 'D/F#', 'Em9', 'A9sus']; PONTE = ['Em9', 'F#m7', 'Gmaj9', 'Aadd9', 'Bm9', 'A/C#', 'Gmaj9', 'A9sus']
ARMONIA = GIRO * 3 + PONTE + GIRO * 2
# il tema: (passo, nota, durata) in sedicesimi, una lista per battuta. Sale come una barca sull'onda (la re mi fa#... la) e poi lascia andare
TEMA = [[(0, 'A4', 2), (2, 'D5', 2), (4, 'E5', 2), (6, 'F#5', 4), (10, 'A5', 3), (13, 'F#5', 3)], [(0, 'E5', 6), (6, 'D5', 2), (8, 'B4', 6)],
        [(0, 'A4', 2), (2, 'D5', 2), (4, 'E5', 2), (6, 'F#5', 4), (10, 'A5', 3), (13, 'B5', 3)], [(0, 'A5', 6), (6, 'F#5', 2), (8, 'E5', 8)],
        [(0, 'A4', 2), (2, 'D5', 2), (4, 'E5', 2), (6, 'F#5', 4), (10, 'A5', 3), (13, 'F#5', 3)], [(0, 'E5', 6), (6, 'F#5', 2), (8, 'D5', 6)],
        [(0, 'B4', 2), (2, 'D5', 2), (4, 'E5', 2), (6, 'F#5', 4), (10, 'E5', 3), (13, 'D5', 3)], [(0, 'E5', 6), (6, 'D5', 2), (8, 'A4', 6)]]
RISPOSTA = {1: [(10, 'D5', 1), (11, 'E5', 1), (12, 'A5', 2), (14, 'F#5', 2)], 3: [(10, 'C#5', 1), (11, 'E5', 1), (12, 'A5', 2), (14, 'B5', 2)], 5: [(10, 'F#5', 1), (11, 'A5', 1), (12, 'B5', 2), (14, 'A5', 2)], 7: [(10, 'D5', 1), (11, 'E5', 1), (12, 'G5', 2), (14, 'E5', 2)]}
ALTA = [(0, 'B4', 8), (8, 'D5', 4), (12, 'E5', 4), (16, 'C#5', 10), (26, 'E5', 6), (32, 'D5', 6), (38, 'E5', 2), (40, 'F#5', 8), (48, 'E5', 8), (56, 'C#5', 4), (60, 'B4', 4), (64, 'F#5', 8), (72, 'A5', 8), (80, 'E5', 6), (86, 'A5', 10), (96, 'B5', 8), (104, 'A5', 4), (108, 'F#5', 4), (112, 'E5', 13)]
TERZA = {'A5': 'F#5', 'B5': 'D5', 'F#5': 'D5', 'E5': 'B4', 'D5': 'A4', 'B4': 'F#4', 'A4': 'F#4'} # la seconda voce, sotto


def fai():
    P = Pezzo(BPM, 48); r = P.rng; sw = .10; casse = []
    # --- tappeto: due strati, quello alto quasi solo aria
    for b in range(1, 49):
        n = A[ARMONIA[b - 1]][1]; ap = np.interp(b, [1, 8, 9, 24, 25, 32, 33, 40, 44, 48], [700, 1500, 1200, 1500, 1500, 2600, 1900, 1900, 1100, 700]); P.metti('tappeto', tappeto(n, P.bat / SR * 1.02, ap, 1.35, 11, 'sega', .28, 1.0, b), P.a(b) - sec(.05)); P.metti('aria', tappeto([nota(q) + 12 for q in n[-3:]], P.bat / SR, 3200, 1.1, 14, 'triang', .5, 1.4, b + 200), P.a(b))
        if 25 <= b <= 40: P.metti('coro', coro([q for q in n[-3:]], P.bat / SR * .98, 1, 'a' if b >= 33 else 'o', .35, .9, b), P.a(b) - sec(.04))
    # --- spruzzi: sedicesimi di note corte, il filtro si apre piano
    S1 = [0, 2, 4, 5, 3, 4, 2, 5, 1, 3, 5, 4, 2, 3, 1, 4]; S2 = [5, 3, 2, 4, 1, 3, 5, 2, 4, 0, 3, 5, 2, 4, 3, 1]; ACC = [1, .45, .55, .85, .4, .6, .9, .4, .7, .45, .95, .5, .75, .4, .8, .5]
    for b in range(1, 49):
        n = [nota(q) for q in A[ARMONIA[b - 1]][1]]; sc = sorted(set([q + 12 for q in n] + [q for q in n[-3:]]))[:6]; sc += [sc[0] + 12] * (6 - len(sc)); ap = np.interp(b, [1, 6, 8, 9, 16, 24, 28, 32, 33, 40, 44, 48], [500, 1900, 3200, 1500, 1700, 2400, 1200, 4600, 3000, 3200, 1500, 500])
        for i in range(16):
            if b in (32,) and i > 11: continue
            v = ACC[i] * (.9 + .2 * r.random()); j = (S1 if b % 2 else S2)[i]; P.metti('spruzzi', pizzico(sc[j], .11, v, ap, 220, .11, b * 16 + i, 'sega', 7, .16), P.a(b, i, sw) + int(r.normal(0, 60)), 1, .55 * np.sin(i * 2.4 + b))
        if 17 <= b <= 24 or 33 <= b <= 44: # la corda sotto agli spruzzi: e' lei che fa sembrare vera la mano
            for i, j in ((0, 0), (3, 2), (6, 3), (10, 1), (13, 4)): P.metti('corda', corda(sorted(n)[j % len(n)], .30, .6 + .3 * r.random(), .42, 1.3, .16, b * 7 + i), P.a(b, i, sw) + int(r.normal(0, 90)), 1, -.45 if i % 2 else .45)
    # --- tema
    def tema(b0, forte, voce=False, due=False, fin=8):
        for k in range(fin):
            for i, (p, m, d) in enumerate(TEMA[k]):
                t = P.a(b0 + k, p, 0) + int(r.normal(0, 50)); v = (.95 if p in (0, 6, 10) else .8) * (.95 + .1 * r.random()); P.metti('tema', stereo(lamella(m, 1.5, v, 1, k * 9 + i)) * .85, t); P.metti('tema', stereo(corda(m, max(.34, d * P.s16 / SR), v, .20, 2.4, .13, k * 5 + i)) * .62, t); P.metti('tema', pizzico(m, .16 if d < 4 else .30, v * .8, 3400, 300, .22, k * 11 + i, 'sega', 5, .30) * .40, t); P.metti('vetro', vetro(nota(m), d * P.s16 / SR * .9, v * .8, 1.2, 0, 2.0), t)
                if due and m in TERZA: P.metti('tema2', pizzico(TERZA[m], .2, v * .7, 2600, 300, .2, k * 17 + i, 'sega', 6, .3), t, 1, -.35); 
        if voce: P.metti('voce', fischio([(k * 16 + p, m, d) for k in range(fin) for p, m, d in TEMA[k]], P.s16, 1, .028, 5.1, b0, 'triang', .02, .02, .22), P.a(b0))
    tema(9, 1); tema(17, 1, True); tema(33, 1.1, True, True); tema(41, .8, False, False, 4)
    for b0 in (17, 33):
        for k, L in RISPOSTA.items():
            for p, m, d in L: P.metti('risposta', vetro(nota(m) + (12 if b0 == 33 else 0), .35, .8, 2.2, p, 3.0), P.a(b0 + k, p), 1, .5 if p % 2 else -.5)
    P.metti('voce', fischio(ALTA, P.s16, 1, .05, 5.0, 3, 'triang', .03, .06, .5) * 1.1, P.a(25))
    # --- accordi larghi nel pieno: tre, tre, due
    for b in range(33, 41):
        n = [nota(q) + (12 if nota(q) < 57 else 0) for q in A[ARMONIA[b - 1]][1]]
        for p, d in ((0, 2.4), (3, 2.2), (6, 1.6), (8, 2.4), (11, 2.2), (14, 1.5)):
            m = sec(d * P.s16 / SR); E = adsr(d * P.s16 / SR, .004, .3, .6, .14, 4); t = np.arange(len(E)) / SR; x = sum(unisono(hz(q), len(E), 'sega', 7, 15, 1., b * 31 + p + j) for j, q in enumerate(n)) / len(n) ** .5; P.metti('accordi', filtro(x, 1500 + 4200 * np.exp(-t / .22), .8, 'basso', 2) * E[:, None] * (1 if p in (0, 6, 11) else .82), P.a(b, p, sw))
    # --- basso
    G1 = ((0, 0, 2.6), (3, 0, 2.2), (6, 12, 1.4), (8, 0, 2.4), (11, 7, 1.5), (13, 0, 1.2), (14, 12, 1.4)); G2 = ((0, 0, 1.7), (2, 0, 1.5), (4, 12, 1.5), (6, 0, 1.6), (8, 0, 1.7), (10, 7, 1.5), (12, 12, 1.5), (14, 0, 1.6))
    for b in range(9, 45):
        if 25 <= b <= 28: P.metti('basso', basso(A[ARMONIA[b - 1]][0], P.bat / SR * .94, .8, 260, .35, b, .2, 1.), P.a(b)); continue
        g = G2 if b >= 33 and b < 41 or 29 <= b <= 32 else G1
        for p, i, d in g:
            if b == 32 and p > 9: continue
            m = nota(A[ARMONIA[b - 1]][0]) + i; m -= 12 if m > 52 else 0; P.metti('basso', basso(m, d * P.s16 / SR * .92, .95 if p % 8 == 0 else .8, np.interp(b, [9, 24, 29, 32, 33], [420, 560, 420, 900, 700]), .5, b * 5 + p), P.a(b, p, sw))
    # --- batteria: colpi veri di piatti e rullante sopra una cassa tonda
    K = cassa(.36, 48, .5, 1, .13); K2 = colpo('drum_bass_soft', 1.0); C = [mani(4, .13, s) for s in range(4)]; RS = colpo('drum_snare_soft'); RH = colpo('drum_snare_hard', 1.04); SN = colpo('perc_snap', 1., .22)
    H = [colpo('hat_raw', q, .12) for q in (.98, 1., 1.03)]; HV = [colpo('drum_cymbal_closed', q) for q in (1., 1.04)]; HO = colpo('drum_cymbal_open', 1.05, .30); TB = [colpo('tambourine-1', 1.), colpo('tambourine-2', 1.02)]; HA = [.95, .30, .62, .40, .85, .28, .66, .45, .95, .30, .62, .42, .85, .30, .70, .52]
    def battuta(b, cassa_, mani_, piatti=1., aperti=False, uova=1., cemb=False, vera=True):
        for p in cassa_: d = P.a(b, p, sw); casse.append((d, 1)); P.metti('cassa', K, d, 1); P.metti('cassa', K2, d, .20)
        for p in mani_: d = P.a(b, p) + int(r.normal(0, 40)); P.metti('rullante', RS if vera else RH, d, .75); P.metti('rullante', C[(b + p) % 4], d, .62); P.metti('rullante', SN, d - sec(.004), .30)
        if piatti:
            for i in range(16): v = HA[i] * piatti * (.88 + .24 * r.random()); d = P.a(b, i, sw) + int(r.normal(0, 70)); P.metti('piatti', H[r.integers(3)], d, v * .55, .25); P.metti('piatti', HV[r.integers(2)], d, v * .5, .25)
        if aperti: [P.metti('piatti', HO, P.a(b, i, sw), .42, .2) for i in (2, 6, 10, 14)]
        if uova: [P.metti('uova', uovo(.10, (.9 if i % 4 == 2 else .5) * uova * (.85 + .3 * r.random()), b * 16 + i), P.a(b, i, sw), 1, -.4) for i in range(16)]
        if cemb: [P.metti('piatti', TB[(b + i) % 2], P.a(b, i), .34 * (1 if i % 8 == 4 else .6), -.35) for i in (0, 4, 8, 12)]
    KA, KB = [0, 6, 8], [0, 6, 10, 14]
    for b in range(5, 9): battuta(b, [], [], .55 * (b - 3) / 5, False, .5 * (b - 3) / 5)
    for b in range(9, 25): battuta(b, KA if b % 2 else KB, [4, 12], .85 if b < 17 else 1., False, .8, b >= 17)
    for b in range(25, 29): battuta(b, [0] if b % 2 else [0, 10], [8], .45, False, .5)
    for b in range(29, 32): battuta(b, [0, 4, 8, 12], [], .7, False, .8)
    battuta(32, [0, 4], [], .7, False, .8)
    for b in range(33, 41): battuta(b, [0, 4, 8, 12] + ([14] if b % 4 == 0 else []), [4, 12], 1., True, 1., True)
    for b in range(41, 45): battuta(b, KA if b % 2 else [0, 6], [4, 12] if b < 44 else [4], .7, False, .7)
    battuta(45, [], [], .4, False, .5); battuta(46, [], [], .25, False, .3)
    # rullata che porta al pieno: ottavi, sedicesimi, trentaduesimi
    for b, pp in ((29, range(0, 16, 4)), (30, range(0, 16, 2)), (31, range(0, 16, 1)), (32, np.arange(0, 12, .5))):
        for p in pp: u = ((b - 29) * 16 + p) / 60; P.metti('rullata', RS if int(p * 2) % 2 else RH, P.a(b) + int(p * P.s16), .10 + .55 * u ** 1.5, .1); P.metti('rullata', C[int(p) % 4], P.a(b) + int(p * P.s16), .04 + .35 * u ** 1.6)
    T = {'b': 'drum_tom_lo_soft', 'm': 'drum_tom_mid_soft', 'a': 'drum_tom_hi_soft'}
    for b, F in ((8, ((10, 'a', .5), (12, 'm', .6), (13, 'm', .5), (14, 'b', .8))), (16, ((8, 'a', .5), (11, 'a', .55), (12, 'm', .6), (14, 'b', .8))), (24, ((8, 'a', .55), (10, 'm', .6), (12, 'b', .8), (14, 'b', .7))), (40, ((8, 'a', .6), (9, 'a', .5), (10, 'm', .7), (12, 'b', .8), (14, 'b', .8)))):
        for p, t, v in F: P.metti('toni', colpo(T[t], .94), P.a(b, p, sw), v, {'a': -.3, 'm': .05, 'b': .35}[t])
    for b in list(range(13, 25)) + list(range(33, 45)): # tamburi a mano, in controtempo
        for p, f, v in ((3, 262, .6), (6, 196, .8), (7, 262, .35), (11, 262, .7), (14, 196, .6), (15, 330, .35)): P.metti('tamburi', tamburo(f, .26, .3, .3, b * 3 + p), P.a(b, p, sw) + int(r.normal(0, 90)), v * (.85 + .3 * r.random()), .5 if f > 200 else -.45)
    # --- aria: onde, salite, piatti
    for b, d in ((1, 4), (4.5, 4), (25, 4), (41, 4), (45, 4.5)): P.metti('mare', onda(d * P.bat / SR, .45, 250, 2300, int(b * 10)), P.a(b))
    P.metti('mare', salita(P.bat / SR * 1.5, 400, 7000, 5, 2.4) * .42, P.a(9) - sec(P.bat / SR * 1.5)); P.metti('mare', salita(P.bat / SR, 400, 6000, 6, 2.4) * .3, P.a(16)); P.metti('mare', salita(P.bat / SR * 3.6, 300, 10000, 7, 2.2) * .45, P.a(29)); P.metti('mare', salita(P.bat / SR, 400, 6000, 8, 2.4) * .25, P.a(24))
    CR = colpo('drum_cymbal_soft', .97); SP = colpo('drum_splash_soft', 1.)
    for b, v in ((9, .8), (17, .8), (25, .6), (33, 1.), (37, .5), (41, .8)): P.metti('crash', CR, P.a(b), v, -.2); P.metti('crash', SP, P.a(b), v * .8, .3); P.metti('tonfo', tonfo(1.5, 38), P.a(b), .7 * v)
    return mescola(P, casse)


def mescola(P, casse):
    B = P.bus; q = lambda a, b: (P.a(a), P.a(b)); c0, c1 = q(33, 41); t0, t1 = q(9, 25)
    duck = P.pompa(casse, 5.5, .17); lieve = P.pompa(casse, 3., .15)
    lunga = sala(2.9, .030, .40, .85, 220, 9500, 11); media = sala(1.5, .018, .5, .8, 260, 11000, 12); stanza = sala(.42, .004, .7, .7, 200, 13000, 13, 18); e38 = eco(P.s16 * 3 / SR, .46, 9, 380, 3800); e14 = eco(P.q / SR, .38, 7, 450, 3000)
    B['tappeto'] = P.ondeggia(P.passa(B['tappeto'], 190), .0030, .010, mix=.5); B['aria'] = P.passa(B['aria'], 700); B['coro'] = P.passa(B['coro'], 320); B['accordi'] = P.passa(B['accordi'], 260); B['spruzzi'] = P.passa(B['spruzzi'], 260); B['corda'] = P.passa(B['corda'], 180); B['tema'] = P.passa(B['tema'], 300); B['risposta'] = P.passa(B['risposta'], 500); B['voce'] = P.passa(B['voce'], 350); B['vetro'] = P.passa(B['vetro'], 350); B['mare'] = P.passa(B['mare'], 160); B['piatti'] = P.passa(B['piatti'], 420); B['uova'] = P.passa(B['uova'], 2500); B['basso'] = P.passa(B['basso'], 30, 5200); B['rullante'] = P.passa(B['rullante'], 130); B['crash'] = P.passa(B['crash'], 500)
    # volumi in LUFS, misurati dove ogni pista suona: cosi' l'equilibrio non dipende da chi ascolta
    LIV = {'cassa': (-19.5, c0, c1), 'rullante': (-22.5, c0, c1), 'piatti': (-29, c0, c1), 'uova': (-34, c0, c1), 'tamburi': (-29.5, c0, c1), 'toni': (-31, *q(16, 17)), 'crash': (-29, *q(33, 35)), 'tonfo': (-31, *q(33, 35)), 'rullata': (-27, *q(31, 33)), 'basso': (-21, c0, c1), 'tema': (-20.5, c0, c1), 'vetro': (-29, c0, c1), 'tema2': (-27, c0, c1), 'voce': (-25.5, c0, c1), 'risposta': (-28.5, c0, c1), 'accordi': (-23.5, c0, c1), 'corda': (-28.5, c0, c1), 'spruzzi': (-26.5, c0, c1), 'tappeto': (-26.5, c0, c1), 'aria': (-33, c0, c1), 'coro': (-29.5, c0, c1), 'mare': (-32, *q(1, 5))}
    for k, (L, a, b) in LIV.items(): B[k] = a_lufs(B[k], L, a, b)
    aut = lambda bb, vv: np.interp(np.arange(P.L), [P.a(b) for b in bb], db(np.array(vv, float)))[:, None] # chi sale e chi scende, battuta per battuta
    B['tappeto'] = B['tappeto'] * aut([1, 8, 9, 25, 32.9, 33, 41, 45, 48.99], [3.5, 3.5, 1, 3, 1.5, 0, 2, 3.5, 3.5]); B['spruzzi'] = B['spruzzi'] * aut([1, 4, 8.9, 9, 17, 25, 32.9, 33, 41, 48.99], [2, 4.5, 4.5, 0, 0, 2, 3, 0, 2, 2]); B['aria'] = B['aria'] * aut([1, 8.9, 9, 25, 33, 41, 48.99], [4, 4, 0, 4, 1, 3, 4])
    ritmo = B['cassa'] + B['rullante'] + B['piatti'] + B['uova'] + B['tamburi'] + B['toni'] + B['rullata'] + B['crash']; ritmo = ritmo + P.manda(B['rullante'] + .5 * B['tamburi'] + .35 * B['toni'] + .15 * B['piatti'] + .6 * B['rullata'], stanza) * .42 + P.manda(B['rullante'] + B['toni'] + .4 * B['crash'], media) * .11
    ritmo = P.in_giro(lambda y: compressore(y, -20, 3.2, .012, .11, 6, 1.5, .45), ritmo)
    armonia = B['tappeto'] + B['aria'] + B['coro'] + B['accordi'] + B['spruzzi'] + B['corda'] * .9; canto = B['tema'] + B['vetro'] + B['tema2'] + B['voce'] + B['risposta']
    spazio = P.manda(B['tappeto'] * .5 + B['aria'] * .9 + B['coro'] * .8 + B['accordi'] * .45 + B['spruzzi'] * .5 + B['corda'] * .5 + canto * .55, lunga) * .62; echi = P.manda(B['spruzzi'] * .55 + B['tema'] * .55 + B['risposta'] * .8 + B['corda'] * .3, e38, True) * .5 + P.manda(B['voce'] * .7 + B['vetro'] * .3, e14, True) * .42; echi = echi + P.manda(echi, media) * .35
    x = ritmo + B['basso'] * duck[:, None] + (armonia + spazio + echi * .9) * (.25 + .75 * duck[:, None]) + canto * (.55 + .45 * lieve[:, None]) + B['mare'] + B['tonfo']
    return P, x * aut([1, 8.9, 9, 17, 17.1, 25, 33, 41, 48.99], [0, 0, -1.4, -1.2, -.6, 0, .4, 0, 0])


if __name__ == '__main__':
    import sys, soundfile as sf
    P, x = fai(); x = maestro(P, x, -16, -1.5, .6, da=P.a(9), a=P.a(41)); sf.write(sys.argv[1] if len(sys.argv) > 1 else '/tmp/b4musica/ora.wav', x, SR, subtype='FLOAT'); print('salto alla giuntura', np.abs(x[0] - x[-1]).max().round(4), 'tipico', np.percentile(np.abs(np.diff(x, axis=0)), 99).round(4))
