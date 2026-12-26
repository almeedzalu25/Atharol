import { buildFogCityEnvironment, FOGCITY_BOUND } from '../../world/FogCityEnvironment.js';
import { L, baseLocation, basePoint, baseRegionRec, baseSign } from './MapKit.js';

const PARENT = 'city_vyrenn_001';
const SITE = 'site_vyrenn_overwatch_001';

export const FOGCITY_BASES = [
  { id: 'base_vyrenn_overwatch_001', kind: 'camp', name: 'Pos Pengintai Vyrenn', category: 'military_base', x: 0, z: 270, tier: 1, reserve: 0, initial: 'player', sign: [-16, 14, 0] },
  { id: 'base_artileri_vyr_001', kind: 'artillery', name: 'Baterai Artileri Vyr', category: 'military_base', x: -150, z: 130, tier: 3, reserve: 40, initial: 'enemy', designate: true, sign: [0, 28, 0] },
  { id: 'industrial_radar_vyr_001', kind: 'radar', name: 'Menara Radar Vyr', category: 'industrial_complex', x: 150, z: 100, tier: 3, reserve: 40, initial: 'enemy', designate: true, sign: [0, 28, 0] },
  { id: 'industrial_bbm_vyr_001', kind: 'fuel', name: 'Depot Bahan Bakar Vyr', category: 'industrial_complex', x: 0, z: -40, tier: 4, reserve: 50, initial: 'enemy', designate: true, sign: [-24, 14, 0] },
  { id: 'base_kantor_pusat_vyr_001', kind: 'office', name: 'Kantor Pusat Vyrenn', category: 'military_base', x: -130, z: -190, tier: 5, reserve: 300, initial: 'enemy', sign: [-14, 28, 0] },
  { id: 'industrial_stasiun_vyr_001', kind: 'station', name: 'Stasiun Kereta Vyrenn', category: 'industrial_complex', x: 130, z: -190, tier: 5, reserve: 300, initial: 'enemy', sign: [14, 30, 0] },
  { id: 'village_pasar_vyr_001', kind: 'market', name: 'Pasar Tua Vyrenn', category: 'village', x: 150, z: -60, tier: 4, reserve: 240, initial: 'enemy', sign: [34, 8, 0] },
  { id: 'base_benteng_vyrenn_001', kind: 'fort', name: 'Benteng Kota Vyrenn', category: 'military_base', x: 0, z: -285, tier: 6, reserve: 360, initial: 'enemy', sign: [0, 36, 0] },
];

const HOME = FOGCITY_BASES[0];

export const FOGCITY_MAP = {
  id: 'fogcity',
  title: 'Misi 8: Kabut Vyrenn',
  place: 'Kota Vyrenn',
  tag: 'Kota berkabut · PANDU SERANGAN UDARA lalu SERBU',
  blurb: 'Kabut pekat menyelimuti Vyrenn. Tiga situs musuh harus dipandu: pandang tiap situs dari jarak 55-170 m dan tahan di tengah layar sampai serangan udara menghantamnya. Setelah itu serbu semua yang tersisa. Sekitar 1500 musuh.',
  missionId: 'mission_fogcity_001',
  homeId: HOME.id,
  halfBound: FOGCITY_BOUND,
  spawn: { x: 0, y: 0, z: 256, yaw: 0 },
  defaultLocationId: SITE,
  bases: FOGCITY_BASES,
  parents: [
    L(PARENT, 'Kota Vyrenn', 'city', 'country_velkar_001'),
    L(SITE, 'Titik Awal Vyrenn', 'mission_site', PARENT),
  ],
  locations: FOGCITY_BASES.map((b) => baseLocation(b, PARENT)),
  regions: [{ id: 'region_vyrenn_zone_001', locationId: PARENT, bounds: [-345, -345, 345, 345] }, ...FOGCITY_BASES.map(baseRegionRec)],
  signs: FOGCITY_BASES.map(baseSign),
  mission: {
    id: 'mission_fogcity_001',
    title: 'Kabut Vyrenn',
    kind: 'hybrid_warfare',
    status: 'available',
    locationId: SITE,
    objectives: {
      designate: true,
      designateSec: 6,
      designateMin: 55,
      designateMax: 170,
      designateAngle: 0.35,
      nightSight: 0.7,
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
      safeSec: 20,
      rampSec: 60,
      defStartMax: 8,
      defMaxPerBase: 6,
      defGlobalMax: 16,
      activateRadius: 125,
      deactivateRadius: 190,
      recapReserve: 50,
      points: FOGCITY_BASES.map((b) => ({ ...basePoint(b), designate: !!b.designate })),
    },
  },
  garrisonPosts: () => [],
  vehicles: [],
  atmosphere: { skyTop: '#6b7480', skyHorizon: '#b8bec2', fog: '#a4abb0', fogNear: 8, fogFar: 95, hemiSky: 0xb7bec4, hemiGround: 0x3e4246, sun: 0xdde4e8 },
  terrain: { size: 900, base: '#4b4e52', hue: [200, 215], sat: [4, 10], light: [22, 32], tile: 6 },
  seed: 9164,
  buildEnv: (collision, seed) => buildFogCityEnvironment(collision, seed, FOGCITY_BASES),
};
