import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { rayAABB, raySphere } from '../player/Collision.js';

const E = CONFIG.ENEMY;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const yawTo = (dx, dz) => Math.atan2(-dx, -dz); // arah depan = (-sin yaw, -cos yaw)
const angDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const TAU = Math.PI * 2;
const PELVIS_Y = 0.7;

/** Angka perilaku sekutu. */
export const ALLY = {
  hp: 100,
  speed: 4.4,
  sprint: 7.6,
  range: 70, // jarak maksimal mencari target
  engage: 60,
  dmg: 12,
  headMul: 2,
  spread: 0.03,
  burst: [3, 5],
  shotGap: 0.1,
  burstGap: [0.45, 1.0],
  mag: 30,
  reload: 2.2,
  regenDelay: 8,
  regenRate: 3,
  respawnSec: 20,
  maxSquad: 10, // pasukan serbu yang ikut pemain
  maxGuards: 32, // garnisun benteng
  guardRespawnSec: 14,
  maxPool: 44,
};

/** Statistik per jenis senjata sekutu. */
export const KINDS = {
  rifle: { range: ALLY.range, engage: ALLY.engage, dmg: ALLY.dmg, headMul: ALLY.headMul, spread: ALLY.spread, burst: ALLY.burst, shotGap: ALLY.shotGap, burstGap: ALLY.burstGap, mag: ALLY.mag, reload: ALLY.reload },
  sniper: { range: 150, engage: 130, dmg: 55, headMul: 2.5, spread: 0.004, burst: [1, 1], shotGap: 0.1, burstGap: [1.5, 2.4], mag: 5, reload: 3 },
};

/** Posisi slot formasi di sekitar titik acuan; `i` dari `n`. */
export function formationSlot(cx, cz, yaw, i, n) {
  // arah depan = (-sin yaw, -cos yaw), jadi "di belakang" = (sin, cos); melebar ke samping menurut indeks
  const a = yaw + (i - (n - 1) / 2) * 0.85;
  const d = 5.5 + (i % 2) * 2.5;
  return { x: cx + Math.sin(a) * d, z: cz + Math.cos(a) * d };
}

