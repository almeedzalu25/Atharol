import { CATEGORY_BY_KEY } from '../../world/WorldCategories.js';
import { nameKey, slugify, validateLocationName } from '../../world/NameRules.js';
import { ValidationError, req } from './Database.js';
import { SEED_LOCATIONS } from './SeedData.js';

export const EXPORT_FORMAT = 'ATHAROL_WORLD';
export const EXPORT_VERSION = 1;

const ID_RE = /^[a-z0-9_]{3,90}$/;
// Store yang boleh merujuk lokasi; dipakai untuk memeriksa penghapusan.
const REFERENCING_STORES = ['world_regions', 'missions', 'terrain_configs', 'save_slots', 'player_data'];
const SEED_BY_ID = new Map(SEED_LOCATIONS.map((l) => [l.id, l]));

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Akses data lokasi dunia. Semua perubahan langsung ditulis ke IndexedDB. */
export class WorldRepository {
  constructor(db) {
    this.db = db;
  }

  listLocations() {
    return this.db.getAll('world_locations');
  }
  getLocation(id) {
    return this.db.get('world_locations', id);
  }
  listRegions() {
    return this.db.getAll('world_regions');
  }
  getTerrainConfig(id) {
    return this.db.get('terrain_configs', id);
  }
  getMission(id) {
    return this.db.get('missions', id);
  }
  /** Perbarui status misi (mis. 'completed') tanpa mengubah rekaman lain. */
  async updateMission(id, patch) {
    return this.db.transaction(['missions'], 'readwrite', async (tx) => {
      const s = tx.objectStore('missions');
      const cur = await req(s.get(id));
      if (!cur) throw new ValidationError('Misi tidak ditemukan.');
      const next = { ...cur, ...patch, id };
      await req(s.put(next));
      return next;
    });
  }
  async getNamePools() {
    return this.db.get('world_names', 'pools_v1');
  }

  // ---------- CRUD ----------

  /** Menambah lokasi baru dengan ID permanen unik: <prefix>_<slug>_<nnn>. */
  async addLocation({ name, category, parentId = null }) {
    const v = validateLocationName(name);
    if (!v.ok) throw new ValidationError(v.error);
    if (!CATEGORY_BY_KEY.has(category)) throw new ValidationError('Kategori tidak valid.');

    return this.db.transaction(['world_locations', 'database_metadata'], 'readwrite', async (tx) => {
      const locs = tx.objectStore('world_locations');
      const meta = tx.objectStore('database_metadata');
      const all = await req(locs.getAll());

      if (all.some((l) => nameKey(l.name) === nameKey(v.name))) throw new ValidationError(`Nama "${v.name}" sudah dipakai lokasi lain.`);
      if (parentId && !all.some((l) => l.id === parentId)) throw new ValidationError('Lokasi parent tidak ditemukan.');

      const key = `${CATEGORY_BY_KEY.get(category).idPrefix}_${slugify(v.name)}`;
      const counters = (await req(meta.get('id_counters'))) ?? { id: 'id_counters', counters: {} };
      const re = new RegExp(`^${key}_(\\d+)$`);
      const existingMax = all.reduce((m, l) => {
        const hit = re.exec(l.id);
        return hit ? Math.max(m, Number(hit[1])) : m;
      }, 0);
      const n = Math.max(counters.counters[key] ?? 0, existingMax) + 1;
      counters.counters[key] = n;
      await req(meta.put(counters));

      const now = Date.now();
      const rec = {
        id: `${key}_${String(n).padStart(3, '0')}`,
        name: v.name,
        category,
        parentId: parentId || null,
        defaultName: null,
        defaultCategory: null,
        defaultParentId: null,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      };
      await req(locs.add(rec));
      return rec;
    });
  }

