import { createKit } from './EnvKit.js';

export const FARM_BOUND = 335;

export function buildFarmEnvironment(collision, seed, bases) {
  const kit = createKit(collision, {
    seed,
    name: 'FarmEnvironment',
    palette: { walls: [0x8a6a4a, 0x7d5f42, 0x9a7a55, 0x6e5a40], wallBase: '#85694a', glass: '#4a5a60', roof: 0x7a3a2a, concrete: 0x8a8a80 },
  });
  const { THREE, solid, building, cylinder, instanced, flat, groundMat, mat, scatter } = kit;
  const B = (k) => bases.find((b) => b.kind === k);
  const centers = bases.map((b) => [b.x, b.z]);
  const dirt = groundMat(0x7a6648, 1, -2);
  const crates = mat(0x6a5a3a);
  const metal = mat(0x7a8084, { roughness: 0.5, metalness: 0.4 });
  const hedge = mat(0x3a5a2a, { roughness: 1 });
  const hay = mat(0xb8a05a, { roughness: 1 });

  // ---- Petak ladang (visual datar, bisa dilewati) ----
  const crops = [0x9a8a3a, 0x6a8a3a, 0xb0a050, 0x587a34, 0x8a7a40];
  let ci = 0;
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -3; gz <= 2; gz++) {
      const x = gx * 120;
      const z = gz * 110 + 20;
      if (centers.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 80)) continue;
      flat(x, z, 100, 90, mat(crops[ci++ % crops.length], { roughness: 1 }), 0.02, 0);
    }
  }
  for (const [x0, z0, x1, z1] of [[0, 270, 0, -285], [0, 140, -170, 140], [0, 120, 160, 120], [-40, 0, 170, -90], [-40, 0, -180, -120], [0, -200, 40, -200]]) {
    flat((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 6, dirt, 0.04, -Math.atan2(z1 - z0, x1 - x0));
  }

  // ---- Lapangan pendaratan (rumah) ----
  {
    const b = B('camp');
    flat(b.x, b.z - 14, 50, 50, mat(0x6a7a48, { roughness: 1 }), 0.05, 0); // LZ
    building(b.x - 30, b.z + 4, 12, 4.6, 8, 2);
    solid(b.x + 28, b.z + 6, 3.6, 1.8, 3.6, hay);
    for (const x of [-16, 16]) solid(b.x + x, b.z - 38, 9, 1.4, 1.4, mat(0x7d7b6c));
  }

  // ---- Desa ladang ----
  {
    const b = B('farm');
    building(b.x - 22, b.z - 8, 14, 5, 10, 2);
    building(b.x + 16, b.z - 12, 18, 7, 12, 3);
    building(b.x + 2, b.z + 26, 12, 4.4, 8, 1);
    for (const [dx, dz] of [[-8, 8], [10, 12]]) solid(b.x + dx, b.z + dz, 3.2, 1.6, 3.2, hay);
  }

  // ---- Penggilingan ----
  {
    const b = B('mill');
    building(b.x - 14, b.z - 10, 24, 8, 14, 2);
    cylinder(b.x + 22, b.z - 6, 4.4, 16, metal);
    cylinder(b.x + 22, b.z + 12, 3.6, 12, metal);
    solid(b.x + 6, b.z + 22, 3.6, 1.8, 3.6, crates);
    solid(b.x - 22, b.z + 16, 2.2, 1.3, 2.2, crates);
  }

  // ---- Silo raksasa ----
  {
    const b = B('silo');
    for (const [dx, dz] of [[-16, -10], [0, -14], [16, -10]]) cylinder(b.x + dx, b.z + dz, 6, 22, metal);
    building(b.x + 2, b.z + 24, 18, 5, 10, 0);
    solid(b.x - 20, b.z + 14, 3.6, 1.8, 3.6, crates);
    solid(b.x + 26, b.z + 8, 3.6, 1.8, 3.6, hay);
  }

  // ---- Peternakan ----
  {
    const b = B('ranch');
    building(b.x - 18, b.z - 10, 26, 7, 14, 2);
    for (const dx of [-12, 0, 12]) solid(b.x + dx, b.z + 18, 11, 1.2, 0.5, mat(0x6a4a2a)); // pagar kandang
    solid(b.x + 22, b.z - 4, 3.6, 1.8, 3.6, hay);
    building(b.x + 20, b.z + 12, 12, 4.4, 8, 1);
  }

  // ---- Kincir angin bukit ----
  {
    const b = B('windmill');
    cylinder(b.x, b.z - 12, 4, 18, mat(0x8a8274));
    solid(b.x, b.z - 12, 1, 18, 1, mat(0x5a4a34), 8); // bilah vertikal
    building(b.x + 22, b.z + 6, 12, 4.6, 9, 3);
    building(b.x - 24, b.z + 10, 12, 4.4, 8, 1);
    solid(b.x - 6, b.z + 14, 3.2, 1.6, 3.2, hay);
  }

  // ---- Pos lintasan ----
  {
    const b = B('crossing');
    solid(b.x - 20, b.z + 4, 14, 1.4, 1.4, mat(0x7d7b6c));
    solid(b.x + 20, b.z + 4, 14, 1.4, 1.4, mat(0x7d7b6c));
    building(b.x - 4, b.z - 20, 18, 5, 10, 0);
    cylinder(b.x + 26, b.z - 14, 2.4, 14, metal);
    solid(b.x + 10, b.z + 14, 2.2, 1.3, 2.2, crates);
  }

  // ---- Benteng tuan tanah ----
  {
    const b = B('fort');
    const S = 60;
    const h = S / 2;
    const wall = mat(0x8a826a, { roughness: 1 });
    solid(b.x, b.z - h, S + 2, 6.5, 2.4, wall);
    solid(b.x - h + 11, b.z + h, 22, 6.5, 2.4, wall);
    solid(b.x + h - 11, b.z + h, 22, 6.5, 2.4, wall);
    solid(b.x - h, b.z, 2.4, 6.5, S, wall);
    solid(b.x + h, b.z, 2.4, 6.5, S, wall);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(b.x + sx * h, b.z + sz * h, 6, 11, 6, mat(0x6a6250));
    building(b.x, b.z - 14, 22, 14, 16, 0);
    building(b.x - 20, b.z + 14, 12, 5, 9, 2);
    building(b.x + 20, b.z + 14, 12, 5, 9, 2);
    for (const [dx, dz] of [[-6, 8], [6, 8], [-12, -28], [12, -28]]) solid(b.x + dx, b.z + dz, 2.2, 1.3, 2.2, crates);
  }

  // ---- Pagar tanaman, tumpukan jerami, pepohonan ----
  const keep = [...centers.map(([x, z]) => [x, z, 48]), [0, 256, 40]];
  for (let i = 0; i < 9; i++) {
    const x = -280 + i * 70;
    const z = -150 + ((i * 53) % 260);
    if (keep.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r + 22)) continue;
    solid(x, z, 24, 1.5, 1.6, hedge, 0, kit.rng() * 0.6);
  }
  const bales = [];
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));
  scatter(0, 0, 30, 320, 40, (x, z, rng) => bales.push({ x, y: 0, z, sx: 2.2, sy: 1.8, sz: 2.2, ry: rng() * 3 }), { keepClear: keep, bound: 318 });
  if (bales.length) instanced(unit, hay, bales);
  const trunks = [];
  const crowns = [];
  const ball = kit.own(new THREE.IcosahedronGeometry(0.5, 1));
  scatter(0, 0, 30, 325, 90, (x, z, rng) => {
    const hgt = 7 + rng() * 6;
    trunks.push({ x, y: 0, z, sx: 0.9, sy: hgt * 0.55, sz: 0.9 });
    crowns.push({ x, y: hgt * 0.5, z, sx: hgt * 0.6, sy: hgt * 0.55, sz: hgt * 0.6, collide: false });
  }, { keepClear: keep, bound: 330, margin: 2.4 });
  if (trunks.length) {
    instanced(unit, mat(0x4a3a28, { roughness: 1 }), trunks);
    instanced(ball, mat(0x4a7a34, { roughness: 1, flatShading: true }), crowns, false);
  }
  // ---- Perbukitan landai di luar batas ----
  const hills = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + kit.rng() * 0.1;
    const r = 395 + kit.rng() * 50;
    const w = 110 + kit.rng() * 70;
    hills.push({ x: Math.cos(a) * r, y: -8, z: Math.sin(a) * r, sx: w, sy: 40 + kit.rng() * 40, sz: w, ry: a, collide: false });
  }
  instanced(ball, mat(0x6a8a44, { roughness: 1, flatShading: true }), hills, false);
  return kit.finish();
}
