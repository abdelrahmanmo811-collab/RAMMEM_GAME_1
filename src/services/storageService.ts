import type {
  AdaptiveAdjustmentLog,
  AttemptRecord,
  ControlMode,
  DifficultyLevel,
  GameSettings,
  MovementRecording,
  PieceId,
  SessionEventCounters,
  SessionRecord,
  TrainingExerciseRun,
  TrainingSkillId,
  TrainingStoreState,
} from '../types/game';

const SESSIONS_KEY = 'rammem_sessions_v1';
const SETTINGS_KEY = 'rammem_settings_v1';
const TRAINING_KEY = 'rammem_training_v1';
const MAX_TRAINING_HISTORY = 50;

const VALID_SKILLS: Set<TrainingSkillId> = new Set([
  'target_accuracy',
  'holding_stability',
  'smooth_movement',
  'path_efficiency',
  'pinch_control',
]);

const VALID_PIECE_IDS: Set<PieceId> = new Set([
  'forehead',
  'left_eye',
  'right_eye',
  'nose',
  'cheeks',
  'lower_face',
]);

const VALID_DIFFICULTIES: Set<DifficultyLevel> = new Set([
  'assisted',
  'balanced',
  'precision',
  'master',
]);

const DEFAULT_SETTINGS: GameSettings = {
  language: 'ar',
  voiceEnabled: true,
  sfxEnabled: true,
  musicEnabled: true,
  wristRotationEnabled: true,
  preferredControlMode: 'camera',
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isValidControlMode(v: unknown): v is ControlMode {
  return v === 'camera' || v === 'mouse';
}

function isValidPieceId(v: unknown): v is PieceId {
  return typeof v === 'string' && VALID_PIECE_IDS.has(v as PieceId);
}

function isValidDifficulty(v: unknown): v is DifficultyLevel {
  return typeof v === 'string' && VALID_DIFFICULTIES.has(v as DifficultyLevel);
}

function normalizeFiniteNonNegative(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : fallback;
}

function normalizeFiniteClamped(
  v: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(min, Math.min(max, v))
    : fallback;
}

function normalizeFiniteNullableUnit(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(0, Math.min(1, v))
    : null;
}

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      return { ...DEFAULT_SETTINGS };
    }
    return {
      language:
        parsed.language === 'ar' || parsed.language === 'en'
          ? parsed.language
          : DEFAULT_SETTINGS.language,
      voiceEnabled:
        typeof parsed.voiceEnabled === 'boolean'
          ? parsed.voiceEnabled
          : DEFAULT_SETTINGS.voiceEnabled,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean'
          ? parsed.sfxEnabled
          : DEFAULT_SETTINGS.sfxEnabled,
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : DEFAULT_SETTINGS.musicEnabled,
      wristRotationEnabled:
        typeof parsed.wristRotationEnabled === 'boolean'
          ? parsed.wristRotationEnabled
          : DEFAULT_SETTINGS.wristRotationEnabled,
      preferredControlMode: isValidControlMode(parsed.preferredControlMode)
        ? parsed.preferredControlMode
        : DEFAULT_SETTINGS.preferredControlMode,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors safely
  }
}

