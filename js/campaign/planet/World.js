// Dunia planet: fungsi murni dari seed induk. Tidak ada yang disimpan; dibangkitkan ulang tiap kali dibuka.
import { BAL } from '../sim/BalanceConfig.js';
import { buildGrid, toXYZ, distKm } from './Grid.js';
import { ARCHETYPE_WORDS, createNamer } from './Names.js';
import { hashAll, rngFor } from './Rng.js';

function noise3(seed) {
  const lattice = (x, y, z) => {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) + seed) | 0;
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const s = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  return (x, y, z) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const u = s(x - xi);
    const v = s(y - yi);
    const w = s(z - zi);
    const at = (dy, dz) => lerp(lattice(xi, yi + dy, zi + dz), lattice(xi + 1, yi + dy, zi + dz), u);
    return lerp(lerp(at(0, 0), at(1, 0), v), lerp(at(0, 1), at(1, 1), v), w);
  };
}

const fbm = (n, p, freq, oct) => {
  let v = 0;
  let amp = 1;
  let sum = 0;
  for (let o = 0; o < oct; o++) {
    v += amp * n(p[0] * freq + 11.3 * o, p[1] * freq + 5.7 * o, p[2] * freq + 2.9 * o);
    sum += amp;
    amp *= 0.55;
    freq *= 2.05;
  }
  return v / sum;
};

const cache = new Map();

export function getWorld(seed = BAL.masterSeed) {
  if (!cache.has(seed)) cache.set(seed, buildWorld(seed));
  return cache.get(seed);
}

