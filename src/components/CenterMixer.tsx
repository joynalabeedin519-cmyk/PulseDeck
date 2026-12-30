import React from 'react';
import { Headphones } from 'lucide-react';
import type { CrossfaderCurve, DeckId, DeckState, FxRackState, Language } from '../types/dj';
import type { MeterReadings } from '../audio/djEngine';

interface CenterMixerProps {
  deckA: DeckState;
  deckB: DeckState;
  meters: MeterReadings;
  crossfader: number;
  crossfaderCurve: CrossfaderCurve;
  masterVolume: number;
  fx: FxRackState;
  language: Language;
  compactLandscape?: boolean;
  onUpdateDeck: (deckId: DeckId, patch: Partial<DeckState>) => void;
  onCrossfaderChange: (val: number) => void;
  onCurveChange: (curve: CrossfaderCurve) => void;
  onMasterVolumeChange: (val: number) => void;
  onFxChange: (patch: Partial<FxRackState>) => void;
}

const LedBar: React.FC<{ level: number; segments?: number }> = ({ level, segments = 12 }) => {
  const lit = Math.round(Math.min(1, level) * segments);
  return (
    <div className="flex gap-[2px] h-1.5 flex-1 bg-[#090B0E] p-[1px] rounded">
      {Array.from({ length: segments }).map((_, i) => {
        const active = i < lit;
        const r = (i + 1) / segments;
        const color = r > 0.85 ? '#DC2626' : r > 0.62 ? '#D97706' : '#16A34A';
        return (
          <span
            key={i}
            className="flex-1 rounded-[1px]"
            style={{ backgroundColor: active ? color : '#1B1F27' }}
          />
        );
      })}
    </div>
  );
};

