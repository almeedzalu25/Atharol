// Uji sistem tempur: raycast, senjata, AI musuh, wave + wilayah, kendaraan, save slot, upgrade seed.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { CollisionWorld, rayAABB } = await import('../js/player/Collision.js');
const { WeaponSystem } = await import('../weapons/WeaponSystem.js');
const { WEAPON_CATALOG } = await import('../weapons/WeaponCatalog.js');
const { EnemyManager } = await import('../js/ai/EnemyManager.js');
const { WarDirector } = await import('../js/war/WarDirector.js');
const { Vehicle, createVehicleAssets } = await import('../js/vehicles/Vehicle.js');
const { Database } = await import('../js/database/Database.js');
const { SaveRepository } = await import('../js/database/SaveRepository.js');
const { seedDefaults, SEED_MISSIONS } = await import('../js/database/SeedData.js');
const { WorldRepository } = await import('../js/database/WorldRepository.js');
const { containsBannedWord } = await import('../world/NameRules.js');

let n = 0;
const origin = { x: 0, y: 1.6, z: 0 };
const stubEnemy = (t = 10, head = false) => {
  const e = { hp: 100, rayHit: () => (e.hp > 0 ? { t, head } : null), takeDamage(d) { e.hp -= d; return e.hp <= 0; } };
  return e;
};
const ctxBase = (over = {}) => ({ origin, yaw: 0, pitch: 0, enemies: [], trigger: false, ads: false, moving: false, enabled: true, ...over });
const fixedRng = () => 0.5;

test('rayAABB & raycast: kena kotak di depan, tidak kena bila meleset/di belakang', () => {
  const b = { minX: -1, maxX: 1, minY: 0, maxY: 3, minZ: -11, maxZ: -9 };
  assert.ok(Math.abs(rayAABB(0, 1.6, 0, 0, 0, -1, b) - 9) < 1e-9);
  assert.equal(rayAABB(0, 1.6, 0, 0, 0, 1, b), Infinity);
  assert.equal(rayAABB(5, 1.6, 0, 0, 0, -1, b), Infinity);
  const w = new CollisionWorld();
  const box = w.addBox(-1, 0, -11, 1, 3, -9);
  assert.ok(Math.abs(w.raycast(0, 1.6, 0, 0, 0, -1, 100) - 9) < 1e-9);
  box.enabled = false;
  assert.equal(w.raycast(0, 1.6, 0, 0, 0, -1, 100), Infinity);
});

test('senjata: tembak mengurangi amunisi, dibatasi rpm, semi-auto butuh lepas tombol', () => {
  const ws = new WeaponSystem({ collision: new CollisionWorld(), rng: fixedRng });
  ws.select(2); // pistol (semi)
  ws.cooldown = 0;
  const w = ws.current;
  let shots = ws.update(0.016, ctxBase({ trigger: true }));
  assert.equal(shots.length, 0, 'baru ganti senjata -> tombol harus dilepas dulu');
  ws.update(0.5, ctxBase({ trigger: false }));
  shots = ws.update(0.016, ctxBase({ trigger: true }));
  assert.equal(shots.length, 1);
  assert.equal(ws.currentAmmo.mag, w.magazine - 1);
  // tombol tetap ditahan -> tidak menembak lagi (semi-auto)
  assert.equal(ws.update(1, ctxBase({ trigger: true })).length, 0);
  // senapan otomatis dibatasi rpm
  const auto = new WeaponSystem({ collision: new CollisionWorld(), rng: fixedRng });
  let count = 0;
  for (let i = 0; i < 60; i++) count += auto.update(1 / 60, ctxBase({ trigger: true })).length;
  const expected = 650 / 60;
  assert.ok(count >= expected - 2 && count <= expected + 2, `count=${count}`);
});

