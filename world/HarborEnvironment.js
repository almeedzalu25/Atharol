import { createKit } from './EnvKit.js';

export const HARBOR_BOUND = 335;

export function buildHarborEnvironment(collision, seed, bases) {
  const kit = createKit(collision, {
    seed,
    name: 'HarborEnvironment',
    palette: { walls: [0x6a6e72, 0x5c6064, 0x7a7e80, 0x4e5254], wallBase: '#65696c', glass: '#3a4a55', roof: 0x3e4244, concrete: 0x7a7e80 },
  });
  const { THREE, solid, building, cylinder, instanced, flat, groundMat, mat, scatter } = kit;
  const B = (k) => bases.find((b) => b.kind === k);
  const centers = bases.map((b) => [b.x, b.z]);
  const asphalt = groundMat(0x3a3c3e, 1, -2);
  const crates = mat(0x5a5648);
  const metal = mat(0x4a5258, { roughness: 0.6, metalness: 0.4 });
  const sea = mat(0x2f5a6e, { roughness: 0.15, metalness: 0.25 });
  const ctr = [mat(0x8a3a2a), mat(0x2f5a8a), mat(0x6a7a3a), mat(0x8a7a2a)];

  flat(0, 330, 700, 60, sea, 0.04, 0); // laut di utara tidak dipakai; sisi barat daya dermaga
  flat(-330, -20, 60, 700, sea, 0.04, 0);
  for (const [x0, z0, x1, z1] of [[0, 270, 0, -285], [-170, 140, 170, 120], [-170, -40, 160, -60], [-150, -200, 150, -200]]) {
    flat((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 10, asphalt, 0.03, -Math.atan2(z1 - z0, x1 - x0));
  }

  const row = (cx, cz, n, dx, dz, h = 2.6) => {
    for (let i = 0; i < n; i++) solid(cx + i * dx, cz + i * dz, dx ? 6.4 : 2.6, h, dx ? 2.6 : 6.4, ctr[i % ctr.length]);
  };

  {
    const b = B('camp');
    building(b.x - 24, b.z + 4, 14, 5, 10, 2);
    building(b.x + 24, b.z - 2, 12, 4.5, 9, 2);
    for (const x of [-14, 14]) solid(b.x + x, b.z - 26, 9, 1.4, 1.4, mat(0x7a7e80));
    solid(b.x + 16, b.z + 20, 2.2, 1.3, 2.2, crates);
  }
  {
    const b = B('warehouse');
    building(b.x - 16, b.z - 8, 28, 8, 16, 2);
    building(b.x + 22, b.z + 14, 14, 5, 10, 1);
    solid(b.x - 6, b.z + 18, 3.6, 1.8, 3.6, crates);
    solid(b.x + 26, b.z - 10, 2.2, 1.3, 2.2, crates);
  }
  {
    const b = B('ferry');
    building(b.x - 6, b.z - 12, 22, 6, 12, 0);
    solid(b.x + 24, b.z + 2, 30, 0.6, 6, mat(0x5a4a34)); // dermaga kayu
    building(b.x - 24, b.z + 18, 12, 4.4, 8, 3);
    solid(b.x + 6, b.z + 20, 2.2, 1.3, 2.2, crates);
  }
  {
    const b = B('containers');
    row(b.x - 28, b.z - 12, 6, 7.2, 0, 5.2);
    row(b.x - 28, b.z + 6, 6, 7.2, 0, 2.6);
    row(b.x - 28, b.z + 24, 5, 7.2, 0, 2.6);
    building(b.x + 22, b.z - 10, 12, 4.6, 8, 2);
  }
  {
    const b = B('refinery');
    for (const [dx, dz] of [[-20, -8], [0, -12], [20, -8]]) cylinder(b.x + dx, b.z + dz, 6.4, 12, metal);
    cylinder(b.x - 4, b.z + 20, 1.8, 26, metal);
    building(b.x + 22, b.z + 16, 16, 5, 10, 0);
    solid(b.x - 24, b.z + 14, 3.6, 1.8, 3.6, crates);
  }
  {
    const b = B('crane');
    for (const sx of [-1, 1]) solid(b.x + sx * 14, b.z - 6, 2.4, 26, 2.4, metal);
    solid(b.x, b.z - 6, 34, 2, 2.4, metal, 26);
    building(b.x - 4, b.z + 22, 16, 5, 9, 0);
    solid(b.x + 20, b.z + 10, 3.6, 1.8, 3.6, crates);
  }
  {
    const b = B('bunker');
    solid(b.x - 16, b.z - 8, 14, 4, 10, mat(0x6a6c68));
    solid(b.x + 16, b.z - 8, 14, 4, 10, mat(0x6a6c68));
    solid(b.x, b.z - 14, 18, 4, 3, mat(0x6a6c68));
    building(b.x + 4, b.z + 24, 14, 5, 9, 1);
    solid(b.x - 10, b.z + 14, 2.2, 1.3, 2.2, crates);
  }
  {
    const b = B('hq');
    const S = 60;
    const h = S / 2;
    const wall = mat(0x585c5e, { roughness: 1 });
    solid(b.x, b.z - h, S + 2, 6.5, 2.4, wall);
    solid(b.x - h + 11, b.z + h, 22, 6.5, 2.4, wall);
    solid(b.x + h - 11, b.z + h, 22, 6.5, 2.4, wall);
    solid(b.x - h, b.z, 2.4, 6.5, S, wall);
    solid(b.x + h, b.z, 2.4, 6.5, S, wall);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(b.x + sx * h, b.z + sz * h, 6, 12, 6, mat(0x3e4244));
    building(b.x, b.z - 14, 24, 16, 16, 0);
    building(b.x - 20, b.z + 14, 12, 5, 9, 2);
    building(b.x + 20, b.z + 14, 12, 5, 9, 2);
    for (const [dx, dz] of [[-6, 8], [6, 8], [-12, -28], [12, -28]]) solid(b.x + dx, b.z + dz, 2.2, 1.3, 2.2, crates);
  }

  const keep = centers.map(([x, z]) => [x, z, 50]);
  const stacks = [];
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));
  scatter(0, 0, 30, 300, 36, (x, z, rng) => {
    if (x < -250) return;
    stacks.push({ x, y: 0, z, sx: 6.4, sy: 2.6, sz: 2.6, ry: rng() < 0.5 ? 0 : Math.PI / 2 });
  }, { keepClear: keep, bound: 300, margin: 4 });
  if (stacks.length) instanced(unit, ctr[0], stacks);
  const lamps = [];
  scatter(0, 0, 30, 300, 24, (x, z) => lamps.push({ x, y: 0, z, sx: 0.5, sy: 8, sz: 0.5 }), { keepClear: keep, bound: 300 });
  if (lamps.length) instanced(unit, metal, lamps);
  return kit.finish();
}
