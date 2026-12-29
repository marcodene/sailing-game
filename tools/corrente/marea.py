"""La marea davanti a San Francisco: costa e fondale semplificati, le equazioni delle acque basse (acque.c), il confronto con le stazioni NOAA e le griglie per il gioco (js/correnti/sanfrancisco.js).
  python3 marea.py fai <cartella>      prepara la griglia, fa correre due maree, salva le velocita' ogni quarto d'ora
  python3 marea.py guarda <cartella>   confronto con le stazioni e figure
  python3 marea.py scrivi <cartella>   sceglie i tre momenti e scrive js/correnti/sanfrancisco.js
Costa: punti noti, a mano, +-50 m. Fondale: quote a memoria della carta, +-30%: *stima*. Quello che rende credibile il risultato e' il confronto con la tavola 2 delle correnti NOAA (rapporti di velocita' e ritardi di ventidue stazioni)."""
import math, os, subprocess, sys, base64
import numpy as np, cv2
from scipy.interpolate import griddata
import scipy.ndimage as ndi
QUI = os.path.dirname(os.path.abspath(__file__)); O, GIRO = (37.8170, -122.4480), 75.
def scala(lat): f = math.radians(lat); return 111132.954 - 559.822 * math.cos(2 * f) + 1.175 * math.cos(4 * f), 111412.84 * math.cos(f) - 93.5 * math.cos(3 * f) + .118 * math.cos(5 * f)
def gioco(p):  # gradi -> metri di gioco, come versoGioco in js/luoghi.js
    p = np.atleast_2d(np.array(p, float)); a, b = scala(O[0]); n = (p[:, 0] - O[0]) * a; e = (p[:, 1] - O[1]) * b; t = math.radians(GIRO); s, c = math.sin(t), math.cos(t); return np.stack([e * c - n * s, e * s + n * c], 1)
# --- costa: poligoni di terra ---
CITTA = [(37.735, -122.507), (37.775, -122.514), (37.780, -122.515), (37.788, -122.506), (37.7885, -122.491), (37.791, -122.485), (37.799, -122.481), (37.8060, -122.4800), (37.8095, -122.4786), (37.8112, -122.4773), (37.8095, -122.4745), (37.8083, -122.4716), (37.8092, -122.4708), (37.8078, -122.4700), (37.8063, -122.4650), (37.8061, -122.4600), (37.8059, -122.4550), (37.8063, -122.4500), (37.8078, -122.4465), (37.8087, -122.4402), (37.8074, -122.4370), (37.8073, -122.4330), (37.8087, -122.4300), (37.8088, -122.4275), (37.8106, -122.4240), (37.8088, -122.4212), (37.8105, -122.4180), (37.8112, -122.4100), (37.8090, -122.4060), (37.8060, -122.4020), (37.7990, -122.3960), (37.7955, -122.3930), (37.7890, -122.3870), (37.7790, -122.3870), (37.7720, -122.3850), (37.7600, -122.3810), (37.735, -122.380)]
MARIN = [(37.880, -122.590), (37.860, -122.572), (37.830, -122.541), (37.8156, -122.5296), (37.821, -122.527), (37.8235, -122.512), (37.8200, -122.4995), (37.8265, -122.4900), (37.8256, -122.4787), (37.8315, -122.4783), (37.8330, -122.4757), (37.8322, -122.4735), (37.8364, -122.4712), (37.8430, -122.4750), (37.8500, -122.4780), (37.8600, -122.4850), (37.8750, -122.5000), (37.890, -122.500), (37.890, -122.475), (37.875, -122.470), (37.862, -122.464), (37.8720, -122.4560), (37.8770, -122.4480), (37.8830, -122.4360), (37.896, -122.440), (37.910, -122.470), (37.930, -122.480), (37.960, -122.490), (37.960, -122.600)]
ANGELO = [(37.8616, -122.4480), (37.8700, -122.4380), (37.8715, -122.4290), (37.8610, -122.4180), (37.8532, -122.4193), (37.8535, -122.4310), (37.8562, -122.4417)]
def rombo(lat, lon, lungo, largo, rotta, n=14):  # un'isola come un ovale
    a, b = scala(lat); t = math.radians(rotta); r = []
    for k in range(n): q = 2 * math.pi * k / n; l, w = lungo / 2 * math.cos(q), largo / 2 * math.sin(q); r.append((lat + (l * math.cos(t) - w * math.sin(t)) / a, lon + (l * math.sin(t) + w * math.cos(t)) / b))
    return r
