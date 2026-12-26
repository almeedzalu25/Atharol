import { buildSnowEnvironment, SNOW_BOUND } from '../../world/SnowEnvironment.js';
import { L, baseLocation, basePoint, baseRegionRec, baseSign } from './MapKit.js';

const PARENT = 'mountain_hyvarn_001';
const SITE = 'site_hyvarn_insertion_001';

export const SNOW_BASES = [
  { id: 'base_hyvarn_camp_001', kind: 'camp', name: 'Pos Penyusupan Hyvarn', category: 'military_base', x: 0, z: 270, tier: 1, reserve: 0, initial: 'player', sign: [-16, 14, 0] },
  { id: 'base_aa_gletser_001', kind: 'aa', name: 'Baterai AA Gletser Barat', category: 'military_base', x: -190, z: 150, tier: 3, reserve: 10, initial: 'enemy', sabotage: true, sign: [0, 14, 0] },
  { id: 'base_aa_kelabu_001', kind: 'aa', name: 'Baterai AA Punggung Kelabu', category: 'military_base', x: 200, z: 110, tier: 3, reserve: 10, initial: 'enemy', sabotage: true, sign: [0, 14, 0] },
  { id: 'base_aa_jurang_001', kind: 'aa', name: 'Baterai AA Jurang Beku', category: 'military_base', x: 0, z: 40, tier: 3, reserve: 10, initial: 'enemy', sabotage: true, sign: [0, 14, 0] },
  { id: 'industrial_verhal_001', kind: 'miners', name: 'Kamp Penambang Verhal', category: 'industrial_complex', x: -200, z: -70, tier: 3, reserve: 240, initial: 'enemy', sign: [-14, 16, 0] },
  { id: 'base_orhun_001', kind: 'bridge', name: 'Jembatan Es Orhun', category: 'military_base', x: 170, z: -90, tier: 4, reserve: 260, initial: 'enemy', sign: [0, 14, 0] },
  { id: 'industrial_uplink_001', kind: 'uplink', name: 'Stasiun Uplink Hyvarn', category: 'industrial_complex', x: 50, z: -200, tier: 5, reserve: 300, initial: 'enemy', sign: [-24, 14, 0] },
  { id: 'base_puncak_001', kind: 'summit', name: 'Benteng Puncak Hyvarn', category: 'military_base', x: 0, z: -285, tier: 6, reserve: 340, initial: 'enemy', sign: [0, 36, 0] },
];

const HOME = SNOW_BASES[0];

export const SNOW_MAP = {
  id: 'snow',
  title: 'Misi 3: Garis Beku',
  place: 'Pegunungan Hyvarn',
  tag: 'Badai salju · INFILTRASI lalu SERBU',
  blurb: 'Menyusup senyap dalam badai, ledakkan 3 baterai AA yang melindungi uplink Palu Langit, lalu serbu Benteng Puncak. Dukungan udara terkunci sampai baterai hancur. Sekitar 1500 musuh.',
  missionId: 'mission_snow_001',
  homeId: HOME.id,
  halfBound: SNOW_BOUND,
  snow: true,
  spawn: { x: 0, y: 0, z: 256, yaw: 0 },
  defaultLocationId: SITE,
  bases: SNOW_BASES,
  parents: [
    L(PARENT, 'Pegunungan Hyvarn', 'mountains', 'country_velkar_001'),
    L(SITE, 'Titik Penyusupan Hyvarn', 'mission_site', PARENT),
  ],
  locations: SNOW_BASES.map((b) => baseLocation(b, PARENT)),
  regions: [{ id: 'region_hyvarn_zone_001', locationId: PARENT, bounds: [-345, -345, 345, 345] }, ...SNOW_BASES.map(baseRegionRec)],
  signs: SNOW_BASES.map(baseSign),
  mission: {
    id: 'mission_snow_001',
    title: 'Garis Beku',
    kind: 'hybrid_warfare',
    status: 'available',
    locationId: SITE,
    objectives: {
      infiltrate: true,
      sabotageSec: 16,
      waves: 12,
      defendWaves: 0,
      homeBase: HOME.id,
      attackDelaySec: 45,
      firstDelaySec: 60,
      betweenWavesSec: 45,
      waveBase: 14,
      waveGrow: 3,
      killTarget: 1500,
      waveActiveMax: 28,
      safeSec: 0,
      rampSec: 0,
      defStartMax: 6,
      defMaxPerBase: 5,
      defGlobalMax: 14,
      activateRadius: 85,
      deactivateRadius: 140,
      recapReserve: 50,
      blizzard: { sightMul: 0.45, fogFar: 110 },
      points: SNOW_BASES.map((b) => ({ ...basePoint(b), sabotage: !!b.sabotage })),
    },
  },
  garrisonPosts: () => [],
  vehicles: [],
  atmosphere: { skyTop: '#5f78a0', skyHorizon: '#c4b8d4', fog: '#b4bcd2', fogNear: 25, fogFar: 280, hemiSky: 0xc4d0ec, hemiGround: 0x7a88a8, sun: 0xffd6c8 },
  terrain: { size: 900, base: '#e8eef3', hue: [200, 214], sat: [18, 34], light: [84, 95], tile: 6 },
  seed: 4417,
  buildEnv: (collision, seed) => buildSnowEnvironment(collision, seed, SNOW_BASES),
};
