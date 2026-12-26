import * as THREE from 'three';
import { categoryLabel } from './WorldCategories.js';

/** Papan nama 3D. Teks dibaca dari database sehingga berubah ketika nama diedit di World Editor. */
export class LocationSign {
  constructor(parent, collision, { locationId, position, rotY = 0 }) {
    this.locationId = locationId;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 128;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    const [x, y, z] = position;
    this.group = new THREE.Group();
    this.group.position.set(x, y, z);
    this.group.rotation.y = rotY;

    const dark = new THREE.MeshStandardMaterial({ color: 0x232a26, roughness: 0.8 });
    const face = new THREE.MeshBasicMaterial({ map: this.texture });
    this.mats = [dark, face];
    this.geos = [new THREE.BoxGeometry(5.2, 1.4, 0.12), new THREE.PlaneGeometry(5, 1.25), new THREE.BoxGeometry(0.18, y + 0.7, 0.18)];

    const board = new THREE.Mesh(this.geos[0], dark);
    const front = new THREE.Mesh(this.geos[1], face);
    front.position.z = 0.07;
    const back = new THREE.Mesh(this.geos[1], face);
    back.position.z = -0.07;
    back.rotation.y = Math.PI;
    this.group.add(board, front, back);
    for (const dx of [-2.2, 2.2]) {
      const post = new THREE.Mesh(this.geos[2], dark);
      post.position.set(dx, (0.7 - y) / 2, 0);
      this.group.add(post);
    }
    parent.add(this.group);

    // collider kecil pada kedua tiang (diperkirakan sejajar sumbu)
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    for (const dx of [-2.2, 2.2]) {
      const px = x + dx * c;
      const pz = z - dx * s;
      collision.addBox(px - 0.15, 0, pz - 0.15, px + 0.15, y + 0.7, pz + 0.15);
    }
    this.setText('…', '');
  }

  setText(name, category) {
    const g = this.canvas.getContext('2d');
    const { width: w, height: h } = this.canvas;
    g.fillStyle = '#1b2420';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#cdb978';
    g.lineWidth = 5;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.textAlign = 'center';
    g.fillStyle = '#efe7cf';
    let size = 54;
    g.font = `700 ${size}px "Bahnschrift","Arial Narrow",Arial,sans-serif`;
    while (g.measureText(name).width > w - 50 && size > 20) {
      size -= 2;
      g.font = `700 ${size}px "Bahnschrift","Arial Narrow",Arial,sans-serif`;
    }
    g.fillText(name, w / 2, category ? 70 : 78);
    if (category) {
      g.fillStyle = '#cdb978';
      g.font = '500 24px "Bahnschrift","Arial Narrow",Arial,sans-serif';
      g.fillText(category, w / 2, 106);
    }
    this.texture.needsUpdate = true;
  }

  update(location) {
    if (location) this.setText(location.name, categoryLabel(location.category));
    else this.setText('(lokasi dihapus)', '');
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.texture.dispose();
    this.mats.forEach((m) => m.dispose());
    this.geos.forEach((g) => g.dispose());
  }
}
