import { createKit } from './EnvKit.js';

export const JUNGLE_BOUND = 335;

/** Sungai berkelok (rantai segmen datar tanpa collider: dangkal, bisa diseberangi). */
export const RIVER = [[-340, 20], [-200, 40], [-90, 20], [40, 30], [160, 10], [340, 30]];

const nearRiver = (x, z, m = 0) => {
  for (let i = 1; i < RIVER.length; i++) {
    const [ax, az] = RIVER[i - 1];
    const [bx, bz] = RIVER[i];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < 11 + m) return true;
  }
  return false;
};

export function buildJungleEnvironment(collision, seed, bases) {
  const kit = createKit(collision, {
    seed,
    name: 'JungleEnvironment',
    palette: { walls: [0x7a4a3a, 0x6a5a3a, 0x8a6a3e, 0x4e5a3a], wallBase: '#7a5a3e', glass: '#2a3a30', roof: 0x4a5a2c, concrete: 0x777a6c },
  });
  const { THREE, solid, decor, building, cylinder, instanced, flat, disc, groundMat, mat, scatter } = kit;
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));
  const B = (k) => bases.find((b) => b.kind === k);
  const centers = bases.map((b) => [b.x, b.z]);
  const mud = groundMat(0x5a4a34, 1, -2);
  const water = mat(0x3f6a66, { roughness: 0.2, metalness: 0.2 });
  const wood = mat(0x6b5230, { roughness: 1 });
  const thatch = mat(0x7d7a3c, { roughness: 1 });
  const crates = mat(0x5a4a34);
  const metal = mat(0x4a5258, { roughness: 0.6, metalness: 0.4 });
  const sand = mat(0x76705a, { roughness: 1 });

  // ---- Sungai & jalur tanah ----
  for (let i = 1; i < RIVER.length; i++) {
    const [ax, az] = RIVER[i - 1];
    const [bx, bz] = RIVER[i];
    flat((ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) + 6, 20, water, 0.05, -Math.atan2(bz - az, bx - ax));
  }
  const trails = [[0, 270, 0, 20], [0, 20, -180, 130], [0, 20, 190, 90], [0, 20, -20, -30], [-20, -30, -170, -110], [-20, -30, 150, -120], [-20, -30, 30, -200], [30, -200, 0, -285]];
  for (const [x0, z0, x1, z1] of trails) {
    flat((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 5, mud, 0.03, -Math.atan2(z1 - z0, x1 - x0));
  }
  for (let i = 0; i < 20; i++) {
    const a = kit.rng() * Math.PI * 2;
    const r = 40 + kit.rng() * 260;
    disc(Math.cos(a) * r, Math.sin(a) * r, 5 + kit.rng() * 9, mud, 0.015);
  }

  // ---- Titik pendaratan ----
  {
    const b = B('camp');
    decor(b.x - 22, b.z + 6, 8, 3, 6, mat(0x4a5a3c), 0);
    decor(b.x + 24, b.z - 4, 8, 3, 6, mat(0x4a5a3c), 0);
    for (const x of [-14, 14]) solid(b.x + x, b.z - 26, 9, 1.4, 1.4, sand);
    solid(b.x + 16, b.z + 20, 2.2, 1.3, 2.2, crates);
    solid(b.x - 14, b.z + 22, 2.2, 1.3, 2.2, crates);
  }

  // ---- Kamp rumah panggung (titik komandan) ----
  const stilt = (x, z, w, d) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) solid(x + sx * (w / 2 - 0.6), z + sz * (d / 2 - 0.6), 0.6, 2.4, 0.6, wood);
    solid(x, z, w, 0.4, d, wood, 2.4);
    solid(x, z, w * 0.9, 2.6, d * 0.9, thatch, 2.8);
  };
  for (const kind of ['swamp', 'river', 'smuggler']) {
    const b = B(kind);
    stilt(b.x - 22, b.z - 10, 9, 7);
    stilt(b.x + 24, b.z - 4, 10, 8);
    stilt(b.x + 4, b.z - 28, 9, 7);
    solid(b.x - 8, b.z + 12, 2.2, 1.3, 2.2, crates);
    solid(b.x + 12, b.z + 20, 3.6, 1.2, 1.6, wood); // perahu
    cylinder(b.x + 14, b.z + 2, 0.4, 7, wood); // tiang bendera
  }

  // ---- Perkebunan Tarsa ----
  {
    const b = B('plantation');
    for (let r = -1; r <= 1; r++) solid(b.x - 30 + r * 0.01, b.z - 8 + r * 12, 26, 1.1, 1.6, mat(0x35502a)); // barisan tanaman
    building(b.x + 26, b.z - 10, 16, 5, 11, 2);
    building(b.x - 6, b.z + 30, 14, 4, 9, 3);
    solid(b.x + 12, b.z + 14, 2.2, 1.3, 2.2, crates);
  }

  // ---- Jembatan Gantung Orlo ----
  {
    const b = B('bridge');
    flat(b.x, b.z, 8, 60, mat(0x2a2e26, { roughness: 1 }), 0.02, 0); // ngarai gelap
    flat(b.x, b.z, 56, 4, wood, 0.12, 0); // papan jembatan
    for (const sz of [-1, 1]) solid(b.x, b.z + sz * 2.2, 40, 0.9, 0.3, wood);
    for (const sx of [-1, 1]) solid(b.x + sx * 22, b.z, 3, 5, 14, mat(0x585a4c)); // tebing
    building(b.x - 34, b.z + 20, 12, 4.6, 8, 1);
    solid(b.x + 12, b.z + 22, 2.2, 1.3, 2.2, crates);
  }

  // ---- Pabrik Olahan Gelap ----
  {
    const b = B('factory');
    building(b.x - 24, b.z - 8, 24, 8, 14, 2);
    cylinder(b.x + 24, b.z - 14, 4, 12, metal);
    cylinder(b.x + 24, b.z + 8, 3.5, 9, metal);
    building(b.x + 4, b.z + 30, 16, 5, 10, 0);
    solid(b.x - 4, b.z + 14, 2.2, 1.3, 2.2, crates);
    solid(b.x + 30, b.z + 28, 2.2, 1.3, 2.2, crates);
  }

  // ---- Benteng Hutan Zerran ----
  {
    const b = B('fort');
    const S = 60;
    const h = S / 2;
    const wall = mat(0x5e5a48, { roughness: 1 });
    solid(b.x, b.z - h, S + 2, 6.5, 2.4, wall);
    solid(b.x - h + 11, b.z + h, 22, 6.5, 2.4, wall);
    solid(b.x + h - 11, b.z + h, 22, 6.5, 2.4, wall);
    solid(b.x - h, b.z, 2.4, 6.5, S, wall);
    solid(b.x + h, b.z, 2.4, 6.5, S, wall);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(b.x + sx * h, b.z + sz * h, 6, 11, 6, mat(0x45422f));
    building(b.x, b.z - 14, 22, 14, 16, 0);
    building(b.x - 20, b.z + 14, 12, 5, 9, 2);
    building(b.x + 20, b.z + 14, 12, 5, 9, 2);
    for (const [dx, dz] of [[-6, 8], [6, 8], [-12, -28], [12, -28]]) solid(b.x + dx, b.z + dz, 2.2, 1.3, 2.2, crates);
  }

  // ---- Pohon hutan lebat ----
  const keep = centers.map(([x, z]) => [x, z, 46]);
  const trunks = [];
  const crownsA = [];
  const crownsB = [];
  const ball = kit.own(new THREE.IcosahedronGeometry(0.5, 1));
  scatter(0, 0, 28, 330, 420, (x, z, rng) => {
    if (nearRiver(x, z, 1)) return;
    if (trails.some(([x0, z0, x1, z1]) => {
      const dx = x1 - x0;
      const dz = z1 - z0;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)) < 5;
    })) return;
    const hgt = 11 + rng() * 14;
    trunks.push({ x, y: 0, z, sx: 1.1, sy: hgt * 0.75, sz: 1.1 });
    const c = { x, y: hgt * 0.55, z, sx: hgt * 0.55, sy: hgt * 0.5, sz: hgt * 0.55, collide: false, ry: rng() * 3 };
    (rng() < 0.5 ? crownsA : crownsB).push(c);
  }, { keepClear: keep, bound: 332, margin: 2.4 });
  if (trunks.length) {
    instanced(unit, mat(0x4a3a28, { roughness: 1 }), trunks);
    instanced(ball, mat(0x2d5a2b, { roughness: 1, flatShading: true }), crownsA, false);
    instanced(ball, mat(0x3a6a30, { roughness: 1, flatShading: true }), crownsB, false);
  }
  // semak & batu berlumut
  const rocks = [];
  const rockGeo = kit.own(new THREE.IcosahedronGeometry(0.5, 0));
  scatter(0, 0, 30, 325, 90, (x, z, rng) => {
    if (nearRiver(x, z)) return;
    const s = 1.6 + rng() * 3.4;
    rocks.push({ x, y: 0, z, sx: s * 1.3, sy: s * 0.8, sz: s, ry: rng() * 3 });
  }, { keepClear: keep, bound: 328 });
  if (rocks.length) instanced(rockGeo, mat(0x59614a, { roughness: 1, flatShading: true }), rocks);

  // ---- Perbukitan berhutan di luar batas ----
  const hills = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + kit.rng() * 0.1;
    const r = 395 + kit.rng() * 60;
    const w = 90 + kit.rng() * 70;
    hills.push({ x: Math.cos(a) * r, y: -6, z: Math.sin(a) * r, sx: w, sy: 50 + kit.rng() * 60, sz: w, ry: a, collide: false });
  }
  instanced(ball, mat(0x2a4a2a, { roughness: 1, flatShading: true }), hills, false);

  return kit.finish();
}
