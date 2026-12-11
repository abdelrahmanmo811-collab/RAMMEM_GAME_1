import type {
  GameSettings,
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

const DEFAULT_SETTINGS: GameSettings = {
  language: 'ar',
  voiceEnabled: true,
  sfxEnabled: true,
  musicEnabled: true,
  wristRotationEnabled: true,
  preferredControlMode: 'camera',
};

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors safely
  }
}

function normalizeSessionRecord(raw: SessionRecord): SessionRecord {
  return {
    ...raw,
    attempts: Array.isArray(raw.attempts) ? raw.attempts : [],
    difficultyHistory: Array.isArray(raw.difficultyHistory)
      ? raw.difficultyHistory
      : [],
    motionPerformancePercent:
      raw.motionPerformancePercent !== undefined
        ? raw.motionPerformancePercent
        : null,
    smoothnessPercent:
      raw.smoothnessPercent !== undefined ? raw.smoothnessPercent : null,
    pathEfficiencyPercent:
      raw.pathEfficiencyPercent !== undefined ? raw.pathEfficiencyPercent : null,
  };
}

export function loadSessions(): SessionRecord[] {
  try {
    const raw = window.localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as SessionRecord[]).map(normalizeSessionRecord);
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
