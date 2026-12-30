import type { SoundPadId } from '../types/dj';

/**
 * Generates a warm, natural stereo room/hall reverb impulse response.
 */
export function createReverbImpulse(ctx: AudioContext, duration = 1.65, decay = 3.1): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * duration);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < length; i++) {
      // Slightly darkened pink-ish tail so reverb sounds warm & natural, never fizzy
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      const env = Math.pow(1 - i / length, decay);
      channelData[i] = last * env * 2.1;
    }
  }
  return impulse;
}

/**
 * Creates a smooth pink-tinted noise buffer for natural hi-hats, crowd, risers, snare, and clap.
 */
export function createNoiseBuffer(ctx: AudioContext, duration = 2.0): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    // Blend pink + crisp white so percussion stays natural yet snappy
    data[i] = (b0 + b1 + b2) * 1.45 + white * 0.38;
  }
  return buffer;
}

/**
 * Extracts normalized waveform peak array from an AudioBuffer for fast canvas rendering.
 */
export function extractWaveform(buffer: AudioBuffer, bars = 160): number[] {
  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / bars));
  const peaks: number[] = new Array(bars);
  let maxPeak = 0.01;
  for (let i = 0; i < bars; i++) {
    let peak = 0;
    const start = i * step;
    const end = Math.min(data.length, start + step);
    for (let j = start; j < end; j += Math.max(1, Math.floor(step / 56))) {
      const v = Math.abs(data[j]);
      if (v > peak) peak = v;
    }
    peaks[i] = peak;
    if (peak > maxPeak) maxPeak = peak;
  }
  return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
}

/**
 * Synthesizes clean, warm, natural studio-grade DJ sound effects & drums.
 * Tuned to be punchy and authentic without harsh buzzing.
 */
