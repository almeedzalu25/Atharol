// Pencarian cover dari kotak AABB di CollisionWorld. Tanpa cache: dihitung saat diminta (dibatasi oleh pemanggil).
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const PAD = 0.8; // jarak titik cover dari dinding kotak

/** Apakah jalur lurus a->b bebas dari kotak setinggi pinggang? */
export function pathClear(collision, ax, az, bx, bz, y = 0.5) {
  const dx = bx - ax;
  const dz = bz - az;
  const d = Math.hypot(dx, dz);
  if (d < 1e-3) return true;
  return collision.raycast(ax, y, az, dx / d, 0, dz / d, d) >= d - 0.15;
}

/** Titik (x,z) berada di dalam kotak yang menghalangi (dengan margin)? */
export function pointBlocked(collision, x, z, margin = 0.35) {
  for (const b of collision.boxes) {
    if (!b.enabled || b.maxY < 0.45) continue;
    if (x > b.minX - margin && x < b.maxX + margin && z > b.minZ - margin && z < b.maxZ + margin) return true;
  }
  return false;
}

/** Ruang pandang dari mata ancaman ke titik (x, y, z) terhalang? */
function hidden(collision, eye, x, y, z) {
  const dx = x - eye.x;
  const dy = y - eye.y;
  const dz = z - eye.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < 1e-3) return false;
  return collision.raycast(eye.x, eye.y, eye.z, dx / d, dy / d, dz / d, d) < d - 0.4;
}

/**
 * Cari titik cover terbaik.
 * @param from   {x,z} posisi prajurit
 * @param threat {x,y,z} posisi pemain (kaki)
 * @param opts   {maxDist, minThreatDist, prefDist, isTaken(x,z)}
 * @returns {{x,z,nx,nz,tx,tz,low,wp}|null}  wp = titik antara (sudut kotak) bila jalur langsung terhalang
 */
export function findCover(collision, from, threat, opts = {}) {
  const maxDist = opts.maxDist ?? 24;
  const minThreat = opts.minThreatDist ?? 8;
  const pref = opts.prefDist ?? 20;
  const isTaken = opts.isTaken ?? (() => false);
  const eye = { x: threat.x, y: threat.y + 1.55, z: threat.z };

  // kotak terdekat yang layak jadi cover
  const near = [];
  for (const b of collision.boxes) {
    if (!b.enabled || b.maxY < 0.9 || b.maxY > 14) continue;
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    if (Math.min(w, d) < 0.45 || b.minY > 0.5) continue;
    const dx = from.x - clamp(from.x, b.minX, b.maxX);
    const dz = from.z - clamp(from.z, b.minZ, b.maxZ);
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist) continue;
    near.push({ b, dist });
  }
  near.sort((a, c) => a.dist - c.dist);
  near.length = Math.min(near.length, 9);

  let best = null;
  for (const { b } of near) {
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const faces = [
      { nx: -1, nz: 0, fixed: b.minX - PAD, lo: b.minZ, hi: b.maxZ, along: 'z' },
      { nx: 1, nz: 0, fixed: b.maxX + PAD, lo: b.minZ, hi: b.maxZ, along: 'z' },
      { nx: 0, nz: -1, fixed: b.minZ - PAD, lo: b.minX, hi: b.maxX, along: 'x' },
      { nx: 0, nz: 1, fixed: b.maxZ + PAD, lo: b.minX, hi: b.maxX, along: 'x' },
    ];
    for (const f of faces) {
      // sisi harus membelakangi ancaman
      if (f.nx * (threat.x - cx) + f.nz * (threat.z - cz) > 0) continue;
      const span = f.hi - f.lo;
      const t = span < 1.2 ? (f.lo + f.hi) / 2 : clamp(f.along === 'z' ? from.z : from.x, f.lo + 0.6, f.hi - 0.6);
      const px = f.along === 'z' ? f.fixed : t;
      const pz = f.along === 'z' ? t : f.fixed;
      const dFrom = Math.hypot(px - from.x, pz - from.z);
      if (dFrom > maxDist) continue;
      const dThreat = Math.hypot(px - threat.x, pz - threat.z);
      if (dThreat < minThreat) continue;
      // tersembunyi bila berlutut; "penuh" bila berdiri pun tersembunyi
      if (!hidden(collision, eye, px, 0.7, pz)) continue;
      const full = hidden(collision, eye, px, 1.6, pz);
      if (isTaken(px, pz)) continue;
      if (pointBlocked(collision, px, pz, 0.3)) continue;

      // jalur: langsung, atau lewat sudut kotak
      let wp = null;
      if (!pathClear(collision, from.x, from.z, px, pz)) {
        const corners = [
          [b.minX - PAD, b.minZ - PAD],
          [b.maxX + PAD, b.minZ - PAD],
          [b.minX - PAD, b.maxZ + PAD],
          [b.maxX + PAD, b.maxZ + PAD],
        ];
        let bd = Infinity;
        for (const [qx, qz] of corners) {
          if (!pathClear(collision, from.x, from.z, qx, qz) || !pathClear(collision, qx, qz, px, pz)) continue;
          const len = Math.hypot(qx - from.x, qz - from.z) + Math.hypot(px - qx, pz - qz);
          if (len < bd) {
            bd = len;
            wp = { x: qx, z: qz };
          }
        }
        if (!wp) continue;
      }
      const pathLen = wp ? Math.hypot(wp.x - from.x, wp.z - from.z) + Math.hypot(px - wp.x, pz - wp.z) : dFrom;
      const score = pathLen + (full ? 0 : 3) + Math.abs(dThreat - pref) * 0.2 + Math.random() * 2;
      if (!best || score < best.score) {
        best = { x: px, z: pz, nx: f.nx, nz: f.nz, tx: Math.abs(f.nz), tz: Math.abs(f.nx), low: !full, wp, score };
      }
    }
  }
  return best;
}
