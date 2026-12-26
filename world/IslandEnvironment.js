import { createKit } from './EnvKit.js';

/** Batas bermain pulau (sama dengan halfBound peta). */
export const ISLAND_BOUND = 335;

// ---------- Tata letak murni (dipakai juga untuk pos garnisun) ----------

/** Pantai Pendaratan Alpha: pangkalan pemain di pantai selatan; musuh datang dari utara, timur, barat. */
export function beachheadLayout(cx, cz) {
  const sandbags = [];
  for (const x of [-28, -24, -20, -16, -12, -8, 8, 12, 16, 20, 24, 28]) sandbags.push({ x: cx + x, z: cz - 19, w: 4, d: 1.2, h: 1.1 });
  const pillboxes = [
    { x: cx - 15, z: cz - 13, w: 6, d: 5, h: 2.6 },
    { x: cx + 15, z: cz - 13, w: 6, d: 5, h: 2.6 },
  ];
  const towers = [
    { x: cx - 26, z: cz - 8, s: 3, h: 6.5 },
    { x: cx + 26, z: cz - 8, s: 3, h: 6.5 },
  ];
  const posts = [];
  for (const x of [-27, -22, -9, -5, 5, 9, 22, 27]) posts.push({ x: cx + x, z: cz - 16.8, y: 0, yaw: 0, kind: 'rifle' });
  for (const p of pillboxes) for (const dx of [-1.5, 1.5]) posts.push({ x: p.x + dx, z: p.z, y: p.h, yaw: 0, kind: 'rifle' });
  for (const t of towers) posts.push({ x: t.x, z: t.z, y: t.h, yaw: 0, kind: 'sniper' });
  return { sandbags, pillboxes, towers, posts };
}

export const islandPosts = (cx, cz) => beachheadLayout(cx, cz).posts;

/** Jalur tanah (persegi datar): [x0, z0, x1, z1, lebar]. */
export const ISLAND_TRACKS = [
  [0, -232, 0, 252, 8],
  [-40, 105, 170, 105, 7],
  [170, 105, 170, 160, 6],
  [-185, 190, 0, 190, 7],
  [0, -100, 105, -100, 7],
  [0, -20, 262, -20, 7],
  [-245, -60, 0, -60, 7],
];

// ---------- Pembangun ----------

