import { CONFIG } from '../core/Config.js';

const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'];
const PITCH_LIMIT = Math.PI / 2 - 0.01;

/** Input FPS (Pointer Lock, WASD, Shift, Space) + fisika gerak dengan langkah waktu tetap. */
export class PlayerController {
  constructor(player, collision, canvas) {
    this.player = player;
    this.collision = collision;
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // tombol yang baru ditekan (sekali pakai)
    this.mouse = { left: false, right: false };
    this.sensitivity = 1;
    this.invertY = false;
    this.locked = false;
    this.onLockChange = null;
    this.onLockError = null;
    this._bind();
  }

  _bind() {
    this._kd = (e) => {
      if (!this.locked) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return; // jangan menelan ketikan di form
      if (MOVE_KEYS.includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.pressed.add(e.code);
    };
    this._md = (e) => {
      if (!this.locked) return;
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) this.mouse.right = true;
    };
    this._mu = (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    };
    this._cm = (e) => this.locked && e.preventDefault();
    this._ku = (e) => this.keys.delete(e.code);
    this._mm = (e) => {
      if (!this.locked) return;
      const mx = Math.max(-200, Math.min(200, e.movementX));
      const my = Math.max(-200, Math.min(200, e.movementY));
      const k = CONFIG.PLAYER.mouseRadPerPx * this.sensitivity;
      const p = this.player;
      p.yaw -= mx * k;
      p.pitch -= my * k * (this.invertY ? -1 : 1);
      p.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, p.pitch));
    };
    this._plc = () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        this.keys.clear();
        this.pressed.clear();
        this.mouse.left = this.mouse.right = false;
      }
      this.onLockChange?.(this.locked);
    };
    this._ple = () => this.onLockError?.();
    this._blur = () => this.keys.clear();
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    window.addEventListener('blur', this._blur);
    document.addEventListener('mousemove', this._mm);
    document.addEventListener('mousedown', this._md);
    document.addEventListener('mouseup', this._mu);
    document.addEventListener('contextmenu', this._cm);
    document.addEventListener('pointerlockchange', this._plc);
    document.addEventListener('pointerlockerror', this._ple);
  }

  lock() {
    try {
      const r = this.canvas.requestPointerLock();
      if (r && typeof r.catch === 'function') r.catch(() => this.onLockError?.());
    } catch (_) {
      this.onLockError?.();
    }
  }

  unlock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  dispose() {
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    window.removeEventListener('blur', this._blur);
    document.removeEventListener('mousemove', this._mm);
    document.removeEventListener('mousedown', this._md);
    document.removeEventListener('mouseup', this._mu);
    document.removeEventListener('contextmenu', this._cm);
    document.removeEventListener('pointerlockchange', this._plc);
    document.removeEventListener('pointerlockerror', this._ple);
  }

  /** True sekali bila tombol baru ditekan sejak panggilan terakhir. */
  consume(code) {
    return this.pressed.delete(code);
  }

  /** Satu langkah fisika tetap (dt detik). */
  update(dt, input = null) {
    const C = CONFIG.PLAYER;
    const p = this.player;
    const has = input ? (k) => input.has(k) : (k) => this.keys.has(k);
    p.prevPosition.copy(p.position);
    p.slideCd = Math.max(0, p.slideCd - dt);
    p.mantleCd = Math.max(0, p.mantleCd - dt);
    const slideKey = has('KeyC') || has('ControlLeft');
    const slidePressed = slideKey && !this._slideHeld;
    this._slideHeld = slideKey;
    this._leanStep(dt, has);

    if (p.mantle) {
      this._mantleStep(dt);
      return;
    }

    let f = (has('KeyW') ? 1 : 0) - (has('KeyS') ? 1 : 0);
    let r = (has('KeyD') ? 1 : 0) - (has('KeyA') ? 1 : 0);
    const moving = f !== 0 || r !== 0;
    const len = Math.hypot(f, r);
    if (len > 0) {
      f /= len;
      r /= len;
    }
    const sin = Math.sin(p.yaw);
    const cos = Math.cos(p.yaw);
    const wishX = -sin * f + cos * r;
    const wishZ = -cos * f - sin * r;

    // Sprint + stamina
    if (p.exhausted && p.stamina >= C.staminaResume) p.exhausted = false;
    const wantSprint = (has('ShiftLeft') || has('ShiftRight')) && f > 0 && moving;
    p.sprinting = wantSprint && !p.exhausted && p.stamina > 0;
    if (p.sprinting) {
      p.stamina = Math.max(0, p.stamina - C.staminaDrain * (p.drainMul ?? 1) * dt);
      if (p.stamina <= 0) {
        p.exhausted = true;
        p.sprinting = false;
      }
    } else {
      p.stamina = Math.min(C.maxStamina, p.stamina + C.staminaRegen * (p.staminaRegenMul ?? 1) * dt);
    }

    // Slide: tekan C saat berlari di tanah; meluncur lurus lalu melambat. Lompat membatalkan slide.
    if (slidePressed && !p.sliding && p.onGround && p.sprinting && p.slideCd <= 0 && p.stamina > C.slideCost) {
      p.sliding = true;
      p.slideT = C.slideDur;
      p.slideCd = C.slideCooldown;
      p.stamina -= C.slideCost;
      const sp = Math.hypot(p.velocity.x, p.velocity.z) || 1;
      this._slideDir = { x: p.velocity.x / sp, z: p.velocity.z / sp };
    }
    if (p.sliding) {
      p.slideT -= dt;
      const u = Math.max(0, p.slideT / C.slideDur);
      const sp = C.walkSpeed * 0.45 + (C.slideBoost - C.walkSpeed * 0.45) * u * u;
      p.velocity.x = this._slideDir.x * sp;
      p.velocity.z = this._slideDir.z * sp;
      p.sprinting = false;
      if (p.slideT <= 0 || !p.onGround || has('Space')) p.sliding = false;
    } else {
      const speed = (p.sprinting ? C.sprintSpeed : C.walkSpeed) * (p.speedMul ?? 1);
      const k = Math.min(1, (p.onGround ? C.groundAccel : C.airAccel) * dt);
      p.velocity.x += (wishX * speed - p.velocity.x) * k;
      p.velocity.z += (wishZ * speed - p.velocity.z) * k;
    }
    const dropTarget = p.sliding ? 0.75 : 0;
    p.eyeDrop += (dropTarget - p.eyeDrop) * Math.min(1, dt * 14);

    // Mantle: tekan Spasi menghadap tebing/dinding rendah-menengah.
    if (has('Space') && p.mantleCd <= 0 && !p.sliding && (f > 0 || !p.onGround)) {
      const m = this.findLedge(p.position, p.yaw);
      if (m) {
        p.mantle = { t: 0, dur: C.mantleDur, from: { x: p.position.x, y: p.position.y, z: p.position.z }, to: m };
        p.velocity.set(0, 0, 0);
        p.sliding = false;
        return;
      }
    }

    if (has('Space') && p.onGround) {
      p.velocity.y = C.jumpSpeed;
      p.onGround = false;
    }
    p.velocity.y = Math.max(-C.maxFall, p.velocity.y - C.gravity * dt);

    p.position.x += p.velocity.x * dt;
    p.position.z += p.velocity.z * dt;
    p.position.y += p.velocity.y * dt;

    const B = CONFIG.WORLD.halfBound;
    p.position.x = Math.max(-B, Math.min(B, p.position.x));
    p.position.z = Math.max(-B, Math.min(B, p.position.z));

    const { support, pushed } = this.collision.resolve(p.position, C.radius, C.height, C.stepHeight, p.prevPosition.y);
    if (p.velocity.y <= 0 && p.position.y <= support + 1e-4) {
      p.position.y = support;
      p.velocity.y = 0;
      p.onGround = true;
    } else {
      p.onGround = false;
    }
    if (pushed && dt > 0) {
      // Hilangkan komponen kecepatan yang menabrak dinding (geser sepanjang dinding).
      p.velocity.x = (p.position.x - p.prevPosition.x) / dt;
      p.velocity.z = (p.position.z - p.prevPosition.z) / dt;
    }
  }

  /** Cari tepi yang bisa dipanjat di depan pemain. Mengembalikan {x,y,z} tujuan atau null. */
  findLedge(pos, yaw) {
    const C = CONFIG.PLAYER;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const reach = C.radius + 0.45;
    const px = pos.x + fx * reach;
    const pz = pos.z + fz * reach;
    const lx = pos.x + fx * (C.radius + 0.75);
    const lz = pos.z + fz * (C.radius + 0.75);
    const boxes = this.collision.boxes;
    for (const b of boxes) {
      if (b.enabled === false) continue;
      if (px < b.minX - 0.05 || px > b.maxX + 0.05 || pz < b.minZ - 0.05 || pz > b.maxZ + 0.05) continue;
      const rise = b.maxY - pos.y;
      if (rise < C.stepHeight + 0.1 || rise > C.mantleMaxRise || b.minY > pos.y + 0.5) continue;
      // tempat mendarat di atas: harus masih di atas permukaan kotak ini atau kotak lain setinggi sama
      const top = b.maxY;
      const supported = boxes.some((q) => q.enabled !== false && lx > q.minX && lx < q.maxX && lz > q.minZ && lz < q.maxZ && Math.abs(q.maxY - top) < 0.06);
      if (!supported) continue;
      // ruang kepala di atas
      const r = C.radius * 0.9;
      const blocked = boxes.some((q) => q.enabled !== false && q.maxY > top + 0.05 && q.minY < top + C.height && lx > q.minX - r && lx < q.maxX + r && lz > q.minZ - r && lz < q.maxZ + r);
      if (blocked) continue;
      return { x: lx, y: top, z: lz };
    }
    return null;
  }

  _mantleStep(dt) {
    const p = this.player;
    const m = p.mantle;
    m.t += dt;
    const u = Math.min(1, m.t / m.dur);
    const ey = 1 - (1 - Math.min(1, u * 1.5)) ** 2; // naik lebih dulu
    const ex = u * u * (3 - 2 * u);
    p.position.set(m.from.x + (m.to.x - m.from.x) * ex, m.from.y + (m.to.y - m.from.y) * ey, m.from.z + (m.to.z - m.from.z) * ex);
    p.velocity.set(0, 0, 0);
    if (u >= 1) {
      p.mantle = null;
      p.mantleCd = 0.35;
      p.onGround = true;
    }
  }

  /** Lean (Q kiri / F kanan): hanya saat berdiri tenang di tanah. */
  _leanStep(dt, has) {
    const p = this.player;
    const want = (has('KeyF') ? 1 : 0) - (has('KeyQ') ? 1 : 0);
    const ok = p.onGround && !p.sprinting && !p.sliding && !p.mantle;
    const target = ok ? want * CONFIG.PLAYER.leanMax : 0;
    p.lean += (target - p.lean) * Math.min(1, dt * 12);
    if (Math.abs(p.lean) < 0.001) p.lean = 0;
  }

  /** Terapkan state pemain (dengan interpolasi alpha antar langkah fisika) ke kamera. */
  applyToCamera(camera, alpha = 1) {
    const p = this.player;
    const off = p.lean * 0.38; // geser ke kanan lokal
    camera.position.set(
      p.prevPosition.x + (p.position.x - p.prevPosition.x) * alpha + Math.cos(p.yaw) * off,
      p.prevPosition.y + (p.position.y - p.prevPosition.y) * alpha + CONFIG.PLAYER.eyeHeight - p.eyeDrop - Math.abs(p.lean) * 0.06,
      p.prevPosition.z + (p.position.z - p.prevPosition.z) * alpha - Math.sin(p.yaw) * off,
    );
    camera.rotation.set(p.pitch, p.yaw, -p.lean * 0.17, 'YXZ');
  }
}
