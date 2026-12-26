import { createKit } from './EnvKit.js';

export const DESERT_BOUND = 335;

// ---------- Tata letak murni Pangkalan Udara Karrak (rumah pemain, dipertahankan di Misi 2) ----------

export function airbaseLayout(cx, cz) {
  const T = 2;
  const H = 4.5; // tinggi tembok
  const TH = 9; // tinggi menara
  const TS = 3.5;
  const walls = [
    { x: cx - 30.375, z: cz - 40, w: 39.25, d: T }, // utara kiri
    { x: cx + 30.375, z: cz - 40, w: 39.25, d: T }, // utara kanan (gerbang utama di antara menara)
    { x: cx - 11, z: cz + 40, w: 78, d: T }, // selatan
    { x: cx + 46, z: cz + 40, w: 8, d: T }, // selatan kanan (gerbang belakang di antara x=28..42)
    { x: cx + 50, z: cz, w: T, d: 80 },
    { x: cx - 50, z: cz, w: T, d: 80 },
  ];
  const towers = [
    { x: cx - 50, z: cz - 40, yaw: Math.PI / 4 },
    { x: cx + 50, z: cz - 40, yaw: -Math.PI / 4 },
    { x: cx - 50, z: cz + 40, yaw: (3 * Math.PI) / 4 },
    { x: cx + 50, z: cz + 40, yaw: (-3 * Math.PI) / 4 },
    { x: cx - 9, z: cz - 40, yaw: 0 },
    { x: cx + 9, z: cz - 40, yaw: 0 },
  ].map((t) => ({ ...t, s: TS, h: TH }));
  const barriers = [
    { x: cx - 5, z: cz - 36, w: 4, d: 1, h: 1.2 },
    { x: cx + 5, z: cz - 36, w: 4, d: 1, h: 1.2 },
  ];
  const posts = [];
  for (const x of [-42, -34, -26, -18, 18, 26, 34, 42]) posts.push({ x: cx + x, z: cz - 40, y: H, yaw: 0, kind: 'rifle' });
  for (const z of [-24, -8, 8, 24]) {
    posts.push({ x: cx + 50, z: cz + z, y: H, yaw: -Math.PI / 2, kind: 'rifle' });
    posts.push({ x: cx - 50, z: cz + z, y: H, yaw: Math.PI / 2, kind: 'rifle' });
  }
  for (const x of [-12, -8, 8, 12]) posts.push({ x: cx + x, z: cz - 33, y: 0, yaw: 0, kind: 'rifle' });
  for (const x of [31, 39]) posts.push({ x: cx + x, z: cz + 34, y: 0, yaw: Math.PI, kind: 'rifle' });
  for (const t of towers) posts.push({ x: t.x, z: t.z, y: t.h, yaw: t.yaw, kind: 'sniper' });
  return { walls, towers, barriers, posts, wallH: H, thick: T };
}

export const desertPosts = (cx, cz) => airbaseLayout(cx, cz).posts;

export const DESERT_TRACKS = [
  [0, -268, 0, 188, 9],
  [-195, 150, 0, 150, 8],
  [0, 150, 205, 150, 8],
  [-55, 20, 0, 20, 7],
  [0, 20, 245, 20, 8],
  [-245, -80, 0, -80, 8],
  [0, -150, 75, -150, 8],
];

// ---------- Pembangun ----------

