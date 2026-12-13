/**
 * Physically-inspired Web Audio API sound engine modeled on real-life
 * Sulphur-Crested Cockatoo (Cacatua galerita) vocalizations and foley:
 *   - Raspy dual-syrinx contact call / squawk ("RAARK!")
 *   - Formant-filtered parrot speech mimicry ("Hel-lo!", "Peek-a-boo!", "Pret-ty bird!")
 *   - Authentic content beak-grinding (sleepy/blissful keratin scrapes)
 *   - Soft breathy scritch coos & purr-trills
 *   - Defensive warning hiss (when wings/back/tail are touched)
 *   - Food-specific crunching (seed hull crack, hard nut crunch, crisp apple, juicy mango)
 *   - Water sip, feather ruffle rustle, wing-flap whoosh, brass bell, paper shred
 *   - 3 Snowball-style cockatoo dance tracks (Bounce, Rock, Tropical Samba)
 */
export function createCockatooAudio() {
  let ctx = null;
  let masterGain = null;
  let reverbNode = null;
  let muted = false;
  let danceInterval = null;
  let danceStep = 0;

  function buildRoomImpulse(c) {
    const len = Math.floor(c.sampleRate * 0.42);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const decay = Math.pow(1 - i / len, 2.8);
        d[i] = (Math.random() * 2 - 1) * decay * 0.25;
      }
    }
    const conv = c.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      // Master bus with gentle limiter so authentic cockatoo squawks stay pleasant
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.85;

      reverbNode = buildRoomImpulse(ctx);
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.16;

      masterGain.connect(comp);
      masterGain.connect(reverbNode);
      reverbNode.connect(wetGain);
      wetGain.connect(comp);
      comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function createNoiseBuffer(c, durationSec) {
    const len = Math.max(64, Math.floor(c.sampleRate * durationSec));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  /**
   * Soft, warm, breathy scritch coo & affectionate purr-trill when petted on head/cheeks.
   */
  function playCoo() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    const harm = c.createOscillator();
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();

    const f0 = 460 + Math.random() * 110;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.32, now + 0.13);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.86, now + 0.34);

    harm.type = 'triangle';
    harm.frequency.setValueAtTime(f0 * 1.99, now);
    harm.frequency.exponentialRampToValueAtTime(f0 * 2.55, now + 0.13);
    harm.frequency.exponentialRampToValueAtTime(f0 * 1.72, now + 0.34);

    const harmGain = c.createGain();
    harmGain.gain.value = 0.24;

    // Warm syrinx purr modulation
    lfo.frequency.value = 24 + Math.random() * 6;
    lfoGain.gain.value = 16;
    lfo.connect(lfoGain).connect(osc.frequency);

    filter.type = 'lowpass';
    filter.frequency.value = 1800;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.055);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(filter);
    harm.connect(harmGain).connect(filter);
    filter.connect(gain).connect(masterGain);

    osc.start(now);
    harm.start(now);
    lfo.start(now);
    osc.stop(now + 0.38);
    harm.stop(now + 0.38);
    lfo.stop(now + 0.38);
  }

  /**
   * Authentic real-life cockatoo content BEAK GRINDING!
   * Dry rhythmic scraping/clicking sounds parrots make when blissful, safe, or sleepy.
   */
  function playBeakGrind() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;

    const clicks = 3 + Math.floor(Math.random() * 2);
    for (let k = 0; k < clicks; k++) {
      const t0 = now + k * (0.14 + Math.random() * 0.05);
      const dur = 0.055 + Math.random() * 0.025;
      const src = c.createBufferSource();
      src.buffer = createNoiseBuffer(c, dur);

      // Dry keratin resonance
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600 + Math.random() * 700, t0);
      bp.frequency.exponentialRampToValueAtTime(2700 + Math.random() * 500, t0 + dur);
      bp.Q.value = 4.2;

      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.085, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      src.connect(bp).connect(g).connect(masterGain);
      src.start(t0);
    }
  }

  /**
   * Bright playful cockatoo chirp & ascending whistle-trill.
   */
  function playHappyChirp() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;

    const notes = Math.random() > 0.4 ? 2 : 1;
    for (let n = 0; n < notes; n++) {
      const t0 = now + n * 0.13;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'triangle';
      const base = 1080 + Math.random() * 320 + n * 240;
      osc.frequency.setValueAtTime(base, t0);
      osc.frequency.exponentialRampToValueAtTime(base * 1.52, t0 + 0.065);
      osc.frequency.exponentialRampToValueAtTime(base * 1.18, t0 + 0.14);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);

      osc.connect(gain).connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.17);
    }
  }

  /**
   * Iconic Sulphur-Crested Cockatoo raspy harmonic contact call ("RAARK!").
   * Dual detuned syrinx oscillators + 42Hz roughness FM + twin vocal-tract formants + breath grit.
   */
  function playSquawk(intensity = 1.0) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const dur = 0.28 + Math.random() * 0.12;

    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    const gritLfo = c.createOscillator();
    const gritGain = c.createGain();

    const base = 540 + Math.random() * 120;
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(base, now);
    osc1.frequency.exponentialRampToValueAtTime(base * 1.58, now + dur * 0.34);
    osc1.frequency.exponentialRampToValueAtTime(base * 0.78, now + dur);

    osc2.frequency.setValueAtTime(base * 1.035, now);
    osc2.frequency.exponentialRampToValueAtTime(base * 1.64, now + dur * 0.34);
    osc2.frequency.exponentialRampToValueAtTime(base * 0.80, now + dur);

    // Raspy avian syrinx roughness
    gritLfo.frequency.value = 46 + Math.random() * 14;
    gritGain.gain.value = 42;
    gritLfo.connect(gritGain);
    gritGain.connect(osc1.frequency);

    // Twin cockatoo vocal-tract formants (nasal reediness!)
    const f1 = c.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(1250, now);
    f1.frequency.exponentialRampToValueAtTime(1850, now + dur * 0.38);
    f1.frequency.exponentialRampToValueAtTime(1100, now + dur);
    f1.Q.value = 3.6;

    const f2 = c.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(2550, now);
    f2.frequency.exponentialRampToValueAtTime(3250, now + dur * 0.35);
    f2.Q.value = 4.5;

    // Breathy air grit blended into the call
    const noise = c.createBufferSource();
    noise.buffer = createNoiseBuffer(c, dur);
    const nGain = c.createGain();
    nGain.gain.value = 0.22;

    const env = c.createGain();
    const peak = 0.13 * Math.min(1.2, intensity);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.022);
    env.gain.setValueAtTime(peak * 0.9, now + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc1.connect(f1);
    osc2.connect(f1);
    osc1.connect(f2);
    noise.connect(nGain).connect(f2);
    f1.connect(env);
    f2.connect(env);
    env.connect(masterGain);

    osc1.start(now);
    osc2.start(now);
    gritLfo.start(now);
    noise.start(now);
    osc1.stop(now + dur + 0.03);
    osc2.stop(now + dur + 0.03);
    gritLfo.stop(now + dur + 0.03);
  }

  /**
   * Authentic Sulphur-Crested Cockatoo speech mimicry ("Hel-lo!", "Peek-a-boo!", "Pret-ty bird!")
   * Uses pitched parrot-timbre formant syllables so it sounds charmingly like a talking cockatoo!
   */
  function playCockatooPhrase(phrase = 'hello') {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;

    const templates = {
      hello: [
        { t: 0.0, d: 0.14, f0: 560, f1: 720, F1: 900, F2: 1950 }, // "Hel-"
        { t: 0.16, d: 0.28, f0: 840, f1: 680, F1: 650, F2: 1200 }, // "-LO!"
      ],
      peekaboo: [
        { t: 0.0, d: 0.12, f0: 980, f1: 1120, F1: 520, F2: 2400 }, // "Peek-"
        { t: 0.13, d: 0.09, f0: 820, f1: 860, F1: 900, F2: 1650 }, // "-a-"
        { t: 0.24, d: 0.28, f0: 1180, f1: 760, F1: 540, F2: 1050 }, // "-BOO!"
      ],
      pretty: [
        { t: 0.0, d: 0.11, f0: 780, f1: 960, F1: 650, F2: 2100 }, // "Pret-"
        { t: 0.12, d: 0.10, f0: 1040, f1: 920, F1: 500, F2: 2450 }, // "-ty"
        { t: 0.26, d: 0.24, f0: 740, f1: 620, F1: 820, F2: 1550 }, // "bird!"
      ],
    };

    const syls = templates[phrase] || templates.hello;
    for (const s of syls) {
      const t0 = now + s.t;
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(s.f0, t0);
      osc.frequency.exponentialRampToValueAtTime(s.f1, t0 + s.d);

      const bp1 = c.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.value = s.F1;
      bp1.Q.value = 5.0;

      const bp2 = c.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.value = s.F2;
      bp2.Q.value = 6.0;

      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + s.d);

      osc.connect(bp1).connect(g);
      osc.connect(bp2).connect(g);
      g.connect(masterGain);

      osc.start(t0);
      osc.stop(t0 + s.d + 0.02);
    }
  }

  /**
   * Real-life cockatoo defensive warning HISS (when touched on tail/wings/back or startled).
   */
  function playWarningHiss() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const dur = 0.28;

    const src = c.createBufferSource();
    src.buffer = createNoiseBuffer(c, dur);

    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2600, now);
    bp.frequency.exponentialRampToValueAtTime(3600, now + 0.08);
    bp.frequency.exponentialRampToValueAtTime(1900, now + dur);
    bp.Q.value = 1.6;

    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp).connect(g).connect(masterGain);
    src.start(now);
  }

  /**
   * Treat-specific eating foley (sunflower seed crack, hard almond/walnut crunch, crisp apple, juicy mango).
   */
  function playCrunch(treatType = 'sunflower') {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;

    const isNut = treatType === 'almond' || treatType === 'walnut';
    const isSoft = treatType === 'mango';
    const dur = isNut ? 0.13 : isSoft ? 0.08 : 0.095;

    const src = c.createBufferSource();
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const p = i / len;
      const env = isNut
        ? Math.pow(1 - p, 1.3) * (0.65 + 0.35 * Math.sin(p * 42))
        : Math.pow(1 - p, 2.0);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    src.buffer = buf;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isNut
      ? 1450 + Math.random() * 600
      : isSoft
      ? 950 + Math.random() * 400
      : 2200 + Math.random() * 900;
    filter.Q.value = isNut ? 1.1 : isSoft ? 2.2 : 1.5;

    const g = c.createGain();
    g.gain.value = isNut ? 0.24 : isSoft ? 0.12 : 0.18;

    src.connect(filter).connect(g).connect(masterGain);
    src.start(now);

    // Extra sharp hull-snap pop for sunflower seeds & walnuts!
    if (treatType === 'sunflower' || isNut) {
      const snap = c.createOscillator();
      const sg = c.createGain();
      snap.type = 'triangle';
      snap.frequency.setValueAtTime(isNut ? 420 : 880, now);
      snap.frequency.exponentialRampToValueAtTime(140, now + 0.032);
      sg.gain.setValueAtTime(isNut ? 0.14 : 0.09, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      snap.connect(sg).connect(masterGain);
      snap.start(now);
      snap.stop(now + 0.04);
    }
  }

  function playWaterSip() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.16;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480 + i * 120, t0);
      osc.frequency.exponentialRampToValueAtTime(980 + i * 160, t0 + 0.07);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.08, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.085);
      osc.connect(g).connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.09);
    }
  }

  /**
   * Soft feathery rustle when ruffling powder-down feathers!
   */
  function playFeatherRuffle() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    for (let i = 0; i < 4; i++) {
      const t0 = now + i * 0.07;
      const src = c.createBufferSource();
      src.buffer = createNoiseBuffer(c, 0.09);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100 + i * 240;
      bp.Q.value = 0.9;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.085);
      src.connect(bp).connect(g).connect(masterGain);
      src.start(t0);
    }
  }

  /**
   * Soft whooshing wing flap ("Big Wings!" or excited greeting).
   */
  function playWingFlap() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.17;
      const src = c.createBufferSource();
      src.buffer = createNoiseBuffer(c, 0.16);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, t0);
      lp.frequency.exponentialRampToValueAtTime(220, t0 + 0.15);
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.155);
      src.connect(lp).connect(g).connect(masterGain);
      src.start(t0);
    }
  }

  function playBellChime() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const partials = [
      { freq: 1760, amp: 0.11, decay: 0.95 },
      { freq: 3520, amp: 0.06, decay: 0.68 },
      { freq: 5260, amp: 0.032, decay: 0.45 },
    ];
    for (const p of partials) {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = p.freq * (0.985 + Math.random() * 0.03);
      g.gain.setValueAtTime(p.amp, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + p.decay);
      osc.connect(g).connect(masterGain);
      osc.start(now);
      osc.stop(now + p.decay + 0.02);
    }
  }

  function playToyPop() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.065);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g).connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * Subtle dry wooden claw-tap on eucalyptus bark as Sunny sidesteps across the perch!
   */
  function playPerchStep() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = createNoiseBuffer(c, 0.028);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1150 + Math.random() * 450;
    bp.Q.value = 2.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
    src.connect(bp).connect(g).connect(masterGain);
    src.start(now);
  }

  /**
   * Iconic wild Sulphur-Crested Cockatoo rising-falling excited screech
   * (inspired by wild cockatoo calls & triumphant headbanging climax!).
   */
  function playWildScreech() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const dur = 0.44;
    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    const fm = c.createOscillator();
    const fmG = c.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(680, now);
    osc1.frequency.exponentialRampToValueAtTime(1240, now + 0.14);
    osc1.frequency.exponentialRampToValueAtTime(760, now + dur);
    osc2.frequency.setValueAtTime(710, now);
    osc2.frequency.exponentialRampToValueAtTime(1295, now + 0.14);
    osc2.frequency.exponentialRampToValueAtTime(790, now + dur);

    fm.frequency.value = 54;
    fmG.gain.value = 65;
    fm.connect(fmG).connect(osc1.frequency);

    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.frequency.exponentialRampToValueAtTime(2450, now + 0.16);
    bp.frequency.exponentialRampToValueAtTime(1350, now + dur);
    bp.Q.value = 3.2;

    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.135, now + 0.025);
    g.gain.setValueAtTime(0.115, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(g).connect(masterGain);
    osc1.start(now);
    osc2.start(now);
    fm.start(now);
    osc1.stop(now + dur + 0.03);
    osc2.stop(now + dur + 0.03);
    fm.stop(now + dur + 0.03);
  }

  const DANCE_TRACKS = {
    // 110 BPM funky E-minor disco-rock groove inspired by Snowball's legendary
    // "Another One Bites the Dust" performance! (16th-note grid = 16 steps/bar)
    bitesTheDust: {
      bpm: 110,
      subdivision: 4, // 16th-note steps for authentic funky syncopation!
    },
    // 144 BPM heavy metal headbanger groove (inspired by Buster's wide-winged headbang!)
    metal: {
      bpm: 144,
      subdivision: 4,
    },
    bounce: {
      bpm: 126,
      subdivision: 2,
      notes: [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33],
      wave: 'triangle',
    },
    samba: {
      bpm: 118,
      subdivision: 2,
      notes: [587.33, 739.99, 880.0, 739.99, 987.77, 880.0, 739.99, 659.25],
      wave: 'sine',
    },
  };

  function playKick(c, now, amp = 0.22, fStart = 150) {
    const kick = c.createOscillator();
    const kg = c.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(fStart, now);
    kick.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    kg.gain.setValueAtTime(amp, now);
    kg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    kick.connect(kg).connect(masterGain);
    kick.start(now);
    kick.stop(now + 0.15);
  }

  function playSnareClap(c, now, amp = 0.11) {
    const src = c.createBufferSource();
    src.buffer = createNoiseBuffer(c, 0.12);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 1.1;
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
    src.connect(bp).connect(g).connect(masterGain);
    src.start(now);

    const body = c.createOscillator();
    const bg = c.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, now);
    body.frequency.exponentialRampToValueAtTime(110, now + 0.055);
    bg.gain.setValueAtTime(amp * 0.7, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    body.connect(bg).connect(masterGain);
    body.start(now);
    body.stop(now + 0.07);
  }

  function playHiHat(c, now, amp = 0.036, open = false) {
    const dur = open ? 0.12 : 0.038;
    const sh = c.createBufferSource();
    sh.buffer = createNoiseBuffer(c, dur);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6400;
    const sg = c.createGain();
    sg.gain.setValueAtTime(amp, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    sh.connect(hp).connect(sg).connect(masterGain);
    sh.start(now);
  }

  function playFunkBass(c, now, freq, dur = 0.14, amp = 0.18) {
    const osc = c.createOscillator();
    const sub = c.createOscillator();
    const lp = c.createBiquadFilter();
    const g = c.createGain();
    osc.type = 'sawtooth';
    sub.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    sub.frequency.setValueAtTime(freq, now);
    // Punchy muted electric bass pluck filter envelope!
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(980, now);
    lp.frequency.exponentialRampToValueAtTime(240, now + dur);
    lp.Q.value = 2.4;

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.008);
    g.gain.setValueAtTime(amp * 0.82, now + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(lp);
    sub.connect(lp);
    lp.connect(g).connect(masterGain);
    osc.start(now);
    sub.start(now);
    osc.stop(now + dur + 0.02);
    sub.stop(now + dur + 0.02);
  }

  function playGuitarChank(c, now, freqs, dur = 0.09, amp = 0.06, distorted = false) {
    const lp = c.createBiquadFilter();
    lp.type = distorted ? 'lowpass' : 'bandpass';
    lp.frequency.value = distorted ? 1750 : 1450;
    lp.Q.value = distorted ? 1.4 : 1.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    lp.connect(g).connect(masterGain);

    for (const f of freqs) {
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.connect(lp);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  function startDanceBeat(style = 'bitesTheDust', onBeat = null) {
    stopDanceBeat();
    ensureCtx();
    danceStep = 0;
    const track = DANCE_TRACKS[style] || DANCE_TRACKS.bitesTheDust;
    const sub = track.subdivision || 2;
    const stepMs = Math.round((60 / track.bpm / sub) * 1000);

    // 32-step (2-bar, 16th-note) iconic funky E-minor bassline pattern ("Bites the Dust" groove!)
    // Bar 1: "BUM (0) ... BUM (4) ... BUM (8) ... ba-da-BUM (13,14,15)"
    // Bar 2: "BUM (16) - (18) G - E (20) - A (22) ..."
    const E1 = 41.20;
    const G1 = 49.00;
    const A1 = 55.00;
    const B1 = 61.74;
    const BITES_BASS = {
      0: [E1, 0.16, 0.21],
      4: [E1, 0.16, 0.21],
      8: [E1, 0.16, 0.21],
      13: [E1, 0.08, 0.17],
      14: [E1, 0.08, 0.17],
      16: [E1, 0.16, 0.22],
      19: [G1, 0.10, 0.19],
      20: [E1, 0.11, 0.19],
      22: [A1, 0.18, 0.21],
      28: [E1, 0.10, 0.16],
      30: [B1 * 0.5, 0.10, 0.14],
    };

    // Heavy metal E-minor chug riff (16-step bar at 144 BPM!)
    const METAL_RIFF = {
      0: [82.41, 123.47, 164.81],
      2: [82.41, 123.47],
      3: [82.41, 123.47],
      4: [98.0, 146.83, 196.0],
      6: [82.41, 123.47],
      8: [110.0, 164.81, 220.0],
      10: [98.0, 146.83],
      12: [82.41, 123.47, 164.81],
      14: [73.42, 110.0],
    };

    danceInterval = window.setInterval(() => {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;

      if (style === 'bitesTheDust') {
        const s32 = danceStep % 32;
        const s16 = danceStep % 16;
        // Punchy four-on-the-floor disco-rock kick on every quarter beat (0, 4, 8, 12)
        if (s16 % 4 === 0) {
          playKick(c, now, 0.24, 155);
          if (typeof onBeat === 'function') onBeat(Math.floor(danceStep / 4));
        }
        // Crisp snare + handclap on beats 2 & 4 (steps 4 & 12)
        if (s16 === 4 || s16 === 12) {
          playSnareClap(c, now, 0.125);
        }
        // Funky 8th-note hi-hat with open accent on step 14
        if (s16 % 2 === 0) {
          playHiHat(c, now, s16 % 4 === 2 ? 0.048 : 0.028, s16 === 14);
        }
        // Iconic syncopated E-minor bass riff!
        const bassNote = BITES_BASS[s32];
        if (bassNote) {
          playFunkBass(c, now, bassNote[0], bassNote[1], bassNote[2]);
          // Subtle octave harmonic punch so bass reads clearly on laptop speakers too!
          playFunkBass(c, now, bassNote[0] * 2.0, bassNote[1] * 0.85, bassNote[2] * 0.48);
        }
        // Percussive funk guitar scratch-chanks on offbeats in bar 2!
        if (s32 === 18 || s32 === 22 || s32 === 26 || s32 === 30) {
          playGuitarChank(c, now, [329.63, 392.0, 493.88], 0.075, 0.048, false);
        }
      } else if (style === 'metal') {
        const s16 = danceStep % 16;
        if (s16 % 4 === 0) {
          playKick(c, now, 0.24, 140);
          if (typeof onBeat === 'function') onBeat(Math.floor(danceStep / 4));
        } else if (s16 === 2 || s16 === 10 || s16 === 14) {
          playKick(c, now, 0.17, 130); // Double-kick metal gallops!
        }
        if (s16 === 4 || s16 === 12) {
          playSnareClap(c, now, 0.14);
        }
        if (s16 % 2 === 0) {
          playHiHat(c, now, 0.04, s16 === 12);
        }
        const riff = METAL_RIFF[s16];
        if (riff) {
          playGuitarChank(c, now, riff, 0.14, 0.085, true);
          playFunkBass(c, now, riff[0] * 0.5, 0.13, 0.15);
        }
      } else {
        if (danceStep % 2 === 0) {
          playKick(c, now, 0.16, danceStep % 4 === 0 ? 155 : 215);
          if (typeof onBeat === 'function') onBeat(danceStep / 2);
        } else {
          playHiHat(c, now, 0.035, false);
        }
        const osc = c.createOscillator();
        const filter = c.createBiquadFilter();
        const g = c.createGain();
        osc.type = track.wave;
        osc.frequency.value = track.notes[danceStep % track.notes.length];
        filter.type = 'lowpass';
        filter.frequency.value = 2600;
        g.gain.setValueAtTime(0.085, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.connect(filter).connect(g).connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.19);
      }

      danceStep++;
    }, stepMs);

    return track.bpm;
  }

  function stopDanceBeat() {
    if (danceInterval !== null) {
      clearInterval(danceInterval);
      danceInterval = null;
    }
  }

  function setMuted(val) {
    muted = Boolean(val);
    if (muted) stopDanceBeat();
  }

  function isMuted() {
    return muted;
  }

  return {
    playCoo,
    playBeakGrind,
    playHappyChirp,
    playSquawk,
    playCockatooPhrase,
    playWarningHiss,
    playCrunch,
    playWaterSip,
    playFeatherRuffle,
    playWingFlap,
    playBellChime,
    playToyPop,
    playPerchStep,
    playWildScreech,
    startDanceBeat,
    stopDanceBeat,
    setMuted,
    isMuted,
  };
}
