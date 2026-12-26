/** Perk ala COD: 3 slot, satu pilihan per slot. Logika murni (tanpa DOM) — Game membaca `perkMods()`. */
export const PERK_SLOTS = [
  {
    id: 'body',
    label: 'Slot 1 · Ketahanan',
    perks: [
      { id: 'recover', name: 'Pemulihan Cepat', desc: 'HP mulai pulih 2,5 dtk setelah luka (biasa 5 dtk) dan lebih deras.' },
      { id: 'armor', name: 'Perisai Modular', desc: 'Semua damage yang diterima berkurang 18%.' },
    ],
  },
  {
    id: 'move',
    label: 'Slot 2 · Mobilitas',
    perks: [
      { id: 'marathon', name: 'Maraton', desc: 'Stamina lari terkuras separuh dan pulih 40% lebih cepat.' },
      { id: 'ghost', name: 'Hantu', desc: 'Langkah nyaris tak berbunyi, tembakan lebih sulit terdengar, jarak pandang musuh −15%.' },
      { id: 'quick', name: 'Tangan Cepat', desc: 'Reload 30% lebih cepat.' },
    ],
  },
  {
    id: 'gear',
    label: 'Slot 3 · Perlengkapan',
    perks: [
      { id: 'scavenger', name: 'Pemulung', desc: 'Musuh lebih sering menjatuhkan paket, isinya 50% lebih banyak.' },
      { id: 'bandolier', name: 'Bandolir', desc: 'Mulai dengan 5 granat (maks. 7) dan 3 granat taktis tiap jenis.' },
      { id: 'steady', name: 'Tangan Mantap', desc: 'Sebaran peluru −25%, recoil −30%.' },
    ],
  },
];

export const PERKS = Object.fromEntries(PERK_SLOTS.flatMap((s) => s.perks.map((p) => [p.id, { ...p, slot: s.id }])));
export const DEFAULT_PERKS = ['recover', 'marathon', 'scavenger'];

/** Pastikan tepat 3 perk valid, satu per slot (nilai buruk diganti default). */
export function sanitizePerks(list) {
  const src = Array.isArray(list) ? list : [];
  return PERK_SLOTS.map((slot, i) => (slot.perks.some((p) => p.id === src[i]) ? src[i] : DEFAULT_PERKS[i]));
}

/** Pengubah numerik efektif dari daftar perk. Nilai 1 = netral. */
export function perkMods(list) {
  const ids = new Set(sanitizePerks(list));
  return {
    dmgTaken: ids.has('armor') ? 0.82 : 1,
    regenDelay: ids.has('recover') ? 2.5 : 5,
    regenRate: ids.has('recover') ? 34 : 22,
    drainMul: ids.has('marathon') ? 0.5 : 1,
    staminaRegenMul: ids.has('marathon') ? 1.4 : 1,
    shotNoiseMul: ids.has('ghost') ? 0.7 : 1,
    stepNoiseMul: ids.has('ghost') ? 0.2 : 1,
    sightMul: ids.has('ghost') ? 0.85 : 1,
    reloadMul: ids.has('quick') ? 0.7 : 1,
    dropMul: ids.has('scavenger') ? 1.5 : 1,
    pickupMul: ids.has('scavenger') ? 1.5 : 1,
    startNades: ids.has('bandolier') ? 5 : 3,
    maxNades: ids.has('bandolier') ? 7 : 5,
    tacticalStart: ids.has('bandolier') ? 3 : 2,
    spreadMul: ids.has('steady') ? 0.75 : 1,
    recoilMul: ids.has('steady') ? 0.7 : 1,
  };
}
