import test from 'node:test';
import assert from 'node:assert/strict';

const { ScoreSystem, SCORE } = await import('../js/war/ScoreSystem.js');
const { Killstreaks, STREAKS, STREAK_ORDER, AIRSTRIKE, airstrikeBombs } = await import('../js/war/Killstreaks.js');
const { radarProject, radarVisible, RADAR_RANGE, FIRE_REVEAL } = await import('../js/ui/Radar.js');

test('skor: poin per tipe, headshot, jarak jauh, sumber khusus; granat/orbital tanpa bonus headshot', () => {
  const s = new ScoreSystem();
  let r = s.registerKill({ type: 'rifleman', head: false, src: 'gun', dist: 10 });
  assert.equal(r.pts, 100);
  s.update(10);
  r = s.registerKill({ type: 'sniper', head: true, src: 'gun', dist: 90 });
  assert.equal(r.pts, 150 + SCORE.headshot + SCORE.longshot);
  assert.ok(r.medals.some((m) => m.name === 'Tembakan Jauh'));
  s.update(10);
  r = s.registerKill({ type: 'rifleman', head: true, src: 'orbital', dist: 5 });
  assert.equal(r.pts, 100 + SCORE.source.orbital[1], 'tak ada bonus headshot dari ledakan');
  assert.equal(s.kills, 3);
  assert.equal(s.headshots, 1);
});

test('skor: multi-kill dalam 3.5 dtk memberi medali bertingkat dan reset setelah jeda', () => {
  const s = new ScoreSystem();
  const names = [];
  for (let i = 0; i < 5; i++) {
    const r = s.registerKill({ type: 'rifleman', src: 'gun' });
    names.push(...r.medals.map((m) => m.name));
    s.update(1);
  }
  assert.deepEqual(names, ['Double Kill', 'Triple Kill', 'Quad Kill', 'Gelombang Maut']);
  assert.equal(s.best, 5);
  s.update(5);
  const r = s.registerKill({ type: 'rifleman', src: 'gun' });
  assert.equal(r.medals.length, 0, 'jeda lama mengulang hitungan');
  const total = 100 * 6 + 100 + 200 + 300 + 400;
  assert.equal(s.score, total);
});

test('skor: bonus base/gelombang, serialize/restore', () => {
  const s = new ScoreSystem();
  const b = s.bonus(SCORE.base, 'Base Direbut');
  assert.equal(b.pts, 300);
  assert.equal(s.score, 300);
  const t = new ScoreSystem();
  assert.ok(t.restore(JSON.parse(JSON.stringify(s.serialize()))));
  assert.equal(t.score, 300);
  assert.equal(t.restore(null), false);
});

test('rentetan: rantai UAV 300 → serangan udara 800 → heli 1500 → orbital 2500, lalu mengulang', () => {
  const k = new Killstreaks();
  assert.deepEqual(k.addPoints(300), [], 'nonaktif di luar misi');
  k.reset(true);
  assert.deepEqual(k.addPoints(299), []);
  assert.deepEqual(k.addPoints(1), ['uav']);
  assert.deepEqual(k.addPoints(500), ['airstrike']);
  assert.deepEqual(k.addPoints(700), ['heli']);
  assert.equal(k.next().id, 'orbital');
  assert.deepEqual(k.addPoints(1000), ['orbital']);
  assert.equal(k.next().id, 'uav', 'rantai mengulang');
  assert.equal(k.pts, 0);
  // lompatan besar mendapat beberapa sekaligus
  assert.deepEqual(k.addPoints(900), ['uav', 'airstrike']);
  assert.equal(k.inv.uav, 2);
});