export function buildIslandEnvironment(collision, seed, bases) {
  const kit = createKit(collision, {
    seed,
    name: 'IslandEnvironment',
    palette: { walls: [0xe8a78a, 0x8fc4c0, 0xe6cf8a, 0xc87a6a], wallBase: '#f1d7bd', glass: '#2b4a5c', roof: 0x8a4a3a, concrete: 0x9a9c97 },
  });
  const { THREE, solid, decor, building, cylinder, instanced, flat, disc, groundMat, mat, scatter } = kit;
  const unit = kit.own(new THREE.BoxGeometry(1, 1, 1));

  const sand = mat(0xdccb97, { roughness: 1 });
  const dirt = groundMat(0x8d7a55, 1, -2);
  const wood = mat(0x7a5a38);
  const sandbagMat = mat(0xb9a678);
  const darkConcrete = mat(0x6f726e);
  const tent = mat(0x5f6e4a);
  const metal = mat(0x5a6168, { roughness: 0.6, metalness: 0.3 });
  const thatch = mat(0xa58f55);
  const water = mat(0x2d7f9a, { roughness: 0.25, metalness: 0.1 });
  const cratesMat = mat(0x8a7a52);
  const contColors = [0xa23a2a, 0x2f5d8a, 0xc9892b, 0x3f7a4a];

  const B = Object.fromEntries(bases.map((b) => [b.kind, b]));
  const centers = bases.map((b) => [b.x, b.z]);

  // ---- Laut & pantai ----
  const ocean = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(3200, 3200).rotateX(-Math.PI / 2)), water);
  ocean.position.y = -0.4;
  ocean.matrixAutoUpdate = false;
  ocean.updateMatrix();
  kit.group.add(ocean);
  const beach = groundMat(0xe0d2a0, 1, -1);
  for (const [cx, cz, w, d] of [
    [0, -325, 700, 50],
    [0, 325, 700, 50],
    [-325, 0, 50, 600],
    [325, 0, 50, 600],
  ])
    flat(cx, cz, w, d, beach, 0.01);
  const foam = groundMat(0xf4fbff, 0.8, -1);
  for (const [cx, cz, w, d] of [
    [0, -353, 720, 6],
    [0, 353, 720, 6],
    [-353, 0, 6, 720],
    [353, 0, 6, 720],
  ])
    flat(cx, cz, w, d, foam, -0.3);

  // ---- Jalur tanah ----
  for (const [x0, z0, x1, z1, w] of ISLAND_TRACKS) flat((x0 + x1) / 2, (z0 + z1) / 2, Math.max(Math.abs(x1 - x0), w), Math.max(Math.abs(z1 - z0), w), dirt, 0.03);

  // ---- 1. Pantai Pendaratan (rumah pemain) ----
  {
    const b = B.beachhead;
    const L = beachheadLayout(b.x, b.z);
    instanced(unit, sandbagMat, L.sandbags.map((s) => ({ x: s.x, y: 0, z: s.z, sx: s.w, sy: s.h, sz: s.d })));
    for (const p of L.pillboxes) solid(p.x, p.z, p.w, p.h, p.d, darkConcrete);
    for (const t of L.towers) {
      solid(t.x, t.z, t.s, t.h, t.s, wood);
      decor(t.x, t.z, t.s + 1, 0.4, t.s + 1, wood, t.h);
    }
    solid(b.x, b.z + 9, 14, 3.4, 8, tent);
    decor(b.x, b.z + 9, 15, 0.3, 9, mat(0x4a5a3a), 3.4);
    instanced(unit, mat(0xffffff), [[30, 8, 0], [30, 12, 0], [34, 8, 0.3], [34, 12, 0]].map(([dx, dz, ry], i) => ({ x: b.x + dx, y: 0, z: b.z + dz, sx: 6, sy: 2.6, sz: 2.4, ry, color: contColors[i % 4] })));
    solid(b.x - 30, b.z + 36, 8, 2.4, 22, mat(0x55606a)); // kapal pendarat di pantai
    solid(b.x + 16, b.z + 22, 3, 1.4, 3, cratesMat);
    solid(b.x - 14, b.z + 20, 2, 1.2, 2, cratesMat);
  }

  // ---- 2. Pelabuhan Sorrel ----
  {
    const b = B.port;
    disc(b.x + 34, b.z + 6, 22, water, 0.02); // dermaga/teluk kecil
    decor(b.x + 14, b.z + 6, 22, 0.35, 5, wood, 0.05); // geladak
    solid(b.x - 22, b.z - 10, 26, 8, 14, darkConcrete);
    solid(b.x - 20, b.z + 14, 22, 7, 12, darkConcrete);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      kit.instanced(unit, mat(0xffffff), [{ x: b.x - 4 + c * 7, y: 0, z: b.z - 22 + r * 3.2, sx: 6, sy: 2.6, sz: 2.4, color: contColors[(r + c) % 4] }]);
    }
    solid(b.x + 8, b.z - 14, 6, 2.6, 2.4, mat(0x2f5d8a), 2.6);
    cylinder(b.x - 4, b.z + 24, 1.6, 22, metal); // tiang derek
    decor(b.x - 4, b.z + 24, 1, 1, 18, metal, 21);
  }

  // ---- 3. Desa Nirmala ----
  {
    const b = B.village;
    const huts = [[-12, -10], [4, -14], [16, -4], [-6, 8], [10, 12], [-20, 6], [22, 14], [-14, 22]];
    huts.forEach(([dx, dz], i) => {
      building(b.x + dx, b.z + dz, 6 + (i % 2) * 1.5, 3.2, 6, i);
      decor(b.x + dx, b.z + dz, 7.6 + (i % 2) * 1.5, 0.35, 7.4, thatch, 3.2);
    });
    cylinder(b.x + 2, b.z + 2, 1.1, 1.0, darkConcrete); // sumur
    solid(b.x - 2, b.z - 24, 14, 3, 5, mat(0x8a6a48)); // balai desa
  }

  // ---- 4. Perkebunan Tamar ----
  {
    const b = B.compound;
    building(b.x, b.z - 14, 20, 6.2, 12, 0);
    building(b.x - 24, b.z + 10, 14, 5, 22, 3);
    building(b.x + 22, b.z - 14, 16, 5, 10, 1);
    cylinder(b.x + 14, b.z + 14, 2.6, 9, metal); // menara air
    decor(b.x + 14, b.z + 14, 6, 1, 6, metal, 9);
    for (let i = 0; i < 6; i++) flat(b.x - 34 + i * 7, b.z - 38, 3, 26, groundMat(0x5d8a3a, 1, -1), 0.02); // petak kebun
    solid(b.x + 4, b.z + 12, 2.4, 1.4, 2.4, cratesMat);
    solid(b.x - 8, b.z + 14, 1.8, 1.3, 1.8, cratesMat);
  }

  // ---- 5. Bunker Karang ----
  {
    const b = B.bunker;
    for (const [dx, dz, w, d] of [[-14, -8, 12, 8], [10, -14, 12, 8], [18, 6, 10, 8], [-8, 14, 10, 7]]) solid(b.x + dx, b.z + dz, w, 3.4, d, darkConcrete);
    instanced(unit, sandbagMat, [...Array(10)].map((_, i) => ({ x: b.x - 24 + i * 4.5, y: 0, z: b.z - 26, sx: 4, sy: 1.1, sz: 1.2 })));
    solid(b.x + 4, b.z + 4, 4, 9, 4, wood); // menara pengawas
    decor(b.x + 4, b.z + 4, 5.5, 0.4, 5.5, wood, 9);
    solid(b.x + 6, b.z - 3, 1.8, 1.3, 1.8, cratesMat);
  }

  // ---- 6. Stasiun Radar Bukit Kelabu ----
  {
    const b = B.radar;
    building(b.x - 16, b.z + 6, 18, 5, 12, 1);
    building(b.x + 14, b.z + 14, 12, 4.4, 10, 1);
    cylinder(b.x + 4, b.z - 10, 2.2, 14, metal); // tiang radar
    const dish = decor(b.x + 4, b.z - 10, 12, 0.6, 12, metal, 14);
    dish.rotation.x = 0.35;
    dish.updateMatrix();
    for (const [dx, dz, w, d] of [[-30, -22, 60, 0.6], [-30, 24, 60, 0.6], [-30, 0, 0.6, 46]]) solid(b.x + dx + w / 2, b.z + dz, Math.max(w, 0.6), 2.4, Math.max(d, 0.6), metal);
    solid(b.x + 22, b.z - 4, 2, 1.4, 2, cratesMat);
  }

  // ---- 7. Lapangan Udara Taruna ----
  {
    const b = B.airstrip;
    flat(b.x + 10, b.z + 28, 130, 14, groundMat(0x45474a, 1, -3), 0.04);
    building(b.x - 26, b.z - 8, 22, 9, 16, 1);
    building(b.x + 4, b.z - 10, 22, 9, 16, 1);
    solid(b.x + 34, b.z - 6, 6, 12, 6, darkConcrete); // menara kontrol
    decor(b.x + 34, b.z - 6, 8, 1.6, 8, mat(0x315a6a), 12);
    cylinder(b.x - 36, b.z + 8, 3.6, 5, metal);
    cylinder(b.x - 28, b.z + 8, 3.6, 5, metal);
    decor(b.x - 20, b.z + 28, 12, 1.4, 8, mat(0x6b7a56), 0); // pesawat rusak (hiasan)
  }

  // ---- 8. Benteng Aldervane (markas akhir) ----
  {
    const b = B.fortress;
    const S = 70;
    const wallH = 6;
    const T = 2;
    const h = S / 2;
    solid(b.x, b.z - h, S + T, wallH, T, darkConcrete); // utara
    solid(b.x, b.z + h, S + T, wallH, T, darkConcrete); // selatan (gerbang di bawah)
    solid(b.x - h, b.z, T, wallH, S, darkConcrete);
    solid(b.x + h, b.z, T, wallH, S, darkConcrete);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(b.x + sx * h, b.z + sz * h, 6, 12, 6, darkConcrete);
    building(b.x, b.z - 18, 24, 14, 22, 1);
    building(b.x - 22, b.z + 16, 14, 5, 10, 2);
    building(b.x + 22, b.z + 16, 14, 5, 10, 2);
    for (const [dx, dz] of [[-8, 18], [8, 18], [-12, -26], [12, -26]]) solid(b.x + dx, b.z + dz, 2, 1.4, 2, cratesMat);
  }

  // ---- Jungle & palem (pohon ber-collider, kecuali area bangunan/jalan) ----
  const keep = [...centers.map(([x, z]) => [x, z, 52])];
  const trunkGeo = kit.own(new THREE.CylinderGeometry(0.35, 0.5, 1, 6));
  const crownGeo = kit.own(new THREE.IcosahedronGeometry(0.5, 0));
  const bushGeo = crownGeo;
  const trunks = [];
  const crowns = [];
  const bushes = [];
  const onTrack = (x, z) => ISLAND_TRACKS.some(([x0, z0, x1, z1, w]) => x > Math.min(x0, x1) - w && x < Math.max(x0, x1) + w && z > Math.min(z0, z1) - w && z < Math.max(z0, z1) + w);
  const palm = (x, z, rng) => {
    if (onTrack(x, z)) return;
    const h = 5 + rng() * 3.5;
    trunks.push({ x, y: 0, z, sx: 0.7, sy: h, sz: 0.7 });
    crowns.push({ x, y: h - 0.6, z, sx: 5.2 + rng() * 1.6, sy: 1.4, sz: 5.2 + rng() * 1.6, ry: rng() * 3, collide: false });
  };
  // jungle lebat di tengah-selatan pulau, jarang di dekat pantai
  scatter(0, 0, 40, 300, 230, palm, { keepClear: keep, bound: 320 });
  scatter(0, 270, 30, 120, 18, palm, { keepClear: keep, bound: 320 });
  scatter(0, 0, 60, 310, 90, (x, z, rng) => {
    if (onTrack(x, z)) return;
    const s = 1.6 + rng() * 1.6;
    bushes.push({ x, y: 0, z, sx: s * 1.4, sy: s, sz: s * 1.2, ry: rng() * 3, collide: false });
  }, { keepClear: keep, bound: 320 });
  if (trunks.length) {
    instanced(trunkGeo, mat(0x6b4e2e), trunks);
    instanced(crownGeo, mat(0x3f8a3a), crowns, false);
  }
  if (bushes.length) instanced(bushGeo, mat(0x3a6e2e), bushes, false);

  // ---- Batu pantai & karang ----
  const rocks = [];
  scatter(0, 0, 250, 320, 30, (x, z, rng) => {
    const s = 1.4 + rng() * 2.6;
    rocks.push({ x, y: 0, z, sx: s * 1.3, sy: s * 0.9, sz: s, ry: rng() * 3 });
  }, { keepClear: keep, bound: 330 });
  if (rocks.length) instanced(kit.own(new THREE.IcosahedronGeometry(0.5, 0)), mat(0x7b8080, { flatShading: true }), rocks);

  return kit.finish();
}
