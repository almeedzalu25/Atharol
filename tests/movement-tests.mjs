import test from 'node:test';
import assert from 'node:assert/strict';

const { CollisionWorld } = await import('../js/player/Collision.js');
const { Player } = await import('../js/player/Player.js');
const { PlayerController } = await import('../js/player/PlayerController.js');
const { CONFIG } = await import('../js/core/Config.js');

const mk = (boxes = []) => {
  const col = new CollisionWorld();
  col.addBox(-200, -1, -200, 200, 0, 200); // lantai
  for (const b of boxes) col.addBox(...b);
  const p = new Player();
  p.reset({ x: 0, y: 0, z: 0, yaw: 0 });
  const c = new PlayerController(p, col, { addEventListener() {} });
  return { p, c, col };
};
const run = (c, keys, secs, dt = 1 / 60) => {
  const input = new Set(keys);
  for (let t = 0; t < secs; t += dt) c.update(dt, input);
};

test('slide: berlari lalu C meluncur cepat, melambat, kamera turun, lalu berhenti', () => {
  const { p, c } = mk();
  run(c, ['KeyW', 'ShiftLeft'], 1.2);
  assert.ok(p.sprinting && p.onGround);
  const st0 = p.stamina;
  // tekan C (edge) sambil terus lari
  const input = new Set(['KeyW', 'ShiftLeft', 'KeyC']);
  c.update(1 / 60, input);
  assert.equal(p.sliding, true);
  assert.ok(p.stamina < st0);
  let peak = 0;
  let dropMax = 0;
  for (let t = 0; t < 1.5; t += 1 / 60) {
    c.update(1 / 60, input);
    peak = Math.max(peak, p.horizontalSpeed);
    dropMax = Math.max(dropMax, p.eyeDrop);
    if (!p.sliding) break;
  }
  assert.ok(peak > CONFIG.PLAYER.sprintSpeed, `puncak ${peak}`);
  assert.ok(dropMax > 0.5, `kamera turun ${dropMax}`);
  assert.equal(p.sliding, false);
  assert.ok(p.slideCd > 0, 'ada cooldown');
  // tanpa lari tidak bisa slide
  const b = mk();
  b.c.update(1 / 60, new Set(['KeyC']));
  assert.equal(b.p.sliding, false);
});

test('slide: Spasi membatalkan slide (lompat)', () => {
  const { p, c } = mk();
  run(c, ['KeyW', 'ShiftLeft'], 1.2);
  c.update(1 / 60, new Set(['KeyW', 'ShiftLeft', 'KeyC']));
  assert.equal(p.sliding, true);
  c.update(1 / 60, new Set(['KeyW', 'Space']));
  assert.equal(p.sliding, false);
});

test('mantle: menghadap kotak setinggi 1.7 m lalu Spasi memanjat ke atasnya', () => {
  // yaw 0 menghadap -Z; kotak di z -3..-1, tinggi 1.7 (di atas puncak lompatan)
  const { p, c } = mk([[-3, 0, -3, 3, 1.7, -1]]);
  p.position.set(0, 0, 0.6);
  p.prevPosition.copy(p.position);
  const input = new Set(['KeyW', 'Space']);
  let started = false;
  let done = null;
  for (let t = 0; t < 4 && !done; t += 1 / 60) {
    c.update(1 / 60, input);
    if (p.mantle) started = true;
    else if (started) done = { y: p.position.y, z: p.position.z };
  }
  assert.ok(started, 'mantle dimulai');
  assert.ok(done, 'mantle selesai');
  assert.ok(Math.abs(done.y - 1.7) < 0.05, `y=${done.y}`);
  assert.ok(done.z < -0.9, `z=${done.z}`);
});

test('mantle: tebing terlalu tinggi (3 m) atau ruang kepala tertutup tidak bisa dipanjat', () => {
  const tall = mk([[-3, 0, -3, 3, 3, -1]]);
  tall.p.position.set(0, 0, 0.6);
  tall.p.prevPosition.copy(tall.p.position);
  assert.equal(tall.c.findLedge(tall.p.position, 0), null);
  const roofed = mk([[-3, 0, -3, 3, 1.4, -1], [-3, 2.2, -3, 3, 2.7, -1]]);
  roofed.p.position.set(0, 0, 0.6);
  roofed.p.prevPosition.copy(roofed.p.position);
  assert.equal(roofed.c.findLedge(roofed.p.position, 0), null);
  const low = mk([[-3, 0, -3, 3, 0.3, -1]]);
  low.p.position.set(0, 0, 0.6);
  assert.equal(low.c.findLedge(low.p.position, 0), null, 'rendah: cukup melangkah');
});

test('lean: Q ke kiri, F ke kanan, halus kembali ke 0; tak aktif saat berlari atau di udara', () => {
  const { p, c } = mk();
  run(c, [], 0.3); // mendarat
  run(c, ['KeyF'], 0.5);
  assert.ok(p.lean > 0.9, `lean=${p.lean}`);
  run(c, ['KeyQ'], 0.6);
  assert.ok(p.lean < -0.9);
  run(c, [], 0.6);
  assert.equal(p.lean, 0);
  run(c, ['KeyW', 'ShiftLeft', 'KeyF'], 0.8);
  assert.ok(Math.abs(p.lean) < 0.05, 'tidak lean saat lari');
});

test('kamera: lean menggeser kamera ke samping dan memutar (roll); slide menurunkan kamera', () => {
  const { p, c } = mk();
  run(c, [], 0.3);
  const cam = { position: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, rotation: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
  c.applyToCamera(cam, 1);
  const y0 = cam.position.y;
  run(c, ['KeyF'], 0.5);
  c.applyToCamera(cam, 1);
  assert.ok(cam.position.x > 0.3, `x=${cam.position.x}`);
  assert.ok(cam.rotation.z < -0.1);
  p.eyeDrop = 0.7;
  p.lean = 0;
  c.applyToCamera(cam, 1);
  assert.ok(cam.position.y < y0 - 0.6);
});
