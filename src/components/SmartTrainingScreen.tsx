import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Hand,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  SKILL_LABELS,
  TRAINING_DIFFICULTY_LABELS,
  TRANSLATIONS,
} from '../i18n/translations';
import { audioService } from '../services/audioService';
import { cameraService } from '../services/cameraService';
import {
  isFullHandGesturesEnabled,
  isGestureDiagnosticsEnabled,
  onFullHandFlagChange,
  onGestureDiagnosticsChange,
} from '../services/fullHandFeatureFlags';
import {
  deriveHandCueStatus,
  GestureModeAdapter,
  type GestureAdapterOutput,
  type HandStatusCue,
} from '../services/gestureModeAdapter';
import { HAND_CONNECTIONS } from '../services/gestureService';
import { handTrackingService } from '../services/handTrackingService';
import { analyzeAttemptMotion, clamp01 } from '../services/motionIntelligenceService';
import {
  ALL_TRAINING_SKILLS,
  TRAINING_DRILL_BLUEPRINTS,
  aggregateRepMetrics,
  buildTrainingFeedback,
  buildTrainingProfile,
  buildTrainingRunComparison,
} from '../services/smartTrainingService';
import { voiceService } from '../services/voiceService';
import type {
  ControlMode,
  GameSettings,
  Language,
  MotionTrajectorySample,
  Point2D,
  SessionRecord,
  TrackingSnapshot,
  TrainingDifficulty,
  TrainingExerciseRun,
  TrainingSkillId,
} from '../types/game';
import {
  GestureDiagnosticsOverlay,
  type ReleasePipelineTrace,
} from './GestureDiagnosticsOverlay';

interface SmartTrainingScreenProps {
  language: Language;
  settings: GameSettings;
  controlMode: ControlMode;
  sessions: SessionRecord[];
  trainingHistory: TrainingExerciseRun[];
  onChangeControlMode: (mode: ControlMode) => void;
  onToggleSfx: () => void;
  onToggleVoice: () => void;
  onSaveTrainingRun: (run: TrainingExerciseRun) => void;
  onStartNormalGame: () => void;
  onOpenDashboard: () => void;
  onBackMenu: () => void;
}

type TrainingViewMode = 'hub' | 'arena' | 'summary';

const TRAIN_W = 900;
const TRAIN_H = 520;

interface RepMeasurement {
  hasSufficientData: boolean;
  targetAccuracy: number | null;
  holdingStability: number | null;
  movementSmoothness: number | null;
  pathEfficiency: number | null;
  pinchReliability: number | null;
  durationMs: number;
}

interface RepGeometry {
  start: Point2D;
  target: Point2D;
  control: Point2D;
  tolerancePx: number;
  corridorHalfWidthPx: number;
  holdRequiredMs: number;
}

function buildRepGeometry(
  skillId: TrainingSkillId,
  difficulty: TrainingDifficulty,
  repIndex: number
): RepGeometry {
  const toleranceMap: Record<TrainingDifficulty, number> = {
    foundational: 52,
    standard: 40,
    focused: 28,
  };
  const corridorMap: Record<TrainingDifficulty, number> = {
    foundational: 48,
    standard: 34,
    focused: 24,
  };
  const holdMap: Record<TrainingDifficulty, number> = {
    foundational: 950,
    standard: 1300,
    focused: 1650,
  };

  const flip = repIndex % 2 === 1;
  const startPresets: Point2D[] = [
    { x: 185, y: 260 },
    { x: 715, y: 260 },
    { x: 205, y: 370 },
    { x: 695, y: 155 },
    { x: 210, y: 160 },
    { x: 690, y: 365 },
  ];
  const targetPresets: Point2D[] = [
    { x: 705, y: 250 },
    { x: 195, y: 250 },
    { x: 690, y: 165 },
    { x: 205, y: 360 },
    { x: 685, y: 355 },
    { x: 205, y: 170 },
  ];

  const idx = repIndex % startPresets.length;
  let start = startPresets[idx];
  let target = targetPresets[idx];

  if (skillId === 'holding_stability') {
    start = flip ? { x: 690, y: 260 } : { x: 210, y: 260 };
    target = { x: 450, y: 260 };
  }

  const midX = (start.x + target.x) * 0.5;
  const midY = (start.y + target.y) * 0.5;
  const control =
    skillId === 'smooth_movement'
      ? { x: midX, y: midY + (flip ? 135 : -135) }
      : { x: midX, y: midY };

  return {
    start,
    target,
    control,
    tolerancePx: toleranceMap[difficulty],
    corridorHalfWidthPx: corridorMap[difficulty],
    holdRequiredMs: holdMap[difficulty],
  };
}

