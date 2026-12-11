import type {
  HandLandmarkPoint,
  Point2D,
} from '../types/game';
import {
  loadFullHandCalibration,
  type FullHandCalibrationProfile,
} from './fullHandCalibrationService';

export type FullHandGestureClass =
  | 'OPEN_HAND'
  | 'NATURAL_GRASP'
  | 'PRECISION_GRASP'
  | 'RELAXED_HAND'
  | 'UNCERTAIN'
  | 'NO_HAND';

export type FullHandMachineState =
  | 'NO_HAND'
  | 'TRACKING'
  | 'READY'
  | 'GRAB_CANDIDATE'
  | 'GRABBED'
  | 'MOVING'
  | 'ROTATING'
  | 'RELEASE_CANDIDATE'
  | 'UNCERTAIN'
  | 'RECOVERING'
  | 'COOLDOWN';

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

export type FingerMetricMap = Record<FingerName, number>;

export interface PalmOrientationInfo {
  /** Reliable in-plane roll angle in degrees (-60..60, mirrored camera space) */
  rollDeg: number;
  /** Coarse pitch indicator (-90..90) for tracking reliability awareness */
  pitchDeg: number;
  /** Coarse yaw indicator (-90..90) for edge-on posture awareness */
  yawDeg: number;
  /** Normal Z facing score [-1..1]; near 0 means edge-on/sideways palm */
  facingScore: number;
}

export interface OpenHandDiagnostics {
  minNonThumbExtension: number;
  avgNonThumbExtension: number;
  thumbExtension: number;
  thumbAbductionDist: number;
  thumbToIndexTipDist: number;
  thumbToPinkyDist: number;
  thumbOpposition: number;
  indexToPinkySpan: number;
  avgAdjTipGap: number;
  facingScore: number;
  minFingerReliability: number;
  passed: boolean;
  failedConditions: string[];
}

export interface FullHandObservation {
  gestureClass: FullHandGestureClass;
  confidence: number;
  trackingQuality: number;
  fingerFlexion: FingerMetricMap;
  fingerExtension: FingerMetricMap;
  fingerReliability: FingerMetricMap;
  thumbOpposition: number;
  pinchRatio: number;
  palmCenter: Point2D;
  palmScale: number;
  palmOrientation: PalmOrientationInfo;
  velocityNorm: number;
  usedWorldLandmarks: boolean;
  occludedFingers: FingerName[];
  mirroredLandmarks: HandLandmarkPoint[];
  handedness: 'Left' | 'Right' | null;
  openHandDiagnostics: OpenHandDiagnostics;
}

export type FullHandInteractionAction =
  | 'none'
  | 'grab'
  | 'hold'
  | 'release'
  | 'cancel'
  | 'freeze';

export interface FullHandEngineConfig {
  minValidConfidence: number;
  minReliableFingers: number;
  minVisibilityThreshold: number;
  precisionPinchEnterRatio: number;
  precisionPinchExitRatio: number;
  naturalGraspMinFlexion: number;
  naturalGraspMaxFlexion: number;
  naturalGraspMinThumbOpposition: number;
  unopposedFistFlexionCutoff: number;
  openHandMinExtension: number;
  grabConfirmMs: number;
  releaseConfirmMs: number;
  minGrabConfirmFrames?: number;
  minReleaseConfirmFrames?: number;
  uncertainFreezeGraceMs: number;
  trackingLossCancelMs: number;
  recoverConfirmMs: number;
  cooldownMs: number;
  cursorSmoothingAlpha: number;
  minCursorSmoothingAlpha?: number;
  maxCursorSmoothingAlpha?: number;
  rotationSmoothingAlpha: number;
  minRotationSmoothingAlpha?: number;
  maxRotationSmoothingAlpha?: number;
  moveDeadZoneNorm: number;
  rotateDeadZoneDeg: number;
  maxJumpDistScale: number;
}

export const DEFAULT_FULL_HAND_CONFIG: FullHandEngineConfig = {
  minValidConfidence: 0.5,
  minReliableFingers: 5,
  minVisibilityThreshold: 0.32,
  precisionPinchEnterRatio: 0.42,
  precisionPinchExitRatio: 0.56,
  naturalGraspMinFlexion: 0.56,
  naturalGraspMaxFlexion: 1.0,
  naturalGraspMinThumbOpposition: 0.44,
  unopposedFistFlexionCutoff: 1.0,
  openHandMinExtension: 0.88,
  grabConfirmMs: 32,
  releaseConfirmMs: 32,
  minGrabConfirmFrames: 2,
  minReleaseConfirmFrames: 2,
  uncertainFreezeGraceMs: 320,
  trackingLossCancelMs: 950,
  recoverConfirmMs: 36,
  cooldownMs: 100,
  cursorSmoothingAlpha: 0.34,
  minCursorSmoothingAlpha: 0.16,
  maxCursorSmoothingAlpha: 0.78,
  rotationSmoothingAlpha: 0.24,
  minRotationSmoothingAlpha: 0.15,
  maxRotationSmoothingAlpha: 0.55,
  moveDeadZoneNorm: 0.0025,
  rotateDeadZoneDeg: 2.5,
  maxJumpDistScale: 1.65,
};

export interface FullHandStepInput {
  landmarks: HandLandmarkPoint[];
  worldLandmarks?: HandLandmarkPoint[];
  handedness: 'Left' | 'Right' | null;
  handednessScore?: number | null;
  nowMs?: number;
  /** Optional hint from interaction target lookup; when false, empty-air grabs are suppressed */
  canGrabAtCursor?: boolean | ((cursorNorm: Point2D) => boolean);
}

export interface FullHandTelemetry {
  classifyTimeMs: number;
  stepTimeMs: number;
  stateDurationMs: number;
  lastGrabLatencyMs: number | null;
  lastReleaseLatencyMs: number | null;
  trackingLossCount: number;
  recoveryCount: number;
  uncertainFrameCount: number;
  cursorJitterNorm: number;
  cursorAlphaApplied: number;
  releaseCandidateActive: boolean;
  releaseCandidateMissCount: number;
  releaseConfirmFrameCount: number;
  timeSinceOpenPalmMs: number | null;
  releaseEventEmittedCount: number;
}

export interface FullHandStepResult {
  state: FullHandMachineState;
  previousState: FullHandMachineState;
  action: FullHandInteractionAction;
  observation: FullHandObservation;
  cursor: Point2D;
  wristAngleDeg: number;
  rotationDeltaDeg: number;
  isHolding: boolean;
  stabilityScore: number;
  movementRange: number;
  telemetry: FullHandTelemetry;
}

const FINGER_INDICES: Record<Exclude<FingerName, 'thumb'>, [number, number, number, number]> = {
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
};

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function dist3(a: HandLandmarkPoint, b: HandLandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
}

