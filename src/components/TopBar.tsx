import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import type { Language, ScreenId } from '../types/game';

interface TopBarProps {
  language: Language;
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onOpenHowTo: () => void;
  onOpenSettings: () => void;
  onStartAction: () => void;
}

export function TopBar({
  language,
  activeScreen,
  onNavigate,
  onOpenHowTo,
  onOpenSettings,
  onStartAction,
}: TopBarProps) {
  const t = TRANSLATIONS[language];
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [activeScreen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleMobileAction = (fn: () => void) => {
    setMobileOpen(false);
    fn();
  };

  return (
    <header className="relative z-30 border-b border-[#D4AF37]/20 bg-[#090807]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:gap-8 sm:px-6 sm:py-3.5">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleMobileAction(() => onNavigate('menu'))}
          className="font-display text-lg font-bold tracking-wide text-[#E8C96A] transition-colors hover:text-[#F6E2A5] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#149A9A] sm:text-xl whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t.brandTitle}
        </button>

        {/* Zone 2: Clean single-line desktop navigation links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium text-[#A89B82]"
        >
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              activeScreen === 'menu'
                ? 'border-[#D4AF37] text-[#EDE3CE]'
                : 'border-transparent hover:text-[#EDE3CE]'
            }`}
          >
            {t.nav.menu}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('training')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              activeScreen === 'training'
                ? 'border-[#149A9A] text-[#4AE3E3]'
                : 'border-transparent hover:text-[#EDE3CE]'
            }`}
          >
            {t.nav.training}
          </button>
          <button
            type="button"
            onClick={onOpenHowTo}
            className="py-1 border-b-2 border-transparent transition-colors hover:text-[#EDE3CE] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.nav.howToPlay}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              activeScreen === 'dashboard'
                ? 'border-[#D4AF37] text-[#EDE3CE]'
                : 'border-transparent hover:text-[#EDE3CE]'
            }`}
          >
            {t.nav.analytics}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="py-1 border-b-2 border-transparent transition-colors hover:text-[#EDE3CE] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.nav.settings}
          </button>
        </nav>

        {/* Zone 3: Primary action + compact mobile menu toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleMobileAction(onStartAction)}
            className="rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#090807] transition-colors hover:bg-[#E8C96A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#149A9A] sm:px-5 sm:py-2.5 sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.nav.startAction}
          </button>

          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="mobile-primary-nav"
            aria-label={
              mobileOpen
                ? t.nav.mobileMenuCloseLabel
                : t.nav.mobileMenuOpenLabel
            }
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-[#D4AF37]/30 bg-[#1B1712] p-2 text-[#E8C96A] transition-colors hover:bg-[#262018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#149A9A] md:hidden cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Mobile Navigation Drawer (< md) */}
      {mobileOpen && (
        <nav
          id="mobile-primary-nav"
          aria-label="Mobile Primary"
          className="border-t border-[#D4AF37]/15 bg-[#090807]/95 px-4 py-3 md:hidden"
        >
          <div className="grid grid-cols-2 gap-2 text-xs font-medium">
            <button
              type="button"
              onClick={() => handleMobileAction(() => onNavigate('menu'))}
              className={`rounded-lg border px-3 py-2.5 text-start transition-colors cursor-pointer ${
                activeScreen === 'menu'
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#E8C96A]'
                  : 'border-[#D4AF37]/20 bg-[#12100D] text-[#EDE3CE] hover:bg-[#1B1712]'
              }`}
            >
              {t.nav.menu}
            </button>
            <button
              type="button"
              onClick={() => handleMobileAction(() => onNavigate('training'))}
              className={`rounded-lg border px-3 py-2.5 text-start transition-colors cursor-pointer ${
                activeScreen === 'training'
                  ? 'border-[#149A9A] bg-[#149A9A]/15 text-[#4AE3E3]'
                  : 'border-[#D4AF37]/20 bg-[#12100D] text-[#EDE3CE] hover:bg-[#1B1712]'
              }`}
            >
              {t.nav.training}
            </button>
            <button
              type="button"
              onClick={() => handleMobileAction(onOpenHowTo)}
              className="rounded-lg border border-[#D4AF37]/20 bg-[#12100D] px-3 py-2.5 text-start text-[#EDE3CE] transition-colors hover:bg-[#1B1712] cursor-pointer"
            >
              {t.nav.howToPlay}
            </button>
            <button
              type="button"
              onClick={() => handleMobileAction(() => onNavigate('dashboard'))}
              className={`rounded-lg border px-3 py-2.5 text-start transition-colors cursor-pointer ${
                activeScreen === 'dashboard'
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#E8C96A]'
                  : 'border-[#D4AF37]/20 bg-[#12100D] text-[#EDE3CE] hover:bg-[#1B1712]'
              }`}
            >
              {t.nav.analytics}
            </button>
            <button
              type="button"
              onClick={() => handleMobileAction(onOpenSettings)}
              className="col-span-2 rounded-lg border border-[#D4AF37]/20 bg-[#12100D] px-3 py-2.5 text-start text-[#EDE3CE] transition-colors hover:bg-[#1B1712] cursor-pointer"
            >
              {t.nav.settings}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
