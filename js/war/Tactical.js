/** Granat taktis (flashbang, asap) dan field upgrade (Stim, Senyap Total). Logika murni — efek dunia ada di Game/FieldFx. */
export const TACTICAL = {
  flash: { id: 'flash', name: 'Granat Kejut Plasma', fuse: 1.4, radius: 24, blindSec: 6, playerRadius: 14, playerSec: 3.2 },
  smoke: { id: 'smoke', name: 'Asap Sensor-Buta', fuse: 1.1, radius: 7.5, duration: 15 },
};
export const TACTICAL_ORDER = ['flash', 'smoke'];
export const TACTICAL_MAX = 4;

export const FIELD_UPGRADES = {
  stim: { id: 'stim', name: 'Stim Medis', desc: 'Pulihkan 60 HP seketika dan lari 25% lebih cepat selama 8 dtk.', dur: 8, recharge: 70, heal: 60, speedMul: 1.25 },
  silence: { id: 'silence', name: 'Senyap Total', desc: 'Selama 12 dtk: tanpa suara langkah, jarak pandang musuh dibelah dua.', dur: 12, recharge: 80, sightMul: 0.5 },
};
export const FIELD_ORDER = ['stim', 'silence'];

export class TacticalKit {
  constructor() {
    this.reset(false, 2);
  }

  reset(enabled = false, start = 2) {
    this.enabled = enabled;
    this.sel = 'flash';
    this.inv = { flash: start, smoke: start };
  }

  cycle() {
    this.sel = TACTICAL_ORDER[(TACTICAL_ORDER.indexOf(this.sel) + 1) % TACTICAL_ORDER.length];
    return this.sel;
  }

  get count() {
    return this.inv[this.sel];
  }

  canThrow() {
    return this.enabled && this.inv[this.sel] > 0;
  }

  /** Pakai satu granat taktis terpilih; mengembalikan id jenisnya atau null. */
  consume() {
    if (!this.canThrow()) return null;
    this.inv[this.sel]--;
    return this.sel;
  }

  refill(start = 2) {
    for (const id of TACTICAL_ORDER) this.inv[id] = Math.max(this.inv[id], start);
  }

  add(id, n = 1) {
    if (this.inv[id] == null) return;
    this.inv[id] = Math.min(TACTICAL_MAX, this.inv[id] + n);
  }

  serialize() {
    return { sel: this.sel, inv: { ...this.inv } };
  }

  restore(d) {
    if (!d) return false;
    if (TACTICAL_ORDER.includes(d.sel)) this.sel = d.sel;
    for (const id of TACTICAL_ORDER) if (Number.isFinite(d.inv?.[id])) this.inv[id] = Math.max(0, Math.min(TACTICAL_MAX, Math.round(d.inv[id])));
    return true;
  }
}

export class FieldUpgrade {
  constructor() {
    this.reset(false, 'stim');
  }

  reset(enabled = false, id = 'stim') {
    this.enabled = enabled;
    this.id = FIELD_UPGRADES[id] ? id : 'stim';
    this.charge = 1; // 0..1, 1 = siap
    this.activeT = 0;
  }

  get def() {
    return FIELD_UPGRADES[this.id];
  }
  get ready() {
    return this.enabled && this.charge >= 1 && this.activeT <= 0;
  }
  get active() {
    return this.activeT > 0;
  }

  /** Aktifkan; mengembalikan definisi atau null bila belum siap. */
  activate() {
    if (!this.ready) return null;
    this.activeT = this.def.dur;
    this.charge = 0;
    return this.def;
  }

  update(dt) {
    if (!this.enabled) return;
    if (this.activeT > 0) this.activeT = Math.max(0, this.activeT - dt);
    else if (this.charge < 1) this.charge = Math.min(1, this.charge + dt / this.def.recharge);
  }

  speedMul() {
    return this.active && this.def.speedMul ? this.def.speedMul : 1;
  }
  sightMul() {
    return this.active && this.def.sightMul ? this.def.sightMul : 1;
  }
  silent() {
    return this.active && this.id === 'silence';
  }

  serialize() {
    return { id: this.id, charge: this.charge };
  }

  restore(d) {
    if (!d) return false;
    if (FIELD_UPGRADES[d.id] && d.id === this.id) this.charge = Number.isFinite(d.charge) ? Math.max(0, Math.min(1, d.charge)) : 1;
    this.activeT = 0;
    return true;
  }
}

/** Apakah segmen A→B (bidang datar) memotong salah satu awan asap {x,z,r}? */
export function smokeBlocks(smokes, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const L2 = dx * dx + dz * dz;
  for (const s of smokes) {
    if (s.t <= 0) continue;
    const t = L2 > 1e-9 ? Math.max(0, Math.min(1, ((s.x - ax) * dx + (s.z - az) * dz) / L2)) : 0;
    const px = ax + dx * t - s.x;
    const pz = az + dz * t - s.z;
    if (px * px + pz * pz < s.r * s.r) return true;
  }
  return false;
}

/**
 * Durasi buta musuh akibat flashbang. dist = jarak ke ledakan; losClear = ledakan tampak oleh musuh (tak terhalang dinding).
 * Mengembalikan detik (0 bila di luar radius atau terhalang).
 */
export function flashBlindSeconds(dist, losClear, def = TACTICAL.flash) {
  if (!losClear || dist >= def.radius) return 0;
  return def.blindSec * (1 - 0.6 * (dist / def.radius));
}

/** Efek flash pada pemain: butuh menghadap ledakan. Mengembalikan detik putih-silau (0 bila tak kena). */
export function flashPlayerSeconds(dist, facingDot, losClear, def = TACTICAL.flash) {
  if (!losClear || dist >= def.playerRadius) return 0;
  const face = Math.max(0.25, facingDot); // membelakangi tetap sedikit terkena
  return def.playerSec * (1 - dist / def.playerRadius) * face + (facingDot > 0.2 ? 0.4 : 0);
}
