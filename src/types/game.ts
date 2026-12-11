export type Language = 'ar' | 'en';

export type ScreenId =
  | 'menu'
  | 'intro'
  | 'calibration'
  | 'game'
  | 'dashboard'
  | 'victory'
  | 'training';

export type ControlMode = 'camera' | 'mouse';

export type DifficultyLevel = 'assisted' | 'balanced' | 'precision' | 'master';

export type PieceId =
  | 'forehead'
  | 'left_eye'
  | 'right_eye'
  | 'nose'
  | 'cheeks'
  | 'lower_face';

export type GestureState = 'idle' | 'pinching';

export interface Point2D {
  x: number;
  y: number;
}

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
  presence?: number;
}

export interface TrackingSnapshot {
  handDetected: boolean;
  handedness: 'Left' | 'Right' | null;
  landmarks: HandLandmarkPoint[];
  /** Normalized cursor position in [0, 1] mirrored horizontally for natural screen control */
  cursor: Point2D;
  /** Raw pinch ratio (thumb-index distance / palm scale) */
  pinchRatio: number;
  /** Stable hysteresis pinch state */
  gesture: GestureState;
  /** Smoothed wrist roll angle in degrees (-45..45) */
  wristAngleDeg: number;
  /** Movement jitter/stability index in [0, 1] where 1 is perfectly steady */
  stabilityScore: number;
  /** Estimated range of hand movement covered in [0, 1] */
  movementRange: number;
}

export interface PuzzlePieceState {
  id: PieceId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  rotationDeg: number;
  targetRotationDeg: number;
  width: number;
  height: number;
  placed: boolean;
  attempts: number;
  lastErrorFeedbackAt: number;
  placedAt?: number;
}

/**
 * Normalized trajectory frame captured during a drag attempt for Motion Intelligence
 * and future screen-independent Movement Replay.
 */
export interface MotionTrajectorySample {
  /** Elapsed milliseconds since piece grab (>= 0) */
  t: number;
  /** Normalized X coordinate in [0, 1] */
  x: number;
  /** Normalized Y coordinate in [0, 1] */
  y: number;
  /** Piece rotation in degrees at this timestamp */
  rotationDeg: number;
}

export interface AttemptMotionMetrics {
  /** True only when enough valid trajectory samples and duration exist */
  hasSufficientData: boolean;
  sampleCount: number;
  /** [0, 1] positional & rotational accuracy at release */
  targetAccuracy: number;
  /** [0, 1] trajectory smoothness (direction consistency, step regularity, low jerk); null if insufficient data */
  movementSmoothness: number | null;
  /** [0, 1] steadiness during holding & final placement settling; null if insufficient data */
  holdingStability: number | null;
  /** [0, 1] directness of path from pickup to target/release; null if insufficient data */
  pathEfficiency: number | null;
  /** [0, 1] combined movement control = mean(smoothness, pathEfficiency); null if insufficient data */
  movementControl: number | null;
  /** [0, 1] duration efficiency relative to par window */
  timeEfficiency: number;
  /** [0, 1] weighted Motion Performance Score; null when insufficient tracking data */
  motionScore: number | null;
  positionalErrorPx: number;
  rotationErrorDeg: number;
  actualPathLengthPx: number;
  directDistancePx: number;
}

export interface MovementRecording {
  sessionId: string;
  attemptId: string;
  pieceId: PieceId;
  timestamp: number;
  trackingSource: ControlMode;
  /** Normalized [0, 1] coordinates for cross-screen replay */
  pickupPos: Point2D;
  releasePos: Point2D;
  targetPos: Point2D;
  trajectory: MotionTrajectorySample[];
  placementResult: 'success' | 'miss';
  rotation: {
    initialDeg: number;
    finalDeg: number;
    targetDeg: number;
    errorDeg: number;
    rotationEvents: number;
  };
  metrics: AttemptMotionMetrics;
}

export interface SessionEventCounters {
  grabAttempts: number;
  successfulGrabs: number;
  failedGrabs: number;
  successfulPlacements: number;
  incorrectPlacements: number;
  rotationAttempts: number;
  totalHoldTimeMs: number;
}

export interface AttemptRecord {
  id: string;
  pieceId: PieceId;
  timestamp: number;
  success: boolean;
  trackingSource?: ControlMode;
  hasSufficientData?: boolean;
  /** Normalized [0, 1] positional/rotational proximity at drop */
  accuracy: number;
  /** Normalized [0, 1] holding stability (null when insufficient data; numeric fallback kept for legacy rows) */
  stability: number | null;
  /** Normalized [0, 1] movement smoothness */
  movementSmoothness?: number | null;
  /** Normalized [0, 1] path efficiency */
  pathEfficiency?: number | null;
  /** Normalized [0, 1] combined movement control */
  movementControl: number | null;
  /** Normalized [0, 1] speed relative to par time */
  timeEfficiency: number;
  /** Weighted adaptive formula score in [0, 1]; null when insufficient movement data */
  compositeScore: number | null;
  durationMs: number;
  distanceErrorPx: number;
  rotationErrorDeg?: number;
  rotationAttempts?: number;
  difficultyLevel: DifficultyLevel;
  feedbackAr?: string;
  feedbackEn?: string;
  recording?: MovementRecording;
}

