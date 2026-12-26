import * as THREE from 'three';

const HIP = new THREE.Vector3(0.26, -0.24, -0.5);
const ADS = new THREE.Vector3(0, -0.15, -0.42);

/** Viewmodel senjata + efek (muzzle flash, tracer, percikan impak). Semua objek di-pool. */
export class WeaponView {
  constructor(camera, scene) {
    this.camera = camera;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.position.copy(HIP);
    this.group.scale.setScalar(0.72);
    camera.add(this.group);
    this.parts = [];
    this.kickT = 0;
    this.flashT = 0;
    this.bobT = 0;
    this.visible = true;

    this.flashMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, depthTest: false, blending: THREE.AdditiveBlending });
    this.flashGeo = new THREE.PlaneGeometry(0.2, 0.2);
    this.flash = new THREE.Mesh(this.flashGeo, this.flashMat);
    this.flash.renderOrder = 1010;
    this.flash.visible = false;
    this.group.add(this.flash);

    // tracer (garis) dan impak (kubus kecil)
    this.tracerMat = new THREE.LineBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.9 });
    this.tracers = Array.from({ length: 24 }, () => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const mat = this.tracerMat.clone();
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      return { line, geo, mat, t: 0 };
    });
    this.impactGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    this.impactMat = new THREE.MeshBasicMaterial({ color: 0xd9c7a0 });
    this.impacts = Array.from({ length: 20 }, () => {
      const m = new THREE.Mesh(this.impactGeo, this.impactMat);
      m.visible = false;
      scene.add(m);
      return { m, t: 0 };
    });
    this._ti = 0;
    this._ii = 0;
  }

  setWeapon(def) {
    for (const p of this.parts) {
      this.group.remove(p);
      p.geometry.dispose();
      p.material.dispose();
    }
    this.parts = [];
    const L = def.len;
    const mk = (w, h, d, x, y, z, color = def.color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.3, depthTest: false }));
      m.position.set(x, y, z);
      m.renderOrder = 1000 + this.parts.length;
      this.group.add(m);
      this.parts.push(m);
    };
    mk(0.07, 0.1, L * 0.55, 0, 0, -L * 0.2); // receiver
    mk(0.035, 0.035, L * 0.5, 0, 0.02, -L * 0.62); // laras
    mk(0.06, 0.16, 0.08, 0, -0.12, -0.02, 0x1c1f1d); // gagang
    if (def.type !== 'pistol') mk(0.06, 0.1, L * 0.22, 0, -0.02, L * 0.2, 0x4a4338); // popor
    if (def.type === 'sniper') mk(0.045, 0.05, 0.22, 0, 0.1, -L * 0.2, 0x111111); // teropong
    if (def.type === 'rifle' || def.type === 'smg') mk(0.05, 0.16, 0.07, 0, -0.12, -L * 0.25, 0x1c1f1d); // magasin
    // attachment gunsmith (visual)
    const a = def.attach ?? {};
    let tip = L * 0.9;
    if (a.muzzle === 'suppressor') {
      mk(0.055, 0.055, 0.24, 0, 0.02, -L * 0.9 - 0.08, 0x141616);
      tip = L * 0.9 + 0.2;
    } else if (a.muzzle === 'compensator') mk(0.05, 0.05, 0.07, 0, 0.02, -L * 0.9, 0x222522);
    else if (a.muzzle === 'choke') mk(0.048, 0.048, 0.06, 0, 0.02, -L * 0.88, 0x222522);
    if (a.optic === 'reddot') mk(0.045, 0.05, 0.07, 0, 0.085, -L * 0.18, 0x101010);
    else if (a.optic === 'scope4x') mk(0.05, 0.055, 0.22, 0, 0.1, -L * 0.2, 0x101010);
    if (a.mag === 'extended') mk(0.05, 0.1, 0.07, 0, def.type === 'rifle' || def.type === 'smg' ? -0.21 : -0.19, def.type === 'rifle' || def.type === 'smg' ? -L * 0.25 : -0.02, 0x1c1f1d);
    else if (a.mag === 'fast') mk(0.052, 0.03, 0.075, 0, -0.205, -L * 0.25, 0xb08a2a);
    this.flash.position.set(0, 0.02, -tip);
    this.flash.userData.quiet = !!def.suppressed;
  }

  setVisible(v) {
    this.visible = v;
    this.group.visible = v;
  }

  kick() {
    this.kickT = 1;
    this.flashT = this.flash.userData.quiet ? 0.02 : 0.045;
    this.flash.rotation.z = Math.random() * Math.PI;
    this.flash.scale.setScalar((0.7 + Math.random() * 0.8) * (this.flash.userData.quiet ? 0.4 : 1));
  }

  update(dt, { moving, sprinting, reloading, adsAmount }) {
    if (!this.visible) return;
    this.kickT = Math.max(0, this.kickT - dt * 9);
    this.bobT += dt * (sprinting ? 12 : 8) * (moving ? 1 : 0.15);
    const bob = moving ? Math.sin(this.bobT) * (sprinting ? 0.02 : 0.01) * (1 - adsAmount) : 0;
    const target = HIP.clone().lerp(ADS, adsAmount);
    this.group.position.set(target.x + bob * 0.6, target.y + Math.abs(bob) * 0.8 - (reloading ? 0.1 : 0), target.z + this.kickT * 0.05);
    this.group.rotation.x = this.kickT * 0.07 + (reloading ? -0.5 : 0) + (sprinting ? -0.25 * (1 - adsAmount) : 0);
    this.group.rotation.y = sprinting ? 0.25 * (1 - adsAmount) : 0;
    if (this.flashT > 0) {
      this.flashT -= dt;
      this.flash.visible = this.flashT > 0;
    }
    for (const t of this.tracers) {
      if (t.t > 0) {
        t.t -= dt;
        t.mat.opacity = Math.max(0, t.t / 0.09);
        if (t.t <= 0) t.line.visible = false;
      }
    }
    for (const i of this.impacts) {
      if (i.t > 0) {
        i.t -= dt;
        i.m.scale.setScalar(Math.max(0.01, i.t / 0.3));
        if (i.t <= 0) i.m.visible = false;
      }
    }
  }

  /** Posisi moncong di ruang dunia (perkiraan) untuk titik awal tracer. */
  muzzleWorld(out = new THREE.Vector3()) {
    this.camera.updateMatrixWorld();
    return out.set(0.18, -0.16, -0.75).applyMatrix4(this.camera.matrixWorld);
  }

  tracer(from, to, color = 0xffe9a0) {
    const t = this.tracers[this._ti++ % this.tracers.length];
    const pos = t.geo.attributes.position;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, to.x, to.y, to.z);
    pos.needsUpdate = true;
    t.mat.color.setHex(color);
    t.mat.opacity = 0.9;
    t.t = 0.09;
    t.line.visible = true;
  }

  impact(p, color = 0xd9c7a0) {
    const i = this.impacts[this._ii++ % this.impacts.length];
    i.m.position.set(p.x, p.y, p.z);
    i.m.scale.setScalar(1);
    i.t = 0.3;
    i.m.visible = true;
    this.impactMat.color.setHex(color);
  }

  dispose() {
    this.camera.remove(this.group);
    for (const p of this.parts) {
      p.geometry.dispose();
      p.material.dispose();
    }
    this.flashGeo.dispose();
    this.flashMat.dispose();
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.geo.dispose();
      t.mat.dispose();
    }
    for (const i of this.impacts) this.scene.remove(i.m);
    this.impactGeo.dispose();
    this.impactMat.dispose();
    this.tracerMat.dispose();
  }
}
