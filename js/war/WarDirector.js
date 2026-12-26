import { CONFIG } from '../core/Config.js';
import { Convoy } from './Convoy.js';
import { GARRISON_TYPES, pickEnemyType } from '../ai/EnemyTypes.js';

const CAPTURE_SEC = 12; // detik bagi pemain untuk merebut titik sendirian
const RETAKE_SEC = 18; // detik bagi musuh (1 orang) untuk merebut titik
const SABOTAGE_SEC = 16; // detik memasang bahan peledak pada baterai sabotase (tanpa musuh di radius)
const LOG_MAX = 500;
const MILESTONE = 250; // catat tonggak setiap N korban

const newStats = () => ({
  kills: 0,
  byType: {},
  byBase: {},
  byWave: {},
  defenderKills: 0,
  waveKills: 0,
  spawnedWave: 0,
  spawnedDefenders: 0,
  basesCaptured: 0,
  basesLost: 0,
  damageTaken: 0,
  shotsFired: 0,
  hits: 0,
  headshots: 0,
  allyKills: 0,
  allyLost: 0,
  orbitalStrikes: 0,
  streaksUsed: 0,
  score: 0,
  medals: 0,
  orbitalKills: 0,
  log: [],
});

/**
 * Hybrid Warfare = dua sistem terpisah:
 *  - Enemy Waves: serangan bergelombang (juga serangan balik ke base milik pemain).
 *  - Territorial Warfare: base (titik wilayah). Tiap base punya kuota pasukan (`reserve`) yang keluar bertahap sebagai
 *    penjaga selama pemain dekat; base baru bisa direbut setelah kuota habis dan tidak ada musuh di dalam radiusnya.
 * Menang bila semua gelombang dipatahkan, SEMUA base dikuasai pemain, dan korban >= killTarget (bila ditetapkan).
 * Jumlah musuh aktif dibatasi (pool); total korban dilacak di `stats` (log statistik).
 */
export class WarDirector {
  constructor({ objectives, enemies, collision, rng = Math.random }) {
    this.cfg = objectives;
    this.enemies = enemies;
    this.collision = collision;
    this.rng = rng;
    this.callbacks = {}; // onBanner, onWin, onLose, onWaveClear, onPointChange
    this.reset();
  }

  reset() {
    this.phase = this.cfg.designate ? 'recon' : this.cfg.rescue ? 'rescue' : this.cfg.infiltrate ? 'infiltrate' : 'countdown'; // infiltrate | countdown | wave | between | waves_done | won | lost
    // tahap misi: infiltrate (sabotase diam-diam, tanpa gelombang) / defend (bertahan di base asal) -> attack (serbu semua base)
    this.stage = this.cfg.designate ? 'recon' : this.cfg.rescue ? 'rescue' : this.cfg.infiltrate ? 'infiltrate' : this.cfg.convoy ? 'escort' : (this.cfg.defendWaves ?? 0) > 0 ? 'defend' : 'attack';
    this.wave = 0;
    this.totalWaves = this.cfg.waves;
    this.timer = this.cfg.firstDelaySec ?? 12;
    this.toSpawn = 0;
    this.spawnT = 0;
    this.kills = 0;
    this.elapsed = 0;
    this.waveStartedAt = 0;
    this.stats = newStats();
    this.points = this.cfg.points.map((p) => {
      const progress = p.initial === 'player' ? 1 : p.initial === 'enemy' ? -1 : 0;
      return {
        locationId: p.locationId,
        center: [...p.center],
        radius: p.radius,
        progress,
        owner: p.initial ?? 'neutral',
        tier: p.tier ?? 1,
        reserve: p.reserve ?? 0,
        reserveMax: p.reserve ?? 0,
        kills: 0,
        spawnT: 0,
        activated: false,
        sabotage: !!p.sabotage,
        rescue: p.rescue ? { ...p.rescue } : null,
        hvt: p.hvt ? { name: p.hvt.name, ref: null, down: false } : null,
        timeLeft: p.rescue?.deadline ?? 0,
        lost: false,
        designate: !!p.designate,
        fuse: p.fuse ?? 0,
        fuseLeft: 0,
        planted: false,
        detonated: false,
      };
    });
    this.extractLeft = null;
    this.extractHold = false;
    this.enemies.clear();
    this.convoy = this.cfg.convoy ? new Convoy(this.cfg.convoy) : null;
    this._player = null;
    this._spawnGarrison();
  }

