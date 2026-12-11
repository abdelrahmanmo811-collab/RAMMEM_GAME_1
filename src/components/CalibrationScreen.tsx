import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Hand,
  Loader2,
  MousePointer2,
  RefreshCw,
} from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { cameraService, type CameraErrorCode } from '../services/cameraService';
import {
  isGestureDiagnosticsEnabled,
  onFullHandFlagChange,
  onGestureDiagnosticsChange,
} from '../services/fullHandFeatureFlags';
import {
  type FingerMetricMap,
  type FingerName,
  type FullHandGestureClass,
} from '../services/fullHandGestureService';
import {
  deriveHandCueStatus,
  GestureModeAdapter,
  type GestureAdapterOutput,
  type HandStatusCue,
} from '../services/gestureModeAdapter';
import { HAND_CONNECTIONS } from '../services/gestureService';
import { handTrackingService } from '../services/handTrackingService';
import type { ControlMode, Language, TrackingSnapshot } from '../types/game';
import {
  GestureDiagnosticsOverlay,
  type ReleasePipelineTrace,
} from './GestureDiagnosticsOverlay';

interface CalibrationScreenProps {
  language: Language;
  onStartGame: (mode: ControlMode) => void;
  onBack: () => void;
}

type CalibPhase =
  | 'idle'
  | 'requesting'
  | 'loading_model'
  | 'ready'
  | 'error';

