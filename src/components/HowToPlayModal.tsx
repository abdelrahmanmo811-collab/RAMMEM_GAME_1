import { X } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import type { Language } from '../types/game';

interface HowToPlayModalProps {
  language: Language;
  onClose: () => void;
}

export function HowToPlayModal({ language, onClose }: HowToPlayModalProps) {
  const t = TRANSLATIONS[language];

  const steps = [
    { title: t.howTo.step1Title, desc: t.howTo.step1Desc },
    { title: t.howTo.step2Title, desc: t.howTo.step2Desc },
    { title: t.howTo.step3Title, desc: t.howTo.step3Desc },
    { title: t.howTo.step4Title, desc: t.howTo.step4Desc },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="howto-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090807]/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[#D4AF37]/30 bg-[#12100D] p-6 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between border-b border-[#D4AF37]/15 pb-4">
          <h2
            id="howto-title"
            className="font-display text-2xl font-bold text-[#E8C96A]"
          >
            {t.howTo.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.howTo.closeBtn}
            className="rounded-lg p-2 text-[#A89B82] hover:bg-[#1B1712] hover:text-[#EDE3CE] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {steps.map((step) => (
            <div
              key={step.title}
              className="rounded-xl border border-[#D4AF37]/15 bg-[#1B1712] p-4"
            >
              <h3 className="text-sm font-bold text-[#E8C96A]">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#C7B99D]">
                {step.desc}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-[#149A9A]/30 bg-[#0E1A1A]/70 p-4">
          <h3 className="text-sm font-bold text-[#4AE3E3]">
            {t.howTo.mouseTitle}
          </h3>
          <p className="mt-1 text-sm text-[#C7B99D]">{t.howTo.mouseDesc}</p>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#D4AF37] px-6 py-2.5 text-sm font-bold text-[#090807] hover:bg-[#E8C96A] cursor-pointer"
          >
            {t.howTo.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
