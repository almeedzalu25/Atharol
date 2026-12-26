// Pembangun lingkungan generik untuk peta sektor. Semua penempatan terhitung: objek yang menabrak zona terlarang
// (pusat pos, papan nama, spawn, kendaraan, jalur konvoi, objek lain) dipindahkan atau dibatalkan.
import { createKit } from './EnvKit.js';

export const SECTOR_BOUND = 335;

const distSeg = (x, z, [ax, az], [bx, bz]) => {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};

// Resep struktur per jenis pos: [jumlah, bentuk, lebar, tinggi, dalam, bahan]
const RECIPES = {
  dock: [[3, 'box', 9, 2.8, 4, 'metal'], [1, 'bld', 14, 6, 9, 1], [1, 'cyl', 1.2, 16, 0, 'metal'], [3, 'box', 2.2, 1.3, 2.2, 'crate']],
  mine: [[3, 'box', 8, 6, 8, 'ore'], [1, 'bld', 12, 4.5, 9, 2], [1, 'cyl', 2.5, 11, 0, 'metal'], [3, 'box', 3, 1.3, 1.6, 'crate']],
  refinery: [[4, 'cyl', 3.6, 9, 0, 'metal'], [1, 'bld', 13, 5, 9, 0], [3, 'box', 9, 1.2, 1.4, 'metal']],
  reactor: [[2, 'cyl', 5, 13, 0, 'concrete'], [1, 'bld', 15, 8, 11, 2], [3, 'box', 5, 2.4, 3, 'dark'], [2, 'box', 2.2, 1.3, 2.2, 'crate']],
  bunker: [[3, 'box', 11, 3.2, 8, 'dark'], [4, 'box', 7, 1.3, 1.4, 'concrete'], [2, 'box', 2.2, 1.3, 2.2, 'crate']],
  relay: [[2, 'cyl', 1, 20, 0, 'metal'], [2, 'bld', 9, 4, 7, 1], [2, 'box', 4, 2, 4, 'dark'], [2, 'box', 2.2, 1.3, 2.2, 'crate']],
  depot: [[3, 'box', 12, 3, 4, 'metal'], [1, 'bld', 16, 5, 10, 3], [4, 'box', 2.2, 1.3, 2.2, 'crate']],
  town: [[4, 'bld', 10, 4.5, 8, 1], [2, 'bld', 8, 7, 8, 3], [3, 'box', 2.2, 1.3, 2.2, 'crate']],
  outpost: [[4, 'box', 8, 1.4, 1.4, 'concrete'], [1, 'bld', 11, 4.6, 8, 0], [1, 'cyl', 2, 12, 0, 'metal'], [2, 'box', 2.2, 1.3, 2.2, 'crate']],
  battery: [[2, 'box', 6, 2.2, 6, 'dark'], [2, 'cyl', 1.6, 8, 0, 'metal'], [4, 'box', 6, 1.3, 1.4, 'concrete']],
};

/**
 * spec: { bases, reserved: [[x,z,r]], route: [[x,z]]|null, palette, flora: 'pohon'|'batu'|'kaktus'|'kubah', water: bool }
 */