test('rentetan: konsumsi, batas stok, UAV menyala 25 dtk, simpan/pulihkan', () => {
  const k = new Killstreaks();
  k.reset(true);
  k.addPoints(300);
  assert.equal(k.consume('uav'), true);
  assert.equal(k.consume('uav'), false);
  k.activateUav();
  assert.equal(k.uavActive, true);
  k.update(24);
  assert.equal(k.uavActive, true);
  k.update(2);
  assert.equal(k.uavActive, false);
  // batas stok 2: yang ketiga hilang
  for (let i = 0; i < 3; i++) {
    k.reset(true);
    k.addPoints(300);
  }
  const m = new Killstreaks();
  m.reset(true);
  m.addPoints(900);
  const snap = JSON.parse(JSON.stringify(m.serialize()));
  const n = new Killstreaks();
  n.reset(true);
  assert.ok(n.restore(snap));
  assert.equal(n.inv.uav, 1);
  assert.equal(n.inv.airstrike, 1);
  assert.equal(n.next().id, 'heli');
  for (const id of STREAK_ORDER) assert.ok(STREAKS[id].cost > 0 && STREAKS[id].key);
});

test('serangan udara: 7 bom berjarak 15 m sepanjang arah, berpusat di target, jatuh berurutan', () => {
  const b = airstrikeBombs(100, 50, 0, -1);
  assert.equal(b.length, AIRSTRIKE.bombs);
  assert.ok(b.every((q) => Math.abs(q.x - 100) < 1e-9));
  assert.ok(Math.abs((b[0].z + b[6].z) / 2 - 50) < 1e-9);
  assert.ok(Math.abs(Math.abs(b[1].z - b[0].z) - AIRSTRIKE.spacing) < 1e-9);
  for (let i = 1; i < b.length; i++) assert.ok(b[i].t > b[i - 1].t);
  assert.equal(b[0].t, AIRSTRIKE.delay);
  const d = airstrikeBombs(0, 0, 3, 4);
  assert.ok(Math.abs(Math.hypot(d[6].x - d[0].x, d[6].z - d[0].z) - 6 * AIRSTRIKE.spacing) < 1e-9);
});

test('radar: proyeksi relatif arah pandang (atas = depan, kanan = kanan) dan aturan musuh terlihat', () => {
  // yaw 0 menghadap -Z: titik di -Z = depan = y negatif (atas layar)
  let q = radarProject(0, 0, 0, 0, -45, RADAR_RANGE);
  assert.ok(Math.abs(q.x) < 1e-9 && Math.abs(q.y + 0.5) < 1e-9 && Math.abs(q.d - 0.5) < 1e-9);
  // +X = kanan saat yaw 0
  q = radarProject(0, 0, 0, 90, 0, RADAR_RANGE);
  assert.ok(Math.abs(q.x - 1) < 1e-9 && Math.abs(q.y) < 1e-9);
  // menghadap +X (yaw = -90°): depan adalah +X
  q = radarProject(0, 0, -Math.PI / 2, 90, 0, RADAR_RANGE);
  assert.ok(Math.abs(q.y + 1) < 1e-9 && Math.abs(q.x) < 1e-9);
  assert.equal(radarVisible({ sinceFire: 99 }, false), false);
  assert.equal(radarVisible({ sinceFire: 1 }, false), true);
  assert.equal(radarVisible({ sinceFire: FIRE_REVEAL + 1 }, false), false);
  assert.equal(radarVisible({ sinceFire: 99 }, true), true);
});

test('efek rentetan: ledakan, penanda, jet, dan heli berjalan dan bisa dibuang', async () => {
  const THREE = await import('three');
  const { StreakFx } = await import('../js/war/StreakFx.js');
  const fx = new StreakFx(new THREE.Scene());
  fx.showMarker(10, 20, 0, -1);
  assert.equal(fx.marker.visible, true);
  fx.startJets(0, 0, 0, -1, 1, 5);
  for (let i = 0; i < 700; i++) fx.update(0.01);
  assert.ok(fx.jets.every((j) => j.t < 0), 'jet selesai melintas');
  for (let i = 0; i < 14; i++) fx.explode(i, 0, 0, 16); // melebihi kolam: didaur ulang
  for (let i = 0; i < 200; i++) fx.update(0.01);
  assert.ok(fx.blasts.every((b) => b.t < 0));
  fx.setHeli(true);
  const r0 = fx.rotor.rotation.y;
  fx.update(0.1);
  assert.ok(fx.rotor.rotation.y > r0);
  fx.placeHeli(1, 30, 2, 0.5);
  fx.hideMarker();
  fx.clear();
  assert.equal(fx.heli.visible, false);
  fx.dispose();
});
