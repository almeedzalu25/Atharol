import { buildHarborEnvironment, HARBOR_BOUND } from '../../world/HarborEnvironment.js';
import { L, baseLocation, basePoint, baseRegionRec, baseSign } from './MapKit.js';

const PARENT = 'city_kharn_001';
const SITE = 'site_kharn_final_001';

export const HARBOR_BASES = [
  { id: 'base_kharn_final_001', kind: 'camp', name: 'Pos Terakhir Kharn', category: 'military_base', x: 0, z: 270, tier: 1, reserve: 0, initial: 'player', sign: [-16, 14, 0] },
  { id: 'hostage_gudang_kharn_001', kind: 'warehouse', name: 'Gudang Tahanan Kharn', category: 'industrial_complex', x: -170, z: 140, tier: 3, reserve: 14, initial: 'enemy', rescue: { deadline: 300 }, sign: [0, 22, 0] },
  { id: 'hostage_dermaga_kharn_001', kind: 'ferry', name: 'Dermaga Tahanan Kharn', category: 'village', x: 170, z: 120, tier: 3, reserve: 14, initial: 'enemy', rescue: { deadline: 380 }, sign: [0, 22, 0] },
  { id: 'industrial_peti_kemas_001', kind: 'containers', name: 'Lapangan Peti Kemas Kharn', category: 'industrial_complex', x: -170, z: -40, tier: 4, reserve: 300, initial: 'enemy', sign: [0, 36, 0] },
  { id: 'industrial_kilang_kharn_001', kind: 'refinery', name: 'Kilang Minyak Kharn', category: 'industrial_complex', x: 160, z: -60, tier: 5, reserve: 320, initial: 'enemy', sign: [-18, 26, 0] },
  { id: 'base_derek_kharn_001', kind: 'crane', name: 'Menara Derek Kharn', category: 'military_base', x: -10, z: -10, tier: 4, reserve: 260, initial: 'enemy', sign: [30, 8, 0] },
  { id: 'base_bunker_kharn_001', kind: 'bunker', name: 'Bunker Cadangan Kharn', category: 'military_base', x: -150, z: -200, tier: 5, reserve: 280, initial: 'enemy', sign: [-30, 6, 0] },
  { id: 'base_markas_jenderal_001', kind: 'hq', name: 'Markas Jenderal Kharn', category: 'military_base', x: 0, z: -285, tier: 6, reserve: 400, initial: 'enemy', hvt: { name: 'Jenderal Maren Kolt' }, sign: [0, 36, 0] },
];

const HOME = HARBOR_BASES[0];

export const HARBOR_MAP = {
  id: 'harbor',
  title: 'Misi 10: Pelabuhan Kharn',
  place: 'Pelabuhan Industri Kharn',
  tag: 'FINAL · SELAMATKAN → SERBU & BURU JENDERAL → EKSTRAKSI',
  blurb: 'Misi terakhir dalam tiga tahap. Satu: selamatkan dua kelompok sandera sebelum tenggat. Dua: serbu seluruh pelabuhan dan tumbangkan Jenderal Maren Kolt di markasnya. Tiga: pertahankan lapangan sampai heli ekstraksi datang. Sekitar 1500 musuh.',
  missionId: 'mission_harbor_001',
  homeId: HOME.id,
  halfBound: HARBOR_BOUND,
  spawn: { x: 0, y: 0, z: 256, yaw: 0 },
  defaultLocationId: SITE,
  bases: HARBOR_BASES,
  parents: [
    L(PARENT, 'Pelabuhan Industri Kharn', 'city', 'country_velkar_001'),
    L(SITE, 'Titik Awal Kharn', 'mission_site', PARENT),
  ],
  locations: HARBOR_BASES.map((b) => baseLocation(b, PARENT)),
  regions: [{ id: 'region_kharn_zone_001', locationId: PARENT, bounds: [-345, -345, 345, 345] }, ...HARBOR_BASES.map(baseRegionRec)],
  signs: HARBOR_BASES.map(baseSign),
  mission: {
    id: 'mission_harbor_001',
    title: 'Pelabuhan Kharn',
    kind: 'hybrid_warfare',
    status: 'available',
    locationId: SITE,
    objectives: {
      rescue: true,
      rescueSec: 8,
      maxLost: 1,
      extract: { sec: 150, lzRadius: 45 },
      waves: 40,
      defendWaves: 0,
      homeBase: HOME.id,
      attackDelaySec: 45,
      firstDelaySec: 60,
      betweenWavesSec: 40,
      waveBase: 14,
      waveGrow: 3,
      killTarget: 1500,
      waveActiveMax: 28,
      safeSec: 0,
      rampSec: 0,
      defStartMax: 8,
      defMaxPerBase: 6,
      defGlobalMax: 16,
      activateRadius: 90,
      deactivateRadius: 150,
      recapReserve: 50,
      points: HARBOR_BASES.map((b) => ({ ...basePoint(b), rescue: b.rescue ?? null, hvt: b.hvt ?? null })),
    },
  },
  garrisonPosts: () => [],
  vehicles: [],
  atmosphere: { skyTop: '#3a4658', skyHorizon: '#c98a5a', fog: '#7a7a80', fogNear: 30, fogFar: 270, hemiSky: 0xb09a8a, hemiGround: 0x3e4046, sun: 0xff9a5a },
  terrain: { size: 900, base: '#585a5a', hue: [190, 210], sat: [4, 10], light: [26, 36], tile: 6 },
  seed: 6630,
  buildEnv: (collision, seed) => buildHarborEnvironment(collision, seed, HARBOR_BASES),
};
