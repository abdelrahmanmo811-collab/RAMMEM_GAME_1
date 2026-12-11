import type {
  AttemptMotionMetrics,
  ControlMode,
  MotionTrajectorySample,
  MovementRecording,
  PieceId,
  Point2D,
} from '../types/game';

export const MIN_VALID_SAMPLES = 4;
export const MIN_VALID_DURATION_MS = 180;
const MAX_STORED_REPLAY_SAMPLES = 60;

function safeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export interface MotionAnalysisInput {
  sessionId: string;
  attemptId: string;
  pieceId: PieceId;
  timestamp: number;
  trackingSource: ControlMode;
  canvasWidth: number;
  canvasHeight: number;
  pickupPx: Point2D;
  releasePx: Point2D;
  targetPx: Point2D;
  snapTolerancePx: number;
  initialRotationDeg: number;
  finalRotationDeg: number;
  targetRotationDeg: number;
  rotationErrorDeg: number;
  rotationEvents: number;
  durationMs: number;
  success: boolean;
  /** Trajectory samples collected during a single active drag (never mixed sources) */
  samples: MotionTrajectorySample[];
  /** Optional prior session average holding stability [0, 1] for progress feedback */
  priorHoldingStabilityAvg?: number | null;
}

export interface MotionAnalysisOutput {
  metrics: AttemptMotionMetrics;
  recording: MovementRecording;
  feedbackAr: string;
  feedbackEn: string;
}

/**
 * Downsamples a trajectory uniformly while always preserving first and last keyframes,
 * keeping LocalStorage footprint bounded for future replay.
 */
export function downsampleTrajectory(
  samples: MotionTrajectorySample[],
  maxPoints = MAX_STORED_REPLAY_SAMPLES
): MotionTrajectorySample[] {
  if (samples.length <= maxPoints) {
    return samples.map((s) => ({
      t: Math.round(safeFinite(s.t, 0)),
      x: Number(clamp01(s.x).toFixed(4)),
      y: Number(clamp01(s.y).toFixed(4)),
      rotationDeg: Number(safeFinite(s.rotationDeg, 0).toFixed(1)),
    }));
  }

  const result: MotionTrajectorySample[] = [];
  const step = (samples.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i += 1) {
    const idx = i === maxPoints - 1 ? samples.length - 1 : Math.round(i * step);
    const s = samples[idx];
    result.push({
      t: Math.round(safeFinite(s.t, 0)),
      x: Number(clamp01(s.x).toFixed(4)),
      y: Number(clamp01(s.y).toFixed(4)),
      rotationDeg: Number(safeFinite(s.rotationDeg, 0).toFixed(1)),
    });
  }
  return result;
}

/**
 * Computes Movement Smoothness [0, 1] from normalized trajectory steps:
 * - Direction consistency (average cosine alignment between consecutive movement vectors)
 * - Step regularity (low coefficient of variation across consecutive step sizes)
 * - Jerk control (absence of sudden velocity spikes)
 */
function computeMovementSmoothness(
  samples: MotionTrajectorySample[],
  canvasWidth: number,
  canvasHeight: number
): number | null {
  if (samples.length < MIN_VALID_SAMPLES) return null;

  const vectors: Array<{ dx: number; dy: number; len: number; dt: number }> = [];
  for (let i = 1; i < samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i];
    const dx = (safeFinite(b.x) - safeFinite(a.x)) * canvasWidth;
    const dy = (safeFinite(b.y) - safeFinite(a.y)) * canvasHeight;
    const len = Math.hypot(dx, dy);
    const dt = Math.max(8, safeFinite(b.t - a.t, 16));
    if (len >= 1.5) {
      vectors.push({ dx, dy, len, dt });
    }
  }

  // Fewer than 2 movement vectors means directional changes and step consistency cannot be measured
  if (vectors.length < 2) {
    return null;
  }

  // 1. Directional consistency via cosine of turning angles
  let cosineSum = 0;
  let angleCount = 0;
  for (let i = 1; i < vectors.length; i += 1) {
    const v1 = vectors[i - 1];
    const v2 = vectors[i];
    const dot = v1.dx * v2.dx + v1.dy * v2.dy;
    const cos = Math.max(-1, Math.min(1, dot / (v1.len * v2.len)));
    // Map cos in [-1, 1] to [0, 1]
    cosineSum += (cos + 1) * 0.5;
    angleCount += 1;
  }
  const directionScore = angleCount > 0 ? clamp01(cosineSum / angleCount) : 1;

  // 2. Step-size consistency (coefficient of variation of speeds)
  const speeds = vectors.map((v) => v.len / v.dt);
  const meanSpeed = speeds.reduce((s, v) => s + v, 0) / speeds.length;
  let stepScore = 1;
  if (meanSpeed > 0.001 && speeds.length >= 2) {
    const variance =
      speeds.reduce((s, v) => s + (v - meanSpeed) ** 2, 0) / speeds.length;
    const cv = Math.sqrt(variance) / meanSpeed;
    stepScore = clamp01(1 - cv * 0.55);
  }

  // 3. Sudden spike / jerk control
  let maxDeltaSpeed = 0;
  for (let i = 1; i < speeds.length; i += 1) {
    maxDeltaSpeed = Math.max(maxDeltaSpeed, Math.abs(speeds[i] - speeds[i - 1]));
  }
  const spikeRatio = meanSpeed > 0.001 ? maxDeltaSpeed / (meanSpeed * 2.5) : 0;
  const jerkScore = clamp01(1 - Math.max(0, spikeRatio - 0.35) * 0.5);

  return clamp01(0.45 * directionScore + 0.35 * stepScore + 0.2 * jerkScore);
}

