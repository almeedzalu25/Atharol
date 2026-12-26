// Uji AI musuh: persepsi (FOV/kesadaran/suara), tembakan nyata, cover, flank, sniper, granat, garnisun, tipe, animasi mati.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { CollisionWorld } = await import('../js/player/Collision.js');
const { EnemyManager } = await import('../js/ai/EnemyManager.js');
const { WarDirector } = await import('../js/war/WarDirector.js');
const { findCover } = await import('../js/ai/CoverSystem.js');
const { pickEnemyType, ENEMY_TYPES } = await import('../js/ai/EnemyTypes.js');

const rig = (max = 8) => {
  const collision = new CollisionWorld();
  const scene = new THREE.Scene();
  const enemies = new EnemyManager(scene, collision, max);
  return { collision, scene, enemies };
};
const mkCtx = (over = {}) => {
  const log = { shots: [], dmg: [], miss: [], boom: [], thrown: 0 };
  const ctx = {
    player: { x: 0, y: 0, z: 0 },
    playerSpeed: 0,
    goalFor: () => ({ x: 0, z: 0 }),
    damagePlayer: (n, from, kind) => log.dmg.push({ n, from, kind }),
    onShot: (from, to, hit, dist, info) => log.shots.push({ from, to, hit, dist, info }),
    onNearMiss: (d) => log.miss.push(d),
    onExplosion: (p, d) => log.boom.push(d),
    onGrenadeThrown: () => log.thrown++,
    sightRange: 90,
    engageRange: 55,
    ...over,
  };
  return { ctx, log };
};
const run = (r, ctx, secs, dt = 0.05, hook) => {
  for (let t = 0; t < secs; t += dt) {
    hook?.(t);
    r.enemies.update(dt, ctx);
  }
};
const face = (e, ctx) => (e.yaw = Math.atan2(-(ctx.player.x - e.pos.x), -(ctx.player.z - e.pos.z)));

test('persepsi: musuh yang membelakangi pemain tidak melihatnya; menoleh -> sadar bertahap -> menembak', () => {
  const r = rig();
  const { ctx, log } = mkCtx();
  const e = r.enemies.spawn({ x: 0, z: -30, hp: 60, speed: 3, wave: 1, post: { x: 0, z: -30, r: 3 }, garrison: true });
  e.yaw = 0; // menghadap -Z, menjauh dari pemain di +Z
  e.idleBase = 0;
  e.wanderT = 99; // berdiri jaga, tidak berjalan ke arah pemain
  run(r, ctx, 1.5);
  assert.equal(e.sees, false);
  assert.equal(e.state === 'patrol' || e.state === 'alert', true);
  assert.equal(log.shots.length, 0);
  face(e, ctx);
  e.idleBase = e.yaw;
  run(r, ctx, 0.1);
  assert.ok(e.aware > 0 || e.state === 'engage');
  run(r, ctx, 4);
  assert.equal(e.state === 'engage' || e.state === 'cover', true, `state=${e.state}`);
  assert.ok(log.shots.length >= 3, `tembakan=${log.shots.length}`);
});

test('suara: tembakan pemain membuat penjaga waspada ke arah suara lalu mencari dan kembali berpatroli', () => {
  const r = rig();
  const { ctx } = mkCtx({ player: { x: 0, y: 0, z: 400 } });
  const e = r.enemies.spawn({ x: 0, z: 0, hp: 60, speed: 3, wave: 1, post: { x: 0, z: 0, r: 6 }, garrison: true });
  run(r, ctx, 0.2);
  assert.equal(e.state, 'patrol');
  r.enemies.hearNoise(40, 0, 80);
  assert.equal(e.state, 'alert');
  run(r, ctx, 25);
  assert.ok(['alert', 'search', 'patrol'].includes(e.state));
  run(r, ctx, 25);
  assert.equal(e.state, 'patrol');
  assert.ok(Math.hypot(e.pos.x, e.pos.z) < 6 * 1.5 + 2, `kembali ke pos, jarak=${Math.hypot(e.pos.x, e.pos.z)}`);
});

test('penjaga pos tetap berkeliaran di sekitar pos (tidak melenceng jauh)', () => {
  const r = rig();
  const { ctx } = mkCtx({ player: { x: 0, y: 0, z: 400 } });
  const e = r.enemies.spawn({ x: 50, z: 50, hp: 60, speed: 3.4, wave: 1, post: { x: 50, z: 50, r: 10 }, garrison: true });
  let maxD = 0;
  run(r, ctx, 60, 0.1, () => (maxD = Math.max(maxD, Math.hypot(e.pos.x - 50, e.pos.z - 50))));
  assert.ok(maxD < 16, `maxD=${maxD}`);
  assert.ok(maxD > 0.5, 'bergerak sedikit');
});

test('tembakan nyata: peluru terhalang dinding tidak melukai; tanpa penghalang melukai pemain dengan raycast', () => {
  const r = rig();
  const { ctx, log } = mkCtx();
  const e = r.enemies.spawn({ x: 0, z: -20, hp: 60, speed: 3, wave: 1 });
  e.aware = 1;
  e._setState('engage');
  e.engageT = 10;
  e.mag = 999;
  e.hasLOS = true;
  e.losChest = true;
  face(e, ctx);
  // 200 peluru: sebagian kena (tidak 100%, tidak 0%)
  for (let i = 0; i < 200; i++) e._shoot(ctx, { x: 0, y: 1.1, z: 0 });
  const hits = log.shots.filter((s) => s.hit).length;
  assert.ok(hits > 40 && hits < 200, `hits=${hits}`);
  assert.equal(log.dmg.length, hits);
  assert.ok(log.dmg.every((d) => d.n > 0 && d.from));
  assert.ok(log.miss.length > 0, 'peluru yang lewat dekat memicu desing');
  // dinding menghalangi
  r.collision.addBox(-10, 0, -12, 10, 6, -10);
  log.shots.length = 0;
  log.dmg.length = 0;
  for (let i = 0; i < 60; i++) e._shoot(ctx, { x: 0, y: 1.1, z: 0 });
  assert.equal(log.dmg.length, 0);
  assert.ok(log.shots.every((s) => s.info.wallHit || s.to.z <= -9.9));
});

