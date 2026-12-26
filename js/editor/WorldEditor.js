import { CATEGORIES, categoryIndex, categoryLabel } from '../../world/WorldCategories.js';
import { nameKey } from '../../world/NameRules.js';
import { h } from '../ui/dom.js';
import { toast } from '../ui/Toast.js';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** World Editor: semua perubahan langsung ditulis ke IndexedDB lewat WorldRepository. */
export class WorldEditor {
  constructor(root, { repo, naming, onClose }) {
    this.repo = repo;
    this.naming = naming;
    this.onClose = onClose;
    this.locations = [];
    this.byId = new Map();

    this.search = h('input', { type: 'search', placeholder: 'Cari nama atau ID…', 'aria-label': 'Cari lokasi' });
    this.filter = h('select', { 'aria-label': 'Filter kategori' }, h('option', { value: '', text: 'Semua kategori' }), ...CATEGORIES.map((c) => h('option', { value: c.key, text: c.label })));
    this.search.addEventListener('input', () => this.render());
    this.filter.addEventListener('change', () => this.render());

    this.tbody = h('tbody');
    this.count = h('span', { class: 'editor-count' });
    this.fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    this.fileInput.addEventListener('change', () => this._import());

    this.el = h(
      'section',
      { class: 'screen editor', hidden: true, 'aria-label': 'World Editor' },
      h(
        'div',
        { class: 'editor-panel' },
        h('header', { class: 'editor-head' }, h('h2', { text: 'World Editor' }), h('button', { class: 'btn', type: 'button', onclick: () => this.close(), text: 'Back to menu' })),
        h(
          'div',
          { class: 'editor-toolbar' },
          this.search,
          this.filter,
          h('button', { class: 'btn btn-primary', type: 'button', onclick: () => this.openForm(null), text: 'Add location' }),
          h('button', { class: 'btn', type: 'button', onclick: () => this._export(), text: 'Export JSON' }),
          h('button', { class: 'btn', type: 'button', onclick: () => this.fileInput.click(), text: 'Import JSON' }),
          h('button', { class: 'btn btn-danger', type: 'button', onclick: () => this._restore(), text: 'Restore defaults' }),
          this.fileInput,
        ),
        h(
          'div',
          { class: 'table-wrap' },
          h('table', { class: 'loc-table' }, h('thead', {}, h('tr', {}, ['Nama', 'Kategori', 'Parent', 'ID', ''].map((t) => h('th', { scope: 'col', text: t })))), this.tbody),
        ),
        h('footer', { class: 'editor-foot' }, this.count, h('span', { text: 'Perubahan tersimpan otomatis di IndexedDB.' })),
      ),
    );
    this.modal = h('div', { class: 'modal', hidden: true });
    this.el.append(this.modal);
    root.append(this.el);
  }

  async open() {
    this.el.hidden = false;
    await this.reload();
  }
  close() {
    this.el.hidden = true;
    this.modal.hidden = true;
    this.onClose?.();
  }

  async reload() {
    try {
      this.locations = await this.repo.listLocations();
      this.byId = new Map(this.locations.map((l) => [l.id, l]));
      this.render();
    } catch (err) {
      console.error(err);
      toast('Gagal membaca database lokasi.', 'error');
    }
  }

