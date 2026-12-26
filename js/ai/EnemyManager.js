import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { Enemy, createEnemyAssets } from './Enemy.js';
import { GrenadeSystem } from './Grenades.js';

/** Kolam musuh (object pool) + koordinasi regu: suara, peringatan antar rekan, cover, laser sniper, granat. */
export class EnemyManager {
  constructor(scene, collision, max = CONFIG.ENEMY.maxActive) {
    this.scene = scene;
    this.collision = collision;
    this.assets = createEnemyAssets();
    this.pool = Array.from({ length: max }, () => {
      const e = new Enemy(this.assets, collision);
      e.mgr = this;
      e.onDeath = (en, head) => this._onDeath(en, head);
      scene.add(e.group);
      return e;
    });
    this.onKill = null;
    this.grenades = new GrenadeSystem(scene, collision);

    // balok tipis untuk laser sniper
    this.laserGeo = new THREE.BoxGeometry(1, 1, 1);
    this.lasers = Array.from({ length: 4 }, () => {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.55, depthWrite: false });
      const mesh = new THREE.Mesh(this.laserGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { mesh, mat };
    });
  }

  get alive() {
    return this.pool.filter((e) => e.alive);
  }
  get aliveCount() {
    let n = 0;
    for (const e of this.pool) if (e.alive) n++;
    return n;
  }
  /** Hapus musuh tanpa dianggap tewas (dikembalikan ke kuota base). */
  despawn(e) {
    e.active = false;
    e.hp = 0;
    e.laserOn = false;
    e.cover = null;
    e.group.visible = false;
  }
  /** Jumlah penjaga hidup milik base tertentu. */
  defendersOf(baseId) {
    let n = 0;
    for (const e of this.pool) if (e.alive && e.garrison && e.baseId === baseId) n++;
    return n;
  }
  /** Musuh hidup yang bukan penjaga pos (dipakai penentu gelombang selesai). */
  get aliveWaveCount() {
    let n = 0;
    for (const e of this.pool) if (e.alive && !e.garrison) n++;
    return n;
  }
  /** Slot yang bisa dipakai: kosong atau berisi mayat (mayat boleh digantikan). */
  get capacityLeft() {
    return this.pool.filter((e) => !e.alive).length;
  }

  spawn(opts) {
    const e = this.pool.find((x) => !x.active) ?? this.pool.find((x) => !x.alive);
    if (!e) return null;
    e.spawn(opts);
    return e;
  }

  // ---------- koordinasi regu ----------

  _onDeath(en, head) {
    // rekan di sekitar kaget dan waspada; posisi pemain hanya diketahui bila korban sedang bertempur (melihat pemain)
    const fighting = en.state === 'engage' || en.state === 'cover' || en.state === 'flank';
    for (const e of this.pool) {
      if (e === en || !e.alive) continue;
      const d = Math.hypot(e.pos.x - en.pos.x, e.pos.z - en.pos.z);
      if (d < 30) {
        e.shock = Math.max(e.shock, 0.45);
        e.hear(fighting && en._pl ? en._pl.x : en.pos.x, fighting && en._pl ? en._pl.z : en.pos.z, fighting && !!en._pl);
      }
    }
    this.onKill?.(en, head);
  }

  /** Suara (tembakan/ledakan/langkah) atau info rekan: semua musuh dalam jangkauan waspada ke titik itu. */
  alertAt(x, z, radius, source = null, confirmed = false) {
    for (const e of this.pool) {
      if (e === source || !e.alive) continue;
      if (Math.hypot(e.pos.x - x, e.pos.z - z) < radius) e.hear(x, z, confirmed);
    }
  }
  hearNoise(x, z, radius) {
    this.alertAt(x, z, radius, null, false);
  }

  /** Peluru pemain mendarat dekat musuh -> tertekan (cenderung berlindung, tembakan meleset). */
  suppressNear(x, y, z, r = 3.2) {
    for (const e of this.pool) {
      if (!e.alive) continue;
      if (Math.hypot(e.pos.x - x, e.pos.z - z) < r && y < e.pos.y + 2.2) e.suppress();
    }
  }

  countEngaged(except = null) {
    let n = 0;
    for (const e of this.pool) if (e !== except && e.alive && (e.state === 'engage' || e.state === 'cover') && e.lastSeenT < 3) n++;
    return n;
  }
  countState(state) {
    let n = 0;
    for (const e of this.pool) if (e.alive && e.state === state) n++;
    return n;
  }
  /** Titik cover sudah dipakai musuh lain? */
  coverTaken(x, z, except = null) {
    for (const e of this.pool) {
      if (e === except || !e.alive || !e.cover) continue;
      if (Math.hypot(e.cover.x - x, e.cover.z - z) < 1.6) return true;
    }
    return false;
  }

  update(dt, ctx) {
    const list = this.pool;
    for (const e of list) e.update(dt, ctx);
    // pemisahan sederhana antar musuh agar tidak menumpuk
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0 && d < 0.9) {
          const push = (0.9 - d) * 0.5;
          a.pos.x -= (dx / d) * push;
          a.pos.z -= (dz / d) * push;
          b.pos.x += (dx / d) * push;
          b.pos.z += (dz / d) * push;
        }
      }
    }
    this.grenades.update(dt, ctx);
    this._updateLasers();
  }

  _updateLasers() {
    let i = 0;
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    for (const e of this.pool) {
      if (i >= this.lasers.length) break;
      if (!e.alive || !e.laserOn) continue;
      const m = e.muzzlePos();
      from.set(m.x, m.y, m.z);
      to.set(e.laserTo.x, e.laserTo.y, e.laserTo.z);
      const len = from.distanceTo(to);
      if (len < 0.5) continue;
      const L = this.lasers[i++];
      L.mesh.visible = true;
      L.mesh.position.copy(from).add(to).multiplyScalar(0.5);
      L.mesh.lookAt(to);
      const w = e.laserLock ? 0.06 : 0.025;
      L.mesh.scale.set(w, w, len);
      L.mat.color.setHex(e.laserLock ? 0xffffff : 0xff2a1a);
      L.mat.opacity = e.laserLock ? 0.95 : 0.5;
    }
    for (; i < this.lasers.length; i++) this.lasers[i].mesh.visible = false;
  }

  clear() {
    for (const e of this.pool) {
      e.active = false;
      e.hp = 0;
      e.laserOn = false;
      e.cover = null;
      e.group.visible = false;
    }
    this.grenades.clear();
    for (const L of this.lasers) L.mesh.visible = false;
  }

  serialize() {
    return this.alive.map((e) => e.serialize());
  }

  restore(list) {
    this.clear();
    for (const d of Array.isArray(list) ? list : []) {
      if (![d?.x, d?.z, d?.hp].every(Number.isFinite)) continue;
      const e = this.spawn({
        x: d.x,
        z: d.z,
        hp: d.maxHp || d.hp,
        speed: d.speed || 3.4,
        wave: d.wave || 1,
        hunter: !!d.hunter,
        type: d.type,
        garrison: !!d.garrison,
        baseId: d.baseId ?? null,
        post: d.post && Number.isFinite(d.post.x) && Number.isFinite(d.post.z) ? { x: d.post.x, z: d.post.z, r: d.post.r || 12 } : null,
        raw: true,
      });
      if (!e) continue;
      e.hp = Math.max(1, d.hp);
      // musuh yang sedang bertempur saat disimpan: lanjut waspada ke posisi pemain
      if (d.state === 'engage' || d.state === 'cover' || d.state === 'flank') {
        e.needLK = true;
        e.pursue = true;
        e.alertT = 6;
        e.state = 'alert';
      }
    }
  }

  dispose() {
    for (const e of this.pool) {
      this.scene.remove(e.group);
      e.dispose();
    }
    for (const L of this.lasers) {
      this.scene.remove(L.mesh);
      L.mat.dispose();
    }
    this.laserGeo.dispose();
    this.grenades.dispose();
    this.assets.dispose();
  }
}