export function buildDesertEnvironment(collision, seed, bases) {
  const kit = createKit(collision, {
    seed,
    name: 'DesertEnvironment',
    palette: { walls: [0xb8704a, 0xa65f3d, 0xc98660, 0x8f5238], wallBase: '#d19a74', glass: '#2e2420', roof: 0x7a4a34, concrete: 0xa08a78 },
  });
  const { THREE, solid, decor, building, cylinder, instanced, flat, disc, groundMat, mat, scatter } = kit;
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));

  const road = groundMat(0x6a5f4c, 1, -2);
  const asphalt = groundMat(0x3b3a38, 1, -3);
  const stone = mat(0xb4a27c, { roughness: 1 });
  const darkStone = mat(0x8c7a5c, { roughness: 1 });
  const metal = mat(0x6c6a66, { roughness: 0.55, metalness: 0.35 });
  const rust = mat(0x8a4a2a, { roughness: 0.8, metalness: 0.2 });
  const tankMat = mat(0xc9c2b0, { roughness: 0.6, metalness: 0.2 });
  const cratesMat = mat(0x8a7448);
  const wood = mat(0x6e5236);
  const water = mat(0x2f8aa0, { roughness: 0.25 });
  const contColors = [0xa23a2a, 0x2f5d8a, 0xc9892b, 0x3f7a4a];
  const B = Object.fromEntries(bases.map((b) => [b.kind, b]));
  const centers = bases.map((b) => [b.x, b.z]);

  // ---- Bercak pasir dua warna & jalur ----
  const patchA = groundMat(0xd6bf8a, 1, -1);
  const patchB = groundMat(0xb99d68, 1, -1);
  for (let i = 0; i < 40; i++) {
    const a = kit.rng() * Math.PI * 2;
    const r = 20 + kit.rng() * 300;
    disc(Math.cos(a) * r, Math.sin(a) * r, 8 + kit.rng() * 22, i % 2 ? patchA : patchB, 0.012 + (i % 2) * 0.002);
  }
  for (const [x0, z0, x1, z1, w] of DESERT_TRACKS) flat((x0 + x1) / 2, (z0 + z1) / 2, Math.max(Math.abs(x1 - x0), w), Math.max(Math.abs(z1 - z0), w), road, 0.03);

  // ---- 1. Pangkalan Udara Karrak (rumah pemain) ----
  {
    const b = B.airbase;
    const L = airbaseLayout(b.x, b.z);
    for (const w of L.walls) solid(w.x, w.z, w.w, L.wallH, w.d, stone);
    for (const t of L.towers) {
      solid(t.x, t.z, t.s, t.h, t.s, darkStone);
      decor(t.x, t.z, t.s + 1.4, 0.4, t.s + 1.4, darkStone, t.h);
    }
    for (const br of L.barriers) solid(br.x, br.z, br.w, br.h, br.d, mat(0x9a9a94));
    building(b.x - 30, b.z - 8, 24, 10, 16, 0); // hanggar
    building(b.x - 30, b.z + 14, 24, 10, 16, 0);
    building(b.x + 2, b.z + 10, 18, 5, 10, 2); // markas
    cylinder(b.x + 22, b.z - 5, 2.6, 14, tankMat); // menara kontrol
    decor(b.x + 22, b.z - 5, 7, 1.8, 7, mat(0x35505c), 14);
    cylinder(b.x + 32, b.z + 18, 4.2, 6, tankMat); // tangki bahan bakar
    cylinder(b.x + 41, b.z + 18, 4.2, 6, tankMat);
    solid(b.x + 12, b.z - 20, 2, 1.4, 2, cratesMat);
    solid(b.x - 4, b.z - 24, 2.2, 1.3, 2.2, cratesMat);
    flat(b.x, b.z + 76, 170, 18, asphalt, 0.04); // landasan
    flat(b.x + 80, b.z + 10, 16, 140, asphalt, 0.04); // taxiway
  }

  // ---- 2. Kilang Minyak Dhurran ----
  {
    const b = B.refinery;
    [[-18, -12], [-4, -12], [10, -12], [-18, 8], [-4, 8], [10, 8]].forEach(([dx, dz]) => cylinder(b.x + dx, b.z + dz, 5, 9, tankMat));
    solid(b.x + 2, b.z - 26, 40, 1.2, 2, rust); // rak pipa
    solid(b.x + 2, b.z + 24, 40, 1.2, 2, rust);
    cylinder(b.x + 28, b.z - 6, 0.9, 26, metal); // cerobong api
    building(b.x - 36, b.z + 4, 14, 5, 12, 1); // ruang kontrol
    solid(b.x + 24, b.z + 12, 2.4, 1.4, 2.4, cratesMat);
  }

  // ---- 3. Tambang Sabrak ----
  {
    const b = B.mine;
    disc(b.x - 6, b.z + 4, 24, groundMat(0x4a3f33, 1, -2), 0.03); // lubang tambang (hiasan datar)
    building(b.x + 24, b.z - 10, 16, 6, 12, 2);
    building(b.x + 22, b.z + 16, 14, 5, 10, 2);
    solid(b.x - 4, b.z - 30, 36, 3, 3, metal); // ban berjalan
    [[-28, -20], [-22, 18], [14, 28]].forEach(([dx, dz]) => solid(b.x + dx, b.z + dz, 7, 3, 7, darkStone)); // tumpukan bijih
    instanced(unit, mat(0xffffff), [0, 1].map((i) => ({ x: b.x + 36, y: 0, z: b.z + 30 + i * 4, sx: 6, sy: 2.6, sz: 2.4, color: contColors[i] })));
  }

  // ---- 4. Oasis Qarun ----
  {
    const b = B.oasis;
    disc(b.x, b.z, 14, water, 0.025);
    const houses = [[-26, -10], [-14, -24], [14, -22], [26, -6], [24, 16], [8, 26], [-12, 24], [-28, 12]];
    houses.forEach(([dx, dz], i) => building(b.x + dx, b.z + dz, 7, 3.6, 7, i));
    [[-4, -30], [6, -32], [-34, 0]].forEach(([dx, dz]) => decor(b.x + dx, b.z + dz, 4, 0.3, 3, mat(0xa83a2a), 2.4)); // lapak pasar
  }

  // ---- 5. Pos Benteng Hamra ----
  {
    const b = B.fort;
    const S = 48;
    const h = S / 2;
    solid(b.x, b.z - h, S + 2, 5, 2, stone);
    solid(b.x, b.z + h, S + 2, 5, 2, stone);
    solid(b.x - h, b.z, 2, 5, S, stone);
    solid(b.x + h, b.z, 2, 5, S, stone);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(b.x + sx * h, b.z + sz * h, 4, 9, 4, darkStone);
    building(b.x, b.z - 12, 18, 8, 14, 0);
    building(b.x - 14, b.z + 12, 10, 4, 8, 2);
    solid(b.x + 12, b.z + 12, 2, 1.4, 2, cratesMat);
  }

  // ---- 6. Stasiun Radar Zeheb ----
  {
    const b = B.radar;
    building(b.x - 14, b.z + 6, 16, 5, 12, 1);
    building(b.x + 14, b.z + 12, 12, 4, 10, 1);
    cylinder(b.x + 2, b.z - 10, 2, 16, metal);
    const dish = decor(b.x + 2, b.z - 10, 13, 0.6, 13, metal, 16);
    dish.rotation.x = 0.4;
    dish.updateMatrix();
    instanced(unit, mat(0x6f6a5e), [[-30, -20, 24, 1.0], [-30, 24, 24, 1.0], [-6, -20, 24, 1.0], [-6, 24, 24, 1.0]].map(([dx, dz, w, h]) => ({ x: b.x + dx + w / 2 - 12, y: 0, z: b.z + dz, sx: w, sy: h + 1.2, sz: 0.8 })));
  }

  // ---- 7. Depot Kereta Kharat ----
  {
    const b = B.railyard;
    for (const dz of [-8, 0, 8]) flat(b.x, b.z + dz, 90, 1.6, groundMat(0x2a2623, 1, -3), 0.045); // rel
    instanced(unit, mat(0xffffff), [...Array(8)].map((_, i) => ({ x: b.x - 36 + (i % 4) * 16, y: 0, z: b.z - 8 + Math.floor(i / 4) * 16, sx: 14, sy: 3.4, sz: 3, color: contColors[i % 4] })));
    building(b.x + 2, b.z - 26, 26, 8, 14, 3);
    cylinder(b.x - 30, b.z + 26, 3, 11, rust); // menara air
    decor(b.x - 30, b.z + 26, 8, 1, 8, rust, 11);
    solid(b.x + 34, b.z + 20, 2.2, 1.4, 2.2, cratesMat);
  }

  // ---- 8. Benteng Malkhet (markas akhir) ----
  {
    const b = B.citadel;
    const S = 76;
    const h = S / 2;
    const WH = 7;
    solid(b.x, b.z - h, S + 2, WH, 2.4, stone);
    solid(b.x, b.z + h, S + 2, WH, 2.4, stone);
    solid(b.x - h, b.z, 2.4, WH, S, stone);
    solid(b.x + h, b.z, 2.4, WH, S, stone);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(b.x + sx * h, b.z + sz * h, 6, 13, 6, darkStone);
    building(b.x, b.z - 18, 24, 18, 20, 0);
    building(b.x - 24, b.z + 18, 14, 5, 10, 2);
    building(b.x + 24, b.z + 18, 14, 5, 10, 2);
    for (const [dx, dz] of [[-8, 20], [8, 20], [-14, -30], [14, -30]]) solid(b.x + dx, b.z + dz, 2.2, 1.4, 2.2, cratesMat);
  }

  // ---- Batu besar (ber-collider) dan semak kering ----
  const keep = centers.map(([x, z]) => [x, z, 50]);
  const onTrack = (x, z) => DESERT_TRACKS.some(([x0, z0, x1, z1, w]) => x > Math.min(x0, x1) - w && x < Math.max(x0, x1) + w && z > Math.min(z0, z1) - w && z < Math.max(z0, z1) + w);
  const rocks = [];
  const scrub = [];
  const rockGeo = kit.own(new THREE.IcosahedronGeometry(0.5, 0));
  scatter(0, 0, 40, 320, 120, (x, z, rng) => {
    if (onTrack(x, z)) return;
    const s = 1.6 + rng() * 3.4;
    rocks.push({ x, y: 0, z, sx: s * 1.3, sy: s * (0.8 + rng() * 0.6), sz: s, ry: rng() * 3 });
  }, { keepClear: keep, bound: 328 });
  scatter(0, 0, 30, 330, 80, (x, z, rng) => {
    if (onTrack(x, z)) return;
    const s = 0.8 + rng() * 1.1;
    scrub.push({ x, y: 0, z, sx: s * 1.4, sy: s * 0.8, sz: s, ry: rng() * 3, collide: false });
  }, { keepClear: keep, bound: 330 });
  if (rocks.length) instanced(rockGeo, mat(0x9a8462, { flatShading: true }), rocks);
  if (scrub.length) instanced(rockGeo, mat(0x7a7a42, { flatShading: true }), scrub, false);

  // ---- Cakrawala: bukit pasir & mesa di luar batas bermain (tanpa collider) ----
  const dunes = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + kit.rng() * 0.15;
    const r = 395 + kit.rng() * 60;
    const s = 50 + kit.rng() * 60;
    dunes.push({ x: Math.cos(a) * r, y: -2, z: Math.sin(a) * r, sx: s * 1.6, sy: 14 + kit.rng() * 22, sz: s, ry: a, collide: false });
  }
  instanced(kit.own(new THREE.SphereGeometry(0.5, 12, 8)), mat(0xcdb27a, { roughness: 1 }), dunes, false);
  const mesas = [];
  for (let i = 0; i < 9; i++) {
    const a = kit.rng() * Math.PI * 2;
    const r = 430 + kit.rng() * 30;
    mesas.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, sx: 40 + kit.rng() * 40, sy: 30 + kit.rng() * 30, sz: 30 + kit.rng() * 30, ry: kit.rng() * 3, collide: false });
  }
  instanced(unit, mat(0x9b6e48, { roughness: 1 }), mesas, false);

  return kit.finish();
}
