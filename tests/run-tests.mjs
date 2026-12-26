// Uji logika non-visual: IndexedDB (fake-indexeddb), repository, seeding, penamaan, ekspor/impor, collision, gerak pemain.
import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';

// stub minimal DOM agar PlayerController dapat dibuat di Node
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = { addEventListener() {}, removeEventListener() {}, pointerLockElement: null };

const { Database } = await import('../js/database/Database.js');
const { seedDefaults, SEED_LOCATIONS } = await import('../js/database/SeedData.js');
const { WorldRepository } = await import('../js/database/WorldRepository.js');
const { PlayerRepository } = await import('../js/database/PlayerRepository.js');
const { STORE_NAMES } = await import('../js/database/DatabaseSchema.js');
const { WorldNamingSystem } = await import('../world/WorldNamingSystem.js');
const { CATEGORIES } = await import('../world/WorldCategories.js');
const { containsBannedWord, validateLocationName } = await import('../world/NameRules.js');
const { CollisionWorld } = await import('../js/player/Collision.js');
const { Player } = await import('../js/player/Player.js');
const { PlayerController } = await import('../js/player/PlayerController.js');
const { CONFIG } = await import('../js/core/Config.js');

let n = 0;
const fresh = async (name = `TEST_DB_${++n}`) => {
  const db = await new Database(name, 1).open();
  await seedDefaults(db);
  return { db, name, repo: new WorldRepository(db) };
};
const reopen = async (ctx) => {
  ctx.db.close();
  const db = await new Database(ctx.name, 1).open();
  await seedDefaults(db);
  return { db, name: ctx.name, repo: new WorldRepository(db) };
};

test('database dibuat otomatis dengan 9 object store yang diwajibkan', async () => {
  const { db } = await fresh();
  const names = [...db.db.objectStoreNames].sort();
  assert.deepEqual(names, [...STORE_NAMES].sort());
  assert.equal(STORE_NAMES.length, 9);
  assert.ok(await db.get('database_metadata', 'schema'));
});

test('seed memasukkan lokasi default dengan ID permanen & tanpa kata Aether', async () => {
  const { repo } = await fresh();
  const all = await repo.listLocations();
  assert.equal(all.length, SEED_LOCATIONS.length);
  const ordan = all.find((l) => l.id === 'region_pulau_merbau_001');
  assert.equal(ordan.name, 'Pulau Merbau');
  assert.equal(ordan.category, 'region');
  assert.ok(all.every((l) => !containsBannedWord(l.name)));
});

test('menambah lokasi: ID unik, tersimpan, dan bertahan setelah database dibuka ulang', async () => {
  let ctx = await fresh();
  const a = await ctx.repo.addLocation({ name: 'Brevik', category: 'town' });
  const b = await ctx.repo.addLocation({ name: 'Brevik Two', category: 'town' });
  assert.equal(a.id, 'town_brevik_001');
  assert.notEqual(a.id, b.id);
  ctx = await reopen(ctx);
  const again = await ctx.repo.getLocation(a.id);
  assert.equal(again.name, 'Brevik');
});

test('ID tidak dipakai ulang setelah penghapusan (counter permanen)', async () => {
  const { repo } = await fresh();
  const a = await repo.addLocation({ name: 'Temp Place', category: 'village' });
  assert.equal((await repo.deleteLocation(a.id)).ok, true);
  const b = await repo.addLocation({ name: 'Temp Place', category: 'village' });
  assert.equal(a.id, 'village_temp_place_001');
  assert.equal(b.id, 'village_temp_place_002');
});

test('rename mempertahankan ID & tetap tersimpan setelah reload; seeding tidak menimpa', async () => {
  let ctx = await fresh();
  const upd = await ctx.repo.updateLocation('region_pulau_merbau_001', { name: 'Merbau Prime', category: 'port' });
  assert.equal(upd.id, 'region_pulau_merbau_001');
  ctx = await reopen(ctx);
  const l = await ctx.repo.getLocation('region_pulau_merbau_001');
  assert.equal(l.name, 'Merbau Prime');
  assert.equal(l.category, 'port');
  assert.equal(l.defaultName, 'Pulau Merbau');
  assert.equal((await ctx.repo.listLocations()).length, SEED_LOCATIONS.length);
});

