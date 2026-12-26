/** Efek suara sintetis (WebAudio) — tanpa file aset. Dibuat saat gestur pengguna pertama. */
export class Sfx {
  constructor() {
    this.ctx = null;
    this.volume = 0.6;
    this.noise = null;
  }

  unlock() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      const len = this.ctx.sampleRate * 0.4;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    } catch (_) {
      this.ctx = null;
    }
  }

  setVolume(v) {
    this.volume = v;
  }

  _burst(freq, dur, gain, type = 'lowpass', q = 1) {
    if (!this.ctx || this.volume <= 0 || gain <= 0.001) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain * this.volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  _tone(freq, dur, gain, type = 'square') {
    if (!this.ctx || this.volume <= 0) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain * this.volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  shot(type, gain = 1) {
    const p = { rifle: [1800, 0.16], smg: [2400, 0.1], pistol: [2000, 0.12], shotgun: [900, 0.3], sniper: [700, 0.45] }[type] ?? [1800, 0.15];
    this._burst(p[0], p[1], 0.5 * gain);
    this._tone(110, p[1] * 0.8, 0.25 * gain, 'sawtooth');
  }
  enemyShot(dist, type = 'rifleman') {
    const g = Math.max(0, 1 - dist / 90);
    if (type === 'sniper') {
      this._burst(600, 0.4, 0.5 * Math.max(0.3, g));
      this._tone(90, 0.35, 0.25 * Math.max(0.3, g), 'sawtooth');
    } else if (type === 'heavy') this._burst(1100, 0.1, 0.3 * g);
    else this._burst(1500, 0.12, 0.28 * g);
  }
  /** Peluru lewat dekat telinga. */
  whiz() {
    if (!this.ctx || this.volume <= 0) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(3200, t);
    o.frequency.exponentialRampToValueAtTime(900, t + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16 * this.volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.14);
  }
  /** Pin granat / bunyi sumbu. */
  grenadeBeep() {
    this._tone(1800, 0.06, 0.2, 'square');
  }
  boom(dist = 0) {
    const g = Math.max(0.15, 1 - dist / 60);
    this._burst(220, 0.6, 0.8 * g);
    this._tone(60, 0.5, 0.45 * g, 'sawtooth');
  }
  /** Peluncuran rudal orbital: desis menanjak. */
  orbitalLaunch() {
    this._burst(500, 0.9, 0.5, 'bandpass', 2);
    this._tone(140, 0.8, 0.3, 'sawtooth');
    setTimeout(() => this._tone(420, 0.6, 0.2, 'triangle'), 350);
  }
  /** Ledakan rudal orbital: lebih dalam dan panjang dari granat. */
  orbitalBoom() {
    this._burst(140, 1.6, 1, 'lowpass');
    this._tone(38, 1.4, 0.7, 'sawtooth');
    setTimeout(() => this._burst(300, 1.0, 0.5), 180);
  }
  hit() {
    this._tone(900, 0.05, 0.18, 'square');
  }
  kill() {
    this._tone(600, 0.12, 0.2, 'triangle');
  }
  hurt() {
    this._burst(400, 0.18, 0.5);
  }
  reload() {
    this._burst(3200, 0.05, 0.25, 'bandpass', 4);
    setTimeout(() => this._burst(2600, 0.06, 0.25, 'bandpass', 4), 420);
  }
  empty() {
    this._burst(4000, 0.03, 0.2, 'bandpass', 6);
  }
  /** Flashbang: ledakan terang + dengung. */
  flashbang(dist = 0) {
    const g = Math.max(0.2, 1 - dist / 40);
    this._burst(4000, 0.35, 0.8 * g, 'highpass');
    this._tone(3200, 0.9, 0.14 * g, 'sine');
  }
  /** Granat asap: desis pendek. */
  smokePop() {
    this._burst(1400, 0.5, 0.45, 'bandpass', 1.2);
  }
  /** Supply drop mendarat. */
  supplyLand() {
    this._burst(300, 0.35, 0.5);
    this._tone(260, 0.3, 0.2, 'triangle');
  }
  /** Menara MG menembak (lebih pelan dan tumpul dari senapan pemain). */
  turretShot(dist = 20) {
    const g = Math.max(0, 1 - dist / 70);
    this._burst(1300, 0.08, 0.3 * g);
  }
  stim() {
    this._tone(900, 0.15, 0.22, 'triangle');
    setTimeout(() => this._tone(1300, 0.2, 0.2, 'triangle'), 90);
  }
  capture() {
    this._tone(520, 0.25, 0.25, 'triangle');
    setTimeout(() => this._tone(780, 0.3, 0.25, 'triangle'), 160);
  }
  wave() {
    this._tone(220, 0.5, 0.3, 'sawtooth');
  }
}
