import { CONFIG } from '../core/Config.js';

/** Pengaturan game dan data pemain (disimpan di IndexedDB). */
export class PlayerRepository {
  constructor(db) {
    this.db = db;
  }

  async getSettings() {
    const rec = await this.db.get('game_settings', 'settings');
    const { id, ...rest } = rec ?? {};
    return { ...CONFIG.DEFAULT_SETTINGS, ...rest };
  }

  async saveSettings(settings) {
    return this.db.put('game_settings', { id: 'settings', ...settings });
  }

  getPlayer() {
    return this.db.get('player_data', 'player');
  }

  /** Statistik misi terakhir (log korban per jenis / base / gelombang). */
  saveStats(stats) {
    return this.db.put('player_data', { id: 'war_stats', ...stats, updatedAt: Date.now() });
  }

  getStats() {
    return this.db.get('player_data', 'war_stats');
  }

  savePlayer(data) {
    return this.db.put('player_data', { id: 'player', ...data, updatedAt: Date.now() });
  }
}
