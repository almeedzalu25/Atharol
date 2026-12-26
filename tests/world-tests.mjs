import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorld } from '../js/campaign/planet/World.js';
import { BAL } from '../js/campaign/sim/BalanceConfig.js';

const w = buildWorld(3278);

test('grid: tepat 5.540 sel dan daratan 41%', () => {
  assert.equal(w.grid.size, 5540);
  assert.equal(w.count, 2271);
  assert.ok(Math.abs(w.count / w.grid.size - 0.41) < 0.0005);
});

test('kepemilikan awal 23% Maxetar / 77% Delerath', () => {
  const max = w.sectors.filter((s) => s.pocket >= 0).length;
  assert.equal(max, 522);
  assert.equal(w.count - max, 1749);
  assert.ok(w.pockets.every((p) => p.size > 0 && w.sectors[p.hub].pocket === p.id && w.sectors[p.hub].archetype === 'pelabuhan-pemurnian'));
});

test('dunia deterministik: seed sama identik, seed lain berbeda', () => {
  const a = buildWorld(3278);
  assert.deepEqual(a.sectors, w.sectors);
  assert.deepEqual(a.neighbors, w.neighbors);
  assert.notDeepEqual(buildWorld(99).sectors.map((s) => s.name), w.sectors.map((s) => s.name));
});

test('graf tetangga simetris dan seluruhnya tersambung; ada jembatan laut', () => {
  for (let s = 0; s < w.count; s++) for (const t of w.neighbors[s]) assert.ok(w.neighbors[t].includes(s));
  const seen = new Set([0]);
  const q = [0];
  for (const s of q) for (const t of w.neighbors[s]) if (!seen.has(t)) {
    seen.add(t);
    q.push(t);
  }
  assert.equal(seen.size, w.count);
  assert.ok(w.bridges.length > 0);
});

test('nama sektor dan kota unik global; semua arketipe muncul; kekuatan sesuai kanon', () => {
  const names = w.sectors.flatMap((s) => [s.proper, s.city]).map((n) => n.toLowerCase().replace(/[^a-z]/g, ''));
  assert.equal(new Set(names).size, names.length);
  const used = new Set(w.sectors.map((s) => s.archetype));
  for (const k of Object.keys(BAL.archetype)) assert.ok(used.has(k), k);
  const total = w.sectors.filter((s) => s.pocket < 0).reduce((a, s) => a + s.garrison, 0);
  assert.ok(Math.abs(total - 410e6) < 3000, String(total));
  assert.ok(w.sectors[w.hq].hq && w.sectors[w.hq].pocket < 0);
});