test('lokasi default yang dihapus tidak muncul lagi saat dibuka ulang', async () => {
  let ctx = await fresh();
  assert.equal((await ctx.repo.deleteLocation('river_selvar_river_001')).ok, true);
  ctx = await reopen(ctx);
  assert.equal(await ctx.repo.getLocation('river_selvar_river_001'), undefined);
});

test('penghapusan memperhatikan referensi (parent, region, misi, terrain)', async () => {
  const { repo } = await fresh();
  const r1 = await repo.deleteLocation('region_pulau_merbau_001'); // parent distrik/industri
  assert.equal(r1.ok, false);
  assert.ok(r1.reasons.length > 0);
  const r2 = await repo.deleteLocation('site_pantai_merbau_001'); // dipakai misi & terrain
  assert.equal(r2.ok, false);
  assert.ok(r2.reasons.some((x) => x.includes('missions')));
  assert.ok(await repo.getLocation('site_pantai_merbau_001'));
});

test('validasi nama: kosong, terlalu panjang, karakter aneh, duplikat, dan Aether ditolak', async () => {
  const { repo } = await fresh();
  for (const bad of ['', 'A', 'x'.repeat(61), '<b>Hack</b>', 'Aether Reach', 'ÆTHER Fort', 'Ae-ther City', 'Velkar', 'velkar']) {
    await assert.rejects(() => repo.addLocation({ name: bad, category: 'city' }), { name: 'ValidationError' }, `harus ditolak: ${bad}`);
  }
  await assert.rejects(() => repo.updateLocation('region_pulau_merbau_001', { name: 'Aether' }), { name: 'ValidationError' });
  assert.equal(validateLocationName('  Halden   Reach ').name, 'Halden Reach');
});

test('hierarki: parent tidak boleh melingkar atau diri sendiri', async () => {
  const { repo } = await fresh();
  await assert.rejects(() => repo.updateLocation('continent_arvessa_001', { parentId: 'region_pulau_merbau_001' }), { name: 'ValidationError' });
  await assert.rejects(() => repo.updateLocation('region_pulau_merbau_001', { parentId: 'region_pulau_merbau_001' }), { name: 'ValidationError' });
});

test('restore default hanya lewat aksi eksplisit dan menyelesaikan bentrok nama custom', async () => {
  const { repo } = await fresh();
  await repo.updateLocation('region_pulau_merbau_001', { name: 'Renamed City' });
  await repo.addLocation({ name: 'Pulau Merbau', category: 'town' }); // boleh karena "Ordan" kini bebas
  const res = await repo.restoreDefaults();
  assert.equal(res.restored, SEED_LOCATIONS.length);
  assert.equal(res.renamedCustom.length, 1);
  const all = await repo.listLocations();
  assert.equal(all.find((l) => l.id === 'region_pulau_merbau_001').name, 'Pulau Merbau');
  const names = all.map((l) => l.name.toLowerCase());
  assert.equal(new Set(names).size, names.length, 'nama tetap unik');
});

test('ekspor lalu impor ke database lain (round trip) + impor tidak merusak ID', async () => {
  const a = await fresh();
  await a.repo.updateLocation('river_selvar_river_001', { name: 'Selvar Stream' });
  const custom = await a.repo.addLocation({ name: 'Novak Pass', category: 'mountains', parentId: 'country_velkar_001' });
  const dump = JSON.parse(JSON.stringify(await a.repo.exportData()));

  const b = await fresh();
  const res = await b.repo.importData(dump);
  assert.equal(res.skipped.length, 0);
  assert.equal((await b.repo.getLocation('river_selvar_river_001')).name, 'Selvar Stream');
  assert.equal((await b.repo.getLocation(custom.id)).name, 'Novak Pass');
});

