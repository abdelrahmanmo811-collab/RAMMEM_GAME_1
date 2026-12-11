import { useEffect, useMemo, useRef } from 'react';
import {
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Activity, Target, Trash2 } from 'lucide-react';
import {
  SKILL_LABELS,
  TRAINING_DIFFICULTY_LABELS,
  TRANSLATIONS,
} from '../i18n/translations';
import { buildTrainingProfile } from '../services/smartTrainingService';
import type {
  Language,
  SessionRecord,
  TrainingExerciseRun,
} from '../types/game';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend
);

interface TrainingProgressSectionProps {
  language: Language;
  sessions: SessionRecord[];
  trainingHistory: TrainingExerciseRun[];
  onOpenTraining: () => void;
  onClearTrainingHistory: () => void;
}

export function TrainingProgressSection({
  language,
  sessions,
  trainingHistory,
  onOpenTraining,
  onClearTrainingHistory,
}: TrainingProgressSectionProps) {
  const t = TRANSLATIONS[language];
  const chartCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);

  const profile = useMemo(
    () => buildTrainingProfile(sessions, trainingHistory),
    [sessions, trainingHistory]
  );

  const validTrendRuns = useMemo(() => {
    return [...trainingHistory]
      .reverse()
      .filter(
        (r) =>
          r.metrics.hasSufficientData &&
          r.metrics.primaryScore !== null &&
          Number.isFinite(r.metrics.primaryScore)
      );
  }, [trainingHistory]);

  const completedCount = useMemo(
    () => trainingHistory.filter((r) => r.completed).length,
    [trainingHistory]
  );

  const trainingStateLabel = useMemo(() => {
    if (trainingHistory.length === 0) return t.training.dashboardStateNoData;
    if (validTrendRuns.length === 0) return t.training.dashboardStateInsufficient;
    return t.training.dashboardStateReady;
  }, [
    t.training.dashboardStateInsufficient,
    t.training.dashboardStateNoData,
    t.training.dashboardStateReady,
    trainingHistory.length,
    validTrendRuns.length,
  ]);

  useEffect(() => {
    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
      chartInstanceRef.current = null;
    }

    const canvas = chartCanvasRef.current;
    if (!canvas || validTrendRuns.length === 0) return;

    const labels = validTrendRuns.map((r, i) => `#${i + 1} · ${SKILL_LABELS[r.skillId][language]}`);
    const scores = validTrendRuns.map((r) =>
      Math.round((r.metrics.primaryScore ?? 0) * 100)
    );

    chartInstanceRef.current = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: t.training.summaryPrimaryScoreLabel,
            data: scores,
            borderColor: '#4AE3E3',
            backgroundColor: 'rgba(20, 154, 154, 0.16)',
            tension: 0.25,
            pointRadius: 4.5,
            pointBackgroundColor: '#E8C96A',
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            min: 0,
            max: 100,
            grid: { color: 'rgba(212, 175, 55, 0.08)' },
            ticks: { color: '#A89B82' },
          },
          x: {
            grid: { color: 'rgba(212, 175, 55, 0.05)' },
            ticks: { color: '#A89B82', maxRotation: 25, minRotation: 0 },
          },
        },
        plugins: {
          legend: {
            labels: { color: '#EDE3CE', boxWidth: 12 },
          },
        },
      },
    });

    return () => {
      chartInstanceRef.current?.destroy();
      chartInstanceRef.current = null;
    };
  }, [language, t.training.summaryPrimaryScoreLabel, validTrendRuns]);

  return (
    <div
      id="smart-training-progress"
      className="mt-8 rounded-2xl border border-[#149A9A]/30 bg-[#12100D] p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D4AF37]/15 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#149A9A]">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{trainingStateLabel}</span>
          </div>
          <h2 className="mt-1 font-display text-xl font-bold text-[#E8C96A]">
            {t.training.dashboardSectionTitle}
          </h2>
          <p className="mt-1 text-sm text-[#A89B82]">
            {t.training.dashboardSectionSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenTraining}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#149A9A] px-4 py-2 text-xs font-bold text-[#090807] hover:bg-[#4AE3E3] whitespace-nowrap cursor-pointer"
          >
            <Target className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.training.dashboardGoTrainingBtn}</span>
          </button>

          {trainingHistory.length > 0 && (
            <button
              type="button"
              onClick={onClearTrainingHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E07A5F]/35 bg-[#1B1712] px-3.5 py-2 text-xs font-semibold text-[#F4B8A8] hover:bg-[#2A1812] whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.training.dashboardClearHistoryBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Training Summary Metrics */}
      <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <div className="text-xs text-[#A89B82]">
            {t.training.dashboardCompletedCount}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#E8C96A]">
            {completedCount}
          </div>
        </div>

        <div>
          <div className="text-xs text-[#A89B82]">
            {t.training.dashboardTotalRunsCount}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#EDE3CE]">
            {trainingHistory.length}
          </div>
        </div>

        <div>
          <div className="text-xs text-[#A89B82]">
            {t.training.dashboardStrengthsLabel}
          </div>
          <div className="mt-1 text-sm font-semibold text-[#4AE3E3]">
            {profile.strengths.length > 0
              ? profile.strengths.map((s) => SKILL_LABELS[s][language]).join(' · ')
              : t.training.dashboardNoneDetected}
          </div>
        </div>

        <div>
          <div className="text-xs text-[#A89B82]">
            {t.training.dashboardWeaknessesLabel}
          </div>
          <div className="mt-1 text-sm font-semibold text-[#F4B8A8]">
            {profile.weaknesses.length > 0
              ? profile.weaknesses
                  .map((w) => SKILL_LABELS[w.skillId][language])
                  .join(' · ')
              : t.training.dashboardNoneDetected}
          </div>
        </div>
      </div>

      {/* Chart + Next Steps */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h3 className="text-sm font-semibold text-[#EDE3CE]">
            {t.training.dashboardChartTitle}
          </h3>
          <div className="mt-3 h-64 w-full">
            {validTrendRuns.length > 0 ? (
              <canvas ref={chartCanvasRef} />
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60 p-4 text-center text-sm text-[#A89B82]">
                {t.training.dashboardChartInsufficient}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <h3 className="text-sm font-semibold text-[#EDE3CE]">
            {t.training.dashboardNextStepsTitle}
          </h3>
          <div className="mt-3 space-y-2.5">
            {profile.recommendations.length > 0 ? (
              profile.recommendations.slice(0, 3).map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#E8C96A]">
                    <span>{language === 'ar' ? rec.titleAr : rec.titleEn}</span>
                    <span className="font-mono tabular-nums text-[#149A9A]">
                      {TRAINING_DIFFICULTY_LABELS[rec.difficulty][language]}
                    </span>
                  </div>
                  <p className="mt-1 leading-relaxed text-[#A89B82]">
                    {language === 'ar' ? rec.reasonAr : rec.reasonEn}
                  </p>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60 p-4 text-xs leading-relaxed text-[#A89B82]">
                {language === 'ar' ? profile.guidanceAr : profile.guidanceEn}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Training History Log */}
      <div className="mt-6">
        <h3 className="text-sm font-semibold text-[#EDE3CE]">
          {t.training.dashboardHistoryTitle}
        </h3>
        {trainingHistory.length === 0 ? (
          <p className="mt-2 text-sm text-[#A89B82]">
            {t.training.dashboardHistoryEmpty}
          </p>
        ) : (
          <div className="mt-3 max-h-64 overflow-y-auto divide-y divide-[#D4AF37]/10 rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60 px-4">
            {trainingHistory.map((run) => (
              <div
                key={run.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-[#EDE3CE]">
                    {SKILL_LABELS[run.skillId][language]}
                    <span className="mx-1.5 text-[#A89B82]">·</span>
                    <span className="font-normal text-[#A89B82]">
                      {TRAINING_DIFFICULTY_LABELS[run.difficulty][language]}
                    </span>
                    <span className="mx-1.5 text-[#A89B82]">·</span>
                    <span className="font-normal text-[#A89B82]">
                      {run.trackingSource === 'camera'
                        ? t.training.arenaModeCamera
                        : t.training.arenaModeMouse}
                    </span>
                  </div>
                  <div className="text-[#A89B82]">
                    {new Date(run.startedAt).toLocaleString(
                      language === 'ar' ? 'ar-EG' : 'en-US',
                      { dateStyle: 'short', timeStyle: 'short' }
                    )}
                    {' · '}
                    {run.completed
                      ? t.training.summaryCompletedLabel
                      : t.training.summaryExitedEarlyLabel}
                    {' · '}
                    <span className="font-mono tabular-nums">
                      {run.repsCompleted}/{run.repsTarget}
                    </span>
                  </div>
                </div>

                <div className="font-mono text-sm font-bold tabular-nums text-[#4AE3E3]">
                  {run.metrics.hasSufficientData && run.metrics.primaryScore !== null
                    ? `${Math.round(run.metrics.primaryScore * 100)}%`
                    : t.training.insufficientSkillData}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="mt-4 text-xs text-[#A89B82]">
        {t.training.dashboardDisclaimer}
      </p>
    </div>
  );
}