function normalizeRecording(
  raw: unknown,
  fallbackPieceId: PieceId
): MovementRecording | undefined {
  if (!isPlainObject(raw)) return undefined;
  const pieceId = isValidPieceId(raw.pieceId) ? raw.pieceId : fallbackPieceId;
  const trackingSource: ControlMode = isValidControlMode(raw.trackingSource)
    ? raw.trackingSource
    : 'mouse';
  const placementResult = raw.placementResult === 'success' ? 'success' : 'miss';
  const rawMetrics = isPlainObject(raw.metrics) ? raw.metrics : {};
  const rawRotation = isPlainObject(raw.rotation) ? raw.rotation : {};
  const rawTrajectory = Array.isArray(raw.trajectory) ? raw.trajectory : [];

  return {
    sessionId: typeof raw.sessionId === 'string' ? raw.sessionId : '',
    attemptId: typeof raw.attemptId === 'string' ? raw.attemptId : '',
    pieceId,
    timestamp: normalizeFiniteNonNegative(raw.timestamp, 0),
    trackingSource,
    pickupPos: isPlainObject(raw.pickupPos)
      ? {
          x: normalizeFiniteClamped(raw.pickupPos.x, -0.5, 1.5, -1),
          y: normalizeFiniteClamped(raw.pickupPos.y, -0.5, 1.5, -1),
        }
      : { x: -1, y: -1 },
    releasePos: isPlainObject(raw.releasePos)
      ? {
          x: normalizeFiniteClamped(raw.releasePos.x, -0.5, 1.5, -1),
          y: normalizeFiniteClamped(raw.releasePos.y, -0.5, 1.5, -1),
        }
      : { x: -1, y: -1 },
    targetPos: isPlainObject(raw.targetPos)
      ? {
          x: normalizeFiniteClamped(raw.targetPos.x, -0.5, 1.5, -1),
          y: normalizeFiniteClamped(raw.targetPos.y, -0.5, 1.5, -1),
        }
      : { x: -1, y: -1 },
    trajectory: rawTrajectory.filter((pt): pt is MovementRecording['trajectory'][number] =>
      isPlainObject(pt)
    ),
    placementResult,
    rotation: {
      initialDeg:
        typeof rawRotation.initialDeg === 'number' &&
        Number.isFinite(rawRotation.initialDeg)
          ? rawRotation.initialDeg
          : 0,
      finalDeg:
        typeof rawRotation.finalDeg === 'number' &&
        Number.isFinite(rawRotation.finalDeg)
          ? rawRotation.finalDeg
          : 0,
      targetDeg:
        typeof rawRotation.targetDeg === 'number' &&
        Number.isFinite(rawRotation.targetDeg)
          ? rawRotation.targetDeg
          : 0,
      errorDeg: normalizeFiniteNonNegative(rawRotation.errorDeg, 0),
      rotationEvents: normalizeFiniteNonNegative(rawRotation.rotationEvents, 0),
    },
    metrics: {
      hasSufficientData: Boolean(rawMetrics.hasSufficientData),
      sampleCount: normalizeFiniteNonNegative(rawMetrics.sampleCount, 0),
      targetAccuracy: normalizeFiniteClamped(rawMetrics.targetAccuracy, 0, 1, 0),
      movementSmoothness: normalizeFiniteNullableUnit(
        rawMetrics.movementSmoothness
      ),
      holdingStability: normalizeFiniteNullableUnit(rawMetrics.holdingStability),
      pathEfficiency: normalizeFiniteNullableUnit(rawMetrics.pathEfficiency),
      movementControl: normalizeFiniteNullableUnit(rawMetrics.movementControl),
      timeEfficiency: normalizeFiniteClamped(rawMetrics.timeEfficiency, 0, 1, 0),
      motionScore: normalizeFiniteNullableUnit(rawMetrics.motionScore),
      positionalErrorPx: normalizeFiniteNonNegative(rawMetrics.positionalErrorPx, 0),
      rotationErrorDeg: normalizeFiniteNonNegative(rawMetrics.rotationErrorDeg, 0),
      actualPathLengthPx: normalizeFiniteNonNegative(
        rawMetrics.actualPathLengthPx,
        0
      ),
      directDistancePx: normalizeFiniteNonNegative(rawMetrics.directDistancePx, 0),
    },
  };
}

