import * as THREE from 'three';

/** Truk konvoi (kotak sederhana) + lampu depan; mengikuti pose dari `Convoy`. */
export class ConvoyView {
  constructor(scene, convoy) {
    this.scene = scene;
    this.convoy = convoy;
    this.group = new THREE.Group();
    this.owned = [];
    const own = (o) => (this.owned.push(o), o);
    const body = own(new THREE.MeshStandardMaterial({ color: 0x4f6a4a, roughness: 0.8 }));
    const cabM = own(new THREE.MeshStandardMaterial({ color: 0x3e5440, roughness: 0.7 }));
    const dark = own(new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 1 }));
    const glow = own(new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffe9a0, emissiveIntensity: 3 }));
    const tarp = own(new THREE.MeshStandardMaterial({ color: 0x8a8f78, roughness: 1 }));
    const box = own(new THREE.BoxGeometry(1, 1, 1));
    const wheel = own(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 12));
    this.trucks = [];
    for (let i = 0; i < convoy.trucks; i++) {
      const g = new THREE.Group();
      const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.scale.set(sx, sy, sz);
        m.castShadow = true;
        g.add(m);
        return m;
      };
      add(box, body, 0, 1.5, -1.6, 2.6, 0.6, 7); // sasis
      add(box, cabM, 0, 2.5, 1.9, 2.5, 2.2, 2.4); // kabin
      add(box, own(new THREE.MeshStandardMaterial({ color: 0x1b2a36, roughness: 0.3 })), 0, 2.9, 3.12, 2.1, 0.9, 0.1);
      add(box, tarp, 0, 3.0, -2.0, 2.6, 2.6, 6.2); // muatan terpal
      for (const [x, z] of [[-1.3, 2], [1.3, 2], [-1.3, -3], [1.3, -3], [-1.3, -0.6], [1.3, -0.6]]) {
        const w = add(wheel, dark, x, 0.55, z);
        w.rotation.z = Math.PI / 2;
      }
      add(box, glow, -0.9, 1.7, 3.15, 0.5, 0.35, 0.1);
      add(box, glow, 0.9, 1.7, 3.15, 0.5, 0.35, 0.1);
      g.add(new THREE.Mesh(box, dark)); // placeholder kecil agar group punya bounding
      g.children[g.children.length - 1].scale.setScalar(0.001);
      this.group.add(g);
      this.trucks.push(g);
    }
    this.light = new THREE.PointLight(0xffe2a0, 1.6, 38, 1.6);
    this.group.add(this.light);
    scene.add(this.group);
    this.update(0);
  }

  update() {
    const c = this.convoy;
    this.trucks.forEach((g, i) => {
      const p = c.truckPose(i);
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.yaw;
    });
    const h = c.head;
    this.light.position.set(h.x + Math.sin(h.yaw) * 5, 3, h.z + Math.cos(h.yaw) * 5);
  }

  dispose() {
    this.scene.remove(this.group);
    this.light.dispose?.();
    for (const o of this.owned) o.dispose?.();
  }
}
