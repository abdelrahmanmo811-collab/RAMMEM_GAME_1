import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { HandLandmarkPoint } from '../types/game';

export type HandTrackingDelegate = 'GPU' | 'CPU';
export type HandTrackingRecoveryState =
  | 'idle'
  | 'recovering'
  | 'cpu_fallback'
  | 'unavailable';

export interface HandTrackingRuntimeMetrics {
  cameraFps: number;
  trackingFps: number;
  inferenceTimeMs: number;
  inferenceAvgMs: number;
  skippedDuplicateFrames: number;
  droppedOrStaleFrames: number;
  totalFramesProcessed: number;
  delegate?: HandTrackingDelegate;
  consecutiveFailures?: number;
  totalInferenceFailures?: number;
  lastInferenceError?: string | null;
  recoveryState?: HandTrackingRecoveryState;
}

export interface HandDetectionFrame {
  landmarks: HandLandmarkPoint[];
  handedness: 'Left' | 'Right' | null;
  worldLandmarks?: HandLandmarkPoint[];
  handednessScore?: number | null;
  timestampMs?: number;
  metrics?: HandTrackingRuntimeMetrics;
}

const CONSECUTIVE_FAILURE_RECOVERY_THRESHOLD = 5;

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err.length > 0) return err;
  try {
    return String(err);
  } catch {
    return 'Unknown error';
  }
}

export class HandTrackingService {
  private landmarker: HandLandmarker | null = null;
  private initPromise: Promise<HandLandmarker> | null = null;
  private visionPromise: Promise<
    Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>
  > | null = null;
  private recoveryPromise: Promise<void> | null = null;

  private currentDelegate: HandTrackingDelegate = 'GPU';
  private recoveryState: HandTrackingRecoveryState = 'idle';
  private cpuFallbackAttemptedForCycle = false;

  private lastVideoElement: HTMLVideoElement | null = null;
  private lastVideoTime = -1;
  private lastFrameTimestampMs = 0;

  // Dedicated MediaPipe graph monotonic timestamp; NEVER reset by resetVideoClock()
  private lastSubmittedTimestampMs: number | null = null;
  private minNextTimestampMs = 0;

  private smoothedFrameDeltaMs = 33.33;
  private smoothedInferenceMs = 0;
  private lastInferenceMs = 0;
  private skippedDuplicateFrames = 0;
  private droppedOrStaleFrames = 0;
  private totalFramesProcessed = 0;

  private consecutiveInferenceFailures = 0;
  private totalInferenceFailures = 0;
  private lastInferenceError: string | null = null;
  private lastLoggedErrorKey: string | null = null;

  public isReady(): boolean {
    return this.landmarker !== null && this.recoveryPromise === null;
  }

  public getMetrics(): HandTrackingRuntimeMetrics {
    const trackingFps =
      this.totalFramesProcessed >= 2 && this.smoothedFrameDeltaMs > 0
        ? Math.min(120, 1000 / this.smoothedFrameDeltaMs)
        : 0;
    return {
      cameraFps: trackingFps,
      trackingFps,
      inferenceTimeMs: this.lastInferenceMs,
      inferenceAvgMs: this.smoothedInferenceMs,
      skippedDuplicateFrames: this.skippedDuplicateFrames,
      droppedOrStaleFrames: this.droppedOrStaleFrames,
      totalFramesProcessed: this.totalFramesProcessed,
      delegate: this.currentDelegate,
      consecutiveFailures: this.consecutiveInferenceFailures,
      totalInferenceFailures: this.totalInferenceFailures,
      lastInferenceError: this.lastInferenceError,
      recoveryState: this.recoveryState,
    };
  }

  private async getVisionFileset() {
    if (!this.visionPromise) {
      this.visionPromise = FilesetResolver.forVisionTasks(
        '/mediapipe/wasm'
      ).catch((err) => {
        this.visionPromise = null;
        throw err;
      });
    }
    return this.visionPromise;
  }

  private async createLandmarker(
    delegate: HandTrackingDelegate
  ): Promise<HandLandmarker> {
    const vision = await this.getVisionFileset();
    return HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: '/mediapipe/hand_landmarker.task',
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }

  private disposeLandmarkerSafe(): void {
    const old = this.landmarker;
    this.landmarker = null;
    if (old && typeof old.close === 'function') {
      try {
        old.close();
      } catch {
        // Ignore disposal errors when tearing down failed detector
      }
    }
  }

