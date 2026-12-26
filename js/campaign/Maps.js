import { L } from './MapKit.js';
import { sectorMapById } from './sector/SectorMap.js';
import { ISLAND_MAP } from './IslandMap.js';
import { DESERT_MAP } from './DesertMap.js';
import { SNOW_MAP } from './SnowMap.js';
import { PORT_MAP } from './PortMap.js';
import { URBAN_MAP } from './UrbanMap.js';
import { JUNGLE_MAP } from './JungleMap.js';
import { DAM_MAP } from './DamMap.js';
import { FOGCITY_MAP } from './FogCityMap.js';
import { FARM_MAP } from './FarmMap.js';
import { HARBOR_MAP } from './HarborMap.js';

export const MAPS = [ISLAND_MAP, DESERT_MAP, SNOW_MAP, PORT_MAP, URBAN_MAP, JUNGLE_MAP, DAM_MAP, FOGCITY_MAP, FARM_MAP, HARBOR_MAP];
export const MAP_BY_ID = new Map(MAPS.map((m) => [m.id, m]));
export const DEFAULT_MAP_ID = 'island';
/** Peta tetap, atau peta sektor yang dibangkitkan (`sector:<n>[:def]`). */
export const getMap = (id) => MAP_BY_ID.get(id) ?? sectorMapById(id) ?? MAP_BY_ID.get(DEFAULT_MAP_ID);

/** Lokasi induk bersama (benua, negara) lalu lokasi tiap peta. */
export const COMMON_LOCATIONS = [L('continent_arvessa_001', 'Arvessa', 'continent'), L('country_velkar_001', 'Velkar', 'country', 'continent_arvessa_001'), L('river_selvar_river_001', 'Selvar River', 'river', 'country_velkar_001')];
