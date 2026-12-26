import { ValidationError } from './Database.js';

export const SAVE_VERSION = 1;
export const SLOT_COUNT = 3;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Save slot di IndexedDB (store `save_slots`). Muat memvalidasi bentuk data sebelum dipakai. */
export class SaveRepository {
  constructor(db) {
    this.db = db;
  }

  static slotId(n) {
    if (!Number.isInteger(n) || n < 1 || n > SLOT_COUNT) throw new ValidationError(`Slot harus 1-${SLOT_COUNT}.`);
    return `slot_${n}`;
  }

  /** Ringkasan semua slot (null = kosong). */
  async list() {
    const rows = await this.db.getAll('save_slots');
    return Array.from({ length: SLOT_COUNT }, (_, i) => {
      const r = rows.find((x) => x.id === `slot_${i + 1}`);
      return r ? { slot: i + 1, savedAt: r.savedAt, summary: r.summary ?? {}, mode: r.data?.mode } : null;
    });
  }

  async save(slot, snapshot, summary = {}) {
    if (!isObj(snapshot)) throw new ValidationError('Snapshot tidak valid.');
    const rec = {
      id: SaveRepository.slotId(slot),
      slot,
      savedAt: Date.now(),
      locationId: summary.locationId ?? null,
      summary,
      data: { ...snapshot, version: SAVE_VERSION },
    };
    await this.db.put('save_slots', rec);
    return rec;
  }

  async load(slot) {
    const rec = await this.db.get('save_slots', SaveRepository.slotId(slot));
    if (!rec) return null;
    const d = rec.data;
    if (!isObj(d) || d.version !== SAVE_VERSION) throw new ValidationError('Data simpanan rusak atau versinya tidak didukung.');
    if (!['free', 'war'].includes(d.mode)) throw new ValidationError('Mode simpanan tidak valid.');
    const p = d.player;
    if (!isObj(p) || !isObj(p.position) || ![p.position.x, p.position.y, p.position.z].every(Number.isFinite)) throw new ValidationError('Posisi pemain pada simpanan tidak valid.');
    if (d.mode === 'war' && !isObj(d.war)) throw new ValidationError('Data misi pada simpanan tidak valid.');
    return d;
  }

  delete(slot) {
    return this.db.delete('save_slots', SaveRepository.slotId(slot));
  }
}
