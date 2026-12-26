import { Game } from './core/Game.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');

function showFatal(err) {
  const box = document.createElement('section');
  box.className = 'screen fatal';
  const card = document.createElement('div');
  card.className = 'menu-card';
  const h2 = document.createElement('h2');
  h2.textContent = 'Game tidak dapat dimulai';
  const p = document.createElement('p');
  p.textContent = `${err?.message ?? err}. Pastikan browser mendukung WebGL dan IndexedDB (bukan mode penyamaran/private yang memblokir penyimpanan), lalu muat ulang halaman.`;
  card.append(h2, p);
  box.append(card);
  uiRoot.append(box);
}

const game = new Game(canvas, uiRoot);
window.__ATH = game; // untuk debugging di konsol
game.init().catch((err) => {
  console.error(err);
  showFatal(err);
});
