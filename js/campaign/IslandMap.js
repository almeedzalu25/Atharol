import { buildIslandEnvironment, islandPosts, ISLAND_BOUND } from '../../world/IslandEnvironment.js';
import { L, baseLocation, basePoint, baseRegion, baseRegionRec, baseSign } from './MapKit.js';

const PARENT = 'region_pulau_merbau_001';
const SITE = 'site_pantai_merbau_001';
const ISLAND_LOC = 'region_kepulauan_merbau_zone_001';

// kind = templat geometri pembangun lingkungan; tier = kekuatan pasukan; reserve = kuota pasukan base.
export const ISLAND_BASES = [
  { id: 'base_pantai_alpha_001', kind: 'beachhead', name: 'Pantai Pendaratan Alpha', category: 'military_base', x: 0, z: 270, tier: 1, reserve: 0, initial: 'player', sign: [-12, -24, 0] },
  { id: 'port_sorrel_001', kind: 'port', name: 'Pelabuhan Sorrel', category: 'port', x: -190, z: 190, tier: 1, reserve: 150, initial: 'enemy', sign: [0, 12, 0] },
  { id: 'village_nirmala_001', kind: 'village', name: 'Desa Nirmala', category: 'village', x: 170, z: 170, tier: 2, reserve: 150, initial: 'enemy', sign: [-12, 0, 0] },
  { id: 'plantation_tamar_001', kind: 'compound', name: 'Perkebunan Tamar', category: 'plantation', x: -40, z: 110, tier: 2, reserve: 160, initial: 'neutral', sign: [-8, 8, 0] },
  { id: 'base_bunker_karang_001', kind: 'bunker', name: 'Bunker Karang', category: 'military_base', x: 270, z: -20, tier: 3, reserve: 170, initial: 'enemy', sign: [-11, 5, 0] },
  { id: 'base_radar_bukit_kelabu_001', kind: 'radar', name: 'Stasiun Radar Bukit Kelabu', category: 'military_base', x: -250, z: -60, tier: 4, reserve: 170, initial: 'enemy', sign: [0, 12, 0] },
  { id: 'base_taruna_airstrip_001', kind: 'airstrip', name: 'Lapangan Udara Taruna', category: 'military_base', x: 110, z: -100, tier: 5, reserve: 180, initial: 'enemy', sign: [0, 12, 0] },
  { id: 'base_aldervane_001', kind: 'fortress', name: 'Benteng Aldervane', category: 'military_base', x: -10, z: -250, tier: 6, reserve: 200, initial: 'enemy', sign: [0, 12, 0] },
];

const HOME = ISLAND_BASES[0];

export const ISLAND_MAP = {
  id: 'island',
  title: 'Misi 1: Gelombang Pasang',
  place: 'Pulau Merbau',
  tag: 'Pulau tropis · SERBU',
  blurb: 'Mendarat di pantai selatan Pulau Merbau lalu rebut 7 base musuh sampai Benteng Aldervane. Sekitar 1500 musuh.',
  missionId: 'mission_island_001',
  homeId: HOME.id,
  halfBound: ISLAND_BOUND,
  spawn: { x: 0, y: 0, z: 264, yaw: 0 },
  defaultLocationId: SITE,
  bases: ISLAND_BASES,
  parents: [
    L(PARENT, 'Pulau Merbau', 'region', 'country_velkar_001'),
    L(SITE, 'Pantai Merbau Barat', 'mission_site', PARENT),
  ],
  locations: ISLAND_BASES.map((b) => baseLocation(b, PARENT)),
  regions: [{ id: ISLAND_LOC, locationId: PARENT, bounds: [-345, -345, 345, 345] }, ...ISLAND_BASES.map(baseRegionRec)],
  signs: ISLAND_BASES.map(baseSign),
  mission: {
    id: 'mission_island_001',
    title: 'Gelombang Pasang',
    kind: 'hybrid_warfare',
    status: 'available',
    locationId: SITE,
    objectives: {
      waves: 12,
      defendWaves: 0,
      homeBase: HOME.id,
      firstDelaySec: 70,
      betweenWavesSec: 45,
      waveBase: 14,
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
      points: ISLAND_BASES.map(basePoint),
    },
  },
  garrisonPosts: () => islandPosts(HOME.x, HOME.z),
  vehicles: [
    { id: 'veh_jeep_isl_001', x: -16, z: 282, yaw: 0 },
    { id: 'veh_jeep_isl_002', x: 16, z: 282, yaw: 0 },
    { id: 'veh_jeep_isl_003', x: -70, z: 215, yaw: Math.PI / 2 },
    { id: 'veh_jeep_isl_004', x: 90, z: 140, yaw: Math.PI / 2 },
  ],
  atmosphere: { skyTop: '#d9743a', skyHorizon: '#ffd9a0', fog: '#f2c99a', fogNear: 100, fogFar: 460, hemiSky: 0xffdcb0, hemiGround: 0x6a6a38, sun: 0xffb36a },
  terrain: { size: 700, base: '#7a8a3a', hue: [64, 92], sat: [34, 52], light: [28, 46], tile: 7 },
  seed: 2201,
  buildEnv: (collision, seed) => buildIslandEnvironment(collision, seed, ISLAND_BASES),
};
export { baseRegion };
