import { buildPortEnvironment, PORT_BOUND, PORT_ROUTE } from '../../world/PortEnvironment.js';
import { L, baseLocation, basePoint, baseRegionRec, baseSign } from './MapKit.js';

const PARENT = 'city_lorvane_001';
const SITE = 'site_lorvane_dock_001';

export const PORT_BASES = [
  { id: 'base_lorvane_dock_001', kind: 'dock', name: 'Dermaga Selatan Lorvane', category: 'military_base', x: 0, z: 270, tier: 1, reserve: 0, initial: 'player', sign: [-18, 14, 0] },
  { id: 'industrial_brevan_001', kind: 'yard', name: 'Gudang Kontainer Brevan', category: 'industrial_complex', x: 0, z: 150, tier: 2, reserve: 150, initial: 'enemy', sign: [16, 16, 0] },
  { id: 'village_selmar_001', kind: 'market', name: 'Pasar Ikan Selmar', category: 'village', x: -120, z: 95, tier: 3, reserve: 160, initial: 'enemy', sign: [-20, 20, 0] },
  { id: 'industrial_tarn_001', kind: 'fuel', name: 'Depot Bahan Bakar Tarn', category: 'industrial_complex', x: 60, z: -20, tier: 3, reserve: 160, initial: 'enemy', sign: [20, 20, 0] },
  { id: 'base_kordal_001', kind: 'police', name: 'Markas Polisi Pelabuhan Kordal', category: 'military_base', x: 0, z: -80, tier: 4, reserve: 170, initial: 'enemy', sign: [-18, 22, 0] },
  { id: 'industrial_vessa_001', kind: 'crane', name: 'Galangan Derek Vessa', category: 'industrial_complex', x: -60, z: -140, tier: 5, reserve: 180, initial: 'enemy', sign: [-22, 12, 0] },
  { id: 'base_halden_001', kind: 'tower', name: 'Menara Kontrol Halden', category: 'military_base', x: -30, z: -225, tier: 5, reserve: 190, initial: 'enemy', sign: [8, -16, 0] },
  { id: 'base_evakuasi_001', kind: 'quay', name: 'Dermaga Evakuasi Lorvane', category: 'military_base', x: 0, z: -285, tier: 6, reserve: 220, initial: 'enemy', sign: [14, 12, 0] },
];

const HOME = PORT_BASES[0];
const GATE_IDS = PORT_BASES.slice(1);

export const PORT_MAP = {
  id: 'port',
  title: 'Misi 4: Evakuasi Terakhir',
  place: 'Kota Lorvane',
  tag: 'Kota pelabuhan malam · KAWAL KONVOI',
  blurb: 'Malam hari di Kota Lorvane: kawal konvoi truk pengungsi dari dermaga selatan ke dermaga evakuasi. Konvoi berhenti sebelum tiap titik sampai kamu merebutnya. Jaga HP konvoi dari gelombang serbuan. Sekitar 1500 musuh.',
  missionId: 'mission_port_001',
  homeId: HOME.id,
  halfBound: PORT_BOUND,
  night: true,
  rain: true,
  spawn: { x: 0, y: 0, z: 256, yaw: 0 },
  defaultLocationId: SITE,
  bases: PORT_BASES,
  parents: [
    L(PARENT, 'Kota Lorvane', 'city', 'country_velkar_001'),
    L(SITE, 'Dermaga Selatan', 'mission_site', PARENT),
  ],
  locations: PORT_BASES.map((b) => baseLocation(b, PARENT)),
  regions: [{ id: 'region_lorvane_zone_001', locationId: PARENT, bounds: [-345, -345, 345, 345] }, ...PORT_BASES.map(baseRegionRec)],
  signs: PORT_BASES.map(baseSign),
  mission: {
    id: 'mission_port_001',
    title: 'Evakuasi Terakhir',
    kind: 'hybrid_warfare',
    status: 'available',
    locationId: SITE,
    objectives: {
      waves: 24,
      defendWaves: 0,
      homeBase: HOME.id,
      attackDelaySec: 30,
      firstDelaySec: 75,
      betweenWavesSec: 50,
      waveBase: 12,
      waveGrow: 2,
      killTarget: 1500,
      waveActiveMax: 26,
      safeSec: 45,
      rampSec: 90,
      defStartMax: 6,
      defMaxPerBase: 6,
      defGlobalMax: 14,
      activateRadius: 90,
      deactivateRadius: 150,
      recapReserve: 50,
      nightSight: 0.7,
      convoy: {
        route: PORT_ROUTE,
        trucks: 3,
        spacing: 14,
        speed: 4.5,
        hp: 700,
        hitRange: 18,
        dps: 1.6,
        leash: 80,
        gateBack: 34,
        gates: GATE_IDS.map((b) => ({ pointId: b.id, at: [b.x, b.z] })),
      },
      points: PORT_BASES.map(basePoint),
    },
  },
  garrisonPosts: () => [],
  vehicles: [],
  atmosphere: { skyTop: '#04060d', skyHorizon: '#1b2740', fog: '#0c1322', fogNear: 18, fogFar: 230, hemiSky: 0x7088bc, hemiGround: 0x333c4c, sun: 0x93a8dc },
  terrain: { size: 900, base: '#30353d', hue: [212, 226], sat: [8, 18], light: [17, 28], tile: 6 },
  seed: 5521,
  buildEnv: (collision, seed) => buildPortEnvironment(collision, seed, PORT_BASES),
};
