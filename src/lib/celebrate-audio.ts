/** Synthesized celebration: party-popper pop + ascending major-9th chime + warm shimmer. No audio files. */
let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (typeof window === "undefined") return null;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

/** Call from a user gesture (e.g. the claim button) so the later fanfare is allowed to play. */
export function unlockCelebrationAudio() {
  getCtx();
}

export function playCelebration(intensity: "gentle" | "full" = "full") {
  try {
    const ac = getCtx();
    if (!ac) return;
    const t0 = ac.currentTime + 0.02;
    const master = ac.createGain();
    master.gain.value = intensity === "gentle" ? 0.35 : 0.6;
    master.connect(ac.destination);

    // Party-popper pop: short filtered noise burst + low thump
    const len = Math.floor(ac.sampleRate * 0.18);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    const noise = ac.createBufferSource();
    noise.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 0.8;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.9, t0);
    ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
    noise.connect(bp).connect(ng).connect(master);
    noise.start(t0);
    const thump = ac.createOscillator();
    thump.type = "sine";
    thump.frequency.setValueAtTime(180, t0);
    thump.frequency.exponentialRampToValueAtTime(55, t0 + 0.16);
    const tg = ac.createGain();
    tg.gain.setValueAtTime(0.7, t0);
    tg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
    thump.connect(tg).connect(master);
    thump.start(t0); thump.stop(t0 + 0.22);

    // Bright ascending C major 9 arpeggio: C5 E5 G5 B5 D6 (+ C6 sparkle)
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1046.5];
    const bell = ac.createBiquadFilter();
    bell.type = "lowpass"; bell.frequency.value = 6000;
    bell.connect(master);
    notes.forEach((f, i) => {
      const start = t0 + 0.1 + i * 0.085;
      [1, 2.01].forEach((mult, h) => {
        const o = ac.createOscillator();
        o.type = h === 0 ? "triangle" : "sine";
        o.frequency.value = f * mult;
        const g = ac.createGain();
        const peak = h === 0 ? 0.28 : 0.08;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(peak, start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, start + (i >= 4 ? 1.4 : 0.8));
        o.connect(g).connect(bell);
        o.start(start); o.stop(start + 1.5);
      });
    });

    // Warm shimmer chord underneath
    const chordStart = t0 + 0.5;
    [261.63, 329.63, 392.0, 493.88].forEach((f, i) => {
      const o = ac.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      o.detune.value = i % 2 ? 6 : -6;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, chordStart);
      g.gain.exponentialRampToValueAtTime(0.07, chordStart + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, chordStart + 2.2);
      o.connect(g).connect(master);
      o.start(chordStart); o.stop(chordStart + 2.3);
    });
    // High sparkle tail
    for (let i = 0; i < 6; i++) {
      const s = chordStart + 0.2 + i * 0.13;
      const o = ac.createOscillator();
      o.type = "sine";
      o.frequency.value = [2093, 2637, 3136, 2349, 2794, 3520][i];
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.05, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.5);
      o.connect(g).connect(master);
      o.start(s); o.stop(s + 0.55);
    }
  } catch {
    /* audio blocked: stay silent */
  }
}
