import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { HandLandmarkPoint } from '../types/game';

export interface HandTrackingRuntimeMetrics {
  cameraFps: number;
  trackingFps: number;
  inferenceTimeMs: number;
  inferenceAvgMs: number;
  skippedDuplicateFrames: number;
  droppedOrStaleFrames: number;
  totalFramesProcessed: number;
}

export interface HandDetectionFrame {
  landmarks: HandLandmarkPoint[];
  handedness: 'Left' | 'Right' | null;
  worldLandmarks?: HandLandmarkPoint[];
  handednessScore?: number | null;
  timestampMs?: number;
  metrics?: HandTrackingRuntimeMetrics;
}

class HandTrackingService {
  private landmarker: HandLandmarker | null = null;
  private initPromise: Promise<HandLandmarker> | null = null;
  private lastVideoTime = -1;
  private lastFrameTimestampMs = 0;
  private smoothedFrameDeltaMs = 33.33;
  private smoothedInferenceMs = 0;
  private lastInferenceMs = 0;
  private skippedDuplicateFrames = 0;
  private droppedOrStaleFrames = 0;
  private totalFramesProcessed = 0;

  public isReady(): boolean {
    return this.landmarker !== null;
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
    };
  }

  public async initialize(): Promise<HandLandmarker> {
    if (this.landmarker) return this.landmarker;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      try {
        const lm = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/mediapipe/hand_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        this.landmarker = lm;
        return lm;
      } catch {
        // Fallback cleanly to CPU delegate on systems without WebGL2 support
        const lmCpu = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/mediapipe/hand_landmarker.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        this.landmarker = lmCpu;
        return lmCpu;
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
    if (!this.landmarker || video.readyState < 2) {
      return null;
    }

    if (video.currentTime === this.lastVideoTime) {
      this.skippedDuplicateFrames += 1;
      return null;
    }
    this.lastVideoTime = video.currentTime;

    try {
      const timestampMs = performance.now();
      if (this.lastFrameTimestampMs > 0) {
        const deltaMs = timestampMs - this.lastFrameTimestampMs;
        if (deltaMs > 0 && deltaMs < 1000) {
          this.smoothedFrameDeltaMs =
            this.smoothedFrameDeltaMs * 0.85 + deltaMs * 0.15;
          if (deltaMs > 85) {
            this.droppedOrStaleFrames += 1;
          }
        }
      }
      this.lastFrameTimestampMs = timestampMs;

      const inferStart = performance.now();
      const result = this.landmarker.detectForVideo(video, timestampMs);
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
          timestampMs,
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
        timestampMs,
        metrics,
      };
    } catch {
      return null;
    }
  }

  public resetVideoClock(): void {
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
