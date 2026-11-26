// All sound is made in code: a gentle tune when you are safe, sparse notes while wandering,
// and a low drone that swells with danger. Starts on the first click (browsers require that).

const SAFE_SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3]; // C major pentatonic
const WILD_SCALE = [220.0, 261.6, 293.7, 329.6, 392.0]; // A minor pentatonic
const UNEASY = [110.0, 130.8, 155.6, 164.8]; // low, with a flattened fifth

export function createAudio() {
  let context = null;
  let master = null;
  let drone = null;
  let muted = false;
  let nextNote = 0;
  let step = 3;
  let safe = 1;
  let threat = 0;

  const note = (frequency, when, length, volume, type = 'triangle') => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + length);
    oscillator.connect(gain).connect(master);
    oscillator.start(when);
    oscillator.stop(when + length + 0.05);
  };

  const start = () => {
    if (context) return;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(context.destination);
    // The danger drone: two slightly detuned low saws through a dark filter.
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    drone = context.createGain();
    drone.gain.value = 0;
    filter.connect(drone).connect(master);
    for (const frequency of [55, 55.7, 82.1]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = frequency;
      oscillator.connect(filter);
      oscillator.start();
    }
    nextNote = context.currentTime + 0.2;
  };

  return {
    start,

    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },

    /** Tell the music how things stand: `isSafe` true/false, `level` threat 0..1. */
    setMood(isSafe, level) {
      safe = isSafe ? 1 : 0;
      threat = level;
    },

    update() {
      if (!context) return;
      const now = context.currentTime;
      drone.gain.setTargetAtTime(safe ? 0 : Math.max(0, threat - 0.15) * 0.9, now, 1.2);
      if (now < nextNote - 0.1) return;
      if (safe) {
        // A wandering tune: step up or down the scale, with a bass note now and then.
        step = Math.max(0, Math.min(SAFE_SCALE.length - 1, step + Math.floor(Math.random() * 5) - 2));
        note(SAFE_SCALE[step], nextNote, 1.1, 0.16);
        if (Math.random() < 0.3) note(SAFE_SCALE[step % 3] / 2, nextNote, 2.2, 0.14, 'sine');
        nextNote += Math.random() < 0.25 ? 0.84 : 0.42;
      } else if (threat < 0.3) {
        note(WILD_SCALE[Math.floor(Math.random() * WILD_SCALE.length)], nextNote, 2.2, 0.09, 'sine');
        nextNote += 1.4 + Math.random() * 1.6;
      } else {
        note(UNEASY[Math.floor(Math.random() * UNEASY.length)], nextNote, 3, 0.1 + threat * 0.1, 'sine');
        nextNote += 2.6 - threat * 1.2 + Math.random();
      }
      if (nextNote < now) nextNote = now + 0.1;
    },

    blip(frequency, volume = 0.1) {
      if (context) note(frequency, context.currentTime, 0.18, volume, 'square');
    },

    /** The sound of reaching safety. */
    chime() {
      if (!context) return;
      [392, 523.3, 659.3].forEach((frequency, i) => note(frequency, context.currentTime + i * 0.12, 1.6, 0.14));
    },
  };
}
