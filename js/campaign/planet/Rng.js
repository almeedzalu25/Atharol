// PRNG ber-seed dan hash. Satu-satunya sumber "acak" untuk dunia dan kampanye (tidak boleh Math.random di sini).

/** Hash 32-bit (FNV-1a + avalanche) dari gabungan bagian-bagian (angka/string). */
export function hashAll(...parts) {
  const s = parts.join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Generator ber-seed dengan pembantu. */
export function rngFor(...parts) {
  const f = mulberry32(hashAll(...parts));
  const r = () => f();
  r.range = (a, b) => a + f() * (b - a);
  r.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  r.pick = (arr) => arr[Math.floor(f() * arr.length)];
  r.chance = (p) => f() < p;
  return r;
}
