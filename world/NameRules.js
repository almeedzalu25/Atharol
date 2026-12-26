// Aturan validasi nama lokasi (dipakai editor, repository, import, dan generator).
export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 60;

// Larangan canon: tidak boleh ada unsur "Aether" pada nama apa pun.
const BANNED_WORDS = ['aether'];

const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} '’.\-–]*$/u;

export const normalizeName = (n) => String(n ?? '').replace(/\s+/g, ' ').trim();
export const nameKey = (n) => normalizeName(n).toLocaleLowerCase();

export function containsBannedWord(name) {
  const flat = String(name)
    .normalize('NFKD')
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/[^a-z]/g, '');
  return BANNED_WORDS.some((w) => flat.includes(w));
}

export function validateLocationName(raw) {
  const name = normalizeName(raw);
  if (name.length < MIN_NAME_LENGTH) return { ok: false, error: `Nama minimal ${MIN_NAME_LENGTH} karakter.` };
  if (name.length > MAX_NAME_LENGTH) return { ok: false, error: `Nama maksimal ${MAX_NAME_LENGTH} karakter.` };
  if (!NAME_RE.test(name)) return { ok: false, error: 'Nama hanya boleh berisi huruf, angka, spasi, apostrof, titik, dan tanda hubung.' };
  if (containsBannedWord(name)) return { ok: false, error: 'Nama mengandung unsur yang dilarang (Aether).' };
  return { ok: true, name };
}

export function slugify(name) {
  return (
    normalizeName(name)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28) || 'unnamed'
  );
}
