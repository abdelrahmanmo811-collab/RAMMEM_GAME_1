import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Hand,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DIFFICULTY_LABELS, PIECE_LABELS, TRANSLATIONS } from '../i18n/translations';
import { AdaptiveAIEngine } from '../services/adaptiveAIService';
import { audioService } from '../services/audioService';
import { cameraService } from '../services/cameraService';
import { HAND_CONNECTIONS } from '../services/gestureService';
import {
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
import { handTrackingService } from '../services/handTrackingService';
import {
  buildPieceSprites,
  createInitialPieces,
  hitTestPiece,
  isPointInsidePieceHole,
  LOGICAL_CANVAS_HEIGHT,
  LOGICAL_CANVAS_WIDTH,
  MASK_FRAME,
  MASK_IMAGE_URL,
  normalizeAngleDiff,
  type PieceSpriteAsset,
} from '../services/puzzleService';
import { saveSessionRecord } from '../services/storageService';
import { voiceService } from '../services/voiceService';
import type {
  AdaptiveAdjustmentLog,
  AdaptiveParams,
  AttemptRecord,
  ControlMode,
  GameSettings,
  Language,
  MotionTrajectorySample,
  PieceId,
  Point2D,
  PuzzlePieceState,
  SessionEventCounters,
  SessionRecord,
  TrackingSnapshot,
} from '../types/game';
import {
  GestureDiagnosticsOverlay,
  type ReleasePipelineTrace,
} from './GestureDiagnosticsOverlay';

interface GameScreenProps {
  language: Language;
  settings: GameSettings;
  controlMode: ControlMode;
  onChangeControlMode: (mode: ControlMode) => void;
  onToggleAudio: () => void;
  onToggleVoice: () => void;
  onCompleteVictory: (session: SessionRecord) => void;
  onExitToDashboard: (session: SessionRecord) => void;
}

interface GoldParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface DragTracker {
  pieceId: PieceId;
  trackingSource: ControlMode;
  offsetX: number;
  offsetY: number;
  startTime: number;
  startX: number;
  startY: number;
  prevX: number;
  prevY: number;
  pathLength: number;
  samples: MotionTrajectorySample[];
  lastSampleT: number;
  grabWristAngle: number;
  lastWristCountedAngle: number;
  lastWheelCountedAt: number;
  initialPieceRotation: number;
  rotationEvents: number;
}

const EMPTY_COUNTERS = (): SessionEventCounters => ({
  grabAttempts: 0,
  successfulGrabs: 0,
  failedGrabs: 0,
  successfulPlacements: 0,
  incorrectPlacements: 0,
  rotationAttempts: 0,
  totalHoldTimeMs: 0,
});

export function GameScreen({
  language,
  settings,
  controlMode,
  onChangeControlMode,
  onToggleAudio,
  onToggleVoice,
  onCompleteVictory,
  onExitToDashboard,
}: GameScreenProps) {
  const t = TRANSLATIONS[language];

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniVideoRef = useRef<HTMLVideoElement | null>(null);
  const miniOverlayRef = useRef<HTMLCanvasElement | null>(null);

  const spritesRef = useRef<Record<PieceId, PieceSpriteAsset> | null>(null);
  const piecesRef = useRef<PuzzlePieceState[]>([]);
  const particlesRef = useRef<GoldParticle[]>([]);
  const dragRef = useRef<DragTracker | null>(null);
  const aiEngineRef = useRef(new AdaptiveAIEngine());
  const gestureRef = useRef(new GestureModeAdapter());
  const pointerPosRef = useRef<Point2D>({ x: LOGICAL_CANVAS_WIDTH / 2, y: LOGICAL_CANVAS_HEIGHT / 2 });
  const hoveredPieceRef = useRef<PieceId | null>(null);
  const snapFlashRef = useRef<Record<string, number>>({});
  const sessionStartRef = useRef<number>(Date.now());
  const sessionIdRef = useRef<string>(`sess_${Date.now()}`);
  const victoryTriggeredRef = useRef(false);
  const eventCountersRef = useRef<SessionEventCounters>(EMPTY_COUNTERS());
  const controlModeRef = useRef<ControlMode>(controlMode);
  controlModeRef.current = controlMode;

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const activePointerIdRef = useRef<number | null>(null);
  const [handDetected, setHandDetected] = useState(false);
  const [isPinching, setIsPinching] = useState(false);
  const [handCue, setHandCue] = useState<HandStatusCue>('no_hand');
  const handDetectedRef = useRef(false);
  const isPinchingRef = useRef(false);
  const handCueRef = useRef<HandStatusCue>('no_hand');
  const [completedCount, setCompletedCount] = useState(0);
  const [attemptsCount, setAttemptsCount] = useState(0);
  const [accuracyPct, setAccuracyPct] = useState(100);
  const [adaptiveParams, setAdaptiveParams] = useState<AdaptiveParams>(() =>
    aiEngineRef.current.getParams()
  );
  const [aiBanner, setAiBanner] = useState<AdaptiveAdjustmentLog | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{
    text: string;
    tone: 'success' | 'error' | 'info';
  } | null>(null);
  const [activePieceLabel, setActivePieceLabel] = useState<PieceId | null>(null);
  const [cameraBanner, setCameraBanner] = useState(false);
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

  const isMountedRef = useRef(true);
  const toastTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);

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
    const activeDrag = dragRef.current;
    if (activeDrag) {
      const orphaned = piecesRef.current.find((p) => p.id === activeDrag.pieceId);
      if (orphaned && !orphaned.placed) {
        orphaned.x = activeDrag.startX;
        orphaned.y = activeDrag.startY;
        orphaned.rotationDeg = activeDrag.initialPieceRotation;
      }
      dragRef.current = null;
    }
    setActivePieceLabel(null);
  }, [releasePointerCaptureSafe]);

  useEffect(() => {
    if (paused) {
      gestureRef.current.reset();
      cancelActiveDrag();
    }
  }, [paused, cancelActiveDrag]);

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
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
        victoryTimerRef.current = null;
      }
    };
  }, [cancelActiveDrag]);

  const showToast = useCallback(
    (text: string, tone: 'success' | 'error' | 'info') => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setFeedbackToast({ text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        if (!isMountedRef.current) return;
        setFeedbackToast((curr) => (curr?.text === text ? null : curr));
      }, 2800);
    },
    []
  );

  const buildSessionSnapshot = useCallback(
    (overrideCompleted?: number): SessionRecord => {
      const attempts = aiEngineRef.current.getAttempts();
      const successes = attempts.filter((a) => a.success);
      const completed =
        overrideCompleted ?? piecesRef.current.filter((p) => p.placed).length;
      const accuracy =
        attempts.length > 0
          ? Math.round((successes.length / attempts.length) * 100)
          : 0;
      const avgTime =
        successes.length > 0
          ? Math.round(
              successes.reduce((sum, a) => sum + a.durationMs, 0) / successes.length
            )
          : 0;

      const avgNullable = (vals: Array<number | null | undefined>): number | null => {
        const valid = vals.filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
        if (valid.length === 0) return null;
        return Math.round((valid.reduce((s, v) => s + v, 0) / valid.length) * 100);
      };

      const avgStability = avgNullable(attempts.map((a) => a.stability)) ?? 0;
      const motionPerformancePercent = avgNullable(attempts.map((a) => a.compositeScore));
      const smoothnessPercent = avgNullable(attempts.map((a) => a.movementSmoothness));
      const pathEfficiencyPercent = avgNullable(attempts.map((a) => a.pathEfficiency));

      const endedAt = Date.now();
      return {
        id: sessionIdRef.current,
        startedAt: sessionStartRef.current,
        endedAt,
        durationMs: endedAt - sessionStartRef.current,
        controlMode,
        completedPieces: completed,
        totalPieces: 6,
        totalAttempts: attempts.length,
        successfulAttempts: successes.length,
        accuracyPercent: accuracy,
        averagePlacementTimeMs: avgTime,
        stabilityScorePercent: avgStability,
        motionPerformancePercent,
        smoothnessPercent,
        pathEfficiencyPercent,
        eventCounters: { ...eventCountersRef.current },
        finalDifficulty: aiEngineRef.current.getParams().level,
        attempts,
        difficultyHistory: aiEngineRef.current.getAdjustmentLog(),
      };
    },
    [controlMode]
  );

  const spawnGoldenParticles = useCallback((cx: number, cy: number, count = 36) => {
    const palette = ['#F6E2A5', '#D4AF37', '#149A9A', '#E8C96A'];
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 1.4 + Math.random() * 4.2;
      particlesRef.current.push({
        x: cx + (Math.random() - 0.5) * 24,
        y: cy + (Math.random() - 0.5) * 24,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        life: 0,
        maxLife: 38 + Math.random() * 24,
        size: 2.5 + Math.random() * 4,
        color: palette[i % palette.length],
      });
    }
  }, []);

  const resetGameSession = useCallback(() => {
    victoryTriggeredRef.current = false;
    if (victoryTimerRef.current !== null) {
      window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = null;
    }
    releasePointerCaptureSafe();
    sessionIdRef.current = `sess_${Date.now()}`;
    sessionStartRef.current = Date.now();
    aiEngineRef.current.reset('balanced');
    setAdaptiveParams(aiEngineRef.current.getParams());
    setAiBanner(null);
    setCompletedCount(0);
    setAttemptsCount(0);
    setAccuracyPct(100);
    setPaused(false);
    setActivePieceLabel(null);
    gestureRef.current.reset();
    dragRef.current = null;
    particlesRef.current = [];
    snapFlashRef.current = {};
    eventCountersRef.current = EMPTY_COUNTERS();

    if (spritesRef.current) {
      piecesRef.current = createInitialPieces(
        spritesRef.current,
        settings.wristRotationEnabled
      );
    }

    audioService.startAmbient();
    voiceService.speak(t.speech.gameStart, language);
  }, [
    language,
    releasePointerCaptureSafe,
    settings.wristRotationEnabled,
    t.speech.gameStart,
  ]);

  // Load pharaoh mask artwork & slice 6 sprites once
  useEffect(() => {
    let active = true;
    const fallbackSprites = buildPieceSprites(null);
    spritesRef.current = fallbackSprites;
    piecesRef.current = createInitialPieces(
      fallbackSprites,
      settings.wristRotationEnabled
    );

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = MASK_IMAGE_URL;
    img.onload = () => {
      if (!active) return;
      spritesRef.current = buildPieceSprites(img);
    };

    audioService.startAmbient();
    voiceService.speak(t.speech.gameStart, language);

    return () => {
      active = false;
    };
    // Run only on initial mount of a game session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Attach live webcam & MediaPipe when in camera mode, and recover on unexpected disconnects
  useEffect(() => {
    // Never mix mouse and camera samples inside a drag: cancel any in-flight drag on mode change
    if (dragRef.current) {
      const orphaned = piecesRef.current.find((p) => p.id === dragRef.current?.pieceId);
      if (orphaned && !orphaned.placed) {
        orphaned.x = dragRef.current.startX;
        orphaned.y = dragRef.current.startY;
        orphaned.rotationDeg = dragRef.current.initialPieceRotation;
      }
      dragRef.current = null;
    }
    setActivePieceLabel(null);
    gestureRef.current.reset();

    if (controlMode !== 'camera') {
      handDetectedRef.current = false;
      isPinchingRef.current = false;
      setHandDetected(false);
      setIsPinching(false);
      return;
    }

    let cancelled = false;
    let fallbackTriggered = false;
    let attachedStream: MediaStream | null = null;
    let trackCleanupFns: Array<() => void> = [];
    let pollIntervalId: number | null = null;

    const cleanupStreamMonitors = () => {
      if (pollIntervalId !== null) {
        window.clearInterval(pollIntervalId);
        pollIntervalId = null;
      }
      trackCleanupFns.forEach((fn) => fn());
      trackCleanupFns = [];
    };

    const handleUnexpectedDisconnect = () => {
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

      // Safely cancel any active camera drag and restore piece to pickup state
      const activeDrag = dragRef.current;
      if (activeDrag) {
        const orphaned = piecesRef.current.find((p) => p.id === activeDrag.pieceId);
        if (orphaned && !orphaned.placed) {
          orphaned.x = activeDrag.startX;
          orphaned.y = activeDrag.startY;
          orphaned.rotationDeg = activeDrag.initialPieceRotation;
        }
        dragRef.current = null;
      }
      setActivePieceLabel(null);
      gestureRef.current.reset();
      handDetectedRef.current = false;
      isPinchingRef.current = false;
      setHandDetected(false);
      setIsPinching(false);

      cleanupStreamMonitors();
      cameraService.stopCamera();
      setCameraBanner(true);
      onChangeControlMode('mouse');
    };

    const attachDisconnectMonitors = (stream: MediaStream) => {
      cleanupStreamMonitors();
      attachedStream = stream;

      const tracks = stream.getTracks();
      if (tracks.length === 0 || tracks.every((tr) => tr.readyState !== 'live')) {
        handleUnexpectedDisconnect();
        return;
      }

      for (const track of tracks) {
        const onEnded = () => handleUnexpectedDisconnect();
        track.addEventListener('ended', onEnded);
        trackCleanupFns.push(() => track.removeEventListener('ended', onEnded));
      }

      const onInactive = () => handleUnexpectedDisconnect();
      stream.addEventListener('inactive', onInactive);
      trackCleanupFns.push(() => stream.removeEventListener('inactive', onInactive));

      pollIntervalId = window.setInterval(() => {
        if (
          attachedStream &&
          attachedStream.getTracks().every((tr) => tr.readyState !== 'live')
        ) {
          handleUnexpectedDisconnect();
        }
      }, 600);
    };

    const setupCam = async () => {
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
        setCameraBanner(true);
        onChangeControlMode('mouse');
        return;
      }

      attachDisconnectMonitors(stream);
      if (fallbackTriggered || cancelled) return;

      if (miniVideoRef.current) {
        try {
          handTrackingService.resetVideoClock();
          await cameraService.attachToVideo(miniVideoRef.current, stream);
          await handTrackingService.initialize();
          if (!cancelled && !fallbackTriggered && isMountedRef.current) {
            setCameraBanner(false);
          }
        } catch {
          if (!cancelled && !fallbackTriggered && isMountedRef.current) {
            cleanupStreamMonitors();
            setCameraBanner(true);
            onChangeControlMode('mouse');
          }
        }
      }
    };

    void setupCam();
    return () => {
      cancelled = true;
      cleanupStreamMonitors();
    };
  }, [controlMode, onChangeControlMode]);

  const hasGrabbablePieceAt = useCallback((cx: number, cy: number): boolean => {
    if (!spritesRef.current) return false;
    const params = aiEngineRef.current.getParams();
    for (let i = piecesRef.current.length - 1; i >= 0; i -= 1) {
      const piece = piecesRef.current[i];
      const sprite = spritesRef.current[piece.id];
      if (sprite && hitTestPiece(piece, sprite, cx, cy, params.pieceScale)) {
        return true;
      }
    }
    const halo = 14;
    const offsets: Array<[number, number]> = [
      [halo, 0],
      [-halo, 0],
      [0, halo],
      [0, -halo],
    ];
    for (let i = piecesRef.current.length - 1; i >= 0; i -= 1) {
      const piece = piecesRef.current[i];
      const sprite = spritesRef.current[piece.id];
      if (!sprite || piece.placed) continue;
      if (isPointInsidePieceHole(piece, sprite, cx, cy, params.pieceScale)) {
        continue;
      }
      if (
        offsets.some(([ox, oy]) =>
          hitTestPiece(piece, sprite, cx + ox, cy + oy, params.pieceScale)
        )
      ) {
        return true;
      }
    }
    return false;
  }, []);

  const attemptGrabAt = useCallback(
    (
      cx: number,
      cy: number,
      wristAngleDeg: number,
      source: ControlMode
    ) => {
      if (paused || dragRef.current || !spritesRef.current) return;
      const params = aiEngineRef.current.getParams();
      eventCountersRef.current.grabAttempts += 1;

      const startDrag = (index: number, piece: PuzzlePieceState) => {
        eventCountersRef.current.successfulGrabs += 1;
        piecesRef.current.splice(index, 1);
        piecesRef.current.push(piece);

        const initSample: MotionTrajectorySample = {
          t: 0,
          x: Math.max(0, Math.min(1, piece.x / LOGICAL_CANVAS_WIDTH)),
          y: Math.max(0, Math.min(1, piece.y / LOGICAL_CANVAS_HEIGHT)),
          rotationDeg: piece.rotationDeg,
        };

        dragRef.current = {
          pieceId: piece.id,
          trackingSource: source,
          offsetX: piece.x - cx,
          offsetY: piece.y - cy,
          startTime: performance.now(),
          startX: piece.x,
          startY: piece.y,
          prevX: piece.x,
          prevY: piece.y,
          pathLength: 0,
          samples: [initSample],
          lastSampleT: 0,
          grabWristAngle: wristAngleDeg,
          lastWristCountedAngle: wristAngleDeg,
          lastWheelCountedAt: 0,
          initialPieceRotation: piece.rotationDeg,
          rotationEvents: 0,
        };
        setActivePieceLabel(piece.id);
        audioService.playPickup();
      };

      // Pass 1: exact polygon hit-test (top-most unplaced piece first)
      for (let i = piecesRef.current.length - 1; i >= 0; i -= 1) {
        const piece = piecesRef.current[i];
        const sprite = spritesRef.current[piece.id];
        if (sprite && hitTestPiece(piece, sprite, cx, cy, params.pieceScale)) {
          startDrag(i, piece);
          return;
        }
      }

      // Pass 2: forgiving 14px halo for hand-tracking pinch ease on narrow pieces
      const halo = 14;
      const offsets: Array<[number, number]> = [
        [halo, 0],
        [-halo, 0],
        [0, halo],
        [0, -halo],
      ];
      for (let i = piecesRef.current.length - 1; i >= 0; i -= 1) {
        const piece = piecesRef.current[i];
        const sprite = spritesRef.current[piece.id];
        if (!sprite || piece.placed) continue;
        // Preserve interior hole exclusion: do not allow halo fallback to grab across a cutout hole
        if (isPointInsidePieceHole(piece, sprite, cx, cy, params.pieceScale)) {
          continue;
        }
        const nearHit = offsets.some(([ox, oy]) =>
          hitTestPiece(piece, sprite, cx + ox, cy + oy, params.pieceScale)
        );
        if (nearHit) {
          startDrag(i, piece);
          return;
        }
      }

      // Neither pass hit a fragment — record failed grab exactly once
      eventCountersRef.current.failedGrabs += 1;
    },
    [paused]
  );

  const updateHeldPiece = useCallback(
    (
      cx: number,
      cy: number,
      wristAngleDeg: number | null,
      source: ControlMode
    ) => {
      const drag = dragRef.current;
      if (!drag || paused || drag.trackingSource !== source) return;
      const piece = piecesRef.current.find((p) => p.id === drag.pieceId);
      if (!piece || piece.placed) return;

      const params = aiEngineRef.current.getParams();
      let nextX = Math.max(70, Math.min(LOGICAL_CANVAS_WIDTH - 70, cx + drag.offsetX));
      let nextY = Math.max(70, Math.min(LOGICAL_CANVAS_HEIGHT - 70, cy + drag.offsetY));

      // Gentle magnetic pull near target when adaptive magnetStrength > 0
      const distToTarget = Math.hypot(nextX - piece.targetX, nextY - piece.targetY);
      if (distToTarget < params.snapTolerancePx * 1.45 && params.magnetStrength > 0) {
        nextX += (piece.targetX - nextX) * params.magnetStrength;
        nextY += (piece.targetY - nextY) * params.magnetStrength;
      }

      const stepDist = Math.hypot(nextX - drag.prevX, nextY - drag.prevY);
      drag.pathLength += stepDist;
      drag.prevX = nextX;
      drag.prevY = nextY;

      piece.x = nextX;
      piece.y = nextY;

      if (wristAngleDeg !== null && settings.wristRotationEnabled) {
        const deltaAngle = wristAngleDeg - drag.grabWristAngle;
        piece.rotationDeg = drag.initialPieceRotation + deltaAngle * 0.85;
        if (Math.abs(wristAngleDeg - drag.lastWristCountedAngle) >= 6) {
          drag.lastWristCountedAngle = wristAngleDeg;
          drag.rotationEvents += 1;
          eventCountersRef.current.rotationAttempts += 1;
        }
      }

      // Throttle trajectory recording (>= 28ms or >= 2.5px move) & cap memory
      const elapsed = performance.now() - drag.startTime;
      if (
        drag.samples.length < 600 &&
        (elapsed - drag.lastSampleT >= 28 || stepDist >= 2.5)
      ) {
        drag.lastSampleT = elapsed;
        drag.samples.push({
          t: elapsed,
          x: Math.max(0, Math.min(1, nextX / LOGICAL_CANVAS_WIDTH)),
          y: Math.max(0, Math.min(1, nextY / LOGICAL_CANVAS_HEIGHT)),
          rotationDeg: piece.rotationDeg,
        });
      }
    },
    [paused, settings.wristRotationEnabled]
  );

  const releaseHeldPiece = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setActivePieceLabel(null);

    const piece = piecesRef.current.find((p) => p.id === drag.pieceId);
    if (!piece || piece.placed) return;

    const nowMs = performance.now();
    const durationMs = Math.max(0, nowMs - drag.startTime);

    // Ensure release endpoint is always recorded cleanly
    const finalNormX = Math.max(0, Math.min(1, piece.x / LOGICAL_CANVAS_WIDTH));
    const finalNormY = Math.max(0, Math.min(1, piece.y / LOGICAL_CANVAS_HEIGHT));
    const lastSample = drag.samples[drag.samples.length - 1];
    if (
      !lastSample ||
      Math.abs(lastSample.x - finalNormX) > 0.001 ||
      Math.abs(lastSample.y - finalNormY) > 0.001 ||
      durationMs - lastSample.t >= 20
    ) {
      drag.samples.push({
        t: durationMs,
        x: finalNormX,
        y: finalNormY,
        rotationDeg: piece.rotationDeg,
      });
    }

    const params = aiEngineRef.current.getParams();
    const distanceErrorPx = Math.hypot(
      piece.x - piece.targetX,
      piece.y - piece.targetY
    );
    const rotationErrorDeg = normalizeAngleDiff(
      piece.rotationDeg,
      piece.targetRotationDeg
    );

    const isHit =
      distanceErrorPx <= params.snapTolerancePx &&
      rotationErrorDeg <= params.rotationToleranceDeg;

    piece.attempts += 1;
    eventCountersRef.current.totalHoldTimeMs += Math.round(durationMs);
    if (isHit) {
      eventCountersRef.current.successfulPlacements += 1;
    } else {
      eventCountersRef.current.incorrectPlacements += 1;
    }

    const evalResult = aiEngineRef.current.evaluateAttempt({
      sessionId: sessionIdRef.current,
      pieceId: piece.id,
      trackingSource: drag.trackingSource,
      success: isHit,
      canvasWidth: LOGICAL_CANVAS_WIDTH,
      canvasHeight: LOGICAL_CANVAS_HEIGHT,
      pickupPx: { x: drag.startX, y: drag.startY },
      releasePx: { x: piece.x, y: piece.y },
      targetPx: { x: piece.targetX, y: piece.targetY },
      initialRotationDeg: drag.initialPieceRotation,
      finalRotationDeg: piece.rotationDeg,
      targetRotationDeg: piece.targetRotationDeg,
      rotationErrorDeg,
      rotationEvents: drag.rotationEvents,
      durationMs,
      samples: drag.samples,
    });

    setAdaptiveParams(evalResult.params);

    const allAttempts: AttemptRecord[] = aiEngineRef.current.getAttempts();
    const totalSuccess = allAttempts.filter((a) => a.success).length;
    setAttemptsCount(allAttempts.length);
    setAccuracyPct(Math.round((totalSuccess / allAttempts.length) * 100));

    if (evalResult.adjustment) {
      setAiBanner(evalResult.adjustment);
      const levelUp =
        ['assisted', 'balanced', 'precision', 'master'].indexOf(
          evalResult.adjustment.newLevel
        ) >
        ['assisted', 'balanced', 'precision', 'master'].indexOf(
          evalResult.adjustment.previousLevel
        );
      voiceService.speak(
        levelUp ? t.speech.difficultyUp : t.speech.difficultyDown,
        language
      );
    }

    const motionInsight =
      language === 'ar' ? evalResult.attempt.feedbackAr : evalResult.attempt.feedbackEn;

    if (isHit) {
      piece.placed = true;
      piece.x = piece.targetX;
      piece.y = piece.targetY;
      piece.rotationDeg = 0;
      piece.placedAt = Date.now();
      snapFlashRef.current[piece.id] = performance.now();

      spawnGoldenParticles(piece.targetX, piece.targetY, 40);
      audioService.playSnapSuccess();
      showToast(
        motionInsight
          ? `${t.game.placeSuccessToast} — ${motionInsight}`
          : t.game.placeSuccessToast,
        'success'
      );

      if (!evalResult.adjustment) {
        voiceService.speak(t.speech.placeSuccess, language);
      }

      const done = piecesRef.current.filter((p) => p.placed).length;
      setCompletedCount(done);

      const snapshotRecord = buildSessionSnapshot(done);
      saveSessionRecord(snapshotRecord);

      if (done === 6 && !victoryTriggeredRef.current) {
        victoryTriggeredRef.current = true;
        spawnGoldenParticles(
          MASK_FRAME.x + MASK_FRAME.width / 2,
          MASK_FRAME.y + MASK_FRAME.height / 2,
          90
        );
        audioService.playVictory();
        voiceService.speak(t.speech.victory, language);
        victoryTimerRef.current = window.setTimeout(() => {
          victoryTimerRef.current = null;
          if (!isMountedRef.current) return;
          onCompleteVictory(snapshotRecord);
        }, 1250);
      }
    } else {
      piece.lastErrorFeedbackAt = performance.now();
      audioService.playError();
      showToast(
        motionInsight
          ? `${t.game.placeErrorToast} — ${motionInsight}`
          : t.game.placeErrorToast,
        'error'
      );
      if (!evalResult.adjustment) {
        voiceService.speak(t.speech.placeError, language);
      }
      saveSessionRecord(buildSessionSnapshot());
    }
  }, [
    buildSessionSnapshot,
    language,
    onCompleteVictory,
    showToast,
    spawnGoldenParticles,
    t.game.placeErrorToast,
    t.game.placeSuccessToast,
    t.speech.difficultyDown,
    t.speech.difficultyUp,
    t.speech.placeError,
    t.speech.placeSuccess,
    t.speech.victory,
  ]);

  // Keyboard Q / E rotation support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused) return;
      const drag = dragRef.current;
      if (!drag) return;
      const piece = piecesRef.current.find((p) => p.id === drag.pieceId);
      if (!piece) return;

      if (e.key === 'q' || e.key === 'Q' || e.key === 'ArrowLeft') {
        piece.rotationDeg -= 6;
        drag.rotationEvents += 1;
        eventCountersRef.current.rotationAttempts += 1;
      } else if (e.key === 'e' || e.key === 'E' || e.key === 'ArrowRight') {
        piece.rotationDeg += 6;
        drag.rotationEvents += 1;
        eventCountersRef.current.rotationAttempts += 1;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paused]);

  // Main 60fps HTML5 Canvas render & MediaPipe tracking loop
  useEffect(() => {
    let rafId = 0;
    let loopCancelled = false;
    let cachedGradCtx: CanvasRenderingContext2D | null = null;
    let cachedBgGrad: CanvasGradient | null = null;
    let cachedAuraGrad: CanvasGradient | null = null;

    const drawMiniLandmarks = (snap: TrackingSnapshot, cue: HandStatusCue) => {
      const miniCanvas = miniOverlayRef.current;
      if (!miniCanvas) return;
      const mctx = miniCanvas.getContext('2d');
      if (!mctx) return;
      mctx.clearRect(0, 0, miniCanvas.width, miniCanvas.height);
      if (!snap.handDetected || snap.landmarks.length < 21) return;

      const w = miniCanvas.width;
      const h = miniCanvas.height;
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
        mctx.moveTo(pa.x * w, pa.y * h);
        mctx.lineTo(pb.x * w, pb.y * h);
        mctx.stroke();
      }
      const tipSet = new Set([4, 8, 12, 16, 20]);
      snap.landmarks.forEach((pt, idx) => {
        mctx.beginPath();
        mctx.arc(pt.x * w, pt.y * h, tipSet.has(idx) ? 3.2 : 1.8, 0, Math.PI * 2);
        mctx.fillStyle = tipSet.has(idx)
          ? cue === 'uncertain'
            ? '#E07A5F'
            : cue === 'holding' || cue === 'ready_to_release'
              ? '#4AE3E3'
              : '#149A9A'
          : '#F6E2A5';
        mctx.fill();
      });
    };

    const renderFrame = (now: number) => {
      if (loopCancelled) return;

      // 1. Update camera tracking if active
      if (controlMode === 'camera' && !paused) {
        const video = miniVideoRef.current;
        if (video && video.readyState >= 2) {
          const frame = handTrackingService.detectFrame(video);
          if (frame) {
            const adapted = gestureRef.current.processFrame(frame, {
              canGrabAtCursor: (cursorNorm) =>
                hasGrabbablePieceAt(
                  cursorNorm.x * LOGICAL_CANVAS_WIDTH,
                  cursorNorm.y * LOGICAL_CANVAS_HEIGHT
                ),
            });
            const snap = adapted.snapshot;
            const nextPinching = snap.gesture === 'pinching';
            const cx = snap.cursor.x * LOGICAL_CANVAS_WIDTH;
            const cy = snap.cursor.y * LOGICAL_CANVAS_HEIGHT;

            const heldPieceObj = dragRef.current
              ? piecesRef.current.find((p) => p.id === dragRef.current?.pieceId)
              : null;
            const paramsNow = aiEngineRef.current.getParams();
            const inSnapTarget = Boolean(
              heldPieceObj &&
                Math.hypot(
                  heldPieceObj.x - heldPieceObj.targetX,
                  heldPieceObj.y - heldPieceObj.targetY
                ) <= paramsNow.snapTolerancePx &&
                normalizeAngleDiff(
                  heldPieceObj.rotationDeg,
                  heldPieceObj.targetRotationDeg
                ) <= paramsNow.rotationToleranceDeg
            );
            const canHoverGrab =
              snap.handDetected && !dragRef.current && hasGrabbablePieceAt(cx, cy);
            const nextCue = deriveHandCueStatus(adapted, {
              isHoldingObject: Boolean(dragRef.current),
              canGrabHover: canHoverGrab,
              inReleaseTarget: inSnapTarget,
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

            let handlerEvent: string | null = null;
            if (adapted.action === 'grab' && snap.handDetected) {
              attemptGrabAt(cx, cy, snap.wristAngleDeg, 'camera');
              handlerEvent = dragRef.current ? 'attemptGrabAt:hit' : 'attemptGrabAt:miss';
              lastReleaseTraceRef.current = {
                releaseEmitted: false,
                releaseHandlerTriggered: false,
                objectDetached: !dragRef.current,
                lastEvent: null,
              };
            } else if (adapted.action === 'hold' && dragRef.current && snap.handDetected) {
              updateHeldPiece(cx, cy, snap.wristAngleDeg, 'camera');
              handlerEvent = 'updateHeldPiece';
            } else if (
              adapted.mode === 'full_hand' &&
              adapted.action === 'hold' &&
              !dragRef.current
            ) {
              gestureRef.current.reset();
              handlerEvent = 'desync:reset';
            } else if (adapted.action === 'freeze') {
              // Brief hand occlusion or uncertain frame: cleanly freeze held piece in place
              handlerEvent = 'freeze';
            } else if (adapted.action === 'cancel') {
              // Prolonged tracking loss: safely cancel drag without accidental drop/miss
              cancelActiveDrag();
              handlerEvent = 'cancelActiveDrag';
              lastReleaseTraceRef.current = {
                releaseEmitted: false,
                releaseHandlerTriggered: true,
                objectDetached: !dragRef.current,
                lastEvent: 'cancelActiveDrag',
              };
            } else if (adapted.action === 'release') {
              releaseHeldPiece();
              handlerEvent = 'releaseHeldPiece';
              lastReleaseTraceRef.current = {
                releaseEmitted: true,
                releaseHandlerTriggered: true,
                objectDetached: !dragRef.current,
                lastEvent: 'releaseHeldPiece',
              };
            } else if (
              adapted.mode === 'full_hand' &&
              dragRef.current &&
              adapted.fullHand &&
              !adapted.fullHand.isHolding
            ) {
              // Symmetric desync guard: engine exited holding state (e.g. COOLDOWN/READY/NO_HAND) while UI still holds
              if (adapted.fullHand.state === 'NO_HAND') {
                cancelActiveDrag();
                handlerEvent = 'desync:cancelNoHand';
              } else {
                releaseHeldPiece();
                handlerEvent = 'desync:detachRelease';
              }
              lastReleaseTraceRef.current = {
                releaseEmitted: false,
                releaseHandlerTriggered: true,
                objectDetached: !dragRef.current,
                lastEvent: handlerEvent,
              };
            }

            lastReleaseTraceRef.current = {
              ...lastReleaseTraceRef.current,
              objectDetached: !dragRef.current,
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
      }

      // 2. Render workbench canvas
      const canvas = canvasRef.current;
      const sprites = spritesRef.current;
      if (canvas && sprites) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, LOGICAL_CANVAS_WIDTH, LOGICAL_CANVAS_HEIGHT);

          if (cachedGradCtx !== ctx || !cachedBgGrad || !cachedAuraGrad) {
            cachedGradCtx = ctx;
            const bgGrad = ctx.createRadialGradient(
              LOGICAL_CANVAS_WIDTH / 2,
              LOGICAL_CANVAS_HEIGHT / 2,
              40,
              LOGICAL_CANVAS_WIDTH / 2,
              LOGICAL_CANVAS_HEIGHT / 2,
              640
            );
            bgGrad.addColorStop(0, '#1D1710');
            bgGrad.addColorStop(0.6, '#110E0A');
            bgGrad.addColorStop(1, '#080706');
            cachedBgGrad = bgGrad;

            const frameCenterX = MASK_FRAME.x + MASK_FRAME.width / 2;
            const frameCenterY = MASK_FRAME.y + MASK_FRAME.height / 2;
            const aura = ctx.createRadialGradient(
              frameCenterX,
              frameCenterY,
              30,
              frameCenterX,
              frameCenterY,
              290
            );
            aura.addColorStop(0, 'rgba(212, 175, 55, 0.16)');
            aura.addColorStop(1, 'rgba(212, 175, 55, 0)');
            cachedAuraGrad = aura;
          }

          // Royal pedestal background
          ctx.fillStyle = cachedBgGrad;
          ctx.fillRect(0, 0, LOGICAL_CANVAS_WIDTH, LOGICAL_CANVAS_HEIGHT);

          // Subtle side trays for fractured fragments
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.14)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(24, 24, LOGICAL_CANVAS_WIDTH - 48, LOGICAL_CANVAS_HEIGHT - 48);

          // Central restoration pedestal aura
          ctx.fillStyle = cachedAuraGrad;
          ctx.fillRect(
            MASK_FRAME.x - 80,
            MASK_FRAME.y - 40,
            MASK_FRAME.width + 160,
            MASK_FRAME.height + 80
          );

          const params = aiEngineRef.current.getParams();
          const heldPiece = dragRef.current
            ? piecesRef.current.find((p) => p.id === dragRef.current?.pieceId)
            : null;

          // Target slot guides (etched blueprint silhouettes)
          for (const piece of piecesRef.current) {
            const sprite = sprites[piece.id];
            if (!sprite || piece.placed) continue;

            const isHeld = heldPiece?.id === piece.id;
            const dist = isHeld
              ? Math.hypot(piece.x - piece.targetX, piece.y - piece.targetY)
              : Infinity;
            const rotDiff = isHeld
              ? normalizeAngleDiff(piece.rotationDeg, piece.targetRotationDeg)
              : Infinity;
            const inSnapZone =
              isHeld &&
              dist <= params.snapTolerancePx &&
              rotDiff <= params.rotationToleranceDeg;

            const alpha = inSnapZone
              ? 0.92
              : isHeld
                ? Math.min(0.85, params.guidanceOpacity + 0.22)
                : params.guidanceOpacity * 0.45;

            ctx.save();
            ctx.translate(sprite.targetCenter.x, sprite.targetCenter.y);
            ctx.beginPath();
            const outer = sprite.localOuter;
            if (outer.length > 0) {
              ctx.moveTo(outer[0].x, outer[0].y);
              for (let k = 1; k < outer.length; k += 1) {
                ctx.lineTo(outer[k].x, outer[k].y);
              }
              ctx.closePath();
            }
            for (const hole of sprite.localHoles) {
              if (hole.length > 0) {
                ctx.moveTo(hole[0].x, hole[0].y);
                for (let k = 1; k < hole.length; k += 1) {
                  ctx.lineTo(hole[k].x, hole[k].y);
                }
                ctx.closePath();
              }
            }
            ctx.fillStyle = inSnapZone
              ? 'rgba(20, 154, 154, 0.20)'
              : `rgba(212, 175, 55, ${alpha * 0.14})`;
            ctx.fill('evenodd');

            ctx.strokeStyle = inSnapZone
              ? 'rgba(74, 227, 227, 0.95)'
              : `rgba(232, 201, 106, ${alpha})`;
            ctx.lineWidth = inSnapZone ? 3 : 1.5;
            ctx.setLineDash(inSnapZone ? [] : [6, 5]);
            ctx.stroke();
            ctx.setLineDash([]);

            if (isHeld && dist <= params.snapTolerancePx && rotDiff > params.rotationToleranceDeg) {
              ctx.font = 'bold 13px "JetBrains Mono", monospace';
              ctx.fillStyle = '#F6E2A5';
              ctx.textAlign = 'center';
              ctx.fillText(`↻ ${Math.round(rotDiff)}°`, 0, -10);
            }
            ctx.restore();
          }

          // Hover hit-testing when idle
          hoveredPieceRef.current = null;
          if (!dragRef.current) {
            for (let i = piecesRef.current.length - 1; i >= 0; i -= 1) {
              const p = piecesRef.current[i];
              const s = sprites[p.id];
              if (
                s &&
                hitTestPiece(
                  p,
                  s,
                  pointerPosRef.current.x,
                  pointerPosRef.current.y,
                  params.pieceScale
                )
              ) {
                hoveredPieceRef.current = p.id;
                break;
              }
            }
          }

          // Render placed pieces first, then loose pieces on top
          const orderedPieces = [
            ...piecesRef.current.filter((p) => p.placed),
            ...piecesRef.current.filter((p) => !p.placed),
          ];

          for (const piece of orderedPieces) {
            const sprite = sprites[piece.id];
            if (!sprite) continue;

            const isHeld = dragRef.current?.pieceId === piece.id;
            const isHovered = hoveredPieceRef.current === piece.id;
            const recentError = now - piece.lastErrorFeedbackAt < 520;
            const recentSnap = snapFlashRef.current[piece.id]
              ? now - snapFlashRef.current[piece.id] < 900
              : false;

            const drawScale = piece.placed
              ? 1
              : isHeld
                ? params.pieceScale * 1.04
                : params.pieceScale;

            ctx.save();
            ctx.translate(
              piece.x + (recentError ? Math.sin(now * 0.05) * 5 : 0),
              piece.y
            );
            ctx.rotate((piece.rotationDeg * Math.PI) / 180);
            ctx.scale(drawScale, drawScale);

            if (!piece.placed) {
              ctx.shadowColor = isHeld
                ? 'rgba(20, 154, 154, 0.5)'
                : isHovered
                  ? 'rgba(232, 201, 106, 0.45)'
                  : 'rgba(0, 0, 0, 0.65)';
              ctx.shadowBlur = isHeld ? 24 : 14;
              ctx.shadowOffsetY = isHeld ? 10 : 5;
            } else if (recentSnap) {
              ctx.shadowColor = 'rgba(246, 226, 165, 0.85)';
              ctx.shadowBlur = 26;
            }

            ctx.drawImage(
              sprite.canvas,
              -sprite.spriteWidth / 2,
              -sprite.spriteHeight / 2
            );

            if (recentError || isHovered || isHeld) {
              ctx.shadowBlur = 0;
              ctx.beginPath();
              const outer = sprite.localOuter;
              if (outer.length > 0) {
                ctx.moveTo(outer[0].x, outer[0].y);
                for (let k = 1; k < outer.length; k += 1) {
                  ctx.lineTo(outer[k].x, outer[k].y);
                }
                ctx.closePath();
              }
              ctx.strokeStyle = recentError
                ? '#E07A5F'
                : isHeld
                  ? '#4AE3E3'
                  : '#F6E2A5';
              ctx.lineWidth = isHeld || recentError ? 3 : 2;
              ctx.stroke();
            }

            ctx.restore();
          }

          // Render golden celebration particles
          for (let i = particlesRef.current.length - 1; i >= 0; i -= 1) {
            const pt = particlesRef.current[i];
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.vy += 0.04;
            pt.life += 1;
            const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
            if (pt.life >= pt.maxLife) {
              particlesRef.current.splice(i, 1);
            }
          }

          // Render custom interaction cursor (read latest refs without tearing down rAF)
          if (controlMode === 'camera' && handDetectedRef.current) {
            const curX = pointerPosRef.current.x;
            const curY = pointerPosRef.current.y;
            const cue = handCueRef.current;
            const pinchingNow = isPinchingRef.current;
            ctx.save();
            if (cue === 'uncertain') {
              ctx.setLineDash([4, 4]);
            }
            ctx.beginPath();
            ctx.arc(curX, curY, pinchingNow ? 12 : 18, 0, Math.PI * 2);
            ctx.strokeStyle =
              cue === 'uncertain'
                ? '#E07A5F'
                : pinchingNow
                  ? '#4AE3E3'
                  : cue === 'ready_to_grab'
                    ? '#F6E2A5'
                    : '#E8C96A';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.beginPath();
            ctx.arc(curX, curY, pinchingNow ? 5 : 3.5, 0, Math.PI * 2);
            ctx.fillStyle =
              cue === 'uncertain'
                ? '#E07A5F'
                : pinchingNow
                  ? '#149A9A'
                  : '#F6E2A5';
            ctx.fill();
            ctx.restore();
          }
        }
      }

      if (!loopCancelled) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      loopCancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [
    attemptGrabAt,
    cancelActiveDrag,
    controlMode,
    hasGrabbablePieceAt,
    paused,
    releaseHeldPiece,
    updateHeldPiece,
  ]);

  // Mouse pointer helpers
  const mapMouseToLogical = (clientX: number, clientY: number): Point2D => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_CANVAS_WIDTH,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_CANVAS_HEIGHT,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (
      controlModeRef.current !== 'mouse' ||
      pausedRef.current ||
      dragRef.current ||
      activePointerIdRef.current !== null
    ) {
      return;
    }
    const pt = mapMouseToLogical(e.clientX, e.clientY);
    pointerPosRef.current = pt;
    attemptGrabAt(pt.x, pt.y, 0, 'mouse');
    if (dragRef.current) {
      activePointerIdRef.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer capture edge cases
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pausedRef.current) return;
    if (
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    const pt = mapMouseToLogical(e.clientX, e.clientY);
    pointerPosRef.current = pt;
    if (controlModeRef.current === 'mouse' && dragRef.current) {
      updateHeldPiece(pt.x, pt.y, null, 'mouse');
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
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
    if (controlModeRef.current === 'mouse' && dragRef.current) {
      releaseHeldPiece();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    cancelActiveDrag();
  };

  const handleLostPointerCapture = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (
      activePointerIdRef.current !== null &&
      e.pointerId === activePointerIdRef.current
    ) {
      cancelActiveDrag();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || paused) return;
    const piece = piecesRef.current.find((p) => p.id === drag.pieceId);
    if (!piece) return;
    piece.rotationDeg += e.deltaY > 0 ? 5 : -5;
    const now = performance.now();
    if (now - drag.lastWheelCountedAt >= 180) {
      drag.lastWheelCountedAt = now;
      drag.rotationEvents += 1;
      eventCountersRef.current.rotationAttempts += 1;
    }
  };

  const handleFinishNow = () => {
    cancelActiveDrag();
    if (victoryTimerRef.current !== null) {
      window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = null;
    }
    const record = buildSessionSnapshot();
    if (record.totalAttempts > 0) {
      saveSessionRecord(record);
    }
    onExitToDashboard(record);
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
      {/* Compact Game HUD Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D4AF37]/20 bg-[#12100D] px-5 py-3">
        <div className="flex flex-wrap items-center gap-5 text-sm">
          <div>
            <span className="text-xs text-[#A89B82]">{t.game.progressLabel}: </span>
            <strong className="font-mono text-base text-[#E8C96A] tabular-nums">
              {completedCount}/6
            </strong>
          </div>

          <span className="text-[#D4AF37]/25" aria-hidden="true">
            ·
          </span>

          <div>
            <span className="text-xs text-[#A89B82]">{t.game.accuracyLabel}: </span>
            <strong className="font-mono text-base text-[#EDE3CE] tabular-nums">
              {attemptsCount > 0 ? `${accuracyPct}%` : '—'}
            </strong>
          </div>

          <span className="text-[#D4AF37]/25" aria-hidden="true">
            ·
          </span>

          <div>
            <span className="text-xs text-[#A89B82]">{t.game.difficultyLabel}: </span>
            <strong className="text-[#149A9A]">
              {DIFFICULTY_LABELS[adaptiveParams.level][language]}
            </strong>
          </div>

          <span className="text-[#D4AF37]/25" aria-hidden="true">
            ·
          </span>

          <div className="flex items-center gap-1.5 text-xs text-[#C7B99D]">
            {controlMode === 'camera' ? (
              <>
                <Hand
                  className={`h-4 w-4 ${handDetected ? 'text-[#149A9A]' : 'text-[#A89B82]'}`}
                  aria-hidden="true"
                />
                <span>
                  {t.game.controlCamera}
                  {handDetected ? ' (21/21)' : ''}
                </span>
              </>
            ) : (
              <>
                <MousePointer2 className="h-4 w-4 text-[#E8C96A]" aria-hidden="true" />
                <span>{t.game.controlMouse}</span>
              </>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChangeControlMode(controlMode === 'camera' ? 'mouse' : 'camera')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#1B1712] px-3 py-2 text-xs font-semibold text-[#EDE3CE] transition-colors hover:border-[#D4AF37] whitespace-nowrap cursor-pointer"
          >
            {controlMode === 'camera' ? (
              <>
                <MousePointer2 className="h-3.5 w-3.5 text-[#149A9A]" aria-hidden="true" />
                <span>{t.game.switchToMouse}</span>
              </>
            ) : (
              <>
                <Camera className="h-3.5 w-3.5 text-[#E8C96A]" aria-hidden="true" />
                <span>{t.game.switchToCamera}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleAudio}
            aria-label="Toggle Sound"
            className="rounded-lg border border-[#D4AF37]/20 bg-[#1B1712] p-2 text-[#E8C96A] hover:bg-[#262018] cursor-pointer"
          >
            {settings.sfxEnabled || settings.musicEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#A89B82]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleVoice}
            className={`rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#1B1712] px-3 py-2 text-xs font-semibold text-[#EDE3CE] hover:bg-[#262018] whitespace-nowrap cursor-pointer"
          >
            {paused ? (
              <>
                <Play className="h-3.5 w-3.5 text-[#E8C96A]" aria-hidden="true" />
                <span>{t.game.resume}</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-[#E8C96A]" aria-hidden="true" />
                <span>{t.game.pause}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={resetGameSession}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#1B1712] px-3 py-2 text-xs font-semibold text-[#EDE3CE] hover:bg-[#262018] whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.game.restart}</span>
          </button>

          <button
            type="button"
            onClick={handleFinishNow}
            className="rounded-lg bg-[#D4AF37]/15 px-3 py-2 text-xs font-semibold text-[#E8C96A] hover:bg-[#D4AF37]/25 whitespace-nowrap cursor-pointer"
          >
            {t.game.endSession}
          </button>
        </div>
      </div>

      {/* Camera Disconnected Banner if applicable */}
      {cameraBanner && (
        <div className="mb-3 rounded-lg border border-[#D4AF37]/30 bg-[#1B1712] px-4 py-2.5 text-xs text-[#E8C96A]">
          {t.game.cameraLostBanner}
        </div>
      )}

      {/* Main Playable Restoration Workbench */}
      <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#090807] shadow-2xl">
        <canvas
          ref={canvasRef}
          width={LOGICAL_CANVAS_WIDTH}
          height={LOGICAL_CANVAS_HEIGHT}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onLostPointerCapture={handleLostPointerCapture}
          onWheel={handleWheel}
          className="block aspect-[1120/680] w-full touch-none select-none cursor-grab active:cursor-grabbing"
        />

        {/* Mini Live Camera + 21-Landmark PiP in Camera Mode */}
        {controlMode === 'camera' && (
          <div className="pointer-events-none absolute bottom-3 end-3 w-40 overflow-hidden rounded-xl border border-[#D4AF37]/35 bg-[#090807]/90 shadow-lg sm:w-48">
            <div className="relative aspect-[4/3] w-full">
              <video
                ref={miniVideoRef}
                playsInline
                muted
                className="h-full w-full -scale-x-100 object-cover opacity-80"
              />
              <canvas
                ref={miniOverlayRef}
                width={192}
                height={144}
                className="absolute inset-0 h-full w-full"
              />
            </div>
            <div className="flex items-center justify-between gap-2 bg-[#12100D]/95 px-2.5 py-1 text-[11px] text-[#C7B99D]">
              <span className="shrink-0 font-mono">{handDetected ? '21/21' : '0/21'}</span>
              <span
                className={`truncate font-semibold ${
                  handCue === 'uncertain'
                    ? 'text-[#E07A5F]'
                    : handCue === 'holding' || handCue === 'ready_to_release'
                      ? 'text-[#4AE3E3]'
                      : handCue === 'ready_to_grab'
                        ? 'text-[#F6E2A5]'
                        : 'text-[#C7B99D]'
                }`}
              >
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
            </div>
          </div>
        )}

        {/* Active Piece / Hint Footer Overlay */}
        <div className="pointer-events-none absolute top-3 start-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#D4AF37]/25 bg-[#090807]/85 px-3.5 py-2 text-xs text-[#EDE3CE] backdrop-blur-sm">
            {controlMode === 'camera' && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                  handCue === 'no_hand'
                    ? 'border-[#D4AF37]/20 bg-[#1B1712] text-[#A89B82]'
                    : handCue === 'uncertain'
                      ? 'border-[#E07A5F]/50 bg-[#2A1812] text-[#F4B8A8]'
                      : handCue === 'holding' || handCue === 'ready_to_release'
                        ? 'border-[#149A9A]/50 bg-[#149A9A]/20 text-[#4AE3E3]'
                        : handCue === 'ready_to_grab'
                          ? 'border-[#E8C96A]/50 bg-[#262018] text-[#F6E2A5]'
                          : 'border-[#D4AF37]/30 bg-[#1B1712] text-[#EDE3CE]'
                }`}
              >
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
            )}
            {activePieceLabel ? (
              <span>
                {t.game.grabbedLabel}:{' '}
                <strong className="text-[#4AE3E3]">
                  {PIECE_LABELS[activePieceLabel][language]}
                </strong>
                {' · '}
                <span className="text-[#A89B82]">
                  {controlMode === 'camera'
                    ? t.game.rotateHintCamera
                    : t.game.rotateHintMouse}
                </span>
              </span>
            ) : (
              <span className="text-[#C7B99D]">{t.game.hoverHint}</span>
            )}
          </div>

          {feedbackToast && (
            <div
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium backdrop-blur-sm ${
                feedbackToast.tone === 'success'
                  ? 'border-[#149A9A]/60 bg-[#149A9A]/20 text-[#EDE3CE]'
                  : 'border-[#E07A5F]/60 bg-[#2A1812]/90 text-[#F4B8A8]'
              }`}
            >
              {feedbackToast.tone === 'success' && (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#4AE3E3]" aria-hidden="true" />
              )}
              <span>{feedbackToast.text}</span>
            </div>
          )}
        </div>

        {/* Adaptive AI Difficulty Explanation Card */}
        {aiBanner && (
          <div className="pointer-events-none absolute top-3 end-3 max-w-xs rounded-lg border border-[#149A9A]/45 bg-[#0E1A1A]/90 px-3.5 py-2.5 text-xs text-[#EDE3CE] backdrop-blur-sm">
            <div className="flex items-center gap-1.5 font-semibold text-[#4AE3E3]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {t.game.aiReasonPrefix} {DIFFICULTY_LABELS[aiBanner.newLevel][language]}
              </span>
            </div>
            <p className="mt-1 leading-relaxed text-[#C7B99D]">
              {language === 'ar' ? aiBanner.reasonAr : aiBanner.reasonEn}
            </p>
          </div>
        )}

        {/* Pause Overlay */}
        {paused && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090807]/85 p-6 text-center backdrop-blur-sm">
            <h2 className="font-display text-3xl font-bold text-[#E8C96A]">
              {t.game.pausedTitle}
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#C7B99D]">
              {t.game.pausedSubtitle}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="rounded-lg bg-[#D4AF37] px-6 py-3 text-sm font-bold text-[#090807] hover:bg-[#E8C96A] cursor-pointer"
              >
                {t.game.resume}
              </button>
              <button
                type="button"
                onClick={resetGameSession}
                className="rounded-lg border border-[#D4AF37]/30 bg-[#1B1712] px-6 py-3 text-sm font-semibold text-[#EDE3CE] hover:bg-[#262018] cursor-pointer"
              >
                {t.game.restart}
              </button>
            </div>
          </div>
        )}
      </div>

      <GestureDiagnosticsOverlay
        screenLabel="Campaign"
        output={diagOutput}
        lastHandlerEvent={diagHandlerEvent}
        releaseTrace={diagReleaseTrace}
      />
    </section>
  );
}
