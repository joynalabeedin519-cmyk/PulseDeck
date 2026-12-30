import React, { useState } from 'react';
import { X, Volume2, VolumeX, Globe, Shield, ChevronLeft, RotateCcw } from 'lucide-react';
import type { Language } from '../types/dj';

interface SettingsModalProps {
  open: boolean;
  language: Language;
  isMuted: boolean;
  onClose: () => void;
  onToggleMute: () => void;
  onLanguageChange: (lang: Language) => void;
  onResetAll: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  language,
  isMuted,
  onClose,
  onToggleMute,
  onLanguageChange,
  onResetAll,
}) => {
  const [view, setView] = useState<'main' | 'privacy'>('main');
  const isBn = language === 'bn';

  if (!open) return null;

  const handleClose = () => {
    setView('main');
    onClose();
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'সেটিংস' : 'Settings'}
    >
      <div
        className="hw-chassis w-full max-w-sm rounded-xl border border-white/12 overflow-hidden flex flex-col max-h-[92%]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.08] bg-[#14171D] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {view === 'privacy' && (
              <button
                type="button"
                onClick={() => setView('main')}
                className="p-1 -ml-1 rounded hover:bg-white/10 text-slate-300 hover:text-white"
                aria-label={isBn ? 'পেছনে যান' : 'Back'}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-display text-sm font-bold text-white truncate">
              {view === 'privacy'
                ? isBn ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'
                : isBn ? 'সেটিংস · Talvoro' : 'Settings · Talvoro'}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {view === 'main' ? (
          <div className="p-3.5 flex flex-col gap-2.5 overflow-y-auto">
            {/* 1. Mute Toggle */}
            <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[#0E1116] border border-white/[0.07]">
              <div className="flex items-center gap-2.5 min-w-0">
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-red-400 shrink-0" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">
                    {isBn ? 'সাউন্ড মিউট' : 'Mute Audio'}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {isMuted
                      ? isBn ? 'সব সাউন্ড এখন বন্ধ আছে' : 'All output is muted'
                      : isBn ? 'সব সাউন্ড চালু আছে' : 'Master audio is active'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleMute}
                aria-pressed={isMuted}
                className={`hw-btn px-3 py-1.5 rounded-md text-[11px] font-bold border whitespace-nowrap ${
                  isMuted
                    ? 'bg-red-600/30 border-red-500 text-red-200'
                    : 'bg-emerald-600/25 border-emerald-500/80 text-emerald-200'
                }`}
              >
                {isMuted ? (isBn ? 'মিউট চালু' : 'Muted') : (isBn ? 'চালু' : 'On')}
              </button>
            </div>

            {/* 2. Language (English / বাংলা) */}
            <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[#0E1116] border border-white/[0.07]">
              <div className="flex items-center gap-2.5 min-w-0">
                <Globe className="w-4 h-4 text-blue-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">
                    {isBn ? 'ভাষা (Language)' : 'Language'}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {isBn ? 'বাংলা অথবা English বাছাই করুন' : 'Choose English or Bangla'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-[#161A22] p-0.5 rounded-md border border-white/10 shrink-0">
                <button
                  type="button"
                  onClick={() => onLanguageChange('bn')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                    isBn ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  বাংলা
                </button>
                <button
                  type="button"
                  onClick={() => onLanguageChange('en')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                    !isBn ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            {/* 3. Reset Mixer (helpful standard DJ utility) */}
            <button
              type="button"
              onClick={() => {
                onResetAll();
                handleClose();
              }}
              className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[#0E1116] hover:bg-[#141922] border border-white/[0.07] text-left transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <RotateCcw className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">
                    {isBn ? 'মিক্সার রিসেট' : 'Reset Mixer'}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {isBn ? 'ভলিউম, EQ ও সব সাউন্ড নরমাল করুন' : 'Reset EQ, filter, speed & stop SFX'}
                  </div>
                </div>
              </div>
            </button>

            {/* 4. Privacy Policy */}
            <button
              type="button"
              onClick={() => setView('privacy')}
              className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[#0E1116] hover:bg-[#141922] border border-white/[0.07] text-left transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Shield className="w-4 h-4 text-slate-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">
                    {isBn ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {isBn ? 'আপনার ডেটা ও ফাইল সুরক্ষা তথ্য' : 'How Talvoro handles your audio & data'}
                  </div>
                </div>
              </div>
              <span className="text-xs text-slate-500">›</span>
            </button>
          </div>
        ) : (
          <div className="p-4 flex flex-col gap-2.5 text-xs leading-relaxed text-slate-300 overflow-y-auto">
            {isBn ? (
              <>
                <p>
                  <strong className="text-white">Talvoro</strong> সম্পূর্ণ আপনার নিজের ডিভাইসে ও ব্রাউজারে চলে। আমরা আপনার কোনো ব্যক্তিগত তথ্য সংগ্রহ করি না।
                </p>
                <p>
                  আপনি যে গানগুলো (<span className="font-mono-tech">MP3 / WAV</span>) লোড করেন, সেগুলো শুধুমাত্র আপনার ফোন বা কম্পিউটারেই প্রসেস হয়—কোনো সার্ভারে আপলোড হয় না।
                </p>
                <p>
                  আপনার রেকর্ড করা ডিজে মিক্স সরাসরি আপনার নিজের ডিভাইসে ডাউনলোড হয়। কোনো ট্র্যাকিং কুকি বা লুকানো ডেটা শেয়ারিং নেই।
                </p>
                <p className="text-[10px] text-slate-500 pt-1 border-t border-white/[0.06]">
                  Talvoro · সর্বশেষ হালনাগাদ ২০২৬
                </p>
              </>
            ) : (
              <>
                <p>
                  <strong className="text-white">Talvoro</strong> runs completely locally inside your browser. We do not collect, store, or share your personal information.
                </p>
                <p>
                  Any audio files (<span className="font-mono-tech">MP3 / WAV</span>) you load remain strictly on your own device and are never uploaded to any server.
                </p>
                <p>
                  Mixes you record are saved directly to your device when you press Save. No tracking cookies, accounts, or analytics scripts are used.
                </p>
                <p className="text-[10px] text-slate-500 pt-1 border-t border-white/[0.06]">
                  Talvoro · Updated 2026
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
