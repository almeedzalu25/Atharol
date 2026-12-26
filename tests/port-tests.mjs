// Tes Misi 4 "Evakuasi Terakhir": peta pelabuhan malam dan mekanik pengawalan konvoi.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctxStub = new Proxy(function () {}, { get: (t, k) => (k === 'canvas' ? {} : ctxStub), apply: () => ctxStub, set: () => true });
globalThis.document = Object.assign(globalThis.document ?? {}, { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }) });

const { PORT_MAP, PORT_BASES } = await import('../js/campaign/PortMap.js');
const { getMap, MAPS } = await import('../js/campaign/Maps.js');
const { Convoy } = await import('../js/war/Convoy.js');
const { CollisionWorld } = await import('../js/player/Collision.js');
const { EnemyManager } = await import('../js/ai/EnemyManager.js');
const { WarDirector } = await import('../js/war/WarDirector.js');
const { PORT_ROUTE, routeClearance } = await import('../world/PortEnvironment.js');

const simple = (over = {}) => new Convoy({ route: [[0, 0], [0, 100], [100, 100]], trucks: 2, spacing: 10, speed: 5, hp: 100, gates: [{ pointId: 'g', s: 50 }], leash: 60, ...over });
const run = (c, sec, ctx) => {
  for (let t = 0; t < sec; t += 0.1) c.update(0.1, ctx);
};

test('peta pelabuhan terdaftar: malam, 8 titik, rute bebas bangunan', async () => {
  assert.ok(MAPS.includes(PORT_MAP));
  assert.equal(getMap('port'), PORT_MAP);
  assert.equal(PORT_BASES.length, 8);
  assert.ok(PORT_MAP.night);
  const collision = new CollisionWorld();
  PORT_MAP.buildEnv(collision, PORT_MAP.seed);
  // titik-titik sepanjang rute tidak boleh menembus collider (truk lewat)
  for (let i = 1; i < PORT_ROUTE.length; i++) {
    const [ax, az] = PORT_ROUTE[i - 1];
    const [bx, bz] = PORT_ROUTE[i];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3);
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n;
      const z = az + ((bz - az) * k) / n;
      for (const b of collision.boxes) {
        const hit = x > b.minX - 2.2 && x < b.maxX + 2.2 && z > b.minZ - 2.2 && z < b.maxZ + 2.2 && b.minY < 3;
        assert.ok(!hit, `rute (${x.toFixed(0)},${z.toFixed(0)}) menabrak ${JSON.stringify(b)}`);
      }
    }
  }
  assert.ok(routeClearance(0, 150) < 1);
});

test('konvoi: bergerak, berhenti di gerbang sampai dibuka, lalu tiba di ujung rute', () => {
  const c = simple();
  let open = false;
  const ctx = { player: { x: 0, z: 0 }, enemies: [], gateOpen: () => open };
  run(c, 6, { ...ctx, player: { x: 0, z: c.head.z } });
  assert.ok(c.s > 20 && c.s <= 50);
  for (let t = 0; t < 30; t += 0.1) c.update(0.1, { ...ctx, player: { x: 0, z: c.head.z } });
  assert.equal(c.status, 'gate');
  assert.ok(Math.abs(c.s - 50) < 0.01, `s=${c.s}`);
  assert.equal(c.waitingFor, 'g');
  open = true;
  for (let t = 0; t < 60 && !c.arrived; t += 0.1) c.update(0.1, { ...ctx, gateOpen: () => open, player: { x: c.head.x, z: c.head.z } });
  assert.ok(c.arrived);
  assert.equal(c.status, 'arrived');
});

test('konvoi menunggu saat pemain terlalu jauh dan berhenti saat ada kontak musuh', () => {
  const c = simple({ gates: [] });
  run(c, 3, { player: { x: 300, z: 300 }, enemies: [] });
  assert.equal(c.status, 'leash');
  assert.equal(c.s, 0);
  run(c, 2, { player: { x: 0, z: 0 }, enemies: [] });
  const s1 = c.s;
  assert.ok(s1 > 5);
  const near = { pos: { x: c.head.x + 3, z: c.head.z } };
  run(c, 2, { player: { x: 0, z: c.head.z }, enemies: [near] });
  assert.equal(c.status, 'contact');
  assert.equal(c.s, s1);
});