export function SmartTrainingScreen({
  language,
  settings,
  controlMode,
  sessions,
  trainingHistory,
  onChangeControlMode,
  onToggleSfx,
  onToggleVoice,
  onSaveTrainingRun,
  onStartNormalGame,
  onOpenDashboard,
  onBackMenu,
}: SmartTrainingScreenProps) {
  const t = TRANSLATIONS[language];

  const profile = useMemo(
    () => buildTrainingProfile(sessions, trainingHistory),
    [sessions, trainingHistory]
  );

  const [viewMode, setViewMode] = useState<TrainingViewMode>('hub');
  const [selectedSkill, setSelectedSkill] =
    useState<TrainingSkillId>('target_accuracy');
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<TrainingDifficulty>('standard');
  const [cardDifficulty, setCardDifficulty] = useState<
    Record<TrainingSkillId, TrainingDifficulty>
  >({
    target_accuracy: 'standard',
    holding_stability: 'standard',
    smooth_movement: 'standard',
    path_efficiency: 'standard',
    pinch_control: 'standard',
  });
  const [activeRecId, setActiveRecId] = useState<string | undefined>(undefined);
  const [latestRun, setLatestRun] = useState<TrainingExerciseRun | null>(null);

  // Arena runtime state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniVideoRef = useRef<HTMLVideoElement | null>(null);
  const miniOverlayRef = useRef<HTMLCanvasElement | null>(null);

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [repIndex, setRepIndex] = useState(0);
  const repIndexRef = useRef(0);

  const [repsTarget, setRepsTarget] = useState(5);
  const repsTargetRef = useRef(5);

  const [handDetected, setHandDetected] = useState(false);
  const [isPinching, setIsPinching] = useState(false);
  const [handCue, setHandCue] = useState<HandStatusCue>('no_hand');
  const handDetectedRef = useRef(false);
  const isPinchingRef = useRef(false);
  const handCueRef = useRef<HandStatusCue>('no_hand');
  const [cameraBanner, setCameraBanner] = useState(false);
  const [arenaToast, setArenaToast] = useState<{
    text: string;
    tone: 'success' | 'error' | 'info';
  } | null>(null);

  const controlModeRef = useRef<ControlMode>(controlMode);
  controlModeRef.current = controlMode;

  const gestureRef = useRef(new GestureModeAdapter());
  const gestureModeUsedRef = useRef<'legacy_pinch' | 'full_hand'>(
    isFullHandGesturesEnabled() ? 'full_hand' : 'legacy_pinch'
  );
  const pointerPosRef = useRef<Point2D>({ x: TRAIN_W / 2, y: TRAIN_H / 2 });

  // Active rep mutable simulation refs
  const activeRunIdRef = useRef<string>('');
  const runStartTimeRef = useRef<number>(0);
  const repGeoRef = useRef<RepGeometry>(
    buildRepGeometry('target_accuracy', 'standard', 0)
  );
  const tokenPosRef = useRef<Point2D>({ x: 185, y: 260 });
  const isDraggingRef = useRef(false);
  const dragStartMsRef = useRef(0);
  const dragSourceRef = useRef<ControlMode>('mouse');
  const samplesRef = useRef<MotionTrajectorySample[]>([]);
  const lastSampleTMsRef = useRef(-100);
  const holdInZoneMsRef = useRef(0);
  const lastFrameMsRef = useRef(0);
  const pinchFailedAttemptsRef = useRef(0);
  const prevGraspPoseForMissRef = useRef(false);
  const repMeasurementsRef = useRef<RepMeasurement[]>([]);
  const activePointerIdRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const toastTimerRef = useRef<number | null>(null);
  const [diagOutput, setDiagOutput] = useState<GestureAdapterOutput | null>(null);
  const [diagHandlerEvent, setDiagHandlerEvent] = useState<string | null>(null);
  const [diagReleaseTrace, setDiagReleaseTrace] = useState<ReleasePipelineTrace | null>(
    null
  );
  const lastReleaseTraceRef = useRef<ReleasePipelineTrace>({
    releaseEmitted: false,
    releaseHandlerTriggered: false,
    objectDetached: true,
    lastEvent: null,
  });
  const diagEnabledRef = useRef<boolean>(isGestureDiagnosticsEnabled());
  const lastDiagUpdateRef = useRef<number>(0);

  const releasePointerCaptureSafe = useCallback(() => {
    const canvas = canvasRef.current;
    const pointerId = activePointerIdRef.current;
    activePointerIdRef.current = null;
    if (canvas && pointerId !== null) {
      try {
        if (canvas.hasPointerCapture(pointerId)) {
          canvas.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore if pointer already released or unmounted
      }
    }
  }, []);

  const cancelActiveDrag = useCallback(() => {
    releasePointerCaptureSafe();
    isDraggingRef.current = false;
    tokenPosRef.current = { ...repGeoRef.current.start };
    samplesRef.current = [];
    holdInZoneMsRef.current = 0;
  }, [releasePointerCaptureSafe]);

  useEffect(() => {
    if (paused) {
      gestureRef.current.reset();
      cancelActiveDrag();
    }
  }, [paused, cancelActiveDrag]);

  useEffect(() => {
    gestureRef.current.reset();
    cancelActiveDrag();
  }, [controlMode, cancelActiveDrag]);

  useEffect(() => {
    gestureRef.current.refreshCalibration();
    const unsubFlag = onFullHandFlagChange(() => {
      gestureRef.current.reset();
      gestureRef.current.refreshCalibration();
      cancelActiveDrag();
    });
    const unsubDiag = onGestureDiagnosticsChange((enabled) => {
      diagEnabledRef.current = enabled;
      if (!enabled) {
        setDiagOutput(null);
        setDiagReleaseTrace(null);
      }
    });
    return () => {
      unsubFlag();
      unsubDiag();
    };
  }, [cancelActiveDrag]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cancelActiveDrag();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      cameraService.stopCamera();
    };
  }, [cancelActiveDrag]);

  const showToast = useCallback(
    (text: string, tone: 'success' | 'error' | 'info') => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setArenaToast({ text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        if (isMountedRef.current) {
          setArenaToast((curr) => (curr?.text === text ? null : curr));
        }
      }, 2400);
    },
    []
  );

  const loadRep = useCallback(
    (
      skillId: TrainingSkillId,
      difficulty: TrainingDifficulty,
      nextIndex: number
    ) => {
      releasePointerCaptureSafe();
      gestureRef.current.reset();
      const geo = buildRepGeometry(skillId, difficulty, nextIndex);
      repGeoRef.current = geo;
      tokenPosRef.current = { x: geo.start.x, y: geo.start.y };
      isDraggingRef.current = false;
      samplesRef.current = [];
      lastSampleTMsRef.current = -100;
      holdInZoneMsRef.current = 0;
      pinchFailedAttemptsRef.current = 0;
      prevGraspPoseForMissRef.current = false;
      repIndexRef.current = nextIndex;
      setRepIndex(nextIndex);
    },
    [releasePointerCaptureSafe]
  );

  const startDrill = useCallback(
    (
      skillId: TrainingSkillId,
      difficulty: TrainingDifficulty,
      recommendationId?: string
    ) => {
      const bp = TRAINING_DRILL_BLUEPRINTS[skillId];
      const targetReps = bp.defaultReps[difficulty];
      setSelectedSkill(skillId);
      setSelectedDifficulty(difficulty);
      setActiveRecId(recommendationId);
      repsTargetRef.current = targetReps;
      setRepsTarget(targetReps);
      activeRunIdRef.current = `train_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      runStartTimeRef.current = Date.now();
      repMeasurementsRef.current = [];
      setPaused(false);
      setCameraBanner(false);
      setArenaToast(null);
      gestureRef.current.reset();
      gestureRef.current.refreshCalibration();
      gestureModeUsedRef.current = isFullHandGesturesEnabled()
        ? 'full_hand'
        : 'legacy_pinch';
      loadRep(skillId, difficulty, 0);
      setViewMode('arena');
      if (settings.voiceEnabled) {
        voiceService.speak(
          language === 'ar' ? bp.titleAr : bp.titleEn,
          language
        );
      }
    },
    [language, loadRep, settings.voiceEnabled]
  );

  const finalizeRun = useCallback(
    (completed: boolean, exitedEarly: boolean) => {
      cancelActiveDrag();
      cameraService.stopCamera();
      const measurements = repMeasurementsRef.current;
      const repsDone = measurements.length;

      if (exitedEarly && repsDone === 0) {
        voiceService.cancelSpeech();
        setViewMode('hub');
        return;
      }

      const aggregated = aggregateRepMetrics(
        selectedSkill,
        repsDone,
        repsTargetRef.current,
        measurements
      );
      const fb = buildTrainingFeedback(selectedSkill, completed, aggregated);
      const endedAt = Date.now();

      const run: TrainingExerciseRun = {
        id: activeRunIdRef.current || `train_${endedAt}`,
        skillId: selectedSkill,
        difficulty: selectedDifficulty,
        startedAt: runStartTimeRef.current || endedAt,
        endedAt,
        durationMs: Math.max(0, endedAt - (runStartTimeRef.current || endedAt)),
        trackingSource: controlModeRef.current,
        completed,
        exitedEarly,
        repsCompleted: repsDone,
        repsTarget: repsTargetRef.current,
        metrics: {
          ...aggregated,
          ...(controlModeRef.current === 'camera'
            ? { gestureModeUsed: gestureModeUsedRef.current }
            : {}),
        },
        basedOnRecommendationId: activeRecId,
        feedbackAr: fb.ar,
        feedbackEn: fb.en,
      };

      onSaveTrainingRun(run);
      setLatestRun(run);
      setViewMode('summary');
      if (completed) {
        audioService.playVictory();
      }
    },
    [
      activeRecId,
      cancelActiveDrag,
      onSaveTrainingRun,
      selectedDifficulty,
      selectedSkill,
    ]
  );

  const completeCurrentRep = useCallback(
    (measurement: RepMeasurement) => {
      repMeasurementsRef.current = [...repMeasurementsRef.current, measurement];
      audioService.playSnapSuccess();
      const done = repMeasurementsRef.current.length;
      if (done >= repsTargetRef.current) {
        finalizeRun(true, false);
      } else {
        loadRep(selectedSkill, selectedDifficulty, done);
      }
    },
    [finalizeRun, loadRep, selectedDifficulty, selectedSkill]
  );

  // Camera initialization + disconnect recovery ONLY while in arena & camera mode
  useEffect(() => {
    if (viewMode !== 'arena' || controlMode !== 'camera') {
      if (viewMode !== 'arena') {
        cameraService.stopCamera();
      }
      handDetectedRef.current = false;
      isPinchingRef.current = false;
      setHandDetected(false);
      setIsPinching(false);
      return;
    }

    let cancelled = false;
    let fallbackTriggered = false;
    let attachedStream: MediaStream | null = null;
    let pollId: number | null = null;
    let cleanups: Array<() => void> = [];

    const clearMonitors = () => {
      if (pollId !== null) {
        window.clearInterval(pollId);
        pollId = null;
      }
      cleanups.forEach((fn) => fn());
      cleanups = [];
    };

    const handleDisconnect = () => {
      if (
        cancelled ||
        fallbackTriggered ||
        !isMountedRef.current ||
        controlModeRef.current !== 'camera'
      ) {
        return;
      }
      if (attachedStream && cameraService.isStreamStoppedIntentionally(attachedStream)) {
        return;
      }
      fallbackTriggered = true;
      isDraggingRef.current = false;
      tokenPosRef.current = { ...repGeoRef.current.start };
      samplesRef.current = [];
      holdInZoneMsRef.current = 0;
      gestureRef.current.reset();
      handDetectedRef.current = false;
      isPinchingRef.current = false;
      setHandDetected(false);
      setIsPinching(false);
      cameraService.stopCamera();
      onChangeControlMode('mouse');
      setCameraBanner(true);
    };

    const attachMonitors = (stream: MediaStream) => {
      clearMonitors();
      attachedStream = stream;
      const tracks = stream.getTracks();
      if (tracks.length === 0 || tracks.every((tr) => tr.readyState !== 'live')) {
        handleDisconnect();
        return;
      }
      for (const tr of tracks) {
        const onEnd = () => handleDisconnect();
        tr.addEventListener('ended', onEnd);
        cleanups.push(() => tr.removeEventListener('ended', onEnd));
      }
      const onInactive = () => handleDisconnect();
      stream.addEventListener('inactive', onInactive);
      cleanups.push(() => stream.removeEventListener('inactive', onInactive));

      pollId = window.setInterval(() => {
        if (cancelled || fallbackTriggered) return;
        const allDead =
          attachedStream !== null &&
          attachedStream.getTracks().every((tr) => tr.readyState !== 'live');
        if (allDead) handleDisconnect();
      }, 600);
    };

    (async () => {
      try {
        let stream = cameraService.getActiveStream();
        if (!stream || stream.getTracks().every((tr) => tr.readyState !== 'live')) {
          const res = await cameraService.requestCamera();
          stream = res.stream;
        }
        if (cancelled) {
          if (stream) cameraService.stopCamera();
          return;
        }
        if (!stream) {
          handleDisconnect();
          return;
        }
        attachMonitors(stream);
        if (fallbackTriggered || cancelled) return;

        if (miniVideoRef.current) {
          handTrackingService.resetVideoClock();
          await cameraService.attachToVideo(miniVideoRef.current, stream);
        }
        await handTrackingService.initialize();
        if (!cancelled && !fallbackTriggered && isMountedRef.current) {
          setCameraBanner(false);
        }
      } catch {
        if (!cancelled) {
          handleDisconnect();
        }
      }
    })();

    return () => {
      cancelled = true;
      clearMonitors();
    };
  }, [controlMode, onChangeControlMode, viewMode]);

  // Rep interaction handlers (shared cleanly by camera and mouse)
  const handleGrabAttempt = useCallback(
    (x: number, y: number, source: ControlMode) => {
      if (pausedRef.current || isDraggingRef.current) return;
      const distToToken = Math.hypot(
        x - tokenPosRef.current.x,
        y - tokenPosRef.current.y
      );
      if (distToToken > 46) {
        if (selectedSkill === 'pinch_control') {
          pinchFailedAttemptsRef.current += 1;
        }
        return;
      }

      isDraggingRef.current = true;
      dragSourceRef.current = source;
      dragStartMsRef.current = performance.now();
      lastSampleTMsRef.current = 0;
      holdInZoneMsRef.current = 0;
      samplesRef.current = [
        {
          t: 0,
          x: clamp01(tokenPosRef.current.x / TRAIN_W),
          y: clamp01(tokenPosRef.current.y / TRAIN_H),
          rotationDeg: 0,
        },
      ];
      audioService.playPickup();
    },
    [selectedSkill]
  );

  const handleDragMove = useCallback(
    (x: number, y: number, dtMs: number) => {
      if (pausedRef.current || !isDraggingRef.current) return;
      if (dragSourceRef.current !== controlModeRef.current) return;

      const clampedX = Math.max(40, Math.min(TRAIN_W - 40, x));
      const clampedY = Math.max(40, Math.min(TRAIN_H - 40, y));
      tokenPosRef.current = { x: clampedX, y: clampedY };

      const elapsed = performance.now() - dragStartMsRef.current;
      if (elapsed - lastSampleTMsRef.current >= 16) {
        lastSampleTMsRef.current = elapsed;
        samplesRef.current.push({
          t: Math.round(elapsed),
          x: clamp01(clampedX / TRAIN_W),
          y: clamp01(clampedY / TRAIN_H),
          rotationDeg: 0,
        });
      }

      // Stabilization hold skill completes automatically after sustained steady hold inside ring
      if (selectedSkill === 'holding_stability') {
        const geo = repGeoRef.current;
        const distToTarget = Math.hypot(
          clampedX - geo.target.x,
          clampedY - geo.target.y
        );
        if (distToTarget <= geo.tolerancePx) {
          holdInZoneMsRef.current += Math.min(80, Math.max(0, dtMs));
          if (holdInZoneMsRef.current >= geo.holdRequiredMs) {
            releasePointerCaptureSafe();
            isDraggingRef.current = false;
            const analysis = analyzeAttemptMotion({
              sessionId: activeRunIdRef.current,
              attemptId: `rep_${repIndexRef.current}`,
              pieceId: 'nose',
              timestamp: Date.now(),
              trackingSource: dragSourceRef.current,
              canvasWidth: TRAIN_W,
              canvasHeight: TRAIN_H,
              pickupPx: geo.start,
              releasePx: tokenPosRef.current,
              targetPx: geo.target,
              snapTolerancePx: geo.tolerancePx,
              initialRotationDeg: 0,
              finalRotationDeg: 0,
              targetRotationDeg: 0,
              rotationErrorDeg: 0,
              rotationEvents: 0,
              durationMs: elapsed,
              success: true,
              samples: samplesRef.current,
            });
            completeCurrentRep({
              hasSufficientData: analysis.metrics.hasSufficientData,
              targetAccuracy: analysis.metrics.targetAccuracy,
              holdingStability: analysis.metrics.holdingStability,
              movementSmoothness: analysis.metrics.movementSmoothness,
              pathEfficiency: analysis.metrics.pathEfficiency,
              pinchReliability: null,
              durationMs: Math.round(elapsed),
            });
          }
        } else {
          holdInZoneMsRef.current = Math.max(0, holdInZoneMsRef.current - dtMs * 0.6);
        }
      }
    },
    [completeCurrentRep, releasePointerCaptureSafe, selectedSkill]
  );

  const handleRelease = useCallback(() => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    const geo = repGeoRef.current;
    const elapsed = Math.max(0, performance.now() - dragStartMsRef.current);
    samplesRef.current.push({
      t: Math.round(elapsed),
      x: clamp01(tokenPosRef.current.x / TRAIN_W),
      y: clamp01(tokenPosRef.current.y / TRAIN_H),
      rotationDeg: 0,
    });

    if (selectedSkill === 'holding_stability') {
      // Released before hold meter filled
      audioService.playError();
      showToast(t.training.arenaDropResetToast, 'error');
      tokenPosRef.current = { ...geo.start };
      samplesRef.current = [];
      holdInZoneMsRef.current = 0;
      return;
    }

    const distToTarget = Math.hypot(
      tokenPosRef.current.x - geo.target.x,
      tokenPosRef.current.y - geo.target.y
    );
    const acceptRadius = Math.max(geo.tolerancePx * 2.2, 68);

    if (distToTarget > acceptRadius) {
      if (selectedSkill === 'pinch_control') {
        pinchFailedAttemptsRef.current += 1;
        showToast(t.training.arenaDropResetToast, 'error');
      } else {
        showToast(t.training.arenaStayInsideToast, 'info');
      }
      audioService.playError();
      tokenPosRef.current = { ...geo.start };
      samplesRef.current = [];
      return;
    }

    const analysis = analyzeAttemptMotion({
      sessionId: activeRunIdRef.current,
      attemptId: `rep_${repIndexRef.current}`,
      pieceId: 'nose',
      timestamp: Date.now(),
      trackingSource: dragSourceRef.current,
      canvasWidth: TRAIN_W,
      canvasHeight: TRAIN_H,
      pickupPx: geo.start,
      releasePx: tokenPosRef.current,
      targetPx: geo.target,
      snapTolerancePx: geo.tolerancePx,
      initialRotationDeg: 0,
      finalRotationDeg: 0,
      targetRotationDeg: 0,
      rotationErrorDeg: 0,
      rotationEvents: 0,
      durationMs: elapsed,
      success: distToTarget <= geo.tolerancePx,
      samples: samplesRef.current,
    });

    if (!analysis.metrics.hasSufficientData) {
      showToast(t.training.arenaBriefMoveToast, 'info');
      tokenPosRef.current = { ...geo.start };
      samplesRef.current = [];
      return;
    }

    let pinchRel: number | null = null;
    if (selectedSkill === 'pinch_control') {
      const totalPinchTries = 1 + pinchFailedAttemptsRef.current;
      pinchRel = clamp01(1 / totalPinchTries);
    }

    completeCurrentRep({
      hasSufficientData: true,
      targetAccuracy: analysis.metrics.targetAccuracy,
      holdingStability: analysis.metrics.holdingStability,
      movementSmoothness: analysis.metrics.movementSmoothness,
      pathEfficiency: analysis.metrics.pathEfficiency,
      pinchReliability: pinchRel,
      durationMs: Math.round(elapsed),
    });
  }, [
    completeCurrentRep,
    selectedSkill,
    showToast,
    t.training.arenaBriefMoveToast,
    t.training.arenaDropResetToast,
    t.training.arenaStayInsideToast,
  ]);

  // 60fps Arena Render & Hand Tracking Loop
  useEffect(() => {
    if (viewMode !== 'arena') return;
    let rafId = 0;
    let cancelled = false;
    lastFrameMsRef.current = performance.now();

    const drawMiniLandmarks = (snap: TrackingSnapshot, cue: HandStatusCue) => {
      const mini = miniOverlayRef.current;
      if (!mini) return;
      const mctx = mini.getContext('2d');
      if (!mctx) return;
      mctx.clearRect(0, 0, mini.width, mini.height);
      if (!snap.handDetected || snap.landmarks.length < 21) return;

      mctx.strokeStyle =
        cue === 'uncertain'
          ? '#E07A5F'
          : cue === 'holding' || cue === 'ready_to_release'
            ? '#149A9A'
            : '#E8C96A';
      mctx.lineWidth = 1.8;
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = snap.landmarks[a];
        const pb = snap.landmarks[b];
        mctx.beginPath();
        mctx.moveTo(pa.x * mini.width, pa.y * mini.height);
        mctx.lineTo(pb.x * mini.width, pb.y * mini.height);
        mctx.stroke();
      }
      const tipSet = new Set([4, 8, 12, 16, 20]);
      snap.landmarks.forEach((pt, idx) => {
        if (!tipSet.has(idx)) return;
        mctx.beginPath();
        mctx.arc(pt.x * mini.width, pt.y * mini.height, 2.5, 0, Math.PI * 2);
        mctx.fillStyle =
          cue === 'uncertain'
            ? '#E07A5F'
            : cue === 'holding' || cue === 'ready_to_release'
              ? '#4AE3E3'
              : '#F6E2A5';
        mctx.fill();
      });
    };

    const renderFrame = (now: number) => {
      if (cancelled) return;
      const dtMs = Math.max(0, now - lastFrameMsRef.current);
      lastFrameMsRef.current = now;

      if (controlModeRef.current === 'camera' && !pausedRef.current) {
        const video = miniVideoRef.current;
        if (video && video.readyState >= 2) {
          const frame = handTrackingService.detectFrame(video);
          if (frame) {
            const adapted = gestureRef.current.processFrame(frame, {
              canGrabAtCursor: (cursorNorm) =>
                Math.hypot(
                  cursorNorm.x * TRAIN_W - tokenPosRef.current.x,
                  cursorNorm.y * TRAIN_H - tokenPosRef.current.y
                ) <= 46,
            });
            gestureModeUsedRef.current = adapted.mode;
            const snap = adapted.snapshot;
            const nextPinching = snap.gesture === 'pinching';
            const cx = snap.cursor.x * TRAIN_W;
            const cy = snap.cursor.y * TRAIN_H;

            const geoNow = repGeoRef.current;
            const inReleaseTarget =
              isDraggingRef.current &&
              Math.hypot(
                tokenPosRef.current.x - geoNow.target.x,
                tokenPosRef.current.y - geoNow.target.y
              ) <= geoNow.tolerancePx;
            const canGrabHover =
              snap.handDetected &&
              !isDraggingRef.current &&
              Math.hypot(cx - tokenPosRef.current.x, cy - tokenPosRef.current.y) <= 46;
            const nextCue = deriveHandCueStatus(adapted, {
              isHoldingObject: isDraggingRef.current,
              canGrabHover,
              inReleaseTarget,
            });

            if (handDetectedRef.current !== snap.handDetected) {
              handDetectedRef.current = snap.handDetected;
              setHandDetected(snap.handDetected);
            }
            if (isPinchingRef.current !== nextPinching) {
              isPinchingRef.current = nextPinching;
              setIsPinching(nextPinching);
            }
            if (handCueRef.current !== nextCue) {
              handCueRef.current = nextCue;
              setHandCue(nextCue);
            }
            drawMiniLandmarks(snap, nextCue);

            if (snap.handDetected) {
              pointerPosRef.current = { x: cx, y: cy };
            }

            // Track missed five-finger fist closures outside token radius cleanly without
            // letting FullHandInteractionEngine enter a phantom GRABBED state over empty air.
            if (
              selectedSkill === 'pinch_control' &&
              adapted.mode === 'full_hand' &&
              !isDraggingRef.current &&
              snap.handDetected
            ) {
              const isFullFist =
                adapted.fullHand?.observation.gestureClass === 'NATURAL_GRASP';
              const distToToken = Math.hypot(
                cx - tokenPosRef.current.x,
                cy - tokenPosRef.current.y
              );
              if (isFullFist && !prevGraspPoseForMissRef.current && distToToken > 46) {
                pinchFailedAttemptsRef.current += 1;
              }
              prevGraspPoseForMissRef.current = isFullFist;
            } else {
              prevGraspPoseForMissRef.current = false;
            }

            let handlerEvent: string | null = null;
            if (adapted.action === 'grab' && snap.handDetected) {
              handleGrabAttempt(cx, cy, 'camera');
              handlerEvent = isDraggingRef.current
                ? 'handleGrabAttempt:hit'
                : 'handleGrabAttempt:miss';
              lastReleaseTraceRef.current = {
                releaseEmitted: false,
                releaseHandlerTriggered: false,
                objectDetached: !isDraggingRef.current,
                lastEvent: null,
              };
            } else if (adapted.action === 'hold' && isDraggingRef.current && snap.handDetected) {
              handleDragMove(cx, cy, dtMs);
              handlerEvent = 'handleDragMove';
            } else if (
              adapted.mode === 'full_hand' &&
              adapted.action === 'hold' &&
              !isDraggingRef.current
            ) {
              gestureRef.current.reset();
              handlerEvent = 'desync:reset';
            } else if (adapted.action === 'freeze') {
              // Brief tracking gap / occlusion: hold token steady without dropping
              handlerEvent = 'freeze';
            } else if (adapted.action === 'cancel') {
              cancelActiveDrag();
              handlerEvent = 'cancelActiveDrag';
              lastReleaseTraceRef.current = {
                releaseEmitted: false,
                releaseHandlerTriggered: true,
                objectDetached: !isDraggingRef.current,
                lastEvent: 'cancelActiveDrag',
              };
            } else if (adapted.action === 'release') {
              handleRelease();
              handlerEvent = 'handleRelease';
              lastReleaseTraceRef.current = {
                releaseEmitted: true,
                releaseHandlerTriggered: true,
                objectDetached: !isDraggingRef.current,
                lastEvent: 'handleRelease',
              };
            } else if (
              adapted.mode === 'full_hand' &&
              isDraggingRef.current &&
              adapted.fullHand &&
              !adapted.fullHand.isHolding
            ) {
              // Symmetric desync guard: engine exited holding state while UI still holds token
              if (adapted.fullHand.state === 'NO_HAND') {
                cancelActiveDrag();
                handlerEvent = 'desync:cancelNoHand';
              } else {
                handleRelease();
                handlerEvent = 'desync:detachRelease';
              }
              lastReleaseTraceRef.current = {
                releaseEmitted: false,
                releaseHandlerTriggered: true,
                objectDetached: !isDraggingRef.current,
                lastEvent: handlerEvent,
              };
            }

            lastReleaseTraceRef.current = {
              ...lastReleaseTraceRef.current,
              objectDetached: !isDraggingRef.current,
            };

            if (
              diagEnabledRef.current &&
              (adapted.action !== 'none' || now - lastDiagUpdateRef.current >= 80)
            ) {
              lastDiagUpdateRef.current = now;
              setDiagOutput(adapted);
              setDiagReleaseTrace({ ...lastReleaseTraceRef.current });
              if (handlerEvent) {
                setDiagHandlerEvent(handlerEvent);
              }
            }
          }
        }
      } else if (
        controlModeRef.current === 'mouse' &&
        !pausedRef.current &&
        isDraggingRef.current &&
        selectedSkill === 'holding_stability'
      ) {
        // Allow steady mouse hold accumulation inside target even when cursor stays still
        handleDragMove(pointerPosRef.current.x, pointerPosRef.current.y, dtMs);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, TRAIN_W, TRAIN_H);

          // Background gradient
          const bg = ctx.createRadialGradient(
            TRAIN_W / 2,
            TRAIN_H / 2,
            40,
            TRAIN_W / 2,
            TRAIN_H / 2,
            540
          );
          bg.addColorStop(0, '#1B150E');
          bg.addColorStop(1, '#080706');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, TRAIN_W, TRAIN_H);

          ctx.strokeStyle = 'rgba(212, 175, 55, 0.16)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(20, 20, TRAIN_W - 40, TRAIN_H - 40);

          const geo = repGeoRef.current;

          // Skill-specific trajectory guides
          if (selectedSkill === 'path_efficiency') {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(geo.start.x, geo.start.y);
            ctx.lineTo(geo.target.x, geo.target.y);
            ctx.strokeStyle = 'rgba(212, 175, 55, 0.12)';
            ctx.lineWidth = geo.corridorHalfWidthPx * 2;
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.beginPath();
            ctx.setLineDash([8, 6]);
            ctx.moveTo(geo.start.x, geo.start.y);
            ctx.lineTo(geo.target.x, geo.target.y);
            ctx.strokeStyle = 'rgba(232, 201, 106, 0.65)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
          } else if (selectedSkill === 'smooth_movement') {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(geo.start.x, geo.start.y);
            ctx.quadraticCurveTo(
              geo.control.x,
              geo.control.y,
              geo.target.x,
              geo.target.y
            );
            ctx.strokeStyle = 'rgba(20, 154, 154, 0.25)';
            ctx.lineWidth = 22;
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.beginPath();
            ctx.setLineDash([7, 6]);
            ctx.moveTo(geo.start.x, geo.start.y);
            ctx.quadraticCurveTo(
              geo.control.x,
              geo.control.y,
              geo.target.x,
              geo.target.y
            );
            ctx.strokeStyle = 'rgba(74, 227, 227, 0.8)';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.save();
            ctx.beginPath();
            ctx.setLineDash([5, 7]);
            ctx.moveTo(geo.start.x, geo.start.y);
            ctx.lineTo(geo.target.x, geo.target.y);
            ctx.strokeStyle = 'rgba(212, 175, 55, 0.25)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();
          }

          // Start Pad
          ctx.beginPath();
          ctx.arc(geo.start.x, geo.start.y, 34, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(212, 175, 55, 0.08)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Target Reticle
          const distTokenToTarget = Math.hypot(
            tokenPosRef.current.x - geo.target.x,
            tokenPosRef.current.y - geo.target.y
          );
          const insideTarget = distTokenToTarget <= geo.tolerancePx;

          ctx.beginPath();
          ctx.arc(geo.target.x, geo.target.y, geo.tolerancePx, 0, Math.PI * 2);
          ctx.fillStyle = insideTarget
            ? 'rgba(20, 154, 154, 0.28)'
            : 'rgba(20, 154, 154, 0.1)';
          ctx.fill();
          ctx.strokeStyle = insideTarget ? '#4AE3E3' : '#149A9A';
          ctx.lineWidth = insideTarget ? 3 : 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(geo.target.x, geo.target.y, 7, 0, Math.PI * 2);
          ctx.fillStyle = '#4AE3E3';
          ctx.fill();

          // Hold stability radial progress arc
          if (selectedSkill === 'holding_stability' && holdInZoneMsRef.current > 0) {
            const pct = clamp01(holdInZoneMsRef.current / geo.holdRequiredMs);
            ctx.beginPath();
            ctx.arc(
              geo.target.x,
              geo.target.y,
              geo.tolerancePx + 9,
              -Math.PI / 2,
              -Math.PI / 2 + Math.PI * 2 * pct
            );
            ctx.strokeStyle = '#F6E2A5';
            ctx.lineWidth = 5;
            ctx.stroke();
          }

          // Live traveled path preview
          if (samplesRef.current.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(
              samplesRef.current[0].x * TRAIN_W,
              samplesRef.current[0].y * TRAIN_H
            );
            for (let i = 1; i < samplesRef.current.length; i += 1) {
              ctx.lineTo(
                samplesRef.current[i].x * TRAIN_W,
                samplesRef.current[i].y * TRAIN_H
              );
            }
            ctx.strokeStyle = 'rgba(246, 226, 165, 0.55)';
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }

          // Draggable Golden Scarab/Token
          const tk = tokenPosRef.current;
          ctx.save();
          ctx.beginPath();
          ctx.arc(tk.x, tk.y, 24, 0, Math.PI * 2);
          const tokGrad = ctx.createRadialGradient(tk.x - 6, tk.y - 6, 4, tk.x, tk.y, 24);
          tokGrad.addColorStop(0, '#FFF1C2');
          tokGrad.addColorStop(0.55, '#E8C96A');
          tokGrad.addColorStop(1, '#9E7B22');
          ctx.fillStyle = tokGrad;
          ctx.fill();
          ctx.strokeStyle = isDraggingRef.current ? '#4AE3E3' : '#F6E2A5';
          ctx.lineWidth = isDraggingRef.current ? 3.5 : 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(tk.x, tk.y, 7, 0, Math.PI * 2);
          ctx.fillStyle = isDraggingRef.current ? '#149A9A' : '#12100D';
          ctx.fill();
          ctx.restore();

          // Live Hand Cursor in Camera mode
          if (controlModeRef.current === 'camera' && handDetectedRef.current) {
            const p = pointerPosRef.current;
            const cue = handCueRef.current;
            ctx.save();
            if (cue === 'uncertain') {
              ctx.setLineDash([4, 4]);
            }
            ctx.beginPath();
            ctx.arc(p.x, p.y, isPinchingRef.current ? 10 : 14, 0, Math.PI * 2);
            ctx.strokeStyle =
              cue === 'uncertain'
                ? '#E07A5F'
                : isPinchingRef.current
                  ? '#4AE3E3'
                  : '#F6E2A5';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [cancelActiveDrag, handleDragMove, handleGrabAttempt, handleRelease, selectedSkill, viewMode]);

  const toCanvasPoint = (e: { clientX: number; clientY: number }): Point2D => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * TRAIN_W,
      y: ((e.clientY - rect.top) / rect.height) * TRAIN_H,
    };
  };

  const handleArenaPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (
      controlModeRef.current !== 'mouse' ||
      pausedRef.current ||
      isDraggingRef.current ||
      activePointerIdRef.current !== null
    ) {
      return;
    }
    const pt = toCanvasPoint(e);
    pointerPosRef.current = pt;
    handleGrabAttempt(pt.x, pt.y, 'mouse');
    if (isDraggingRef.current) {
      activePointerIdRef.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer capture edge cases
      }
    }
  };

  const handleArenaPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pausedRef.current) return;
    if (
      isDraggingRef.current &&
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    const pt = toCanvasPoint(e);
    pointerPosRef.current = pt;
    if (controlModeRef.current === 'mouse' && isDraggingRef.current) {
      handleDragMove(pt.x, pt.y, 16);
    }
  };

  const handleArenaPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    releasePointerCaptureSafe();
    if (pausedRef.current) {
      cancelActiveDrag();
      return;
    }
    if (controlModeRef.current === 'mouse' && isDraggingRef.current) {
      handleRelease();
    }
  };

  const handleArenaPointerCancel = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    cancelActiveDrag();
  };

  const handleArenaLostPointerCapture = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (
      activePointerIdRef.current !== null &&
      e.pointerId === activePointerIdRef.current
    ) {
      cancelActiveDrag();
    }
  };

  const blueprint = TRAINING_DRILL_BLUEPRINTS[selectedSkill];

  const comparison = useMemo(() => {
    if (!latestRun) return null;
    return buildTrainingRunComparison(latestRun, trainingHistory);
  }, [latestRun, trainingHistory]);

  const nextRecommendation = useMemo(() => {
    if (!latestRun || profile.recommendations.length === 0) return null;
    return (
      profile.recommendations.find((r) => r.skillId !== latestRun.skillId) ??
      profile.recommendations[0]
    );
  }, [latestRun, profile.recommendations]);

  const fmtPct = (v: number | null) =>
    v !== null ? `${Math.round(v * 100)}%` : '—';

  // ==================== HUB VIEW ====================
  if (viewMode === 'hub') {
    const statusLabel =
      profile.dataStatus === 'no_data'
        ? t.training.statusNoDataLabel
        : profile.dataStatus === 'insufficient_data'
          ? t.training.statusInsufficientLabel
          : t.training.statusReadyLabel;

    return (
      <section className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#D4AF37]/15 pb-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#E8C96A] sm:text-3xl">
              {t.training.title}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#A89B82]">
              {t.training.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Control mode switch for training */}
            <div className="flex items-center gap-1 rounded-lg border border-[#D4AF37]/25 bg-[#12100D] p-1 text-xs">
              <button
                type="button"
                onClick={() => onChangeControlMode('camera')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  controlMode === 'camera'
                    ? 'bg-[#D4AF37] text-[#090807]'
                    : 'text-[#A89B82] hover:text-[#EDE3CE]'
                }`}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.training.cameraBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeControlMode('mouse')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  controlMode === 'mouse'
                    ? 'bg-[#D4AF37] text-[#090807]'
                    : 'text-[#A89B82] hover:text-[#EDE3CE]'
                }`}
              >
                <MousePointer2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.training.mouseBtn}</span>
              </button>
            </div>

            {/* Synchronized Global Audio & Narration Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleSfx}
                aria-label={
                  settings.sfxEnabled
                    ? t.training.muteSfxLabel
                    : t.training.unmuteSfxLabel
                }
                aria-pressed={settings.sfxEnabled}
                title={
                  settings.sfxEnabled
                    ? t.training.muteSfxLabel
                    : t.training.unmuteSfxLabel
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  settings.sfxEnabled
                    ? 'border-[#D4AF37]/30 bg-[#1B1712] text-[#E8C96A] hover:bg-[#262018]'
                    : 'border-[#D4AF37]/20 bg-[#12100D] text-[#A89B82] hover:text-[#EDE3CE]'
                }`}
              >
                {settings.sfxEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{t.training.sfxLabel}</span>
              </button>

              <button
                type="button"
                onClick={onToggleVoice}
                aria-label={
                  settings.voiceEnabled
                    ? t.training.muteVoiceLabel
                    : t.training.unmuteVoiceLabel
                }
                aria-pressed={settings.voiceEnabled}
                title={
                  settings.voiceEnabled
                    ? t.training.muteVoiceLabel
                    : t.training.unmuteVoiceLabel
                }
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  settings.voiceEnabled
                    ? 'border-[#149A9A]/45 bg-[#149A9A]/15 text-[#EDE3CE]'
                    : 'border-[#D4AF37]/20 bg-[#1B1712] text-[#A89B82] hover:text-[#EDE3CE]'
                }`}
              >
                {t.game.narrationLabel}
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenDashboard}
              className="rounded-lg border border-[#149A9A]/35 bg-[#12100D] px-4 py-2 text-xs font-semibold text-[#4AE3E3] hover:bg-[#149A9A]/15 whitespace-nowrap cursor-pointer"
            >
              {t.training.openDashboardBtn}
            </button>
            <button
              type="button"
              onClick={onBackMenu}
              className="rounded-lg border border-[#D4AF37]/25 bg-[#1B1712] px-4 py-2 text-xs font-medium text-[#EDE3CE] hover:bg-[#262018] whitespace-nowrap cursor-pointer"
            >
              {t.training.backMenuBtn}
            </button>
          </div>
        </div>

        {/* Truthful Data Sufficiency Banner */}
        <div className="mb-8 rounded-2xl border border-[#D4AF37]/25 bg-[#12100D] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#149A9A]">
                <Activity className="h-4 w-4" aria-hidden="true" />
                <span>{statusLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#A89B82]">
                  {profile.campaignSessionsCount}{' '}
                  {language === 'ar' ? 'جلسات' : 'sessions'} ·{' '}
                  {profile.validMotionAttemptsCount}{' '}
                  {language === 'ar' ? 'محاولات صالحة' : 'valid attempts'}
                </span>
              </div>
              <p className="max-w-3xl text-sm leading-relaxed text-[#EDE3CE]">
                {language === 'ar' ? profile.guidanceAr : profile.guidanceEn}
              </p>
            </div>

            <button
              type="button"
              onClick={onStartNormalGame}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#090807] hover:bg-[#E8C96A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>{t.training.playNormalBtn}</span>
            </button>
          </div>
        </div>

        {/* Personalized Recommendations Section */}
        <div className="mb-10">
          <div className="mb-4">
            <h2 className="font-display text-xl font-bold text-[#E8C96A]">
              {t.training.recommendedTitle}
            </h2>
            <p className="mt-1 text-sm text-[#A89B82]">
              {t.training.recommendedSubtitle}
            </p>
          </div>

          {profile.recommendations.length === 0 ? (
            <div className="rounded-2xl border border-[#D4AF37]/15 bg-[#12100D] p-6 text-sm text-[#A89B82]">
              {t.training.noRecommendationsDesc}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {profile.recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#149A9A]/35 bg-[#12100D] p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#4AE3E3]">
                      <span>{SKILL_LABELS[rec.skillId][language]}</span>
                      <span className="font-mono tabular-nums text-[#A89B82]">
                        {TRAINING_DIFFICULTY_LABELS[rec.difficulty][language]} ·{' '}
                        {rec.repsTarget} {t.training.repsLabel}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold text-[#EDE3CE]">
                      {language === 'ar' ? rec.titleAr : rec.titleEn}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#C7B99D]">
                      {language === 'ar' ? rec.reasonAr : rec.reasonEn}
                    </p>
                    <p className="mt-3 text-xs text-[#A89B82]">
                      {t.training.evidenceLabel}:{' '}
                      {language === 'ar'
                        ? rec.evidenceSummaryAr
                        : rec.evidenceSummaryEn}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-[#D4AF37]/15 pt-4">
                    <button
                      type="button"
                      onClick={() =>
                        startDrill(rec.skillId, rec.difficulty, rec.id)
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#149A9A] px-4 py-2.5 text-sm font-bold text-[#090807] transition-colors hover:bg-[#4AE3E3] cursor-pointer"
                    >
                      <Target className="h-4 w-4" aria-hidden="true" />
                      <span>{t.training.startDrillBtn}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* All 5 Interactive Skill Drills */}
        <div>
          <div className="mb-4">
            <h2 className="font-display text-xl font-bold text-[#E8C96A]">
              {t.training.allDrillsTitle}
            </h2>
            <p className="mt-1 text-sm text-[#A89B82]">
              {t.training.allDrillsSubtitle}
            </p>
            {profile.dataStatus !== 'ready' && (
              <p className="mt-1 text-xs text-[#E8C96A]">
                {t.training.freePracticeNotice}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {ALL_TRAINING_SKILLS.map((skillId) => {
              const bp = TRAINING_DRILL_BLUEPRINTS[skillId];
              const snap = profile.skillSnapshots[skillId];
              const tier = cardDifficulty[skillId];
              const baselineText = snap.hasSufficientData && snap.averageValue !== null
                ? `${Math.round(snap.averageValue * 100)}%`
                : profile.dataStatus === 'no_data'
                  ? t.training.noSkillData
                  : t.training.insufficientSkillData;

              return (
                <div
                  key={skillId}
                  className="flex flex-col justify-between rounded-2xl border border-[#D4AF37]/20 bg-[#12100D] p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#A89B82]">
                      <span>{SKILL_LABELS[skillId][language]}</span>
                      <span className="font-mono tabular-nums text-[#E8C96A]">
                        {baselineText}
                      </span>
                    </div>

                    <h3 className="mt-2 font-display text-base font-bold text-[#EDE3CE]">
                      {language === 'ar' ? bp.titleAr : bp.titleEn}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A89B82]">
                      {language === 'ar' ? bp.objectiveAr : bp.objectiveEn}
                    </p>
                    <p className="mt-2 font-mono text-xs tabular-nums text-[#A89B82]">
                      {t.training.samplesProgressLabel}: {snap.validSampleCount}/
                      {snap.requiredSampleCount}
                    </p>
                  </div>

                  <div className="mt-4 space-y-3 border-t border-[#D4AF37]/15 pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#A89B82]">
                        {t.training.difficultyLabel}
                      </span>
                      <div className="flex items-center gap-1 rounded-md bg-[#090807] p-0.5 text-xs">
                        {(
                          ['foundational', 'standard', 'focused'] as TrainingDifficulty[]
                        ).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() =>
                              setCardDifficulty((prev) => ({
                                ...prev,
                                [skillId]: lvl,
                              }))
                            }
                            className={`rounded px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                              tier === lvl
                                ? 'bg-[#D4AF37] text-[#090807]'
                                : 'text-[#A89B82] hover:text-[#EDE3CE]'
                            }`}
                          >
                            {TRAINING_DIFFICULTY_LABELS[lvl][language]}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => startDrill(skillId, tier)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/35 bg-[#1B1712] px-4 py-2 text-xs font-semibold text-[#E8C96A] transition-colors hover:bg-[#262018] cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>
                        {t.training.startDrillBtn} · {bp.defaultReps[tier]}{' '}
                        {t.training.repsLabel}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  // ==================== SUMMARY VIEW ====================
  if (viewMode === 'summary' && latestRun) {
    return (
      <section className="mx-auto max-w-4xl px-6 py-10">
        <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#12100D] p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4AF37]/15 pb-5">
            <div>
              <p className="text-xs font-semibold text-[#149A9A]">
                {latestRun.completed
                  ? t.training.summaryCompletedLabel
                  : t.training.summaryExitedEarlyLabel}
                {' · '}
                {TRAINING_DIFFICULTY_LABELS[latestRun.difficulty][language]}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#E8C96A]">
                {language === 'ar' ? blueprint.titleAr : blueprint.titleEn}
              </h1>
            </div>

            <div className="text-end">
              <div className="text-xs text-[#A89B82]">
                {t.training.summaryPrimaryScoreLabel}
              </div>
              <div className="font-mono text-3xl font-bold tabular-nums text-[#EDE3CE]">
                {fmtPct(latestRun.metrics.primaryScore)}
              </div>
            </div>
          </div>

          {/* Truthful Metric Grid */}
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <div className="text-xs text-[#A89B82]">
                {t.training.summaryRepsLabel}
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#E8C96A]">
                {latestRun.repsCompleted}/{latestRun.repsTarget}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#A89B82]">
                {t.dashboard.targetAccuracyLabel}
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#EDE3CE]">
                {fmtPct(latestRun.metrics.targetAccuracy)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#A89B82]">
                {t.dashboard.holdingStabilityLabel}
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#149A9A]">
                {fmtPct(latestRun.metrics.holdingStability)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#A89B82]">
                {t.dashboard.smoothnessLabel}
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#149A9A]">
                {fmtPct(latestRun.metrics.movementSmoothness)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#A89B82]">
                {t.dashboard.pathEfficiencyLabel}
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#EDE3CE]">
                {fmtPct(latestRun.metrics.pathEfficiency)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#A89B82]">
                {t.training.summaryAvgTimeLabel}
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#EDE3CE]">
                {latestRun.metrics.averageRepTimeMs !== null
                  ? `${(latestRun.metrics.averageRepTimeMs / 1000).toFixed(1)}s`
                  : '—'}
              </div>
            </div>
          </div>

          {/* Feedback */}
          <div className="mt-6 rounded-xl border border-[#D4AF37]/15 bg-[#090807]/70 p-4 text-sm text-[#EDE3CE]">
            {language === 'ar' ? latestRun.feedbackAr : latestRun.feedbackEn}
          </div>

          {/* Prior Run Comparison (Only when real prior valid run exists) */}
          <div className="mt-5 rounded-xl border border-[#149A9A]/25 bg-[#090807]/60 p-4">
            <h2 className="text-xs font-semibold text-[#4AE3E3]">
              {t.training.summaryComparisonTitle}
            </h2>
            {comparison ? (
              <p className="mt-1 font-mono text-sm tabular-nums text-[#EDE3CE]">
                {comparison.previousScorePct}% → {comparison.currentScorePct}%{' · '}
                {comparison.deltaPct > 0
                  ? `${t.training.summaryImprovedBy} +${comparison.deltaPct}%`
                  : comparison.deltaPct < 0
                    ? `${t.training.summaryLowerBy} ${comparison.deltaPct}%`
                    : t.training.summarySameScore}
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#A89B82]">
                {t.training.summaryNoPriorRun}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                startDrill(selectedSkill, selectedDifficulty, activeRecId)
              }
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#090807] hover:bg-[#E8C96A] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t.training.summaryRetryBtn}</span>
            </button>

            {nextRecommendation && (
              <button
                type="button"
                onClick={() =>
                  startDrill(
                    nextRecommendation.skillId,
                    nextRecommendation.difficulty,
                    nextRecommendation.id
                  )
                }
                className="inline-flex items-center gap-2 rounded-lg bg-[#149A9A] px-5 py-2.5 text-sm font-bold text-[#090807] hover:bg-[#4AE3E3] cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.training.summaryNextRecommendedBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenDashboard}
              className="rounded-lg border border-[#D4AF37]/30 px-4 py-2.5 text-sm font-medium text-[#EDE3CE] hover:bg-[#1B1712] cursor-pointer"
            >
              {t.training.openDashboardBtn}
            </button>

            <button
              type="button"
              onClick={() => setViewMode('hub')}
              className="rounded-lg border border-[#D4AF37]/20 px-4 py-2.5 text-sm font-medium text-[#A89B82] hover:text-[#EDE3CE] cursor-pointer"
            >
              {t.training.summaryBackHubBtn}
            </button>
          </div>
        </div>
      </section>
    );
  }

  // ==================== INTERACTIVE ARENA VIEW ====================
  return (
    <section className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
      {/* Arena HUD Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/20 bg-[#12100D] px-5 py-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#A89B82]">
            <span className="font-semibold text-[#149A9A]">
              {SKILL_LABELS[selectedSkill][language]}
            </span>
            <span aria-hidden="true">·</span>
            <span>{TRAINING_DIFFICULTY_LABELS[selectedDifficulty][language]}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#E8C96A]">
              {t.training.arenaProgressLabel}{' '}
              {Math.min(repIndex + 1, repsTarget)}/{repsTarget}
            </span>
          </div>
          <h1 className="mt-0.5 font-display text-lg font-bold text-[#EDE3CE]">
            {language === 'ar' ? blueprint.titleAr : blueprint.titleEn}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChangeControlMode(controlMode === 'camera' ? 'mouse' : 'camera')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#1B1712] px-3 py-1.5 text-xs font-medium text-[#EDE3CE] hover:bg-[#262018] cursor-pointer"
          >
            {controlMode === 'camera' ? (
              <Camera className="h-3.5 w-3.5 text-[#149A9A]" aria-hidden="true" />
            ) : (
              <MousePointer2
                className="h-3.5 w-3.5 text-[#E8C96A]"
                aria-hidden="true"
              />
            )}
            <span>
              {controlMode === 'camera'
                ? t.training.arenaModeCamera
                : t.training.arenaModeMouse}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleSfx}
            aria-label={
              settings.sfxEnabled
                ? t.training.muteSfxLabel
                : t.training.unmuteSfxLabel
            }
            aria-pressed={settings.sfxEnabled}
            title={
              settings.sfxEnabled
                ? t.training.muteSfxLabel
                : t.training.unmuteSfxLabel
            }
            className="rounded-lg border border-[#D4AF37]/20 bg-[#1B1712] p-2 text-[#E8C96A] hover:bg-[#262018] cursor-pointer"
          >
            {settings.sfxEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#A89B82]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleVoice}
            aria-label={
              settings.voiceEnabled
                ? t.training.muteVoiceLabel
                : t.training.unmuteVoiceLabel
            }
            aria-pressed={settings.voiceEnabled}
            title={
              settings.voiceEnabled
                ? t.training.muteVoiceLabel
                : t.training.unmuteVoiceLabel
            }
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              settings.voiceEnabled
                ? 'border-[#149A9A]/45 bg-[#149A9A]/15 text-[#EDE3CE]'
                : 'border-[#D4AF37]/20 bg-[#1B1712] text-[#A89B82]'
            }`}
          >
            {t.game.narrationLabel}
          </button>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#1B1712] px-3 py-1.5 text-xs font-medium text-[#EDE3CE] hover:bg-[#262018] cursor-pointer"
          >
            {paused ? (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {paused ? t.training.arenaResumeBtn : t.training.arenaPauseBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              startDrill(selectedSkill, selectedDifficulty, activeRecId)
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#1B1712] px-3 py-1.5 text-xs font-medium text-[#EDE3CE] hover:bg-[#262018] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.training.arenaRestartBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => finalizeRun(false, true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E07A5F]/40 bg-[#231511] px-3 py-1.5 text-xs font-semibold text-[#F4B8A8] hover:bg-[#311C16] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.training.arenaFinishEarlyBtn}</span>
          </button>
        </div>
      </div>

      {cameraBanner && (
        <div
          role="status"
          className="mb-3 rounded-xl border border-[#E07A5F]/40 bg-[#231511] px-4 py-2.5 text-xs text-[#F4B8A8]"
        >
          {t.game.cameraLostBanner}
        </div>
      )}

      {/* Instructions Line */}
      <p className="mb-3 text-xs text-[#C7B99D]">
        {selectedSkill === 'holding_stability'
          ? t.training.arenaHoldSteadyPrompt
          : language === 'ar'
            ? blueprint.instructionsAr
            : blueprint.instructionsEn}
      </p>

      {/* Canvas Workbench */}
      <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#080706]">
        <canvas
          ref={canvasRef}
          width={TRAIN_W}
          height={TRAIN_H}
          onPointerDown={handleArenaPointerDown}
          onPointerMove={handleArenaPointerMove}
          onPointerUp={handleArenaPointerUp}
          onPointerCancel={handleArenaPointerCancel}
          onLostPointerCapture={handleArenaLostPointerCapture}
          className="block aspect-[900/520] w-full cursor-crosshair touch-none select-none"
        />

        {/* Mini Webcam PIP */}
        {controlMode === 'camera' && (
          <div className="pointer-events-none absolute bottom-3 end-3 overflow-hidden rounded-xl border border-[#D4AF37]/35 bg-[#090807]/90 shadow-xl">
            <div className="relative h-24 w-32">
              <video
                ref={miniVideoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full -scale-x-100 object-cover opacity-80"
              />
              <canvas
                ref={miniOverlayRef}
                width={128}
                height={96}
                className="pointer-events-none absolute inset-0 h-full w-full"
              />
            </div>
            <div className="flex items-center justify-between gap-1.5 px-2 py-1 text-[11px] text-[#EDE3CE]">
              <span className="inline-flex items-center gap-1 truncate">
                <Hand
                  className={`h-3 w-3 shrink-0 ${
                    handCue === 'uncertain'
                      ? 'text-[#E07A5F]'
                      : isPinching
                        ? 'text-[#4AE3E3]'
                        : handDetected
                          ? 'text-[#149A9A]'
                          : 'text-[#A89B82]'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {handCue === 'no_hand'
                    ? t.handCue.noHand
                    : handCue === 'uncertain'
                      ? t.handCue.uncertain
                      : handCue === 'holding'
                        ? t.handCue.objectHeld
                        : handCue === 'ready_to_release'
                          ? t.handCue.readyToRelease
                          : handCue === 'ready_to_grab'
                            ? t.handCue.readyToGrab
                            : t.handCue.handDetected}
                </span>
              </span>
            </div>
          </div>
        )}

        {/* Toast */}
        {arenaToast && (
          <div
            role="status"
            className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-lg border px-4 py-2 text-xs font-medium shadow-lg ${
              arenaToast.tone === 'error'
                ? 'border-[#E07A5F]/50 bg-[#231511]/95 text-[#F4B8A8]'
                : 'border-[#149A9A]/50 bg-[#12100D]/95 text-[#4AE3E3]'
            }`}
          >
            {arenaToast.text}
          </div>
        )}

        {/* Pause Overlay */}
        {paused && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090807]/85 p-6 text-center backdrop-blur-sm">
            <h2 className="font-display text-2xl font-bold text-[#E8C96A]">
              {t.training.arenaPausedTitle}
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#A89B82]">
              {t.training.arenaPausedDesc}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#090807] hover:bg-[#E8C96A] cursor-pointer"
              >
                {t.training.arenaResumeBtn}
              </button>
              <button
                type="button"
                onClick={() =>
                  startDrill(selectedSkill, selectedDifficulty, activeRecId)
                }
                className="rounded-lg border border-[#D4AF37]/30 px-4 py-2.5 text-sm font-medium text-[#EDE3CE] hover:bg-[#1B1712] cursor-pointer"
              >
                {t.training.arenaRestartBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  cameraService.stopCamera();
                  setViewMode('hub');
                }}
                className="rounded-lg border border-[#D4AF37]/20 px-4 py-2.5 text-sm font-medium text-[#A89B82] hover:text-[#EDE3CE] cursor-pointer"
              >
                {t.training.arenaBackHubBtn}
              </button>
            </div>
          </div>
        )}
      </div>

      <GestureDiagnosticsOverlay
        screenLabel="Smart Training"
        output={diagOutput}
        lastHandlerEvent={diagHandlerEvent}
        releaseTrace={diagReleaseTrace}
      />
    </section>
  );
}
