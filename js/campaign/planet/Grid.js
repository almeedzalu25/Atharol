import { BAL } from '../sim/BalanceConfig.js';

/** Grid sinusoidal: tiap baris lintang punya jumlah sel ~ cos(lintang), total tepat 5.540 sel (~1 juta km² per sel). */
export function buildGrid() {
  const { rows, equatorCells, totalCells } = BAL.world;
  const lat = Array.from({ length: rows }, (_, i) => 90 - ((i + 0.5) * 180) / rows);
  const raw = lat.map((l) => equatorCells * Math.cos((l * Math.PI) / 180));
  const width = raw.map((w) => Math.max(1, Math.round(w)));
  let diff = totalCells - width.reduce((a, b) => a + b, 0);
  while (diff !== 0) {
    const step = Math.sign(diff);
    let best = -1;
    let bs = -Infinity;
    for (let i = 0; i < rows; i++) {
      const s = step * (raw[i] - width[i]);
      if (width[i] + step >= 1 && s > bs) {
        bs = s;
        best = i;
      }
    }
    width[best] += step;
    diff -= step;
  }
  const offset = [];
  let n = 0;
  for (const w of width) {
    offset.push(n);
    n += w;
  }
  const row = new Int16Array(n);
  const col = new Int16Array(n);
  const cellLat = new Float32Array(n);
  const cellLon = new Float32Array(n);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < width[i]; j++) {
      const c = offset[i] + j;
      row[c] = i;
      col[c] = j;
      cellLat[c] = lat[i];
      cellLon[c] = ((j + 0.5) / width[i]) * 360 - 180;
    }
  }
  const neighbors = Array.from({ length: n }, () => new Set());
  const link = (a, b) => {
    if (a === b) return;
    neighbors[a].add(b);
    neighbors[b].add(a);
  };
  for (let i = 0; i < rows; i++) {
    const w = width[i];
    for (let j = 0; j < w; j++) link(offset[i] + j, offset[i] + ((j + 1) % w));
    if (i + 1 >= rows) continue;
    const w2 = width[i + 1];
    for (let j = 0; j < w; j++) {
      // sel baris bawah yang rentang bujurnya bertumpang tindih
      const from = Math.floor((j * w2) / w);
      const to = Math.ceil(((j + 1) * w2) / w) - 1;
      for (let k = from; k <= to; k++) link(offset[i] + j, offset[i + 1] + (k % w2));
    }
  }
  return { rows, width, offset, size: n, row, col, lat: cellLat, lon: cellLon, neighbors: neighbors.map((s) => [...s].sort((a, b) => a - b)) };
}

export const toXYZ = (latDeg, lonDeg) => {
  const la = (latDeg * Math.PI) / 180;
  const lo = (lonDeg * Math.PI) / 180;
  return [Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)];
};

export const distKm = (p, q) => BAL.world.radiusKm * Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