function normalizeAttemptRecord(raw: unknown): AttemptRecord | null {
  if (!isPlainObject(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    raw.id.trim().length === 0 ||
    !isValidPieceId(raw.pieceId) ||
    typeof raw.timestamp !== 'number' ||
    !Number.isFinite(raw.timestamp)
  ) {
    return null;
  }

  let difficultyLevel: DifficultyLevel = 'balanced';
  if (raw.difficultyLevel !== undefined) {
    if (!isValidDifficulty(raw.difficultyLevel)) {
      return null;
    }
    difficultyLevel = raw.difficultyLevel;
  }

  const pieceId = raw.pieceId;
  const recording = normalizeRecording(raw.recording, pieceId);

  return {
    id: raw.id,
    pieceId,
    timestamp: raw.timestamp,
    success: Boolean(raw.success),
    ...(isValidControlMode(raw.trackingSource)
      ? { trackingSource: raw.trackingSource }
      : {}),
    ...(typeof raw.hasSufficientData === 'boolean'
      ? { hasSufficientData: raw.hasSufficientData }
      : {}),
    accuracy: normalizeFiniteClamped(raw.accuracy, 0, 1, 0),
    stability: normalizeFiniteNullableUnit(raw.stability),
    ...(raw.movementSmoothness !== undefined
      ? { movementSmoothness: normalizeFiniteNullableUnit(raw.movementSmoothness) }
      : {}),
    ...(raw.pathEfficiency !== undefined
      ? { pathEfficiency: normalizeFiniteNullableUnit(raw.pathEfficiency) }
      : {}),
    movementControl: normalizeFiniteNullableUnit(raw.movementControl),
    timeEfficiency: normalizeFiniteClamped(raw.timeEfficiency, 0, 1, 0),
    compositeScore: normalizeFiniteNullableUnit(raw.compositeScore),
    durationMs: normalizeFiniteNonNegative(raw.durationMs, 0),
    distanceErrorPx: normalizeFiniteNonNegative(raw.distanceErrorPx, 0),
    ...(raw.rotationErrorDeg !== undefined
      ? { rotationErrorDeg: normalizeFiniteNonNegative(raw.rotationErrorDeg, 0) }
      : {}),
    ...(raw.rotationAttempts !== undefined
      ? { rotationAttempts: normalizeFiniteNonNegative(raw.rotationAttempts, 0) }
      : {}),
    difficultyLevel,
    ...(typeof raw.feedbackAr === 'string' ? { feedbackAr: raw.feedbackAr } : {}),
    ...(typeof raw.feedbackEn === 'string' ? { feedbackEn: raw.feedbackEn } : {}),
    ...(recording ? { recording } : {}),
  };
}

function normalizeAdjustmentLog(raw: unknown): AdaptiveAdjustmentLog | null {
  if (!isPlainObject(raw)) return null;
  if (!isValidDifficulty(raw.previousLevel) || !isValidDifficulty(raw.newLevel)) {
    return null;
  }
  return {
    timestamp: normalizeFiniteNonNegative(raw.timestamp, 0),
    attemptIndex: normalizeFiniteNonNegative(raw.attemptIndex, 0),
    previousLevel: raw.previousLevel,
    newLevel: raw.newLevel,
    score: normalizeFiniteClamped(raw.score, 0, 1, 0),
    reasonAr: typeof raw.reasonAr === 'string' ? raw.reasonAr : '',
    reasonEn: typeof raw.reasonEn === 'string' ? raw.reasonEn : '',
  };
}

function normalizeEventCounters(raw: unknown): SessionEventCounters | undefined {
  if (!isPlainObject(raw)) return undefined;
  return {
    grabAttempts: normalizeFiniteNonNegative(raw.grabAttempts, 0),
    successfulGrabs: normalizeFiniteNonNegative(raw.successfulGrabs, 0),
    failedGrabs: normalizeFiniteNonNegative(raw.failedGrabs, 0),
    successfulPlacements: normalizeFiniteNonNegative(raw.successfulPlacements, 0),
    incorrectPlacements: normalizeFiniteNonNegative(raw.incorrectPlacements, 0),
    rotationAttempts: normalizeFiniteNonNegative(raw.rotationAttempts, 0),
    totalHoldTimeMs: normalizeFiniteNonNegative(raw.totalHoldTimeMs, 0),
  };
}

function normalizeSessionRecord(raw: unknown): SessionRecord | null {
  if (!isPlainObject(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    raw.id.trim().length === 0 ||
    typeof raw.startedAt !== 'number' ||
    !Number.isFinite(raw.startedAt) ||
    typeof raw.endedAt !== 'number' ||
    !Number.isFinite(raw.endedAt) ||
    !isValidDifficulty(raw.finalDifficulty)
  ) {
    return null;
  }

  const attempts = Array.isArray(raw.attempts)
    ? raw.attempts
        .map(normalizeAttemptRecord)
        .filter((item): item is AttemptRecord => item !== null)
    : [];

  const difficultyHistory = Array.isArray(raw.difficultyHistory)
    ? raw.difficultyHistory
        .map(normalizeAdjustmentLog)
        .filter((item): item is AdaptiveAdjustmentLog => item !== null)
    : [];

  const eventCounters = normalizeEventCounters(raw.eventCounters);

  return {
    id: raw.id,
    startedAt: raw.startedAt,
    endedAt: raw.endedAt,
    durationMs: normalizeFiniteNonNegative(
      raw.durationMs,
      Math.max(0, raw.endedAt - raw.startedAt)
    ),
    controlMode: isValidControlMode(raw.controlMode) ? raw.controlMode : 'camera',
    completedPieces: normalizeFiniteNonNegative(raw.completedPieces, 0),
    totalPieces:
      typeof raw.totalPieces === 'number' && Number.isFinite(raw.totalPieces)
        ? Math.max(1, raw.totalPieces)
        : 6,
    totalAttempts: normalizeFiniteNonNegative(raw.totalAttempts, attempts.length),
    successfulAttempts: normalizeFiniteNonNegative(
      raw.successfulAttempts,
      attempts.filter((a) => a.success).length
    ),
    accuracyPercent: normalizeFiniteClamped(raw.accuracyPercent, 0, 100, 0),
    averagePlacementTimeMs: normalizeFiniteNonNegative(
      raw.averagePlacementTimeMs,
      0
    ),
    stabilityScorePercent: normalizeFiniteClamped(
      raw.stabilityScorePercent,
      0,
      100,
      0
    ),
    motionPerformancePercent:
      raw.motionPerformancePercent !== undefined
        ? normalizeFiniteNullable(raw.motionPerformancePercent)
        : null,
    smoothnessPercent:
      raw.smoothnessPercent !== undefined
        ? normalizeFiniteNullable(raw.smoothnessPercent)
        : null,
    pathEfficiencyPercent:
      raw.pathEfficiencyPercent !== undefined
        ? normalizeFiniteNullable(raw.pathEfficiencyPercent)
        : null,
    ...(eventCounters ? { eventCounters } : {}),
    finalDifficulty: raw.finalDifficulty,
    attempts,
    difficultyHistory,
  };
}

export function loadSessions(): SessionRecord[] {
  try {
    const raw = window.localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeSessionRecord)
      .filter((item): item is SessionRecord => item !== null);
  } catch {
    return [];
  }
}

export function saveSessionRecord(session: SessionRecord): SessionRecord[] {
  const existing = loadSessions();
  const idx = existing.findIndex((s) => s.id === session.id);
  const updated =
    idx >= 0
      ? existing.map((s, i) => (i === idx ? session : s))
      : [session, ...existing].slice(0, 20);

  try {
    window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
  } catch {
    // If LocalStorage approaches quota due to replay trajectories, trim older replay arrays first
    try {
      const compacted = updated.map((s, sIdx) =>
        sIdx === 0
          ? s
          : {
              ...s,
              attempts: s.attempts.map((a) => ({
                ...a,
                recording: a.recording
                  ? { ...a.recording, trajectory: a.recording.trajectory.slice(0, 20) }
                  : undefined,
              })),
            }
      );
      window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(compacted.slice(0, 12)));
    } catch {
      // Ignore unrecoverable storage quota errors safely
    }
  }
  return updated;
}

