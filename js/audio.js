/* Scam Office - tiny WebAudio synth. No audio files, no downloads. */
(function (root) {
  'use strict';

  var NOTE = { C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94 };

  function GameAudio(muted) {
    this.muted = !!muted;
    this.ctx = null;
    this.master = null;
    this.fx = null;
    this.music = null;
    this.noiseBuf = null;
    this._timer = null;
    this._step = 0;
    this._nextTime = 0;
    this._musicOn = false;
  }

  GameAudio.prototype.ensure = function () {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') { this.ctx.resume().catch(function () {}); }
      return this.ctx;
    }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) { return null; }
    try {
      this.ctx = new AC();
    } catch (e) {
      return null;
    }
    var c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.62;
    this.master.connect(c.destination);
    this.fx = c.createGain();
    this.fx.gain.value = 1;
    this.fx.connect(this.master);
    this.music = c.createGain();
    this.music.gain.value = 0.5;
    this.music.connect(this.master);

    // One second of white noise, reused for footsteps, shaker and cash sparkle.
    var len = Math.floor(c.sampleRate * 1.0);
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    var data = this.noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) { data[i] = Math.random() * 2 - 1; }

    this._startMusic();
    if (c.state === 'suspended') { c.resume().catch(function () {}); }
    return c;
  };

  GameAudio.prototype.setMuted = function (m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.62, this.ctx.currentTime, 0.03);
    }
  };

  GameAudio.prototype._tone = function (freq, dur, opts) {
    if (!this.ctx) { return; }
    opts = opts || {};
    var c = this.ctx;
    var t = c.currentTime + (opts.when || 0) + 0.005;
    var o = c.createOscillator();
    var g = c.createGain();
    var dest = opts.dest || this.fx;
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, freq), t);
    if (opts.to) { o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur); }
    var vol = opts.vol == null ? 0.12 : opts.vol;
    var attack = opts.attack == null ? 0.006 : opts.attack;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.04);
  };

  GameAudio.prototype._noise = function (dur, vol, when, filterType, filterFreq, dest) {
    if (!this.ctx || !this.noiseBuf) { return; }
    var c = this.ctx;
    var t = c.currentTime + (when || 0) + 0.003;
    var src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    var f = c.createBiquadFilter();
    f.type = filterType || 'lowpass';
    f.frequency.setValueAtTime(filterFreq || 1200, t);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest || this.fx);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  };

  /* ---------- Sound effects ---------- */

  GameAudio.prototype.click = function () {
    this._tone(580, 0.045, { type: 'triangle', vol: 0.06, to: 780 });
  };

  GameAudio.prototype.ring = function () {
    if (!this.ctx) { return; }
    // Old desk phone: two bursts of a fast two-tone trill.
    for (var burst = 0; burst < 2; burst++) {
      for (var i = 0; i < 9; i++) {
        var f = (i % 2 === 0) ? 1540 : 1290;
        this._tone(f, 0.042, { type: 'square', vol: 0.032, when: burst * 0.58 + i * 0.055 });
      }
    }
  };

  GameAudio.prototype.pickup = function () {
    this._noise(0.045, 0.14, 0, 'bandpass', 1800);
    this._tone(520, 0.11, { type: 'triangle', vol: 0.12, to: 900 });
  };

  GameAudio.prototype.trustUp = function () {
    this._tone(660, 0.09, { type: 'triangle', vol: 0.11 });
    this._tone(880, 0.1, { type: 'triangle', vol: 0.1, when: 0.07 });
    this._tone(1175, 0.14, { type: 'triangle', vol: 0.08, when: 0.14 });
  };

  GameAudio.prototype.trustDown = function () {
    this._tone(392, 0.14, { type: 'sawtooth', vol: 0.07, to: 262 });
    this._tone(220, 0.2, { type: 'sawtooth', vol: 0.055, when: 0.12, to: 165 });
  };

  GameAudio.prototype.cash = function () {
    this._noise(0.35, 0.09, 0, 'highpass', 4500);
    this._noise(0.12, 0.2, 0.02, 'bandpass', 1400);
    var notes = [1046, 1318, 1568, 2093, 2637];
    for (var i = 0; i < notes.length; i++) {
      this._tone(notes[i], 0.28, { type: 'triangle', vol: 0.11, when: 0.035 + i * 0.065 });
      this._tone(notes[i] * 2, 0.16, { type: 'sine', vol: 0.035, when: 0.035 + i * 0.065 });
    }
    this._tone(262, 0.18, { type: 'sine', vol: 0.1, when: 0.02 });
  };

  GameAudio.prototype.hangup = function () {
    this._tone(310, 0.16, { type: 'sawtooth', vol: 0.07, to: 170 });
    this._tone(210, 0.24, { type: 'sawtooth', vol: 0.055, when: 0.14, to: 115 });
    this._noise(0.04, 0.18, 0.02, 'bandpass', 900);
  };

  GameAudio.prototype.alarm = function () {
    for (var i = 0; i < 3; i++) {
      this._tone(920, 0.23, { type: 'sawtooth', vol: 0.085, when: i * 0.46, to: 640 });
      this._tone(640, 0.23, { type: 'sawtooth', vol: 0.085, when: i * 0.46 + 0.23, to: 920 });
    }
  };

  GameAudio.prototype.bossYell = function () {
    for (var i = 0; i < 5; i++) {
      this._tone(125 - i * 4, 0.2, { type: 'sawtooth', vol: 0.1, when: i * 0.21, to: 72 });
      this._tone(180, 0.18, { type: 'square', vol: 0.035, when: i * 0.21 + 0.03, to: 95 });
      this._noise(0.16, 0.07, i * 0.21, 'lowpass', 380);
    }
  };

  GameAudio.prototype.bossPraise = function () {
    var ns = [392, 523, 659, 784, 1046];
    for (var i = 0; i < ns.length; i++) {
      this._tone(ns[i], 0.26, { type: 'triangle', vol: 0.1, when: i * 0.09 });
    }
    this.cash();
  };

  GameAudio.prototype.win = function () {
    var ns = [523, 659, 784, 1046, 1318];
    for (var i = 0; i < ns.length; i++) {
      this._tone(ns[i], 0.25, { type: 'triangle', vol: 0.1, when: i * 0.08 });
    }
  };

  GameAudio.prototype.fail = function () {
    this._tone(330, 0.2, { type: 'sawtooth', vol: 0.065, to: 220 });
    this._tone(220, 0.3, { type: 'sawtooth', vol: 0.055, when: 0.17, to: 130 });
  };

  GameAudio.prototype.step = function (running) {
    this._noise(0.055, running ? 0.1 : 0.07, 0, 'lowpass', running ? 260 : 190);
    this._tone(running ? 82 : 70, 0.055, { type: 'sine', vol: 0.045, to: 48 });
  };

  GameAudio.prototype.shout = function () {
    this._tone(440, 0.11, { type: 'triangle', vol: 0.09, to: 760 });
    this._tone(760, 0.12, { type: 'triangle', vol: 0.08, when: 0.1, to: 980 });
  };

  GameAudio.prototype.chaosDone = function () {
    this._tone(523, 0.11, { type: 'triangle', vol: 0.1 });
    this._tone(659, 0.11, { type: 'triangle', vol: 0.1, when: 0.08 });
    this._tone(880, 0.2, { type: 'triangle', vol: 0.1, when: 0.16 });
  };

  GameAudio.prototype.refresh = function () {
    this._tone(700, 0.08, { type: 'sine', vol: 0.07, to: 1100 });
    this._noise(0.3, 0.06, 0.02, 'highpass', 3000);
  };

  /* ---------- Bossa-nova-ish office muzak loop ---------- */

  GameAudio.prototype._startMusic = function () {
    if (this._timer || !this.ctx) { return; }
    var self = this;
    this._step = 0;
    this._nextTime = this.ctx.currentTime + 0.2;
    this._timer = setInterval(function () { self._schedule(); }, 110);
  };

  GameAudio.prototype._schedule = function () {
    if (!this.ctx || !this.music) { return; }
    var ahead = this.ctx.currentTime + 0.4;
    var guard = 0;
    while (this._nextTime < ahead && guard < 24) {
      this._playStep(this._step, this._nextTime - this.ctx.currentTime);
      this._step++;
      this._nextTime += 0.322; // about 93 bpm, eighth notes
      guard++;
    }
    // If the tab slept, jump ahead instead of replaying a backlog.
    if (this._nextTime < this.ctx.currentTime - 1) { this._nextTime = this.ctx.currentTime + 0.05; }
  };

  GameAudio.prototype._playStep = function (step, when) {
    var bars = [
      { root: NOTE.C3, fifth: NOTE.G3, tones: [261.63, 329.63, 392.0, 493.88] },   // Cmaj7
      { root: NOTE.A3 / 2, fifth: NOTE.E3, tones: [220.0, 261.63, 329.63, 392.0] }, // Am7
      { root: NOTE.D3, fifth: NOTE.A3, tones: [293.66, 349.23, 440.0, 523.25] },   // Dm7
      { root: NOTE.G3 / 2, fifth: NOTE.D3, tones: [196.0, 246.94, 293.66, 349.23] }, // G7
      { root: NOTE.C3, fifth: NOTE.G3, tones: [261.63, 329.63, 392.0, 493.88] },
      { root: NOTE.E3, fifth: NOTE.B3, tones: [329.63, 392.0, 493.88, 587.33] },   // Em7
      { root: NOTE.A3 / 2, fifth: NOTE.E3, tones: [220.0, 261.63, 329.63, 392.0] },
      { root: NOTE.G3 / 2, fifth: NOTE.D3, tones: [196.0, 246.94, 293.66, 392.0] }
    ];
    var bar = bars[Math.floor(step / 8) % bars.length];
    var pos = step % 8;
    var mg = this.music;

    // Soft bass: root, fifth, root, fifth.
    if (pos === 0) { this._tone(bar.root, 0.52, { type: 'sine', vol: 0.2, when: when, dest: mg, attack: 0.02 }); }
    if (pos === 3) { this._tone(bar.fifth, 0.32, { type: 'sine', vol: 0.13, when: when, dest: mg, attack: 0.02 }); }
    if (pos === 4) { this._tone(bar.root, 0.42, { type: 'sine', vol: 0.17, when: when, dest: mg, attack: 0.02 }); }
    if (pos === 6) { this._tone(bar.fifth, 0.25, { type: 'sine', vol: 0.11, when: when, dest: mg, attack: 0.02 }); }

    // Nylon-ish chord plucks on the classic syncopated bossa pattern.
    if (pos === 0 || pos === 3 || pos === 4 || pos === 7) {
      for (var i = 1; i < bar.tones.length; i++) {
        this._tone(bar.tones[i], 0.25, { type: 'triangle', vol: 0.028, when: when + i * 0.012, dest: mg, attack: 0.01 });
      }
    }

    // Quiet melody sprinkles.
    if ((pos === 2 || pos === 5) && (step % 16 >= 8 || step % 32 < 8)) {
      this._tone(bar.tones[bar.tones.length - 1] * 2, 0.36, { type: 'sine', vol: 0.026, when: when, dest: mg, attack: 0.02 });
    }

    // Shaker on every eighth, tiny rim clicks on the off-beats.
    this._noise(0.035, pos % 2 === 0 ? 0.026 : 0.017, when, 'highpass', 5600, mg);
    if (pos === 2 || pos === 6) { this._noise(0.03, 0.055, when, 'bandpass', 1700, mg); }
  };

  root.GameAudio = GameAudio;
})(typeof window !== 'undefined' ? window : globalThis);
