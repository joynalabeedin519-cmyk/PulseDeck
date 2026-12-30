import React from 'react';
import { Volume2 } from 'lucide-react';
import { SOUND_PADS, type FxRackState, type Language, type SoundPadId } from '../types/dj';

interface SoundPadBoardProps {
  activePads: Record<string, boolean>;
  padVolume: number;
  fx: FxRackState;
  activeBeat: string | null;
  language: Language;
  compactLandscape?: boolean;
  onTriggerPad: (id: SoundPadId) => void;
  onPadVolumeChange: (val: number) => void;
  onFxChange: (patch: Partial<FxRackState>) => void;
  onToggleBeat: (beatId: string) => void;
}

export const SoundPadBoard: React.FC<SoundPadBoardProps> = ({
  activePads,
  padVolume,
  fx,
  activeBeat,
  language,
  compactLandscape = false,
  onTriggerPad,
  onPadVolumeChange,
  onFxChange,
  onToggleBeat,
}) => {
  const isBn = language === 'bn';

  return (
    <section
      className={`hw-chassis border border-white/[0.09] rounded-xl flex flex-col min-h-0 ${
        compactLandscape ? 'p-1.5 gap-1 shrink-0' : 'p-2.5 sm:p-3 gap-2 flex-1'
      }`}
      aria-label="DJ Sound Pads"
    >
      {!compactLandscape && (
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            {[
              { id: 'dhol', label: isBn ? 'ঢোল বিট' : 'Dhol Beat' },
              { id: 'club', label: isBn ? 'ক্লাব বিট' : 'Club Beat' },
              { id: 'trap', label: isBn ? 'ট্র্যাপ' : 'Trap' },
            ].map((b) => {
              const on = activeBeat === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onToggleBeat(b.id)}
                  className={`hw-btn px-2.5 py-1 rounded-md text-[10px] font-semibold border whitespace-nowrap ${
                    on
                      ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                      : 'bg-[#101319] border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onFxChange({ padEchoEnabled: !fx.padEchoEnabled })}
              className={`hw-btn px-2.5 py-1 rounded-md text-[10px] font-semibold border whitespace-nowrap ${
                fx.padEchoEnabled
                  ? 'bg-blue-600/25 border-blue-400 text-blue-200'
                  : 'bg-[#101319] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {isBn ? 'ইকো' : 'Pad Echo'}
            </button>

            <div className="hidden sm:flex items-center gap-1.5 w-24">
              <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="range"
                min={0}
                max={1.25}
                step={0.01}
                value={padVolume}
                onChange={(e) => onPadVolumeChange(parseFloat(e.target.value))}
                aria-label="Pad volume"
                className="studio-slider"
              />
            </div>
          </div>
        </div>
      )}

      {/* 16 matte-rubber handcrafted MPC sound pads */}
      <div
        className={`grid gap-1.5 ${
          compactLandscape ? 'grid-cols-8' : 'grid-cols-4 md:grid-cols-8 flex-1 min-h-0'
        }`}
      >
        {SOUND_PADS.map((pad) => {
          const isLit = Boolean(activePads[pad.id]);
          return (
            <button
              key={pad.id}
              type="button"
              data-active={isLit}
              onPointerDown={(e) => {
                e.preventDefault();
                onTriggerPad(pad.id);
              }}
              className={`mpc-pad relative rounded-lg border flex flex-col items-center justify-center p-1 text-center overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                compactLandscape ? 'h-[45px]' : 'min-h-[46px] h-full'
              }`}
              style={{
                background: isLit
                  ? `linear-gradient(180deg, ${pad.accent}48 0%, ${pad.accent}24 100%)`
                  : 'linear-gradient(180deg, #1E222A 0%, #15181F 100%)',
                borderColor: isLit ? pad.accent : 'rgba(255,255,255,0.09)',
                boxShadow: isLit
                  ? `0 0 12px ${pad.accent}55, inset 0 1px 0 rgba(255,255,255,0.22)`
                  : `inset 0 1px 0 rgba(255,255,255,0.07), inset 0 -2px 0 ${pad.accent}90, 0 2px 4px rgba(0,0,0,0.4)`,
              }}
            >
              <span
                className={`font-display font-semibold tracking-wide text-slate-100 leading-tight truncate max-w-full ${
                  compactLandscape ? 'text-[9px]' : 'text-[10px] sm:text-xs'
                }`}
              >
                {isBn ? pad.labelBn : pad.label}
              </span>
              {!compactLandscape && (
                <span className="font-mono-tech text-[8px] text-slate-500 mt-0.5 leading-none">
                  {pad.keyHint}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
};
