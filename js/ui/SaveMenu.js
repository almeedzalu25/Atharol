import { h } from './dom.js';
import { toast } from './Toast.js';

const fmt = (t) => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

/** Layar slot simpanan (3 slot). `canSave` hanya true bila dibuka dari menu jeda. */
export class SaveMenu {
  constructor(root, { saves, makeSnapshot, onLoad, onBack }) {
    this.saves = saves;
    this.makeSnapshot = makeSnapshot;
    this.onLoad = onLoad;
    this.canSave = false;
    this.list = h('div', { class: 'slots' });
    this.el = h(
      'section',
      { class: 'screen saves', hidden: true, 'aria-label': 'Simpan dan muat' },
      h('div', { class: 'panel wide' }, h('h2', { text: 'Save / Load' }), this.list, h('div', { class: 'panel-actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: onBack, text: 'Back' }))),
    );
    root.append(this.el);
  }

  async open(canSave) {
    this.canSave = canSave;
    await this.refresh();
  }

  async refresh() {
    let slots;
    try {
      slots = await this.saves.list();
    } catch (e) {
      console.error(e);
      toast('Gagal membaca slot simpanan.', 'error');
      return;
    }
    this.list.replaceChildren(
      ...slots.map((s, i) => {
        const n = i + 1;
        const info = s
          ? [`${s.summary.mode === 'war' ? 'Misi' : 'Free Roam'} · ${s.summary.zoneName ?? '—'}`, s.summary.mode === 'war' ? `Wave ${s.summary.wave}/${s.summary.totalWaves} · ${s.summary.kills} kill · titik ${s.summary.pointsHeld}/${s.summary.pointsTotal}` : `HP ${Math.round(s.summary.health ?? 0)}`, fmt(s.savedAt)]
          : ['Kosong'];
        return h(
          'div',
          { class: `slot${s ? '' : ' slot-empty'}` },
          h('div', { class: 'slot-title', text: `Slot ${n}` }),
          h('div', { class: 'slot-info' }, ...info.map((t) => h('div', { text: t }))),
          h(
            'div',
            { class: 'slot-actions' },
            this.canSave ? h('button', { class: 'btn btn-sm', type: 'button', text: 'Save', onclick: () => this._save(n, !!s) }) : null,
            s ? h('button', { class: 'btn btn-sm btn-primary', type: 'button', text: 'Load', onclick: () => this._load(n) }) : null,
            s ? h('button', { class: 'btn btn-sm btn-danger', type: 'button', text: 'Delete', onclick: () => this._delete(n) }) : null,
          ),
        );
      }),
    );
  }

  async _save(n, overwrite) {
    if (overwrite && !window.confirm(`Timpa Slot ${n}?`)) return;
    try {
      const { snapshot, summary } = this.makeSnapshot();
      await this.saves.save(n, snapshot, summary);
      toast(`Tersimpan di Slot ${n}.`, 'ok');
      await this.refresh();
    } catch (e) {
      console.error(e);
      toast('Gagal menyimpan permainan.', 'error');
    }
  }

  async _load(n) {
    try {
      const data = await this.saves.load(n);
      if (!data) return;
      await this.onLoad(data);
    } catch (e) {
      console.error(e);
      toast(e.name === 'ValidationError' ? e.message : 'Gagal memuat simpanan.', 'error', 5000);
    }
  }

  async _delete(n) {
    if (!window.confirm(`Hapus simpanan Slot ${n}?`)) return;
    try {
      await this.saves.delete(n);
      await this.refresh();
    } catch (e) {
      console.error(e);
      toast('Gagal menghapus simpanan.', 'error');
    }
  }

  show() {
    this.el.hidden = false;
  }
  hide() {
    this.el.hidden = true;
  }
}