  /** Mengubah nama/kategori/parent. ID TIDAK pernah berubah. patch: {name?, category?, parentId?} */
  async updateLocation(id, patch) {
    return this.db.transaction(['world_locations'], 'readwrite', async (tx) => {
      const s = tx.objectStore('world_locations');
      const cur = await req(s.get(id));
      if (!cur) throw new ValidationError('Lokasi tidak ditemukan.');
      const all = await req(s.getAll());
      const byId = new Map(all.map((l) => [l.id, l]));
      const next = { ...cur };

      if (patch.name !== undefined) {
        const v = validateLocationName(patch.name);
        if (!v.ok) throw new ValidationError(v.error);
        if (all.some((l) => l.id !== id && nameKey(l.name) === nameKey(v.name))) throw new ValidationError(`Nama "${v.name}" sudah dipakai lokasi lain.`);
        next.name = v.name;
      }
      if (patch.category !== undefined) {
        if (!CATEGORY_BY_KEY.has(patch.category)) throw new ValidationError('Kategori tidak valid.');
        next.category = patch.category;
      }
      if (patch.parentId !== undefined) {
        const pid = patch.parentId || null;
        if (pid) {
          if (pid === id) throw new ValidationError('Lokasi tidak boleh menjadi parent dirinya sendiri.');
          if (!byId.has(pid)) throw new ValidationError('Lokasi parent tidak ditemukan.');
          let walk = byId.get(pid);
          for (let guard = 0; walk && guard < 200; guard++) {
            if (walk.id === id) throw new ValidationError('Parent menyebabkan hierarki melingkar.');
            walk = byId.get(walk.parentId);
          }
        }
        next.parentId = pid;
      }
      next.updatedAt = Date.now();
      await req(s.put(next));
      return next;
    });
  }

  /** Daftar alasan mengapa lokasi tidak boleh dihapus (kosong = aman). Dijalankan di dalam transaksi. */
  async _referencesInTx(tx, id) {
    const reasons = [];
    const locs = await req(tx.objectStore('world_locations').getAll());
    for (const l of locs) if (l.parentId === id) reasons.push(`Menjadi parent dari lokasi "${l.name}".`);
    for (const storeName of REFERENCING_STORES) {
      const rows = await req(tx.objectStore(storeName).getAll());
      for (const r of rows) {
        if (r.id !== id && JSON.stringify(r).includes(`"${id}"`)) reasons.push(`Dipakai oleh ${storeName} (${r.id}).`);
      }
    }
    return reasons;
  }

  async findReferences(id) {
    return this.db.transaction(['world_locations', ...REFERENCING_STORES], 'readonly', (tx) => this._referencesInTx(tx, id));
  }

  /** @returns {{ok:true}|{ok:false, reasons:string[]}} */
  async deleteLocation(id) {
    return this.db.transaction(['world_locations', ...REFERENCING_STORES], 'readwrite', async (tx) => {
      if (!(await req(tx.objectStore('world_locations').get(id)))) return { ok: false, reasons: ['Lokasi tidak ditemukan.'] };
      const reasons = await this._referencesInTx(tx, id);
      if (reasons.length) return { ok: false, reasons };
      await req(tx.objectStore('world_locations').delete(id));
      return { ok: true };
    });
  }

  /** Aksi eksplisit pengguna: kembalikan seluruh lokasi bawaan ke nama/kategori/parent awal. */
  async restoreDefaults() {
    return this.db.transaction(['world_locations'], 'readwrite', async (tx) => {
      const s = tx.objectStore('world_locations');
      const all = await req(s.getAll());
      const byId = new Map(all.map((l) => [l.id, l]));
      const seedNames = new Set(SEED_LOCATIONS.map((l) => nameKey(l.name)));
      const renamedCustom = [];

      // Lokasi custom yang memakai nama bawaan harus mengalah (diberi akhiran "II", "III", ...).
      const taken = new Set(all.filter((l) => !SEED_BY_ID.has(l.id) && !seedNames.has(nameKey(l.name))).map((l) => nameKey(l.name)));
      for (const l of all) {
        if (SEED_BY_ID.has(l.id) || !seedNames.has(nameKey(l.name))) continue;
        let n = 2;
        let candidate;
        do {
          candidate = `${l.name} ${'I'.repeat(n)}`;
          n++;
        } while (taken.has(nameKey(candidate)) || seedNames.has(nameKey(candidate)));
        taken.add(nameKey(candidate));
        renamedCustom.push({ id: l.id, from: l.name, to: candidate });
        await req(s.put({ ...l, name: candidate, updatedAt: Date.now() }));
      }

      const now = Date.now();
      let restored = 0;
      for (const seed of SEED_LOCATIONS) {
        const cur = byId.get(seed.id);
        await req(
          s.put({
            ...(cur ?? { createdAt: now }),
            id: seed.id,
            name: seed.name,
            category: seed.category,
            parentId: seed.parentId,
            defaultName: seed.name,
            defaultCategory: seed.category,
            defaultParentId: seed.parentId,
            isDefault: true,
            updatedAt: now,
          }),
        );
        restored++;
      }
      return { restored, renamedCustom };
    });
  }

