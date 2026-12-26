// Tes properti: >= 200 sektor acak ber-seed harus memenuhi kontrak peta.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctxStub = new Proxy(function () {}, { get: (t, k) => (k === 'canvas' ? {} : ctxStub), apply: () => ctxStub, set: () => true });
globalThis.document = Object.assign(globalThis.document ?? {}, { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }) });

const { getWorld } = await import('../js/campaign/planet/World.js');
const { buildSectorMap, pickPattern, ARCHETYPE_TEMPLATES, PATTERNS } = await import('../js/campaign/sector/SectorMap.js');
const { getMap } = await import('../js/campaign/Maps.js');
const { CollisionWorld } = await import('../js/player/Collision.js');
const { mulberry32 } = await import('../js/campaign/planet/Rng.js');
const { CATEGORY_BY_KEY } = await import('../world/WorldCategories.js');
const { WarDirector } = await import('../js/war/WarDirector.js');
const { EnemyManager } = await import('../js/ai/EnemyManager.js');

const world = getWorld();
const rnd = mulberry32(777);
const ids = new Set([world.hq, ...world.pockets.map((p) => p.hub)]);
for (const arch of Object.keys(ARCHETYPE_TEMPLATES)) for (const s of world.sectors.filter((x) => x.archetype === arch).slice(0, 6)) ids.add(s.id);
while (ids.size < 240) ids.add(Math.floor(rnd() * world.count));
const cases = [...ids].map((id, i) => [world.sectors[id], i % 8 === 0 ? 'defense' : 'assault']);

const inBox = (b, x, z, r = 0) => x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r && b.minY < 1.8 && b.maxY > 0.3;

test(`kontrak peta pada ${cases.length} sektor acak`, () => {
  const seenPatterns = new Set();
  for (const [sector, mode] of cases) {
    const m = buildSectorMap(sector, { mode });
    const tag = `${m.id} ${m.pattern}`;
    seenPatterns.add(m.pattern);
    for (const k of ['id', 'title', 'place', 'tag', 'blurb', 'missionId', 'homeId', 'halfBound', 'spawn', 'defaultLocationId', 'bases', 'parents', 'locations', 'regions', 'signs', 'mission', 'garrisonPosts', 'vehicles', 'atmosphere', 'terrain', 'seed', 'buildEnv']) assert.ok(m[k] !== undefined, `${tag} ${k}`);
    assert.equal(m.bases.length, 8, tag);
    assert.equal(new Set(m.locations.map((l) => l.name)).size, 8, `${tag} nama unik`);
    for (const l of [...m.locations, ...m.parents]) assert.ok(CATEGORY_BY_KEY.has(l.category), `${tag} kategori ${l.category}`);
    const o = m.mission.objectives;
    const reserve = o.points.reduce((a, p) => a + (p.reserve ?? 0), 0);
    assert.ok(reserve >= 1100, `${tag} reserve ${reserve}`);
    assert.ok(o.killTarget >= 1300 && o.killTarget <= 1800, `${tag} target ${o.killTarget}`);

    const c = new CollisionWorld();
    const env = m.buildEnv(c, m.seed);
    assert.ok(c.boxes.length > 60, `${tag} collider ${c.boxes.length}`);
    const free = (x, z, r, what) => {
      const hit = c.boxes.find((b) => inBox(b, x, z, r));
      assert.ok(!hit, `${tag}: ${what} (${x},${z}) menabrak ${JSON.stringify(hit)}`);
    };
    free(m.spawn.x, m.spawn.z, 0.6, 'spawn');
    for (const v of m.vehicles) free(v.x, v.z, 1.6, v.id);
    for (const s of m.signs) free(s.position[0], s.position[2], 0.2, 'papan');
    for (const p of m.garrisonPosts()) free(p.x, p.z, 0.3, 'pos sekutu');
    for (const b of m.bases) {
      assert.ok(Math.abs(b.x) < m.halfBound - 20 && Math.abs(b.z) < m.halfBound - 20, `${tag} batas`);
      free(b.x, b.z, 1.0, b.name);
    }
    for (const a of m.bases) for (const b of m.bases) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 70, `${tag} pos terlalu dekat`);
    env.dispose();
  }
  for (const k of Object.keys(PATTERNS)) assert.ok(seenPatterns.has(k), `pola tak pernah muncul: ${k}`);
});

test('peta sektor deterministik (termasuk collider) dan bisa dipulihkan dari id', () => {
  const s = world.sectors[123];
  const a = buildSectorMap(s);
  const b = getMap('sector:123');
  const run = (m) => {
    const c = new CollisionWorld();
    m.buildEnv(c, m.seed);
    return c.boxes;
  };
  assert.deepEqual(a.bases, b.bases);
  assert.deepEqual(a.mission, b.mission);
  assert.deepEqual(run(a), run(b));
  assert.equal(getMap('sector:123:def').pattern, 'bertahan');
  assert.equal(pickPattern(s), a.pattern);
});

test('tiap pola membuat WarDirector yang bisa berjalan dan diselesaikan', () => {
  const seen = new Set();
  for (const [sector, mode] of cases) {
    const m = buildSectorMap(sector, { mode });
    if (seen.has(m.pattern)) continue;
    seen.add(m.pattern);
    const c = new CollisionWorld();
    m.buildEnv(c, m.seed);
    const enemies = new EnemyManager(new THREE.Scene(), c, 40);
    const d = new WarDirector({ objectives: m.mission.objectives, enemies, collision: c, rng: mulberry32(1) });
    const stage = { serbu: 'attack', bom: 'infiltrate', infiltrasi: 'infiltrate', konvoi: 'escort', sandera: 'rescue', pemanduan: 'recon', ekstraksi: 'attack', hvt: 'attack', bertahan: 'defend' }[m.pattern];
    assert.equal(d.stage, stage, m.pattern);
    for (let i = 0; i < 400; i++) d.update(0.25, { player: { x: 0, z: 260, yaw: 0 }, playerAlive: true });
    assert.ok(!d.finished, `${m.pattern} selesai sendiri`);
    if (d.convoy) assert.ok(d.convoy.length > 300 && d.convoy.gates.length === 7);
  }
  assert.equal(seen.size, Object.keys(PATTERNS).length);
});