  render() {
    const q = this.search.value.trim().toLowerCase();
    const cat = this.filter.value;
    const rows = this.locations
      .filter((l) => (!cat || l.category === cat) && (!q || l.name.toLowerCase().includes(q) || l.id.includes(q)))
      .sort((a, b) => categoryIndex(a.category) - categoryIndex(b.category) || a.name.localeCompare(b.name));

    this.tbody.replaceChildren(
      ...rows.map((l) => {
        const parent = l.parentId ? this.byId.get(l.parentId) : null;
        const renamed = l.isDefault && l.defaultName && l.defaultName !== l.name;
        return h(
          'tr',
          {},
          h('td', { class: 'cell-name' }, l.name, renamed ? h('small', { class: 'tag', title: `Nama bawaan: ${l.defaultName}`, text: 'diubah' }) : null, !l.isDefault ? h('small', { class: 'tag tag-custom', text: 'custom' }) : null),
          h('td', { text: categoryLabel(l.category) }),
          h('td', { text: parent ? parent.name : '—' }),
          h('td', { class: 'cell-id', text: l.id }),
          h(
            'td',
            { class: 'cell-actions' },
            h('button', { class: 'btn btn-sm', type: 'button', onclick: () => this.openForm(l), text: 'Edit' }),
            h('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: () => this._delete(l), text: 'Delete' }),
          ),
        );
      }),
    );
    if (!rows.length) this.tbody.append(h('tr', {}, h('td', { colSpan: 5, class: 'empty', text: this.locations.length ? 'Tidak ada lokasi yang cocok dengan pencarian.' : 'Belum ada lokasi. Pilih Add location untuk membuat yang pertama.' })));
    this.count.textContent = `${rows.length} dari ${this.locations.length} lokasi`;
  }

  openForm(loc) {
    const isEdit = Boolean(loc);
    const name = h('input', { type: 'text', value: loc?.name ?? '', maxLength: 60, required: true, autocomplete: 'off' });
    const category = h('select', {}, ...CATEGORIES.map((c) => h('option', { value: c.key, text: c.label, selected: c.key === (loc?.category ?? 'city') })));
    const parent = h(
      'select',
      {},
      h('option', { value: '', text: '— tanpa parent —' }),
      ...this.locations
        .filter((l) => l.id !== loc?.id)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((l) => h('option', { value: l.id, text: `${l.name} (${categoryLabel(l.category)})`, selected: l.id === loc?.parentId })),
    );
    const error = h('p', { class: 'form-error', role: 'alert' });
    const gen = h('button', {
      class: 'btn btn-sm',
      type: 'button',
      text: 'Generate',
      onclick: () => {
        try {
          const used = new Set(this.locations.filter((l) => l.id !== loc?.id).map((l) => nameKey(l.name)));
          name.value = this.naming.generate(category.value, used);
          error.textContent = '';
        } catch (e) {
          error.textContent = e.message;
        }
      },
    });
    const save = async () => {
      error.textContent = '';
      try {
        if (isEdit) await this.repo.updateLocation(loc.id, { name: name.value, category: category.value, parentId: parent.value || null });
        else await this.repo.addLocation({ name: name.value, category: category.value, parentId: parent.value || null });
        this.modal.hidden = true;
        await this.reload();
        toast(isEdit ? 'Lokasi diperbarui.' : 'Lokasi ditambahkan.', 'ok');
      } catch (e) {
        error.textContent = e.name === 'ValidationError' ? e.message : 'Gagal menyimpan ke database.';
        if (e.name !== 'ValidationError') console.error(e);
      }
    };
    const form = h(
      'form',
      { class: 'modal-card', onsubmit: (e) => (e.preventDefault(), save()) },
      h('h3', { text: isEdit ? 'Edit location' : 'Add location' }),
      h('label', { class: 'field stack' }, h('span', { class: 'field-label', text: 'ID permanen' }), h('code', { class: 'id-box', text: loc?.id ?? 'dibuat otomatis saat disimpan' })),
      h('label', { class: 'field stack' }, h('span', { class: 'field-label', text: 'Nama' }), h('div', { class: 'row' }, name, gen)),
      h('label', { class: 'field stack' }, h('span', { class: 'field-label', text: 'Kategori' }), category),
      h('label', { class: 'field stack' }, h('span', { class: 'field-label', text: 'Parent' }), parent),
      error,
      h('div', { class: 'panel-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => (this.modal.hidden = true), text: 'Cancel' }), h('button', { class: 'btn btn-primary', type: 'submit', text: 'Save' })),
    );
    this.modal.replaceChildren(form);
    this.modal.hidden = false;
    name.focus();
  }

  async _delete(loc) {
    if (!window.confirm(`Hapus lokasi "${loc.name}"?\nID: ${loc.id}`)) return;
    try {
      const res = await this.repo.deleteLocation(loc.id);
      if (!res.ok) {
        window.alert(`"${loc.name}" tidak dapat dihapus karena masih digunakan:\n\n- ${res.reasons.join('\n- ')}`);
        return;
      }
      await this.reload();
      toast(`"${loc.name}" dihapus.`, 'ok');
    } catch (e) {
      console.error(e);
      toast('Gagal menghapus lokasi.', 'error');
    }
  }

  async _restore() {
    if (!window.confirm('Kembalikan SEMUA lokasi bawaan ke nama, kategori, dan parent awal?\nLokasi custom tidak dihapus. Lokasi bawaan yang sudah dihapus akan dibuat kembali.')) return;
    try {
      const res = await this.repo.restoreDefaults();
      await this.reload();
      const extra = res.renamedCustom.length ? ` ${res.renamedCustom.length} lokasi custom diganti nama agar tidak bentrok.` : '';
      toast(`${res.restored} lokasi bawaan dipulihkan.${extra}`, 'ok', 5000);
    } catch (e) {
      console.error(e);
      toast('Gagal memulihkan data bawaan.', 'error');
    }
  }

  async _export() {
    try {
      const data = await this.repo.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
      const a = h('a', { href: URL.createObjectURL(blob), download: `warzone_world_${stamp}.json` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('Data dunia diekspor.', 'ok');
    } catch (e) {
      console.error(e);
      toast('Gagal mengekspor data.', 'error');
    }
  }

  async _import() {
    const file = this.fileInput.files?.[0];
    this.fileInput.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      toast('Berkas terlalu besar (maks. 5 MB).', 'error');
      return;
    }
    let payload;
    try {
      payload = JSON.parse(await file.text());
    } catch (_) {
      toast('Berkas bukan JSON yang valid.', 'error');
      return;
    }
    try {
      const res = await this.repo.importData(payload);
      await this.reload();
      toast(`Impor selesai: ${res.importedLocations} lokasi, ${res.skipped.length} dilewati.`, res.skipped.length ? 'info' : 'ok', 5000);
      if (res.skipped.length || res.warnings.length) {
        const lines = [...res.skipped.slice(0, 8).map((s) => `${s.id}: ${s.reason}`), ...res.warnings.slice(0, 4)];
        window.alert(`Catatan impor:\n\n- ${lines.join('\n- ')}`);
      }
    } catch (e) {
      toast(e.name === 'ValidationError' ? e.message : 'Impor gagal.', 'error', 5000);
      if (e.name !== 'ValidationError') console.error(e);
    }
  }
}
