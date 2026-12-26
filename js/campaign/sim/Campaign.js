// Operasi, waktu, reaksi Delerath, dan hasil pertempuran. Semua keputusan acak = hash(seed, ...). Tanpa Math.random.
import { BAL } from './BalanceConfig.js';
import { hashAll, rngFor } from '../planet/Rng.js';
import { DELERATH, MAXETAR, addLog, bfs, frontInfo, heldCount, heldShare, worldOf } from './State.js';
import { baseLossFrac, cleanAlloc, corridorNeeded, corridorOpen, phaseOdds, previewOdds, checklist, shipNeed, trueStrength } from './Odds.js';

const sectorOf = (st, id) => worldOf(st).sectors[id];
const fail = (reason, extra = {}) => ({ ok: false, reason, ...extra });

export function commandCost(st, id) {
  const s = sectorOf(st, id);
  return s.athol >= 2 || s.hqHops <= BAL.ops.strategicHqHops ? BAL.ops.costStrategic : BAL.ops.costNormal;
}
export const commandUsed = (st) => st.ops.reduce((a, o) => a + o.command, 0);
export const commandFree = (st) => BAL.ops.commandCapacity - commandUsed(st);

export function atholCost(alloc) {
  return (alloc.ew ? BAL.costs.ewAthol : 0) + (alloc.calibrate ? BAL.costs.calibrationAthol : 0);
}

/** Pemeriksaan umum sebelum operasi diluncurkan (tanpa mengubah keadaan). */
export function canTarget(st, id, type) {
  if (st.result) return 'Kampanye sudah selesai.';
  if (!Number.isInteger(id) || id < 0 || id >= st.owner.length) return 'Sektor tidak dikenal.';
  if (st.owner[id] === MAXETAR) return 'Sektor sudah dikuasai Maxetar.';
  if (st.ops.some((o) => o.sector === id)) return 'Sudah ada operasi di sektor ini.';
  const reach = frontInfo(st).reach[id];
  const max = type === 'recon' ? BAL.ops.reconMaxHops : BAL.ops.assaultMaxHops;
  if (reach < 0 || reach > max) return 'Di luar jangkauan: rebut dulu sektor yang lebih dekat.';
  if (commandFree(st) < (type === 'recon' || type === 'corridor' ? 1 : commandCost(st, id))) return 'Komando penuh: tunggu operasi lain selesai.';
  return null;
}

/**
 * Luncurkan operasi ('recon' | 'corridor' | 'assault'). Serbuan yang syaratnya belum terpenuhi hanya jalan bila
 * `acceptRisk` true (layar konfirmasi).
 */
export function launchOperation(st, { type, sector: id, alloc = {}, acceptRisk = false }) {
  if (!['recon', 'corridor', 'assault'].includes(type)) return fail('Jenis operasi tidak dikenal.');
  const why = canTarget(st, id, type);
  if (why) return fail(why);
  const s = sectorOf(st, id);
  const a = cleanAlloc(alloc);
  if (type === 'recon') {
    if (st.intel[id] >= 2) return fail('Intelijen sudah lengkap.');
    Object.assign(a, { personnel: 500, vehicles: 20, ships: 4, ew: false, support: 0, calibrate: false });
  }
  if (type === 'corridor') {
    if (!corridorNeeded(s)) return fail('Sektor ini tidak butuh pembukaan koridor.');
    if (corridorOpen(st, id)) return fail('Koridor masih terbuka.');
    a.personnel = 0;
    a.ew = false;
    a.support = 0;
    a.calibrate = false;
    if (a.ships <= 0) a.ships = Math.ceil(shipNeed(s) * 1.25);
    if (a.vehicles <= 0) a.vehicles = 200 + 200 * s.wings;
  }
  if (a.personnel > st.pool.personnel || a.vehicles > st.pool.vehicles || a.ships > st.pool.ships) return fail('Pool pasukan tidak cukup.');
  if (type === 'assault' && a.personnel <= 0) return fail('Alokasikan personel terlebih dahulu.');
  const athol = atholCost(a);
  if (athol > st.athol) return fail('Stok Athol tidak cukup.');
  let preview = null;
  if (type === 'assault') {
    preview = previewOdds(st, id, a);
    const unmet = checklist(st, id, a).filter((c) => !c.ok);
    if (unmet.length && !acceptRisk) return fail('Syarat belum terpenuhi.', { needsConfirm: true, unmet, preview });
  }

  const supplyHops = frontInfo(st).reach[id];
  const days =
    type === 'recon' ? BAL.ops.reconDays : type === 'corridor' ? BAL.ops.corridorDays : BAL.ops.assaultDays + Math.max(0, supplyHops - 1) * 2 + (s.island ? BAL.ops.eta.islandExtra : 0) + (a.ew || a.support === 2 ? BAL.ops.eta.packageExtra : 0);
  st.attempts[id]++;
  const op = {
    id: st.nextId++,
    type,
    sector: id,
    alloc: a,
    start: st.day,
    end: st.day + days,
    attempt: st.attempts[id],
    command: type === 'assault' ? commandCost(st, id) : 1,
    // peluang dibekukan saat peluncuran, memakai kekuatan musuh yang sebenarnya
    phases: type === 'assault' ? phaseOdds(st, id, a, trueStrength(st, id).personnel).phases : null,
  };
  st.pool.personnel -= a.personnel;
  st.pool.vehicles -= a.vehicles;
  st.pool.ships -= a.ships;
  st.athol -= athol;
  st.ops.push(op);
  addLog(st, 'op_start', { s: id, op: type, days });
  return { ok: true, op, preview };
}