test('impor menolak format salah dan melewati rekaman tidak valid', async () => {
  const { repo } = await fresh();
  await assert.rejects(() => repo.importData({ foo: 1 }), { name: 'ValidationError' });
  await assert.rejects(() => repo.importData({ format: 'ATHAROL_WORLD', version: 99, data: {} }), { name: 'ValidationError' });
  const res = await repo.importData({
    format: 'ATHAROL_WORLD',
    version: 1,
    data: {
      world_locations: [
        { id: 'town_ok_001', name: 'Okhaven', category: 'town', parentId: 'tidak_ada_001' },
        { id: 'BAD ID', name: 'X1', category: 'town' },
        { id: 'town_aether_001', name: 'Aether Town', category: 'town' },
        { id: 'town_cat_001', name: 'Catville', category: 'bukan_kategori' },
        { id: 'town_dup_001', name: 'pulau merbau', category: 'town' },
      ],
    },
  });
  assert.equal(res.importedLocations, 1);
  assert.equal(res.skipped.length, 4);
  assert.equal(res.warnings.length, 1);
  assert.equal((await repo.getLocation('town_ok_001')).parentId, null);
});

test('pengaturan & data pemain tersimpan di IndexedDB', async () => {
  let ctx = await fresh();
  const pr = new PlayerRepository(ctx.db);
  assert.equal((await pr.getSettings()).fov, 75);
  await pr.saveSettings({ ...(await pr.getSettings()), fov: 90 });
  await pr.savePlayer({ position: { x: 1, y: 0, z: 2 }, yaw: 0.5 });
  ctx = await reopen(ctx);
  const pr2 = new PlayerRepository(ctx.db);
  assert.equal((await pr2.getSettings()).fov, 90);
  assert.equal((await pr2.getPlayer()).position.z, 2);
});

test('World Naming System menghasilkan nama valid & unik untuk seluruh kategori', async () => {
  const { repo } = await fresh();
  const naming = await new WorldNamingSystem(repo).load();
  const used = new Set();
  for (const c of CATEGORIES) {
    for (let i = 0; i < 30; i++) {
      const name = naming.generate(c.key, used);
      assert.ok(validateLocationName(name).ok, `${c.key}: ${name}`);
      assert.ok(!containsBannedWord(name));
      used.add(name.toLowerCase());
    }
  }
  assert.equal(CATEGORIES.length, 20);
});

// ---------- Collision & gerak ----------
const makeSim = (setup) => {
  const world = new CollisionWorld();
  setup?.(world);
  const player = new Player();
  player.reset({ x: 0, y: 0, z: 0, yaw: 0 }); // yaw 0 = menghadap -Z
  const ctrl = new PlayerController(player, world, {});
  const run = (keys, seconds) => {
    const input = new Set(keys);
    for (let i = 0; i < Math.round(seconds * 60); i++) ctrl.update(1 / 60, input);
  };
  return { world, player, ctrl, run };
};

test('WASD: W maju ke -Z, S mundur, D ke +X, A ke -X', () => {
  const s = makeSim();
  s.run(['KeyW'], 1);
  assert.ok(s.player.position.z < -3);
  s.player.reset();
  s.run(['KeyD'], 1);
  assert.ok(s.player.position.x > 3);
  s.player.reset();
  s.run(['KeyS'], 1);
  assert.ok(s.player.position.z > 3);
  s.player.reset();
  s.run(['KeyA'], 1);
  assert.ok(s.player.position.x < -3);
});

test('sprint lebih cepat dari jalan; stamina berkurang lalu pulih', () => {
  const walk = makeSim();
  walk.run(['KeyW'], 2);
  const sprint = makeSim();
  sprint.run(['KeyW', 'ShiftLeft'], 2);
  assert.ok(Math.abs(sprint.player.position.z) > Math.abs(walk.player.position.z) * 1.4);
  assert.ok(sprint.player.stamina < CONFIG.PLAYER.maxStamina);
  sprint.run([], 3);
  assert.ok(sprint.player.stamina > 90);
});

