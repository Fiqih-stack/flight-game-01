// Sound, all synthesised — no audio files, no network. A low engine hum
// whose pitch follows the throttle, wind noise that rises with speed, a
// chime for a ring and a thud for a touchdown. Silent until the player
// first touches a key or the canvas, as browsers require.
export function makeAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let engine2 = null;
  let engine2Gain = null;
  let wind = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 62;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      // Second voice, an octave up and quiet: it gives the engine a
      // buzz instead of a pure drone.
      engine2 = ctx.createOscillator();
      engine2.type = 'square';
      engine2.frequency.value = 124;
      engine2Gain = ctx.createGain();
      engine2Gain.gain.value = 0;
      engine2.connect(engine2Gain);
      engine2Gain.connect(ctx.destination);
      engine2.start();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      wind = ctx.createBufferSource();
      wind.buffer = buffer;
      wind.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 480;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      wind.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      wind.start();
      return true;
    } catch {
      return false;
    }
  }

  function update(throttle, speed, flying) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    // RPM follows the throttle, and in the air the speed adds a whine.
    const rpm = 52 + throttle * 68 + (flying ? speed * 0.12 : 0);
    engine.frequency.setTargetAtTime(rpm, t, 0.1);
    engine2.frequency.setTargetAtTime(rpm * 2, t, 0.1);
    // On the ground at full throttle the engine ROARS for the takeoff
    // roll; in the air it settles to a cruise hum. The old code held
    // the ground gain at idle whatever the throttle did, so spooling up
    // for takeoff sounded like nothing was happening.
    const g = flying ? 0.04 + throttle * 0.05 : 0.02 + throttle * 0.08;
    engineGain.gain.setTargetAtTime(g, t, 0.2);
    engine2Gain.gain.setTargetAtTime(g * 0.25, t, 0.2);
    windGain.gain.setTargetAtTime(
      flying ? Math.min(0.09, speed * 0.00045) : Math.min(0.05, speed * 0.0004), t, 0.3);
  }

  function blip(freq, dur, type, vol) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch { /* sound is decoration, never fatal */ }
  }

  return {
    ensure,
    update,
    ring() { blip(880, 0.35, 'sine', 0.16); setTimeout(() => blip(1318, 0.4, 'sine', 0.12), 90); },
    land() { blip(90, 0.3, 'triangle', 0.22); },
    crash() { blip(55, 0.7, 'sawtooth', 0.2); },
    toggleMute() {
      muted = !muted;
      // Muting has to silence the continuous sounds too, not just the
      // chimes: update() returns early while muted, so without this the
      // engine hum and wind noise kept droning after M was pressed.
      // Unmuting needs no restore here — the next update() frame sets
      // the gains again from the throttle and speed.
      if (ctx && engineGain) {
        const t = ctx.currentTime;
        engineGain.gain.setTargetAtTime(muted ? 0 : 0.045, t, 0.05);
        if (engine2Gain) engine2Gain.gain.setTargetAtTime(0, t, 0.05);
        windGain.gain.setTargetAtTime(0, t, 0.05);
      }
      return muted;
    },
    isMuted: () => muted,
    // Live gain levels, for the controls test: muting must actually
    // silence the engine and the wind, not just report muted.
    levels: () => ({
      engine: (engineGain ? engineGain.gain.value : 0) + (engine2Gain ? engine2Gain.gain.value : 0),
      wind: windGain ? windGain.gain.value : 0,
    }),
  };
}
