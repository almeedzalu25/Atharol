import * as THREE from 'three';

/** Butiran salju yang mengikuti pemain; `intensity` (0..1) mengatur jumlah tampak dan kecepatan angin. */
export class Snowfall {
  constructor(scene, count = 1800, opt = {}) {
    this.opt = { color: 0xffffff, size: 0.22, fall: 4.5, fallI: 5, wind: 2, windI: 7, ...opt };
    this.scene = scene;
    this.count = count;
    this.W = 70;
    this.H = 38;
    this.intensity = 1;
    this.t = 0;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * this.W;
      pos[i * 3 + 1] = Math.random() * this.H;
      pos[i * 3 + 2] = (Math.random() - 0.5) * this.W;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.PointsMaterial({ color: this.opt.color, size: this.opt.size, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.ox = 0;
    this.oz = 0;
  }

  setIntensity(v) {
    this.intensity = Math.max(0, Math.min(1, v));
    this.geo.setDrawRange(0, Math.round(this.count * (0.35 + 0.65 * this.intensity)));
    this.mat.opacity = 0.55 + 0.35 * this.intensity;
  }

  update(dt, focus) {
    this.t += dt;
    const a = this.geo.attributes.position;
    const arr = a.array;
    const fall = this.opt.fall + this.opt.fallI * this.intensity;
    const wind = this.opt.wind + this.opt.windI * this.intensity;
    const hw = this.W / 2;
    for (let i = 0; i < this.count; i++) {
      const k = i * 3;
      arr[k] += (wind + Math.sin(this.t + i) * 0.8) * dt;
      arr[k + 1] -= fall * dt * (0.7 + (i % 5) * 0.12);
      arr[k + 2] += Math.cos(this.t * 0.7 + i * 0.3) * 0.6 * dt;
      if (arr[k + 1] < 0) arr[k + 1] += this.H;
      if (arr[k] > hw) arr[k] -= this.W;
      if (arr[k] < -hw) arr[k] += this.W;
      if (arr[k + 2] > hw) arr[k + 2] -= this.W;
      if (arr[k + 2] < -hw) arr[k + 2] += this.W;
    }
    a.needsUpdate = true;
    this.points.position.set(focus.x, 0, focus.z);
  }

  dispose() {
    this.scene.remove(this.points);
    this.geo.dispose();
    this.mat.dispose();
  }
}
