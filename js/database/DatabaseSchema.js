// Skema IndexedDB. Untuk mengubah skema: naikkan DB_VERSION di Config.js dan
// tambahkan fungsi migrasi bernomor di MIGRATIONS (jangan ubah migrasi lama).
export const STORE_DEFS = {
  world_locations: { keyPath: 'id', indexes: [['category', 'category'], ['name', 'name'], ['parentId', 'parentId']] },
  world_regions: { keyPath: 'id', indexes: [['locationId', 'locationId']] },
  world_names: { keyPath: 'id' },
  missions: { keyPath: 'id', indexes: [['locationId', 'locationId']] },
  terrain_configs: { keyPath: 'id' },
  game_settings: { keyPath: 'id' },
  player_data: { keyPath: 'id' },
  save_slots: { keyPath: 'id' },
  database_metadata: { keyPath: 'id' },
};

export const STORE_NAMES = Object.keys(STORE_DEFS);

export const MIGRATIONS = {
  // v1: pembuatan seluruh object store awal.
  1(db) {
    for (const [name, def] of Object.entries(STORE_DEFS)) {
      if (db.objectStoreNames.contains(name)) continue;
      const store = db.createObjectStore(name, { keyPath: def.keyPath });
      for (const [idx, path] of def.indexes ?? []) store.createIndex(idx, path, { unique: false });
    }
  },
  // Contoh masa depan:
  // 2(db, tx) { tx.objectStore('world_locations').createIndex('isDefault', 'isDefault'); },
};