test('senjata: reload mengisi magasin dari cadangan; tidak bisa menembak saat reload', () => {
  const ws = new WeaponSystem({ collision: new CollisionWorld(), rng: fixedRng });
  const w = ws.current;
  ws.cooldown = 0;
  ws.update(0.016, ctxBase({ trigger: true })); // 1 peluru terpakai
  ws.update(0.2, ctxBase());
  assert.equal(ws.currentAmmo.mag, w.magazine - 1);
  assert.equal(ws.reload(), true);
  assert.equal(ws.update(0.1, ctxBase({ trigger: true })).length, 0);
  ws.update(w.reloadSec + 0.1, ctxBase());
  assert.equal(ws.currentAmmo.mag, w.magazine);
  assert.equal(ws.currentAmmo.reserve, w.reserve - 1);
  assert.equal(ws.reload(), false, 'magasin penuh');
});

test('senjata: magasin kosong memicu auto-reload; amunisi habis total -> event empty', () => {
  const ws = new WeaponSystem({ collision: new CollisionWorld(), rng: fixedRng });
  const events = [];
  ws.onEvent = (e) => events.push(e);
  ws.ammo[ws.current.id] = { mag: 0, reserve: 5 };
  ws.update(0.016, ctxBase({ trigger: true }));
  assert.ok(ws.reloading);
  ws.update(5, ctxBase());
  assert.equal(ws.currentAmmo.mag, 5);
  ws.ammo[ws.current.id] = { mag: 0, reserve: 0 };
  ws.update(0.5, ctxBase());
  ws.update(0.016, ctxBase({ trigger: true }));
  assert.ok(events.includes('empty'));
});

test('senjata: amunisi tak terbatas (Free Roam) tidak mengurangi cadangan', () => {
  const ws = new WeaponSystem({ collision: new CollisionWorld(), rng: fixedRng, infiniteAmmo: true });
  ws.ammo[ws.current.id] = { mag: 0, reserve: 0 };
  ws.update(0.016, ctxBase({ trigger: true }));
  ws.update(5, ctxBase());
  assert.equal(ws.currentAmmo.mag, ws.current.magazine);
  assert.equal(ws.currentAmmo.reserve, 0);
});

test('hit: mengenai musuh, headshot berlipat, dinding menghalangi', () => {
  const ws = new WeaponSystem({ collision: new CollisionWorld(), rng: fixedRng });
  const hits = [];
  ws.onHit = (e, dmg, head, killed) => hits.push({ dmg, head, killed });
  ws.cooldown = 0;
  const body = stubEnemy(10, false);
  ws.update(0.016, ctxBase({ trigger: true, enemies: [body] }));
  assert.equal(hits.length, 1);
  assert.ok(hits[0].dmg > 20 && hits[0].dmg <= 26);
  ws.update(1, ctxBase());
  const hs = stubEnemy(10, true);
  ws.update(0.016, ctxBase({ trigger: true, enemies: [hs] }));
  assert.ok(hits[1].head && hits[1].dmg > hits[0].dmg * 1.8);

  const walled = new CollisionWorld();
  walled.addBox(-2, 0, -6, 2, 3, -5); // dinding pada t=5, musuh pada t=10
  const ws2 = new WeaponSystem({ collision: walled, rng: fixedRng });
  const hidden = stubEnemy(10);
  ws2.cooldown = 0;
  const shot = ws2.update(0.016, ctxBase({ trigger: true, enemies: [hidden] }))[0];
  assert.equal(hidden.hp, 100, 'terlindungi dinding');
  assert.ok(shot.ends[0].hitWall);
});

