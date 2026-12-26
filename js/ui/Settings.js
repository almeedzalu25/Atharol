import { h } from './dom.js';

/** Panel pengaturan. Perubahan langsung diterapkan dan disimpan (debounce) ke IndexedDB. */
export class Settings {
  constructor(root, { onChange, onBack }) {
    this.onChange = onChange;
    this.inputs = {};
    const row = (label, input, out) => h('label', { class: 'field' }, h('span', { class: 'field-label', text: label }), input, out ?? null);

    const range = (key, min, max, step, fmt) => {
      const out = h('output', { class: 'field-out' });
      const input = h('input', { type: 'range', min, max, step });
      input.addEventListener('input', () => {
        out.textContent = fmt(Number(input.value));
        this._emit({ [key]: Number(input.value) });
      });
      this.inputs[key] = { input, out, fmt, type: 'range' };
      return row(this.labels[key], input, out);
    };
    this.labels = { mouseSensitivity: 'Sensitivitas mouse', fov: 'Field of view', renderScale: 'Skala render', volume: 'Volume', shadows: 'Bayangan', showFps: 'Tampilkan FPS', invertY: 'Balik sumbu Y' };

    const scale = h('select', {}, ...[0.5, 0.75, 1, 1.25].map((v) => h('option', { value: String(v), text: `${v * 100}%` })));
    scale.addEventListener('change', () => this._emit({ renderScale: Number(scale.value) }));
    this.inputs.renderScale = { input: scale, type: 'select' };

    const check = (key) => {
      const input = h('input', { type: 'checkbox' });
      input.addEventListener('change', () => this._emit({ [key]: input.checked }));
      this.inputs[key] = { input, type: 'check' };
      return row(this.labels[key], input);
    };

    this.el = h(
      'section',
      { class: 'screen settings', hidden: true, 'aria-label': 'Pengaturan' },
      h(
        'div',
        { class: 'panel' },
        h('h2', { text: 'Settings' }),
        range('mouseSensitivity', 0.2, 3, 0.05, (v) => v.toFixed(2)),
        range('fov', 60, 110, 1, (v) => `${v}°`),
        range('volume', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`),
        row(this.labels.renderScale, scale),
        check('shadows'),
        check('showFps'),
        check('invertY'),
        h('p', { class: 'hint', text: 'Skala render dan bayangan yang lebih rendah membantu di komputer yang kurang bertenaga.' }),
        h('div', { class: 'panel-actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: onBack, text: 'Back' })),
      ),
    );
    root.append(this.el);
  }

  setValues(s) {
    for (const [key, ref] of Object.entries(this.inputs)) {
      if (ref.type === 'range') {
        ref.input.value = s[key];
        ref.out.textContent = ref.fmt(Number(s[key]));
      } else if (ref.type === 'select') ref.input.value = String(s[key]);
      else ref.input.checked = Boolean(s[key]);
    }
  }

  _emit(patch) {
    this.onChange(patch);
  }

  show() {
    this.el.hidden = false;
  }
  hide() {
    this.el.hidden = true;
  }
}