/** Generator deterministik untuk satu operasi: hash(seed, sektor, percobaan, alokasi, hari peluncuran). */
export function opRng(seed, op) {
  const a = op.alloc;
  return rngFor(seed, 'op', op.type, op.sector, op.attempt, hashAll(a.personnel, a.vehicles, a.ships, a.ew, a.support, a.calibrate), op.start);
}

function applyMaxetarLoss(st, personnel, vehicles, ships) {
  st.losses.maxetar.personnel += personnel;
  st.losses.maxetar.vehicles += vehicles;
  st.losses.maxetar.ships += ships;
  st.recoverable += Math.round(personnel * 0.35);
}

function returnForces(st, a, frac, extraKeep = 0) {
  const lp = Math.min(a.personnel, Math.round(a.personnel * frac));
  const lv = Math.min(a.vehicles, Math.round(a.vehicles * frac * 0.8));
  const ls = Math.min(a.ships, Math.floor(a.ships * frac * 0.1));
  applyMaxetarLoss(st, lp, lv, ls);
  const keep = Math.min(extraKeep, a.personnel - lp);
  st.pool.personnel += a.personnel - lp - keep;
  st.pool.vehicles += a.vehicles - lv;
  st.pool.ships += a.ships - ls;
  return { personnel: lp, vehicles: lv, ships: ls, keep };
}

function delerathLoss(st, personnel, vehicles = 0, ships = 0) {
  st.losses.delerath.personnel += Math.round(personnel);
  st.losses.delerath.vehicles += Math.round(vehicles);
  st.losses.delerath.ships += ships;
}

/** Sektor berpindah ke Maxetar: bonus Athol, bonus tetangga, dan reaksi Delerath. */
function capture(st, id, rng) {
  const world = worldOf(st);
  const s = world.sectors[id];
  st.owner[id] = MAXETAR;
  st.intel[id] = 2;
  st.lastCapture = st.day;
  for (const t of world.neighbors[id]) if (!st.owner[t]) {
    st.intel[t] = Math.max(st.intel[t], 1);
    st.bonusUntil[t] = st.day + BAL.ops.neighborBonusDays;
  }
  if (s.hq) addLog(st, 'hq_destroyed', { s: id });
  if (s.athol > 0) {
    let gain = BAL.athol.captureYield * s.athol;
    if (s.athol >= 2) {
      // dilema salvage vs denial
      const r = rngFor(st.seed, 'react', id, st.day);
      if (r.chance(BAL.reaction.denialChance)) {
        gain = Math.round(gain * BAL.athol.denialYieldMul);
        addLog(st, 'denial', { s: id });
      } else {
        const unit = s.orbit && r.chance(0.5) ? 'Bor-Zeth' : 'Dren-Kov';
        scheduleDefense(st, id, unit, r.int(BAL.reaction.delayMin, BAL.reaction.delayMax), r.range(BAL.reaction.strengthMin, BAL.reaction.strengthMax), 'athol');
      }
    }
    st.athol += gain;
    st.atholProduced += gain;
  }
}

