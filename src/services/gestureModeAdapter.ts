import type {
  GestureState,
  Point2D,
  TrackingSnapshot,
} from '../types/game';
import {
  loadFullHandCalibration,
  type FullHandCalibrationProfile,
} from './fullHandCalibrationService';
import { isFullHandGesturesEnabled } from './fullHandFeatureFlags';
import {
  FullHandInteractionEngine,
  type FullHandInteractionAction,
  type FullHandStepResult,
} from './fullHandGestureService';
import { GestureRecognizer } from './gestureService';
import type {
  HandDetectionFrame,
  HandTrackingRuntimeMetrics,
} from './handTrackingService';

export type ActiveGesturePipelineMode = 'legacy_pinch' | 'full_hand';

export interface GestureAdapterProcessOptions {
  /** Optional explicit override used by developer sandbox; defaults to feature flag */
  forceMode?: ActiveGesturePipelineMode;
  /** Optional target hit hint to suppress empty-air full-hand grasps when no object is hovered */
  canGrabAtCursor?: boolean | ((cursorNorm: Point2D) => boolean);
  /** Optional deterministic timestamp for unit tests */
  nowMs?: number;
}

export type GestureActionSource = 'FullHandInteractionEngine' | 'GestureRecognizer';

export type ActiveClassifierSource = 'FullHandClassifier' | 'GestureRecognizer';

export interface GestureAdapterOutput {
  mode: ActiveGesturePipelineMode;
  actionSource: GestureActionSource;
  activeClassifier: ActiveClassifierSource;
  snapshot: TrackingSnapshot;
  action: FullHandInteractionAction;
  /** Full diagnostic details when mode === 'full_hand', null in legacy pinch mode */
  fullHand: FullHandStepResult | null;
  /** Live MediaPipe camera/inference telemetry when coming from HandTrackingService */
  cameraMetrics: HandTrackingRuntimeMetrics | null;
}

export type HandStatusCue =
  | 'no_hand'
  | 'uncertain'
  | 'holding'
  | 'ready_to_release'
  | 'ready_to_grab'
  | 'hand_detected';

export function deriveHandCueStatus(
  output: GestureAdapterOutput,
  options?: {
    isHoldingObject?: boolean;
    canGrabHover?: boolean;
    inReleaseTarget?: boolean;
  }
): HandStatusCue {
  if (!output.snapshot.handDetected) {
    return 'no_hand';
  }
  if (output.mode === 'full_hand' && output.fullHand) {
    const st = output.fullHand.state;
    const gClass = output.fullHand.observation.gestureClass;
    if (st === 'UNCERTAIN' || st === 'RECOVERING' || gClass === 'UNCERTAIN') {
      return 'uncertain';
    }
    if (options?.isHoldingObject || output.fullHand.isHolding) {
      if (
        st === 'RELEASE_CANDIDATE' ||
        gClass === 'OPEN_HAND' ||
        options?.inReleaseTarget
      ) {
        return 'ready_to_release';
      }
      return 'holding';
    }
    if (
      (gClass === 'OPEN_HAND' || gClass === 'RELAXED_HAND' || st === 'READY') &&
      options?.canGrabHover !== false
    ) {
      return 'ready_to_grab';
    }
    return 'hand_detected';
  }

  if (options?.isHoldingObject || output.snapshot.gesture === 'pinching') {
    return options?.inReleaseTarget ? 'ready_to_release' : 'holding';
  }
  return options?.canGrabHover !== false ? 'ready_to_grab' : 'hand_detected';
}

/**
 * Compatibility Adapter between FullHandInteractionEngine (default five-finger mode)
 * and legacy GestureRecognizer (thumb-index pinch, fallback only if explicitly disabled).
 */
export class GestureModeAdapter {
  private legacyRecognizer = new GestureRecognizer();
  private fullHandEngine = new FullHandInteractionEngine();
  private prevLegacyGesture: GestureState = 'idle';
  private lastMode: ActiveGesturePipelineMode = isFullHandGesturesEnabled()
    ? 'full_hand'
    : 'legacy_pinch';

  public getMode(): ActiveGesturePipelineMode {
    return isFullHandGesturesEnabled() ? 'full_hand' : 'legacy_pinch';
  }

  public reset(): void {
    this.legacyRecognizer.reset();
    this.fullHandEngine.reset();
    this.prevLegacyGesture = 'idle';
  }

  public refreshCalibration(profile?: FullHandCalibrationProfile): void {
    this.fullHandEngine.setCalibration(profile ?? loadFullHandCalibration());
  }

  public processFrame(
    frame: HandDetectionFrame,
    options?: GestureAdapterProcessOptions
  ): GestureAdapterOutput {
    const mode: ActiveGesturePipelineMode =
      options?.forceMode ??
      (isFullHandGesturesEnabled() ? 'full_hand' : 'legacy_pinch');

    if (mode !== this.lastMode) {
      this.legacyRecognizer.reset();
      this.fullHandEngine.reset();
      this.prevLegacyGesture = 'idle';
      this.lastMode = mode;
    }

    if (mode === 'legacy_pinch') {
      const snap = this.legacyRecognizer.process(
        frame.landmarks,
        frame.handedness
      );
      let action: FullHandInteractionAction = 'none';
      if (snap.handDetected) {
        if (this.prevLegacyGesture === 'idle' && snap.gesture === 'pinching') {
          action = 'grab';
        } else if (snap.gesture === 'pinching') {
          action = 'hold';
        } else if (this.prevLegacyGesture === 'pinching' && snap.gesture === 'idle') {
          action = 'release';
        }
        this.prevLegacyGesture = snap.gesture;
      } else if (this.prevLegacyGesture === 'pinching' && snap.gesture === 'idle') {
        action = 'release';
        this.prevLegacyGesture = 'idle';
      }

      return {
        mode: 'legacy_pinch',
        actionSource: 'GestureRecognizer',
        activeClassifier: 'GestureRecognizer',
        snapshot: snap,
        action,
        fullHand: null,
        cameraMetrics: frame.metrics ?? null,
      };
    }

    // Full-Hand Intelligence Mode
    const step = this.fullHandEngine.step({
      landmarks: frame.landmarks,
      worldLandmarks: frame.worldLandmarks,
      handedness: frame.handedness,
      handednessScore: frame.handednessScore,
      nowMs: frame.timestampMs ?? options?.nowMs,
      canGrabAtCursor: options?.canGrabAtCursor,
    });

    const snapshot: TrackingSnapshot = {
      handDetected:
        step.observation.gestureClass !== 'NO_HAND' &&
        step.observation.mirroredLandmarks.length >= 21,
      handedness: step.observation.handedness,
      landmarks: step.observation.mirroredLandmarks,
      cursor: step.cursor,
      pinchRatio: step.observation.pinchRatio,
      gesture: step.isHolding ? 'pinching' : 'idle',
      wristAngleDeg: step.wristAngleDeg,
      stabilityScore: step.stabilityScore,
      movementRange: step.movementRange,
    };

    return {
      mode: 'full_hand',
      actionSource: 'FullHandInteractionEngine',
      activeClassifier: 'FullHandClassifier',
      snapshot,
      action: step.action,
      fullHand: step,
      cameraMetrics: frame.metrics ?? null,
    };
  }
}
