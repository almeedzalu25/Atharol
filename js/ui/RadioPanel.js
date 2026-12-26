import { h } from './dom.js';

/** Menu radio (tombol Y) dan log pesan radio di pojok kiri. */
export class RadioPanel {
  constructor(root) {
    this.menu = h('div', { class: 'radio-menu', hidden: true });
    this.logEl = h('div', { class: 'radio-log', hidden: true });
    root.append(this.menu, this.logEl);
    this.open = false;
  }

  show(on, cds = {}) {
    this.open = on;
    this.menu.hidden = !on;
    if (on) this.refresh(cds);
  }

  refresh(cds) {
    const row = (k, label, cd) => h('div', { class: `radio-opt${cd > 0 ? ' cd' : ''}` }, h('b', { text: k }), h('span', { text: label }), h('i', { text: cd > 0 ? `${Math.ceil(cd)} dtk` : 'siap' }));
    this.menu.replaceChildren(
      h('div', { class: 'radio-title', text: 'RADIO TAKTIS · pilih 1-3 · Y tutup' }),
      row('1', 'Laporan situasi', cds.sitrep),
      row('2', 'Tandai musuh di depan', cds.spot),
      row('3', 'Tembakan mortir ke titik bidik', cds.mortar),
    );
  }

  setLog(lines) {
    this.logEl.hidden = !lines.length;
    this.logEl.replaceChildren(...lines.map((m) => h('div', { class: `radio-line ${m.kind}` }, h('b', { text: `[${m.callsign}] ` }), document.createTextNode(m.text))));
  }

  clear() {
    this.show(false);
    this.setLog([]);
  }
}
