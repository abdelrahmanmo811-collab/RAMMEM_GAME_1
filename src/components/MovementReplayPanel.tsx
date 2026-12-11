import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Camera,
  CheckCircle2,
  Columns2,
  Layers,
  MousePointer,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  XCircle,
} from 'lucide-react';
import { PIECE_LABELS, TRANSLATIONS } from '../i18n/translations';
import {
  buildFirstLastComparison,
  buildSessionReplays,
  sampleReplayAtTime,
  type AttemptReplayData,
  type ReplayFrameState,
  type ReplaySpeed,
} from '../services/movementReplayService';
import {
  LOGICAL_CANVAS_HEIGHT,
  LOGICAL_CANVAS_WIDTH,
  MASK_FRAME,
} from '../services/puzzleService';
import type { Language, PieceId, Point2D, SessionRecord } from '../types/game';

interface MovementReplayPanelProps {
  language: Language;
  session: SessionRecord;
}

const PIECE_IDS: PieceId[] = [
  'forehead',
  'left_eye',
  'right_eye',
  'nose',
  'cheeks',
  'lower_face',
];

const REPLAY_SPECS: ReplaySpeed[] = [0.5, 1, 2];

const NORM_MASK_FRAME = {
  x: MASK_FRAME.x / LOGICAL_CANVAS_WIDTH,
  y: MASK_FRAME.y / LOGICAL_CANVAS_HEIGHT,
  w: MASK_FRAME.width / LOGICAL_CANVAS_WIDTH,
  h: MASK_FRAME.height / LOGICAL_CANVAS_HEIGHT,
};

function formatTimeSec(ms: number): string {
  const clamped = Math.max(0, ms);
  return `${(clamped / 1000).toFixed(2)}s`;
}

function drawWorkbenchBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
  // Obsidian stone workbench surface
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0D0B09');
  bg.addColorStop(1, '#15120E');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle geometric restoration grid
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.06)';
  ctx.lineWidth = 1;
  const cols = 10;
  const rows = 6;
  for (let i = 1; i < cols; i += 1) {
    const gx = (w / cols) * i;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let j = 1; j < rows; j += 1) {
    const gy = (h / rows) * j;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Normalized Royal Mask pedestal frame matching GameScreen coordinates
  const fx = NORM_MASK_FRAME.x * w;
  const fy = NORM_MASK_FRAME.y * h;
  const fw = NORM_MASK_FRAME.w * w;
  const fh = NORM_MASK_FRAME.h * h;

  ctx.fillStyle = 'rgba(212, 175, 55, 0.035)';
  ctx.fillRect(fx, fy, fw, fh);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
  ctx.lineWidth = 1.25;
  ctx.setLineDash([5, 5]);
  ctx.strokeRect(fx, fy, fw, fh);
  ctx.setLineDash([]);

  // Subtle head/crown silhouette oval inside MASK_FRAME for spatial context
  ctx.strokeStyle = 'rgba(232, 201, 106, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(
    fx + fw * 0.5,
    fy + fh * 0.5,
    fw * 0.38,
    fh * 0.44,
    0,
    0,
    Math.PI * 2
  );
  ctx.stroke();
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.75, -size * 0.55);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.75, size * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawClampedLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  px: number,
  py: number,
  offsetY: number,
  color: string,
  w: number,
  h: number
): void {
  ctx.save();
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  const metrics = ctx.measureText(text);
  const padX = 5;
  const boxW = metrics.width + padX * 2;
  const boxH = 16;
  const cx = Math.max(boxW / 2 + 6, Math.min(w - boxW / 2 - 6, px));
  const cy = Math.max(boxH / 2 + 6, Math.min(h - boxH / 2 - 6, py + offsetY));

  ctx.fillStyle = 'rgba(9, 8, 7, 0.86)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#EDE3CE';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

function drawPointMarker(
  ctx: CanvasRenderingContext2D,
  pt: Point2D,
  w: number,
  h: number,
  kind: 'pickup' | 'target' | 'release_success' | 'release_miss',
  labelText?: string
): void {
  const px = pt.x * w;
  const py = pt.y * h;
  ctx.save();

  if (kind === 'target') {
    // Target slot reticle (turquoise crosshair + concentric ring)
    ctx.strokeStyle = '#4AE3E3';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.arc(px, py, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - 17, py);
    ctx.lineTo(px + 17, py);
    ctx.moveTo(px, py - 17);
    ctx.lineTo(px, py + 17);
    ctx.stroke();
    ctx.fillStyle = 'rgba(74, 227, 227, 0.2)';
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
    if (labelText) {
      drawClampedLabel(ctx, labelText, px, py, -22, '#4AE3E3', w, h);
    }
  } else if (kind === 'pickup') {
    // Pickup start ring + square anchor
    ctx.fillStyle = 'rgba(232, 201, 106, 0.25)';
    ctx.strokeStyle = '#E8C96A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(px - 7, py - 7, 14, 14);
    ctx.fill();
    ctx.stroke();
    if (labelText) {
      drawClampedLabel(ctx, labelText, px, py, 20, '#E8C96A', w, h);
    }
  } else if (kind === 'release_success') {
    ctx.fillStyle = 'rgba(20, 154, 154, 0.35)';
    ctx.strokeStyle = '#4AE3E3';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Check mark
    ctx.strokeStyle = '#EDE3CE';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - 4, py);
    ctx.lineTo(px - 1, py + 3.5);
    ctx.lineTo(px + 5, py - 3.5);
    ctx.stroke();
    if (labelText) {
      drawClampedLabel(ctx, labelText, px, py, 21, '#4AE3E3', w, h);
    }
  } else {
    ctx.fillStyle = 'rgba(224, 122, 95, 0.3)';
    ctx.strokeStyle = '#F4B8A8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // X mark
    ctx.strokeStyle = '#F4B8A8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - 4, py - 4);
    ctx.lineTo(px + 4, py + 4);
    ctx.moveTo(px + 4, py - 4);
    ctx.lineTo(px - 4, py + 4);
    ctx.stroke();
    if (labelText) {
      drawClampedLabel(ctx, labelText, px, py, 21, '#F4B8A8', w, h);
    }
  }

  ctx.restore();
}

