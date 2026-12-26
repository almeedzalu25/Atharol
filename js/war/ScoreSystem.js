/** Skor ala COD: poin per korban, headshot, jarak jauh, multi-kill, bonus base/gelombang. Logika murni (tanpa DOM). */
export const SCORE = {
  kill: { rifleman: 100, grenadier: 110, heavy: 150, sniper: 150 },
  headshot: 50,
  longshotDist: 70,
  longshot: 50,
  multiWindow: 3.5, // dtk antara korban agar dihitung beruntun
  multi: { 2: ['Double Kill', 100], 3: ['Triple Kill', 200], 4: ['Quad Kill', 300], 5: ['Gelombang Maut', 400] },
  source: { grenade: ['Granat EMP', 25], vehicle: ['Tabrak', 25], orbital: ['Tombak Orbital', 50], airstrike: ['Serangan Gunship', 40], heli: ['Dukungan Mech', 25], turret: ['Menara MG', 20], mortar: ['Mortir', 20] },
  base: 300,
  wave: 150,
  lastStand: 0,
};

const NAMES = { rifleman: 'Gerombolan', grenadier: 'Pelontar', heavy: 'Siege-Carapace', sniper: 'Shroud-Stalker', drone: 'Drone' };

export class ScoreSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.score = 0;
    this.kills = 0;
    this.headshots = 0;
    this.medals = 0;
    this.medalCount = {};
    this.multi = 0;
    this.multiT = 0;
    this.best = 0; // rekor multi-kill
  }

  update(dt) {
    if (this.multiT > 0) {
      this.multiT -= dt;
      if (this.multiT <= 0) this.multi = 0;
    }
  }

  _medal(res, name, pts) {
    res.medals.push({ name, pts });
    res.pts += pts;
    this.medals++;
    this.medalCount[name] = (this.medalCount[name] ?? 0) + 1;
  }

  /**
   * info: { type, head, src: 'gun'|'grenade'|'vehicle'|'orbital'|'airstrike'|'heli', dist }
   * Mengembalikan { pts, lines:[{text,pts}], medals:[{name,pts}] } dan menambah skor.
   */
  registerKill(info = {}) {
    const res = { pts: 0, lines: [], medals: [] };
    const base = SCORE.kill[info.type] ?? 100;
    res.pts += base;
    res.lines.push({ text: `Korban · ${NAMES[info.type] ?? 'Musuh'}`, pts: base });
    this.kills++;
    if (info.head && (info.src ?? 'gun') === 'gun') {
      res.pts += SCORE.headshot;
      res.lines.push({ text: 'Headshot', pts: SCORE.headshot });
      this.headshots++;
    }
    const src = SCORE.source[info.src];
    if (src) {
      res.pts += src[1];
      res.lines.push({ text: src[0], pts: src[1] });
    }
    if ((info.src ?? 'gun') === 'gun' && (info.dist ?? 0) >= SCORE.longshotDist) this._medal(res, 'Tembakan Jauh', SCORE.longshot);
    // multi-kill
    this.multi = this.multiT > 0 ? this.multi + 1 : 1;
    this.multiT = SCORE.multiWindow;
    this.best = Math.max(this.best, this.multi);
    const m = SCORE.multi[Math.min(5, this.multi)];
    if (this.multi >= 2 && m) this._medal(res, m[0], m[1]);
    this.score += res.pts;
    return res;
  }

  /** Bonus non-korban (base direbut, gelombang selesai). */
  bonus(pts, text) {
    this.score += pts;
    return { pts, lines: [{ text, pts }], medals: [] };
  }

  serialize() {
    return { score: this.score, kills: this.kills, headshots: this.headshots, medals: this.medals, best: this.best };
  }

  restore(d) {
    if (!d) return false;
    for (const k of ['score', 'kills', 'headshots', 'medals', 'best']) this[k] = Number.isFinite(d[k]) ? d[k] : 0;
    this.multi = 0;
    this.multiT = 0;
    return true;
  }
}
