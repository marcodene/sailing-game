# I pezzi della regata, tutti a 120 al minuto (un quarto = mezzo secondo, una battuta = due secondi) e intorno a Re maggiore, parenti di «Ora».
#   via      gli ultimi 30 secondi: 15 battute che finiscono esatte sullo sparo. I primi 8 secondi girano da soli, per i conti piu' lunghi
#   molo     il giro calmo del foglio d'arrivo e della pausa: 12 battute = 24 secondi, a cerchio
#   vinta, piazzata, ultima, campione   gli arrivi: finiscono sull'accordo con cui comincia «molo»
# I segnali del gioco sono a 20, 10, 5, 4, 3, 2, 1: un Mi (660 Hz) e, da cinque, un La (880 Hz). L'armonia ci passa sotto: Mi minore fino a 10, il La dominante negli ultimi cinque
from sintesi import *
from campioni import colpo

BPM = 120
A = {'Em9': ('E2', ['E3', 'G3', 'B3', 'D4', 'F#4']), 'G/E': ('E2', ['G3', 'B3', 'D4', 'E4', 'A4']), 'Gmaj9': ('G1', ['G3', 'D4', 'F#4', 'A4', 'B4']), 'G6': ('G1', ['G3', 'B3', 'D4', 'E4', 'A4']), 'D/F#': ('F#1', ['F#3', 'A3', 'D4', 'E4', 'A4']), 'Bm7': ('B1', ['B3', 'D4', 'F#4', 'A4']), 'A9sus': ('A1', ['A3', 'D4', 'E4', 'G4', 'B4']), 'A7': ('A1', ['A3', 'C#4', 'E4', 'G4', 'B4']), 'Aadd9': ('A1', ['A3', 'E4', 'A4', 'B4', 'C#5']), 'A/C#': ('C#2', ['A3', 'C#4', 'E4', 'A4']), 'Dadd9': ('D2', ['D3', 'A3', 'D4', 'E4', 'F#4']), 'Dmaj9': ('D2', ['D3', 'A3', 'C#4', 'E4', 'F#4']), 'Bb': ('A#1', ['A#3', 'D4', 'F4', 'A4']), 'C': ('C2', ['C4', 'E4', 'G4', 'D5']), 'Em7': ('E2', ['E3', 'B3', 'D4', 'G4'])}


def stoffe():
    return dict(K=cassa(.36, 48, .5, 1, .13), K2=colpo('drum_bass_soft'), C=[mani(4, .13, s) for s in range(4)], RS=colpo('drum_snare_soft'), RH=colpo('drum_snare_hard', 1.04), SN=colpo('perc_snap', 1., .22), H=[colpo('hat_raw', q, .12) for q in (.98, 1., 1.03)], HV=[colpo('drum_cymbal_closed', q) for q in (1., 1.04)], HO=colpo('drum_cymbal_open', 1.05, .30), CR=colpo('drum_cymbal_soft', .97), SP=colpo('drum_splash_soft', 1.), TB=[colpo('tambourine-1'), colpo('tambourine-2', 1.02)], T={'b': colpo('drum_tom_lo_soft', .94), 'm': colpo('drum_tom_mid_soft', .94), 'a': colpo('drum_tom_hi_soft', .94)})
HA = [.95, .30, .62, .40, .85, .28, .66, .45, .95, .30, .62, .42, .85, .30, .70, .52]


def canta(P, b0, L, v=1., voce=False, terza=None, corde=1., ott=False, s=0):
    """la melodia: lamella, corda e nota corta insieme, come in «Ora». L: [(passo dall'inizio, nota, durata)]"""
    for i, (p, m, d) in enumerate(L):
        t = P.a(b0, p); D = d * P.s16 / SR; P.metti('tema', stereo(lamella(m, 1.6, v, 1, s + i)) * .85, t); P.metti('tema', stereo(corda(m, max(.34, D), v, .20, 2.4, .13, s + i * 3)) * .62 * corde, t); P.metti('tema', pizzico(m, .16 if d < 4 else .30, v * .8, 3400, 300, .22, s + i, 'sega', 5, .30) * .40, t); P.metti('vetro', vetro(nota(m), D * .9, v * .8, 1.2, 0, 2.0), t)
        if ott: P.metti('vetro', vetro(nota(m) + 12, D * .9, v * .7, 1.8, 0, 3.0), t)
        if terza and m in terza: P.metti('tema2', pizzico(terza[m], .22, v * .7, 2800, 300, .2, s + i + 50, 'sega', 6, .3), t, 1, -.35); P.metti('tema2', stereo(corda(terza[m], max(.3, D), v * .7, .3, 2., .2, s + i + 9), .35) * .5, t)
    if voce: P.metti('voce', fischio(L, P.s16, 1, .028, 5.1, s + 2, 'triang', .02, .02, .35), P.a(b0))


