// Collision sederhana: pemain = silinder (lingkaran di XZ + tinggi), dunia = kotak AABB statis.
// Kotak yang puncaknya <= stepHeight di atas kaki bisa dinaiki/diinjak; yang lebih tinggi mendorong pemain keluar.
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Sinar vs AABB (metode slab). Mengembalikan t (>=0) atau Infinity. */
export function rayAABB(ox, oy, oz, dx, dy, dz, b, maxT = Infinity) {
  let tmin = 0;
  let tmax = maxT;
  const o = [ox, oy, oz];
  const d = [dx, dy, dz];
  const lo = [b.minX, b.minY, b.minZ];
  const hi = [b.maxX, b.maxY, b.maxZ];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < lo[i] || o[i] > hi[i]) return Infinity;
    } else {
      let t1 = (lo[i] - o[i]) / d[i];
      let t2 = (hi[i] - o[i]) / d[i];
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return Infinity;
    }
  }
  return tmin;
}

/** Sinar vs bola. Mengembalikan t atau Infinity. */
export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r, maxT = Infinity) {
  const lx = cx - ox;
  const ly = cy - oy;
  const lz = cz - oz;
  const tca = lx * dx + ly * dy + lz * dz;
  const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
  if (d2 > r * r) return Infinity;
  const thc = Math.sqrt(r * r - d2);
  const t = tca - thc >= 0 ? tca - thc : tca + thc;
  return t >= 0 && t <= maxT ? t : Infinity;
}

export class CollisionWorld {
  constructor() {
    this.boxes = [];
  }

  addBox(minX, minY, minZ, maxX, maxY, maxZ) {
    const box = { minX, minY, minZ, maxX, maxY, maxZ, enabled: true };
    this.boxes.push(box);
    return box; // dapat dinonaktifkan/dipindah (kendaraan)
  }

  /** Jarak terdekat sinar ke kotak yang aktif (Infinity bila tidak kena). dir harus ternormalisasi. */
  raycast(ox, oy, oz, dx, dy, dz, maxT = Infinity) {
    let best = Infinity;
    for (const b of this.boxes) {
      if (!b.enabled) continue;
      const t = rayAABB(ox, oy, oz, dx, dy, dz, b, Math.min(best, maxT));
      if (t < best) best = t;
    }
    return best <= maxT ? best : Infinity;
  }

  clear() {
    this.boxes.length = 0;
  }

  _overlapsXZ(b, pos, r) {
    if (pos.x + r <= b.minX || pos.x - r >= b.maxX || pos.z + r <= b.minZ || pos.z - r >= b.maxZ) return false;
    const dx = pos.x - clamp(pos.x, b.minX, b.maxX);
    const dz = pos.z - clamp(pos.z, b.minZ, b.maxZ);
    return dx * dx + dz * dz < r * r;
  }

  /**
   * Memperbaiki posisi (mutasi `pos`) agar tidak menembus kotak.
   * @returns {{support:number, pushed:boolean}} support = tinggi permukaan yang bisa diinjak di bawah kaki.
   */
  resolve(pos, radius, height, step, prevY = pos.y) {
    let pushed = false;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const b of this.boxes) {
        if (!b.enabled || !this._overlapsXZ(b, pos, radius)) continue;
        if (pos.y >= b.maxY - step || prevY >= b.maxY - step - 1e-3) continue; // bisa diinjak
        if (pos.y + height <= b.minY) continue; // di bawah kotak
        const cx = clamp(pos.x, b.minX, b.maxX);
        const cz = clamp(pos.z, b.minZ, b.maxZ);
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          const push = radius - d + 1e-3;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        } else {
          // pusat berada di dalam kotak: keluar lewat sisi terdekat
          const toMinX = pos.x - b.minX;
          const toMaxX = b.maxX - pos.x;
          const toMinZ = pos.z - b.minZ;
          const toMaxZ = b.maxZ - pos.z;
          const m = Math.min(toMinX, toMaxX, toMinZ, toMaxZ);
          if (m === toMinX) pos.x = b.minX - radius - 1e-3;
          else if (m === toMaxX) pos.x = b.maxX + radius + 1e-3;
          else if (m === toMinZ) pos.z = b.minZ - radius - 1e-3;
          else pos.z = b.maxZ + radius + 1e-3;
        }
        moved = true;
        pushed = true;
      }
      if (!moved) break;
    }

    // Hitung permukaan pijakan setelah posisi final.
    let support = 0;
    for (const b of this.boxes) {
      if (b.enabled && b.maxY > support && (pos.y >= b.maxY - step || prevY >= b.maxY - step - 1e-3) && this._overlapsXZ(b, pos, radius)) support = b.maxY;
    }
    return { support, pushed };
  }
}
