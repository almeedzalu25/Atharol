// buildSectorMap(sector): objek peta sesuai kontrak peta sampel, sepenuhnya turunan seed sektor.
import { BAL } from '../sim/BalanceConfig.js';
import { rngFor, hashAll } from '../planet/Rng.js';
import { getWorld } from '../planet/World.js';
import { L, baseLocation, basePoint, baseRegionRec, baseSign } from '../MapKit.js';
import { buildSectorEnvironment, SECTOR_BOUND } from '../../../world/SectorEnvironment.js';

export const PATTERNS = {
  serbu: 'Serbu pos demi pos',
  bom: 'Pasang bom berfuse lalu serbu',
  infiltrasi: 'Infiltrasi (sabotase senyap) lalu serbu',
  konvoi: 'Kawal konvoi',
  sandera: 'Selamatkan sandera bertenggat lalu serbu',
  pemanduan: 'Pandu serangan gunship lalu serbu',
  ekstraksi: 'Serbu lalu ekstraksi dropship',
  hvt: 'Buru komandan Delerath',
  bertahan: 'Bertahan lalu serang',
};

/** Templat tiap arketipe: jenis 7 pos non-rumah dan pola serbuan yang mungkin. */
export const ARCHETYPE_TEMPLATES = {
  pesisir: { kinds: ['outpost', 'dock', 'town', 'relay', 'depot', 'bunker'], patterns: ['serbu', 'serbu', 'pemanduan'], flora: 'batu', water: true },
  kepulauan: { kinds: ['dock', 'outpost', 'town', 'relay', 'battery', 'depot'], patterns: ['serbu', 'ekstraksi'], flora: 'pohon', water: true },
  'sabuk-tambang-athol': { kinds: ['mine', 'mine', 'refinery', 'depot', 'outpost', 'dock'], patterns: ['serbu', 'bom', 'hvt'], flora: 'batu', water: true },
  'pelabuhan-pemurnian': { kinds: ['dock', 'refinery', 'depot', 'dock', 'town', 'outpost'], patterns: ['konvoi', 'konvoi', 'sandera'], flora: 'batu', water: true },
  reaktor: { kinds: ['reactor', 'reactor', 'relay', 'depot', 'outpost', 'bunker'], patterns: ['bom', 'bom', 'infiltrasi'], flora: 'kubah', water: false },
  'benteng-bawah-tanah': { kinds: ['bunker', 'bunker', 'battery', 'outpost', 'relay', 'depot'], patterns: ['infiltrasi', 'infiltrasi', 'hvt'], flora: 'batu', water: false },
  'dataran-industri': { kinds: ['refinery', 'depot', 'town', 'outpost', 'relay', 'mine'], patterns: ['serbu', 'konvoi', 'sandera'], flora: 'kubah', water: false },
  pegunungan: { kinds: ['battery', 'relay', 'bunker', 'mine', 'outpost', 'town'], patterns: ['infiltrasi', 'pemanduan', 'ekstraksi'], flora: 'pohon', water: false },
  'hutan-rawa': { kinds: ['outpost', 'town', 'relay', 'bunker', 'depot', 'battery'], patterns: ['hvt', 'pemanduan', 'serbu'], flora: 'pohon', water: false },
  'gurun-garam': { kinds: ['outpost', 'depot', 'mine', 'relay', 'battery', 'town'], patterns: ['serbu', 'sandera', 'serbu'], flora: 'kaktus', water: false },
};

const WORDS = {
  camp: ['Titik Pendaratan'],
  dock: ['Dermaga', 'Galangan'],
  mine: ['Tambang', 'Poros Gali'],
  refinery: ['Kilang', 'Pemurnian'],
  reactor: ['Reaktor', 'Inti Daya'],
  bunker: ['Bunker', 'Kubah'],
  relay: ['Stasiun Relai', 'Menara Sensor'],
  depot: ['Depot', 'Gudang'],
  town: ['Distrik', 'Permukiman'],
  outpost: ['Pos', 'Barikade'],
  battery: ['Baterai Anti-Orbit', 'Emplasemen'],
  citadel: ['Benteng'],
};
const CATEGORY = { camp: 'military_base', dock: 'port', mine: 'industrial_complex', refinery: 'industrial_complex', reactor: 'industrial_complex', bunker: 'military_base', relay: 'military_base', depot: 'industrial_complex', town: 'town', outpost: 'military_base', battery: 'military_base', citadel: 'military_base' };

export const HVT_NAMES = ['Morg-Dath', 'Yel-Rath', 'Tov-Merr', 'Rha-Vez', 'Quor-Dax', 'Khel-Vorn', 'Osk-Hal', 'Vex-Torm', 'Syr-Olen', 'Dren-Kov', 'Bor-Zeth'];

