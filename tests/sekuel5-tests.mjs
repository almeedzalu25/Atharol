// Tes Sekuel 5: aturan baru WarDirector (bom berfuse, pemanduan serangan udara, ekstraksi) dan Misi 7-10.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctxStub = new Proxy(function () {}, { get: (t, k) => (k === 'canvas' ? {} : ctxStub), apply: () => ctxStub, set: () => true });
globalThis.document = Object.assign(globalThis.document ?? {}, { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }) });

const { MAPS, getMap } = await import('../js/campaign/Maps.js');
const { CollisionWorld } = await import('../js/player/Collision.js');
const { EnemyManager } = await import('../js/ai/EnemyManager.js');
const { WarDirector } = await import('../js/war/WarDirector.js');

const mk = (id, over = {}) => {
  const c = new CollisionWorld();
  const enemies = new EnemyManager(new THREE.Scene(), c, 40);
  const d = new WarDirector({ objectives: { ...getMap(id).mission.objectives, firstDelaySec: 9999, ...over }, enemies, collision: c, rng: () => 0.5 });
  const ev = { det: [], des: [], win: false, stage: [] };
  d.callbacks = { onDetonate: (e) => ev.det.push(e), onDesignate: (e) => ev.des.push(e), onWin: () => (ev.win = true), onStageChange: (s) => ev.stage.push(s) };
  return { d, enemies, ev };
};
const pt = (d, kind, map) => d.points.find((p) => p.locationId === getMap(map).bases.find((b) => b.kind === kind).id);
const run = (d, secs, player, dt = 0.25) => {
  for (let t = 0; t < secs; t += dt) d.update(dt, { player, playerAlive: true });
};

test('sekuel 5 memuat 10 peta dengan id unik', () => {
  assert.equal(MAPS.length, 10);
  assert.equal(new Set(MAPS.map((m) => m.id)).size, 10);
  assert.deepEqual(MAPS.slice(6).map((m) => m.id), ['dam', 'fogcity', 'farm', 'harbor']);
});

test('Misi 7: bom terpasang lalu meledak setelah fuse; baru setelah kedua pilar meledak tahap berganti ke serbuan', () => {
  const { d, ev } = mk('dam');
  assert.equal(d.stage, 'infiltrate');
  const w = d.points.filter((p) => p.fuse);
  assert.equal(w.length, 2);
  w.forEach((p) => (p.reserve = 0));
  run(d, 10, { x: w[0].center[0], z: w[0].center[1] });
  assert.ok(w[0].planted && !w[0].detonated);
  assert.ok(w[0].fuseLeft > 0 && w[0].fuseLeft <= 25);
  assert.equal(d.sabotageProgress.done, 0, 'belum meledak belum dihitung');
  run(d, 26, { x: 0, z: 270 });
  assert.ok(w[0].detonated);
  assert.equal(ev.det.length, 1);
  assert.equal(d.stage, 'infiltrate');
  run(d, 10, { x: w[1].center[0], z: w[1].center[1] });
  run(d, 26, { x: 0, z: 270 });
  assert.equal(ev.det.length, 2);
  assert.equal(ev.det[0].radius, 30);
  assert.equal(d.stage, 'attack');
});

test('Misi 7: fuse dan ledakan tahan serialize/restore', () => {
  const a = mk('dam');
  const p = a.d.points.find((x) => x.fuse);
  p.reserve = 0;
  run(a.d, 10, { x: p.center[0], z: p.center[1] });
  run(a.d, 5, { x: 0, z: 270 });
  const snap = JSON.parse(JSON.stringify(a.d.serialize()));
  const b = mk('dam');
  assert.ok(b.d.restore(snap));
  const q = b.d.points.find((x) => x.locationId === p.locationId);
  assert.ok(q.planted);
  assert.ok(Math.abs(q.fuseLeft - p.fuseLeft) < 1e-6);
  run(b.d, 21, { x: 0, z: 270 });
  assert.ok(q.detonated);
});

