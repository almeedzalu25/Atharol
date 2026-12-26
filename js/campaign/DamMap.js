import { buildDamEnvironment, DAM_BOUND } from '../../world/DamEnvironment.js';
import { L, baseLocation, basePoint, baseRegionRec, baseSign } from './MapKit.js';

const PARENT = 'mountains_rhaun_001';
const SITE = 'site_rhaun_upstream_001';

export const DAM_BASES = [
  { id: 'base_rhaun_upstream_001', kind: 'camp', name: 'Kamp Hulu Rhaun', category: 'military_base', x: 0, z: 270, tier: 1, reserve: 0, initial: 'player', sign: [-16, 14, 0] },
  { id: 'village_orren_001', kind: 'hamlet', name: 'Dusun Lembah Orren', category: 'village', x: -170, z: 150, tier: 3, reserve: 70, initial: 'enemy', sign: [14, 16, 0] },
  { id: 'industrial_plta_rhaun_001', kind: 'powerhouse', name: 'PLTA Rhaun', category: 'industrial_complex', x: 150, z: 110, tier: 4, reserve: 200, initial: 'enemy', sign: [-18, 20, 0] },
  { id: 'base_pilar_barat_001', kind: 'pillar', name: 'Pilar Bendungan Barat', category: 'military_base', x: -112, z: -28, tier: 3, reserve: 10, initial: 'enemy', sabotage: true, fuse: 25, sign: [0, 20, 0] },
  { id: 'base_pilar_timur_001', kind: 'pillar', name: 'Pilar Bendungan Timur', category: 'military_base', x: 112, z: -28, tier: 3, reserve: 10, initial: 'enemy', sabotage: true, fuse: 25, sign: [0, 20, 0] },
  { id: 'industrial_kerikil_001', kind: 'quarry', name: 'Tambang Kerikil Hilir', category: 'industrial_complex', x: -160, z: -190, tier: 5, reserve: 280, initial: 'enemy', sign: [-14, 22, 0] },
  { id: 'base_pengawas_hilir_001', kind: 'checkpoint', name: 'Pos Pengawas Hilir', category: 'military_base', x: 150, z: -200, tier: 4, reserve: 240, initial: 'enemy', sign: [22, 6, 0] },
  { id: 'base_benteng_hilir_001', kind: 'fort', name: 'Benteng Hilir Rhaun', category: 'military_base', x: 0, z: -285, tier: 6, reserve: 360, initial: 'enemy', sign: [0, 36, 0] },
];

const HOME = DAM_BASES[0];

export const DAM_MAP = {
  id: 'dam',
  title: 'Misi 7: Bendungan Rhaun',
  place: 'Lembah Bendungan Rhaun',
  tag: 'Lembah sungai · PASANG BOM di bendungan lalu SERBU',
  blurb: 'Dua pilar penyangga bendungan Rhaun dijaga pasukan musuh. Pasang bom di kedua pilar (butuh waktu), lalu menjauh sebelum meledak: ledakan menewaskan semua yang berada di dekatnya, termasuk kamu. Setelah itu serbu semua pos di hilir. Sekitar 1500 musuh.',
  missionId: 'mission_dam_001',
  homeId: HOME.id,
  halfBound: DAM_BOUND,
  spawn: { x: 0, y: 0, z: 256, yaw: 0 },
  defaultLocationId: SITE,
  bases: DAM_BASES,
  parents: [
    L(PARENT, 'Lembah Bendungan Rhaun', 'mountains', 'country_velkar_001'),
    L(SITE, 'Titik Awal Rhaun', 'mission_site', PARENT),
  ],
  locations: DAM_BASES.map((b) => baseLocation(b, PARENT)),
  regions: [{ id: 'region_rhaun_zone_001', locationId: PARENT, bounds: [-345, -345, 345, 345] }, ...DAM_BASES.map(baseRegionRec)],
  signs: DAM_BASES.map(baseSign),
  mission: {
    id: 'mission_dam_001',
    title: 'Bendungan Rhaun',
    kind: 'hybrid_warfare',
    status: 'available',
    locationId: SITE,
    objectives: {
      infiltrate: true,
      airLock: false,
      sabotageSec: 8,
      sabotageLabel: 'Pilar berbom',
      blastRadius: 30,
      infiltrateDoneBanner: 'BENDUNGAN HANCUR — SERBU SEMUA POS DI HILIR!',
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
      safeSec: 30,
      rampSec: 90,
      defStartMax: 6,
      defMaxPerBase: 6,
      defGlobalMax: 14,
      activateRadius: 85,
      deactivateRadius: 140,
      recapReserve: 50,
      points: DAM_BASES.map((b) => ({ ...basePoint(b), sabotage: !!b.sabotage, fuse: b.fuse ?? 0 })),
    },
  },
  garrisonPosts: () => [],
  vehicles: [],
  atmosphere: { skyTop: '#5d86a8', skyHorizon: '#c4d4de', fog: '#9fb2bd', fogNear: 40, fogFar: 300, hemiSky: 0xbcd0e0, hemiGround: 0x4b5248, sun: 0xfff2d8 },
  terrain: { size: 900, base: '#59644a', hue: [85, 110], sat: [18, 30], light: [26, 38], tile: 6 },
  seed: 8821,
  buildEnv: (collision, seed) => buildDamEnvironment(collision, seed, DAM_BASES),
};
