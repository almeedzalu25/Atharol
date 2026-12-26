import { createKit } from './EnvKit.js';

export const PORT_BOUND = 335;

/** Rute konvoi (garis lurus antarsimpul; dermaga selatan -> dermaga evakuasi). */
export const PORT_ROUTE = [
  [0, 245],
  [0, 150],
  [-120, 150],
  [-120, 40],
  [60, 40],
  [60, -80],
  [-60, -80],
  [-60, -200],
  [0, -250],
  [0, -276],
];

const distToRoute = (x, z) => {
  let bd = Infinity;
  for (let i = 1; i < PORT_ROUTE.length; i++) {
    const [ax, az] = PORT_ROUTE[i - 1];
    const [bx, bz] = PORT_ROUTE[i];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    bd = Math.min(bd, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return bd;
};
export const routeClearance = distToRoute;

export function buildPortEnvironment(collision, seed, bases) {
  const kit = createKit(collision, {
    seed,
    name: 'PortEnvironment',
    palette: { walls: [0x5a6a58, 0x4c5a4a, 0x6e5a48, 0x3e4a44], wallBase: '#6a7868', glass: '#d9b866', roof: 0x2a332e, concrete: 0x4e564f },
  });
  const { THREE, solid, decor, building, cylinder, instanced, flat, disc, groundMat, mat, scatter } = kit;
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));
  const B = Object.fromEntries(bases.map((b) => [b.kind, b]));
  const centers = bases.map((b) => [b.x, b.z]);

  const road = groundMat(0x16181c, 1, -2);
  const lane = groundMat(0x8a8466, 1, -3);
  const water = mat(0x0a1a2c, { roughness: 0.15, metalness: 0.3 });
  const metal = mat(0x4a525a, { roughness: 0.55, metalness: 0.4 });
  const crates = mat(0x5a4a34);
  const lamp = mat(0xffd488, { emissive: 0xffb050, emissiveIntensity: 2.2 });
  const contColors = [0x7c2a22, 0x23466b, 0x9a6a1f, 0x2e5a3a, 0x555a60];
  const contMat = mat(0xffffff);
  const contGeo = unit;

  // ---- Jalan: ruas rute + sambungan ----
  for (let i = 1; i < PORT_ROUTE.length; i++) {
    const [ax, az] = PORT_ROUTE[i - 1];
    const [bx, bz] = PORT_ROUTE[i];
    const len = Math.hypot(bx - ax, bz - az);
    const rot = -Math.atan2(bz - az, bx - ax);
    flat((ax + bx) / 2, (az + bz) / 2, len + 10, 12, road, 0.03, rot);
    flat((ax + bx) / 2, (az + bz) / 2, len, 0.35, lane, 0.04, rot);
    disc(bx, bz, 8, road, 0.031);
  }
  disc(PORT_ROUTE[0][0], PORT_ROUTE[0][1], 8, road, 0.031);

  // ---- Laut di utara, dinding dermaga pembatas ----
  flat(0, -392, 1000, 150, water, 0.01);
  for (let x = -330; x <= 330; x += 22) solid(x, -314, 20, 4.2, 4, mat(contColors[((x / 22) | 0) & 3 ? 4 : 0]));
  // kapal evakuasi di perairan
  decor(0, -350, 22, 9, 70, mat(0x30363e), 0);
  decor(0, -350, 14, 6, 20, mat(0x6d7580), 9);
  decor(0, -350, 3, 8, 3, mat(0x7c2a22), 15);

  // ---- 1. Dermaga Selatan (rumah) ----
  {
    const b = B.dock;
    building(b.x - 34, b.z + 6, 26, 8, 14, 0); // gudang
    building(b.x + 36, b.z - 6, 22, 7, 12, 1);
    for (let i = 0; i < 4; i++) solid(b.x - 22 + i * 8, b.z + 26, 6, 2.6, 2.4, mat(contColors[i]));
    solid(b.x + 18, b.z + 20, 2.2, 1.3, 2.2, crates);
    cylinder(b.x - 18, b.z - 18, 0.5, 9, metal);
    // truk konvoi menunggu di jalan: tanpa objek di x in [-8,8]
  }

  // ---- 2. Gudang Kontainer Brevan ----
  {
    const b = B.yard;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) solid(b.x + 20 + c * 7.4, b.z - 4 + r * 4.4 - 6, 7, 2.6, 4, mat(contColors[(r + c) % 5]));
    solid(b.x + 24, b.z - 8, 7, 2.6, 4, mat(contColors[2]), 2.6);
    building(b.x - 30, b.z + 32, 22, 9, 14, 2);
    building(b.x + 34, b.z + 30, 18, 6, 12, 1);
    solid(b.x - 16, b.z + 12, 2.2, 1.4, 2.2, crates);
    cylinder(b.x + 14, b.z + 22, 0.5, 9, metal);
  }

  // ---- 3. Pasar Ikan Selmar ----
  {
    const b = B.market;
    building(b.x - 28, b.z, 14, 6, 16, 3);
    building(b.x + 30, b.z + 14, 14, 7, 12, 0);
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      solid(b.x + side * 16, b.z - 22 + Math.floor(i / 2) * 16, 5, 2.4, 3.4, mat([0x7a2c2c, 0x2c5a7a, 0x7a6a2c][i % 3]));
    }
    solid(b.x + 18, b.z + 34, 2.2, 1.3, 2.2, crates);
  }

  // ---- 4. Depot Bahan Bakar Tarn ----
  {
    const b = B.fuel;
    for (const [dx, dz] of [[26, -14], [26, 8], [44, -14], [44, 8]]) cylinder(b.x + dx, b.z + dz, 5, 9, mat(0x6a6f76, { metalness: 0.3 }));
    building(b.x - 28, b.z - 6, 16, 5, 11, 1);
    solid(b.x + 18, b.z + 30, 24, 1.2, 1.2, metal);
    solid(b.x - 16, b.z + 22, 2.2, 1.3, 2.2, crates);
    solid(b.x + 40, b.z + 34, 2.2, 1.3, 2.2, crates);
  }

  // ---- 5. Markas Polisi Pelabuhan Kordal ----
  {
    const b = B.police;
    building(b.x, b.z - 24, 34, 8, 16, 0);
    building(b.x + 34, b.z + 24, 16, 5, 12, 3);
    solid(b.x - 24, b.z + 20, 3, 1.4, 14, mat(0x70757c)); // barikade
    solid(b.x + 18, b.z + 18, 14, 1.4, 3, mat(0x70757c));
    solid(b.x - 34, b.z - 6, 2.2, 1.3, 2.2, crates);
  }

  // ---- 6. Galangan Derek Vessa ----
  {
    const b = B.crane;
    for (const dx of [-26, 26]) solid(b.x + dx, b.z + 2, 2.6, 26, 2.6, metal);
    decor(b.x, b.z + 2, 56, 2.4, 3.4, metal, 26);
    for (let i = 0; i < 5; i++) solid(b.x + 34 + (i % 2) * 7.4, b.z - 20 + Math.floor(i / 2) * 5, 7, 2.6, 4, mat(contColors[i]));
    building(b.x - 40, b.z - 16, 16, 6, 12, 2);
    solid(b.x + 22, b.z + 26, 2.2, 1.3, 2.2, crates);
  }

  // ---- 7. Menara Kontrol Halden ----
  {
    const b = B.tower;
    cylinder(b.x - 14, b.z - 18, 3, 22, mat(0x646b74));
    decor(b.x - 14, b.z - 18, 8, 3, 8, mat(0x2a4458), 22);
    building(b.x - 30, b.z - 14, 18, 5, 12, 1);
    building(b.x + 20, b.z + 14, 14, 6, 10, 0);
    solid(b.x + 24, b.z - 4, 2.2, 1.3, 2.2, crates);
  }

  // ---- 8. Dermaga Evakuasi ----
  {
    const b = B.quay;
    for (const dx of [-34, 34]) solid(b.x + dx, b.z - 6, 2.8, 24, 2.8, metal);
    decor(b.x, b.z - 6, 72, 2, 3, metal, 24);
    building(b.x - 28, b.z + 12, 18, 6, 12, 3);
    building(b.x + 30, b.z + 14, 16, 6, 12, 2);
    for (let i = 0; i < 4; i++) solid(b.x + (i % 2 ? 18 : -18) + (i > 1 ? 8 : 0), b.z - 22 + (i % 2) * 6, 7, 2.6, 4, mat(contColors[i]));
    solid(b.x - 12, b.z + 22, 2.2, 1.3, 2.2, crates);
  }

  // ---- Blok kota (gedung) di sela jalan ----
  const keep = centers.map(([x, z]) => [x, z, 52]);
  const bldgs = [];
  scatter(0, 0, 40, 320, 150, (x, z, rng) => {
    if (distToRoute(x, z) < 30 || z < -296) return;
    const w = 10 + rng() * 12;
    const d = 10 + rng() * 12;
    const h = 8 + rng() * 26;
    building(x, z, w, h, d, (rng() * 4) | 0);
    bldgs.push([x, z]);
  }, { keepClear: keep, bound: 325, margin: 7 });

  // ---- Peti & tong di jalan (penutup), lampu jalan ----
  const lamps = [];
  const cover = [];
  const coverGeo = unit;
  scatter(0, 0, 20, 320, 90, (x, z, rng) => {
    const dr = distToRoute(x, z);
    if (dr < 12 || dr > 60) return;
    const s = 1.4 + rng() * 1.4;
    cover.push({ x, y: 0, z, sx: s * 1.5, sy: s, sz: s, ry: rng() * 3, color: contColors[(rng() * 5) | 0] });
  }, { keepClear: keep, bound: 328 });
  if (cover.length) instanced(coverGeo, contMat, cover);
  for (let s = 0; s < PORT_ROUTE.length - 1; s++) {
    const [ax, az] = PORT_ROUTE[s];
    const [bx, bz] = PORT_ROUTE[s + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / len;
    const nz = (bx - ax) / len;
    for (let t = 12; t < len - 6; t += 30) {
      const x = ax + ((bx - ax) * t) / len + nx * 8;
      const z = az + ((bz - az) * t) / len + nz * 8;
      if (centers.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 13)) continue;
      lamps.push({ x, z });
    }
  }
  const poles = lamps.map((l) => ({ x: l.x, y: 0, z: l.z, sx: 0.3, sy: 7, sz: 0.3, collide: false }));
  const heads = lamps.map((l) => ({ x: l.x, y: 6.9, z: l.z, sx: 1.2, sy: 0.35, sz: 0.6, collide: false }));
  if (poles.length) {
    instanced(unit, metal, poles, false);
    instanced(unit, lamp, heads, false);
  }
  kit.lamps = lamps;

  // ---- Cakrawala: siluet gedung jauh di luar batas (tanpa collider) ----
  const sky = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    if (Math.sin(a) < -0.55) continue; // sisi laut dibiarkan terbuka
    const r = 380 + kit.rng() * 70;
    const h = 30 + kit.rng() * 70;
    sky.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, sx: 30 + kit.rng() * 30, sy: h, sz: 30 + kit.rng() * 30, ry: kit.rng() * 3, collide: false });
  }
  instanced(unit, mat(0x1a2030, { roughness: 1 }), sky, false);

  return kit.finish();
}