export function scheduleDefense(st, id, unit, delay, strengthFrac, trigger) {
  if (st.defenses.some((d) => d.sector === id)) return null;
  const s = sectorOf(st, id);
  const base = s.garrison || Math.round(BAL.canon.delerathPersonnel / 1749);
  const strength = Math.round(Math.min(base * strengthFrac, st.delerathReserve + base * 0.25));
  const d = { id: st.nextId++, sector: id, unit, due: st.day + delay, strength, trigger };
  st.defenses.push(d);
  addLog(st, 'counter_warn', { s: id, unit, due: d.due, trigger });
  return d;
}

/** Personel pertahanan yang tersedia untuk satu sektor yang diserang balik. */
export function defenderStrength(st, id, reinforce = 0) {
  const s = sectorOf(st, id);
  const fixed = s.pocket >= 0 ? BAL.canon.maxetarGarrison * (1 - BAL.pool.garrisonDeployable) / worldOf(st).maxetarCount : 0;
  return Math.round(st.hold[id] + fixed + reinforce);
}

export function recommendedReinforce(st, defense) {
  const gap = defense.strength * BAL.reaction.autoReinforceRatio - defenderStrength(st, defense.sector);
  return Math.max(0, Math.min(Math.floor(st.pool.personnel * 0.1), Math.ceil(gap / 1000) * 1000));
}

export function defenseOdds(st, defense, reinforce = 0) {
  const ratio = (defenderStrength(st, defense.sector, reinforce) * 1.6) / Math.max(1, defense.strength);
  return Math.max(0.05, Math.min(0.95, 0.1 + 0.85 * (1 - Math.exp(-1.2 * ratio))));
}

function loseSector(st, id) {
  st.owner[id] = DELERATH;
  st.hold[id] = 0;
  st.strengthMul[id] = Math.max(0.3, st.strengthMul[id] * 0.6);
  st.bonusUntil[id] = 0;
  st.corridorUntil[id] = 0;
  addLog(st, 'sector_lost', { s: id });
}

/** Selesaikan satu serangan balik lewat simulasi. `reinforce` = personel tambahan dari pool. */
export function resolveDefense(st, defenseId, reinforce) {
  const d = st.defenses.find((x) => x.id === defenseId);
  if (!d) return fail('Serangan balik tidak ditemukan.');
  if (reinforce === undefined) reinforce = recommendedReinforce(st, d);
  const add = Math.max(0, Math.min(st.pool.personnel, Math.floor(reinforce || 0)));
  if (!st.owner[d.sector]) {
    st.defenses = st.defenses.filter((x) => x !== d);
    return fail('Sektor sudah tidak dikuasai.');
  }
  const p = defenseOdds(st, d, add);
  const r = rngFor(st.seed, 'def', d.sector, d.id, d.due, add);
  const won = r() < p;
  const committed = defenderStrength(st, d.sector, add);
  const lp = Math.round(Math.min(committed, d.strength * (won ? 0.12 : 0.3)));
  applyMaxetarLoss(st, Math.min(lp, st.hold[d.sector] + add), Math.round(lp * 0.03), 0);
  const fromHold = Math.min(st.hold[d.sector], lp);
  st.hold[d.sector] -= fromHold;
  const reinfLoss = Math.min(add, lp - fromHold);
  st.pool.personnel -= reinfLoss;
  const dl = d.strength * (won ? 0.75 : 0.25);
  delerathLoss(st, dl, dl * 0.045);
  st.delerathReserve = Math.max(0, st.delerathReserve - Math.round(dl));
  st.defenses = st.defenses.filter((x) => x !== d);
  addLog(st, won ? 'defense_won' : 'defense_lost', { s: d.sector, unit: d.unit, p: Math.round(p * 100) });
  if (!won) loseSector(st, d.sector);
  checkEnd(st);
  return { ok: true, won, p, losses: lp };
}

