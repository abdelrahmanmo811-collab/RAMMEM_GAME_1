import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import type { GameSettings } from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onClearHistory: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onUpdateSettings,
  onClearHistory,
  onClose,
}: SettingsModalProps) {
  const t = TRANSLATIONS[settings.language];
  const [cleared, setCleared] = useState(false);

  const handleClear = () => {
    onClearHistory();
    setCleared(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090807]/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#D4AF37]/30 bg-[#12100D] p-6 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between border-b border-[#D4AF37]/15 pb-4">
          <h2
            id="settings-title"
            className="font-display text-2xl font-bold text-[#E8C96A]"
          >
            {t.settings.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.settings.closeBtn}
            className="rounded-lg p-2 text-[#A89B82] hover:bg-[#1B1712] hover:text-[#EDE3CE] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 space-y-5">
          {/* Language Segmented Selector */}
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-[#EDE3CE]">
              {t.settings.languageLabel}
            </span>
            <div className="flex rounded-lg bg-[#1B1712] p-1">
              <button
                type="button"
                onClick={() => onUpdateSettings({ language: 'ar' })}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  settings.language === 'ar'
                    ? 'bg-[#D4AF37] text-[#090807]'
                    : 'text-[#A89B82] hover:text-[#EDE3CE]'
                }`}
              >
                العربية
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ language: 'en' })}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  settings.language === 'en'
                    ? 'bg-[#D4AF37] text-[#090807]'
                    : 'text-[#A89B82] hover:text-[#EDE3CE]'
                }`}
              >
                English
              </button>
            </div>
          </div>

          {/* Toggles */}
          {(
            [
              ['voiceEnabled', t.settings.voiceLabel],
              ['sfxEnabled', t.settings.sfxLabel],
              ['musicEnabled', t.settings.musicLabel],
              ['wristRotationEnabled', t.settings.wristRotateLabel],
            ] as const
          ).map(([key, label]) => {
            const active = settings[key];
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-4 border-t border-[#D4AF37]/10 pt-4"
              >
                <div>
                  <div className="text-sm font-medium text-[#EDE3CE]">
                    {label}
                  </div>
                  {key === 'wristRotationEnabled' && (
                    <div className="mt-0.5 text-xs text-[#A89B82]">
                      {t.settings.wristRotateDesc}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  onClick={() => onUpdateSettings({ [key]: !active })}
                  className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-[#149A9A] bg-[#149A9A]/20 text-[#4AE3E3]'
                      : 'border-[#D4AF37]/20 bg-[#1B1712] text-[#A89B82]'
                  }`}
                >
                  {active
                    ? settings.language === 'ar'
                      ? 'مفعّل'
                      : 'On'
                    : settings.language === 'ar'
                      ? 'متوقف'
                      : 'Off'}
                </button>
              </div>
            );
          })}

          <div className="border-t border-[#D4AF37]/15 pt-4">
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E07A5F]/40 bg-[#2A1812]/60 px-4 py-2 text-xs font-semibold text-[#F4B8A8] hover:bg-[#2A1812] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {cleared ? t.settings.resetDone : t.settings.resetDataBtn}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#D4AF37] px-6 py-2.5 text-sm font-bold text-[#090807] hover:bg-[#E8C96A] cursor-pointer"
          >
            {t.settings.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
