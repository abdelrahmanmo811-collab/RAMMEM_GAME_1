import { useEffect, useState } from 'react';
import { Activity, X } from 'lucide-react';
import {
  isGestureDiagnosticsEnabled,
  onGestureDiagnosticsChange,
  setGestureDiagnosticsEnabled,
} from '../services/fullHandFeatureFlags';
import type { FingerName } from '../services/fullHandGestureService';
import type { GestureAdapterOutput } from '../services/gestureModeAdapter';

export interface ReleasePipelineTrace {
  releaseEmitted: boolean;
  releaseHandlerTriggered: boolean;
  objectDetached: boolean;
  lastEvent: string | null;
}

export interface GestureDiagnosticsOverlayProps {
  screenLabel: string;
  output: GestureAdapterOutput | null;
  lastHandlerEvent?: string | null;
  releaseTrace?: ReleasePipelineTrace | null;
}

const FINGERS: FingerName[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];

export function GestureDiagnosticsOverlay({
  screenLabel,
  output,
  lastHandlerEvent,
  releaseTrace,
}: GestureDiagnosticsOverlayProps) {
  const [enabled, setEnabled] = useState<boolean>(() =>
    isGestureDiagnosticsEnabled()
  );

  useEffect(() => {
    return onGestureDiagnosticsChange((next) => {
      setEnabled(next);
    });
  }, []);

  if (!enabled) {
    return null;
  }

  const mode = output?.mode ?? 'full_hand';
  const actionSource =
    output?.actionSource ??
    (mode === 'full_hand' ? 'FullHandInteractionEngine' : 'GestureRecognizer');
  const activeClassifier =
    output?.activeClassifier ??
    (mode === 'full_hand' ? 'FullHandClassifier' : 'GestureRecognizer');
  const fh = output?.fullHand ?? null;
  const cm = output?.cameraMetrics ?? null;
  const tel = fh?.telemetry ?? null;
  const ohd = fh?.observation.openHandDiagnostics ?? null;

  const classifiedGesture = fh
    ? fh.observation.gestureClass
    : output?.snapshot.handDetected
      ? output.snapshot.gesture === 'pinching'
        ? 'LEGACY_PINCHING'
        : 'LEGACY_IDLE'
      : 'NO_HAND';
  const interactionState = fh
    ? fh.state
    : output?.snapshot.gesture === 'pinching'
      ? 'PINCHING'
      : output?.snapshot.handDetected
        ? 'IDLE'
        : 'NO_HAND';
  const emittedAction = output?.action ?? 'none';

  return (
    <aside
      aria-label="Developer Gesture Runtime Diagnostics"
      dir="ltr"
      className="fixed bottom-3 start-3 z-40 w-[410px] max-w-[calc(100vw-1.5rem)] rounded-xl border border-[#149A9A]/60 bg-[#090807]/95 p-3 font-mono text-[11px] text-[#EDE3CE] shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#D4AF37]/20 pb-1.5">
        <div className="flex items-center gap-1.5 font-semibold text-[#4AE3E3]">
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          <span>GESTURE DIAGNOSTICS · {screenLabel}</span>
        </div>
        <button
          type="button"
          onClick={() => setGestureDiagnosticsEnabled(false)}
          aria-label="Hide Gesture Diagnostics"
          className="rounded p-0.5 text-[#A89B82] hover:bg-[#1B1712] hover:text-[#EDE3CE] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Mode, Classifier & State Machine */}
      <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1">
        <div>
          <span className="text-[#A89B82]">mode: </span>
          <strong
            className={mode === 'full_hand' ? 'text-[#4AE3E3]' : 'text-[#E07A5F]'}
          >
            {mode}
          </strong>
        </div>
        <div>
          <span className="text-[#A89B82]">classifier: </span>
          <strong className="text-[#E8C96A]">{activeClassifier}</strong>
        </div>
        <div>
          <span className="text-[#A89B82]">path: </span>
          <span className="text-[#C7B99D]">{actionSource}</span>
        </div>
        <div>
          <span className="text-[#A89B82]">gesture: </span>
          <strong className="text-[#EDE3CE]">{classifiedGesture}</strong>
        </div>
        <div>
          <span className="text-[#A89B82]">state: </span>
          <strong className="text-[#E8C96A]">{interactionState}</strong>
          {tel && (
            <span className="text-[#A89B82]">
              {' '}
              ({Math.round(tel.stateDurationMs)}ms)
            </span>
          )}
        </div>
        <div>
          <span className="text-[#A89B82]">action: </span>
          <strong
            className={
              emittedAction === 'grab' || emittedAction === 'release'
                ? 'text-[#4AE3E3]'
                : emittedAction === 'cancel' || emittedAction === 'freeze'
                  ? 'text-[#E07A5F]'
                  : 'text-[#EDE3CE]'
            }
          >
            {emittedAction}
          </strong>
        </div>
        <div className="col-span-2 truncate">
          <span className="text-[#A89B82]">handler: </span>
          <span className="text-[#C7B99D]">{lastHandlerEvent || '—'}</span>
        </div>
      </div>

      {/* Pipeline Latency & FPS Telemetry */}
      <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 border-t border-[#D4AF37]/15 pt-1.5 text-[10px]">
        <div>
          <span className="text-[#A89B82]">cam/trk fps: </span>
          <span className="text-[#4AE3E3]">
            {cm
              ? `${cm.cameraFps.toFixed(1)} / ${cm.trackingFps.toFixed(1)}`
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[#A89B82]">mp infer: </span>
          <span className="text-[#E8C96A]">
            {cm
              ? `${cm.inferenceTimeMs.toFixed(1)}ms (avg ${cm.inferenceAvgMs.toFixed(1)})`
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[#A89B82]">cls / step: </span>
          <span className="text-[#EDE3CE]">
            {tel
              ? `${tel.classifyTimeMs.toFixed(2)} / ${tel.stepTimeMs.toFixed(2)}ms`
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[#A89B82]">dup / drop: </span>
          <span className="text-[#C7B99D]">
            {cm
              ? `${cm.skippedDuplicateFrames} / ${cm.droppedOrStaleFrames}`
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[#A89B82]">grab / rel lat: </span>
          <span className="text-[#4AE3E3]">
            {tel
              ? `${tel.lastGrabLatencyMs !== null ? `${Math.round(tel.lastGrabLatencyMs)}ms` : '—'} / ${tel.lastReleaseLatencyMs !== null ? `${Math.round(tel.lastReleaseLatencyMs)}ms` : '—'}`
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[#A89B82]">qual / loss·rec: </span>
          <span className="text-[#E8C96A]">
            {fh && tel
              ? `${Math.round(fh.observation.trackingQuality * 100)}% · ${tel.trackingLossCount}/${tel.recoveryCount}`
              : '—'}
          </span>
        </div>
        <div className="col-span-2 flex justify-between">
          <span>
            <span className="text-[#A89B82]">stab / jitter: </span>
            <span className="text-[#EDE3CE]">
              {fh && tel
                ? `${Math.round(fh.stabilityScore * 100)}% (σ ${(tel.cursorJitterNorm * 1000).toFixed(2)}‰ · α ${tel.cursorAlphaApplied.toFixed(2)})`
                : '—'}
            </span>
          </span>
        </div>
      </div>

      {/* 5-Finger Flexion, Extension & Reliability */}
      <div className="mt-2 border-t border-[#D4AF37]/15 pt-1.5">
        <div className="mb-1 flex justify-between text-[10px] text-[#A89B82]">
          <span>5-FINGER FLEX / EXT / REL</span>
          {fh && (
            <span>
              pinch {fh.observation.pinchRatio.toFixed(2)} · opp{' '}
              {Math.round(fh.observation.thumbOpposition * 100)}%
            </span>
          )}
        </div>
        {fh ? (
          <div className="grid grid-cols-5 gap-1 text-center text-[10px]">
            {FINGERS.map((finger) => {
              const flex = Math.round(fh.observation.fingerFlexion[finger] * 100);
              const ext = Math.round(fh.observation.fingerExtension[finger] * 100);
              const rel = Math.round(fh.observation.fingerReliability[finger] * 100);
              return (
                <div
                  key={finger}
                  className="rounded border border-[#D4AF37]/20 bg-[#12100D] px-1 py-1"
                >
                  <div className="uppercase text-[#A89B82]">{finger.slice(0, 3)}</div>
                  <div className="text-[#4AE3E3]">f:{flex}%</div>
                  <div className="text-[#EDE3CE]">e:{ext}%</div>
                  <div className={rel < 45 ? 'text-[#E07A5F]' : 'text-[#E8C96A]'}>
                    r:{rel}%
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-[10px] text-[#E07A5F]">
            Legacy pinch ratio:{' '}
            {output ? output.snapshot.pinchRatio.toFixed(2) : '—'} (per-finger
            flexion/extension inactive in legacy_pinch)
          </div>
        )}
      </div>

      {/* Open-Palm Classification Diagnostics */}
      {ohd && (
        <div className="mt-2 border-t border-[#D4AF37]/15 pt-1.5 text-[10px]">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[#A89B82]">OPEN_HAND METRICS</span>
            <span
              className={
                ohd.passed
                  ? 'rounded bg-[#149A9A]/25 px-1.5 py-0.5 font-semibold text-[#4AE3E3]'
                  : 'rounded bg-[#E07A5F]/20 px-1.5 py-0.5 font-semibold text-[#F4B8A8]'
              }
            >
              {ohd.passed ? 'OPEN_HAND PASS' : `REJECT (${ohd.failedConditions.length})`}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[#C7B99D]">
            <div>
              avg/minExt:{' '}
              <span className="text-[#EDE3CE]">
                {Math.round(ohd.avgNonThumbExtension * 100)}%/
                {Math.round(ohd.minNonThumbExtension * 100)}%
              </span>
            </div>
            <div>
              thmExt/Abd:{' '}
              <span className="text-[#EDE3CE]">
                {Math.round(ohd.thumbExtension * 100)}% / {ohd.thumbAbductionDist.toFixed(2)}
              </span>
            </div>
            <div>
              t→idx/t→pnk:{' '}
              <span className="text-[#EDE3CE]">
                {ohd.thumbToIndexTipDist.toFixed(2)} / {ohd.thumbToPinkyDist.toFixed(2)}
              </span>
            </div>
            <div>
              span/gap/fac:{' '}
              <span className="text-[#EDE3CE]">
                {ohd.indexToPinkySpan.toFixed(2)}/{ohd.avgAdjTipGap.toFixed(2)}/
                {ohd.facingScore.toFixed(2)}
              </span>
            </div>
          </div>
          {!ohd.passed && ohd.failedConditions.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {ohd.failedConditions.map((cond) => (
                <span
                  key={cond}
                  className="rounded border border-[#E07A5F]/40 bg-[#2A1812]/80 px-1 py-0.5 text-[9px] text-[#F4B8A8]"
                >
                  {cond}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Release Event Pipeline Trace */}
      {(tel || releaseTrace) && (
        <div className="mt-2 border-t border-[#D4AF37]/15 pt-1.5 text-[10px]">
          <div className="mb-1 flex items-center justify-between text-[#A89B82]">
            <span>RELEASE PIPELINE TRACE</span>
            {tel && (
              <span className="text-[#4AE3E3]">relCount: {tel.releaseEventEmittedCount}</span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[#C7B99D]">
            {tel && (
              <>
                <div>
                  relCand/miss:{' '}
                  <span className="text-[#EDE3CE]">
                    {tel.releaseCandidateActive ? 'YES' : 'NO'} /{' '}
                    {tel.releaseCandidateMissCount}
                  </span>
                </div>
                <div>
                  relFrm/tOpen:{' '}
                  <span className="text-[#EDE3CE]">
                    {tel.releaseConfirmFrameCount} /{' '}
                    {tel.timeSinceOpenPalmMs !== null
                      ? `${Math.round(tel.timeSinceOpenPalmMs)}ms`
                      : '—'}
                  </span>
                </div>
              </>
            )}
            {releaseTrace && (
              <>
                <div>
                  emit/hdlr:{' '}
                  <span
                    className={
                      releaseTrace.releaseEmitted && releaseTrace.releaseHandlerTriggered
                        ? 'text-[#4AE3E3]'
                        : 'text-[#EDE3CE]'
                    }
                  >
                    {releaseTrace.releaseEmitted ? 'Y' : 'N'} /{' '}
                    {releaseTrace.releaseHandlerTriggered ? 'Y' : 'N'}
                  </span>
                </div>
                <div>
                  detached:{' '}
                  <span
                    className={
                      releaseTrace.objectDetached ? 'text-[#4AE3E3]' : 'text-[#E8C96A]'
                    }
                  >
                    {releaseTrace.objectDetached ? 'YES' : 'HELD'}
                  </span>
                </div>
                <div className="col-span-2 truncate">
                  lastRelEvt:{' '}
                  <span className="text-[#E8C96A]">
                    {releaseTrace.lastEvent || '—'}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