/**
 * Computes Holding Stability [0, 1] without confusing intentional drag motion for instability:
 * - Carry lateral steadiness: perpendicular deviation from the local 3-point chord (straight or curved intentional travel stays near 0)
 * - Final settling phase steadiness: micro-variation during the final placement window before release
 */
function computeHoldingStability(
  samples: MotionTrajectorySample[],
  canvasWidth: number,
  canvasHeight: number
): number | null {
  if (samples.length < MIN_VALID_SAMPLES) return null;

  // 1. Carry lateral deviation relative to local 2-step midpoint
  let lateralDevSum = 0;
  let lateralCount = 0;
  for (let i = 1; i < samples.length - 1; i += 1) {
    const prev = samples[i - 1];
    const curr = samples[i];
    const next = samples[i + 1];
    const midX = ((prev.x + next.x) * 0.5) * canvasWidth;
    const midY = ((prev.y + next.y) * 0.5) * canvasHeight;
    const currX = curr.x * canvasWidth;
    const currY = curr.y * canvasHeight;
    const dev = Math.hypot(currX - midX, currY - midY);
    lateralDevSum += dev;
    lateralCount += 1;
  }
  const avgLateralDevPx = lateralCount > 0 ? lateralDevSum / lateralCount : 0;
  const carrySteadiness = clamp01(1 - avgLateralDevPx / 16);

  // 2. Final settling phase steadiness (last ~350ms or final 3 samples)
  const lastT = samples[samples.length - 1].t;
  const settling = samples.filter((s) => lastT - s.t <= 350);
  const settleWindow = settling.length >= 3 ? settling : samples.slice(-3);

  const firstS = settleWindow[0];
  const lastS = settleWindow[settleWindow.length - 1];
  const chordDx = (lastS.x - firstS.x) * canvasWidth;
  const chordDy = (lastS.y - firstS.y) * canvasHeight;
  const chordLen = Math.hypot(chordDx, chordDy);

  let settleErrorPx = 0;
  if (chordLen >= 6) {
    // Player is actively gliding into the slot: measure perpendicular wobble off the approach line
    let perpSum = 0;
    for (const pt of settleWindow) {
      const px = (pt.x - firstS.x) * canvasWidth;
      const py = (pt.y - firstS.y) * canvasHeight;
      perpSum += Math.abs(px * chordDy - py * chordDx) / chordLen;
    }
    settleErrorPx = perpSum / settleWindow.length;
  } else {
    // Player paused/hovered near the slot: measure micro-jitter around mean hover point
    const meanX =
      settleWindow.reduce((s, p) => s + p.x * canvasWidth, 0) / settleWindow.length;
    const meanY =
      settleWindow.reduce((s, p) => s + p.y * canvasHeight, 0) / settleWindow.length;
    settleErrorPx = Math.sqrt(
      settleWindow.reduce(
        (s, p) =>
          s + ((p.x * canvasWidth - meanX) ** 2 + (p.y * canvasHeight - meanY) ** 2),
        0
      ) / settleWindow.length
    );
  }

  const settleSteadiness = clamp01(1 - Math.max(0, settleErrorPx - 2) / 18);

  return clamp01(0.55 * carrySteadiness + 0.45 * settleSteadiness);
}

