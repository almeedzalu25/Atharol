import { h } from './dom.js';

/** Overlay rudal orbital: indikator stok (saat jalan) dan layar kemudi (saat rudal terbang). */
export class OrbitalOverlay {
  constructor(root) {
    this.stockEl = h('div', { class: 'orb-stock', hidden: true });
    this.alt = h('div', { class: 'orb-val' });
    this.spd = h('div', { class: 'orb-val' });
    this.tim = h('div', { class: 'orb-val' });
    this.msg = h('div', { class: 'orb-msg' });
    this.flash = h('div', { class: 'orb-flash' });
    this.scope = h(
      'div',
      { class: 'orb-scope', hidden: true },
      h('div', { class: 'orb-title', text: 'TOMBAK ORBITAL · KENDALI MANUAL' }),
      h('div', { class: 'orb-cross' }),
      h('div', { class: 'orb-corner tl' }),
      h('div', { class: 'orb-corner tr' }),
      h('div', { class: 'orb-corner bl' }),
      h('div', { class: 'orb-corner br' }),
      h('div', { class: 'orb-data' }, h('span', { text: 'ALT' }), this.alt, h('span', { text: 'LAJU' }), this.spd, h('span', { text: 'WAKTU' }), this.tim),
      this.msg,
      h('div', { class: 'orb-help', text: 'WASD kemudi · Mouse putar arah · Klik / Shift boost · Spasi ledakkan sekarang' }),
    );
    this.el = h('div', { class: 'orb-root', hidden: true }, this.stockEl, this.scope, this.flash);
    root.append(this.el);
    this._shownFlash = 0;
  }

  /** Tampil hanya saat bermain. */
  setVisible(v) {
    this.el.hidden = !v;
  }

  /** Daftar rentetan (killstreak) di kanan bawah: item siap pakai disorot, plus bar kemajuan rantai. */
  setStreaks({ visible, enabled, items, next, uav }) {
    const hide = !visible || !enabled;
    this.stockEl.hidden = hide;
    if (hide) return;
    const key = JSON.stringify([items, Math.round(next.ratio * 50), next.name, uav > 0 ? Math.ceil(uav) : 0]);
    if (this._streakKey === key) return;
    this._streakKey = key;
    const rows = items.map((it) => h('div', { class: `orb-row${it.count > 0 ? ' ready' : ''}` }, h('b', { text: it.label }), h('span', { text: it.name }), h('i', { text: it.count > 0 ? `×${it.count}` : '' })));
    if (uav > 0) rows.unshift(h('div', { class: 'orb-row ready' }, h('b', { text: 'UAV' }), h('span', { text: 'Radar aktif' }), h('i', { text: `${Math.ceil(uav)} dtk` })));
    const bar = h('div', { class: 'orb-next' }, h('span', { text: `Berikutnya: ${next.name}` }), h('div', { class: 'orb-bar' }, h('div', { class: 'orb-bar-fill', style: `width:${Math.round(next.ratio * 100)}%` })));
    this.stockEl.replaceChildren(...rows, bar);
  }

  setFlight(on, d = null) {
    this.scope.hidden = !on;
    if (!on) return;
    this.alt.textContent = `${Math.round(d.altitude)} m`;
    this.spd.textContent = `${Math.round(d.speed * 3.6)} km/j${d.boosting ? '  BOOST' : ''}`;
    this.tim.textContent = `${Math.max(0, d.left).toFixed(1)} dtk`;
    this.msg.textContent = d.phase === 'impact' ? 'TARGET DIHANCURKAN' : d.warn ?? '';
    this.scope.classList.toggle('impact', d.phase === 'impact');
  }

  boom() {
    this.flash.classList.remove('on');
    void this.flash.offsetWidth;
    this.flash.classList.add('on');
  }
}
