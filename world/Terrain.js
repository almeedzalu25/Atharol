import * as THREE from 'three';
import { CONFIG } from '../js/core/Config.js';

/** Permukaan tanah datar untuk MVP (belum ada kategori terrain). */
export class Terrain {
  constructor(opts = {}) {
    const size = opts.size ?? CONFIG.WORLD.groundSize;
    this.size = size;
    this.opts = { base: '#5d6b3f', hue: [68, 96], sat: [22, 38], light: [30, 52], tile: 6, ...opts };
    const tex = this._makeTexture();
    tex.repeat.set(size / this.opts.tile, size / this.opts.tile);
    this.material = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 });
    const geo = new THREE.PlaneGeometry(size, size);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
  }

  heightAt(/* x, z */) {
    return 0;
  }

  _makeTexture() {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    const o = this.opts;
    g.fillStyle = o.base;
    g.fillRect(0, 0, s, s);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {
      const l = o.light[0] + rnd() * (o.light[1] - o.light[0]);
      g.fillStyle = `hsl(${o.hue[0] + rnd() * (o.hue[1] - o.hue[0])}, ${o.sat[0] + rnd() * (o.sat[1] - o.sat[0])}%, ${l}%)`;
      g.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 3, 2 + rnd() * 3);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.map?.dispose();
    this.material.dispose();
  }
}