/**
 * Generates short, actionable, non-medical player feedback grounded in real attempt metrics.
 */
function buildPlayerFeedback(
  metrics: AttemptMotionMetrics,
  success: boolean,
  priorHoldingStabilityAvg?: number | null
): { ar: string; en: string } {
  if (!metrics.hasSufficientData) {
    return {
      ar: 'حركة قصيرة جداً — حرّك القطعة بتمهّل لقياس الأداء بدقة.',
      en: 'Movement sample was too brief — drag steadily to record full motion metrics.',
    };
  }

  if (
    priorHoldingStabilityAvg !== null &&
    priorHoldingStabilityAvg !== undefined &&
    metrics.holdingStability !== null &&
    metrics.holdingStability - priorHoldingStabilityAvg >= 0.08 &&
    metrics.holdingStability >= 0.72
  ) {
    return {
      ar: 'ثبات يدك أثناء الإمساك اتحسن.',
      en: 'Your holding stability improved.',
    };
  }

  if (success && metrics.targetAccuracy >= 0.85) {
    return {
      ar: 'دقة تركيب ممتازة.',
      en: 'Great placement accuracy.',
    };
  }

  if (metrics.movementSmoothness !== null && metrics.movementSmoothness < 0.58) {
    return {
      ar: 'حاول تحريك القطعة بسلاسة أكبر.',
      en: 'Try moving more smoothly.',
    };
  }

  if (metrics.pathEfficiency !== null && metrics.pathEfficiency < 0.62) {
    return {
      ar: 'حاول توصل للهدف بمسار مباشر.',
      en: 'Try a more direct movement path.',
    };
  }

  if (!success) {
    return {
      ar: 'اقترب أكثر من الإطار المضيء وتأكد من زاوية القطعة.',
      en: 'Align closer to the glowing slot and check the piece angle.',
    };
  }

  return {
    ar: 'تركيب متزن ومضبوط.',
    en: 'Steady, well-controlled placement.',
  };
}

/**
 * Primary Motion Intelligence analyzer.
 * Preserves the weighted performance formula:
 *   MotionScore = 0.30 * TargetAccuracy + 0.25 * HoldingStability + 0.25 * MovementControl + 0.20 * TimeEfficiency
 * Returns null scores (never fake scores) when trajectory data is insufficient.
 */
