// Gunsmith: attachment per senjata. Logika murni — menghasilkan salinan stat senjata dengan modifikasi.
//  Slot: muzzle (moncong) · optic (bidik) · mag (magasin). `types` = tipe senjata yang boleh memakainya.
export const ATTACH_SLOTS = [
  { id: 'muzzle', label: 'Moncong' },
  { id: 'optic', label: 'Optik' },
  { id: 'mag', label: 'Magasin' },
];

export const ATTACHMENTS = {
  muzzle: [
    { id: 'none', name: 'Standar', desc: '' },
    { id: 'suppressor', name: 'Peredam', desc: 'Tembakan nyaris tak terdengar musuh (−65%), damage −8%.', types: ['rifle', 'smg', 'pistol', 'sniper'] },
    { id: 'compensator', name: 'Kompensator', desc: 'Recoil −30%, sebaran hip-fire +10%.', types: ['rifle', 'smg', 'pistol', 'shotgun', 'sniper'] },
    { id: 'choke', name: 'Choke', desc: 'Sebaran shotgun −30%.', types: ['shotgun'] },
  ],
  optic: [
    { id: 'none', name: 'Besi Standar', desc: '' },
    { id: 'reddot', name: 'Red Dot', desc: 'Sebaran saat membidik −25%, zoom sedikit lebih besar.', types: ['rifle', 'smg', 'pistol', 'shotgun'] },
    { id: 'scope4x', name: 'Scope 4×', desc: 'Zoom besar saat membidik, sebaran bidik −35%.', types: ['rifle', 'smg'] },
  ],
  mag: [
    { id: 'none', name: 'Standar', desc: '' },
    { id: 'extended', name: 'Magasin Panjang', desc: 'Kapasitas +50%, reload 12% lebih lambat.', types: ['rifle', 'smg', 'pistol', 'shotgun', 'sniper'] },
    { id: 'fast', name: 'Magasin Cepat', desc: 'Reload 25% lebih cepat.', types: ['rifle', 'smg', 'pistol', 'sniper'] },
  ],
};

const byId = (slot, id) => ATTACHMENTS[slot].find((a) => a.id === id);

export function attachAllowed(weaponType, slot, id) {
  const a = byId(slot, id);
  if (!a) return false;
  return !a.types || a.types.includes(weaponType);
}

/** Daftar attachment yang boleh dipasang untuk tipe senjata pada satu slot. */
export function attachOptions(weaponType, slot) {
  return ATTACHMENTS[slot].filter((a) => !a.types || a.types.includes(weaponType));
}

/** Bersihkan pilihan: hanya attachment yang valid dan cocok; sisanya 'none'. Hasil: {weaponId:{muzzle,optic,mag}} */
export function sanitizeLoadout(sel, catalog) {
  const out = {};
  for (const w of catalog) {
    const s = sel?.[w.id] ?? {};
    out[w.id] = {};
    for (const slot of ATTACH_SLOTS) out[w.id][slot.id] = attachAllowed(w.type, slot.id, s[slot.id]) ? s[slot.id] : 'none';
  }
  return out;
}

/** Terapkan attachment ke stat dasar `base`; mengembalikan objek baru (base tidak diubah). */
export function applyAttachments(base, sel = {}) {
  const w = { ...base, noise: 1, suppressed: false, reloadMul: 1, tag: '' };
  const tags = [];
  const m = attachAllowed(base.type, 'muzzle', sel.muzzle) ? sel.muzzle : 'none';
  const o = attachAllowed(base.type, 'optic', sel.optic) ? sel.optic : 'none';
  const g = attachAllowed(base.type, 'mag', sel.mag) ? sel.mag : 'none';
  if (m === 'suppressor') {
    w.noise = 0.35;
    w.suppressed = true;
    w.damage *= 0.92;
    tags.push('Peredam');
  } else if (m === 'compensator') {
    w.recoil *= 0.7;
    w.spread *= 1.1;
    tags.push('Kompensator');
  } else if (m === 'choke') {
    w.spread *= 0.7;
    w.adsSpread *= 0.7;
    tags.push('Choke');
  }
  if (o === 'reddot') {
    w.adsSpread *= 0.75;
    w.adsZoom = Math.max(0.2, w.adsZoom * 0.92);
    tags.push('Red Dot');
  } else if (o === 'scope4x') {
    w.adsSpread *= 0.65;
    w.adsZoom = Math.min(w.adsZoom, 0.45);
    tags.push('Scope 4×');
  }
  if (g === 'extended') {
    w.magazine = Math.round(base.magazine * 1.5);
    w.reloadMul = 1.12;
    tags.push('Mag+');
  } else if (g === 'fast') {
    w.reloadMul = 0.75;
    tags.push('Mag Cepat');
  }
  w.reloadSec = base.reloadSec * w.reloadMul;
  w.tag = tags.join(' · ');
  w.attach = { muzzle: m, optic: o, mag: g };
  return w;
}