export function triggerSynthesizedPad(
  ctx: AudioContext,
  destination: AudioNode,
  noiseBuffer: AudioBuffer,
  id: SoundPadId,
  velocity = 1
): () => void {
  const now = ctx.currentTime;
  const activeNodes: AudioScheduledSourceNode[] = [];
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(Math.max(0.05, velocity), now);
  masterGain.connect(destination);

  const register = <T extends AudioScheduledSourceNode>(node: T): T => {
    activeNodes.push(node);
    return node;
  };

  switch (id) {
    case 'airhorn': {
      // Classic warm brass club horn (smooth triple hit, filtered cleanly so it never sounds shrill)
      const hits = [
        { t: 0, d: 0.13, g: 0.25 },
        { t: 0.16, d: 0.13, g: 0.26 },
        { t: 0.32, d: 0.56, g: 0.28 },
      ];
      const freqs = [293.66, 369.99, 440.0, 587.33]; // D major horn chord
      hits.forEach((h) => {
        const start = now + h.t;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2200, start);
        filter.frequency.exponentialRampToValueAtTime(1150, start + h.d);
        filter.Q.value = 1.6;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(h.g, start + 0.016);
        env.gain.setValueAtTime(h.g * 0.9, start + h.d * 0.68);
        env.gain.exponentialRampToValueAtTime(0.0001, start + h.d);

        filter.connect(env);
        env.connect(masterGain);

        freqs.forEach((f, idx) => {
          const osc = register(ctx.createOscillator());
          osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
          osc.frequency.setValueAtTime(f, start);
          osc.detune.setValueAtTime((idx - 1.5) * 6, start);
          osc.connect(filter);
          osc.start(start);
          osc.stop(start + h.d + 0.03);
        });
      });
      break;
    }

    case 'siren': {
      // Warm analog dub siren (silky triangle wobble)
      const dur = 1.25;
      const osc = register(ctx.createOscillator());
      const lfo = register(ctx.createOscillator());
      const lfoGain = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.55);
      osc.frequency.exponentialRampToValueAtTime(420, now + dur);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(6.2, now);
      lfoGain.gain.setValueAtTime(115, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1750, now);
      lp.Q.value = 1.2;

      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.42, now + 0.05);
      env.gain.setValueAtTime(0.36, now + dur - 0.25);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(lp);
      lp.connect(env);
      env.connect(masterGain);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + dur + 0.04);
      lfo.stop(now + dur + 0.04);
      break;
    }

    case 'bassdrop': {
      // Smooth, deep, clean 808 club sub-bass drop
      const dur = 1.45;
      const osc = register(ctx.createOscillator());
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(32, now + dur);

      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.95, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);

      const punch = register(ctx.createOscillator());
      const pEnv = ctx.createGain();
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(190, now);
      punch.frequency.exponentialRampToValueAtTime(58, now + 0.09);
      pEnv.gain.setValueAtTime(0.32, now);
      pEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      osc.connect(env);
      env.connect(masterGain);
      punch.connect(pEnv);
      pEnv.connect(masterGain);
      osc.start(now);
      punch.start(now);
      osc.stop(now + dur + 0.04);
      punch.stop(now + 0.13);
      break;
    }

    case 'scratch': {
      // Natural warm vinyl finger scratch ("wiki-wiki")
      const strokes = [
        { t: 0, d: 0.085, f0: 290, f1: 980 },
        { t: 0.095, d: 0.075, f0: 940, f1: 260 },
        { t: 0.18, d: 0.09, f0: 320, f1: 1120 },
        { t: 0.28, d: 0.11, f0: 1050, f1: 230 },
      ];
      strokes.forEach((s) => {
        const start = now + s.t;
        const osc = register(ctx.createOscillator());
        const nSrc = register(ctx.createBufferSource());
        nSrc.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 2.0;
        bp.frequency.setValueAtTime(s.f0, start);
        bp.frequency.exponentialRampToValueAtTime(s.f1, start + s.d);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(s.f0 * 0.48, start);
        osc.frequency.exponentialRampToValueAtTime(s.f1 * 0.48, start + s.d);

        const nGain = ctx.createGain();
        nGain.gain.value = 0.22;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, start);
        env.gain.linearRampToValueAtTime(0.46, start + 0.014);
        env.gain.setValueAtTime(0.38, start + s.d * 0.65);
        env.gain.exponentialRampToValueAtTime(0.001, start + s.d);

        osc.connect(bp);
        nSrc.connect(nGain);
        nGain.connect(bp);
        bp.connect(env);
        env.connect(masterGain);
        osc.start(start);
        nSrc.start(start);
        osc.stop(start + s.d + 0.02);
        nSrc.stop(start + s.d + 0.02);
      });
      break;
    }

    case 'riser': {
      // Smooth musical build-up sweep
      const dur = 1.65;
      const noise = register(ctx.createBufferSource());
      noise.buffer = noiseBuffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(240, now);
      filter.frequency.exponentialRampToValueAtTime(4200, now + dur);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.008, now);
      env.gain.exponentialRampToValueAtTime(0.48, now + dur * 0.9);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);

      const shimmer = register(ctx.createOscillator());
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(196, now);
      shimmer.frequency.exponentialRampToValueAtTime(587.33, now + dur);
      const sEnv = ctx.createGain();
      sEnv.gain.setValueAtTime(0.005, now);
      sEnv.gain.exponentialRampToValueAtTime(0.16, now + dur * 0.9);
      sEnv.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(env);
      env.connect(masterGain);
      shimmer.connect(sEnv);
      sEnv.connect(masterGain);
      noise.start(now);
      shimmer.start(now);
      noise.stop(now + dur + 0.04);
      shimmer.stop(now + dur + 0.04);
      break;
    }

    case 'laser': {
      // Clean punchy club laser sweep
      const dur = 0.28;
      const osc = register(ctx.createOscillator());
      const env = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2100, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + dur);

      const osc2 = register(ctx.createOscillator());
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1400, now);
      osc2.frequency.exponentialRampToValueAtTime(95, now + dur);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3600, now);
      lp.frequency.exponentialRampToValueAtTime(380, now + dur);

      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.45, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(lp);
      osc2.connect(lp);
      lp.connect(env);
      env.connect(masterGain);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + dur + 0.02);
      osc2.stop(now + dur + 0.02);
      break;
    }

    case 'cheer': {
      // Natural warm crowd applause & cheer swell
      const dur = 1.55;
      const bands = [
        { freq: 620, q: 1.0, g: 0.34 },
        { freq: 1280, q: 1.3, g: 0.25 },
        { freq: 2100, q: 1.5, g: 0.16 },
      ];
      bands.forEach((b, idx) => {
        const src = register(ctx.createBufferSource());
        src.buffer = noiseBuffer;
        src.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(b.freq * 0.92, now);
        bp.frequency.linearRampToValueAtTime(b.freq * 1.1, now + 0.55);
        bp.frequency.linearRampToValueAtTime(b.freq * 0.95, now + dur);
        bp.Q.value = b.q;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(b.g, now + 0.25 + idx * 0.05);
        env.gain.setValueAtTime(b.g * 0.85, now + 0.85);
        env.gain.exponentialRampToValueAtTime(0.001, now + dur);

        src.connect(bp);
        bp.connect(env);
        env.connect(masterGain);
        src.start(now, idx * 0.22);
        src.stop(now + dur + 0.04);
      });
      break;
    }

    case 'spinback': {
      // Smooth turntable wheel-up rewind
      const dur = 0.72;
      const osc = register(ctx.createOscillator());
      const nSrc = register(ctx.createBufferSource());
      nSrc.buffer = noiseBuffer;
      nSrc.loop = true;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(1650, now + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(420, now + dur);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(280, now);
      bp.frequency.exponentialRampToValueAtTime(3200, now + dur * 0.45);
      bp.frequency.exponentialRampToValueAtTime(520, now + dur);

      const nGain = ctx.createGain();
      nGain.gain.value = 0.28;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.42, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(bp);
      nSrc.connect(nGain);
      nGain.connect(bp);
      bp.connect(env);
      env.connect(masterGain);
      osc.start(now);
      nSrc.start(now);
      osc.stop(now + dur + 0.02);
      nSrc.stop(now + dur + 0.02);
      break;
    }

    case 'kick': {
      // Warm, round, punchy club kick
      const osc = register(ctx.createOscillator());
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.075);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.28);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.95, now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

      const click = register(ctx.createOscillator());
      const cEnv = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(980, now);
      click.frequency.exponentialRampToValueAtTime(180, now + 0.015);
      cEnv.gain.setValueAtTime(0.28, now);
      cEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.018);

      osc.connect(env);
      env.connect(masterGain);
      click.connect(cEnv);
      cEnv.connect(masterGain);
      osc.start(now);
      click.start(now);
      osc.stop(now + 0.34);
      click.stop(now + 0.025);
      break;
    }

    case 'snare': {
      // Crisp, warm acoustic-feel snare
      const noise = register(ctx.createBufferSource());
      noise.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now);
      bp.Q.value = 0.85;
      const nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.62, now);
      nEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      const body = register(ctx.createOscillator());
      body.type = 'triangle';
      body.frequency.setValueAtTime(195, now);
      body.frequency.exponentialRampToValueAtTime(115, now + 0.08);
      const bEnv = ctx.createGain();
      bEnv.gain.setValueAtTime(0.55, now);
      bEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      noise.connect(bp);
      bp.connect(nEnv);
      nEnv.connect(masterGain);
      body.connect(bEnv);
      bEnv.connect(masterGain);
      noise.start(now);
      body.start(now);
      noise.stop(now + 0.19);
      body.stop(now + 0.12);
      break;
    }

    case 'clap': {
      // Warm handclap (human staggered bursts)
      [0, 0.012, 0.024, 0.036].forEach((b, i) => {
        const src = register(ctx.createBufferSource());
        src.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1280;
        bp.Q.value = 1.4;
        const env = ctx.createGain();
        const t = now + b;
        const isLast = i === 3;
        env.gain.setValueAtTime(0.56, t);
        env.gain.exponentialRampToValueAtTime(0.001, t + (isLast ? 0.19 : 0.018));
        src.connect(bp);
        bp.connect(env);
        env.connect(masterGain);
        src.start(t);
        src.stop(t + (isLast ? 0.21 : 0.025));
      });
      break;
    }

    case 'hihat': {
      // Clean tight closed hi-hat
      const src = register(ctx.createBufferSource());
      src.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6600;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.42, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      src.connect(hp);
      hp.connect(env);
      env.connect(masterGain);
      src.start(now);
      src.stop(now + 0.065);
      break;
    }

    case 'openhat': {
      // Soft shimmering open hi-hat
      const src = register(ctx.createBufferSource());
      src.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5900;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.38, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      src.connect(hp);
      hp.connect(env);
      env.connect(masterGain);
      src.start(now);
      src.stop(now + 0.3);
      break;
    }

    case 'dhol': {
      // Authentic warm wooden Desi Dhol (bayan boom + crisp dayan rim)
      const low = register(ctx.createOscillator());
      const lEnv = ctx.createGain();
      low.type = 'sine';
      low.frequency.setValueAtTime(142, now);
      low.frequency.exponentialRampToValueAtTime(86, now + 0.14);
      low.frequency.exponentialRampToValueAtTime(72, now + 0.32);
      lEnv.gain.setValueAtTime(0.001, now);
      lEnv.gain.linearRampToValueAtTime(0.92, now + 0.007);
      lEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      const mid = register(ctx.createOscillator());
      const mEnv = ctx.createGain();
      mid.type = 'triangle';
      mid.frequency.setValueAtTime(380, now);
      mid.frequency.exponentialRampToValueAtTime(195, now + 0.09);
      mEnv.gain.setValueAtTime(0.42, now);
      mEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      const slap = register(ctx.createBufferSource());
      slap.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1650;
      bp.Q.value = 2.0;
      const sEnv = ctx.createGain();
      sEnv.gain.setValueAtTime(0.28, now);
      sEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

      low.connect(lEnv);
      lEnv.connect(masterGain);
      mid.connect(mEnv);
      mEnv.connect(masterGain);
      slap.connect(bp);
      bp.connect(sEnv);
      sEnv.connect(masterGain);
      low.start(now);
      mid.start(now);
      slap.start(now);
      low.stop(now + 0.37);
      mid.stop(now + 0.14);
      slap.stop(now + 0.06);
      break;
    }

    case 'crash': {
      // Smooth warm cymbal crash
      const src = register(ctx.createBufferSource());
      src.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4600;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.38, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      src.connect(hp);
      hp.connect(env);
      env.connect(masterGain);
      src.start(now);
      src.stop(now + 1.0);
      break;
    }

    case 'subhit': {
      // Warm tuned 808 sub bass hit
      const osc = register(ctx.createOscillator());
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(88, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.055);
      osc.frequency.setValueAtTime(52, now + 0.65);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.9, now + 0.01);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(env);
      env.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.9);
      break;
    }
  }

  return () => {
    const t = ctx.currentTime;
    try {
      masterGain.gain.cancelScheduledValues(t);
      masterGain.gain.setValueAtTime(masterGain.gain.value, t);
      masterGain.gain.linearRampToValueAtTime(0.0001, t + 0.04);
    } catch {
      // ignore closed context
    }
    activeNodes.forEach((n) => {
      try {
        n.stop(t + 0.05);
      } catch {
        // already stopped
      }
    });
  };
}

