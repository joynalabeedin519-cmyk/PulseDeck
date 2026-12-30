import type { CrossfaderCurve, DeckId, FxRackState, SoundPadId } from '../types/dj';
import {
  createNoiseBuffer,
  createReverbImpulse,
  extractWaveform,
  renderBuiltInTrack,
  triggerSynthesizedPad,
} from './soundSynth';

interface DeckAudioGraph {
  id: DeckId;
  buffer: AudioBuffer | null;
  source: AudioBufferSourceNode | null;
  gainNode: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  filterLp: BiquadFilterNode;
  filterHp: BiquadFilterNode;
  faderGain: GainNode;
  crossGain: GainNode;
  fxSendGain: GainNode;
  analyser: AnalyserNode;
  isPlaying: boolean;
  isBuiltIn: boolean;
  startCtxTime: number;
  startOffset: number;
  playbackRate: number;
  loopActive: boolean;
  loopStart: number;
  loopEnd: number;
  scratchRestoreTimer: number | null;
}

export interface MeterReadings {
  deckA: number;
  deckB: number;
  masterL: number;
  masterR: number;
}

export class DjAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private decks: Record<DeckId, DeckAudioGraph> | null = null;

  private masterGain: GainNode | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private masterSplitter: ChannelSplitterNode | null = null;
  private masterAnalyserL: AnalyserNode | null = null;
  private masterAnalyserR: AnalyserNode | null = null;
  private masterFreqAnalyser: AnalyserNode | null = null;

  private padBus: GainNode | null = null;
  private padEchoSend: GainNode | null = null;
  private activePadStops: Set<() => void> = new Set();

  // FX Nodes
  private fxInput: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;
  private flangerDelay: DelayNode | null = null;
  private flangerLfo: OscillatorNode | null = null;
  private flangerLfoGain: GainNode | null = null;
  private flangerWet: GainNode | null = null;

  // Mix Recording
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordChunks: Blob[] = [];

  // Reusable meter buffers
  private meterBufA = new Float32Array(256);
  private meterBufB = new Float32Array(256);
  private meterBufL = new Float32Array(256);
  private meterBufR = new Float32Array(256);

  private crossfaderPos = 0.5;
  private crossfaderCurve: CrossfaderCurve = 'smooth';
  private masterVolumeValue = 0.88;
  private isMuted = false;
  private builtInCache = new Map<string, AudioBuffer>();

  // Scratch synth feedback throttle
  private lastScratchSoundTime = 0;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public isInitialized(): boolean {
    return this.ctx !== null;
  }

  private buildGraph(ctx: AudioContext): void {
    this.noiseBuffer = createNoiseBuffer(ctx, 2.0);

    // Master Limiter/Compressor + Gain
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.88;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -3;
    compressor.knee.value = 12;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.14;

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    analyserL.fftSize = 512;
    analyserL.smoothingTimeConstant = 0.65;
    const analyserR = ctx.createAnalyser();
    analyserR.fftSize = 512;
    analyserR.smoothingTimeConstant = 0.65;

    const freqAnalyser = ctx.createAnalyser();
    freqAnalyser.fftSize = 128;
    freqAnalyser.smoothingTimeConstant = 0.72;

    const recordDest = ctx.createMediaStreamDestination();

    masterGain.connect(compressor);
    compressor.connect(ctx.destination);
    compressor.connect(recordDest);
    compressor.connect(freqAnalyser);
    compressor.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    this.masterGain = masterGain;
    this.masterCompressor = compressor;
    this.masterSplitter = splitter;
    this.masterAnalyserL = analyserL;
    this.masterAnalyserR = analyserR;
    this.masterFreqAnalyser = freqAnalyser;
    this.recordDest = recordDest;

    // Master FX Return Bus
    const fxInput = ctx.createGain();
    fxInput.gain.value = 1;
    this.fxInput = fxInput;

    // Echo Delay
    const echoDelay = ctx.createDelay(2.0);
    echoDelay.delayTime.value = 0.375;
    const echoFeedback = ctx.createGain();
    echoFeedback.gain.value = 0.42;
    const echoTone = ctx.createBiquadFilter();
    echoTone.type = 'lowpass';
    echoTone.frequency.value = 3400;
    const echoWet = ctx.createGain();
    echoWet.gain.value = 0;

    fxInput.connect(echoDelay);
    echoDelay.connect(echoTone);
    echoTone.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoTone.connect(echoWet);
    echoWet.connect(masterGain);

    this.echoDelay = echoDelay;
    this.echoFeedback = echoFeedback;
    this.echoWet = echoWet;

    // Stereo Reverb
    const reverbNode = ctx.createConvolver();
    reverbNode.buffer = createReverbImpulse(ctx, 2.0, 2.6);
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = 0;
    fxInput.connect(reverbNode);
    reverbNode.connect(reverbWet);
    reverbWet.connect(masterGain);

    this.reverbNode = reverbNode;
    this.reverbWet = reverbWet;

    // Flanger
    const flangerDelay = ctx.createDelay(0.05);
    flangerDelay.delayTime.value = 0.005;
    const flangerLfo = ctx.createOscillator();
    flangerLfo.type = 'sine';
    flangerLfo.frequency.value = 0.45;
    const flangerLfoGain = ctx.createGain();
    flangerLfoGain.gain.value = 0.0035;
    flangerLfo.connect(flangerLfoGain);
    flangerLfoGain.connect(flangerDelay.delayTime);
    flangerLfo.start();
    const flangerWet = ctx.createGain();
    flangerWet.gain.value = 0;
    fxInput.connect(flangerDelay);
    flangerDelay.connect(flangerWet);
    flangerWet.connect(masterGain);

    this.flangerDelay = flangerDelay;
    this.flangerLfo = flangerLfo;
    this.flangerLfoGain = flangerLfoGain;
    this.flangerWet = flangerWet;

    // Sound Pad Bus
    const padBus = ctx.createGain();
    padBus.gain.value = 0.9;
    const padEchoSend = ctx.createGain();
    padEchoSend.gain.value = 0.25;
    padBus.connect(masterGain);
    padBus.connect(padEchoSend);
    padEchoSend.connect(echoDelay);
    this.padBus = padBus;
    this.padEchoSend = padEchoSend;

    // Decks A & B
    this.decks = {
      A: this.createDeckGraph(ctx, 'A', masterGain, fxInput),
      B: this.createDeckGraph(ctx, 'B', masterGain, fxInput),
    };
    this.applyCrossfader();
  }

  private createDeckGraph(
    ctx: AudioContext,
    id: DeckId,
    masterGain: GainNode,
    fxInput: GainNode
  ): DeckAudioGraph {
    const gainNode = ctx.createGain();
    gainNode.gain.value = 1;

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 240;
    eqLow.gain.value = 0;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1150;
    eqMid.Q.value = 0.9;
    eqMid.gain.value = 0;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 4200;
    eqHigh.gain.value = 0;

    const filterLp = ctx.createBiquadFilter();
    filterLp.type = 'lowpass';
    filterLp.frequency.value = 20000;
    filterLp.Q.value = 1.6;

    const filterHp = ctx.createBiquadFilter();
    filterHp.type = 'highpass';
    filterHp.frequency.value = 20;
    filterHp.Q.value = 1.6;

    const faderGain = ctx.createGain();
    faderGain.gain.value = 0.85;

    const crossGain = ctx.createGain();
    crossGain.gain.value = 1;

    const fxSendGain = ctx.createGain();
    fxSendGain.gain.value = 0.3;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.6;

    // Chain
    gainNode.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(filterLp);
    filterLp.connect(filterHp);
    filterHp.connect(faderGain);
    faderGain.connect(analyser);
    analyser.connect(crossGain);
    crossGain.connect(masterGain);
    crossGain.connect(fxSendGain);
    fxSendGain.connect(fxInput);

    return {
      id,
      buffer: null,
      source: null,
      gainNode,
      eqLow,
      eqMid,
      eqHigh,
      filterLp,
      filterHp,
      faderGain,
      crossGain,
      fxSendGain,
      analyser,
      isPlaying: false,
      isBuiltIn: true,
      startCtxTime: 0,
      startOffset: 0,
      playbackRate: 1,
      loopActive: false,
      loopStart: 0,
      loopEnd: 0,
      scratchRestoreTimer: null,
    };
  }

  public async loadBuiltInTrack(deckId: DeckId, trackId: string): Promise<{ duration: number; waveform: number[] }> {
    const ctx = this.ensureContext();
    let buffer = this.builtInCache.get(trackId);
    if (!buffer) {
      buffer = await renderBuiltInTrack(trackId);
      this.builtInCache.set(trackId, buffer);
    }
    const deck = this.decks![deckId];
    const wasPlaying = deck.isPlaying;
    this.stopSource(deck);
    deck.buffer = buffer;
    deck.isBuiltIn = true;
    deck.startOffset = 0;
    deck.loopActive = false;
    if (wasPlaying) {
      this.startSource(deck, ctx, 0);
    }
    return {
      duration: buffer.duration,
      waveform: extractWaveform(buffer, 180),
    };
  }

  public async loadAudioFile(deckId: DeckId, file: File): Promise<{ duration: number; waveform: number[]; title: string }> {
    const ctx = this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = await ctx.decodeAudioData(arrayBuffer);
    const deck = this.decks![deckId];
    this.stopSource(deck);
    deck.buffer = buffer;
    deck.isBuiltIn = false;
    deck.startOffset = 0;
    deck.loopActive = false;
    deck.isPlaying = false;
    const cleanName = file.name.replace(/\.[^/.]+$/, '');
    return {
      duration: buffer.duration,
      waveform: extractWaveform(buffer, 180),
      title: cleanName,
    };
  }

  private stopSource(deck: DeckAudioGraph): void {
    if (deck.source) {
      try {
        deck.source.onended = null;
        deck.source.stop();
        deck.source.disconnect();
      } catch {
        // ignore already stopped
      }
      deck.source = null;
    }
  }

  private startSource(deck: DeckAudioGraph, ctx: AudioContext, offset: number): void {
    if (!deck.buffer) return;
    this.stopSource(deck);
    const src = ctx.createBufferSource();
    src.buffer = deck.buffer;
    src.playbackRate.value = Math.max(0.25, Math.min(2.5, deck.playbackRate));
    if (deck.loopActive && deck.loopEnd > deck.loopStart + 0.05) {
      src.loop = true;
      src.loopStart = deck.loopStart;
      src.loopEnd = Math.min(deck.buffer.duration, deck.loopEnd);
    } else if (deck.isBuiltIn) {
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = deck.buffer.duration;
    } else {
      src.loop = false;
      src.onended = () => {
        if (deck.source === src) {
          deck.isPlaying = false;
          deck.startOffset = 0;
        }
      };
    }

    const safeOffset = ((offset % deck.buffer.duration) + deck.buffer.duration) % deck.buffer.duration;
    src.connect(deck.gainNode);
    src.start(0, safeOffset);
    deck.source = src;
    deck.startCtxTime = ctx.currentTime;
    deck.startOffset = safeOffset;
    deck.isPlaying = true;
  }

  public playDeck(deckId: DeckId): void {
    const ctx = this.ensureContext();
    const deck = this.decks?.[deckId];
    if (!deck || !deck.buffer) return;
    this.startSource(deck, ctx, deck.startOffset);
  }

  public pauseDeck(deckId: DeckId): void {
    if (!this.ctx || !this.decks) return;
    const deck = this.decks[deckId];
    if (!deck.isPlaying) return;
    deck.startOffset = this.getDeckTime(deckId);
    this.stopSource(deck);
    deck.isPlaying = false;
  }

  public brakeDeck(deckId: DeckId, durationSec = 0.55): void {
    if (!this.ctx || !this.decks) return;
    const deck = this.decks[deckId];
    if (!deck.isPlaying || !deck.source) return;
    const t = this.ctx.currentTime;
    const src = deck.source;
    deck.startOffset = this.getDeckTime(deckId);
    deck.isPlaying = false;
    try {
      src.playbackRate.cancelScheduledValues(t);
      src.playbackRate.setValueAtTime(src.playbackRate.value, t);
      src.playbackRate.exponentialRampToValueAtTime(0.08, t + durationSec);
      src.stop(t + durationSec + 0.03);
      src.onended = () => {
        if (deck.source === src) deck.source = null;
      };
    } catch {
      this.stopSource(deck);
    }
  }

  public seekDeck(deckId: DeckId, seconds: number): void {
    if (!this.decks) return;
    const deck = this.decks[deckId];
    if (!deck.buffer) return;
    const clamped = Math.max(0, Math.min(deck.buffer.duration - 0.02, seconds));
    deck.startOffset = clamped;
    if (deck.isPlaying && this.ctx) {
      this.startSource(deck, this.ctx, clamped);
    }
  }

  public getDeckTime(deckId: DeckId): number {
    if (!this.ctx || !this.decks) return 0;
    const deck = this.decks[deckId];
    if (!deck.buffer) return 0;
    if (!deck.isPlaying) return deck.startOffset;
    const elapsed = (this.ctx.currentTime - deck.startCtxTime) * deck.playbackRate;
    let pos = deck.startOffset + elapsed;
    if (deck.loopActive && deck.loopEnd > deck.loopStart + 0.05) {
      const len = deck.loopEnd - deck.loopStart;
      if (pos >= deck.loopStart) {
        pos = deck.loopStart + ((pos - deck.loopStart) % len);
      }
    } else if (deck.isBuiltIn) {
      pos = ((pos % deck.buffer.duration) + deck.buffer.duration) % deck.buffer.duration;
    } else {
      pos = Math.min(deck.buffer.duration, pos);
    }
    return pos;
  }

  public setDeckPitch(deckId: DeckId, pitchPercent: number): void {
    if (!this.decks) return;
    const deck = this.decks[deckId];
    const rate = 1 + pitchPercent / 100;
    if (deck.isPlaying && this.ctx) {
      deck.startOffset = this.getDeckTime(deckId);
      deck.startCtxTime = this.ctx.currentTime;
    }
    deck.playbackRate = rate;
    if (deck.source && this.ctx) {
      deck.source.playbackRate.setTargetAtTime(Math.max(0.25, Math.min(2.5, rate)), this.ctx.currentTime, 0.015);
    }
  }

  public setDeckLoop(deckId: DeckId, active: boolean, start: number, end: number): void {
    if (!this.decks) return;
    const deck = this.decks[deckId];
    deck.loopActive = active;
    deck.loopStart = start;
    deck.loopEnd = end;
    if (deck.source && deck.buffer) {
      if (active && end > start + 0.05) {
        deck.source.loop = true;
        deck.source.loopStart = Math.max(0, start);
        deck.source.loopEnd = Math.min(deck.buffer.duration, end);
      } else {
        deck.source.loop = deck.isBuiltIn;
        deck.source.loopStart = 0;
        deck.source.loopEnd = deck.buffer.duration;
      }
    }
  }

  public scratchDeck(deckId: DeckId, deltaAngleDeg: number): void {
    const ctx = this.ensureContext();
    const deck = this.decks?.[deckId];
    if (!deck) return;

    if (deck.isPlaying && deck.source && deck.buffer) {
      // Shift playhead gently with vinyl spin and bend playback speed
      const clampedDelta = Math.max(-45, Math.min(45, deltaAngleDeg));
      const newRate = Math.max(0.3, Math.min(2.4, deck.playbackRate + clampedDelta * 0.032));
      deck.source.playbackRate.setTargetAtTime(newRate, ctx.currentTime, 0.012);
      if (deck.scratchRestoreTimer !== null) {
        window.clearTimeout(deck.scratchRestoreTimer);
      }
      deck.scratchRestoreTimer = window.setTimeout(() => {
        if (deck.source && this.ctx) {
          deck.source.playbackRate.setTargetAtTime(deck.playbackRate, this.ctx.currentTime, 0.045);
        }
      }, 95);
    }

    // Authentic subtle vinyl scratch chirp feedback when scrubbing rapidly
    const now = performance.now();
    if (Math.abs(deltaAngleDeg) > 4.5 && now - this.lastScratchSoundTime > 95 && this.noiseBuffer && this.padBus) {
      this.lastScratchSoundTime = now;
      const osc = ctx.createOscillator();
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.1;
      const fStart = deltaAngleDeg > 0 ? 310 : 920;
      const fEnd = deltaAngleDeg > 0 ? 1050 : 250;
      bp.frequency.setValueAtTime(fStart, ctx.currentTime);
      bp.frequency.exponentialRampToValueAtTime(fEnd, ctx.currentTime + 0.065);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(fStart * 0.42, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(fEnd * 0.42, ctx.currentTime + 0.065);

      const nGain = ctx.createGain();
      nGain.gain.value = 0.25;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, ctx.currentTime);
      env.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.01);
      env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.075);

      osc.connect(bp);
      n.connect(nGain);
      nGain.connect(bp);
      bp.connect(env);
      env.connect(this.padBus);
      osc.start();
      n.start();
      osc.stop(ctx.currentTime + 0.08);
      n.stop(ctx.currentTime + 0.08);
    }
  }

  public setDeckGain(deckId: DeckId, gainVal: number): void {
    if (!this.decks || !this.ctx) return;
    this.decks[deckId].gainNode.gain.setTargetAtTime(gainVal, this.ctx.currentTime, 0.015);
  }

  public setDeckVolume(deckId: DeckId, vol: number): void {
    if (!this.decks || !this.ctx) return;
    this.decks[deckId].faderGain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), this.ctx.currentTime, 0.012);
  }

  public setDeckEq(
    deckId: DeckId,
    high: number,
    mid: number,
    low: number,
    killHigh: boolean,
    killMid: boolean,
    killLow: boolean
  ): void {
    if (!this.decks || !this.ctx) return;
    const d = this.decks[deckId];
    const mapEq = (val: number, kill: boolean) => (kill ? -40 : val < 0 ? val * 26 : val * 12);
    d.eqHigh.gain.setTargetAtTime(mapEq(high, killHigh), this.ctx.currentTime, 0.015);
    d.eqMid.gain.setTargetAtTime(mapEq(mid, killMid), this.ctx.currentTime, 0.015);
    d.eqLow.gain.setTargetAtTime(mapEq(low, killLow), this.ctx.currentTime, 0.015);
  }

  public setDeckFilter(deckId: DeckId, filterPos: number): void {
    if (!this.decks || !this.ctx) return;
    const d = this.decks[deckId];
    const t = this.ctx.currentTime;
    if (Math.abs(filterPos) < 0.04) {
      d.filterLp.frequency.setTargetAtTime(20000, t, 0.02);
      d.filterHp.frequency.setTargetAtTime(20, t, 0.02);
    } else if (filterPos < 0) {
      // Low-pass sweep: 20kHz down to 160Hz
      const ratio = 1 + filterPos; // 0 to 1
      const freq = 160 * Math.pow(20000 / 160, Math.pow(ratio, 1.35));
      d.filterLp.frequency.setTargetAtTime(freq, t, 0.02);
      d.filterHp.frequency.setTargetAtTime(20, t, 0.02);
    } else {
      // High-pass sweep: 20Hz up to 4800Hz
      const freq = 20 * Math.pow(4800 / 20, Math.pow(filterPos, 1.35));
      d.filterHp.frequency.setTargetAtTime(freq, t, 0.02);
      d.filterLp.frequency.setTargetAtTime(20000, t, 0.02);
    }
  }

  public setDeckFxSend(deckId: DeckId, amount: number): void {
    if (!this.decks || !this.ctx) return;
    this.decks[deckId].fxSendGain.gain.setTargetAtTime(amount, this.ctx.currentTime, 0.02);
  }

  public setCrossfader(pos: number, curve: CrossfaderCurve): void {
    this.crossfaderPos = Math.max(0, Math.min(1, pos));
    this.crossfaderCurve = curve;
    this.applyCrossfader();
  }

  private applyCrossfader(): void {
    if (!this.decks || !this.ctx) return;
    const x = this.crossfaderPos;
    let gainA = 1;
    let gainB = 1;
    if (this.crossfaderCurve === 'smooth') {
      // Equal-power crossfade curve
      gainA = Math.cos(x * 0.5 * Math.PI);
      gainB = Math.cos((1 - x) * 0.5 * Math.PI);
    } else {
      // Sharp scratch cut curve
      gainA = x > 0.9 ? (1 - x) * 10 : 1;
      gainB = x < 0.1 ? x * 10 : 1;
    }
    this.decks.A.crossGain.gain.setTargetAtTime(Math.max(0, gainA), this.ctx.currentTime, 0.01);
    this.decks.B.crossGain.gain.setTargetAtTime(Math.max(0, gainB), this.ctx.currentTime, 0.01);
  }

  public setMasterVolume(vol: number): void {
    this.masterVolumeValue = Math.max(0, Math.min(1.2, vol));
    if (!this.masterGain || !this.ctx) return;
    this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.masterVolumeValue, this.ctx.currentTime, 0.015);
  }

  public setMasterMute(muted: boolean): void {
    this.isMuted = muted;
    if (!this.masterGain || !this.ctx) return;
    this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolumeValue, this.ctx.currentTime, 0.015);
  }

  public setPadVolume(vol: number): void {
    if (!this.padBus || !this.ctx) return;
    this.padBus.gain.setTargetAtTime(Math.max(0, Math.min(1.3, vol)), this.ctx.currentTime, 0.015);
  }

  public updateFxRack(fx: FxRackState, bpm: number): void {
    if (!this.ctx || !this.echoDelay || !this.echoFeedback || !this.echoWet || !this.reverbWet || !this.flangerWet || !this.flangerLfoGain || !this.padEchoSend) return;
    const t = this.ctx.currentTime;
    const beatSec = 60 / Math.max(60, Math.min(200, bpm));
    const delaySec = Math.max(0.08, Math.min(1.5, beatSec * fx.echoBeats));
    this.echoDelay.delayTime.setTargetAtTime(delaySec, t, 0.04);
    this.echoFeedback.gain.setTargetAtTime(Math.min(0.82, fx.echoFeedback), t, 0.03);
    this.echoWet.gain.setTargetAtTime(fx.echoEnabled ? fx.echoMix : 0, t, 0.03);

    this.reverbWet.gain.setTargetAtTime(fx.reverbEnabled ? fx.reverbMix : 0, t, 0.04);

    this.flangerWet.gain.setTargetAtTime(fx.flangerEnabled ? 0.55 : 0, t, 0.03);
    this.flangerLfoGain.gain.setTargetAtTime(0.001 + fx.flangerDepth * 0.005, t, 0.03);

    this.padEchoSend.gain.setTargetAtTime(fx.padEchoEnabled ? 0.42 : 0, t, 0.02);
  }

  public triggerPad(padId: SoundPadId, velocity = 1): void {
    const ctx = this.ensureContext();
    if (!this.padBus || !this.noiseBuffer) return;
    const stopFn = triggerSynthesizedPad(ctx, this.padBus, this.noiseBuffer, padId, velocity);
    this.activePadStops.add(stopFn);
    window.setTimeout(() => this.activePadStops.delete(stopFn), 2500);
  }

  public stopAllSfx(): void {
    this.activePadStops.forEach((fn) => fn());
    this.activePadStops.clear();
  }

  public getMeters(): MeterReadings {
    if (!this.decks || !this.masterAnalyserL || !this.masterAnalyserR) {
      return { deckA: 0, deckB: 0, masterL: 0, masterR: 0 };
    }
    return {
      deckA: this.readRms(this.decks.A.analyser, this.meterBufA),
      deckB: this.readRms(this.decks.B.analyser, this.meterBufB),
      masterL: this.readRms(this.masterAnalyserL, this.meterBufL),
      masterR: this.readRms(this.masterAnalyserR, this.meterBufR),
    };
  }

  public getSpectrumData(target: Uint8Array): void {
    if (!this.masterFreqAnalyser) {
      target.fill(0);
      return;
    }
    this.masterFreqAnalyser.getByteFrequencyData(target as Uint8Array<ArrayBuffer>);
  }

  private readRms(analyser: AnalyserNode, buf: Float32Array<ArrayBuffer>): number {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      sum += buf[i] * buf[i];
    }
    const rms = Math.sqrt(sum / buf.length);
    return Math.min(1, rms * 2.75);
  }

  public startRecording(): boolean {
    this.ensureContext();
    if (!this.recordDest) return false;
    this.recordChunks = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    try {
      const recorder = new MediaRecorder(this.recordDest.stream, { mimeType });
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) this.recordChunks.push(ev.data);
      };
      recorder.start(200);
      this.mediaRecorder = recorder;
      return true;
    } catch {
      return false;
    }
  }

  public stopRecording(): Promise<{ url: string; blob: Blob } | null> {
    return new Promise((resolve) => {
      if (!this.mediaRecorder) {
        resolve(null);
        return;
      }
      const recorder = this.mediaRecorder;
      this.mediaRecorder = null;
      recorder.onstop = () => {
        if (this.recordChunks.length === 0) {
          resolve(null);
          return;
        }
        const blob = new Blob(this.recordChunks, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        resolve({ url, blob });
      };
      recorder.stop();
    });
  }
}

export const djEngine = new DjAudioEngine();
