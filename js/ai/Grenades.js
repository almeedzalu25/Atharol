import * as THREE from 'three';
import { rayAABB } from '../player/Collision.js';

const GRAVITY = 18;
const FUSE = 2.3;

/** Granat lempar musuh: lintasan balistik, memantul pada kotak/tanah, meledak setelah sumbu habis. Semua objek di-pool. */
export class GrenadeSystem {
  constructor(scene, collision, max = 12) {
    this.scene = scene;
    this.collision = collision;
    this.geo = new THREE.SphereGeometry(0.1, 8, 6);
    this.mat = new THREE.MeshStandardMaterial({ color: 0x2f3a22, roughness: 0.7 });
    this.kindMat = { flash: new THREE.MeshStandardMaterial({ color: 0xd8d8c8, roughness: 0.5 }), smoke: new THREE.MeshStandardMaterial({ color: 0x7d8a96, roughness: 0.6 }) };
    this.boomGeo = new THREE.SphereGeometry(1, 12, 8);
    this.pool = Array.from({ length: max }, () => {
      const mesh = new THREE.Mesh(this.geo, this.mat);
      mesh.visible = false;
      scene.add(mesh);
      const bm = new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0, depthWrite: false });
      const boom = new THREE.Mesh(this.boomGeo, bm);
      boom.visible = false;
      scene.add(boom);
      return { mesh, boom, bm, active: false, exploding: false, boomT: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), fuse: 0, warnT: 0, radius: 6.5, dmg: 60 };
    });
  }

  get activeCount() {
    return this.pool.filter((g) => g.active).length;
  }

  /** Lempar dari `from` agar mendarat di dekat `to` dalam waktu terbang `T`. */
  throw(from, to, opts = {}) {
    const g = this.pool.find((x) => !x.active && !x.exploding);
    if (!g) return false;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dz);
    const T = Math.max(0.8, Math.min(2.0, dist / 15));
    g.pos.set(from.x, from.y, from.z);
    g.vel.set(dx / T, (to.y - from.y + 0.5 * GRAVITY * T * T) / T, dz / T);
    g.fuse = FUSE;
    g.kind = 'frag';
    g.mesh.material = this.mat;
    g.warnT = 0;
    g.radius = opts.radius ?? 6.5;
    g.dmg = opts.dmg ?? 60;
    g.active = true;
    g.exploding = false;
    g.mesh.visible = true;
    g.mesh.position.copy(g.pos);
    g.justThrown = true;
    return true;
  }

  /** Lempar granat pemain dengan kecepatan awal `vel` ({x,y,z}); ledakannya melukai musuh, bukan lewat ctx.damagePlayer. */
  throwVel(from, vel, opts = {}) {
    const g = this.pool.find((x) => !x.active && !x.exploding);
    if (!g) return false;
    g.pos.set(from.x, from.y, from.z);
    g.vel.set(vel.x, vel.y, vel.z);
    g.fuse = opts.fuse ?? 2.2;
    g.warnT = 0;
    g.radius = opts.radius ?? 7;
    g.dmg = opts.dmg ?? 130;
    g.owner = 'player';
    g.kind = opts.kind ?? 'frag'; // 'frag' | 'flash' | 'smoke'
    g.mesh.material = this.kindMat[g.kind] ?? this.mat;
    g.active = true;
    g.exploding = false;
    g.mesh.visible = true;
    g.mesh.position.copy(g.pos);
    g.justThrown = false;
    return true;
  }

  /** Cari kotak pertama yang kena sepanjang langkah dan normal permukaannya (aproksimasi per sumbu). */
  _hit(p, d, len) {
    let bt = Infinity;
    let bb = null;
    for (const b of this.collision.boxes) {
      if (!b.enabled) continue;
      const t = rayAABB(p.x, p.y, p.z, d.x, d.y, d.z, b, Math.min(len, bt));
      if (t < bt) {
        bt = t;
        bb = b;
      }
    }
    if (!bb || bt > len) return null;
    const hx = p.x + d.x * bt;
    const hy = p.y + d.y * bt;
    const hz = p.z + d.z * bt;
    const faces = [
      [Math.abs(hx - bb.minX), -1, 0, 0],
      [Math.abs(hx - bb.maxX), 1, 0, 0],
      [Math.abs(hy - bb.minY), 0, -1, 0],
      [Math.abs(hy - bb.maxY), 0, 1, 0],
      [Math.abs(hz - bb.minZ), 0, 0, -1],
      [Math.abs(hz - bb.maxZ), 0, 0, 1],
    ];
    faces.sort((a, c) => a[0] - c[0]);
    return { t: bt, nx: faces[0][1], ny: faces[0][2], nz: faces[0][3] };
  }

  /**
   * ctx: {player:{x,y,z}, playerHeight, damagePlayer(n, from), onGrenadeWarn(pos), onGrenadeThrown(pos), onExplosion(pos, dist)}
   */
  update(dt, ctx) {
    const d = new THREE.Vector3();
    for (const g of this.pool) {
      if (g.exploding) {
        g.boomT += dt;
        const u = Math.min(1, g.boomT / 0.35);
        g.boom.scale.setScalar(0.6 + u * g.radius * 0.55);
        g.bm.opacity = 0.75 * (1 - u);
        if (u >= 1) {
          g.exploding = false;
          g.boom.visible = false;
        }
        continue;
      }
      if (!g.active) continue;
      if (g.justThrown) {
        g.justThrown = false;
        ctx?.onGrenadeThrown?.(g.pos);
        g.owner = 'enemy';
      }
      // fisika
      g.vel.y -= GRAVITY * dt;
      const step = g.vel.length() * dt;
      if (step > 1e-6) {
        d.copy(g.vel).normalize();
        const h = this._hit(g.pos, d, step + 0.1);
        if (h && h.t <= step + 0.05) {
          g.pos.addScaledVector(d, Math.max(0, h.t - 0.05));
          const dot = g.vel.x * h.nx + g.vel.y * h.ny + g.vel.z * h.nz;
          g.vel.x -= 2 * dot * h.nx;
          g.vel.y -= 2 * dot * h.ny;
          g.vel.z -= 2 * dot * h.nz;
          g.vel.multiplyScalar(0.4);
        } else g.pos.addScaledVector(d, step);
      }
      if (g.pos.y < 0.12) {
        g.pos.y = 0.12;
        if (g.vel.y < 0) g.vel.y = Math.abs(g.vel.y) > 2 ? -g.vel.y * 0.3 : 0;
        g.vel.x *= 0.8;
        g.vel.z *= 0.8;
      }
      g.mesh.position.copy(g.pos);

      // peringatan bagi pemain
      g.warnT -= dt;
      if (g.warnT <= 0 && ctx?.player) {
        g.warnT = 0.55;
        if (g.owner !== 'player' && Math.hypot(ctx.player.x - g.pos.x, ctx.player.z - g.pos.z) < 24) ctx.onGrenadeWarn?.(g.pos);
      }

      g.fuse -= dt;
      if (g.fuse <= 0) this._explode(g, ctx);
    }
  }

  _explode(g, ctx) {
    g.active = false;
    g.mesh.visible = false;
    if (g.owner === 'player' && g.kind && g.kind !== 'frag') {
      // granat taktis: tanpa bola api; efeknya ditangani pemanggil
      g.exploding = false;
      g.boom.visible = false;
      ctx?.onTacticalBlast?.(g.kind, g.pos);
      return;
    }
    g.exploding = true;
    g.boomT = 0;
    g.boom.position.copy(g.pos);
    g.boom.scale.setScalar(0.6);
    g.bm.opacity = 0.75;
    g.boom.visible = true;
    if (g.owner === 'player') {
      ctx?.onPlayerBlast?.(g.pos, g.radius, g.dmg);
      return;
    }
    ctx?.onEnemyBlast?.(g.pos, g.radius, g.dmg);
    const pl = ctx?.player;
    if (!pl) return;
    const py = pl.y + (ctx.playerHeight ?? 1.75) * 0.55;
    const dx = pl.x - g.pos.x;
    const dy = py - g.pos.y;
    const dz = pl.z - g.pos.z;
    const dist = Math.hypot(dx, dy, dz);
    ctx.onExplosion?.(g.pos, dist);
    if (dist >= g.radius) return;
    // dinding menahan ledakan
    if (dist > 1.5) {
      const t = this.collision.raycast(g.pos.x, g.pos.y + 0.3, g.pos.z, dx / dist, (py - g.pos.y - 0.3) / dist, dz / dist, dist);
      if (t < dist - 0.4) return;
    }
    const dmg = Math.max(6, g.dmg * (1 - dist / g.radius));
    ctx.damagePlayer?.(dmg, { x: g.pos.x, y: g.pos.y, z: g.pos.z }, 'grenade');
  }

  clear() {
    for (const g of this.pool) {
      g.active = false;
      g.exploding = false;
      g.mesh.visible = false;
      g.boom.visible = false;
    }
  }

  dispose() {
    for (const g of this.pool) {
      this.scene.remove(g.mesh);
      this.scene.remove(g.boom);
      g.bm.dispose();
    }
    this.geo.dispose();
    this.mat.dispose();
    this.boomGeo.dispose();
    for (const m of Object.values(this.kindMat)) m.dispose();
  }
}