const PALETTES = {
  pesisir: { ground: ['#4f6464', [170, 195], [10, 22], [28, 40]], concrete: 0x8c969c },
  kepulauan: { ground: ['#456257', [145, 170], [18, 30], [25, 36]], concrete: 0x8c969c },
  'sabuk-tambang-athol': { ground: ['#4a4658', [255, 280], [10, 22], [24, 36]], concrete: 0x84808f, ore: 0x6b5a86, glow: 0xb48cff },
  'pelabuhan-pemurnian': { ground: ['#4a535c', [205, 220], [8, 16], [24, 34]], concrete: 0x848d96 },
  reaktor: { ground: ['#465058', [195, 215], [8, 16], [23, 33]], concrete: 0x8b949b, glow: 0x6dffc8 },
  'benteng-bawah-tanah': { ground: ['#46484c', [220, 240], [4, 10], [22, 32]], concrete: 0x72787f },
  'dataran-industri': { ground: ['#57605c', [120, 150], [6, 14], [28, 38]], concrete: 0x8a9096 },
  pegunungan: { ground: ['#8b99a6', [205, 220], [10, 20], [55, 68]], concrete: 0x99a3ad },
  'hutan-rawa': { ground: ['#34524a', [155, 180], [20, 32], [20, 32]], concrete: 0x747f7c },
  'gurun-garam': { ground: ['#a89f8e', [30, 45], [14, 24], [55, 68]], concrete: 0xa9a59c },
};

const SKY = {
  siang: { skyTop: '#4d86c0', skyHorizon: '#bcd4e4', fog: '#a9c0d0', fogNear: 60, fogFar: 320, hemiSky: 0xcfe2f2, hemiGround: 0x4a5358, sun: 0xf4f8ff },
  senja: { skyTop: '#2c3560', skyHorizon: '#c8806a', fog: '#7c6f84', fogNear: 45, fogFar: 290, hemiSky: 0xb9a2c4, hemiGround: 0x403c48, sun: 0xffa070 },
  malam: { skyTop: '#03050d', skyHorizon: '#18294a', fog: '#0b1424', fogNear: 20, fogFar: 230, hemiSky: 0x7690c8, hemiGround: 0x303a4c, sun: 0x93acde },
};

const SLOTS = [[-155, 140], [0, 135], [155, 140], [-170, 0], [0, 5], [170, 0], [-115, -135], [115, -135]];

export function pickPattern(sector, mode = 'assault') {
  if (mode === 'defense') return 'bertahan';
  if (sector.hq) return 'hvt';
  const r = rngFor(getWorldSeed(sector), 'pattern', sector.id);
  // kantong yang direbut balik: warga/penyintas terjebak di sana
  if (sector.pocket >= 0) return r.chance(0.5) ? 'sandera' : 'ekstraksi';
  return r.pick(ARCHETYPE_TEMPLATES[sector.archetype].patterns);
}

const getWorldSeed = (sector) => sector.seed ?? BAL.masterSeed;

export function sectorConditions(sector, pattern = pickPattern(sector)) {
  const r = rngFor(getWorldSeed(sector), 'sky', sector.id);
  let time = r.pick(['siang', 'siang', 'senja', 'malam']);
  if (pattern === 'pemanduan') time = 'siang';
  let weather = r.pick(['cerah', 'cerah', 'hujan', 'badai', 'kabut']);
  if (sector.archetype === 'gurun-garam') weather = r.chance(0.3) ? 'badai' : 'cerah';
  if (sector.archetype === 'pegunungan' && weather !== 'cerah') weather = 'salju';
  if (pattern === 'pemanduan') weather = 'kabut';
  return { time, weather };
}