export function clearAllSessions(): void {
  try {
    window.localStorage.removeItem(SESSIONS_KEY);
  } catch {
    // Ignore storage errors
  }
}

function normalizeFiniteNullable(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function normalizeTrainingRun(raw: unknown): TrainingExerciseRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<TrainingExerciseRun>;
  if (
    typeof r.id !== 'string' ||
    !r.skillId ||
    !VALID_SKILLS.has(r.skillId) ||
    typeof r.startedAt !== 'number' ||
    !Number.isFinite(r.startedAt) ||
    typeof r.endedAt !== 'number' ||
    !Number.isFinite(r.endedAt)
  ) {
    return null;
  }

  const m = r.metrics;
  if (!m || typeof m !== 'object') return null;

  return {
    id: r.id,
    skillId: r.skillId,
    difficulty:
      r.difficulty === 'foundational' ||
      r.difficulty === 'standard' ||
      r.difficulty === 'focused'
        ? r.difficulty
        : 'standard',
    startedAt: r.startedAt,
    endedAt: r.endedAt,
    durationMs:
      typeof r.durationMs === 'number' && Number.isFinite(r.durationMs)
        ? Math.max(0, r.durationMs)
        : Math.max(0, r.endedAt - r.startedAt),
    trackingSource: r.trackingSource === 'camera' ? 'camera' : 'mouse',
    completed: Boolean(r.completed),
    exitedEarly: Boolean(r.exitedEarly),
    repsCompleted:
      typeof r.repsCompleted === 'number' && Number.isFinite(r.repsCompleted)
        ? Math.max(0, r.repsCompleted)
        : 0,
    repsTarget:
      typeof r.repsTarget === 'number' && Number.isFinite(r.repsTarget)
        ? Math.max(1, r.repsTarget)
        : 1,
    metrics: {
      hasSufficientData: Boolean(m.hasSufficientData),
      primaryScore: normalizeFiniteNullable(m.primaryScore),
      targetAccuracy: normalizeFiniteNullable(m.targetAccuracy),
      holdingStability: normalizeFiniteNullable(m.holdingStability),
      movementSmoothness: normalizeFiniteNullable(m.movementSmoothness),
      pathEfficiency: normalizeFiniteNullable(m.pathEfficiency),
      pinchReliability: normalizeFiniteNullable(m.pinchReliability),
      averageRepTimeMs: normalizeFiniteNullable(m.averageRepTimeMs),
      repsCompleted:
        typeof m.repsCompleted === 'number' && Number.isFinite(m.repsCompleted)
          ? Math.max(0, m.repsCompleted)
          : 0,
      repsTarget:
        typeof m.repsTarget === 'number' && Number.isFinite(m.repsTarget)
          ? Math.max(1, m.repsTarget)
          : 1,
      ...(m.gestureModeUsed === 'legacy_pinch' || m.gestureModeUsed === 'full_hand'
        ? { gestureModeUsed: m.gestureModeUsed }
        : {}),
    },
    basedOnRecommendationId:
      typeof r.basedOnRecommendationId === 'string'
        ? r.basedOnRecommendationId
        : undefined,
    feedbackAr: typeof r.feedbackAr === 'string' ? r.feedbackAr : '',
    feedbackEn: typeof r.feedbackEn === 'string' ? r.feedbackEn : '',
  };
}