/**
 * Renders 4 warm, balanced, musical DJ loop tracks using OfflineAudioContext
 * so users can mix immediately with rich natural sound.
 */
export async function renderBuiltInTrack(trackId: string): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const configs: Record<string, { bpm: number; bars: number }> = {
    'deep-house': { bpm: 124, bars: 8 },
    'desi-dhol': { bpm: 128, bars: 8 },
    'electro-club': { bpm: 132, bars: 8 },
    'chill-bounce': { bpm: 96, bars: 8 },
  };
  const cfg = configs[trackId] ?? configs['deep-house'];
  const beatDur = 60 / cfg.bpm;
  const totalDur = beatDur * 4 * cfg.bars;
  const offline = new OfflineAudioContext(2, Math.floor(sampleRate * totalDur), sampleRate);
  const noise = createNoiseBuffer(offline as unknown as AudioContext, 1.0);

  const scheduleKick = (t: number, gainVal = 0.82, pitchTop = 148, endFreq = 46, dur = 0.28) => {
    const osc = offline.createOscillator();
    const env = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitchTop, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.075);
    osc.frequency.exponentialRampToValueAtTime(36, t + dur);
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(gainVal, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(env);
    env.connect(offline.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  const scheduleHat = (t: number, open = false, gainVal = 0.16) => {
    const src = offline.createBufferSource();
    src.buffer = noise;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = open ? 5900 : 7200;
    const env = offline.createGain();
    const dur = open ? 0.18 : 0.04;
    env.gain.setValueAtTime(gainVal, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(hp);
    hp.connect(env);
    env.connect(offline.destination);
    src.start(t);
    src.stop(t + dur + 0.01);
  };

  const scheduleClap = (t: number, gainVal = 0.3) => {
    [0, 0.011, 0.022].forEach((off, idx) => {
      const src = offline.createBufferSource();
      src.buffer = noise;
      const bp = offline.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1320;
      bp.Q.value = 1.4;
      const env = offline.createGain();
      const dur = idx === 2 ? 0.15 : 0.018;
      env.gain.setValueAtTime(gainVal, t + off);
      env.gain.exponentialRampToValueAtTime(0.001, t + off + dur);
      src.connect(bp);
      bp.connect(env);
      env.connect(offline.destination);
      src.start(t + off);
      src.stop(t + off + dur + 0.01);
    });
  };

  const scheduleDhol = (t: number, high = false, gainVal = 0.48) => {
    const osc = offline.createOscillator();
    const env = offline.createGain();
    osc.type = high ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(high ? 320 : 142, t);
    osc.frequency.exponentialRampToValueAtTime(high ? 175 : 78, t + 0.13);
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(gainVal, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.001, t + (high ? 0.12 : 0.27));
    osc.connect(env);
    env.connect(offline.destination);
    osc.start(t);
    osc.stop(t + 0.29);
  };

  const scheduleSynth = (
    t: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    cutoff: number,
    gainVal: number,
    pan = 0
  ) => {
    const osc = offline.createOscillator();
    const filter = offline.createBiquadFilter();
    const env = offline.createGain();
    const panner = offline.createStereoPanner();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(160, cutoff * 0.4), t + dur);
    filter.Q.value = 1.4;
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(gainVal, t + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);
    panner.pan.value = pan;
    osc.connect(filter);
    filter.connect(env);
    env.connect(panner);
    panner.connect(offline.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  const stepDur = beatDur / 4;
  const totalSteps = cfg.bars * 16;

  if (trackId === 'deep-house') {
    const chords = [
      [220, 261.63, 329.63],
      [174.61, 220, 261.63],
      [196, 246.94, 293.66],
      [164.81, 196, 246.94],
    ];
    const bassNotes = [55, 55, 43.65, 49];
    for (let s = 0; s < totalSteps; s++) {
      const t = s * stepDur;
      const bar = Math.floor(s / 16);
      const b = s % 16;
      if (b % 4 === 0) scheduleKick(t, 0.82, 146, 46, 0.28);
      if (b === 4 || b === 12) scheduleClap(t, 0.26);
      if (b % 4 === 2) scheduleHat(t, true, 0.18);
      if (b % 2 === 1) scheduleHat(t, false, 0.07);
      if (b === 0 || b === 6 || b === 11) {
        const ch = chords[bar % chords.length];
        ch.forEach((f, i) => scheduleSynth(t, f, beatDur * 0.9, 'triangle', 1100, 0.09, (i - 1) * 0.35));
      }
      if (b === 2 || b === 6 || b === 10 || b === 14) {
        scheduleSynth(t, bassNotes[bar % bassNotes.length], beatDur * 0.44, 'triangle', 340, 0.32);
      }
    }
  } else if (trackId === 'desi-dhol') {
    const dholLow = [0, 3, 6, 8, 11, 14];
    const dholHigh = [2, 5, 7, 10, 12, 15];
    const subNotes = [73.42, 73.42, 58.27, 65.41];
    const melody = [293.66, 349.23, 392.0, 349.23, 329.63, 293.66, 261.63, 293.66];
    for (let s = 0; s < totalSteps; s++) {
      const t = s * stepDur;
      const bar = Math.floor(s / 16);
      const b = s % 16;
      if (b === 0 || b === 8 || b === 10) scheduleKick(t, 0.86, 156, 44, 0.3);
      if (b === 4 || b === 12) scheduleClap(t, 0.32);
      if (dholLow.includes(b)) scheduleDhol(t, false, 0.42);
      if (dholHigh.includes(b)) scheduleDhol(t, true, 0.24);
      if (b % 2 === 0 || (bar % 2 === 1 && b >= 12)) scheduleHat(t, false, b >= 12 ? 0.12 : 0.08);
      if (b === 0 || b === 6) {
        scheduleSynth(t, subNotes[bar % subNotes.length], beatDur * 1.35, 'sine', 240, 0.38);
      }
      if (b % 2 === 0 && bar % 4 >= 1) {
        const note = melody[(s / 2) % melody.length];
        scheduleSynth(t, note, stepDur * 1.7, 'triangle', 1750, 0.1, b % 4 === 0 ? -0.25 : 0.25);
      }
    }
  } else if (trackId === 'electro-club') {
    const arp = [174.61, 207.65, 261.63, 349.23, 261.63, 207.65, 311.13, 392.0];
    for (let s = 0; s < totalSteps; s++) {
      const t = s * stepDur;
      const bar = Math.floor(s / 16);
      const b = s % 16;
      if (b % 4 === 0) scheduleKick(t, 0.85, 160, 45, 0.26);
      if (b === 4 || b === 12) scheduleClap(t, 0.3);
      if (b % 4 === 2) scheduleHat(t, true, 0.18);
      const bassBase = bar % 4 < 2 ? 43.65 : bar % 4 === 2 ? 51.91 : 48.99;
      if (b % 2 === 1 || b === 0) {
        scheduleSynth(t, bassBase * (b % 4 === 2 ? 2 : 1), stepDur * 0.9, 'triangle', 600, 0.28);
      }
      if (bar >= 1) {
        const f = arp[b % arp.length] * (bar % 2 === 0 ? 1 : 1.122);
        scheduleSynth(t, f, stepDur * 0.85, 'triangle', 1900, 0.085, Math.sin(b) * 0.4);
      }
    }
  } else {
    const chords = [
      [196.0, 233.08, 293.66, 349.23],
      [155.56, 196.0, 233.08, 293.66],
      [174.61, 220.0, 261.63, 311.13],
      [146.83, 174.61, 220.0, 261.63],
    ];
    for (let s = 0; s < totalSteps; s++) {
      const swing = s % 2 === 1 ? stepDur * 0.12 : 0;
      const t = s * stepDur + swing;
      const bar = Math.floor(s / 16);
      const b = s % 16;
      if (b === 0 || b === 7 || b === 10) scheduleKick(t, 0.74, 128, 44, 0.3);
      if (b === 4 || b === 12) scheduleClap(t, 0.22);
      if (b % 2 === 0) scheduleHat(t, false, b % 4 === 0 ? 0.09 : 0.06);
      if (b === 0 || b === 8) {
        const ch = chords[bar % chords.length];
        ch.forEach((f, i) => scheduleSynth(t, f, beatDur * 1.9, 'sine', 950, 0.08, (i - 1.5) * 0.25));
        scheduleSynth(t, ch[0] * 0.25, beatDur * 1.8, 'sine', 220, 0.3);
      }
    }
  }

  return offline.startRendering();
}
