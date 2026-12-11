import type {
  GestureState,
  HandLandmarkPoint,
  Point2D,
  TrackingSnapshot,
} from '../types/game';

/**
 * Standard MediaPipe 21-landmark hand bone connections for crisp skeleton visualization
 */
export const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const PINCH_ENTER_THRESHOLD = 0.36;
const PINCH_EXIT_THRESHOLD = 0.50;
const PINCH_STABLE_FRAMES = 2;
const CURSOR_ALPHA = 0.32;
const ANGLE_ALPHA = 0.25;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export class GestureRecognizer {
  private smoothedCursor: Point2D | null = null;
  private smoothedPinchRatio = 1.0;
  private smoothedWristAngle = 0;
  private gesture: GestureState = 'idle';
  private transitionCounter = 0;
  private recentDeltas: number[] = [];
  private minVisited: Point2D = { x: 1, y: 1 };
  private maxVisited: Point2D = { x: 0, y: 0 };

  public reset(): void {
    this.smoothedCursor = null;
    this.smoothedPinchRatio = 1.0;
    this.smoothedWristAngle = 0;
    this.gesture = 'idle';
    this.transitionCounter = 0;
    this.recentDeltas = [];
    this.minVisited = { x: 1, y: 1 };
    this.maxVisited = { x: 0, y: 0 };
  }

  public process(
    landmarks: HandLandmarkPoint[],
    handedness: 'Left' | 'Right' | null
  ): TrackingSnapshot {
    if (!landmarks || landmarks.length < 21) {
      // Decay slowly toward idle when hand disappears briefly
      if (this.gesture === 'pinching') {
        this.transitionCounter += 1;
        if (this.transitionCounter >= 6) {
          this.gesture = 'idle';
          this.transitionCounter = 0;
        }
      }
      return {
        handDetected: false,
        handedness: null,
        landmarks: [],
        cursor: this.smoothedCursor ?? { x: 0.5, y: 0.5 },
        pinchRatio: this.smoothedPinchRatio,
        gesture: this.gesture,
        wristAngleDeg: this.smoothedWristAngle,
        stabilityScore: this.computeStability(),
        movementRange: this.computeMovementRange(),
      };
    }

    const wrist = landmarks[0];
    const thumbTip = landmarks[4];
    const indexMcp = landmarks[5];
    const indexTip = landmarks[8];
    const middleMcp = landmarks[9];
    const pinkyMcp = landmarks[17];

    // Palm reference scale (wrist -> middle MCP) makes pinch invariant to hand depth
    const palmScale = Math.max(
      0.04,
      Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y)
    );

    const pinchDist = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y);
    const rawPinchRatio = pinchDist / palmScale;
    this.smoothedPinchRatio =
      this.smoothedPinchRatio * 0.6 + rawPinchRatio * 0.4;

    // Cursor midpoint between thumb tip and index tip, mirrored horizontally and padded slightly
    // so edges of the canvas are comfortably reachable without stretching off-camera
    const rawMirroredX = 1 - (thumbTip.x + indexTip.x) * 0.5;
    const rawY = (thumbTip.y + indexTip.y) * 0.5;
    const mappedX = clamp((rawMirroredX - 0.12) / 0.76, 0.02, 0.98);
    const mappedY = clamp((rawY - 0.1) / 0.8, 0.02, 0.98);

    if (!this.smoothedCursor) {
      this.smoothedCursor = { x: mappedX, y: mappedY };
    } else {
      const prev = this.smoothedCursor;
      const nextX = prev.x + CURSOR_ALPHA * (mappedX - prev.x);
      const nextY = prev.y + CURSOR_ALPHA * (mappedY - prev.y);

      const stepDist = Math.hypot(nextX - prev.x, nextY - prev.y);
      this.recentDeltas.push(stepDist);
      if (this.recentDeltas.length > 24) {
        this.recentDeltas.shift();
      }
      this.smoothedCursor = { x: nextX, y: nextY };
    }

    this.minVisited.x = Math.min(this.minVisited.x, this.smoothedCursor.x);
    this.minVisited.y = Math.min(this.minVisited.y, this.smoothedCursor.y);
    this.maxVisited.x = Math.max(this.maxVisited.x, this.smoothedCursor.x);
    this.maxVisited.y = Math.max(this.maxVisited.y, this.smoothedCursor.y);

    // Hysteresis gesture state machine
    if (this.gesture === 'idle') {
      if (this.smoothedPinchRatio < PINCH_ENTER_THRESHOLD) {
        this.transitionCounter += 1;
        if (this.transitionCounter >= PINCH_STABLE_FRAMES) {
          this.gesture = 'pinching';
          this.transitionCounter = 0;
        }
      } else {
        this.transitionCounter = 0;
      }
    } else {
      if (this.smoothedPinchRatio > PINCH_EXIT_THRESHOLD) {
        this.transitionCounter += 1;
        if (this.transitionCounter >= PINCH_STABLE_FRAMES) {
          this.gesture = 'idle';
          this.transitionCounter = 0;
        }
      } else {
        this.transitionCounter = 0;
      }
    }

    // Wrist / knuckle roll angle (mirrored X so clockwise tilt rotates piece clockwise)
    const dxKnuckle = (1 - pinkyMcp.x) - (1 - indexMcp.x);
    const dyKnuckle = pinkyMcp.y - indexMcp.y;
    const rawRollDeg = clamp((Math.atan2(dyKnuckle, dxKnuckle) * 180) / Math.PI, -42, 42);
    this.smoothedWristAngle =
      this.smoothedWristAngle + ANGLE_ALPHA * (rawRollDeg - this.smoothedWristAngle);

    // Mirror landmarks X for visual canvas rendering
    const mirroredLandmarks = landmarks.map((pt) => ({
      x: 1 - pt.x,
      y: pt.y,
      z: pt.z,
    }));

    return {
      handDetected: true,
      handedness,
      landmarks: mirroredLandmarks,
      cursor: this.smoothedCursor,
      pinchRatio: this.smoothedPinchRatio,
      gesture: this.gesture,
      wristAngleDeg: this.smoothedWristAngle,
      stabilityScore: this.computeStability(),
      movementRange: this.computeMovementRange(),
    };
  }

  private computeStability(): number {
    if (this.recentDeltas.length < 4) return 0.85;
    // Measure jitter via variance of frame-to-frame step sizes
    const mean =
      this.recentDeltas.reduce((acc, v) => acc + v, 0) / this.recentDeltas.length;
    const variance =
      this.recentDeltas.reduce((acc, v) => acc + (v - mean) ** 2, 0) /
      this.recentDeltas.length;
    const stdDev = Math.sqrt(variance);
    // Low stdDev -> near 1.0, erratic spikes -> drops smoothly
    return clamp(1 - stdDev * 28, 0.2, 1);
  }

  private computeMovementRange(): number {
    if (this.maxVisited.x <= this.minVisited.x) return 0;
    const spanX = this.maxVisited.x - this.minVisited.x;
    const spanY = this.maxVisited.y - this.minVisited.y;
    return clamp((spanX + spanY) * 0.65, 0, 1);
  }
}
