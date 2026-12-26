import { CONFIG } from '../js/core/Config.js';
import { getMap } from '../js/campaign/Maps.js';
import { LocationSign } from './LocationSign.js';
import { Terrain } from './Terrain.js';

/** Menyusun dunia sebuah peta (lingkungan, papan nama, zona nama) dan menyediakan nama lokasi dari IndexedDB. */
export class WorldManager {
  constructor({ scene, collision, repo, onAtmosphere }) {
    this.scene = scene;
    this.collision = collision;
    this.repo = repo;
    this.onAtmosphere = onAtmosphere;
    this.locations = new Map();
    this.regions = [];
    this.signs = [];
    this.map = null;
    this.spawn = { x: 0, y: 0, z: 0, yaw: 0 };
  }

  get mapId() {
    return this.map?.id ?? null;
  }

  /** Muat (atau ganti) peta. Dunia sebelumnya dibuang lebih dulu. */
  async load(mapOrId) {
    const map = typeof mapOrId === 'string' || !mapOrId ? getMap(mapOrId) : mapOrId;
    this.dispose();
    this.map = map;
    CONFIG.WORLD.halfBound = map.halfBound;
    this.spawn = { ...map.spawn };
    // wilayah nama dibatasi ke peta ini (koordinat dua peta saling tumpang tindih)
    const ids = new Set(map.regions.map((r) => r.id));
    const stored = (await this.repo.listRegions()).filter((r) => ids.has(r.id));
    this.regions = stored.length ? stored : map.regions;

    this.terrain = new Terrain(map.terrain);
    this.scene.add(this.terrain.mesh);
    this.env = map.buildEnv(this.collision, map.seed);
    this.scene.add(this.env.group);
    this.onAtmosphere?.(map.atmosphere);
    for (const s of map.signs) this.signs.push(new LocationSign(this.env.group, this.collision, s));
    await this.refreshNames();
  }

  /** Muat ulang nama dari IndexedDB (dipanggil setelah World Editor ditutup / sebelum bermain). */
  async refreshNames() {
    const list = await this.repo.listLocations();
    // nama peta sektor tidak disimpan di database: pakai bawaan peta, timpa dengan yang tersimpan
    this.locations = new Map([...(this.map?.parents ?? []), ...(this.map?.locations ?? []), ...list].map((l) => [l.id, l]));
    for (const s of this.signs) s.update(this.locations.get(s.locationId));
  }

  /** Zona terkecil yang memuat titik (x,z); jika tidak ada, lokasi bawaan Test Environment. */
  getZoneAt(x, z) {
    let best = null;
    let bestArea = Infinity;
    for (const r of this.regions) {
      const [x0, z0, x1, z1] = r.bounds;
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      const area = (x1 - x0) * (z1 - z0);
      if (area < bestArea) {
        best = r;
        bestArea = area;
      }
    }
    const id = best?.locationId ?? this.map?.defaultLocationId;
    return this.locations.get(id) ?? null;
  }

  dispose() {
    this.signs.forEach((s) => s.dispose());
    this.signs = [];
    if (this.env) {
      this.scene.remove(this.env.group);
      this.env.dispose();
    }
    if (this.terrain) {
      this.scene.remove(this.terrain.mesh);
      this.terrain.dispose();
    }
    this.env = null;
    this.terrain = null;
    this.collision.clear();
  }
}