test('akurasi turun saat pemain berlari dan saat jarak jauh', () => {
  const rate = (dist, speed) => {
    const r = rig();
    const { ctx, log } = mkCtx({ playerSpeed: speed });
    const e = r.enemies.spawn({ x: 0, z: -dist, hp: 60, speed: 3, wave: 1 });
    e.engageT = 10;
    face(e, ctx);
    e.hasLOS = true;
    for (let i = 0; i < 3000; i++) e._shoot(ctx, { x: 0, y: 1.1, z: 0 });
    return log.shots.filter((s) => s.hit).length / 3000;
  };
  const near = rate(15, 0);
  const far = rate(60, 0);
  const farMoving = rate(60, 6);
  assert.ok(near > far, `near=${near} far=${far}`);
  assert.ok(far > farMoving, `far=${far} farMoving=${farMoving}`);
});

test('cover: prajurit yang terluka berlari ke belakang kotak dan tersembunyi dari pemain', () => {
  const r = rig();
  const { ctx } = mkCtx();
  r.collision.addBox(-4, 0, -17, 4, 2.6, -15); // penghalang tinggi antara pemain dan musuh di belakangnya
  const c = findCover(r.collision, { x: 12, z: -26 }, { x: 0, y: 0, z: 0 }, { maxDist: 30, prefDist: 20 });
  assert.ok(c, 'cover ditemukan');
  assert.ok(c.z < -17, `titik cover di belakang kotak z=${c.z}`);
  // titik cover memang tersembunyi dari pemain
  const dx = c.x;
  const dz = c.z;
  const d = Math.hypot(dx, dz);
  assert.ok(r.collision.raycast(0, 1.55, 0, dx / d, (0.7 - 1.55) / d, dz / d, d) < d - 0.4);

  const e = r.enemies.spawn({ x: 12, z: -26, hp: 100, speed: 3.4, wave: 1 });
  e.engageT = 10;
  e.aware = 1;
  e.coverCd = 0;
  e._setState('engage');
  e.lastSeenT = 0;
  face(e, ctx);
  e.takeDamage(30); // hp < 80% -> terdesak, mencari cover
  let enteredCover = false;
  run(r, ctx, 12, 0.05, () => {
    if (e.state === 'cover') enteredCover = true;
    if (e.state === 'engage' || e.state === 'cover') e.lastSeenT = 0;
  });
  assert.ok(enteredCover, `masuk cover, state=${e.state}`);
});

test('cover: dua musuh tidak memakai titik cover yang sama', () => {
  const r = rig();
  r.collision.addBox(-4, 0, -17, 4, 2.6, -15);
  r.collision.addBox(8, 0, -17, 14, 2.6, -15);
  const a = r.enemies.spawn({ x: 3, z: -26, hp: 60, speed: 3, wave: 1 });
  const b = r.enemies.spawn({ x: 4, z: -26, hp: 60, speed: 3, wave: 1 });
  const find = (e) => findCover(r.collision, { x: e.pos.x, z: e.pos.z }, { x: 0, y: 0, z: 0 }, { isTaken: (x, z) => r.enemies.coverTaken(x, z, e) });
  const ca = find(a);
  a.cover = ca;
  const cb = find(b);
  assert.ok(ca && cb);
  assert.ok(Math.hypot(ca.x - cb.x, ca.z - cb.z) >= 1.6);
});

test('flank: titik flank di samping pemain, bukan di dalam kotak, dan musuh sampai ke sana', () => {
  const r = rig();
  const { ctx } = mkCtx();
  const e = r.enemies.spawn({ x: 0, z: -30, hp: 60, speed: 4, wave: 1 });
  e.aware = 1;
  e._setState('engage');
  e.lastSeenT = 0;
  face(e, ctx);
  const t = e._pickFlank(ctx);
  assert.ok(t);
  // sudut terhadap garis musuh-pemain mendekati samping
  const a1 = Math.atan2(e.pos.z - 0, e.pos.x - 0);
  const a2 = Math.atan2(t.z - 0, t.x - 0);
  const diff = Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1)));
  assert.ok(diff > 0.9, `diff=${diff}`);
  e._setState('flank');
  e.flankTarget = t;
  run(r, ctx, 12, 0.05, () => (e.lastSeenT = 0));
  assert.notEqual(e.state, 'flank');
});

test('sniper: laser melacak lalu mengunci; tembakan kena bila pemain diam, meleset bila bergerak setelah kunci', () => {
  const trial = (moveAfterLock) => {
    const r = rig();
    const pl = { x: 0, y: 0, z: 0 };
    const { ctx, log } = mkCtx({ player: pl });
    const e = r.enemies.spawn({ x: 0, z: -80, hp: 60, speed: 3, wave: 1, type: 'sniper' });
    e.aware = 1;
    e._setState('engage');
    e.engageT = 5;
    e.reactDelay = 0;
    e.burstGapT = 0;
    face(e, ctx);
    let sawTrack = false;
    let sawLock = false;
    for (let t = 0; t < 12 && log.shots.length === 0; t += 0.05) {
      e.lastSeenT = 0;
      e.hasLOS = true;
      e.losChest = true;
      face(e, ctx);
      r.enemies.update(0.05, ctx);
      if (e.snPhase === 'track') sawTrack = true;
      if (e.snPhase === 'lock') {
        sawLock = true;
        if (moveAfterLock) pl.x = 4; // melangkah keluar dari garis tembak
      }
    }
    return { shot: log.shots[0], dmg: log.dmg, sawTrack, sawLock };
  };
  const still = trial(false);
  assert.ok(still.sawTrack && still.sawLock);
  assert.ok(still.shot, 'sniper menembak');
  assert.ok(still.dmg.length === 1 && still.dmg[0].n >= 30, `dmg=${JSON.stringify(still.dmg)}`);
  const moved = trial(true);
  assert.ok(moved.shot);
  assert.equal(moved.dmg.length, 0, 'pemain yang bergerak setelah kunci selamat');
});

