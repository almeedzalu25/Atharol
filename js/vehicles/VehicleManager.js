import { Vehicle, createVehicleAssets } from './Vehicle.js';

export const VEHICLE_SPAWNS = [
  { id: 'veh_jeep_001', x: 12, z: 22, yaw: 0 },
  { id: 'veh_jeep_002', x: -20, z: -12, yaw: Math.PI / 2 },
  { id: 'veh_jeep_003', x: 120, z: 12, yaw: Math.PI / 2 },
  { id: 'veh_jeep_004', x: -12, z: 120, yaw: 0 },
  { id: 'veh_jeep_005', x: 12, z: -120, yaw: 0 },
  { id: 'veh_jeep_006', x: -120, z: 12, yaw: Math.PI / 2 },
];

export class VehicleManager {
  constructor(scene, collision, spawns = VEHICLE_SPAWNS) {
    this.scene = scene;
    this.assets = createVehicleAssets();
    this.list = spawns.map((s) => {
      const v = new Vehicle(s.id, this.assets, collision, s);
      scene.add(v.group);
      return v;
    });
  }

  nearest(x, z, maxDist = 3.8) {
    let best = null;
    let bd = maxDist;
    for (const v of this.list) {
      if (v.occupied) continue;
      const d = Math.hypot(v.pos.x - x, v.pos.z - z);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  byId(id) {
    return this.list.find((v) => v.id === id) ?? null;
  }

  /** Tabrak musuh: jumlah musuh yang tewas. */
  runOver(vehicle, enemies) {
    if (Math.abs(vehicle.speed) < 6) return 0;
    let n = 0;
    for (const e of enemies) {
      if (Math.hypot(e.pos.x - vehicle.pos.x, e.pos.z - vehicle.pos.z) < 2.0 && e.takeDamage(250, false)) n++;
    }
    if (n) vehicle.speed *= 0.85;
    return n;
  }

  reset() {
    this.list.forEach((v) => v.reset());
  }
  serialize() {
    return this.list.map((v) => v.serialize());
  }
  restore(arr) {
    for (const d of Array.isArray(arr) ? arr : []) this.byId(d?.id)?.restore(d);
  }

  dispose() {
    for (const v of this.list) this.scene.remove(v.group);
    this.assets.dispose();
  }
}