export interface AdaptiveParams {
  level: DifficultyLevel;
  snapTolerancePx: number;
  rotationToleranceDeg: number;
  pieceScale: number;
  guidanceOpacity: number;
  magnetStrength: number;
}

export interface AdaptiveAdjustmentLog {
  timestamp: number;
  attemptIndex: number;
  previousLevel: DifficultyLevel;
  newLevel: DifficultyLevel;
  score: number;
  reasonAr: string;
  reasonEn: string;
}

export interface SessionRecord {
  id: string;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  controlMode: ControlMode;
  completedPieces: number;
  totalPieces: number;
  totalAttempts: number;
  successfulAttempts: number;
  accuracyPercent: number;
  averagePlacementTimeMs: number;
  stabilityScorePercent: number;
  /** Null when no attempt in the session had sufficient motion samples */
  motionPerformancePercent?: number | null;
  smoothnessPercent?: number | null;
  pathEfficiencyPercent?: number | null;
  eventCounters?: SessionEventCounters;
  finalDifficulty: DifficultyLevel;
  attempts: AttemptRecord[];
  difficultyHistory: AdaptiveAdjustmentLog[];
}

export interface GameSettings {
  language: Language;
  voiceEnabled: boolean;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  wristRotationEnabled: boolean;
  preferredControlMode: ControlMode;
}

export type TrainingSkillId =
  | 'target_accuracy'
  | 'holding_stability'
  | 'smooth_movement'
  | 'path_efficiency'
  | 'pinch_control';

export type TrainingDifficulty = 'foundational' | 'standard' | 'focused';

export type TrainingDataStatus = 'no_data' | 'insufficient_data' | 'ready';

export interface TrainingEvidenceMetric {
  skillId: TrainingSkillId;
  /** Real recorded average score in [0, 1], or null if evidence is insufficient */
  averageValue: number | null;
  validSampleCount: number;
  requiredSampleCount: number;
  hasSufficientData: boolean;
}

export interface TrainingWeakness {
  skillId: TrainingSkillId;
  severity: 'moderate' | 'high';
  confidence: 'low' | 'medium' | 'high';
  observedScorePct: number;
  thresholdPct: number;
  evidenceCount: number;
  explanationAr: string;
  explanationEn: string;
}

export interface TrainingRecommendation {
  id: string;
  skillId: TrainingSkillId;
  difficulty: TrainingDifficulty;
  priority: number;
  /** True only when derived from real detected player weakness/evidence */
  isPersonalized: boolean;
  titleAr: string;
  titleEn: string;
  objectiveAr: string;
  objectiveEn: string;
  instructionsAr: string;
  instructionsEn: string;
  repsTarget: number;
  suggestedDurationSec: number;
  successCriteriaAr: string;
  successCriteriaEn: string;
  reasonAr: string;
  reasonEn: string;
  evidenceSummaryAr: string;
  evidenceSummaryEn: string;
}

export interface TrainingExerciseMetrics {
  hasSufficientData: boolean;
  primaryScore: number | null;
  targetAccuracy: number | null;
  holdingStability: number | null;
  movementSmoothness: number | null;
  pathEfficiency: number | null;
  pinchReliability: number | null;
  averageRepTimeMs: number | null;
  repsCompleted: number;
  repsTarget: number;
  gestureModeUsed?: 'legacy_pinch' | 'full_hand';
}

export interface TrainingExerciseRun {
  id: string;
  skillId: TrainingSkillId;
  difficulty: TrainingDifficulty;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  trackingSource: ControlMode;
  completed: boolean;
  exitedEarly: boolean;
  repsCompleted: number;
  repsTarget: number;
  metrics: TrainingExerciseMetrics;
  basedOnRecommendationId?: string;
  feedbackAr: string;
  feedbackEn: string;
}

export interface TrainingProfile {
  dataStatus: TrainingDataStatus;
  campaignSessionsCount: number;
  validMotionAttemptsCount: number;
  grabEventsCount: number;
  completedTrainingCount: number;
  skillSnapshots: Record<TrainingSkillId, TrainingEvidenceMetric>;
  strengths: TrainingSkillId[];
  weaknesses: TrainingWeakness[];
  recommendations: TrainingRecommendation[];
  guidanceAr: string;
  guidanceEn: string;
}

export interface TrainingStoreState {
  version: 1;
  history: TrainingExerciseRun[];
}