  // ---------- Ekspor / Impor ----------

  async exportData() {
    const read = (name) => this.db.getAll(name);
    const [locations, regions, missions, terrains] = await Promise.all([read('world_locations'), read('world_regions'), read('missions'), read('terrain_configs')]);
    return {
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      data: { world_locations: locations, world_regions: regions, missions, terrain_configs: terrains },
    };
  }

  /** Impor bersifat "gabung" (upsert berdasarkan ID). Rekaman tidak valid dilewati dan dilaporkan. */
  async importData(payload) {
    if (!isPlainObject(payload) || payload.format !== EXPORT_FORMAT) throw new ValidationError('Berkas bukan ekspor ATHAROL.');
    if (payload.version !== EXPORT_VERSION) throw new ValidationError(`Versi berkas (${payload.version}) tidak didukung.`);
    if (!isPlainObject(payload.data) || !Array.isArray(payload.data.world_locations)) throw new ValidationError('Berkas tidak memuat daftar lokasi.');

    const skipped = [];
    const warnings = [];
    const stores = ['world_locations', 'world_regions', 'missions', 'terrain_configs'];

    return this.db.transaction(stores, 'readwrite', async (tx) => {
      const locStore = tx.objectStore('world_locations');
      const existing = await req(locStore.getAll());
      const merged = new Map(existing.map((l) => [l.id, l]));
      const nameOwner = new Map(existing.map((l) => [nameKey(l.name), l.id]));

      const accepted = [];
      for (const raw of payload.data.world_locations) {
        const id = isPlainObject(raw) ? raw.id : undefined;
        if (typeof id !== 'string' || !ID_RE.test(id)) {
          skipped.push({ id: String(id), reason: 'ID tidak valid.' });
          continue;
        }
        const v = validateLocationName(raw.name);
        if (!v.ok) {
          skipped.push({ id, reason: v.error });
          continue;
        }
        if (!CATEGORY_BY_KEY.has(raw.category)) {
          skipped.push({ id, reason: 'Kategori tidak valid.' });
          continue;
        }
        if (raw.parentId != null && typeof raw.parentId !== 'string') {
          skipped.push({ id, reason: 'parentId tidak valid.' });
          continue;
        }
        const owner = nameOwner.get(nameKey(v.name));
        if (owner && owner !== id) {
          skipped.push({ id, reason: `Nama "${v.name}" bentrok dengan ${owner}.` });
          continue;
        }
        const prev = merged.get(id);
        if (prev) nameOwner.delete(nameKey(prev.name));
        nameOwner.set(nameKey(v.name), id);

        const seed = SEED_BY_ID.get(id);
        const now = Date.now();
        const rec = {
          ...(prev ?? {
            defaultName: seed?.name ?? null,
            defaultCategory: seed?.category ?? null,
            defaultParentId: seed?.parentId ?? null,
            isDefault: Boolean(seed),
            createdAt: now,
          }),
          id,
          name: v.name,
          category: raw.category,
          parentId: raw.parentId ?? null,
          updatedAt: now,
        };
        merged.set(id, rec);
        accepted.push(rec);
      }

      for (const rec of accepted) {
        if (rec.parentId && (!merged.has(rec.parentId) || rec.parentId === rec.id)) {
          warnings.push(`Parent "${rec.parentId}" untuk ${rec.id} tidak ada; parent dikosongkan.`);
          rec.parentId = null;
        }
        await req(locStore.put(rec));
      }

      let other = 0;
      for (const name of ['world_regions', 'missions', 'terrain_configs']) {
        const rows = payload.data[name];
        if (rows === undefined) continue;
        if (!Array.isArray(rows)) {
          warnings.push(`Bagian ${name} diabaikan (bukan array).`);
          continue;
        }
        for (const row of rows) {
          if (!isPlainObject(row) || typeof row.id !== 'string' || !ID_RE.test(row.id)) {
            skipped.push({ id: String(row?.id), reason: `Rekaman ${name} tidak valid.` });
            continue;
          }
          await req(tx.objectStore(name).put(row));
          other++;
        }
      }
      return { importedLocations: accepted.length, importedOther: other, skipped, warnings };
    });
  }
}
