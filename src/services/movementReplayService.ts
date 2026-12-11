import type {
  AttemptRecord,
  ControlMode,
  MotionTrajectorySample,
  PieceId,
  Point2D,
  SessionRecord,
} from '../types/game';

export type ReplaySpeed = 0.5 | 1 | 2;

export type ReplayAvailabilityReason =
  | 'available'
  | 'missing_recording'
  | 'empty_trajectory'
  | 'insufficient_samples'
  | 'invalid_coordinates'
  | 'zero_duration';

export interface ReplayRotationSummary {
  available: boolean;
  initialDeg: number;
  finalDeg: number;
  targetDeg: number;
  errorDeg: number;
  rotationEvents: number;
}

export interface ReplayMetricsSummary {
  targetAccuracy: number | null;
  movementSmoothness: number | null;
  holdingStability: number | null;
  pathEfficiency: number | null;
  movementControl: number | null;
  motionScore: number | null;
  positionalErrorPx: number | null;
  rotationErrorDeg: number | null;
  actualPathLengthPx: number | null;
  directDistancePx: number | null;
}

export interface AttemptReplayData {
  attemptId: string;
  attemptIndex: number;
  sessionId: string;
  pieceId: PieceId;
  timestamp: number;
  trackingSource: ControlMode | null;
  placementResult: 'success' | 'miss';
  availability: ReplayAvailabilityReason;
  isPlayable: boolean;
  hasSufficientMotionMetrics: boolean;
  totalDurationMs: number;
  pickupPos: Point2D | null;
  releasePos: Point2D | null;
  targetPos: Point2D | null;
  trajectory: MotionTrajectorySample[];
  rotation: ReplayRotationSummary | null;
  metrics: ReplayMetricsSummary;
}

export interface ReplayFrameState {
  timeMs: number;
  progress: number;
  x: number;
  y: number;
  rotationDeg: number;
  activeSampleIndex: number;
  headingRad: number;
  finished: boolean;
}

export type ComparisonUnavailableReason =
  | 'no_attempts'
  | 'single_attempt'
  | 'insufficient_valid_recordings';

export interface PieceComparisonDeltas {
  pathLengthPxDiff: number | null;
  pathEfficiencyDiffPct: number | null;
  targetAccuracyDiffPct: number | null;
  smoothnessDiffPct: number | null;
  holdingStabilityDiffPct: number | null;
  motionScoreDiffPct: number | null;
  durationMsDiff: number | null;
}