export function buildWorld(seed = BAL.masterSeed) {
  const grid = buildGrid();
  const n = grid.size;
  const xyz = Array.from({ length: n }, (_, c) => toXYZ(grid.lat[c], grid.lon[c]));

  // ---- Daratan: urutkan nilai noise, ambil tepat 41% teratas ----
  const nl = noise3(hashAll(seed, 'land'));
  const na = noise3(hashAll(seed, 'isles'));
  const value = xyz.map((p) => 0.72 * fbm(nl, p, 2.1, 5) + 0.28 * fbm(na, p, 9, 3));
  const order = [...value.keys()].sort((a, b) => value[b] - value[a] || a - b);
  const landCount = Math.round(n * BAL.world.landRatio);
  const isLand = new Uint8Array(n);
  for (let i = 0; i < landCount; i++) isLand[order[i]] = 1;

  const cellToSector = new Int32Array(n).fill(-1);
  const sectorCell = [];
  for (let c = 0; c < n; c++) if (isLand[c]) {
    cellToSector[c] = sectorCell.length;
    sectorCell.push(c);
  }
  const count = sectorCell.length;
  const sxyz = sectorCell.map((c) => xyz[c]);

  // ---- Ketetanggaan darat + jembatan laut ----
  const adj = sectorCell.map((c) => new Set(grid.neighbors[c].filter((k) => isLand[k]).map((k) => cellToSector[k])));
  const coastal = sectorCell.map((c) => grid.neighbors[c].some((k) => !isLand[k]));

  const components = () => {
    const comp = new Int32Array(count).fill(-1);
    const sizes = [];
    for (let s = 0; s < count; s++) {
      if (comp[s] >= 0) continue;
      const id = sizes.length;
      const q = [s];
      comp[s] = id;
      for (let h = 0; h < q.length; h++) for (const t of adj[q[h]]) if (comp[t] < 0) {
        comp[t] = id;
        q.push(t);
      }
      sizes.push(q.length);
    }
    return { comp, sizes };
  };
  const land = components(); // komponen murni daratan (sebelum jembatan laut)
  const bridges = [];
  const bridge = (a, b) => {
    if (a === b || adj[a].has(b)) return;
    adj[a].add(b);
    adj[b].add(a);
    bridges.push([a, b]);
  };
  const degree = adj.map((s) => s.size);
  for (let s = 0; s < count; s++) {
    if (degree[s] >= 3 && land.sizes[land.comp[s]] > 6) continue;
    const near = [];
    for (let t = 0; t < count; t++) {
      if (t === s || land.comp[t] === land.comp[s]) continue;
      const d = distKm(sxyz[s], sxyz[t]);
      if (d <= BAL.world.seaRangeKm) near.push([d, t]);
    }
    near.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, t] of near.slice(0, 2)) bridge(s, t);
  }
  // pastikan seluruh graf tersambung
  for (;;) {
    const { comp, sizes } = components();
    if (sizes.length === 1) break;
    const main = sizes.indexOf(Math.max(...sizes));
    const other = comp.findIndex((c) => c !== main);
    const oc = comp[other];
    let best = null;
    for (let a = 0; a < count; a++) {
      if (comp[a] !== oc) continue;
      for (let b = 0; b < count; b++) {
        if (comp[b] !== main) continue;
        const d = distKm(sxyz[a], sxyz[b]);
        if (!best || d < best[0]) best = [d, a, b];
      }
    }
    bridge(best[1], best[2]);
  }
  const neighbors = adj.map((s) => [...s].sort((a, b) => a - b));

  // ---- Kantong Maxetar: 23% sektor dalam beberapa kluster ----
  const maxetarCount = Math.round(count * BAL.world.maxetarShare);
  const weights = BAL.world.pocketWeights;
  const wsum = weights.reduce((a, b) => a + b, 0);
  const prand = rngFor(seed, 'pockets');
  const coastList = [...Array(count).keys()].filter((s) => coastal[s] && land.sizes[land.comp[s]] > 40);
  const seeds = [prand.pick(coastList)];
  while (seeds.length < weights.length) {
    let best = null;
    for (const s of coastList) {
      const d = Math.min(...seeds.map((q) => distKm(sxyz[s], sxyz[q])));
      if (!best || d > best[0]) best = [d, s];
    }
    seeds.push(best[1]);
  }
  const pocketOf = new Int8Array(count).fill(-1);
  const frontier = seeds.map((s) => [s]);
  const size = seeds.map(() => 0);
  const target = weights.map((w) => (w / wsum) * maxetarCount);
  let total = 0;
  while (total < maxetarCount) {
    // kantong yang paling jauh dari targetnya tumbuh lebih dulu
    let p = -1;
    for (let i = 0; i < seeds.length; i++) if (frontier[i].length && (p < 0 || size[i] / target[i] < size[p] / target[p])) p = i;
    if (p < 0) break;
    const f = frontier[p];
    const idx = prand.int(0, Math.min(3, f.length - 1)); // mendekati BFS dengan tepi tak rata
    const [s] = f.splice(idx, 1);
    if (pocketOf[s] >= 0) continue;
    pocketOf[s] = p;
    size[p]++;
    total++;
    for (const t of neighbors[s]) if (pocketOf[t] < 0) f.push(t);
  }
  for (let s = 0; s < count && total < maxetarCount; s++) {
    if (pocketOf[s] >= 0) continue;
    const t = neighbors[s].find((k) => pocketOf[k] >= 0);
    if (t !== undefined) {
      pocketOf[s] = pocketOf[t];
      total++;
    }
  }

  // ---- Komando pusat Delerath: sektor terjauh (hop) dari semua kantong ----
  const hopFrom = (sources) => {
    const d = new Int32Array(count).fill(-1);
    const q = [...sources];
    for (const s of q) d[s] = 0;
    for (let h = 0; h < q.length; h++) for (const t of neighbors[q[h]]) if (d[t] < 0) {
      d[t] = d[q[h]] + 1;
      q.push(t);
    }
    return d;
  };
  const fromMax = hopFrom([...Array(count).keys()].filter((s) => pocketOf[s] >= 0));
  let hq = 0;
  for (let s = 0; s < count; s++) if (land.sizes[land.comp[s]] > 40 && fromMax[s] > fromMax[hq]) hq = s;
  const hqHops = hopFrom([hq]);

  // ---- Atribut tiap sektor ----
  const ne = noise3(hashAll(seed, 'elev'));
  const nm = noise3(hashAll(seed, 'moist'));
  const nb = noise3(hashAll(seed, 'athol'));
  const namer = createNamer();
  const nameRng = rngFor(seed, 'names');
  const pockets = seeds.map((s, i) => ({ id: i, name: `Kantong ${namer(nameRng)}`, hub: -1, size: 0 }));
  for (let s = 0; s < count; s++) if (pocketOf[s] >= 0) pockets[pocketOf[s]].size++;
  for (const p of pockets) {
    const own = [...Array(count).keys()].filter((s) => pocketOf[s] === p.id);
    const coast = own.filter((s) => coastal[s]);
    p.hub = rngFor(seed, 'hub', p.id).pick(coast.length ? coast : own);
  }
  const hubSet = new Set(pockets.map((p) => p.hub));

  const regionNames = new Map();
  const regionName = (s) => {
    const c = grid.lat[sectorCell[s]];
    const big = land.sizes[land.comp[s]] >= 24;
    const key = big ? `b${land.comp[s]}` : `i${Math.floor((c + 90) / 45)}_${Math.floor((grid.lon[sectorCell[s]] + 180) / 60)}`;
    if (!regionNames.has(key)) regionNames.set(key, `${big ? 'Benua' : 'Kepulauan'} ${namer(rngFor(seed, 'region', key))}`);
    return regionNames.get(key);
  };

  const sectors = [];
  for (let s = 0; s < count; s++) {
    const c = sectorCell[s];
    const p = sxyz[s];
    const r = rngFor(seed, 'sector', s);
    const lat = grid.lat[c];
    const elev = fbm(ne, p, 4.5, 3);
    const moist = fbm(nm, p, 3.5, 3);
    const belt = fbm(nb, p, 5.5, 2);
    const island = land.sizes[land.comp[s]] <= 6;
    let arch;
    if (s === hq) arch = 'benteng-bawah-tanah';
    else if (hubSet.has(s)) arch = 'pelabuhan-pemurnian';
    else if (island) arch = belt > 0.66 ? 'sabuk-tambang-athol' : 'kepulauan';
    else if (coastal[s]) arch = belt > 0.62 ? 'sabuk-tambang-athol' : r.chance(0.13) ? 'pelabuhan-pemurnian' : elev > 0.68 && r.chance(0.5) ? 'pegunungan' : 'pesisir';
    else if (belt > 0.68) arch = 'sabuk-tambang-athol';
    else if (elev > 0.6) arch = r.chance(0.25) ? 'benteng-bawah-tanah' : 'pegunungan';
    else if (Math.abs(lat) > 10 && Math.abs(lat) < 40 && moist < 0.47) arch = 'gurun-garam';
    else if (moist > 0.57) arch = 'hutan-rawa';
    else arch = r.chance(0.13) ? 'reaktor' : r.chance(0.12) ? 'benteng-bawah-tanah' : 'dataran-industri';

    let athol = 0;
    if (arch === 'sabuk-tambang-athol') athol = r.chance(0.45) ? 3 : 2;
    else if (arch === 'pelabuhan-pemurnian') athol = r.int(1, 2);
    else if (coastal[s] && r.chance(0.18)) athol = 1;

    const def = BAL.archetype[arch];
    const isHq = s === hq;
    const faction = pocketOf[s] >= 0 ? 'maxetar' : 'delerath';
    const proper = namer(r, faction);
    const city = namer(r, faction);
    sectors.push({
      id: s,
      seed,
      cell: c,
      lat,
      lon: grid.lon[c],
      region: regionName(s),
      archetype: arch,
      proper,
      city,
      name: isHq ? `Komando Pusat ${proper}` : `${r.pick(ARCHETYPE_WORDS[arch])} ${proper}`,
      athol,
      coastal: coastal[s],
      island,
      pocket: pocketOf[s],
      hub: hubSet.has(s),
      hq: isHq,
      hqHops: hqHops[s],
      orbit: isHq || r.chance(def.orbit),
      wings: isHq ? 3 : r.chance(0.55) ? 0 : r.int(1, arch === 'sabuk-tambang-athol' || arch === 'reaktor' ? 3 : 2),
      ew: isHq ? 3 : [0, 0, 1, 1, 1, 2, 2, 3][r.int(0, 7)],
      weather: { period: r.int(9, 18), open: r.int(5, 8), offset: r.int(0, 17) },
      logistics: r.int(1, 3),
      weight: def.weight * (1 + 0.15 * athol) * r.range(0.7, 1.3) * (isHq ? BAL.hq.strengthMul : 1),
      draft: true, // nama = draf kanon
    });
  }

  // Skala garnisun: total kekuatan Delerath pada awal kampanye = angka kanon.
  const wDel = sectors.reduce((a, x) => a + (x.pocket < 0 ? x.weight : 0), 0);
  for (const x of sectors) {
    x.garrison = Math.round((BAL.canon.delerathPersonnel * x.weight) / wDel);
    x.vehicles = Math.round((BAL.canon.delerathVehicles * x.weight) / wDel);
    delete x.weight;
  }

  return { seed, grid, cellToSector, sectors, neighbors, bridges, pockets, hq, count, maxetarCount };
}

/** Jendela cuaca terbuka pada hari tertentu? */
export const weatherOpen = (sector, day) => (day + sector.weather.offset) % sector.weather.period < sector.weather.open;

/** Hari sampai jendela cuaca berikutnya terbuka (0 = sedang terbuka). */
export function daysToWindow(sector, day) {
  for (let i = 0; i < 40; i++) if (weatherOpen(sector, day + i)) return i;
  return 0;
}