function dist2(a: HandLandmarkPoint, b: HandLandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function jointAngleDeg(
  a: HandLandmarkPoint,
  b: HandLandmarkPoint,
  c: HandLandmarkPoint
): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const baz = (a.z ?? 0) - (b.z ?? 0);
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = (c.z ?? 0) - (b.z ?? 0);

  const magBa = Math.hypot(bax, bay, baz);
  const magBc = Math.hypot(bcx, bcy, bcz);
  if (magBa < 1e-6 || magBc < 1e-6) return 180;

  const cos = clamp((bax * bcx + bay * bcy + baz * bcz) / (magBa * magBc), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

function isFinitePoint(pt: HandLandmarkPoint | undefined): pt is HandLandmarkPoint {
  return Boolean(
    pt &&
      Number.isFinite(pt.x) &&
      Number.isFinite(pt.y) &&
      Number.isFinite(pt.z ?? 0)
  );
}

function landmarkReliability(
  pt: HandLandmarkPoint | undefined,
  minVis: number,
  checkImageBounds: boolean,
  checkVisibility = true,
  checkPresence = true
): number {
  if (!isFinitePoint(pt)) return 0;
  let score = 1.0;

  if (checkVisibility && typeof pt.visibility === 'number' && Number.isFinite(pt.visibility)) {
    if (pt.visibility < minVis) return 0;
    score *= clamp((pt.visibility - minVis * 0.5) / (1 - minVis * 0.5), 0.15, 1);
  }
  if (checkPresence && typeof pt.presence === 'number' && Number.isFinite(pt.presence)) {
    if (pt.presence < minVis) return 0;
    score *= clamp(pt.presence, 0.2, 1);
  }
  if (checkImageBounds) {
    if (pt.x < -0.18 || pt.x > 1.18 || pt.y < -0.18 || pt.y > 1.18) {
      return 0;
    }
    if (pt.x < 0 || pt.x > 1 || pt.y < 0 || pt.y > 1) {
      score *= 0.65;
    }
  }
  return clamp(score, 0, 1);
}

function hasValidWorldSet(world?: HandLandmarkPoint[]): world is HandLandmarkPoint[] {
  if (!world || world.length < 21) return false;
  for (let i = 0; i < 21; i += 1) {
    if (!isFinitePoint(world[i])) return false;
  }
  const palm = dist3(world[0], world[9]);
  return palm > 0.02 && palm < 0.45;
}

function normalizeAngleDelta(targetDeg: number, currentDeg: number): number {
  return ((((targetDeg - currentDeg) % 360) + 540) % 360) - 180;
}

export class FullHandClassifier {
  private prevPalmCenter: Point2D | null = null;
  private prevTimestampMs = 0;
  private calibration: FullHandCalibrationProfile;

  constructor(
    private config: FullHandEngineConfig = DEFAULT_FULL_HAND_CONFIG,
    calibration?: FullHandCalibrationProfile
  ) {
    this.calibration = calibration ?? loadFullHandCalibration();
  }

  public setCalibration(profile: FullHandCalibrationProfile): void {
    this.calibration = { ...profile };
  }

  public reset(): void {
    this.prevPalmCenter = null;
    this.prevTimestampMs = 0;
  }

  public classifyFrame(
    landmarks: HandLandmarkPoint[],
    handedness: 'Left' | 'Right' | null,
    options?: {
      worldLandmarks?: HandLandmarkPoint[];
      handednessScore?: number | null;
      nowMs?: number;
      calibration?: FullHandCalibrationProfile;
    }
  ): FullHandObservation {
    if (options?.calibration) {
      this.calibration = options.calibration;
    }
    const nowMs = options?.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());

    const emptyMetrics: FingerMetricMap = {
      thumb: 0,
      index: 0,
      middle: 0,
      ring: 0,
      pinky: 0,
    };

    const emptyOpenDiag = (reason: string): OpenHandDiagnostics => ({
      minNonThumbExtension: 0,
      avgNonThumbExtension: 0,
      thumbExtension: 0,
      thumbAbductionDist: 0,
      thumbToIndexTipDist: 1,
      thumbToPinkyDist: 0,
      thumbOpposition: 0,
      indexToPinkySpan: 0,
      avgAdjTipGap: 0,
      facingScore: 0,
      minFingerReliability: 0,
      passed: false,
      failedConditions: [reason],
    });

    if (!landmarks || landmarks.length < 21) {
      this.prevPalmCenter = null;
      this.prevTimestampMs = nowMs;
      return {
        gestureClass: 'NO_HAND',
        confidence: 0,
        trackingQuality: 0,
        fingerFlexion: { ...emptyMetrics },
        fingerExtension: { ...emptyMetrics },
        fingerReliability: { ...emptyMetrics },
        thumbOpposition: 0,
        pinchRatio: 1,
        palmCenter: { x: 0.5, y: 0.5 },
        palmScale: 0,
        palmOrientation: { rollDeg: 0, pitchDeg: 0, yawDeg: 0, facingScore: 1 },
        velocityNorm: 0,
        usedWorldLandmarks: false,
        occludedFingers: ['thumb', 'index', 'middle', 'ring', 'pinky'],
        mirroredLandmarks: [],
        handedness: null,
        openHandDiagnostics: emptyOpenDiag('no_hand_landmarks'),
      };
    }

    const frameHasVisibility = landmarks.some(
      (pt) => typeof pt.visibility === 'number' && Number.isFinite(pt.visibility) && pt.visibility > 0
    );
    const frameHasPresence = landmarks.some(
      (pt) => typeof pt.presence === 'number' && Number.isFinite(pt.presence) && pt.presence > 0
    );

    const useWorld = hasValidWorldSet(options?.worldLandmarks);
    const geom = useWorld ? options!.worldLandmarks! : landmarks;

    // 1. Palm scale & image-space mirrored palm center (invariant to pixel resolution)
    const imgPalmNodes = [0, 5, 9, 13, 17].map((idx) => landmarks[idx]);
    let imgPalmValid = 0;
    let sumImgX = 0;
    let sumImgY = 0;
    let palmAnchorRel = 0;

    for (const pt of imgPalmNodes) {
      const r = landmarkReliability(
        pt,
        this.config.minVisibilityThreshold,
        true,
        frameHasVisibility,
        frameHasPresence
      );
      if (r > 0) {
        imgPalmValid += 1;
        sumImgX += pt.x;
        sumImgY += pt.y;
        palmAnchorRel += r;
      }
    }

    const imgPalmScale =
      isFinitePoint(landmarks[0]) && isFinitePoint(landmarks[9])
        ? Math.max(
            dist2(landmarks[0], landmarks[9]),
            isFinitePoint(landmarks[5]) && isFinitePoint(landmarks[17])
              ? dist2(landmarks[5], landmarks[17]) * 0.95
              : 0
          )
        : 0;

    const geomPalmScale =
      isFinitePoint(geom[0]) && isFinitePoint(geom[9])
        ? Math.max(
            dist3(geom[0], geom[9]),
            isFinitePoint(geom[5]) && isFinitePoint(geom[17])
              ? dist3(geom[5], geom[17]) * 0.95
              : 0
          )
        : 0;

    const mirroredPalmCenter: Point2D =
      imgPalmValid > 0
        ? {
            x: clamp(1 - sumImgX / imgPalmValid, 0, 1),
            y: clamp(sumImgY / imgPalmValid, 0, 1),
          }
        : { x: 0.5, y: 0.5 };

    // Sudden impossible jump protection
    let dtSec = 1 / 30;
    let velocityNorm = 0;
    let discontinuityPenalty = 0;
    if (this.prevPalmCenter && imgPalmScale >= 0.03) {
      dtSec = Math.max(0.008, (nowMs - this.prevTimestampMs) / 1000);
      const jump = Math.hypot(
        mirroredPalmCenter.x - this.prevPalmCenter.x,
        mirroredPalmCenter.y - this.prevPalmCenter.y
      );
      const jumpInScales = jump / imgPalmScale;
      velocityNorm = jumpInScales / dtSec;
      if (jumpInScales > this.config.maxJumpDistScale && dtSec < 0.12) {
        discontinuityPenalty = clamp((jumpInScales - this.config.maxJumpDistScale) * 0.55, 0, 0.55);
      }
    }
    this.prevPalmCenter = mirroredPalmCenter;
    this.prevTimestampMs = nowMs;

    const mirroredLandmarks: HandLandmarkPoint[] = landmarks.map((pt) => ({
      x: isFinitePoint(pt) ? 1 - pt.x : 0.5,
      y: isFinitePoint(pt) ? pt.y : 0.5,
      z: isFinitePoint(pt) ? pt.z : 0,
      visibility: pt.visibility,
      presence: pt.presence,
    }));

    // Degenerate or invisible palm core -> UNCERTAIN
    if (imgPalmValid < 3 || imgPalmScale < 0.028 || geomPalmScale < 0.015) {
      return {
        gestureClass: 'UNCERTAIN',
        confidence: 0.15,
        trackingQuality: 0.15,
        fingerFlexion: { ...emptyMetrics },
        fingerExtension: { ...emptyMetrics },
        fingerReliability: { ...emptyMetrics },
        thumbOpposition: 0,
        pinchRatio: 1,
        palmCenter: mirroredPalmCenter,
        palmScale: imgPalmScale,
        palmOrientation: { rollDeg: 0, pitchDeg: 0, yawDeg: 0, facingScore: 0 },
        velocityNorm,
        usedWorldLandmarks: useWorld,
        occludedFingers: ['thumb', 'index', 'middle', 'ring', 'pinky'],
        mirroredLandmarks,
        handedness,
        openHandDiagnostics: emptyOpenDiag('palm_core_unreliable'),
      };
    }

    const palmQuality = palmAnchorRel / 5;

    // 2. Palm orientation (mirrored wrist->middle-MCP roll is symmetric for Left & Right; 3D normal warns if edge-on)
    const dxAxis = (1 - landmarks[9].x) - (1 - landmarks[0].x);
    const dyAxis = landmarks[9].y - landmarks[0].y;
    const rawRollDeg = clamp((Math.atan2(dxAxis, -dyAxis) * 180) / Math.PI, -60, 60);

    // 3D normal vector of palm triangle (0 -> 5) x (0 -> 17)
    const v1x = geom[5].x - geom[0].x;
    const v1y = geom[5].y - geom[0].y;
    const v1z = (geom[5].z ?? 0) - (geom[0].z ?? 0);
    const v2x = geom[17].x - geom[0].x;
    const v2y = geom[17].y - geom[0].y;
    const v2z = (geom[17].z ?? 0) - (geom[0].z ?? 0);
    const nx = v1y * v2z - v1z * v2y;
    const ny = v1z * v2x - v1x * v2z;
    const nz = v1x * v2y - v1y * v2x;
    const nMag = Math.max(1e-6, Math.hypot(nx, ny, nz));
    const facingScore = clamp(Math.abs(nz) / nMag, 0, 1);
    const yawDeg = clamp((Math.asin(clamp(nx / nMag, -1, 1)) * 180) / Math.PI, -90, 90);
    const pitchDeg = clamp((Math.asin(clamp(ny / nMag, -1, 1)) * 180) / Math.PI, -90, 90);

    // 3. Per-finger flexion, extension, and occlusion reliability
    const fingerFlexion: FingerMetricMap = { ...emptyMetrics };
    const fingerExtension: FingerMetricMap = { ...emptyMetrics };
    const fingerReliability: FingerMetricMap = { ...emptyMetrics };
    const occludedFingers: FingerName[] = [];

    for (const fname of ['index', 'middle', 'ring', 'pinky'] as const) {
      const [mcpIdx, pipIdx, dipIdx, tipIdx] = FINGER_INDICES[fname];
      const rMcp = landmarkReliability(
        landmarks[mcpIdx],
        this.config.minVisibilityThreshold,
        true,
        frameHasVisibility,
        frameHasPresence
      );
      const rPip = landmarkReliability(
        landmarks[pipIdx],
        this.config.minVisibilityThreshold,
        true,
        frameHasVisibility,
        frameHasPresence
      );
      const rDip = landmarkReliability(
        landmarks[dipIdx],
        this.config.minVisibilityThreshold,
        true,
        frameHasVisibility,
        frameHasPresence
      );
      const rTip = landmarkReliability(
        landmarks[tipIdx],
        this.config.minVisibilityThreshold,
        true,
        frameHasVisibility,
        frameHasPresence
      );

      let rel = (rMcp + rPip * 1.2 + rDip * 1.2 + rTip * 1.4) / 4.8;
      if (rTip === 0 || (rPip === 0 && rDip === 0)) {
        rel *= 0.35;
      }
      // Anatomical sanity: total segment length shouldn't collapse near 0
      const segLen =
        dist3(geom[mcpIdx], geom[pipIdx]) +
        dist3(geom[pipIdx], geom[dipIdx]) +
        dist3(geom[dipIdx], geom[tipIdx]);
      if (segLen < geomPalmScale * 0.22 || segLen > geomPalmScale * 2.4) {
        rel *= 0.2;
      }

      rel = clamp(rel, 0, 1);
      fingerReliability[fname] = rel;
      if (rel < 0.45) {
        occludedFingers.push(fname);
      }

      const ang1 = jointAngleDeg(geom[mcpIdx], geom[pipIdx], geom[dipIdx]);
      const ang2 = jointAngleDeg(geom[pipIdx], geom[dipIdx], geom[tipIdx]);
      const flexPip = clamp((168 - ang1) / 88, 0, 1);
      const flexDip = clamp((170 - ang2) / 85, 0, 1);

      const tipToWristNorm = dist3(geom[tipIdx], geom[0]) / geomPalmScale;
      const tipToMcpNorm = dist3(geom[tipIdx], geom[mcpIdx]) / geomPalmScale;
      // Open hand tipToWrist ~ 1.75-2.0, curled ~ 0.85-1.2
      const distFlex = clamp((1.72 - tipToWristNorm) / 0.8, 0, 1);
      // Tip tucked closely toward palm base also boosts flexion
      const mcpFlex = clamp((0.88 - tipToMcpNorm) / 0.56, 0, 1);

      const flexion = clamp(
        0.42 * flexPip + 0.25 * flexDip + 0.23 * distFlex + 0.1 * mcpFlex,
        0,
        1
      );
      fingerFlexion[fname] = flexion;
      fingerExtension[fname] = clamp(1 - flexion, 0, 1);
    }

    // 4. Separate thumb anatomical model (CMC-MCP-IP-TIP + opposition toward finger cage)
    const rThumb = [1, 2, 3, 4].map((idx) =>
      landmarkReliability(
        landmarks[idx],
        this.config.minVisibilityThreshold,
        true,
        frameHasVisibility,
        frameHasPresence
      )
    );
    let thumbRel = clamp(
      (rThumb[0] + rThumb[1] * 1.1 + rThumb[2] * 1.2 + rThumb[3] * 1.5) / 4.8,
      0,
      1
    );
    if (rThumb[3] === 0) {
      thumbRel = clamp(thumbRel * 0.35, 0, 1);
    }
    fingerReliability.thumb = thumbRel;
    if (thumbRel < 0.45) {
      occludedFingers.push('thumb');
    }

    const thumbMcpAng = jointAngleDeg(geom[1], geom[2], geom[3]);
    const thumbIpAng = jointAngleDeg(geom[2], geom[3], geom[4]);
    const thumbCurl = clamp(
      0.5 * clamp((168 - thumbIpAng) / 68, 0, 1) +
        0.5 * clamp((166 - thumbMcpAng) / 55, 0, 1),
      0,
      1
    );
    const thumbTipToPinkyMcp = dist3(geom[4], geom[17]) / geomPalmScale;
    const thumbAcrossPalm = clamp((1.22 - thumbTipToPinkyMcp) / 0.68, 0, 1);
    fingerFlexion.thumb = clamp(0.6 * thumbCurl + 0.4 * thumbAcrossPalm, 0, 1);
    fingerExtension.thumb = clamp(1 - fingerFlexion.thumb, 0, 1);

    // Thumb opposition & cage engagement across index/middle fingers
    const pinchRatio = dist3(geom[4], geom[8]) / geomPalmScale;
    const thumbToMiddleTip = dist3(geom[4], geom[12]) / geomPalmScale;
    const thumbToIndexPip = dist3(geom[4], geom[6]) / geomPalmScale;
    const thumbToIndexDip = dist3(geom[4], geom[7]) / geomPalmScale;
    const thumbToMiddlePip = dist3(geom[4], geom[10]) / geomPalmScale;
    const thumbToIndexMcp = dist3(geom[4], geom[5]) / geomPalmScale;

    const minCageDist = Math.min(
      pinchRatio,
      thumbToMiddleTip * 1.05,
      thumbToIndexDip * 1.05,
      thumbToIndexPip * 1.08,
      thumbToMiddlePip * 1.08
    );
    const proximityToFingers = clamp((0.88 - minCageDist) / 0.56, 0, 1);
    const thumbOpposition = clamp(
      proximityToFingers * 0.65 + thumbAcrossPalm * 0.35,
      0,
      1
    );

    // 5. Overall Tracking Quality & Confidence (all 5 fingers evaluated)
    const reliableNonThumb = (['index', 'middle', 'ring', 'pinky'] as const).filter(
      (f) => fingerReliability[f] >= 0.45
    );
    const reliableFingerCount =
      reliableNonThumb.length + (fingerReliability.thumb >= 0.45 ? 1 : 0);
    const reliableAvg =
      (['thumb', 'index', 'middle', 'ring', 'pinky'] as const).reduce(
        (s, f) => s + fingerReliability[f],
        0
      ) / 5;
    const handednessWeight =
      typeof options?.handednessScore === 'number' && Number.isFinite(options.handednessScore)
        ? clamp(options.handednessScore, 0.3, 1)
        : 0.92;
    const edgeOnPenalty = facingScore < 0.2 ? (0.2 - facingScore) * 1.8 : 0;

    const trackingQuality = clamp(
      (palmQuality * 0.4 + reliableAvg * 0.45 + handednessWeight * 0.15) -
        discontinuityPenalty -
        edgeOnPenalty,
      0,
      1
    );

    // Optional light calibration normalization shift (strictly bounded for safety)
    const openCalibShift =
      this.calibration.neutralOpenFlexion !== null
        ? clamp(this.calibration.neutralOpenFlexion - 0.12, -0.06, 0.06)
        : 0;
    const graspCalibShift =
      this.calibration.naturalGraspFlexion !== null
        ? clamp(this.calibration.naturalGraspFlexion - 0.64, -0.06, 0.06)
        : 0;

    // 6. Classify Five-Finger Hand Pose (Full Fist vs Full Open Palm)
    let gestureClass: FullHandGestureClass = 'RELAXED_HAND';
    let classConfidence = trackingQuality;
    let openHandDiagnostics: OpenHandDiagnostics;

    const minFingerReliability = Math.min(
      fingerReliability.thumb,
      fingerReliability.index,
      fingerReliability.middle,
      fingerReliability.ring,
      fingerReliability.pinky
    );

    const nonThumbFlexions = [
      fingerFlexion.index,
      fingerFlexion.middle,
      fingerFlexion.ring,
      fingerFlexion.pinky,
    ];
    const minNonThumbFlexion = Math.min(...nonThumbFlexions);
    const avgNonThumbFlexion =
      nonThumbFlexions.reduce((s, v) => s + v, 0) / 4;
    const minNonThumbExtension = Math.min(
      fingerExtension.index,
      fingerExtension.middle,
      fingerExtension.ring,
      fingerExtension.pinky
    );
    const minPrimaryFingerExtension = Math.min(
      fingerExtension.index,
      fingerExtension.middle,
      fingerExtension.ring
    );
    const avgNonThumbExtension = 1 - avgNonThumbFlexion;

    // Finger separation / spread checks for 5-finger open palm verification
    const d8_12 = dist3(geom[8], geom[12]) / geomPalmScale;
    const d12_16 = dist3(geom[12], geom[16]) / geomPalmScale;
    const d16_20 = dist3(geom[16], geom[20]) / geomPalmScale;
    const indexToPinkySpan = dist3(geom[8], geom[20]) / geomPalmScale;
    const avgAdjTipGap = (d8_12 + d12_16 + d16_20) / 3;

    const openThreshold = clamp(
      this.config.openHandMinExtension - openCalibShift,
      0.85,
      0.92
    );

    const openFailures: string[] = [];
    if (trackingQuality < this.config.minValidConfidence) {
      openFailures.push(`quality:${trackingQuality.toFixed(2)}<${this.config.minValidConfidence.toFixed(2)}`);
    }
    if (reliableFingerCount < this.config.minReliableFingers || reliableNonThumb.length < 4 || fingerReliability.thumb < 0.45) {
      openFailures.push(`reliableFingers:${reliableFingerCount}/5`);
    }
    if (facingScore < 0.16) {
      openFailures.push(`facing:${facingScore.toFixed(2)}<0.16`);
    }
    if (minPrimaryFingerExtension < 0.83) {
      openFailures.push(`minIdxMidRng:${minPrimaryFingerExtension.toFixed(2)}<0.83`);
    }
    if (fingerExtension.pinky < 0.72) {
      openFailures.push(`pinkyExt:${fingerExtension.pinky.toFixed(2)}<0.72`);
    }
    if (avgNonThumbExtension < openThreshold) {
      openFailures.push(`avgExt:${avgNonThumbExtension.toFixed(2)}<${openThreshold.toFixed(2)}`);
    }
    if (fingerExtension.thumb < 0.74) {
      openFailures.push(`thumbExt:${fingerExtension.thumb.toFixed(2)}<0.74`);
    }
    if (thumbCurl > 0.35) {
      openFailures.push(`thumbCurl:${thumbCurl.toFixed(2)}>0.35`);
    }
    if (thumbAcrossPalm >= 0.50) {
      openFailures.push(`thumbAcross:${thumbAcrossPalm.toFixed(2)}>=0.50`);
    }
    if (thumbTipToPinkyMcp < 0.88) {
      openFailures.push(`thumbPinky:${thumbTipToPinkyMcp.toFixed(2)}<0.88`);
    }
    if (pinchRatio < 0.54) {
      openFailures.push(`pinch:${pinchRatio.toFixed(2)}<0.54`);
    }
    if (thumbToIndexMcp < 0.24) {
      openFailures.push(`thumbIdxMcp:${thumbToIndexMcp.toFixed(2)}<0.24`);
    }
    if (indexToPinkySpan < 0.38) {
      openFailures.push(`span:${indexToPinkySpan.toFixed(2)}<0.38`);
    }
    if (avgAdjTipGap < 0.12) {
      openFailures.push(`tipGap:${avgAdjTipGap.toFixed(2)}<0.12`);
    }

    const openActive = openFailures.length === 0;
    openHandDiagnostics = {
      minNonThumbExtension,
      avgNonThumbExtension,
      thumbExtension: fingerExtension.thumb,
      thumbAbductionDist: thumbToIndexMcp,
      thumbToIndexTipDist: pinchRatio,
      thumbToPinkyDist: thumbTipToPinkyMcp,
      thumbOpposition,
      indexToPinkySpan,
      avgAdjTipGap,
      facingScore,
      minFingerReliability,
      passed: openActive,
      failedConditions: openFailures,
    };

    if (
      trackingQuality < this.config.minValidConfidence ||
      reliableFingerCount < this.config.minReliableFingers ||
      reliableNonThumb.length < 4 ||
      fingerReliability.thumb < 0.45 ||
      facingScore < 0.16
    ) {
      gestureClass = 'UNCERTAIN';
      classConfidence = trackingQuality;
    } else {
      const outerExtension =
        (fingerExtension.middle + fingerExtension.ring + fingerExtension.pinky) / 3;

      // Thumb-index pinch with middle/ring/pinky extended: tracked only as non-grab diagnostic pose
      const thumbIndexPinchOnly =
        pinchRatio <= this.config.precisionPinchEnterRatio &&
        fingerExtension.middle >= 0.7 &&
        fingerExtension.ring >= 0.7 &&
        fingerExtension.pinky >= 0.7 &&
        outerExtension >= 0.7;

      // Full 5-finger fist: all 4 non-thumb fingers clearly curled + thumb actually flexed & opposed into fist
      const graspMin = clamp(this.config.naturalGraspMinFlexion + graspCalibShift, 0.5, 0.72);
      const thumbWideOpen =
        fingerExtension.thumb >= 0.6 &&
        thumbToIndexMcp >= 0.4 &&
        thumbTipToPinkyMcp >= 1.0;
      const thumbClosedForFist =
        !thumbWideOpen &&
        fingerFlexion.thumb >= 0.36 &&
        fingerExtension.thumb <= 0.64 &&
        (thumbOpposition >= Math.max(0.44, this.config.naturalGraspMinThumbOpposition) ||
          thumbAcrossPalm >= 0.42);
      const pinchWithOpenOuterFingers =
        pinchRatio <= 0.44 &&
        Math.min(fingerFlexion.middle, fingerFlexion.ring, fingerFlexion.pinky) < 0.5;

      const naturalGraspActive =
        minNonThumbFlexion >= 0.5 &&
        avgNonThumbFlexion >= graspMin &&
        avgNonThumbFlexion <= this.config.naturalGraspMaxFlexion &&
        thumbClosedForFist &&
        !pinchWithOpenOuterFingers;

      if (naturalGraspActive) {
        gestureClass = 'NATURAL_GRASP';
        const centerFit = clamp((avgNonThumbFlexion - graspMin) / 0.35, 0.3, 1);
        classConfidence = clamp(
          trackingQuality * (0.55 + 0.25 * centerFit + 0.2 * Math.max(fingerFlexion.thumb, thumbOpposition)),
          0,
          1
        );
      } else if (openActive) {
        gestureClass = 'OPEN_HAND';
        classConfidence = clamp(
          trackingQuality * (0.6 + 0.4 * clamp((avgNonThumbExtension - 0.65) / 0.35, 0, 1)),
          0,
          1
        );
      } else if (thumbIndexPinchOnly) {
        gestureClass = 'PRECISION_GRASP';
        classConfidence = clamp(trackingQuality * 0.8, 0, 1);
      } else {
        gestureClass = 'RELAXED_HAND';
        classConfidence = clamp(trackingQuality * 0.85, 0, 1);
      }
    }

    const calibratedRollDeg = clamp(
      rawRollDeg - this.calibration.neutralPalmRollDeg,
      -55,
      55
    );

    return {
      gestureClass,
      confidence: classConfidence,
      trackingQuality,
      fingerFlexion,
      fingerExtension,
      fingerReliability,
      thumbOpposition,
      pinchRatio,
      palmCenter: mirroredPalmCenter,
      palmScale: imgPalmScale,
      palmOrientation: {
        rollDeg: calibratedRollDeg,
        pitchDeg,
        yawDeg,
        facingScore,
      },
      velocityNorm,
      usedWorldLandmarks: useWorld,
      occludedFingers,
      mirroredLandmarks,
      handedness,
      openHandDiagnostics,
    };
  }
}

/**
 * Full-Hand Temporal Interaction State Machine.
 * Translates natural hand observations into stable, jump-free Grab/Move/Rotate/Release/Cancel events.
 */
export class FullHandInteractionEngine {
  private classifier: FullHandClassifier;
  private config: FullHandEngineConfig;
  private state: FullHandMachineState = 'NO_HAND';
  private smoothedCursor: Point2D | null = null;
  private smoothedWristAngleDeg = 0;
  private prevStepWristAngleDeg = 0;
  private recentDeltas: number[] = [];
  private minVisited: Point2D = { x: 1, y: 1 };
  private maxVisited: Point2D = { x: 0, y: 0 };

  private grabCandidateSinceMs: number | null = null;
  private grabCandidateFrames = 0;
  private grabCandidateMissCount = 0;
  private releaseCandidateSinceMs: number | null = null;
  private releaseCandidateFrames = 0;
  private releaseCandidateMissCount = 0;
  private uncertainSinceMs: number | null = null;
  private recoverSinceMs: number | null = null;
  private cooldownUntilMs = 0;
  private activeGrabMode: 'PRECISION_GRASP' | 'NATURAL_GRASP' | null = null;

  private prevCursorTimestampMs = 0;
  private stateEnteredAtMs = 0;
  private lastGrabLatencyMs: number | null = null;
  private lastReleaseLatencyMs: number | null = null;
  private trackingLossCount = 0;
  private recoveryCount = 0;
  private uncertainFrameCount = 0;
  private lastCursorAlphaApplied = DEFAULT_FULL_HAND_CONFIG.cursorSmoothingAlpha;
  private openPalmDetectedSinceMs: number | null = null;
  private releaseEventEmittedCount = 0;

  constructor(
    config: Partial<FullHandEngineConfig> = DEFAULT_FULL_HAND_CONFIG,
    calibration?: FullHandCalibrationProfile
  ) {
    this.config = { ...DEFAULT_FULL_HAND_CONFIG, ...config };
    this.classifier = new FullHandClassifier(this.config, calibration);
  }

  public setCalibration(profile: FullHandCalibrationProfile): void {
    this.classifier.setCalibration(profile);
  }

  public getState(): FullHandMachineState {
    return this.state;
  }

  public reset(): void {
    this.classifier.reset();
    this.state = 'NO_HAND';
    this.smoothedCursor = null;
    this.smoothedWristAngleDeg = 0;
    this.prevStepWristAngleDeg = 0;
    this.recentDeltas = [];
    this.minVisited = { x: 1, y: 1 };
    this.maxVisited = { x: 0, y: 0 };
    this.grabCandidateSinceMs = null;
    this.grabCandidateFrames = 0;
    this.grabCandidateMissCount = 0;
    this.releaseCandidateSinceMs = null;
    this.releaseCandidateFrames = 0;
    this.releaseCandidateMissCount = 0;
    this.uncertainSinceMs = null;
    this.recoverSinceMs = null;
    this.cooldownUntilMs = 0;
    this.activeGrabMode = null;
    this.prevCursorTimestampMs = 0;
    this.stateEnteredAtMs = 0;
    this.lastGrabLatencyMs = null;
    this.lastReleaseLatencyMs = null;
    this.trackingLossCount = 0;
    this.recoveryCount = 0;
    this.uncertainFrameCount = 0;
    this.lastCursorAlphaApplied = this.config.cursorSmoothingAlpha;
    this.openPalmDetectedSinceMs = null;
    this.releaseEventEmittedCount = 0;
  }

  private isHeldState(s: FullHandMachineState): boolean {
    return (
      s === 'GRABBED' ||
      s === 'MOVING' ||
      s === 'ROTATING' ||
      s === 'RELEASE_CANDIDATE' ||
      s === 'RECOVERING'
    );
  }

  private finalizeResult(
    previousState: FullHandMachineState,
    action: FullHandInteractionAction,
    obs: FullHandObservation,
    rotationDeltaDeg: number,
    isHolding: boolean,
    nowMs: number,
    classifyTimeMs: number,
    stepStartPerfMs: number
  ): FullHandStepResult {
    if (this.state !== previousState || this.stateEnteredAtMs === 0) {
      this.stateEnteredAtMs = nowMs;
    }
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const stepTimeMs = Math.max(0, perfNow - stepStartPerfMs);
    const stateDurationMs = Math.max(0, nowMs - this.stateEnteredAtMs);
    const jitterNorm = this.computeJitterNorm();
    const stabilityScore = clamp(1 - jitterNorm * 28, 0.2, 1);

    return {
      state: this.state,
      previousState,
      action,
      observation: obs,
      cursor: this.smoothedCursor ?? { x: 0.5, y: 0.5 },
      wristAngleDeg: this.smoothedWristAngleDeg,
      rotationDeltaDeg,
      isHolding,
      stabilityScore,
      movementRange: this.computeMovementRange(),
      telemetry: {
        classifyTimeMs,
        stepTimeMs,
        stateDurationMs,
        lastGrabLatencyMs: this.lastGrabLatencyMs,
        lastReleaseLatencyMs: this.lastReleaseLatencyMs,
        trackingLossCount: this.trackingLossCount,
        recoveryCount: this.recoveryCount,
        uncertainFrameCount: this.uncertainFrameCount,
        cursorJitterNorm: jitterNorm,
        cursorAlphaApplied: this.lastCursorAlphaApplied,
        releaseCandidateActive: this.releaseCandidateSinceMs !== null,
        releaseCandidateMissCount: this.releaseCandidateMissCount,
        releaseConfirmFrameCount: this.releaseCandidateFrames,
        timeSinceOpenPalmMs:
          this.openPalmDetectedSinceMs !== null
            ? Math.max(0, nowMs - this.openPalmDetectedSinceMs)
            : null,
        releaseEventEmittedCount: this.releaseEventEmittedCount,
      },
    };
  }

  public step(input: FullHandStepInput): FullHandStepResult {
    const stepStartPerfMs =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    const nowMs = input.nowMs ?? stepStartPerfMs;
    const previousState = this.state;

    const classifyStartPerfMs = stepStartPerfMs;
    const obs = this.classifier.classifyFrame(input.landmarks, input.handedness, {
      worldLandmarks: input.worldLandmarks,
      handednessScore: input.handednessScore,
      nowMs,
    });
    const classifyEndPerfMs =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    const classifyTimeMs = Math.max(0, classifyEndPerfMs - classifyStartPerfMs);

    // Only full five-finger closed fist triggers GRAB; only full five-finger open palm triggers RELEASE.
    const isGraspPose = obs.gestureClass === 'NATURAL_GRASP';
    const isReleasePose = obs.gestureClass === 'OPEN_HAND';

    let action: FullHandInteractionAction = 'none';
    let rotationDeltaDeg = 0;

    // 1. Handle tracking loss or uncertain observation first
    if (obs.gestureClass === 'NO_HAND' || obs.gestureClass === 'UNCERTAIN') {
      if (obs.gestureClass === 'UNCERTAIN') {
        this.uncertainFrameCount += 1;
      }
      if (previousState !== 'NO_HAND' && previousState !== 'UNCERTAIN') {
        this.trackingLossCount += 1;
      }

      if (this.isHeldState(previousState) || previousState === 'UNCERTAIN') {
        if (this.uncertainSinceMs === null) {
          this.uncertainSinceMs = nowMs;
        }
        const lostDuration = nowMs - this.uncertainSinceMs;
        const cancelAfterMs = Math.max(
          this.config.uncertainFreezeGraceMs,
          this.config.trackingLossCancelMs
        );
        if (lostDuration >= cancelAfterMs) {
          // Prolonged tracking loss -> safely cancel grab instead of accidentally placing piece
          this.activeGrabMode = null;
          this.grabCandidateSinceMs = null;
          this.grabCandidateFrames = 0;
          this.grabCandidateMissCount = 0;
          this.releaseCandidateSinceMs = null;
          this.releaseCandidateFrames = 0;
          this.releaseCandidateMissCount = 0;
          this.recoverSinceMs = null;
          this.uncertainSinceMs = null;
          this.cooldownUntilMs = nowMs + this.config.cooldownMs;
          this.state = obs.gestureClass === 'NO_HAND' ? 'NO_HAND' : 'COOLDOWN';
          action = 'cancel';
        } else {
          // Freeze held object cleanly during brief occlusion / frame drop
          this.state = 'UNCERTAIN';
          action = 'freeze';
        }
      } else {
        this.grabCandidateSinceMs = null;
        this.grabCandidateFrames = 0;
        this.grabCandidateMissCount = 0;
        this.releaseCandidateSinceMs = null;
        this.releaseCandidateFrames = 0;
        this.releaseCandidateMissCount = 0;
        this.uncertainSinceMs = null;
        this.state = obs.gestureClass === 'NO_HAND' ? 'NO_HAND' : 'UNCERTAIN';
      }

      return this.finalizeResult(
        previousState,
        action,
        obs,
        0,
        this.isHeldState(this.state) ||
          (this.state === 'UNCERTAIN' && this.activeGrabMode !== null),
        nowMs,
        classifyTimeMs,
        stepStartPerfMs
      );
    }

    // 2. Reliable hand observation -> update padded mirrored cursor with velocity-adaptive smoothing
    const cursorSource = obs.palmCenter;

    const mappedX = clamp((cursorSource.x - 0.12) / 0.76, 0.02, 0.98);
    const mappedY = clamp((cursorSource.y - 0.1) / 0.8, 0.02, 0.98);

    const dtMs =
      this.prevCursorTimestampMs > 0
        ? clamp(nowMs - this.prevCursorTimestampMs, 4, 250)
        : 33.33;
    this.prevCursorTimestampMs = nowMs;
    const dtSec = dtMs / 1000;

    let cursorStep = 0;
    if (!this.smoothedCursor) {
      this.smoothedCursor = { x: mappedX, y: mappedY };
      this.lastCursorAlphaApplied = 1;
    } else {
      const rawDist = Math.hypot(
        mappedX - this.smoothedCursor.x,
        mappedY - this.smoothedCursor.y
      );
      const rawSpeed = rawDist / dtSec;
      const minAlpha =
        this.config.minCursorSmoothingAlpha ?? this.config.cursorSmoothingAlpha * 0.5;
      const maxAlpha =
        this.config.maxCursorSmoothingAlpha ??
        Math.min(0.85, this.config.cursorSmoothingAlpha * 2.1);

      const speedRatio = clamp((rawSpeed - 0.04) / 1.15, 0, 1);
      let alpha = minAlpha + (maxAlpha - minAlpha) * speedRatio;
      if (rawDist < 0.0014) {
        alpha *= 0.45;
      }
      if (previousState === 'UNCERTAIN' || previousState === 'RECOVERING') {
        alpha = Math.min(alpha, 0.42);
      }

      this.lastCursorAlphaApplied = alpha;
      const nextX = this.smoothedCursor.x + alpha * (mappedX - this.smoothedCursor.x);
      const nextY = this.smoothedCursor.y + alpha * (mappedY - this.smoothedCursor.y);
      cursorStep = Math.hypot(nextX - this.smoothedCursor.x, nextY - this.smoothedCursor.y);
      this.recentDeltas.push(cursorStep);
      if (this.recentDeltas.length > 24) this.recentDeltas.shift();
      this.smoothedCursor = { x: nextX, y: nextY };
    }

    this.minVisited.x = Math.min(this.minVisited.x, this.smoothedCursor.x);
    this.minVisited.y = Math.min(this.minVisited.y, this.smoothedCursor.y);
    this.maxVisited.x = Math.max(this.maxVisited.x, this.smoothedCursor.x);
    this.maxVisited.y = Math.max(this.maxVisited.y, this.smoothedCursor.y);

    // Angle wrapping & velocity-adaptive smoothing around rollDeg
    const angleDiff = normalizeAngleDelta(
      obs.palmOrientation.rollDeg,
      this.smoothedWristAngleDeg
    );
    const minRotAlpha =
      this.config.minRotationSmoothingAlpha ?? this.config.rotationSmoothingAlpha * 0.65;
    const maxRotAlpha =
      this.config.maxRotationSmoothingAlpha ??
      Math.min(0.65, this.config.rotationSmoothingAlpha * 2.2);
    const absAngleDiff = Math.abs(angleDiff);
    const rotAlpha =
      absAngleDiff < 1.2
        ? minRotAlpha * 0.4
        : minRotAlpha + (maxRotAlpha - minRotAlpha) * clamp((absAngleDiff - 1.2) / 18, 0, 1);
    const nextWrist = this.smoothedWristAngleDeg + rotAlpha * angleDiff;
    const rawDeltaAngle = nextWrist - this.prevStepWristAngleDeg;
    this.smoothedWristAngleDeg = clamp(nextWrist, -55, 55);

    if (isReleasePose) {
      if (this.openPalmDetectedSinceMs === null) {
        this.openPalmDetectedSinceMs = nowMs;
      }
    } else if (
      this.releaseCandidateSinceMs === null ||
      isGraspPose ||
      obs.openHandDiagnostics.avgNonThumbExtension < 0.78
    ) {
      this.openPalmDetectedSinceMs = null;
    }

    // 3. Recovery from UNCERTAIN while holding
    let justRecovered = false;
    if (
      this.activeGrabMode !== null &&
      (previousState === 'UNCERTAIN' || previousState === 'RECOVERING')
    ) {
      if (this.recoverSinceMs === null) {
        this.recoverSinceMs = nowMs;
      }
      // If user already has a clear OPEN_HAND upon recovery, allow immediate release evaluation
      if (isReleasePose) {
        this.uncertainSinceMs = null;
        this.recoverSinceMs = null;
        this.recoveryCount += 1;
        justRecovered = true;
      } else {
        if (nowMs - this.recoverSinceMs < this.config.recoverConfirmMs) {
          this.state = 'RECOVERING';
          action = 'freeze';
          this.prevStepWristAngleDeg = this.smoothedWristAngleDeg;
          return this.finalizeResult(
            previousState,
            action,
            obs,
            0,
            true,
            nowMs,
            classifyTimeMs,
            stepStartPerfMs
          );
        }
        this.uncertainSinceMs = null;
        this.recoverSinceMs = null;
        this.recoveryCount += 1;
        this.state = 'GRABBED';
        action = 'hold';
        this.prevStepWristAngleDeg = this.smoothedWristAngleDeg;
        justRecovered = true;
      }
    }

    this.uncertainSinceMs = null;
    this.recoverSinceMs = null;

    // 4. Cooldown after release / cancel
    if (previousState === 'COOLDOWN') {
      if (nowMs < this.cooldownUntilMs) {
        this.state = 'COOLDOWN';
        this.prevStepWristAngleDeg = this.smoothedWristAngleDeg;
        return this.finalizeResult(
          previousState,
          'none',
          obs,
          0,
          false,
          nowMs,
          classifyTimeMs,
          stepStartPerfMs
        );
      }
      this.state = 'READY';
    }

    // 5. Held states -> check release hysteresis vs hold/move/rotate
    const minReleaseFrames = Math.max(1, this.config.minReleaseConfirmFrames ?? 2);
    if (this.activeGrabMode !== null) {
      if (isReleasePose) {
        if (this.releaseCandidateSinceMs === null) {
          this.releaseCandidateSinceMs = nowMs;
          this.releaseCandidateFrames = 1;
        } else {
          this.releaseCandidateFrames += 1;
        }
        this.releaseCandidateMissCount = 0;

        if (
          this.releaseCandidateFrames >= minReleaseFrames &&
          nowMs - this.releaseCandidateSinceMs >= this.config.releaseConfirmMs
        ) {
          this.lastReleaseLatencyMs = Math.max(
            0,
            nowMs - this.releaseCandidateSinceMs
          );
          this.releaseEventEmittedCount += 1;
          this.activeGrabMode = null;
          this.releaseCandidateSinceMs = null;
          this.releaseCandidateFrames = 0;
          this.releaseCandidateMissCount = 0;
          this.grabCandidateSinceMs = null;
          this.grabCandidateFrames = 0;
          this.grabCandidateMissCount = 0;
          this.cooldownUntilMs = nowMs + this.config.cooldownMs;
          this.state = 'COOLDOWN';
          action = 'release';
          this.prevStepWristAngleDeg = this.smoothedWristAngleDeg;
          return this.finalizeResult(
            previousState,
            action,
            obs,
            0,
            false,
            nowMs,
            classifyTimeMs,
            stepStartPerfMs
          );
        }
        this.state = 'RELEASE_CANDIDATE';
        action = 'hold';
      } else if (
        this.releaseCandidateSinceMs !== null &&
        !isGraspPose &&
        obs.gestureClass === 'RELAXED_HAND' &&
        obs.openHandDiagnostics.avgNonThumbExtension >= 0.78 &&
        this.releaseCandidateMissCount < 2
      ) {
        // Soft transitional blur tolerance inside RELEASE_CANDIDATE while fingers remain clearly open
        this.releaseCandidateMissCount += 1;
        this.state = 'RELEASE_CANDIDATE';
        action = 'hold';
      } else {
        this.releaseCandidateSinceMs = null;
        this.releaseCandidateFrames = 0;
        this.releaseCandidateMissCount = 0;
        if (
          !justRecovered &&
          Math.abs(rawDeltaAngle) >= this.config.rotateDeadZoneDeg &&
          obs.palmOrientation.facingScore >= 0.32
        ) {
          this.state = 'ROTATING';
          rotationDeltaDeg = rawDeltaAngle;
          this.prevStepWristAngleDeg = this.smoothedWristAngleDeg;
        } else if (cursorStep >= this.config.moveDeadZoneNorm) {
          this.state = 'MOVING';
        } else {
          this.state = 'GRABBED';
        }
        action = 'hold';
      }

      return this.finalizeResult(
        previousState,
        action,
        obs,
        rotationDeltaDeg,
        true,
        nowMs,
        classifyTimeMs,
        stepStartPerfMs
      );
    }

    // 6. Idle / Tracking / Ready -> Grab candidate transitions
    const minGrabFrames = Math.max(1, this.config.minGrabConfirmFrames ?? 2);
    const cursorAllowedToGrab =
      typeof input.canGrabAtCursor === 'function'
        ? input.canGrabAtCursor(this.smoothedCursor)
        : input.canGrabAtCursor !== false;
    const canGrabNow = isGraspPose && cursorAllowedToGrab;

    if (canGrabNow) {
      if (this.grabCandidateSinceMs === null) {
        this.grabCandidateSinceMs = nowMs;
        this.grabCandidateFrames = 1;
      } else {
        this.grabCandidateFrames += 1;
      }
      this.grabCandidateMissCount = 0;

      if (
        this.grabCandidateFrames >= minGrabFrames &&
        nowMs - this.grabCandidateSinceMs >= this.config.grabConfirmMs
      ) {
        this.lastGrabLatencyMs = Math.max(0, nowMs - this.grabCandidateSinceMs);
        this.activeGrabMode = 'NATURAL_GRASP';
        this.grabCandidateSinceMs = null;
        this.grabCandidateFrames = 0;
        this.grabCandidateMissCount = 0;
        this.releaseCandidateSinceMs = null;
        this.releaseCandidateFrames = 0;
        this.releaseCandidateMissCount = 0;
        this.prevStepWristAngleDeg = this.smoothedWristAngleDeg;
        this.state = 'GRABBED';
        action = 'grab';
      } else {
        this.state = 'GRAB_CANDIDATE';
      }
    } else if (
      this.grabCandidateSinceMs !== null &&
      cursorAllowedToGrab &&
      !isReleasePose &&
      obs.gestureClass === 'RELAXED_HAND' &&
      this.grabCandidateMissCount === 0
    ) {
      // 1-frame soft transitional blur tolerance inside GRAB_CANDIDATE
      this.grabCandidateMissCount = 1;
      this.state = 'GRAB_CANDIDATE';
    } else {
      this.grabCandidateSinceMs = null;
      this.grabCandidateFrames = 0;
      this.grabCandidateMissCount = 0;
      this.state =
        previousState === 'NO_HAND' || previousState === 'TRACKING'
          ? obs.gestureClass === 'OPEN_HAND' || obs.gestureClass === 'RELAXED_HAND'
            ? 'READY'
            : 'TRACKING'
          : 'READY';
    }

    return this.finalizeResult(
      previousState,
      action,
      obs,
      0,
      this.isHeldState(this.state),
      nowMs,
      classifyTimeMs,
      stepStartPerfMs
    );
  }

  private computeJitterNorm(): number {
    if (this.recentDeltas.length < 4) return 0;
    const mean =
      this.recentDeltas.reduce((acc, v) => acc + v, 0) / this.recentDeltas.length;
    const variance =
      this.recentDeltas.reduce((acc, v) => acc + (v - mean) ** 2, 0) /
      this.recentDeltas.length;
    return Math.sqrt(variance);
  }

  private computeStability(): number {
    if (this.recentDeltas.length < 4) return 0.85;
    return clamp(1 - this.computeJitterNorm() * 28, 0.2, 1);
  }

  private computeMovementRange(): number {
    if (this.maxVisited.x <= this.minVisited.x) return 0;
    const spanX = this.maxVisited.x - this.minVisited.x;
    const spanY = this.maxVisited.y - this.minVisited.y;
    return clamp((spanX + spanY) * 0.65, 0, 1);
  }
}
