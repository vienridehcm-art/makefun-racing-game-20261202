// Synthesised sound, no audio files: an engine hum that follows the speed,
// a scrape hiss, countdown beeps and a finish fanfare, all from WebAudio
// oscillators. Nothing starts until the player first presses a key or taps,
// so browsers never block it.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      // Skid: looped noise through a band-pass, gain driven by drifting.
      const length = context.sampleRate;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1400;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(context.destination);
      noise.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  /** Call from any user gesture; also resumes after a hidden tab. */
  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function beep(frequency, seconds, when, volume) {
    if (!context || muted) return;
    const osc = context.createOscillator();
    osc.type = 'square';
    osc.frequency.value = frequency;
    const gain = context.createGain();
    const start = context.currentTime + when;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Every frame during a race: engine pitch follows speed, hiss follows drift. */
    race(speed, drifting, scraping, racing) {
      if (!context || muted) return;
      const target = racing ? 0.05 + Math.min(0.11, Math.abs(speed) / 4200) : 0;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + Math.abs(speed) * 0.42, context.currentTime, 0.06);
      skidGain.gain.setTargetAtTime(drifting || scraping ? 0.06 : 0, context.currentTime, 0.05);
    },
    count(final) {
      unlock();
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, 0.12);
    },
    lap() {
      beep(660, 0.12, 0, 0.1);
      beep(880, 0.18, 0.12, 0.1);
    },
    pad() {
      beep(990, 0.1, 0, 0.09);
      beep(1320, 0.14, 0.08, 0.09);
    },
    finish() {
      [523, 659, 784, 1047].forEach((note, i) => beep(note, 0.28, i * 0.14, 0.12));
    },
  };
}
