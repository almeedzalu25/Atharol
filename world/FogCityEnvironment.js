import { createKit } from './EnvKit.js';

export const FOGCITY_BOUND = 335;

export function buildFogCityEnvironment(collision, seed, bases) {
  const kit = createKit(collision, {
    seed,
    name: 'FogCityEnvironment',
    palette: { walls: [0x6c7076, 0x5d6268, 0x7a7e84, 0x565a60], wallBase: '#686c72', glass: '#3a4852', roof: 0x44484c, concrete: 0x7c8086 },
  });
  const { THREE, solid, decor, building, cylinder, instanced, flat, groundMat, mat, scatter } = kit;
  const B = (k) => bases.find((b) => b.kind === k);
  const centers = bases.map((b) => [b.x, b.z]);
  const asphalt = groundMat(0x35383c, 1, -2);
  const crates = mat(0x5a5648);
  const metal = mat(0x4a5258, { roughness: 0.6, metalness: 0.4 });
  const concrete = mat(0x7c8086, { roughness: 0.9 });
  const rail = mat(0x3c3a36, { roughness: 1 });

  // ---- Jalan utama & persimpangan ----
  for (const [x0, z0, x1, z1] of [[0, 270, 0, -285], [-200, 100, 200, 100], [-200, -40, 200, -40], [-130, -190, 130, -190], [-150, 130, -150, -200], [150, 130, 150, -210]]) {
    flat((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 11, asphalt, 0.03, -Math.atan2(z1 - z0, x1 - x0));
  }

  // ---- Pos pengintai (atap gedung rendah) ----
  {
    const b = B('camp');
    building(b.x - 24, b.z + 4, 14, 5, 10, 2);
    building(b.x + 24, b.z - 2, 12, 4.5, 9, 2);
    for (const x of [-14, 14]) solid(b.x + x, b.z - 26, 9, 1.4, 1.4, concrete);
    solid(b.x + 16, b.z + 20, 2.2, 1.3, 2.2, crates);
  }

  // ---- Situs yang harus dipandu ----
  {
    const b = B('artillery');
    for (let i = 0; i < 3; i++) solid(b.x - 16 + i * 14, b.z - 6, 7, 2.2, 3.4, metal); // meriam
    building(b.x + 4, b.z + 22, 20, 5.5, 10, 0);
    solid(b.x - 12, b.z + 14, 3.6, 1.8, 3.6, crates);
    solid(b.x + 24, b.z - 14, 3.6, 1.8, 3.6, crates);
  }
  {
    const b = B('radar');
    cylinder(b.x, b.z - 12, 2.4, 30, metal);
    solid(b.x, b.z - 12, 14, 1.0, 2.2, metal, 26);
    building(b.x + 22, b.z + 10, 14, 5, 10, 3);
    building(b.x - 22, b.z + 12, 12, 4.4, 9, 1);
    solid(b.x - 6, b.z + 20, 2.2, 1.3, 2.2, crates);
  }
  {
    const b = B('fuel');
    for (const [dx, dz] of [[-18, -6], [0, -10], [18, -6]]) cylinder(b.x + dx, b.z + dz, 6.2, 9, metal);
    building(b.x + 4, b.z + 24, 14, 4.4, 9, 0);
    solid(b.x - 16, b.z + 16, 3.6, 1.8, 3.6, crates);
    solid(b.x + 26, b.z + 8, 3.6, 1.8, 3.6, crates);
  }

  // ---- Kantor pusat ----
  {
    const b = B('office');
    building(b.x - 20, b.z - 8, 20, 16, 14, 2);
    building(b.x + 22, b.z - 12, 16, 11, 12, 3);
    building(b.x + 4, b.z + 26, 14, 5, 9, 0);
    for (const [dx, dz] of [[-6, 10], [14, 12], [-26, 14]]) solid(b.x + dx, b.z + dz, 2.2, 1.3, 2.2, crates);
  }

  // ---- Stasiun kereta ----
  {
    const b = B('station');
    building(b.x, b.z - 14, 36, 8, 14, 0);
    for (const z of [8, 14]) solid(b.x, b.z + z, 54, 0.4, 1.0, rail, 0.0);
    solid(b.x - 20, b.z + 20, 14, 2.4, 3.2, mat(0x5e4a3a));
    solid(b.x + 18, b.z + 22, 14, 2.4, 3.2, mat(0x3a4a5e));
    solid(b.x + 28, b.z - 2, 2.2, 1.3, 2.2, crates);
  }

  // ---- Pasar tua ----
  {
    const b = B('market');
    for (let i = -1; i <= 1; i++) solid(b.x + i * 16, b.z - 10, 9, 2.6, 4, mat(0x6a4a3a));
    building(b.x - 6, b.z + 24, 16, 5, 9, 0);
    solid(b.x + 18, b.z + 12, 2.2, 1.3, 2.2, crates);
    solid(b.x - 20, b.z + 10, 2.2, 1.3, 2.2, crates);
  }

  // ---- Benteng kota ----
  {
    const b = B('fort');
    const S = 60;
    const h = S / 2;
    const wall = mat(0x6a6c70, { roughness: 1 });
    solid(b.x, b.z - h, S + 2, 6.5, 2.4, wall);
    solid(b.x - h + 11, b.z + h, 22, 6.5, 2.4, wall);
    solid(b.x + h - 11, b.z + h, 22, 6.5, 2.4, wall);
    solid(b.x - h, b.z, 2.4, 6.5, S, wall);
    solid(b.x + h, b.z, 2.4, 6.5, S, wall);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(b.x + sx * h, b.z + sz * h, 6, 11, 6, mat(0x4e5054));
    building(b.x, b.z - 14, 22, 14, 16, 0);
    building(b.x - 20, b.z + 14, 12, 5, 9, 2);
    building(b.x + 20, b.z + 14, 12, 5, 9, 2);
    for (const [dx, dz] of [[-6, 8], [6, 8], [-12, -28], [12, -28]]) solid(b.x + dx, b.z + dz, 2.2, 1.3, 2.2, crates);
  }

  // ---- Blok gedung kota (area antar jalan) ----
  const keep = centers.map(([x, z]) => [x, z, 50]);
  const roads = [[0, 270, 0, -285], [-200, 100, 200, 100], [-200, -40, 200, -40], [-130, -190, 130, -190], [-150, 130, -150, -200], [150, 130, 150, -210]];
  const onRoad = (x, z, m) => roads.some(([x0, z0, x1, z1]) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)) < 11 + m;
  });
  scatter(0, 0, 30, 320, 110, (x, z, rng) => {
    const w = 10 + rng() * 12;
    const d = 10 + rng() * 12;
    if (onRoad(x, z, Math.max(w, d) * 0.7)) return;
    building(x, z, w, 5 + rng() * 11, d, (rng() * 4) | 0);
  }, { keepClear: keep, bound: 318, margin: 5 });

  // mobil terbengkalai & puing
  const cars = [];
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));
  scatter(0, 0, 30, 320, 40, (x, z, rng) => {
    if (!onRoad(x, z, -4) || onRoad(x, z, -9)) return;
    cars.push({ x, y: 0, z, sx: 4.2, sy: 1.5, sz: 1.9, ry: rng() * 3 });
  }, { keepClear: keep, bound: 318 });
  if (cars.length) instanced(unit, mat(0x4b4f55, { roughness: 0.7 }), cars);
  void decor;
  return kit.finish();
}
