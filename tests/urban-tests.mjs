// Tes Misi 5 "Reruntuhan Kassel": peta kota runtuh dan tahap penyelamatan sandera bertenggat.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctxStub = new Proxy(function () {}, { get: (t, k) => (k === 'canvas' ? {} : ctxStub), apply: () => ctxStub, set: () => true });
globalThis.document = Object.assign(globalThis.document ?? {}, { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }) });

const { URBAN_MAP, URBAN_BASES } = await import('../js/campaign/UrbanMap.js');
const { getMap, MAPS } = await import('../js/campaign/Maps.js');
const { CollisionWorld } = await import('../js/player/Collision.js');
const { EnemyManager } = await import('../js/ai/EnemyManager.js');
const { WarDirector } = await import('../js/war/WarDirector.js');
const { ruinCourt } = await import('../world/UrbanEnvironment.js');

const hostages = URBAN_BASES.filter((b) => b.rescue);
const mk = (over = {}) => {
  const c = new CollisionWorld();
  const enemies = new EnemyManager(new THREE.Scene(), c, 40);
  const d = new WarDirector({ objectives: { ...URBAN_MAP.mission.objectives, ...over }, enemies, collision: c, rng: () => 0.5 });
  return { d, enemies, c };
};
const stand = (d, b, sec, clear = true) => {
  for (let t = 0; t < sec; t += 0.1) {
    if (clear) d.enemies.alive.forEach((e) => e.takeDamage(9999));
    d.update(0.1, { player: { x: b.x, z: b.z }, playerAlive: true });
  }
};
const idle = (d, sec) => {
  for (let t = 0; t < sec; t += 0.5) d.update(0.5, { player: { x: 0, z: 270 }, playerAlive: true });
};

test('peta kota runtuh terdaftar: 4 titik sandera bertenggat berbeda, rumah milik pemain', () => {
  assert.ok(MAPS.includes(URBAN_MAP));
  assert.equal(getMap('urban'), URBAN_MAP);
  assert.equal(URBAN_BASES.length, 8);
  assert.equal(hostages.length, 4);
  assert.equal(new Set(hostages.map((b) => b.rescue.deadline)).size, 4);
  assert.equal(URBAN_BASES.filter((b) => b.initial === 'player').length, 1);
});

test('misi mulai di tahap rescue; selama itu tak ada gelombang dan base biasa tak bisa direbut', () => {
  const { d } = mk();
  assert.equal(d.stage, 'rescue');
  assert.equal(d.phase, 'rescue');
  idle(d, 100);
  assert.equal(d.wave, 0);
  d.points.forEach((p) => (p.reserve = 0));
  const plaza = URBAN_BASES.find((b) => b.kind === 'plaza');
  stand(d, plaza, 40);
  assert.equal(d.points.find((p) => p.locationId === plaza.id).owner, 'enemy');
});

test('menyelamatkan sandera: berdiri ±8 dtk tanpa musuh; musuh di radius menghalangi', () => {
  const { d, enemies } = mk();
  const b = hostages[0];
  const p = d.points.find((x) => x.locationId === b.id);
  stand(d, b, 4);
  assert.notEqual(p.owner, 'player');
  stand(d, b, 8);
  assert.equal(p.owner, 'player');
  assert.deepEqual({ saved: d.rescueProgress.saved, lost: d.rescueProgress.lost }, { saved: 1, lost: 0 });
  const { d: d2, enemies: en2 } = mk();
  d2.points.forEach((q) => (q.reserve = 0));
  en2.spawn({ x: hostages[1].x + 3, z: hostages[1].z, hp: 9999, speed: 0, type: 'rifleman' });
  stand(d2, hostages[1], 25, false);
  assert.notEqual(d2.points.find((x) => x.locationId === hostages[1].id).owner, 'player');
});

test('tenggat habis: sandera gugur; 2 gugur = misi gagal, 1 gugur masih boleh', () => {
  const { d } = mk();
  let lost = '';
  d.callbacks.onLose = (w) => (lost = w);
  idle(d, 335);
  assert.equal(d.rescueProgress.lost, 1);
  assert.notEqual(d.phase, 'lost');
  idle(d, 70);
  assert.equal(d.rescueProgress.lost, 2);
  assert.equal(d.phase, 'lost');
  assert.match(lost, /sandera/i);
});

test('semua sandera terselesaikan -> tahap serbu; sandera gugur tidak menghalangi kemenangan', () => {
  const { d } = mk({ attackDelaySec: 5, firstDelaySec: 1 });
  let changed = 0;
  d.callbacks.onStageChange = () => changed++;
  for (const b of hostages.slice(0, 3)) stand(d, b, 12);
  assert.equal(d.stage, 'rescue');
  idle(d, 545); // sandera ke-4 gugur (tenggat 540)
  assert.equal(d.rescueProgress.saved, 3);
  assert.equal(d.rescueProgress.lost, 1);
  assert.equal(d.stage, 'attack');
  assert.equal(changed, 1);
  // sandera yang gugur tidak bisa direbut lagi dan tidak diperlukan untuk menang
  d.points.forEach((p) => {
    if (!p.lost) {
      p.owner = 'player';
      p.progress = 1;
    }
  });
  d.phase = 'waves_done';
  d.update(0.1, { player: { x: 0, z: 0 }, playerAlive: true });
  assert.equal(d.phase, 'won');
});

test('serialize/restore membawa tenggat, status gugur, dan tahap rescue', () => {
  const { d } = mk();
  stand(d, hostages[0], 12);
  idle(d, 340);
  const snap = JSON.parse(JSON.stringify(d.serialize()));
  const { d: d2 } = mk();
  assert.ok(d2.restore(snap));
  assert.equal(d2.stage, 'rescue');
  assert.deepEqual(d2.rescueProgress, d.rescueProgress);
});

test('halaman reruntuhan: dinding di luar radius capture agar titik bebas', () => {
  const w = ruinCourt(0, 0);
  assert.ok(w.every((x) => Math.hypot(x.x, x.z) - Math.max(x.w, x.d) / 2 < 20));
  assert.ok(w.every((x) => !(Math.abs(x.x) < 10.5 && Math.abs(x.z) < 10.5)));
});
