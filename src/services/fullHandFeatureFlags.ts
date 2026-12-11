/**
 * Feature Flags for Full-Hand Gesture Intelligence.
 * Five-finger fist-grab and open-palm-release is active by default.
 * Stored separately from user settings (rammem_settings_v1) and saved sessions.
 */

export const FULL_HAND_GESTURES_ENABLED_DEFAULT = true;
const DEV_FLAGS_STORAGE_KEY = 'rammem_dev_flags_v1';

interface DevFlagsState {
  fullHandGesturesEnabled: boolean;
}

const listeners = new Set<(enabled: boolean) => void>();
let inMemoryOverride: boolean | null = null;

function readDevFlags(): DevFlagsState {
  try {
    if (typeof window === 'undefined') {
      return {
        fullHandGesturesEnabled:
          inMemoryOverride ?? FULL_HAND_GESTURES_ENABLED_DEFAULT,
      };
    }
    const params = new URLSearchParams(window.location.search);
    const urlOverride = params.get('fullHand');
    if (urlOverride === '1' || urlOverride === 'true') {
      return { fullHandGesturesEnabled: true };
    }
    if (urlOverride === '0' || urlOverride === 'false') {
      return { fullHandGesturesEnabled: false };
    }
    const raw = window.localStorage.getItem(DEV_FLAGS_STORAGE_KEY);
    if (!raw) {
      return {
        fullHandGesturesEnabled:
          inMemoryOverride ?? FULL_HAND_GESTURES_ENABLED_DEFAULT,
      };
    }
    const parsed = JSON.parse(raw) as Partial<DevFlagsState>;
    return {
      fullHandGesturesEnabled:
        typeof parsed.fullHandGesturesEnabled === 'boolean'
          ? parsed.fullHandGesturesEnabled
          : FULL_HAND_GESTURES_ENABLED_DEFAULT,
    };
  } catch {
    return {
      fullHandGesturesEnabled:
        inMemoryOverride ?? FULL_HAND_GESTURES_ENABLED_DEFAULT,
    };
  }
}

export function isFullHandGesturesEnabled(): boolean {
  return readDevFlags().fullHandGesturesEnabled;
}

export function setFullHandGesturesEnabled(enabled: boolean): boolean {
  const next = Boolean(enabled);
  inMemoryOverride = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        DEV_FLAGS_STORAGE_KEY,
        JSON.stringify({ fullHandGesturesEnabled: next })
      );
    }
  } catch {
    // Ignore storage quota errors safely
  }
  listeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // Ignore subscriber errors safely
    }
  });
  return next;
}

export function resetFullHandFeatureFlags(): void {
  inMemoryOverride = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(DEV_FLAGS_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  listeners.forEach((cb) => {
    try {
      cb(FULL_HAND_GESTURES_ENABLED_DEFAULT);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function onFullHandFlagChange(cb: (enabled: boolean) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

const DIAG_STORAGE_KEY = 'rammem_gesture_diagnostics_v1';
const diagListeners = new Set<(enabled: boolean) => void>();
let inMemoryDiagOverride: boolean | null = null;

export function isGestureDiagnosticsEnabled(): boolean {
  try {
    if (typeof window === 'undefined') {
      return inMemoryDiagOverride ?? false;
    }
    const params = new URLSearchParams(window.location.search);
    const urlDiag = params.get('diagnostics');
    if (urlDiag === '1' || urlDiag === 'true') return true;
    if (urlDiag === '0' || urlDiag === 'false') return false;
    if (params.get('devSandbox') === '1') return true;
    if (inMemoryDiagOverride !== null) return inMemoryDiagOverride;
    const raw = window.localStorage.getItem(DIAG_STORAGE_KEY);
    if (!raw) return false;
    return raw === '1' || raw === 'true';
  } catch {
    return inMemoryDiagOverride ?? false;
  }
}

export function setGestureDiagnosticsEnabled(enabled: boolean): boolean {
  const next = Boolean(enabled);
  inMemoryDiagOverride = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(DIAG_STORAGE_KEY, next ? '1' : '0');
    }
  } catch {
    // Ignore storage quota errors safely
  }
  diagListeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // Ignore subscriber errors
    }
  });
  return next;
}

export function onGestureDiagnosticsChange(
  cb: (enabled: boolean) => void
): () => void {
  diagListeners.add(cb);
  return () => {
    diagListeners.delete(cb);
  };
}
