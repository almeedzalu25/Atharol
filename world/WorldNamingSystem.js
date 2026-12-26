import { DEFAULT_NAME_POOLS } from './NamePools.js';
import { CATEGORY_BY_KEY } from './WorldCategories.js';
import { nameKey, validateLocationName } from './NameRules.js';

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Pembuat nama fiktif berdasarkan kategori geografis.
 * Pool dibaca dari store `world_names` (IndexedDB); jika tidak ada, memakai bawaan.
 */
export class WorldNamingSystem {
  constructor(repo = null) {
    this.repo = repo;
    this.pools = DEFAULT_NAME_POOLS;
  }

  async load() {
    if (this.repo) {
      try {
        const p = await this.repo.getNamePools();
        if (p?.syllables && p?.patterns) this.pools = p;
      } catch (err) {
        console.warn('[Naming] pool nama gagal dibaca, memakai bawaan.', err);
      }
    }
    return this;
  }

  baseName(rng = Math.random) {
    const { start, mid, end } = this.pools.syllables;
    let s = pick(start, rng);
    if (rng() < 0.4) s += pick(mid, rng);
    s += pick(end, rng);
    return capitalize(s);
  }

  /**
   * @param {string} category kunci kategori
   * @param {Set<string>} existing kumpulan nameKey() yang sudah dipakai
   */
  generate(category, existing = new Set(), rng = Math.random) {
    if (!CATEGORY_BY_KEY.has(category)) throw new Error(`Kategori tidak dikenal: ${category}`);
    const patterns = this.pools.patterns[category] ?? ['{n}'];
    for (let i = 0; i < 100; i++) {
      const name = pick(patterns, rng)
        .replace('{n}', () => this.baseName(rng))
        .replace('{num}', () => String(2 + Math.floor(rng() * 98)).padStart(2, '0'))
        .replace('{L}', () => String.fromCharCode(65 + Math.floor(rng() * 26)));
      const v = validateLocationName(name);
      if (!v.ok || existing.has(nameKey(v.name))) continue;
      return v.name;
    }
    throw new Error('Gagal membuat nama unik; coba lagi.');
  }
}