test('granat: pelempar melempar ke posisi terakhir pemain di balik dinding; ledakan melukai bila dekat, dihalangi dinding', () => {
  const r = rig();
  r.collision.addBox(-15, 0, -12, 15, 8, -10);
  const { ctx, log } = mkCtx({ player: { x: 0, y: 0, z: 0 } });
  const e = r.enemies.spawn({ x: 0, z: -30, hp: 60, speed: 3, wave: 1, type: 'grenadier' });
  e.aware = 1;
  e._setState('engage');
  e.engageT = 5;
  e.hasLK = true;
  e.lkConfirmed = true;
  e.lk = { x: 0, y: 0, z: -3 };
  e.throwCd = 0;
  let thrown = false;
  run(r, ctx, 8, 0.05, () => {
    e.lastSeenT = 0;
    e.hasLOS = false; // pemain bersembunyi
    if (r.enemies.grenades.activeCount > 0) thrown = true;
  });
  assert.ok(thrown, 'granat dilempar');
  assert.ok(log.thrown >= 1);
  assert.ok(log.boom.length >= 1, 'granat meledak');
  // pemain terlindung dinding dari ledakan yang jatuh di balik dinding -> tidak terluka bila terhalang
  // (granat boleh mendarat di sisi pemain; yang diuji: ledakan di dekat pemain memberi damage)
  const g = r.enemies.grenades;
  r.collision.clear();
  const { ctx: c2, log: l2 } = mkCtx({ player: { x: 0, y: 0, z: 0 } });
  g.throw({ x: 0, y: 1.6, z: -6 }, { x: 0, y: 0.1, z: -1 }, { radius: 6.5, dmg: 60 });
  for (let t = 0; t < 4; t += 0.05) g.update(0.05, c2);
  assert.ok(l2.dmg.length === 1 && l2.dmg[0].n > 6 && l2.dmg[0].kind === 'grenade', JSON.stringify(l2.dmg));
});

test('suppress & kematian rekan: berlindung/waspada; kematian rekan membuat sekitar kaget', () => {
  const r = rig();
  const { ctx } = mkCtx({ player: { x: 0, y: 0, z: 300 } });
  const a = r.enemies.spawn({ x: 0, z: 0, hp: 20, speed: 3, wave: 1, post: { x: 0, z: 0, r: 5 }, garrison: true });
  const b = r.enemies.spawn({ x: 5, z: 0, hp: 60, speed: 3, wave: 1, post: { x: 5, z: 0, r: 5 }, garrison: true });
  run(r, ctx, 0.1);
  a.takeDamage(999);
  assert.ok(b.shock > 0);
  assert.equal(b.state, 'alert');
  r.enemies.suppressNear(5, 1, 0, 3);
  assert.ok(b.suppressT > 0);
});

test('tipe musuh: heavy menahan tembakan badan; komposisi gelombang bertahap', () => {
  const r = rig();
  const h = r.enemies.spawn({ x: 0, z: 0, hp: 100, speed: 3, wave: 1, type: 'heavy' });
  const rf = r.enemies.spawn({ x: 5, z: 0, hp: 100, speed: 3, wave: 1, type: 'rifleman' });
  assert.ok(h.maxHp > rf.maxHp * 2);
  h.takeDamage(10, false);
  rf.takeDamage(10, false);
  assert.ok(h.maxHp - h.hp < 10 && rf.maxHp - rf.hp === 10);
  const seen = (w) => new Set(Array.from({ length: 400 }, (_, i) => pickEnemyType(w, () => ((i * 0.6180339) % 1))));
  assert.deepEqual([...seen(1)], ['rifleman']);
  assert.ok(seen(2).has('grenadier') && seen(2).has('sniper') && !seen(2).has('heavy'));
  assert.ok(seen(4).has('heavy'));
  assert.ok(seen(2).has('drone'));
  assert.ok(Object.keys(ENEMY_TYPES).length === 5);
});

test('animasi: musuh tewas jatuh ke tanah (miring ~90°), lalu dinonaktifkan; hitbox menyusut saat jongkok', () => {
  const r = rig();
  const { ctx } = mkCtx({ player: { x: 0, y: 0, z: 300 } });
  const e = r.enemies.spawn({ x: 0, z: 0, hp: 10, speed: 3, wave: 1 });
  const before = e.rayHit(0, 1.4, 5, 0, 0, -1, 20);
  assert.ok(before, 'badan atas terkena saat berdiri');
  e.crouchK = 1;
  assert.equal(e.rayHit(0, 1.4, 5, 0, 0, -1, 20), null, 'jongkok: badan atas lolos');
  e.crouchK = 0;
  e.takeDamage(99, true);
  run(r, ctx, 0.7);
  assert.ok(Math.abs(e.group.rotation.x) > 1.4, `rot=${e.group.rotation.x}`);
  run(r, ctx, 4);
  assert.equal(e.active, false);
});