  /** Penjaga pos awal (opsional, `garrison` pada titik): berpatroli di sekitar titik sejak misi mulai. */
  _spawnGarrison() {
    for (const p of this.cfg.points) {
      const n = p.garrison ?? 0;
      if (!n) continue;
      const pt = this.points.find((x) => x.locationId === p.locationId);
      for (let i = 0; i < n; i++) this._spawnDefender(pt, GARRISON_TYPES[i % GARRISON_TYPES.length], false);
    }
  }

  _spawnDefender(pt, type = null, fromReserve = true) {
    const a = this.rng() * Math.PI * 2;
    const r = 3 + this.rng() * (pt.radius + 2);
    const x = pt.center[0] + Math.cos(a) * r;
    const z = pt.center[1] + Math.sin(a) * r;
    const tier = pt.tier ?? 1;
    const e = this.enemies.spawn({
      x,
      z,
      hp: CONFIG.ENEMY.baseHealth + 4 * (tier - 1),
      speed: 3.4,
      wave: tier,
      type: type ?? pickEnemyType(Math.max(2, tier), this.rng),
      garrison: true,
      baseId: pt.locationId,
      post: { x: pt.center[0], z: pt.center[1], r: pt.radius + 4 },
    });
    if (!e) return null;
    this.collision.resolve(e.pos, CONFIG.ENEMY.radius, CONFIG.ENEMY.height, 0.4);
    if (fromReserve) pt.reserve--;
    this.stats.spawnedDefenders++;
    return e;
  }

  get finished() {
    return this.phase === 'won' || this.phase === 'lost';
  }
  get wavesDone() {
    return this.phase === 'waves_done' || this.phase === 'won';
  }
  get killTarget() {
    return this.cfg.killTarget ?? 0;
  }
  get defendWaves() {
    return this.cfg.defendWaves ?? 0;
  }
  get homePoint() {
    return this.points.find((p) => p.locationId === this.cfg.homeBase) ?? null;
  }
  waveSize(n) {
    if (this.stage === 'defend') return (this.cfg.defendWaveBase ?? 12) + (this.cfg.waveGrow ?? 3) * n;
    return (this.cfg.waveBase ?? 5) + (this.cfg.waveGrow ?? 3) * n;
  }

  /** Total kuota pasukan base yang belum keluar. */
  get reserveLeft() {
    return this.points.reduce((s, p) => s + p.reserve, 0);
  }