export function loadTrainingState(): TrainingStoreState {
  try {
    const raw = window.localStorage.getItem(TRAINING_KEY);
    if (!raw) return { version: 1, history: [] };
    const parsed = JSON.parse(raw) as Partial<TrainingStoreState> | unknown[];
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray(parsed.history)
        ? parsed.history
        : [];
    const normalized = list
      .map(normalizeTrainingRun)
      .filter((item): item is TrainingExerciseRun => item !== null)
      .slice(0, MAX_TRAINING_HISTORY);
    return { version: 1, history: normalized };
  } catch {
    return { version: 1, history: [] };
  }
}

export function saveTrainingRun(run: TrainingExerciseRun): TrainingExerciseRun[] {
  const state = loadTrainingState();
  const idx = state.history.findIndex((item) => item.id === run.id);
  const updated =
    idx >= 0
      ? state.history.map((item, i) => (i === idx ? run : item))
      : [run, ...state.history].slice(0, MAX_TRAINING_HISTORY);

  const nextState: TrainingStoreState = { version: 1, history: updated };
  try {
    window.localStorage.setItem(TRAINING_KEY, JSON.stringify(nextState));
  } catch {
    try {
      const trimmed: TrainingStoreState = {
        version: 1,
        history: updated.slice(0, 20),
      };
      window.localStorage.setItem(TRAINING_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota errors safely
    }
  }
  return updated;
}

export function clearTrainingHistory(): void {
  try {
    window.localStorage.removeItem(TRAINING_KEY);
  } catch {
    // Ignore storage errors
  }
}