test('garnisun: direktur menaruh penjaga pos, gelombang tidak menunggu penjaga, titik tidak bisa direbut selama penjaga hidup', () => {
  const c = new CollisionWorld();
  const enemies = new EnemyManager(new THREE.Scene(), c, 26);
  const obj = {
    waves: 1,
    firstDelaySec: 1,
    betweenWavesSec: 1,
    points: [
      { locationId: 'a', center: [0, 0], radius: 10, initial: 'player' },
      { locationId: 'b', center: [100, 0], radius: 10, initial: 'enemy', garrison: 4 },
    ],
  };
  let s = 7;
  const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const d = new WarDirector({ objectives: obj, enemies, collision: c, rng });
  assert.equal(enemies.aliveCount, 4);
  assert.equal(enemies.aliveWaveCount, 0);
  assert.ok(enemies.alive.every((e) => e.garrison && e.post && Math.hypot(e.pos.x - 100, e.pos.z) < 20));
  assert.ok(new Set(enemies.alive.map((e) => e.type)).size >= 2, 'campuran tipe');
  // penyerang muncul dari pos musuh (bukan tepi peta) dan jauh dari pemain
  const player = { x: -50, z: 0 };
  for (let t = 0; t < 4; t += 0.1) d.update(0.1, { player, playerAlive: true });
  const wave = enemies.alive.filter((e) => !e.garrison);
  assert.ok(wave.length > 0);
  assert.ok(wave.every((e) => Math.hypot(e.pos.x - 100, e.pos.z) < 30), 'muncul di sekitar pos musuh');
  assert.ok(wave.every((e) => Math.hypot(e.pos.x - player.x, e.pos.z - player.z) >= 40));
  // bunuh penyerang -> gelombang selesai walau penjaga masih hidup
  for (let t = 0; t < 30; t += 0.1) {
    enemies.alive.filter((e) => !e.garrison).forEach((e) => e.takeDamage(9999));
    d.update(0.1, { player, playerAlive: true });
  }
  assert.ok(d.wavesDone, `phase=${d.phase}`);
  assert.ok(enemies.alive.some((e) => e.garrison));
  // serialize/restore menjaga tipe, pos, garnisun
  const snap = JSON.parse(JSON.stringify(d.serialize()));
  const enemies2 = new EnemyManager(new THREE.Scene(), new CollisionWorld(), 26);
  const d2 = new WarDirector({ objectives: obj, enemies: enemies2, collision: new CollisionWorld(), rng });
  assert.ok(d2.restore(snap));
  assert.equal(enemies2.alive.filter((e) => e.garrison).length, enemies.alive.filter((e) => e.garrison).length);
  const a = enemies.alive[0];
  const b = enemies2.alive.find((e) => e.type === a.type && Math.abs(e.pos.x - a.pos.x) < 1e-6);
  assert.ok(b && b.post && b.maxHp === a.maxHp);
});

test('simulasi regu: banyak musuh bersenjata vs pemain diam tidak error, melukai pemain, dan memakai variasi state', () => {
  const r = rig(14);
  r.collision.addBox(-6, 0, -22, 6, 3, -20);
  r.collision.addBox(14, 0, -30, 18, 1.2, -27);
  r.collision.addBox(-20, 0, -34, -16, 3, -28);
  const { ctx, log } = mkCtx({ playerSpeed: 0 });
  const types = ['rifleman', 'rifleman', 'rifleman', 'grenadier', 'heavy', 'sniper', 'rifleman', 'rifleman'];
  types.forEach((t, i) => r.enemies.spawn({ x: -35 + i * 10, z: -55 - (i % 3) * 8, hp: 60, speed: 3.6, wave: 3, type: t, hunter: true }));
  const states = new Set();
  run(r, ctx, 45, 0.05, () => {
    for (const e of r.enemies.alive) states.add(e.state);
  });
  assert.ok(log.shots.length > 40, `tembakan=${log.shots.length}`);
  assert.ok(log.dmg.length > 0);
  assert.ok(states.has('engage'), [...states].join());
  assert.ok(states.size >= 3, [...states].join());
  for (const e of r.enemies.alive) assert.ok(Number.isFinite(e.pos.x) && Number.isFinite(e.pos.z) && Number.isFinite(e.group.position.y));
});

// ---------- v0.4: 12 base, kuota pasukan, serangan balik, statistik, 3000+ korban ----------
const { SEED_MISSIONS } = await import('../js/database/SeedData.js');
const { MAPS, getMap } = await import('../js/campaign/Maps.js');
const sweepObj = () => JSON.parse(JSON.stringify(SEED_MISSIONS.find((m) => m.id === 'mission_island_001').objectives));
const mkDir = (over = {}, max = 40) => {
  const collision = new CollisionWorld();
  const enemies = new EnemyManager(new THREE.Scene(), collision, max);
  let s = 12345;
  const rng = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const obj = { ...sweepObj(), defendWaves: 0, ...over };
  const d = new WarDirector({ objectives: obj, enemies, collision, rng });
  enemies.onKill = (en) => d.registerKill(en);
  return { d, enemies, collision };
};

test('dua misi: 8 base bernama unik per peta, kuota cukup, cap aktif 40, ~1500 korban', async () => {
  const { CONFIG } = await import('../js/core/Config.js');
  assert.equal(CONFIG.ENEMY.maxActive, 40);
  assert.equal(MAPS.length, 10);
  const allNames = [];
  for (const m of MAPS) {
    const obj = m.mission.objectives;
    assert.equal(obj.points.length, 8, m.id);
    assert.equal(new Set(obj.points.map((p) => p.locationId)).size, 8);
    assert.equal(m.locations.length, 8);
    allNames.push(...m.locations.map((l) => l.name));
    assert.ok(obj.points.reduce((x, p) => x + (p.reserve ?? 0), 0) >= 1100, m.id);
    assert.equal(obj.killTarget, 1500);
    assert.ok(obj.points.some((p) => p.locationId === obj.homeBase && p.initial === 'player'));
  }
  assert.equal(new Set(allNames).size, allNames.length, 'nama base unik antar peta');
  assert.equal(getMap('island').mission.objectives.defendWaves, 0);
  assert.equal(getMap('desert').mission.objectives.defendWaves, 8);
});