function drawMovingPieceMarker(
  ctx: CanvasRenderingContext2D,
  frame: ReplayFrameState,
  w: number,
  h: number
): void {
  const px = frame.x * w;
  const py = frame.y * h;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate((frame.rotationDeg * Math.PI) / 180);

  // Fragment proxy silhouette showing real rotation angle during drag
  ctx.fillStyle = 'rgba(232, 201, 106, 0.24)';
  ctx.strokeStyle = '#F6E2A5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-14, -10, 28, 20, 4);
  ctx.fill();
  ctx.stroke();

  // Top orientation notch so rotation changes are unmistakable
  ctx.strokeStyle = '#4AE3E3';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(0, -18);
  ctx.stroke();

  ctx.fillStyle = '#E8C96A';
  ctx.beginPath();
  ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderSingleReplayCanvas(
  canvas: HTMLCanvasElement,
  replay: AttemptReplayData | null,
  frame: ReplayFrameState | null,
  labels: {
    pickup: string;
    target: string;
    release: string;
    unavailable: string;
  }
): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const logicalW = 784;
  const logicalH = 476; // exact 1120:680 aspect ratio
  if (canvas.width !== logicalW * dpr || canvas.height !== logicalH * dpr) {
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.beginPath();
  ctx.rect(0, 0, logicalW, logicalH);
  ctx.clip();

  drawWorkbenchBackdrop(ctx, logicalW, logicalH);

  if (!replay) {
    ctx.fillStyle = '#A89B82';
    ctx.font = '500 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(labels.unavailable, logicalW / 2, logicalH / 2);
    ctx.restore();
    return;
  }

  // Always draw valid static anchor points when present
  if (replay.targetPos) {
    drawPointMarker(ctx, replay.targetPos, logicalW, logicalH, 'target', labels.target);
  }
  if (replay.pickupPos) {
    drawPointMarker(ctx, replay.pickupPos, logicalW, logicalH, 'pickup', labels.pickup);
  }

  if (!replay.isPlayable || replay.trajectory.length < 2) {
    if (replay.releasePos) {
      drawPointMarker(
        ctx,
        replay.releasePos,
        logicalW,
        logicalH,
        replay.placementResult === 'success' ? 'release_success' : 'release_miss',
        labels.release
      );
    }
    ctx.restore();
    return;
  }

  const samples = replay.trajectory;
  const currentFrame = frame ?? sampleReplayAtTime(replay, replay.totalDurationMs);

  // 1. Full remaining path (muted dashed trace)
  ctx.save();
  ctx.strokeStyle = 'rgba(168, 155, 130, 0.34)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  samples.forEach((s, idx) => {
    const sx = s.x * logicalW;
    const sy = s.y * logicalH;
    if (idx === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.stroke();
  ctx.restore();

  // 2. Traveled path up to frame.timeMs
  const activePts: Point2D[] = [];
  for (let i = 0; i < samples.length; i += 1) {
    if (samples[i].t <= currentFrame.timeMs) {
      activePts.push({ x: samples[i].x * logicalW, y: samples[i].y * logicalH });
    } else {
      break;
    }
  }
  activePts.push({
    x: currentFrame.x * logicalW,
    y: currentFrame.y * logicalH,
  });

  if (activePts.length >= 2) {
    const pathColor =
      replay.placementResult === 'success' ? '#E8C96A' : '#F4B8A8';
    ctx.save();
    ctx.strokeStyle = pathColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    activePts.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();

    // Sample dots & periodic directional arrows along traveled trajectory
    let distSinceArrow = 0;
    for (let i = 1; i < activePts.length; i += 1) {
      const a = activePts[i - 1];
      const b = activePts[i];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      distSinceArrow += segLen;
      if (distSinceArrow >= 56 && segLen >= 6) {
        distSinceArrow = 0;
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        drawArrowHead(
          ctx,
          (a.x + b.x) * 0.5,
          (a.y + b.y) * 0.5,
          angle,
          6,
          pathColor
        );
      }
    }
    ctx.restore();
  }

  // 3. Release marker (subtle while playing, highlighted upon finish)
  if (replay.releasePos && currentFrame.finished) {
    drawPointMarker(
      ctx,
      replay.releasePos,
      logicalW,
      logicalH,
      replay.placementResult === 'success' ? 'release_success' : 'release_miss',
      labels.release
    );
  }

  // 4. Current animated piece marker
  drawMovingPieceMarker(ctx, currentFrame, logicalW, logicalH);

  ctx.restore();
}

function renderComparisonCanvas(
  canvas: HTMLCanvasElement,
  first: AttemptReplayData | null,
  last: AttemptReplayData | null,
  mode: 'overlay' | 'first' | 'last',
  labels: {
    first: string;
    last: string;
    target: string;
  }
): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const logicalW = 616;
  const logicalH = 374; // exact 1120:680 aspect ratio
  if (canvas.width !== logicalW * dpr || canvas.height !== logicalH * dpr) {
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.beginPath();
  ctx.rect(0, 0, logicalW, logicalH);
  ctx.clip();

  drawWorkbenchBackdrop(ctx, logicalW, logicalH);

  const drawPathSeries = (
    item: AttemptReplayData | null,
    color: string,
    dashed: boolean
  ) => {
    if (!item || !item.isPlayable) return;
    if (item.targetPos) {
      drawPointMarker(ctx, item.targetPos, logicalW, logicalH, 'target', labels.target);
    }

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 2.4 : 3;
    if (dashed) ctx.setLineDash([6, 4]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    item.trajectory.forEach((s, idx) => {
      const px = s.x * logicalW;
      const py = s.y * logicalH;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrowhead at midpoint of path
    if (item.trajectory.length >= 2) {
      const mid = Math.floor(item.trajectory.length / 2);
      const a = item.trajectory[Math.max(0, mid - 1)];
      const b = item.trajectory[mid];
      const dx = (b.x - a.x) * logicalW;
      const dy = (b.y - a.y) * logicalH;
      if (Math.hypot(dx, dy) >= 2) {
        drawArrowHead(
          ctx,
          b.x * logicalW,
          b.y * logicalH,
          Math.atan2(dy, dx),
          5.5,
          color
        );
      }
    }
    ctx.restore();

    if (item.pickupPos) {
      drawPointMarker(ctx, item.pickupPos, logicalW, logicalH, 'pickup');
    }
    if (item.releasePos) {
      drawPointMarker(
        ctx,
        item.releasePos,
        logicalW,
        logicalH,
        item.placementResult === 'success' ? 'release_success' : 'release_miss'
      );
    }
  };

  if (mode === 'overlay') {
    drawPathSeries(first, '#E8C96A', true);
    drawPathSeries(last, '#4AE3E3', false);
  } else if (mode === 'first') {
    drawPathSeries(first, '#E8C96A', false);
  } else {
    drawPathSeries(last, '#4AE3E3', false);
  }

  ctx.restore();
}

function RotationAngleDial({
  initialDeg,
  finalDeg,
  targetDeg,
  liveDeg,
}: {
  initialDeg: number;
  finalDeg: number;
  targetDeg: number;
  liveDeg: number;
}) {
  const cx = 44;
  const cy = 44;
  const radius = 34;

  const toCoords = (deg: number, r: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: cx + Math.cos(rad) * r,
      y: cy + Math.sin(rad) * r,
    };
  };

  const targetPt = toCoords(targetDeg, radius);
  const initialPt = toCoords(initialDeg, radius - 4);
  const finalPt = toCoords(finalDeg, radius - 2);
  const livePt = toCoords(liveDeg, radius - 2);

  return (
    <svg
      width="88"
      height="88"
      viewBox="0 0 88 88"
      className="shrink-0"
      aria-hidden="true"
    >
      <circle
        cx={cx}
        cy={cy}
        r={radius}
        fill="#090807"
        stroke="rgba(212, 175, 55, 0.28)"
        strokeWidth="1.5"
      />
      {/* Target axis */}
      <line
        x1={cx}
        y1={cy}
        x2={targetPt.x}
        y2={targetPt.y}
        stroke="#4AE3E3"
        strokeWidth="2"
        strokeDasharray="3 3"
      />
      {/* Initial axis */}
      <line
        x1={cx}
        y1={cy}
        x2={initialPt.x}
        y2={initialPt.y}
        stroke="#A89B82"
        strokeWidth="1.75"
      />
      {/* Final axis */}
      <line
        x1={cx}
        y1={cy}
        x2={finalPt.x}
        y2={finalPt.y}
        stroke="#E8C96A"
        strokeWidth="2"
      />
      {/* Live needle */}
      <line
        x1={cx}
        y1={cy}
        x2={livePt.x}
        y2={livePt.y}
        stroke="#F6E2A5"
        strokeWidth="2.5"
      />
      <circle cx={cx} cy={cy} r="3.5" fill="#E8C96A" />
    </svg>
  );
}

export function MovementReplayPanel({
  language,
  session,
}: MovementReplayPanelProps) {
  const t = TRANSLATIONS[language];
  const tr = t.replay;

  const replays = useMemo(() => buildSessionReplays(session), [session]);

  const [pieceFilter, setPieceFilter] = useState<'all' | PieceId>('all');
  const [selectedAttemptId, setSelectedAttemptId] = useState<string>(
    replays[0]?.attemptId ?? ''
  );
  const [comparisonMode, setComparisonMode] = useState<'overlay' | 'sideBySide'>(
    'overlay'
  );

  // Playback state & refs
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);

  const currentTimeRef = useRef(0);
  const isPlayingRef = useRef(false);
  const speedRef = useRef<ReplaySpeed>(1);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);

  const replayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCompareCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const firstCompareCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastCompareCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const filteredReplays = useMemo(() => {
    if (pieceFilter === 'all') return replays;
    return replays.filter((r) => r.pieceId === pieceFilter);
  }, [pieceFilter, replays]);

  const selectedReplay = useMemo(() => {
    if (filteredReplays.length === 0) return null;
    return (
      filteredReplays.find((r) => r.attemptId === selectedAttemptId) ??
      filteredReplays[0]
    );
  }, [filteredReplays, selectedAttemptId]);

  const stopPlayback = useCallback((resetToZero: boolean) => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    lastTickRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (resetToZero) {
      currentTimeRef.current = 0;
      setCurrentTimeMs(0);
    }
  }, []);

  // Reset safely when session changes or selected attempt changes
  const activeAttemptKey = `${session.id}::${selectedReplay?.attemptId ?? ''}`;
  useEffect(() => {
    stopPlayback(true);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [activeAttemptKey, stopPlayback]);

  // Keep refs aligned
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  // Single rAF playback loop
  useEffect(() => {
    if (!isPlaying || !selectedReplay || !selectedReplay.isPlayable) {
      isPlayingRef.current = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    isPlayingRef.current = true;
    lastTickRef.current = null;
    const totalMs = selectedReplay.totalDurationMs;

    const tick = (now: number) => {
      if (!isPlayingRef.current) return;
      if (lastTickRef.current === null) {
        lastTickRef.current = now;
      }
      const deltaReal = Math.min(80, Math.max(0, now - lastTickRef.current));
      lastTickRef.current = now;

      const nextTime = Math.min(
        totalMs,
        currentTimeRef.current + deltaReal * speedRef.current
      );
      currentTimeRef.current = nextTime;
      setCurrentTimeMs(nextTime);

      if (nextTime >= totalMs) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      isPlayingRef.current = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, selectedReplay]);

  const currentFrame = useMemo(() => {
    if (!selectedReplay) return null;
    return sampleReplayAtTime(selectedReplay, currentTimeMs);
  }, [currentTimeMs, selectedReplay]);

  // Render replay canvas whenever frame or language changes
  useEffect(() => {
    const canvas = replayCanvasRef.current;
    if (!canvas) return;
    renderSingleReplayCanvas(canvas, selectedReplay, currentFrame, {
      pickup: tr.legendPickup,
      target: tr.legendTarget,
      release: tr.legendRelease,
      unavailable: tr.noAttemptsInFilter,
    });
  }, [
    currentFrame,
    selectedReplay,
    tr.legendPickup,
    tr.legendRelease,
    tr.legendTarget,
    tr.noAttemptsInFilter,
  ]);

  // First vs Last comparison for selected piece (from pieceFilter or selectedReplay)
  const comparisonPieceId: PieceId | null = useMemo(() => {
    if (pieceFilter !== 'all') return pieceFilter;
    return selectedReplay?.pieceId ?? null;
  }, [pieceFilter, selectedReplay]);

  const comparison = useMemo(() => {
    if (!comparisonPieceId) return null;
    return buildFirstLastComparison(replays, comparisonPieceId);
  }, [comparisonPieceId, replays]);

  // Render comparison canvases when comparison changes
  useEffect(() => {
    if (!comparison || !comparison.canCompare) return;
    const labels = {
      first: tr.comparisonFirstLabel,
      last: tr.comparisonLastLabel,
      target: tr.legendTarget,
    };
    if (comparisonMode === 'overlay') {
      if (overlayCompareCanvasRef.current) {
        renderComparisonCanvas(
          overlayCompareCanvasRef.current,
          comparison.firstAttempt,
          comparison.lastAttempt,
          'overlay',
          labels
        );
      }
    } else {
      if (firstCompareCanvasRef.current) {
        renderComparisonCanvas(
          firstCompareCanvasRef.current,
          comparison.firstAttempt,
          comparison.lastAttempt,
          'first',
          labels
        );
      }
      if (lastCompareCanvasRef.current) {
        renderComparisonCanvas(
          lastCompareCanvasRef.current,
          comparison.firstAttempt,
          comparison.lastAttempt,
          'last',
          labels
        );
      }
    }
  }, [
    comparison,
    comparisonMode,
    tr.comparisonFirstLabel,
    tr.comparisonLastLabel,
    tr.legendTarget,
  ]);

  const handleTogglePlay = () => {
    if (!selectedReplay || !selectedReplay.isPlayable) return;
    if (isPlaying) {
      stopPlayback(false);
    } else {
      if (currentTimeRef.current >= selectedReplay.totalDurationMs - 1) {
        currentTimeRef.current = 0;
        setCurrentTimeMs(0);
      }
      setIsPlaying(true);
    }
  };

  const handleRestart = () => {
    if (!selectedReplay || !selectedReplay.isPlayable) return;
    stopPlayback(true);
    setIsPlaying(true);
  };

  const handleScrub = (nextMs: number) => {
    if (!selectedReplay || !selectedReplay.isPlayable) return;
    stopPlayback(false);
    const clamped = Math.max(0, Math.min(selectedReplay.totalDurationMs, nextMs));
    currentTimeRef.current = clamped;
    setCurrentTimeMs(clamped);
  };

  const getUnavailableReasonText = (replay: AttemptReplayData): string => {
    switch (replay.availability) {
      case 'missing_recording':
        return tr.reasonMissingRecording;
      case 'empty_trajectory':
        return tr.reasonEmptyTrajectory;
      case 'insufficient_samples':
        return tr.reasonInsufficientSamples;
      case 'invalid_coordinates':
        return tr.reasonInvalidCoordinates;
      case 'zero_duration':
        return tr.reasonZeroDuration;
      default:
        return '';
    }
  };

  const formatPct = (val: number | null) =>
    val !== null ? `${Math.round(val * 100)}%` : '—';

  const formatDelta = (diff: number | null, suffix: string) => {
    if (diff === null) return '—';
    const sign = diff > 0 ? '+' : '';
    return `${sign}${diff}${suffix}`;
  };

  const sourceLabel = (src: AttemptReplayData['trackingSource']) => {
    if (src === 'camera') return tr.sourceCamera;
    if (src === 'mouse') return tr.sourceMouse;
    return tr.sourceUnknown;
  };

  return (
    <section
      id="movement-replay-section"
      aria-labelledby="movement-replay-heading"
      className="mt-8 rounded-2xl border border-[#D4AF37]/25 bg-[#12100D] p-6"
    >
      {/* Section Header + Piece Filter */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D4AF37]/15 pb-4">
        <div>
          <h2
            id="movement-replay-heading"
            className="font-display text-xl font-bold text-[#E8C96A]"
          >
            {tr.sectionTitle}
          </h2>
          <p className="mt-1 text-sm text-[#A89B82]">{tr.sectionSubtitle}</p>
        </div>

        {/* Piece Filter Controls */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={tr.filterPieceLabel}
        >
          <button
            type="button"
            aria-pressed={pieceFilter === 'all'}
            onClick={() => setPieceFilter('all')}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              pieceFilter === 'all'
                ? 'border-[#E8C96A] bg-[#E8C96A]/15 text-[#E8C96A]'
                : 'border-[#D4AF37]/20 bg-[#090807] text-[#A89B82] hover:text-[#EDE3CE]'
            }`}
          >
            {tr.filterAllPieces} ({replays.length})
          </button>
          {PIECE_IDS.map((pid) => {
            const count = replays.filter((r) => r.pieceId === pid).length;
            return (
              <button
                key={pid}
                type="button"
                aria-pressed={pieceFilter === pid}
                onClick={() => setPieceFilter(pid)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  pieceFilter === pid
                    ? 'border-[#E8C96A] bg-[#E8C96A]/15 text-[#E8C96A]'
                    : 'border-[#D4AF37]/20 bg-[#090807] text-[#A89B82] hover:text-[#EDE3CE]'
                }`}
              >
                {PIECE_LABELS[pid][language]} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Attempt History + Interactive Replay Canvas */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Attempt Selector List */}
        <div className="lg:col-span-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A89B82]">
            {tr.attemptListTitle}
          </h3>
          {filteredReplays.length === 0 ? (
            <div className="mt-3 rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60 p-5 text-center text-sm text-[#A89B82]">
              {tr.noAttemptsInFilter}
            </div>
          ) : (
            <ul className="mt-3 max-h-[430px] divide-y divide-[#D4AF37]/10 overflow-y-auto rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60">
              {filteredReplays.map((item) => {
                const isSelected = selectedReplay?.attemptId === item.attemptId;
                return (
                  <li key={item.attemptId}>
                    <button
                      type="button"
                      onClick={() => setSelectedAttemptId(item.attemptId)}
                      aria-current={isSelected ? 'true' : undefined}
                      className={`w-full px-3.5 py-3 text-start transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#E8C96A]/12 text-[#EDE3CE]'
                          : 'hover:bg-[#1B1712]/70 text-[#C7B99D]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          {item.placementResult === 'success' ? (
                            <CheckCircle2
                              className="h-3.5 w-3.5 shrink-0 text-[#4AE3E3]"
                              aria-hidden="true"
                            />
                          ) : (
                            <XCircle
                              className="h-3.5 w-3.5 shrink-0 text-[#F4B8A8]"
                              aria-hidden="true"
                            />
                          )}
                          <span className="font-mono text-[#E8C96A] tabular-nums">
                            #{item.attemptIndex + 1}
                          </span>
                          <span className="text-[#EDE3CE]">
                            {PIECE_LABELS[item.pieceId][language]}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#A89B82] tabular-nums">
                          {formatTimeSec(item.totalDurationMs)}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#A89B82]">
                        <span className="inline-flex items-center gap-1">
                          {item.trackingSource === 'camera' ? (
                            <Camera className="h-3 w-3 text-[#149A9A]" aria-hidden="true" />
                          ) : (
                            <MousePointer className="h-3 w-3 text-[#C7B99D]" aria-hidden="true" />
                          )}
                          <span>{sourceLabel(item.trackingSource)}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.placementResult === 'success'
                            ? tr.resultSuccess
                            : tr.resultMiss}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[#E8C96A]">
                          {item.metrics.motionScore !== null
                            ? `${Math.round(item.metrics.motionScore * 100)}%`
                            : t.dashboard.insufficientData}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Replay Canvas + Transport Controls + Rotation/Metrics Readout */}
        <div className="lg:col-span-8">
          <div className="overflow-hidden rounded-xl border border-[#D4AF37]/20 bg-[#090807]">
            <canvas
              ref={replayCanvasRef}
              className="block aspect-[1120/680] w-full"
              aria-label={tr.sectionTitle}
            />
          </div>

          {/* Canvas Legend */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A89B82]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 border border-[#E8C96A] bg-[#E8C96A]/30" />
              {tr.legendPickup}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full border border-[#4AE3E3]" />
              {tr.legendTarget}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#4AE3E3]/50 ring-1 ring-[#4AE3E3]" />
              {tr.legendRelease}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-[#E8C96A]" />
              {tr.legendTraveled}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 border-t border-dashed border-[#A89B82]" />
              {tr.legendRemaining}
            </span>
          </div>

          {/* Notices for unavailable or brief sample states */}
          {selectedReplay && !selectedReplay.isPlayable && (
            <div
              role="status"
              className="mt-3 rounded-xl border border-[#E07A5F]/35 bg-[#1B1310] px-4 py-3 text-xs text-[#F4B8A8]"
            >
              <div className="font-semibold">{tr.unavailableTitle}</div>
              <p className="mt-0.5 text-[#EDE3CE]/80">
                {getUnavailableReasonText(selectedReplay)}
              </p>
            </div>
          )}

          {selectedReplay &&
            selectedReplay.isPlayable &&
            !selectedReplay.hasSufficientMotionMetrics && (
              <div
                role="status"
                className="mt-3 rounded-xl border border-[#D4AF37]/30 bg-[#1B1712] px-4 py-2.5 text-xs text-[#C7B99D]"
              >
                {tr.briefSampleNotice}
              </div>
            )}

          {/* Transport Controls */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/15 bg-[#090807]/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!selectedReplay?.isPlayable}
                onClick={handleTogglePlay}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#090807] hover:bg-[#E8C96A] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr.pauseBtn}</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>{tr.playBtn}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!selectedReplay?.isPlayable}
                onClick={handleRestart}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#12100D] px-3 py-2 text-xs font-medium text-[#EDE3CE] hover:bg-[#1B1712] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr.restartBtn}</span>
              </button>
            </div>

            {/* Scrubber & Time */}
            <div className="flex min-w-[190px] flex-1 items-center gap-3">
              <label className="sr-only" htmlFor="replay-timeline-scrubber">
                {tr.scrubberLabel}
              </label>
              <input
                id="replay-timeline-scrubber"
                type="range"
                min={0}
                max={
                  selectedReplay?.isPlayable
                    ? Math.max(1, selectedReplay.totalDurationMs)
                    : 100
                }
                step={1}
                value={selectedReplay?.isPlayable ? currentTimeMs : 0}
                disabled={!selectedReplay?.isPlayable}
                onChange={(e) => handleScrub(Number(e.target.value))}
                aria-label={tr.scrubberLabel}
                className="h-1.5 w-full accent-[#E8C96A] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
              />
              <span
                className="shrink-0 font-mono text-xs text-[#EDE3CE] tabular-nums"
                aria-label={tr.elapsedLabel}
              >
                {formatTimeSec(currentTimeMs)} /{' '}
                {formatTimeSec(selectedReplay?.totalDurationMs ?? 0)}
              </span>
            </div>

            {/* Speed Selector */}
            <div
              className="flex items-center gap-1"
              role="group"
              aria-label={tr.speedLabel}
            >
              {REPLAY_SPECS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  aria-pressed={speed === spd}
                  disabled={!selectedReplay?.isPlayable}
                  onClick={() => setSpeed(spd)}
                  className={`rounded-md border px-2 py-1 font-mono text-xs tabular-nums transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    speed === spd
                      ? 'border-[#4AE3E3] bg-[#149A9A]/25 text-[#4AE3E3]'
                      : 'border-[#D4AF37]/20 bg-[#12100D] text-[#A89B82] hover:text-[#EDE3CE]'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          {/* Selected Attempt Rotation + Metrics Breakdown */}
          {selectedReplay && (
            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#D4AF37]/15 pt-4 md:grid-cols-2">
              {/* Rotation Visualization */}
              <div className="rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#E8C96A]">
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr.rotationTitle}</span>
                </div>

                {selectedReplay.rotation?.available ? (
                  <div className="mt-3 flex items-center gap-4">
                    <RotationAngleDial
                      initialDeg={selectedReplay.rotation.initialDeg}
                      finalDeg={selectedReplay.rotation.finalDeg}
                      targetDeg={selectedReplay.rotation.targetDeg}
                      liveDeg={
                        currentFrame?.rotationDeg ??
                        selectedReplay.rotation.initialDeg
                      }
                    />
                    <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2 text-xs">
                      <div>
                        <dt className="text-[#A89B82]">{tr.rotationInitial}</dt>
                        <dd className="font-mono font-semibold text-[#EDE3CE] tabular-nums">
                          {selectedReplay.rotation.initialDeg.toFixed(1)}°
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#A89B82]">{tr.rotationFinal}</dt>
                        <dd className="font-mono font-semibold text-[#E8C96A] tabular-nums">
                          {selectedReplay.rotation.finalDeg.toFixed(1)}°
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#A89B82]">{tr.rotationTarget}</dt>
                        <dd className="font-mono font-semibold text-[#4AE3E3] tabular-nums">
                          {selectedReplay.rotation.targetDeg.toFixed(1)}°
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#A89B82]">{tr.rotationError}</dt>
                        <dd className="font-mono font-semibold text-[#EDE3CE] tabular-nums">
                          {selectedReplay.rotation.errorDeg.toFixed(1)}°
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="inline text-[#A89B82]">
                          {tr.rotationAdjustments}:{' '}
                        </dt>
                        <dd className="inline font-mono font-semibold text-[#EDE3CE] tabular-nums">
                          {selectedReplay.rotation.rotationEvents}
                        </dd>
                      </div>
                    </dl>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-[#A89B82]">
                    {tr.rotationUnavailable}
                  </p>
                )}
              </div>

              {/* Recorded Attempt Metrics Summary */}
              <div className="rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60 p-4">
                <div className="text-xs font-semibold text-[#E8C96A]">
                  {tr.metricsTitle}
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-[#A89B82]">
                      {t.dashboard.targetAccuracyLabel}
                    </dt>
                    <dd className="font-mono font-semibold text-[#EDE3CE] tabular-nums">
                      {formatPct(selectedReplay.metrics.targetAccuracy)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#A89B82]">
                      {t.dashboard.smoothnessLabel}
                    </dt>
                    <dd className="font-mono font-semibold text-[#149A9A] tabular-nums">
                      {formatPct(selectedReplay.metrics.movementSmoothness)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#A89B82]">
                      {t.dashboard.holdingStabilityLabel}
                    </dt>
                    <dd className="font-mono font-semibold text-[#149A9A] tabular-nums">
                      {formatPct(selectedReplay.metrics.holdingStability)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#A89B82]">
                      {t.dashboard.pathEfficiencyLabel}
                    </dt>
                    <dd className="font-mono font-semibold text-[#EDE3CE] tabular-nums">
                      {formatPct(selectedReplay.metrics.pathEfficiency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#A89B82]">{tr.metricPathLength}</dt>
                    <dd className="font-mono font-semibold text-[#EDE3CE] tabular-nums">
                      {selectedReplay.metrics.actualPathLengthPx !== null
                        ? `${selectedReplay.metrics.actualPathLengthPx} px`
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#A89B82]">{tr.metricDirectDistance}</dt>
                    <dd className="font-mono font-semibold text-[#EDE3CE] tabular-nums">
                      {selectedReplay.metrics.directDistancePx !== null
                        ? `${selectedReplay.metrics.directDistancePx} px`
                        : '—'}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* First vs Last Attempt Comparison */}
      <div className="mt-8 border-t border-[#D4AF37]/15 pt-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#E8C96A]">
              {tr.comparisonTitle}
              {comparisonPieceId
                ? ` · ${PIECE_LABELS[comparisonPieceId][language]}`
                : ''}
            </h3>
            <p className="mt-1 text-xs text-[#A89B82]">{tr.comparisonSubtitle}</p>
          </div>

          {comparison?.canCompare && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={comparisonMode === 'overlay'}
                onClick={() => setComparisonMode('overlay')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  comparisonMode === 'overlay'
                    ? 'border-[#E8C96A] bg-[#E8C96A]/15 text-[#E8C96A]'
                    : 'border-[#D4AF37]/20 bg-[#090807] text-[#A89B82] hover:text-[#EDE3CE]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr.comparisonModeOverlay}</span>
              </button>
              <button
                type="button"
                aria-pressed={comparisonMode === 'sideBySide'}
                onClick={() => setComparisonMode('sideBySide')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  comparisonMode === 'sideBySide'
                    ? 'border-[#E8C96A] bg-[#E8C96A]/15 text-[#E8C96A]'
                    : 'border-[#D4AF37]/20 bg-[#090807] text-[#A89B82] hover:text-[#EDE3CE]'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr.comparisonModeSideBySide}</span>
              </button>
            </div>
          )}
        </div>

        {!comparisonPieceId ? (
          <div className="mt-4 rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60 p-5 text-center text-xs text-[#A89B82]">
            {tr.comparisonSelectPrompt}
          </div>
        ) : !comparison || !comparison.canCompare ? (
          <div className="mt-4 rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60 p-5 text-center text-xs text-[#A89B82]">
            {comparison?.unavailableReason === 'no_attempts'
              ? tr.comparisonNoAttempts
              : comparison?.unavailableReason === 'single_attempt'
                ? tr.comparisonSingleAttempt
                : tr.comparisonInsufficientValid}
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Comparison Visual Canvases */}
            <div className="lg:col-span-6">
              {comparisonMode === 'overlay' ? (
                <div>
                  <div className="overflow-hidden rounded-xl border border-[#D4AF37]/20 bg-[#090807]">
                    <canvas
                      ref={overlayCompareCanvasRef}
                      className="block aspect-[1120/680] w-full"
                      aria-label={tr.comparisonTitle}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#A89B82]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#E8C96A]" />
                      {tr.comparisonFirstLabel} (#
                      {(comparison.firstAttempt?.attemptIndex ?? 0) + 1})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-0.5 w-4 bg-[#4AE3E3]" />
                      {tr.comparisonLastLabel} (#
                      {(comparison.lastAttempt?.attemptIndex ?? 0) + 1})
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-xs font-medium text-[#E8C96A]">
                      {tr.comparisonFirstLabel} (#
                      {(comparison.firstAttempt?.attemptIndex ?? 0) + 1})
                    </div>
                    <div className="overflow-hidden rounded-xl border border-[#D4AF37]/20 bg-[#090807]">
                      <canvas
                        ref={firstCompareCanvasRef}
                        className="block aspect-[1120/680] w-full"
                        aria-label={tr.comparisonFirstLabel}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 text-xs font-medium text-[#4AE3E3]">
                      {tr.comparisonLastLabel} (#
                      {(comparison.lastAttempt?.attemptIndex ?? 0) + 1})
                    </div>
                    <div className="overflow-hidden rounded-xl border border-[#149A9A]/30 bg-[#090807]">
                      <canvas
                        ref={lastCompareCanvasRef}
                        className="block aspect-[1120/680] w-full"
                        aria-label={tr.comparisonLastLabel}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Numeric Comparison Table */}
            <div className="lg:col-span-6">
              <div className="overflow-x-auto rounded-xl border border-[#D4AF37]/15 bg-[#090807]/60">
                <table className="w-full text-start text-xs">
                  <thead className="border-b border-[#D4AF37]/15 text-[#A89B82]">
                    <tr>
                      <th className="px-3.5 py-2.5 text-start font-semibold">
                        {tr.comparisonMetricLabel}
                      </th>
                      <th className="px-3.5 py-2.5 text-end font-semibold text-[#E8C96A]">
                        {tr.comparisonFirstLabel}
                      </th>
                      <th className="px-3.5 py-2.5 text-end font-semibold text-[#4AE3E3]">
                        {tr.comparisonLastLabel}
                      </th>
                      <th className="px-3.5 py-2.5 text-end font-semibold">
                        {tr.comparisonDeltaLabel}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D4AF37]/10">
                    <tr>
                      <td className="px-3.5 py-2.5 text-[#EDE3CE]">
                        {tr.metricPathLength}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#C7B99D]">
                        {comparison.firstAttempt?.metrics.actualPathLengthPx !==
                        null
                          ? `${comparison.firstAttempt?.metrics.actualPathLengthPx} px`
                          : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#EDE3CE]">
                        {comparison.lastAttempt?.metrics.actualPathLengthPx !==
                        null
                          ? `${comparison.lastAttempt?.metrics.actualPathLengthPx} px`
                          : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#E8C96A]">
                        {formatDelta(
                          comparison.deltas?.pathLengthPxDiff ?? null,
                          ' px'
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 text-[#EDE3CE]">
                        {t.dashboard.pathEfficiencyLabel}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#C7B99D]">
                        {formatPct(
                          comparison.firstAttempt?.metrics.pathEfficiency ?? null
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#EDE3CE]">
                        {formatPct(
                          comparison.lastAttempt?.metrics.pathEfficiency ?? null
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#E8C96A]">
                        {formatDelta(
                          comparison.deltas?.pathEfficiencyDiffPct ?? null,
                          '%'
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 text-[#EDE3CE]">
                        {t.dashboard.targetAccuracyLabel}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#C7B99D]">
                        {formatPct(
                          comparison.firstAttempt?.metrics.targetAccuracy ?? null
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#EDE3CE]">
                        {formatPct(
                          comparison.lastAttempt?.metrics.targetAccuracy ?? null
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#E8C96A]">
                        {formatDelta(
                          comparison.deltas?.targetAccuracyDiffPct ?? null,
                          '%'
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 text-[#EDE3CE]">
                        {t.dashboard.smoothnessLabel}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#C7B99D]">
                        {formatPct(
                          comparison.firstAttempt?.metrics.movementSmoothness ??
                            null
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#EDE3CE]">
                        {formatPct(
                          comparison.lastAttempt?.metrics.movementSmoothness ??
                            null
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#E8C96A]">
                        {formatDelta(
                          comparison.deltas?.smoothnessDiffPct ?? null,
                          '%'
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 text-[#EDE3CE]">
                        {t.dashboard.holdingStabilityLabel}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#C7B99D]">
                        {formatPct(
                          comparison.firstAttempt?.metrics.holdingStability ??
                            null
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#EDE3CE]">
                        {formatPct(
                          comparison.lastAttempt?.metrics.holdingStability ??
                            null
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#E8C96A]">
                        {formatDelta(
                          comparison.deltas?.holdingStabilityDiffPct ?? null,
                          '%'
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 text-[#EDE3CE]">
                        {tr.comparisonDurationLabel}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#C7B99D]">
                        {formatTimeSec(
                          comparison.firstAttempt?.totalDurationMs ?? 0
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#EDE3CE]">
                        {formatTimeSec(
                          comparison.lastAttempt?.totalDurationMs ?? 0
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono tabular-nums text-[#E8C96A]">
                        {comparison.deltas?.durationMsDiff !== null &&
                        comparison.deltas?.durationMsDiff !== undefined
                          ? `${comparison.deltas.durationMsDiff > 0 ? '+' : ''}${(
                              comparison.deltas.durationMsDiff / 1000
                            ).toFixed(2)}s`
                          : '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 text-[#EDE3CE]">
                        {tr.comparisonResultLabel}
                      </td>
                      <td className="px-3.5 py-2.5 text-end text-[#C7B99D]">
                        {comparison.firstAttempt?.placementResult === 'success'
                          ? tr.resultSuccess
                          : tr.resultMiss}
                      </td>
                      <td className="px-3.5 py-2.5 text-end text-[#EDE3CE]">
                        {comparison.lastAttempt?.placementResult === 'success'
                          ? tr.resultSuccess
                          : tr.resultMiss}
                      </td>
                      <td className="px-3.5 py-2.5 text-end font-mono text-[#A89B82]">
                        —
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