  private triggerCpuRecovery(): Promise<void> {
    if (this.recoveryPromise) return this.recoveryPromise;
    this.recoveryState = 'recovering';
    this.disposeLandmarkerSafe();
    this.initPromise = null;

    this.recoveryPromise = (async () => {
      try {
        const lmCpu = await this.createLandmarker('CPU');
        this.landmarker = lmCpu;
        this.initPromise = Promise.resolve(lmCpu);
        this.currentDelegate = 'CPU';
        this.consecutiveInferenceFailures = 0;
        this.recoveryState = 'cpu_fallback';
        this.lastInferenceError = null;
        this.lastLoggedErrorKey = null;
      } catch (err) {
        this.landmarker = null;
        this.initPromise = null;
        this.recoveryState = 'unavailable';
        const reason = `CPU fallback failed: ${formatErrorMessage(err)}`;
        this.lastInferenceError = reason;
        if (this.lastLoggedErrorKey !== reason) {
          this.lastLoggedErrorKey = reason;
          console.error('[HandTrackingService] CPU recovery failed:', err);
        }
      } finally {
        this.recoveryPromise = null;
      }
    })();

    return this.recoveryPromise;
  }

  private computeNextSubmissionTimestamp(rawNowMs: number): number {
    const candidateMs =
      Number.isFinite(rawNowMs) && rawNowMs >= 0 ? Math.floor(rawNowMs) : 0;
    let minStrict = this.minNextTimestampMs;
    if (this.lastSubmittedTimestampMs !== null) {
      minStrict = Math.max(minStrict, this.lastSubmittedTimestampMs + 1);
    }
    return candidateMs >= minStrict ? candidateMs : minStrict;
  }

