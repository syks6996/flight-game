// audio.js — all sound is generated with WebAudio: a twin-prop engine hum,
// wind that rises with speed, and short beeps and thuds. No audio files.

export function createAudio() {
  let ctx = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windGain = null;
  let windFilter = null;
  let started = false;

  function start() {
    if (started) return;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return;
      ctx = new AudioContext();
      started = true;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.value = 55;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 82;
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.35;
      engineOsc1.connect(engineFilter);
      engineOsc2.connect(osc2Gain);
      osc2Gain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc1.start();
      engineOsc2.start();

      // Wind: looped noise through a bandpass.
      const noiseLength = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 700;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      noise.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      noise.start();
    } catch {
      ctx = null;
    }
  }

  function beep(freq, seconds, type = 'sine', volume = 0.18) {
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + seconds);
    } catch { /* sound is decoration, never fatal */ }
  }

  function thud() {
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(90, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.22);
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
    } catch { /* sound is decoration, never fatal */ }
  }

  return {
    start,
    /** Called every frame with the aircraft state. */
    update(state) {
      if (!ctx || !engineGain) return;
      try {
        if (ctx.state === 'suspended') void ctx.resume();
        const throttle = state.throttle;
        const running = !state.onGround || throttle > 0.05;
        engineGain.gain.value = running ? 0.045 + throttle * 0.05 : 0;
        engineOsc1.frequency.value = 48 + throttle * 70 + (state.overspeed ? 22 : 0);
        engineOsc2.frequency.value = 72 + throttle * 105;
        const wind = Math.min(1, state.speed / 78);
        windGain.gain.value = state.onGround ? 0 : 0.02 + wind * 0.09;
        windFilter.frequency.value = 500 + wind * 900;
      } catch { /* sound is decoration, never fatal */ }
    },
    ring() { beep(880, 0.18); setTimeout(() => beep(1318, 0.22), 90); },
    drop() { beep(520, 0.15, 'triangle', 0.22); },
    land() { thud(); beep(660, 0.3, 'sine', 0.12); },
    crash() { thud(); beep(140, 0.5, 'sawtooth', 0.2); },
    complete() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.25), i * 130)); },
  };
}