function resolveOperation(st, op) {
  const world = worldOf(st);
  const s = world.sectors[op.sector];
  const r = opRng(st.seed, op);
  const a = op.alloc;
  const id = op.sector;

  if (op.type === 'recon') {
    const ok = r() < 0.92;
    returnForces(st, a, ok ? 0.01 : 0.08);
    if (ok) st.intel[id] = Math.min(2, st.intel[id] + 1);
    addLog(st, ok ? 'recon_ok' : 'recon_fail', { s: id });
    return { op, ok };
  }
  if (op.type === 'corridor') {
    const frac = Math.min(1.5, a.ships / shipNeed(s));
    const p = Math.max(0.1, Math.min(0.95, 0.2 + 0.55 * frac + (a.vehicles >= 200 * s.wings ? 0.05 : 0) - (s.orbit ? 0.07 : 0) + (st.bonusUntil[id] > op.start ? 0.08 : 0)));
    const ok = r() < p;
    const loss = returnForces(st, a, ok ? 0.04 : 0.18);
    delerathLoss(st, 0, ok ? 120 * (s.wings + 1) : 30);
    if (ok) st.corridorUntil[id] = st.day + BAL.ops.corridorOpenDays;
    addLog(st, ok ? 'corridor_ok' : 'corridor_fail', { s: id, lv: loss.vehicles, ls: loss.ships });
    return { op, ok };
  }

  if (st.owner[id] === MAXETAR) {
    returnForces(st, a, 0);
    addLog(st, 'op_cancel', { s: id });
    return { op, ok: false };
  }
  const real = trueStrength(st, id);
  const rolls = op.phases.map(() => r());
  const failed = rolls.findIndex((u, i) => u >= op.phases[i]);
  const ratio = a.personnel / Math.max(1, real.personnel * BAL.archetype[s.archetype].minRatio);
  const lossBase = baseLossFrac(st, id, a, ratio);
  let outcome;
  if (failed < 0) outcome = r() < Math.max(0.15, Math.min(0.9, 0.35 + 0.35 * ratio)) ? 'penuh' : 'berat';
  else if (failed === 2 && (rolls[2] - op.phases[2]) / (1 - op.phases[2]) > 0.45) outcome = 'telak';
  else outcome = 'tertahan';
  const frac = Math.min(BAL.losses.maxFrac, lossBase * BAL.losses.outcome[outcome]);
  const success = failed < 0;
  const loss = returnForces(st, a, frac, success ? BAL.pool.holdPersonnel : 0);

  if (success) {
    delerathLoss(st, real.personnel, real.vehicles, s.orbit ? 2 : 0);
    st.hold[id] = loss.keep;
    addLog(st, 'op_win', { s: id, outcome, lp: loss.personnel, lv: loss.vehicles, ls: loss.ships, ew: a.ew });
    capture(st, id, r);
  } else {
    const hurt = outcome === 'telak' ? 0.03 : 0.1;
    delerathLoss(st, real.personnel * hurt, real.vehicles * hurt);
    st.strengthMul[id] *= 1 - hurt;
    const add = Math.min(st.delerathReserve, Math.round(real.personnel * BAL.reaction.reinforceAfterFail));
    st.delerathReserve -= add;
    st.strengthMul[id] += add / s.garrison;
    addLog(st, outcome === 'telak' ? 'op_rout' : 'op_stall', { s: id, phase: failed, lp: loss.personnel, lv: loss.vehicles, ls: loss.ships });
    if (outcome === 'telak' && r() < BAL.reaction.telakPressChance) {
      const targets = world.neighbors[id].filter((t) => st.owner[t] === MAXETAR && !world.sectors[t].hub);
      if (targets.length) scheduleDefense(st, r.pick(targets), 'Dren-Kov', BAL.reaction.telakDelay, 0.5, 'rout');
    }
  }
  return { op, ok: success, outcome, phaseFailed: failed, losses: loss };
}

/** Kelompok kecil yang terputus, bermoral habis, dan berbatasan dengan Maxetar menyerah. */
function surrenderIsolated(st, linked) {
  const world = worldOf(st);
  const seen = new Set();
  for (let i = 0; i < st.owner.length; i++) {
    if (st.owner[i] || linked[i] >= 0 || seen.has(i)) continue;
    const group = [i];
    seen.add(i);
    for (let h = 0; h < group.length; h++) for (const t of world.neighbors[group[h]]) if (!st.owner[t] && !seen.has(t)) {
      seen.add(t);
      group.push(t);
    }
    const spent = group.every((s) => st.strengthMul[s] <= BAL.reaction.isolationFloor + 1e-6);
    const touched = group.some((s) => world.neighbors[s].some((t) => st.owner[t]));
    if (group.length > BAL.reaction.surrenderMaxSize || !spent || !touched || group.some((s) => st.ops.some((o) => o.sector === s))) continue;
    for (const s of group) {
      st.owner[s] = MAXETAR;
      st.intel[s] = 2;
      delerathLoss(st, trueStrength(st, s).personnel);
    }
    st.lastCapture = st.day;
    addLog(st, 'surrender', { s: group[0], n: group.length });
  }
}

