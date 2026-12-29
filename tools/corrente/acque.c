// Le equazioni delle acque basse (velocita' media sulla verticale) su una griglia sfalsata, per la marea della baia di San Francisco. Lo chiama marea.py. gcc -O3 -march=native -o acque acque.c -lm
// u sulle facce a destra di ogni casella, v su quelle in alto, quota al centro. Gravita' e continuita' avanti e indietro, avversione del terzo ordine controvento con Adams-Bashforth, attrito sul fondo implicito (Manning), viscosita' laterale di Smagorinsky, Coriolis
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define G 9.81
static int NX, NY; static float *h, *tipo, *e, *u, *v, *au, *av, *au0, *av0, *H, *nu;
#define I(i,j) ((j)*NX+(i))
static float *mem(void) { return calloc((size_t)NX * NY, sizeof(float)); }
static inline float su3(float q, float a2, float a1, float a0, float b1, float b2) { return q > 0 ? (2 * b1 + 3 * a0 - 6 * a1 + a2) / 6 : (-b2 + 6 * b1 - 3 * a0 - 2 * a1) / 6; }
static inline float lim(float q) { return q > 4 ? 4 : q < -4 ? -4 : q; } // otto nodi: davanti a San Francisco non ci sono
int main(int n, char **a) {
  // griglia.bin: nx, ny, d, dt, periodo, Qs, faseS, Qn, faseN, zeta, manning, cs, nu0 poi h (profondita', <=0 terra) e tipo (0 acqua, 1 oceano a quota imposta, 2 bacino sud, 3 bacino nord). tempi: quando salvare, in secondi dal massimo flusso all'ingresso
  FILE *f = fopen(a[1], "rb"); float P[13]; if (!f || fread(P, 4, 13, f) != 13) return 1; NX = P[0]; NY = P[1]; const float d = P[2], dt = P[3], T = P[4], Qs = P[5], fs = P[6], Qn = P[7], fn = P[8], Z = P[9], man = P[10], cs = P[11], nu0 = P[12]; const int N = NX * NY;
  h = mem(); tipo = mem(); e = mem(); u = mem(); v = mem(); au = mem(); av = mem(); au0 = mem(); av0 = mem(); H = mem(); nu = mem(); if (fread(h, 4, N, f) != N || fread(tipo, 4, N, f) != N) return 2; fclose(f);
  double As = 0, An = 0; for (int k = 0; k < N; k++) if (h[k] > 0) { if (tipo[k] == 2) As += d * d; if (tipo[k] == 3) An += d * d; } const float w = 2 * M_PI / T, cor = 8.93e-5; FILE *o = fopen(a[2], "wb"); const int nt = n - 3; double t = -1.25 * T; int k0 = 0; long passo = 0;
  fprintf(stderr, "%d x %d, dt %.2f, bacini %.1f e %.1f km2\n", NX, NY, dt, As / 1e6, An / 1e6);
  while (k0 < nt) {
    const float r = t < -T ? (float)((t + 1.25 * T) / (.25 * T)) : 1, amp = r * r * (3 - 2 * r), qs = amp * Qs * cos(w * (t - fs)), qn = amp * Qn * cos(w * (t - fn)), z = amp * Z * sin(w * (t + 1800)); // la quota segue il flusso di circa un quarto di marea
    for (int j = 2; j < NY - 2; j++) for (int i = 2; i < NX - 2; i++) { const int c = I(i, j); if (h[c] <= 0) continue; float D = h[c] + e[c]; H[c] = D < .4f ? .4f : D;
      const float ux = (u[c] - u[c - 1]) / d, vy = (v[c] - v[c - NX]) / d, uy = (u[c + NX] + u[c - 1 + NX] - u[c - NX] - u[c - 1 - NX]) / (4 * d), vx = (v[c + 1] + v[c + 1 - NX] - v[c - 1] - v[c - 1 - NX]) / (4 * d); nu[c] = nu0 + cs * cs * d * d * sqrtf(ux * ux + vy * vy + .5f * (uy + vx) * (uy + vx)); }
    { float *q = au0; au0 = au; au = q; q = av0; av0 = av; av = q; }
    for (int j = 2; j < NY - 2; j++) for (int i = 2; i < NX - 3; i++) { const int c = I(i, j);
      if (h[c] > 0 && h[c + 1] > 0) { const float q = u[c], p = .25f * (v[c] + v[c + 1] + v[c - NX] + v[c + 1 - NX]), nn = .5f * (nu[c] + nu[c + 1]); au[c] = -(q * su3(q, u[c - 2], u[c - 1], u[c], u[c + 1], u[c + 2]) + p * su3(p, u[c - 2 * NX], u[c - NX], u[c], u[c + NX], u[c + 2 * NX])) / d + cor * p + nn * (u[c + 1] + u[c - 1] + u[c + NX] + u[c - NX] - 4 * u[c]) / (d * d); }
      if (h[c] > 0 && h[c + NX] > 0) { const float p = v[c], q = .25f * (u[c] + u[c - 1] + u[c + NX] + u[c - 1 + NX]), nn = .5f * (nu[c] + nu[c + NX]); av[c] = -(q * su3(q, v[c - 2], v[c - 1], v[c], v[c + 1], v[c + 2]) + p * su3(p, v[c - 2 * NX], v[c - NX], v[c], v[c + NX], v[c + 2 * NX])) / d - cor * q + nn * (v[c + 1] + v[c - 1] + v[c + NX] + v[c - NX] - 4 * v[c]) / (d * d); } }
    for (int j = 2; j < NY - 2; j++) for (int i = 2; i < NX - 3; i++) { const int c = I(i, j);
      if (h[c] > 0 && h[c + 1] > 0) { const float D = .5f * (H[c] + H[c + 1]), p = .25f * (v[c] + v[c + 1] + v[c - NX] + v[c + 1 - NX]), V = sqrtf(u[c] * u[c] + p * p), at = G * man * man / cbrtf(D) * V / D; u[c] = lim((u[c] + dt * (1.5f * au[c] - .5f * au0[c] - G * (e[c + 1] - e[c]) / d)) / (1 + dt * at)); }
      if (h[c] > 0 && h[c + NX] > 0) { const float D = .5f * (H[c] + H[c + NX]), q = .25f * (u[c] + u[c - 1] + u[c + NX] + u[c - 1 + NX]), V = sqrtf(v[c] * v[c] + q * q), at = G * man * man / cbrtf(D) * V / D; v[c] = lim((v[c] + dt * (1.5f * av[c] - .5f * av0[c] - G * (e[c + NX] - e[c]) / d)) / (1 + dt * at)); } }
    for (int j = 2; j < NY - 2; j++) for (int i = 2; i < NX - 2; i++) { const int c = I(i, j); if (h[c] <= 0) continue; if (tipo[c] == 1) { e[c] = z; continue; }
      const float fe = u[c] * .5f * (H[c] + H[c + 1]), fw = u[c - 1] * .5f * (H[c] + H[c - 1]), fno = v[c] * .5f * (H[c] + H[c + NX]), fso = v[c - NX] * .5f * (H[c] + H[c - NX]); e[c] -= dt * ((fe - fw + fno - fso) / d + (tipo[c] == 2 ? qs / As : tipo[c] == 3 ? qn / An : 0)); }
    t += dt; if (++passo % 6000 == 0) { float m = 0; for (int k = 0; k < N; k++) m = fmaxf(m, fabsf(u[k]) + fabsf(v[k])); fprintf(stderr, "t %.2f ore, massima %.2f m/s\n", t / 3600, m); if (!(m < 20)) return 3; }
    if (t >= atof(a[3 + k0])) { for (int k = 0; k < N; k++) { const int i = k % NX, j = k / NX; H[k] = h[k] > 0 && i > 0 ? .5f * (u[k] + u[k - 1]) : 0; } fwrite(H, 4, N, o); for (int k = 0; k < N; k++) H[k] = h[k] > 0 && k >= NX ? .5f * (v[k] + v[k - NX]) : 0; fwrite(H, 4, N, o); fwrite(e, 4, N, o); k0++; }
  }
  fclose(o); return 0;
}
