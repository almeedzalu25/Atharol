import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { rayAABB, raySphere } from '../player/Collision.js';
import { ENEMY_TYPES, getType } from './EnemyTypes.js';
import { findCover, pointBlocked } from './CoverSystem.js';

const E = CONFIG.ENEMY;
const rand = (a, b) => a + Math.random() * (b - a);
const randIn = ([a, b]) => rand(a, b);
const randInt = ([a, b]) => Math.floor(rand(a, b + 1));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const yawTo = (dx, dz) => Math.atan2(-dx, -dz); // arah depan = (-sin yaw, -cos yaw)
const FOV_HALF = 1.15; // ±66°
const MUZZLE = { rifle: 0.8, lmg: 0.97, sniper: 1.3 }; // jarak moncong ke depan dari badan
const PELVIS_Y = 0.7;
const TAU = Math.PI * 2;

/** Geometri/material bersama untuk seluruh musuh (dibuat sekali oleh EnemyManager). */
export function createEnemyAssets() {
  const moved = (geo, x = 0, y = 0, z = 0) => geo.translate(x, y, z);
  const helmetMats = {};
  for (const t of Object.values(ENEMY_TYPES)) helmetMats[t.id] = new THREE.MeshStandardMaterial({ color: t.helmet, roughness: 0.8 });
  const geos = {
    leg: moved(new THREE.BoxGeometry(0.2, 0.7, 0.26), 0, -0.35, 0),
    torso: moved(new THREE.BoxGeometry(0.56, 0.76, 0.32), 0, 0.38, 0),
    head: new THREE.SphereGeometry(0.19, 8, 6),
    helmet: new THREE.BoxGeometry(0.4, 0.12, 0.4),
    arm: moved(new THREE.BoxGeometry(0.14, 0.55, 0.14), 0, -0.27, 0),
    rifle: moved(new THREE.BoxGeometry(0.07, 0.1, 0.75), 0, 0, -0.3),
    lmg: moved(new THREE.BoxGeometry(0.13, 0.16, 1.0), 0, 0, -0.35),
    sniper: moved(new THREE.BoxGeometry(0.06, 0.09, 1.35), 0, 0, -0.5),
    plate: new THREE.BoxGeometry(0.62, 0.5, 0.1),
    pack: new THREE.BoxGeometry(0.44, 0.5, 0.22),
    pouch: new THREE.BoxGeometry(0.1, 0.14, 0.1),
    flash: moved(new THREE.BoxGeometry(0.16, 0.16, 0.28), 0, 0, -0.14),
    shell: new THREE.SphereGeometry(0.46, 8, 6),
  };
  const mats = {
    legsMat: new THREE.MeshStandardMaterial({ color: 0x2b2f2a, roughness: 1 }),
    gunMat: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 }),
    plateMat: new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.7 }),
    pouchMat: new THREE.MeshStandardMaterial({ color: 0xd08a1e, roughness: 0.6 }),
    flashMat: new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
  return {
    geos,
    helmetMats,
    ...mats,
    dispose() {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(helmetMats).forEach((m) => m.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    },
  };
}

/**
 * Prajurit musuh dengan mesin keadaan: patrol -> alert -> engage <-> cover / flank -> search.
 * Persepsi (FOV, suara, kesadaran bertahap), tembakan nyata (raycast + sebaran), cover, granat, dan animasi sendi.
 * Kolisi memakai CollisionWorld yang sama dengan pemain.
 */
