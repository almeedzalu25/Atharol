// Daftar kategori geografis. `idPrefix` dipakai untuk ID permanen: <prefix>_<slug>_<nomor>.
export const CATEGORIES = [
  { key: 'continent', label: 'Continent', idPrefix: 'continent' },
  { key: 'country', label: 'Country', idPrefix: 'country' },
  { key: 'region', label: 'Region', idPrefix: 'region' },
  { key: 'province', label: 'Province', idPrefix: 'province' },
  { key: 'city', label: 'City / Metropolitan', idPrefix: 'city' },
  { key: 'district', label: 'District', idPrefix: 'district' },
  { key: 'town', label: 'Town', idPrefix: 'town' },
  { key: 'village', label: 'Village', idPrefix: 'village' },
  { key: 'mountains', label: 'Mountains', idPrefix: 'mountains' },
  { key: 'river', label: 'River', idPrefix: 'river' },
  { key: 'lake', label: 'Lake', idPrefix: 'lake' },
  { key: 'forest', label: 'Forest', idPrefix: 'forest' },
  { key: 'plantation', label: 'Plantation / Farmland', idPrefix: 'plantation' },
  { key: 'desert', label: 'Desert', idPrefix: 'desert' },
  { key: 'port', label: 'Port', idPrefix: 'port' },
  { key: 'military_base', label: 'Military Base', idPrefix: 'base' },
  { key: 'industrial_complex', label: 'Industrial Complex', idPrefix: 'industrial' },
  { key: 'road', label: 'Road', idPrefix: 'road' },
  { key: 'sector', label: 'Sector', idPrefix: 'sector' },
  { key: 'mission_site', label: 'Mission Site', idPrefix: 'site' },
];

export const CATEGORY_BY_KEY = new Map(CATEGORIES.map((c) => [c.key, c]));
export const isValidCategory = (key) => CATEGORY_BY_KEY.has(key);
export const categoryLabel = (key) => CATEGORY_BY_KEY.get(key)?.label ?? String(key);
export const categoryIndex = (key) => CATEGORIES.findIndex((c) => c.key === key);