function dailyUpkeep(st) {
  const world = worldOf(st);
  const P = BAL.pool;
  const C = BAL.canon;
  // gelombang bantuan terjadwal
  while (st.reliefDone < P.reliefTranches && st.day >= (st.reliefDone + 1) * P.reliefEveryDays) {
    st.reliefDone++;
    const p = Math.round((C.reliefPersonnel * (1 - P.reliefFirstShare)) / P.reliefTranches);
    st.pool.personnel += p;
    st.pool.vehicles += Math.round((C.reliefVehicles * (1 - P.reliefFirstShare)) / P.reliefTranches);
    addLog(st, 'relief', { n: st.reliefDone, lp: p });
  }
  // produksi Athol dan pemulihan
  let rich = 0;
  let consolidated = 0;
  for (const s of world.sectors) if (st.owner[s.id]) {
    rich += s.athol;
    if (st.hold[s.id] > 0) consolidated++;
  }
  const gain = rich * BAL.athol.perRichnessPerDay;
  st.athol += gain;
  st.atholProduced += gain;
  const rec = Math.min(st.recoverable, consolidated * P.recoveryPerSectorPerDay);
  st.recoverable -= rec;
  st.pool.personnel += rec;
  // garnisun Delerath yang terputus dari komando pusat melemah
  if (st.day % BAL.reaction.isolationDecayEveryDays === 0 && !st.owner[world.hq]) {
    const linked = bfs(world, [world.hq], (t) => st.owner[t] === DELERATH);
    for (let i = 0; i < st.owner.length; i++) if (!st.owner[i] && linked[i] < 0) st.strengthMul[i] = Math.max(BAL.reaction.isolationFloor, st.strengthMul[i] * BAL.reaction.isolationDecay);
    surrenderIsolated(st, linked);
  }
  // peristiwa berpicu: tekanan politik pusat
  if (st.day - st.lastCapture === 20) addLog(st, 'politics', {});
}

export function checkEnd(st) {
  if (st.result) return st.result;
  const world = worldOf(st);
  if (st.owner[world.hq] === MAXETAR || heldShare(st) >= BAL.win.landShare) st.result = 'won';
  else {
    const pocketHeld = world.sectors.some((s) => s.pocket >= 0 && st.owner[s.id]);
    const inField = st.ops.reduce((a, o) => a + o.alloc.personnel, 0);
    if (!pocketHeld || st.pool.personnel + inField < BAL.pool.loseBelowPersonnel) st.result = 'lost';
  }
  if (st.result) addLog(st, st.result === 'won' ? 'campaign_won' : 'campaign_lost', {});
  return st.result;
}

/** Serangan balik yang sudah jatuh tempo (waktu berhenti sampai diselesaikan). */
export const dueDefenses = (st) => st.defenses.filter((d) => d.due <= st.day);

/**
 * Majukan `days` hari. Berhenti lebih awal bila ada serangan balik jatuh tempo (agar pemain bisa memilih).
 * Bila sudah ada serangan jatuh tempo saat dipanggil, serangan itu diselesaikan otomatis dulu.
 */
export function advanceDays(st, days) {
  const events = [];
  for (const d of dueDefenses(st)) events.push({ type: 'defense', ...resolveDefense(st, d.id) });
  let passed = 0;
  while (passed < days && !st.result) {
    st.day++;
    passed++;
    dailyUpkeep(st);
    const due = st.ops.filter((o) => o.end <= st.day).sort((a, b) => a.end - b.end || a.id - b.id);
    for (const op of due) {
      st.ops = st.ops.filter((o) => o !== op);
      events.push({ type: 'op', ...resolveOperation(st, op) });
      checkEnd(st);
    }
    checkEnd(st);
    if (dueDefenses(st).length) break;
  }
  return { passed, events, due: dueDefenses(st) };
}

/** Majukan sampai operasi/serangan berikutnya jatuh tempo. */
export function advanceToNext(st) {
  const next = Math.min(...st.ops.map((o) => o.end), ...st.defenses.map((d) => d.due));
  return advanceDays(st, Number.isFinite(next) ? Math.max(1, next - st.day) : 3);
}

export function repairFleet(st) {
  if (st.athol < BAL.costs.repairAthol) return fail('Stok Athol tidak cukup.');
  const n = Math.min(BAL.costs.repairShips, st.losses.maxetar.ships);
  if (n <= 0) return fail('Tidak ada kapal yang perlu diperbaiki.');
  st.athol -= BAL.costs.repairAthol;
  st.pool.ships += n;
  st.losses.maxetar.ships -= n;
  addLog(st, 'repair', { ls: n });
  return { ok: true, ships: n };
}

