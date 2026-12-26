import * as THREE from 'three';

const COLORS = { player: 0x4fa3ff, enemy: 0xe0493a, neutral: 0xbdbdb0 };

/** Visual titik wilayah: cincin di tanah + tiang bendera yang naik sesuai progres. */
export class TerritoryView {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.poleGeo = new THREE.CylinderGeometry(0.07, 0.07, 6, 6);
    this.flagGeo = new THREE.PlaneGeometry(1.6, 0.9);
    this.poleMat = new THREE.MeshStandardMaterial({ color: 0x444444 });
  }

  build(points) {
    this.clear();
    for (const p of points) {
      const ringGeo = new THREE.RingGeometry(p.radius - 0.6, p.radius, 48);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({ color: COLORS.neutral, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(p.center[0], 0.07, p.center[1]);
      const pole = new THREE.Mesh(this.poleGeo, this.poleMat);
      pole.position.set(p.center[0], 3, p.center[1]);
      const flagMat = new THREE.MeshBasicMaterial({ color: COLORS.neutral, side: THREE.DoubleSide });
      const flag = new THREE.Mesh(this.flagGeo, flagMat);
      flag.position.set(p.center[0] + 0.85, 1, p.center[1]);
      this.group.add(ring, pole, flag);
      this.items.push({ ring, ringMat, ringGeo, pole, flag, flagMat, point: p });
    }
  }

  update(points) {
    points.forEach((p, i) => {
      const it = this.items[i];
      if (!it) return;
      const c = COLORS[p.owner] ?? COLORS.neutral;
      it.ringMat.color.setHex(c);
      it.flagMat.color.setHex(c);
      it.flag.position.y = 1 + ((p.progress + 1) / 2) * 4.6;
    });
  }

  clear() {
    for (const it of this.items) {
      this.group.remove(it.ring, it.pole, it.flag);
      it.ringGeo.dispose();
      it.ringMat.dispose();
      it.flagMat.dispose();
    }
    this.items = [];
  }

  dispose() {
    this.clear();
    this.scene.remove(this.group);
    this.poleGeo.dispose();
    this.flagGeo.dispose();
    this.poleMat.dispose();
  }
}
