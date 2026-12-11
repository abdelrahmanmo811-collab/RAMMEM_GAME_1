/**
 * Lightweight, optional, non-biometric calibration profile for Full-Hand Gesture Intelligence.
 * Isolated from rammem_settings_v1, rammem_sessions_v1, and rammem_training_v1.
 * Never stores camera frames or user identifiers.
 */

export const FULL_HAND_CALIBRATION_KEY = 'rammem_full_hand_calibration_v1';

export interface FullHandCalibrationProfile {
  version: 1;
  neutralOpenFlexion: number | null;
  naturalGraspFlexion: number | null;
  neutralPalmRollDeg: number;
  typicalPalmScale: number | null;
  updatedAt: number;
}

const DEFAULT_CALIBRATION: FullHandCalibrationProfile = {
  version: 1,
  neutralOpenFlexion: null,
  naturalGraspFlexion: null,
  neutralPalmRollDeg: 0,
  typicalPalmScale: null,
  updatedAt: 0,
};

function sanitizeFiniteRange(
  val: unknown,
  min: number,
  max: number
): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Math.max(min, Math.min(max, val));
}

export function loadFullHandCalibration(): FullHandCalibrationProfile {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_CALIBRATION };
    }
    const raw = window.localStorage.getItem(FULL_HAND_CALIBRATION_KEY);
    if (!raw) return { ...DEFAULT_CALIBRATION };
    const parsed = JSON.parse(raw) as Partial<FullHandCalibrationProfile>;
    return {
      version: 1,
      neutralOpenFlexion: sanitizeFiniteRange(parsed.neutralOpenFlexion, 0, 0.55),
      naturalGraspFlexion: sanitizeFiniteRange(parsed.naturalGraspFlexion, 0.25, 0.95),
      neutralPalmRollDeg:
        sanitizeFiniteRange(parsed.neutralPalmRollDeg, -45, 45) ?? 0,
      typicalPalmScale: sanitizeFiniteRange(parsed.typicalPalmScale, 0.04, 0.65),
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : 0,
    };
  } catch {
    return { ...DEFAULT_CALIBRATION };
  }
}

export function saveFullHandCalibration(
  patch: Partial<Omit<FullHandCalibrationProfile, 'version'>>
): FullHandCalibrationProfile {
  const current = loadFullHandCalibration();
  const next: FullHandCalibrationProfile = {
    version: 1,
    neutralOpenFlexion:
      patch.neutralOpenFlexion !== undefined
        ? sanitizeFiniteRange(patch.neutralOpenFlexion, 0, 0.55)
        : current.neutralOpenFlexion,
    naturalGraspFlexion:
      patch.naturalGraspFlexion !== undefined
        ? sanitizeFiniteRange(patch.naturalGraspFlexion, 0.25, 0.95)
        : current.naturalGraspFlexion,
    neutralPalmRollDeg:
      patch.neutralPalmRollDeg !== undefined
        ? sanitizeFiniteRange(patch.neutralPalmRollDeg, -45, 45) ?? 0
        : current.neutralPalmRollDeg,
    typicalPalmScale:
      patch.typicalPalmScale !== undefined
        ? sanitizeFiniteRange(patch.typicalPalmScale, 0.04, 0.65)
        : current.typicalPalmScale,
    updatedAt: Date.now(),
  };

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(FULL_HAND_CALIBRATION_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota errors safely
  }
  return next;
}

export function resetFullHandCalibration(): FullHandCalibrationProfile {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(FULL_HAND_CALIBRATION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_CALIBRATION };
}
