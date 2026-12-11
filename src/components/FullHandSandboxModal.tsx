import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FlaskConical,
  Hand,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { cameraService } from '../services/cameraService';
import {
  loadFullHandCalibration,
  resetFullHandCalibration,
  saveFullHandCalibration,
  type FullHandCalibrationProfile,
} from '../services/fullHandCalibrationService';
import {
  isFullHandGesturesEnabled,
  isGestureDiagnosticsEnabled,
  onGestureDiagnosticsChange,
  setFullHandGesturesEnabled,
  setGestureDiagnosticsEnabled,
} from '../services/fullHandFeatureFlags';
import {
  type FingerName,
  type FullHandStepResult,
} from '../services/fullHandGestureService';
import { GestureModeAdapter } from '../services/gestureModeAdapter';
import { HAND_CONNECTIONS } from '../services/gestureService';
import {
  handTrackingService,
  type HandDetectionFrame,
} from '../services/handTrackingService';
import type { HandLandmarkPoint, Language } from '../types/game';

interface FullHandSandboxModalProps {
  language: Language;
  onClose: () => void;
}

type SandboxInputSource = 'synthetic' | 'camera';
type SyntheticPresetId =
  | 'open_hand'
  | 'natural_grasp'
  | 'precision_grasp'
  | 'two_closed'
  | 'three_closed'
  | 'four_closed_thumb_out'
  | 'half_open'
  | 'relaxed_hand'
  | 'partial_occlusion'
  | 'no_hand';

const FINGER_NAMES: FingerName[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];

function createSandboxPose(preset: SyntheticPresetId): HandDetectionFrame {
  if (preset === 'no_hand') {
    return { landmarks: [], handedness: null, timestampMs: performance.now() };
  }

  const curlMap: Record<
    Exclude<SyntheticPresetId, 'no_hand'>,
    {
      index: number;
      middle: number;
      ring: number;
      pinky: number;
      pinch?: boolean;
      oppose?: boolean;
      occludeOuter?: boolean;
    }
  > = {
    open_hand: { index: 0.03, middle: 0.03, ring: 0.03, pinky: 0.03 },
    natural_grasp: { index: 0.78, middle: 0.82, ring: 0.84, pinky: 0.8, oppose: true },
    precision_grasp: { index: 0.42, middle: 0.08, ring: 0.08, pinky: 0.08, pinch: true },
    two_closed: { index: 0.85, middle: 0.85, ring: 0.05, pinky: 0.05, oppose: true },
    three_closed: { index: 0.85, middle: 0.85, ring: 0.85, pinky: 0.05, oppose: true },
    four_closed_thumb_out: { index: 0.85, middle: 0.85, ring: 0.85, pinky: 0.85 },
    half_open: { index: 0.38, middle: 0.4, ring: 0.4, pinky: 0.42 },
    relaxed_hand: { index: 0.46, middle: 0.48, ring: 0.5, pinky: 0.52 },
    partial_occlusion: {
      index: 0.78,
      middle: 0.8,
      ring: 0.8,
      pinky: 0.8,
      oppose: true,
      occludeOuter: true,
    },
  };

  const cfg = curlMap[preset];
  const s = 0.17;
  const cx = 0.5;
  const cy = 0.52;
  const local: Array<{ x: number; y: number; z: number }> = new Array(21);
  local[0] = { x: 0, y: 0.55, z: 0 };
  local[5] = { x: -0.32, y: -0.35, z: 0 };
  local[9] = { x: 0, y: -0.45, z: 0 };
  local[13] = { x: 0.28, y: -0.38, z: 0 };
  local[17] = { x: 0.54, y: -0.22, z: 0 };

  const buildFinger = (
    base: number,
    mx: number,
    my: number,
    sx: number,
    ls: number,
    curl: number
  ) => {
    const segs = [0.42 * ls, 0.28 * ls, 0.22 * ls];
    let px = mx;
    let py = my;
    let pz = 0;
    let pitch = curl * 0.75;
    for (let j = 1; j <= 3; j += 1) {
      pitch += curl * (j === 1 ? 0.65 : j === 2 ? 1.45 : 1.35);
      const len = segs[j - 1];
      px += sx * len * (1 - curl * 0.75);
      py += -Math.cos(pitch) * len;
      pz += -Math.sin(pitch) * len;
      local[base + j] = { x: px, y: py, z: pz };
    }
  };

  buildFinger(5, local[5].x, local[5].y, -0.08, 0.96, cfg.index);
  buildFinger(9, local[9].x, local[9].y, 0, 1.05, cfg.middle);
  buildFinger(13, local[13].x, local[13].y, 0.08, 0.96, cfg.ring);
  buildFinger(17, local[17].x, local[17].y, 0.16, 0.8, cfg.pinky);

  if (cfg.pinch) {
    const t = local[8];
    local[1] = { x: -0.28, y: 0.3, z: -0.05 };
    local[2] = { x: -0.42, y: 0.02, z: -0.14 };
    local[3] = { x: t.x * 0.85 - 0.08, y: t.y * 0.75 + 0.14, z: t.z * 0.8 - 0.1 };
    local[4] = { x: t.x - 0.03, y: t.y + 0.03, z: t.z };
  } else if (cfg.oppose) {
    local[1] = { x: -0.28, y: 0.28, z: -0.06 };
    local[2] = { x: -0.35, y: -0.02, z: -0.22 };
    local[3] = { x: -0.18, y: -0.22, z: -0.38 };
    local[4] = { x: -0.01, y: -0.26, z: -0.44 };
  } else {
    local[1] = { x: -0.3, y: 0.3, z: -0.04 };
    local[2] = { x: -0.52, y: 0.04, z: -0.1 };
    local[3] = { x: -0.64, y: -0.16, z: -0.12 };
    local[4] = { x: -0.78, y: -0.32, z: -0.14 };
  }

  const landmarks: HandLandmarkPoint[] = local.map((p, idx) => ({
    x: cx + p.x * s,
    y: cy + p.y * s,
    z: p.z * s,
    visibility: cfg.occludeOuter && idx >= 15 ? 0.1 : 0.98,
    presence: 0.98,
  }));

  return {
    landmarks,
    handedness: 'Right',
    handednessScore: 0.96,
    timestampMs: performance.now(),
  };
}

