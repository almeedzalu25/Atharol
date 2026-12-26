import { h } from './dom.js';

export const RADAR_RANGE = 90; // meter dari pusat ke tepi
export const FIRE_REVEAL = 2.5; // dtk musuh tetap terlihat setelah menembak

/** Dunia → koordinat radar (pusat 0,0; atas = depan pemain; kanan = kanan pemain). Mengembalikan {x, y, d} dalam piksel normalisasi -1..1. */
export function radarProject(px, pz, yaw, wx, wz, range = RADAR_RANGE) {
  const dx = wx - px;
  const dz = wz - pz;
  const f = dx * -Math.sin(yaw) + dz * -Math.cos(yaw);
  const r = dx * Math.cos(yaw) + dz * -Math.sin(yaw);
  return { x: r / range, y: -f / range, d: Math.hypot(dx, dz) / range };
}

/** Musuh yang boleh tampil: semua saat UAV, selain itu hanya yang baru menembak. */
export function radarVisible(enemy, uav) {
  return uav || (enemy.sinceFire ?? 99) < FIRE_REVEAL || (enemy.markedT ?? 0) > 0;
}

/** Minimap melingkar: sekutu biru, musuh merah (UAV/menembak), titik wilayah per pemilik. */
export class Radar {
  constructor(root) {
    this.canvas = h('canvas', { width: 336, height: 336 });
    this.uavEl = h('div', { class: 'radar-uav', hidden: true, text: 'UAV' });
    this.el = h('div', { class: 'radar', hidden: true }, this.canvas, this.uavEl);
    root.append(this.el);
    this.ctx = this.canvas.getContext('2d');
    this._t = 0;
    this._clock = 0;
  }

  setVisible(v) {
    this.el.hidden = !v;
  }

  /** data: {px,pz,yaw, enemies:[{pos:{x,z},sinceFire}], allies:[{pos}], points:[{center,owner}], uav, uavLeft} */
  draw(dt, data) {
    this._clock += dt;
    const g = this.ctx;
    const S = this.canvas.width;
    const C = S / 2;
    const R = C - 4;
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath();
    g.arc(C, C, R, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = 'rgba(8, 20, 12, 0.72)';
    g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(120, 255, 170, 0.18)';
    g.lineWidth = 1;
    for (const k of [0.33, 0.66]) {
      g.beginPath();
      g.arc(C, C, R * k, 0, Math.PI * 2);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(C, C - R);
    g.lineTo(C, C + R);
    g.moveTo(C - R, C);
    g.lineTo(C + R, C);
    g.stroke();
    if (data.uav) {
      const a = (this._clock * 2.2) % (Math.PI * 2);
      const grad = g.createConicGradient ? g.createConicGradient(a - 0.9, C, C) : null;
      if (grad) {
        grad.addColorStop(0, 'rgba(120,255,170,0)');
        grad.addColorStop(0.14, 'rgba(120,255,170,0.28)');
        grad.addColorStop(0.15, 'rgba(120,255,170,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, S, S);
      }
    }
    const put = (wx, wz, fn) => {
      const q = radarProject(data.px, data.pz, data.yaw, wx, wz);
      if (q.d > 1.0) return fn(q, true);
      return fn(q, false);
    };
    // titik wilayah (tepi bila di luar jangkauan)
    for (const pt of data.points ?? []) {
      put(pt.center[0], pt.center[1], (q, out) => {
        const len = Math.hypot(q.x, q.y) || 1;
        const k = out ? 0.92 / len : 1;
        const x = C + q.x * k * R;
        const y = C + q.y * k * R;
        g.fillStyle = pt.owner === 'player' ? '#5fb0ff' : pt.owner === 'enemy' ? '#ff5a4a' : '#d8d8d8';
        const s = out ? 6 : 9;
        g.fillRect(x - s / 2, y - s / 2, s, s);
      });
    }
    // sekutu
    g.fillStyle = '#5fb0ff';
    for (const a of data.allies ?? []) {
      put(a.pos.x, a.pos.z, (q, out) => {
        if (out) return;
        g.beginPath();
        g.arc(C + q.x * R, C + q.y * R, 4, 0, Math.PI * 2);
        g.fill();
      });
    }
    // musuh
    for (const e of data.enemies ?? []) {
      if (!radarVisible(e, data.uav)) continue;
      put(e.pos.x, e.pos.z, (q, out) => {
        if (out) return;
        const fresh = e.sinceFire < FIRE_REVEAL;
        g.fillStyle = fresh ? '#ff3b2f' : 'rgba(255, 90, 70, 0.85)';
        g.beginPath();
        g.arc(C + q.x * R, C + q.y * R, fresh ? 5.5 : 4, 0, Math.PI * 2);
        g.fill();
        if (fresh) {
          g.strokeStyle = `rgba(255,60,40,${0.8 - e.sinceFire / FIRE_REVEAL * 0.6})`;
          g.beginPath();
          g.arc(C + q.x * R, C + q.y * R, 8 + e.sinceFire * 6, 0, Math.PI * 2);
          g.stroke();
        }
      });
    }
    g.restore();
    // pemain (segitiga di pusat, menghadap atas)
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(C, C - 9);
    g.lineTo(C + 6.5, C + 7);
    g.lineTo(C - 6.5, C + 7);
    g.closePath();
    g.fill();
    // huruf utara berputar
    const n = radarProject(data.px, data.pz, data.yaw, data.px, data.pz - 1000, 1000);
    const nl = Math.hypot(n.x, n.y) || 1;
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.font = 'bold 20px Consolas, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', C + (n.x / nl) * (R - 12), C + (n.y / nl) * (R - 12));
    this.uavEl.hidden = !data.uav;
    if (data.uav) this.uavEl.textContent = `UAV ${Math.ceil(data.uavLeft ?? 0)}`;
  }
}
