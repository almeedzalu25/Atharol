import { createKit } from './EnvKit.js';

export const SNOW_BOUND = 340;

/** Jalur salju terinjak (x0,z0,x1,z1,lebar) — hiasan datar, tanpa collider. */
export const SNOW_TRACKS = [
  [0, 270, 0, 40, 6],
  [0, 40, -190, 150, 5],
  [0, 40, 200, 110, 5],
  [0, 40, 170, -90, 6],
  [0, 40, -200, -70, 6],
  [170, -90, 50, -200, 6],
  [-200, -70, 50, -200, 6],
  [50, -200, 0, -285, 7],
];

/** Tata letak pos jaga kecil di tiap baterai AA (dipakai juga untuk uji). */
export function aaLayout(cx, cz) {
  const sand = [];
  const r = 6.4;
  for (let i = 0; i < 8; i++) {
    if (i === 6) continue; // celah masuk
    const a = (i / 8) * Math.PI * 2;
    sand.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, w: i % 2 ? 2.2 : 4.2, d: i % 2 ? 4.2 : 2.2 });
  }
  return { sand, gun: { x: cx + 3.6, z: cz - 3.6, r: 1.9, h: 1.4 } };
}

export function buildSnowEnvironment(collision, seed, bases) {
  const kit = createKit(collision, {
    seed,
    name: 'SnowEnvironment',
    palette: { walls: [0x9a4a3a, 0x7e3e32, 0xb0644a, 0x6a3a32], wallBase: '#c98a72', glass: '#26343f', roof: 0xdfe8ee, concrete: 0x9ca4ac },
  });
  const { THREE, solid, decor, building, cylinder, instanced, flat, disc, groundMat, mat, scatter } = kit;
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));
  const B = Object.fromEntries(bases.map((b) => [b.kind, b]));
  const centers = bases.map((b) => [b.x, b.z]);

  const track = groundMat(0xb9c6d2, 1, -2);
  const ice = groundMat(0x9cc7e4, 0.9, -3);
  const rock = mat(0x6d737a, { roughness: 1, flatShading: true });
  const dark = mat(0x4a525a, { roughness: 0.9 });
  const metal = mat(0x59636b, { roughness: 0.55, metalness: 0.35 });
  const canvas = mat(0x4f6b54, { roughness: 1 });
  const crates = mat(0x6b5a40);
  const snowCap = mat(0xf2f7fb, { roughness: 1 });
  const wallStone = mat(0x7c858d, { roughness: 1 });

  // ---- Jalur & bercak es ----
  for (const [x0, z0, x1, z1, w] of SNOW_TRACKS) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    flat((x0 + x1) / 2, (z0 + z1) / 2, len, w, track, 0.03, -Math.atan2(dz, dx));
  }
  for (let i = 0; i < 22; i++) {
    const a = kit.rng() * Math.PI * 2;
    const r = 30 + kit.rng() * 280;
    disc(Math.cos(a) * r, Math.sin(a) * r, 6 + kit.rng() * 14, ice, 0.012);
  }

  // ---- 1. Pos Penyusupan Hyvarn (rumah) ----
  {
    const b = B.camp;
    [[-18, -6], [18, -6], [-22, 12], [22, 12]].forEach(([dx, dz], i) => {
      decor(b.x + dx, b.z + dz, 6, 3, 8, canvas, 0, i * 0.2);
      decor(b.x + dx, b.z + dz, 6.4, 0.5, 8.4, snowCap, 3, i * 0.2);
    });
    building(b.x - 30, b.z - 14, 14, 4.5, 10, 0);
    solid(b.x + 10, b.z - 16, 2.2, 1.3, 2.2, crates);
    solid(b.x - 10, b.z - 18, 2.2, 1.3, 2.2, crates);
    for (const x of [-14, 14]) solid(b.x + x, b.z - 28, 8, 1.6, 1.4, wallStone); // tanggul karung salju
  }

  // ---- 2-4. Baterai AA (target sabotase) ----
  for (const b of bases.filter((x) => x.kind === 'aa')) {
    const L = aaLayout(b.x, b.z);
    for (const s of L.sand) solid(s.x, s.z, s.w, 1.5, s.d, wallStone);
    cylinder(L.gun.x, L.gun.z, L.gun.r, L.gun.h, dark);
    const barrel = decor(L.gun.x, L.gun.z, 0.5, 5.5, 0.5, metal, L.gun.h, 0);
    barrel.rotation.x = -0.9;
    barrel.updateMatrix();
    const barrel2 = decor(L.gun.x + 1.1, L.gun.z, 0.5, 5.5, 0.5, metal, L.gun.h, 0);
    barrel2.rotation.x = -0.9;
    barrel2.updateMatrix();
    building(b.x - 14, b.z + 6, 9, 3.6, 6, 1); // kontainer radar
    solid(b.x + 12, b.z - 6, 2.2, 1.3, 2.2, crates); // peti amunisi
    solid(b.x + 4, b.z + 13, 2.2, 1.3, 2.2, crates);
    cylinder(b.x - 18, b.z - 10, 0.5, 10, metal); // tiang antena
  }

  // ---- 5. Kamp Penambang Verhal ----
  {
    const b = B.miners;
    building(b.x + 14, b.z - 8, 14, 4.5, 10, 2);
    building(b.x - 16, b.z + 6, 12, 4, 9, 3);
    building(b.x + 12, b.z + 16, 10, 3.6, 8, 2);
    solid(b.x - 4, b.z - 24, 18, 3, 8, rock); // pintu masuk tambang
    decor(b.x - 4, b.z - 19.8, 6, 2.6, 0.6, mat(0x15191c), 0);
    solid(b.x + 28, b.z + 4, 7, 3, 7, rock); // tumpukan bijih
    solid(b.x - 28, b.z - 6, 7, 3, 7, rock);
    solid(b.x - 2, b.z + 24, 2.2, 1.3, 2.2, crates);
    for (const dz of [-30, 30]) solid(b.x, b.z + dz, 24, 1.6, 1.4, wallStone);
  }

  // ---- 6. Jembatan Es Orhun (jurang) ----
  {
    const b = B.bridge;
    flat(b.x, b.z, 8, 70, mat(0x1a2530, { roughness: 1 }), 0.02, 0);
    flat(b.x, b.z, 60, 8, ice, 0.04);
    solid(b.x - 34, b.z, 3, 4, 40, rock); // tebing / dinding es
    solid(b.x + 34, b.z, 3, 4, 40, rock);
    for (const sx of [-1, 1]) solid(b.x + sx * 14, b.z + 6, 3.4, 1.6, 3.4, wallStone); // penahan di ujung jembatan
    building(b.x - 22, b.z + 22, 12, 4, 8, 1);
    building(b.x + 22, b.z - 22, 12, 4, 8, 1);
    solid(b.x, b.z + 18, 2.2, 1.3, 2.2, crates);
    for (const sz of [-1, 1]) solid(b.x, b.z + sz * 5.2, 30, 1.1, 0.5, metal); // pagar jembatan
  }

  // ---- 7. Stasiun Uplink Hyvarn ----
  {
    const b = B.uplink;
    building(b.x - 14, b.z + 8, 18, 6, 12, 1);
    building(b.x + 16, b.z + 14, 12, 4.5, 10, 1);
    cylinder(b.x + 2, b.z - 12, 2.2, 14, metal);
    const dish = decor(b.x + 2, b.z - 12, 14, 0.6, 14, metal, 14);
    dish.rotation.x = 0.5;
    dish.updateMatrix();
    for (const dx of [-26, 26]) solid(b.x + dx, b.z - 2, 3, 2.6, 22, wallStone);
    solid(b.x + 22, b.z - 22, 2.2, 1.3, 2.2, crates);
  }

  // ---- 8. Benteng Puncak Hyvarn (markas akhir) ----
  {
    const b = B.summit;
    const S = 64;
    const h = S / 2;
    const WH = 7;
    solid(b.x, b.z - h, S + 2, WH, 2.4, wallStone);
    solid(b.x - h + 11.5, b.z + h, 23, WH, 2.4, wallStone); // gerbang selatan di tengah
    solid(b.x + h - 11.5, b.z + h, 23, WH, 2.4, wallStone);
    solid(b.x - h, b.z, 2.4, WH, S, wallStone);
    solid(b.x + h, b.z, 2.4, WH, S, wallStone);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(b.x + sx * h, b.z + sz * h, 6, 12, 6, dark);
    building(b.x, b.z - 14, 22, 16, 18, 0);
    building(b.x - 20, b.z + 14, 12, 5, 9, 2);
    building(b.x + 20, b.z + 14, 12, 5, 9, 2);
    for (const [dx, dz] of [[-6, 8], [6, 8], [-12, -28], [12, -28]]) solid(b.x + dx, b.z + dz, 2.2, 1.3, 2.2, crates);
  }

  // ---- Pinus bersalju, batu, dan tebing ----
  const keep = centers.map(([x, z]) => [x, z, 48]);
  const onTrack = (x, z) =>
    SNOW_TRACKS.some(([x0, z0, x1, z1, w]) => {
      const dx = x1 - x0;
      const dz = z1 - z0;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)) < w + 2;
    });
  const trunks = [];
  const crowns = [];
  const caps = [];
  scatter(0, 0, 25, 330, 260, (x, z, rng) => {
    if (onTrack(x, z)) return;
    const s = 5 + rng() * 5;
    trunks.push({ x, y: 0, z, sx: 0.7, sy: s * 0.45, sz: 0.7 });
    crowns.push({ x, y: s * 0.3, z, sx: s * 0.55, sy: s, sz: s * 0.55, collide: false, ry: rng() * 3 });
    caps.push({ x, y: s * 0.95, z, sx: s * 0.3, sy: s * 0.35, sz: s * 0.3, collide: false });
  }, { keepClear: keep, bound: 335, margin: 2.5 });
  const cone = kit.own(new THREE.ConeGeometry(0.5, 1, 7));
  if (trunks.length) {
    instanced(unit, mat(0x4b3a2a), trunks);
    instanced(cone, mat(0x2f4a3c, { roughness: 1 }), crowns, false);
    instanced(cone, snowCap, caps, false);
  }
  const rocks = [];
  const rockGeo = kit.own(new THREE.IcosahedronGeometry(0.5, 0));
  scatter(0, 0, 35, 325, 110, (x, z, rng) => {
    if (onTrack(x, z)) return;
    const s = 2 + rng() * 4;
    rocks.push({ x, y: 0, z, sx: s * 1.3, sy: s * (0.8 + rng() * 0.7), sz: s, ry: rng() * 3 });
  }, { keepClear: keep, bound: 330 });
  if (rocks.length) instanced(rockGeo, rock, rocks);

  // ---- Pegunungan di luar batas (tanpa collider) ----
  const peaks = [];
  const snowPeaks = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + kit.rng() * 0.12;
    const r = 400 + kit.rng() * 70;
    const w = 90 + kit.rng() * 80;
    const hgt = 90 + kit.rng() * 120;
    peaks.push({ x: Math.cos(a) * r, y: -4, z: Math.sin(a) * r, sx: w, sy: hgt, sz: w, ry: a, collide: false });
    snowPeaks.push({ x: Math.cos(a) * r, y: hgt * 0.62, z: Math.sin(a) * r, sx: w * 0.42, sy: hgt * 0.4, sz: w * 0.42, ry: a, collide: false });
  }
  const bigCone = kit.own(new THREE.ConeGeometry(0.5, 1, 6));
  instanced(bigCone, mat(0x58636e, { roughness: 1, flatShading: true }), peaks, false);
  instanced(bigCone, snowCap, snowPeaks, false);

  return kit.finish();
}