export const CenterMixer: React.FC<CenterMixerProps> = ({
  deckA,
  deckB,
  meters,
  crossfader,
  crossfaderCurve,
  masterVolume,
  fx,
  language,
  compactLandscape = false,
  onUpdateDeck,
  onCrossfaderChange,
  onCurveChange,
  onMasterVolumeChange,
  onFxChange,
}) => {
  const isBn = language === 'bn';

  const renderChannelEq = (deck: DeckState, accentClass: string, showFull: boolean) => (
    <div className="flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between text-[9px] leading-none">
        <span className={`font-bold ${accentClass}`}>
          {deck.id} {isBn ? 'ভলিউম' : 'VOL'}
        </span>
        <button
          type="button"
          onClick={() => onUpdateDeck(deck.id, { pflCue: !deck.pflCue })}
          className={`p-0.5 rounded border ${
            deck.pflCue
              ? 'bg-amber-500/25 border-amber-400 text-amber-300'
              : 'bg-transparent border-transparent text-slate-500 hover:text-slate-300'
          }`}
          title={isBn ? 'হেডফোন কিউ' : 'Headphone Cue'}
        >
          <Headphones className="w-2.5 h-2.5" />
        </button>
      </div>
      <input
        type="range" min={0} max={1} step={0.01} value={deck.volume}
        onChange={(e) => onUpdateDeck(deck.id, { volume: parseFloat(e.target.value) })}
        aria-label={`Deck ${deck.id} volume`} className="studio-slider"
      />

      <div className="flex items-center justify-between text-[8px] text-slate-400 leading-none mt-0.5">
        <span>{isBn ? 'বেস' : 'Bass'}</span>
        <span className="font-mono-tech">{deck.eqLow >= 0 ? '+' : ''}{Math.round(deck.eqLow * 10)}</span>
      </div>
      <input
        type="range" min={-1} max={1} step={0.05} value={deck.eqLow}
        onChange={(e) => onUpdateDeck(deck.id, { eqLow: parseFloat(e.target.value), eqKillLow: false })}
        onDoubleClick={() => onUpdateDeck(deck.id, { eqLow: 0, eqKillLow: false })}
        aria-label={`Deck ${deck.id} bass`} className="studio-slider"
      />

      {showFull && (
        <>
          <div className="flex items-center justify-between text-[8px] text-slate-400 leading-none mt-0.5">
            <span>{isBn ? 'মিড' : 'Mid'}</span>
            <span className="font-mono-tech">{deck.eqMid >= 0 ? '+' : ''}{Math.round(deck.eqMid * 10)}</span>
          </div>
          <input
            type="range" min={-1} max={1} step={0.05} value={deck.eqMid}
            onChange={(e) => onUpdateDeck(deck.id, { eqMid: parseFloat(e.target.value), eqKillMid: false })}
            onDoubleClick={() => onUpdateDeck(deck.id, { eqMid: 0, eqKillMid: false })}
            aria-label={`Deck ${deck.id} mid`} className="studio-slider"
          />
        </>
      )}

      <div className="flex items-center justify-between text-[8px] text-slate-400 leading-none mt-0.5">
        <span>{isBn ? 'হাই' : 'High'}</span>
        <span className="font-mono-tech">{deck.eqHigh >= 0 ? '+' : ''}{Math.round(deck.eqHigh * 10)}</span>
      </div>
      <input
        type="range" min={-1} max={1} step={0.05} value={deck.eqHigh}
        onChange={(e) => onUpdateDeck(deck.id, { eqHigh: parseFloat(e.target.value), eqKillHigh: false })}
        onDoubleClick={() => onUpdateDeck(deck.id, { eqHigh: 0, eqKillHigh: false })}
        aria-label={`Deck ${deck.id} high`} className="studio-slider"
      />

      <div className="flex items-center justify-between text-[8px] text-slate-400 leading-none mt-0.5">
        <span>{isBn ? 'ফিল্টার' : 'Filter'}</span>
        <span className="font-mono-tech">
          {Math.abs(deck.filter) < 0.05 ? '0' : deck.filter < 0 ? 'LP' : 'HP'}
        </span>
      </div>
      <input
        type="range" min={-1} max={1} step={0.05} value={deck.filter}
        onChange={(e) => onUpdateDeck(deck.id, { filter: parseFloat(e.target.value) })}
        onDoubleClick={() => onUpdateDeck(deck.id, { filter: 0 })}
        aria-label={`Deck ${deck.id} filter`} className="studio-slider"
      />
    </div>
  );

  if (compactLandscape) {
    return (
      <section
        className="hw-chassis border border-white/[0.09] rounded-xl px-2 py-1.5 flex flex-col justify-between gap-1 h-full min-w-0"
        aria-label="Mixer Controls"
      >
        {/* Top Master + Stereo LED Bar */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[9px] text-slate-300 leading-none">
            <span className="font-semibold text-emerald-400">{isBn ? 'মাস্টার' : 'Master'}</span>
            <span className="font-mono-tech">{Math.round(masterVolume * 100)}%</span>
          </div>
          <input
            type="range" min={0} max={1.15} step={0.01} value={masterVolume}
            onChange={(e) => onMasterVolumeChange(parseFloat(e.target.value))}
            aria-label="Master volume" className="studio-slider"
          />
          <div className="flex gap-1.5">
            <LedBar level={meters.masterL} segments={10} />
            <LedBar level={meters.masterR} segments={10} />
          </div>
        </div>

        {/* Dual A/B EQ + Filter */}
        <div className="grid grid-cols-2 gap-2.5">
          {renderChannelEq(deckA, 'text-blue-400', false)}
          {renderChannelEq(deckB, 'text-orange-400', false)}
        </div>

        {/* FX buttons */}
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => onFxChange({ echoEnabled: !fx.echoEnabled })}
            className={`hw-btn py-0.5 rounded text-[8px] font-bold border ${
              fx.echoEnabled ? 'bg-blue-600/30 border-blue-400 text-blue-200' : 'bg-[#101319] border-white/10 text-slate-400'
            }`}
          >
            {isBn ? 'ইকো' : 'ECHO'}
          </button>
          <button
            type="button"
            onClick={() => onFxChange({ reverbEnabled: !fx.reverbEnabled })}
            className={`hw-btn py-0.5 rounded text-[8px] font-bold border ${
              fx.reverbEnabled ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200' : 'bg-[#101319] border-white/10 text-slate-400'
            }`}
          >
            {isBn ? 'রিভার্ব' : 'REV'}
          </button>
          <button
            type="button"
            onClick={() => onFxChange({ flangerEnabled: !fx.flangerEnabled })}
            className={`hw-btn py-0.5 rounded text-[8px] font-bold border ${
              fx.flangerEnabled ? 'bg-amber-600/30 border-amber-400 text-amber-200' : 'bg-[#101319] border-white/10 text-slate-400'
            }`}
          >
            {isBn ? 'ফ্ল্যাঞ্জ' : 'FLG'}
          </button>
        </div>

        {/* Crossfader well */}
        <div className="hw-well rounded-md px-2 py-1 flex items-center gap-1.5">
          <span className="font-display text-[10px] font-bold text-blue-400">A</span>
          <input
            type="range" min={0} max={1} step={0.01} value={crossfader}
            onChange={(e) => onCrossfaderChange(parseFloat(e.target.value))}
            onDoubleClick={() => onCrossfaderChange(0.5)}
            aria-label="Crossfader" className="studio-crossfader flex-1"
          />
          <span className="font-display text-[10px] font-bold text-orange-400">B</span>
        </div>
      </section>
    );
  }

  return (
    <section
      className="hw-chassis border border-white/[0.09] rounded-xl px-3 py-2.5 flex flex-col gap-2 shrink-0"
      aria-label="Mixer Controls"
    >
      <div className="grid grid-cols-12 gap-3 items-center">
        <div className="col-span-4">
          {renderChannelEq(deckA, 'text-blue-400', true)}
        </div>

        {/* Center Master Volume, L/R LED Ladder & FX Switches */}
        <div className="col-span-4 flex flex-col gap-2 border-x border-white/[0.07] px-3 min-w-0">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] text-slate-300 leading-none">
              <span className="font-semibold text-emerald-400">{isBn ? 'মাস্টার ভলিউম' : 'Master'}</span>
              <span className="font-mono-tech">{Math.round(masterVolume * 100)}%</span>
            </div>
            <input
              type="range" min={0} max={1.15} step={0.01} value={masterVolume}
              onChange={(e) => onMasterVolumeChange(parseFloat(e.target.value))}
              aria-label="Master volume" className="studio-slider"
            />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <span className="font-mono-tech text-[8px] text-slate-500 w-2">L</span>
              <LedBar level={meters.masterL} segments={14} />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono-tech text-[8px] text-slate-500 w-2">R</span>
              <LedBar level={meters.masterR} segments={14} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onFxChange({ echoEnabled: !fx.echoEnabled })}
              className={`hw-btn py-1.5 rounded-md text-[10px] font-semibold border ${
                fx.echoEnabled ? 'bg-blue-600/30 border-blue-400 text-blue-200' : 'bg-[#101319] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {isBn ? 'ইকো' : 'Echo'}
            </button>
            <button
              type="button"
              onClick={() => onFxChange({ reverbEnabled: !fx.reverbEnabled })}
              className={`hw-btn py-1.5 rounded-md text-[10px] font-semibold border ${
                fx.reverbEnabled ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200' : 'bg-[#101319] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {isBn ? 'রিভার্ব' : 'Reverb'}
            </button>
            <button
              type="button"
              onClick={() => onFxChange({ flangerEnabled: !fx.flangerEnabled })}
              className={`hw-btn py-1.5 rounded-md text-[10px] font-semibold border ${
                fx.flangerEnabled ? 'bg-amber-600/30 border-amber-400 text-amber-200' : 'bg-[#101319] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {isBn ? 'ফ্ল্যাঞ্জার' : 'Flanger'}
            </button>
          </div>
        </div>

        <div className="col-span-4">
          {renderChannelEq(deckB, 'text-orange-400', true)}
        </div>
      </div>

      {/* Tactile Crossfader Bay */}
      <div className="hw-well rounded-lg px-3 py-1.5 flex items-center gap-3">
        <span className="font-display text-xs font-bold text-blue-400">A</span>
        <div className="flex-1 flex flex-col gap-1">
          <input
            type="range" min={0} max={1} step={0.01} value={crossfader}
            onChange={(e) => onCrossfaderChange(parseFloat(e.target.value))}
            onDoubleClick={() => onCrossfaderChange(0.5)}
            aria-label="Crossfader" className="studio-crossfader"
          />
          <div className="flex justify-between px-2 pointer-events-none">
            {Array.from({ length: 9 }).map((_, i) => (
              <span key={i} className={`w-[1px] ${i === 4 ? 'h-1.5 bg-slate-300' : 'h-1 bg-slate-600'}`} />
            ))}
          </div>
        </div>
        <span className="font-display text-xs font-bold text-orange-400">B</span>
        <button
          type="button"
          onClick={() => onCurveChange(crossfaderCurve === 'smooth' ? 'sharp' : 'smooth')}
          className="hw-btn px-2 py-1 rounded bg-[#1B1F27] border border-white/10 text-[9px] font-medium text-slate-300 whitespace-nowrap"
          title="Crossfader curve"
        >
          {crossfaderCurve === 'smooth' ? (isBn ? 'স্মুথ' : 'Smooth') : (isBn ? 'কাট' : 'Cut')}
        </button>
      </div>
    </section>
  );
};