export function buildSectorEnvironment(collision, seed, spec) {
  const { bases, reserved = [], route = null, palette, flora, water } = spec;
  const kit = createKit(collision, { seed, name: 'SectorEnvironment', palette: palette.kit });
  const { THREE, solid, building, cylinder, instanced, flat, disc, groundMat, mat, rng, decor } = kit;
  const M = {
    concrete: mat(palette.kit.concrete),
    dark: mat(0x3c434c, { roughness: 0.8 }),
    metal: mat(0x55636f, { roughness: 0.5, metalness: 0.5 }),
    crate: mat(0x4f5d5a),
    ore: mat(palette.ore ?? 0x6d665c),
    wall: mat(palette.kit.concrete, { roughness: 1 }),
    glow: mat(palette.glow ?? 0x58d8ff, { emissive: palette.glow ?? 0x58d8ff, emissiveIntensity: 0.8 }),
  };
  const path = groundMat(palette.path ?? 0x6c7076, 1, -2);

  const rects = [];
  const zones = [...reserved];
  for (const b of bases) {
    zones.push([b.x, b.z, 13]);
    zones.push([b.x + b.sign[0], b.z + b.sign[1], 3.5]);
  }
  const fits = (x, z, w, d, margin = 1.6) => {
    if (Math.abs(x) + w / 2 > SECTOR_BOUND - 4 || Math.abs(z) + d / 2 > SECTOR_BOUND - 4) return false;
    for (const r of rects) if (Math.abs(r.x - x) < (r.w + w) / 2 + margin && Math.abs(r.z - z) < (r.d + d) / 2 + margin) return false;
    for (const [zx, zz, r] of zones) if (Math.hypot(Math.max(0, Math.abs(zx - x) - w / 2), Math.max(0, Math.abs(zz - z) - d / 2)) < r) return false;
    if (route) {
      const half = Math.hypot(w, d) / 2 + 4;
      for (let i = 1; i < route.length; i++) if (distSeg(x, z, route[i - 1], route[i]) < half) return false;
    }
    return true;
  };
  const claim = (x, z, w, d) => rects.push({ x, z, w, d });

  // ---- Jalan antar pos ----
  const lines = route ?? [...bases.map((b) => [b.x, b.z])];
  for (let i = 1; i < lines.length; i++) {
    const [ax, az] = lines[i - 1];
    const [bx, bz] = lines[i];
    flat((ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az), 6, path, 0.03 + i * 0.001, -Math.atan2(bz - az, bx - ax));
  }
  if (water) {
    const sea = mat(0x2f6680, { roughness: 0.12, metalness: 0.35 });
    flat((seed & 1 ? 1 : -1) * 320, 0, 110, 700, sea, 0.06);
  }

  // ---- Benteng akhir ----
  const citadel = (b) => {
    const h = 30;
    const wall = (x, z, w, hh, d) => {
      if (route && route.some((p, i) => i && distSeg(x, z, route[i - 1], p) < Math.min(w, d) / 2 + 3)) return;
      solid(x, z, w, hh, d, M.wall);
      claim(x, z, w, d);
    };
    wall(b.x, b.z - h, 62, 6.5, 2.4);
    wall(b.x - 19, b.z + h, 22, 6.5, 2.4);
    wall(b.x + 19, b.z + h, 22, 6.5, 2.4);
    wall(b.x - h, b.z, 2.4, 6.5, 57);
    wall(b.x + h, b.z, 2.4, 6.5, 57);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      wall(b.x + sx * h, b.z + sz * h, 6, 11, 6);
      decor(b.x + sx * h, b.z + sz * h, 2, 1, 2, M.glow, 11);
    }
    for (const [dx, dz, w, hh, d] of [[0, -20, 18, 12, 10], [-20, 14, 9, 5, 8], [20, 14, 9, 5, 8]]) {
      if (fits(b.x + dx, b.z + dz, w, d, 0.5)) {
        building(b.x + dx, b.z + dz, w, hh, d, 0);
        claim(b.x + dx, b.z + dz, w, d);
      }
    }
    for (const [dx, dz] of [[-17, -2], [17, -2], [-9, 18], [9, 18]]) {
      solid(b.x + dx, b.z + dz, 2.2, 1.3, 2.2, M.crate);
      claim(b.x + dx, b.z + dz, 2.2, 2.2);
    }
  };

  const camp = (b) => {
    const tent = mat(0x3b4a5c);
    for (const [dx, dz] of [[-24, 6], [24, -4]]) decor(b.x + dx, b.z + dz, 8, 3, 6, tent);
    for (const dx of [-16, 16]) if (fits(b.x + dx, b.z - 26, 9, 1.4)) {
      solid(b.x + dx, b.z - 26, 9, 1.4, 1.4, M.concrete);
      claim(b.x + dx, b.z - 26, 9, 1.4);
    }
    decor(b.x, b.z + 30, 0.6, 9, 0.6, M.metal);
    decor(b.x, b.z + 30, 1.6, 0.6, 1.6, M.glow, 9);
  };

  for (const b of bases) {
    if (b.kind === 'camp') camp(b);
    else if (b.kind === 'citadel') citadel(b);
    else {
      for (const [count, shape, w, h, d, m] of RECIPES[b.kind] ?? RECIPES.outpost) {
        for (let i = 0; i < count; i++) {
          for (let t = 0; t < 30; t++) {
            const a = rng() * Math.PI * 2;
            const r = 15 + rng() * 27;
            const x = Math.round(b.x + Math.cos(a) * r);
            const z = Math.round(b.z + Math.sin(a) * r);
            const turn = shape !== 'cyl' && rng() < 0.5;
            const bw = shape === 'cyl' ? w * 2 : turn ? d : w;
            const bd = shape === 'cyl' ? w * 2 : turn ? w : d;
            if (!fits(x, z, bw, bd)) continue;
            if (shape === 'bld') building(x, z, bw, h, bd, m);
            else if (shape === 'cyl') cylinder(x, z, w, h, M[m]);
            else solid(x, z, bw, h, bd, M[m]);
            claim(x, z, bw, bd);
            break;
          }
        }
      }
      decor(b.x + 11, b.z - 11, 0.3, 5, 0.3, M.metal);
      decor(b.x + 11, b.z - 11, 0.8, 0.4, 0.8, M.glow, 5);
    }
  }

  // ---- Vegetasi / batu di antara pos ----
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));
  const solids = [];
  const tops = [];
  const want = flora === 'pohon' ? 230 : 130;
  for (let t = 0; t < want * 6 && solids.length < want; t++) {
    const x = (rng() - 0.5) * 2 * (SECTOR_BOUND - 8);
    const z = (rng() - 0.5) * 2 * (SECTOR_BOUND - 8);
    if (bases.some((b) => Math.hypot(b.x - x, b.z - z) < 48)) continue;
    const s = 1.6 + rng() * 3.4;
    if (flora === 'pohon') {
      if (!fits(x, z, 0.9, 0.9, 1.5)) continue;
      const h = 8 + rng() * 9;
      solids.push({ x, y: 0, z, sx: 0.8, sy: h * 0.5, sz: 0.8 });
      tops.push({ x, y: h * 0.35, z, sx: h * 0.4, sy: h * 0.75, sz: h * 0.4, collide: false });
      claim(x, z, 0.9, 0.9);
    } else {
      const w = flora === 'kubah' ? s * 1.6 : s * 1.2;
      if (!fits(x, z, w, w, 1.5)) continue;
      const h = flora === 'kaktus' ? 2 + rng() * 4 : s * 0.8;
      solids.push({ x, y: 0, z, sx: flora === 'kaktus' ? 0.7 : w, sy: h, sz: flora === 'kaktus' ? 0.7 : w });
      claim(x, z, w, w);
    }
  }
  if (solids.length) {
    const trunk = flora === 'pohon' ? 0x3c3830 : palette.rock ?? 0x6f7276;
    instanced(unit, mat(trunk, { roughness: 1, flatShading: true }), solids);
    if (tops.length) instanced(kit.own(new THREE.ConeGeometry(0.5, 1, 6)), mat(palette.leaf ?? 0x2d5a52, { roughness: 1, flatShading: true }), tops, false);
  }

  // ---- Cakrawala ----
  const ridge = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + rng() * 0.1;
    const r = 400 + rng() * 50;
    const w = 90 + rng() * 60;
    ridge.push({ x: Math.cos(a) * r, y: -8, z: Math.sin(a) * r, sx: w, sy: 50 + rng() * 80, sz: w, ry: a, collide: false });
  }
  instanced(kit.own(new THREE.IcosahedronGeometry(0.5, 0)), mat(palette.ridge ?? 0x4d5660, { roughness: 1, flatShading: true }), ridge, false);
  disc(bases[0].x, bases[0].z, 11, path, 0.02);
  return kit.finish();
}
