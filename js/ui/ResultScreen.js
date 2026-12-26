import { h } from './dom.js';

export class ResultScreen {
  constructor(root, { onRetry, onQuit, onExport }) {
    this.title = h('h2', { class: 'result-title' });
    this.reason = h('p', { class: 'result-reason' });
    this.stats = h('div', { class: 'result-stats' });
    this.retry = h('button', { class: 'btn btn-primary', type: 'button', onclick: onRetry, text: 'Retry mission' });
    this.extra = h('div', { class: 'result-stats' });
    this.el = h(
      'section',
      { class: 'screen result', hidden: true, 'aria-label': 'Hasil misi' },
      h('div', { class: 'menu-card small' }, this.title, this.reason, this.stats, this.extra, h('nav', { class: 'menu-buttons' }, this.retry, h('button', { class: 'btn', type: 'button', onclick: onExport, text: 'Ekspor statistik (JSON)' }), h('button', { class: 'btn', type: 'button', onclick: onQuit, text: 'Menu Utama' }))),
    );
    root.append(this.el);
  }

  show({ won, reason, kills, wave, total, seconds, points, stats, score = 0, campaign = false }) {
    this.retry.textContent = campaign ? 'Kembali ke Peta Planet' : 'Ulangi misi';
    this.title.textContent = won ? 'MISI BERHASIL' : 'MISI GAGAL';
    this.title.className = `result-title ${won ? 'win' : 'lose'}`;
    this.reason.textContent = reason;
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    this.stats.replaceChildren(...[['Gelombang', `${wave} / ${total}`], ['Musuh dikalahkan', String(kills)], ['Skor', Math.round(score).toLocaleString('id-ID')], ['Titik dikuasai', points], ['Waktu', `${m}:${String(s).padStart(2, '0')}`]].map(([k, v]) => h('div', { class: 'stat' }, h('span', { text: k }), h('b', { text: v }))));
    const st = stats;
    const rows = st
      ? [
          ['Gerombolan', st.byType?.rifleman ?? 0],
          ['Pelontar', st.byType?.grenadier ?? 0],
          ['Siege-Carapace', st.byType?.heavy ?? 0],
          ['Shroud-Stalker', st.byType?.sniper ?? 0],
          ['Drone', st.byType?.drone ?? 0],
          ['Korban pertahanan base', st.defenderKills ?? 0],
          ['Korban gelombang', st.waveKills ?? 0],
          ['Base direbut / hilang', `${st.basesCaptured ?? 0} / ${st.basesLost ?? 0}`],
          ['Akurasi', st.shotsFired ? `${Math.round((100 * (st.hits ?? 0)) / st.shotsFired)}%` : '—'],
          ['Headshot', st.headshots ?? 0],
          ['Korban oleh sekutu', st.allyKills ?? 0],
          ['Sekutu gugur', st.allyLost ?? 0],
          ['Damage diterima', Math.round(st.damageTaken ?? 0)],
        ]
      : [];
    this.extra.replaceChildren(...rows.map(([k, v]) => h('div', { class: 'stat' }, h('span', { text: k }), h('b', { text: String(v) }))));
    this.el.hidden = false;
  }
  hide() {
    this.el.hidden = true;
  }
}
