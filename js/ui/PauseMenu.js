import { h } from './dom.js';

export class PauseMenu {
  constructor(root, { onResume, onSave, onLoad, onSettings, onQuit }) {
    this.el = h(
      'section',
      { class: 'screen pause-menu', hidden: true, 'aria-label': 'Jeda' },
      h(
        'div',
        { class: 'menu-card small' },
        h('h2', { text: 'Dijeda' }),
        h(
          'nav',
          { class: 'menu-buttons' },
          h('button', { class: 'btn btn-primary', type: 'button', onclick: onResume, text: 'Resume' }),
          h('button', { class: 'btn', type: 'button', onclick: onSave, text: 'Save Game' }),
          h('button', { class: 'btn', type: 'button', onclick: onLoad, text: 'Load Game' }),
          h('button', { class: 'btn', type: 'button', onclick: onSettings, text: 'Settings' }),
          h('button', { class: 'btn', type: 'button', onclick: onQuit, text: 'Main Menu' }),
        ),
      ),
    );
    root.append(this.el);
  }
  show() {
    this.el.hidden = false;
  }
  hide() {
    this.el.hidden = true;
  }
}