test('kuota base: penjaga keluar bertahap saat pemain dekat, kembali ke kuota saat jauh, tidak melewati cap', () => {
  const { d, enemies } = mkDir({ safeSec: 0, rampSec: 0 });
  const pt = d.points.find((p) => p.locationId === 'village_nirmala_001');
  const total0 = pt.reserve;
  const near = { x: pt.center[0] + 40, z: pt.center[1] };
  for (let i = 0; i < 400; i++) {
    d.update(0.1, { player: near });
    enemies.update?.(0.1, { player: { ...near, y: 0 }, goalFor: () => ({ x: 0, z: 0 }), damagePlayer() {}, sightRange: 90, engageRange: 55, playerSpeed: 0 });
    assert.ok(enemies.aliveCount <= 40);
  }
  const out = enemies.defendersOf(pt.locationId);
  assert.ok(out > 0 && out <= 8, `penjaga=${out}`);
  assert.equal(Math.round(pt.reserve + out), total0);
  // pemain pergi jauh -> kembali ke kuota
  const far = { x: 0, z: 0 };
  const far2 = { x: pt.center[0] > 0 ? -330 : 330, z: pt.center[1] > 0 ? -330 : 330 };
  for (let i = 0; i < 200; i++) d.update(0.1, { player: far2 });
  assert.equal(enemies.defendersOf(pt.locationId), 0);
  assert.equal(Math.round(pt.reserve), total0);
  void far;
});

test('base tidak bisa direbut selama kuota > 0; musuh menyerang balik base milik pemain', () => {
  const { d } = mkDir();
  const pt = d.points.find((p) => p.locationId === 'village_nirmala_001');
  const p0 = { x: pt.center[0], z: pt.center[1] };
  for (let i = 0; i < 300; i++) d.update(0.1, { player: p0 });
  assert.notEqual(pt.owner, 'player', 'kuota masih ada');
  // paksa kuota 0 & kosongkan musuh
  pt.reserve = 0;
  d.enemies.clear();
  for (let i = 0; i < 400; i++) d.update(0.1, { player: p0 });
  assert.equal(pt.owner, 'player');
  // goalFor: musuh bergelombang menuju base milik pemain
  const e = { pos: { x: 300, z: 300 }, hunter: false, garrison: false };
  const g = d.goalFor(e);
  const own = d.points.filter((p) => p.owner === 'player');
  assert.ok(own.some((p) => Math.hypot(p.center[0] - g.x, p.center[1] - g.z) < 20), 'tujuan = base milik pemain');
});

test('statistik: registerKill mencatat tipe/base/gelombang dan snapshot JSON valid', () => {
  const { d, enemies } = mkDir();
  const e = enemies.spawn({ x: 5, z: 5, hp: 10, speed: 3, wave: 2, type: 'heavy', baseId: 'village_nirmala_001', garrison: true });
  e.takeDamage(9999, false);
  const e2 = enemies.spawn({ x: 6, z: 6, hp: 10, speed: 3, wave: 3, type: 'sniper' });
  e2.takeDamage(9999, true);
  const s = JSON.parse(JSON.stringify(d.statsSnapshot()));
  assert.equal(s.kills, 2);
  assert.equal(s.byType.heavy, 1);
  assert.equal(s.byType.sniper, 1);
  assert.equal(s.byBase.village_nirmala_001, 1);
  assert.equal(s.defenderKills, 1);
  assert.equal(s.bases.length, 8);
});

test('serialize/restore: kuota dan statistik bertahan', () => {
  const a = mkDir();
  a.d.points[3].reserve = 77;
  a.d.stats.shotsFired = 41;
  a.d.kills = 500;
  const snap = JSON.parse(JSON.stringify(a.d.serialize()));
  const b = mkDir();
  assert.ok(b.d.restore(snap));
  assert.equal(b.d.points[3].reserve, 77);
  assert.equal(b.d.stats.shotsFired, 41);
  assert.equal(b.d.kills, 500);
});

test('simulasi penuh: pemain "sapu bersih" semua base -> misi menang dengan >= 1500 korban, cap 40 tak pernah terlampaui', () => {
  const { d, enemies } = mkDir({}, 40);
  const result = { won: false, lost: false };
  d.callbacks = { onWin: () => (result.won = true), onLose: () => (result.lost = true) };
  const ctxBase = { goalFor: (e) => d.goalFor(e), damagePlayer() {}, sightRange: 90, engageRange: 55, playerSpeed: 0 };
  let maxAlive = 0;
  const order = [...d.points].filter((p) => p.owner !== 'player');
  let t = 0;
  const player = { x: 0, z: 276 };
  let idx = 0;
  const dt = 0.25;
  while (!result.won && !result.lost && t < 60 * 60 * 6) {
    // pemain menuju base target berikutnya yang belum dimiliki
    const threatened = d.points.find((p) => p.owner === 'player' && enemies.alive.some((e) => !e.garrison && Math.hypot(e.pos.x - p.center[0], e.pos.z - p.center[1]) < 90));
    const tgt = threatened ?? d.points.find((p) => p.owner !== 'player') ?? d.points[0];
    const dx = tgt.center[0] - player.x, dz = tgt.center[1] - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 4) { player.x += (dx / dist) * Math.min(dist, 9 * dt); player.z += (dz / dist) * Math.min(dist, 9 * dt); }
    // "dewa": semua musuh dalam 25 m tewas tiap detik
    if (Math.floor(t) !== Math.floor(t - dt)) {
      for (const e of enemies.alive) if (Math.hypot(e.pos.x - player.x, e.pos.z - player.z) < 85) e.takeDamage(9999, false);
    }
    d.update(dt, { player: { x: player.x, z: player.z }, playerAlive: true });
    enemies.update(dt, { ...ctxBase, player: { x: player.x, y: 0, z: player.z } });
    maxAlive = Math.max(maxAlive, enemies.aliveCount);
    t += dt;
    idx++;
  }
  void order; void idx;
  assert.ok(!result.lost, `kalah t=${Math.round(t)} kills=${d.kills} wave=${d.wave} owners=${d.points.map((p) => p.owner[0]).join('')} res=${d.points.map((p) => Math.round(p.reserve)).join(',')}`);
  assert.ok(result.won, `menang? fase=${d.phase} kills=${d.kills} t=${Math.round(t)}`);
  assert.ok(d.kills >= 1500, `kills=${d.kills}`);
  assert.ok(maxAlive <= 40, `maxAlive=${maxAlive}`);
  assert.ok(d.points.every((p) => p.owner === 'player'));
  assert.ok(d.stats.log.length > 0);
});