function layout(r, sector, template) {
  const jitter = () => r.range(-14, 14);
  const order = SLOTS.map((s, i) => i).sort(() => 0).map((i) => [r(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const slots = order.slice(0, 6).map((i) => [Math.round(SLOTS[i][0] + jitter()), Math.round(SLOTS[i][1] + jitter())]);
  slots.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const kinds = [...template.kinds].map((k) => [r(), k]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  return [{ kind: 'camp', x: 0, z: 270 }, ...slots.map(([x, z], i) => ({ kind: kinds[i % kinds.length], x, z })), { kind: 'citadel', x: Math.round(r.range(-15, 15)), z: -272 }];
}

/** Kesulitan 0..1 dari kekuatan garnisun dan tingkat swarm. */
export function difficultyOf(sector) {
  const g = Math.min(1, Math.max(0, (sector.garrison - 120_000) / 280_000));
  return Math.min(1, 0.7 * g + 0.1 * sector.ew + (sector.hq ? 0.3 : 0));
}

const TIERS = [1, 2, 2, 3, 4, 4, 5, 6];

export function buildSectorMap(sector, { mode = 'assault' } = {}) {
  const seed = getWorldSeed(sector);
  const template = ARCHETYPE_TEMPLATES[sector.archetype];
  const pattern = pickPattern(sector, mode);
  const r = rngFor(seed, 'map', sector.id, mode);
  const diff = difficultyOf(sector);
  const cond = sectorConditions(sector, pattern);
  const pre = `sec${sector.id}${mode === 'defense' ? 'd' : ''}`;
  const used = new Set();

  const bases = layout(r, sector, template).map((b, i) => {
    const word = r.pick(WORDS[b.kind]);
    let name = `${word} ${i % 2 ? sector.city : sector.proper}`;
    for (const suffix of ['', ' Utara', ' Selatan', ' Timur', ' Barat', ' Dalam', ' Luar', ' Hulu', ' Hilir']) {
      if (!used.has(name + suffix)) {
        name += suffix;
        break;
      }
    }
    used.add(name);
    const sign = b.kind === 'citadel' ? [0, 37, 0] : [-18, 18, 0];
    return { id: `${pre}_base_${i}`, kind: b.kind, name, category: CATEGORY[b.kind], x: b.x, z: b.z, tier: TIERS[i], reserve: 0, initial: i === 0 ? 'player' : 'enemy', sign };
  });
  const enemy = bases.slice(1);
  const home = bases[0];

  // titik khusus sesuai pola (selalu pos non-benteng)
  const inner = enemy.slice(0, -1);
  const pick = (n) => [...inner].map((b) => [r(), b]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
  const special = new Set();
  if (pattern === 'bom') for (const b of pick(2)) Object.assign(b, { sabotage: true, fuse: 25 }) && special.add(b);
  if (pattern === 'infiltrasi') for (const b of pick(3)) Object.assign(b, { sabotage: true }) && special.add(b);
  if (pattern === 'pemanduan') for (const b of pick(3)) Object.assign(b, { designate: true }) && special.add(b);
  if (pattern === 'sandera') pick(3).forEach((b, i) => Object.assign(b, { rescue: { deadline: 330 + i * 90 } }) && special.add(b));
  if (pattern === 'hvt') {
    const names = [...HVT_NAMES].map((n) => [r(), n]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    pick(2).forEach((b, i) => (b.hvt = { name: names[i] }));
    enemy.at(-1).hvt = { name: sector.hq ? 'Vrak-Thal' : names[2] };
  }

  // kuota pasukan per pos (total >= 1100)
  const total = Math.round(1200 + diff * 500);
  const weights = enemy.map((b) => (b.sabotage ? 0.1 : b.designate || b.rescue ? 0.4 : b.tier));
  const wsum = weights.reduce((a, b) => a + b, 0);
  enemy.forEach((b, i) => (b.reserve = Math.ceil((total * weights[i]) / wsum)));

  const route = pattern === 'konvoi' ? [[0, 290], [home.x, home.z], ...inner.map((b) => [b.x, b.z]), [enemy.at(-1).x, -215], [enemy.at(-1).x, enemy.at(-1).z]] : null;
  const night = cond.time === 'malam';
  const killTarget = Math.round((1350 + diff * 300) / 50) * 50;

  const objectives = {
    waves: pattern === 'konvoi' ? 24 : 12,
    defendWaves: 0,
    homeBase: home.id,
    attackDelaySec: 40,
    firstDelaySec: 70,
    betweenWavesSec: 45,
    waveBase: 12 + Math.round(diff * 4),
    waveGrow: pattern === 'konvoi' ? 2 : 3,
    killTarget,
    waveActiveMax: 26 + Math.round(diff * 4),
    safeSec: 40,
    rampSec: 90,
    defStartMax: 6,
    defMaxPerBase: 6,
    defGlobalMax: 13 + Math.round(diff * 4),
    activateRadius: 95,
    deactivateRadius: 155,
    recapReserve: 50,
    points: bases.map((b) => ({ ...basePoint(b), sabotage: !!b.sabotage, fuse: b.fuse ?? 0, designate: !!b.designate, rescue: b.rescue ?? null, hvt: b.hvt ?? null })),
  };
  if (night) objectives.nightSight = 0.7;
  if (pattern === 'bom') Object.assign(objectives, { infiltrate: true, airLock: false, sabotageSec: 8, sabotageLabel: 'Muatan berfuse', blastRadius: 30, infiltrateDoneBanner: 'SASARAN HANCUR — SERBU SISA PASUKAN DELERATH!' });
  if (pattern === 'infiltrasi') Object.assign(objectives, { infiltrate: true, sabotageLabel: 'Pemancar pertahanan', infiltrateDoneBanner: 'PERTAHANAN UDARA MATI — DUKUNGAN AKTIF. SERBU!' });
  if (pattern === 'pemanduan') Object.assign(objectives, { designate: true, designateSec: 6, designateMin: 55, designateMax: 170, designateAngle: 0.35 });
  if (pattern === 'sandera') Object.assign(objectives, { rescue: true, rescueSec: 8, maxLost: 1 });
  if (pattern === 'ekstraksi') objectives.extract = { sec: 150, lzRadius: 45 };
  if (pattern === 'bertahan') Object.assign(objectives, { defendWaves: 6, defendWaveBase: 14, waves: 10, firstDelaySec: 45 });
  if (route) {
    objectives.convoy = { route, trucks: 3, spacing: 14, speed: 4.5, hp: 700, hitRange: 18, dps: 1.6, leash: 80, gateBack: 34, gates: enemy.map((b) => ({ pointId: b.id, at: [b.x, b.z] })) };
  }

  const vehicles = pattern === 'konvoi' ? [{ id: `${pre}_veh_1`, x: -22, z: 262, yaw: 0 }] : [{ id: `${pre}_veh_1`, x: -16, z: 252, yaw: 0 }, { id: `${pre}_veh_2`, x: 18, z: 254, yaw: 0 }];
  const posts = [[-12, 248], [12, 248], [-26, 262], [26, 262], [-22, 288], [22, 288]].map(([x, z]) => ({ x, y: 0, z, kind: 'rifle', yaw: 0 }));
  const reserved = [[0, 256, 7], ...vehicles.map((v) => [v.x, v.z, 5]), ...posts.map((p) => [p.x, p.z, 2])];

  const pal = PALETTES[sector.archetype];
  const atm = { ...SKY[cond.time] };
  if (cond.weather === 'kabut') Object.assign(atm, { fogNear: 14, fogFar: pattern === 'pemanduan' ? 200 : 140 });
  if (cond.weather === 'hujan' || cond.weather === 'badai' || cond.weather === 'salju') atm.fogFar = Math.round(atm.fogFar * (cond.weather === 'hujan' ? 0.85 : 0.7));
  const palette = { kit: { walls: [0x8d99a6, 0x6d7a88, 0x9aa2a8, 0x5f7078], wallBase: '#aab4be', glass: '#1d3b52', roof: 0x454d57, concrete: pal.concrete }, ore: pal.ore, glow: pal.glow };

  const parentId = `${pre}_region`;
  const siteId = `${pre}_site`;
  const envSeed = hashAll(seed, 'env', sector.id, mode) % 2147483646;
  const missionId = `mission_${pre}`;
  const title = mode === 'defense' ? `Pertahankan ${sector.name}` : sector.name;
  const map = {
    id: mode === 'defense' ? `sector:${sector.id}:def` : `sector:${sector.id}`,
    sectorId: sector.id,
    mode,
    pattern,
    conditions: cond,
    title,
    place: sector.name,
    tag: `${BAL.archetype[sector.archetype].label} · ${PATTERNS[pattern]}`,
    blurb: `${sector.name} (${sector.region}). ${PATTERNS[pattern]}. Sekitar ${killTarget} musuh.`,
    missionId,
    homeId: home.id,
    halfBound: SECTOR_BOUND,
    spawn: { x: 0, y: 0, z: 256, yaw: 0 },
    defaultLocationId: siteId,
    bases,
    parents: [L(parentId, `Wilayah ${sector.city}`, 'sector'), L(siteId, `Zona Operasi ${sector.proper}`, 'mission_site', parentId)],
    locations: bases.map((b) => baseLocation(b, parentId)),
    regions: [{ id: `region_${pre}_zone`, locationId: parentId, bounds: [-345, -345, 345, 345] }, ...bases.map(baseRegionRec)],
    signs: bases.map(baseSign),
    mission: { id: missionId, title, kind: 'hybrid_warfare', status: 'available', locationId: siteId, objectives },
    garrisonPosts: () => posts.map((p) => ({ ...p })),
    vehicles,
    atmosphere: atm,
    terrain: { size: 900, base: pal.ground[0], hue: pal.ground[1], sat: pal.ground[2], light: pal.ground[3], tile: 6 },
    seed: envSeed,
    buildEnv: (collision, s) => buildSectorEnvironment(collision, s, { bases, reserved, route, palette, flora: template.flora, water: template.water }),
  };
  if (night) map.night = true;
  if (cond.weather === 'hujan' || cond.weather === 'badai') map.rain = true;
  if (cond.weather === 'salju') map.snow = true;
  return map;
}

/** Peta dari id `sector:<n>[:def]` (dipakai saat memuat simpanan pertempuran). */
export function sectorMapById(id, seed = BAL.masterSeed) {
  const m = /^sector:(\d+)(:def)?$/.exec(id ?? '');
  if (!m) return null;
  const sector = getWorld(seed).sectors[Number(m[1])];
  return sector ? buildSectorMap(sector, { mode: m[2] ? 'defense' : 'assault' }) : null;
}