test('musuh dekat mengurangi HP konvoi (maks. 6 penembak)', () => {
  const c = simple({ gates: [] });
  const e = (n) => Array.from({ length: n }, () => ({ pos: { x: 2, z: 2 } }));
  run(c, 10, { player: { x: 0, z: 0 }, enemies: e(2) });
  const lost2 = c.maxHp - c.hp;
  const c2 = simple({ gates: [] });
  run(c2, 10, { player: { x: 0, z: 0 }, enemies: e(20) });
  const lost20 = c2.maxHp - c2.hp;
  assert.ok(lost2 > 0 && lost20 > lost2);
  assert.ok(lost20 <= 6 * 1.6 * 10 + 2, `lost=${lost20}`);
  // musuh jauh tidak merusak
  const c3 = simple({ gates: [] });
  run(c3, 5, { player: { x: 0, z: 0 }, enemies: [{ pos: { x: 90, z: 0 } }] });
  assert.equal(c3.hp, c3.maxHp);
});

test('direktur pengawalan: mulai di tahap escort, gerbang mengikuti kepemilikan titik, HP habis = kalah, tiba = menang', () => {
  const c = new CollisionWorld();
  const enemies = new EnemyManager(new THREE.Scene(), c, 40);
  const mk = () => new WarDirector({ objectives: { ...PORT_MAP.mission.objectives, firstDelaySec: 9999 }, enemies, collision: c, rng: () => 0.5 });
  const d = mk();
  assert.equal(d.stage, 'escort');
  assert.ok(d.convoy);
  assert.equal(d.convoy.gates.length, 7);
  const pl = () => ({ x: d.convoy.head.x, z: d.convoy.head.z });
  const origUpdate = d.update.bind(d);
  d.update = (dt, ctx) => {
    enemies.alive.forEach((e) => e.takeDamage(9999)); // pemain menumpas semua musuh
    origUpdate(dt, ctx);
  };
  for (let t = 0; t < 60; t += 0.1) d.update(0.1, { player: pl(), playerAlive: true });
  assert.equal(d.convoy.status, 'gate', 'berhenti sebelum titik pertama');
  assert.equal(d.convoy.waitingFor, PORT_BASES[1].id);
  const sBefore = d.convoy.s;
  // musuh di dekat konvoi tak ada, buka titik 1..7 satu per satu
  for (const b of PORT_BASES.slice(1)) {
    const p = d.points.find((x) => x.locationId === b.id);
    p.owner = 'player';
    p.progress = 1;
    for (let t = 0; t < 120 && d.convoy.waitingFor !== null && d.convoy.status !== 'gate'; t += 0.1) d.update(0.1, { player: pl(), playerAlive: true });
    for (let t = 0; t < 120; t += 0.1) {
      if (d.finished) break;
      d.update(0.1, { player: pl(), playerAlive: true });
      if (d.convoy.status === 'gate') break;
    }
  }
  assert.ok(d.convoy.s > sBefore);
  for (let t = 0; t < 200 && !d.finished; t += 0.1) d.update(0.1, { player: pl(), playerAlive: true });
  assert.equal(d.phase, 'won');
  // kalah
  const d2 = mk();
  let lost = '';
  d2.callbacks.onLose = (w) => (lost = w);
  d2.convoy.hp = 0;
  d2.update(0.1, { player: { x: 0, z: 250 }, playerAlive: true });
  assert.equal(d2.phase, 'lost');
  assert.match(lost, /Konvoi/);
});

test('goalFor penyerang gelombang mengarah ke konvoi; serialize/restore membawa status konvoi', () => {
  const c = new CollisionWorld();
  const enemies = new EnemyManager(new THREE.Scene(), c, 40);
  const d = new WarDirector({ objectives: PORT_MAP.mission.objectives, enemies, collision: c, rng: () => 0.5 });
  d.convoy.s = 40;
  d.convoy.hp = 321;
  const g = d.goalFor({ pos: { x: 100, z: 0 } });
  assert.ok(Math.hypot(g.x - d.convoy.head.x, g.z - d.convoy.head.z) < 0.001);
  const snap = JSON.parse(JSON.stringify(d.serialize()));
  const d2 = new WarDirector({ objectives: PORT_MAP.mission.objectives, enemies: new EnemyManager(new THREE.Scene(), new CollisionWorld(), 40), collision: new CollisionWorld(), rng: () => 0.5 });
  assert.ok(d2.restore(snap));
  assert.equal(d2.stage, 'escort');
  assert.equal(d2.convoy.s, 40);
  assert.equal(d2.convoy.hp, 321);
});
