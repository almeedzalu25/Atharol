import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';

/** Data/state pemain (tanpa input dan tanpa rendering). */
export class Player {
  constructor() {
    this.position = new THREE.Vector3();
    this.prevPosition = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.sprinting = false;
    this.exhausted = false;
    this.health = CONFIG.PLAYER.maxHealth;
    this.stamina = CONFIG.PLAYER.maxStamina;
    this.vehicle = null;
    // pengubah dari perk / field upgrade (diatur Game)
    this.drainMul = 1;
    this.staminaRegenMul = 1;
    this.speedMul = 1;
    this._resetMove();
  }

  _resetMove() {
    this.sliding = false;
    this.slideT = 0;
    this.slideCd = 0;
    this.mantle = null; // {t, dur, from, to}
    this.mantleCd = 0;
    this.lean = 0; // -1 kiri .. 1 kanan (halus)
    this.eyeDrop = 0; // meter kamera turun saat slide
  }

  get horizontalSpeed() {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  reset(spawn = { x: 0, y: 0, z: 0, yaw: 0 }) {
    this.position.set(spawn.x, spawn.y ?? 0, spawn.z);
    this.prevPosition.copy(this.position);
    this.velocity.set(0, 0, 0);
    this.yaw = spawn.yaw ?? 0;
    this.pitch = 0;
    this.onGround = false;
    this.sprinting = false;
    this.exhausted = false;
    this.vehicle = null;
    this.health = CONFIG.PLAYER.maxHealth;
    this.stamina = CONFIG.PLAYER.maxStamina;
    this._resetMove();
  }

  serialize() {
    const { x, y, z } = this.position;
    return { position: { x, y, z }, yaw: this.yaw, pitch: this.pitch, health: this.health, stamina: this.stamina };
  }

  restore(data) {
    if (!data?.position) return false;
    const { x, y, z } = data.position;
    if (![x, y, z].every(Number.isFinite)) return false;
    this.position.set(x, y, z);
    this.prevPosition.copy(this.position);
    this.velocity.set(0, 0, 0);
    this._resetMove();
    this.yaw = Number.isFinite(data.yaw) ? data.yaw : 0;
    this.pitch = Number.isFinite(data.pitch) ? data.pitch : 0;
    this.health = Number.isFinite(data.health) ? data.health : CONFIG.PLAYER.maxHealth;
    this.stamina = Number.isFinite(data.stamina) ? data.stamina : CONFIG.PLAYER.maxStamina;
    return true;
  }
}