ALCATRAZ = rombo(37.8267, -122.4230, 510, 190, 315)
TESORO = [(37.8330, -122.3790), (37.8325, -122.3690), (37.8180, -122.3620), (37.8155, -122.3625), (37.8120, -122.3590), (37.8070, -122.3620), (37.8070, -122.3690), (37.8110, -122.3725), (37.8160, -122.3735)]
EST = [(37.770, -122.300), (37.790, -122.330), (37.805, -122.336), (37.822, -122.325), (37.838, -122.300), (37.865, -122.315), (37.885, -122.320), (37.898, -122.325), (37.908, -122.360), (37.908, -122.390), (37.925, -122.396), (37.950, -122.410), (37.960, -122.390), (37.960, -122.250), (37.770, -122.250)]
TERRE = [CITTA, MARIN, ANGELO, ALCATRAZ, TESORO, EST]
SCOGLI = {1, 2, 3}  # coste ripide: a riva c'e' gia' fondo
# --- fondale: lat, lon, metri ---
F = """37.815 122.500 90;37.811 122.502 60;37.817 122.490 100;37.812 122.488 50;37.8195 122.4783 105;37.816 122.478 75;37.8135 122.4775 28;37.823 122.4787 85;37.8245 122.4785 45;37.810 122.530 40;37.805 122.520 35;37.795 122.518 20;37.800 122.500 40;37.795 122.492 12;37.803 122.487 20;37.790 122.550 20;37.800 122.560 18;37.770 122.550 15;37.820 122.565 17;37.780 122.600 16;37.840 122.590 16;37.750 122.560 13;37.810 122.590 17
37.821 122.472 95;37.818 122.472 70;37.814 122.472 35;37.811 122.472 14;37.8245 122.468 85;37.826 122.472 55;37.829 122.470 40;37.829 122.460 70;37.825 122.460 60;37.820 122.460 45;37.815 122.460 26;37.811 122.460 13;37.8085 122.460 6;37.833 122.465 55;37.837 122.460 50;37.835 122.452 52;37.830 122.450 42;37.825 122.450 32;37.820 122.450 26;37.817 122.448 21;37.813 122.448 16;37.810 122.448 9;37.8085 122.448 4;37.8183 122.4417 13;37.839 122.440 45;37.834 122.442 25;37.829 122.440 20;37.829 122.433 12;37.825 122.435 20;37.820 122.435 26;37.816 122.435 25;37.812 122.435 15;37.8095 122.435 7
37.843 122.430 45;37.838 122.425 35;37.833 122.425 25;37.830 122.423 18;37.823 122.425 24;37.820 122.423 32;37.817 122.423 28;37.814 122.423 18;37.8115 122.423 9;37.847 122.418 40;37.840 122.410 22;37.830 122.410 17;37.822 122.410 22;37.818 122.410 24;37.815 122.410 21;37.8125 122.410 13;37.8183 122.4036 12;37.822 122.400 18;37.814 122.400 22;37.809 122.397 20;37.830 122.395 14;37.840 122.395 12;37.850 122.405 20;37.860 122.408 17;37.870 122.415 18;37.880 122.420 25;37.890 122.425 25;37.900 122.430 20;37.910 122.430 16;37.920 122.430 15;37.950 122.430 14
37.805 122.390 22;37.800 122.385 25;37.795 122.380 25;37.790 122.378 22;37.785 122.370 18;37.780 122.360 14;37.785 122.350 8;37.800 122.360 12;37.805 122.350 11;37.770 122.360 14;37.830 122.350 4;37.840 122.330 2.5;37.850 122.350 3;37.850 122.380 5;37.860 122.370 3.5;37.870 122.360 3;37.880 122.370 3;37.885 122.395 4;37.875 122.395 6;37.840 122.375 5;37.900 122.395 6;37.900 122.370 3
37.868 122.447 35;37.872 122.443 45;37.876 122.433 40;37.865 122.454 28;37.858 122.455 35;37.850 122.460 35;37.845 122.465 25;37.850 122.450 40;37.844 122.450 50;37.857 122.472 8;37.860 122.477 5;37.865 122.480 4;37.875 122.485 2;37.885 122.490 1.5;37.900 122.450 4;37.910 122.450 3"""
def quote():
    q = [tuple(map(float, r.split())) for r in F.replace('\n', ';').split(';')]; P = gioco([(a, -b) for a, b, _ in q]); z = [c for *_, c in q]; L = [*map(tuple, P)]
    for k, T in enumerate(TERRE):  # la riva
        p = gioco(T); 
        for i in range(len(p)):
            a, b = p[i], p[(i + 1) % len(p)]; m = max(1, int(np.hypot(*(b - a)) // 150)); L += [tuple(a + (b - a) * j / m) for j in range(m)]; z += [7. if k in SCOGLI else 1.] * m
    return np.array(L), np.array(z)
X0, X1, Y0, Y1, PASSO = -13000, 7200, -9400, 9600, float(os.environ.get('PASSO', 50))
def maglia():
    nx, ny = int((X1 - X0) / PASSO), int((Y1 - Y0) / PASSO); x = X0 + (np.arange(nx) + .5) * PASSO; y = Y0 + (np.arange(ny) + .5) * PASSO; S = 4; im = np.zeros((ny * S, nx * S), np.uint8)
    for T in TERRE: p = gioco(T); cv2.fillPoly(im, [np.round(np.stack([(p[:, 0] - X0) / PASSO * S - .5, (p[:, 1] - Y0) / PASSO * S - .5], 1) * 16).astype(np.int32)], 1, shift=4)
    terra = cv2.resize(im.astype(np.float32), (nx, ny), interpolation=cv2.INTER_AREA) > .5; XX, YY = np.meshgrid(x, y); P, z = quote(); h = griddata(P, z, (XX, YY), 'linear'); h2 = griddata(P, z, (XX, YY), 'nearest'); h = np.where(np.isnan(h), h2, h); h = ndi.gaussian_filter(h, 1.); h = np.clip(h, 2.5, 110)  # sotto i due metri e mezzo la bassa marea scoprirebbe le caselle, e il conto non lo prevede
    a, b = scala(O[0]); t = math.radians(GIRO); e = XX * math.cos(t) + YY * math.sin(t); n = YY * math.cos(t) - XX * math.sin(t); lat, lon = O[0] + n / a, O[1] + e / b
    tipo = np.zeros_like(h); h[terra] = 0; ov = (lon < -122.565) | (lat < 37.79) & (lon < -122.53); tipo[ov] = 1; tipo[(lat < 37.782) & (lon > -122.40)] = 2; tipo[(lat > 37.922) & (lon > -122.50)] = 3
    acqua = h > 0; et, k = ndi.label(acqua); qui = et[int((150 - Y0) / PASSO), int((0 - X0) / PASSO)]; h[(et != qui)] = 0; return x, y, h, tipo, lat, lon
STAZIONI = None
def stazioni():  # nome, x, y, (inizio flusso, massimo flusso, inizio riflusso, massimo riflusso) minuti, rapporto flusso, riflusso
    g = lambda d, m: d + m / 60
    S = """Fort Point 0.3 nmi W|48.55 28.97|-128 -47 12 2|.5 .2;Entrata (riferimento)|48.63 30.13|0 0 0 0|1 1;Ponte 0.5 mi E|49.20 28.37|-20 -1 -28 -36|.9 .7;Ponte 0.8 mi E|49.3 27.77|-2 3 -5 12|.9 .7;Fort Point 0.5 nmi E|48.7 27.98|-87 -177 -62 -99|.2 .4;St. Francis YC molo|48.5 26.5|-10 x -110 x|x x;Aquatic Park 0.2 mi W|48.6 25.7|-35 x -125 x|x x;Alcatraz 0.2 mi W|50.0 26.0|-30 -25 -8 12|.8 .6;Alcatraz SW|48.87 25.92|-50 -48 -75 -54|.5 .5;Alcatraz S|49.0 25.0|-29 -15 -25 -29|.5 .6;Blossom Rock|49.10 24.03|-57 -81 -73 -25|.4 .6;Yellow Bluff 0.8 NE|50.73 27.43|-42 -46 -59 -50|.6 .5;Yellow Bluff 0.8 E|50.1 27.3|-20 4 -10 13|1 .7;Harding Rock 0.3 S|49.9 26.6|-13 14 10 13|.8 .8;Alcatraz 0.5 N|50.1 25.2|29 27 -41 2|.6 .7;Pt Blunt 0.25 S|50.8 25.0|-32 -1 -8 37|.6 .7;Treasure I. 0.8 W|49.3 23.5|-45 -49 -71 -32|.4 .7;Yerba Buena W|48.6 23.0|-32 -52 -66 -21|.5 .7;Baker Beach 0.3 NW|47.87 29.31|-304 -261 -169 -190|.4 .3;Pt Diablo 0.2 SE|49.0 30.0|-7 -59 -97 -10|.6 .9;Raccoon|52.3 26.52|-33 -51 -50 -41|.6 .5;Richardson Bay|51.4 28.2|-225 -262 -239 -176|.3 .2"""
    R = []
    for r in S.split(';'):
        n, p, t, k = r.split('|'); a, b = map(float, p.split()); num = lambda s: [None if q == 'x' else float(q) for q in s.split()]; xy = gioco([(g(37, a), -g(122, b))])[0]; R.append((n, *xy, num(t), *num(k)))
    return R
T = 44712.  # M2, secondi
def fai(D, qs=6.3e4, fs=-50., qn=7.2e4, fn=12., z=.62, man=.025, cs=.12, nu=1.5, dt=None):
    dt = dt or PASSO * .013
    os.makedirs(D, exist_ok=True); x, y, h, tipo, lat, lon = maglia(); np.savez(f'{D}/maglia.npz', x=x, y=y, h=h, tipo=tipo); a = np.concatenate([np.array([len(x), len(y), PASSO, dt, T, qs, fs * 60, qn, fn * 60, z, man, cs, nu], np.float32), h.astype(np.float32).ravel(), tipo.astype(np.float32).ravel()]); a.tofile(f'{D}/griglia.bin')
    subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-o', f'{D}/acque', f'{QUI}/acque.c', '-lm']); tt = np.arange(-T / 2, T / 2 + 1, 900.); np.save(f'{D}/tempi.npy', tt); subprocess.check_call([f'{D}/acque', f'{D}/griglia.bin', f'{D}/uscita.bin', *map(str, tt)])
def leggi(D):
    m = np.load(f'{D}/maglia.npz'); x, y, h = m['x'], m['y'], m['h']; tt = np.load(f'{D}/tempi.npy'); a = np.fromfile(f'{D}/uscita.bin', np.float32).reshape(len(tt), 3, len(y), len(x)); return x, y, h, tt, a[:, 0], a[:, 1], a[:, 2]
def punto(A, x, y, X, Y):  # interpolazione in linea retta fra le caselle
    i, j = (X - x[0]) / PASSO, (Y - y[0]) / PASSO; return ndi.map_coordinates(A, [[j], [i]], order=1)[0]
def onda(tt, U, V):  # asse principale, ampiezze e ritardi della marea in un punto, dall'armonica M2 piu' media e M4
    w = 2 * math.pi / T; B = np.stack([np.ones_like(tt), np.cos(w * tt), np.sin(w * tt), np.cos(2 * w * tt), np.sin(2 * w * tt)], 1); cu, cv = np.linalg.lstsq(B, U, rcond=None)[0], np.linalg.lstsq(B, V, rcond=None)[0]; t = np.arange(-T / 2, T / 2, 60.); B2 = np.stack([np.ones_like(t), np.cos(w * t), np.sin(w * t), np.cos(2 * w * t), np.sin(2 * w * t)], 1); u, v = B2 @ cu, B2 @ cv
    C = np.cov(u, v); e, W = np.linalg.eigh(C); ax = W[:, 1]; s = u * ax[0] + v * ax[1]; return t, s, ax
def confronta(D):
    x, y, h, tt, U, V, E = leggi(D); rif = None; L = []
    for n, X, Y, rit, kf, ke in stazioni():
        u = np.array([punto(U[k], x, y, X, Y) for k in range(len(tt))]); v = np.array([punto(V[k], x, y, X, Y) for k in range(len(tt))]); t, s, ax = onda(tt, u, v); i0 = np.argmin(abs(t)); s = s * (1 if s[abs(t) < 5400].mean() > 0 else -1) if abs(s[abs(t) < 5400].mean()) > .02 else s; f, r = s.max(), -s.min(); tf, tr = t[s.argmax()] / 60, t[s.argmin()] / 60; zeri = [(t[k] / 60, s[k + 1] > s[k]) for k in range(len(t) - 1) if s[k] * s[k + 1] <= 0]
        if n.startswith('Entrata'): rif = (f, r, tf, tr, zeri)
        L.append([n, X, Y, rit, kf, ke, f, r, tf, tr, zeri])
    F0, R0, tf0, tr0, z0 = rif; per = T / 60; giro = lambda q: (q + per / 2) % per - per / 2; print(f'riferimento: flusso {F0 / .514:.2f} nodi, riflusso {R0 / .514:.2f} nodi, massimi a {tf0:.0f} e {tr0:.0f} minuti'); print(f"{'stazione':24s} flusso NOAA/qui   riflusso NOAA/qui   ritardo massimi NOAA/qui        inizio flusso, riflusso NOAA/qui")
    e = []; fo = lambda q: '  - ' if q is None else f'{q:4.0f}'
    for n, X, Y, rit, kf, ke, f, r, tf, tr, z in L:
        su = [giro(a - [q for q, s in z0 if s][0]) for a, s in z if s] if any(s for _, s in z0) else [None]; giu = [giro(a - [q for q, s in z0 if not s][0]) for a, s in z if not s]; print(f"{n:24s} {'  - ' if kf is None else f'{kf:4.1f}'} {f / F0:4.2f}          {'  - ' if ke is None else f'{ke:4.1f}'} {r / R0:4.2f}         {fo(rit[1])} {giro(tf - tf0):5.0f}   {fo(rit[3])} {giro(tr - tr0):5.0f}         {fo(rit[0])} {fo(su[0] if su else None)}   {fo(rit[2])} {fo(giu[0] if giu else None)}")
        if kf: e += [f / F0 - kf, r / R0 - ke]
    print('scarto medio dei rapporti', np.round(np.sqrt(np.mean(np.square(e))), 3)); return F0, R0
# --- le griglie per il gioco ---
# due momenti della stessa marea, minuti dopo il massimo flusso all'entrata: la partita comincia nel primo e in tre quarti d'ora arriva al secondo. poi quanto conta, e di quanti metri l'orlo della corrente e' portato verso la citta'
# col flusso il modello fa il ritorno dietro Fort Point largo piu' di un chilometro; chi ci regata lo trova stretto lungo la spiaggia di Crissy Field: percio' lo spostamento (stima)
MOMENTI = dict(calante=(302, 347, 1.12, 0), stanca=(182, 212, .6, 0), crescente=(-58, -28, 1.2, 500))
PASSOG, XG, YG, TETTO = 75., (-2125., 1625.), (-3000., 2175.), 3.3 * .514444
liscia = lambda a, b, q: (lambda t: t * t * (3 - 2 * t))(np.clip((q - a) / (b - a), 0, 1))
def scrivi(D, dove=f'{QUI}/../../js/correnti/sanfrancisco.js'):
    x, y, h, tt, U, V, E = leggi(D); nx, ny = int(round((XG[1] - XG[0]) / PASSOG)) + 1, int(round((YG[1] - YG[0]) / PASSOG)) + 1; X, Y = np.meshgrid(XG[0] + PASSOG * np.arange(nx), YG[0] + PASSOG * np.arange(ny)); R = []
    for m, (a, b, k, su) in MOMENTI.items():
        F = []
        for q in (a, b):
            i = int(np.argmin(abs(tt - q * 60))); s = su * liscia(-2400, -1000, Y) * liscia(1700, 600, Y) * liscia(1000, 700, X) * liscia(-1700, -500, X); u, v = [ndi.map_coordinates(ndi.gaussian_filter(A[i], 45 / PASSO), [(Y - y[0]) / PASSO, (X - s - x[0]) / PASSO], order=1, mode='nearest') * k for A in (U, V)]; w = np.hypot(u, v); g = (1 + (w / TETTO) ** 6) ** (-1 / 6); F += [ndi.spline_filter(u * g, 3, mode='mirror'), ndi.spline_filter(v * g, 3, mode='mirror')]
        F = np.stack(F, -1); z = abs(F).max() / 127; B = np.round(F / z).astype(np.int8); R.append(f"  {m}: {{ scala: {z:.6g}, dati: '{base64.b64encode(B.tobytes()).decode()}' }},"); print(m, 'massima', round(float(abs(F).max() / .514444), 2), 'nodi', B.size, 'byte')
    open(dove, 'w').write(f'''// La corrente davanti a San Francisco: conti fatti una volta con le equazioni delle acque basse (tools/corrente/marea.py e acque.c), non a mano. SCRITTO DAL PROGRAMMA: per cambiarlo, python3 tools/corrente/marea.py scrivi <cartella>
// Nodi ogni {PASSOG:.0f} metri, una riga per y, quattro numeri per nodo: verso est e verso nord all'inizio della partita, poi gli stessi tre quarti d'ora dopo; un byte l'uno, da moltiplicare per scala (m/s). Sono i pesi di una B-spline cubica, non i valori nei nodi
export default {{ x0: {XG[0]:g}, y0: {YG[0]:g}, d: {PASSOG:g}, nx: {nx}, ny: {ny},
''' + '\n'.join(R) + '\n};\n')
if __name__ == '__main__':
    che, D = sys.argv[1], sys.argv[2]
    if che == 'fai': fai(D, **{k: float(v) for k, v in (q.split('=') for q in sys.argv[3:])})
    if che == 'guarda': confronta(D)
    if che == 'scrivi': scrivi(D)