export function analyzeAttemptMotion(
  input: MotionAnalysisInput
): MotionAnalysisOutput {
  const safeCanvasW = Math.max(1, safeFinite(input.canvasWidth, 1120));
  const safeCanvasH = Math.max(1, safeFinite(input.canvasHeight, 680));
  const safeDurationMs = Math.max(0, safeFinite(input.durationMs, 0));

  const positionalErrorPx = Math.hypot(
    safeFinite(input.releasePx.x) - safeFinite(input.targetPx.x),
    safeFinite(input.releasePx.y) - safeFinite(input.targetPx.y)
  );
  const rotationErrorDeg = Math.abs(safeFinite(input.rotationErrorDeg, 0));

  // A. Target Accuracy [0, 1]
  const toleranceBand = Math.max(20, safeFinite(input.snapTolerancePx, 54) * 2.2);
  const posScore = clamp01(1 - positionalErrorPx / toleranceBand);
  const rotScore = clamp01(1 - rotationErrorDeg / 45);
  const targetAccuracy = clamp01(0.78 * posScore + 0.22 * rotScore);

  // Actual path length in pixels across trajectory
  let actualPathLengthPx = 0;
  for (let i = 1; i < input.samples.length; i += 1) {
    const a = input.samples[i - 1];
    const b = input.samples[i];
    actualPathLengthPx += Math.hypot(
      (safeFinite(b.x) - safeFinite(a.x)) * safeCanvasW,
      (safeFinite(b.y) - safeFinite(a.y)) * safeCanvasH
    );
  }

  // Direct distance from pickup to target (or release if piece started near target)
  const directToTargetPx = Math.hypot(
    safeFinite(input.targetPx.x) - safeFinite(input.pickupPx.x),
    safeFinite(input.targetPx.y) - safeFinite(input.pickupPx.y)
  );
  const directDistancePx = Math.max(0, directToTargetPx);

  // Time Efficiency [0, 1] (only 0.20 weight; cannot outweigh poor control/accuracy)
  const durationSec = Math.max(0.2, safeDurationMs / 1000);
  const timeEfficiency = clamp01(1 - Math.max(0, durationSec - 3.5) / 14);

  const hasSufficientData =
    input.samples.length >= MIN_VALID_SAMPLES &&
    safeDurationMs >= MIN_VALID_DURATION_MS &&
    Number.isFinite(actualPathLengthPx);

  let movementSmoothness: number | null = null;
  let holdingStability: number | null = null;
  let pathEfficiency: number | null = null;
  let movementControl: number | null = null;
  let motionScore: number | null = null;

  if (hasSufficientData) {
    movementSmoothness = computeMovementSmoothness(
      input.samples,
      safeCanvasW,
      safeCanvasH
    );
    holdingStability = computeHoldingStability(
      input.samples,
      safeCanvasW,
      safeCanvasH
    );

    // D. Path Efficiency [0, 1] with zero-distance safety
    if (directDistancePx < 12) {
      pathEfficiency =
        actualPathLengthPx <= 24 ? 1 : clamp01(24 / Math.max(1, actualPathLengthPx));
    } else if (actualPathLengthPx <= 1) {
      pathEfficiency = 0;
    } else {
      // Compare actual movement path to straight pickup->target distance (safe capped at 1.0)
      pathEfficiency = clamp01(directDistancePx / actualPathLengthPx);
    }

    if (movementSmoothness !== null && pathEfficiency !== null) {
      movementControl = clamp01(0.5 * movementSmoothness + 0.5 * pathEfficiency);
    }

    if (holdingStability !== null && movementControl !== null) {
      motionScore = clamp01(
        0.3 * targetAccuracy +
          0.25 * holdingStability +
          0.25 * movementControl +
          0.2 * timeEfficiency
      );
    }
  }

  const finalHasSufficientData = hasSufficientData && motionScore !== null;

  const metrics: AttemptMotionMetrics = {
    hasSufficientData: finalHasSufficientData,
    sampleCount: input.samples.length,
    targetAccuracy,
    movementSmoothness,
    holdingStability,
    pathEfficiency,
    movementControl,
    timeEfficiency,
    motionScore,
    positionalErrorPx: Math.round(positionalErrorPx),
    rotationErrorDeg: Math.round(rotationErrorDeg),
    actualPathLengthPx: Math.round(actualPathLengthPx),
    directDistancePx: Math.round(directDistancePx),
  };

  const recording: MovementRecording = {
    sessionId: input.sessionId,
    attemptId: input.attemptId,
    pieceId: input.pieceId,
    timestamp: input.timestamp,
    trackingSource: input.trackingSource,
    pickupPos: {
      x: Number(clamp01(input.pickupPx.x / safeCanvasW).toFixed(4)),
      y: Number(clamp01(input.pickupPx.y / safeCanvasH).toFixed(4)),
    },
    releasePos: {
      x: Number(clamp01(input.releasePx.x / safeCanvasW).toFixed(4)),
      y: Number(clamp01(input.releasePx.y / safeCanvasH).toFixed(4)),
    },
    targetPos: {
      x: Number(clamp01(input.targetPx.x / safeCanvasW).toFixed(4)),
      y: Number(clamp01(input.targetPx.y / safeCanvasH).toFixed(4)),
    },
    trajectory: downsampleTrajectory(input.samples),
    placementResult: input.success ? 'success' : 'miss',
    rotation: {
      initialDeg: Number(safeFinite(input.initialRotationDeg, 0).toFixed(1)),
      finalDeg: Number(safeFinite(input.finalRotationDeg, 0).toFixed(1)),
      targetDeg: Number(safeFinite(input.targetRotationDeg, 0).toFixed(1)),
      errorDeg: Number(rotationErrorDeg.toFixed(1)),
      rotationEvents: Math.max(0, Math.round(safeFinite(input.rotationEvents, 0))),
    },
    metrics,
  };

  const feedback = buildPlayerFeedback(
    metrics,
    input.success,
    input.priorHoldingStabilityAvg
  );

  return {
    metrics,
    recording,
    feedbackAr: feedback.ar,
    feedbackEn: feedback.en,
  };
}
