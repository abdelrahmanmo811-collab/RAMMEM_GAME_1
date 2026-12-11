import type {
  AdaptiveAdjustmentLog,
  AdaptiveParams,
  AttemptRecord,
  ControlMode,
  DifficultyLevel,
  MotionTrajectorySample,
  PieceId,
  Point2D,
} from '../types/game';
import { analyzeAttemptMotion } from './motionIntelligenceService';

const DIFFICULTY_PRESETS: Record<DifficultyLevel, AdaptiveParams> = {
  assisted: {
    level: 'assisted',
    snapTolerancePx: 74,
    rotationToleranceDeg: 28,
    pieceScale: 1.08,
    guidanceOpacity: 0.78,
    magnetStrength: 0.35,
  },
  balanced: {
    level: 'balanced',
    snapTolerancePx: 54,
    rotationToleranceDeg: 20,
    pieceScale: 1.0,
    guidanceOpacity: 0.45,
    magnetStrength: 0.18,
  },
  precision: {
    level: 'precision',
    snapTolerancePx: 40,
    rotationToleranceDeg: 14,
    pieceScale: 0.96,
    guidanceOpacity: 0.24,
    magnetStrength: 0.08,
  },
  master: {
    level: 'master',
    snapTolerancePx: 29,
    rotationToleranceDeg: 10,
    pieceScale: 0.92,
    guidanceOpacity: 0.12,
    magnetStrength: 0,
  },
};

const LEVEL_ORDER: DifficultyLevel[] = ['assisted', 'balanced', 'precision', 'master'];

export interface AttemptEvaluationInput {
  sessionId: string;
  pieceId: PieceId;
  trackingSource: ControlMode;
  success: boolean;
  canvasWidth: number;
  canvasHeight: number;
  pickupPx: Point2D;
  releasePx: Point2D;
  targetPx: Point2D;
  initialRotationDeg: number;
  finalRotationDeg: number;
  targetRotationDeg: number;
  rotationErrorDeg: number;
  rotationEvents: number;
  durationMs: number;
  samples: MotionTrajectorySample[];
}

export interface AdaptiveEvaluationResult {
  attempt: AttemptRecord;
  params: AdaptiveParams;
  adjustment: AdaptiveAdjustmentLog | null;
}

export class AdaptiveAIEngine {
  private currentLevel: DifficultyLevel = 'balanced';
  private attempts: AttemptRecord[] = [];
  private adjustmentLog: AdaptiveAdjustmentLog[] = [];
  private consecutiveSuccesses = 0;
  private consecutiveFailures = 0;

  public reset(initialLevel: DifficultyLevel = 'balanced'): void {
    this.currentLevel = initialLevel;
    this.attempts = [];
    this.adjustmentLog = [];
    this.consecutiveSuccesses = 0;
    this.consecutiveFailures = 0;
  }

  public getParams(): AdaptiveParams {
    return { ...DIFFICULTY_PRESETS[this.currentLevel] };
  }

  public getAttempts(): AttemptRecord[] {
    return [...this.attempts];
  }

  public getAdjustmentLog(): AdaptiveAdjustmentLog[] {
    return [...this.adjustmentLog];
  }

  /**
   * Evaluates an attempt through MotionIntelligenceService using the preserved weighted formula:
   *   Score = 0.30 * TargetAccuracy + 0.25 * HoldingStability + 0.25 * MovementControl + 0.20 * TimeEfficiency
   * Avoids duplicate scoring systems and handles insufficient tracking data safely.
   */
  public evaluateAttempt(input: AttemptEvaluationInput): AdaptiveEvaluationResult {
    const activeParams = DIFFICULTY_PRESETS[this.currentLevel];
    const timestamp = Date.now();
    const attemptId = `att_${timestamp}_${this.attempts.length + 1}`;

    // Compute prior holding stability baseline from valid recorded attempts in this session
    const validStabilities = this.attempts
      .map((a) => a.stability)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const priorHoldingStabilityAvg =
      validStabilities.length >= 2
        ? validStabilities.reduce((s, v) => s + v, 0) / validStabilities.length
        : null;

    const motion = analyzeAttemptMotion({
      sessionId: input.sessionId,
      attemptId,
      pieceId: input.pieceId,
      timestamp,
      trackingSource: input.trackingSource,
      canvasWidth: input.canvasWidth,
      canvasHeight: input.canvasHeight,
      pickupPx: input.pickupPx,
      releasePx: input.releasePx,
      targetPx: input.targetPx,
      snapTolerancePx: activeParams.snapTolerancePx,
      initialRotationDeg: input.initialRotationDeg,
      finalRotationDeg: input.finalRotationDeg,
      targetRotationDeg: input.targetRotationDeg,
      rotationErrorDeg: input.rotationErrorDeg,
      rotationEvents: input.rotationEvents,
      durationMs: input.durationMs,
      success: input.success,
      samples: input.samples,
      priorHoldingStabilityAvg,
    });

    const attempt: AttemptRecord = {
      id: attemptId,
      pieceId: input.pieceId,
      timestamp,
      success: input.success,
      trackingSource: input.trackingSource,
      hasSufficientData: motion.metrics.hasSufficientData,
      accuracy: motion.metrics.targetAccuracy,
      stability: motion.metrics.holdingStability,
      movementSmoothness: motion.metrics.movementSmoothness,
      pathEfficiency: motion.metrics.pathEfficiency,
      movementControl: motion.metrics.movementControl,
      timeEfficiency: motion.metrics.timeEfficiency,
      compositeScore: motion.metrics.motionScore,
      durationMs: Math.round(Math.max(0, input.durationMs)),
      distanceErrorPx: motion.metrics.positionalErrorPx,
      rotationErrorDeg: motion.metrics.rotationErrorDeg,
      rotationAttempts: input.rotationEvents,
      difficultyLevel: this.currentLevel,
      feedbackAr: motion.feedbackAr,
      feedbackEn: motion.feedbackEn,
      recording: motion.recording,
    };

    this.attempts.push(attempt);

    if (input.success) {
      this.consecutiveSuccesses += 1;
      this.consecutiveFailures = 0;
    } else {
      this.consecutiveFailures += 1;
      this.consecutiveSuccesses = 0;
    }

    const adjustment = this.maybeAdaptDifficulty();

    return {
      attempt,
      params: this.getParams(),
      adjustment,
    };
  }

