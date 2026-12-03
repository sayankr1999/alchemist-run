(() => {
  'use strict';
  class GameAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.muted = false;
      this.musicOn = true;
      this.musicTimer = null;
      this.musicStep = 0;
      this.ready = false;
      try {
        this.muted = localStorage.getItem('alchemist-muted') === '1';
        this.musicOn = localStorage.getItem('alchemist-music') !== '0';
      } catch (_) {}
    }
    unlock() {
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return false;
        if (!this.ctx) {
          this.ctx = new AudioContextClass();
          this.master = this.ctx.createGain();
          this.musicGain = this.ctx.createGain();
          this.sfxGain = this.ctx.createGain();
          this.master.gain.value = this.muted ? 0 : 0.72;
          this.musicGain.gain.value = this.musicOn ? 0.22 : 0;
          this.sfxGain.gain.value = 0.8;
          this.musicGain.connect(this.master);
          this.sfxGain.connect(this.master);
          this.master.connect(this.ctx.destination);
          this.ready = true;
          this.startMusic();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return true;
      } catch (error) {
        console.warn('Audio could not be initialized:', error);
        return false;
      }
    }
    setMuted(value) {
      this.muted = !!value;
      try { localStorage.setItem('alchemist-muted', this.muted ? '1' : '0'); } catch (_) {}
      if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
    setMusic(value) {
      this.musicOn = !!value;
      try { localStorage.setItem('alchemist-music', this.musicOn ? '1' : '0'); } catch (_) {}
      if (this.musicGain && this.ctx) this.musicGain.gain.setTargetAtTime(this.musicOn ? 0.22 : 0, this.ctx.currentTime, 0.06);
    }
    startMusic() {
      if (this.musicTimer || !this.ctx) return;
      const notes = [293.66, 349.23, 440.00, 523.25, 440.00, 392.00, 349.23, 261.63,
        293.66, 392.00, 493.88, 587.33, 493.88, 440.00, 392.00, 293.66];
      const bass = [146.83, 174.61, 130.81, 196.00];
      const tick = () => {
        if (!this.ctx || !this.musicOn || this.muted || this.ctx.state !== 'running') { this.musicStep++; return; }
        const step = this.musicStep++ % notes.length;
        this.tone(notes[step], 0.43, 'sine', 0.055, this.musicGain, 0.012, 0.25);
        if (step % 4 === 0) {
          const root = bass[(step / 4) % bass.length];
          this.tone(root, 1.45, 'triangle', 0.045, this.musicGain, 0.08, 0.72);
          this.tone(root * 1.5, 1.15, 'sine', 0.018, this.musicGain, 0.09, 0.68);
        }
      };
      tick();
      this.musicTimer = window.setInterval(tick, 430);
    }
    tone(frequency, duration, type = 'sine', volume = 0.15, destination = null, attack = 0.008, decay = 0.18, endFrequency = null) {
      if (!this.ctx || !destination || this.ctx.state !== 'running') return;
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const now = this.ctx.currentTime;
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, frequency), now);
        if (endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration + decay);
        osc.connect(gain);
        gain.connect(destination);
        osc.start(now);
        osc.stop(now + duration + decay + 0.03);
        osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch (_) {} };
      } catch (_) {}
    }
    sfx(name) {
      if (!this.ctx || this.muted || !this.sfxGain) return;
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      const recipes = {
        jump: [[290, .12, 'triangle', .13, 520]],
        double: [[390, .18, 'triangle', .16, 780]],
        coin: [[760, .09, 'sine', .12, 1180], [1120, .08, 'sine', .07, 1480]],
        potion: [[430, .16, 'sawtooth', .1, 150], [690, .13, 'sine', .07, 920]],
        hit: [[180, .18, 'triangle', .18, 66]],
        stomp: [[210, .1, 'square', .12, 80]],
        power: [[440, .18, 'sine', .13, 660], [660, .25, 'sine', .1, 990], [880, .31, 'sine', .07, 1175]],
        dash: [[260, .13, 'sawtooth', .08, 740]],
        checkpoint: [[392, .18, 'sine', .12, 587], [587, .2, 'sine', .1, 784]],
        heal: [[523, .12, 'sine', .13, 659], [659, .15, 'sine', .12, 784], [784, .2, 'sine', .1, 1047]],
        maxhealth: [[392, .16, 'triangle', .12, 523], [587, .2, 'sine', .13, 784], [784, .34, 'sine', .12, 1175]],
        nova: [[180, .32, 'sawtooth', .14, 880], [440, .27, 'sine', .08, 110]],
        boss: [[110, .28, 'sawtooth', .18, 48]],
        win: [[523, .2, 'sine', .1, 784], [659, .22, 'sine', .1, 988], [784, .4, 'sine', .11, 1175]],
        lose: [[330, .25, 'triangle', .12, 220], [220, .4, 'triangle', .1, 110]]
      };
      const recipe = recipes[name];
      if (!recipe) return;
      recipe.forEach((item, index) => window.setTimeout(() => {
        this.tone(item[0], item[1], item[2], item[3], this.sfxGain, 0.008, 0.1, item[4]);
      }, index * 70));
    }
    dispose() {
      if (this.musicTimer) window.clearInterval(this.musicTimer);
      if (this.ctx) this.ctx.close().catch(() => {});
    }
  }
  window.GameAudio = GameAudio;
})();
