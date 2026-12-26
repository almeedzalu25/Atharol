// Layar utama kampanye: Peta Planet · Operasi · Statistik · Pasukan · Perlengkapan · Cerita · Pengaturan.
import { BAL } from '../../campaign/sim/BalanceConfig.js';
import { createCampaign, dateLabel, frontInfo, worldOf } from '../../campaign/sim/State.js';
import { checklist, cleanAlloc, corridorNeeded, corridorOpen, estimate, previewOdds, recommendedAlloc } from '../../campaign/sim/Odds.js';
import { advanceDays, advanceToNext, atholCost, canPlay, canTarget, commandCost, commandUsed, defenseOdds, defenderStrength, dueDefenses, launchOperation, recommendedReinforce, repairFleet, resolveDefense, summary } from '../../campaign/sim/Campaign.js';
import { STAFF_FOCUS, autoStaff, staffTargets } from '../../campaign/sim/Staff.js';
import { PATTERNS, pickPattern, sectorConditions } from '../../campaign/sector/SectorMap.js';
import { INTRO, describeLog, keySectors, sectorText } from '../../campaign/Narrative.js';
import { DELERATH_KEY, MAXETAR_MAIN, MAXETAR_SUPPORT } from '../../campaign/Characters.js';
import { h } from '../dom.js';
import { toast } from '../Toast.js';
import { LAYERS, PlanetCanvas } from './PlanetCanvas.js';

