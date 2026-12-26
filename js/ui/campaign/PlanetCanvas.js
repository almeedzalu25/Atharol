// Peta planet 2D berbasis ImageData: 5.540 sel digambar sekali ke kanvas offscreen, lalu di-zoom/geser.
import { BAL } from '../../campaign/sim/BalanceConfig.js';
import { frontInfo, worldOf } from '../../campaign/sim/State.js';

const CELL = 8; // piksel per sel pada kanvas dasar
export const MAP_W = BAL.world.equatorCells * CELL;
export const MAP_H = BAL.world.rows * CELL;

export const LAYERS = { kepemilikan: 'Kepemilikan', athol: 'Athol', kekuatan: 'Kekuatan', jangkauan: 'Jangkauan' };

/** Kotak piksel (x0,x1) sel pada kanvas dasar; tiap baris dipusatkan (proyeksi sinusoidal). */
export function cellRect(grid, c) {
  const i = grid.row[c];
  const left = (MAP_W - grid.width[i] * CELL) / 2 + grid.col[c] * CELL;
  return [Math.round(left), i * CELL, CELL, CELL];
}

export function cellAt(grid, x, y) {
  const i = Math.floor(y / CELL);
  if (i < 0 || i >= grid.rows) return -1;
  const j = Math.floor((x - (MAP_W - grid.width[i] * CELL) / 2) / CELL);
  return j < 0 || j >= grid.width[i] ? -1 : grid.offset[i] + j;
}

function colorFor(st, world, layer, id, reach) {
  const s = world.sectors[id];
  const mine = st.owner[id];
  if (layer === 'athol') return s.athol ? [[0, 0, 0], [130, 100, 180], [170, 120, 235], [215, 160, 255]][s.athol] : mine ? [40, 110, 125] : [85, 50, 70];
  if (layer === 'kekuatan') {
    if (mine) return [45, 140, 160];
    const t = Math.min(1, (s.garrison * st.strengthMul[id]) / 420_000);
    return [70 + 185 * t, 70 - 30 * t, 90 - 40 * t];
  }
  if (layer === 'jangkauan') {
    if (mine) return [45, 170, 190];
    return reach[id] === 1 ? [240, 190, 70] : reach[id] === 2 ? [160, 125, 60] : [80, 55, 75];
  }
  if (mine) return s.pocket >= 0 ? [50, 185, 205] : [110, 220, 180];
  return [150, 58, 96];
}

