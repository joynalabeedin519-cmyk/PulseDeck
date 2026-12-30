export type DeckId = 'A' | 'B';
export type Language = 'bn' | 'en';
export type CrossfaderCurve = 'smooth' | 'sharp';

export type SoundPadId =
  | 'airhorn'
  | 'siren'
  | 'bassdrop'
  | 'scratch'
  | 'riser'
  | 'laser'
  | 'cheer'
  | 'spinback'
  | 'kick'
  | 'snare'
  | 'clap'
  | 'hihat'
  | 'openhat'
  | 'dhol'
  | 'crash'
  | 'subhit';

export interface SoundPadConfig {
  id: SoundPadId;
  label: string;
  labelBn: string;
  category: 'fx' | 'drum';
  keyHint: string;
  accent: string;
  glow: string;
}

export const SOUND_PADS: SoundPadConfig[] = [
  // Row 1: Classic DJ FX & Drops
  { id: 'airhorn', label: 'AIRHORN', labelBn: 'এয়ারহর্ন', category: 'fx', keyHint: '1', accent: '#EF4444', glow: 'rgba(239,68,68,0.45)' },
  { id: 'siren', label: 'SIREN', labelBn: 'সাইরেন', category: 'fx', keyHint: '2', accent: '#F97316', glow: 'rgba(249,115,22,0.45)' },
  { id: 'bassdrop', label: 'BASS DROP', labelBn: 'বেস ড্রপ', category: 'fx', keyHint: '3', accent: '#EAB308', glow: 'rgba(234,179,8,0.42)' },
  { id: 'scratch', label: 'SCRATCH', labelBn: 'স্ক্র্যাচ', category: 'fx', keyHint: '4', accent: '#3B82F6', glow: 'rgba(59,130,246,0.45)' },
  { id: 'riser', label: 'RISER FX', labelBn: 'রাইজার', category: 'fx', keyHint: '5', accent: '#06B6D4', glow: 'rgba(6,182,212,0.45)' },
  { id: 'laser', label: 'LASER ZAP', labelBn: 'লেজার', category: 'fx', keyHint: '6', accent: '#10B981', glow: 'rgba(16,185,129,0.45)' },
  { id: 'cheer', label: 'CROWD', labelBn: 'ভিড় উল্লাস', category: 'fx', keyHint: '7', accent: '#F59E0B', glow: 'rgba(245,158,11,0.42)' },
  { id: 'spinback', label: 'REWIND', labelBn: 'রিওয়াইন্ড', category: 'fx', keyHint: '8', accent: '#EC4899', glow: 'rgba(236,72,153,0.42)' },
  // Row 2: Club Drum Kit & Desi Dhol
  { id: 'kick', label: 'KICK', labelBn: 'কিক', category: 'drum', keyHint: 'Q', accent: '#3B82F6', glow: 'rgba(59,130,246,0.42)' },
  { id: 'snare', label: 'SNARE', labelBn: 'স্নেয়ার', category: 'drum', keyHint: 'W', accent: '#6366F1', glow: 'rgba(99,102,241,0.42)' },
  { id: 'clap', label: 'CLAP', labelBn: 'ক্ল্যাপ', category: 'drum', keyHint: 'E', accent: '#10B981', glow: 'rgba(16,185,129,0.42)' },
  { id: 'hihat', label: 'HI-HAT', labelBn: 'হাই-হ্যাট', category: 'drum', keyHint: 'R', accent: '#14B8A6', glow: 'rgba(20,184,166,0.42)' },
  { id: 'openhat', label: 'OPEN HAT', labelBn: 'ওপেন হ্যাট', category: 'drum', keyHint: 'T', accent: '#0EA5E9', glow: 'rgba(14,165,233,0.42)' },
  { id: 'dhol', label: 'DHOL', labelBn: 'ঢোল', category: 'drum', keyHint: 'Y', accent: '#F97316', glow: 'rgba(249,115,22,0.45)' },
  { id: 'crash', label: 'CRASH', labelBn: 'ক্র্যাশ', category: 'drum', keyHint: 'U', accent: '#F59E0B', glow: 'rgba(245,158,11,0.42)' },
  { id: 'subhit', label: '808 SUB', labelBn: 'সাব বেস', category: 'drum', keyHint: 'I', accent: '#EF4444', glow: 'rgba(239,68,68,0.45)' },
];

export interface BuiltInTrackMeta {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  key: string;
  durationSec: number;
  genre: string;
}

export const BUILT_IN_TRACKS: BuiltInTrackMeta[] = [
  { id: 'deep-house', title: 'Midnight Pulse', artist: 'Club Groove', bpm: 124, key: 'Am', durationSec: 15.48, genre: 'Deep House' },
  { id: 'desi-dhol', title: 'Bangla Dhol Trap', artist: 'Desi Bassline', bpm: 128, key: 'Dm', durationSec: 15.0, genre: 'Dhol Trap' },
  { id: 'electro-club', title: 'Electro Anthem', artist: 'Mainstage Mix', bpm: 132, key: 'Fm', durationSec: 14.54, genre: 'Electro' },
  { id: 'chill-bounce', title: 'Rooftop Bounce', artist: 'Lo-Fi Dub', bpm: 96, key: 'Gm', durationSec: 20.0, genre: 'Chill Beat' },
];

export interface DeckState {
  id: DeckId;
  trackId: string;
  title: string;
  artist: string;
  isBuiltIn: boolean;
  bpm: number;
  baseBpm: number;
  musicalKey: string;
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  pitchPercent: number; // -16 to +16
  volume: number; // 0 to 1
  gain: number; // 0.25 to 2.0 (default 1)
  eqHigh: number; // -1 to 1
  eqMid: number; // -1 to 1
  eqLow: number; // -1 to 1
  eqKillHigh: boolean;
  eqKillMid: boolean;
  eqKillLow: boolean;
  filter: number; // -1 (LPF) to +1 (HPF), 0 center
  fxSend: number; // 0 to 1
  pflCue: boolean;
  cuePoint: number;
  hotCues: (number | null)[];
  loopActive: boolean;
  loopBeats: number;
  loopStart: number;
  loopEnd: number;
  waveform: number[];
  isLoaded: boolean;
  rotation: number; // degrees
}

export interface FxRackState {
  echoEnabled: boolean;
  echoMix: number;
  echoFeedback: number;
  echoBeats: 0.25 | 0.5 | 0.75 | 1;
  reverbEnabled: boolean;
  reverbMix: number;
  flangerEnabled: boolean;
  flangerDepth: number;
  padEchoEnabled: boolean;
}

export type SequencerTrackId = 'kick' | 'snare' | 'clap' | 'hihat' | 'openhat' | 'dhol';

export interface SequencerPattern {
  id: string;
  name: string;
  nameBn: string;
  bpm: number;
  steps: Record<SequencerTrackId, boolean[]>;
}