export class Enemy {
  constructor(assets, collision) {
    this.assets = assets;
    this.collision = collision;
    this.mgr = null; // diisi EnemyManager
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.active = false;
    this.hp = 0;
    this.maxHp = 1;
    this.onDeath = null;
    this.T = ENEMY_TYPES.rifleman;
    this.type = 'rifleman';
    this.state = 'patrol';
    this.intent = { wx: 0, wz: 0, sp: 1, face: null, faceYaw: null, fire: false, noAvoid: false };
    this.mz = { x: 0, y: 0, z: 0 };
    this.laserOn = false;
    this.laserLock = false;
    this.laserTo = { x: 0, y: 0, z: 0 };

    this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x7a3a2c, roughness: 0.9 });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xc9a27e, roughness: 0.9 });

    const g = assets.geos;
    const mk = (geo, mat, parent, x = 0, y = 0, z = 0, shadow = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = shadow;
      parent.add(m);
      return m;
    };
    const pivot = (parent, x, y, z) => {
      const p = new THREE.Group();
      p.position.set(x, y, z);
      parent.add(p);
      return p;
    };
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ'; // yaw dulu, baru miring (jatuh) pada sumbu lokal
    this.pelvis = pivot(this.group, 0, PELVIS_Y, 0);
    this.legL = pivot(this.pelvis, -0.13, 0, 0);
    this.legR = pivot(this.pelvis, 0.13, 0, 0);
    mk(g.leg, assets.legsMat, this.legL, 0, 0, 0, true);
    mk(g.leg, assets.legsMat, this.legR, 0, 0, 0, true);
    this.torso = pivot(this.pelvis, 0, 0, 0);
    this.chest = mk(g.torso, this.bodyMat, this.torso, 0, 0, 0, true);
    this.head = mk(g.head, this.headMat, this.torso, 0, 0.94, 0);
    this.helmet = mk(g.helmet, assets.helmetMats.rifleman, this.torso, 0, 1.08, 0);
    this.armL = pivot(this.torso, -0.36, 0.64, 0);
    this.armR = pivot(this.torso, 0.36, 0.64, 0);
    mk(g.arm, this.bodyMat, this.armL);
    mk(g.arm, this.bodyMat, this.armR);
    // pasangan lengan kedua (Delerath bertangan empat)
    this.armL2 = pivot(this.torso, -0.33, 0.34, 0.02);
    this.armR2 = pivot(this.torso, 0.33, 0.34, 0.02);
    mk(g.arm, this.bodyMat, this.armL2);
    mk(g.arm, this.bodyMat, this.armR2);
    this.shell = mk(g.shell, assets.plateMat, this.torso, 0, 0.55, 0.2, true); // cangkang Siege-Carapace
    this.plate = mk(g.plate, assets.plateMat, this.torso, 0, 0.4, -0.2);
    this.pack = mk(g.pack, assets.plateMat, this.torso, 0, 0.4, 0.27);
    this.pouches = [-0.18, 0, 0.18].map((x) => mk(g.pouch, assets.pouchMat, this.torso, x, 0.55, -0.19));
    this.gunMount = pivot(this.torso, 0.14, 0.62, -0.12);
    this.guns = {
      rifle: mk(g.rifle, assets.gunMat, this.gunMount),
      lmg: mk(g.lmg, assets.gunMat, this.gunMount),
      sniper: mk(g.sniper, assets.gunMat, this.gunMount),
    };
    this.flash = mk(g.flash, assets.flashMat, this.gunMount, 0, 0, -0.7);
    this.flash.visible = false;
    this.group.visible = false;
  }

  get alive() {
    return this.active && this.hp > 0;
  }

  /** opts: {x,z,hp,speed,wave,hunter,type,post,garrison,raw}. raw=true: hp/speed dipakai apa adanya (restore). */
  spawn({ x, z, hp, speed, wave = 1, hunter = false, type = 'rifleman', post = null, garrison = false, baseId = null, raw = false }) {
    const T = getType(type);
    this.T = T;
    this.type = T.id;
    this.shell.visible = T.id === 'heavy';
    this.legL.visible = this.legR.visible = T.id !== 'drone';
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.hp = this.maxHp = raw ? hp : hp * T.hp;
    this.speed = raw ? speed : speed * T.speed;
    this.wave = wave;
    this.hunter = hunter;
    this.garrison = garrison;
    this.baseId = baseId;
    this.post = post ? { x: post.x, z: post.z, r: post.r } : null;
    this.active = true;
    this.deathT = 0;
    this.flash_ = 0;
    this.time = Math.random() * 10;

    // persepsi
    this.hasLOS = false;
    this.losChest = false;
    this.losHead = false;
    this.losT = Math.random() * 0.3;
    this.sees = false;
    this.aware = 0;
    this.lastSeenT = 99;
    this.lk = { x, y: 0, z };
    this.hasLK = false;
    this.lkConfirmed = false;
    this.needLK = false;
    this.dp = 999;
    this._pl = null;
    // keadaan
    this.state = 'patrol';
    this.stateT = 0;
    this.engageT = 0;
    this.reactDelay = 0.5;
    this.alertT = 0;
    this.pursue = false;
    this.searchT = 0;
    this.searchPt = null;
    this.searchPointT = 0;
    this.searchBase = 0;
    this.wanderT = rand(0, 3);
    this.wanderPt = null;
    this.returning = false;
    this.idleBase = rand(0, TAU);
    this.stopRange = [T.stop[0] + rand(-2, 2), T.stop[1] + rand(-2, 2)];
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeT = rand(1, 3);
    // cover & flank
    this.cover = null;
    this.coverPhase = 'run';
    this.coverCd = rand(0, 2);
    this.coverT = 0;
    this.coverCheckT = 0;
    this.coverFail = 0;
    this.hideT = 0;
    this.peekT = 0;
    this.peekPos = null;
    this.peekBursts = 0;
    this.peekFail = 0;
    this.cycles = 0;
    this.flankCd = rand(2, 6);
    this.flankT = 0;
    this.flankTarget = null;
    this.flankSide = Math.random() < 0.5 ? -1 : 1;
    // tempur
    this.mag = T.mag;
    this.reloadT = 0;
    this.shotT = 0;
    this.sinceFire = 99; // detik sejak terakhir menembak (radar)
    this.burstLeft = 0;
    this.burstGapT = rand(0, 0.6);
    this.burstJustEnded = false;
    this.bloom = 0;
    this.flashT = 0;
    this.throwCd = G_CD(T);
    this.throwWind = 0;
    this.snPhase = 'idle';
    this.snT = 0;
    this.lockPt = null;
    this.laserOn = false;
    this.laserLock = false;
    // reaksi
    this.hitFlag = false;
    this.sinceHit = 99;
    this.suppressT = 0;
    this.blindT = 0; // buta oleh flashbang (dtk)
    this.shock = 0;
    this.flinch = 0;
    this.kick = 0;
    // gerak
    this.stuckT = 0;
    this.stuckRef = { x, z };
    this.sideT = 0;
    this.sideDir = 1;
    this.steerT = 0;
    this.steerA = 0;
    this.steerSide = Math.random() < 0.5 ? -1 : 1;
    this.yaw = 0;
    // animasi
    this.crouchWant = false;
    this.crouchK = 0;
    this.aimK = 0;
    this.animPhase = Math.random() * TAU;
    this.fallSign = 1;
    this.knock = { x: 0, z: 0 };

    this._applyLook();
    this._setEmissive(0);
    this.group.rotation.set(0, 0, 0);
    this.group.visible = true;
    this.group.position.copy(this.pos);
    this._pose(0);
  }

  _applyLook() {
    const T = this.T;
    this.bodyMat.color.setHex(T.body);
    this.helmet.material = this.assets.helmetMats[T.id];
    this.group.scale.setScalar(T.scale);
    for (const [k, m] of Object.entries(this.guns)) m.visible = k === T.weapon;
    this.flash.position.z = -(MUZZLE[T.weapon] - 0.12);
    this.flash.visible = false;
    this.plate.visible = T.id === 'heavy';
    this.pack.visible = T.id === 'heavy' || T.id === 'sniper';
    for (const p of this.pouches) p.visible = T.id === 'grenadier';
  }

  _setEmissive(v) {
    this.bodyMat.emissive.setRGB(v, 0, 0);
    this.headMat.emissive.setRGB(v, 0, 0);
  }

  // ---------------------------------------------------------------- damage & hitbox

  takeDamage(dmg, head = false) {
    if (!this.alive) return false;
    this.hp -= head ? dmg : dmg * this.T.bodyMul;
    this.flash_ = 0.12;
    this.hitFlag = true;
    this.sinceHit = 0;
    this.flinch = 1;
    // terdorong menjauh dari pemain
    const pl = this._pl;
    if (pl) {
      const dx = this.pos.x - pl.x;
      const dz = this.pos.z - pl.z;
      const d = Math.hypot(dx, dz) || 1;
      this.vel.x += (dx / d) * 0.9;
      this.vel.z += (dz / d) * 0.9;
      this.knock.x = dx / d;
      this.knock.z = dz / d;
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.deathT = 0;
      this.fallSign = head ? 1 : Math.random() < 0.55 ? 1 : -1;
      this.laserOn = false;
      this.cover = null;
      this.onDeath?.(this, head);
      return true;
    }
    return false;
  }

  /** Sinar vs hitbox (badan = AABB, kepala = bola). Mengikuti skala tipe dan posisi jongkok. Mengembalikan {t, head} atau null. */
  rayHit(ox, oy, oz, dx, dy, dz, maxT) {
    if (!this.alive) return null;
    const p = this.pos;
    const s = this.T.scale;
    const ch = this.crouchK > 0.5;
    const body = { minX: p.x - 0.32 * s, maxX: p.x + 0.32 * s, minY: p.y, maxY: p.y + (ch ? 0.98 : 1.5) * s, minZ: p.z - 0.32 * s, maxZ: p.z + 0.32 * s };
    const tb = rayAABB(ox, oy, oz, dx, dy, dz, body, maxT);
    const th = raySphere(ox, oy, oz, dx, dy, dz, p.x, p.y + (ch ? 1.12 : 1.68) * s, p.z, 0.24 * s, maxT);
    if (th === Infinity && tb === Infinity) return null;
    return th <= tb ? { t: th, head: true } : { t: tb, head: false };
  }

  // ---------------------------------------------------------------- stimulus dari luar

  /** Mendengar suara (tembakan, langkah, ledakan) atau info dari rekan. Tidak mengganggu yang sedang bertempur. */
  hear(x, z, confirmed = false) {
    if (!this.alive) return;
    if (this.state === 'engage' || this.state === 'cover' || this.state === 'flank') return;
    this.lk = { x, y: 0, z };
    this.hasLK = true;
    this.lkConfirmed = confirmed || this.lkConfirmed;
    this.aware = Math.max(this.aware, 0.3);
    this.alertT = 7;
    this.pursue = false;
    if (this.state !== 'alert') this._setState('alert');
  }

  suppress(t = 2.2) {
    this.suppressT = Math.max(this.suppressT, t);
  }

  // ---------------------------------------------------------------- mesin keadaan

  _setState(s) {
    if (this.state === s) return;
    const prev = this.state;
    if (prev === 'cover') {
      this.cover = null;
      this.coverCd = rand(3.5, 6);
      if (s === 'engage') this.lastSeenT = Math.min(this.lastSeenT, 0.8);
    }
    this.state = s;
    this.stateT = 0;
    const calm = prev === 'patrol' || prev === 'alert' || prev === 'search';
    if (s === 'engage' && calm) {
      this.engageT = 0;
      this.reactDelay = this.T.reaction * 0.6 + rand(0, 0.3);
      this.burstLeft = 0;
      this.burstGapT = 0;
    }
    if (s === 'flank') {
      this.flankT = 0;
      this.flankTarget = null;
      this.flankCd = rand(14, 22);
    }
    if (s === 'search') {
      this.searchT = rand(6, 9);
      this.searchPointT = 0;
      this.searchPt = null;
      this.searchBase = this.yaw;
      this.pursue = false;
    }
    if (s === 'patrol') {
      this.wanderT = 0;
      this.wanderPt = null;
      this.aware = 0;
      this.hasLK = false;
      this.lkConfirmed = false;
    }
  }

  _beginPursue() {
    this.pursue = true;
    this.alertT = 6;
    this._setState('alert');
  }

  _spot(ctx) {
    const pl = ctx.player;
    this.aware = 1;
    this.lkConfirmed = true;
    this._setState('engage');
    this.mgr?.alertAt(pl.x, pl.z, 40, this, true);
  }

  _reactToHit(ctx) {
    this.hitFlag = false;
    const pl = ctx.player;
    this.lk = { x: pl.x, y: pl.y, z: pl.z };
    this.hasLK = true;
    this.lkConfirmed = true;
    this.lastSeenT = Math.min(this.lastSeenT, 0.5);
    this.aware = 1;
    if (this.state === 'patrol' || this.state === 'alert' || this.state === 'search') {
      this._setState('engage');
      this.mgr?.alertAt(pl.x, pl.z, 40, this, true);
    }
  }

  // ---------------------------------------------------------------- persepsi

  _ray(ox, oy, oz, tx, ty, tz) {
    const dx = tx - ox;
    const dy = ty - oy;
    const dz = tz - oz;
    const d = Math.hypot(dx, dy, dz) || 1e-6;
    return this.collision.raycast(ox, oy, oz, dx / d, dy / d, dz / d, d) >= d - 0.3;
  }

  _perceive(dt, ctx, dxp, dzp, dp) {
    const pl = ctx.player;
    const T = this.T;
    const sightR = ctx.sightRange * T.sightMul;
    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = 0.2 + Math.random() * 0.1;
      this.losChest = false;
      this.losHead = false;
      if (dp < sightR) {
        const rh = ctx.playerHeight ?? 1.75;
        const ey = this.pos.y + (this.crouchK > 0.5 ? 0.95 : 1.5) * T.scale;
        this.losChest = this._ray(this.pos.x, ey, this.pos.z, pl.x, pl.y + rh * 0.63, pl.z);
        this.losHead = this._ray(this.pos.x, ey, this.pos.z, pl.x, pl.y + rh * 0.92, pl.z);
      }
      if ((this.losChest || this.losHead) && ctx.smokeBlock?.(this.pos.x, this.pos.z, pl.x, pl.z)) {
        this.losChest = false;
        this.losHead = false;
      }
      this.hasLOS = this.losChest || this.losHead;
    }
    const inFov = dp < 7 || angDiff(yawTo(dxp, dzp), this.yaw) < FOV_HALF;
    this.sees = this.hasLOS && inFov && dp < sightR;
    const fighting = this.state === 'engage' || this.state === 'cover' || this.state === 'flank';

    if (this.sees) {
      this.lastSeenT = 0;
      this.lk.x = pl.x;
      this.lk.y = pl.y;
      this.lk.z = pl.z;
      this.hasLK = true;
      if (fighting) this.aware = 1;
      else {
        const near = clamp((45 - dp) / 45, 0, 1);
        let rate = (1 / T.reaction) * (0.6 + 1.4 * near);
        if (ctx.playerSpeed > 4) rate *= 1.4;
        if (this.state === 'alert') rate *= 1.6;
        this.aware = Math.min(1, this.aware + rate * dt);
        if (this.aware >= 1) this._spot(ctx);
      }
    } else {
      this.lastSeenT += dt;
      this.aware = Math.max(0, this.aware - dt * 0.3);
      if (fighting && this.hasLOS) this.lastSeenT = 0; // LOS ada walau di luar FOV sesaat
    }
  }

  // ---------------------------------------------------------------- loop utama

  _tick(dt) {
    this.time += dt;
    this.stateT += dt;
    this.sinceHit += dt;
    if (this.suppressT > 0) this.suppressT -= dt;
    if (this.coverCd > 0) this.coverCd -= dt;
    if (this.flankCd > 0) this.flankCd -= dt;
    if (this.throwCd > 0) this.throwCd -= dt;
    if (this.shotT > 0) this.shotT -= dt;
    this.sinceFire += dt;
    if (this.burstGapT > 0) this.burstGapT -= dt;
    if (this.flashT > 0) this.flashT -= dt;
    if (this.shock > 0) this.shock -= dt;
    if (this.flinch > 0) this.flinch = Math.max(0, this.flinch - dt * 4);
    if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 9);
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) this.mag = this.T.mag;
    }
  }

  update(dt, ctx) {
    if (!this.active) return;
    if (this.hp <= 0) {
      this._updateDead(dt);
      return;
    }
    const pl = ctx.player;
    this._pl = pl;
    if (this.needLK) {
      this.needLK = false;
      this.lk = { x: pl.x, y: pl.y, z: pl.z };
      this.hasLK = true;
    }
    this._tick(dt);
    const dxp = pl.x - this.pos.x;
    const dzp = pl.z - this.pos.z;
    const dp = Math.hypot(dxp, dzp) || 1e-6;
    this.dp = dp;
    this._perceive(dt, ctx, dxp, dzp, dp);
    if (this.blindT > 0) {
      // buta: tidak melihat pemain, tidak menembak, tidak melempar granat
      this.blindT -= dt;
      this.sees = false;
      this.hasLOS = false;
      this.lastSeenT = Math.max(this.lastSeenT, 1.2);
      this.throwCd = Math.max(this.throwCd, 1);
    }
    if (this.hitFlag) this._reactToHit(ctx);

    const it = this.intent;
    it.wx = 0;
    it.wz = 0;
    it.sp = 1;
    it.face = null;
    it.faceYaw = null;
    it.fire = false;
    it.noAvoid = false;
    this.crouchWant = false;

    switch (this.state) {
      case 'alert':
        this._stAlert(dt, ctx, it);
        break;
      case 'search':
        this._stSearch(dt, ctx, it);
        break;
      case 'engage':
        this._stEngage(dt, ctx, it);
        break;
      case 'cover':
        this._stCover(dt, ctx, it);
        break;
      case 'flank':
        this._stFlank(dt, ctx, it);
        break;
      default:
        this._stPatrol(dt, ctx, it);
    }
    if (this.throwWind > 0) {
      it.wx = 0;
      it.wz = 0;
    }
    if (this.blindT > 0) {
      it.fire = false;
      it.wx *= 0.25;
      it.wz *= 0.25;
      this.throwWind = 0;
      this.burstLeft = 0;
    }
    this._locomote(dt, ctx, it);
    this._updateGrenade(dt, ctx);
    this._updateFire(dt, ctx, it);
    this._animate(dt, it);
  }

  // ---------------------------------------------------------------- keadaan

  _stPatrol(dt, ctx, it) {
    const px = this.pos.x;
    const pz = this.pos.z;
    const P = this.post;
    if (P) {
      this.wanderT -= dt;
      const far = Math.hypot(px - P.x, pz - P.z) > P.r * 1.3;
      if (far && !this.returning) {
        this.returning = true;
        this.wanderPt = { x: P.x + rand(-3, 3), z: P.z + rand(-3, 3) };
        this.wanderT = 14;
      }
      if (this.wanderT <= 0) {
        this.returning = false;
        if (Math.random() < 0.35) {
          this.wanderPt = null;
          this.wanderT = rand(2.5, 6);
        } else {
          const a = rand(0, TAU);
          const r = Math.sqrt(Math.random()) * P.r;
          this.wanderPt = { x: P.x + Math.cos(a) * r, z: P.z + Math.sin(a) * r };
          this.wanderT = rand(5, 10);
        }
      }
      if (this.wanderPt) {
        const gx = this.wanderPt.x - px;
        const gz = this.wanderPt.z - pz;
        const gd = Math.hypot(gx, gz);
        if (gd > 1.2) {
          it.wx = gx / gd;
          it.wz = gz / gd;
          it.sp = this.returning ? 0.8 : 0.42;
        } else {
          this.wanderPt = null;
          this.returning = false;
        }
      } else it.faceYaw = this.idleBase + Math.sin(this.time * 0.4) * 1.0;
      return;
    }
    // penyerang: maju ke tujuan (pemburu langsung ke pemain)
    const pl = ctx.player;
    const g = this.hunter ? { x: pl.x, z: pl.z } : ctx.goalFor(this);
    const gx = g.x - px;
    const gz = g.z - pz;
    const gd = Math.hypot(gx, gz);
    if (gd > 3) {
      it.wx = gx / gd;
      it.wz = gz / gd;
    }
  }

  _stAlert(dt, ctx, it) {
    this.alertT -= dt;
    const px = this.pos.x;
    const pz = this.pos.z;
    const tx = this.hasLK ? this.lk.x : px;
    const tz = this.hasLK ? this.lk.z : pz;
    const gx = tx - px;
    const gz = tz - pz;
    const gd = Math.hypot(gx, gz);
    it.face = { x: gx, z: gz };
    if (gd > 3.5) {
      it.wx = gx / gd;
      it.wz = gz / gd;
      it.sp = this.pursue ? 1 : 0.7;
    } else this._setState('search');
    if (this.alertT <= 0) this._setState('search');
  }

  _stSearch(dt, ctx, it) {
    this.searchT -= dt;
    this.searchPointT -= dt;
    const px = this.pos.x;
    const pz = this.pos.z;
    if (this.searchPointT <= 0) {
      this.searchPointT = rand(2.5, 4);
      const a = rand(0, TAU);
      const r = rand(4, 11);
      this.searchPt = { x: this.lk.x + Math.cos(a) * r, z: this.lk.z + Math.sin(a) * r };
    }
    if (this.searchPt) {
      const gx = this.searchPt.x - px;
      const gz = this.searchPt.z - pz;
      const gd = Math.hypot(gx, gz);
      if (gd > 1.5) {
        it.wx = gx / gd;
        it.wz = gz / gd;
        it.sp = 0.6;
      } else it.faceYaw = this.searchBase + Math.sin(this.time * 1.4) * 1.8;
    }
    if (this.searchT <= 0) this._setState('patrol');
  }

  _stEngage(dt, ctx, it) {
    const T = this.T;
    const pl = ctx.player;
    const dp = this.dp;
    const px = this.pos.x;
    const pz = this.pos.z;
    this.engageT += dt;
    const engageR = ctx.engageRange * T.engageMul;
    const known = this.hasLK ? this.lk : pl;
    it.face = this.lastSeenT < 2 ? { x: pl.x - px, z: pl.z - pz } : { x: known.x - px, z: known.z - pz };

    const lostLimit = T.suppressive || T.sniper ? 3.5 : 1.6;
    if (this.lastSeenT > lostLimit) {
      this._beginPursue();
      return;
    }
    if (this._wantsCover(ctx)) return;
    if (this._wantsFlank(dt, ctx)) return;

    const smin = this.stopRange[0];
    const smax = this.stopRange[1];
    const reach = Math.min(smax, engageR * 0.92);
    const tx = pl.x - px;
    const tz = pl.z - pz;
    if (!this.hasLOS) {
      // kehilangan pandangan sesaat: dekati posisi terakhir
      const gx = this.lk.x - px;
      const gz = this.lk.z - pz;
      const gd = Math.hypot(gx, gz);
      if (gd > 2) {
        it.wx = gx / gd;
        it.wz = gz / gd;
      }
    } else if (dp > reach) {
      it.wx += tx / dp;
      it.wz += tz / dp;
    } else {
      if (dp < smin * 0.55 && (T.sniper || T.grenade)) {
        it.wx -= (tx / dp) * 0.9;
        it.wz -= (tz / dp) * 0.9;
      }
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = rand(1, 3);
        this.strafeDir *= -1;
      }
      if (!T.sniper && dp < smax + 10) {
        const k = T.id === 'heavy' ? 0.25 : 0.6;
        it.wx += (-tz / dp) * this.strafeDir * k;
        it.wz += (tx / dp) * this.strafeDir * k;
      }
    }
    if (T.sniper && this.hasLOS) this.crouchWant = true;
    const suppressive = T.suppressive && this.hasLK && this.lkConfirmed && this.lastSeenT < 3.5;
    it.fire = dp < engageR && (this.hasLOS || suppressive);
  }

  _wantsCover(ctx) {
    const T = this.T;
    if (!T.coverUse || this.coverCd > 0 || this.dp < 8) {
      if (this.coverCd > 0) this.burstJustEnded = false;
      return false;
    }
    const hurt = this.sinceHit < 1.2 && this.hp < this.maxHp * 0.8;
    const needReload = this.mag <= 0 || this.reloadT > 0;
    let p = 0;
    if (hurt || needReload) p = 0.9;
    else if (this.suppressT > 0) p = 0.7;
    else if (this.burstJustEnded) p = T.coverUse * 0.55;
    this.burstJustEnded = false;
    if (p === 0 || Math.random() > p) return false;
    const c = this._findCover(ctx);
    if (!c) {
      this.coverCd = 1.5;
      return false;
    }
    this._enterCover(c);
    return true;
  }

  _findCover(ctx) {
    const pl = ctx.player;
    const engageR = ctx.engageRange * this.T.engageMul;
    return findCover(
      this.collision,
      { x: this.pos.x, z: this.pos.z },
      { x: pl.x, y: pl.y, z: pl.z },
      {
        maxDist: this.T.sniper ? 14 : 24,
        minThreatDist: 8,
        prefDist: clamp(this.dp, 14, engageR * 0.8),
        isTaken: (x, z) => this.mgr?.coverTaken(x, z, this),
      },
    );
  }

  _enterCover(c) {
    this.cover = { ...c, wpDone: false };
    this.coverPhase = 'run';
    this.coverT = 0;
    this.coverCheckT = 1;
    this.coverFail = 0;
    this.peekFail = 0;
    this.cycles = 0;
    this._setState('cover');
  }

  _exposedAt(x, z, ctx) {
    const pl = ctx.player;
    return this._ray(pl.x, pl.y + 1.55, pl.z, x, 0.7, z);
  }

  _stCover(dt, ctx, it) {
    const c = this.cover;
    if (!c) {
      this._setState('engage');
      return;
    }
    const pl = ctx.player;
    const px = this.pos.x;
    const pz = this.pos.z;
    const engageR = ctx.engageRange * this.T.engageMul;
    const toP = { x: pl.x - px, z: pl.z - pz };
    this.coverT += dt;
    it.noAvoid = this.coverPhase === 'run' || this.coverPhase === 'back';
    if (this.dp < 7 && this.coverPhase !== 'run') {
      this._setState('engage');
      return;
    }
    switch (this.coverPhase) {
      case 'run': {
        const useWp = c.wp && !c.wpDone;
        const tx = useWp ? c.wp.x : c.x;
        const tz = useWp ? c.wp.z : c.z;
        const gx = tx - px;
        const gz = tz - pz;
        const gd = Math.hypot(gx, gz) || 1e-6;
        if (useWp && gd < 0.8) c.wpDone = true;
        else if (!useWp && gd < 0.55) {
          this.coverPhase = 'hide';
          this.hideT = rand(1.1, 2.4);
          this.coverCheckT = 0.5;
        }
        it.wx = gx / gd;
        it.wz = gz / gd;
        it.sp = 1.25;
        if (this.coverT > 8) this._setState('engage');
        break;
      }
      case 'hide': {
        this.crouchWant = true;
        it.face = toP;
        this.hideT -= dt;
        if (this.mag < this.T.mag * 0.55 && this.reloadT <= 0) this._startReload();
        this.coverCheckT -= dt;
        if (this.coverCheckT <= 0) {
          this.coverCheckT = 0.9;
          if (this._exposedAt(c.x, c.z, ctx)) {
            this.coverFail++;
            const next = this.coverFail < 2 ? this._findCover(ctx) : null;
            if (next) this._enterCover(next);
            else this._setState('engage');
            return;
          }
        }
        if (this.lastSeenT > 12) {
          this._beginPursue();
          return;
        }
        if (this.hideT <= 0 && this.reloadT <= 0) this._beginPeek(ctx);
        break;
      }
      case 'peek': {
        it.face = toP;
        this.peekT -= dt;
        let ready = true;
        if (this.peekPos) {
          const gx = this.peekPos.x - px;
          const gz = this.peekPos.z - pz;
          const gd = Math.hypot(gx, gz);
          if (gd > 0.25) {
            it.wx = gx / gd;
            it.wz = gz / gd;
            it.sp = 0.9;
            ready = gd < 0.6;
          }
        }
        it.fire = ready && this.hasLOS && this.dp < engageR;
        if (this.burstJustEnded) {
          this.burstJustEnded = false;
          this.peekBursts++;
        }
        const hitNow = this.sinceHit < 0.3 && Math.random() < 0.5;
        if ((this.peekBursts >= 1 && this.burstLeft <= 0) || this.peekT <= 0 || this.reloadT > 0 || hitNow) this.coverPhase = 'back';
        break;
      }
      case 'back': {
        this.crouchWant = c.low;
        const gx = c.x - px;
        const gz = c.z - pz;
        const gd = Math.hypot(gx, gz);
        if (gd > 0.4) {
          it.wx = gx / gd;
          it.wz = gz / gd;
          it.sp = 1.1;
        } else {
          this.coverPhase = 'hide';
          this.hideT = rand(1.1, 2.4);
          this.cycles++;
          this.coverCheckT = 0.5;
          if (this.cycles >= 3 && Math.random() < 0.6) this._setState('engage');
        }
        break;
      }
      default:
    }
  }

  _beginPeek(ctx) {
    const c = this.cover;
    const pl = ctx.player;
    this.peekPos = null;
    this.peekBursts = 0;
    this.burstJustEnded = false;
    if (!c.low) {
      const sides = Math.random() < 0.5 ? [1, -1] : [-1, 1];
      for (const s of sides) {
        const qx = c.x + c.tx * s * 1.2;
        const qz = c.z + c.tz * s * 1.2;
        if (pointBlocked(this.collision, qx, qz, 0.3)) continue;
        if (this._ray(qx, 1.4, qz, pl.x, pl.y + 1.1, pl.z)) {
          this.peekPos = { x: qx, z: qz };
          break;
        }
      }
      if (!this.peekPos) {
        this.peekFail++;
        this.hideT = rand(1.0, 1.8);
        if (this.peekFail >= 2) {
          this.flankCd = 0;
          this.engageT = Math.max(this.engageT, 3.1);
          this._setState('engage');
        }
        return;
      }
    }
    this.peekT = rand(1.4, 2.3);
    this.coverPhase = 'peek';
  }

  _wantsFlank(dt, ctx) {
    const T = this.T;
    if (!T.flanker || this.flankCd > 0 || this.engageT < 3 || this.dp < 16 || !this.mgr) return false;
    if (Math.random() > dt * 0.3) return false;
    if (this.mgr.countEngaged(this) < 1 || this.mgr.countState('flank') >= 2) return false;
    const target = this._pickFlank(ctx);
    if (!target) {
      this.flankCd = 6;
      return false;
    }
    this._setState('flank');
    this.flankTarget = target;
    return true;
  }

  _pickFlank(ctx) {
    const pl = ctx.player;
    const base = Math.atan2(this.pos.z - pl.z, this.pos.x - pl.x);
    const B = CONFIG.WORLD.halfBound - 3;
    for (let i = 0; i < 6; i++) {
      const side = (i % 2 ? -1 : 1) * this.flankSide;
      const a = base + side * rand(1.0, 1.5);
      const r = clamp(this.dp * 0.8, 13, 26);
      const x = clamp(pl.x + Math.cos(a) * r, -B, B);
      const z = clamp(pl.z + Math.sin(a) * r, -B, B);
      if (!pointBlocked(this.collision, x, z, 0.8)) return { x, z };
    }
    return null;
  }

  _stFlank(dt, ctx, it) {
    this.flankT += dt;
    this.engageT += dt;
    const engageR = ctx.engageRange * this.T.engageMul;
    const px = this.pos.x;
    const pz = this.pos.z;
    const tgt = this.flankTarget;
    if (!tgt) {
      this._setState('engage');
      return;
    }
    const gx = tgt.x - px;
    const gz = tgt.z - pz;
    const gd = Math.hypot(gx, gz);
    if (gd < 3 || this.flankT > 10 || (this.hasLOS && this.flankT > 1.5 && this.dp < engageR)) {
      this._setState('engage');
      return;
    }
    it.wx = gx / gd;
    it.wz = gz / gd;
    it.sp = 1.15;
    this.suppressT = 0;
    if (this.lastSeenT > 8 && !this.hasLOS) this._beginPursue();
  }

  // ---------------------------------------------------------------- gerak

  _steer(dt, wx, wz) {
    this.steerT -= dt;
    if (this.steerT <= 0) {
      this.steerT = 0.18;
      const len = Math.hypot(wx, wz) || 1;
      const dx = wx / len;
      const dz = wz / len;
      const oy = this.pos.y + 0.9;
      const look = 2.4;
      const free = (a) => {
        const c = Math.cos(a);
        const s = Math.sin(a);
        return this.collision.raycast(this.pos.x, oy, this.pos.z, dx * c - dz * s, 0, dx * s + dz * c, look) >= look;
      };
      if (free(0)) this.steerA = 0;
      else {
        const f = this.steerSide;
        const opts = [0.8 * f, -0.8 * f, 1.5 * f, -1.5 * f];
        const found = opts.find(free);
        this.steerA = found ?? 2.2 * f;
        this.steerSide = Math.sign(this.steerA) || f;
      }
    }
    if (this.steerA === 0) return [wx, wz];
    const c = Math.cos(this.steerA);
    const s = Math.sin(this.steerA);
    return [wx * c - wz * s, wx * s + wz * c];
  }

  _locomote(dt, ctx, it) {
    const px = this.pos.x;
    const pz = this.pos.z;
    let wx = it.wx;
    let wz = it.wz;
    let mul = it.sp;
    if (this.shock > 0) mul *= 0.2;
    if (this.suppressT > 0 && this.state === 'engage') mul *= 0.85;
    if (this.crouchK > 0.5) mul *= 0.6;

    let faceX = this.vel.x;
    let faceZ = this.vel.z;
    if (it.face) {
      faceX = it.face.x;
      faceZ = it.face.z;
    }

    if ((wx || wz) && !it.noAvoid) [wx, wz] = this._steer(dt, wx, wz);

    // anti-macet: bila hampir tidak bergerak, geser ke samping sebentar
    this.stuckT += dt;
    if (this.stuckT > 1) {
      const moved = Math.hypot(px - this.stuckRef.x, pz - this.stuckRef.z);
      if ((wx || wz) && moved < 0.6 && mul > 0.3) {
        this.sideT = 1.2;
        this.sideDir = Math.random() < 0.5 ? -1 : 1;
      }
      this.stuckRef = { x: px, z: pz };
      this.stuckT = 0;
    }
    if (this.sideT > 0) {
      this.sideT -= dt;
      const fx = wx;
      const fz = wz;
      wx = fx * 0.3 + -fz * this.sideDir;
      wz = fz * 0.3 + fx * this.sideDir;
    }

    const len = Math.hypot(wx, wz);
    if (len > 1) {
      wx /= len;
      wz /= len;
    }
    const k = Math.min(1, 8 * dt);
    this.vel.x += (wx * this.speed * mul - this.vel.x) * k;
    this.vel.z += (wz * this.speed * mul - this.vel.z) * k;
    const prevY = this.pos.y;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const B = CONFIG.WORLD.halfBound;
    this.pos.x = Math.max(-B, Math.min(B, this.pos.x));
    this.pos.z = Math.max(-B, Math.min(B, this.pos.z));
    const { support } = this.collision.resolve(this.pos, E.radius, E.height, CONFIG.PLAYER.stepHeight, prevY);
    this.pos.y = support;

    let target = null;
    if (it.faceYaw != null) target = it.faceYaw;
    else if (Math.hypot(faceX, faceZ) > 0.05) target = yawTo(faceX, faceZ);
    if (target != null) {
      const calm = this.state === 'patrol' || this.state === 'search';
      const d = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw));
      this.yaw += d * Math.min(1, (calm ? 4 : 10) * dt);
    }
  }

  // ---------------------------------------------------------------- tembakan

  muzzlePos() {
    const s = this.T.scale;
    const c = this.crouchK;
    const lx = 0.14 * s;
    const lz = -MUZZLE[this.T.weapon] * s;
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    this.mz.x = this.pos.x + lx * cy + lz * sy;
    this.mz.z = this.pos.z - lx * sy + lz * cy;
    this.mz.y = this.pos.y + (PELVIS_Y - 0.28 * c + 0.62) * s;
    return this.mz;
  }

  _aimPoint(ctx) {
    const pl = ctx.player;
    const rh = ctx.playerHeight ?? 1.75;
    if (this.hasLOS) {
      const head = !this.losChest && this.losHead;
      return { x: pl.x, y: pl.y + rh * (head ? 0.92 : 0.62), z: pl.z };
    }
    return { x: this.lk.x, y: this.lk.y + 1.0, z: this.lk.z };
  }

  _startReload() {
    if (this.reloadT <= 0) this.reloadT = this.T.reload;
    this.burstLeft = 0;
  }

  _updateFire(dt, ctx, it) {
    const T = this.T;
    if (!it.fire) {
      this.bloom = 0;
      if (this.burstLeft > 0) {
        this.burstLeft = 0;
        this.burstJustEnded = true;
      }
    }
    if (this.mag <= 0 && this.reloadT <= 0) this._startReload();
    if (T.sniper) {
      this._updateSniper(dt, ctx, it);
      return;
    }
    if (!it.fire || this.reloadT > 0 || this.throwWind > 0 || this.shock > 0) return;
    if (this.engageT < this.reactDelay) return;
    if (this.burstLeft <= 0) {
      if (this.burstGapT > 0) return;
      this.burstLeft = randInt(T.burst);
      this.bloom = 0;
    }
    if (this.shotT > 0) return;
    this.shotT = T.shotGap;
    this.burstLeft--;
    this.mag--;
    this.bloom += T.bloom;
    this._shoot(ctx, this._aimPoint(ctx));
    if (this.burstLeft <= 0) {
      this.burstGapT = randIn(T.burstGap);
      this.burstJustEnded = true;
      this.bloom = 0;
    }
    if (this.mag <= 0) {
      this.burstLeft = 0;
      this.burstJustEnded = true;
    }
  }

  _updateSniper(dt, ctx, it) {
    const T = this.T;
    this.laserOn = false;
    this.laserLock = false;
    if (!it.fire || this.reloadT > 0 || !this.hasLOS || this.shock > 0) {
      this.snPhase = 'idle';
      return;
    }
    const aim = this._aimPoint(ctx);
    switch (this.snPhase) {
      case 'track':
        this.laserOn = true;
        this.laserTo = aim;
        this.snT -= dt;
        if (this.snT <= 0) {
          this.snPhase = 'lock';
          this.snT = T.sniper.lock;
          this.lockPt = { ...aim };
        }
        break;
      case 'lock':
        this.laserOn = true;
        this.laserLock = true;
        this.laserTo = this.lockPt;
        this.snT -= dt;
        if (this.snT <= 0) {
          this.mag--;
          this._shoot(ctx, this.lockPt, true);
          this.snPhase = 'idle';
          this.burstGapT = randIn(T.burstGap);
          this.burstJustEnded = true;
        }
        break;
      default:
        if (this.burstGapT <= 0 && this.engageT > this.reactDelay) {
          this.snPhase = 'track';
          this.snT = randIn(T.sniper.track);
        }
    }
  }

  /** Satu peluru hitscan nyata: sebaran, raycast dinding/tanah, uji hitbox pemain (badan AABB, kepala bola). */
  _shoot(ctx, target, precise = false) {
    this.sinceFire = 0;
    const T = this.T;
    const pl = ctx.player;
    const rh = ctx.playerHeight ?? 1.75;
    const pr = ctx.playerRadius ?? 0.38;
    const m = this.muzzlePos();
    const ox = m.x;
    const oy = m.y;
    const oz = m.z;
    let dx = target.x - ox;
    let dy = target.y - oy;
    let dz = target.z - oz;
    const dist = Math.hypot(dx, dy, dz) || 1e-6;
    dx /= dist;
    dy /= dist;
    dz /= dist;

    // sebaran: membesar dengan jarak, gerak, bloom; mengecil seiring waktu membidik
    const aimQ = clamp(0.45 + 0.55 * Math.min(1, this.engageT / T.aimTime), 0.45, 1);
    let sp = T.spread * (1 + dist / (precise ? 200 : 45)) * (1 + this.bloom) / (precise ? 1 : aimQ);
    if (!precise) {
      if (ctx.playerSpeed > 3.5) sp *= 1.35;
      if (Math.hypot(this.vel.x, this.vel.z) > 1.5) sp *= 1.4;
      if (this.suppressT > 0) sp *= 1.4;
      if (this.crouchK > 0.5) sp *= 0.8;
      if (!this.hasLOS) sp *= 1.8; // tembakan menekan: asal-asalan
    }
    // basis tegak lurus arah tembak
    let rx = dz;
    let rz = -dx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl;
    rz /= rl;
    const ux = dy * rz; // up = dir x right  (right.y = 0)
    const uy = dz * rx - dx * rz;
    const uz = -dy * rx;
    const a = Math.random() * TAU;
    const r = sp * Math.sqrt(Math.random());
    const ca = Math.cos(a) * r;
    const sa = Math.sin(a) * r;
    let ndx = dx + rx * ca + ux * sa;
    let ndy = dy + uy * sa;
    let ndz = dz + rz * ca + uz * sa;
    const nl = Math.hypot(ndx, ndy, ndz) || 1;
    ndx /= nl;
    ndy /= nl;
    ndz /= nl;

    const range = T.range;
    let tWall = this.collision.raycast(ox, oy, oz, ndx, ndy, ndz, range);
    if (ndy < -1e-4) {
      const tg = -oy / ndy;
      if (tg > 0 && tg < tWall) tWall = tg;
    }
    let tEnd = Math.min(tWall, range);
    let hit = false;
    let head = false;
    const box = { minX: pl.x - pr, maxX: pl.x + pr, minY: pl.y, maxY: pl.y + rh, minZ: pl.z - pr, maxZ: pl.z + pr };
    const tHead = raySphere(ox, oy, oz, ndx, ndy, ndz, pl.x, pl.y + rh * 0.93, pl.z, 0.17, tEnd);
    const tBody = rayAABB(ox, oy, oz, ndx, ndy, ndz, box, tEnd);
    if (tHead <= tEnd) {
      hit = true;
      head = true;
      tEnd = tHead;
    } else if (tBody <= tEnd) {
      hit = true;
      tEnd = tBody;
    }
    const to = { x: ox + ndx * tEnd, y: oy + ndy * tEnd, z: oz + ndz * tEnd };
    const from = { x: ox, y: oy, z: oz };
    const wallHit = !hit && tEnd < range - 1e-3;
    this.flashT = 0.06;
    this.kick = 1;

    let dmg = Math.min(T.dmgCap, T.dmg + T.dmgPerWave * (this.wave - 1));
    dmg *= 1 - 0.4 * clamp((tEnd - 0.35 * range) / (0.65 * range), 0, 1);
    if (head) dmg *= T.headMul;
    ctx.onShot?.(from, to, hit, dist, { type: T.id, head, wallHit, dmg });
    if (hit) ctx.damagePlayer?.(dmg, from, T.id);
    else {
      // peluru lewat dekat kepala pemain -> desing + tekanan
      const hx = pl.x - ox;
      const hy = pl.y + rh * 0.93 - oy;
      const hz = pl.z - oz;
      const s = hx * ndx + hy * ndy + hz * ndz;
      if (s > 0 && s < tEnd) {
        const cx = hx - ndx * s;
        const cy = hy - ndy * s;
        const cz = hz - ndz * s;
        const md = Math.hypot(cx, cy, cz);
        if (md < 2.4) ctx.onNearMiss?.(md, from, T.id);
      }
    }
  }

  // ---------------------------------------------------------------- granat

  _updateGrenade(dt, ctx) {
    const G = this.T.grenade;
    if (!G) return;
    if (this.throwWind > 0) {
      this.throwWind -= dt;
      if (this.throwWind <= 0) this._throw();
      return;
    }
    if (this.throwCd > 0 || !this.hasLK || !this.lkConfirmed || this.reloadT > 0) return;
    if (this.state !== 'engage' && !(this.state === 'cover' && this.coverPhase === 'hide')) return;
    if (this.lastSeenT > 6) return;
    const d = Math.hypot(this.lk.x - this.pos.x, this.lk.z - this.pos.z);
    if (d < G.min || d > G.max) return;
    const still = ctx.playerSpeed < 1.2;
    const flush = !this.hasLOS;
    if ((flush || (still && this.engageT > 2.5)) && Math.random() < dt * 1.2) {
      this.throwWind = G.windup;
      this.throwCd = randIn(G.cd);
    }
  }

  _throw() {
    const G = this.T.grenade;
    const sc = 2.0;
    const to = { x: this.lk.x + rand(-sc, sc), y: 0.1, z: this.lk.z + rand(-sc, sc) };
    const from = { x: this.pos.x, y: this.pos.y + 1.6, z: this.pos.z };
    this.mgr?.grenades?.throw(from, to, { radius: G.radius, dmg: G.dmg });
  }

  // ---------------------------------------------------------------- animasi

  _pose(dt) {
    // posisi sendi dari keadaan saat ini
    const spd = Math.hypot(this.vel.x, this.vel.z);
    const walk = clamp(spd / 3.5, 0, 1);
    if (spd > 0.3) this.animPhase += dt * (4 + spd * 1.6);
    const ph = this.animPhase;
    const cK = this.crouchK;
    const py = PELVIS_Y - 0.28 * cK + Math.abs(Math.sin(ph)) * 0.035 * walk * (1 - cK);
    this.pelvis.position.y = py;
    const ls = (PELVIS_Y - 0.28 * cK) / PELVIS_Y;
    this.legL.scale.y = ls;
    this.legR.scale.y = ls;
    const swing = Math.sin(ph) * 0.8 * walk * (1 - cK * 0.6);
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.legL.rotation.z = 0;
    this.legR.rotation.z = 0;

    const a = this.aimK;
    const aS = Math.sin(ph) * 0.5 * walk;
    this.armR.rotation.x = a * 1.45 + (1 - a) * (-aS + 0.2);
    this.armL.rotation.x = a * 1.5 + (1 - a) * (aS + 0.2);
    this.armR.rotation.z = -a * 0.12;
    this.armL.rotation.z = a * 0.4;
    if (this.throwWind > 0) {
      const G = this.T.grenade;
      const u = 1 - this.throwWind / (G?.windup ?? 0.6);
      this.armR.rotation.x = -2.4 + u * 3.6;
      this.armR.rotation.z = 0;
    }
    this.gunMount.position.z = -0.12 + this.kick * 0.08;
    this.gunMount.rotation.x = this.reloadT > 0 ? -0.5 + Math.sin(this.time * 12) * 0.12 : 0;
    this.torso.rotation.x = -a * 0.05 + this.flinch * 0.35 + this.kick * 0.03 + cK * -0.12;
    this.torso.rotation.y = 0;
    this.torso.rotation.z = Math.sin(ph) * 0.03 * walk;
    this.armL2.rotation.set(this.armL.rotation.x * 0.65, 0, -0.55 - aS * 0.3);
    this.armR2.rotation.set(this.armR.rotation.x * 0.65, 0, 0.55 + aS * 0.3);
    this.flash.visible = this.flashT > 0;
  }

  _animate(dt, it) {
    const cT = this.crouchWant ? 1 : 0;
    this.crouchK += (cT - this.crouchK) * Math.min(1, 9 * dt);
    const aiming = it.fire || this.laserOn || (this.hasLOS && (this.state === 'engage' || this.state === 'cover') && this.coverPhase !== 'hide') || this.sees;
    const aimT = this.reloadT > 0 ? 0.25 : aiming && this.state !== 'patrol' ? 1 : this.state === 'alert' || this.state === 'search' ? 0.55 : 0;
    this.aimK += (aimT - this.aimK) * Math.min(1, 10 * dt);
    this._pose(dt);
    this.group.rotation.set(0, this.yaw, 0);
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    if (this.flash_ > 0) {
      this.flash_ -= dt;
      this._setEmissive(this.flash_ > 0 ? 0.9 : 0);
    }
  }

  _updateDead(dt) {
    this.deathT += dt;
    const u = Math.min(1, this.deathT / 0.5);
    const e = 1 - (1 - u) * (1 - u) * (1 - u);
    this.group.rotation.set(this.fallSign * e * (Math.PI / 2), this.yaw, 0);
    this.armL.rotation.z = e * 1.1;
    this.armR.rotation.z = -e * 1.1;
    this.armL.rotation.x = e * 0.4;
    this.armR.rotation.x = e * -0.3;
    this.armL2.rotation.set(e * 0.3, 0, -0.55 - e * 0.8);
    this.armR2.rotation.set(e * -0.2, 0, 0.55 + e * 0.8);
    this.legL.rotation.z = e * 0.25;
    this.legR.rotation.z = -e * 0.25;
    this.torso.rotation.x = 0;
    this.pelvis.position.y = PELVIS_Y;
    this.legL.scale.y = 1;
    this.legR.scale.y = 1;
    this.flash.visible = false;
    // meluncur sedikit akibat hantaman lalu berhenti
    const slide = 2.6 * (1 - u) * (1 - u);
    if (slide > 0.01) {
      this.pos.x += this.knock.x * slide * dt;
      this.pos.z += this.knock.z * slide * dt;
      const { support } = this.collision.resolve(this.pos, E.radius, E.height, CONFIG.PLAYER.stepHeight, this.pos.y);
      this.pos.y = support;
    }
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    if (this.flash_ > 0) {
      this.flash_ -= dt;
      this._setEmissive(this.flash_ > 0 ? 0.9 : 0);
    }
    if (this.deathT > 3.5) {
      this.active = false;
      this.group.visible = false;
    }
  }

  serialize() {
    return {
      x: this.pos.x,
      z: this.pos.z,
      hp: this.hp,
      maxHp: this.maxHp,
      speed: this.speed,
      wave: this.wave,
      hunter: this.hunter,
      type: this.type,
      garrison: !!this.garrison,
      baseId: this.baseId,
      post: this.post,
      state: this.state,
    };
  }

  dispose() {
    this.bodyMat.dispose();
    this.headMat.dispose();
  }
}

function G_CD(T) {
  return T.grenade ? rand(3, 6) : 999;
}
