import { createKit } from './EnvKit.js';

export const DAM_BOUND = 335;
/** Tembok bendungan: membentang di z=DAM_Z, dengan celah gerbang di tengah. */
export const DAM_Z = -60;

export function buildDamEnvironment(collision, seed, bases) {
  const kit = createKit(collision, {
    seed,
    name: 'DamEnvironment',
    palette: { walls: [0x8a8c86, 0x7c7e78, 0x9a9a92, 0x6f7270], wallBase: '#7d807a', glass: '#34464f', roof: 0x55595a, concrete: 0x8d8f8a },
  });
  const { THREE, solid, decor, building, cylinder, instanced, flat, disc, groundMat, mat, scatter } = kit;
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));
  const B = (k) => bases.find((b) => b.kind === k);
  const centers = bases.map((b) => [b.x, b.z]);
  const concrete = mat(0x8d8f8a, { roughness: 0.9 });
  const dark = mat(0x4a4e50, { roughness: 0.8 });
  const water = mat(0x3d6f86, { roughness: 0.15, metalness: 0.25 });
  const crates = mat(0x5f5a45);
  const metal = mat(0x4a5258, { roughness: 0.6, metalness: 0.4 });
  const gravel = groundMat(0x75716a, 1, -2);

  // ---- Waduk (hulu, dangkal & bisa diseberangi) dan sungai hilir ----
  flat(0, 90, 260, 300, water, 0.05, 0);
  flat(0, -190, 30, 260, water, 0.05, 0);
  for (const [x0, z0, x1, z1] of [[0, 270, 0, 130], [0, 130, -170, 150], [0, 130, 150, 110], [0, -60, -150, -190], [0, -60, 150, -200], [0, -60, 0, -285]]) {
    flat((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 5, gravel, 0.03, -Math.atan2(z1 - z0, x1 - x0));
  }

  // ---- Kamp hulu ----
  {
    const b = B('camp');
    decor(b.x - 22, b.z + 6, 8, 3, 6, mat(0x4a5a3c), 0);
    decor(b.x + 24, b.z - 4, 8, 3, 6, mat(0x4a5a3c), 0);
    for (const x of [-14, 14]) solid(b.x + x, b.z - 26, 9, 1.4, 1.4, concrete);
    solid(b.x + 16, b.z + 20, 2.2, 1.3, 2.2, crates);
  }

  // ---- Bendungan: tembok beton besar dengan gerbang tengah, dua pilar tinggi ----
  for (const [x0, x1] of [[-132, -18], [18, 132]]) solid((x0 + x1) / 2, DAM_Z, x1 - x0, 12, 9, concrete);
  solid(0, DAM_Z - 3, 36, 3, 3, dark); // ambang gerbang rendah
  for (const sx of [-1, 1]) {
    const x = sx * 120;
    solid(x, DAM_Z - 14, 14, 3, 12, dark); // pondasi pilar sisi hilir
    cylinder(x + sx * 18, DAM_Z + 18, 3.2, 9, metal); // tangki penyeimbang
    solid(x - sx * 18, DAM_Z + 18, 4, 1.3, 4, crates);
  }
  for (let i = -6; i <= 6; i++) if (Math.abs(i) > 1) solid(i * 19, DAM_Z + 5, 1.2, 1.2, 1.2, dark, 12); // pagar atas bendungan

  // ---- Desa Lembah ----
  {
    const b = B('hamlet');
    building(b.x - 22, b.z - 6, 12, 4.6, 9, 2);
    building(b.x + 18, b.z - 12, 10, 4.2, 8, 3);
    building(b.x + 2, b.z + 24, 12, 4.4, 8, 1);
    solid(b.x - 6, b.z + 8, 2.2, 1.3, 2.2, crates);
    solid(b.x + 12, b.z + 12, 3.6, 1.2, 1.6, mat(0x5a4a34));
  }

  // ---- PLTA (rumah turbin) ----
  {
    const b = B('powerhouse');
    building(b.x - 14, b.z - 10, 28, 9, 16, 2);
    cylinder(b.x + 24, b.z - 8, 4.2, 14, metal);
    cylinder(b.x + 24, b.z + 10, 3.5, 11, metal);
    for (let i = 0; i < 3; i++) solid(b.x - 28 + i * 8, b.z + 24, 6, 1.4, 1.4, metal);
    solid(b.x + 10, b.z + 18, 2.2, 1.3, 2.2, crates);
    solid(b.x - 28, b.z + 12, 2.2, 1.3, 2.2, crates);
  }

  // ---- Tambang kerikil ----
  {
    const b = B('quarry');
    for (let i = 0; i < 3; i++) {
      solid(b.x - 26 + i * 4, b.z - 14, 10 - i * 2, 5 + i * 2.5, 10 - i * 2, mat(0x7f7a6c)); // gundukan kerikil
    }
    building(b.x + 22, b.z - 10, 14, 5, 10, 2);
    cylinder(b.x + 6, b.z + 22, 3, 10, metal);
    solid(b.x - 12, b.z + 14, 3.6, 1.8, 3.6, crates);
    solid(b.x + 28, b.z + 22, 2.2, 1.3, 2.2, crates);
  }

  // ---- Pos pengawas hilir ----
  {
    const b = B('checkpoint');
    solid(b.x - 20, b.z + 4, 14, 1.4, 1.4, concrete);
    solid(b.x + 20, b.z + 4, 14, 1.4, 1.4, concrete);
    building(b.x - 4, b.z - 20, 18, 5, 10, 0);
    cylinder(b.x + 26, b.z - 14, 2.4, 14, metal);
    solid(b.x + 10, b.z + 14, 2.2, 1.3, 2.2, crates);
  }

  // ---- Benteng Hilir ----
  {
    const b = B('fort');
    const S = 60;
    const h = S / 2;
    const wall = mat(0x76786f, { roughness: 1 });
    solid(b.x, b.z - h, S + 2, 6.5, 2.4, wall);
    solid(b.x - h + 11, b.z + h, 22, 6.5, 2.4, wall);
    solid(b.x + h - 11, b.z + h, 22, 6.5, 2.4, wall);
    solid(b.x - h, b.z, 2.4, 6.5, S, wall);
    solid(b.x + h, b.z, 2.4, 6.5, S, wall);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(b.x + sx * h, b.z + sz * h, 6, 11, 6, mat(0x5a5c54));
    building(b.x, b.z - 14, 22, 14, 16, 0);
    building(b.x - 20, b.z + 14, 12, 5, 9, 2);
    building(b.x + 20, b.z + 14, 12, 5, 9, 2);
    for (const [dx, dz] of [[-6, 8], [6, 8], [-12, -28], [12, -28]]) solid(b.x + dx, b.z + dz, 2.2, 1.3, 2.2, crates);
  }

  // ---- Pohon pinus & batu tebing lembah ----
  const keep = [...centers.map(([x, z]) => [x, z, 46]), [0, DAM_Z, 150]];
  const trunks = [];
  const crowns = [];
  const cone = kit.own(new THREE.ConeGeometry(0.5, 1, 7));
  scatter(0, 0, 28, 330, 240, (x, z, rng) => {
    if (Math.abs(x) < 125 && z < 190 && z > -45) return; // permukaan waduk
    const hgt = 9 + rng() * 10;
    trunks.push({ x, y: 0, z, sx: 0.8, sy: hgt * 0.5, sz: 0.8 });
    crowns.push({ x, y: hgt * 0.35, z, sx: hgt * 0.4, sy: hgt * 0.8, sz: hgt * 0.4, collide: false });
  }, { keepClear: keep, bound: 332, margin: 2.4 });
  if (trunks.length) {
    instanced(unit, mat(0x4a3a28, { roughness: 1 }), trunks);
    instanced(cone, mat(0x2b4a30, { roughness: 1, flatShading: true }), crowns, false);
  }
  const rocks = [];
  const rockGeo = kit.own(new THREE.IcosahedronGeometry(0.5, 0));
  scatter(0, 0, 30, 325, 100, (x, z, rng) => {
    const s = 2 + rng() * 4;
    rocks.push({ x, y: 0, z, sx: s * 1.3, sy: s * 0.9, sz: s, ry: rng() * 3 });
  }, { keepClear: keep, bound: 328 });
  if (rocks.length) instanced(rockGeo, mat(0x707268, { roughness: 1, flatShading: true }), rocks);

  // ---- Tebing lembah di luar batas ----
  const cliffs = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + kit.rng() * 0.1;
    const r = 395 + kit.rng() * 50;
    const w = 90 + kit.rng() * 60;
    cliffs.push({ x: Math.cos(a) * r, y: -6, z: Math.sin(a) * r, sx: w, sy: 90 + kit.rng() * 70, sz: w, ry: a, collide: false });
  }
  instanced(kit.own(new THREE.IcosahedronGeometry(0.5, 0)), mat(0x5d6258, { roughness: 1, flatShading: true }), cliffs, false);
  void disc;
  return kit.finish();
}