def larghi(P, b, nome, passi, v=1., apre=4200, lungo=False):
    n = [nota(q) + (12 if nota(q) < 55 else 0) for q in A[nome][1]]
    for p, d in passi:
        E = adsr(d * P.s16 / SR, .004, .3 if not lungo else 1.6, .6, .14 if not lungo else 1.6, 4 if not lungo else 1.6); t = np.arange(len(E)) / SR; x = sum(unisono(hz(q), len(E), 'sega', 7, 15, 1., int(b * 31 + p + j)) for j, q in enumerate(n)) / len(n) ** .5; P.metti('accordi', filtro(x, 1300 + apre * np.exp(-t / (.22 if not lungo else .9)), .8, 'basso', 2) * E[:, None] * v, P.a(b, p))


# ---------- la partenza ----------
def via():
    P = Pezzo(BPM, 19, False, .5); r = np.random.default_rng(3); X = stoffe(); casse = [] # le prime quattro battute servono solo a riempire le code: si buttano
    ARM = ['Em9', 'Em9', 'G/E', 'Em9'] * 2 + ['Em9', 'Em9', 'G6', 'D/F#', 'Gmaj9', 'A9sus', 'Bm7', 'Gmaj9', 'A9sus', 'A9sus', 'A7']; T0 = 5 # la battuta 5 e' a trenta secondi dallo sparo
    for b in range(1, 20):
        k = b if b > 8 else (b - 1) % 4 + 5; u = np.clip((b - 9) / 10, 0, 1); bas, n = A[ARM[b - 1]]; r = np.random.default_rng(100 + k); s = -30 + (b - 5) * 2 # secondi allo sparo
        ap = np.interp(b, [1, 8, 12, 15, 19, 20], [520, 560, 950, 1500, 3000, 4600]); P.metti('tappeto', tappeto(n, 2.03, ap, 1.12, 11, 'sega', .22, .7, k), P.a(b) - (0 if b in (1, 5, 9) else sec(.03)))
        if b >= 13: P.metti('coro', coro(n[-3:], 1.98, 1, 'o' if b < 17 else 'a', .3, .6, k), P.a(b) - sec(.03), db(np.interp(b, [13, 19], [-8, 0])))
        # il battito: ottavi di basso su una nota sola, il filtro si apre
        for p in range(0, 16, 2):
            if b == 19 and p > 13: continue
            m = nota(bas) if b >= 9 else nota('E2'); P.metti('basso', basso(m - (12 if m > 46 else 0) if b > 14 else m, .19, [1, .62, .8, .66][p // 2 % 4], np.interp(b, [1, 8, 13, 19], [170, 190, 420, 950]), .55, k * 7 + p, .05, .12), P.a(b, p))
        # la lancetta: legno sui quarti
        for p in (0, 4, 8, 12): P.metti('lancetta', tamburo(1180 if p % 8 == 0 else 890, .07, .05, .5, k + p) * (1 if p % 8 == 0 else .6), P.a(b, p), 1, .25 if p % 8 else -.25)
        # spruzzi: sempre di piu', sempre piu' in alto
        if b >= 3 and b <= 8 or b >= 9:
            sc = sorted([nota(q) for q in n] + [nota(q) + 12 for q in n[-3:]]); S1 = [0, 2, 4, 5, 3, 4, 2, 5, 1, 3, 5, 6, 2, 4, 3, 6]
            for i in range(16):
                if b <= 8 and (i % 4 != 2 and i % 8 != 5): continue
                if b <= 10 and b > 8 and i % 2: continue
                if b == 19 and i > 12: continue
                P.metti('spruzzi', pizzico(sc[S1[i] % len(sc)] + (12 if b >= 15 else 0), .10, [1, .45, .6, .5][i % 4], np.interp(b, [1, 8, 14, 19], [700, 800, 2200, 4200]), 240, .11, k * 16 + i, 'sega', 7, .15), P.a(b, i), 1, .55 * np.sin(i * 2.4 + k))
        if b >= 10 and not (b == 19): # la cassa entra a venti secondi
            for p in (0, 4, 8, 12): d = P.a(b, p); casse.append((d, 1)); P.metti('cassa', X['K'], d); P.metti('cassa', X['K2'], d, .2)
        if b == 19: d = P.a(b); casse.append((d, 1)); P.metti('cassa', X['K'], d)
        if b >= 12 and b < 19:
            for i in range(0, 16, 1 if b >= 15 else 2): v = HA[i] * (.7 if b < 15 else 1) * (.9 + .2 * r.random()); P.metti('piatti', X['H'][r.integers(3)], P.a(b, i), v * .55, .25); P.metti('piatti', X['HV'][r.integers(2)], P.a(b, i), v * .5, .25)
        if b >= 15 and b < 18: # a dieci secondi: mani e piatto aperto
            for p in (4, 12): P.metti('rullante', X['C'][(b + p) % 4], P.a(b, p), .62); P.metti('rullante', X['RS'], P.a(b, p), .7); P.metti('rullante', X['SN'], P.a(b, p), .3)
            for p in (2, 6, 10, 14): P.metti('piatti', X['HO'], P.a(b, p), .4, .2)
        if b in (13, 14): larghi(P, b, ARM[b - 1], ((2, 1.2), (6, 1.2), (10, 1.2), (14, 1.2)), .6, 1500)
        if b in (15, 16): larghi(P, b, ARM[b - 1], ((0, 2.4), (3, 2.2), (6, 1.6), (8, 2.4), (11, 2.2), (14, 1.5)), .9, 2600)
        if b in (17, 18): larghi(P, b, ARM[b - 1], [(p, 1.5) for p in range(0, 16, 2)], .8 + .1 * (b - 17), 3200 + 900 * (b - 17))
        if b == 19: larghi(P, b, ARM[b - 1], [(p, .85) for p in range(0, 13)], .95, 5200)
        if b >= 9: [P.metti('uova', uovo(.09, (.9 if i % 4 == 2 else .5) * np.interp(b, [9, 13], [.4, 1]), k * 16 + i), P.a(b, i), 1, -.4) for i in range(16) if not (b == 19 and i > 12)]
    # il motivo di «Ora» che sale, sempre piu' stretto
    SU = ['A4', 'D5', 'E5', 'F#5', 'A5']; canta(P, 15, [(0, 'A4', 2), (2, 'D5', 2), (4, 'E5', 2), (6, 'F#5', 4), (10, 'A5', 3), (13, 'F#5', 3), (16, 'A4', 2), (18, 'D5', 2), (20, 'E5', 2), (22, 'F#5', 4), (26, 'A5', 3), (29, 'B5', 3)], .9, False, None, 1, False, 3); canta(P, 17, [(p, SU[(p // 2) % 5], 2) for p in range(0, 10, 2)] + [(p, ['D5', 'E5', 'G5', 'A5', 'B5'][((p - 16) // 2) % 5], 2) for p in range(16, 26, 2)], .9, True, None, 1, True, 5)
    # la rullata degli ultimi cinque secondi, che stringe: ottavi, sedicesimi, trentaduesimi. Un quarto di secondo di niente, e lo sparo
    p0 = P.a(17, 8); fine = P.a(20) - sec(.25); t = 0.; q = 0
    while p0 + t < fine: z = t / (fine - p0); P.metti('rullata', X['RS'] if q % 2 else X['RH'], int(p0 + t), .12 + .6 * z ** 1.4, .1); P.metti('rullata', X['C'][q % 4], int(p0 + t), .05 + .4 * z ** 1.5); t += P.q / (2 if z < .3 else 4 if z < .72 else 8); q += 1
    P.metti('mare', salita(9.75, 260, 11000, 9, 2.6), P.a(15)); P.metti('mare', onda(8, .5, 220, 1500, 5) * .7, P.a(1)); P.metti('mare', onda(8, .5, 220, 1500, 5) * .7, P.a(5)); P.metti('mare', onda(6, .6, 240, 1900, 6) * .6, P.a(9))
    for b, v in ((10, .5), (15, .9), (17, .7)): P.metti('crash', X['CR'], P.a(b), v, -.2); P.metti('crash', X['SP'], P.a(b), v * .8, .3); P.metti('tonfo', tonfo(1.4, 38), P.a(b), .7 * v)
    for b, F in ((14, ((8, 'a', .5), (11, 'a', .55), (12, 'm', .6), (14, 'b', .8))), (9, ((14, 'm', .5), (15, 'b', .6)))):
        for p, q, v in F: P.metti('toni', X['T'][q], P.a(b, p), v, {'a': -.3, 'm': .05, 'b': .35}[q])
    c = (P.a(15), P.a(17)); LIV = {'cassa': (-20, *c), 'rullante': (-23, *c), 'piatti': (-30, *c), 'uova': (-35, *c), 'basso': (-21.5, *c), 'lancetta': (-31, P.a(5), P.a(9)), 'spruzzi': (-25.5, *c), 'tappeto': (-26, *c), 'coro': (-30, *c), 'accordi': (-23.5, *c), 'tema': (-22, *c), 'vetro': (-28, P.a(17), P.a(20)), 'voce': (-27, P.a(17), P.a(20)), 'rullata': (-23, P.a(18), P.a(20)), 'mare': (-25, P.a(17), P.a(20)), 'crash': (-30, *c), 'tonfo': (-31, *c), 'toni': (-30, P.a(14), P.a(15))}
    P, x = banco(P, casse, LIV, 5.); s = np.interp(np.arange(len(x)) / P.bat + 1, [1, 9, 10, 15, 19, 20], [-7.5, -7.5, -5, -1.5, 0, .5]); x = x * db(s)[:, None]; taglio = P.a(20) - sec(.25); w = np.ones(len(x)); a = sec(.012); w[taglio - a:taglio] = np.cos(np.linspace(0, np.pi / 2, a)) ** 2; w[taglio:] = 0; return P, x * w[:, None], P.a(5), P.a(20)


# ---------- il molo ----------
def molo():
    P = Pezzo(BPM, 12); r = P.rng; ARM = ['Dadd9', 'Dadd9', 'Gmaj9', 'Gmaj9', 'Bm7', 'Bm7', 'Gmaj9', 'A9sus', 'Dmaj9', 'D/F#', 'Gmaj9', 'A9sus']
    for b in range(1, 13):
        bas, n = A[ARM[b - 1]]; M = [nota(q) for q in n]; P.metti('tappeto', tappeto(n, 2.05, 900, 1.3, 9, 'morbida', .5, 1.4, b), P.a(b) - sec(.08)); P.metti('aria', tappeto([m + 12 for m in M[-3:]], 2., 3000, 1.1, 13, 'triang', .7, 1.8, b + 40), P.a(b))
        if b == 1 or ARM[b - 1] != ARM[b - 2]:
            for i, m in enumerate(M): P.metti('rodi', rodi(m, 3.4 if b < 7 else 1.8, .62 * (.9 + .15 * r.random()), i), P.a(b) + i * sec(.018), 1, (i - 2) * .18)
        for k, p in enumerate((3, 6, 10, 14) if b % 2 else (2, 7, 11)): P.metti('corda', corda((M + [M[1] + 12, M[2] + 12])[(k * 2 + b) % (len(M) + 2)], .6, .4 + .3 * r.random(), .42, 2., .2, b * 5 + k), P.a(b, p) + int(r.normal(0, 150)), 1, .5 * np.sin(k * 2.3 + b))
        if b % 2: P.metti('basso', basso(bas, 3.7 if b < 7 else 1.85, .7, 240, .5, b, .3, 1.), P.a(b))
        elif b > 6: P.metti('basso', basso(bas, 1.85, .7, 240, .5, b, .3, 1.), P.a(b))
        for i in range(0, 16, 2): P.metti('uova', uovo(.12, (.8 if i % 8 == 4 else .4) * (.8 + .4 * r.random()), b * 16 + i), P.a(b, i), 1, -.4)
    for b0, L in ((3, [(4, 'F#5', 4), (8, 'E5', 4), (12, 'D5', 10)]), (7, [(4, 'D5', 4), (8, 'E5', 4), (12, 'F#5', 6), (18, 'E5', 10)]), (11, [(4, 'B4', 4), (8, 'D5', 4), (12, 'E5', 12)])): canta(P, b0, L, .55, False, None, .6, False, b0)
    P.metti('mare', onda(10, .5, 230, 1700, 3), P.a(1)); P.metti('mare', onda(11, .5, 230, 1900, 4), P.a(7))
    LIV = {'tappeto': (-25, 0, None), 'aria': (-33, 0, None), 'rodi': (-24, 0, None), 'corda': (-27, 0, None), 'basso': (-25, 0, None), 'uova': (-39, 0, None), 'tema': (-27, P.a(3), P.a(5)), 'vetro': (-33, P.a(3), P.a(5)), 'mare': (-34, 0, None)}
    return banco(P, [], LIV, 0, 1.2)


# ---------- gli arrivi ----------
def colpi(P, X, casse, b, cassa_=(0, 4, 8, 12), mani_=(4, 12), piatti=1., aperti=False, cemb=False):
    r = P.rng
    for p in cassa_: d = P.a(b, p); casse.append((d, 1)); P.metti('cassa', X['K'], d); P.metti('cassa', X['K2'], d, .2)
    for p in mani_: d = P.a(b, p); P.metti('rullante', X['RS'], d, .75); P.metti('rullante', X['C'][(b + p) % 4], d, .62); P.metti('rullante', X['SN'], d, .3)
    for i in range(16) if piatti else (): v = HA[i] * piatti * (.88 + .24 * r.random()); P.metti('piatti', X['H'][r.integers(3)], P.a(b, i), v * .55, .25); P.metti('piatti', X['HV'][r.integers(2)], P.a(b, i), v * .5, .25); P.metti('uova', uovo(.10, (.9 if i % 4 == 2 else .5) * piatti, b * 16 + i), P.a(b, i), 1, -.4)
    if aperti: [P.metti('piatti', X['HO'], P.a(b, i), .42, .2) for i in (2, 6, 10, 14)]
    if cemb: [P.metti('piatti', X['TB'][i // 4 % 2], P.a(b, i), .34 * (1 if i % 8 == 4 else .6), -.35) for i in (0, 4, 8, 12)]


def sotto(P, b, nome, ap=1700, bassi=((0, 0, 1.7), (2, 0, 1.5), (4, 12, 1.5), (6, 0, 1.6), (8, 0, 1.7), (10, 7, 1.5), (12, 12, 1.5), (14, 0, 1.6)), spr=True, lungo=2.03, coda=1.2, tag=700, rilb=.07):
    bas, n = A[nome]; M = sorted(nota(q) for q in n); P.metti('tappeto', tappeto(n, lungo, ap, 1.2, 11, 'sega', .12, coda, b), P.a(b) - sec(.02)); P.metti('aria', tappeto([m + 12 for m in M[-3:]], lungo, 3400, 1.1, 14, 'triang', .2, coda, b + 60), P.a(b))
    for p, i, d in bassi: m = nota(bas) + i; m -= 12 if m > 52 else 0; P.metti('basso', basso(m, d * P.s16 / SR * .92, .95 if p % 8 == 0 else .8, tag, .5, b * 5 + p, rilb if d > 8 else .07, .25 if d < 8 else 1.1), P.a(b, p))
    if spr:
        sc = (M + [q + 12 for q in M])[:8]; S1 = [0, 2, 4, 5, 3, 4, 2, 5, 1, 3, 5, 6, 2, 4, 3, 6]
        for i in range(16): P.metti('spruzzi', pizzico(sc[S1[i] % len(sc)], .1, [1, .45, .6, .5][i % 4], 2600, 240, .11, b * 16 + i, 'sega', 7, .15), P.a(b, i), 1, .55 * np.sin(i * 2.4 + b))


TERZA = {'A5': 'F#5', 'B5': 'G5', 'F#5': 'D5', 'E5': 'C#5', 'D5': 'A4', 'B4': 'G4', 'A4': 'F#4', 'D6': 'A5', 'C#6': 'A5', 'E6': 'C6', 'F6': 'D6'}
TTD = ((0, 2.4), (3, 2.2), (6, 1.6), (8, 2.4), (11, 2.2), (14, 1.5)) # tre, tre, due


def vinta():
    """primo: sei battute, il tema di «Ora» che questa volta arriva in cima"""
    P = Pezzo(BPM, 6, False, 3.2); X = stoffe(); K = []; ARM = ['Gmaj9', 'Aadd9', 'Bm7', 'G6']
    for b, n in enumerate(ARM, 1): sotto(P, b, n, 1900); larghi(P, b, n, TTD, .95, 4200); colpi(P, X, K, b, (0, 4, 8, 12) if b < 4 else (0, 4, 8), (4, 12) if b < 4 else (4,), 1, True, True)
    P.metti('coro', coro(A['Bm7'][1][-3:], 2, 1, 'a', .2, .5, 1), P.a(3)); P.metti('coro', coro(A['G6'][1][-3:], 2, 1, 'a', .2, .5, 2), P.a(4)); P.metti('coro', coro(['A4', 'D5', 'F#5'], 3.2, 1, 'a', .1, 2., 3), P.a(5), 1.2)
    canta(P, 1, [(0, 'A4', 2), (2, 'D5', 2), (4, 'E5', 2), (6, 'F#5', 4), (10, 'A5', 3), (13, 'F#5', 3), (16, 'E5', 6), (22, 'F#5', 2), (24, 'A5', 8), (32, 'A4', 2), (34, 'D5', 2), (36, 'E5', 2), (38, 'F#5', 4), (42, 'A5', 3), (45, 'B5', 3), (48, 'B5', 4), (52, 'A5', 4), (56, 'B5', 4), (60, 'C#6', 4), (64, 'D6', 18)], 1., True, TERZA, 1., True, 1)
    for p, q, v in ((8, 'a', .6), (9, 'a', .5), (10, 'm', .7), (11, 'm', .6), (12, 'b', .8), (13, 'b', .7), (14, 'b', .9)): P.metti('toni', X['T'][q], P.a(4, p), v, {'a': -.3, 'm': .05, 'b': .35}[q])
    sotto(P, 5, 'Dadd9', 1500, ((0, 0, 18),), False, 3.6, 2.2, 520, 1.6); larghi(P, 5, 'Dadd9', ((0, 20),), 1., 3600, True); K.append((P.a(5), 1)); P.metti('cassa', X['K'], P.a(5)); P.metti('rullante', X['RH'], P.a(5), .8); P.metti('rullante', X['C'][0], P.a(5), .7)
    for i, m in enumerate(['A5', 'F#5', 'E5', 'D5', 'A4', 'F#5', 'E5', 'A4']): P.metti('risposta', vetro(nota(m) + (12 if i < 5 else 0), .5, .8 - .07 * i, 2., i, 3.), P.a(5, 6 + i * 3), 1, .5 if i % 2 else -.5)
    piatti(P, X, ((1, 1.), (3, .5), (5, 1.1))); P.metti('mare', onda(3.5, .12, 250, 4200, 8), P.a(5)); return banco(P, K, LIVELLI(P, (P.a(1), P.a(4))), 5., 1., 6)


def piazzata():
    """secondo, terzo, quarto: cinque battute, contento e tranquillo"""
    P = Pezzo(BPM, 5, False, 3.); X = stoffe(); K = []; G1 = ((0, 0, 2.6), (3, 0, 2.2), (6, 12, 1.4), (8, 0, 2.4), (11, 7, 1.5), (14, 12, 1.4))
    for b, n in enumerate(['Gmaj9', 'D/F#', 'Em9', 'A9sus'], 1): sotto(P, b, n, 1500, G1); colpi(P, X, K, b, (0, 6, 8) if b % 2 else (0, 6, 10), (4, 12) if b < 4 else (4,), .8)
    larghi(P, 3, 'Em9', TTD, .6, 2600); larghi(P, 4, 'A9sus', TTD[:4], .65, 3000)
    canta(P, 1, [(0, 'A4', 2), (2, 'D5', 2), (4, 'E5', 2), (6, 'F#5', 4), (10, 'A5', 3), (13, 'F#5', 3), (16, 'E5', 6), (22, 'F#5', 2), (24, 'D5', 6), (32, 'B4', 2), (34, 'D5', 2), (36, 'E5', 2), (38, 'F#5', 4), (42, 'G5', 3), (45, 'F#5', 3), (48, 'E5', 6), (54, 'D5', 2), (56, 'E5', 8), (64, 'D5', 14)], .95, False, TERZA, 1., False, 2)
    for p, q, v in ((10, 'a', .5), (12, 'm', .6), (14, 'b', .75)): P.metti('toni', X['T'][q], P.a(4, p), v, {'a': -.3, 'm': .05, 'b': .35}[q])
    sotto(P, 5, 'Dadd9', 1200, ((0, 0, 13),), False, 2.6, 2.2, 420, 1.4); larghi(P, 5, 'Dadd9', ((0, 14),), .6, 2200, True); K.append((P.a(5), 1)); P.metti('cassa', X['K'], P.a(5), .8); P.metti('rullante', X['C'][1], P.a(5), .5)
    piatti(P, X, ((1, .7), (5, .7))); P.metti('mare', onda(3.2, .15, 250, 3000, 9) * .7, P.a(5)); return banco(P, K, LIVELLI(P, (P.a(1), P.a(4))), 4.5, 1., 5)


def ultima():
    """ultimo, o fuori tempo: quattro battute gentili, senza batteria. Una mano sulla spalla"""
    P = Pezzo(BPM, 4, False, 3.); X = stoffe(); r = P.rng
    for b, (n, bas) in enumerate([('Gmaj9', 'G1'), ('D/F#', 'F#1'), ('Em9', 'E2')], 1):
        M = [nota(q) for q in A[n][1]]; P.metti('tappeto', tappeto(M, 2.05, 1100, 1.2, 9, 'morbida', .3, 1.2, b), P.a(b) - sec(.05)); P.metti('aria', tappeto([m + 12 for m in M[-3:]], 2.05, 3000, 1.1, 13, 'triang', .4, 1.5, b + 9), P.a(b)); P.metti('basso', basso(bas, 1.85, .75, 300, .5, b, .2, .8), P.a(b))
        for i, m in enumerate(M): P.metti('rodi', rodi(m, 1.9, .7 * (.9 + .15 * r.random()), i), P.a(b) + i * sec(.016), 1, (i - 2) * .18)
        for k, p in enumerate((3, 6, 10, 13)): P.metti('corda', corda((M + [M[1] + 12])[(k * 2 + b) % 6], .5, .55, .4, 2., .2, b * 5 + k), P.a(b, p) + int(r.normal(0, 120)), 1, .5 * np.sin(k * 2.3 + b))
        for i in range(0, 16, 2): P.metti('uova', uovo(.11, .8 if i % 8 == 4 else .4, b * 16 + i), P.a(b, i), 1, -.4)
    M = [nota(q) for q in A['Dadd9'][1]]; P.metti('tappeto', tappeto(M, 2.4, 1000, 1.2, 9, 'morbida', .3, 2.2, 7), P.a(4) - sec(.05)); P.metti('basso', basso('D2', 2., .7, 280, .5, 4, 1.4, .8), P.a(4))
    for i, m in enumerate(M): P.metti('rodi', rodi(m, 2.8, .65, i), P.a(4) + i * sec(.024), 1, (i - 2) * .18)
    canta(P, 1, [(0, 'A4', 3), (3, 'D5', 3), (6, 'F#5', 8), (16, 'E5', 6), (22, 'D5', 2), (24, 'B4', 6), (32, 'B4', 4), (36, 'D5', 4), (40, 'E5', 6), (46, 'E5', 2), (48, 'D5', 14)], .7, False, None, .8, False, 6); P.metti('mare', onda(6, .5, 230, 1700, 12), P.a(2))
    c = (P.a(1), P.a(4)); return banco(P, [], {'tappeto': (-25, *c), 'aria': (-33, *c), 'rodi': (-22.5, *c), 'corda': (-27, *c), 'basso': (-23.5, *c), 'uova': (-38, *c), 'tema': (-22.5, *c), 'vetro': (-29, *c), 'mare': (-33, *c)}, 0, 1.1)


def campione():
    """il campionato e' vinto: nove battute, il tema intero, poi il cielo si apre (si bemolle, do) e l'ultimo re in cima"""
    P = Pezzo(BPM, 9, False, 3.6); X = stoffe(); K = []
    for q in np.arange(0, 16, .5): P.metti('rullata', X['RS'] if int(q * 2) % 2 else X['RH'], P.a(1) + int(q * P.s16), .06 + .5 * (q / 16) ** 1.6, .1); P.metti('toni', X['T']['b'], P.a(1) + int(q * P.s16), .10 + .5 * (q / 16) ** 1.6, .2 if int(q * 2) % 2 else -.2)
    P.metti('mare', salita(2., 300, 9000, 21, 2.2) * .6, P.a(1)); P.metti('tappeto', tappeto(A['A9sus'][1], 2., 1500, 1.8, 11, 'sega', .5, .4, 90), P.a(1)); P.metti('coro', coro(['A4', 'D5', 'E5'], 1.95, 1, 'a', .7, .3, 91), P.a(1)); P.metti('basso', basso('A1', 1.9, .8, 420, .5, 1, .1, 1.5), P.a(1)); larghi(P, 1, 'A9sus', [(p, 1.) for p in range(8, 16, 2)] + [(15, .8)], .6, 2600)
    for b, n in enumerate(['Gmaj9', 'Aadd9', 'Bm7', 'G6', 'Bb', 'C'], 2):
        sotto(P, b, n, 2000); larghi(P, b, n, TTD, 1., 4600); colpi(P, X, K, b, (0, 4, 8, 12) + ((14,) if b % 2 else ()) if b < 7 else (0, 4, 8), (4, 12) if b < 7 else (4,), 1, True, True); P.metti('coro', coro(A[n][1][-3:], 2, 1, 'a', .15, .5, b), P.a(b), 1 if b < 6 else 1.4)
    L = [(0, 'A4', 2), (2, 'D5', 2), (4, 'E5', 2), (6, 'F#5', 4), (10, 'A5', 3), (13, 'F#5', 3), (16, 'E5', 6), (22, 'F#5', 2), (24, 'A5', 8), (32, 'A4', 2), (34, 'D5', 2), (36, 'E5', 2), (38, 'F#5', 4), (42, 'A5', 3), (45, 'B5', 3), (48, 'B5', 6), (54, 'A5', 2), (56, 'B5', 8), (64, 'A#4', 2), (66, 'D5', 2), (68, 'F5', 2), (70, 'A5', 4), (74, 'D6', 6), (80, 'C6', 2), (82, 'D6', 2), (84, 'E6', 8), (96, 'D6', 24)]; L2 = [q if q[1] != 'A#4' else (q[0], 'A#4', q[2]) for q in L]
    canta(P, 2, L2, 1., True, {**TERZA, 'F5': 'D5', 'C6': 'G5', 'E6': 'C6', 'A5': 'F#5'} if False else {k: v for k, v in TERZA.items() if k not in ('A5', 'F#5')}, 1., True, 8)
    for p, q, v in ((8, 'a', .6), (9, 'a', .5), (10, 'm', .7), (11, 'm', .6), (12, 'b', .8), (13, 'b', .7), (14, 'b', .9), (15, 'b', .8)): P.metti('toni', X['T'][q], P.a(7, p), v, {'a': -.3, 'm': .05, 'b': .35}[q])
    sotto(P, 8, 'Dadd9', 1900, ((0, 0, 6), (6, 0, 2), (8, 0, 20)), False, 4.2, 2.4, 620, 1.8); larghi(P, 8, 'Dadd9', ((0, 24),), 1.1, 4200, True); P.metti('coro', coro(['A4', 'D5', 'F#5', 'A5'], 4., 1, 'a', .08, 2.2, 77), P.a(8), 1.5)
    for p in (0, 6, 8): K.append((P.a(8, p), 1)); P.metti('cassa', X['K'], P.a(8, p)); P.metti('rullante', X['RH'], P.a(8, p), .8 if p in (0, 8) else .5); P.metti('rullante', X['C'][p % 4], P.a(8, p), .6)
    for i, m in enumerate(['D6', 'A5', 'F#5', 'E5', 'D5', 'A5', 'F#5', 'E5', 'A4']): P.metti('risposta', vetro(nota(m) + (12 if i < 5 else 0), .5, .8 - .06 * i, 2., i, 3.), P.a(8, 8 + i * 3), 1, .5 if i % 2 else -.5)
    piatti(P, X, ((2, 1.1), (4, .5), (6, .9), (8, 1.2))); P.metti('crash', X['CR'], P.a(8, 8), .8, .2); P.metti('mare', onda(4.5, .1, 250, 4800, 18), P.a(8)); return banco(P, K, LIVELLI(P, (P.a(2), P.a(6))), 5., 1., 9)


def piatti(P, X, B):
    for b, v in B: P.metti('crash', X['CR'], P.a(b), v, -.2); P.metti('crash', X['SP'], P.a(b), v * .8, .3); P.metti('tonfo', tonfo(1.6, 38), P.a(b), .7 * v)
def LIVELLI(P, c): return {'cassa': (-19.5, *c), 'rullante': (-22.5, *c), 'piatti': (-29, *c), 'uova': (-34, *c), 'toni': (-26, 0, None), 'rullata': (-27, 0, None), 'crash': (-29, *c), 'tonfo': (-31, *c), 'basso': (-21, *c), 'tema': (-20, *c), 'tema2': (-26.5, *c), 'vetro': (-27, *c), 'voce': (-25.5, *c), 'risposta': (-27, P.a(5), None), 'accordi': (-23.5, *c), 'spruzzi': (-26.5, *c), 'tappeto': (-26, *c), 'aria': (-33, *c), 'coro': (-27.5, 0, None), 'mare': (-33, 0, None)}


def banco(P, casse, LIV, giu=5., bagno=1., fine=None):
    """lo stesso banco per tutti: tagli in basso, volumi misurati, due sale e due echi, la cassa che fa respirare il resto"""
    B = P.bus; duck = P.pompa(casse, giu, .17) if casse else np.ones(P.N); lieve = P.pompa(casse, giu * .55, .15) if casse else duck
    for k, lo, hi in (('tappeto', 180, None), ('aria', 700, None), ('coro', 320, None), ('spruzzi', 300, None), ('corda', 150, None), ('rodi', 130, None), ('tema', 280, None), ('tema2', 280, None), ('risposta', 500, None), ('voce', 350, None), ('vetro', 350, None), ('accordi', 250, None), ('mare', 160, None), ('piatti', 420, None), ('uova', 2500, None), ('rullante', 130, None), ('rullata', 130, None), ('crash', 500, None), ('lancetta', 500, None), ('basso', 30, 5200)):
        if k in B: B[k] = P.passa(B[k], lo, hi)
    if 'tappeto' in B: B['tappeto'] = P.ondeggia(B['tappeto'], .0030, .010, mix=.5)
    for k, (L, a, b) in LIV.items():
        if k in B: B[k] = a_lufs(B[k], L, a, b)
    Z = np.zeros((P.N, 2)); g = lambda k: B.get(k, Z); lunga = sala(2.9 * bagno, .030, .40, .85, 220, 9500, 11); media = sala(1.5, .018, .5, .8, 260, 11000, 12); stanza = sala(.42, .004, .7, .7, 200, 13000, 13, 18); e38 = eco(P.s16 * 3 / SR, .44, 8, 380, 3800); e14 = eco(P.q / SR, .38, 6, 450, 3000)
    ritmo = g('cassa') + g('rullante') + g('piatti') + g('uova') + g('toni') + g('rullata') + g('crash') + g('lancetta'); ritmo = ritmo + P.manda(g('rullante') + .35 * g('toni') + .15 * g('piatti') + .5 * g('rullata') + .6 * g('lancetta'), stanza) * .42 + P.manda(g('rullante') + g('toni') + .4 * g('crash') + .8 * g('lancetta'), media) * .14
    if casse: ritmo = P.in_giro(lambda y: compressore(y, -20, 3.2, .012, .11, 6, 1.5, .45), ritmo)
    armonia = g('tappeto') + g('aria') + g('coro') + g('accordi') + g('spruzzi') + g('corda') + g('rodi'); canto = g('tema') + g('vetro') + g('tema2') + g('voce') + g('risposta'); spazio = P.manda(g('tappeto') * .5 + g('aria') * .9 + g('coro') * .8 + g('accordi') * .45 + g('spruzzi') * .5 + g('corda') * .5 + g('rodi') * .4 + canto * .55, lunga) * .62; echi = P.manda(g('spruzzi') * .55 + g('tema') * .5 + g('risposta') * .8 + g('corda') * .35, e38, True) * .5 + P.manda(g('voce') * .7 + g('vetro') * .3, e14, True) * .42; echi = echi + P.manda(echi, media) * .35
    return P, ritmo + g('basso') * duck[:, None] + (armonia + spazio + echi * .9) * (.25 + .75 * duck[:, None]) + canto * (.55 + .45 * lieve[:, None]) + g('mare') + g('tonfo')


if __name__ == '__main__':
    import sys, soundfile as sf
    for n in sys.argv[1:] or ['via', 'molo', 'vinta', 'piazzata', 'ultima', 'campione']:
        R = globals()[n](); P, x = R[0], R[1]; print(n); V = {'molo': -21, 'ultima': -18, 'piazzata': -16}.get(n, -15.5)
        if n == 'via': x = maestro(P, x, -17.5, -1.5, .6, da=P.a(12), a=P.a(20)); x = x[R[2]:R[3]]; x[-sec(.25):] = 0; x *= db(np.interp(np.arange(len(x)) / SR, [0, 8, 10, 20, 25, 29], [-6.5, -6.5, -4.5, -2., -.7, 0]))[:, None] # cresce fino allo sparo
        else: x = maestro(P, x, V, -1.5, .75 if n in ('molo', 'ultima') else .55)
        sf.write(f'/tmp/b4musica/{n}.wav', x, SR, subtype='FLOAT'); print('  secondi', round(len(x) / SR, 3))
