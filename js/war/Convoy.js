/**
 * Logika konvoi pengawalan (tanpa grafis). Konvoi menyusuri rute poligon; berhenti di "gerbang" sebelum tiap titik
 * sampai titik itu dikuasai pemain, berhenti saat ada musuh dekat (kontak), dan menunggu bila pemain terlalu jauh.
 * Musuh dalam jangkauan menembaki konvoi; HP konvoi habis = misi gagal.
 */
export class Convoy {
  constructor(cfg) {
    this.cfg = cfg;
    this.route = cfg.route.map(([x, z]) => ({ x, z }));
    this.cum = [0];
    for (let i = 1; i < this.route.length; i++) {
      const a = this.route[i - 1];
      const b = this.route[i];
      this.cum.push(this.cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    this.length = this.cum[this.cum.length - 1];
    this.trucks = cfg.trucks ?? 3;
    this.spacing = cfg.spacing ?? 14;
    this.speed = cfg.speed ?? 4.5;
    this.maxHp = cfg.hp ?? 700;
    this.hitRange = cfg.hitRange ?? 18;
    this.dps = cfg.dps ?? 1.6;
    this.leash = cfg.leash ?? 80;
    // gerbang: jarak di rute tempat konvoi menunggu titik `pointId` direbut
    this.gates = (cfg.gates ?? [])
      .map((g) => ({ pointId: g.pointId, s: g.s ?? Math.max(0, this.nearestS(g.at[0], g.at[1]) - (cfg.gateBack ?? 34)) }))
      .sort((a, b) => a.s - b.s);
    this.reset();
  }

  /** Jarak rute (s) dari titik di rute yang paling dekat ke (x,z). */
  nearestS(x, z) {
    let best = 0;
    let bd = Infinity;
    for (let i = 1; i < this.route.length; i++) {
      const a = this.route[i - 1];
      const b = this.route[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
      if (d < bd) {
        bd = d;
        best = this.cum[i - 1] + Math.sqrt(l2) * t;
      }
    }
    return best;
  }

  reset() {
    this.s = 0;
    this.hp = this.maxHp;
    this.status = 'ready'; // ready | moving | gate | contact | leash | arrived
    this.attackers = 0;
    this.waitingFor = null;
    this.arrived = false;
  }

  /** Posisi & arah pada jarak rute s (arah = yaw sehingga maju = +z lokal). */
  sample(s) {
    s = Math.max(0, Math.min(this.length, s));
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < s) i++;
    const a = this.route[i - 1];
    const b = this.route[i];
    const l = this.cum[i] - this.cum[i - 1] || 1;
    const t = (s - this.cum[i - 1]) / l;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  truckPose(i) {
    return this.sample(this.s - i * this.spacing);
  }

  get head() {
    return this.sample(this.s);
  }

  get hpFrac() {
    return Math.max(0, this.hp / this.maxHp);
  }

  update(dt, { player, enemies = [], gateOpen = () => true } = {}) {
    if (this.arrived || this.hp <= 0) return;
    // tembakan musuh ke truk
    const poses = [];
    for (let i = 0; i < this.trucks; i++) poses.push(this.truckPose(i));
    let n = 0;
    for (const e of enemies) {
      if (poses.some((p) => Math.hypot(e.pos.x - p.x, e.pos.z - p.z) <= this.hitRange)) n++;
    }
    this.attackers = n;
    if (n > 0) this.hp = Math.max(0, this.hp - Math.min(n, 6) * this.dps * dt);
    // batas gerak: gerbang pertama yang belum terbuka
    let limit = this.length;
    this.waitingFor = null;
    for (const g of this.gates) {
      if (g.s >= this.s - 0.01 && !gateOpen(g.pointId)) {
        limit = Math.min(limit, g.s);
        this.waitingFor = g.pointId;
        break;
      }
    }
    const head = this.head;
    const pd = player ? Math.hypot(player.x - head.x, player.z - head.z) : 0;
    if (this.s >= limit - 0.01 && limit < this.length) this.status = 'gate';
    else if (n > 0) this.status = 'contact';
    else if (pd > this.leash) this.status = 'leash';
    else {
      this.status = 'moving';
      this.s = Math.min(limit, this.s + this.speed * dt);
    }
    if (this.s >= this.length - 0.01) {
      this.arrived = true;
      this.status = 'arrived';
    }
  }

  serialize() {
    return { s: this.s, hp: this.hp };
  }

  restore(d) {
    if (!d || typeof d !== 'object') return false;
    if (Number.isFinite(d.s)) this.s = Math.max(0, Math.min(this.length, d.s));
    if (Number.isFinite(d.hp)) this.hp = Math.max(0, Math.min(this.maxHp, d.hp));
    return true;
  }
}