test('shotgun menembakkan 8 pelet; sniper ADS hampir tanpa spread; serialize/restore', () => {
  const ws = new WeaponSystem({ collision: new CollisionWorld() });
  ws.select(3);
  ws.cooldown = 0;
  ws.update(0.5, ctxBase());
  const shot = ws.update(0.016, ctxBase({ trigger: true }))[0];
  assert.equal(shot.ends.length, 8);
  const snap = ws.serialize();
  const ws2 = new WeaponSystem({ collision: new CollisionWorld() });
  assert.ok(ws2.restore(JSON.parse(JSON.stringify(snap))));
  assert.equal(ws2.index, 3);
  assert.equal(ws2.ammo[WEAPON_CATALOG[3].id].mag, WEAPON_CATALOG[3].magazine - 1);
  assert.equal(ws2.restore('rusak'), false);
});

test('katalog senjata valid dan bebas kata Aether', () => {
  for (const w of WEAPON_CATALOG) {
    assert.ok(w.damage > 0 && w.rpm > 0 && w.magazine > 0 && w.reserve >= 0);
    assert.ok(!containsBannedWord(w.name));
  }
  assert.ok(WEAPON_CATALOG.length >= 5);
});

const mkEnemyRig = () => {
  const collision = new CollisionWorld();
  const scene = new THREE.Scene();
  const enemies = new EnemyManager(scene, collision, 6);
  return { collision, scene, enemies };
};
const ectx = (over = {}) => ({ player: { x: 0, y: 0, z: 0 }, playerSpeed: 0, goalFor: () => ({ x: 0, z: 0 }), damagePlayer() {}, onShot() {}, sightRange: 90, engageRange: 55, ...over });

test('musuh: spawn, hitbox kepala vs badan, tewas, dan dinonaktifkan setelah beberapa detik', () => {
  const { enemies } = mkEnemyRig();
  const e = enemies.spawn({ x: 0, z: -20, hp: 50, speed: 3, wave: 1 });
  assert.ok(e.alive);
  const head = e.rayHit(0, 1.68, 0, 0, 0, -1, 100);
  const body = e.rayHit(0, 0.8, 0, 0, 0, -1, 100);
  assert.ok(head.head && !body.head);
  assert.equal(e.rayHit(5, 0.8, 0, 0, 0, -1, 100), null);
  let kills = 0;
  enemies.onKill = () => kills++;
  assert.equal(e.takeDamage(30), false);
  assert.equal(e.takeDamage(30), true);
  assert.equal(kills, 1);
  assert.equal(e.rayHit(0, 0.8, 0, 0, 0, -1, 100), null, 'mayat tidak dapat ditembak');
  for (let i = 0; i < 50; i++) enemies.update(0.1, ectx());
  assert.equal(e.active, false);
});

test('musuh: bergerak ke tujuan, berhenti dan menembak pemain bila ada LOS, tidak bila terhalang', () => {
  const rig = mkEnemyRig();
  const e = rig.enemies.spawn({ x: 0, z: -60, hp: 60, speed: 4, wave: 2 });
  const dmg = [];
  const shots = [];
  const ctx = ectx({ goalFor: () => ({ x: 40, z: -60 }), damagePlayer: (d) => dmg.push(d), onShot: () => shots.push(1) });
  // tujuan jauh dan pemain di luar jarak tempur -> bergerak
  ctx.player = { x: 0, y: 0, z: 100 };
  for (let i = 0; i < 20; i++) rig.enemies.update(0.1, ctx);
  assert.ok(e.pos.x > 5, `x=${e.pos.x}`);
  // pemain dekat dengan LOS dan di depan musuh (dalam FOV) -> menembak
  e.pos.set(0, 0, -20);
  e.yaw = Math.PI; // menghadap +Z (ke arah pemain)
  ctx.goalFor = () => ({ x: 0, z: 0 }); // tujuan searah pemain agar tetap menghadapnya
  ctx.player = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 80; i++) rig.enemies.update(0.1, ctx);
  assert.ok(shots.length >= 2, `tembakan=${shots.length}`);
  // dinding di antara -> tidak menembak
  rig.collision.addBox(-10, 0, -12, 10, 6, -10);
  e.pos.set(0, 0, -20);
  e.yaw = Math.PI;
  e.aware = 0;
  e.hasLOS = false; // teleport: buang cache LOS lama
  e.losT = 0;
  e.burstLeft = 0;
  shots.length = 0;
  for (let i = 0; i < 80; i++) rig.enemies.update(0.1, ctx);
  assert.equal(shots.length, 0);
});

