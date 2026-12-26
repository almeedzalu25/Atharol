import { createKit } from './EnvKit.js';

export const URBAN_BOUND = 335;

/** Dinding halaman reruntuhan di sekeliling titik sandera (celah masuk di sisi selatan dan timur). */
export function ruinCourt(cx, cz) {
  const R = 13;
  return [
    { x: cx, z: cz - R, w: 28, d: 1.6, h: 6 }, // utara
    { x: cx - R, z: cz, w: 1.6, d: 26, h: 5 }, // barat
    { x: cx + R, z: cz - 12, w: 1.6, d: 10, h: 4.4 }, // timur (sebagian runtuh)
    { x: cx - 9, z: cz + R, w: 10, d: 1.6, h: 3.6 }, // selatan kiri
    { x: cx + 9, z: cz + R, w: 8, d: 1.6, h: 5.2 }, // selatan kanan (celah di tengah)
  ];
}

export function buildUrbanEnvironment(collision, seed, bases) {
  const kit = createKit(collision, {
    seed,
    name: 'UrbanEnvironment',
    palette: { walls: [0x6a7480, 0x5a646e, 0x8a8478, 0x4e5a60], wallBase: '#7a8490', glass: '#3a3f46', roof: 0x3a3a3c, concrete: 0x7b756e },
  });
  const { THREE, solid, decor, building, cylinder, instanced, flat, disc, groundMat, mat, scatter } = kit;
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));
  const B = (k) => bases.find((b) => b.kind === k);
  const centers = bases.map((b) => [b.x, b.z]);
  const ruinWall = mat(0x6e655c, { roughness: 1 });
  const dark = mat(0x2a2624, { roughness: 1 });
  const crates = mat(0x5f4d36);
  const metal = mat(0x4b5159, { roughness: 0.6, metalness: 0.4 });
  const beacon = mat(0xff8a2a, { emissive: 0xff6a10, emissiveIntensity: 2.4 });
  const asphalt = groundMat(0x2b2a29, 1, -2);
  const rubbleMat = mat(0x726a60, { roughness: 1, flatShading: true });

  // ---- Jalan utama (utara-selatan dan timur-barat) ----
  flat(0, 0, 14, 620, asphalt, 0.03, Math.PI / 2);
  flat(0, 0, 620, 14, asphalt, 0.03, 0);
  flat(0, 150, 360, 12, asphalt, 0.03, 0);
  flat(0, -90, 330, 12, asphalt, 0.03, 0);
  for (let i = 0; i < 16; i++) {
    const a = kit.rng() * Math.PI * 2;
    const r = 30 + kit.rng() * 270;
    disc(Math.cos(a) * r, Math.sin(a) * r, 3 + kit.rng() * 5, dark, 0.02); // kawah
  }

  // ---- Pos Komando (rumah) ----
  {
    const b = B('camp');
    building(b.x - 34, b.z + 8, 22, 6, 12, 0);
    building(b.x + 34, b.z - 6, 18, 5, 12, 1);
    for (const x of [-14, 14]) solid(b.x + x, b.z - 26, 9, 1.6, 1.4, ruinWall);
    solid(b.x + 18, b.z + 20, 2.2, 1.3, 2.2, crates);
    solid(b.x - 16, b.z + 22, 2.2, 1.3, 2.2, crates);
  }

  // ---- Titik sandera: halaman reruntuhan + suar oranye ----
  for (const b of bases.filter((x) => x.rescue)) {
    for (const w of ruinCourt(b.x, b.z)) solid(w.x, w.z, w.w, w.h, w.d, ruinWall);
    decor(b.x + 4, b.z - 4, 0.5, 7, 0.5, beacon, 0); // suar penanda sandera
    solid(b.x - 7, b.z - 7, 2.2, 1.3, 2.2, crates);
    solid(b.x + 6, b.z + 5, 3, 0.9, 1.2, metal); // brankar/bangku
    building(b.x - 38, b.z - 4, 20, 11, 14, 2); // gedung runtuh di sekitar
    solid(b.x + 30, b.z + 12, 3.2, 1.2, 1.6, dark); // mobil terbakar
  }

  // ---- Alun-alun Runtuh ----
  {
    const b = B('plaza');
    cylinder(b.x + 18, b.z - 16, 3, 3.2, mat(0x6e675f)); // air mancur pecah
    for (const [dx, dz] of [[-26, -8], [26, 12], [0, 28]]) solid(b.x + dx, b.z + dz, 8, 1.8, 2.2, ruinWall); // barikade
    building(b.x - 40, b.z - 22, 22, 14, 14, 3);
    building(b.x + 40, b.z + 26, 20, 10, 14, 0);
    solid(b.x + 12, b.z + 18, 2.2, 1.3, 2.2, crates);
  }

  // ---- Jalan Layang Brenn ----
  {
    const b = B('flyover');
    solid(b.x, b.z - 14, 74, 1.2, 9, mat(0x5a5650), 6.5); // dek layang
    for (const dx of [-30, -10, 10, 30]) solid(b.x + dx, b.z - 14, 2.6, 6.5, 2.6, mat(0x65605a));
    building(b.x - 40, b.z + 20, 18, 12, 12, 1);
    building(b.x + 42, b.z + 24, 16, 9, 12, 2);
    solid(b.x - 16, b.z + 16, 2.2, 1.3, 2.2, crates);
    solid(b.x + 18, b.z + 8, 3.2, 1.2, 1.6, dark);
  }

  // ---- Markas Pemberontak Kassel ----
  {
    const b = B('hq');
    const S = 60;
    const h = S / 2;
    solid(b.x, b.z - h, S + 2, 6, 2.2, ruinWall);
    solid(b.x - h + 11, b.z + h, 22, 6, 2.2, ruinWall); // gerbang selatan di tengah
    solid(b.x + h - 11, b.z + h, 22, 6, 2.2, ruinWall);
    solid(b.x - h, b.z, 2.2, 6, S, ruinWall);
    solid(b.x + h, b.z, 2.2, 6, S, ruinWall);
    building(b.x, b.z - 14, 24, 16, 16, 0);
    building(b.x - 20, b.z + 14, 12, 6, 9, 3);
    building(b.x + 20, b.z + 14, 12, 6, 9, 1);
    for (const [dx, dz] of [[-6, 8], [6, 8], [-12, -28], [12, -28]]) solid(b.x + dx, b.z + dz, 2.2, 1.3, 2.2, crates);
  }

  // ---- Blok kota runtuh ----
  const keep = centers.map(([x, z]) => [x, z, 50]);
  scatter(0, 0, 40, 320, 130, (x, z, rng) => {
    if (Math.abs(x) < 14 || Math.abs(z) < 14 || Math.abs(z - 150) < 12 || Math.abs(z + 90) < 12) return; // jalan tetap lapang
    const w = 10 + rng() * 14;
    const d = 10 + rng() * 14;
    const hgt = 5 + rng() * (rng() < 0.4 ? 26 : 12); // sebagian rendah (runtuh)
    building(x, z, w, hgt, d, (rng() * 4) | 0);
  }, { keepClear: keep, bound: 325, margin: 6 });

  // ---- Puing, mobil hangus, penghalang ----
  const piles = [];
  const wrecks = [];
  scatter(0, 0, 20, 325, 150, (x, z, rng) => {
    const s = 1.5 + rng() * 3.2;
    piles.push({ x, y: 0, z, sx: s * 1.5, sy: s * 0.8, sz: s * 1.3, ry: rng() * 3 });
  }, { keepClear: keep, bound: 330 });
  scatter(0, 0, 20, 320, 40, (x, z, rng) => {
    wrecks.push({ x, y: 0, z, sx: 4.2, sy: 1.3, sz: 1.9, ry: rng() * 3.1 });
  }, { keepClear: keep, bound: 328 });
  const rock = kit.own(new THREE.IcosahedronGeometry(0.5, 0));
  if (piles.length) instanced(rock, rubbleMat, piles);
  if (wrecks.length) instanced(unit, dark, wrecks);

  // ---- Cakrawala: siluet gedung jauh ----
  const sky = [];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    const r = 385 + kit.rng() * 60;
    sky.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, sx: 26 + kit.rng() * 34, sy: 25 + kit.rng() * 70, sz: 26 + kit.rng() * 34, ry: kit.rng() * 3, collide: false });
  }
  instanced(unit, mat(0x4a403a, { roughness: 1 }), sky, false);

  return kit.finish();
}