  private maybeAdaptDifficulty(): AdaptiveAdjustmentLog | null {
    const validRecent = this.attempts
      .filter((a) => a.compositeScore !== null)
      .slice(-3);
    const rollingScore =
      validRecent.length > 0
        ? validRecent.reduce((sum, a) => sum + (a.compositeScore ?? 0), 0) /
          validRecent.length
        : null;
    const currentIdx = LEVEL_ORDER.indexOf(this.currentLevel);

    // Step down assistance if player is struggling
    if (
      (this.consecutiveFailures >= 2 ||
        (validRecent.length >= 2 && rollingScore !== null && rollingScore < 0.48)) &&
      currentIdx > 0
    ) {
      const nextLevel = LEVEL_ORDER[currentIdx - 1];
      const latest = this.attempts[this.attempts.length - 1];
      const scorePct = rollingScore !== null ? (rollingScore * 100).toFixed(0) : '—';
      const reasonAr =
        this.consecutiveFailures >= 2
          ? `تم رصد ${this.consecutiveFailures} محاولات غير مكتملة متتالية — تم توسيع نطاق الالتقاط وإظهار دليل أوضح.`
          : `انخفض مؤشر الأداء الحركي إلى ${scorePct}% — تم تخفيف الدقة المطلوبة وزيادة التوجيه البصري.`;
      const reasonEn =
        this.consecutiveFailures >= 2
          ? `${this.consecutiveFailures} consecutive missed drops detected — widened snap tolerance and increased visual guides.`
          : `Rolling motion score eased to ${scorePct}% — increased snap tolerance and visual guidance.`;

      const log: AdaptiveAdjustmentLog = {
        timestamp: Date.now(),
        attemptIndex: this.attempts.length,
        previousLevel: this.currentLevel,
        newLevel: nextLevel,
        score: latest.compositeScore ?? latest.accuracy,
        reasonAr,
        reasonEn,
      };
      this.currentLevel = nextLevel;
      this.consecutiveFailures = 0;
      this.adjustmentLog.push(log);
      return log;
    }

    // Step up challenge gradually only when sufficient real motion data confirms strong performance
    if (
      this.consecutiveSuccesses >= 2 &&
      validRecent.length >= 2 &&
      rollingScore !== null &&
      rollingScore >= 0.72 &&
      currentIdx < LEVEL_ORDER.length - 1
    ) {
      const nextLevel = LEVEL_ORDER[currentIdx + 1];
      const latest = this.attempts[this.attempts.length - 1];
      const reasonAr = `حقق أداؤك الحركي ${(rollingScore * 100).toFixed(0)}% مع دقة وثبات مرتفعين — تم تقليل المساعدة ورفع دقة التطابق المطلوبة.`;
      const reasonEn = `Strong ${(rollingScore * 100).toFixed(0)}% motion performance & accuracy — tightened snap precision and reduced visual hints.`;

      const log: AdaptiveAdjustmentLog = {
        timestamp: Date.now(),
        attemptIndex: this.attempts.length,
        previousLevel: this.currentLevel,
        newLevel: nextLevel,
        score: latest.compositeScore ?? latest.accuracy,
        reasonAr,
        reasonEn,
      };
      this.currentLevel = nextLevel;
      this.consecutiveSuccesses = 0;
      this.adjustmentLog.push(log);
      return log;
    }

    return null;
  }
}