test('collision: tembok tinggi menghentikan pemain', () => {
  const s = makeSim((w) => w.addBox(-10, 0, -12, 10, 5, -10));
  s.run(['KeyW', 'ShiftLeft'], 4);
  assert.ok(s.player.position.z > -10 + CONFIG.PLAYER.radius - 0.05, `z=${s.player.position.z}`);
});

test('collision: bergeser sepanjang dinding saat menabrak diagonal', () => {
  const s = makeSim((w) => w.addBox(-20, 0, -12, 20, 5, -10));
  s.player.yaw = Math.PI / 4; // menghadap -X-Z
  s.run(['KeyW'], 3);
  assert.ok(s.player.position.x < -5, 'tetap bergerak sepanjang dinding');
  assert.ok(s.player.position.z > -10 + CONFIG.PLAYER.radius - 0.05);
});

test('collision: anak tangga 0.3 m bisa dinaiki; dinding 0.9 m menahan tanpa lompat', () => {
  const s = makeSim((w) => w.addBox(-3, 0, -6, 3, 0.3, -4));
  s.run(['KeyW'], 1.2);
  assert.ok(Math.abs(s.player.position.y - 0.3) < 1e-6, `y=${s.player.position.y}`);
  const t = makeSim((w) => w.addBox(-3, 0, -6, 3, 0.9, -4));
  t.run(['KeyW'], 1.5);
  assert.ok(t.player.position.y < 0.01);
  assert.ok(t.player.position.z > -4 + CONFIG.PLAYER.radius - 0.05);
});

test('lompat: bisa naik ke tembok 0.9 m, tidak bisa naik ke 1.6 m', () => {
  const jumpOnto = (height) => {
    const s = makeSim((w) => w.addBox(-3, 0, -6, 3, height, -4));
    s.run(['KeyW'], 0.5); // mendekat (z sekitar -2.4)
    s.run(['KeyW', 'Space'], 1 / 60); // lompat satu kali
    s.run(['KeyW'], 0.5); // melayang maju ke atas kotak
    s.run([], 1.5); // berhenti & mengendap
    return s;
  };
  const low = jumpOnto(0.9);
  assert.ok(Math.abs(low.player.position.y - 0.9) < 1e-6, `y=${low.player.position.y}`);
  assert.equal(low.player.onGround, true);

  const high = jumpOnto(1.6);
  assert.ok(high.player.position.y < 0.01, `y=${high.player.position.y}`);
  assert.ok(high.player.position.z > -4 + CONFIG.PLAYER.radius - 0.05, 'tertahan di depan dinding');
});

test('pemain jatuh kembali ke tanah setelah lompat dan tidak menembus lantai', () => {
  const s = makeSim();
  s.run(['Space'], 0.1);
  assert.ok(s.player.position.y > 0);
  s.run([], 2);
  assert.equal(s.player.position.y, 0);
  assert.equal(s.player.onGround, true);
});

test('batas dunia menahan pemain', () => {
  const s = makeSim();
  s.player.yaw = Math.PI / 2; // menghadap -X
  s.run(['KeyW', 'ShiftLeft'], 40);
  assert.ok(s.player.position.x >= -CONFIG.WORLD.halfBound);
});
await import('./combat-tests.mjs');
await import('./ai-tests.mjs');
await import('./map-tests.mjs');
await import('./orbital-tests.mjs');
await import('./movement-tests.mjs');
await import('./streak-tests.mjs');
await import('./loadout-tests.mjs');
await import('./snow-tests.mjs');
await import('./port-tests.mjs');
await import('./urban-tests.mjs');
await import('./jungle-tests.mjs');
await import('./sekuel5-tests.mjs');
await import('./story-tests.mjs');
await import('./radio-tests.mjs');
await import('./world-tests.mjs');
await import('./sim-tests.mjs');
await import('./sector-tests.mjs');
await import('./campaign-tests.mjs');
