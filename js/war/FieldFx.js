import * as THREE from 'three';

const SMOKE_POOL = 4;
const CRATE_POOL = 3;
const TURRET_POOL = 2;
const PUFFS = 10;

/** Visual granat asap, peti supply drop (parasut + suar) dan menara senapan mesin. Semua mesh di-pool; tanpa logika permainan. */
export class FieldFx {
  constructor(scene) {
    this.scene = scene;
    this.geos = {
      sphere: new THREE.SphereGeometry(1, 10, 8),
      box: new THREE.BoxGeometry(1, 1, 1),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
      dome: new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    };
    this.mats = {
      crate: new THREE.MeshStandardMaterial({ color: 0x5b6b3a, roughness: 0.7 }),
      crateStripe: new THREE.MeshStandardMaterial({ color: 0xd9b23a, roughness: 0.6 }),
      chute: new THREE.MeshStandardMaterial({ color: 0xe8e2cf, roughness: 0.9, side: THREE.DoubleSide }),
      flare: new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.35, depthWrite: false }),
      dark: new THREE.MeshStandardMaterial({ color: 0x2b302d, roughness: 0.5, metalness: 0.4 }),
      gun: new THREE.MeshStandardMaterial({ color: 0x3a403c, roughness: 0.5, metalness: 0.5 }),
      flash: new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    };
    /** Awan asap aktif: {x,z,r,t} dipakai logika (smokeBlocks); `t` = sisa detik. */
    this.smokes = [];
    this._smokePool = Array.from({ length: SMOKE_POOL }, () => this._makeSmoke());
    this._cratePool = Array.from({ length: CRATE_POOL }, () => this._makeCrate());
    this._turretPool = Array.from({ length: TURRET_POOL }, () => this._makeTurret());
  }

  // ---------- asap ----------
  _makeSmoke() {
    const g = new THREE.Group();
    g.visible = false;
    const puffs = Array.from({ length: PUFFS }, (_, i) => {
      const m = new THREE.Mesh(this.geos.sphere, new THREE.MeshBasicMaterial({ color: 0xc9ccc8, transparent: true, opacity: 0, depthWrite: false }));
      const a = (i / PUFFS) * Math.PI * 2 + i * 0.7;
      const k = 0.25 + ((i * 37) % 10) / 14;
      m.userData = { ox: Math.cos(a) * k, oz: Math.sin(a) * k, oy: ((i * 53) % 10) / 10, s: 0.55 + ((i * 29) % 10) / 22 };
      g.add(m);
      return m;
    });
    this.scene.add(g);
    return { g, puffs, used: false, st: null };
  }

  addSmoke(x, y, z, r, dur) {
    const slot = this._smokePool.find((s) => !s.used) ?? this._smokePool[0];
    if (slot.st) this.smokes = this.smokes.filter((s) => s !== slot.st);
    const st = { x, z, y, rMax: r, r: 0.5, t: dur, dur, age: 0 };
    slot.used = true;
    slot.st = st;
    slot.g.position.set(x, y, z);
    slot.g.visible = true;
    this.smokes.push(st);
    return st;
  }

  // ---------- peti supply drop ----------
  _makeCrate() {
    const g = new THREE.Group();
    g.visible = false;
    const box = new THREE.Mesh(this.geos.box, this.mats.crate);
    box.scale.set(0.95, 0.7, 0.95);
    box.position.y = 0.35;
    const stripe = new THREE.Mesh(this.geos.box, this.mats.crateStripe);
    stripe.scale.set(0.98, 0.14, 0.98);
    stripe.position.y = 0.4;
    const chute = new THREE.Mesh(this.geos.dome, this.mats.chute);
    chute.scale.set(2.6, 1.6, 2.6);
    chute.position.y = 3.2;
    const flare = new THREE.Mesh(this.geos.cyl, this.mats.flare);
    flare.scale.set(0.35, 34, 0.35);
    flare.position.y = 17;
    g.add(box, stripe, chute, flare);
    this.scene.add(g);
    return { g, chute, flare };
  }

  /** Sinkronkan peti dari logika (`SupportSystem.crates`). */
  syncCrates(list, time = 0) {
    this._cratePool.forEach((m, i) => {
      const c = list[i];
      m.g.visible = !!c;
      if (!c) return;
      m.g.position.set(c.x, c.y, c.z);
      m.chute.visible = !c.landed;
      m.flare.visible = c.landed || c.y < 30;
      m.flare.material.opacity = 0.25 + 0.15 * Math.sin(time * 6 + i);
      m.g.rotation.y = c.landed ? 0 : Math.sin(time * 1.4 + i) * 0.25;
    });
  }

  // ---------- menara MG ----------
  _makeTurret() {
    const g = new THREE.Group();
    g.visible = false;
    const base = new THREE.Mesh(this.geos.box, this.mats.dark);
    base.scale.set(0.9, 0.5, 0.9);
    base.position.y = 0.25;
    const post = new THREE.Mesh(this.geos.cyl, this.mats.dark);
    post.scale.set(0.12, 0.8, 0.12);
    post.position.y = 0.9;
    const head = new THREE.Group();
    head.position.y = 1.25;
    const body = new THREE.Mesh(this.geos.box, this.mats.gun);
    body.scale.set(0.38, 0.32, 0.7);
    const barrel = new THREE.Mesh(this.geos.cyl, this.mats.gun);
    barrel.scale.set(0.05, 1.1, 0.05);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.75;
    const flash = new THREE.Mesh(this.geos.sphere, this.mats.flash);
    flash.scale.setScalar(0.22);
    flash.position.z = -1.35;
    flash.visible = false;
    head.add(body, barrel, flash);
    g.add(base, post, head);
    this.scene.add(g);
    return { g, head, flash };
  }

  /** Sinkronkan menara dari logika (`SupportSystem.turrets`). `t.flashT` ditulis oleh fireFlash(). */
  syncTurrets(list) {
    this._turretPool.forEach((m, i) => {
      const t = list[i];
      m.g.visible = !!t;
      if (!t) return;
      m.g.position.set(t.x, t.y, t.z);
      m.head.rotation.y = t.yaw;
      m.flash.visible = (t.flashT ?? 0) > 0;
    });
  }

  fireFlash(t) {
    t.flashT = 0.06;
  }

  muzzle(t) {
    const s = Math.sin(t.yaw);
    const c = Math.cos(t.yaw);
    return new THREE.Vector3(t.x - s * 1.4, t.y + 1.25, t.z - c * 1.4);
  }

  update(dt, turrets = []) {
    for (const t of turrets) if (t.flashT > 0) t.flashT -= dt;
    for (const slot of this._smokePool) {
      const st = slot.st;
      if (!slot.used || !st) continue;
      st.age += dt;
      st.t -= dt;
      if (st.t <= 0) {
        slot.used = false;
        slot.st = null;
        slot.g.visible = false;
        this.smokes = this.smokes.filter((s) => s !== st);
        continue;
      }
      const grow = Math.min(1, st.age / 1.8);
      st.r = Math.max(0.5, st.rMax * (1 - (1 - grow) * (1 - grow)));
      const fade = Math.min(1, st.t / 3.5);
      for (const p of slot.puffs) {
        const d = p.userData;
        p.position.set(d.ox * st.r * 0.8, 0.8 + d.oy * 3.2 * grow + st.age * 0.05, d.oz * st.r * 0.8);
        p.scale.setScalar(st.r * d.s * 0.6);
        p.material.opacity = 0.62 * fade * Math.min(1, st.age / 0.6);
      }
    }
  }

  clear() {
    this.smokes = [];
    for (const s of this._smokePool) {
      s.used = false;
      s.st = null;
      s.g.visible = false;
    }
    for (const m of this._cratePool) m.g.visible = false;
    for (const m of this._turretPool) m.g.visible = false;
  }

  dispose() {
    for (const s of this._smokePool) {
      this.scene.remove(s.g);
      for (const p of s.puffs) p.material.dispose();
    }
    for (const m of [...this._cratePool, ...this._turretPool]) this.scene.remove(m.g);
    for (const g of Object.values(this.geos)) g.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}
