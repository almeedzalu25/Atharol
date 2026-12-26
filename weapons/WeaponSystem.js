import { CONFIG } from '../js/core/Config.js';
import { applyAttachments, sanitizeLoadout } from './Attachments.js';
import { WEAPON_CATALOG } from './WeaponCatalog.js';

const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Basis bidik (forward/right/up) dari yaw & pitch. Konvensi: yaw 0 menghadap -Z. */
export function aimBasis(yaw, pitch) {
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const f = { x: -sy * cp, y: sp, z: -cy * cp };
  const r = { x: cy, y: 0, z: -sy };
  const u = { x: sy * f.y, y: -sy * f.x - cy * f.z, z: cy * f.y };
  return { f, r, u };
}

/**
 * Logika senjata (tanpa rendering): slot, amunisi, reload, laju tembak, spread, recoil,
 * dan penyelesaian hit (sinar vs dinding dan musuh). Hasil tembakan dikembalikan dari update().
 */
export class WeaponSystem {
  constructor({ collision, infiniteAmmo = false, rng = Math.random } = {}) {
    this.collision = collision;
    this.infiniteAmmo = infiniteAmmo;
    this.rng = rng;
    this.slots = WEAPON_CATALOG.map((w) => applyAttachments(w, {}));
    this.attach = sanitizeLoadout({}, WEAPON_CATALOG); // pilihan gunsmith {weaponId:{muzzle,optic,mag}}
    this.mods = { reloadMul: 1, spreadMul: 1, recoilMul: 1 }; // dari perk
    this.reloadDur = 0; // durasi reload yang sedang berjalan (untuk HUD)
    this.index = 0;
    this.cooldown = 0;
    this.reloadT = 0;
    this.adsAmount = 0;
    this._held = false;
    this._emptyClicked = false;
    this.onHit = null; // (enemy, damage, head, killed)
    this.onEvent = null; // ('empty'|'reload_start'|'reload_end'|'switch')
    this.resetAmmo();
  }

  /** Terapkan pilihan gunsmith: membangun ulang daftar senjata (stat dasar + attachment). Panggil resetAmmo() sesudahnya. */
  setLoadout(sel) {
    this.attach = sanitizeLoadout(sel, WEAPON_CATALOG);
    this.slots = WEAPON_CATALOG.map((w) => applyAttachments(w, this.attach[w.id]));
  }

  /** Pengubah dari perk: {reloadMul, spreadMul, recoilMul}. */
  setMods(m = {}) {
    this.mods = { reloadMul: m.reloadMul ?? 1, spreadMul: m.spreadMul ?? 1, recoilMul: m.recoilMul ?? 1 };
  }

  get reloadProgress() {
    return this.reloadT > 0 && this.reloadDur > 0 ? 1 - this.reloadT / this.reloadDur : 0;
  }

  resetAmmo() {
    this.ammo = {};
    for (const w of this.slots) this.ammo[w.id] = { mag: w.magazine, reserve: w.reserve };
    this.reloadT = 0;
  }

  /** Isi ulang cadangan (fraksi 0..1 dari maksimum) — dipakai saat wave selesai / titik direbut. */
  /** Tambah cadangan peluru: senjata aktif `cur` x cadangan penuh, senjata lain `other` x. */
  addAmmo(cur = 0.3, other = 0.12) {
    this.slots.forEach((w, i) => {
      const a = this.ammo[w.id];
      a.reserve = Math.min(w.reserve, a.reserve + Math.max(1, Math.ceil(w.reserve * (i === this.index ? cur : other))));
    });
  }

  resupply(fraction = 1) {
    for (const w of this.slots) {
      const a = this.ammo[w.id];
      a.reserve = Math.min(w.reserve, a.reserve + Math.ceil(w.reserve * fraction));
    }
  }

  get current() {
    return this.slots[this.index];
  }
  get currentAmmo() {
    return this.ammo[this.current.id];
  }
  get reloading() {
    return this.reloadT > 0;
  }

  select(i) {
    if (i < 0 || i >= this.slots.length || i === this.index) return false;
    this.index = i;
    this.reloadT = 0;
    this.cooldown = 0.3;
    this._held = true; // cegah tembakan otomatis setelah ganti senjata
    this.onEvent?.('switch');
    return true;
  }

  reload() {
    const w = this.current;
    const a = this.currentAmmo;
    if (this.reloadT > 0 || a.mag >= w.magazine) return false;
    if (a.reserve <= 0 && !this.infiniteAmmo) return false;
    this.reloadDur = w.reloadSec * this.mods.reloadMul;
    this.reloadT = this.reloadDur;
    this.onEvent?.('reload_start');
    return true;
  }

  _finishReload() {
    const w = this.current;
    const a = this.currentAmmo;
    const need = w.magazine - a.mag;
    const take = this.infiniteAmmo ? need : Math.min(need, a.reserve);
    a.mag += take;
    if (!this.infiniteAmmo) a.reserve -= take;
    this.onEvent?.('reload_end');
  }

