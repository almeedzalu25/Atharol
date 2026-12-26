/**
 * Radio taktis (logika murni, tanpa grafis/DOM): log pesan, laporan situasi, penandaan musuh, dan antrean tembakan mortir.
 * Koordinat dunia: utara = -z (sama dengan radar), arah jam: N/NE/E/SE/S/SW/W/NW.
 */
export const RADIO = {
  logMax: 5,
  spot: { range: 140, halfAngle: 0.5, mark: 15, cd: 20 }, // radian setengah sudut (~29°)
  sitrep: { range: 150, cd: 6 },
  mortar: { shells: 4, gap: 1.1, delay: 4, spread: 12, minDist: 45, maxDist: 220, cd: 80, radius: 9, killRadius: 3.5, dmg: 75, selfRadius: 11 },
};

const DIRS = ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL']; // utara, timur laut, timur, tenggara, selatan, barat daya, barat, barat laut
const DIR_NAMES = { U: 'utara', TL: 'timur laut', T: 'timur', TG: 'tenggara', S: 'selatan', BD: 'barat daya', B: 'barat', BL: 'barat laut' };

/** Arah mata angin dari (ax,az) ke (bx,bz); utara = -z. */
export function compass(ax, az, bx, bz) {
  const ang = Math.atan2(bx - ax, -(bz - az)); // 0 = utara, + searah jarum jam
  const i = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
  return DIR_NAMES[DIRS[i]];
}

export class RadioSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.log = [];
    this.cd = { spot: 0, sitrep: 0, mortar: 0 };
    this.shells = [];
    this.clock = 0;
  }

  say(callsign, text, kind = 'info') {
    this.log.push({ t: this.clock, callsign, text, kind });
    if (this.log.length > 40) this.log.shift();
    return text;
  }

  /** Pesan terbaru yang masih tampil (maks. logMax, umur < maxAge detik). */
  recent(maxAge = 9) {
    return this.log.filter((m) => this.clock - m.t < maxAge).slice(-RADIO.logMax);
  }

  ready(name) {
    return this.cd[name] <= 0;
  }

  update(dt, enemies = []) {
    this.clock += dt;
    for (const k of Object.keys(this.cd)) this.cd[k] = Math.max(0, this.cd[k] - dt);
    for (const e of enemies) if (e.markedT > 0) e.markedT = Math.max(0, e.markedT - dt);
    // peluru mortir yang jatuh
    const due = [];
    for (const s of this.shells) {
      s.t -= dt;
      if (s.t <= 0) due.push(s);
    }
    if (due.length) this.shells = this.shells.filter((s) => s.t > 0);
    return due;
  }

  /** Laporan situasi: jumlah musuh dalam jangkauan, kelompok terdekat, dan arahnya. */
  sitrep(player, enemies) {
    if (!this.ready('sitrep')) return null;
    this.cd.sitrep = RADIO.sitrep.cd;
    let n = 0;
    let best = null;
    let bd = Infinity;
    for (const e of enemies) {
      const d = Math.hypot(e.pos.x - player.x, e.pos.z - player.z);
      if (d > RADIO.sitrep.range) continue;
      n++;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    const text = n
      ? `Kontak ${n} musuh dalam ${RADIO.sitrep.range} m. Terdekat ${Math.round(bd)} m arah ${compass(player.x, player.z, best.pos.x, best.pos.z)}.`
      : `Tidak ada kontak dalam ${RADIO.sitrep.range} m. Area bersih.`;
    this.say('KOMANDO', text, n ? 'warn' : 'ok');
    return { count: n, nearest: best ? Math.round(bd) : null, text };
  }

  /** Tandai musuh di depan pemain (kerucut sempit) agar tampil di radar beberapa detik. */
  spot(player, yaw, enemies) {
    if (!this.ready('spot')) return null;
    this.cd.spot = RADIO.spot.cd;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    let n = 0;
    for (const e of enemies) {
      const dx = e.pos.x - player.x;
      const dz = e.pos.z - player.z;
      const d = Math.hypot(dx, dz);
      if (d > RADIO.spot.range || d < 2) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d)));
      if (ang > RADIO.spot.halfAngle) continue;
      e.markedT = RADIO.spot.mark;
      n++;
    }
    this.say('KOMANDO', n ? `${n} target ditandai, tampil di radar ${RADIO.spot.mark} detik.` : 'Tidak ada target terlihat di depan.', n ? 'ok' : 'info');
    return { count: n };
  }

  /** Minta tembakan mortir ke titik bidik. Mengembalikan jumlah peluru, atau string alasan penolakan. */
  mortar(player, aim, rng = Math.random) {
    const M = RADIO.mortar;
    if (!aim) return 'no_aim';
    if (!this.ready('mortar')) return 'cooldown';
    const d = Math.hypot(aim.x - player.x, aim.z - player.z);
    if (d < M.minDist) return 'too_close';
    if (d > M.maxDist) return 'too_far';
    this.cd.mortar = M.cd;
    for (let i = 0; i < M.shells; i++) {
      const a = rng() * Math.PI * 2;
      const r = i === 0 ? 0 : rng() * M.spread;
      this.shells.push({ t: M.delay + i * M.gap, x: aim.x + Math.cos(a) * r, z: aim.z + Math.sin(a) * r });
    }
    this.say('MORTIR', `Roger, ${M.shells} peluru dalam perjalanan. Tiba ${M.delay} detik. Menjauh dari sasaran!`, 'warn');
    return M.shells;
  }

  serialize() {
    return { cd: { ...this.cd }, shells: this.shells.map((s) => ({ ...s })) };
  }

  restore(s) {
    if (!s || typeof s !== 'object') return false;
    for (const k of Object.keys(this.cd)) if (Number.isFinite(s.cd?.[k])) this.cd[k] = Math.max(0, s.cd[k]);
    this.shells = (s.shells ?? []).filter((x) => Number.isFinite(x.t) && Number.isFinite(x.x) && Number.isFinite(x.z)).map((x) => ({ t: x.t, x: x.x, z: x.z }));
    return true;
  }
}
