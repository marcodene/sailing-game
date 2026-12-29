// Le correnti dei luoghi, una griglia per marea. PROVVISORIA: un profilo a mano per San Francisco, finche' non c'e' quella calcolata
const kn = .514444, liscia = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PROVA = {};
export function campoDi(id, marea) {
  const G = PROVA[marea] ||= (() => { const x0 = -2200, y0 = -3000, d = 100, nx = 40, ny = 54, u = new Float64Array(nx * ny), v = new Float64Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * d, y = y0 + j * d, riva = 1050, m = riva - x, largo = liscia(60, 700, m), sotto = 1 - liscia(20, 260, m), n = j * nx + i, s = marea === 'calante' ? -2.8 * largo + .2 * sotto : marea === 'crescente' ? 2.8 * largo - .5 * sotto : -.2 * largo + .9 * sotto; v[n] = s * kn; u[n] = 0; } return { x0, y0, d, nx, ny, u, v }; })();
  return { G, forza: () => 1 };
}
