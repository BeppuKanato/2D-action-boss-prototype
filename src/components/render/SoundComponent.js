// SoundComponent.js — WebAudio による効果音の合成（外部ファイルなし）
// 現行試作の SFX を移したもの。音の ON/OFF は toggle() で切り替える。
export class SoundComponent {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggle() {
    this.enabled = !this.enabled;
    this.ensure();
    return this.enabled;
  }

  tone(f0, f1, dur, type = 'sine', vol = 0.15, delay = 0) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur, vol, freq = 1200, delay = 0, type = 'bandpass') {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.ctx.destination);
    src.start(t);
  }

  // --- 個別の効果音 ---
  step() { this.noise(0.08, 0.10, 900); }
  jump() { this.tone(300, 520, 0.14, 'sine', 0.08); }
  land() { this.noise(0.07, 0.10, 300); }
  windup() { this.tone(140, 320, 0.5, 'sawtooth', 0.035); }
  swing() { this.noise(0.16, 0.22, 1800); }
  swingLow() { this.noise(0.18, 0.2, 900); }
  impact() { this.noise(0.22, 0.4, 160, 0, 'lowpass'); this.tone(90, 40, 0.25, 'sine', 0.35); }
  slash() { this.noise(0.1, 0.2, 2400); }
  hit() { this.noise(0.12, 0.3, 700); this.tone(200, 80, 0.15, 'square', 0.14); }
  guardHit() { this.tone(900, 500, 0.1, 'square', 0.12); this.noise(0.08, 0.16, 3000); }
  counterContact() {
    this.tone(3600, 2900, 0.28, 'square', 0.18);
    this.tone(5200, 4100, 0.2, 'sine', 0.16, 0.005);
    this.tone(1900, 1200, 0.3, 'square', 0.1, 0.01);
    this.noise(0.16, 0.34, 5200);
    this.noise(0.28, 0.2, 2600, 0.01);
    this.tone(180, 55, 0.22, 'sine', 0.3);
  }
  counterSlash() { this.noise(0.18, 0.34, 3200); this.noise(0.12, 0.22, 5200, 0.02); this.tone(900, 1800, 0.14, 'sawtooth', 0.05); }
  counterHit() {
    this.noise(0.2, 0.42, 900, 0, 'lowpass');
    this.tone(150, 45, 0.3, 'sine', 0.4);
    this.tone(2800, 2100, 0.24, 'square', 0.14, 0.01);
    this.noise(0.14, 0.24, 4600, 0.005);
  }
  hurt() { this.tone(240, 90, 0.2, 'sawtooth', 0.18); }
  breakGuard() { this.tone(600, 120, 0.35, 'square', 0.2); this.noise(0.25, 0.25, 600); }
  gearUp() { this.tone(110, 220, 0.6, 'sawtooth', 0.1); this.noise(0.4, 0.1, 400, 0.1); }
  serious() { this.tone(80, 160, 0.8, 'sawtooth', 0.16); this.tone(120, 60, 0.9, 'sine', 0.2, 0.1); }
}
export default SoundComponent;