  /**
   * @param ctx {origin:{x,y,z}, yaw, pitch, enemies:Enemy[], trigger:boolean, ads:boolean, moving:boolean, enabled:boolean}
   * @returns {Array} daftar tembakan pada langkah ini
   */
  update(dt, ctx) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        this.reloadT = 0;
        this._finishReload();
      }
    }
    const w = this.current;
    const a = this.currentAmmo;
    const wantAds = ctx.ads && !this.reloading && ctx.enabled;
    this.adsAmount = clamp(this.adsAmount + (wantAds ? 1 : -1) * dt * 8, 0, 1);

    const shots = [];
    const wantFire = ctx.enabled && ctx.trigger && (w.auto || !this._held);
    if (!ctx.trigger) this._emptyClicked = false;
    this._held = ctx.trigger;
    if (wantFire && this.cooldown <= 0 && this.reloadT <= 0) {
      if (a.mag <= 0) {
        if (a.reserve > 0 || this.infiniteAmmo) this.reload();
        else if (!this._emptyClicked) {
          this._emptyClicked = true;
          this.onEvent?.('empty');
        }
      } else {
        a.mag--;
        this.cooldown = 60 / w.rpm;
        shots.push(this._fire(ctx));
      }
    }
    return shots;
  }

  _fire(ctx) {
    const w = this.current;
    const { f, r, u } = aimBasis(ctx.yaw, ctx.pitch);
    const o = ctx.origin;
    const spreadDeg = (w.spread + (w.adsSpread - w.spread) * this.adsAmount) * (1 + (ctx.moving ? 0.8 : 0)) * this.mods.spreadMul;
    const tanS = Math.tan(spreadDeg * DEG);
    const ends = [];
    for (let i = 0; i < w.pellets; i++) {
      const rad = Math.sqrt(this.rng()) * tanS;
      const ang = this.rng() * Math.PI * 2;
      const sx = Math.cos(ang) * rad;
      const sy = Math.sin(ang) * rad;
      let dx = f.x + r.x * sx + u.x * sy;
      let dy = f.y + r.y * sx + u.y * sy;
      let dz = f.z + r.z * sx + u.z * sy;
      const len = Math.hypot(dx, dy, dz);
      dx /= len;
      dy /= len;
      dz /= len;
      ends.push(this._resolve(o, dx, dy, dz, w, ctx.enemies));
    }
    return {
      weaponId: w.id,
      type: w.type,
      origin: { ...o },
      ends,
      noise: w.noise ?? 1,
      suppressed: !!w.suppressed,
      recoilPitch: w.recoil * this.mods.recoilMul * DEG * (1 - 0.45 * this.adsAmount),
      recoilYaw: (this.rng() - 0.5) * w.recoil * this.mods.recoilMul * 0.5 * DEG,
    };
  }

  _resolve(o, dx, dy, dz, w, enemies) {
    const wallT = this.collision.raycast(o.x, o.y, o.z, dx, dy, dz, w.range);
    let bestT = Math.min(wallT, w.range);
    let hitEnemy = null;
    let head = false;
    for (const e of enemies ?? []) {
      const h = e.rayHit(o.x, o.y, o.z, dx, dy, dz, bestT);
      if (h && h.t < bestT) {
        bestT = h.t;
        hitEnemy = e;
        head = h.head;
      }
    }
    if (hitEnemy) {
      const fall = 1 - 0.5 * clamp((bestT - w.range * 0.4) / (w.range * 0.6), 0, 1);
      const dmg = w.damage * fall * (head ? w.headMult : 1);
      const killed = hitEnemy.takeDamage(dmg, head);
      this.onHit?.(hitEnemy, dmg, head, killed);
    }
    return { x: o.x + dx * bestT, y: o.y + dy * bestT, z: o.z + dz * bestT, hitEnemy: !!hitEnemy, head, hitWall: !hitEnemy && wallT <= w.range };
  }

  serialize() {
    return { index: this.index, ammo: JSON.parse(JSON.stringify(this.ammo)) };
  }

  restore(data) {
    if (!data || typeof data !== 'object') return false;
    if (Number.isInteger(data.index) && data.index >= 0 && data.index < this.slots.length) this.index = data.index;
    for (const w of this.slots) {
      const a = data.ammo?.[w.id];
      if (a && Number.isFinite(a.mag) && Number.isFinite(a.reserve)) this.ammo[w.id] = { mag: clamp(a.mag, 0, w.magazine), reserve: clamp(a.reserve, 0, w.reserve) };
    }
    this.reloadT = 0;
    this.cooldown = 0.2;
    return true;
  }
}

export const eyeOrigin = (player) => ({ x: player.position.x, y: player.position.y + CONFIG.PLAYER.eyeHeight - (player.eyeDrop ?? 0), z: player.position.z });
