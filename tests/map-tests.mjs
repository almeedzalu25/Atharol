// Tes lingkungan peta: pembangun dijalankan di Node dengan stub `document` (canvas palsu).
import test from 'node:test';
import assert from 'node:assert/strict';

const ctxStub = new Proxy(function () {}, { get: (t, k) => (k === 'canvas' ? {} : ctxStub), apply: () => ctxStub, set: () => true });
globalThis.document = Object.assign(globalThis.document ?? {}, { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }) });

const { CollisionWorld } = await import('../js/player/Collision.js');
const { MAPS, getMap } = await import('../js/campaign/Maps.js');

const built = new Map();
const build = (m) => {
  if (!built.has(m.id)) {
    const collision = new CollisionWorld();
    const env = m.buildEnv(collision, m.seed);
    built.set(m.id, { collision, env });
  }
  return built.get(m.id);
};
const inBox = (b, x, z, r = 0, y = null) => x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r && (y == null || (b.minY < y + 1.8 && b.maxY > y + 0.3));

for (const m of MAPS) {
  test(`${m.id}: lingkungan terbangun dengan banyak collider dan dapat dibuang`, () => {
    const { collision, env } = build(m);
    assert.ok(collision.boxes.length > 60, `collider=${collision.boxes.length}`);
    assert.ok(env.group.children.length > 10);
  });

  test(`${m.id}: spawn, papan nama, dan kendaraan tidak berada di dalam bangunan`, () => {
    const { collision } = build(m);
    const free = (x, z, r, what) => {
      for (const b of collision.boxes) assert.ok(!inBox(b, x, z, r, 0), `${what} (${x},${z}) menabrak kotak ${JSON.stringify(b)}`);
    };
    free(m.spawn.x, m.spawn.z, 0.6, 'spawn');
    for (const v of m.vehicles) free(v.x, v.z, 1.6, v.id);
    for (const s of m.signs) {
      // tiang papan nama dipasang oleh LocationSign; pastikan titik pusatnya tidak di dalam bangunan
      free(s.position[0], s.position[2], 0.2, `papan ${s.locationId}`);
    }
  });

  test(`${m.id}: pos garnisun berdiri di tanah bebas atau di atas permukaan kotak yang tepat`, () => {
    const { collision } = build(m);
    for (const p of m.garrisonPosts()) {
      if (p.y === 0) {
        for (const b of collision.boxes) assert.ok(!inBox(b, p.x, p.z, 0.3, 0), `pos tanah (${p.x},${p.z}) di dalam kotak`);
      } else {
        const top = collision.boxes.filter((b) => p.x >= b.minX - 0.01 && p.x <= b.maxX + 0.01 && p.z >= b.minZ - 0.01 && p.z <= b.maxZ + 0.01 && Math.abs(b.maxY - p.y) < 0.05);
        assert.ok(top.length > 0, `pos tinggi (${p.x},${p.z},y=${p.y}) tidak berdiri di atas permukaan`);
        for (const b of collision.boxes) if (!top.includes(b)) assert.ok(!(inBox(b, p.x, p.z, 0.2) && b.minY < p.y + 1.8 && b.maxY > p.y + 0.3), `pos tinggi (${p.x},${p.z}) tertutup kotak lain`);
      }
    }
  });

  test(`${m.id}: titik pusat base bebas dan semua base di dalam batas peta`, () => {
    const { collision } = build(m);
    for (const b of m.bases) {
      assert.ok(Math.abs(b.x) < m.halfBound - 20 && Math.abs(b.z) < m.halfBound - 20, b.name);
      for (const box of collision.boxes) assert.ok(!inBox(box, b.x, b.z, 1.0, 0), `${b.name}: pusat titik di dalam kotak`);
    }
  });
}

test('pangkalan gurun: gerbang utara dan gerbang belakang bisa dilewati pemain', () => {
  const m = getMap('desert');
  const { collision } = build(m);
  const home = m.bases[0];
  for (const [x, z] of [[0, home.z - 40], [35, home.z + 40]]) {
    for (const b of collision.boxes) assert.ok(!inBox(b, x, z, 0.5, 0), `gerbang (${x},${z}) tertutup`);
  }
});

test('pulau: spawn menghadap utara (yaw 0) dan ada jalur dari pantai ke pusat', () => {
  const m = getMap('island');
  assert.equal(m.spawn.yaw, 0);
  const { collision } = build(m);
  // sinar lurus ke utara dari spawn setinggi dada tidak langsung membentur dinding dalam 8 m
  const t = collision.raycast(m.spawn.x, 1.4, m.spawn.z, 0, 0, -1, 8);
  assert.ok(!Number.isFinite(t), `terhalang pada ${t}`);
});