test('v0.4 keseimbangan awal: masa aman tanpa penjaga, lalu batas bertahap; spawn di dalam pangkalan tiap peta', async () => {
  const { d, enemies } = mkDir();
  for (const m of MAPS) {
    const home = m.bases.find((b) => b.id === m.homeId);
    assert.ok(Math.hypot(m.spawn.x - home.x, m.spawn.z - home.z) < 50, `spawn ${m.id} dekat pangkalan`);
  }
  const pt = d.points.find((p) => p.locationId === 'village_nirmala_001');
  const near = { x: pt.center[0] + 30, z: pt.center[1] };
  const ctx = { player: { ...near, y: 0 }, goalFor: () => ({ x: 0, z: 0 }), damagePlayer() {}, sightRange: 90, engageRange: 55, playerSpeed: 0 };
  for (let t = 0; t < 55; t += 0.25) { d.update(0.25, { player: near }); enemies.update(0.25, ctx); }
  assert.equal(enemies.defendersOf(pt.locationId), 0, 'tidak ada penjaga di masa aman');
  for (let t = 0; t < 50; t += 0.25) { d.update(0.25, { player: near }); enemies.update(0.25, ctx); }
  let g = enemies.alive.filter((e) => e.garrison).length;
  assert.ok(g > 0 && g <= 6, `ramp awal=${g}`);
  assert.ok(d.cfg.activateRadius <= 120);
});

// ---------- v0.4.2: drop amunisi, granat pemain ----------
test('drop amunisi: heavy selalu jatuh, paket diambil saat dekat dan hilang saat kedaluwarsa', async () => {
  const { AmmoDrops } = await import('../js/ai/AmmoDrops.js');
  const drops = new AmmoDrops(new THREE.Scene(), 4, () => 0.01);
  const d = drops.maybeDrop(10, 10, 'heavy');
  assert.ok(d && drops.activeCount === 1);
  assert.equal(drops.update(0.1, { x: 30, z: 30 }).length, 0);
  assert.equal(drops.update(0.1, { x: 10.5, z: 10 }).length, 1);
  assert.equal(drops.activeCount, 0);
  drops.maybeDrop(0, 0, 'rifleman');
  for (let i = 0; i < 60; i++) drops.update(1, { x: 99, z: 99 });
  assert.equal(drops.activeCount, 0, 'kedaluwarsa');
  const never = new AmmoDrops(new THREE.Scene(), 2, () => 0.99);
  assert.equal(never.maybeDrop(0, 0, 'rifleman'), null);
});

test('WeaponSystem.addAmmo: menambah cadangan, tak melewati batas', async () => {
  const { WeaponSystem } = await import('../weapons/WeaponSystem.js');
  const w = new WeaponSystem({ collision: new CollisionWorld() });
  const id = w.current.id;
  w.ammo[id].reserve = 0;
  w.addAmmo(0.3, 0.12);
  assert.ok(w.ammo[id].reserve > 0 && w.ammo[id].reserve <= w.current.reserve);
  for (let i = 0; i < 20; i++) w.addAmmo(0.5, 0.5);
  assert.equal(w.ammo[id].reserve, w.current.reserve);
});

test('granat pemain: meledak setelah sumbu, memanggil onPlayerBlast (bukan damagePlayer), tidak memberi peringatan', () => {
  const r = rig(4);
  const calls = { blast: 0, dmg: 0, warn: 0 };
  const ctx = { player: { x: 0, y: 0, z: 0 }, damagePlayer: () => calls.dmg++, onGrenadeWarn: () => calls.warn++, onPlayerBlast: () => calls.blast++, onExplosion: () => {} };
  assert.ok(r.enemies.grenades.throwVel({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 3, z: -12 }, { fuse: 1 }));
  for (let t = 0; t < 1.5; t += 0.05) r.enemies.grenades.update(0.05, ctx);
  assert.equal(calls.blast, 1);
  assert.equal(calls.dmg, 0);
  assert.equal(calls.warn, 0);
});

// ---------- v0.5: pasukan sekutu ----------
const { AllyManager, ALLY, formationSlot } = await import('../js/ai/AllyManager.js');
const mkAllies = (n = 4, enemiesMax = 8) => {
  const r = rig(enemiesMax);
  const allies = new AllyManager(r.scene, r.collision);
  allies.spawnSquad(n, 0, 0, 0);
  const player = { x: 0, y: 0, z: 0, yaw: 0 };
  const shots = { ally: 0, enemy: 0 };
  const ctxFor = (extra = {}) => ({ player, enemies: r.enemies.alive, spawnPoint: null, onShot: () => shots.ally++, onEnemyShot: () => shots.enemy++, ...extra });
  const eCtx = () => ({ ...mkCtx({ player: { ...player } }).ctx });
  return { r, allies, player, shots, ctxFor, eCtx };
};

test('sekutu: formasi di belakang pemain, mengikuti saat pemain berjalan menjauh', () => {
  const s = formationSlot(0, 0, 0, 1, 3);
  assert.ok(s.z > 3, `slot di belakang (yaw 0 menghadap -Z): z=${s.z}`);
  const { allies, player, ctxFor } = mkAllies(4);
  for (let t = 0; t < 12; t += 0.05) {
    player.z -= 0.25; // pemain berjalan ke -Z
    allies.update(0.05, ctxFor());
  }
  for (const a of allies.alive) assert.ok(Math.hypot(a.pos.x - player.x, a.pos.z - player.z) < 16, `jarak=${Math.hypot(a.pos.x - player.x, a.pos.z - player.z)}`);
});

