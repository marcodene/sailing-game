// Le correnti dei luoghi: una griglia per marea. I numeri stanno in un file per luogo, scritti dal programma in tools/corrente
import sanfrancisco from './sanfrancisco.js';
const LUOGHI = { sanfrancisco };
export function campoDi(id, marea) { const { x0, y0, d, nx, ny, [marea]: M } = LUOGHI[id], s = atob(M.dati), w = new Float32Array(s.length), b = i => { const c = s.charCodeAt(i); return (c > 127 ? c - 256 : c) * M.scala; }; for (let i = 0; i < s.length; i += 4) { w[i] = b(i); w[i + 1] = b(i + 1); w[i + 2] = b(i + 2) - w[i]; w[i + 3] = b(i + 3) - w[i + 1]; } return { x0, y0, d, nx, ny, w }; }
