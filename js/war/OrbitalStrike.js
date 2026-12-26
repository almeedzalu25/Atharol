import * as THREE from 'three';

/** Angka rudal orbital (ala Predator Missile): dikemudikan dari ketinggian, meledak saat menyentuh tanah/atap. */
export const ORBITAL = {
  startAlt: 240, // m, ketinggian awal
  fall: 27, // m/dtk, laju jatuh dasar
  boost: 2.2, // pengali laju jatuh saat boost
  lateral: 30, // m/dtk kemudi horizontal
  lateralBoost: 46,
  maxTime: 16, // dtk sebelum meledak otomatis
  radius: 34, // radius ledakan (kerusakan menurun)
  killRadius: 20, // semua yang berada di dalamnya tewas
  dmg: 600,
  selfKillRadius: 14, // pemain tewas bila sedekat ini
  selfRadius: 26,
  impactSec: 1.8, // lama kamera menonton ledakan
  killsPerMissile: 25,
  maxStock: 2,
  startStock: 1, // nilai bawaan reset(); sekuel memanggil reset(war, 0) karena rudal didapat dari rentetan
  minFlightSec: 0.8, // belum boleh diledakkan lebih awal sebelum ini
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Logika murni rudal: stok, pengisian dari korban, kemudi, deteksi tumbukan. Tanpa THREE agar mudah diuji. */
export class OrbitalStrike {
  constructor({ collision = null, getBound = () => 330 } = {}) {
    this.collision = collision;
    this.getBound = getBound;
    this.reset(false);
  }

  reset(enabled = false, stock = ORBITAL.startStock) {
    this.enabled = enabled;
    this.stock = enabled ? stock : 0;
    this.progress = 0;
    this.phase = 'idle'; // idle | flight | impact
    this.pos = { x: 0, y: 0, z: 0 };
    this.t = 0;
    this.impactT = 0;
    this.impactPos = null;
    this.boosting = false;
    this.speed = 0;
    this.launched = 0;
  }

  get active() {
    return this.phase !== 'idle';
  }

  get altitude() {
    return Math.max(0, this.pos.y);
  }

  /** Dipanggil tiap korban (bukan korban rudal). True bila rudal baru didapat. */
  addKill(n = 1) {
    if (!this.enabled) return false;
    this.progress += n;
    let earned = false;
    while (this.progress >= ORBITAL.killsPerMissile) {
      if (this.stock < ORBITAL.maxStock) {
        this.stock++;
        earned = true;
        this.progress -= ORBITAL.killsPerMissile;
      } else {
        this.progress = ORBITAL.killsPerMissile; // penuh: tahan di batas
        break;
      }
    }
    return earned;
  }

  canLaunch() {
    return this.enabled && this.phase === 'idle' && this.stock > 0;
  }

  launch(x, z) {
    if (!this.canLaunch()) return false;
    this.stock--;
    this.launched++;
    this.phase = 'flight';
    this.t = 0;
    this.impactPos = null;
    this.pos = { x, y: ORBITAL.startAlt, z };
    this.speed = ORBITAL.fall;
    return true;
  }

  /** Batalkan tanpa ledakan (mis. pemain gugur); stok dikembalikan bila belum terbang lama. */
  abort() {
    if (this.phase === 'flight' && this.t < 1) this.stock = Math.min(ORBITAL.maxStock, this.stock + 1);
    this.phase = 'idle';
  }

  /**
   * input: { fx: kanan(+)/kiri(-), fz: maju(+)/mundur(-), yaw, boost, detonate }
   * Mengembalikan {type:'impact', pos:{x,y,z}} pada langkah rudal meledak, atau {type:'done'} saat fase tonton selesai.
   */
  update(dt, input = {}) {
    if (this.phase === 'impact') {
      this.impactT += dt;
      if (this.impactT >= ORBITAL.impactSec) {
        this.phase = 'idle';
        return { type: 'done' };
      }
      return null;
    }
    if (this.phase !== 'flight') return null;
    const yaw = input.yaw ?? 0;
    this.t += dt;
    this.boosting = !!input.boost;
    const lat = this.boosting ? ORBITAL.lateralBoost : ORBITAL.lateral;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rgtX = Math.cos(yaw);
    const rgtZ = -Math.sin(yaw);
    const fx = clamp(input.fx ?? 0, -1, 1);
    const fz = clamp(input.fz ?? 0, -1, 1);
    const B = this.getBound() + 15;
    this.pos.x = clamp(this.pos.x + (rgtX * fx + fwdX * fz) * lat * dt, -B, B);
    this.pos.z = clamp(this.pos.z + (rgtZ * fx + fwdZ * fz) * lat * dt, -B, B);
    this.speed = ORBITAL.fall * (this.boosting ? ORBITAL.boost : 1);
    const ny = this.pos.y - this.speed * dt;

    // tumbukan dengan atap/bangunan atau tanah
    let hitY = null;
    if (this.collision) {
      const dist = this.pos.y - ny + 0.4;
      const tHit = this.collision.raycast(this.pos.x, this.pos.y, this.pos.z, 0, -1, 0, dist);
      if (Number.isFinite(tHit)) hitY = this.pos.y - tHit;
    }
    if (hitY == null && ny <= 0) hitY = 0;
    const early = input.detonate && this.t >= ORBITAL.minFlightSec;
    if (hitY != null || early || this.t >= ORBITAL.maxTime) {
      const y = hitY ?? Math.max(0, ny);
      this.pos.y = y;
      this.phase = 'impact';
      this.impactT = 0;
      this.impactPos = { x: this.pos.x, y, z: this.pos.z };
      return { type: 'impact', pos: { ...this.impactPos } };
    }
    this.pos.y = ny;
    return null;
  }

  /** Kerusakan ledakan pada titik (jarak 3D) terhadap target di `d` meter. */
  static damageAt(d) {
    if (d >= ORBITAL.radius) return 0;
    if (d <= ORBITAL.killRadius) return 9999;
    return ORBITAL.dmg * (1 - (d - ORBITAL.killRadius) / (ORBITAL.radius - ORBITAL.killRadius)) * 0.6;
  }

  serialize() {
    return { stock: this.stock, progress: this.progress };
  }

  restore(d) {
    if (!d || !this.enabled) return false;
    this.stock = clamp(Math.floor(d.stock ?? 0), 0, ORBITAL.maxStock);
    this.progress = clamp(Math.floor(d.progress ?? 0), 0, ORBITAL.killsPerMissile);
    this.phase = 'idle';
    return true;
  }
}

/** Efek visual: reticle area ledakan di tanah, bola api, gelombang kejut, tiang cahaya, bekas hangus. */
export class OrbitalFx {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.visible = false;
    const flat = (r0, r1, color, op) => {
      const g = new THREE.RingGeometry(r0, r1, 56).rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = 10;
      return mesh;
    };
    this.reticle = new THREE.Group();
    this.reticle.add(flat(ORBITAL.killRadius - 0.6, ORBITAL.killRadius, 0xff3a2a, 0.95));
    this.reticle.add(flat(ORBITAL.radius - 0.5, ORBITAL.radius, 0xffb040, 0.7));
    this.reticle.add(flat(0.4, 1.6, 0xffffff, 0.95));
    this.reticle.visible = false;
    scene.add(this.reticle);

    this.fireMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, depthWrite: false });
    this.fire = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), this.fireMat);
    this.fire.visible = false;
    this.coreMat = new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0, depthWrite: false });
    this.core = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), this.coreMat);
    this.core.visible = false;
    this.waveMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.wave = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2), this.waveMat);
    this.wave.visible = false;
    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), this.beamMat);
    this.beam.visible = false;
    scene.add(this.fire, this.core, this.wave, this.beam);

    this.scorchMat = new THREE.MeshBasicMaterial({ color: 0x15110e, transparent: true, opacity: 0.55, depthWrite: false });
    this.scorchGeo = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
    this.scorches = [];
    this.t = -1;
    this.pos = new THREE.Vector3();
  }

  setReticle(x, z, visible) {
    this.reticle.visible = visible;
    if (visible) this.reticle.position.set(x, 0.2, z);
  }

  explode(x, y, z) {
    this.pos.set(x, y, z);
    this.t = 0;
    this.reticle.visible = false;
    for (const m of [this.fire, this.core, this.wave, this.beam]) m.visible = true;
    this.fire.position.set(x, y + 2, z);
    this.core.position.set(x, y + 2, z);
    this.wave.position.set(x, Math.max(0.25, y + 0.25), z);
    this.beam.position.set(x, y + 60, z);
    // bekas hangus (maks 6, didaur ulang)
    const s = this.scorches.length >= 6 ? this.scorches.shift() : new THREE.Mesh(this.scorchGeo, this.scorchMat);
    if (!s.parent) this.scene.add(s);
    s.position.set(x, y + 0.06, z);
    s.scale.setScalar(ORBITAL.killRadius * 0.7);
    this.scorches.push(s);
  }

  update(dt) {
    if (this.t < 0) return;
    this.t += dt;
    const t = this.t;
    const R = ORBITAL.radius;
    const grow = Math.min(1, t / 0.55);
    const ease = 1 - (1 - grow) ** 3;
    const fade = t < 0.5 ? 1 : Math.max(0, 1 - (t - 0.5) / 1.6);
    this.fire.scale.setScalar(Math.max(0.01, ORBITAL.killRadius * 1.05 * ease + t * 1.5));
    this.fireMat.opacity = 0.85 * fade;
    this.fireMat.color.setRGB(1, 0.6 - Math.min(0.35, t * 0.18), 0.2);
    this.core.scale.setScalar(Math.max(0.01, ORBITAL.killRadius * 0.55 * ease));
    this.coreMat.opacity = Math.max(0, 1 - t / 0.7);
    const wv = Math.min(1, t / 0.9);
    this.wave.scale.setScalar(Math.max(0.01, R * 1.5 * (1 - (1 - wv) ** 2)));
    this.waveMat.opacity = Math.max(0, 0.8 * (1 - wv));
    this.beam.scale.set(3.5 * (1 - Math.min(1, t / 1.2)) + 0.5, 120, 3.5 * (1 - Math.min(1, t / 1.2)) + 0.5);
    this.beamMat.opacity = Math.max(0, 0.7 * (1 - t / 1.2));
    if (t > 2.4) {
      for (const m of [this.fire, this.core, this.wave, this.beam]) m.visible = false;
      this.t = -1;
    }
  }

  clear() {
    this.t = -1;
    this.reticle.visible = false;
    for (const m of [this.fire, this.core, this.wave, this.beam]) m.visible = false;
    for (const s of this.scorches) this.scene.remove(s);
    this.scorches.length = 0;
  }

  dispose() {
    this.clear();
    this.scene.remove(this.reticle, this.fire, this.core, this.wave, this.beam, this.group);
    for (const o of [this.reticle, this.fire, this.core, this.wave, this.beam]) o.traverse?.((c) => {
      c.geometry?.dispose();
      c.material?.dispose();
    });
    this.scorchGeo.dispose();
    this.scorchMat.dispose();
  }
}
