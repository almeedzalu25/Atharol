import { buildJungleEnvironment, JUNGLE_BOUND } from '../../world/JungleEnvironment.js';
import { L, baseLocation, basePoint, baseRegionRec, baseSign } from './MapKit.js';

const PARENT = 'forest_zerran_001';
const SITE = 'site_zerran_landing_001';

export const JUNGLE_BASES = [
  { id: 'base_zerran_landing_001', kind: 'camp', name: 'Titik Pendaratan Zerran', category: 'military_base', x: 0, z: 270, tier: 1, reserve: 0, initial: 'player', sign: [-16, 14, 0] },
  { id: 'village_ketan_001', kind: 'swamp', name: 'Kamp Rawa Ketan', category: 'village', x: -180, z: 130, tier: 3, reserve: 70, initial: 'enemy', hvt: { name: 'Kolonel Rasko Dahl' }, sign: [14, 16, 0] },
  { id: 'village_sungai_merah_001', kind: 'river', name: 'Dusun Sungai Merah', category: 'village', x: 190, z: 90, tier: 3, reserve: 70, initial: 'enemy', hvt: { name: 'Mayor Selvi Orn' }, sign: [-14, 16, 0] },
  { id: 'industrial_belalai_001', kind: 'smuggler', name: 'Pos Penyelundup Belalai', category: 'industrial_complex', x: -20, z: -30, tier: 4, reserve: 90, initial: 'enemy', hvt: { name: 'Kapten Joren Vask' }, sign: [14, 18, 0] },
  { id: 'industrial_tarsa_001', kind: 'plantation', name: 'Perkebunan Liar Tarsa', category: 'industrial_complex', x: -170, z: -110, tier: 4, reserve: 220, initial: 'enemy', sign: [-18, 20, 0] },
  { id: 'base_orlo_001', kind: 'bridge', name: 'Jembatan Gantung Orlo', category: 'military_base', x: 150, z: -120, tier: 4, reserve: 240, initial: 'enemy', sign: [18, 20, 0] },
  { id: 'industrial_olah_001', kind: 'factory', name: 'Pabrik Olahan Gelap Moren', category: 'industrial_complex', x: 30, z: -200, tier: 5, reserve: 300, initial: 'enemy', sign: [-22, 18, 0] },
  { id: 'base_benteng_zerran_001', kind: 'fort', name: 'Benteng Hutan Zerran', category: 'military_base', x: 0, z: -285, tier: 6, reserve: 360, initial: 'enemy', sign: [0, 36, 0] },
];

const HOME = JUNGLE_BASES[0];

export const JUNGLE_MAP = {
  id: 'jungle',
  title: 'Misi 6: Pemburu Rimba',
  place: 'Hutan Hujan Zerran',
  tag: 'Hutan hujan · BURU 3 KOMANDAN lalu SERBU',
  blurb: 'Di hutan hujan Zerran, tiga komandan milisi bersembunyi di kamp mereka. Mereka jauh lebih tahan dan baru muncul saat kamu mendekat. Tumbangkan ketiganya, rebut semua base, lalu serbu benteng. Sekitar 1500 musuh.',
  missionId: 'mission_jungle_001',
  homeId: HOME.id,
  rain: true,
  halfBound: JUNGLE_BOUND,
  spawn: { x: 0, y: 0, z: 256, yaw: 0 },
  defaultLocationId: SITE,
  bases: JUNGLE_BASES,
  parents: [
    L(PARENT, 'Hutan Hujan Zerran', 'forest', 'country_velkar_001'),
    L(SITE, 'Titik Awal Zerran', 'mission_site', PARENT),
  ],
  locations: JUNGLE_BASES.map((b) => baseLocation(b, PARENT)),
  regions: [{ id: 'region_zerran_zone_001', locationId: PARENT, bounds: [-345, -345, 345, 345] }, ...JUNGLE_BASES.map(baseRegionRec)],
  signs: JUNGLE_BASES.map(baseSign),
  mission: {
    id: 'mission_jungle_001',
    title: 'Pemburu Rimba',
    kind: 'hybrid_warfare',
    status: 'available',
    locationId: SITE,
    objectives: {
      waves: 12,
      defendWaves: 0,
      homeBase: HOME.id,
      attackDelaySec: 40,
      firstDelaySec: 70,
      betweenWavesSec: 45,
      waveBase: 14,
      waveGrow: 3,
      killTarget: 1500,
      waveActiveMax: 28,
      safeSec: 45,
      rampSec: 90,
      defStartMax: 6,
      defMaxPerBase: 6,
      defGlobalMax: 14,
      activateRadius: 85,
      deactivateRadius: 140,
      recapReserve: 50,
      points: JUNGLE_BASES.map((b) => ({ ...basePoint(b), hvt: b.hvt ?? null })),
    },
  },
  garrisonPosts: () => [],
  vehicles: [],
  atmosphere: { skyTop: '#6a7a4a', skyHorizon: '#c4c88a', fog: '#8a9460', fogNear: 18, fogFar: 200, hemiSky: 0xc4d08a, hemiGround: 0x3a3a22, sun: 0xffe6a0 },
  terrain: { size: 900, base: '#566a30', hue: [70, 95], sat: [34, 50], light: [22, 34], tile: 6 },
  seed: 7741,
  buildEnv: (collision, seed) => buildJungleEnvironment(collision, seed, JUNGLE_BASES),
};
