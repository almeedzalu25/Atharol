// Slot simpanan kampanye di IndexedDB (store `save_slots`, id `campaign_*`, terpisah dari simpanan pertempuran).
import { deserializeCampaign, heldCount, serializeCampaign } from './State.js';

export const CAMPAIGN_SLOTS = 8;
const idOf = (slot) => {
  if (slot === 'auto') return 'campaign_auto';
  if (!Number.isInteger(slot) || slot < 1 || slot > CAMPAIGN_SLOTS) throw new Error(`Slot harus 1-${CAMPAIGN_SLOTS}.`);
  return `campaign_${slot}`;
};

export class CampaignRepository {
  constructor(db) {
    this.db = db;
  }

  async save(slot, st) {
    const rec = { id: idOf(slot), savedAt: Date.now(), summary: { day: st.day, held: heldCount(st), total: st.owner.length, result: st.result }, data: serializeCampaign(st) };
    await this.db.put('save_slots', rec);
    return rec;
  }

  async load(slot) {
    const rec = await this.db.get('save_slots', idOf(slot));
    return rec ? deserializeCampaign(rec.data) : null;
  }

  async list() {
    const rows = await this.db.getAll('save_slots');
    return ['auto', ...Array.from({ length: CAMPAIGN_SLOTS }, (_, i) => i + 1)].map((slot) => {
      const r = rows.find((x) => x.id === idOf(slot));
      return { slot, savedAt: r?.savedAt ?? null, summary: r?.summary ?? null };
    });
  }

  delete(slot) {
    return this.db.delete('save_slots', idOf(slot));
  }
}
