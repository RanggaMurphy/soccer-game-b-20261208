// Meridian Cup — audio.js
// All sound is synthesised with WebAudio. No audio files, no network.
// The AudioContext is only created/resumed after a user gesture, per
// browser autoplay rules.

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._noiseBuf = null;
  }

  // Call from any user gesture (keydown / click). Safe to call often.
  ensure() {
    if (this.muted) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.55;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch (_e) {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }

  _noiseBuffer() {
    if (this._noiseBuf) return this._noiseBuf;
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
    return buf;
  }

  _tone({ freq, freqEnd, dur, type = 'sine', gain = 0.3, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur, gain = 0.3, freq = 1200, q = 0.8, when = 0, type = 'bandpass' }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer();
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = freq;
    filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // Thump of a boot on the ball. power 0..1 scales pitch drop + volume.
  playKick(power = 0.5) {
    this.ensure();
    const p = Math.max(0.1, Math.min(1, power));
    this._tone({ freq: 150 + p * 60, freqEnd: 55, dur: 0.12, type: 'sine', gain: 0.25 + p * 0.45 });
    this._noise({ dur: 0.07, gain: 0.1 + p * 0.2, freq: 900, q: 0.6 });
  }

  // Soft pass tap.
  playPass() {
    this.ensure();
    this._tone({ freq: 190, freqEnd: 90, dur: 0.08, type: 'sine', gain: 0.22 });
  }

  // kind: 'kickoff' (one long), 'half' (two short), 'full' (three blasts)
  playWhistle(kind = 'kickoff') {
    this.ensure();
    const blast = (when, dur) => {
      this._tone({ freq: 2350, dur, type: 'square', gain: 0.11, when });
      this._tone({ freq: 2480, dur, type: 'square', gain: 0.07, when });
    };
    if (kind === 'kickoff') blast(0, 0.7);
    else if (kind === 'half') { blast(0, 0.35); blast(0.45, 0.35); }
    else if (kind === 'full') { blast(0, 0.35); blast(0.45, 0.35); blast(0.9, 0.8); }
    else if (kind === 'goal') { blast(0, 0.25); }
  }

  // Crowd roar: filtered noise swell with a rising edge.
  playCheer() {
    this.ensure();
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer();
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 800;
    filt.Q.value = 0.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 2.2);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + 2.3);
    // A few scattered whistles inside the roar.
    this._tone({ freq: 2600, dur: 0.4, type: 'sine', gain: 0.04, when: 0.5 });
    this._tone({ freq: 2900, dur: 0.3, type: 'sine', gain: 0.03, when: 0.9 });
  }

  // Low crowd murmur when play restarts after a goal.
  playMurmur() {
    this._noise({ dur: 0.9, gain: 0.08, freq: 500, q: 0.4 });
  }

  playClick() {
    this.ensure();
    this._tone({ freq: 660, freqEnd: 520, dur: 0.06, type: 'triangle', gain: 0.18 });
  }

  playBounce() {
    this._tone({ freq: 320, freqEnd: 180, dur: 0.06, type: 'sine', gain: 0.12 });
  }
}