test('Misi 8: pandangan harus tepat arah, jarak 55-170 m; selesai memicu serangan udara; semua situs -> serbuan', () => {
  const { d, ev } = mk('fogcity');
  assert.equal(d.stage, 'recon');
  const s = d.points.filter((p) => p.designate);
  assert.equal(s.length, 3);
  const [sx, sz] = s[0].center;
  // membelakangi situs: tidak ada kemajuan
  run(d, 8, { x: sx, z: sz - 100, yaw: 0 });
  assert.ok(s[0].progress <= 0 && s[0].owner !== 'player');
  // terlalu dekat: tidak ada kemajuan
  run(d, 8, { x: sx, z: sz + 30, yaw: 0 });
  assert.notEqual(s[0].owner, 'player');
  // dari jarak 100 m menghadap situs (maju = -z)
  run(d, 8, { x: sx, z: sz + 100, yaw: 0 });
  assert.equal(s[0].owner, 'player');
  assert.equal(ev.des.length, 1);
  assert.equal(ev.des[0].x, sx);
  for (const p of s.slice(1)) run(d, 8, { x: p.center[0], z: p.center[1] + 100, yaw: 0 });
  assert.equal(ev.des.length, 3);
  assert.equal(d.stage, 'attack');
  assert.equal(d.designateProgress.done, 3);
});

test('Misi 8: pandangan bergeser jauh dari tengah layar tidak menghitung', () => {
  const { d } = mk('fogcity');
  const p = d.points.find((x) => x.designate);
  run(d, 10, { x: p.center[0], z: p.center[1] + 100, yaw: 1.2 });
  assert.notEqual(p.owner, 'player');
});

test('Misi 9: semua titik dikuasai memulai ekstraksi; menang hanya bila berada di LZ saat heli tiba', () => {
  const { d, ev } = mk('farm');
  assert.equal(d.stage, 'attack');
  for (const p of d.points) {
    p.owner = 'player';
    p.progress = 1;
    p.reserve = 0;
  }
  const home = d.homePoint;
  run(d, 1, { x: 0, z: 0 });
  assert.equal(d.stage, 'extract');
  assert.ok(d.extractLeft > 100 && d.extractLeft <= 150);
  assert.deepEqual(ev.stage, ['extract']);
  run(d, 155, { x: 0, z: 0 });
  assert.equal(d.extractLeft, 0);
  assert.ok(!ev.win && !d.finished, 'jauh dari LZ: belum menang');
  run(d, 1, { x: home.center[0] + 10, z: home.center[1] });
  assert.ok(ev.win);
  assert.equal(d.phase, 'won');
});

test('Misi 9: jalur menang lama (gelombang habis + semua titik) dinonaktifkan karena ada ekstraksi', () => {
  const { d, ev } = mk('farm');
  d.phase = 'waves_done';
  for (const p of d.points) {
    p.owner = 'player';
    p.progress = 1;
  }
  d.stage = 'defend';
  run(d, 1, { x: 0, z: 270 });
  assert.ok(!ev.win);
});

test('Misi 10: rantai tiga tahap penyelamatan -> serbuan -> ekstraksi', () => {
  const { d, ev } = mk('harbor');
  assert.equal(d.stage, 'rescue');
  const hs = d.points.filter((p) => p.rescue);
  assert.equal(hs.length, 2);
  for (const p of hs) {
    p.reserve = 0;
    run(d, 10, { x: p.center[0], z: p.center[1] });
  }
  assert.equal(d.stage, 'attack');
  assert.equal(d.rescueProgress.saved, 2);
  for (const p of d.points) {
    p.owner = 'player';
    p.progress = 1;
    p.reserve = 0;
  }
  run(d, 1, { x: 0, z: 0 });
  assert.equal(d.stage, 'extract');
  assert.ok(d.points.some((p) => p.hvt));
  d.extractLeft = 0.2;
  run(d, 1, { x: d.homePoint.center[0], z: d.homePoint.center[1] });
  assert.ok(ev.win);
});

test('ekstraksi tahan serialize/restore', () => {
  const a = mk('farm');
  for (const p of a.d.points) {
    p.owner = 'player';
    p.progress = 1;
    p.reserve = 0;
  }
  run(a.d, 11, { x: 0, z: 0 });
  const left = a.d.extractLeft;
  const b = mk('farm');
  assert.ok(b.d.restore(JSON.parse(JSON.stringify(a.d.serialize()))));
  assert.equal(b.d.stage, 'extract');
  assert.ok(Math.abs(b.d.extractLeft - left) < 1e-6);
});
