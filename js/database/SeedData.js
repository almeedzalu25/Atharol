import { DEFAULT_NAME_POOLS } from '../../world/NamePools.js';
import { COMMON_LOCATIONS, MAPS } from '../campaign/Maps.js';
import { CONFIG } from '../core/Config.js';
import { req } from './Database.js';

// v1 (sekuel): data baru, terpisah dari WARZONE_ASCENDANT (DB berbeda). Semua nama hanyalah data awal.
export const SEED_VERSION = 1;

export const SEED_LOCATIONS = [...COMMON_LOCATIONS, ...MAPS.flatMap((m) => [...m.parents, ...m.locations])];
export const SEED_REGIONS = MAPS.flatMap((m) => m.regions);
export const SEED_MISSIONS = MAPS.map((m) => m.mission);

// Tambahan per versi seed untuk database lama (hanya menambah ID baru, tidak pernah menimpa).
export const SEED_ADDITIONS = {};

/**
 * Memasukkan data default HANYA jika belum pernah di-seed. Setelah itu data pengguna
 * (nama yang diedit, lokasi yang dihapus) tidak pernah ditimpa saat game dibuka ulang.
 */
export async function seedDefaults(database) {
  return database.transaction(
    ['world_locations', 'world_regions', 'world_names', 'missions', 'terrain_configs', 'game_settings', 'database_metadata'],
    'readwrite',
    async (tx) => {
      const meta = tx.objectStore('database_metadata');
      const existing = await req(meta.get('seed'));
      if (existing) {
        // Upgrade seed: hanya tambah rekaman baru dari versi yang belum diterapkan.
        let upgraded = 0;
        for (let v = (existing.version ?? 1) + 1; v <= SEED_VERSION; v++) {
          const stamp = Date.now();
          for (const l of SEED_ADDITIONS[v]?.locations ?? []) {
            const ls = tx.objectStore('world_locations');
            if ((await req(ls.get(l.id))) === undefined) {
              await req(ls.add({ ...l, defaultName: l.name, defaultCategory: l.category, defaultParentId: l.parentId, isDefault: true, createdAt: stamp, updatedAt: stamp }));
              upgraded++;
            }
          }
          for (const r of SEED_ADDITIONS[v]?.regions ?? []) {
            const rs = tx.objectStore('world_regions');
            if ((await req(rs.get(r.id))) === undefined) {
              await req(rs.add(r));
              upgraded++;
            }
          }
          for (const m of SEED_ADDITIONS[v]?.missions ?? []) {
            const ms = tx.objectStore('missions');
            if ((await req(ms.get(m.id))) === undefined) {
              await req(ms.add(m));
              upgraded++;
            }
          }
        }
        if (upgraded || (existing.version ?? 1) < SEED_VERSION) await req(meta.put({ ...existing, version: SEED_VERSION, upgradedAt: Date.now() }));
        return { seeded: false, added: upgraded };
      }

      const now = Date.now();
      let added = 0;
      const addIfMissing = async (storeName, rec) => {
        const s = tx.objectStore(storeName);
        if ((await req(s.get(rec.id))) === undefined) {
          await req(s.add(rec));
          added++;
        }
      };

      for (const l of SEED_LOCATIONS) {
        await addIfMissing('world_locations', {
          ...l,
          defaultName: l.name,
          defaultCategory: l.category,
          defaultParentId: l.parentId,
          isDefault: true,
          createdAt: now,
          updatedAt: now,
        });
      }
      for (const r of SEED_REGIONS) await addIfMissing('world_regions', r);
      for (const m of SEED_MISSIONS) await addIfMissing('missions', m);
      await addIfMissing('world_names', { id: 'pools_v1', ...DEFAULT_NAME_POOLS });
      await addIfMissing('game_settings', { id: 'settings', ...CONFIG.DEFAULT_SETTINGS });
      await req(meta.put({ id: 'seed', version: SEED_VERSION, seededAt: now }));
      return { seeded: true, added };
    },
  );
}
