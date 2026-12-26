// Katalog senjata. Semua angka di sini dapat diubah tanpa menyentuh logika.
//  rpm: peluru/menit · spread/adsSpread: derajat (hip / membidik) · recoil: derajat tendangan pitch
//  range: meter jangkauan efektif maksimum · auto: tembak otomatis saat tombol ditahan
//  reserve: cadangan peluru maksimum · adsZoom: pengali FOV saat membidik (<1 = zoom)
export const WEAPON_TYPES = ['rifle', 'smg', 'pistol', 'shotgun', 'sniper'];

export const WEAPON_CATALOG = [
  { id: 'wpn_rifle_001', name: 'VK-4 Karabin Pulsa', type: 'rifle', damage: 26, rpm: 650, magazine: 30, reserve: 120, reloadSec: 2.3, range: 140, auto: true, pellets: 1, spread: 1.6, adsSpread: 0.35, recoil: 0.9, headMult: 2, adsZoom: 0.78, len: 0.62, color: 0x243447 },
  { id: 'wpn_smg_001', name: 'Dravik SMG Termal', type: 'smg', damage: 17, rpm: 900, magazine: 32, reserve: 128, reloadSec: 1.9, range: 70, auto: true, pellets: 1, spread: 2.4, adsSpread: 0.9, recoil: 0.6, headMult: 1.6, adsZoom: 0.85, len: 0.46, color: 0x3a2f38 },
  { id: 'wpn_pistol_001', name: 'Halden Senapan Gauss Ringkas', type: 'pistol', damage: 24, rpm: 420, magazine: 12, reserve: 60, reloadSec: 1.5, range: 55, auto: false, pellets: 1, spread: 1.2, adsSpread: 0.3, recoil: 1.1, headMult: 2, adsZoom: 0.88, len: 0.28, color: 0x31404f },
  { id: 'wpn_shotgun_001', name: 'Ironhaven Scatter-Plasma', type: 'shotgun', damage: 11, rpm: 75, magazine: 6, reserve: 36, reloadSec: 2.8, range: 30, auto: false, pellets: 8, spread: 4.5, adsSpread: 3.2, recoil: 3.2, headMult: 1.5, adsZoom: 0.9, len: 0.6, color: 0x2e3a52 },
  { id: 'wpn_sniper_001', name: 'Karsen Jitu Rail', type: 'sniper', damage: 95, rpm: 48, magazine: 5, reserve: 25, reloadSec: 3.2, range: 400, auto: false, pellets: 1, spread: 2.2, adsSpread: 0.02, recoil: 2.6, headMult: 3, adsZoom: 0.3, len: 0.85, color: 0x1f2c40 },
];

export const getWeapon = (id) => WEAPON_CATALOG.find((w) => w.id === id) ?? null;
