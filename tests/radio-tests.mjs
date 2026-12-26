// Tes radio taktis: arah mata angin, laporan situasi, penandaan, antrean mortir, log.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RadioSystem, RADIO, compass } = await import('../js/war/Radio.js');
const { radarVisible } = await import('../js/ui/Radar.js');

const en = (x, z) => ({ pos: { x, z }, markedT: 0 });

test('compass: utara = -z, timur = +x', () => {
  assert.equal(compass(0, 0, 0, -50), 'utara');
  assert.equal(compass(0, 0, 50, 0), 'timur');
  assert.equal(compass(0, 0, 0, 50), 'selatan');
  assert.equal(compass(0, 0, -50, 0), 'barat');
  assert.equal(compass(0, 0, 40, -40), 'timur laut');
  assert.equal(compass(0, 0, -40, 40), 'barat daya');
});

test('laporan situasi: hitung musuh dalam jangkauan, sebut yang terdekat; ada cooldown', () => {
  const r = new RadioSystem();
  const res = r.sitrep({ x: 0, z: 0 }, [en(0, -60), en(100, 0), en(0, 400)]);
  assert.equal(res.count, 2);
  assert.equal(res.nearest, 60);
  assert.match(res.text, /utara/);
  assert.equal(r.sitrep({ x: 0, z: 0 }, []), null, 'cooldown');
  r.update(RADIO.sitrep.cd + 0.1);
  assert.match(r.sitrep({ x: 0, z: 0 }, []).text, /bersih/);
});

test('penandaan: hanya musuh di kerucut depan dan dalam jangkauan; tampil di radar lalu habis', () => {
  const r = new RadioSystem();
  const front = en(0, -80); // yaw 0 menghadap -z
  const side = en(80, 0);
  const far = en(0, -300);
  const res = r.spot({ x: 0, z: 0 }, 0, [front, side, far]);
  assert.equal(res.count, 1);
  assert.ok(front.markedT > 0 && !side.markedT && !far.markedT);
  assert.equal(radarVisible({ sinceFire: 99, markedT: front.markedT }, false), true);
  assert.equal(radarVisible({ sinceFire: 99, markedT: 0 }, false), false);
  r.update(RADIO.spot.mark + 1, [front]);
  assert.equal(front.markedT, 0);
  assert.equal(r.spot({ x: 0, z: 0 }, 0, [front]), null, 'cooldown');
});

test('mortir: tolak terlalu dekat/jauh/tanpa bidikan; terima lalu peluru jatuh bertahap dan cooldown berlaku', () => {
  const r = new RadioSystem();
  const pl = { x: 0, z: 0 };
  assert.equal(r.mortar(pl, null), 'no_aim');
  assert.equal(r.mortar(pl, { x: 10, z: 0 }), 'too_close');
  assert.equal(r.mortar(pl, { x: 900, z: 0 }), 'too_far');
  assert.equal(r.cd.mortar, 0, 'penolakan tidak memulai cooldown');
  assert.equal(r.mortar(pl, { x: 100, z: 0 }, () => 0.5), RADIO.mortar.shells);
  assert.equal(r.mortar(pl, { x: 100, z: 0 }), 'cooldown');
  assert.equal(r.update(RADIO.mortar.delay - 0.5).length, 0);
  let landed = r.update(0.6);
  for (let t = 0; t < RADIO.mortar.shells * RADIO.mortar.gap; t += 0.2) landed = landed.concat(r.update(0.2));
  assert.equal(landed.length, RADIO.mortar.shells);
  assert.ok(landed.every((s) => Math.hypot(s.x - 100, s.z) <= RADIO.mortar.spread + 0.01));
  assert.equal(r.shells.length, 0);
});

test('log radio: dibatasi, pesan lama hilang dari tampilan; serialize/restore membawa cooldown dan peluru', () => {
  const r = new RadioSystem();
  for (let i = 0; i < 9; i++) r.say('KOMANDO', `pesan ${i}`);
  assert.equal(r.recent().length, RADIO.logMax);
  r.update(20);
  assert.equal(r.recent().length, 0);
  r.mortar({ x: 0, z: 0 }, { x: 100, z: 0 });
  r.update(1);
  const snap = JSON.parse(JSON.stringify(r.serialize()));
  const r2 = new RadioSystem();
  assert.ok(r2.restore(snap));
  assert.equal(r2.shells.length, RADIO.mortar.shells);
  assert.ok(r2.cd.mortar > 0 && r2.cd.mortar < RADIO.mortar.cd);
  assert.equal(r2.restore(null), false);
});
