// Rumus peluang (murni). Semua konstanta ada di BalanceConfig.js; penjelasan rumus ada di README.
import { BAL } from './BalanceConfig.js';
import { rngFor } from '../planet/Rng.js';
import { daysToWindow, weatherOpen } from '../planet/World.js';
import { supplyDistance, frontInfo, worldOf } from './State.js';

const O = BAL.odds;
const clamp = (v, a = O.minP, b = O.maxP) => Math.max(a, Math.min(b, v));

/** Kekuatan garnisun sebenarnya saat ini. */
export function trueStrength(st, id) {
  const s = worldOf(st).sectors[id];
  return { personnel: Math.round(s.garrison * st.strengthMul[id]), vehicles: Math.round(s.vehicles * st.strengthMul[id]) };
}

/** Perkiraan intelijen: nilai sebenarnya selalu di dalam rentang; rentang menyempit seiring pengintaian. */
export function estimate(st, id) {
  const real = trueStrength(st, id);
  const u = O.intelUncertainty[st.intel[id]];
  const bias = rngFor(st.seed, 'bias', id).range(-0.5, 0.5) * u;
  const mid = real.personnel * (1 + bias);
  return { lo: Math.round(mid * (1 - u * 0.75)), mid: Math.round(mid), hi: Math.round(mid * (1 + u * 0.75)), uncertainty: u };
}

export const swarmMul = (sector, jammed) => 1 + sector.ew * (jammed ? O.swarmPerEwJammed : O.swarmPerEw);

export function shipNeed(sector) {
  return BAL.costs.shipsBase + sector.wings * BAL.costs.shipsPerWing + (sector.orbit ? BAL.costs.shipsOrbit : 0);
}

export const corridorNeeded = (sector) => sector.orbit || sector.wings > 0;
export const corridorOpen = (st, id) => st.corridorUntil[id] > st.day;

/** Alokasi yang dibersihkan: bilangan bulat tak negatif, dibatasi pool. */
export function cleanAlloc(a = {}) {
  const n = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return { personnel: n(a.personnel), vehicles: n(a.vehicles), ships: n(a.ships), ew: !!a.ew, support: Math.max(0, Math.min(2, n(a.support))), calibrate: !!a.calibrate };
}

export function recommendedAlloc(st, id) {
  const s = worldOf(st).sectors[id];
  const est = estimate(st, id);
  const jam = s.ew >= 2;
  const personnel = Math.ceil((est.hi * BAL.archetype[s.archetype].minRatio * swarmMul(s, jam) * BAL.staff.allocMargin) / 1000) * 1000;
  return { personnel, vehicles: Math.ceil((s.vehicles * st.strengthMul[id] * BAL.costs.vehiclesPerEnemyVehicle) / 100) * 100, ships: Math.ceil(shipNeed(s) * 1.25), ew: jam, support: 1, calibrate: false };
}

/** Faktor dan peluang empat fase untuk kekuatan musuh `strength` (personel). */
export function phaseOdds(st, id, alloc, strength) {
  const s = worldOf(st).sectors[id];
  const A = BAL.archetype[s.archetype];
  const a = cleanAlloc(alloc);
  const need = Math.max(1, strength * A.minRatio * swarmMul(s, a.ew));
  const ratio = a.personnel / need;
  const vehNeed = Math.max(1, s.vehicles * st.strengthMul[id] * BAL.costs.vehiclesPerEnemyVehicle);
  const vehFrac = Math.min(1, a.vehicles / vehNeed);
  const shipFrac = Math.min(1.5, a.ships / shipNeed(s));
  const open = corridorOpen(st, id);
  const supply = supplyDistance(st, id);
  const over = supply === Infinity ? Infinity : Math.max(0, supply - BAL.ops.supplyRange);
  const reach = frontInfo(st).reach[id];
  const bonus = st.bonusUntil[id] > st.day ? O.neighborBonus : 0;

  const p1 = O.intelPhase[st.intel[id]] + bonus;
  let p2 = O.penBase;
  if (s.orbit) p2 -= open ? O.penOrbitOpen : O.penOrbitClosed;
  if (s.wings && !open) p2 -= O.penWingClosed * s.wings;
  if (shipFrac < 1) p2 -= O.penShipShort * (1 - shipFrac);
  else p2 += 0.02 * (shipFrac - 1);
  p2 += bonus;

  let p3 = O.landMin + O.landSpan * (1 - Math.exp(-O.landK * ratio));
  const weather = weatherOpen(s, st.day);
  if (!weather) p3 *= A.sea ? O.weatherSeaClosed : O.weatherLandClosed;
  p3 *= O.vehicleFloor + (1 - O.vehicleFloor) * vehFrac;
  p3 += bonus + (a.calibrate ? O.calibrationBonus : 0);

  let p4 = O.consolBase + O.consolSupport * a.support + 0.05 * Math.min(ratio, 2) - 0.05;
  p4 -= Math.min(O.supplyPenaltyMax, over * O.supplyPenaltyPerHop);
  if (reach > 1) p4 -= O.airdropPenalty;

  return { phases: [clamp(p1), clamp(p2), clamp(p3), clamp(p4)], ratio, vehFrac, shipFrac, supply, reach, weather };
}