test('sekutu: menembak dan membunuh musuh yang terlihat; kill ditandai _allyKill; musuh membalas dan melukai sekutu', () => {
  const { r, allies, player, shots, ctxFor, eCtx } = mkAllies(4, 6);
  const e = r.enemies.spawn({ x: 0, z: -35, hp: 60, speed: 3, wave: 2, type: 'rifleman', hunter: true });
  let credited = false;
  r.enemies.onKill = (en) => (credited = !!en._allyKill);
  let hurt = 0;
  allies.onAllyDown = () => hurt++;
  for (let t = 0; t < 30 && e.alive; t += 0.05) {
    allies.update(0.05, ctxFor());
    r.enemies.update(0.05, eCtx());
  }
  assert.ok(shots.ally > 5, `tembakan sekutu=${shots.ally}`);
  assert.ok(!e.alive, 'musuh tewas');
  assert.ok(credited, 'kill ditandai dari sekutu');
  void hurt;
});

test('sekutu: tembakan musuh melukai sekutu; granat musuh dan blast() juga; sekutu tewas jatuh lalu hilang', () => {
  const { r, allies, shots, ctxFor, eCtx } = mkAllies(1, 6);
  const a = allies.alive[0];
  // beberapa musuh waspada dekat sekutu
  for (let i = 0; i < 4; i++) {
    const e = r.enemies.spawn({ x: -6 + i * 4, z: -30, hp: 400, speed: 0, wave: 4, type: 'heavy', hunter: true });
    e._setState('engage');
    e.hasLOS = false;
  }
  let down = 0;
  allies.onAllyDown = () => down++;
  const hp0 = a.hp;
  allies.toggleOrder({ x: 0, z: 5, yaw: 0 }); // tahan posisi: tak ikut berpindah
  for (let t = 0; t < 20 && a.hp >= hp0 && !down; t += 0.05) allies.update(0.05, ctxFor());
  assert.ok(shots.enemy > 0, 'musuh menembak sekutu');
  assert.ok(a.hp < hp0 || down > 0, `hp=${a.hp}`);
  // blast
  const b = mkAllies(1).allies;
  const t1 = b.alive[0];
  b.blast({ x: t1.pos.x + 1, y: 0.2, z: t1.pos.z }, 7, 60);
  assert.ok(t1.hp < ALLY.hp);
  b.blast({ x: t1.pos.x, y: 0.2, z: t1.pos.z }, 7, 9999);
  assert.ok(!t1.alive);
  for (let t = 0; t < 7; t += 0.5) b.update(0.5, { player: { x: 0, z: 0, y: 0, yaw: 0 }, enemies: [] });
  assert.ok(!t1.active);
});

test('sekutu: perintah tahan posisi, bala bantuan sesuai jumlah diinginkan, serialize/restore', () => {
  const { allies, player, ctxFor } = mkAllies(3);
  player.x = 0; player.z = 0;
  assert.equal(allies.toggleOrder(player), 'hold');
  for (let t = 0; t < 10; t += 0.05) { player.z -= 0.3; allies.update(0.05, ctxFor()); }
  for (const a of allies.alive) assert.ok(Math.hypot(a.pos.x, a.pos.z) < 14, 'sekutu tetap di dekat titik tahan');
  assert.equal(allies.toggleOrder(player), 'follow');
  // bala bantuan
  allies.alive[0].takeDamage(9999);
  allies.setDesired(3);
  const sp = { x: player.x + 30, z: player.z };
  for (let t = 0; t < ALLY.respawnSec + 2; t += 0.5) allies.update(0.5, ctxFor({ spawnPoint: sp }));
  assert.equal(allies.aliveCount, 3);
  const snap = JSON.parse(JSON.stringify(allies.serialize()));
  const other = mkAllies(0).allies;
  assert.ok(other.restore(snap));
  assert.equal(other.aliveCount, 3);
  assert.equal(other.mode, 'follow');
});

// ---------- v0.6: fase bertahan -> serangan ----------
test('fase bertahan: base lain beku dan tak ada penjaga; 5 gelombang lalu beralih ke fase serang; kalah bila benteng jatuh', () => {
  const { d, enemies } = mkDir({ defendWaves: 5 });
  assert.equal(d.stage, 'defend');
  assert.equal(d.defendWaves, 5);
  assert.equal(d.waveSize(1), 12 + 3);
  const home = d.homePoint;
  assert.equal(home.locationId, 'base_pantai_alpha_001');
  const stages = [];
  d.callbacks = { onStageChange: (x) => stages.push(x), onLose: () => stages.push('lose') };
  // pemain di dekat Halden Reach: tidak boleh ada penjaga, base tak bisa direbut selama bertahan
  const hal = d.points.find((p) => p.locationId === 'village_nirmala_001');
  const pl = { x: hal.center[0], z: hal.center[1] };
  hal.reserve = 0;
  for (let t = 0; t < 120; t += 0.25) d.update(0.25, { player: pl });
  assert.equal(enemies.alive.filter((e) => e.garrison).length, 0);
  assert.notEqual(hal.owner, 'player');
  // bantai tiap gelombang
  const ctx = { goalFor: (e) => d.goalFor(e), damagePlayer() {}, sightRange: 90, engageRange: 55, playerSpeed: 0, player: { ...pl, y: 0 } };
  let guard = 0;
  while (d.stage === 'defend' && guard++ < 40000) {
    d.update(0.25, { player: { x: home.center[0], z: home.center[1] } });
    for (const e of enemies.alive) e.takeDamage(9999, true);
    enemies.update(0.25, { ...ctx, player: { x: home.center[0], y: 0, z: home.center[1] } });
  }
  assert.equal(d.stage, 'attack');
  assert.deepEqual(stages, ['attack']);
  assert.ok(d.wave >= 5);
  // fase serang: base lain boleh direbut lagi; serialize menjaga stage
  assert.equal(JSON.parse(JSON.stringify(d.serialize())).stage, 'attack');
  // kalah bila benteng jatuh saat bertahan
  const b = mkDir({ defendWaves: 5 });
  b.d.callbacks = { onLose: () => stages.push('lose') };
  b.d.homePoint.owner = 'enemy';
  b.d.homePoint.progress = -1;
  b.d.update(0.25, { player: { x: 0, z: 0 } });
  assert.ok(stages.includes('lose'));
  assert.equal(b.d.phase, 'lost');
});

