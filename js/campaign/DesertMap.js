import { buildDesertEnvironment, desertPosts, DESERT_BOUND } from '../../world/DesertEnvironment.js';
import { L, baseLocation, basePoint, baseRegionRec, baseSign } from './MapKit.js';

const PARENT = 'desert_padang_sahrab_001';
const SITE = 'site_karrak_perimeter_001';

export const DESERT_BASES = [
  { id: 'base_karrak_001', kind: 'airbase', name: 'Pangkalan Udara Karrak', category: 'military_base', x: 0, z: 235, tier: 1, reserve: 0, initial: 'player', sign: [-16, -52, 0] },
  { id: 'industrial_dhurran_001', kind: 'refinery', name: 'Kilang Minyak Dhurran', category: 'industrial_complex', x: -200, z: 150, tier: 2, reserve: 140, initial: 'enemy', sign: [-12, 0, 0] },
  { id: 'industrial_sabrak_001', kind: 'mine', name: 'Tambang Sabrak', category: 'industrial_complex', x: 210, z: 170, tier: 2, reserve: 150, initial: 'enemy', sign: [0, 12, 0] },
  { id: 'village_qarun_001', kind: 'oasis', name: 'Oasis Qarun', category: 'village', x: -60, z: 20, tier: 3, reserve: 150, initial: 'neutral', sign: [0, 12, 0] },
  { id: 'base_hamra_001', kind: 'fort', name: 'Pos Benteng Hamra', category: 'military_base', x: 250, z: -50, tier: 4, reserve: 160, initial: 'enemy', sign: [0, 12, 0] },
  { id: 'base_zeheb_radar_001', kind: 'radar', name: 'Stasiun Radar Zeheb', category: 'military_base', x: -250, z: -80, tier: 4, reserve: 160, initial: 'enemy', sign: [0, 12, 0] },
  { id: 'industrial_kharat_001', kind: 'railyard', name: 'Depot Kereta Kharat', category: 'industrial_complex', x: 80, z: -150, tier: 5, reserve: 170, initial: 'enemy', sign: [-12, 0, 0] },
  { id: 'base_malkhet_001', kind: 'citadel', name: 'Benteng Malkhet', category: 'military_base', x: -20, z: -270, tier: 6, reserve: 200, initial: 'enemy', sign: [0, 12, 0] },
];

const HOME = DESERT_BASES[0];

export const DESERT_MAP = {
  id: 'desert',
  title: 'Misi 2: Benteng Terakhir',
  place: 'Padang Sahrab',
  tag: 'Gurun industri · BERTAHAN lalu SERANG',
  blurb: 'Pertahankan Pangkalan Udara Karrak dari 8 gelombang serbuan, lalu balas menyerang 7 base sampai Benteng Malkhet. Sekitar 1500 musuh.',
  missionId: 'mission_desert_001',
  homeId: HOME.id,
  halfBound: DESERT_BOUND,
  spawn: { x: 0, y: 0, z: 222, yaw: 0 },
  defaultLocationId: SITE,
  bases: DESERT_BASES,
  parents: [
    L(PARENT, 'Padang Sahrab', 'desert', 'country_velkar_001'),
    L(SITE, 'Perimeter Karrak', 'mission_site', PARENT),
  ],
  locations: DESERT_BASES.map((b) => baseLocation(b, PARENT)),
  regions: [{ id: 'region_padang_sahrab_zone_001', locationId: PARENT, bounds: [-345, -345, 345, 345] }, ...DESERT_BASES.map(baseRegionRec)],
  signs: DESERT_BASES.map(baseSign),
  mission: {
    id: 'mission_desert_001',
    title: 'Benteng Terakhir',
    kind: 'hybrid_warfare',
    status: 'available',
    locationId: SITE,
    objectives: {
      waves: 14,
      defendWaves: 8,
      defendWaveBase: 16,
      homeBase: HOME.id,
      attackDelaySec: 40,
      firstDelaySec: 60,
      betweenWavesSec: 40,
      waveBase: 16,
      waveGrow: 3,
      killTarget: 1500,
      waveActiveMax: 28,
      safeSec: 60,
      rampSec: 120,
      defStartMax: 6,
      defMaxPerBase: 6,
      defGlobalMax: 12,
      activateRadius: 110,
      deactivateRadius: 170,
      recapReserve: 50,
      points: DESERT_BASES.map(basePoint),
    },
  },
  garrisonPosts: () => desertPosts(HOME.x, HOME.z),
  vehicles: [
    { id: 'veh_jeep_des_001', x: -14, z: 222, yaw: 0 },
    { id: 'veh_jeep_des_002', x: 20, z: 224, yaw: 0 },
    { id: 'veh_jeep_des_003', x: 60, z: 150, yaw: Math.PI / 2 },
    { id: 'veh_jeep_des_004', x: -110, z: 95, yaw: Math.PI / 2 },
  ],
  atmosphere: { skyTop: '#a8744e', skyHorizon: '#f0b890', fog: '#d9a37c', fogNear: 45, fogFar: 300, hemiSky: 0xffd6b0, hemiGround: 0x8a5a3a, sun: 0xffc890 },
  terrain: { size: 900, base: '#b5703f', hue: [14, 26], sat: [44, 60], light: [42, 56], tile: 6 },
  seed: 3302,
  buildEnv: (collision, seed) => buildDesertEnvironment(collision, seed, DESERT_BASES),
};