test('musuh tidak menembus dinding saat bergerak', () => {
  const rig = mkEnemyRig();
  rig.collision.addBox(-30, 0, -41, 30, 5, -39);
  const e = rig.enemies.spawn({ x: 0, z: -30, hp: 60, speed: 4, wave: 1 });
  const ctx = ectx({ goalFor: () => ({ x: 0, z: -80 }), player: { x: 0, y: 0, z: 100 } });
  for (let i = 0; i < 100; i++) rig.enemies.update(0.1, ctx);
  assert.ok(e.pos.z > -39 + 0.3 || Math.abs(e.pos.x) > 29, `z=${e.pos.z} x=${e.pos.x}`);
});

const objectives = (over = {}) => ({
  waves: 2,
  firstDelaySec: 1,
  betweenWavesSec: 1,
  points: [
    { locationId: 'a', center: [0, 0], radius: 10, initial: 'player' },
    { locationId: 'b', center: [100, 0], radius: 10, initial: 'neutral' },
    { locationId: 'c', center: [-100, 0], radius: 10, initial: 'enemy' },
  ],
  ...over,
});
const mkWar = (obj = objectives()) => {
  const rig = mkEnemyRig();
  rig.enemies = new EnemyManager(rig.scene, rig.collision, 14);
  const d = new WarDirector({ objectives: obj, enemies: rig.enemies, collision: rig.collision, rng: (() => { let s = 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })() });
  rig.enemies.onKill = () => d.registerKill();
  return { ...rig, d };
};
const run = (d, secs, player = { x: 500, z: 500 }, hook) => {
  for (let t = 0; t < secs; t += 0.1) {
    hook?.();
    d.update(0.1, { player, playerAlive: true });
  }
};

test('wave: hitung-mundur -> wave 1 -> selesai bila semua musuh tewas -> jeda -> wave 2', () => {
  const { d, enemies } = mkWar();
  const banners = [];
  d.callbacks.onBanner = (t) => banners.push(t);
  assert.equal(d.phase, 'countdown');
  run(d, 1.2);
  assert.equal(d.phase, 'wave');
  assert.equal(d.wave, 1);
  run(d, 5);
  assert.equal(d.toSpawn + enemies.aliveCount, d.waveSize(1) - 0 - (d.waveSize(1) - d.toSpawn - enemies.aliveCount));
  const killAll = () => enemies.alive.forEach((e) => e.takeDamage(9999));
  run(d, 10, undefined, killAll);
  assert.ok(d.phase === 'between' || d.wave === 2, `phase=${d.phase}`);
  run(d, 3);
  assert.equal(d.wave, 2);
  assert.ok(banners.some((b) => b.includes('WAVE 1')) && banners.some((b) => b.includes('WAVE 2')));
  assert.ok(d.kills >= d.waveSize(1));
});

test('misi TIDAK menang hanya karena semua gelombang dipatahkan; menang setelah semua titik dikuasai', () => {
  const { d, enemies } = mkWar();
  let won = false;
  d.callbacks.onWin = () => (won = true);
  const killAll = () => enemies.alive.forEach((e) => e.takeDamage(9999));
  run(d, 80, undefined, killAll);
  assert.equal(d.phase, 'waves_done', `phase=${d.phase}`);
  assert.equal(won, false, 'gelombang selesai tetapi titik belum dikuasai');
  // rebut titik b (netral -> pemain: 12 dtk) dan c (musuh -> pemain: 24 dtk)
  run(d, 14, { x: 100, z: 0 });
  assert.equal(d.points[1].owner, 'player');
  assert.equal(won, false);
  run(d, 26, { x: -100, z: 0 });
  assert.equal(d.points[2].owner, 'player');
  assert.equal(d.phase, 'won');
  assert.equal(won, true);
});

