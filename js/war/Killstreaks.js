/** Rentetan skor: poin korban mengisi rantai UAV → Serangan Udara → Heli → Rudal Orbital, lalu rantai mengulang. */
export const STREAKS = {
  uav: { name: 'UAV', key: 'Digit6', label: '6', cost: 300, max: 2 },
  airstrike: { name: 'Serangan Gunship', key: 'Digit7', label: '7', cost: 800, max: 2 },
  heli: { name: 'Mech Pendukung', key: 'Digit8', label: '8', cost: 1500, max: 2 },
  orbital: { name: 'Tombak Orbital', key: 'Digit9', label: '9/T', cost: 2500, max: 2 },
};
export const STREAK_ORDER = ['uav', 'airstrike', 'heli', 'orbital'];

export const UAV_SEC = 25;
export const HELI_SEC = 28;
export const AIRSTRIKE = { jetSpeed: 150, delay: 4.2, bombs: 7, spacing: 15, radius: 16, killRadius: 8, dmg: 420, selfRadius: 18, jetAlt: 85 };

export class Killstreaks {
  constructor() {
    this.reset(false);
  }

  reset(enabled = false) {
    this.enabled = enabled;
    this.pts = 0;
    this.idx = 0;
    this.inv = { uav: 0, airstrike: 0, heli: 0, orbital: 0 };
    this.uavT = 0;
  }

  /** Tambah poin rantai. Mengembalikan daftar id streak yang baru didapat (urut). */
  addPoints(n) {
    if (!this.enabled || !(n > 0)) return [];
    this.pts += n;
    const got = [];
    while (this.idx < STREAK_ORDER.length && this.pts >= STREAKS[STREAK_ORDER[this.idx]].cost) {
      const id = STREAK_ORDER[this.idx];
      if (this.inv[id] < STREAKS[id].max) {
        this.inv[id]++;
        got.push(id);
      }
      this.idx++;
    }
    if (this.idx >= STREAK_ORDER.length) {
      // rantai selesai: mulai lagi (sisa poin dibuang agar siklus bersih)
      this.idx = 0;
      this.pts = 0;
    }
    return got;
  }

  /** Info rantai berikutnya untuk HUD. */
  next() {
    const id = STREAK_ORDER[this.idx];
    const from = this.idx > 0 ? STREAKS[STREAK_ORDER[this.idx - 1]].cost : 0;
    return { id, name: STREAKS[id].name, pts: this.pts, need: STREAKS[id].cost, ratio: Math.max(0, Math.min(1, (this.pts - from) / (STREAKS[id].cost - from))) };
  }

  has(id) {
    return this.inv[id] > 0;
  }

  /** Pakai satu streak (UAV/Serangan Udara/Heli). Orbital ditangani OrbitalStrike. Mengembalikan true bila terpakai. */
  consume(id) {
    if (!(this.inv[id] > 0)) return false;
    this.inv[id]--;
    return true;
  }

  get uavActive() {
    return this.uavT > 0;
  }

  activateUav() {
    this.uavT = UAV_SEC;
  }

  update(dt) {
    if (this.uavT > 0) this.uavT = Math.max(0, this.uavT - dt);
  }

  serialize() {
    return { pts: this.pts, idx: this.idx, inv: { ...this.inv } };
  }

  restore(d) {
    if (!d || !this.enabled) return false;
    this.pts = Number.isFinite(d.pts) ? Math.max(0, d.pts) : 0;
    this.idx = Number.isInteger(d.idx) && d.idx >= 0 && d.idx < STREAK_ORDER.length ? d.idx : 0;
    for (const id of STREAK_ORDER) this.inv[id] = Math.max(0, Math.min(STREAKS[id].max, Math.floor(d.inv?.[id] ?? 0)));
    this.uavT = 0;
    return true;
  }
}

/** Posisi jatuh bom serangan udara: garis lurus sepanjang arah (dx,dz) berpusat di target. */
export function airstrikeBombs(tx, tz, dx, dz) {
  const n = AIRSTRIKE.bombs;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = (i - (n - 1) / 2) * AIRSTRIKE.spacing;
    out.push({ x: tx + ux * s, z: tz + uz * s, t: AIRSTRIKE.delay + (i * AIRSTRIKE.spacing) / AIRSTRIKE.jetSpeed });
  }
  return out;
}
