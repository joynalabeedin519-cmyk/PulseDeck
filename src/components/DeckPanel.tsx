import React, { useRef, useState } from 'react';
import { Play, Pause, Upload, Disc } from 'lucide-react';
import { BUILT_IN_TRACKS, type DeckState, type Language } from '../types/dj';
import { WaveformView } from './WaveformView';

interface DeckPanelProps {
  deck: DeckState;
  language: Language;
  accent: string;
  compactLandscape?: boolean;
  onTogglePlay: () => void;
  onCue: () => void;
  onSync: () => void;
  onBrake: () => void;
  onSeek: (seconds: number) => void;
  onPitchChange: (pitch: number) => void;
  onSelectBuiltIn: (trackId: string) => void;
  onLoadFile: (file: File) => void;
  onToggleLoop: (beats: number) => void;
  onHotCue: (index: number, clear?: boolean) => void;
  onScratchDelta: (deltaDeg: number) => void;
  onScratchStart: () => void;
  onScratchEnd: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
}

export const DeckPanel: React.FC<DeckPanelProps> = ({
  deck,
  language,
  accent,
  compactLandscape = false,
  onTogglePlay,
  onCue,
  onSync,
  onBrake,
  onSeek,
  onPitchChange,
  onSelectBuiltIn,
  onLoadFile,
  onToggleLoop,
  onHotCue,
  onScratchDelta,
  onScratchStart,
  onScratchEnd,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const lastAngleRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const isBn = language === 'bn';

  const calcAngle = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return (Math.atan2(clientY - (rect.top + rect.height / 2), clientX - (rect.left + rect.width / 2)) * 180) / Math.PI;
  };

  const progress = deck.duration > 0 ? Math.max(0, Math.min(1, deck.currentTime / deck.duration)) : 0;
  const ringR = 44;
  const circ = 2 * Math.PI * ringR;

  return (
    <section
      className={`hw-chassis border border-white/[0.09] rounded-xl flex flex-col justify-between min-w-0 min-h-0 ${
        compactLandscape ? 'p-1.5 gap-1 h-full' : 'p-2.5 sm:p-3 gap-2'
      }`}
      aria-label={`Deck ${deck.id}`}
    >
      {/* Track header: Deck letter, dropdown, elapsed timer, upload button */}
      <div className="flex items-center gap-1.5 min-w-0 shrink-0">
        <span
          className="font-display text-xs font-bold shrink-0 px-1.5 py-0.5 rounded bg-[#0D0F13] border border-white/10"
          style={{ color: accent }}
        >
          {deck.id}
        </span>

        <select
          aria-label={`Deck ${deck.id} track`}
          value={deck.isBuiltIn ? deck.trackId : 'custom'}
          onChange={(e) => {
            if (e.target.value !== 'custom') onSelectBuiltIn(e.target.value);
          }}
          className={`flex-1 min-w-0 bg-[#0D0F13] border border-white/10 rounded-md px-2 text-slate-200 truncate focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
            compactLandscape ? 'py-0.5 text-[10px]' : 'py-1 text-xs'
          }`}
        >
          {!deck.isBuiltIn && <option value="custom">{deck.title}</option>}
          {BUILT_IN_TRACKS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title} · {t.bpm} BPM
            </option>
          ))}
        </select>

        {!compactLandscape && (
          <span className="hidden sm:inline font-mono-tech text-[10px] text-slate-400 shrink-0">
            {formatClock(deck.currentTime)}/{formatClock(deck.duration)}
          </span>
        )}

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="hw-btn shrink-0 inline-flex items-center gap-1 px-1.5 py-1 rounded-md bg-[#22262F] hover:bg-[#2A2F3A] border border-white/10 text-[10px] font-medium text-slate-200"
          title={isBn ? 'নিজের MP3/WAV গান লোড করুন' : 'Load your own audio file'}
          aria-label={isBn ? 'গান লোড' : 'Load Track'}
        >
          <Upload className="w-3 h-3" />
          {!compactLandscape && <span className="hidden sm:inline">{isBn ? 'গান' : 'File'}</span>}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              onLoadFile(f);
              e.target.value = '';
            }
          }}
          className="hidden"
        />
      </div>

      {/* Recessed waveform scrubber */}
      <WaveformView
        peaks={deck.waveform}
        currentTime={deck.currentTime}
        duration={deck.duration}
        cuePoint={deck.cuePoint}
        hotCues={deck.hotCues}
        loopActive={deck.loopActive}
        loopStart={deck.loopStart}
        loopEnd={deck.loopEnd}
        accent={accent}
        onSeek={onSeek}
        heightClass={compactLandscape ? 'h-5' : 'h-7'}
      />

      {/* Center: Vinyl Platter + Speed / Hot Cues / Loops */}
      <div className="flex items-center justify-center gap-2 sm:gap-3 min-h-0 flex-1">
        <div
          ref={wheelRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            lastAngleRef.current = calcAngle(e.clientX, e.clientY);
            setDragging(true);
            onScratchStart();
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            const a = calcAngle(e.clientX, e.clientY);
            let d = a - lastAngleRef.current;
            if (d > 180) d -= 360;
            if (d < -180) d += 360;
            lastAngleRef.current = a;
            onScratchDelta(d);
          }}
          onPointerUp={(e) => {
            if (!dragging) return;
            e.currentTarget.releasePointerCapture(e.pointerId);
            setDragging(false);
            onScratchEnd();
          }}
          onPointerCancel={(e) => {
            if (!dragging) return;
            e.currentTarget.releasePointerCapture(e.pointerId);
            setDragging(false);
            onScratchEnd();
          }}
          className={`relative shrink-0 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing select-none ${
            compactLandscape ? 'w-[74px] h-[74px]' : 'w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28'
          }`}
          style={{
            touchAction: 'none',
            background: '#111419',
            boxShadow: dragging
              ? `0 0 0 2px ${accent}, 0 6px 18px rgba(0,0,0,0.75)`
              : 'inset 0 1px 0 rgba(255,255,255,0.12), 0 6px 16px rgba(0,0,0,0.65)',
          }}
          title={isBn ? 'হাত দিয়ে ঘুরিয়ে স্ক্র্যাচ করুন' : 'Drag platter to scratch'}
        >
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r={ringR} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3.5" />
            <circle
              cx="50"
              cy="50"
              r={ringR}
              fill="none"
              stroke={accent}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - progress)}
              transform="rotate(-90 50 50)"
            />
          </svg>
          <div
            className="w-[82%] h-[82%] rounded-full vinyl-platter flex items-center justify-center relative"
            style={{ transform: `rotate(${deck.rotation}deg)` }}
          >
            <span
              className="absolute top-1.5 w-1.5 h-3.5 rounded-full"
              style={{ backgroundColor: accent, boxShadow: `0 0 6px ${accent}99` }}
            />
          </div>
          <div
            className={`absolute rounded-full bg-[#111419] border border-white/15 flex flex-col items-center justify-center pointer-events-none ${
              compactLandscape ? 'w-8 h-8' : 'w-9 h-9 sm:w-11 sm:h-11'
            }`}
          >
            <span className="font-mono-tech text-[9px] sm:text-[11px] font-bold text-white leading-none">
              {deck.bpm.toFixed(0)}
            </span>
            <span className="text-[7px] text-slate-400 leading-none mt-0.5">BPM</span>
          </div>
        </div>

        {/* Speed slider, Hot Cues (C1-C3), and Loop buttons */}
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[9px] text-slate-400 leading-none">
              <span>{isBn ? 'স্পিড' : 'Speed'}</span>
              <button
                type="button"
                onClick={() => onPitchChange(0)}
                className="font-mono-tech text-slate-200 hover:text-white"
                title={isBn ? 'নরমাল স্পিডে ফিরুন' : 'Reset speed to 0%'}
              >
                {deck.pitchPercent >= 0 ? '+' : ''}{deck.pitchPercent.toFixed(0)}%
              </button>
            </div>
            <input
              type="range"
              min={-16}
              max={16}
              step={0.5}
              value={deck.pitchPercent}
              onChange={(e) => onPitchChange(parseFloat(e.target.value))}
              aria-label={`Deck ${deck.id} speed`}
              className="studio-slider"
            />
          </div>

          {/* Hot Cues: C1, C2, C3 */}
          <div className="grid grid-cols-3 gap-1">
            {[0, 1, 2].map((i) => {
              const isSet = deck.hotCues[i] !== null;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => onHotCue(i, false)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onHotCue(i, true);
                  }}
                  className={`hw-btn py-0.5 rounded text-[9px] font-mono-tech font-semibold border ${
                    isSet
                      ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                      : 'bg-[#101319] border-white/10 text-slate-400 hover:text-white'
                  }`}
                  title={isSet ? (isBn ? 'সেখানে যান (রাইট-ক্লিকে মুছুন)' : 'Jump (right-click clears)') : (isBn ? 'পয়েন্ট সেট করুন' : 'Set cue')}
                >
                  C{i + 1}
                </button>
              );
            })}
          </div>

          {/* Loop buttons: 1, 2, 4, 8 beats */}
          <div className="grid grid-cols-4 gap-1">
            {[1, 2, 4, 8].map((b) => {
              const active = deck.loopActive && deck.loopBeats === b;
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => onToggleLoop(b)}
                  className={`hw-btn py-0.5 rounded text-[9px] font-mono-tech font-semibold border ${
                    active
                      ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                      : 'bg-[#101319] border-white/10 text-slate-400 hover:text-white'
                  }`}
                  title={`${b} beat loop`}
                >
                  {b}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Transport: CUE / PLAY / BRAKE / SYNC */}
      <div className="grid grid-cols-12 gap-1 shrink-0">
        <button
          type="button"
          onClick={onCue}
          className={`hw-btn col-span-3 rounded-md bg-[#1C1F26] border border-amber-500/45 text-amber-300 font-bold hover:bg-amber-500/15 ${
            compactLandscape ? 'h-7 text-[9px]' : 'h-8 sm:h-9 text-[10px] sm:text-xs'
          }`}
        >
          {isBn ? 'কিউ' : 'CUE'}
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          className={`hw-btn col-span-4 rounded-md border font-bold flex items-center justify-center gap-1 ${
            compactLandscape ? 'h-7 text-[9px]' : 'h-8 sm:h-9 text-[10px] sm:text-xs'
          }`}
          style={{
            backgroundColor: deck.isPlaying ? accent : '#22262F',
            borderColor: deck.isPlaying ? accent : `${accent}88`,
            color: '#FFFFFF',
          }}
        >
          {deck.isPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
          <span>{deck.isPlaying ? (isBn ? 'বিরতি' : 'PAUSE') : (isBn ? 'প্লে' : 'PLAY')}</span>
        </button>

        <button
          type="button"
          onClick={onBrake}
          className={`hw-btn col-span-2 rounded-md bg-[#1C1F26] border border-white/12 text-slate-300 hover:text-white flex items-center justify-center ${
            compactLandscape ? 'h-7' : 'h-8 sm:h-9'
          }`}
          title={isBn ? 'ব্রেক (ধীরে থামানো)' : 'Vinyl brake stop'}
          aria-label={isBn ? 'ব্রেক' : 'Brake'}
        >
          <Disc className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onSync}
          className={`hw-btn col-span-3 rounded-md bg-[#1C1F26] border border-white/12 text-slate-200 font-bold hover:bg-white/10 ${
            compactLandscape ? 'h-7 text-[9px]' : 'h-8 sm:h-9 text-[10px] sm:text-xs'
          }`}
          title={isBn ? 'অন্য গানের স্পিডের সাথে মিলান' : 'Sync tempo'}
        >
          {isBn ? 'সিঙ্ক' : 'SYNC'}
        </button>
      </div>
    </section>
  );
};