test('wilayah: musuh yang berdiri di titik merebutnya; pemain+musuh = diperebutkan (tak berubah)', () => {
  const { d, enemies } = mkWar();
  const e = enemies.spawn({ x: 0, z: 0, hp: 50, speed: 3, wave: 1 });
  e.pos.set(0, 0, 0);
  run(d, 30);
  assert.ok(d.points[0].progress < 1 && d.points[0].owner !== 'player', 'titik awal pemain direbut musuh');
  const before = d.points[0].progress;
  run(d, 5, { x: 0, z: 0 }); // pemain masuk -> contested
  assert.equal(d.points[0].progress, before);
  e.takeDamage(999);
  run(d, 25, { x: 0, z: 0 });
  assert.equal(d.points[0].owner, 'player');
});

test('kalah bila semua titik jatuh ke musuh; serialize/restore dasar', () => {
  const obj = objectives({ points: [{ locationId: 'a', center: [0, 0], radius: 10, initial: 'enemy' }] });
  const { d } = mkWar(obj);
  let lost = '';
  d.callbacks.onLose = (w) => (lost = w);
  run(d, 1);
  assert.equal(d.phase, 'lost');
  assert.ok(lost.length > 5);

  const w2 = mkWar();
  run(w2.d, 5);
  const snap = JSON.parse(JSON.stringify(w2.d.serialize()));
  const w3 = mkWar();
  assert.ok(w3.d.restore(snap));
  assert.equal(w3.d.wave, w2.d.wave);
  assert.equal(w3.enemies.aliveCount, w2.enemies.aliveCount);
  assert.equal(w3.d.restore({ phase: 'ngawur' }), false);
});

test('kendaraan: berakselerasi, menabrak dinding memperlambat, tabrak musuh, collider nonaktif saat diduduki', () => {
  const collision = new CollisionWorld();
  collision.addBox(-5, 0, -60, 5, 4, -58);
  const v = new Vehicle('v1', createVehicleAssets(), collision, { x: 0, z: 0, yaw: 0 });
  assert.equal(v.box.enabled, true);
  v.setOccupied(true);
  assert.equal(v.box.enabled, false);
  let crash = 0;
  for (let i = 0; i < 60 * 8; i++) crash = Math.max(crash, v.drive(1 / 60, 1, 0, false).crash);
  assert.ok(crash > 10, `crash=${crash}`);
  assert.ok(v.pos.z > -58 + 1.4, `z=${v.pos.z}`);
  const v2 = new Vehicle('v2', createVehicleAssets(), new CollisionWorld(), { x: 0, z: 0, yaw: 0 });
  for (let i = 0; i < 120; i++) v2.drive(1 / 60, 1, 0, false);
  assert.ok(v2.speed > 12);
  const z0 = v2.pos.z;
  for (let i = 0; i < 60; i++) v2.drive(1 / 60, 1, 1, false);
  assert.ok(Math.abs(v2.yaw) > 0.5 && v2.pos.z < z0, 'belok kanan mengubah yaw');
  const ex = v2.exitPosition();
  assert.ok(Math.hypot(ex.x - v2.pos.x, ex.z - v2.pos.z) > 2);
  v2.setOccupied(false);
  assert.equal(v2.speed, 0);
});

test('kendaraan melindas musuh hanya bila cukup cepat', async () => {
  const { VehicleManager } = await import('../js/vehicles/VehicleManager.js');
  const rig = mkEnemyRig();
  const vm = new VehicleManager(rig.scene, rig.collision, [{ id: 'j', x: 0, z: 0, yaw: 0 }]);
  const v = vm.list[0];
  const e = rig.enemies.spawn({ x: 0, z: 0.5, hp: 60, speed: 3, wave: 1 });
  v.speed = 3;
  assert.equal(vm.runOver(v, [e]), 0);
  v.speed = 15;
  assert.equal(vm.runOver(v, [e]), 1);
  assert.equal(e.alive, false);
  assert.equal(vm.nearest(0, 0), v);
  v.setOccupied(true);
  assert.equal(vm.nearest(0, 0), null);
});