// ---- Hasil pertempuran FPS ----
/**
 * Terapkan hasil pertempuran yang dimainkan langsung. Kerugian dihitung dari statistik nyata.
 * `stats` = WarDirector.statsSnapshot(); `defenseId` diisi untuk misi pertahanan.
 */
export function applyBattle(st, { sector: id, won, stats = {}, defenseId = null }) {
  const s = sectorOf(st, id);
  const L = BAL.losses;
  const ally = stats.allyLost ?? 0;
  const dmg = stats.damageTaken ?? 0;
  const lp = Math.min(st.pool.personnel, Math.round(ally * L.fpsPerAllyLost + dmg * L.fpsPerDamagePoint + (won ? 0 : L.fpsDefeatBase)));
  const killFrac = Math.min(1, (stats.kills ?? 0) / Math.max(1, stats.killTarget || 1500));
  const lv = Math.round(lp * 0.02);
  if (defenseId != null) {
    const d = st.defenses.find((x) => x.id === defenseId);
    if (!d) return fail('Serangan balik tidak ditemukan.');
    st.defenses = st.defenses.filter((x) => x !== d);
    const fromHold = Math.min(st.hold[id], lp);
    st.hold[id] -= fromHold;
    st.pool.personnel -= lp - fromHold;
    applyMaxetarLoss(st, lp, lv, 0);
    const dl = d.strength * (won ? Math.max(0.5, killFrac) : killFrac * 0.4);
    delerathLoss(st, dl, dl * 0.045);
    st.delerathReserve = Math.max(0, st.delerathReserve - Math.round(dl));
    addLog(st, won ? 'defense_won' : 'defense_lost', { s: id, unit: d.unit, fps: true, lp });
    if (!won) loseSector(st, id);
    checkEnd(st);
    return { ok: true, won, losses: { personnel: lp, vehicles: lv } };
  }
  if (st.owner[id] === MAXETAR) return fail('Sektor sudah dikuasai.');
  // operasi otomatis yang sedang menuju sektor ini ditarik kembali utuh
  for (const op of st.ops.filter((o) => o.sector === id)) returnForces(st, op.alloc, 0);
  st.ops = st.ops.filter((o) => o.sector !== id);
  st.attempts[id]++;
  const real = trueStrength(st, id);
  st.pool.personnel -= lp;
  st.pool.vehicles = Math.max(0, st.pool.vehicles - lv);
  applyMaxetarLoss(st, lp, lv, 0);
  if (won) {
    delerathLoss(st, real.personnel, real.vehicles, s.orbit ? 2 : 0);
    const keep = Math.min(st.pool.personnel, BAL.pool.holdPersonnel);
    st.pool.personnel -= keep;
    st.hold[id] = keep;
    addLog(st, 'op_win', { s: id, outcome: 'penuh', lp, lv, fps: true });
    capture(st, id, rngFor(st.seed, 'fps', id, st.day));
  } else {
    delerathLoss(st, real.personnel * killFrac * 0.5, real.vehicles * killFrac * 0.3);
    st.strengthMul[id] *= 1 - 0.3 * killFrac;
    addLog(st, 'op_rout', { s: id, phase: 2, lp, lv, fps: true });
  }
  checkEnd(st);
  const later = advanceDays(st, BAL.ops.fpsDays);
  return { ok: true, won, losses: { personnel: lp, vehicles: lv }, events: later.events };
}

/** Boleh dimainkan langsung? (sektor terjangkau dan belum dikuasai) */
export function canPlay(st, id) {
  if (st.result) return 'Kampanye sudah selesai.';
  if (st.owner[id] === MAXETAR) return 'Sektor sudah dikuasai Maxetar.';
  const reach = frontInfo(st).reach[id];
  if (reach < 0 || reach > BAL.ops.assaultMaxHops) return 'Di luar jangkauan: rebut dulu sektor yang lebih dekat.';
  return null;
}

export function summary(st) {
  const world = worldOf(st);
  const held = heldCount(st);
  const landKm2 = BAL.world.totalCells * 1e6 * BAL.world.landRatio;
  const athol = world.sectors.reduce((a, s) => a + (st.owner[s.id] ? s.athol : 0), 0);
  return {
    held,
    total: world.count,
    share: held / world.count,
    km2: (held / world.count) * landKm2,
    saved: Math.round((BAL.canon.population * held) / world.count),
    atholPerDay: athol * BAL.athol.perRichnessPerDay,
  };
}
