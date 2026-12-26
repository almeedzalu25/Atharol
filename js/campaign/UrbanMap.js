import { buildUrbanEnvironment, URBAN_BOUND } from '../../world/UrbanEnvironment.js';
import { L, baseLocation, basePoint, baseRegionRec, baseSign } from './MapKit.js';

const PARENT = 'city_kassel_001';
const SITE = 'site_kassel_command_001';

export const URBAN_BASES = [
  { id: 'base_kassel_command_001', kind: 'camp', name: 'Pos Komando Kassel', category: 'military_base', x: 0, z: 270, tier: 1, reserve: 0, initial: 'player', sign: [-16, 14, 0] },
  { id: 'hostage_santa_mira_001', kind: 'hospital', name: 'Rumah Sakit Santa Mira', category: 'village', x: -170, z: 150, tier: 3, reserve: 14, initial: 'enemy', rescue: { deadline: 330 }, sign: [0, 18, 0] },
  { id: 'hostage_sekolah_001', kind: 'school', name: 'Sekolah Dasar Kassel', category: 'village', x: 180, z: 165, tier: 3, reserve: 14, initial: 'enemy', rescue: { deadline: 400 }, sign: [0, 18, 0] },
  { id: 'hostage_alder_001', kind: 'metro', name: 'Stasiun Metro Alder', category: 'industrial_complex', x: -30, z: 45, tier: 3, reserve: 16, initial: 'enemy', rescue: { deadline: 470 }, sign: [0, 18, 0] },
  { id: 'hostage_grand_001', kind: 'hotel', name: 'Hotel Grand Kassel', category: 'village', x: 160, z: -20, tier: 3, reserve: 16, initial: 'enemy', rescue: { deadline: 540 }, sign: [0, 18, 0] },
  { id: 'base_plaza_001', kind: 'plaza', name: 'Alun-alun Runtuh Kassel', category: 'military_base', x: -150, z: -90, tier: 4, reserve: 320, initial: 'enemy', sign: [-20, 20, 0] },
  { id: 'industrial_brenn_001', kind: 'flyover', name: 'Jalan Layang Brenn', category: 'industrial_complex', x: 40, z: -175, tier: 5, reserve: 380, initial: 'enemy', sign: [-18, 22, 0] },
  { id: 'base_pemberontak_001', kind: 'hq', name: 'Markas Pemberontak Kassel', category: 'military_base', x: 0, z: -285, tier: 6, reserve: 440, initial: 'enemy', sign: [0, 36, 0] },
];

const HOME = URBAN_BASES[0];

export const URBAN_MAP = {
  id: 'urban',
  title: 'Misi 5: Reruntuhan Kassel',
  place: 'Kota Kassel',
  tag: 'Kota runtuh · SELAMATKAN SANDERA lalu SERBU',
  blurb: 'Empat kelompok sandera terjebak di gedung-gedung Kota Kassel, tiap kelompok punya tenggat. Selamatkan sebanyak mungkin (maksimal 1 boleh gugur), lalu serbu Markas Pemberontak. Sekitar 1500 musuh.',
  missionId: 'mission_urban_001',
  homeId: HOME.id,
  halfBound: URBAN_BOUND,
  spawn: { x: 0, y: 0, z: 256, yaw: 0 },
  defaultLocationId: SITE,
  bases: URBAN_BASES,
  parents: [
    L(PARENT, 'Kota Kassel', 'city', 'country_velkar_001'),
    L(SITE, 'Titik Awal Operasi Kassel', 'mission_site', PARENT),
  ],
  locations: URBAN_BASES.map((b) => baseLocation(b, PARENT)),
  regions: [{ id: 'region_kassel_zone_001', locationId: PARENT, bounds: [-345, -345, 345, 345] }, ...URBAN_BASES.map(baseRegionRec)],
  signs: URBAN_BASES.map(baseSign),
  mission: {
    id: 'mission_urban_001',
    title: 'Reruntuhan Kassel',
    kind: 'hybrid_warfare',
    status: 'available',
    locationId: SITE,
    objectives: {
      rescue: true,
      rescueSec: 8,
      maxLost: 1,
      waves: 14,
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
      defStartMax: 8,
      defMaxPerBase: 6,
      defGlobalMax: 16,
      activateRadius: 90,
      deactivateRadius: 150,
      recapReserve: 50,
      points: URBAN_BASES.map((b) => ({ ...basePoint(b), rescue: b.rescue ?? null })),
    },
  },
  garrisonPosts: () => [],
  vehicles: [],
  atmosphere: { skyTop: '#4a5666', skyHorizon: '#aab8c4', fog: '#8a98a4', fogNear: 25, fogFar: 260, hemiSky: 0xb4c4d4, hemiGround: 0x3e4448, sun: 0xdde8f0 },
  terrain: { size: 900, base: '#5c6460', hue: [150, 190], sat: [6, 14], light: [28, 40], tile: 6 },
  seed: 6633,
  buildEnv: (collision, seed) => buildUrbanEnvironment(collision, seed, URBAN_BASES),
};