export interface PieceFirstLastComparison {
  pieceId: PieceId;
  canCompare: boolean;
  unavailableReason: ComparisonUnavailableReason | null;
  totalPieceAttempts: number;
  validPieceAttempts: number;
  firstAttempt: AttemptReplayData | null;
  lastAttempt: AttemptReplayData | null;
  deltas: PieceComparisonDeltas | null;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function validateNormalizedPoint(pt: unknown): Point2D | null {
  if (!pt || typeof pt !== 'object') return null;
  const candidate = pt as Partial<Point2D>;
  if (!isFiniteNumber(candidate.x) || !isFiniteNumber(candidate.y)) {
    return null;
  }
  // Reject wildly corrupt coordinates outside reasonable normalized bounds
  if (candidate.x < -0.5 || candidate.x > 1.5 || candidate.y < -0.5 || candidate.y > 1.5) {
    return null;
  }
  return {
    x: clamp01(candidate.x),
    y: clamp01(candidate.y),
  };
}

function validateTrajectorySample(sample: unknown): MotionTrajectorySample | null {
  if (!sample || typeof sample !== 'object') return null;
  const s = sample as Partial<MotionTrajectorySample>;
  if (!isFiniteNumber(s.t) || !isFiniteNumber(s.x) || !isFiniteNumber(s.y)) {
    return null;
  }
  if (s.x < -0.5 || s.x > 1.5 || s.y < -0.5 || s.y > 1.5) {
    return null;
  }
  return {
    t: Math.max(0, s.t),
    x: clamp01(s.x),
    y: clamp01(s.y),
    rotationDeg: isFiniteNumber(s.rotationDeg) ? s.rotationDeg : 0,
  };
}

function lerpShortestAngle(startDeg: number, endDeg: number, alpha: number): number {
  const diff = ((((endDeg - startDeg) % 360) + 540) % 360) - 180;
  return startDeg + diff * alpha;
}

function nullablePct(value: number | null | undefined): number | null {
  if (!isFiniteNumber(value)) return null;
  return Math.round(value * 100);
}

/**
 * Extracts and validates a MovementReplay payload from a recorded AttemptRecord.
 * Never fabricates trajectories or modifies Phase 1 metric scores.
 */
export function extractReplayData(
  attempt: AttemptRecord,
  sessionId: string,
  attemptIndex = 0
): AttemptReplayData {
  const rec = attempt.recording;
  const trackingSource: ControlMode | null =
    rec?.trackingSource ?? attempt.trackingSource ?? null;

  const baseMetrics: ReplayMetricsSummary = {
    targetAccuracy: isFiniteNumber(rec?.metrics?.targetAccuracy)
      ? rec.metrics.targetAccuracy
      : isFiniteNumber(attempt.accuracy)
        ? attempt.accuracy
        : null,
    movementSmoothness: isFiniteNumber(rec?.metrics?.movementSmoothness)
      ? rec.metrics.movementSmoothness
      : isFiniteNumber(attempt.movementSmoothness)
        ? attempt.movementSmoothness
        : null,
    holdingStability: isFiniteNumber(rec?.metrics?.holdingStability)
      ? rec.metrics.holdingStability
      : isFiniteNumber(attempt.stability)
        ? attempt.stability
        : null,
    pathEfficiency: isFiniteNumber(rec?.metrics?.pathEfficiency)
      ? rec.metrics.pathEfficiency
      : isFiniteNumber(attempt.pathEfficiency)
        ? attempt.pathEfficiency
        : null,
    movementControl: isFiniteNumber(rec?.metrics?.movementControl)
      ? rec.metrics.movementControl
      : isFiniteNumber(attempt.movementControl)
        ? attempt.movementControl
        : null,
    motionScore: isFiniteNumber(rec?.metrics?.motionScore)
      ? rec.metrics.motionScore
      : isFiniteNumber(attempt.compositeScore)
        ? attempt.compositeScore
        : null,
    positionalErrorPx: isFiniteNumber(rec?.metrics?.positionalErrorPx)
      ? rec.metrics.positionalErrorPx
      : isFiniteNumber(attempt.distanceErrorPx)
        ? attempt.distanceErrorPx
        : null,
    rotationErrorDeg: isFiniteNumber(rec?.metrics?.rotationErrorDeg)
      ? rec.metrics.rotationErrorDeg
      : isFiniteNumber(attempt.rotationErrorDeg)
        ? attempt.rotationErrorDeg
        : null,
    actualPathLengthPx: isFiniteNumber(rec?.metrics?.actualPathLengthPx)
      ? rec.metrics.actualPathLengthPx
      : null,
    directDistancePx: isFiniteNumber(rec?.metrics?.directDistancePx)
      ? rec.metrics.directDistancePx
      : null,
  };

  const hasSufficientMotionMetrics =
    attempt.hasSufficientData !== false && rec?.metrics?.hasSufficientData !== false;

  if (!rec) {
    return {
      attemptId: attempt.id,
      attemptIndex,
      sessionId,
      pieceId: attempt.pieceId,
      timestamp: attempt.timestamp,
      trackingSource,
      placementResult: attempt.success ? 'success' : 'miss',
      availability: 'missing_recording',
      isPlayable: false,
      hasSufficientMotionMetrics: false,
      totalDurationMs: Math.max(0, attempt.durationMs || 0),
      pickupPos: null,
      releasePos: null,
      targetPos: null,
      trajectory: [],
      rotation: null,
      metrics: baseMetrics,
    };
  }

  const pickupPos = validateNormalizedPoint(rec.pickupPos);
  const releasePos = validateNormalizedPoint(rec.releasePos);
  const targetPos = validateNormalizedPoint(rec.targetPos);

  const rotation: ReplayRotationSummary | null =
    rec.rotation &&
    isFiniteNumber(rec.rotation.initialDeg) &&
    isFiniteNumber(rec.rotation.finalDeg) &&
    isFiniteNumber(rec.rotation.targetDeg)
      ? {
          available: true,
          initialDeg: rec.rotation.initialDeg,
          finalDeg: rec.rotation.finalDeg,
          targetDeg: rec.rotation.targetDeg,
          errorDeg: isFiniteNumber(rec.rotation.errorDeg)
            ? Math.abs(rec.rotation.errorDeg)
            : Math.abs(rec.rotation.finalDeg - rec.rotation.targetDeg),
          rotationEvents: isFiniteNumber(rec.rotation.rotationEvents)
            ? Math.max(0, Math.round(rec.rotation.rotationEvents))
            : attempt.rotationAttempts ?? 0,
        }
      : null;

  if (!Array.isArray(rec.trajectory) || rec.trajectory.length === 0) {
    return {
      attemptId: rec.attemptId || attempt.id,
      attemptIndex,
      sessionId: rec.sessionId || sessionId,
      pieceId: rec.pieceId || attempt.pieceId,
      timestamp: rec.timestamp || attempt.timestamp,
      trackingSource,
      placementResult: rec.placementResult ?? (attempt.success ? 'success' : 'miss'),
      availability: 'empty_trajectory',
      isPlayable: false,
      hasSufficientMotionMetrics,
      totalDurationMs: Math.max(0, attempt.durationMs || 0),
      pickupPos,
      releasePos,
      targetPos,
      trajectory: [],
      rotation,
      metrics: baseMetrics,
    };
  }

  const sanitizedRaw: MotionTrajectorySample[] = [];
  let foundInvalidSample = false;
  for (const rawSample of rec.trajectory) {
    const valid = validateTrajectorySample(rawSample);
    if (!valid) {
      foundInvalidSample = true;
    } else {
      sanitizedRaw.push(valid);
    }
  }

  if (foundInvalidSample && sanitizedRaw.length < 2) {
    return {
      attemptId: rec.attemptId || attempt.id,
      attemptIndex,
      sessionId: rec.sessionId || sessionId,
      pieceId: rec.pieceId || attempt.pieceId,
      timestamp: rec.timestamp || attempt.timestamp,
      trackingSource,
      placementResult: rec.placementResult ?? (attempt.success ? 'success' : 'miss'),
      availability: 'invalid_coordinates',
      isPlayable: false,
      hasSufficientMotionMetrics,
      totalDurationMs: 0,
      pickupPos,
      releasePos,
      targetPos,
      trajectory: [],
      rotation,
      metrics: baseMetrics,
    };
  }

  if (sanitizedRaw.length < 2) {
    return {
      attemptId: rec.attemptId || attempt.id,
      attemptIndex,
      sessionId: rec.sessionId || sessionId,
      pieceId: rec.pieceId || attempt.pieceId,
      timestamp: rec.timestamp || attempt.timestamp,
      trackingSource,
      placementResult: rec.placementResult ?? (attempt.success ? 'success' : 'miss'),
      availability: 'insufficient_samples',
      isPlayable: false,
      hasSufficientMotionMetrics,
      totalDurationMs: 0,
      pickupPos: pickupPos ?? { x: sanitizedRaw[0].x, y: sanitizedRaw[0].y },
      releasePos: releasePos ?? { x: sanitizedRaw[0].x, y: sanitizedRaw[0].y },
      targetPos,
      trajectory: sanitizedRaw,
      rotation,
      metrics: baseMetrics,
    };
  }

  // Sort chronologically while normalizing start time to t0 = 0
  const sorted = [...sanitizedRaw].sort((a, b) => a.t - b.t);
  const t0 = sorted[0].t;
  const normalizedTrajectory = sorted.map((s) => ({
    ...s,
    t: Math.max(0, s.t - t0),
  }));

  const totalDurationMs = normalizedTrajectory[normalizedTrajectory.length - 1].t;
  if (!pickupPos || !releasePos || !targetPos) {
    return {
      attemptId: rec.attemptId || attempt.id,
      attemptIndex,
      sessionId: rec.sessionId || sessionId,
      pieceId: rec.pieceId || attempt.pieceId,
      timestamp: rec.timestamp || attempt.timestamp,
      trackingSource,
      placementResult: rec.placementResult ?? (attempt.success ? 'success' : 'miss'),
      availability: 'invalid_coordinates',
      isPlayable: false,
      hasSufficientMotionMetrics,
      totalDurationMs,
      pickupPos,
      releasePos,
      targetPos,
      trajectory: normalizedTrajectory,
      rotation,
      metrics: baseMetrics,
    };
  }

  if (totalDurationMs <= 0) {
    return {
      attemptId: rec.attemptId || attempt.id,
      attemptIndex,
      sessionId: rec.sessionId || sessionId,
      pieceId: rec.pieceId || attempt.pieceId,
      timestamp: rec.timestamp || attempt.timestamp,
      trackingSource,
      placementResult: rec.placementResult ?? (attempt.success ? 'success' : 'miss'),
      availability: 'zero_duration',
      isPlayable: false,
      hasSufficientMotionMetrics,
      totalDurationMs: 0,
      pickupPos,
      releasePos,
      targetPos,
      trajectory: normalizedTrajectory,
      rotation,
      metrics: baseMetrics,
    };
  }

  return {
    attemptId: rec.attemptId || attempt.id,
    attemptIndex,
    sessionId: rec.sessionId || sessionId,
    pieceId: rec.pieceId || attempt.pieceId,
    timestamp: rec.timestamp || attempt.timestamp,
    trackingSource,
    placementResult: rec.placementResult ?? (attempt.success ? 'success' : 'miss'),
    availability: 'available',
    isPlayable: true,
    hasSufficientMotionMetrics,
    totalDurationMs,
    pickupPos,
    releasePos,
    targetPos,
    trajectory: normalizedTrajectory,
    rotation,
    metrics: baseMetrics,
  };
}

/**
 * Extracts replay models for all attempts in a session.
 */
export function buildSessionReplays(session: SessionRecord): AttemptReplayData[] {
  return session.attempts.map((attempt, idx) =>
    extractReplayData(attempt, session.id, idx)
  );
}

/**
 * Samples/interpolates position, rotation, and heading strictly along recorded samples at timeMs.
 */
export function sampleReplayAtTime(
  replay: AttemptReplayData,
  requestedTimeMs: number
): ReplayFrameState {
  const samples = replay.trajectory;

  if (samples.length === 0) {
    const fallback = replay.pickupPos ?? { x: 0.5, y: 0.5 };
    return {
      timeMs: 0,
      progress: 0,
      x: fallback.x,
      y: fallback.y,
      rotationDeg: replay.rotation?.initialDeg ?? 0,
      activeSampleIndex: 0,
      headingRad: 0,
      finished: true,
    };
  }

  if (samples.length === 1 || replay.totalDurationMs <= 0) {
    const first = samples[0];
    return {
      timeMs: 0,
      progress: 0,
      x: first.x,
      y: first.y,
      rotationDeg: first.rotationDeg,
      activeSampleIndex: 0,
      headingRad: 0,
      finished: !replay.isPlayable,
    };
  }

  const clampedTime = Math.max(0, Math.min(replay.totalDurationMs, requestedTimeMs));
  const progress = clamp01(clampedTime / replay.totalDurationMs);

  // Binary search for bracket [low, low + 1]
  let low = 0;
  let high = samples.length - 1;
  while (low + 1 < high) {
    const mid = (low + high) >> 1;
    if (samples[mid].t <= clampedTime) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const a = samples[low];
  const b = samples[Math.min(samples.length - 1, low + 1)];
  const dt = b.t - a.t;
  const alpha = dt > 0 ? clamp01((clampedTime - a.t) / dt) : 1;

  const x = a.x + (b.x - a.x) * alpha;
  const y = a.y + (b.y - a.y) * alpha;
  const rotationDeg = lerpShortestAngle(a.rotationDeg, b.rotationDeg, alpha);

  // Determine local heading from current bracket or nearest non-zero step
  let headingRad = 0;
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  if (Math.hypot(dx, dy) < 1e-5) {
    for (let i = Math.max(1, low); i < samples.length; i += 1) {
      const candDx = samples[i].x - samples[i - 1].x;
      const candDy = samples[i].y - samples[i - 1].y;
      if (Math.hypot(candDx, candDy) >= 1e-5) {
        dx = candDx;
        dy = candDy;
        break;
      }
    }
    if (Math.hypot(dx, dy) < 1e-5) {
      for (let i = low; i >= 1; i -= 1) {
        const candDx = samples[i].x - samples[i - 1].x;
        const candDy = samples[i].y - samples[i - 1].y;
        if (Math.hypot(candDx, candDy) >= 1e-5) {
          dx = candDx;
          dy = candDy;
          break;
        }
      }
    }
  }
  if (Math.hypot(dx, dy) >= 1e-5) {
    headingRad = Math.atan2(dy, dx);
  }

  return {
    timeMs: clampedTime,
    progress,
    x: clamp01(x),
    y: clamp01(y),
    rotationDeg,
    activeSampleIndex: clampedTime >= b.t ? Math.min(samples.length - 1, low + 1) : low,
    headingRad,
    finished: clampedTime >= replay.totalDurationMs,
  };
}

/**
 * Compares the First vs Last valid recorded attempt for a given pieceId inside a session.
 * Requires >= 2 playable attempts with real trajectory recordings; never infers progress from 1 attempt.
 */
export function buildFirstLastComparison(
  replays: AttemptReplayData[],
  pieceId: PieceId
): PieceFirstLastComparison {
  const pieceAttempts = replays.filter((r) => r.pieceId === pieceId);
  const playableAttempts = pieceAttempts.filter((r) => r.isPlayable);

  if (pieceAttempts.length === 0) {
    return {
      pieceId,
      canCompare: false,
      unavailableReason: 'no_attempts',
      totalPieceAttempts: 0,
      validPieceAttempts: 0,
      firstAttempt: null,
      lastAttempt: null,
      deltas: null,
    };
  }

  if (pieceAttempts.length < 2) {
    return {
      pieceId,
      canCompare: false,
      unavailableReason: 'single_attempt',
      totalPieceAttempts: pieceAttempts.length,
      validPieceAttempts: playableAttempts.length,
      firstAttempt: playableAttempts[0] ?? pieceAttempts[0],
      lastAttempt: null,
      deltas: null,
    };
  }

  if (playableAttempts.length < 2) {
    return {
      pieceId,
      canCompare: false,
      unavailableReason: 'insufficient_valid_recordings',
      totalPieceAttempts: pieceAttempts.length,
      validPieceAttempts: playableAttempts.length,
      firstAttempt: playableAttempts[0] ?? null,
      lastAttempt: null,
      deltas: null,
    };
  }

  const firstAttempt = playableAttempts[0];
  const lastAttempt = playableAttempts[playableAttempts.length - 1];

  const diffNullablePct = (
    firstVal: number | null,
    lastVal: number | null
  ): number | null => {
    const f = nullablePct(firstVal);
    const l = nullablePct(lastVal);
    if (f === null || l === null) return null;
    return l - f;
  };

  const pathLengthPxDiff =
    isFiniteNumber(firstAttempt.metrics.actualPathLengthPx) &&
    isFiniteNumber(lastAttempt.metrics.actualPathLengthPx)
      ? Math.round(
          lastAttempt.metrics.actualPathLengthPx - firstAttempt.metrics.actualPathLengthPx
        )
      : null;

  const deltas: PieceComparisonDeltas = {
    pathLengthPxDiff,
    pathEfficiencyDiffPct: diffNullablePct(
      firstAttempt.metrics.pathEfficiency,
      lastAttempt.metrics.pathEfficiency
    ),
    targetAccuracyDiffPct: diffNullablePct(
      firstAttempt.metrics.targetAccuracy,
      lastAttempt.metrics.targetAccuracy
    ),
    smoothnessDiffPct: diffNullablePct(
      firstAttempt.metrics.movementSmoothness,
      lastAttempt.metrics.movementSmoothness
    ),
    holdingStabilityDiffPct: diffNullablePct(
      firstAttempt.metrics.holdingStability,
      lastAttempt.metrics.holdingStability
    ),
    motionScoreDiffPct: diffNullablePct(
      firstAttempt.metrics.motionScore,
      lastAttempt.metrics.motionScore
    ),
    durationMsDiff: Math.round(lastAttempt.totalDurationMs - firstAttempt.totalDurationMs),
  };

  return {
    pieceId,
    canCompare: true,
    unavailableReason: null,
    totalPieceAttempts: pieceAttempts.length,
    validPieceAttempts: playableAttempts.length,
    firstAttempt,
    lastAttempt,
    deltas,
  };
}