  public async initialize(): Promise<HandLandmarker> {
    if (this.recoveryPromise) {
      await this.recoveryPromise;
    }
    if (this.landmarker) return this.landmarker;
    if (this.initPromise) return this.initPromise;

    this.recoveryState = 'idle';
    this.cpuFallbackAttemptedForCycle = false;
    this.consecutiveInferenceFailures = 0;
    this.lastInferenceError = null;
    this.lastLoggedErrorKey = null;

    this.initPromise = (async () => {
      try {
        const lm = await this.createLandmarker('GPU');
        this.landmarker = lm;
        this.currentDelegate = 'GPU';
        this.recoveryState = 'idle';
        return lm;
      } catch {
        // Fallback cleanly to CPU delegate on systems without WebGL2 support
        try {
          const lmCpu = await this.createLandmarker('CPU');
          this.landmarker = lmCpu;
          this.currentDelegate = 'CPU';
          this.cpuFallbackAttemptedForCycle = true;
          this.recoveryState = 'cpu_fallback';
          return lmCpu;
        } catch (cpuErr) {
          this.landmarker = null;
          this.recoveryState = 'unavailable';
          this.lastInferenceError = `Initialization failed: ${formatErrorMessage(cpuErr)}`;
          throw cpuErr;
        }
      }
    })();

    try {
      return await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  public detectFrame(video: HTMLVideoElement): HandDetectionFrame | null {
    if (
      !this.landmarker ||
      this.recoveryPromise !== null ||
      this.recoveryState === 'unavailable' ||
      video.readyState < 2
    ) {
      return null;
    }

    // Reset per-video tracking state cleanly when switching video elements
    if (this.lastVideoElement !== null && video !== this.lastVideoElement) {
      this.lastVideoTime = -1;
      this.lastFrameTimestampMs = 0;
    }
    this.lastVideoElement = video;

    if (video.currentTime === this.lastVideoTime) {
      this.skippedDuplicateFrames += 1;
      return null;
    }
    this.lastVideoTime = video.currentTime;

    const rawNowMs = performance.now();
    if (this.lastFrameTimestampMs > 0) {
      const deltaMs = rawNowMs - this.lastFrameTimestampMs;
      if (deltaMs > 0 && deltaMs < 1000) {
        this.smoothedFrameDeltaMs =
          this.smoothedFrameDeltaMs * 0.85 + deltaMs * 0.15;
        if (deltaMs > 85) {
          this.droppedOrStaleFrames += 1;
        }
      }
    }
    this.lastFrameTimestampMs = rawNowMs;

    const submittedTimestampMs = this.computeNextSubmissionTimestamp(rawNowMs);

    try {
      const inferStart = performance.now();
      const result = this.landmarker.detectForVideo(video, submittedTimestampMs);
      // Update monotonic MediaPipe submission timestamp only after synchronous success
      this.lastSubmittedTimestampMs = submittedTimestampMs;
      this.consecutiveInferenceFailures = 0;
      this.lastInferenceError = null;
      this.lastLoggedErrorKey = null;

      const inferDur = Math.max(0, performance.now() - inferStart);
      this.lastInferenceMs = inferDur;
      this.smoothedInferenceMs =
        this.totalFramesProcessed === 0
          ? inferDur
          : this.smoothedInferenceMs * 0.85 + inferDur * 0.15;
      this.totalFramesProcessed += 1;

      const metrics = this.getMetrics();

      if (!result.landmarks || result.landmarks.length === 0) {
        return {
          landmarks: [],
          handedness: null,
          worldLandmarks: [],
          handednessScore: null,
          timestampMs: submittedTimestampMs,
          metrics,
        };
      }

      const rawLandmarks = result.landmarks[0];
      const hasNonZeroVisibility = rawLandmarks.some(
        (pt) => typeof pt.visibility === 'number' && pt.visibility > 0
      );
      const hasNonZeroPresence = rawLandmarks.some(
        (pt) => typeof pt.presence === 'number' && pt.presence > 0
      );
      const landmarks: HandLandmarkPoint[] = rawLandmarks.map((pt) => ({
        x: pt.x,
        y: pt.y,
        z: pt.z ?? 0,
        visibility:
          hasNonZeroVisibility && typeof pt.visibility === 'number'
            ? pt.visibility
            : undefined,
        presence:
          hasNonZeroPresence && typeof pt.presence === 'number'
            ? pt.presence
            : undefined,
      }));

      const rawWorld = result.worldLandmarks?.[0];
      const hasWorldNonZeroVisibility = Boolean(
        rawWorld &&
          rawWorld.some((pt) => typeof pt.visibility === 'number' && pt.visibility > 0)
      );
      const hasWorldNonZeroPresence = Boolean(
        rawWorld &&
          rawWorld.some((pt) => typeof pt.presence === 'number' && pt.presence > 0)
      );
      const worldLandmarks: HandLandmarkPoint[] | undefined = rawWorld
        ? rawWorld.map((pt) => ({
            x: pt.x,
            y: pt.y,
            z: pt.z ?? 0,
            visibility:
              hasWorldNonZeroVisibility && typeof pt.visibility === 'number'
                ? pt.visibility
                : undefined,
            presence:
              hasWorldNonZeroPresence && typeof pt.presence === 'number'
                ? pt.presence
                : undefined,
          }))
        : undefined;

      let handedness: 'Left' | 'Right' | null = null;
      let handednessScore: number | null = null;
      if (result.handednesses && result.handednesses[0] && result.handednesses[0][0]) {
        const entry = result.handednesses[0][0];
        if (entry.categoryName === 'Left' || entry.categoryName === 'Right') {
          handedness = entry.categoryName;
        }
        if (typeof entry.score === 'number' && Number.isFinite(entry.score)) {
          handednessScore = entry.score;
        }
      }

      return {
        landmarks,
        handedness,
        worldLandmarks,
        handednessScore,
        timestampMs: submittedTimestampMs,
        metrics,
      };
    } catch (err) {
      const errMsg = formatErrorMessage(err);
      const isTimestampError = /timestamp|monotonic|packet/i.test(errMsg);
      const diagnostic = isTimestampError
        ? `Timestamp rejected (${submittedTimestampMs}ms): ${errMsg}`
        : errMsg;

      if (isTimestampError) {
        this.minNextTimestampMs = Math.max(
          this.minNextTimestampMs,
          submittedTimestampMs + 1
        );
      }

      this.consecutiveInferenceFailures += 1;
      this.totalInferenceFailures += 1;
      this.lastInferenceError = diagnostic;

      const logKey = `${this.currentDelegate}:${diagnostic}`;
      if (this.lastLoggedErrorKey !== logKey) {
        this.lastLoggedErrorKey = logKey;
        console.warn('[HandTrackingService] Inference failure:', diagnostic);
      }

      if (
        this.consecutiveInferenceFailures >= CONSECUTIVE_FAILURE_RECOVERY_THRESHOLD
      ) {
        if (
          this.currentDelegate === 'GPU' &&
          !this.cpuFallbackAttemptedForCycle &&
          this.recoveryPromise === null
        ) {
          this.cpuFallbackAttemptedForCycle = true;
          void this.triggerCpuRecovery();
        } else {
          this.disposeLandmarkerSafe();
          this.initPromise = null;
          this.recoveryState = 'unavailable';
        }
      }

      return null;
    }
  }

  public resetVideoClock(): void {
    this.lastVideoElement = null;
    this.lastVideoTime = -1;
    this.lastFrameTimestampMs = 0;
    this.smoothedFrameDeltaMs = 33.33;
    this.smoothedInferenceMs = 0;
    this.lastInferenceMs = 0;
    this.skippedDuplicateFrames = 0;
    this.droppedOrStaleFrames = 0;
    this.totalFramesProcessed = 0;
  }
}

export const handTrackingService = new HandTrackingService();
