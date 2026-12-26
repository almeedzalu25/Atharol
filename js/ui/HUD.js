import { h } from './dom.js';

/** HUD: nilai hanya ditulis ke DOM bila berubah (hemat layout). */
export class HUD {
  constructor(root) {
    this.cache = {};
    this.zone = h('div', { class: 'hud-zone-name' });
    this.zoneCat = h('div', { class: 'hud-zone-cat' });
    this.hpFill = h('div', { class: 'bar-fill hp' });
    this.stFill = h('div', { class: 'bar-fill st' });
    this.hpText = h('span', { class: 'bar-text' });
    this.info = h('div', { class: 'hud-info' });
    this.hint = h('div', { class: 'hud-hint', text: 'WASD · Shift lari · Spasi lompat/panjat · Klik tembak · Klik kanan bidik · R reload · G granat EMP · H taktis (B ganti) · X field upgrade · Z supply drop · 0 menara MG · C slide · Q/F lean · 6 UAV · 7 gunship · 8 mech · 9/T tombak orbital · V sekutu · 1-5 senjata · E kendaraan' });
    this.weaponName = h('div', { class: 'wp-name' });
    this.weaponAmmo = h('div', { class: 'wp-ammo' });
    this.nadeEl = h('div', { class: 'wp-nade', hidden: true });
    this.allyEl = h('div', { class: 'wp-nade', hidden: true });
    this.tacEl = h('div', { class: 'wp-nade', hidden: true });
    this.fieldEl = h('div', { class: 'wp-nade', hidden: true });
    this.supEl2 = h('div', { class: 'wp-nade', hidden: true });
    this.whiteEl = h('div', { class: 'flash-white' });
    this.lowEl = h('div', { class: 'low-hp' });
    this.reloadFill = h('div', { class: 'bar-fill st' });
    this.reloadBar = h('div', { class: 'bar thin wp-reload' }, this.reloadFill);
    this.warLine = h('div', { class: 'war-line' });
    this.warSub = h('div', { class: 'war-sub' });
    this.points = h('div', { class: 'war-points' });
    this.war = h('div', { class: 'war', hidden: true }, this.warLine, this.warSub, this.points);
    this.bannerEl = h('div', { class: 'banner', hidden: true });
    this.promptEl = h('div', { class: 'prompt', hidden: true });
    this.hitEl = h('div', { class: 'hitmarker' });
    this.flashEl = h('div', { class: 'dmg-flash' });
    this.scopeEl = h('div', { class: 'scope', hidden: true });
    this.supEl = h('div', { class: 'suppress-vig' });
    this.inds = Array.from({ length: 6 }, () => h('div', { class: 'dmg-ind' }));
    this._ind = 0;
    this.indRing = h('div', { class: 'dmg-ind-ring' }, ...this.inds);
    this.el = h(
      'div',
      { class: 'hud', hidden: true, 'aria-hidden': 'true' },
      this.lowEl,
      this.flashEl,
      this.whiteEl,
      this.supEl,
      this.indRing,
      this.scopeEl,
      h('div', { class: 'crosshair' }),
      this.hitEl,
      h('div', { class: 'hud-zone' }, this.zone, this.zoneCat),
      this.war,
      this.bannerEl,
      this.promptEl,
      h('div', { class: 'hud-vitals' }, h('div', { class: 'bar' }, this.hpFill, this.hpText), h('div', { class: 'bar thin' }, this.stFill)),
      h('div', { class: 'wp' }, this.weaponName, this.weaponAmmo, this.nadeEl, this.tacEl, this.fieldEl, this.supEl2, this.allyEl, this.reloadBar),
      this.info,
      this.hint,
    );
    this._bannerTimer = null;
    root.append(this.el);
  }

