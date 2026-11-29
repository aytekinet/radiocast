import React, { useEffect, useRef } from 'react';
import { audioEngine, PlaybackStatus } from '../services/audioEngine';

interface AudioVisualizerProps {
  status: PlaybackStatus;
  barCount?: number;
  colorTheme?: string;
  className?: string;
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = React.memo(({
  status,
  barCount = 20,
  colorTheme = 'emerald',
  className = ''
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animationId: number | null = null;
    const analyser = audioEngine.getAudioAnalyser();
    const dataArray = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    let phase = 0;

    const drawStatic = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const barWidth = Math.max(2, (width / barCount) - 2);
      ctx.fillStyle = '#27272A';

      for (let i = 0; i < barCount; i++) {
        const x = i * (barWidth + 2);
        const barHeight = 3;
        const y = height - barHeight;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barWidth, barHeight, [1.5, 1.5, 0, 0]);
        } else {
          ctx.rect(x, y, barWidth, barHeight);
        }
        ctx.fill();
      }
    };

    if (status === 'idle' || status === 'paused' || prefersReducedMotion) {
      drawStatic();
      return;
    }

    let lastTime = 0;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
    const targetFps = isMobile ? 20 : 25;
    const fpsInterval = 1000 / targetFps;

    if (import.meta.env.DEV && typeof window !== 'undefined') {
      (window as any).__DEV_VISUALIZER_LOOPS__ = ((window as any).__DEV_VISUALIZER_LOOPS__ || 0) + 1;
    }

    const stopLoop = () => {
      if (animationId !== null) {
        cancelAnimationFrame(animationId);
        animationId = null;
      }
    };

    const render = (currentTime: number) => {
      if (document.visibilityState === 'hidden') {
        stopLoop();
        return;
      }

      const elapsed = currentTime - lastTime;
      if (elapsed < fpsInterval) {
        animationId = requestAnimationFrame(render);
        return;
      }
      lastTime = currentTime - (elapsed % fpsInterval);

      const width = canvas.width;
      const height = canvas.height;

      ctx.clearRect(0, 0, width, height);

      const isPlaying = status === 'playing';

      let hasRealAudio = false;
      if (analyser && dataArray && isPlaying) {
        analyser.getByteFrequencyData(dataArray);
        for (let j = 0; j < Math.min(10, dataArray.length); j++) {
          if (dataArray[j] > 0) {
            hasRealAudio = true;
            break;
          }
        }
      }

      const barWidth = Math.max(2, (width / barCount) - 2);
      ctx.fillStyle = isPlaying ? '#10B981' : '#52525B';
      phase += 0.18;

      for (let i = 0; i < barCount; i++) {
        let barHeight = 3;

        if (isPlaying) {
          if (hasRealAudio && dataArray && dataArray[i]) {
            barHeight = Math.max(4, (dataArray[i] / 255) * height);
          } else {
            const s1 = Math.sin(phase * 1.5 + i * 0.5);
            const s2 = Math.cos(phase * 2.2 + i * 0.8);
            const s3 = Math.sin(phase * 0.7 + i * 1.2);
            const combined = (s1 + s2 + s3 + 3) / 6;
            const variance = 0.35 + ((i * 7 + 3) % 11) * 0.06;
            barHeight = Math.max(4, combined * (height - 2) * variance);
          }
        } else if (status === 'connecting' || status === 'buffering') {
          barHeight = Math.max(4, Math.sin(phase + i * 0.4) * (height / 2.5) + (height / 3));
        }

        const x = i * (barWidth + 2);
        const y = height - barHeight;

        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barWidth, barHeight, [1.5, 1.5, 0, 0]);
        } else {
          ctx.rect(x, y, barWidth, barHeight);
        }
        ctx.fill();
      }

      animationId = requestAnimationFrame(render);
    };

    if (document.visibilityState === 'visible') {
      animationId = requestAnimationFrame(render);
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && (status === 'playing' || status === 'connecting')) {
        if (animationId === null) {
          animationId = requestAnimationFrame(render);
        }
      } else if (document.visibilityState === 'hidden') {
        stopLoop();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (import.meta.env.DEV && typeof window !== 'undefined') {
        (window as any).__DEV_VISUALIZER_LOOPS__ = Math.max(0, ((window as any).__DEV_VISUALIZER_LOOPS__ || 1) - 1);
      }
    };
  }, [status, barCount, colorTheme]);

  return (
    <canvas
      ref={canvasRef}
      width={barCount * 8}
      height={32}
      className={`rounded-md ${className}`}
    />
  );
});
