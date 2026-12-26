// Tes Misi 3 "Garis Beku": peta salju, tahap infiltrasi, sabotase baterai AA.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctxStub = new Proxy(function () {}, { get: (t, k) => (k === 'canvas' ? {} : ctxStub), apply: () => ctxStub, set: () => true });
globalThis.document = Object.assign(globalThis.document ?? {}, { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }) });

const { SNOW_MAP, SNOW_BASES } = await import('../js/campaign/SnowMap.js');
const { MAPS, getMap } = await import('../js/campaign/Maps.js');
const { CollisionWorld } = await import('../js/player/Collision.js');
const { EnemyManager } = await import('../js/ai/EnemyManager.js');
const { WarDirector } = await import('../js/war/WarDirector.js');
const { aaLayout } = await import('../world/SnowEnvironment.js');

const rngMaker = () => {
  let s = 11;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
};
const mk = (over = {}) => {
  const c = new CollisionWorld();
  const enemies = new EnemyManager(new THREE.Scene(), c, 40);
  const obj = { ...SNOW_MAP.mission.objectives, ...over };
  const d = new WarDirector({ objectives: obj, enemies, collision: c, rng: rngMaker() });
  return { d, enemies, c };
};
const aa = SNOW_BASES.filter((b) => b.kind === 'aa');
// pemain berdiri di titik; `clear` = pemain menumpas penjaga yang keluar (tanpa itu penjaga menghalangi sabotase)
const standAt = (d, b, sec, clear = true) => {
  const pl = { x: b.x, z: b.z };
  for (let t = 0; t < sec; t += 0.1) {
    if (clear) d.enemies.alive.forEach((e) => e.takeDamage(9999));
    d.update(0.1, { player: pl, playerAlive: true });
  }
};

test('peta salju terdaftar dengan 8 titik, 3 baterai sabotase dan rumah milik pemain', () => {
  assert.ok(MAPS.includes(SNOW_MAP));
  assert.equal(getMap('snow'), SNOW_MAP);
  assert.equal(SNOW_BASES.length, 8);
  assert.equal(aa.length, 3);
  assert.equal(SNOW_BASES.filter((b) => b.initial === 'player').length, 1);
  assert.equal(SNOW_MAP.mission.objectives.points.filter((p) => p.sabotage).length, 3);
});

test('misi dimulai di tahap infiltrasi tanpa gelombang', () => {
  const { d, enemies } = mk();
  assert.equal(d.stage, 'infiltrate');
  assert.equal(d.phase, 'infiltrate');
  for (let t = 0; t < 200; t += 0.5) d.update(0.5, { player: { x: 0, z: 270 }, playerAlive: true });
  assert.equal(d.wave, 0, 'tak ada gelombang selama infiltrasi');
  assert.equal(enemies.aliveWaveCount, 0);
  assert.equal(d.stage, 'infiltrate');
});

test('sabotase: berdiri di baterai ~16 dtk merebutnya walau kuota pasukan masih ada; base biasa tidak bisa direbut saat infiltrasi', () => {
  const { d } = mk();
  const p0 = d.points.find((p) => p.locationId === aa[0].id);
  assert.ok(p0.reserve > 0);
  standAt(d, aa[0], 8);
  assert.notEqual(p0.owner, 'player');
  standAt(d, aa[0], 12);
  assert.equal(p0.owner, 'player');
  assert.equal(p0.reserve, 0);
  assert.deepEqual(d.sabotageProgress, { done: 1, total: 3 });
  const miners = d.points.find((p) => p.locationId === 'industrial_verhal_001');
  d.points.forEach((p) => (p.reserve = 0));
  const mb = SNOW_BASES.find((b) => b.id === miners.locationId);
  standAt(d, mb, 30);
  assert.equal(miners.owner, 'enemy', 'base biasa tidak berubah saat infiltrasi');
});

test('musuh di dalam radius baterai menghalangi sabotase', () => {
  const { d, enemies } = mk();
  const p0 = d.points.find((p) => p.locationId === aa[1].id);
  const e = enemies.spawn({ x: aa[1].x + 3, z: aa[1].z, hp: 9999, speed: 0, type: 'rifleman' });
  assert.ok(e);
  d.points.forEach((p) => (p.reserve = 0));
  standAt(d, aa[1], 25, false);
  assert.notEqual(p0.owner, 'player');
});

test('ketiga baterai hancur -> tahap serbu, callback, lalu gelombang berjalan', () => {
  const { d } = mk({ attackDelaySec: 5, firstDelaySec: 1 });
  let changed = 0;
  d.callbacks.onStageChange = () => changed++;
  for (const b of aa) standAt(d, b, 18);
  assert.equal(d.stage, 'attack');
  assert.equal(changed, 1);
  assert.equal(d.phase, 'between');
  for (let t = 0; t < 8; t += 0.1) d.update(0.1, { player: { x: 0, z: 150 }, playerAlive: true });
  assert.ok(d.wave >= 1, `wave=${d.wave}`);
});

test('serialize/restore membawa tahap infiltrasi dan status sabotase', () => {
  const { d } = mk();
  standAt(d, aa[0], 20);
  const snap = JSON.parse(JSON.stringify(d.serialize()));
  const m2 = mk();
  assert.ok(m2.d.restore(snap));
  assert.equal(m2.d.stage, 'infiltrate');
  assert.equal(m2.d.phase, 'infiltrate');
  assert.deepEqual(m2.d.sabotageProgress, { done: 1, total: 3 });
});

test('tata letak baterai AA: celah masuk dan semua karung pasir berada dalam radius base', () => {
  const L = aaLayout(0, 0);
  assert.equal(L.sand.length, 7);
  assert.ok(L.sand.every((s) => Math.hypot(s.x, s.z) < 10.5));
});