  _set(key, value, apply) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    apply(value);
  }

  update(d) {
    this._set('zone', d.zoneName, (v) => (this.zone.textContent = v));
    this._set('zoneCat', d.zoneCat, (v) => (this.zoneCat.textContent = v));
    this._set('hp', Math.round(d.health), (v) => {
      this.hpFill.style.width = `${(v / d.maxHealth) * 100}%`;
      this.hpText.textContent = `${v}`;
    });
    const low = d.health > 0 && d.health / d.maxHealth < 0.2;
    this._set('low', low, (v) => this.lowEl.classList.toggle('on', v));
    this._set('lowf', low ? (d.health / d.maxHealth < 0.1 ? 2 : 1) : 0, (v) => this.lowEl.classList.toggle('crit', v === 2));
    this._set('nade', d.grenades, (v) => {
      this.nadeEl.hidden = v < 0;
      this.nadeEl.textContent = `G  Granat EMP ×${v}`;
      this.nadeEl.classList.toggle('empty', v === 0);
    });
    const tc = d.tactical;
    this._set('tac', tc ? `${tc.name}|${tc.count}` : '', () => {
      this.tacEl.hidden = !tc;
      if (tc) {
        this.tacEl.textContent = `H  ${tc.name} ×${tc.count}  ·  B ganti`;
        this.tacEl.classList.toggle('empty', tc.count === 0);
      }
    });
    const fu = d.field;
    this._set('fld', fu ? `${fu.name}|${fu.state}` : '', () => {
      this.fieldEl.hidden = !fu;
      if (fu) {
        this.fieldEl.textContent = `X  ${fu.name} · ${fu.state}`;
        this.fieldEl.classList.toggle('empty', !fu.ready && !fu.active);
        this.fieldEl.classList.toggle('active', !!fu.active);
      }
    });
    const su = d.support;
    this._set('sup', su ? `${su.drop}|${su.turret}` : '', () => {
      this.supEl2.hidden = !su;
      if (su) {
        this.supEl2.textContent = `Z  Supply ×${su.drop}  ·  0  Menara MG ×${su.turret}  ·  Y  Radio`;
        this.supEl2.classList.toggle('empty', su.drop + su.turret === 0);
      }
    });
    const al = d.allies;
    this._set('ally', al ? `${al.n}|${al.mode}|${al.g}|${al.gmax}` : '', () => {
      this.allyEl.hidden = !al;
      if (al) this.allyEl.textContent = `V  Pasukan ×${al.n} · ${al.mode === 'hold' ? 'Tahan' : 'Ikuti'}  ·  Benteng ${al.g}/${al.gmax}`;
    });
    this._set('st', `${Math.round(d.stamina)}|${d.exhausted}`, () => {
      this.stFill.style.width = `${(d.stamina / d.maxStamina) * 100}%`;
      this.stFill.classList.toggle('low', d.exhausted);
    });
    const spd = d.inVehicle ? `${Math.abs(d.speed * 3.6).toFixed(0)} km/j` : `${d.speed.toFixed(1)} m/s`;
    this._set('info', `X ${d.pos.x.toFixed(0)}  Z ${d.pos.z.toFixed(0)}  ·  ${spd}${d.showFps ? `  ·  ${d.fps} FPS` : ''}`, (v) => (this.info.textContent = v));

    const w = d.weapon;
    this._set('wname', `${w.name}${w.tag ? ` · ${w.tag}` : ''}`, (v) => (this.weaponName.textContent = v));
    this._set('wammo', `${w.mag}|${w.reserve}|${w.infinite}|${d.inVehicle}`, () => {
      this.weaponAmmo.textContent = d.inVehicle ? '—' : `${w.mag} / ${w.infinite ? '∞' : w.reserve}`;
      this.weaponAmmo.classList.toggle('empty', !d.inVehicle && w.mag === 0);
    });
    this._set('wrel', Math.round(w.reload * 20), () => {
      this.reloadBar.style.visibility = w.reload > 0 ? 'visible' : 'hidden';
      this.reloadFill.style.width = `${w.reload * 100}%`;
    });
    this._set('scope', d.scope, (v) => (this.scopeEl.hidden = !v));
    this._set('prompt', d.prompt, (v) => {
      this.promptEl.hidden = !v;
      this.promptEl.textContent = v || '';
    });

    this.war.hidden = !d.war;
    if (d.war) this._updateWar(d.war);
  }

  _updateWar(w) {
    this._set('warLine', `${w.title}|${w.line}`, () => (this.warLine.textContent = w.line));
    this._set('warSub', w.sub, (v) => (this.warSub.textContent = v));
    this._set('pts', JSON.stringify(w.points), () => {
      this.points.replaceChildren(
        ...w.points.map((p) =>
          h('div', { class: `pt pt-${p.owner}` }, h('span', { class: 'pt-dot' }), h('span', { class: 'pt-name', text: p.owner === 'player' ? p.name : `${p.name} · ${p.rem}` }), h('span', { class: 'pt-bar' }, h('i', { style: `width:${Math.round(((p.progress + 1) / 2) * 100)}%` }))),
        ),
      );
    });
  }

  hitMarker(strong = false) {
    this.hitEl.classList.remove('on', 'strong');
    void this.hitEl.offsetWidth;
    this.hitEl.classList.add('on');
    if (strong) this.hitEl.classList.add('strong');
  }
  damageFlash() {
    this.flashEl.classList.remove('on');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('on');
  }
  /** Silau flashbang: layar putih lalu memudar selama `sec` detik. */
  whiteout(sec) {
    if (!(sec > 0)) return;
    this.whiteEl.style.setProperty('--wd', `${sec.toFixed(2)}s`);
    this.whiteEl.classList.remove('on');
    void this.whiteEl.offsetWidth;
    this.whiteEl.classList.add('on');
  }
  /** Penanda arah serangan. angle = radian relatif arah pandang (0 depan, positif = kanan layar). */
  indicator(angle, kind = 'enemy') {
    const el = this.inds[this._ind++ % this.inds.length];
    el.classList.remove('on', 'grenade');
    void el.offsetWidth;
    el.style.setProperty('--a', `${((angle * 180) / Math.PI).toFixed(1)}deg`);
    if (kind === 'grenade') el.classList.add('grenade');
    el.classList.add('on');
  }
  /** Efek tertekan: peluru lewat dekat kepala. */
  suppress() {
    this.supEl.classList.remove('on');
    void this.supEl.offsetWidth;
    this.supEl.classList.add('on');
  }
  banner(text, kind = 'info') {
    this.bannerEl.textContent = text;
    this.bannerEl.className = `banner banner-${kind}`;
    this.bannerEl.hidden = false;
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => (this.bannerEl.hidden = true), 3200);
  }
  fadeHint() {
    this.hint.classList.remove('fade');
    void this.hint.offsetWidth;
    this.hint.classList.add('fade');
  }
  show() {
    this.el.hidden = false;
  }
  hide() {
    this.el.hidden = true;
  }
}
