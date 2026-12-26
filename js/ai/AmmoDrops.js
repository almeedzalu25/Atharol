import * as THREE from 'three';

const LIFE = 50;
const PICK_R = 1.9;
/** Peluang jatuh per tipe musuh dan bonus granat. */
const DROP = {
  rifleman: { p: 0.5, nade: 0.15 },
  grenadier: { p: 0.65, nade: 0.7 },
  heavy: { p: 0.95, nade: 0.4 },
  sniper: { p: 0.8, nade: 0.1 },
};

/** Paket amunisi dari musuh yang tewas: kotak kecil hijau, diambil otomatis saat didekati. Pool tetap. */
export class AmmoDrops {
  constructor(scene, max = 24, rng = Math.random) {
    this.rng = rng;
    this.dropMul = 1; // pengali peluang jatuh (perk Pemulung)
    this.geo = new THREE.BoxGeometry(0.42, 0.22, 0.3);
    this.mat = new THREE.MeshStandardMaterial({ color: 0x6f8a3a, emissive: 0x1d2a0a, roughness: 0.6 });
    this.matN = new THREE.MeshStandardMaterial({ color: 0xc9a23a, emissive: 0x3a2c08, roughness: 0.6 });
    this.pool = Array.from({ length: max }, () => {
      const mesh = new THREE.Mesh(this.geo, this.mat);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, active: false, t: 0, x: 0, z: 0, nade: false };
    });
    this.scene = scene;
    this.t = 0;
  }

  get activeCount() {
    return this.pool.filter((d) => d.active).length;
  }

  /** Mungkin jatuhkan paket di posisi musuh. Mengembalikan paket atau null. */
  maybeDrop(x, z, type = 'rifleman') {
    const cfg = DROP[type] ?? DROP.rifleman;
    if (this.rng() > Math.min(1, cfg.p * this.dropMul)) return null;
    const d = this.pool.find((q) => !q.active) ?? this.pool.reduce((a, b) => (a.t > b.t ? a : b));
    d.active = true;
    d.t = 0;
    d.x = x;
    d.z = z;
    d.nade = this.rng() < cfg.nade;
    d.mesh.material = d.nade ? this.matN : this.mat;
    d.mesh.position.set(x, 0.14, z);
    d.mesh.visible = true;
    return d;
  }

  /** Perbarui umur/animasi, kembalikan daftar paket yang diambil pemain pada langkah ini. */
  update(dt, player, canPick = true) {
    this.t += dt;
    const got = [];
    for (const d of this.pool) {
      if (!d.active) continue;
      d.t += dt;
      d.mesh.rotation.y += dt * 1.6;
      d.mesh.position.y = 0.16 + Math.sin(this.t * 3 + d.x) * 0.05;
      const near = canPick && player && Math.hypot(player.x - d.x, player.z - d.z) < PICK_R;
      if (near) {
        got.push({ nade: d.nade });
        d.active = false;
        d.mesh.visible = false;
      } else if (d.t > LIFE) {
        d.active = false;
        d.mesh.visible = false;
      }
    }
    return got;
  }

  clear() {
    for (const d of this.pool) {
      d.active = false;
      d.mesh.visible = false;
    }
  }

  dispose() {
    for (const d of this.pool) this.scene.remove(d.mesh);
    this.geo.dispose();
    this.mat.dispose();
    this.matN.dispose();
  }
}
