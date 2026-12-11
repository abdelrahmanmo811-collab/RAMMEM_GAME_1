import { useState } from 'react';
import { ArrowLeft, ArrowRight, Volume2 } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { EMBLEM_URL } from '../services/puzzleService';
import type { Language } from '../types/game';

interface IntroScreenProps {
  language: Language;
  onContinue: () => void;
  onBack: () => void;
  onPlayNarration: () => void;
}

export function IntroScreen({
  language,
  onContinue,
  onBack,
  onPlayNarration,
}: IntroScreenProps) {
  const t = TRANSLATIONS[language];
  const [emblemFailed, setEmblemFailed] = useState(false);
  const ForwardIcon = language === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <section className="mx-auto flex min-h-[calc(100vh-65px)] max-w-5xl items-center px-6 py-10">
      <div className="grid w-full grid-cols-1 items-center gap-10 rounded-2xl border border-[#D4AF37]/25 bg-[#12100D]/95 p-8 md:grid-cols-12 md:p-12">
        <div className="flex justify-center md:col-span-5">
          {!emblemFailed ? (
            <img
              src={EMBLEM_URL}
              alt={t.intro.title}
              referrerPolicy="no-referrer"
              onError={() => setEmblemFailed(true)}
              className="aspect-square w-full max-w-[280px] rounded-2xl border border-[#D4AF37]/25 object-cover"
            />
          ) : (
            <div className="flex aspect-square w-full max-w-[280px] items-center justify-center rounded-2xl border border-[#D4AF37]/25 bg-[#1B1712] font-display text-4xl font-bold text-[#E8C96A]">
              {t.brandTitle}
            </div>
          )}
        </div>

        <div className="flex flex-col items-start gap-6 md:col-span-7">
          <h1 className="font-display text-3xl font-bold text-[#E8C96A] sm:text-4xl">
            {t.intro.title}
          </h1>

          <p className="text-lg leading-relaxed text-[#EDE3CE]">
            {t.intro.story}
          </p>

          <p className="text-sm leading-relaxed text-[#A89B82]">
            {t.intro.missionNote}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onContinue}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-6 py-3 text-sm font-bold text-[#090807] transition-colors hover:bg-[#E8C96A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.intro.beginBtn}</span>
              <ForwardIcon className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onPlayNarration}
              className="inline-flex items-center gap-2 rounded-lg border border-[#149A9A]/45 bg-[#1B1712] px-4 py-3 text-sm font-semibold text-[#EDE3CE] transition-colors hover:border-[#149A9A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Volume2 className="h-4 w-4 text-[#149A9A]" aria-hidden="true" />
              <span>{t.intro.listenBtn}</span>
            </button>

            <button
              type="button"
              onClick={onBack}
              className="rounded-lg px-4 py-3 text-sm font-medium text-[#A89B82] transition-colors hover:text-[#EDE3CE] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.intro.backBtn}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
