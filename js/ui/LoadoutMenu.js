import { ATTACH_SLOTS, attachOptions } from '../../weapons/Attachments.js';
import { WEAPON_CATALOG } from '../../weapons/WeaponCatalog.js';
import { FIELD_ORDER, FIELD_UPGRADES } from '../war/Tactical.js';
import { PERK_SLOTS } from '../war/Perks.js';
import { h } from './dom.js';

/**
 * Menu Perlengkapan: 3 perk, 1 field upgrade, dan attachment per senjata (gunsmith).
 * Menyimpan lewat `onChange(loadout)`; Game yang memvalidasi (sanitize) dan menyimpan ke database.
 */
export class LoadoutMenu {
  constructor(root, { onChange, onBack }) {
    this.onChange = onChange;
    this.loadout = { perks: [], field: 'stim', attach: {} };
    this.body = h('div', { class: 'lo-body' });
    this.el = h(
      'section',
      { class: 'screen loadout-menu', hidden: true, 'aria-label': 'Perlengkapan' },
      h(
        'div',
        { class: 'panel lo-panel' },
        h('h2', { text: 'Perlengkapan' }),
        h('p', { class: 'menu-help', text: 'Berlaku mulai misi berikutnya. Perk, field upgrade, dan attachment tersimpan otomatis.' }),
        this.body,
        h('button', { class: 'btn btn-primary', type: 'button', onclick: onBack, text: 'Kembali' }),
      ),
    );
    root.append(this.el);
  }

  /** Tampilkan dengan data `loadout` ({perks:[3 id], field, attach:{weaponId:{muzzle,optic,mag}}}). */
  open(loadout) {
    this.loadout = JSON.parse(JSON.stringify(loadout));
    this.render();
  }

  _emit() {
    this.onChange(JSON.parse(JSON.stringify(this.loadout)));
    this.render();
  }

  _choice(name, desc, selected, onclick) {
    return h('button', { class: `lo-choice${selected ? ' on' : ''}`, type: 'button', title: desc, 'aria-pressed': String(selected), onclick }, h('b', { text: name }), desc ? h('span', { text: desc }) : null);
  }

  render() {
    const L = this.loadout;
    const perks = PERK_SLOTS.map((slot, i) =>
      h(
        'div',
        { class: 'lo-group' },
        h('h3', { text: slot.label }),
        h(
          'div',
          { class: 'lo-row' },
          ...slot.perks.map((p) =>
            this._choice(p.name, p.desc, L.perks[i] === p.id, () => {
              L.perks[i] = p.id;
              this._emit();
            }),
          ),
        ),
      ),
    );
    const field = h(
      'div',
      { class: 'lo-group' },
      h('h3', { text: 'Field Upgrade (tombol X)' }),
      h(
        'div',
        { class: 'lo-row' },
        ...FIELD_ORDER.map((id) =>
          this._choice(FIELD_UPGRADES[id].name, FIELD_UPGRADES[id].desc, L.field === id, () => {
            L.field = id;
            this._emit();
          }),
        ),
      ),
    );
    const guns = h(
      'div',
      { class: 'lo-group' },
      h('h3', { text: 'Gunsmith' }),
      ...WEAPON_CATALOG.map((w) =>
        h(
          'div',
          { class: 'lo-gun' },
          h('div', { class: 'lo-gun-name', text: w.name }),
          ...ATTACH_SLOTS.map((slot) => {
            const sel = h(
              'select',
              {
                'aria-label': `${w.name} — ${slot.label}`,
                onchange: (e) => {
                  (L.attach[w.id] ??= {})[slot.id] = e.target.value;
                  this._emit();
                },
              },
              ...attachOptions(w.type, slot.id).map((a) => h('option', { value: a.id, selected: (L.attach[w.id]?.[slot.id] ?? 'none') === a.id, title: a.desc, text: a.name })),
            );
            return h('label', { class: 'lo-slot' }, h('span', { text: slot.label }), sel);
          }),
        ),
      ),
    );
    this.body.replaceChildren(...perks, field, guns);
  }

  show() {
    this.el.hidden = false;
  }
  hide() {
    this.el.hidden = true;
  }
}