  /** Tujuan musuh non-pemburu: serangan balik ke base milik pemain; bila tak ada, titik terdekat yang belum dikuasai musuh. */
  goalFor(enemy) {
    if (this.convoy && this.stage === 'escort' && !this.convoy.arrived) {
      const h = this.convoy.head;
      return { x: h.x, z: h.z };
    }
    let best = null;
    let bd = Infinity;
    for (const p of this.points) {
      if (p.owner !== 'player') continue;
      const d = Math.hypot(p.center[0] - enemy.pos.x, p.center[1] - enemy.pos.z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) {
      for (const p of this.points) {
        if (p.owner === 'enemy' && p.progress <= -1) continue;
        const d = Math.hypot(p.center[0] - enemy.pos.x, p.center[1] - enemy.pos.z);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
    }
    if (!best) return { x: 0, z: 0 };
    return { x: best.center[0], z: best.center[1] };
  }

  _banner(t, kind) {
    this.callbacks.onBanner?.(t, kind);
  }

  _log(ev, data = {}) {
    const log = this.stats.log;
    log.push({ t: Math.round(this.elapsed), ev, ...data });
    if (log.length > LOG_MAX) log.splice(0, log.length - LOG_MAX);
  }

  _startWave() {
    this.wave++;
    this.phase = 'wave';
    this.toSpawn = this.waveSize(this.wave);
    this.spawnT = 0;
    this.waveStartedAt = this.elapsed;
    this._log('wave_start', { wave: this.wave, size: this.toSpawn });
    const total = Math.max(this.totalWaves, this.wave);
    this._banner(this.stage === 'defend' ? `BERTAHAN — GELOMBANG ${this.wave} / ${this.defendWaves}` : `WAVE ${this.wave} / ${total}`, 'wave');
  }

  /** Titik muncul penyerang: dari base musuh/netral terdekat dengan pemain (min. 55 m); cadangan: tepi peta. */
  _spawnPos() {
    const pl = this._player;
    const outposts = this.points.filter((p) => p.owner !== 'player');
    const withDist = outposts.map((p) => ({ p, d: pl ? Math.hypot(p.center[0] - pl.x, p.center[1] - pl.z) : this.rng() * 100 }));
    withDist.sort((a, b) => a.d - b.d);
    const far = withDist.filter((o) => o.d >= 55);
    const pick = (far.length ? far : withDist).slice(0, 3);
    const order = pick.map((o) => [this.rng(), o.p]).sort((a, b) => a[0] - b[0]);
    const B = CONFIG.WORLD.halfBound - 10;
    for (const [, p] of order) {
      for (let k = 0; k < 4; k++) {
        const a = this.rng() * Math.PI * 2;
        const r = p.radius + 4 + this.rng() * 10;
        const x = Math.max(-B, Math.min(B, p.center[0] + Math.cos(a) * r));
        const z = Math.max(-B, Math.min(B, p.center[1] + Math.sin(a) * r));
        if (pl && Math.hypot(x - pl.x, z - pl.z) < 40) continue;
        return { x, z };
      }
    }
    const ang = this.rng() * Math.PI * 2;
    const r = B - 5;
    return { x: Math.cos(ang) * r, z: Math.sin(ang) * r };
  }

  _spawnOne() {
    const { x, z } = this._spawnPos();
    const allEnemyOwned = this.points.every((p) => p.owner === 'enemy');
    const hunter = allEnemyOwned || this.rng() < 0.4;
    const e = this.enemies.spawn({
      x,
      z,
      hp: CONFIG.ENEMY.baseHealth + Math.min(48, 4 * (this.wave - 1)),
      speed: Math.min(4.6, 3.2 + 0.18 * Math.min(this.wave, 8) + this.rng() * 0.5),
      wave: this.wave,
      hunter,
      type: pickEnemyType(this.wave, this.rng),
    });
    if (e) {
      this.collision.resolve(e.pos, CONFIG.ENEMY.radius, CONFIG.ENEMY.height, 0.4);
      this.stats.spawnedWave++;
    }
    return !!e;
  }

  /** Dipanggil saat musuh tewas. `en` (opsional) dipakai untuk statistik per tipe/base/gelombang. */
  registerKill(en = null) {
    this.kills++;
    const st = this.stats;
    st.kills++;
    if (en) {
      const t = en.type ?? 'rifleman';
      st.byType[t] = (st.byType[t] ?? 0) + 1;
      if (en.garrison) {
        st.defenderKills++;
        const k = en.baseId ?? '-';
        st.byBase[k] = (st.byBase[k] ?? 0) + 1;
        const pt = this.points.find((p) => p.locationId === en.baseId);
        if (pt) pt.kills++;
      } else {
        st.waveKills++;
        const w = en.wave ?? 0;
        st.byWave[w] = (st.byWave[w] ?? 0) + 1;
      }
    }
    if (this.kills % MILESTONE === 0) this._log('milestone', { kills: this.kills });
  }

  update(dt, { player, playerAlive = true }) {
    if (this.finished) return;
    this.elapsed += dt;
    this._player = player;
    this._updateBases(dt, player);
    this._tickRescue(dt);
    this._tickFuse(dt);
    this._checkExtract(dt, player, playerAlive);
    this._tickHvt(player);
    this._updateTerritory(dt, player, playerAlive);
    if (this.convoy) this._updateConvoy(dt, player);

    switch (this.phase) {
      case 'countdown':
      case 'between':
        this.timer -= dt;
        if (this.timer <= 0) this._startWave();
        break;
      case 'wave': {
        this.spawnT -= dt;
        const cap = this.cfg.waveActiveMax ?? Infinity;
        if (this.toSpawn > 0 && this.spawnT <= 0 && this.enemies.capacityLeft > 0 && this.enemies.aliveCount < cap) {
          if (this._spawnOne()) this.toSpawn--;
          this.spawnT = 0.5;
        }
        if (this.toSpawn <= 0 && this.enemies.aliveWaveCount === 0) {
          this.callbacks.onWaveClear?.(this.wave);
          this._log('wave_clear', { wave: this.wave, sec: Math.round(this.elapsed - this.waveStartedAt) });
          const quotaMet = this.kills >= this.killTarget;
          if (this.stage === 'defend' && this.wave >= this.defendWaves) {
            this.stage = 'attack';
            this.phase = 'between';
            this.timer = this.cfg.attackDelaySec ?? 40;
            this._log('stage_attack', { kills: this.kills });
            this._banner('FASE 1 SELESAI — FASE 2: SERBU SEMUA BASE MUSUH', 'ok');
            this.callbacks.onStageChange?.('attack');
          } else if (this.wave >= this.totalWaves && quotaMet) {
            this.phase = 'waves_done';
            this._banner('SEMUA GELOMBANG DIPATAHKAN — rebut & kuasai semua base', 'info');
          } else {
            this.phase = 'between';
            this.timer = this.cfg.betweenWavesSec ?? 14;
            this._banner(this.wave >= this.totalWaves ? `PASUKAN CADANGAN MUSUH DATANG — ${this.kills}/${this.killTarget} korban` : `WAVE ${this.wave} SELESAI`, 'ok');
          }
        }
        break;
      }
      default:
    }

    this._checkInfiltrateDone();
    this._checkRescueDone();
    this._checkReconDone();
    if (this.finished) return;
    if (this.convoy && this.convoy.hp <= 0) {
      this.phase = 'lost';
      this.callbacks.onLose?.('Konvoi hancur sebelum mencapai dermaga evakuasi.');
    } else if (this.convoy && this.convoy.arrived) {
      this.phase = 'won';
      this._log('won', { kills: this.kills, convoyHp: Math.round(this.convoy.hp) });
      this.callbacks.onWin?.();
    } else if (this.stage === 'defend' && this.homePoint && this.homePoint.owner !== 'player') {
      this.phase = 'lost';
      this.callbacks.onLose?.('Benteng utama jatuh ke tangan musuh.');
    } else if (this.points.every((p) => p.owner === 'enemy')) {
      this.phase = 'lost';
      this.callbacks.onLose?.('Seluruh base jatuh ke tangan musuh.');
    } else if (this.phase === 'waves_done' && !this.cfg.extract && this.points.every((p) => p.owner === 'player' || p.lost)) {
      this.phase = 'won';
      this._log('won', { kills: this.kills });
      this.callbacks.onWin?.();
    }
  }

  _updateConvoy(dt, player) {
    const c = this.convoy;
    const before = c.status;
    c.update(dt, {
      player,
      enemies: this.enemies.alive,
      gateOpen: (id) => this.points.find((p) => p.locationId === id)?.owner === 'player',
    });
    if (c.status !== before && c.status === 'gate') this._banner('KONVOI MENUNGGU — rebut titik di depan', 'info');
    if (c.status !== before && before === 'gate' && c.status === 'moving') this._banner('JALUR AMAN — KONVOI BERGERAK', 'ok');
  }

  /** Target bernilai tinggi: muncul saat pemain mendekat, 3x lebih tahan; tumbang = dicatat. */
  _tickHvt(player) {
    const act = this.cfg.activateRadius ?? 85;
    for (const p of this.points) {
      if (!p.hvt || p.hvt.down) continue;
      if (!p.hvt.ref) {
        if (!player || Math.hypot(player.x - p.center[0], player.z - p.center[1]) > act) continue;
        const e = this._spawnDefender(p, 'heavy', false);
        if (!e) continue;
        e.hp = e.maxHp = e.maxHp * 3;
        e.hvt = p.hvt.name;
        p.hvt.ref = e;
        this._banner(`TARGET: ${p.hvt.name}`, 'info');
      } else if (!p.hvt.ref.alive) {
        p.hvt.down = true;
        this._log('hvt_down', { base: p.locationId, name: p.hvt.name, kills: this.kills });
        this._banner(`TARGET TUMBANG: ${p.hvt.name}`, 'ok');
      }
    }
  }

  get hvtProgress() {
    const h = this.points.filter((p) => p.hvt);
    return { total: h.length, down: h.filter((p) => p.hvt.down).length };
  }

  /** Hitung mundur tenggat sandera; yang habis waktunya gugur. */
  _tickRescue(dt) {
    if (this.stage !== 'rescue') return;
    for (const p of this.points) {
      if (!p.rescue || p.owner === 'player' || p.lost) continue;
      p.timeLeft -= dt;
      if (p.timeLeft <= 0) {
        p.timeLeft = 0;
        p.lost = true;
        p.reserve = 0;
        this._log('hostage_lost', { base: p.locationId });
        this._banner('SANDERA GUGUR — TERLAMBAT', 'warn');
      }
    }
  }

  /** Ringkasan penyelamatan untuk HUD. */
  get rescueProgress() {
    const r = this.points.filter((p) => p.rescue);
    const open = r.filter((p) => p.owner !== 'player' && !p.lost);
    return {
      total: r.length,
      saved: r.filter((p) => p.owner === 'player').length,
      lost: r.filter((p) => p.lost).length,
      nextDeadline: open.length ? Math.min(...open.map((p) => p.timeLeft)) : null,
    };
  }

  _checkRescueDone() {
    if (this.stage !== 'rescue') return;
    const rp = this.rescueProgress;
    if (rp.lost > (this.cfg.maxLost ?? 1)) {
      this.phase = 'lost';
      this.callbacks.onLose?.('Terlalu banyak sandera gugur.');
      return;
    }
    if (rp.saved + rp.lost < rp.total) return;
    this.stage = 'attack';
    this.phase = 'between';
    this.timer = this.cfg.attackDelaySec ?? 40;
    this._log('stage_attack', { kills: this.kills, from: 'rescue', saved: rp.saved });
    this._banner(`PENYELAMATAN SELESAI (${rp.saved}/${rp.total}) — SERBU MARKAS PEMBERONTAK!`, 'ok');
    this.callbacks.onStageChange?.('attack');
  }

  /** Sumbu ledak bom terpasang; saat habis meledak (efek dan korban ditangani Game lewat onDetonate). */
  _tickFuse(dt) {
    for (const p of this.points) {
      if (!p.planted || p.detonated) continue;
      p.fuseLeft -= dt;
      if (p.fuseLeft > 0) continue;
      p.fuseLeft = 0;
      p.detonated = true;
      this._log('detonated', { base: p.locationId });
      this._banner('LEDAKAN!', 'ok');
      this.callbacks.onDetonate?.({ x: p.center[0], z: p.center[1], radius: this.cfg.blastRadius ?? 30, point: p });
    }
  }

  /** Tahap ekstraksi: setelah semua titik dikuasai, heli datang setelah extract.sec; pemain harus berada di LZ (titik rumah). */
  _checkExtract(dt, player, playerAlive) {
    const ex = this.cfg.extract;
    if (!ex) return;
    if (this.stage === 'attack' && this.points.every((p) => p.owner === 'player' || p.lost)) {
      this.stage = 'extract';
      this.extractLeft = ex.sec ?? 150;
      this._log('stage_extract', { kills: this.kills });
      this._banner('SEMUA BASE DIKUASAI — DROPSHIP EKSTRAKSI DALAM PERJALANAN. Pertahankan LZ!', 'wave');
      this.callbacks.onStageChange?.('extract');
      return;
    }
    if (this.stage !== 'extract') return;
    this.extractLeft = Math.max(0, this.extractLeft - dt);
    if (this.extractLeft > 0) return;
    const home = this.homePoint;
    const near = playerAlive && home && Math.hypot(player.x - home.center[0], player.z - home.center[1]) <= (ex.lzRadius ?? 45);
    if (near) {
      this.phase = 'won';
      this._log('won', { kills: this.kills, extracted: true });
      this.callbacks.onWin?.();
    } else if (!this.extractHold) {
      this.extractHold = true;
      this._banner('DROPSHIP EKSTRAKSI TIBA DI LZ — segera menuju titik penjemputan!', 'wave');
    }
  }

  get designateProgress() {
    const d = this.points.filter((p) => p.designate);
    return { total: d.length, done: d.filter((p) => p.owner === 'player').length };
  }

  _checkReconDone() {
    if (this.stage !== 'recon') return;
    const dp = this.designateProgress;
    if (dp.done < dp.total) return;
    this.stage = 'attack';
    this.phase = 'between';
    this.timer = this.cfg.attackDelaySec ?? 40;
    this._log('stage_attack', { kills: this.kills, from: 'recon' });
    this._banner('SEMUA SITUS PEMBINASA — SERBU PASUKAN YANG TERSISA!', 'ok');
    this.callbacks.onStageChange?.('attack');
  }

  /** Jumlah titik sabotase yang sudah diledakkan / total. */
  get sabotageProgress() {
    const sab = this.points.filter((p) => p.sabotage);
    return { done: sab.filter((p) => (p.fuse ? p.detonated : p.owner === 'player')).length, total: sab.length };
  }

  /** Semua baterai sabotase hancur -> peralihan dari infiltrasi ke serbuan terbuka. */
  _checkInfiltrateDone() {
    if (this.stage !== 'infiltrate') return;
    const sp = this.sabotageProgress;
    if (sp.total === 0 || sp.done < sp.total) return;
    this.stage = 'attack';
    this.phase = 'between';
    this.timer = this.cfg.attackDelaySec ?? 40;
    this._log('stage_attack', { kills: this.kills, from: 'infiltrate' });
    this._banner(this.cfg.infiltrateDoneBanner ?? 'SEMUA BATERAI AA HANCUR — DUKUNGAN UDARA AKTIF. SERBU BENTENG PUNCAK!', 'ok');
    this.callbacks.onStageChange?.('attack');
  }

  /** Penjaga keluar bertahap dari kuota base selama pemain dekat; kembali ke kuota bila pemain menjauh. */
  _updateBases(dt, player) {
    const act = this.cfg.activateRadius;
    if (!act || !player || this.stage === 'defend') return;
    const deact = this.cfg.deactivateRadius ?? act * 1.5;
    const defMax = this.cfg.defMaxPerBase ?? 8;
    // masa aman di awal: belum ada penjaga keluar; lalu batas penjaga aktif naik bertahap
    const safe = this.cfg.safeSec ?? 0;
    const glob = this.elapsed < safe ? 0 : this.elapsed < safe + (this.cfg.rampSec ?? 0) ? (this.cfg.defStartMax ?? 6) : (this.cfg.defGlobalMax ?? 20);
    const alive = new Map();
    let total = 0;
    for (const e of this.enemies.pool) {
      if (!e.alive || !e.garrison || !e.baseId) continue;
      alive.set(e.baseId, (alive.get(e.baseId) ?? 0) + 1);
      total++;
    }
    for (const p of this.points) {
      p.spawnT -= dt;
      if (p.owner === 'player') continue;
      const d = Math.hypot(player.x - p.center[0], player.z - p.center[1]);
      let n = alive.get(p.locationId) ?? 0;
      if (d > deact) {
        if (n > 0) {
          for (const e of this.enemies.pool) {
            if (e.alive && e.garrison && e.baseId === p.locationId) {
              this.enemies.despawn(e);
              p.reserve++;
              total--;
            }
          }
        }
        continue;
      }
      if (d < act && p.reserve > 0 && p.spawnT <= 0 && n < defMax && total < glob && this.enemies.capacityLeft > 0) {
        if (!p.activated) {
          p.activated = true;
          this._log('base_contact', { base: p.locationId, reserve: p.reserve });
        }
        if (this._spawnDefender(p)) {
          n++;
          total++;
        }
        p.spawnT = 0.6;
      }
    }
  }

  _updateTerritory(dt, player, playerAlive) {
    const alive = this.enemies.alive;
    for (const p of this.points) {
      if (this.stage === 'defend' && p.locationId !== this.cfg.homeBase) continue; // base lain tak bisa diubah saat bertahan
      if (p.planted || (p.designate && p.owner === 'player')) continue; // sudah selesai, tidak bisa berubah lagi
      if (p.lost) continue; // sandera gugur: titik tidak bisa diubah lagi
      if (this.stage === 'recon' && !p.designate) continue; // saat pengintaian hanya situs yang harus dipandu
      if (this.stage === 'rescue' && !p.rescue) continue; // saat penyelamatan hanya titik sandera yang bisa diubah
      if (this.stage === 'infiltrate' && !p.sabotage) continue; // saat infiltrasi hanya baterai sabotase yang bisa diubah
      const pIn = playerAlive && Math.hypot(player.x - p.center[0], player.z - p.center[1]) < p.radius;
      let eIn = 0;
      for (const e of alive) if (Math.hypot(e.pos.x - p.center[0], e.pos.z - p.center[1]) < p.radius) eIn++;
      const before = p.owner;
      if (p.designate && p.owner !== 'player') {
        // pemanduan: amati situs dari jarak 55-170 m dengan situs di tengah pandangan selama designateSec
        const dx = p.center[0] - player.x;
        const dz = p.center[1] - player.z;
        const dist = Math.hypot(dx, dz);
        const fx = -Math.sin(player.yaw ?? 0);
        const fz = -Math.cos(player.yaw ?? 0);
        const cosA = dist > 0 ? (dx * fx + dz * fz) / dist : 0;
        const seen = playerAlive && dist >= (this.cfg.designateMin ?? 55) && dist <= (this.cfg.designateMax ?? 170) && cosA >= Math.cos(this.cfg.designateAngle ?? 0.35);
        p.watching = seen;
        if (seen) p.progress += (2 * dt) / (this.cfg.designateSec ?? 6);
        else p.progress -= dt / 10;
      } else if (p.rescue && p.owner !== 'player') {
        // penyelamatan: berdiri di titik sandera tanpa musuh di radius selama rescueSec
        if (pIn && eIn === 0) p.progress += (2 * dt) / (this.cfg.rescueSec ?? 8);
        else if (eIn > 0 && !pIn) p.progress -= (dt / RETAKE_SEC) * Math.min(eIn, 3);
      } else if (p.sabotage && p.owner !== 'player') {
        // sabotase: cukup berdiri di baterai tanpa musuh di radius, kuota pasukan tidak menghalangi
        if (pIn && eIn === 0) p.progress += (2 * dt) / (this.cfg.sabotageSec ?? SABOTAGE_SEC); // dari -1 ke 1 dalam sabotageSec
        else if (eIn > 0 && !pIn) p.progress -= (dt / RETAKE_SEC) * Math.min(eIn, 3);
      } else if (pIn && eIn === 0 && p.reserve <= 0) p.progress += dt / CAPTURE_SEC;
      else if (eIn > 0 && !pIn) p.progress -= (dt / RETAKE_SEC) * Math.min(eIn, 3);
      p.progress = Math.max(-1, Math.min(1, p.progress));
      if (p.owner === 'player' && p.progress <= 0) p.owner = 'neutral';
      if (p.owner === 'enemy' && p.progress >= 0) p.owner = 'neutral';
      if (p.progress >= 1) p.owner = 'player';
      if (p.progress <= -1) p.owner = 'enemy';
      if (p.owner !== before) {
        if (p.owner === 'player') {
          if (p.rescue) this._banner('SANDERA DISELAMATKAN', 'ok');
          if (p.designate) {
            p.reserve = 0;
            this._banner('TARGET TERPANDU — SERANGAN GUNSHIP MENGHANTAM', 'ok');
            this.callbacks.onDesignate?.({ x: p.center[0], z: p.center[1], radius: p.radius, point: p });
            for (const e of this.enemies.pool) if (e.alive && e.garrison && e.baseId === p.locationId) e.baseId = null;
          }
          if (p.fuse && !p.planted) {
            p.planted = true;
            p.fuseLeft = p.fuse;
            this._banner(`BOM TERPASANG — MENJAUH! Meledak ${p.fuse} detik`, 'wave');
          }
          if (p.sabotage || p.rescue) {
            p.reserve = 0;
            for (const e of this.enemies.pool) if (e.alive && e.garrison && e.baseId === p.locationId) e.baseId = null;
          }
          this.stats.basesCaptured++;
          this._log('base_captured', { base: p.locationId, kills: this.kills });
        } else if (before === 'player') {
          this.stats.basesLost++;
          // base yang direbut kembali musuh diduduki pasukan baru yang harus disapu lagi
          p.reserve = Math.max(p.reserve, this.cfg.recapReserve ?? 0);
          p.reserveMax = Math.max(p.reserveMax, p.reserve);
          p.activated = false;
          this._log('base_lost', { base: p.locationId });
        }
        this.callbacks.onPointChange?.(p, before);
      }
    }
  }

  /** Base terdekat dengan pemain, untuk HUD. */
  nearestPoints(pos, n = 4) {
    const dist = (p) => Math.hypot(p.center[0] - pos.x, p.center[1] - pos.z);
    return [...this.points].sort((a, b) => dist(a) - dist(b)).slice(0, n);
  }

  /** Statistik misi dalam bentuk JSON siap simpan / ekspor. */
  statsSnapshot() {
    const held = this.points.filter((p) => p.owner === 'player').length;
    return {
      version: 1,
      createdAt: new Date().toISOString(),
      phase: this.phase,
      seconds: Math.round(this.elapsed),
      wave: this.wave,
      totalWaves: this.totalWaves,
      killTarget: this.killTarget,
      kills: this.kills,
      basesHeld: held,
      basesTotal: this.points.length,
      reserveLeft: this.reserveLeft,
      ...this.stats,
      bases: this.points.map((p) => ({ id: p.locationId, owner: p.owner, tier: p.tier, reserveMax: p.reserveMax, reserveLeft: p.reserve, kills: p.kills })),
    };
  }

  serialize() {
    return {
      phase: this.phase,
      stage: this.stage,
      wave: this.wave,
      timer: this.timer,
      toSpawn: this.toSpawn,
      kills: this.kills,
      elapsed: this.elapsed,
      points: this.points.map((p) => ({ fuseLeft: p.fuseLeft, planted: p.planted, detonated: p.detonated, hvtDown: p.hvt?.down ?? false, timeLeft: p.timeLeft, lost: p.lost, locationId: p.locationId, progress: p.progress, owner: p.owner, reserve: p.reserve, reserveMax: p.reserveMax, kills: p.kills })),
      enemies: this.enemies.serialize(),
      stats: this.stats,
      convoy: this.convoy?.serialize() ?? null,
      extractLeft: this.extractLeft,
    };
  }

  restore(s) {
    if (!s || typeof s !== 'object') return false;
    const phases = ['recon', 'rescue', 'infiltrate', 'countdown', 'wave', 'between', 'waves_done', 'won', 'lost'];
    if (!phases.includes(s.phase)) return false;
    this.phase = s.phase;
    this.stage = ['defend', 'attack', 'infiltrate', 'escort', 'rescue', 'recon', 'extract'].includes(s.stage) ? s.stage : 'attack';
    this.wave = Number.isInteger(s.wave) ? s.wave : 0;
    this.timer = Number.isFinite(s.timer) ? s.timer : 10;
    this.toSpawn = Number.isInteger(s.toSpawn) ? s.toSpawn : 0;
    this.kills = Number.isInteger(s.kills) ? s.kills : 0;
    this.elapsed = Number.isFinite(s.elapsed) ? s.elapsed : 0;
    for (const sp of s.points ?? []) {
      const p = this.points.find((x) => x.locationId === sp.locationId);
      if (p && Number.isFinite(sp.progress) && ['player', 'enemy', 'neutral'].includes(sp.owner)) {
        p.progress = Math.max(-1, Math.min(1, sp.progress));
        p.owner = sp.owner;
        if (Number.isFinite(sp.reserve)) p.reserve = Math.max(0, sp.reserve);
        if (Number.isFinite(sp.reserveMax)) p.reserveMax = sp.reserveMax;
        if (Number.isFinite(sp.kills)) p.kills = sp.kills;
        if (Number.isFinite(sp.timeLeft)) p.timeLeft = sp.timeLeft;
        if (typeof sp.lost === 'boolean') p.lost = sp.lost;
        if (p.hvt && sp.hvtDown === true) p.hvt.down = true;
        if (Number.isFinite(sp.fuseLeft)) p.fuseLeft = sp.fuseLeft;
        if (typeof sp.planted === 'boolean') p.planted = sp.planted;
        if (typeof sp.detonated === 'boolean') p.detonated = sp.detonated;
      }
    }
    if (s.stats && typeof s.stats === 'object') this.stats = { ...newStats(), ...s.stats, log: Array.isArray(s.stats.log) ? s.stats.log.slice(-LOG_MAX) : [] };
    this.convoy?.restore(s.convoy);
    this.extractLeft = Number.isFinite(s.extractLeft) ? s.extractLeft : null;
    this.enemies.restore(s.enemies);
    if (this.phase === 'wave' && this.toSpawn === 0 && this.enemies.aliveWaveCount === 0) this.phase = 'between';
    return true;
  }
}
