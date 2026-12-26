import { buildFarmEnvironment, FARM_BOUND } from '../../world/FarmEnvironment.js';
import { L, baseLocation, basePoint, baseRegionRec, baseSign } from './MapKit.js';

const PARENT = 'mountains_ostra_001';
const SITE = 'site_ostra_field_001';

export const FARM_BASES = [
  { id: 'base_ostra_field_001', kind: 'camp', name: 'Lapangan Penjemputan Ostra', category: 'military_base', x: 0, z: 270, tier: 1, reserve: 0, initial: 'player', sign: [-16, 14, 0] },
  { id: 'village_ladang_ostra_001', kind: 'farm', name: 'Desa Ladang Ostra', category: 'village', x: -170, z: 140, tier: 3, reserve: 70, initial: 'enemy', sign: [14, 16, 0] },
  { id: 'industrial_gandum_001', kind: 'mill', name: 'Penggilingan Gandum Ostra', category: 'industrial_complex', x: 160, z: 120, tier: 3, reserve: 80, initial: 'enemy', sign: [-18, 20, 0] },
  { id: 'industrial_silo_ostra_001', kind: 'silo', name: 'Silo Raksasa Ostra', category: 'industrial_complex', x: -40, z: 0, tier: 4, reserve: 220, initial: 'enemy', sign: [-24, 14, 0] },
  { id: 'village_ternak_selatan_001', kind: 'ranch', name: 'Peternakan Selatan', category: 'village', x: 170, z: -90, tier: 4, reserve: 200, initial: 'enemy', sign: [-32, 4, 0] },
  { id: 'village_kincir_001', kind: 'windmill', name: 'Kincir Angin Bukit Merah', category: 'village', x: -180, z: -120, tier: 4, reserve: 240, initial: 'enemy', sign: [14, 20, 0] },
  { id: 'base_lintasan_ostra_001', kind: 'crossing', name: 'Pos Lintasan Ostra', category: 'military_base', x: 40, z: -200, tier: 5, reserve: 300, initial: 'enemy', sign: [22, 6, 0] },
  { id: 'base_benteng_tuan_tanah_001', kind: 'fort', name: 'Benteng Tuan Tanah Ostra', category: 'military_base', x: 0, z: -285, tier: 6, reserve: 360, initial: 'enemy', sign: [0, 36, 0] },
];

const HOME = FARM_BASES[0];

export const FARM_MAP = {
  id: 'farm',
  title: 'Misi 9: Ladang Ostra',
  place: 'Perbukitan Ladang Ostra',
  tag: 'Ladang & bukit · KUASAI SEMUA lalu BERTAHAN sampai HELI',
  blurb: 'Rebut seluruh desa dan pos di perbukitan Ostra. Begitu semua dikuasai, heli ekstraksi dipanggil dan butuh waktu tiba: pertahankan lapangan penjemputan dari gelombang musuh, lalu naik ke heli. Sekitar 1500 musuh.',
  missionId: 'mission_farm_001',
  homeId: HOME.id,
  halfBound: FARM_BOUND,
  spawn: { x: 0, y: 0, z: 256, yaw: 0 },
  defaultLocationId: SITE,
  bases: FARM_BASES,
  parents: [
    L(PARENT, 'Perbukitan Ladang Ostra', 'mountains', 'country_velkar_001'),
    L(SITE, 'Titik Awal Ostra', 'mission_site', PARENT),
  ],
  locations: FARM_BASES.map((b) => baseLocation(b, PARENT)),
  regions: [{ id: 'region_ostra_zone_001', locationId: PARENT, bounds: [-345, -345, 345, 345] }, ...FARM_BASES.map(baseRegionRec)],
  signs: FARM_BASES.map(baseSign),
  mission: {
    id: 'mission_farm_001',
    title: 'Ladang Ostra',
    kind: 'hybrid_warfare',
    status: 'available',
    locationId: SITE,
    objectives: {
      extract: { sec: 150, lzRadius: 45 },
      waves: 40,
      defendWaves: 0,
      homeBase: HOME.id,
      attackDelaySec: 40,
      firstDelaySec: 70,
      betweenWavesSec: 40,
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
      points: FARM_BASES.map((b) => basePoint(b)),
    },
  },
  garrisonPosts: () => [],
  vehicles: [],
  atmosphere: { skyTop: '#5a8fc4', skyHorizon: '#dbe6ee', fog: '#b4c8d2', fogNear: 60, fogFar: 340, hemiSky: 0xcfe0ee, hemiGround: 0x5a6a3e, sun: 0xfff0cc },
  terrain: { size: 900, base: '#6f8a44', hue: [75, 100], sat: [28, 44], light: [32, 46], tile: 6 },
  seed: 5307,
  buildEnv: (collision, seed) => buildFarmEnvironment(collision, seed, FARM_BASES),
};
