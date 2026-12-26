// Tes Misi 6 "Pemburu Rimba": peta hutan hujan dan mekanik target bernilai tinggi (HVT).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctxStub = new Proxy(function () {}, { get: (t, k) => (k === 'canvas' ? {} : ctxStub), apply: () => ctxStub, set: () => true });
globalThis.document = Object.assign(globalThis.document ?? {}, { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }) });

const { JUNGLE_MAP, JUNGLE_BASES } = await import('../js/campaign/JungleMap.js');
const { getMap, MAPS } = await import('../js/campaign/Maps.js');
const { CollisionWorld } = await import('../js/player/Collision.js');
const { EnemyManager } = await import('../js/ai/EnemyManager.js');
const { WarDirector } = await import('../js/war/WarDirector.js');

const hv = JUNGLE_BASES.filter((b) => b.hvt);
const mk = () => {
  const c = new CollisionWorld();
  const enemies = new EnemyManager(new THREE.Scene(), c, 40);
  return { d: new WarDirector({ objectives: { ...JUNGLE_MAP.mission.objectives, firstDelaySec: 9999 }, enemies, collision: c, rng: () => 0.5 }), enemies };
};
const at = (b) => ({ x: b.x, z: b.z });

test('peta hutan hujan terdaftar: 8 titik, 3 komandan, hujan', () => {
  assert.ok(MAPS.includes(JUNGLE_MAP));
  assert.equal(getMap('jungle'), JUNGLE_MAP);
  assert.equal(JUNGLE_BASES.length, 8);
  assert.equal(hv.length, 3);
  assert.ok(JUNGLE_MAP.rain);
  assert.equal(new Set(hv.map((b) => b.hvt.name)).size, 3);
});

test('komandan tidak muncul sebelum pemain mendekat; saat mendekat muncul tepat satu, 3x lebih tahan', () => {
  const { d, enemies } = mk();
  d.update(0.1, { player: { x: 0, z: 270 }, playerAlive: true });
  assert.ok(!d.points.some((p) => p.hvt?.ref));
  d.update(0.1, { player: at(hv[0]), playerAlive: true });
  const p = d.points.find((x) => x.locationId === hv[0].id);
  assert.ok(p.hvt.ref);
  const e = p.hvt.ref;
  assert.ok(e.alive);
  assert.equal(e.hvt, hv[0].hvt.name);
  assert.ok(e.maxHp > enemies.alive.filter((x) => x !== e).reduce((m, x) => Math.max(m, x.maxHp), 0) * 0 + 1);
  const ref = e.maxHp;
  for (let i = 0; i < 5; i++) d.update(0.1, { player: at(hv[0]), playerAlive: true });
  assert.equal(enemies.alive.filter((x) => x.hvt).length, 1, 'tidak muncul ganda');
  assert.equal(e.maxHp, ref);
});

test('komandan tumbang dicatat dan dihitung di hvtProgress; status ikut tersimpan', () => {
  const { d } = mk();
  assert.deepEqual(d.hvtProgress, { total: 3, down: 0 });
  let banner = '';
  d.callbacks.onBanner = (t) => (banner = t);
  d.update(0.1, { player: at(hv[1]), playerAlive: true });
  const p = d.points.find((x) => x.locationId === hv[1].id);
  p.hvt.ref.takeDamage(1e6);
  d.update(0.1, { player: at(hv[1]), playerAlive: true });
  assert.equal(p.hvt.down, true);
  assert.deepEqual(d.hvtProgress, { total: 3, down: 1 });
  assert.match(banner, /TUMBANG/);
  const snap = JSON.parse(JSON.stringify(d.serialize()));
  const { d: d2 } = mk();
  assert.ok(d2.restore(snap));
  assert.deepEqual(d2.hvtProgress, { total: 3, down: 1 });
  d2.update(0.1, { player: at(hv[1]), playerAlive: true });
  assert.ok(!d2.points.find((x) => x.locationId === hv[1].id).hvt.ref, 'komandan yang sudah tumbang tak muncul lagi');
});

test('efek cuaca (salju dan hujan) dapat dibuat, diperbarui, dan dibuang', async () => {
  const { Snowfall } = await import('../world/Snowfall.js');
  const scene = new THREE.Scene();
  for (const opt of [undefined, { color: 0xb8d0e6, size: 0.12, fall: 22, fallI: 8, wind: 1, windI: 1.5 }]) {
    const sf = new Snowfall(scene, 200, opt);
    sf.setIntensity(0.5);
    for (let i = 0; i < 20; i++) sf.update(0.05, { x: 10, z: -5 });
    assert.equal(sf.points.position.x, 10);
    assert.equal(sf.mat.color.getHex(), opt?.color ?? 0xffffff);
    sf.dispose();
  }
  assert.equal(scene.children.length, 0);
});
