import { h } from './dom.js';

/** Layar briefing naratif: tampil sebelum misi, menunggu pemain menekan tombol mulai. */
export class StoryScreen {
  constructor(root) {
    this.kicker = h('div', { class: 'story-kicker' });
    this.title = h('h2', { class: 'story-title' });
    this.body = h('div', { class: 'story-body' });
    this.observer = h('p', { class: 'story-observer' });
    this.btn = h('button', { class: 'btn btn-primary', type: 'button', text: 'Mulai misi' });
    this.skip = h('button', { class: 'btn', type: 'button', text: 'Lewati' });
    this.el = h('section', { class: 'screen story', hidden: true, 'aria-label': 'Briefing misi' }, h('div', { class: 'menu-card story-card' }, this.kicker, this.title, this.body, this.observer, h('nav', { class: 'menu-buttons menu-buttons-row' }, this.btn, this.skip)));
    root.append(this.el);
    this._done = null;
    const close = () => this.hide();
    this.btn.onclick = close;
    this.skip.onclick = close;
  }

  /** @returns {Promise<void>} selesai saat pemain menutup layar */
  show({ kicker = '', title = '', paras = [], observer = '', button = 'Mulai misi' }) {
    this.kicker.textContent = kicker;
    this.title.textContent = title;
    this.body.replaceChildren(...paras.map((t) => h('p', { text: t })));
    this.observer.textContent = observer ? `Catatan Pengamat: ${observer}` : '';
    this.btn.textContent = button;
    this.el.hidden = false;
    this.btn.focus?.();
    return new Promise((res) => {
      this._done = res;
    });
  }

  hide() {
    this.el.hidden = true;
    const d = this._done;
    this._done = null;
    d?.();
  }
}
