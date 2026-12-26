import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';

const V = CONFIG.VEHICLE;

export function createVehicleAssets() {
  return {
    chassis: new THREE.BoxGeometry(2.0, 0.6, 4.2),
    cabin: new THREE.BoxGeometry(1.8, 0.75, 1.9),
    glass: new THREE.BoxGeometry(1.7, 0.45, 0.05),
    wheel: new THREE.CylinderGeometry(0.4, 0.4, 0.32, 10),
    bodyMat: new THREE.MeshStandardMaterial({ color: 0x5d6b45, roughness: 0.8 }),
    cabinMat: new THREE.MeshStandardMaterial({ color: 0x4d5a39, roughness: 0.8 }),
    glassMat: new THREE.MeshStandardMaterial({ color: 0x1b2a38, roughness: 0.2, metalness: 0.4 }),
    wheelMat: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 1 }),
    dispose() {
      for (const v of Object.values(this)) if (v?.dispose && v !== this.dispose) v.dispose();
    },
  };
}

/** Jip arcade: gas/rem/belok sederhana, bertabrakan dengan collider dunia, dan menabrak musuh. */
export class Vehicle {
  constructor(id, assets, collision, spawn) {
    this.id = id;
    this.collision = collision;
    this.spawn = { ...spawn };
    this.pos = new THREE.Vector3(spawn.x, 0, spawn.z);
    this.yaw = spawn.yaw ?? 0;
    this.speed = 0;
    this.occupied = false;
    this.group = new THREE.Group();
    const add = (geo, mat, x, y, z, rx = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    add(assets.chassis, assets.bodyMat, 0, 0.75, 0);
    add(assets.cabin, assets.cabinMat, 0, 1.38, 0.35);
    add(assets.glass, assets.glassMat, 0, 1.45, -0.62);
    this.wheels = [
      add(assets.wheel, assets.wheelMat, -1.0, 0.4, -1.4, 0, Math.PI / 2),
      add(assets.wheel, assets.wheelMat, 1.0, 0.4, -1.4, 0, Math.PI / 2),
      add(assets.wheel, assets.wheelMat, -1.0, 0.4, 1.4, 0, Math.PI / 2),
      add(assets.wheel, assets.wheelMat, 1.0, 0.4, 1.4, 0, Math.PI / 2),
    ];
    this.box = collision.addBox(0, 0, 0, 1, 1.5, 1);
    this._syncBox();
    this._syncMesh();
  }

  get forward() {
    return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
  }

  _syncBox() {
    const alongX = Math.abs(Math.sin(this.yaw)) > 0.7;
    const hx = alongX ? 2.1 : 1.0;
    const hz = alongX ? 1.0 : 2.1;
    Object.assign(this.box, { minX: this.pos.x - hx, maxX: this.pos.x + hx, minZ: this.pos.z - hz, maxZ: this.pos.z + hz, minY: 0, maxY: 1.5, enabled: !this.occupied });
  }

  _syncMesh() {
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
  }

  setOccupied(v) {
    this.occupied = v;
    if (!v) this.speed = 0;
    this._syncBox();
  }

  /** @returns {{crash:number}} kecepatan benturan (m/s) bila menabrak dinding pada langkah ini */
  drive(dt, throttle, steer, handbrake) {
    if (throttle > 0) this.speed += V.accel * (1 - Math.max(0, this.speed) / V.maxSpeed) * dt;
    else if (throttle < 0) {
      if (this.speed > 0.5) this.speed -= V.brake * dt;
      else this.speed = Math.max(-V.reverseSpeed, this.speed - 9 * dt);
    } else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 5 * dt);
    if (handbrake) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 30 * dt);
    this.speed = Math.max(-V.reverseSpeed, Math.min(V.maxSpeed, this.speed));

    const turnAuth = Math.min(1, Math.abs(this.speed) / 5) * (1 - (Math.abs(this.speed) / V.maxSpeed) * 0.45);
    this.yaw -= steer * turnAuth * 1.7 * Math.sign(this.speed || 1) * dt;

    const f = this.forward;
    const prevY = this.pos.y;
    this.pos.x += f.x * this.speed * dt;
    this.pos.z += f.z * this.speed * dt;
    const B = CONFIG.WORLD.halfBound;
    this.pos.x = Math.max(-B, Math.min(B, this.pos.x));
    this.pos.z = Math.max(-B, Math.min(B, this.pos.z));
    const { support, pushed } = this.collision.resolve(this.pos, V.radius, 1.5, 0.3, prevY);
    this.pos.y = support;
    let crash = 0;
    if (pushed) {
      crash = Math.abs(this.speed);
      this.speed *= 0.35;
    }
    for (const w of this.wheels) w.rotation.x += (this.speed * dt) / 0.4;
    this._syncMesh();
    return { crash };
  }

  /** Posisi aman untuk pemain turun (sisi kiri kendaraan). */
  exitPosition() {
    const f = this.forward;
    return { x: this.pos.x + f.z * 2.6, z: this.pos.z - f.x * 2.6 };
  }

  park() {
    this._syncBox();
    this._syncMesh();
  }

  serialize() {
    return { id: this.id, x: this.pos.x, z: this.pos.z, yaw: this.yaw };
  }

  restore(d) {
    if (![d?.x, d?.z, d?.yaw].every(Number.isFinite)) return;
    this.pos.set(d.x, 0, d.z);
    this.yaw = d.yaw;
    this.speed = 0;
    this.occupied = false;
    this.park();
  }

  reset() {
    this.pos.set(this.spawn.x, 0, this.spawn.z);
    this.yaw = this.spawn.yaw ?? 0;
    this.speed = 0;
    this.occupied = false;
    this.park();
  }
}
