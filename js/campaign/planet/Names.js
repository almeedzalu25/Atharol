// Pembangkit nama dari kolam suku kata (gaya fonetik tokoh baseline). Semua nama berstatus "draf kanon".
const MAX = {
  a: ['Cal', 'Sol', 'Hal', 'Vos', 'Mar', 'Or', 'Kor', 'Van', 'Ver', 'Tor', 'Hoy', 'Bel', 'Dax', 'Kes', 'Rel', 'Nal', 'Zal', 'Vex', 'Kel', 'Om', 'Fal', 'Lin', 'Nul', 'Ren', 'Ly', 'Jor', 'Bram', 'Ser', 'Dav', 'Tar', 'Mil', 'Nad', 'Gar', 'Sor', 'El', 'Cas', 'Fio', 'Hec', 'Tal', 'Kir'],
  b: ['a', 'e', 'i', 'o', 'ra', 'ri', 'la', 'li', 'na', 'ven', 'dis', 'den', 'ma', 'ro', 'sa', 'ta', ''],
  c: ['ren', 'lis', 'dor', 'vane', 'mere', 'wyn', 'hold', 'sen', 'mont', 'field', 'ria', 'gard', 'tis', 'nar', 'vale', 'mir', 'kar', 'lund'],
};
const DEL = {
  a: ['Vrak', 'Zor', 'Morg', 'Syr', 'Khel', 'Thar', 'Dren', 'Yel', 'Bor', 'Nul', 'Tov', 'Quor', 'Rha', 'Osk', 'Vex', 'Ghar', 'Kry', 'Xul', 'Mokh', 'Zhe', 'Drah', 'Thul', 'Vorr', 'Skar', 'Qel', 'Zyn', 'Brak', 'Orm'],
  b: ["'", '-', '', '', 'a', 'o', 'u', 'ae', 'y'],
  c: ['thal', 'kael', 'dath', 'olen', 'vorn', 'nyx', 'kov', 'rath', 'zeth', 'kora', 'merr', 'dax', 'vez', 'hal', 'torm', 'gul', 'xis', 'mok', 'rhun', 'shaz'],
};

/** Buat pembuat nama unik: `make(rng, faction)` tidak pernah mengulang nama. */
export function createNamer() {
  const used = new Set();
  const compose = (rng, pool, long) => {
    const mid = rng.pick(pool.b);
    let n = rng.pick(pool.a) + mid + (mid === '-' ? rng.pick(pool.c).replace(/^./, (x) => x.toUpperCase()) : rng.pick(pool.c));
    if (long) n += rng.pick(pool.c);
    return n;
  };
  return (rng, faction = 'maxetar') => {
    const pool = faction === 'delerath' ? DEL : MAX;
    for (let i = 0; ; i++) {
      const n = compose(rng, pool, i > 12);
      const key = n.toLowerCase().replace(/[^a-z]/g, '');
      if (!used.has(key)) {
        used.add(key);
        return n;
      }
    }
  };
}

export const ARCHETYPE_WORDS = {
  pesisir: ['Pesisir', 'Teluk', 'Tanjung'],
  kepulauan: ['Gugus Pulau', 'Atol', 'Kepulauan'],
  'sabuk-tambang-athol': ['Sabuk', 'Palung', 'Tambang'],
  'pelabuhan-pemurnian': ['Pelabuhan', 'Dermaga'],
  reaktor: ['Reaktor', 'Kompleks Daya'],
  'benteng-bawah-tanah': ['Benteng', 'Kubah'],
  'dataran-industri': ['Dataran', 'Kawasan'],
  pegunungan: ['Pegunungan', 'Celah', 'Punggung'],
  'hutan-rawa': ['Rimba', 'Rawa'],
  'gurun-garam': ['Gurun', 'Hamparan Garam'],
};
