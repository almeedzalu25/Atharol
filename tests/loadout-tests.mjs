// Uji paket v1.2: perk, gunsmith, granat taktis + field upgrade, supply drop + menara MG.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { PERK_SLOTS, PERKS, DEFAULT_PERKS, sanitizePerks, perkMods } = await import('../js/war/Perks.js');
const { ATTACH_SLOTS, ATTACHMENTS, attachAllowed, attachOptions, sanitizeLoadout, applyAttachments } = await import('../weapons/Attachments.js');
const { WEAPON_CATALOG } = await import('../weapons/WeaponCatalog.js');
const { WeaponSystem } = await import('../weapons/WeaponSystem.js');
const { TACTICAL, TacticalKit, FieldUpgrade, FIELD_UPGRADES, smokeBlocks, flashBlindSeconds, flashPlayerSeconds } = await import('../js/war/Tactical.js');
const { SUPPORT, SupportKit, SupportSystem } = await import('../js/war/Support.js');
const { CollisionWorld } = await import('../js/player/Collision.js');
const { EnemyManager } = await import('../js/ai/EnemyManager.js');
const { FieldFx } = await import('../js/war/FieldFx.js');
const { ScoreSystem } = await import('../js/war/ScoreSystem.js');

// ---------- Perk ----------
test('perk: 3 slot, id unik, sanitize mengganti pilihan buruk dengan default', () => {
  assert.equal(PERK_SLOTS.length, 3);
  const ids = PERK_SLOTS.flatMap((s) => s.perks.map((p) => p.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(sanitizePerks(undefined), DEFAULT_PERKS);
  assert.deepEqual(sanitizePerks(['armor', 'bukan_perk', 'steady']), ['armor', DEFAULT_PERKS[1], 'steady']);
  assert.deepEqual(sanitizePerks(['marathon', 'marathon', 'marathon']), [DEFAULT_PERKS[0], 'marathon', DEFAULT_PERKS[2]], 'perk harus berada di slotnya');
  for (const id of ids) assert.equal(PERKS[id].slot, PERK_SLOTS.find((s) => s.perks.some((p) => p.id === id)).id);
});

test('perk: pengubah numerik sesuai deskripsi', () => {
  const base = perkMods(['recover', 'marathon', 'scavenger']);
  assert.equal(base.regenDelay, 2.5);
  assert.ok(base.regenRate > 22);
  assert.equal(base.drainMul, 0.5);
  assert.equal(base.dropMul, 1.5);
  assert.equal(base.dmgTaken, 1);
  const alt = perkMods(['armor', 'ghost', 'bandolier']);
  assert.equal(alt.dmgTaken, 0.82);
  assert.equal(alt.regenDelay, 5);
  assert.ok(alt.stepNoiseMul < 0.5 && alt.shotNoiseMul < 1 && alt.sightMul < 1);
  assert.equal(alt.startNades, 5);
  assert.equal(alt.maxNades, 7);
  const q = perkMods(['recover', 'quick', 'steady']);
  assert.equal(q.reloadMul, 0.7);
  assert.equal(q.spreadMul, 0.75);
  assert.equal(q.recoilMul, 0.7);
});

// ---------- Gunsmith ----------
test('gunsmith: kecocokan attachment per tipe senjata dan sanitize', () => {
  assert.equal(attachAllowed('sniper', 'optic', 'scope4x'), false);
  assert.equal(attachAllowed('rifle', 'optic', 'scope4x'), true);
  assert.equal(attachAllowed('shotgun', 'muzzle', 'suppressor'), false);
  assert.equal(attachAllowed('shotgun', 'muzzle', 'choke'), true);
  assert.equal(attachAllowed('rifle', 'mag', 'tidak_ada'), false);
  const clean = sanitizeLoadout({ wpn_sniper_001: { optic: 'scope4x', muzzle: 'suppressor' }, wpn_rifle_001: { optic: 'scope4x' } }, WEAPON_CATALOG);
  assert.equal(clean.wpn_sniper_001.optic, 'none');
  assert.equal(clean.wpn_sniper_001.muzzle, 'suppressor');
  assert.equal(clean.wpn_rifle_001.optic, 'scope4x');
  assert.equal(clean.wpn_pistol_001.mag, 'none');
  for (const w of WEAPON_CATALOG) for (const s of ATTACH_SLOTS) assert.ok(attachOptions(w.type, s.id).some((a) => a.id === 'none'), 'selalu ada opsi standar');
  assert.ok(Object.keys(ATTACHMENTS).every((k) => ATTACH_SLOTS.some((s) => s.id === k)));
});

test('gunsmith: stat turunan benar dan stat dasar tidak berubah', () => {
  const rifle = WEAPON_CATALOG[0];
  const before = JSON.stringify(rifle);
  const w = applyAttachments(rifle, { muzzle: 'suppressor', optic: 'scope4x', mag: 'extended' });
  assert.equal(JSON.stringify(rifle), before, 'katalog dasar tidak boleh bermutasi');
  assert.equal(w.suppressed, true);
  assert.ok(w.noise < 0.5);
  assert.ok(w.damage < rifle.damage);
  assert.equal(w.magazine, Math.round(rifle.magazine * 1.5));
  assert.ok(w.reloadSec > rifle.reloadSec);
  assert.ok(w.adsZoom <= 0.45 && w.adsSpread < rifle.adsSpread);
  assert.match(w.tag, /Peredam/);
  const fast = applyAttachments(rifle, { mag: 'fast', muzzle: 'compensator' });
  assert.ok(fast.reloadSec < rifle.reloadSec);
  assert.ok(fast.recoil < rifle.recoil);
  const plain = applyAttachments(rifle, {});
  assert.equal(plain.tag, '');
  assert.equal(plain.noise, 1);
  assert.equal(plain.damage, rifle.damage);
  const bad = applyAttachments(WEAPON_CATALOG[4], { optic: 'scope4x' });
  assert.equal(bad.attach.optic, 'none', 'attachment tak cocok diabaikan');
});

test('gunsmith: WeaponSystem memakai magasin panjang, reload perk, dan melaporkan peredam pada tembakan', () => {
  const w = new WeaponSystem({ collision: new CollisionWorld(), rng: () => 0.5 });
  w.setLoadout({ wpn_rifle_001: { muzzle: 'suppressor', mag: 'extended' } });
  w.setMods({ reloadMul: 0.5, spreadMul: 1, recoilMul: 1 });
  w.resetAmmo();
  assert.equal(w.ammo.wpn_rifle_001.mag, 45);
  const ctx = { origin: { x: 0, y: 1.6, z: 0 }, yaw: 0, pitch: 0, enemies: [], trigger: true, ads: false, moving: false, enabled: true };
  const shots = w.update(0.016, ctx);
  assert.equal(shots.length, 1);
  assert.equal(shots[0].suppressed, true);
  assert.ok(shots[0].noise < 0.5);
  w.ammo.wpn_rifle_001.mag = 10;
  w.update(0.016, { ...ctx, trigger: false });
  assert.ok(w.reload());
  assert.ok(Math.abs(w.reloadDur - w.current.reloadSec * 0.5) < 1e-9, 'perk memangkas durasi reload');
  w.update(w.reloadDur / 2, { ...ctx, trigger: false });
  assert.ok(w.reloadProgress > 0.4 && w.reloadProgress < 0.6);
  w.update(w.reloadDur, { ...ctx, trigger: false });
  assert.equal(w.ammo.wpn_rifle_001.mag, 45);
});

test('gunsmith: perk Tangan Mantap mengecilkan sebaran dan recoil', () => {
  const mk = (mods) => {
    const w = new WeaponSystem({ collision: new CollisionWorld(), rng: Math.random });
    w.setMods(mods);
    w.resetAmmo();
    return w;
  };
  const ctx = { origin: { x: 0, y: 1.6, z: 0 }, yaw: 0, pitch: 0, enemies: [], trigger: true, ads: false, moving: false, enabled: true };
  const a = mk({});
  const b = mk({ spreadMul: 0.5, recoilMul: 0.5 });
  const sa = a.update(0.016, ctx)[0];
  const sb = b.update(0.016, ctx)[0];
  assert.ok(Math.abs(sb.recoilPitch - sa.recoilPitch * 0.5) < 1e-9);
  // sebaran: ukur rata-rata simpangan lateral di jarak ujung sinar
  const spread = (wsys) => {
    let tot = 0;
    for (let i = 0; i < 300; i++) {
      wsys.cooldown = 0;
      wsys.ammo.wpn_rifle_001.mag = 30;
      const e = wsys.update(0.016, ctx)[0].ends[0];
      tot += Math.abs(e.x) / Math.abs(e.z || 1);
    }
    return tot / 300;
  };
  assert.ok(spread(b) < spread(a) * 0.8, 'sebaran lebih sempit');
});

// ---------- Granat taktis & field upgrade ----------
test('granat taktis: inventori, ganti jenis, isi ulang, simpan/muat', () => {
  const k = new TacticalKit();
  assert.equal(k.canThrow(), false, 'nonaktif di luar misi');
  k.reset(true, 2);
  assert.equal(k.sel, 'flash');
  assert.equal(k.consume(), 'flash');
  assert.equal(k.inv.flash, 1);
  assert.equal(k.cycle(), 'smoke');
  assert.equal(k.consume(), 'smoke');
  assert.equal(k.consume(), 'smoke');
  assert.equal(k.consume(), null, 'habis');
  k.refill(3);
  assert.equal(k.inv.smoke, 3);
  assert.equal(k.inv.flash, 3);
  for (let i = 0; i < 10; i++) k.add('flash');
  assert.equal(k.inv.flash, 4, 'batas maksimum');
  const j = new TacticalKit();
  j.reset(true, 0);
  assert.ok(j.restore(JSON.parse(JSON.stringify(k.serialize()))));
  assert.deepEqual(j.inv, k.inv);
  assert.equal(j.restore(null), false);
});

test('field upgrade: aktif, durasi, isi ulang, efek stim/senyap', () => {
  const f = new FieldUpgrade();
  assert.equal(f.ready, false, 'nonaktif di luar misi');
  f.reset(true, 'stim');
  assert.equal(f.ready, true);
  const def = f.activate();
  assert.equal(def.id, 'stim');
  assert.equal(f.activate(), null, 'tidak bisa dipakai ulang saat aktif');
  assert.equal(f.speedMul(), FIELD_UPGRADES.stim.speedMul);
  f.update(def.dur + 0.1);
  assert.equal(f.active, false);
  assert.equal(f.speedMul(), 1);
  assert.equal(f.ready, false);
  f.update(FIELD_UPGRADES.stim.recharge);
  assert.equal(f.ready, true);
  const s = new FieldUpgrade();
  s.reset(true, 'silence');
  s.activate();
  assert.equal(s.silent(), true);
  assert.equal(s.sightMul(), 0.5);
  s.update(100);
  assert.equal(s.silent(), false);
  const r = new FieldUpgrade();
  r.reset(true, 'silence');
  r.charge = 0.4;
  r.restore({ id: 'silence', charge: 0.7 });
  assert.equal(r.charge, 0.7);
  r.restore({ id: 'stim', charge: 0.1 });
  assert.equal(r.charge, 0.7, 'id berbeda diabaikan');
  assert.equal(new FieldUpgrade().reset(true, 'tidak_ada') ?? true, true);
});

test('asap: garis pandang terhalang bila memotong awan, tidak bila lewat di luar atau awan sudah habis', () => {
  const smokes = [{ x: 0, z: 0, r: 5, t: 10 }];
  assert.equal(smokeBlocks(smokes, -20, 0, 20, 0), true);
  assert.equal(smokeBlocks(smokes, -20, 8, 20, 8), false);
  assert.equal(smokeBlocks(smokes, -20, 0, -10, 0), false, 'segmen berhenti sebelum awan');
  assert.equal(smokeBlocks(smokes, 1, 1, 30, 0), true, 'titik awal di dalam awan');
  assert.equal(smokeBlocks([{ x: 0, z: 0, r: 5, t: 0 }], -20, 0, 20, 0), false);
  assert.equal(smokeBlocks([], 0, 0, 1, 1), false);
});

test('flashbang: durasi buta menurun dengan jarak, nol bila terhalang; pemain harus menghadap', () => {
  const near = flashBlindSeconds(3, true);
  const far = flashBlindSeconds(TACTICAL.flash.radius - 1, true);
  assert.ok(near > far && far > 0);
  assert.equal(flashBlindSeconds(5, false), 0);
  assert.equal(flashBlindSeconds(TACTICAL.flash.radius + 1, true), 0);
  const facing = flashPlayerSeconds(5, 1, true);
  const behind = flashPlayerSeconds(5, -1, true);
  assert.ok(facing > behind && behind > 0);
  assert.equal(flashPlayerSeconds(5, 1, false), 0);
  assert.equal(flashPlayerSeconds(TACTICAL.flash.playerRadius + 1, 1, true), 0);
});

test('granat taktis di GrenadeSystem: flash/asap memanggil onTacticalBlast tanpa onPlayerBlast', () => {
  const scene = new THREE.Scene();
  const en = new EnemyManager(scene, new CollisionWorld(), 4);
  const log = { tac: [], blast: 0 };
  const ctx = { player: { x: 0, y: 0, z: 0 }, damagePlayer() {}, onPlayerBlast: () => log.blast++, onTacticalBlast: (k, p) => log.tac.push([k, p.x]), onExplosion() {} };
  assert.ok(en.grenades.throwVel({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 2, z: -10 }, { fuse: 0.6, kind: 'flash' }));
  assert.ok(en.grenades.throwVel({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 2, z: -10 }, { fuse: 0.6, kind: 'smoke' }));
  for (let t = 0; t < 1; t += 0.05) en.grenades.update(0.05, ctx);
  assert.deepEqual(log.tac.map((x) => x[0]).sort(), ['flash', 'smoke']);
  assert.equal(log.blast, 0);
  // granat biasa tetap memanggil onPlayerBlast
  assert.ok(en.grenades.throwVel({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 2, z: -10 }, { fuse: 0.5 }));
  for (let t = 0; t < 1; t += 0.05) en.grenades.update(0.05, ctx);
  assert.equal(log.blast, 1);
  assert.equal(log.tac.length, 2);
  en.dispose?.();
});

// ---------- Musuh vs flashbang & asap ----------
const enemyRig = () => {
  const collision = new CollisionWorld();
  const enemies = new EnemyManager(new THREE.Scene(), collision, 6);
  const player = { x: 0, y: 0, z: 0 };
  const log = { shots: 0 };
  const ctx = (over = {}) => ({ player, playerSpeed: 0, goalFor: () => ({ x: 0, z: 0 }), damagePlayer() {}, onShot: () => log.shots++, onNearMiss() {}, onExplosion() {}, sightRange: 90, engageRange: 55, ...over });
  return { collision, enemies, player, log, ctx };
};

test('musuh buta oleh flashbang: berhenti menembak selama buta lalu kembali bertempur', () => {
  const r = enemyRig();
  const e = r.enemies.spawn({ x: 0, z: -25, hp: 80, speed: 3, wave: 1, post: { x: 0, z: -25, r: 3 }, garrison: true });
  e.yaw = Math.atan2(-(r.player.x - e.pos.x), -(r.player.z - e.pos.z));
  e.idleBase = e.yaw;
  const c = r.ctx();
  for (let t = 0; t < 6; t += 0.05) r.enemies.update(0.05, c);
  assert.ok(r.log.shots >= 3, `awalnya menembak (${r.log.shots})`);
  e.blindT = 4;
  const before = r.log.shots;
  for (let t = 0; t < 3.5; t += 0.05) r.enemies.update(0.05, c);
  assert.equal(r.log.shots, before, 'tidak menembak saat buta');
  assert.equal(e.sees, false);
  for (let t = 0; t < 8; t += 0.05) r.enemies.update(0.05, c);
  assert.ok(e.blindT <= 0);
  assert.ok(r.log.shots > before, 'kembali menembak setelah pulih');
});

test('asap memutus penglihatan musuh: tanpa asap menembak, dengan asap tidak melihat', () => {
  const run = (smoke) => {
    const r = enemyRig();
    const e = r.enemies.spawn({ x: 0, z: -25, hp: 80, speed: 3, wave: 1, post: { x: 0, z: -25, r: 3 }, garrison: true });
    e.yaw = Math.atan2(-(r.player.x - e.pos.x), -(r.player.z - e.pos.z));
    e.idleBase = e.yaw;
    const clouds = smoke ? [{ x: 0, z: -12, r: 6, t: 30 }] : [];
    const c = r.ctx({ smokeBlock: (ax, az, bx, bz) => smokeBlocks(clouds, ax, az, bx, bz) });
    let sawYou = false;
    for (let t = 0; t < 5; t += 0.05) {
      r.enemies.update(0.05, c);
      if (e.sees) sawYou = true;
    }
    return { shots: r.log.shots, sawYou };
  };
  const open = run(false);
  const smoked = run(true);
  assert.ok(open.sawYou && open.shots > 0);
  assert.equal(smoked.sawYou, false);
  assert.equal(smoked.shots, 0);
});

// ---------- Dukungan lapangan ----------
test('dukungan: inventori awal, batas maksimum, konsumsi, simpan/muat', () => {
  const k = new SupportKit();
  assert.equal(k.has('drop'), false, 'nonaktif di luar misi');
  k.reset(true);
  assert.equal(k.inv.drop, SUPPORT.start.drop);
  assert.equal(k.consume('drop'), true);
  assert.equal(k.consume('drop'), false);
  for (let i = 0; i < 10; i++) k.earn('turret');
  assert.equal(k.inv.turret, SUPPORT.max.turret);
  assert.equal(k.earn('turret'), false);
  assert.equal(k.earn('bukan'), false);
  const j = new SupportKit();
  j.reset(true);
  assert.ok(j.restore(JSON.parse(JSON.stringify(k.serialize()))));
  assert.deepEqual(j.inv, k.inv);
});

test('supply drop: jatuh, mendarat, diambil saat didekati; kedaluwarsa bila tak diambil', () => {
  const s = new SupportSystem();
  const log = { land: 0, pick: 0 };
  const ctx = (px, pz, canPick = true) => ({ enemies: [], player: { x: px, z: pz }, canPick, onLand: () => log.land++, onPickup: () => log.pick++ });
  const c = s.dropCrate(10, 10);
  assert.equal(c.landed, false);
  assert.ok(c.y > 50);
  s.update(SUPPORT.crate.fallSec / 2, ctx(0, 0));
  assert.ok(c.y < SUPPORT.crate.startAlt && c.y > 0);
  s.update(SUPPORT.crate.fallSec, ctx(0, 0));
  assert.equal(log.land, 1);
  assert.equal(c.y, 0);
  s.update(1, ctx(10, 10, false));
  assert.equal(log.pick, 0, 'tidak bisa diambil saat canPick=false');
  s.update(0.1, ctx(10 + SUPPORT.crate.pickR - 0.2, 10));
  assert.equal(log.pick, 1);
  assert.equal(s.crates.length, 0);
  s.dropCrate(50, 50);
  s.update(SUPPORT.crate.fallSec + 0.1, ctx(0, 0));
  s.update(SUPPORT.crate.life + 1, ctx(0, 0));
  assert.equal(s.crates.length, 0, 'kedaluwarsa');
  assert.equal(log.pick, 1);
});

test('menara MG: membidik musuh terdekat dengan garis pandang, menembak, mati karena waktu/peluru, batas aktif', () => {
  const collision = new CollisionWorld();
  const s = new SupportSystem(() => 0.1); // selalu kena
  const en = (x, z) => ({ alive: true, pos: { x, y: 0, z } });
  const near = en(0, -20);
  const far = en(0, -40);
  const t = s.placeTurret(0, 0, 0);
  assert.ok(t);
  assert.ok(s.placeTurret(5, 5, 0));
  assert.equal(s.placeTurret(9, 9, 0), null, 'maks. 2 menara aktif');
  s.turrets.length = 1;
  const fired = [];
  const ctx = { enemies: [far, near], collision, player: { x: 99, z: 99 }, onFire: (tt, e, hit) => fired.push([e, hit]) };
  for (let i = 0; i < 120; i++) s.update(1 / 60, ctx);
  assert.ok(fired.length > 5, `menembak (${fired.length})`);
  assert.ok(fired.every(([e]) => e === near), 'memilih yang terdekat');
  assert.ok(fired.every(([, hit]) => hit === true));
  assert.ok(t.ammo < SUPPORT.turret.ammo);
  // musuh di luar jangkauan tidak ditembak
  const s2 = new SupportSystem();
  s2.placeTurret(0, 0, 0);
  const f2 = [];
  for (let i = 0; i < 60; i++) s2.update(1 / 60, { enemies: [en(0, -SUPPORT.turret.range - 10)], collision, player: { x: 99, z: 99 }, onFire: () => f2.push(1) });
  assert.equal(f2.length, 0);
  // dinding menghalangi
  const walled = new CollisionWorld();
  walled.addBox(-5, 0, -12, 5, 6, -10);
  const s3 = new SupportSystem();
  s3.placeTurret(0, 0, 0);
  const f3 = [];
  for (let i = 0; i < 60; i++) s3.update(1 / 60, { enemies: [near], collision: walled, player: { x: 99, z: 99 }, onFire: () => f3.push(1) });
  assert.equal(f3.length, 0, 'tidak menembak menembus dinding');
  // habis waktu
  let expired = 0;
  const s4 = new SupportSystem();
  s4.placeTurret(0, 0, 0);
  s4.update(SUPPORT.turret.life + 1, { enemies: [], collision, player: { x: 99, z: 99 }, onExpire: () => expired++ });
  assert.equal(expired, 1);
  assert.equal(s4.turrets.length, 0);
});

test('menara MG: kehabisan peluru menonaktifkannya', () => {
  const collision = new CollisionWorld();
  const s = new SupportSystem(() => 0.1);
  const t = s.placeTurret(0, 0, 0);
  t.ammo = 3;
  let n = 0;
  let expired = 0;
  const foe = { alive: true, pos: { x: 0, y: 0, z: -15 } };
  for (let i = 0; i < 200; i++) s.update(1 / 60, { enemies: [foe], collision, player: { x: 99, z: 99 }, onFire: () => n++, onExpire: () => expired++ });
  assert.equal(n, 3);
  assert.equal(expired, 1);
});

test('efek lapangan: asap tumbuh, memudar, dan hilang; peti dan menara tersinkron; dispose aman', () => {
  const scene = new THREE.Scene();
  const fx = new FieldFx(scene);
  const st = fx.addSmoke(5, 0, 5, 7, 4);
  assert.equal(fx.smokes.length, 1);
  fx.update(1, []);
  assert.ok(st.r > 0.5 && st.r <= 7);
  fx.update(1, []);
  assert.ok(fx.smokes.length === 1);
  fx.update(3, []);
  assert.equal(fx.smokes.length, 0, 'asap habis');
  for (let i = 0; i < 6; i++) fx.addSmoke(i, 0, 0, 5, 5);
  assert.ok(fx.smokes.length <= 4, 'pool terbatas, yang tertua diganti');
  const sys = new SupportSystem();
  sys.dropCrate(3, 3);
  sys.update(1, { enemies: [], player: { x: 99, z: 99 } });
  fx.syncCrates(sys.crates, 0);
  const t = sys.placeTurret(1, 1, 0.5);
  fx.syncTurrets(sys.turrets);
  fx.fireFlash(t);
  fx.syncTurrets(sys.turrets);
  fx.update(0.1, sys.turrets);
  assert.ok(fx.muzzle(t) instanceof THREE.Vector3);
  fx.clear();
  assert.equal(fx.smokes.length, 0);
  fx.dispose();
});

test('skor: kill dari menara MG diberi bonus sumber', () => {
  const s = new ScoreSystem();
  const r = s.registerKill({ type: 'rifleman', head: true, src: 'turret', dist: 100 });
  assert.equal(r.pts, 100 + 20, 'tanpa bonus headshot/jarak dari menara');
  assert.ok(r.lines.some((l) => l.text === 'Menara MG'));
});
