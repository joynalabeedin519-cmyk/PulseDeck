import React, { useEffect, useRef } from 'react';

interface WaveformViewProps {
  peaks: number[];
  currentTime: number;
  duration: number;
  cuePoint: number;
  hotCues: (number | null)[];
  loopActive: boolean;
  loopStart: number;
  loopEnd: number;
  accent: string;
  onSeek: (seconds: number) => void;
  heightClass?: string;
}

export const WaveformView: React.FC<WaveformViewProps> = ({
  peaks,
  currentTime,
  duration,
  cuePoint,
  hotCues,
  loopActive,
  loopStart,
  loopEnd,
  accent,
  onSeek,
  heightClass = 'h-7',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(60, Math.floor(rect.width));
    const height = Math.max(20, Math.floor(rect.height));
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#090B0F';
    ctx.fillRect(0, 0, width, height);

    if (loopActive && duration > 0 && loopEnd > loopStart) {
      const lx = (loopStart / duration) * width;
      const lw = ((loopEnd - loopStart) / duration) * width;
      ctx.fillStyle = 'rgba(22, 163, 74, 0.25)';
      ctx.fillRect(lx, 0, lw, height);
    }

    const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
    const barCount = Math.min(peaks.length || 80, 80);
    const step = (peaks.length || 80) / barCount;
    const gap = 1;
    const barWidth = Math.max(1, width / barCount - gap);

    for (let i = 0; i < barCount; i++) {
      const amp = peaks.length > 0 ? peaks[Math.floor(i * step)] : 0.16;
      const h = Math.max(2, amp * (height * 0.84));
      const x = (i / barCount) * width;
      const y = (height - h) / 2;
      ctx.fillStyle = i / barCount <= progress ? accent : 'rgba(148, 163, 184, 0.35)';
      ctx.fillRect(x, y, barWidth, h);
    }

    if (duration > 0) {
      const cueX = (cuePoint / duration) * width;
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(cueX - 0.75, 0, 1.5, height);

      hotCues.forEach((hc) => {
        if (hc !== null) {
          const hx = (hc / duration) * width;
          ctx.fillStyle = '#10B981';
          ctx.fillRect(hx - 0.75, 0, 1.5, 6);
        }
      });

      const px = progress * width;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - 1, 0, 2, height);
    }
  }, [peaks, currentTime, duration, cuePoint, hotCues, loopActive, loopStart, loopEnd, accent]);

  const seekFromEvent = (clientX: number, target: HTMLCanvasElement) => {
    if (duration <= 0) return;
    const rect = target.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        seekFromEvent(e.clientX, e.currentTarget);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) seekFromEvent(e.clientX, e.currentTarget);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      className={`w-full ${heightClass} rounded border border-white/10 cursor-pointer block shrink-0`}
      style={{ touchAction: 'none' }}
    />
  );
};
