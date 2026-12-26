import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { CollisionWorld } = await import('../js/player/Collision.js');
const { OrbitalStrike, OrbitalFx, ORBITAL } = await import('../js/war/OrbitalStrike.js');

const fly = (o, input, maxT = 30) => {
  let ev = null;
  for (let t = 0; t < maxT && !ev; t += 1 / 60) ev = o.update(1 / 60, input);
  return ev;
};

test('rudal orbital: stok awal 1, terisi tiap 25 korban sampai maks 2, tahan di batas', () => {
  const o = new OrbitalStrike();
  assert.equal(o.canLaunch(), false, 'nonaktif di luar misi');
  o.reset(true);
  assert.equal(o.stock, 1);
  for (let i = 0; i < 24; i++) assert.equal(o.addKill(), false);
  assert.equal(o.addKill(), true);
  assert.equal(o.stock, 2);
  for (let i = 0; i < 100; i++) o.addKill();
  assert.equal(o.stock, 2);
  assert.equal(o.progress, ORBITAL.killsPerMissile);
});

test('rudal orbital: meluncur dari ketinggian, jatuh lurus ke tanah dan meledak di bawah titik awal', () => {
  const o = new OrbitalStrike({ collision: new CollisionWorld() });
  o.reset(true);
  assert.ok(o.launch(10, 20));
  assert.equal(o.stock, 0);
  assert.equal(o.canLaunch(), false);
  assert.equal(o.pos.y, ORBITAL.startAlt);
  const ev = fly(o, { yaw: 0 });
  assert.equal(ev.type, 'impact');
  assert.ok(Math.abs(ev.pos.x - 10) < 0.01 && Math.abs(ev.pos.z - 20) < 0.01);
  assert.equal(ev.pos.y, 0);
  assert.ok(o.t > 8 && o.t < 10.5, `waktu jatuh ${o.t}`);
  assert.equal(o.phase, 'impact');
  // fase tonton selesai setelah impactSec
  let done = null;
  for (let t = 0; t < 5 && !done; t += 0.1) done = o.update(0.1);
  assert.equal(done.type, 'done');
  assert.equal(o.phase, 'idle');
});

test('rudal orbital: kemudi relatif arah pandang; boost mempercepat jatuh dan gerak', () => {
  const mk = () => {
    const o = new OrbitalStrike({ collision: new CollisionWorld() });
    o.reset(true);
    o.launch(0, 0);
    return o;
  };
  const a = mk();
  for (let i = 0; i < 60; i++) a.update(1 / 60, { fz: 1, yaw: 0 }); // maju ke -Z
  assert.ok(a.pos.z < -25 && Math.abs(a.pos.x) < 0.01, `z=${a.pos.z}`);
  const b = mk();
  for (let i = 0; i < 60; i++) b.update(1 / 60, { fx: 1, yaw: Math.PI / 2 }); // kanan saat menghadap -X => -Z? kanan = (cos,-sin)=(0,-1)
  assert.ok(b.pos.z < -25 && Math.abs(b.pos.x) < 0.5, `x=${b.pos.x} z=${b.pos.z}`);
  const c = mk();
  const d = mk();
  for (let i = 0; i < 60; i++) {
    c.update(1 / 60, { fz: 1, yaw: 0, boost: true });
    d.update(1 / 60, { fz: 1, yaw: 0 });
  }
  assert.ok(c.pos.y < d.pos.y - 25 && c.pos.z < d.pos.z - 10);
});

test('rudal orbital: meledak di atap bangunan, bukan menembus ke tanah', () => {
  const col = new CollisionWorld();
  col.addBox(-5, 0, -5, 5, 12, 5);
  const o = new OrbitalStrike({ collision: col });
  o.reset(true);
  o.launch(0, 0);
  const ev = fly(o, { yaw: 0 });
  assert.ok(Math.abs(ev.pos.y - 12) < 1.2, `y=${ev.pos.y}`);
});

test('rudal orbital: ledakkan lebih awal dengan Spasi (setelah jeda singkat), auto-ledak pada waktu maks, dibatasi tepi peta', () => {
  const o = new OrbitalStrike({ collision: new CollisionWorld(), getBound: () => 100 });
  o.reset(true);
  o.launch(0, 0);
  assert.equal(o.update(0.1, { detonate: true }), null, 'terlalu cepat');
  for (let i = 0; i < 60; i++) o.update(1 / 60, { detonate: false });
  const ev = o.update(1 / 60, { detonate: true });
  assert.equal(ev.type, 'impact');
  assert.ok(ev.pos.y > 150, 'meledak di udara');
  const b = new OrbitalStrike({ collision: new CollisionWorld(), getBound: () => 100 });
  b.reset(true);
  b.launch(0, 0);
  for (let i = 0; i < 600 && b.phase === 'flight'; i++) b.update(1 / 60, { fx: 1, yaw: 0, boost: true });
  assert.ok(Math.abs(b.pos.x) <= 115.01, `x=${b.pos.x}`);
});

test('rudal orbital: damageAt tewas dalam killRadius, menurun sampai nol di radius; abort awal mengembalikan stok; save/restore', () => {
  assert.equal(OrbitalStrike.damageAt(ORBITAL.killRadius - 1), 9999);
  const mid = OrbitalStrike.damageAt((ORBITAL.killRadius + ORBITAL.radius) / 2);
  assert.ok(mid > 0 && mid < 9999);
  assert.equal(OrbitalStrike.damageAt(ORBITAL.radius + 1), 0);
  const o = new OrbitalStrike({ collision: new CollisionWorld() });
  o.reset(true);
  o.launch(0, 0);
  o.abort();
  assert.equal(o.stock, 1);
  assert.equal(o.phase, 'idle');
  o.addKill(10);
  const snap = JSON.parse(JSON.stringify(o.serialize()));
  const p = new OrbitalStrike();
  p.reset(true);
  assert.ok(p.restore(snap));
  assert.equal(p.stock, 1);
  assert.equal(p.progress, 10);
});

test('efek rudal: reticle, ledakan, dan pembersihan berjalan tanpa error', () => {
  const scene = new THREE.Scene();
  const fx = new OrbitalFx(scene);
  fx.setReticle(5, 6, true);
  assert.equal(fx.reticle.visible, true);
  fx.explode(1, 0, 2);
  for (let i = 0; i < 200; i++) fx.update(0.02);
  assert.equal(fx.fire.visible, false);
  assert.equal(fx.scorches.length, 1);
  for (let i = 0; i < 8; i++) fx.explode(i, 0, 0);
  assert.equal(fx.scorches.length, 6, 'bekas hangus didaur ulang');
  fx.dispose();
});
