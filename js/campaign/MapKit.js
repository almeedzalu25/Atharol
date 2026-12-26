// Pembantu bersama untuk definisi peta: wilayah nama, papan nama, titik misi.
export const BASE_RADIUS = 10.5;

export const baseRegion = (b) => [b.x - 70, b.z - 70, b.x + 70, b.z + 70];

export const L = (id, name, category, parentId = null) => ({ id, name, category, parentId });

/** Satu base -> rekaman lokasi, wilayah nama, dan titik wilayah misi. */
export const baseLocation = (b, parentId) => L(b.id, b.name, b.category, parentId);
export const baseRegionRec = (b) => ({ id: `region_zone_${b.id}`, locationId: b.id, bounds: baseRegion(b) });
export const basePoint = (b) => ({ locationId: b.id, center: [b.x, b.z], radius: BASE_RADIUS, initial: b.initial, tier: b.tier, reserve: b.reserve });
export const baseSign = (b) => ({ locationId: b.id, position: [b.x + (b.sign?.[0] ?? -9), 2.6, b.z + (b.sign?.[1] ?? 12)], rotY: b.sign?.[2] ?? 0 });