const TABS = [['peta', 'Peta Planet'], ['operasi', 'Operasi'], ['statistik', 'Statistik'], ['pasukan', 'Pasukan'], ['perlengkapan', 'Perlengkapan'], ['cerita', 'Cerita'], ['pengaturan', 'Pengaturan']];
const num = (v) => Math.round(v).toLocaleString('id-ID');
const big = (v) => (v >= 1e6 ? `${(v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : v >= 1e3 ? `${(v / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 1 })} rb` : num(v));
const pct = (p) => `${Math.round(p * 100)}%`;
const OPNAME = { recon: 'Pengintaian', corridor: 'Buka koridor', assault: 'Serbuan' };
const btn = (text, onclick, cls = '', extra = {}) => h('button', { class: `btn btn-sm ${cls}`, type: 'button', text, onclick, ...extra });
const stat = (k, v) => h('div', { class: 'stat' }, h('span', { text: k }), h('b', { text: String(v) }));

export class CampaignScreen {
  constructor(root, opts) {
    this.opts = opts;
    this.game = opts.game;
    this.repo = opts.repo;
    this.tab = 'peta';
    this.selected = -1;
    this.alloc = null;
    this.focus = 'seimbang';
    this.minChance = 0.6;
    this.events = [];
    this.status = h('span', { class: 'camp-status' });
    this.header = h('div', { class: 'camp-head-info' });
    this.tabs = h('nav', { class: 'camp-tabs', role: 'tablist' }, ...TABS.map(([id, label]) => h('button', { class: 'camp-tab', type: 'button', role: 'tab', 'data-tab': id, text: label, onclick: () => this.show_(id) })));
    this.body = h('div', { class: 'camp-body' });
    this.modal = h('div', { class: 'camp-modal', hidden: true });
    this.el = h(
      'section',
      { class: 'screen campaign', 'aria-label': 'Menu utama' },
      h('header', { class: 'camp-head' }, h('h1', { class: 'camp-title' }, 'ATHAROL', h('small', { text: 'PEMBEBASAN' })), this.header, this.status),
      this.tabs,
      this.body,
      this.modal,
    );
    root.append(this.el);
    this.map = new PlanetCanvas({ getState: () => this.st, onSelect: (id) => this.select(id) });
    this._buildMapTab();
  }

  get st() {
    return this.game.campaign;
  }
  get world() {
    return worldOf(this.st);
  }

  setStatus(t) {
    this.status.textContent = t;
  }

  show_(tab) {
    this.tab = tab;
    this.refresh();
  }

  refresh() {
    if (!this.st) return;
    this._header();
    for (const b of this.tabs.children) {
      const on = b.getAttribute('data-tab') === this.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    }
    if (this.tab === 'peta') {
      if (this.body.firstChild !== this.mapTab) this.body.replaceChildren(this.mapTab);
      this.map.selected = this.selected;
      this.map.repaint();
      this._detail();
    } else {
      const top = this.body.scrollTop;
      this.body.replaceChildren(h('div', { class: 'camp-page' }, ...this[`_${this.tab}`]()));
      this.body.scrollTop = top;
    }
  }

  _header() {
    const st = this.st;
    const chips = [
      ['Tanggal', `${dateLabel(st.day)} (H+${st.day})`],
      ['Sektor', pct(summary(st).share)],
      ['Personel', big(st.pool.personnel)],
      ['Wahana', big(st.pool.vehicles)],
      ['Kapal', big(st.pool.ships)],
      ['Athol', num(st.athol)],
      ['Komando', `${commandUsed(st)}/${BAL.ops.commandCapacity}`],
    ];
    const due = dueDefenses(st).length;
    this.header.replaceChildren(...[
      ...chips.map(([k, v]) => h('div', { class: 'chip' }, h('span', { text: k }), h('b', { text: v }))),
      h('div', { class: 'camp-time' }, btn('+1 hari', () => this.advance((s) => advanceDays(s, 1))), btn('+5 hari', () => this.advance((s) => advanceDays(s, 5))), btn('Lanjut ke kejadian', () => this.advance(advanceToNext), 'btn-primary', { 'data-act': 'next' })),
      st.result ? h('div', { class: `camp-banner ${st.result}`, text: st.result === 'won' ? 'ATHAROL DIBEBASKAN' : 'KAMPANYE GAGAL' }) : due ? h('button', { class: 'camp-banner warn', type: 'button', text: `${due} serangan balik jatuh tempo — buka Operasi`, onclick: () => this.show_('operasi') }) : null,
    ].filter(Boolean));
  }

  async advance(fn) {
    if (this.st.result) return toast('Kampanye sudah selesai. Mulai kampanye baru di Pengaturan.', 'info');
    const r = fn(this.st);
    const last = this.st.log.slice(-1)[0];
    this.events = r.events.length ? r.events : [];
    await this.game.saveCampaign();
    const msgs = this.st.log.filter((e) => e.d > this.st.day - r.passed && e.t !== 'op_start');
    if (msgs.length) toast(describeLog(this.st, msgs.at(-1)), 'info', 4500);
    else if (last && r.passed) toast(`Maju ${r.passed} hari.`, 'info', 1500);
    if (r.due.length) this.tab = 'operasi';
    this.refresh();
  }

  // ---------- Peta ----------
  _buildMapTab() {
    this.detail = h('aside', { class: 'camp-detail' });
    const search = h('input', { type: 'search', placeholder: 'Cari nama sektor…', 'aria-label': 'Cari sektor' });
    search.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const q = search.value.trim().toLowerCase();
      const s = q && this.world.sectors.find((x) => x.name.toLowerCase().includes(q));
      if (!s) return toast('Sektor tidak ditemukan.', 'info', 1500);
      this.select(s.id);
      this.map.focus(s.id);
    });
    const layer = h('select', { 'aria-label': 'Lapisan peta' }, ...Object.entries(LAYERS).map(([v, t]) => h('option', { value: v, text: t })));
    layer.addEventListener('change', () => {
      this.map.layer = layer.value;
      this.map.repaint();
    });
    this.mapTab = h(
      'div',
      { class: 'camp-map' },
      h(
        'div',
        { class: 'camp-map-main' },
        h('div', { class: 'camp-toolbar' }, layer, search, btn('+', () => this.map.zoomBy(1.4)), btn('−', () => this.map.zoomBy(1 / 1.4)), btn('Sasaran garis depan', () => this._suggest(), '', { 'data-act': 'suggest' })),
        this.map.el,
        h('p', { class: 'hint', text: 'Cyan = Maxetar · merah = Delerath · titik putih = pelabuhan kantong · titik ungu = Athol kaya · kotak merah = komando pusat · kuning = operasi · oranye = serangan balik. Seret untuk geser, roda untuk zoom.' }),
      ),
      this.detail,
    );
  }

  _suggest() {
    const list = staffTargets(this.st, 12, this.focus);
    if (!list.length) return toast('Tidak ada sasaran di garis depan.', 'info');
    const i = list.findIndex((t) => t.id === this.selected);
    const id = list[(i + 1) % list.length].id;
    this.select(id);
    this.map.focus(id);
  }

  select(id) {
    if (id !== this.selected) this.alloc = null;
    this.selected = id;
    this.map.selected = id;
    this.map.draw();
    this._detail();
  }

  _detail() {
    const st = this.st;
    const id = this.selected;
    if (id < 0) {
      this.detail.replaceChildren(h('h3', { text: 'Pilih sektor' }), h('p', { class: 'hint', text: 'Klik satu sel daratan pada peta, atau tekan "Sasaran garis depan".' }));
      return;
    }
    const s = this.world.sectors[id];
    const mine = !!st.owner[id];
    const est = estimate(st, id);
    const cond = sectorConditions(s);
    const info = [
      h('div', { class: 'detail-kicker', text: `${s.region} · ${BAL.archetype[s.archetype].label}` }),
      h('h3', { text: s.name }),
      h('div', { class: 'detail-tags' }, h('span', { class: `tag ${mine ? 'mine' : 'foe'}`, text: mine ? 'Maxetar' : 'Delerath' }), h('span', { class: 'tag', text: 'nama draf kanon' }), s.pocket >= 0 ? h('span', { class: 'tag', text: this.world.pockets[s.pocket].name }) : null, s.hq ? h('span', { class: 'tag foe', text: 'KOMANDO PUSAT' }) : null),
      h(
        'div',
        { class: 'detail-grid' },
        stat('Kekuatan musuh', mine ? '—' : est.lo === est.hi ? big(est.mid) : `${big(est.lo)} – ${big(est.hi)}`),
        stat('Athol', '◆'.repeat(s.athol) || '—'),
        stat('Anti-orbit / pencegat', `${s.orbit ? 'ada' : 'tidak'} / ${s.wings}`),
        stat('Swarm / EW', s.ew),
        stat('Pola serbuan', PATTERNS[pickPattern(s)]),
        stat('Kondisi', `${cond.time}, ${cond.weather}`),
        stat('Biaya komando', commandCost(st, id)),
        stat('Lompatan ke garis', frontInfo(st).reach[id]),
      ),
      h('p', { class: 'hint', text: sectorText(st.seed, id).brief[0] }),
    ];
    if (mine) {
      const hold = st.hold[id];
      this.detail.replaceChildren(...info, h('p', { text: hold ? `Sektor konsolidasi, dijaga ${num(hold)} personel.` : 'Sektor dikuasai Maxetar.' }));
      return;
    }
    const op = st.ops.find((o) => o.sector === id);
    if (op) {
      this.detail.replaceChildren(...info, h('p', { class: 'warn-text', text: `${OPNAME[op.type]} sedang berjalan: tiba dalam ${op.end - st.day} hari.` }), btn('Mainkan langsung (FPS)', () => this.opts.onPlaySector(id, null), 'btn-primary', { 'data-act': 'play' }), h('p', { class: 'hint', text: 'Bermain langsung menarik kembali pasukan operasi ini.' }));
      return;
    }
    const blocked = canTarget(st, id, 'recon');
    if (blocked && frontInfo(st).reach[id] > BAL.ops.reconMaxHops) {
      this.detail.replaceChildren(...info, h('p', { class: 'warn-text', text: blocked }));
      return;
    }
    this.alloc ??= recommendedAlloc(st, id);
    const oddsBox = h('div', { class: 'odds-box' });
    const update = () => {
      const a = cleanAlloc(this.alloc);
      const o = previewOdds(st, id, a);
      oddsBox.replaceChildren(
        h('ul', { class: 'checklist' }, ...checklist(st, id, a).map((c) => h('li', { class: c.ok ? 'ok' : 'no' }, h('b', { text: `${c.ok ? '✔' : '✖'} ${c.label}` }), h('span', { text: c.note })))),
        h('div', { class: 'odds-main' }, h('span', { text: 'Peluang sukses' }), h('b', { text: o.pLow === o.pHigh || pct(o.pLow) === pct(o.pHigh) ? pct(o.p) : `${pct(o.pLow)} – ${pct(o.pHigh)}` })),
        h('div', { class: 'hint', text: `Fase: intai ${pct(o.phases[0])} · tembus ${pct(o.phases[1])} · darat ${pct(o.phases[2])} · konsolidasi ${pct(o.phases[3])}` }),
        h('div', { class: 'hint', text: `Perkiraan kerugian: ${num(o.lossLow)} – ${num(o.lossHigh)} personel · Athol terpakai: ${atholCost(a)}` }),
      );
    };
    const field = (key, label) => {
      const input = h('input', { type: 'number', min: '0', step: key === 'personnel' ? '10000' : '10', value: String(this.alloc[key]), 'data-alloc': key });
      input.addEventListener('input', () => {
        this.alloc[key] = Number(input.value);
        update();
      });
      return h('label', { class: 'alloc' }, h('span', { text: label }), input);
    };
    const check = (key, label) => {
      const input = h('input', { type: 'checkbox', checked: !!this.alloc[key], 'data-alloc': key });
      input.addEventListener('change', () => {
        this.alloc[key] = input.checked;
        update();
      });
      return h('label', { class: 'alloc check' }, input, h('span', { text: label }));
    };
    const support = h('select', { 'data-alloc': 'support' }, ...['Tanpa', 'Standar', 'Penuh'].map((t, i) => h('option', { value: String(i), text: t, selected: this.alloc.support === i })));
    support.addEventListener('change', () => {
      this.alloc.support = Number(support.value);
      update();
    });
    update();
    this.detail.replaceChildren(...[
      ...info,
      h('h4', { text: 'Alokasi operasi' }),
      field('personnel', 'Personel'),
      field('vehicles', 'Wahana'),
      field('ships', 'Kapal (orbit)'),
      h('label', { class: 'alloc' }, h('span', { text: 'Dukungan medis/teknik' }), support),
      check('ew', `Paket EW (−${BAL.costs.ewAthol} Athol)`),
      check('calibrate', `Kalibrasi senjata (−${BAL.costs.calibrationAthol} Athol)`),
      btn('Isi rekomendasi', () => {
        this.alloc = recommendedAlloc(st, id);
        this._detail();
      }),
      oddsBox,
      h(
        'div',
        { class: 'detail-actions' },
        btn('Pengintaian', () => this.launch('recon'), '', { disabled: st.intel[id] >= 2 || !!canTarget(st, id, 'recon'), 'data-act': 'recon' }),
        btn('Buka koridor', () => this.launch('corridor'), '', { disabled: !corridorNeeded(s) || corridorOpen(st, id) || !!canTarget(st, id, 'corridor'), 'data-act': 'corridor' }),
        btn('Jalankan operasi (otomatis)', () => this.launch('assault'), 'btn-primary', { disabled: !!canTarget(st, id, 'assault'), 'data-act': 'assault' }),
        btn('Mainkan langsung (FPS)', () => this.opts.onPlaySector(id, null), 'btn-primary', { disabled: !!canPlay(st, id), 'data-act': 'play' }),
      ),
      canTarget(st, id, 'assault') ? h('p', { class: 'warn-text', text: canTarget(st, id, 'assault') }) : null,
    ].filter(Boolean));
  }

  async launch(type, acceptRisk = false) {
    const st = this.st;
    const id = this.selected;
    const alloc = type === 'assault' ? { ...this.alloc } : {};
    const r = launchOperation(st, { type, sector: id, alloc, acceptRisk });
    if (r.needsConfirm) {
      return this.confirm(
        'Syarat operasi belum terpenuhi',
        [`Peluang sukses: ${pct(r.preview.pLow)} – ${pct(r.preview.pHigh)}`, `Perkiraan kerugian: ${num(r.preview.lossLow)} – ${num(r.preview.lossHigh)} personel`, ...r.unmet.map((u) => `✖ ${u.label}: ${u.note}`)],
        'Terima risiko dan luncurkan',
        () => this.launch('assault', true),
      );
    }
    if (!r.ok) return toast(r.reason, 'error', 3000);
    toast(`${OPNAME[type]} diluncurkan: ${r.op.end - st.day} hari. Gunakan "Lanjut ke kejadian".`, 'ok', 3000);
    this.alloc = null;
    await this.game.saveCampaign();
    this.refresh();
  }

  confirm(title, lines, yes, onYes) {
    const close = () => (this.modal.hidden = true);
    this.modal.replaceChildren(h('div', { class: 'panel' }, h('h3', { text: title }), ...lines.map((t) => h('p', { class: 'hint', text: t })), h('div', { class: 'panel-actions' }, btn('Batal', close, '', { 'data-act': 'cancel' }), btn(yes, () => {
      close();
      onYes();
    }, 'btn-primary', { 'data-act': 'confirm' }))));
    this.modal.hidden = false;
  }

  _goto(id) {
    this.tab = 'peta';
    this.refresh();
    this.select(id);
    this.map.focus(id);
  }

  // ---------- Operasi ----------
  _operasi() {
    const st = this.st;
    const name = (id) => this.world.sectors[id].name;
    const defenses = st.defenses.map((d) => {
      const due = d.due <= st.day;
      const add = recommendedReinforce(st, d);
      return h(
        'div',
        { class: `row-card ${due ? 'due' : ''}` },
        h('div', {}, h('b', { text: `Serangan balik ${d.unit} → ${name(d.sector)}` }), h('div', { class: 'hint', text: `${due ? 'JATUH TEMPO' : `tiba ${d.due - st.day} hari lagi`} · penyerang ${big(d.strength)} · pertahanan ${big(defenderStrength(st, d.sector))} + bala bantuan ${big(add)} · peluang simulasi ${pct(defenseOdds(st, d, add))}` })),
        h(
          'div',
          { class: 'row-actions' },
          btn('Pertahankan (FPS)', () => this.opts.onPlaySector(d.sector, d.id), 'btn-primary'),
          btn('Selesaikan lewat simulasi', async () => {
            const r = resolveDefense(st, d.id);
            toast(r.ok ? (r.won ? 'Pertahanan berhasil.' : 'Sektor jatuh.') : r.reason, r.ok && r.won ? 'ok' : 'error');
            await this.game.saveCampaign();
            this.refresh();
          }, '', { 'data-act': 'defsim' }),
        ),
      );
    });
    const ops = [...st.ops].sort((a, b) => a.end - b.end || a.id - b.id).map((o) => h('div', { class: 'row-card' }, h('div', {}, h('b', { text: `${OPNAME[o.type]} → ${name(o.sector)}` }), h('div', { class: 'hint', text: `sisa ${o.end - st.day} hari · komando ${o.command}${o.alloc.personnel ? ` · ${big(o.alloc.personnel)} personel` : ''}${o.phases ? ` · peluang ${pct(o.phases.reduce((a, b) => a * b, 1))}` : ''}` })), h('div', { class: 'row-actions' }, btn('Lihat', () => this._goto(o.sector)))));
    const focus = h('select', { 'aria-label': 'Fokus staf' }, ...Object.entries(STAFF_FOCUS).map(([v, t]) => h('option', { value: v, text: t, selected: this.focus === v })));
    focus.addEventListener('change', () => (this.focus = focus.value));
    const chance = h('select', { 'aria-label': 'Peluang minimum' }, ...[0.4, 0.5, 0.6, 0.7].map((v) => h('option', { value: String(v), text: `peluang min. ${pct(v)}`, selected: this.minChance === v })));
    chance.addEventListener('change', () => (this.minChance = Number(chance.value)));
    const staff = btn('Rekomendasi staf: isi slot komando', async () => {
      const l = autoStaff(st, { minChance: this.minChance, focus: this.focus });
      toast(l.length ? `${l.length} operasi diluncurkan staf.` : 'Staf tidak menemukan operasi yang layak.', l.length ? 'ok' : 'info');
      await this.game.saveCampaign();
      this.refresh();
    }, 'btn-primary', { 'data-act': 'staff' });
    const recent = st.log.filter((e) => e.t !== 'op_start').slice(-12).reverse();
    return [
      defenses.length ? h('h3', { text: 'Serangan balik' }) : null,
      ...defenses,
      h('h3', { text: `Operasi berjalan (${st.ops.length}) · komando ${commandUsed(st)}/${BAL.ops.commandCapacity}` }),
      ...(ops.length ? ops : [h('p', { class: 'hint', text: 'Belum ada operasi.' })]),
      h('div', { class: 'camp-toolbar' }, staff, focus, chance),
      h('h3', { text: 'Kejadian terakhir' }),
      h('ul', { class: 'log' }, ...recent.map((e) => h('li', { text: `H+${e.d} · ${describeLog(st, e)}` }))),
    ].filter(Boolean);
  }

  // ---------- Statistik ----------
  _statistik() {
    const st = this.st;
    const sm = summary(st);
    const L = st.losses;
    const bar = h('div', { class: 'progress' }, h('div', { class: 'progress-fill', style: `width:${Math.min(100, (sm.share / BAL.win.landShare) * 100)}%` }));
    return [
      h('h3', { text: 'Progres pembebasan' }),
      h('p', { class: 'hint', text: `${pct(sm.share)} dari target ${pct(BAL.win.landShare)} daratan, atau hancurkan ${this.world.sectors[this.world.hq].name} (${st.owner[this.world.hq] ? 'sudah jatuh' : 'masih berdiri'}).` }),
      bar,
      h('div', { class: 'detail-grid wide' }, stat('Sektor dikuasai', `${num(sm.held)} / ${num(sm.total)}`), stat('Luas daratan', `${num(sm.km2 / 1e6)} juta km²`), stat('Populasi terlindungi (perkiraan)', big(sm.saved)), stat('Athol: stok', num(st.athol)), stat('Athol: total produksi', num(st.atholProduced)), stat('Athol per hari', sm.atholPerDay.toFixed(1)), stat('Korban Maxetar (personel)', big(L.maxetar.personnel)), stat('Wahana / kapal Maxetar hilang', `${big(L.maxetar.vehicles)} / ${num(L.maxetar.ships)}`), stat('Korban Delerath (personel)', big(L.delerath.personnel)), stat('Wahana / kapal Delerath hilang', `${big(L.delerath.vehicles)} / ${num(L.delerath.ships)}`), stat('Pool personel', big(st.pool.personnel)), stat('Cadangan Delerath', big(st.delerathReserve))),
      h('h3', { text: `Riwayat operasi (${st.log.length})` }),
      btn('Ekspor riwayat (JSON)', () => this._export()),
      h('ul', { class: 'log' }, ...st.log.slice(-150).reverse().map((e) => h('li', { text: `H+${e.d} · ${describeLog(st, e)}` }))),
    ];
  }

  _export() {
    const st = this.st;
    const data = { seed: st.seed, day: st.day, summary: summary(st), losses: st.losses, log: st.log.map((e) => ({ ...e, text: describeLog(st, e) })) };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `atharol-riwayat-hari-${st.day}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- Pasukan ----------
  _pasukan() {
    const st = this.st;
    const P = BAL.pool;
    const roster = (title, list) => [h('h3', { text: title }), h('div', { class: 'roster' }, ...list.map((c) => h('div', { class: 'person' }, h('b', { text: `${c.name} (${c.age})` }), h('span', { text: c.role }), h('small', { text: c.trait }))))];
    return [
      h('h3', { text: 'Pool Maxetar' }),
      h('div', { class: 'detail-grid wide' }, stat('Personel siap', big(st.pool.personnel)), stat('Wahana', big(st.pool.vehicles)), stat('Kapal', num(st.pool.ships)), stat('Gelombang bantuan', `${st.reliefDone}/${P.reliefTranches}${st.reliefDone < P.reliefTranches ? ` (berikutnya H+${(st.reliefDone + 1) * P.reliefEveryDays})` : ''}`), stat('Dapat dipulihkan', big(st.recoverable)), stat('Cadangan Delerath', big(st.delerathReserve))),
      btn(`Perbaiki armada (−${BAL.costs.repairAthol} Athol)`, async () => {
        const r = repairFleet(st);
        toast(r.ok ? `${r.ships} kapal dipulihkan.` : r.reason, r.ok ? 'ok' : 'info');
        await this.game.saveCampaign();
        this.refresh();
      }),
      ...roster('Tokoh utama Maxetar', MAXETAR_MAIN),
      ...roster('Tokoh pendukung Maxetar', MAXETAR_SUPPORT),
      ...roster('Tokoh kunci Delerath', DELERATH_KEY),
    ];
  }

  _perlengkapan() {
    return [h('h3', { text: 'Perlengkapan lapangan' }), h('p', { class: 'hint', text: 'Perk, field upgrade, dan gunsmith untuk pertempuran yang dimainkan langsung.' }), btn('Buka Perlengkapan (Perk · Gunsmith)', () => this.opts.onLoadout(), 'btn-primary')];
  }

  // ---------- Cerita ----------
  _cerita() {
    const st = this.st;
    const keys = [...keySectors(st.seed)].map(([id, k]) => h('div', { class: 'row-card' }, h('div', {}, h('b', { text: `${k.story.title} — ${this.world.sectors[id].name}` }), h('div', { class: 'hint', text: st.owner[id] ? (this.world.sectors[id].pocket >= 0 ? 'Dipegang Maxetar.' : k.story.win) : k.story.brief[0] })), h('div', { class: 'row-actions' }, btn('Lihat', () => this._goto(id)))));
    return [
      h('h3', { text: 'Pembebasan Atharol' }),
      ...INTRO.map((t) => h('p', { text: t })),
      h('h3', { text: 'Sektor kunci' }),
      ...keys,
      h('h3', { text: 'Catatan kampanye' }),
      h('ul', { class: 'log' }, ...st.log.filter((e) => e.t !== 'op_start').slice(-60).reverse().map((e) => h('li', { text: `H+${e.d} · ${describeLog(st, e)}` }))),
    ];
  }

  // ---------- Pengaturan ----------
  _pengaturan() {
    const list = h('div', { class: 'slots' }, h('p', { class: 'hint', text: 'Membaca slot…' }));
    this._slots(list);
    return [
      h('h3', { text: 'Simpanan kampanye' }),
      h('p', { class: 'hint', text: 'Simpan otomatis dilakukan setelah setiap operasi, maju waktu, dan pertempuran.' }),
      list,
      h('div', { class: 'camp-toolbar' }, btn('Kampanye baru', () => this.confirm('Mulai kampanye baru?', ['Simpan otomatis akan ditimpa. Slot manual tidak berubah.'], 'Mulai baru', () => this._replace(createCampaign())), 'btn-danger'), btn('Pengaturan game', () => this.opts.onSettings()), btn('Muat pertempuran tersimpan', () => this.opts.onLoadBattle()), btn('World Editor', () => this.opts.onEditor())),
    ];
  }

  async _slots(el) {
    const slots = await this.repo.list();
    el.replaceChildren(
      ...slots.map((s) =>
        h(
          'div',
          { class: `slot${s.summary ? '' : ' slot-empty'}`, 'data-slot': String(s.slot) },
          h('div', { class: 'slot-title', text: s.slot === 'auto' ? 'Otomatis' : `Slot ${s.slot}` }),
          h('div', { class: 'slot-info', text: s.summary ? `H+${s.summary.day} · ${s.summary.held}/${s.summary.total} sektor · ${new Date(s.savedAt).toLocaleString('id-ID')}` : 'Kosong' }),
          h(
            'div',
            { class: 'slot-actions' },
            s.slot === 'auto' ? null : btn('Simpan', () => this._slotAction(async () => this.repo.save(s.slot, this.st), 'Tersimpan.')),
            s.summary ? btn('Muat', () => this._slotAction(async () => this._replace(await this.repo.load(s.slot)), 'Kampanye dimuat.'), 'btn-primary') : null,
            s.summary && s.slot !== 'auto' ? btn('Hapus', () => this.confirm(`Hapus slot ${s.slot}?`, [], 'Hapus', () => this._slotAction(() => this.repo.delete(s.slot), 'Dihapus.')), 'btn-danger') : null,
          ),
        ),
      ),
    );
  }

  async _slotAction(fn, msg) {
    try {
      await fn();
      toast(msg, 'ok', 2000);
    } catch (e) {
      console.error(e);
      toast('Operasi simpanan gagal.', 'error');
    }
    this.refresh();
  }

  async _replace(state) {
    if (!state) return;
    this.game.campaign = state;
    this.selected = -1;
    this.alloc = null;
    await this.game.saveCampaign();
    this.refresh();
  }
}
