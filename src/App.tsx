import {
  Component,
  useCallback,
  useEffect,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { Volume2 } from 'lucide-react';
import { AmbientParticles } from './components/AmbientParticles';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { CalibrationScreen } from './components/CalibrationScreen';
import { FullHandSandboxModal } from './components/FullHandSandboxModal';
import { GameScreen } from './components/GameScreen';
import { HowToPlayModal } from './components/HowToPlayModal';
import { IntroScreen } from './components/IntroScreen';
import { MainMenuScreen } from './components/MainMenuScreen';
import { SettingsModal } from './components/SettingsModal';
import { SmartTrainingScreen } from './components/SmartTrainingScreen';
import { TopBar } from './components/TopBar';
import { VictoryScreen } from './components/VictoryScreen';
import { TRANSLATIONS } from './i18n/translations';
import { audioService } from './services/audioService';
import { cameraService } from './services/cameraService';
import {
  isGestureDiagnosticsEnabled,
  setGestureDiagnosticsEnabled,
} from './services/fullHandFeatureFlags';
import {
  clearAllSessions,
  clearTrainingHistory,
  loadSessions,
  loadSettings,
  loadTrainingState,
  saveSessionRecord,
  saveSettings,
  saveTrainingRun,
} from './services/storageService';
import { voiceService } from './services/voiceService';
import type {
  ControlMode,
  GameSettings,
  Language,
  ScreenId,
  SessionRecord,
  TrainingExerciseRun,
} from './types/game';

interface AppErrorBoundaryProps {
  children: ReactNode;
  language?: Language;
  resetKey?: string | number;
  onReturnToMenu?: () => void;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  recoveryEpoch: number;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  public state: AppErrorBoundaryState = {
    hasError: false,
    error: null,
    errorInfo: null,
    recoveryEpoch: 0,
  };

  public static getDerivedStateFromError(
    error: Error
  ): Partial<AppErrorBoundaryState> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[RAMMEM ErrorBoundary]', error, errorInfo);
    this.setState({ errorInfo });
  }

  public componentDidUpdate(prevProps: AppErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null, errorInfo: null });
    }
  }

  private getLanguage(): Language {
    if (this.props.language === 'ar' || this.props.language === 'en') {
      return this.props.language;
    }
    try {
      return loadSettings().language;
    } catch {
      return 'ar';
    }
  }

  private handleReturnToMenu = () => {
    try {
      cameraService.stopCamera();
      audioService.stopAmbient();
      voiceService.cancelSpeech();
    } catch {
      // Ignore cleanup failures during error recovery
    }
    this.setState((prev) => ({
      hasError: false,
      error: null,
      errorInfo: null,
      recoveryEpoch: prev.recoveryEpoch + 1,
    }));
    this.props.onReturnToMenu?.();
  };

  private handleReload = () => {
    try {
      window.location.reload();
    } catch {
      this.handleReturnToMenu();
    }
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return (
        <div key={this.state.recoveryEpoch} className="contents">
          {this.props.children}
        </div>
      );
    }

    const lang = this.getLanguage();
    const isAr = lang === 'ar';
    const title = isAr
      ? 'حدث خطأ غير متوقع في عرض الواجهة'
      : 'An unexpected display error occurred';
    const subtitle = isAr
      ? 'تم إيقاف الشاشة المتأثرة بأمان لحماية بياناتك. لم يتم حذف أي سجل جلسات أو تدريب من جهازك.'
      : 'The affected view was safely stopped to protect your session. No saved session or training history was deleted.';
    const menuLabel = isAr ? 'العودة إلى القائمة الرئيسية' : 'Return to Main Menu';
    const reloadLabel = isAr ? 'إعادة تحميل التطبيق' : 'Reload Application';
    const diagSummary = isAr
      ? 'تفاصيل الخطأ للمطورين'
      : 'Developer Error Diagnostics';

    const errorDetails = [
      this.state.error
        ? `${this.state.error.name}: ${this.state.error.message}`
        : 'Unknown error',
      this.state.errorInfo?.componentStack ?? this.state.error?.stack ?? '',
    ]
      .filter(Boolean)
      .join('\n');

    return (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        role="alert"
        className="mx-auto flex min-h-[70vh] max-w-2xl items-center justify-center px-6 py-12 text-[#EDE3CE]"
      >
        <div className="w-full rounded-2xl border border-[#D4AF37]/35 bg-[#12100D] p-8 shadow-2xl">
          <h1 className="font-display text-2xl font-bold text-[#E8C96A]">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#C7B99D]">{subtitle}</p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={this.handleReturnToMenu}
              className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#090807] transition-colors hover:bg-[#E8C96A] cursor-pointer"
            >
              {menuLabel}
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-lg border border-[#149A9A]/50 bg-[#1B1712] px-5 py-2.5 text-sm font-semibold text-[#EDE3CE] transition-colors hover:border-[#149A9A] cursor-pointer"
            >
              {reloadLabel}
            </button>
          </div>

          <details className="mt-6 rounded-xl border border-[#D4AF37]/15 bg-[#090807]/80 p-3 text-xs text-[#A89B82]">
            <summary className="cursor-pointer font-semibold text-[#E8C96A]">
              {diagSummary}
            </summary>
            <pre
              dir="ltr"
              className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-[#EDE3CE]/80"
            >
              {errorDetails}
            </pre>
          </details>
        </div>
      </div>
    );
  }
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [screen, setScreen] = useState<ScreenId>('menu');
  const [controlMode, setControlMode] = useState<ControlMode>(
    () => loadSettings().preferredControlMode
  );
  const [sessions, setSessions] = useState<SessionRecord[]>(() => loadSessions());
  const [trainingHistory, setTrainingHistory] = useState<TrainingExerciseRun[]>(
    () => loadTrainingState().history
  );
  const [latestVictorySession, setLatestVictorySession] =
    useState<SessionRecord | null>(null);
  const [showHowTo, setShowHowTo] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showDevSandbox, setShowDevSandbox] = useState<boolean>(() => {
    try {
      return (
        window.location.search.includes('devSandbox=1') ||
        window.location.hash === '#fullhand-sandbox'
      );
    } catch {
      return false;
    }
  });
  const [narrationSubtitle, setNarrationSubtitle] = useState<string | null>(null);
  const [gameKey, setGameKey] = useState(1);

  const t = TRANSLATIONS[settings.language];

  // Sync HTML lang + RTL/LTR direction and audio/voice preferences
  useEffect(() => {
    document.documentElement.lang = settings.language;
    document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    audioService.configure(settings.sfxEnabled, settings.musicEnabled);
    voiceService.setEnabled(settings.voiceEnabled);
    saveSettings(settings);
  }, [settings]);

  // Listen for voice narration text captions (works even when Web Speech voices are absent)
  useEffect(() => {
    return voiceService.onNarrationText((text) => {
      setNarrationSubtitle(text);
    });
  }, []);

  // Developer-only hidden trigger for Full-Hand Recognition Sandbox (?devSandbox=1, #fullhand-sandbox, or Ctrl+Shift+G)
  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === '#fullhand-sandbox') {
        setShowDevSandbox(true);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setShowDevSandbox((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setGestureDiagnosticsEnabled(!isGestureDiagnosticsEnabled());
      }
    };
    window.addEventListener('hashchange', syncHash);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', syncHash);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Stop webcam and audio/speech leaks when navigating across screens
  const navigateTo = useCallback((next: ScreenId) => {
    if (next !== 'calibration' && next !== 'game') {
      cameraService.stopCamera();
      audioService.stopAmbient();
    }
    if (next !== 'victory') {
      voiceService.cancelSpeech();
    }
    setScreen(next);
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleLanguage = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      language: prev.language === 'ar' ? 'en' : 'ar',
    }));
  }, []);

  const handleClearHistory = useCallback(() => {
    clearAllSessions();
    setSessions([]);
  }, []);

  const handleSaveTrainingRun = useCallback((run: TrainingExerciseRun) => {
    const updated = saveTrainingRun(run);
    setTrainingHistory(updated);
  }, []);

  const handleClearTrainingHistory = useCallback(() => {
    clearTrainingHistory();
    setTrainingHistory([]);
  }, []);

  const handleStartFromCalibration = useCallback((mode: ControlMode) => {
    setControlMode(mode);
    setSettings((prev) => ({ ...prev, preferredControlMode: mode }));
    setGameKey((k) => k + 1);
    setScreen('game');
  }, []);

  const handleVictory = useCallback((session: SessionRecord) => {
    const updated = saveSessionRecord(session);
    setSessions(updated);
    setLatestVictorySession(session);
    cameraService.stopCamera();
    setScreen('victory');
  }, []);

  const handleExitToDashboard = useCallback((session: SessionRecord) => {
    if (session.totalAttempts > 0) {
      const updated = saveSessionRecord(session);
      setSessions(updated);
    }
    cameraService.stopCamera();
    audioService.stopAmbient();
    voiceService.cancelSpeech();
    setScreen('dashboard');
  }, []);

  const handleRecoverToMenu = useCallback(() => {
    cameraService.stopCamera();
    audioService.stopAmbient();
    voiceService.cancelSpeech();
    setShowHowTo(false);
    setShowSettings(false);
    setShowDevSandbox(false);
    setScreen('menu');
  }, []);

  return (
    <div
      dir={settings.language === 'ar' ? 'rtl' : 'ltr'}
      className="relative min-h-screen bg-[#090807] text-[#EDE3CE]"
    >
      <AmbientParticles />

      <TopBar
        language={settings.language}
        activeScreen={screen}
        onNavigate={navigateTo}
        onOpenHowTo={() => setShowHowTo(true)}
        onOpenSettings={() => setShowSettings(true)}
        onStartAction={() => navigateTo('intro')}
      />

      <AppErrorBoundary
        language={settings.language}
        resetKey={`${screen}:${gameKey}`}
        onReturnToMenu={handleRecoverToMenu}
      >
        <main className="relative z-10">
        {screen === 'menu' && (
          <MainMenuScreen
            language={settings.language}
            onToggleLanguage={handleToggleLanguage}
            onStartRestoration={() => navigateTo('intro')}
            onOpenTraining={() => navigateTo('training')}
            onOpenHowTo={() => setShowHowTo(true)}
            onOpenSettings={() => setShowSettings(true)}
            onOpenAnalytics={() => navigateTo('dashboard')}
          />
        )}

        {screen === 'intro' && (
          <IntroScreen
            language={settings.language}
            onContinue={() => navigateTo('calibration')}
            onBack={() => navigateTo('menu')}
            onPlayNarration={() =>
              voiceService.speak(t.speech.gameStart, settings.language)
            }
          />
        )}

        {screen === 'calibration' && (
          <CalibrationScreen
            language={settings.language}
            onStartGame={handleStartFromCalibration}
            onBack={() => navigateTo('intro')}
          />
        )}

        {screen === 'game' && (
          <GameScreen
            key={gameKey}
            language={settings.language}
            settings={settings}
            controlMode={controlMode}
            onChangeControlMode={setControlMode}
            onToggleAudio={() =>
              handleUpdateSettings({
                sfxEnabled: !settings.sfxEnabled,
                musicEnabled: !settings.musicEnabled,
              })
            }
            onToggleVoice={() =>
              handleUpdateSettings({ voiceEnabled: !settings.voiceEnabled })
            }
            onCompleteVictory={handleVictory}
            onExitToDashboard={handleExitToDashboard}
          />
        )}

        {screen === 'victory' && latestVictorySession && (
          <VictoryScreen
            language={settings.language}
            session={latestVictorySession}
            onRestart={() => {
              setGameKey((k) => k + 1);
              setScreen('calibration');
            }}
            onViewAnalytics={() => navigateTo('dashboard')}
            onBackMenu={() => navigateTo('menu')}
          />
        )}

        {screen === 'training' && (
          <SmartTrainingScreen
            language={settings.language}
            settings={settings}
            controlMode={controlMode}
            sessions={sessions}
            trainingHistory={trainingHistory}
            onChangeControlMode={setControlMode}
            onToggleSfx={() =>
              handleUpdateSettings({ sfxEnabled: !settings.sfxEnabled })
            }
            onToggleVoice={() =>
              handleUpdateSettings({ voiceEnabled: !settings.voiceEnabled })
            }
            onSaveTrainingRun={handleSaveTrainingRun}
            onStartNormalGame={() => navigateTo('intro')}
            onOpenDashboard={() => navigateTo('dashboard')}
            onBackMenu={() => navigateTo('menu')}
          />
        )}

        {screen === 'dashboard' && (
          <AnalyticsDashboard
            language={settings.language}
            sessions={sessions}
            trainingHistory={trainingHistory}
            onPlayNow={() => navigateTo('intro')}
            onOpenTraining={() => navigateTo('training')}
            onClearHistory={handleClearHistory}
            onClearTrainingHistory={handleClearTrainingHistory}
            onBackMenu={() => navigateTo('menu')}
          />
        )}
      </main>

      {/* Accessible Voice Narration Text Caption Banner */}
      {narrationSubtitle && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 z-40 flex max-w-xl -translate-x-1/2 items-center gap-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#12100D]/95 px-5 py-3 text-sm text-[#F6E2A5] shadow-2xl backdrop-blur-md"
        >
          <Volume2 className="h-4 w-4 shrink-0 text-[#149A9A]" aria-hidden="true" />
          <span>{narrationSubtitle}</span>
        </div>
      )}

      {showHowTo && (
        <HowToPlayModal
          language={settings.language}
          onClose={() => setShowHowTo(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onClearHistory={handleClearHistory}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showDevSandbox && (
        <FullHandSandboxModal
          language={settings.language}
          onClose={() => {
            setShowDevSandbox(false);
          }}
        />
      )}
      </AppErrorBoundary>
    </div>
  );
}
