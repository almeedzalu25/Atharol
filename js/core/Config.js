// Konfigurasi terpusat. Ubah angka di sini, bukan di dalam modul lain.
export const CONFIG = {
  DB: { NAME: 'ATHAROL_DB', VERSION: 1 },

  // Kanon planet Atharol (lihat berkas baseline).
  PLANET: { name: 'Atharol', diameterKm: 42000, circumferenceKm: 132000, gravityG: 1, landRatio: 0.41, oceanRatio: 0.59, surfaceAreaKm2: 5.54e9, landAreaKm2: 2.27e9 },

  PLAYER: {
    height: 1.75,
    eyeHeight: 1.62,
    radius: 0.4,
    walkSpeed: 5,
    sprintSpeed: 9,
    jumpSpeed: 7,
    gravity: 20,
    maxFall: 25,
    stepHeight: 0.4,
    slideDur: 0.85, // dtk
    slideBoost: 11, // m/dtk awal slide
    slideCooldown: 0.9,
    slideCost: 8, // stamina
    mantleMaxRise: 2.0, // tinggi tebing tertinggi yang bisa dipanjat (m)
    mantleDur: 0.42,
    leanMax: 1,
    groundAccel: 14,
    airAccel: 3,
    maxHealth: 100,
    maxStamina: 100,
    staminaDrain: 22,
    staminaRegen: 16,
    staminaResume: 20,
    mouseRadPerPx: 0.0022,
  },

  ENEMY: { radius: 0.35, height: 1.8, maxActive: 40, baseHealth: 60, sightRange: 90, engageRange: 55 },
  VEHICLE: { maxSpeed: 24, reverseSpeed: 8, accel: 16, brake: 28, radius: 1.5 },

  WORLD: { groundSize: 900, halfBound: 340 },

  RENDER: { maxPixelRatio: 1.5, near: 0.1, far: 600, fixedStep: 1 / 60 },

  DEFAULT_SETTINGS: {
    mouseSensitivity: 1,
    fov: 75,
    shadows: true,
    renderScale: 1,
    showFps: true,
    invertY: false,
    volume: 0.6,
  },
};
