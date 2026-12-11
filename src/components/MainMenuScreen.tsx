import { useState } from 'react';
import { BarChart3, BookOpen, Globe, Play, Settings, Target } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { MASK_IMAGE_URL, TEMPLE_BACKDROP_URL } from '../services/puzzleService';
import type { Language } from '../types/game';

interface MainMenuScreenProps {
  language: Language;
  onToggleLanguage: () => void;
  onStartRestoration: () => void;
  onOpenTraining: () => void;
  onOpenHowTo: () => void;
  onOpenSettings: () => void;
  onOpenAnalytics: () => void;
}

export function MainMenuScreen({
  language,
  onToggleLanguage,
  onStartRestoration,
  onOpenTraining,
  onOpenHowTo,
  onOpenSettings,
  onOpenAnalytics,
}: MainMenuScreenProps) {
  const t = TRANSLATIONS[language];
  const [maskFailed, setMaskFailed] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  return (
    <section className="relative min-h-[calc(100vh-65px)] overflow-hidden">
      {/* Temple atmospheric backdrop */}
      {!bgFailed && (
        <img
          src={TEMPLE_BACKDROP_URL}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#090807]/85 via-[#090807]/70 to-[#090807]"
      />

      <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-6 py-10 lg:grid-cols-12 lg:py-14">
        {/* Primary Content Column */}
        <div className="flex flex-col items-start gap-6 lg:col-span-7">
          <div className="flex items-center gap-3 text-sm font-medium text-[#149A9A]">
            <span>{t.menu.kicker}</span>
          </div>

          <div className="space-y-4">
            <div className="flex items-baseline gap-4">
              <span className="font-display text-4xl font-bold tracking-wider text-[#E8C96A] sm:text-5xl">
                {t.brandTitle}
              </span>
              <span className="text-lg font-medium text-[#A89B82]">
                {t.brandSub}
              </span>
            </div>

            <h1 className="font-display max-w-2xl text-3xl font-bold leading-tight text-[#EDE3CE] sm:text-5xl">
              {t.menu.headline}
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#C7B99D] sm:text-lg">
              {t.menu.subheadline}
            </p>
          </div>

          {/* Primary + Secondary Controls */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onStartRestoration}
              className="inline-flex items-center gap-2.5 rounded-lg bg-[#D4AF37] px-7 py-3.5 text-base font-bold text-[#090807] transition-colors hover:bg-[#E8C96A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#149A9A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>{t.menu.startBtn}</span>
            </button>

            <button
              type="button"
              onClick={onOpenTraining}
              className="inline-flex items-center gap-2 rounded-lg border border-[#149A9A]/40 bg-[#1B1712]/90 px-5 py-3.5 text-sm font-semibold text-[#4AE3E3] transition-colors hover:border-[#4AE3E3] hover:bg-[#262018] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Target className="h-4 w-4 text-[#149A9A]" aria-hidden="true" />
              <span>{t.menu.trainingBtn}</span>
            </button>

            <button
              type="button"
              onClick={onOpenHowTo}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/35 bg-[#1B1712]/90 px-5 py-3.5 text-sm font-semibold text-[#EDE3CE] transition-colors hover:border-[#D4AF37] hover:bg-[#262018] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="h-4 w-4 text-[#E8C96A]" aria-hidden="true" />
              <span>{t.menu.howToBtn}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAnalytics}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/25 bg-[#1B1712]/80 px-5 py-3.5 text-sm font-semibold text-[#EDE3CE] transition-colors hover:border-[#149A9A] hover:bg-[#262018] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BarChart3 className="h-4 w-4 text-[#149A9A]" aria-hidden="true" />
              <span>{t.menu.analyticsBtn}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#A89B82] transition-colors hover:bg-[#1B1712] hover:text-[#EDE3CE] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span>{t.menu.settingsBtn}</span>
            </button>

            <span className="text-[#D4AF37]/30" aria-hidden="true">
              ·
            </span>

            <button
              type="button"
              onClick={onToggleLanguage}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#E8C96A] transition-colors hover:bg-[#1B1712] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
              <span>{t.menu.langToggle}</span>
            </button>
          </div>

          {/* Unboxed metadata line */}
          <p className="border-t border-[#D4AF37]/15 pt-4 text-xs text-[#A89B82] sm:text-sm">
            {t.menu.specsLine}
          </p>
        </div>

        {/* Hero Artifact Column */}
        <div className="relative flex items-center justify-center lg:col-span-5">
          <div className="relative flex w-full max-w-md items-center justify-center rounded-2xl border border-[#D4AF37]/25 bg-[#12100D]/80 p-6 shadow-2xl">
            <div
              aria-hidden="true"
              className="animate-gold-ring pointer-events-none absolute inset-4 rounded-full border border-[#D4AF37]/20"
            />
            {!maskFailed ? (
              <img
                src={MASK_IMAGE_URL}
                alt={t.brandTitle}
                referrerPolicy="no-referrer"
                onError={() => setMaskFailed(true)}
                className="relative z-10 aspect-[3/4] w-full max-w-[340px] rounded-xl object-cover shadow-[0_0_60px_rgba(212,175,55,0.18)]"
              />
            ) : (
              <div className="relative z-10 flex aspect-[3/4] w-full max-w-[340px] flex-col items-center justify-center rounded-xl bg-gradient-to-b from-[#2A2112] to-[#090807] p-6 text-center">
                <span className="font-display text-4xl font-bold text-[#E8C96A]">
                  {t.brandTitle}
                </span>
                <span className="mt-2 text-sm text-[#A89B82]">{t.brandSub}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