export function CalibrationScreen({
  language,
  onStartGame,
  onBack,
}: CalibrationScreenProps) {
  const t = TRANSLATIONS[language];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const adapterRef = useRef(new GestureModeAdapter());
  const rafRef = useRef<number | null>(null);

  interface CalibHudState {
    handDetected: boolean;
    handedness: 'Left' | 'Right' | null;
    gesture: 'idle' | 'pinching';
    closurePercent: number;
    gestureClass: FullHandGestureClass;
    cue: HandStatusCue;
    fingerFlexion: FingerMetricMap;
    fingerReliability: FingerMetricMap;
  }

  const EMPTY_FINGERS: FingerMetricMap = {
    thumb: 0,
    index: 0,
    middle: 0,
    ring: 0,
    pinky: 0,
  };

  const [phase, setPhase] = useState<CalibPhase>('idle');
  const [errorCode, setErrorCode] = useState<CameraErrorCode | null>(null);
  const [fistVerified, setFistVerified] = useState(false);
  const [openPalmVerified, setOpenPalmVerified] = useState(false);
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
  const lastHudUpdateRef = useRef<number>(0);
  const lastDiagUpdateRef = useRef<number>(0);
  const [hudState, setHudState] = useState<CalibHudState>({
    handDetected: false,
    handedness: null,
    gesture: 'idle',
    closurePercent: 0,
    gestureClass: 'NO_HAND',
    cue: 'no_hand',
    fingerFlexion: { ...EMPTY_FINGERS },
    fingerReliability: { ...EMPTY_FINGERS },
  });

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const drawLandmarks = useCallback(
    (snap: TrackingSnapshot, gestureClass: FullHandGestureClass) => {
      const canvas = overlayRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!snap.handDetected || snap.landmarks.length < 21) return;

      const w = canvas.width;
      const h = canvas.height;
      const isFistHeld = snap.gesture === 'pinching' || gestureClass === 'NATURAL_GRASP';
      const isUncertain = gestureClass === 'UNCERTAIN';

      // Draw full 21-landmark hand skeleton
      ctx.strokeStyle = isUncertain
        ? 'rgba(224, 122, 95, 0.85)'
        : isFistHeld
          ? '#149A9A'
          : 'rgba(232, 201, 106, 0.85)';
      ctx.lineWidth = 2.5;
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = snap.landmarks[a];
        const pb = snap.landmarks[b];
        ctx.beginPath();
        ctx.moveTo(pa.x * w, pa.y * h);
        ctx.lineTo(pb.x * w, pb.y * h);
        ctx.stroke();
      }

      // Highlight all 5 fingertips (thumb, index, middle, ring, pinky) + 21 landmark nodes
      const tipSet = new Set([4, 8, 12, 16, 20]);
      snap.landmarks.forEach((pt, idx) => {
        const isTip = tipSet.has(idx);
        ctx.beginPath();
        ctx.arc(pt.x * w, pt.y * h, isTip ? 6 : 3.6, 0, Math.PI * 2);
        ctx.fillStyle = isTip
          ? isUncertain
            ? '#E07A5F'
            : isFistHeld
              ? '#4AE3E3'
              : '#F6E2A5'
          : '#D4AF37';
        ctx.fill();
        ctx.strokeStyle = '#090807';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
    },
    []
  );

  const runTrackingLoop = useCallback(() => {
    const tick = () => {
      const video = videoRef.current;
      if (video && video.readyState >= 2) {
        const frame = handTrackingService.detectFrame(video);
        if (frame) {
          const out = adapterRef.current.processFrame(frame, {
            canGrabAtCursor: true,
          });
          const next = out.snapshot;
          const fh = out.fullHand;
          const gClass: FullHandGestureClass =
            fh?.observation.gestureClass ??
            (next.handDetected ? 'RELAXED_HAND' : 'NO_HAND');

          const flex: FingerMetricMap = fh
            ? fh.observation.fingerFlexion
            : { ...EMPTY_FINGERS };
          const rel: FingerMetricMap = fh
            ? fh.observation.fingerReliability
            : { ...EMPTY_FINGERS };

          const avgFiveFingerFlex = next.handDetected
            ? fh
              ? (flex.thumb + flex.index + flex.middle + flex.ring + flex.pinky) / 5
              : Math.max(0, Math.min(1, (0.9 - next.pinchRatio) / 0.6))
            : 0;
          const nextClosurePct = Math.round(
            Math.max(0, Math.min(100, avgFiveFingerFlex * 100))
          );

          const nextCue = deriveHandCueStatus(out, {
            isHoldingObject: next.gesture === 'pinching',
            canGrabHover: true,
          });

          const nowMs = performance.now();
          if (nowMs - lastHudUpdateRef.current >= 50) {
            lastHudUpdateRef.current = nowMs;
            setHudState({
              handDetected: next.handDetected,
              handedness: next.handedness,
              gesture: next.gesture,
              closurePercent: nextClosurePct,
              gestureClass: gClass,
              cue: nextCue,
              fingerFlexion: { ...flex },
              fingerReliability: { ...rel },
            });
          }

          if (
            next.handDetected &&
            (out.action === 'grab' ||
              (out.mode === 'legacy_pinch' && next.gesture === 'pinching'))
          ) {
            setFistVerified((prev) => (prev ? prev : true));
            if (out.action === 'grab') {
              lastReleaseTraceRef.current = {
                releaseEmitted: false,
                releaseHandlerTriggered: false,
                objectDetached: false,
                lastEvent: null,
              };
            }
          }
          if (
            next.handDetected &&
            (out.action === 'release' ||
              (out.mode === 'full_hand' && gClass === 'OPEN_HAND'))
          ) {
            setOpenPalmVerified((prev) => (prev ? prev : true));
            lastReleaseTraceRef.current = {
              releaseEmitted: out.action === 'release',
              releaseHandlerTriggered: true,
              objectDetached: true,
              lastEvent:
                out.action === 'release'
                  ? 'calib:releaseEmitted'
                  : 'calib:openPalmDetected',
            };
          } else {
            lastReleaseTraceRef.current = {
              ...lastReleaseTraceRef.current,
              objectDetached: out.fullHand ? !out.fullHand.isHolding : next.gesture !== 'pinching',
            };
          }

          if (
            diagEnabledRef.current &&
            (out.action !== 'none' || nowMs - lastDiagUpdateRef.current >= 80)
          ) {
            lastDiagUpdateRef.current = nowMs;
            setDiagOutput(out);
            setDiagReleaseTrace({ ...lastReleaseTraceRef.current });
            if (out.action === 'grab') setDiagHandlerEvent('calib:fistVerified');
            else if (out.action === 'release') setDiagHandlerEvent('calib:openPalmVerified');
          }
          drawLandmarks(next, gClass);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    stopLoop();
    rafRef.current = requestAnimationFrame(tick);
  }, [drawLandmarks, stopLoop]);

  const mountedRef = useRef(true);
  const initTokenRef = useRef(0);

  const initCameraAndModel = useCallback(async () => {
    const token = ++initTokenRef.current;
    stopLoop();
    adapterRef.current.reset();
    adapterRef.current.refreshCalibration();
    handTrackingService.resetVideoClock();
    setFistVerified(false);
    setOpenPalmVerified(false);
    setErrorCode(null);
    setPhase('requesting');

    const { stream, errorCode: camErr } = await cameraService.requestCamera();
    if (!mountedRef.current || token !== initTokenRef.current) {
      if (stream && !mountedRef.current) {
        cameraService.stopCamera();
      }
      return;
    }

    if (!stream || camErr) {
      setErrorCode(camErr ?? 'generic');
      setPhase('error');
      return;
    }

    if (videoRef.current) {
      try {
        await cameraService.attachToVideo(videoRef.current, stream);
      } catch {
        if (!mountedRef.current || token !== initTokenRef.current) return;
        setErrorCode('generic');
        setPhase('error');
        return;
      }
    }

    if (!mountedRef.current || token !== initTokenRef.current) return;
    setPhase('loading_model');
    try {
      await handTrackingService.initialize();
      if (!mountedRef.current || token !== initTokenRef.current) return;
      setPhase('ready');
      runTrackingLoop();
    } catch {
      if (!mountedRef.current || token !== initTokenRef.current) return;
      setErrorCode('generic');
      setPhase('error');
    }
  }, [runTrackingLoop, stopLoop]);

  useEffect(() => {
    mountedRef.current = true;
    void initCameraAndModel();
    const unsubFlag = onFullHandFlagChange(() => {
      adapterRef.current.reset();
      adapterRef.current.refreshCalibration();
      setFistVerified(false);
      setOpenPalmVerified(false);
    });
    const unsubDiag = onGestureDiagnosticsChange((enabled) => {
      diagEnabledRef.current = enabled;
      if (!enabled) {
        setDiagOutput(null);
        setDiagReleaseTrace(null);
      }
    });
    return () => {
      mountedRef.current = false;
      initTokenRef.current += 1;
      unsubFlag();
      unsubDiag();
      stopLoop();
    };
  }, [initCameraAndModel, stopLoop]);

  const closurePercent = hudState.closurePercent;
  const bothVerified = fistVerified && openPalmVerified;

  const cueText = (() => {
    switch (hudState.cue) {
      case 'no_hand':
        return t.handCue.noHand;
      case 'uncertain':
        return t.handCue.uncertain;
      case 'holding':
        return t.handCue.objectHeld;
      case 'ready_to_release':
        return t.handCue.readyToRelease;
      case 'ready_to_grab':
        return t.handCue.readyToGrab;
      default:
        return t.handCue.handDetected;
    }
  })();

  const statusText = (() => {
    if (phase === 'idle') return t.calibration.statusIdle;
    if (phase === 'requesting') return t.calibration.statusRequesting;
    if (phase === 'loading_model') return t.calibration.statusLoadingModel;
    if (phase === 'error') {
      if (errorCode === 'denied') return t.calibration.statusErrorDenied;
      if (errorCode === 'not_found') return t.calibration.statusErrorNoDevice;
      return t.calibration.statusErrorGeneric;
    }
    if (!hudState.handDetected) return t.calibration.statusReadyNoHand;
    return `${t.calibration.statusHandDetected} · ${cueText}`;
  })();

  return (
    <section className="mx-auto max-w-6xl px-6 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#E8C96A] sm:text-3xl">
            {t.calibration.title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#A89B82]">
            {t.calibration.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-[#D4AF37]/25 px-4 py-2 text-sm text-[#A89B82] transition-colors hover:text-[#EDE3CE] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t.intro.backBtn}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Live Webcam + 21-Landmark Canvas */}
        <div className="lg:col-span-7">
          <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#12100D]">
            <div className="relative aspect-[4/3] w-full bg-[#090807]">
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full -scale-x-100 object-cover"
              />
              <canvas
                ref={overlayRef}
                width={640}
                height={480}
                className="pointer-events-none absolute inset-0 h-full w-full"
              />

              {phase !== 'ready' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#090807]/85 p-6 text-center">
                  {phase === 'error' ? (
                    <AlertTriangle
                      className="mb-3 h-10 w-10 text-[#E8C96A]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Loader2
                      className="mb-3 h-9 w-9 animate-spin text-[#D4AF37]"
                      aria-hidden="true"
                    />
                  )}
                  <p className="max-w-md text-sm leading-relaxed text-[#EDE3CE]">
                    {statusText}
                  </p>
                  {phase === 'error' && (
                    <div className="mt-5 flex flex-wrap justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => void initCameraAndModel()}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#1B1712] px-4 py-2.5 text-sm font-semibold text-[#E8C96A] hover:bg-[#262018] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        <span>{t.calibration.requestCameraBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          cameraService.stopCamera();
                          onStartGame('mouse');
                        }}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#090807] hover:bg-[#E8C96A] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MousePointer2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t.calibration.useMouseBtn}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Detection Status Bar (non-hue-only: icon + text + tabular count) */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#D4AF37]/15 bg-[#1B1712] px-5 py-3.5 text-sm">
              <div className="flex items-center gap-2.5">
                {hudState.handDetected ? (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-[#149A9A]"
                    aria-hidden="true"
                  />
                ) : (
                  <Hand
                    className="h-4 w-4 shrink-0 text-[#A89B82]"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={
                    hudState.handDetected ? 'font-semibold text-[#EDE3CE]' : 'text-[#A89B82]'
                  }
                >
                  {statusText}
                </span>
              </div>

              <div className="flex items-center gap-4 text-xs text-[#A89B82] tabular-nums">
                <span>
                  {t.calibration.landmarksCount}:{' '}
                  <strong className="font-mono text-[#E8C96A]">
                    {hudState.handDetected ? '21/21' : '0/21'}
                  </strong>
                </span>
                {hudState.handedness && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.calibration.handednessLabel}:{' '}
                      <strong className="text-[#EDE3CE]">
                        {hudState.handedness}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Five-Finger Fist & Open-Palm Verification */}
        <div className="flex flex-col justify-between gap-6 rounded-2xl border border-[#D4AF37]/20 bg-[#12100D] p-6 lg:col-span-5">
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#E8C96A]">
                {t.calibration.pinchTitle}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#C7B99D]">
                {t.calibration.pinchDesc}
              </p>
            </div>

            <div className="space-y-2 border-t border-[#D4AF37]/15 pt-4">
              <div className="flex items-center justify-between text-xs text-[#A89B82]">
                <span>{t.calibration.pinchMeterLabel}</span>
                <span className="font-mono tabular-nums text-[#E8C96A]">
                  {hudState.handDetected ? `${closurePercent}%` : '0%'}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-[#262018]">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${hudState.handDetected ? closurePercent : 0}%`,
                    backgroundColor:
                      hudState.cue === 'uncertain'
                        ? '#E07A5F'
                        : hudState.gesture === 'pinching'
                          ? '#149A9A'
                          : '#D4AF37',
                  }}
                />
              </div>
            </div>

            {/* 5-Finger Live Tracking Indicators */}
            <div className="space-y-2 border-t border-[#D4AF37]/15 pt-4">
              <div className="flex items-center justify-between text-xs text-[#A89B82]">
                <span>{t.calibration.fiveFingerStatusLabel}</span>
                <span className="font-medium text-[#EDE3CE]">{cueText}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
                {(['thumb', 'index', 'middle', 'ring', 'pinky'] as FingerName[]).map(
                  (finger) => {
                    const rel = hudState.fingerReliability[finger];
                    const flex = hudState.fingerFlexion[finger];
                    const visible = hudState.handDetected && rel >= 0.45;
                    const closed = visible && flex >= 0.5;
                    return (
                      <div
                        key={finger}
                        className={`rounded-lg border px-1.5 py-1.5 ${
                          !visible
                            ? 'border-[#D4AF37]/15 bg-[#1B1712] text-[#A89B82]'
                            : closed
                              ? 'border-[#149A9A]/60 bg-[#149A9A]/15 text-[#4AE3E3]'
                              : 'border-[#D4AF37]/40 bg-[#262018] text-[#F6E2A5]'
                        }`}
                      >
                        <div className="truncate font-medium">
                          {t.calibration.fingerNames[finger]}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] tabular-nums">
                          {visible ? `${Math.round(flex * 100)}%` : '—'}
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            </div>

            {/* Fist (Grab) & Open Palm (Release) Checkboxes */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                  fistVerified
                    ? 'border-[#149A9A]/50 bg-[#149A9A]/10 text-[#EDE3CE]'
                    : 'border-[#D4AF37]/20 bg-[#1B1712] text-[#A89B82]'
                }`}
              >
                {fistVerified ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#149A9A]" aria-hidden="true" />
                ) : (
                  <Hand className="h-4 w-4 shrink-0 text-[#E8C96A]" aria-hidden="true" />
                )}
                <span>{t.calibration.fistVerifiedLabel}</span>
              </div>
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                  openPalmVerified
                    ? 'border-[#149A9A]/50 bg-[#149A9A]/10 text-[#EDE3CE]'
                    : 'border-[#D4AF37]/20 bg-[#1B1712] text-[#A89B82]'
                }`}
              >
                {openPalmVerified ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#149A9A]" aria-hidden="true" />
                ) : (
                  <Hand className="h-4 w-4 shrink-0 text-[#E8C96A]" aria-hidden="true" />
                )}
                <span>{t.calibration.openPalmVerifiedLabel}</span>
              </div>
            </div>

            <div
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${
                bothVerified
                  ? 'border-[#149A9A]/50 bg-[#149A9A]/10 text-[#EDE3CE]'
                  : 'border-[#D4AF37]/20 bg-[#1B1712] text-[#A89B82]'
              }`}
            >
              {bothVerified ? (
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-[#149A9A]"
                  aria-hidden="true"
                />
              ) : (
                <Hand
                  className="h-5 w-5 shrink-0 text-[#E8C96A]"
                  aria-hidden="true"
                />
              )}
              <span>
                {bothVerified
                  ? t.calibration.pinchTestSuccess
                  : t.calibration.pinchTestPrompt}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-[#D4AF37]/15 pt-5">
            <button
              type="button"
              onClick={() => onStartGame('camera')}
              disabled={phase !== 'ready'}
              className="w-full rounded-lg bg-[#D4AF37] px-5 py-3.5 text-sm font-bold text-[#090807] transition-colors hover:bg-[#E8C96A] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              {t.calibration.continueBtn}
            </button>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void initCameraAndModel()}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/30 bg-[#1B1712] px-4 py-2.5 text-xs font-semibold text-[#EDE3CE] transition-colors hover:bg-[#262018] whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.calibration.recalibrateBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  cameraService.stopCamera();
                  onStartGame('mouse');
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#149A9A]/40 bg-[#1B1712] px-4 py-2.5 text-xs font-semibold text-[#EDE3CE] transition-colors hover:border-[#149A9A] whitespace-nowrap cursor-pointer"
              >
                <MousePointer2 className="h-3.5 w-3.5 text-[#149A9A]" aria-hidden="true" />
                <span>{t.calibration.useMouseBtn}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <GestureDiagnosticsOverlay
        screenLabel="Calibration"
        output={diagOutput}
        lastHandlerEvent={diagHandlerEvent}
        releaseTrace={diagReleaseTrace}
      />
    </section>
  );
}