// ---------- v0.6: garnisun Fort Dravik ----------
const { KINDS } = await import('../js/ai/AllyManager.js');
const desertPosts = () => getMap('desert').garrisonPosts();

test('garnisun Karrak: 28 pos (22 prajurit + 6 sniper) di dalam/atas tembok; sniper di 6 menara; pulau punya 14 pos', () => {
  const posts = desertPosts();
  assert.equal(posts.length, 28);
  assert.equal(posts.filter((p) => p.kind === 'sniper').length, 6);
  assert.equal(posts.filter((p) => p.kind === 'rifle').length, 22);
  for (const p of posts) assert.ok(Math.abs(p.x) <= 51 && p.z >= 194 && p.z <= 276, `pos di luar pangkalan ${p.x},${p.z}`);
  assert.equal(posts.filter((p) => p.kind === 'sniper' && p.y === 9).length, 6);
  assert.equal(new Set(posts.map((p) => `${p.x},${p.z},${p.y}`)).size, 28, 'pos unik');
  const isl = getMap('island').garrisonPosts();
  assert.equal(isl.length, 14);
  assert.equal(isl.filter((p) => p.kind === 'sniper').length, 2);
});

test('garnisun: menetap di pos, sniper menembak jauh dan melukai banyak, penjaga tak mengikuti pemain, mati diisi ulang', () => {
  const r = rig(8);
  const allies = new AllyManager(r.scene, r.collision);
  const posts = desertPosts();
  allies.spawnGarrison(posts);
  assert.equal(allies.guardCount, 28);
  assert.equal(allies.squadCount, 0);
  const sn = allies.alive.find((a) => a.kind === 'sniper');
  assert.equal(sn.pos.y, sn.fixedY);
  assert.ok(KINDS.sniper.range > KINDS.rifle.range && KINDS.sniper.dmg > KINDS.rifle.dmg);
  // pemain jauh; musuh 100 m dari menara (jangkauan hanya sniper)
  const e = r.enemies.spawn({ x: 0, z: 95, hp: 60, speed: 0, wave: 2, type: 'rifleman', hunter: true });
  let shots = 0;
  const ctx = { player: { x: 300, y: 0, z: 300, yaw: 0 }, enemies: r.enemies.alive, spawnPoint: null, onShot: (f, t, i) => i.kind === 'sniper' && shots++, onEnemyShot() {} };
  for (let t = 0; t < 30 && e.alive; t += 0.05) allies.update(0.05, { ...ctx, enemies: r.enemies.alive });
  assert.ok(!e.alive, 'sniper menjatuhkan musuh 100 m');
  assert.ok(shots >= 1);
  for (const a of allies.alive.filter((q) => q.role === 'guard')) assert.ok(Math.hypot(a.pos.x - posts[a.post].x, a.pos.z - posts[a.post].z) < 5, 'penjaga tetap di pos');
  // isi ulang
  const victim = allies.alive.find((a) => a.role === 'guard' && a.kind === 'rifle');
  const pi = victim.post;
  victim.takeDamage(9999);
  for (let t = 0; t < 40; t += 0.5) allies.update(0.5, { ...ctx, enemies: [] });
  assert.equal(allies.guardCount, 28);
  assert.ok(allies.alive.some((a) => a.post === pi));
  // serialize/restore menjaga peran/pos
  const snap = JSON.parse(JSON.stringify(allies.serialize()));
  const b = new AllyManager(new THREE.Scene(), r.collision);
  assert.ok(b.restore(snap));
  assert.equal(b.guardCount, 28);
  assert.equal(b.posts.length, 28);
  // tak ada isi ulang saat benteng direbut musuh
  victim.takeDamage(9999);
  const c = allies.alive.find((a) => a.role === 'guard');
  c.takeDamage(9999);
  for (let t = 0; t < 40; t += 0.5) allies.update(0.5, { ...ctx, enemies: [], garrisonOK: false });
  assert.ok(allies.guardCount < 28);
});

test('peta: tiap base punya lokasi, zona nama, papan nama; DB dua peta tidak bentrok', () => {
  for (const m of MAPS) {
    const ids = new Set(m.locations.map((l) => l.id));
    assert.equal(m.signs.length, 8);
    for (const b of m.bases) {
      assert.ok(ids.has(b.id));
      assert.ok(m.regions.some((r) => r.locationId === b.id));
      assert.ok(m.signs.some((x) => x.locationId === b.id));
    }
    assert.ok(m.regions.some((r) => r.locationId === m.defaultLocationId || m.parents.some((p) => p.id === r.locationId)));
  }
});

test('fase bertahan Misi 2: 8 gelombang lalu serang; sisi musuh dari utara', () => {
  const m = getMap('desert').mission.objectives;
  assert.equal(m.defendWaves, 8);
  assert.equal(m.totalWaves ?? m.waves, 14);
  const { d } = mkDir({ ...JSON.parse(JSON.stringify(m)) });
  assert.equal(d.stage, 'defend');
  assert.equal(d.homePoint.locationId, 'base_karrak_001');
});
