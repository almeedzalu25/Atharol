// Bahan generator nama fiktif. Disalin ke store `world_names` saat seeding pertama,
// sehingga dapat diedit nanti tanpa mengubah kode.
export const DEFAULT_NAME_POOLS = {
  syllables: {
    start: ['Ar', 'Vel', 'Kar', 'Dra', 'Hal', 'Mer', 'Sel', 'Eld', 'Cal', 'Var', 'Or', 'Thes', 'Kes', 'Rav', 'Ost', 'Bel', 'Nor', 'Zan', 'Tor', 'Val', 'Mor', 'Fen', 'Gal', 'Ruv', 'Sar', 'Ul', 'Dov', 'Hes'],
    mid: ['a', 'e', 'o', 'ar', 'en', 'is', 'or', 'ov', 'an', 'il'],
    end: ['dan', 'kar', 'row', 'den', 'vik', 'sha', 'sen', 'dris', 'var', 'mar', 'nis', 'thar', 'lin', 'dor', 'gar', 'mont', 'ven', 'ria', 'tis', 'ska'],
  },
  // Token: {n} = nama dasar, {num} = angka 02-99, {L} = huruf A-Z
  patterns: {
    continent: ['{n}'],
    country: ['{n}', 'Republic of {n}'],
    region: ['{n}', '{n} Region'],
    province: ['{n} Province', '{n}'],
    city: ['{n}'],
    district: ['{n} Reach', '{n} Heights', '{n} Quarter'],
    town: ['{n}'],
    village: ['{n}', '{n} Hollow'],
    mountains: ['{n} Range', 'Mount {n}'],
    river: ['{n} River'],
    lake: ['Lake {n}', '{n} Lake'],
    forest: ['{n}', '{n} Forest'],
    plantation: ['{n}', '{n} Estates'],
    desert: ['{n}', '{n} Wastes'],
    port: ['{n}', 'Port {n}'],
    military_base: ['Fort {n}', '{n} Garrison', 'Camp {n}'],
    industrial_complex: ['{n} Works', '{n} Industrial Park', '{n}haven'],
    road: ['{n} Road', '{n} Highway', 'Route {num}'],
    sector: ['Sector {L}-{num}'],
    mission_site: ['Site {n}', 'Outpost {n}', '{n} Proving Ground'],
  },
};