class Ally {
  constructor(shared, collision) {
    this.sh = shared;
    this.collision = collision;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.active = false;
    this.hp = 0;
    this.maxHp = ALLY.hp;
    this.yaw = 0;
    this.deathT = 0;

    const g = shared.geos;
    const mk = (geo, mat, parent, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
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
    this.group.rotation.order = 'YXZ';
    this.pelvis = pivot(this.group, 0, PELVIS_Y, 0);
    this.legL = pivot(this.pelvis, -0.13, 0, 0);
    this.legR = pivot(this.pelvis, 0.13, 0, 0);
    mk(g.leg, shared.legMat, this.legL);
    mk(g.leg, shared.legMat, this.legR);
    this.torso = pivot(this.pelvis, 0, 0, 0);
    mk(g.torso, shared.bodyMat, this.torso);
    mk(g.head, shared.skinMat, this.torso, 0, 0.94, 0);
    mk(g.helmet, shared.helmetMat, this.torso, 0, 1.08, 0);
    mk(g.plate, shared.plateMat, this.torso, 0, 0.4, -0.2);
    this.armL = pivot(this.torso, -0.36, 0.64, 0);
    this.armR = pivot(this.torso, 0.36, 0.64, 0);
    mk(g.arm, shared.bodyMat, this.armL);
    mk(g.arm, shared.bodyMat, this.armR);
    this.gunMount = pivot(this.torso, 0.14, 0.62, -0.12);
    this.gunRifle = mk(g.rifle, shared.gunMat, this.gunMount);
    this.gunSniper = mk(g.sniper, shared.gunMat, this.gunMount);
    this.gunSniper.visible = false;
    this.flash = mk(g.flash, shared.flashMat, this.gunMount, 0, 0, -0.7);
    this.flash.visible = false;
    this.marker = mk(g.marker, shared.markFollow, this.group, 0, 2.3, 0);
    this.marker.renderOrder = 999;
    this.group.visible = false;
  }

  get alive() {
    return this.active && this.hp > 0;
  }

  spawn(x, z, hp = ALLY.hp, yaw = 0, opts = {}) {
    this.role = opts.role ?? 'squad'; // squad | guard
    this.kind = opts.kind ?? 'rifle'; // rifle | sniper
    this.S = KINDS[this.kind] ?? KINDS.rifle;
    this.post = opts.post ?? -1;
    this.postYaw = opts.postYaw ?? yaw;
    this.fixedY = opts.y && opts.y > 0 ? opts.y : null;
    this.gunRifle.visible = this.kind !== 'sniper';
    this.gunSniper.visible = this.kind === 'sniper';
    this.pos.set(x, this.fixedY ?? 0, z);
    this.vel.set(0, 0, 0);
    this.hp = hp;
    this.active = true;
    this.deathT = 0;
    this.yaw = yaw;
    this.mag = this.S.mag;
    this.reloadT = 0;
    this.burstLeft = 0;
    this.gapT = rand(0, 0.4);
    this.pauseT = rand(0, 0.5);
    this.target = null;
    this.scanT = rand(0, 0.3);
    this.hasLOS = false;
    this.sinceHit = 99;
    this.flashT = 0;
    this.kick = 0;
    this.phase = Math.random() * 6;
    this.steerA = 0;
    this.steerT = 0;
    this.steerSide = Math.random() < 0.5 ? -1 : 1;
    this.stuckT = 0;
    this.stuckRef = { x, z };
    this.group.visible = true;
    this.group.rotation.set(0, yaw, 0);
    this.marker.visible = true;
  }

  takeDamage(n) {
    if (!this.alive) return false;
    this.hp -= n;
    this.sinceHit = 0;
    if (this.hp <= 0) {
      this.hp = 0;
      this.deathT = 0;
      this.marker.visible = false;
      this.flash.visible = false;
      return true;
    }
    return false;
  }

  /** Sinar vs tubuh/kepala sekutu. Mengembalikan {t, head} atau null. */
  rayHit(ox, oy, oz, dx, dy, dz, maxT) {
    if (!this.alive) return null;
    const p = this.pos;
    const body = { minX: p.x - 0.32, maxX: p.x + 0.32, minY: p.y, maxY: p.y + 1.5, minZ: p.z - 0.32, maxZ: p.z + 0.32 };
    const tb = rayAABB(ox, oy, oz, dx, dy, dz, body, maxT);
    const th = raySphere(ox, oy, oz, dx, dy, dz, p.x, p.y + 1.68, p.z, 0.24, maxT);
    if (th === Infinity && tb === Infinity) return null;
    return th <= tb ? { t: th, head: true } : { t: tb, head: false };
  }

  muzzle() {
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    const lx = 0.14;
    const lz = -0.8;
    return { x: this.pos.x + lx * cy + lz * sy, y: this.pos.y + 1.3, z: this.pos.z - lx * sy + lz * cy };
  }

  _steer(dt, wx, wz) {
    this.steerT -= dt;
    if (this.steerT <= 0) {
      this.steerT = 0.2;
      const len = Math.hypot(wx, wz) || 1;
      const dx = wx / len;
      const dz = wz / len;
      const oy = this.pos.y + 0.9;
      const look = 2.2;
      const free = (a) => {
        const c = Math.cos(a);
        const s = Math.sin(a);
        return this.collision.raycast(this.pos.x, oy, this.pos.z, dx * c - dz * s, 0, dx * s + dz * c, look) >= look;
      };
      if (free(0)) this.steerA = 0;
      else {
        const f = this.steerSide;
        const found = [0.8 * f, -0.8 * f, 1.5 * f, -1.5 * f].find(free);
        this.steerA = found ?? 2.2 * f;
        this.steerSide = Math.sign(this.steerA) || f;
      }
    }
    if (this.steerA === 0) return [wx, wz];
    const c = Math.cos(this.steerA);
    const s = Math.sin(this.steerA);
    return [wx * c - wz * s, wx * s + wz * c];
  }

  /** Bergerak menuju (tx,tz) dengan kecepatan `sp` (m/s); 0 = diam. */
  move(dt, tx, tz, sp) {
    let wx = 0;
    let wz = 0;
    if (sp > 0) {
      wx = tx - this.pos.x;
      wz = tz - this.pos.z;
      const l = Math.hypot(wx, wz) || 1;
      wx /= l;
      wz /= l;
      [wx, wz] = this._steer(dt, wx, wz);
      // anti-macet
      this.stuckT += dt;
      if (this.stuckT > 1) {
        if (Math.hypot(this.pos.x - this.stuckRef.x, this.pos.z - this.stuckRef.z) < 0.5) this.steerSide *= -1;
        this.stuckRef = { x: this.pos.x, z: this.pos.z };
        this.stuckT = 0;
      }
    }
    const k = Math.min(1, 8 * dt);
    this.vel.x += (wx * sp - this.vel.x) * k;
    this.vel.z += (wz * sp - this.vel.z) * k;
    const prevY = this.pos.y;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const B = CONFIG.WORLD.halfBound;
    this.pos.x = clamp(this.pos.x, -B, B);
    this.pos.z = clamp(this.pos.z, -B, B);
    const { support } = this.collision.resolve(this.pos, E.radius, E.height, CONFIG.PLAYER.stepHeight, prevY);
    this.pos.y = support;
  }

  face(dt, yaw, rate = 10) {
    this.yaw += angDelta(yaw, this.yaw) * Math.min(1, rate * dt);
  }

  pose(dt, aiming) {
    const spd = Math.hypot(this.vel.x, this.vel.z);
    const walk = clamp(spd / 3.5, 0, 1);
    if (spd > 0.3) this.phase += dt * (4 + spd * 1.6);
    const ph = this.phase;
    this.pelvis.position.y = PELVIS_Y + Math.abs(Math.sin(ph)) * 0.035 * walk;
    const sw = Math.sin(ph) * 0.8 * walk;
    this.legL.rotation.x = sw;
    this.legR.rotation.x = -sw;
    const a = aiming ? 1 : 0.2;
    this.armR.rotation.x = a * 1.45 + (1 - a) * (-Math.sin(ph) * 0.5 * walk + 0.2);
    this.armL.rotation.x = a * 1.5 + (1 - a) * (Math.sin(ph) * 0.5 * walk + 0.2);
    this.armL.rotation.z = a * 0.4;
    this.gunMount.position.z = -0.12 + this.kick * 0.08;
    this.gunMount.rotation.x = this.reloadT > 0 ? -0.5 + Math.sin(performance.now() * 0.012) * 0.12 : 0;
    this.torso.rotation.z = Math.sin(ph) * 0.03 * walk;
    this.flash.visible = this.flashT > 0;
    this.marker.rotation.y += dt * 2;
    this.group.rotation.set(0, this.yaw, 0);
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
  }

  poseDead(dt) {
    this.deathT += dt;
    const u = Math.min(1, this.deathT / 0.5);
    this.group.rotation.set(-u * (Math.PI / 2) * 0.96, this.yaw, 0);
    this.group.position.set(this.pos.x, this.pos.y + u * 0.12, this.pos.z);
    if (this.deathT > 6) {
      this.active = false;
      this.group.visible = false;
    }
  }

  serialize() {
    return { x: this.pos.x, z: this.pos.z, hp: this.hp, yaw: this.yaw, role: this.role, kind: this.kind, post: this.post, postYaw: this.postYaw, y: this.fixedY ?? 0 };
  }
}

/** Pasukan sekutu: ikuti pemain / tahan posisi, tembak musuh, ditembak musuh, datang bala bantuan dari base milik pemain. */
export class AllyManager {
  constructor(scene, collision, max = ALLY.maxPool) {
    this.scene = scene;
    this.collision = collision;
    this.mode = 'follow'; // follow | hold
    this.hold = { x: 0, z: 0, yaw: 0 };
    this.desired = 0;
    this.respawnT = 0;
    this.guardT = 0;
    this.posts = [];
    this.onAllyDown = null;
    this.onKillByAlly = null;
    const geos = {
      leg: new THREE.BoxGeometry(0.2, 0.7, 0.26).translate(0, -0.35, 0),
      torso: new THREE.BoxGeometry(0.56, 0.76, 0.32).translate(0, 0.38, 0),
      head: new THREE.SphereGeometry(0.19, 8, 6),
      helmet: new THREE.BoxGeometry(0.4, 0.12, 0.4),
      arm: new THREE.BoxGeometry(0.14, 0.55, 0.14).translate(0, -0.27, 0),
      rifle: new THREE.BoxGeometry(0.07, 0.1, 0.75).translate(0, 0, -0.3),
      sniper: new THREE.BoxGeometry(0.06, 0.09, 1.35).translate(0, 0, -0.5),
      plate: new THREE.BoxGeometry(0.62, 0.5, 0.1),
      flash: new THREE.BoxGeometry(0.16, 0.16, 0.28).translate(0, 0, -0.14),
      marker: new THREE.OctahedronGeometry(0.13),
    };
    this.shared = {
      geos,
      legMat: new THREE.MeshStandardMaterial({ color: 0x1f2e38, roughness: 1 }),
      bodyMat: new THREE.MeshStandardMaterial({ color: 0x2d6a8f, roughness: 0.9 }),
      skinMat: new THREE.MeshStandardMaterial({ color: 0xc9a27e, roughness: 0.9 }),
      helmetMat: new THREE.MeshStandardMaterial({ color: 0x1b3a52, roughness: 0.8 }),
      plateMat: new THREE.MeshStandardMaterial({ color: 0x23343f, roughness: 0.7 }),
      gunMat: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 }),
      flashMat: new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
      markFollow: new THREE.MeshBasicMaterial({ color: 0x33e0ff, depthTest: false }),
      markHold: new THREE.MeshBasicMaterial({ color: 0xffb830, depthTest: false }),
      markGuard: new THREE.MeshBasicMaterial({ color: 0x7dff7d, depthTest: false }),
      markSnipe: new THREE.MeshBasicMaterial({ color: 0xff6bd6, depthTest: false }),
    };
    this.pool = Array.from({ length: max }, () => {
      const a = new Ally(this.shared, collision);
      scene.add(a.group);
      return a;
    });
  }

  get alive() {
    return this.pool.filter((a) => a.alive);
  }
  get aliveCount() {
    let n = 0;
    for (const a of this.pool) if (a.alive) n++;
    return n;
  }

  spawn(x, z, hp, yaw = 0, opts = {}) {
    const a = this.pool.find((q) => !q.active) ?? this.pool.find((q) => !q.alive);
    if (!a) return null;
    a.spawn(x, z, hp, yaw, opts);
    this._mark(a);
    return a;
  }

  _mark(a) {
    const sh = this.shared;
    a.marker.material = a.role === 'guard' ? (a.kind === 'sniper' ? sh.markSnipe : sh.markGuard) : this.mode === 'hold' ? sh.markHold : sh.markFollow;
  }

  get squadCount() {
    let n = 0;
    for (const a of this.pool) if (a.alive && a.role === 'squad') n++;
    return n;
  }
  get guardCount() {
    let n = 0;
    for (const a of this.pool) if (a.alive && a.role === 'guard') n++;
    return n;
  }

  /** Pasang garnisun tetap pada daftar pos (lihat `garrisonPosts` pada definisi peta). */
  spawnGarrison(posts) {
    this.posts = posts;
    posts.forEach((p, i) => this.spawn(p.x, p.z, ALLY.hp, p.yaw, { role: 'guard', kind: p.kind, post: i, y: p.y, postYaw: p.yaw }));
  }

  /** Sekelompok sekutu di sekitar titik (dipakai saat misi dimulai / bala bantuan). */
  spawnSquad(n, cx, cz, yaw = 0) {
    for (let i = 0; i < n; i++) {
      const s = formationSlot(cx, cz, yaw, i, n);
      this.spawn(s.x, s.z, ALLY.hp, yaw);
    }
  }

  setDesired(n) {
    this.desired = clamp(Math.round(n), 0, ALLY.maxSquad);
  }

  /** Ganti perintah: ikuti / tahan posisi. Mengembalikan mode baru. */
  toggleOrder(player) {
    this.mode = this.mode === 'follow' ? 'hold' : 'follow';
    if (this.mode === 'hold') this.hold = { x: player.x, z: player.z, yaw: player.yaw ?? 0 };
    for (const a of this.pool) if (a.role === 'squad') this._mark(a);
    return this.mode;
  }

  /** Ledakan musuh melukai sekutu (terhalang dinding). */
  blast(pos, radius, dmg) {
    for (const a of this.pool) {
      if (!a.alive) continue;
      const dx = a.pos.x - pos.x;
      const dy = a.pos.y + 1 - pos.y;
      const dz = a.pos.z - pos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d >= radius) continue;
      if (d > 1.5) {
        const t = this.collision.raycast(pos.x, pos.y + 0.3, pos.z, dx / d, (dy - 0.3) / d, dz / d, d);
        if (t < d - 0.5) continue;
      }
      if (a.takeDamage(Math.max(6, dmg * (1 - d / radius)))) this.onAllyDown?.(a);
    }
  }

  /**
   * ctx: {player:{x,y,z,yaw}, enemies:[Enemy], spawnPoint:{x,z}|null, onShot(from,to,info), onEnemyShot(from,to,dist,type)}
   */
  update(dt, ctx) {
    const list = this.pool.filter((a) => a.alive);
    const pl = ctx.player;
    const enemies = ctx.enemies ?? [];

    for (const a of this.pool) if (a.active && !a.alive) a.poseDead(dt);

    const squad = list.filter((a) => a.role === 'squad');
    let si = 0;
    for (const a of list) {
      if (a.role === 'guard') this._updateAlly(dt, a, 0, 1, pl, enemies, ctx);
      else this._updateAlly(dt, a, si++, squad.length, pl, enemies, ctx);
    }
    this._separate(squad, pl);
    this._enemyFire(dt, list, pl, ctx);

    // garnisun: isi ulang pos yang kosong selama benteng masih milik pemain dan sekitar pos aman
    if (this.posts.length && ctx.garrisonOK !== false) {
      const taken = new Set(list.filter((a) => a.role === 'guard').map((a) => a.post));
      this.guardT -= dt;
      if (this.guardT <= 0 && taken.size < this.posts.length) {
        const free = this.posts.map((p, i) => [p, i]).filter(([p, i]) => !taken.has(i) && !enemies.some((e) => e.alive && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 25));
        if (free.length) {
          const [p, i] = free[Math.floor(Math.random() * free.length)];
          this.spawn(p.x, p.z, ALLY.hp, p.yaw, { role: 'guard', kind: p.kind, post: i, y: p.y, postYaw: p.yaw });
        }
        this.guardT = ALLY.guardRespawnSec;
      }
    }

    // bala bantuan
    if (squad.length < this.desired && ctx.spawnPoint) {
      this.respawnT -= dt;
      if (this.respawnT <= 0) {
        const sp = ctx.spawnPoint;
        const danger = enemies.some((e) => e.alive && Math.hypot(e.pos.x - sp.x, e.pos.z - sp.z) < 22);
        if (!danger) {
          const a = this.spawn(sp.x + rand(-3, 3), sp.z + rand(-3, 3), ALLY.hp, 0);
          if (a) ctx.onReinforce?.(a);
        }
        this.respawnT = ALLY.respawnSec;
      }
    } else this.respawnT = Math.min(this.respawnT, ALLY.respawnSec);
  }

  _updateAlly(dt, a, idx, n, pl, enemies, ctx) {
    a.sinceHit += dt;
    if (a.hp < a.maxHp && a.sinceHit > ALLY.regenDelay) a.hp = Math.min(a.maxHp, a.hp + ALLY.regenRate * dt);
    if (a.flashT > 0) a.flashT -= dt;
    a.kick = Math.max(0, a.kick - dt * 8);

    // acuan formasi (penjaga: pos tetap)
    const guard = a.role === 'guard';
    const ref = guard ? { x: a.pos.x, z: a.pos.z, yaw: a.postYaw } : this.mode === 'hold' ? this.hold : { x: pl.x, z: pl.z, yaw: pl.yaw ?? 0 };
    const post = guard && this.posts[a.post] ? this.posts[a.post] : null;
    const slot = guard ? (post ? { x: post.x, z: post.z } : { x: a.pos.x, z: a.pos.z }) : formationSlot(ref.x, ref.z, ref.yaw, idx, n);
    const toSlot = Math.hypot(slot.x - a.pos.x, slot.z - a.pos.z);
    const toPlayer = Math.hypot(pl.x - a.pos.x, pl.z - a.pos.z);

    // cari target
    a.scanT -= dt;
    if (a.scanT <= 0) {
      a.scanT = 0.3;
      this._scan(a, enemies);
    }
    if (a.target && !a.target.alive) a.target = null;

    // teleport bila tertinggal jauh (mode ikuti)
    if (!guard && this.mode === 'follow' && toPlayer > 80 && !a.target) {
      a.pos.x = slot.x;
      a.pos.z = slot.z;
      a.vel.set(0, 0, 0);
      return;
    }

    const engaged = !!a.target && a.hasLOS;
    const leash = guard ? (engaged ? 3 : 1.2) : engaged ? 14 : 2.5;
    let sp = 0;
    if (toSlot > leash) sp = toSlot > 4.5 ? ALLY.sprint : ALLY.speed;
    if (a.reloadT > 0 && engaged) sp *= 0.5;
    if (a.fixedY != null) {
      a.vel.set(0, 0, 0);
      a.pos.y = a.fixedY;
      sp = 0;
    } else a.move(dt, slot.x, slot.z, sp);

    // arah pandang
    if (a.target) {
      const t = a.target;
      a.face(dt, yawTo(t.pos.x - a.pos.x, t.pos.z - a.pos.z), 12);
    } else if (sp > 0.5) a.face(dt, yawTo(a.vel.x, a.vel.z), 8);
    else a.face(dt, guard ? a.postYaw : ref.yaw ?? 0, 2);

    // menembak
    let aiming = false;
    if (a.target && a.hasLOS) {
      const t = a.target;
      const want = yawTo(t.pos.x - a.pos.x, t.pos.z - a.pos.z);
      const aimed = Math.abs(angDelta(want, a.yaw)) < 0.18;
      aiming = true;
      if (a.reloadT > 0) {
        a.reloadT -= dt;
        if (a.reloadT <= 0) a.mag = a.S.mag;
      } else if (a.mag <= 0) a.reloadT = a.S.reload;
      else if (aimed) {
        if (a.burstLeft > 0) {
          a.gapT -= dt;
          if (a.gapT <= 0) {
            this._shoot(a, t, enemies, ctx);
            a.burstLeft--;
            a.gapT = a.S.shotGap;
            if (a.burstLeft <= 0) a.pauseT = rand(a.S.burstGap[0], a.S.burstGap[1]);
          }
        } else {
          a.pauseT -= dt;
          if (a.pauseT <= 0) a.burstLeft = Math.floor(rand(a.S.burst[0], a.S.burst[1] + 1));
        }
      }
    } else if (a.mag < a.S.mag * 0.5 && a.reloadT <= 0) a.reloadT = a.S.reload;
    else if (a.reloadT > 0) {
      a.reloadT -= dt;
      if (a.reloadT <= 0) a.mag = a.S.mag;
    }
    a.pose(dt, aiming);
  }

  /** Pilih musuh terdekat yang terlihat. */
  _scan(a, enemies) {
    const ox = a.pos.x;
    const oy = a.pos.y + 1.45;
    const oz = a.pos.z;
    let best = null;
    let bd = a.S.range;
    let los = false;
    for (const e of enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - ox;
      const dz = e.pos.z - oz;
      const d = Math.hypot(dx, dz);
      if (d > bd) continue;
      const ty = e.pos.y + 1.05 * e.T.scale;
      const dy = ty - oy;
      const dist = Math.hypot(d, dy);
      const t = this.collision.raycast(ox, oy, oz, dx / dist, dy / dist, dz / dist, dist);
      const clear = t >= dist - 0.6;
      // utamakan yang terlihat; bila tak ada, tetap tandai yang terdekat agar mendekat/menghadap
      if (clear || (!los && d < 30)) {
        if (clear || !best) {
          if (clear && !los) {
            los = true;
            bd = d;
          } else if (clear) bd = d;
          else if (!los) bd = Math.min(bd, d);
          best = e;
        }
      }
    }
    a.target = best && best.alive ? best : null;
    a.hasLOS = !!a.target && los && Math.hypot(a.target.pos.x - ox, a.target.pos.z - oz) < a.S.engage;
  }

  _shoot(a, target, enemies, ctx) {
    const m = a.muzzle();
    const ty = target.pos.y + 1.05 * target.T.scale;
    let dx = target.pos.x - m.x;
    let dy = ty - m.y;
    let dz = target.pos.z - m.z;
    const dist = Math.hypot(dx, dy, dz) || 1e-6;
    dx /= dist;
    dy /= dist;
    dz /= dist;
    const S = a.S;
    const sp = S.spread * (1 + dist / (a.kind === 'sniper' ? 200 : 50)) * (Math.hypot(a.vel.x, a.vel.z) > 1.5 ? 1.5 : 1);
    const ang = Math.random() * TAU;
    const r = sp * Math.sqrt(Math.random());
    // basis tegak lurus
    let rx = dz;
    let rz = -dx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl;
    rz /= rl;
    const ux = dy * rz;
    const uy = dz * rx - dx * rz;
    const uz = -dy * rx;
    const ca = Math.cos(ang) * r;
    const sa = Math.sin(ang) * r;
    let nx = dx + rx * ca + ux * sa;
    let ny = dy + uy * sa;
    let nz = dz + rz * ca + uz * sa;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;

    let tEnd = Math.min(this.collision.raycast(m.x, m.y, m.z, nx, ny, nz, S.range + 10), S.range + 10);
    if (ny < -1e-4) {
      const tg = -m.y / ny;
      if (tg > 0 && tg < tEnd) tEnd = tg;
    }
    let hitE = null;
    let head = false;
    for (const e of enemies) {
      if (!e.alive) continue;
      const h = e.rayHit(m.x, m.y, m.z, nx, ny, nz, tEnd);
      if (h && h.t <= tEnd) {
        tEnd = h.t;
        hitE = e;
        head = h.head;
      }
    }
    a.mag--;
    a.flashT = 0.06;
    a.kick = 1;
    const to = { x: m.x + nx * tEnd, y: m.y + ny * tEnd, z: m.z + nz * tEnd };
    ctx.onShot?.({ x: m.x, y: m.y, z: m.z }, to, { hit: !!hitE, dist, kind: a.kind });
    if (hitE) {
      const dmg = S.dmg * (head ? S.headMul : 1) * (1 - (a.kind === 'sniper' ? 0 : 0.35) * clamp((tEnd - 25) / 50, 0, 1));
      hitE._allyKill = true;
      hitE.takeDamage(dmg, head);
      hitE._allyKill = false;
      hitE.hitFlag = false; // jangan membocorkan posisi pemain
      hitE.hear(a.pos.x, a.pos.z, true);
    }
  }

  _separate(list, pl) {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0 && d < 0.9) {
          const p = (0.9 - d) * 0.5;
          a.pos.x -= (dx / d) * p;
          a.pos.z -= (dz / d) * p;
          b.pos.x += (dx / d) * p;
          b.pos.z += (dz / d) * p;
        }
      }
      const dx = a.pos.x - pl.x;
      const dz = a.pos.z - pl.z;
      const d = Math.hypot(dx, dz);
      if (d > 0 && d < 1.1) {
        a.pos.x += (dx / d) * (1.1 - d);
        a.pos.z += (dz / d) * (1.1 - d);
      }
    }
  }

  /** Musuh yang sudah waspada menembak sekutu bila sekutu lebih dekat / pemain tak terlihat. */
  _enemyFire(dt, list, pl, ctx) {
    if (!list.length) return;
    for (const e of ctx.enemies ?? []) {
      if (!e.alive || e.state === 'patrol') continue;
      e._allyT = (e._allyT ?? Math.random() * 0.4) - dt;
      if (e._allyT > 0) continue;
      const T = e.T;
      const range = Math.min(T.range, 60);
      const m = e.muzzlePos();
      // sekutu terdekat yang terlihat
      let tgt = null;
      let td = range;
      for (const a of list) {
        const d = Math.hypot(a.pos.x - e.pos.x, a.pos.z - e.pos.z);
        if (d >= td) continue;
        const dy = a.pos.y + 1.1 - m.y;
        const dist = Math.hypot(d, dy);
        const t = this.collision.raycast(m.x, m.y, m.z, (a.pos.x - m.x) / dist, dy / dist, (a.pos.z - m.z) / dist, dist);
        if (t >= dist - 0.6) {
          tgt = a;
          td = d;
        }
      }
      if (!tgt) {
        e._allyT = 0.3;
        continue;
      }
      // pemain jadi prioritas bila terlihat dan lebih dekat
      const dp = Math.hypot(pl.x - e.pos.x, pl.z - e.pos.z);
      if (e.hasLOS && dp <= td * 1.1 && (e.state === 'engage' || e.state === 'cover')) {
        e._allyT = 0.3;
        continue;
      }
      if (e.state === 'alert' || e.state === 'search') e.hear(tgt.pos.x, tgt.pos.z, true);
      if (!e.hasLOS) e.yaw += angDelta(yawTo(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z), e.yaw) * Math.min(1, 8 * dt);
      // satu peluru
      let dx = tgt.pos.x - m.x;
      let dy = tgt.pos.y + 1.1 - m.y;
      let dz = tgt.pos.z - m.z;
      const dist = Math.hypot(dx, dy, dz) || 1e-6;
      dx /= dist;
      dy /= dist;
      dz /= dist;
      const sp = T.spread * (1 + dist / 45) * 1.7;
      const ang = Math.random() * TAU;
      const r = sp * Math.sqrt(Math.random());
      let rx = dz;
      let rz = -dx;
      const rl = Math.hypot(rx, rz) || 1;
      rx /= rl;
      rz /= rl;
      const ux = dy * rz;
      const uy = dz * rx - dx * rz;
      const uz = -dy * rx;
      const ca = Math.cos(ang) * r;
      const sa = Math.sin(ang) * r;
      let nx = dx + rx * ca + ux * sa;
      let ny = dy + uy * sa;
      let nz = dz + rz * ca + uz * sa;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      let tEnd = Math.min(this.collision.raycast(m.x, m.y, m.z, nx, ny, nz, range), range);
      let victim = null;
      let head = false;
      for (const a of list) {
        const h = a.rayHit(m.x, m.y, m.z, nx, ny, nz, tEnd);
        if (h && h.t <= tEnd) {
          tEnd = h.t;
          victim = a;
          head = h.head;
        }
      }
      e.flashT = 0.06;
      e.kick = 1;
      const to = { x: m.x + nx * tEnd, y: m.y + ny * tEnd, z: m.z + nz * tEnd };
      ctx.onEnemyShot?.({ x: m.x, y: m.y, z: m.z }, to, dist, T.id);
      if (victim) {
        let dmg = Math.min(T.dmgCap, T.dmg + T.dmgPerWave * ((e.wave ?? 1) - 1));
        if (head) dmg *= T.headMul;
        if (victim.takeDamage(dmg)) this.onAllyDown?.(victim);
      }
      // ritme salvo
      e._allyBurst = (e._allyBurst ?? 0) + 1;
      const per = Math.round((T.burst[0] + T.burst[1]) / 2);
      if (e._allyBurst >= per) {
        e._allyBurst = 0;
        e._allyT = T.burstGap[0] + Math.random() * (T.burstGap[1] - T.burstGap[0]);
      } else e._allyT = T.shotGap;
    }
  }

  clear() {
    for (const a of this.pool) {
      a.active = false;
      a.hp = 0;
      a.group.visible = false;
    }
    this.respawnT = 0;
    this.guardT = 0;
  }

  serialize() {
    return { mode: this.mode, hold: this.hold, desired: this.desired, posts: this.posts, list: this.alive.map((a) => a.serialize()) };
  }

  restore(s) {
    this.clear();
    if (!s || !Array.isArray(s.list)) return false;
    this.mode = s.mode === 'hold' ? 'hold' : 'follow';
    if (s.hold && Number.isFinite(s.hold.x) && Number.isFinite(s.hold.z)) this.hold = { x: s.hold.x, z: s.hold.z, yaw: s.hold.yaw ?? 0 };
    this.desired = clamp(Math.round(s.desired ?? s.list.length), 0, ALLY.maxSquad);
    if (Array.isArray(s.posts)) this.posts = s.posts;
    for (const d of s.list) {
      if (![d?.x, d?.z, d?.hp].every(Number.isFinite)) continue;
      this.spawn(d.x, d.z, clamp(d.hp, 1, ALLY.hp), d.yaw ?? 0, { role: d.role === 'guard' ? 'guard' : 'squad', kind: d.kind === 'sniper' ? 'sniper' : 'rifle', post: Number.isInteger(d.post) ? d.post : -1, postYaw: d.postYaw ?? d.yaw ?? 0, y: d.y ?? 0 });
    }
    return true;
  }

  dispose() {
    for (const a of this.pool) this.scene.remove(a.group);
    Object.values(this.shared.geos).forEach((g) => g.dispose());
    for (const [k, m] of Object.entries(this.shared)) if (k !== 'geos') m.dispose();
  }
}
