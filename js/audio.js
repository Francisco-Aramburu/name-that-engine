/* Name That Engine: audio engine.
 * Web Audio: each clip is decoded once, then any slice (offset, duration) plays with short fades,
 * and an AnalyserNode feeds a 0..1 level for the on-screen tachometer. */
(function () {
  'use strict';

  const FADE = 0.04; // seconds

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.buffers = new Map(); // url -> AudioBuffer
      this.loading = new Map(); // url -> Promise<AudioBuffer>
      this.current = null;      // { src, gain, endsAt, onEnd }
      this.analyser = null;
      this.levelData = null;
      this.listeners = new Set();
      this._raf = null;
    }

    /** Must be called from a user gesture (tap/click/keypress). */
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error('Web Audio is not supported in this browser.');
        // Let iPhone play even when the ring/silent switch is on silent (Safari 16.4+).
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 1024;
        this.levelData = new Float32Array(this.analyser.fftSize);
        this.master.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }

    load(url) {
      if (this.buffers.has(url)) return Promise.resolve(this.buffers.get(url));
      if (this.loading.has(url)) return this.loading.get(url);
      this.unlock();
      const p = fetch(url)
        .then((r) => { if (!r.ok) throw new Error(`Could not load ${url} (HTTP ${r.status})`); return r.arrayBuffer(); })
        // Safari < 14.1 only supports the callback form of decodeAudioData.
        .then((ab) => new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej)))
        .then((buf) => { this.buffers.set(url, buf); this.loading.delete(url); return buf; })
        .catch((err) => { this.loading.delete(url); throw err; });
      this.loading.set(url, p);
      return p;
    }

    duration(url) { const b = this.buffers.get(url); return b ? b.duration : 0; }

    /**
     * Play part of a clip. Resolves when playback ends or is stopped.
     * @param {string} url
     * @param {{offset?: number, duration?: number}} opts
     */
    async play(url, opts = {}) {
      this.unlock();
      const buf = await this.load(url);
      this.stop();
      const offset = Math.max(0, Math.min(opts.offset || 0, Math.max(0, buf.duration - 0.1)));
      const dur = Math.min(opts.duration || buf.duration, buf.duration - offset);
      const t0 = this.ctx.currentTime + 0.02;

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const gain = this.ctx.createGain();
      const level = opts.gain > 0 ? opts.gain : 1; // per-recording playback volume (file itself left untouched)
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(level, t0 + FADE);
      gain.gain.setValueAtTime(level, t0 + Math.max(FADE, dur - FADE));
      gain.gain.linearRampToValueAtTime(0, t0 + dur);
      src.connect(gain).connect(this.master);

      return new Promise((resolve) => {
        const cur = { src, gain, url, resolve, done: false };
        const finish = (reason) => {
          if (cur.done) return;
          cur.done = true;
          if (this.current === cur) this.current = null;
          this._emit({ type: 'end', url, reason });
          resolve(reason);
        };
        cur.finish = finish;
        src.onended = () => finish('ended');
        this.current = cur;
        src.start(t0, offset, dur + 0.01);
        this._emit({ type: 'start', url, offset, duration: dur });
        this._startMeter();
      });
    }

    stop() {
      const cur = this.current;
      if (!cur) return;
      try {
        const now = this.ctx.currentTime;
        cur.gain.gain.cancelScheduledValues(now);
        cur.gain.gain.setValueAtTime(cur.gain.gain.value, now);
        cur.gain.gain.linearRampToValueAtTime(0, now + 0.03);
        cur.src.stop(now + 0.035);
      } catch (e) { /* already stopped */ }
      cur.finish('stopped');
    }

    get playing() { return !!this.current; }

    /** Subscribe to {type:'start'|'end'|'level', ...} events. Returns an unsubscribe function. */
    on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    _emit(ev) { this.listeners.forEach((fn) => { try { fn(ev); } catch (e) { console.error(e); } }); }

    _startMeter() {
      if (this._raf) return;
      const tick = () => {
        let level = 0;
        if (this.analyser && this.current) {
          this.analyser.getFloatTimeDomainData(this.levelData);
          let sum = 0;
          for (let i = 0; i < this.levelData.length; i++) sum += this.levelData[i] * this.levelData[i];
          const rms = Math.sqrt(sum / this.levelData.length);
          level = Math.min(1, rms * 3.2);
        }
        this._emit({ type: 'level', level });
        if (this.current) this._raf = requestAnimationFrame(tick);
        else { this._raf = null; this._emit({ type: 'level', level: 0 }); }
      };
      this._raf = requestAnimationFrame(tick);
    }
  }

  window.NTEAudio = new AudioEngine();
})();