const product = (a) => a.reduce((x, y) => x * y, 1);

/** Fraksi kerugian dasar dari pasukan yang dikerahkan. */
export function baseLossFrac(st, id, alloc, ratio) {
  const s = worldOf(st).sectors[id];
  const a = cleanAlloc(alloc);
  const supply = supplyDistance(st, id);
  const far = supply > BAL.ops.supplyRange ? 1.2 : 1;
  return Math.min(BAL.losses.maxFrac, (BAL.losses.base / (0.4 + 0.6 * Math.max(0.15, Math.min(3, ratio)))) * swarmMul(s, a.ew) * (1 - BAL.losses.support * a.support) * far);
}

/** Peluang sukses dan perkiraan kerugian yang DITAMPILKAN (berdasarkan perkiraan intelijen). */
export function previewOdds(st, id, alloc) {
  const est = estimate(st, id);
  const a = cleanAlloc(alloc);
  const at = (str) => phaseOdds(st, id, a, str);
  const mid = at(est.mid);
  const best = at(est.lo);
  const worst = at(est.hi);
  const loss = (o) => Math.round(a.personnel * Math.min(BAL.losses.maxFrac, baseLossFrac(st, id, a, o.ratio) * (product(o.phases) * 1 + (1 - product(o.phases)) * 1.8)));
  return {
    p: product(mid.phases),
    pLow: product(worst.phases),
    pHigh: product(best.phases),
    phases: mid.phases,
    ratio: mid.ratio,
    lossLow: loss(best),
    lossHigh: loss(worst),
    estimate: est,
  };
}

/** Daftar syarat operasi beserta statusnya. */
export function checklist(st, id, alloc) {
  const s = worldOf(st).sectors[id];
  const a = cleanAlloc(alloc);
  const o = phaseOdds(st, id, a, estimate(st, id).hi);
  const intel = st.intel[id];
  const open = corridorOpen(st, id);
  const items = [
    { key: 'intel', label: 'Intelijen (Jorik Vane, Kira Sol)', ok: intel >= 1, note: ['Belum diintai — kekuatan musuh hanya tebakan', 'Pengintaian dasar', 'Gambaran lengkap'][intel] },
    { key: 'logistik', label: 'Jalur logistik (Bramwell Ordo, Orin Kel, Dorian Falk)', ok: o.reach <= 1 && o.supply <= BAL.ops.supplyRange, note: o.supply === Infinity ? 'Terputus dari pelabuhan/relai' : o.reach > 1 ? 'Tidak berbatasan langsung: pendaratan udara' : `Rantai pasok ${o.supply} lompatan (batas ${BAL.ops.supplyRange})` },
    { key: 'koridor', label: 'Koridor udara & orbit (Lyra Maren, Tarek Halden)', ok: !corridorNeeded(s) || open, note: !corridorNeeded(s) ? 'Tidak ada ancaman udara/orbit' : open ? `Terbuka sampai hari operasi ${st.corridorUntil[id]}` : `${s.orbit ? 'Baterai anti-orbit (Bor-Zeth) ' : ''}${s.wings ? `Sayap pencegat ${s.wings} (Thar-Nyx)` : ''}` },
    { key: 'ew', label: 'Peperangan elektronik (Kaelen Voss, Talia Vex)', ok: s.ew === 0 || a.ew, note: s.ew === 0 ? 'Swarm lemah' : a.ew ? `Sinkronisasi swarm ${s.ew} diputus (−${BAL.costs.ewAthol} Athol)` : `Swarm tingkat ${s.ew} aktif` },
    { key: 'cuaca', label: 'Cuaca & laut (Lina Var)', ok: o.weather, note: o.weather ? 'Jendela terbuka' : `Badai — jendela berikutnya ${daysToWindow(s, st.day)} hari lagi` },
    { key: 'rasio', label: 'Rasio kekuatan', ok: o.ratio >= 1 && o.vehFrac >= 0.8 && o.shipFrac >= 1, note: `Personel ${o.ratio.toFixed(2)}× minimum · wahana ${Math.round(o.vehFrac * 100)}% · kapal ${Math.round(o.shipFrac * 100)}%` },
    { key: 'dukungan', label: 'Dukungan medis & teknik (Seraphine Korr, Vance Kor, Elowen Kest)', ok: a.support >= 1, note: ['Tanpa dukungan', 'Dukungan standar', 'Dukungan penuh'][a.support] },
  ];
  return items;
}
