import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Disc3, Circle, Square, VolumeX, Download, X, RotateCw, Settings } from 'lucide-react';
import {
  BUILT_IN_TRACKS,
  SOUND_PADS,
  type CrossfaderCurve,
  type DeckId,
  type DeckState,
  type FxRackState,
  type Language,
  type SoundPadId,
} from './types/dj';
import { djEngine, type MeterReadings } from './audio/djEngine';
import { DeckPanel } from './components/DeckPanel';
import { CenterMixer } from './components/CenterMixer';
import { SoundPadBoard } from './components/SoundPadBoard';
import { SettingsModal } from './components/SettingsModal';

const DECK_A_ACCENT = '#3B82F6';
const DECK_B_ACCENT = '#F97316';

const BEAT_PATTERNS: Record<string, { bpm: number; steps: Partial<Record<SoundPadId, number[]>> }> = {
  dhol: {
    bpm: 128,
    steps: {
      kick: [0, 8, 10],
      dhol: [0, 2, 3, 6, 8, 11, 12, 14],
      clap: [4, 12],
      hihat: [0, 2, 4, 6, 8, 10, 12, 14],
    },
  },
  club: {
    bpm: 124,
    steps: {
      kick: [0, 4, 8, 12],
      clap: [4, 12],
      openhat: [2, 6, 10, 14],
      hihat: [1, 3, 5, 7, 9, 11, 13, 15],
    },
  },
  trap: {
    bpm: 132,
    steps: {
      kick: [0, 6, 10],
      clap: [8],
      snare: [4, 12],
      hihat: [0, 2, 4, 5, 6, 8, 10, 11, 12, 13, 14, 15],
    },
  },
};

function createInitialWaveform(seed: number, bars = 120): number[] {
  return Array.from({ length: bars }, (_, i) => {
    const beat = Math.abs(Math.sin((i + seed) * 0.48));
    const swell = 0.45 + 0.55 * Math.abs(Math.sin((i + seed * 3) * 0.08));
    return Math.max(0.14, Math.min(1, beat * swell * 0.85 + 0.12));
  });
}

function makeInitialDeck(id: DeckId, trackIndex: number): DeckState {
  const meta = BUILT_IN_TRACKS[trackIndex];
  return {
    id,
    trackId: meta.id,
    title: meta.title,
    artist: meta.artist,
    isBuiltIn: true,
    bpm: meta.bpm,
    baseBpm: meta.bpm,
    musicalKey: meta.key,
    duration: meta.durationSec,
    currentTime: 0,
    isPlaying: false,
    pitchPercent: 0,
    volume: 0.85,
    gain: 1.0,
    eqHigh: 0,
    eqMid: 0,
    eqLow: 0,
    eqKillHigh: false,
    eqKillMid: false,
    eqKillLow: false,
    filter: 0,
    fxSend: 0.3,
    pflCue: false,
    cuePoint: 0,
    hotCues: [null, null, null, null],
    loopActive: false,
    loopBeats: 4,
    loopStart: 0,
    loopEnd: 0,
    waveform: createInitialWaveform(trackIndex * 19 + 5),
    isLoaded: false,
    rotation: 0,
  };
}

const KEY_TO_PAD: Record<string, SoundPadId> = {};
SOUND_PADS.forEach((p) => {
  KEY_TO_PAD[p.keyHint.toLowerCase()] = p.id;
});

function formatRecTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function App() {
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  // On mobile portrait, default to rotated full-screen horizontal DJ console!
  const [forceLandscape, setForceLandscape] = useState(true);

  const [language, setLanguage] = useState<Language>('bn');
  const [deckA, setDeckA] = useState<DeckState>(() => makeInitialDeck('A', 0));
  const [deckB, setDeckB] = useState<DeckState>(() => makeInitialDeck('B', 1));
  const [crossfader, setCrossfader] = useState(0.5);
  const [crossfaderCurve, setCrossfaderCurve] = useState<CrossfaderCurve>('smooth');
  const [masterVolume, setMasterVolume] = useState(0.9);
  const [padVolume, setPadVolume] = useState(0.95);
  const [activeBeat, setActiveBeat] = useState<string | null>(null);
  const [fx, setFx] = useState<FxRackState>({
    echoEnabled: false,
    echoMix: 0.38,
    echoFeedback: 0.42,
    echoBeats: 0.5,
    reverbEnabled: false,
    reverbMix: 0.35,
    flangerEnabled: false,
    flangerDepth: 0.45,
    padEchoEnabled: true,
  });
  const [meters, setMeters] = useState<MeterReadings>({
    deckA: 0,
    deckB: 0,
    masterL: 0,
    masterR: 0,
  });
  const [activePads, setActivePads] = useState<Record<string, boolean>>({});
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAudio, setRecordedAudio] = useState<{ url: string; name: string } | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const deckARef = useRef(deckA);
  const deckBRef = useRef(deckB);
  deckARef.current = deckA;
  deckBRef.current = deckB;

  const padTimersRef = useRef<Record<string, number>>({});
  const loadingRef = useRef<Record<DeckId, boolean>>({ A: false, B: false });
  const scratchingRef = useRef<Record<DeckId, boolean>>({ A: false, B: false });
  const beatStepRef = useRef(0);

  // Detect live viewport size for seamless mobile rotation vs desktop layout
  useEffect(() => {
    const update = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  const isMobilePortrait = viewport.w < 768 && viewport.h >= viewport.w;
  const isNativeMobileLandscape = viewport.w > viewport.h && viewport.h < 560;
  const isRotated90 = isMobilePortrait && forceLandscape;
  const useLandscapeConsole = isNativeMobileLandscape || isRotated90;
  const isMobileDevice = isMobilePortrait || isNativeMobileLandscape;

  const isBn = language === 'bn';
  const getDeckRef = (id: DeckId) => (id === 'A' ? deckARef.current : deckBRef.current);
  const setDeckState = useCallback((id: DeckId, updater: (prev: DeckState) => DeckState) => {
    if (id === 'A') setDeckA(updater);
    else setDeckB(updater);
  }, []);

  const ensureDeckLoaded = useCallback(
    async (id: DeckId, forceTrackId?: string): Promise<boolean> => {
      const target = getDeckRef(id);
      const trackId = forceTrackId ?? target.trackId;
      if (!forceTrackId && target.isLoaded) return true;
      if (loadingRef.current[id]) return false;
      loadingRef.current[id] = true;
      try {
        const res = await djEngine.loadBuiltInTrack(id, trackId);
        const meta = BUILT_IN_TRACKS.find((t) => t.id === trackId) ?? BUILT_IN_TRACKS[0];
        setDeckState(id, (prev) => ({
          ...prev,
          trackId: meta.id,
          title: meta.title,
          artist: meta.artist,
          isBuiltIn: true,
          baseBpm: meta.bpm,
          bpm: meta.bpm * (1 + prev.pitchPercent / 100),
          musicalKey: meta.key,
          duration: res.duration,
          waveform: res.waveform,
          isLoaded: true,
          currentTime: forceTrackId ? 0 : prev.currentTime,
          cuePoint: forceTrackId ? 0 : prev.cuePoint,
          loopActive: forceTrackId ? false : prev.loopActive,
        }));
        return true;
      } catch {
        return false;
      } finally {
        loadingRef.current[id] = false;
      }
    },
    [setDeckState]
  );

  // Sync FX rack
  useEffect(() => {
    const activeBpm = deckA.isPlaying ? deckA.bpm : deckB.isPlaying ? deckB.bpm : deckA.bpm;
    djEngine.updateFxRack(fx, activeBpm);
  }, [fx, deckA.bpm, deckA.isPlaying, deckB.bpm, deckB.isPlaying]);

  // Smooth animation loop
  useEffect(() => {
    let rafId = 0;
    let last = performance.now();
    let tick = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (djEngine.isInitialized()) {
        if (deckARef.current.isPlaying) {
          const t = djEngine.getDeckTime('A');
          setDeckA((p) => ({
            ...p,
            currentTime: t,
            rotation: scratchingRef.current.A ? p.rotation : (p.rotation + dt * 195 * (1 + p.pitchPercent / 100)) % 360,
          }));
        }
        if (deckBRef.current.isPlaying) {
          const t = djEngine.getDeckTime('B');
          setDeckB((p) => ({
            ...p,
            currentTime: t,
            rotation: scratchingRef.current.B ? p.rotation : (p.rotation + dt * 195 * (1 + p.pitchPercent / 100)) % 360,
          }));
        }
        tick++;
        if (tick % 3 === 0) {
          setMeters(djEngine.getMeters());
        }
      }
      rafId = window.requestAnimationFrame(frame);
    };
    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // One-tap built-in beat loop runner
  useEffect(() => {
    if (!activeBeat) return;
    const pat = BEAT_PATTERNS[activeBeat];
    if (!pat) return;
    beatStepRef.current = 0;
    const ms = (60 / pat.bpm / 4) * 1000;
    const id = window.setInterval(() => {
      const s = beatStepRef.current % 16;
      (Object.keys(pat.steps) as SoundPadId[]).forEach((padId) => {
        if (pat.steps[padId]?.includes(s)) {
          djEngine.triggerPad(padId, padId === 'hihat' ? 0.45 : 0.72);
        }
      });
      beatStepRef.current = (s + 1) % 16;
    }, ms);
    return () => window.clearInterval(id);
  }, [activeBeat]);

  // Record timer
  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const handleTogglePlay = useCallback(
    async (id: DeckId) => {
      const deck = getDeckRef(id);
      djEngine.ensureContext();
      if (deck.isPlaying) {
        djEngine.pauseDeck(id);
        setDeckState(id, (p) => ({ ...p, isPlaying: false }));
      } else {
        const ok = await ensureDeckLoaded(id);
        if (!ok) return;
        const latest = getDeckRef(id);
        djEngine.setDeckGain(id, latest.gain);
        djEngine.setDeckVolume(id, latest.volume);
        djEngine.setDeckEq(id, latest.eqHigh, latest.eqMid, latest.eqLow, latest.eqKillHigh, latest.eqKillMid, latest.eqKillLow);
        djEngine.setDeckFilter(id, latest.filter);
        djEngine.setDeckPitch(id, latest.pitchPercent);
        djEngine.setCrossfader(crossfader, crossfaderCurve);
        djEngine.updateFxRack(fx, latest.bpm);
        djEngine.playDeck(id);
        setDeckState(id, (p) => ({ ...p, isPlaying: true }));
      }
    },
    [crossfader, crossfaderCurve, ensureDeckLoaded, fx, setDeckState]
  );

  const handleCue = useCallback(
    async (id: DeckId) => {
      const ok = await ensureDeckLoaded(id);
      if (!ok) return;
      const deck = getDeckRef(id);
      if (deck.isPlaying) {
        djEngine.pauseDeck(id);
        djEngine.seekDeck(id, deck.cuePoint);
        setDeckState(id, (p) => ({ ...p, isPlaying: false, currentTime: p.cuePoint }));
      } else {
        setDeckState(id, (p) => ({ ...p, cuePoint: djEngine.getDeckTime(id) }));
      }
    },
    [ensureDeckLoaded, setDeckState]
  );

  const handleSync = useCallback(
    (id: DeckId) => {
      const src = getDeckRef(id);
      const other = getDeckRef(id === 'A' ? 'B' : 'A');
      const pitch = Math.max(-16, Math.min(16, (other.bpm / src.baseBpm - 1) * 100));
      djEngine.setDeckPitch(id, pitch);
      setDeckState(id, (p) => ({ ...p, pitchPercent: pitch, bpm: p.baseBpm * (1 + pitch / 100) }));
    },
    [setDeckState]
  );

  const handleSeek = useCallback(
    (id: DeckId, s: number) => {
      djEngine.seekDeck(id, s);
      setDeckState(id, (p) => ({ ...p, currentTime: s }));
    },
    [setDeckState]
  );

  const handlePitchChange = useCallback(
    (id: DeckId, pitchPercent: number) => {
      djEngine.setDeckPitch(id, pitchPercent);
      setDeckState(id, (p) => ({ ...p, pitchPercent, bpm: p.baseBpm * (1 + pitchPercent / 100) }));
    },
    [setDeckState]
  );

  const handleLoadFile = useCallback(
    async (id: DeckId, file: File) => {
      try {
        const res = await djEngine.loadAudioFile(id, file);
        setDeckState(id, (p) => ({
          ...p,
          trackId: `file-${Date.now()}`,
          title: res.title,
          artist: 'Local',
          isBuiltIn: false,
          duration: res.duration,
          waveform: res.waveform,
          currentTime: 0,
          cuePoint: 0,
          isPlaying: false,
          isLoaded: true,
          loopActive: false,
        }));
      } catch {
        // unsupported file ignored silently
      }
    },
    [setDeckState]
  );

  const handleToggleLoop = useCallback(
    async (id: DeckId, beats: number) => {
      const ok = await ensureDeckLoaded(id);
      if (!ok) return;
      const deck = getDeckRef(id);
      if (deck.loopActive && deck.loopBeats === beats) {
        djEngine.setDeckLoop(id, false, 0, 0);
        setDeckState(id, (p) => ({ ...p, loopActive: false }));
      } else {
        const start = deck.currentTime;
        const end = Math.min(deck.duration, start + (60 / deck.baseBpm) * beats);
        djEngine.setDeckLoop(id, true, start, end);
        setDeckState(id, (p) => ({ ...p, loopActive: true, loopBeats: beats, loopStart: start, loopEnd: end }));
      }
    },
    [ensureDeckLoaded, setDeckState]
  );

  const handleBrake = useCallback(
    (id: DeckId) => {
      const deck = getDeckRef(id);
      if (!deck.isPlaying) return;
      djEngine.brakeDeck(id, 0.55);
      setDeckState(id, (p) => ({ ...p, isPlaying: false }));
    },
    [setDeckState]
  );

  const handleHotCue = useCallback(
    async (id: DeckId, index: number, clear = false) => {
      const ok = await ensureDeckLoaded(id);
      if (!ok) return;
      const deck = getDeckRef(id);
      if (clear) {
        setDeckState(id, (p) => {
          const next = [...p.hotCues];
          next[index] = null;
          return { ...p, hotCues: next };
        });
        return;
      }
      const existing = deck.hotCues[index];
      if (existing === null) {
        const pos = djEngine.getDeckTime(id);
        setDeckState(id, (p) => {
          const next = [...p.hotCues];
          next[index] = pos;
          return { ...p, hotCues: next };
        });
      } else {
        djEngine.seekDeck(id, existing);
        setDeckState(id, (p) => ({ ...p, currentTime: existing }));
      }
    },
    [ensureDeckLoaded, setDeckState]
  );

  const handleUpdateDeck = useCallback(
    (id: DeckId, patch: Partial<DeckState>) => {
      setDeckState(id, (prev) => {
        const next = { ...prev, ...patch };
        djEngine.ensureContext();
        if (patch.volume !== undefined) djEngine.setDeckVolume(id, next.volume);
        if (patch.filter !== undefined) djEngine.setDeckFilter(id, next.filter);
        if (
          patch.eqHigh !== undefined ||
          patch.eqMid !== undefined ||
          patch.eqLow !== undefined ||
          patch.eqKillHigh !== undefined ||
          patch.eqKillMid !== undefined ||
          patch.eqKillLow !== undefined
        ) {
          djEngine.setDeckEq(id, next.eqHigh, next.eqMid, next.eqLow, next.eqKillHigh, next.eqKillMid, next.eqKillLow);
        }
        return next;
      });
    },
    [setDeckState]
  );

  const handleTriggerPad = useCallback((id: SoundPadId) => {
    djEngine.triggerPad(id, 1);
    setActivePads((p) => ({ ...p, [id]: true }));
    if (padTimersRef.current[id]) window.clearTimeout(padTimersRef.current[id]);
    padTimersRef.current[id] = window.setTimeout(() => {
      setActivePads((p) => ({ ...p, [id]: false }));
    }, 150);
  }, []);

  const handleToggleRecord = useCallback(async () => {
    if (!isRecording) {
      if (djEngine.startRecording()) {
        setRecordSeconds(0);
        setIsRecording(true);
        setRecordedAudio(null);
      }
    } else {
      setIsRecording(false);
      const res = await djEngine.stopRecording();
      if (res) {
        const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '-');
        setRecordedAudio({ url: res.url, name: `Talvoro-${stamp}.webm` });
      }
    }
  }, [isRecording]);

  const handleToggleMute = useCallback(() => {
    djEngine.ensureContext();
    setIsMuted((prev) => {
      const next = !prev;
      djEngine.setMasterMute(next);
      return next;
    });
  }, []);

  const handleResetAll = useCallback(() => {
    djEngine.stopAllSfx();
    setActiveBeat(null);
    setCrossfader(0.5);
    setCrossfaderCurve('smooth');
    setMasterVolume(0.9);
    setPadVolume(0.95);
    setIsMuted(false);
    djEngine.setMasterMute(false);
    djEngine.setMasterVolume(0.9);
    djEngine.setPadVolume(0.95);
    djEngine.setCrossfader(0.5, 'smooth');
    setFx({
      echoEnabled: false,
      echoMix: 0.38,
      echoFeedback: 0.42,
      echoBeats: 0.5,
      reverbEnabled: false,
      reverbMix: 0.35,
      flangerEnabled: false,
      flangerDepth: 0.45,
      padEchoEnabled: true,
    });
    (['A', 'B'] as DeckId[]).forEach((id) => {
      djEngine.setDeckEq(id, 0, 0, 0, false, false, false);
      djEngine.setDeckFilter(id, 0);
      djEngine.setDeckVolume(id, 0.85);
      djEngine.setDeckPitch(id, 0);
      djEngine.setDeckLoop(id, false, 0, 0);
      setDeckState(id, (p) => ({
        ...p,
        volume: 0.85,
        eqHigh: 0,
        eqMid: 0,
        eqLow: 0,
        eqKillHigh: false,
        eqKillMid: false,
        eqKillLow: false,
        filter: 0,
        pitchPercent: 0,
        bpm: p.baseBpm,
        loopActive: false,
      }));
    });
  }, [setDeckState]);

  const handleRotateToggle = useCallback(() => {
    setForceLandscape((prev) => !prev);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.repeat) return;
      const key = e.key.toLowerCase();
      if (KEY_TO_PAD[key]) {
        e.preventDefault();
        handleTriggerPad(KEY_TO_PAD[key]);
      } else if (key === 'a') {
        void handleTogglePlay('A');
      } else if (key === 's') {
        void handleTogglePlay('B');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleTriggerPad]);

  // Exact CSS transform to flip the entire UI cleanly into full-screen horizontal landscape when held vertically on mobile
  const containerStyle: React.CSSProperties = isRotated90
    ? {
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100dvh',
        height: '100dvw',
        transformOrigin: 'top left',
        transform: 'rotate(90deg) translateY(-100%)',
      }
    : {
        width: '100%',
        height: '100dvh',
        maxHeight: '100dvh',
      };

  return (
    <div
      className="overflow-hidden bg-[#0E1116] text-[#E6E9EF] flex flex-col"
      style={containerStyle}
    >
      {/* Slim single-line top bar */}
      <header
        className={`shrink-0 bg-[#12151C] border-b border-white/[0.08] px-2.5 flex items-center justify-between gap-2 ${
          useLandscapeConsole ? 'h-9' : 'h-10'
        }`}
      >
        <div className="inline-flex items-center gap-1.5 font-display text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          <Disc3 className="w-4 h-4 text-blue-500" />
          <span>Talvoro</span>
        </div>

        {/* On mobile landscape, tuck the 3 one-tap beat loop buttons right inside the slim header to maximize pad & deck space */}
        {useLandscapeConsole && (
          <div className="flex items-center gap-1">
            {[
              { id: 'dhol', label: isBn ? 'ঢোল' : 'Dhol' },
              { id: 'club', label: isBn ? 'ক্লাব' : 'Club' },
              { id: 'trap', label: isBn ? 'ট্র্যাপ' : 'Trap' },
            ].map((b) => {
              const on = activeBeat === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    djEngine.ensureContext();
                    setActiveBeat((prev) => (prev === b.id ? null : b.id));
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition whitespace-nowrap ${
                    on
                      ? 'bg-emerald-600/30 border-emerald-500 text-emerald-200'
                      : 'bg-[#0E1116] border-white/10 text-slate-300'
                  }`}
                >
                  {b.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                djEngine.ensureContext();
                setFx((p) => ({ ...p, padEchoEnabled: !p.padEchoEnabled }));
              }}
              className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition whitespace-nowrap ${
                fx.padEchoEnabled
                  ? 'bg-blue-600/30 border-blue-500 text-blue-200'
                  : 'bg-[#0E1116] border-white/10 text-slate-400'
              }`}
            >
              {isBn ? 'ইকো' : 'Echo'}
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          {isMobileDevice && isMobilePortrait && (
            <button
              type="button"
              onClick={handleRotateToggle}
              className="p-1.5 rounded bg-blue-600/20 border border-blue-500/40 text-blue-300"
              title={isBn ? 'স্ক্রিন ঘোরান' : 'Rotate screen'}
              aria-label="Rotate screen"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleToggleRecord()}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold border transition whitespace-nowrap ${
              isRecording
                ? 'bg-red-600/25 border-red-500 text-red-300'
                : 'bg-[#0E1116] border-white/10 text-slate-300'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="w-2.5 h-2.5 fill-red-400 text-red-400" />
                <span className="font-mono-tech">{formatRecTime(recordSeconds)}</span>
              </>
            ) : (
              <>
                <Circle className="w-2.5 h-2.5 fill-red-500 text-red-500" />
                <span>{isBn ? 'রেকর্ড' : 'REC'}</span>
              </>
            )}
          </button>

          {isMuted && (
            <button
              type="button"
              onClick={handleToggleMute}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-600/20 border border-red-500/50 text-[10px] font-semibold text-red-300 whitespace-nowrap"
              title={isBn ? 'আনমিউট করুন' : 'Unmute'}
            >
              <VolumeX className="w-3 h-3" />
              <span>{isBn ? 'মিউট' : 'Muted'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="hw-btn inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22262F] hover:bg-[#2A2F3A] border border-white/12 text-[10px] font-semibold text-slate-100 whitespace-nowrap"
            title={isBn ? 'সেটিংস' : 'Settings'}
            aria-label={isBn ? 'সেটিংস' : 'Settings'}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{isBn ? 'সেটিংস' : 'Settings'}</span>
          </button>
        </div>
      </header>

      {/* Main Console */}
      {useLandscapeConsole ? (
        /* GORGEOUS WIDE 3-COLUMN MOBILE LANDSCAPE CONSOLE (fills rotated phone 100% cleanly!) */
        <main className="flex-1 min-h-0 w-full p-1.5 flex flex-col gap-1.5">
          {/* Upper Row: Deck A | Center Mixer | Deck B */}
          <div className="grid grid-cols-12 gap-1.5 flex-1 min-h-0">
            <div className="col-span-4 min-h-0">
              <DeckPanel
                deck={deckA}
                language={language}
                accent={DECK_A_ACCENT}
                compactLandscape
                onTogglePlay={() => void handleTogglePlay('A')}
                onCue={() => void handleCue('A')}
                onSync={() => handleSync('A')}
                onBrake={() => handleBrake('A')}
                onSeek={(s) => handleSeek('A', s)}
                onPitchChange={(p) => handlePitchChange('A', p)}
                onSelectBuiltIn={(tid) => void ensureDeckLoaded('A', tid)}
                onLoadFile={(f) => void handleLoadFile('A', f)}
                onToggleLoop={(b) => void handleToggleLoop('A', b)}
                onHotCue={(i, c) => void handleHotCue('A', i, c)}
                onScratchStart={() => { scratchingRef.current.A = true; }}
                onScratchDelta={(d) => {
                  djEngine.scratchDeck('A', d);
                  setDeckA((p) => ({ ...p, rotation: (p.rotation + d) % 360 }));
                }}
                onScratchEnd={() => { scratchingRef.current.A = false; }}
              />
            </div>

            <div className="col-span-4 min-h-0">
              <CenterMixer
                deckA={deckA}
                deckB={deckB}
                meters={meters}
                crossfader={crossfader}
                crossfaderCurve={crossfaderCurve}
                masterVolume={masterVolume}
                fx={fx}
                language={language}
                compactLandscape
                onUpdateDeck={handleUpdateDeck}
                onCrossfaderChange={(val) => {
                  setCrossfader(val);
                  djEngine.setCrossfader(val, crossfaderCurve);
                }}
                onCurveChange={(curve) => {
                  setCrossfaderCurve(curve);
                  djEngine.setCrossfader(crossfader, curve);
                }}
                onMasterVolumeChange={(val) => {
                  setMasterVolume(val);
                  djEngine.ensureContext();
                  djEngine.setMasterVolume(val);
                }}
                onFxChange={(patch) => {
                  djEngine.ensureContext();
                  setFx((p) => ({ ...p, ...patch }));
                }}
              />
            </div>

            <div className="col-span-4 min-h-0">
              <DeckPanel
                deck={deckB}
                language={language}
                accent={DECK_B_ACCENT}
                compactLandscape
                onTogglePlay={() => void handleTogglePlay('B')}
                onCue={() => void handleCue('B')}
                onSync={() => handleSync('B')}
                onBrake={() => handleBrake('B')}
                onSeek={(s) => handleSeek('B', s)}
                onPitchChange={(p) => handlePitchChange('B', p)}
                onSelectBuiltIn={(tid) => void ensureDeckLoaded('B', tid)}
                onLoadFile={(f) => void handleLoadFile('B', f)}
                onToggleLoop={(b) => void handleToggleLoop('B', b)}
                onHotCue={(i, c) => void handleHotCue('B', i, c)}
                onScratchStart={() => { scratchingRef.current.B = true; }}
                onScratchDelta={(d) => {
                  djEngine.scratchDeck('B', d);
                  setDeckB((p) => ({ ...p, rotation: (p.rotation + d) % 360 }));
                }}
                onScratchEnd={() => { scratchingRef.current.B = false; }}
              />
            </div>
          </div>

          {/* Bottom Full-Width 8×2 Sound Pad Dock */}
          <SoundPadBoard
            activePads={activePads}
            padVolume={padVolume}
            fx={fx}
            activeBeat={activeBeat}
            language={language}
            compactLandscape
            onTriggerPad={handleTriggerPad}
            onPadVolumeChange={(val) => {
              setPadVolume(val);
              djEngine.ensureContext();
              djEngine.setPadVolume(val);
            }}
            onFxChange={(patch) => {
              djEngine.ensureContext();
              setFx((p) => ({ ...p, ...patch }));
            }}
            onToggleBeat={(id) => {
              djEngine.ensureContext();
              setActiveBeat((prev) => (prev === id ? null : id));
            }}
          />
        </main>
      ) : (
        /* DESKTOP & OPTIONAL UPRIGHT PORTRAIT LAYOUT (exact layout preserved!) */
        <main className="flex-1 min-h-0 w-full max-w-[1060px] mx-auto p-2 sm:p-3 flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2 shrink-0">
            <DeckPanel
              deck={deckA}
              language={language}
              accent={DECK_A_ACCENT}
              onTogglePlay={() => void handleTogglePlay('A')}
              onCue={() => void handleCue('A')}
              onSync={() => handleSync('A')}
              onBrake={() => handleBrake('A')}
              onSeek={(s) => handleSeek('A', s)}
              onPitchChange={(p) => handlePitchChange('A', p)}
              onSelectBuiltIn={(tid) => void ensureDeckLoaded('A', tid)}
              onLoadFile={(f) => void handleLoadFile('A', f)}
              onToggleLoop={(b) => void handleToggleLoop('A', b)}
              onHotCue={(i, c) => void handleHotCue('A', i, c)}
              onScratchStart={() => { scratchingRef.current.A = true; }}
              onScratchDelta={(d) => {
                djEngine.scratchDeck('A', d);
                setDeckA((p) => ({ ...p, rotation: (p.rotation + d) % 360 }));
              }}
              onScratchEnd={() => { scratchingRef.current.A = false; }}
            />

            <DeckPanel
              deck={deckB}
              language={language}
              accent={DECK_B_ACCENT}
              onTogglePlay={() => void handleTogglePlay('B')}
              onCue={() => void handleCue('B')}
              onSync={() => handleSync('B')}
              onBrake={() => handleBrake('B')}
              onSeek={(s) => handleSeek('B', s)}
              onPitchChange={(p) => handlePitchChange('B', p)}
              onSelectBuiltIn={(tid) => void ensureDeckLoaded('B', tid)}
              onLoadFile={(f) => void handleLoadFile('B', f)}
              onToggleLoop={(b) => void handleToggleLoop('B', b)}
              onHotCue={(i, c) => void handleHotCue('B', i, c)}
              onScratchStart={() => { scratchingRef.current.B = true; }}
              onScratchDelta={(d) => {
                djEngine.scratchDeck('B', d);
                setDeckB((p) => ({ ...p, rotation: (p.rotation + d) % 360 }));
              }}
              onScratchEnd={() => { scratchingRef.current.B = false; }}
            />
          </div>

          <CenterMixer
            deckA={deckA}
            deckB={deckB}
            meters={meters}
            crossfader={crossfader}
            crossfaderCurve={crossfaderCurve}
            masterVolume={masterVolume}
            fx={fx}
            language={language}
            onUpdateDeck={handleUpdateDeck}
            onCrossfaderChange={(val) => {
              setCrossfader(val);
              djEngine.setCrossfader(val, crossfaderCurve);
            }}
            onCurveChange={(curve) => {
              setCrossfaderCurve(curve);
              djEngine.setCrossfader(crossfader, curve);
            }}
            onMasterVolumeChange={(val) => {
              setMasterVolume(val);
              djEngine.ensureContext();
              djEngine.setMasterVolume(val);
            }}
            onFxChange={(patch) => {
              djEngine.ensureContext();
              setFx((p) => ({ ...p, ...patch }));
            }}
          />

          <SoundPadBoard
            activePads={activePads}
            padVolume={padVolume}
            fx={fx}
            activeBeat={activeBeat}
            language={language}
            onTriggerPad={handleTriggerPad}
            onPadVolumeChange={(val) => {
              setPadVolume(val);
              djEngine.ensureContext();
              djEngine.setPadVolume(val);
            }}
            onFxChange={(patch) => {
              djEngine.ensureContext();
              setFx((p) => ({ ...p, ...patch }));
            }}
            onToggleBeat={(id) => {
              djEngine.ensureContext();
              setActiveBeat((prev) => (prev === id ? null : id));
            }}
          />
        </main>
      )}

      {/* Recording Download Bar */}
      {recordedAudio && (
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-md bg-[#161B24] border border-emerald-500/50 rounded-lg px-3 py-1.5 shadow-2xl flex items-center justify-between gap-2">
          <audio src={recordedAudio.url} controls className="h-7 flex-1 min-w-0" />
          <a
            href={recordedAudio.url}
            download={recordedAudio.name}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isBn ? 'সেভ' : 'Save'}</span>
          </a>
          <button
            type="button"
            onClick={() => {
              URL.revokeObjectURL(recordedAudio.url);
              setRecordedAudio(null);
            }}
            className="p-1 text-slate-400 hover:text-white shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* In-app Settings Panel (Mute, Language, Reset Mixer, Privacy Policy) */}
      <SettingsModal
        open={settingsOpen}
        language={language}
        isMuted={isMuted}
        onClose={() => setSettingsOpen(false)}
        onToggleMute={handleToggleMute}
        onLanguageChange={setLanguage}
        onResetAll={handleResetAll}
      />
    </div>
  );
}
