// Keadaan kampanye. Hanya status yang berubah yang disimpan; dunia dibangkitkan ulang dari seed.
import { BAL } from './BalanceConfig.js';
import { getWorld } from '../planet/World.js';

export const DELERATH = 0;
export const MAXETAR = 1;
export const STATE_VERSION = 1;

const zero = () => ({ personnel: 0, vehicles: 0, ships: 0 });

export function createCampaign(seed = BAL.masterSeed) {
  const world = getWorld(seed);
  const n = world.count;
  const C = BAL.canon;
  const P = BAL.pool;
  const garrisonUse = Math.round(C.maxetarGarrison * P.garrisonDeployable);
  const owner = new Uint8Array(n);
  for (const s of world.sectors) owner[s.id] = s.pocket >= 0 ? MAXETAR : DELERATH;
  return {
    v: STATE_VERSION,
    seed,
    day: 0,
    owner,
    intel: new Uint8Array(n),
    attempts: new Uint16Array(n),
    strengthMul: new Float32Array(n).fill(1),
    corridorUntil: new Int32Array(n),
    bonusUntil: new Int32Array(n),
    hold: new Int32Array(n), // personel konsolidasi yang menjaga sektor rebutan
    pool: {
      personnel: Math.round(C.reliefPersonnel * P.reliefFirstShare) + garrisonUse,
      vehicles: Math.round(C.reliefVehicles * P.reliefFirstShare + garrisonUse * P.garrisonVehiclesPerPerson),
      ships: C.reliefShips,
    },
    reliefDone: 0,
    athol: BAL.athol.start,
    delerathReserve: P.delerathReserve,
    losses: { maxetar: zero(), delerath: zero() },
    atholProduced: 0,
    recoverable: 0, // personel yang masih bisa dipulihkan
    ops: [],
    defenses: [],
    nextId: 1,
    log: [],
    lastCapture: 0,
    result: null, // null | 'won' | 'lost'
  };
}

export const worldOf = (st) => getWorld(st.seed);

export function addLog(st, type, data = {}) {
  st.log.push({ d: st.day, t: type, ...data });
  if (st.log.length > BAL.log.max) st.log.splice(0, st.log.length - BAL.log.max);
}

export const heldCount = (st) => st.owner.reduce((a, v) => a + v, 0);
export const heldShare = (st) => heldCount(st) / st.owner.length;

/** Kalender kanon: hari operasi 0 = hari 1, Bulan ke-8, 3278 (bulan 30 hari, 10 bulan per tahun — konvensi permainan). */
export function dateLabel(day) {
  const m0 = BAL.epoch.month - 1 + Math.floor(day / 30);
  return `Hari ${(day % 30) + 1}, Bulan ke-${(m0 % 10) + 1}, ${BAL.epoch.year + Math.floor(m0 / 10)}`;
}

/** Jarak hop (BFS) dari sekumpulan sektor; `pass(s)` membatasi sektor yang boleh dilalui. */
export function bfs(world, sources, pass = () => true, max = Infinity) {
  const d = new Int32Array(world.count).fill(-1);
  const q = [...sources];
  for (const s of q) d[s] = 0;
  for (let h = 0; h < q.length; h++) {
    const s = q[h];
    if (d[s] >= max) continue;
    for (const t of world.neighbors[s]) if (d[t] < 0 && pass(t)) {
      d[t] = d[s] + 1;
      q.push(t);
    }
  }
  return d;
}

/** Jarak (hop) tiap sektor ke wilayah Maxetar dan jarak pasokan dari pelabuhan/relai. Di-cache per perubahan peta. */
export function frontInfo(st) {
  const world = worldOf(st);
  let key = 0;
  for (let i = 0; i < st.owner.length; i++) if (st.owner[i]) key = (Math.imul(key, 31) + i + 1) | 0;
  if (st._front?.key === key) return st._front;
  const held = [];
  const hubs = [];
  for (const s of world.sectors) if (st.owner[s.id]) {
    held.push(s.id);
    if (s.hub || s.archetype === 'pelabuhan-pemurnian') hubs.push(s.id);
  }
  const reach = bfs(world, held);
  const supply = bfs(world, hubs, (t) => st.owner[t] === MAXETAR);
  const value = { key, reach, supply };
  Object.defineProperty(st, '_front', { value, writable: true, configurable: true, enumerable: false });
  return value;
}

/** Jarak pasokan ke sektor target = pasokan tetangga terkuasai terdekat + 1 (Infinity bila terputus). */
export function supplyDistance(st, id) {
  const world = worldOf(st);
  const { supply, reach } = frontInfo(st);
  if (st.owner[id]) return supply[id] < 0 ? Infinity : supply[id];
  let best = Infinity;
  for (const t of world.neighbors[id]) if (st.owner[t] && supply[t] >= 0) best = Math.min(best, supply[t] + 1);
  if (best === Infinity && reach[id] > 1) {
    for (const t of world.neighbors[id]) for (const u of world.neighbors[t]) if (st.owner[u] && supply[u] >= 0) best = Math.min(best, supply[u] + 2);
  }
  return best;
}

// ---- Serialisasi ----
const ARRAYS = { owner: Uint8Array, intel: Uint8Array, attempts: Uint16Array, strengthMul: Float32Array, corridorUntil: Int32Array, bonusUntil: Int32Array, hold: Int32Array };

/** Snapshot yang aman untuk IndexedDB (array bertipe disalin). */
export function serializeCampaign(st) {
  const out = {};
  for (const [k, v] of Object.entries(st)) out[k] = ARRAYS[k] ? v.slice() : structuredClone(v);
  return out;
}

export function deserializeCampaign(data) {
  if (!data || data.v !== STATE_VERSION || !Number.isInteger(data.seed)) throw new Error('Data kampanye rusak atau versinya tidak didukung.');
  const world = getWorld(data.seed);
  const st = createCampaign(data.seed);
  for (const k of Object.keys(st)) {
    if (!(k in data)) throw new Error(`Data kampanye tidak lengkap (${k}).`);
    if (ARRAYS[k]) {
      if (data[k]?.length !== world.count) throw new Error(`Data kampanye rusak (${k}).`);
      st[k] = ARRAYS[k].from(data[k]);
    } else st[k] = structuredClone(data[k]);
  }
  return st;
}