export function FullHandSandboxModal({
  language,
  onClose,
}: FullHandSandboxModalProps) {
  const isAr = language === 'ar';
  const [source, setSource] = useState<SandboxInputSource>('synthetic');
  const [preset, setPreset] = useState<SyntheticPresetId>('open_hand');
  const [flagEnabled, setFlagEnabled] = useState<boolean>(() =>
    isFullHandGesturesEnabled()
  );
  const [diagEnabled, setDiagEnabled] = useState<boolean>(() =>
    isGestureDiagnosticsEnabled()
  );
  const [calibration, setCalibration] = useState<FullHandCalibrationProfile>(() =>
    loadFullHandCalibration()
  );

  useEffect(() => {
    return onGestureDiagnosticsChange((next) => setDiagEnabled(next));
  }, []);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [stepData, setStepData] = useState<FullHandStepResult | null>(null);
  const [transitionLog, setTransitionLog] = useState<string[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const adapterRef = useRef(new GestureModeAdapter());
  const sourceRef = useRef<SandboxInputSource>('synthetic');
  const presetRef = useRef<SyntheticPresetId>('open_hand');
  const ownsCameraRef = useRef<boolean>(false);

  sourceRef.current = source;
  presetRef.current = preset;

  const drawSkeleton = useCallback((res: FullHandStepResult) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (sourceRef.current === 'synthetic') {
      ctx.fillStyle = '#090807';
      ctx.fillRect(0, 0, w, h);
    }

    const pts = res.observation.mirroredLandmarks;
    if (pts.length < 21) return;

    ctx.strokeStyle = res.isHolding ? '#149A9A' : '#E8C96A';
    ctx.lineWidth = 2.2;
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(pts[a].x * w, pts[a].y * h);
      ctx.lineTo(pts[b].x * w, pts[b].y * h);
      ctx.stroke();
    }

    const tipSet = new Set([4, 8, 12, 16, 20]);
    pts.forEach((pt, idx) => {
      const lowVis = typeof pt.visibility === 'number' && pt.visibility < 0.35;
      ctx.beginPath();
      ctx.arc(pt.x * w, pt.y * h, tipSet.has(idx) ? 5.5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = lowVis ? '#E07A5F' : res.isHolding ? '#4AE3E3' : '#F6E2A5';
      ctx.fill();
    });

    // Cursor marker
    ctx.beginPath();
    ctx.arc(res.cursor.x * w, res.cursor.y * h, 10, 0, Math.PI * 2);
    ctx.strokeStyle = res.isHolding ? '#4AE3E3' : '#D4AF37';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, []);

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    let lastHudUpdate = 0;
    let reportedUnavailable = false;

    const setupCamIfNeeded = async () => {
      if (source !== 'camera') {
        if (ownsCameraRef.current) {
          cameraService.stopCamera();
          ownsCameraRef.current = false;
          if (videoRef.current) {
            videoRef.current.srcObject = null;
          }
          handTrackingService.resetVideoClock();
        }
        setCameraError(null);
        return;
      }
      setCameraError(null);
      const existing = cameraService.getActiveStream();
      const existingLive = Boolean(
        existing && existing.getTracks().some((tr) => tr.readyState === 'live')
      );
      if (existingLive && !ownsCameraRef.current) {
        setCameraError(
          isAr
            ? 'الكاميرا مستخدمة حالياً في الشاشة النشطة. أوقفها أو انتقل لوضع الفأرة قبل تشغيل كاميرا المختبر.'
            : 'Webcam is currently active in the main screen. Switch to Mouse or exit the active camera screen before enabling sandbox webcam.'
        );
        return;
      }
      const { stream, errorCode } = await cameraService.requestCamera();
      if (cancelled) {
        if (stream) {
          cameraService.stopCamera();
        }
        ownsCameraRef.current = false;
        return;
      }
      if (!stream || errorCode) {
        ownsCameraRef.current = false;
        setCameraError(`Camera error: ${errorCode ?? 'unavailable'}`);
        return;
      }
      ownsCameraRef.current = true;
      if (videoRef.current) {
        try {
          handTrackingService.resetVideoClock();
          await cameraService.attachToVideo(videoRef.current, stream);
          await handTrackingService.initialize();
        } catch {
          if (!cancelled) {
            setCameraError('Failed to initialize MediaPipe HandLandmarker.');
          }
        }
      }
    };

    void setupCamIfNeeded();

    const tick = (now: number) => {
      if (cancelled) return;
      let frame: HandDetectionFrame | null = null;
      if (sourceRef.current === 'camera') {
        const video = videoRef.current;
        if (video && video.readyState >= 2 && ownsCameraRef.current) {
          frame = handTrackingService.detectFrame(video);
          if (!frame && !reportedUnavailable) {
            const metrics = handTrackingService.getMetrics();
            if (metrics.recoveryState === 'unavailable') {
              reportedUnavailable = true;
              setCameraError(
                metrics.lastInferenceError ||
                  'MediaPipe HandLandmarker became unavailable.'
              );
            }
          }
        }
      } else {
        frame = createSandboxPose(presetRef.current);
      }

      if (frame) {
        const out = adapterRef.current.processFrame(frame, {
          forceMode: 'full_hand',
          canGrabAtCursor: true,
        });
        if (out.fullHand) {
          drawSkeleton(out.fullHand);
          if (out.fullHand.state !== out.fullHand.previousState) {
            const label = `${out.fullHand.previousState} -> ${out.fullHand.state} (${out.action})`;
            setTransitionLog((prev) => [label, ...prev].slice(0, 8));
          }
          if (now - lastHudUpdate >= 50) {
            lastHudUpdate = now;
            setStepData(out.fullHand);
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (ownsCameraRef.current) {
        cameraService.stopCamera();
        ownsCameraRef.current = false;
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
        handTrackingService.resetVideoClock();
      }
    };
  }, [drawSkeleton, isAr, source]);

  const handleToggleFlag = () => {
    const next = setFullHandGesturesEnabled(!flagEnabled);
    setFlagEnabled(next);
  };

  const handleCaptureOpen = () => {
    if (!stepData || stepData.observation.gestureClass === 'NO_HAND') return;
    const flex = stepData.observation.fingerFlexion;
    const avgOpen = (flex.index + flex.middle + flex.ring + flex.pinky) / 4;
    const updated = saveFullHandCalibration({
      neutralOpenFlexion: avgOpen,
      typicalPalmScale: stepData.observation.palmScale,
      neutralPalmRollDeg: stepData.observation.palmOrientation.rollDeg,
    });
    adapterRef.current.refreshCalibration(updated);
    setCalibration(updated);
  };

  const handleCaptureGrasp = () => {
    if (!stepData || stepData.observation.gestureClass === 'NO_HAND') return;
    const flex = stepData.observation.fingerFlexion;
    const avgGrasp = (flex.index + flex.middle + flex.ring + flex.pinky) / 4;
    const updated = saveFullHandCalibration({
      naturalGraspFlexion: avgGrasp,
      typicalPalmScale: stepData.observation.palmScale,
    });
    adapterRef.current.refreshCalibration(updated);
    setCalibration(updated);
  };

  const handleResetCalib = () => {
    const cleared = resetFullHandCalibration();
    adapterRef.current.refreshCalibration(cleared);
    setCalibration(cleared);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-Hand Recognition Developer Sandbox"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-[#D4AF37]/35 bg-[#12100D] p-6 text-[#EDE3CE] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4AF37]/20 pb-4">
          <div className="flex items-center gap-2.5">
            <FlaskConical className="h-5 w-5 text-[#149A9A]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#E8C96A]">
                {isAr
                  ? 'مختبر مطور الذكاء الحركي الخمسي لليد'
                  : 'Five-Finger Full-Hand Gesture Sandbox'}
              </h2>
              <p className="text-xs text-[#A89B82]">
                {isAr
                  ? 'أداة فحص تفاعلية — نظام القبضة الخمسية وفتح الكف مفعّل افتراضياً.'
                  : 'Diagnostic testbed — full five-finger fist-grab and open-palm-release is active by default.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={diagEnabled}
              onClick={() => setDiagEnabled(setGestureDiagnosticsEnabled(!diagEnabled))}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                diagEnabled
                  ? 'border-[#E8C96A]/60 bg-[#E8C96A]/20 text-[#F6E2A5]'
                  : 'border-[#D4AF37]/25 bg-[#1B1712] text-[#A89B82]'
              }`}
            >
              HUD DIAGNOSTICS: {diagEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={flagEnabled}
              onClick={handleToggleFlag}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                flagEnabled
                  ? 'border-[#149A9A]/60 bg-[#149A9A]/20 text-[#4AE3E3]'
                  : 'border-[#D4AF37]/25 bg-[#1B1712] text-[#A89B82]'
              }`}
            >
              FULL_HAND_GESTURES_ENABLED: {flagEnabled ? 'TRUE' : 'FALSE'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Developer Sandbox"
              className="rounded-lg p-2 text-[#A89B82] hover:bg-[#1B1712] hover:text-[#EDE3CE] cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Feed & Source Switcher */}
          <div className="space-y-4 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-[#D4AF37]/20 bg-[#1B1712] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setSource('synthetic')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium cursor-pointer ${
                    source === 'synthetic'
                      ? 'bg-[#D4AF37] text-[#090807]'
                      : 'text-[#A89B82]'
                  }`}
                >
                  <Hand className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Synthetic Landmarks</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSource('camera')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium cursor-pointer ${
                    source === 'camera'
                      ? 'bg-[#149A9A] text-[#090807]'
                      : 'text-[#A89B82]'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Live Webcam</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  adapterRef.current.reset();
                  setTransitionLog([]);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/25 px-2.5 py-1.5 text-xs text-[#EDE3CE] hover:bg-[#1B1712] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Engine</span>
              </button>
            </div>

            {source === 'synthetic' && (
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['open_hand', 'Open Palm (Release)'],
                    ['natural_grasp', 'Full Fist (Grab)'],
                    ['precision_grasp', 'Thumb+Index Pinch (No Grab)'],
                    ['two_closed', '2 Fingers Closed (No Grab)'],
                    ['three_closed', '3 Fingers Closed (No Grab)'],
                    ['four_closed_thumb_out', '4 Closed + Thumb Out (No Grab)'],
                    ['half_open', 'Half Open (No Release)'],
                    ['relaxed_hand', 'Relaxed'],
                    ['partial_occlusion', 'Partial Occlusion (Freeze)'],
                    ['no_hand', 'No Hand'],
                  ] as Array<[SyntheticPresetId, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPreset(id)}
                    className={`rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
                      preset === id
                        ? 'border-[#149A9A] bg-[#149A9A]/20 text-[#4AE3E3]'
                        : 'border-[#D4AF37]/20 bg-[#1B1712] text-[#A89B82]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#D4AF37]/25 bg-[#090807]">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`h-full w-full -scale-x-100 object-cover ${
                  source === 'camera' ? 'block' : 'hidden'
                }`}
              />
              <canvas
                ref={canvasRef}
                width={480}
                height={360}
                className="pointer-events-none absolute inset-0 h-full w-full"
              />
              {cameraError && (
                <div className="absolute inset-x-3 bottom-3 rounded-lg border border-[#E07A5F]/40 bg-[#231511]/95 px-3 py-2 text-xs text-[#F4B8A8]">
                  {cameraError}
                </div>
              )}
            </div>

            {/* Optional Lightweight Non-Biometric Calibration */}
            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#1B1712] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#E8C96A]">
                  Optional Pose Calibration (No Frames Stored)
                </span>
                <button
                  type="button"
                  onClick={handleResetCalib}
                  className="inline-flex items-center gap-1 text-xs text-[#A89B82] hover:text-[#EDE3CE] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCaptureOpen}
                  className="rounded-md border border-[#D4AF37]/30 bg-[#12100D] px-2.5 py-1 text-xs text-[#EDE3CE] hover:bg-[#262018] cursor-pointer"
                >
                  Capture Open Pose
                </button>
                <button
                  type="button"
                  onClick={handleCaptureGrasp}
                  className="rounded-md border border-[#149A9A]/40 bg-[#12100D] px-2.5 py-1 text-xs text-[#4AE3E3] hover:bg-[#149A9A]/15 cursor-pointer"
                >
                  Capture Grasp Pose
                </button>
              </div>
              <p className="mt-2 font-mono text-[11px] text-[#A89B82]">
                OpenFlex: {calibration.neutralOpenFlexion?.toFixed(2) ?? '—'} · GraspFlex:{' '}
                {calibration.naturalGraspFlexion?.toFixed(2) ?? '—'} · RollOffset:{' '}
                {calibration.neutralPalmRollDeg.toFixed(1)}°
              </p>
            </div>
          </div>

          {/* Right: Live Classifier + State Machine Telemetry */}
          <div className="space-y-4 lg:col-span-6">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#D4AF37]/20 bg-[#1B1712] p-4">
              <div>
                <div className="text-xs text-[#A89B82]">Gesture Classification</div>
                <div className="mt-1 font-mono text-base font-bold text-[#4AE3E3]">
                  {stepData?.observation.gestureClass ?? 'NO_HAND'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#A89B82]">Machine State</div>
                <div className="mt-1 font-mono text-base font-bold text-[#E8C96A]">
                  {stepData?.state ?? 'NO_HAND'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#A89B82]">Confidence / Quality</div>
                <div className="mt-1 font-mono text-sm tabular-nums text-[#EDE3CE]">
                  {stepData
                    ? `${Math.round(stepData.observation.confidence * 100)}% / ${Math.round(
                        stepData.observation.trackingQuality * 100
                      )}%`
                    : '0% / 0%'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#A89B82]">Palm Roll / Facing</div>
                <div className="mt-1 font-mono text-sm tabular-nums text-[#EDE3CE]">
                  {stepData
                    ? `${stepData.observation.palmOrientation.rollDeg.toFixed(1)}° / ${Math.round(
                        stepData.observation.palmOrientation.facingScore * 100
                      )}%`
                    : '0.0° / 0%'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#A89B82]">Thumb Opposition</div>
                <div className="mt-1 font-mono text-sm tabular-nums text-[#EDE3CE]">
                  {stepData
                    ? `${Math.round(stepData.observation.thumbOpposition * 100)}%`
                    : '0%'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#A89B82]">Action / World 3D</div>
                <div className="mt-1 flex items-center gap-1.5 font-mono text-sm text-[#EDE3CE]">
                  <span>{stepData?.action ?? 'none'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{stepData?.observation.usedWorldLandmarks ? '3D' : '2D'}</span>
                </div>
              </div>
            </div>

            {/* Finger Flexion Bars */}
            <div className="space-y-2 rounded-xl border border-[#D4AF37]/20 bg-[#1B1712] p-4">
              <div className="text-xs font-semibold text-[#E8C96A]">
                Finger Flexion & Reliability
              </div>
              {FINGER_NAMES.map((fn) => {
                const flex = stepData?.observation.fingerFlexion[fn] ?? 0;
                const rel = stepData?.observation.fingerReliability[fn] ?? 0;
                return (
                  <div key={fn} className="space-y-1 text-xs">
                    <div className="flex justify-between font-mono text-[#C7B99D]">
                      <span className="capitalize">{fn}</span>
                      <span>
                        flex {Math.round(flex * 100)}% · rel {Math.round(rel * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#090807]">
                      <div
                        className="h-full transition-all duration-75"
                        style={{
                          width: `${Math.round(flex * 100)}%`,
                          backgroundColor: rel < 0.45 ? '#E07A5F' : '#149A9A',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Transition Log */}
            <div className="rounded-xl border border-[#D4AF37]/20 bg-[#1B1712] p-4">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#E8C96A]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#149A9A]" aria-hidden="true" />
                <span>State-Machine Transitions</span>
              </div>
              <div className="max-h-28 space-y-1 overflow-y-auto font-mono text-[11px] text-[#C7B99D]">
                {transitionLog.length === 0 ? (
                  <span className="text-[#A89B82]">No transitions yet — switch poses.</span>
                ) : (
                  transitionLog.map((item, idx) => <div key={idx}>{item}</div>)
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
