import { h } from './dom.js';

const fmt = (n) => Math.round(n).toLocaleString('id-ID');

/** Skor total, kill feed (kiri), dan popup medali (tengah) ala COD. */
export class ScoreOverlay {
  constructor(root) {
    this.scoreEl = h('div', { class: 'sc-score' });
    this.feed = h('div', { class: 'sc-feed' });
    this.medalEl = h('div', { class: 'sc-medals' });
    this.el = h('div', { class: 'sc-root', hidden: true }, this.scoreEl, this.feed, this.medalEl);
    root.append(this.el);
    this._shown = -1;
  }

  setVisible(v) {
    this.el.hidden = !v;
  }

  setScore(n) {
    if (n === this._shown) return;
    this._shown = n;
    this.scoreEl.textContent = `SKOR ${fmt(n)}`;
  }

  clear() {
    this.feed.replaceChildren();
    this.medalEl.replaceChildren();
    this._shown = -1;
  }

  /** res = { pts, lines:[{text,pts}], medals:[{name,pts}] } dari ScoreSystem. */
  show(res) {
    for (const l of res.lines) this._line(`+${l.pts}`, l.text, 'sc-line');
    for (const m of res.medals) this._medal(m);
  }

  _line(pts, text, cls) {
    const el = h('div', { class: cls }, h('b', { text: pts }), h('span', { text }));
    this.feed.append(el);
    while (this.feed.children.length > 6) this.feed.firstChild.remove();
    setTimeout(() => el.remove(), 3600);
  }

  _medal(m) {
    const el = h('div', { class: 'sc-medal' }, h('div', { class: 'sc-medal-name', text: m.name }), h('div', { class: 'sc-medal-pts', text: `+${m.pts}` }));
    this.medalEl.append(el);
    while (this.medalEl.children.length > 3) this.medalEl.firstChild.remove();
    setTimeout(() => el.remove(), 2400);
  }
}