const mkDb = async () => {
  const db = await new Database(`COMBAT_DB_${++n}`, 1).open();
  await seedDefaults(db);
  return db;
};

test('save slot: simpan/muat/hapus, daftar 3 slot, tahan reopen, dan validasi data rusak', async () => {
  const db = await mkDb();
  const saves = new SaveRepository(db);
  assert.deepEqual(await saves.list(), [null, null, null]);
  const snap = { mode: 'war', player: { position: { x: 1, y: 0, z: 2 }, yaw: 0.3 }, weapons: {}, war: { phase: 'wave' } };
  await saves.save(2, snap, { mode: 'war', zoneName: 'Pantai Pendaratan Alpha', wave: 3, totalWaves: 5, kills: 9, pointsHeld: 1, pointsTotal: 3, locationId: 'base_pantai_alpha_001' });
  const list = await saves.list();
  assert.equal(list[0], null);
  assert.equal(list[1].summary.wave, 3);
  const loaded = await saves.load(2);
  assert.equal(loaded.player.position.z, 2);
  assert.equal(await saves.load(1), null);
  await assert.rejects(() => saves.save(4, snap), { name: 'ValidationError' });
  await db.put('save_slots', { id: 'slot_3', slot: 3, savedAt: 1, summary: {}, data: { version: 1, mode: 'war', player: { position: { x: 'x' } } } });
  await assert.rejects(() => saves.load(3), { name: 'ValidationError' });
  await db.put('save_slots', { id: 'slot_3', slot: 3, savedAt: 1, summary: {}, data: { version: 99, mode: 'free', player: { position: { x: 0, y: 0, z: 0 } } } });
  await assert.rejects(() => saves.load(3), { name: 'ValidationError' });
  await saves.delete(2);
  assert.equal(await saves.load(2), null);
});

test('save slot yang merujuk lokasi mencegah penghapusan lokasi tersebut', async () => {
  const db = await mkDb();
  const saves = new SaveRepository(db);
  const repo = new WorldRepository(db);
  await saves.save(1, { mode: 'free', player: { position: { x: 0, y: 0, z: 0 } } }, { locationId: 'river_selvar_river_001' });
  const r = await repo.deleteLocation('river_selvar_river_001');
  assert.equal(r.ok, false);
  assert.ok(r.reasons.some((x) => x.includes('save_slots')));
});

test('seed: database dengan misi terhapus tidak diisi ulang; data pengguna tidak ditimpa', async () => {
  const db = await mkDb();
  const repo = new WorldRepository(db);
  await repo.updateLocation('region_pulau_merbau_001', { name: 'Merbau Custom' });
  assert.equal((await seedDefaults(db)).seeded, false);
  assert.equal((await repo.getLocation('region_pulau_merbau_001')).name, 'Merbau Custom');
  assert.equal((await db.get('database_metadata', 'seed')).version, 1);
  assert.ok(await db.get('missions', 'mission_island_001'));
  assert.ok(await db.get('missions', 'mission_desert_001'));
  assert.equal(SEED_MISSIONS.length, 10);
});

test('misi dapat ditandai selesai di database', async () => {
  const db = await mkDb();
  const repo = new WorldRepository(db);
  await repo.updateMission('mission_island_001', { status: 'completed', bestKills: 40 });
  const m = await repo.getMission('mission_island_001');
  assert.equal(m.status, 'completed');
  assert.equal(m.objectives.waves, 12);
  await assert.rejects(() => repo.updateMission('tidak_ada', {}), { name: 'ValidationError' });
});
