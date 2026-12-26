import * as THREE from 'three';
import { AIRSTRIKE } from './Killstreaks.js';

const flatRing = (r0, r1, color, op) => {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
  return new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40).rotateX(-Math.PI / 2), m);
};

/** Efek visual killstreak: ledakan (kolam objek), penanda serangan udara, jet, dan helikopter pendukung. */
export class StreakFx {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this._geoms = [];
    const own = (g) => (this._geoms.push(g), g);
    const sphereGeo = own(new THREE.SphereGeometry(1, 14, 10));
    const ringGeo = own(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2));

    // kolam ledakan
    this.blasts = [];
    for (let i = 0; i < 12; i++) {
      const fm = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, depthWrite: false });
      const wm = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
      const fire = new THREE.Mesh(sphereGeo, fm);
      const wave = new THREE.Mesh(ringGeo, wm);
      fire.visible = wave.visible = false;
      this.group.add(fire, wave);
      this.blasts.push({ fire, wave, fm, wm, t: -1, r: 10 });
    }

    // penanda target serangan udara
    this.marker = new THREE.Group();
    this.marker.add(flatRing(AIRSTRIKE.radius - 0.4, AIRSTRIKE.radius, 0xff6a2a, 0.9));
    this.marker.add(flatRing(0.3, 1.4, 0xffffff, 0.95));
    this.arrow = new THREE.Mesh(own(new THREE.PlaneGeometry(2.4, 40).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xff8a40, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
    this.marker.add(this.arrow);
    this.marker.visible = false;
    this.marker.renderOrder = 9;
    this.group.add(this.marker);
    this._markerT = 0;

    // jet
    const jetMat = new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.6, metalness: 0.4 });
    const jetGeo = [own(new THREE.BoxGeometry(2.2, 1.2, 14)), own(new THREE.BoxGeometry(13, 0.3, 4)), own(new THREE.BoxGeometry(4.5, 0.3, 2.2))];
    this.jets = [0, 1].map(() => {
      const g = new THREE.Group();
      const a = new THREE.Mesh(jetGeo[0], jetMat);
      const b = new THREE.Mesh(jetGeo[1], jetMat);
      const c = new THREE.Mesh(jetGeo[2], jetMat);
      c.position.z = 5.5;
      g.add(a, b, c);
      g.visible = false;
      this.group.add(g);
      return { g, t: -1, dur: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), delay: 0 };
    });
    this._jetMat = jetMat;

    // helikopter
    const hm = new THREE.MeshStandardMaterial({ color: 0x3b4a3a, roughness: 0.7, metalness: 0.2 });
    const hg = [own(new THREE.BoxGeometry(2.4, 2.1, 6.2)), own(new THREE.BoxGeometry(0.7, 0.8, 5.5)), own(new THREE.BoxGeometry(15, 0.08, 0.45)), own(new THREE.BoxGeometry(15, 0.08, 0.45))];
    this.heli = new THREE.Group();
    const body = new THREE.Mesh(hg[0], hm);
    const tail = new THREE.Mesh(hg[1], hm);
    tail.position.set(0, 0.3, 5.4);
    this.rotor = new THREE.Group();
    const r1 = new THREE.Mesh(hg[2], new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.55 }));
    const r2 = new THREE.Mesh(hg[3], r1.material);
    r2.rotation.y = Math.PI / 2;
    this.rotor.add(r1, r2);
    this.rotor.position.y = 1.5;
    this.heli.add(body, tail, this.rotor);
    this.heli.visible = false;
    this.group.add(this.heli);
    this._heliMat = hm;
    this._extra = [hm, jetMat, r1.material, this.arrow.material];
  }

  explode(x, y, z, r = 12) {
    const b = this.blasts.find((q) => q.t < 0) ?? this.blasts[0];
    b.t = 0;
    b.r = r;
    b.fire.visible = b.wave.visible = true;
    b.fire.position.set(x, y + r * 0.2, z);
    b.wave.position.set(x, y + 0.25, z);
  }

  showMarker(x, z, dx, dz) {
    this.marker.visible = true;
    this.marker.position.set(x, 0.3, z);
    this.marker.rotation.y = Math.atan2(-dx, -dz);
    this._markerT = 0;
  }

  hideMarker() {
    this.marker.visible = false;
  }

  /** Dua jet melintas dari -arah ke +arah melewati target dengan jeda `delay` dtk dan durasi lintasan `dur`. */
  startJets(tx, tz, dx, dz, delay, dur) {
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    this.jets.forEach((j, i) => {
      const off = (i === 0 ? -1 : 1) * 12;
      j.from.set(tx - ux * 380 - uz * off, AIRSTRIKE.jetAlt, tz - uz * 380 + ux * off);
      j.to.set(tx + ux * 380 - uz * off, AIRSTRIKE.jetAlt, tz + uz * 380 + ux * off);
      j.delay = delay + i * 0.12;
      j.dur = dur;
      j.t = 0;
      j.g.rotation.y = Math.atan2(-ux, -uz) + Math.PI; // hidung searah gerak
      j.g.visible = false;
    });
  }

  setHeli(on) {
    this.heli.visible = on;
  }

  placeHeli(x, y, z, yaw) {
    this.heli.position.set(x, y, z);
    this.heli.rotation.set(0, yaw, 0.12);
  }

  update(dt) {
    for (const b of this.blasts) {
      if (b.t < 0) continue;
      b.t += dt;
      const g = Math.min(1, b.t / 0.4);
      const e = 1 - (1 - g) ** 3;
      const fade = b.t < 0.3 ? 1 : Math.max(0, 1 - (b.t - 0.3) / 0.9);
      b.fire.scale.setScalar(Math.max(0.01, b.r * 0.75 * e + b.t));
      b.fm.opacity = 0.85 * fade;
      b.fm.color.setRGB(1, Math.max(0.3, 0.65 - b.t * 0.25), 0.2);
      const w = Math.min(1, b.t / 0.6);
      b.wave.scale.setScalar(Math.max(0.01, b.r * 1.5 * (1 - (1 - w) ** 2)));
      b.wm.opacity = Math.max(0, 0.7 * (1 - w));
      if (b.t > 1.4) {
        b.t = -1;
        b.fire.visible = b.wave.visible = false;
      }
    }
    if (this.marker.visible) {
      this._markerT += dt;
      this.arrow.material.opacity = 0.3 + 0.3 * Math.abs(Math.sin(this._markerT * 5));
    }
    for (const j of this.jets) {
      if (j.t < 0) continue;
      j.t += dt;
      const u = (j.t - j.delay) / j.dur;
      if (u < 0) continue;
      if (u > 1) {
        j.t = -1;
        j.g.visible = false;
        continue;
      }
      j.g.visible = true;
      j.g.position.lerpVectors(j.from, j.to, u);
    }
    if (this.heli.visible) this.rotor.rotation.y += dt * 38;
  }

  clear() {
    for (const b of this.blasts) {
      b.t = -1;
      b.fire.visible = b.wave.visible = false;
    }
    this.marker.visible = false;
    for (const j of this.jets) {
      j.t = -1;
      j.g.visible = false;
    }
    this.heli.visible = false;
  }

  dispose() {
    this.clear();
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      o.material?.dispose?.();
    });
    for (const g of this._geoms) g.dispose();
  }
}
