// "Rekomendasi staf": mengisi slot komando dengan operasi terbaik yang tersedia (deterministik).
import { BAL } from './BalanceConfig.js';
import { frontInfo, worldOf } from './State.js';
import { corridorNeeded, corridorOpen, previewOdds, recommendedAlloc } from './Odds.js';
import { atholCost, canTarget, commandFree, launchOperation } from './Campaign.js';

export const STAFF_FOCUS = { seimbang: 'Seimbang', pusat: 'Terobos ke Komando Pusat', athol: 'Utamakan Athol' };

export function staffTargets(st, limit = 12, focus = 'seimbang') {
  const world = worldOf(st);
  const { reach } = frontInfo(st);
  const list = [];
  for (const s of world.sectors) {
    if (st.owner[s.id] || reach[s.id] !== 1 || st.ops.some((o) => o.sector === s.id)) continue;
    const athol = focus === 'athol' ? 2 : 0.25;
    const toHq = focus === 'pusat' ? Math.pow(1.6, -s.hqHops) : 1 / (1 + s.hqHops / 40);
    const ease = 1 / (s.garrison * st.strengthMul[s.id] * BAL.archetype[s.archetype].minRatio);
    list.push({ id: s.id, rank: (1 + s.athol * athol + (s.hq ? 5 : 0)) * toHq * ease });
  }
  return list.sort((a, b) => b.rank - a.rank || a.id - b.id).slice(0, limit);
}

export function autoStaff(st, { minChance = 0.6, focus = 'seimbang' } = {}) {
  const launched = [];
  for (const { id } of staffTargets(st, 40, focus)) {
    if (commandFree(st) <= 0) break;
    const s = worldOf(st).sectors[id];
    let res = null;
    if (st.intel[id] === 0 && !canTarget(st, id, 'recon')) res = launchOperation(st, { type: 'recon', sector: id });
    else if (corridorNeeded(s) && !corridorOpen(st, id) && !canTarget(st, id, 'corridor')) res = launchOperation(st, { type: 'corridor', sector: id });
    else if (!canTarget(st, id, 'assault')) {
      const alloc = recommendedAlloc(st, id);
      if (atholCost(alloc) > st.athol) alloc.ew = false;
      if (previewOdds(st, id, alloc).pLow >= minChance) res = launchOperation(st, { type: 'assault', sector: id, alloc, acceptRisk: true });
    }
    if (res?.ok) launched.push(res.op);
  }
  return launched;
}