export class PlanetCanvas {
  constructor({ getState, onSelect }) {
    this.getState = getState;
    this.onSelect = onSelect;
    this.el = document.createElement('canvas');
    this.el.className = 'planet-canvas';
    this.el.setAttribute('aria-label', 'Peta planet Atharol');
    this.base = document.createElement('canvas');
    this.base.width = MAP_W;
    this.base.height = MAP_H;
    this.layer = 'kepemilikan';
    this.selected = -1;
    this.zoom = 1;
    this.cx = MAP_W / 2;
    this.cy = MAP_H / 2;
    this._bind();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.draw()).observe(this.el);
  }

  _bind() {
    let drag = null;
    this.el.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, cx: this.cx, cy: this.cy, moved: false };
      this.el.setPointerCapture?.(e.pointerId);
    });
    this.el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (!drag.moved) return;
      const k = this._scale();
      this.cx = drag.cx - dx / k;
      this.cy = drag.cy - dy / k;
      this.draw();
    });
    this.el.addEventListener('pointerup', (e) => {
      const d = drag;
      drag = null;
      if (!d || d.moved) return;
      const r = this.el.getBoundingClientRect();
      const [x, y] = this.toMap(e.clientX - r.left, e.clientY - r.top);
      const st = this.getState();
      const world = worldOf(st);
      const c = cellAt(world.grid, x, y);
      const id = c < 0 ? -1 : world.cellToSector[c];
      if (id >= 0) this.onSelect(id);
    });
    this.el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = this.el.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      const [mx, my] = this.toMap(px, py);
      this.zoom = Math.max(1, Math.min(12, this.zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
      const k = this._scale();
      this.cx = mx - (px - this.el.clientWidth / 2) / k;
      this.cy = my - (py - this.el.clientHeight / 2) / k;
      this.draw();
    }, { passive: false });
  }

  _scale() {
    const w = this.el.clientWidth || 800;
    const h = this.el.clientHeight || 400;
    return Math.min(w / MAP_W, h / MAP_H) * this.zoom;
  }

  toMap(px, py) {
    const k = this._scale();
    return [(px - this.el.clientWidth / 2) / k + this.cx, (py - this.el.clientHeight / 2) / k + this.cy];
  }

  zoomBy(f) {
    this.zoom = Math.max(1, Math.min(12, this.zoom * f));
    this.draw();
  }

  focus(id, zoom = 4) {
    const world = worldOf(this.getState());
    const [x, y] = cellRect(world.grid, world.sectors[id].cell);
    this.cx = x;
    this.cy = y;
    this.zoom = Math.max(this.zoom, zoom);
    this.draw();
  }

  /** Gambar ulang kanvas dasar (dipanggil saat keadaan kampanye atau lapisan berubah). */
  repaint() {
    const st = this.getState();
    const world = worldOf(st);
    const g = this.base.getContext('2d');
    const img = g.createImageData(MAP_W, MAP_H);
    const data = img.data;
    const reach = frontInfo(st).reach;
    const put = (x, y, w, h, [r, gg, b]) => {
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
        const i = (yy * MAP_W + xx) * 4;
        data[i] = r;
        data[i + 1] = gg;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    };
    for (let c = 0; c < world.grid.size; c++) {
      const [x, y] = cellRect(world.grid, c);
      const id = world.cellToSector[c];
      put(x, y, CELL - 1, CELL - 1, id < 0 ? [17, 34, 58] : colorFor(st, world, this.layer, id, reach));
      if (id >= 0 && world.sectors[id].athol >= 2 && this.layer === 'kepemilikan') put(x + 2, y + 2, 3, 3, [210, 170, 255]);
      if (id >= 0 && world.sectors[id].hub) put(x + 1, y + 1, 5, 5, [235, 250, 255]);
    }
    g.putImageData(img, 0, 0);
    this.draw();
  }

  draw() {
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (!w || !h) return;
    if (this.el.width !== w || this.el.height !== h) {
      this.el.width = w;
      this.el.height = h;
    }
    const st = this.getState();
    const world = worldOf(st);
    const g = this.el.getContext('2d');
    const k = this._scale();
    this.cx = Math.max(0, Math.min(MAP_W, this.cx));
    this.cy = Math.max(0, Math.min(MAP_H, this.cy));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#05080f';
    g.fillRect(0, 0, w, h);
    g.setTransform(k, 0, 0, k, w / 2 - this.cx * k, h / 2 - this.cy * k);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.base, 0, 0);
    const center = (id) => {
      const [x, y] = cellRect(world.grid, world.sectors[id].cell);
      return [x + CELL / 2 - 0.5, y + CELL / 2 - 0.5];
    };
    const ring = (id, color, width = 1.5, r = 6) => {
      const [x, y] = center(id);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.strokeRect(x - r, y - r, r * 2, r * 2);
    };
    ring(world.hq, '#ff5050', 2, 7);
    for (const o of st.ops) ring(o.sector, o.type === 'assault' ? '#ffd24a' : '#9fe8ff', 1.5, 5);
    for (const d of st.defenses) ring(d.sector, '#ff8a2a', 2, 8);
    if (this.selected >= 0) {
      const [x, y] = center(this.selected);
      g.lineWidth = 1;
      for (const t of world.neighbors[this.selected]) {
        const [tx, ty] = center(t);
        if (Math.abs(tx - x) > MAP_W / 3) continue; // pembungkus horizontal: jangan tarik garis melintasi peta
        g.strokeStyle = st.owner[t] ? '#7df0ff' : '#ff9ac0';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(tx, ty);
        g.stroke();
      }
      ring(this.selected, '#ffffff', 1.5, 5);
    }
  }
}
