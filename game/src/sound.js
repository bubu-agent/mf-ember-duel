// Sound with no assets: short WebAudio blips, built from oscillators.
// Created lazily on the first user gesture so browsers allow it; every
// call before that is a no-op.
export function createSound() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // A short white-noise buffer, made once, for the fire crackle.
  let noiseBuf = null;
  function noise() {
    const ac = ensure();
    if (!ac) return null;
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  /** Fire crackle: a handful of short filtered noise pops, like paper burning. */
  function crackle() {
    if (muted) return;
    const ac = ensure();
    const buf = noise();
    if (!ac || !buf) return;
    const t0 = ac.currentTime;
    for (let i = 0; i < 9; i += 1) {
      const when = t0 + Math.random() * 0.55;
      const src = ac.createBufferSource();
      src.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1200 + Math.random() * 2200, when);
      bp.Q.setValueAtTime(1.2, when);
      const g = ac.createGain();
      const vol = 0.05 + Math.random() * 0.09;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(vol, when + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05 + Math.random() * 0.06);
      src.connect(bp).connect(g).connect(ac.destination);
      src.start(when, Math.random() * 0.4, 0.15);
      src.stop(when + 0.2);
    }
    // A low thud under the crackle: the card giving way.
    tone(140, 0.18, 'sine', 0.12);
  }

  /** One filtered noise burst: the raw material for the element blips. */
  function noiseBurst(type, freq0, freq1, dur, gain, when = 0) {
    if (muted) return;
    const ac = ensure();
    const buf = noise();
    if (!ac || !buf) return;
    const t0 = ac.currentTime + when;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const flt = ac.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(freq0, t0);
    if (freq1 !== null) flt.frequency.exponentialRampToValueAtTime(Math.max(40, freq1), t0 + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt).connect(g).connect(ac.destination);
    src.start(t0, Math.random() * 0.3, dur + 0.1);
    src.stop(t0 + dur + 0.15);
  }

  /** v5 — one short blip per winning element, when a trick resolves. */
  function fateBlip(element) {
    if (element === 'ember') {
      crackle();
    } else if (element === 'leaf') {
      // Rustle: two quick high swishes + a soft green chime.
      noiseBurst('bandpass', 3400, 2200, 0.16, 0.1);
      noiseBurst('bandpass', 2600, 1800, 0.2, 0.08, 0.09);
      tone(880, 0.14, 'sine', 0.05, 0.05);
    } else if (element === 'stone') {
      // Crack: a low thud under a short sharp snap.
      tone(90, 0.2, 'sine', 0.16);
      noiseBurst('lowpass', 900, 200, 0.12, 0.14, 0.02);
      tone(180, 0.1, 'square', 0.04, 0.02);
    } else if (element === 'tide') {
      // Wash: water sweeping down in pitch, then a soft low swell.
      noiseBurst('lowpass', 1400, 220, 0.5, 0.11);
      tone(220, 0.35, 'sine', 0.06, 0.05);
      tone(165, 0.4, 'sine', 0.05, 0.18);
    }
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    deal() { tone(520, 0.07, 'triangle', 0.08); tone(660, 0.07, 'triangle', 0.06, 0.06); },
    play() { tone(392, 0.09, 'triangle', 0.1); tone(523, 0.12, 'triangle', 0.09, 0.07); },
    flip() { tone(780, 0.06, 'sine', 0.07); },
    burn: crackle,
    fate: fateBlip,
    winTrick() { tone(523, 0.1, 'triangle', 0.1); tone(659, 0.1, 'triangle', 0.1, 0.08); tone(784, 0.16, 'triangle', 0.1, 0.16); },
    loseTrick() { tone(330, 0.12, 'sawtooth', 0.05); tone(262, 0.18, 'sawtooth', 0.05, 0.1); },
    heal() { tone(587, 0.12, 'sine', 0.08); tone(880, 0.18, 'sine', 0.07, 0.09); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.11, i * 0.12)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.09, i * 0.13)); },
  };
}
