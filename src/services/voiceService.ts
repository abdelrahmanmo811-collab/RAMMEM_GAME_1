import type { Language } from '../types/game';

export type NarrationListener = (text: string | null) => void;

class VoiceService {
  private enabled = true;
  private listener: NarrationListener | null = null;
  private clearTimer: number | null = null;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.cancelSpeech();
    }
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public onNarrationText(listener: NarrationListener): () => void {
    this.listener = listener;
    return () => {
      if (this.listener === listener) {
        this.listener = null;
      }
    };
  }

  public cancelSpeech(): void {
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech synthesis cancellation edge cases
      }
    }
  }

  public speak(text: string, language: Language): void {
    // Always surface readable text feedback even if speechSynthesis is unavailable
    if (this.clearTimer !== null) {
      window.clearTimeout(this.clearTimer);
      this.clearTimer = null;
    }
    this.listener?.(text);
    this.clearTimer = window.setTimeout(() => {
      this.listener?.(null);
    }, 5200);

    if (!this.enabled || !this.isSupported()) {
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === 'ar' ? 'ar-EG' : 'en-US';
      utterance.rate = language === 'ar' ? 0.95 : 1.0;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const prefix = language === 'ar' ? 'ar' : 'en';
        const match =
          voices.find((v) => v.lang.toLowerCase().startsWith(`${prefix}-eg`)) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
        if (match) {
          utterance.voice = match;
        }
      }

      window.speechSynthesis.speak(utterance);
    } catch {
      // Fallback text banner is already active
    }
  }
}

export const voiceService = new VoiceService();
