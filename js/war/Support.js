/** Dukungan lapangan: supply drop (isi ulang amunisi/granat/HP) dan menara senapan mesin otomatis. Logika murni (tanpa render). */
export const SUPPORT = {
  start: { drop: 1, turret: 1 },
  max: { drop: 3, turret: 2 },
  crate: { fallSec: 4, startAlt: 75, life: 80, pickR: 2.4, heal: 50 },
  turret: { life: 80, ammo: 300, range: 55, dmg: 13, interval: 0.1, retarget: 0.25, turn: 6, minPlace: 3, maxPlace: 30, maxActive: 2, hitChance: 0.8 },
};

export const SUPPORT_LABEL = { drop: ['Z', 'Supply Drop'], turret: ['0', 'Menara MG'] };

export class SupportKit {
  constructor() {
    this.reset(false);
  }

  reset(enabled = false) {
    this.enabled = enabled;
    this.inv = { ...SUPPORT.start };
  }

  has(kind) {
    return this.enabled && this.inv[kind] > 0;
  }

  consume(kind) {
    if (!this.has(kind)) return false;
    this.inv[kind]--;
    return true;
  }

  /** Dapatkan satu unit (base direbut → drop, gelombang selesai → menara). Mengembalikan true bila bertambah. */
  earn(kind) {
    if (!this.enabled || this.inv[kind] == null || this.inv[kind] >= SUPPORT.max[kind]) return false;
    this.inv[kind]++;
    return true;
  }

  serialize() {
    return { ...this.inv };
  }

  restore(d) {
    if (!d) return false;
    for (const k of Object.keys(SUPPORT.max)) if (Number.isFinite(d[k])) this.inv[k] = Math.max(0, Math.min(SUPPORT.max[k], Math.round(d[k])));
    return true;
  }
}

const angDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class SupportSystem {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.crates = [];
    this.turrets = [];
  }

  clear() {
    this.crates.length = 0;
    this.turrets.length = 0;
  }

  dropCrate(x, z) {
    const c = { x, z, y: SUPPORT.crate.startAlt, t: 0, landed: false, life: SUPPORT.crate.life, done: false };
    this.crates.push(c);
    return c;
  }

  /** Pasang menara. Mengembalikan menara atau null bila batas aktif tercapai. */
  placeTurret(x, z, yaw = 0) {
    if (this.turrets.length >= SUPPORT.turret.maxActive) return null;
    const t = { x, y: 0, z, yaw, life: SUPPORT.turret.life, ammo: SUPPORT.turret.ammo, fireT: 0.4, targetT: 0, target: null, kills: 0, done: false };
    this.turrets.push(t);
    return t;
  }

  /** ctx: {enemies, collision, player:{x,z}, canPick, onLand(c), onPickup(c), onFire(t, enemy, hit), onExpire(t)} */
  update(dt, ctx) {
    const C = SUPPORT.crate;
    for (const c of this.crates) {
      if (c.done) continue;
      if (!c.landed) {
        c.t += dt;
        const u = Math.min(1, c.t / C.fallSec);
        c.y = C.startAlt * (1 - u) * (1 - u * 0.15);
        if (u >= 1) {
          c.landed = true;
          c.y = 0;
          ctx.onLand?.(c);
        }
      } else {
        c.life -= dt;
        const p = ctx.player;
        if (ctx.canPick !== false && p && Math.hypot(p.x - c.x, p.z - c.z) < C.pickR) {
          c.done = true;
          ctx.onPickup?.(c);
        } else if (c.life <= 0) c.done = true;
      }
    }
    this.crates = this.crates.filter((c) => !c.done);

    const T = SUPPORT.turret;
    for (const t of this.turrets) {
      t.life -= dt;
      if (t.life <= 0 || t.ammo <= 0) {
        t.done = true;
        ctx.onExpire?.(t);
        continue;
      }
      t.targetT -= dt;
      if (t.targetT <= 0 || (t.target && !t.target.alive)) {
        t.targetT = T.retarget;
        t.target = this._pick(t, ctx);
      }
      t.fireT -= dt;
      if (!t.target) continue;
      const want = Math.atan2(-(t.target.pos.x - t.x), -(t.target.pos.z - t.z));
      const d = angDelta(t.yaw, want);
      t.yaw += Math.max(-T.turn * dt, Math.min(T.turn * dt, d));
      if (t.fireT <= 0 && Math.abs(d) < 0.25) {
        t.fireT = T.interval;
        t.ammo--;
        ctx.onFire?.(t, t.target, this.rng() < T.hitChance);
      }
    }
    this.turrets = this.turrets.filter((t) => !t.done);
  }

  /** Musuh terdekat dalam jangkauan dengan garis pandang bebas dari moncong menara. */
  _pick(t, ctx) {
    const T = SUPPORT.turret;
    let best = null;
    let bd = Infinity;
    for (const e of ctx.enemies ?? []) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - t.x, e.pos.z - t.z);
      if (d >= T.range || d >= bd) continue;
      if (ctx.collision) {
        const oy = t.y + 1.2;
        const ty = e.pos.y + 1.1;
        const dx = e.pos.x - t.x;
        const dy = ty - oy;
        const dz = e.pos.z - t.z;
        const L = Math.hypot(dx, dy, dz) || 1;
        if (ctx.collision.raycast(t.x, oy, t.z, dx / L, dy / L, dz / L, L) < L - 0.8) continue;
      }
      best = e;
      bd = d;
    }
    return best;
  }
}
