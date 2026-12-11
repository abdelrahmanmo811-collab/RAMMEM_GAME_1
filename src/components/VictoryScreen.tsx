import { useEffect, useRef, useState } from 'react';
import { BarChart3, RotateCcw } from 'lucide-react';
import { DIFFICULTY_LABELS, TRANSLATIONS } from '../i18n/translations';
import { MASK_IMAGE_URL } from '../services/puzzleService';
import type { Language, SessionRecord } from '../types/game';

interface VictoryScreenProps {
  language: Language;
  session: SessionRecord;
  onRestart: () => void;
  onViewAnalytics: () => void;
  onBackMenu: () => void;
}

interface CelebrationParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
}

export function VictoryScreen({
  language,
  session,
  onRestart,
  onViewAnalytics,
  onBackMenu,
}: VictoryScreenProps) {
  const t = TRANSLATIONS[language];
  const [maskFailed, setMaskFailed] = useState(false);
  const particleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = particleCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const colors = ['#F6E2A5', '#D4AF37', '#E8C96A', '#149A9A'];
    const particles: CelebrationParticle[] = Array.from({ length: 55 }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: canvas.height * (0.3 + Math.random() * 0.7),
      vx: (Math.random() - 0.5) * 0.8,
      vy: -(0.5 + Math.random() * 1.4),
      size: 1.8 + Math.random() * 3.2,
      alpha: 0.35 + Math.random() * 0.6,
      color: colors[i % colors.length],
    }));

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -12) {
          p.y = canvas.height + 10;
          p.x = Math.random() * canvas.width;
        }
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <section className="relative mx-auto max-w-6xl px-6 py-10">
      <div className="relative grid grid-cols-1 items-center gap-10 overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[#12100D]/95 p-8 shadow-[0_0_80px_rgba(212,175,55,0.12)] lg:grid-cols-12 lg:p-10">
        <canvas
          ref={particleCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* Restored Golden Mask */}
        <div className="relative z-10 flex justify-center lg:col-span-5">
          <div className="relative rounded-2xl border border-[#D4AF37]/40 bg-[#090807] p-4">
            <div
              aria-hidden="true"
              className="animate-gold-ring pointer-events-none absolute inset-2 rounded-xl border border-[#E8C96A]/35"
            />
            {!maskFailed ? (
              <img
                src={MASK_IMAGE_URL}
                alt={t.victory.title}
                referrerPolicy="no-referrer"
                onError={() => setMaskFailed(true)}
                className="relative z-10 aspect-[3/4] w-full max-w-[300px] rounded-xl object-cover"
              />
            ) : (
              <div className="flex aspect-[3/4] w-full max-w-[300px] items-center justify-center rounded-xl bg-[#1B1712] font-display text-3xl font-bold text-[#E8C96A]">
                {t.brandTitle}
              </div>
            )}
          </div>
        </div>

        {/* Real Session Statistics & Actions */}
        <div className="relative z-10 flex flex-col gap-6 lg:col-span-7">
          <div>
            <h1 className="font-display text-3xl font-bold text-[#E8C96A] sm:text-4xl">
              {t.victory.title}
            </h1>
            <p className="mt-2 text-base text-[#C7B99D]">{t.victory.subtitle}</p>
          </div>

          <div className="grid grid-cols-2 gap-4 border-y border-[#D4AF37]/20 py-5 sm:grid-cols-3">
            <div>
              <div className="text-xs text-[#A89B82]">
                {t.victory.completedLabel}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#EDE3CE] tabular-nums">
                {session.completedPieces}/{session.totalPieces}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#A89B82]">
                {t.victory.accuracyLabel}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#E8C96A] tabular-nums">
                {session.accuracyPercent}%
              </div>
            </div>

            <div>
              <div className="text-xs text-[#A89B82]">
                {t.victory.avgTimeLabel}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#EDE3CE] tabular-nums">
                {(session.averagePlacementTimeMs / 1000).toFixed(1)}s
              </div>
            </div>

            <div>
              <div className="text-xs text-[#A89B82]">
                {t.victory.stabilityLabel}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#149A9A] tabular-nums">
                {session.motionPerformancePercent === null && session.stabilityScorePercent === 0
                  ? '—'
                  : `${session.stabilityScorePercent}%`}
              </div>
            </div>

            <div className="col-span-2 sm:col-span-2">
              <div className="text-xs text-[#A89B82]">
                {t.victory.finalDifficultyLabel}
              </div>
              <div className="mt-1 text-xl font-bold text-[#E8C96A]">
                {DIFFICULTY_LABELS[session.finalDifficulty][language]}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-6 py-3.5 text-sm font-bold text-[#090807] transition-colors hover:bg-[#E8C96A] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t.victory.restartBtn}</span>
            </button>

            <button
              type="button"
              onClick={onViewAnalytics}
              className="inline-flex items-center gap-2 rounded-lg border border-[#149A9A]/50 bg-[#1B1712] px-5 py-3.5 text-sm font-semibold text-[#EDE3CE] transition-colors hover:border-[#149A9A] whitespace-nowrap cursor-pointer"
            >
              <BarChart3 className="h-4 w-4 text-[#149A9A]" aria-hidden="true" />
              <span>{t.victory.viewAnalyticsBtn}</span>
            </button>

            <button
              type="button"
              onClick={onBackMenu}
              className="rounded-lg px-4 py-3 text-sm font-medium text-[#A89B82] hover:text-[#EDE3CE] whitespace-nowrap cursor-pointer"
            >
              {t.victory.menuBtn}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
