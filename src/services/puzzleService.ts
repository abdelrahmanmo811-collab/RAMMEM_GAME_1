import type { PieceId, Point2D, PuzzlePieceState } from '../types/game';

export const MASK_IMAGE_URL = '/src/assets/images/pharaoh_mask_hero_1796929079981.jpg';
export const TEMPLE_BACKDROP_URL =
  '/src/assets/images/egyptian_temple_backdrop_1796929080643.jpg';
export const EMBLEM_URL = '/src/assets/images/ankh_medallion_emblem_1796929080960.jpg';

export const LOGICAL_CANVAS_WIDTH = 1120;
export const LOGICAL_CANVAS_HEIGHT = 680;

export const MASK_FRAME = {
  x: 375,
  y: 78,
  width: 370,
  height: 494,
};

type NormPoly = Array<[number, number]>;

/**
 * Outer silhouette of the pharaoh funerary mask in normalized [0..1] coordinates
 * matching pharaoh_mask_hero_1796929079981.jpg so studio black borders are cleanly masked out.
 */
const OUTER_MASK_SILHOUETTE: NormPoly = [
  [0.5, 0.075],
  [0.64, 0.085],
  [0.78, 0.135],
  [0.835, 0.215],
  [0.885, 0.345],
  [0.955, 0.525],
  [0.935, 0.565],
  [0.87, 0.568],
  [0.845, 0.655],
  [0.915, 0.715],
  [0.905, 0.785],
  [0.835, 0.885],
  [0.69, 0.948],
  [0.5, 0.968],
  [0.31, 0.948],
  [0.165, 0.885],
  [0.095, 0.785],
  [0.085, 0.715],
  [0.155, 0.655],
  [0.13, 0.568],
  [0.065, 0.565],
  [0.045, 0.525],
  [0.115, 0.345],
  [0.165, 0.215],
  [0.22, 0.135],
  [0.36, 0.085],
];

interface PieceGeometryDef {
  id: PieceId;
  outer: NormPoly;
  holes?: NormPoly[];
  /** Scatter anchor on logical 1120x680 canvas */
  scatterPos: Point2D;
  initialRotationDeg: number;
}

const PIECE_GEOMETRIES: PieceGeometryDef[] = [
  {
    id: 'forehead',
    outer: [
      [0.04, 0.06],
      [0.96, 0.06],
      [0.96, 0.345],
      [0.7, 0.345],
      [0.5, 0.332],
      [0.3, 0.345],
      [0.04, 0.345],
    ],
    scatterPos: { x: 185, y: 155 },
    initialRotationDeg: -14,
  },
  {
    id: 'left_eye',
    outer: [
      [0.275, 0.345],
      [0.455, 0.34],
      [0.455, 0.445],
      [0.275, 0.445],
    ],
    scatterPos: { x: 165, y: 345 },
    initialRotationDeg: 10,
  },
  {
    id: 'right_eye',
    outer: [
      [0.545, 0.34],
      [0.725, 0.345],
      [0.725, 0.445],
      [0.545, 0.445],
    ],
    scatterPos: { x: 950, y: 340 },
    initialRotationDeg: -12,
  },
  {
    id: 'nose',
    outer: [
      [0.455, 0.34],
      [0.5, 0.332],
      [0.545, 0.34],
      [0.558, 0.545],
      [0.442, 0.545],
    ],
    scatterPos: { x: 935, y: 170 },
    initialRotationDeg: 16,
  },
  {
    id: 'cheeks',
    outer: [
      [0.03, 0.345],
      [0.3, 0.345],
      [0.5, 0.332],
      [0.7, 0.345],
      [0.97, 0.345],
      [0.97, 0.58],
      [0.72, 0.562],
      [0.558, 0.545],
      [0.442, 0.545],
      [0.28, 0.562],
      [0.03, 0.58],
    ],
    holes: [
      [
        [0.275, 0.345],
        [0.455, 0.34],
        [0.455, 0.445],
        [0.275, 0.445],
      ],
      [
        [0.545, 0.34],
        [0.725, 0.345],
        [0.725, 0.445],
        [0.545, 0.445],
      ],
      [
        [0.455, 0.34],
        [0.5, 0.332],
        [0.545, 0.34],
        [0.558, 0.545],
        [0.442, 0.545],
      ],
    ],
    scatterPos: { x: 185, y: 525 },
    initialRotationDeg: 0,
  },
  {
    id: 'lower_face',
    outer: [
      [0.03, 0.58],
      [0.28, 0.562],
      [0.442, 0.545],
      [0.558, 0.545],
      [0.72, 0.562],
      [0.97, 0.58],
      [0.97, 0.98],
      [0.03, 0.98],
    ],
    scatterPos: { x: 935, y: 525 },
    initialRotationDeg: 11,
  },
];

export interface PieceSpriteAsset {
  id: PieceId;
  canvas: HTMLCanvasElement;
  /** Center offset inside the sprite canvas relative to piece bounding box center */
  spriteWidth: number;
  spriteHeight: number;
  /** Target center in logical canvas coordinates */
  targetCenter: Point2D;
  /** Local polygon paths relative to piece center for outlines/hit glow */
  localOuter: Point2D[];
  localHoles: Point2D[][];
}

function getBounds(poly: NormPoly): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const [x, y] of poly) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

function tracePoly(
  ctx: CanvasRenderingContext2D,
  points: Point2D[],
  offsetX = 0,
  offsetY = 0
): void {
  if (points.length === 0) return;
  ctx.moveTo(points[0].x + offsetX, points[0].y + offsetY);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i].x + offsetX, points[i].y + offsetY);
  }
  ctx.closePath();
}

function buildMasterMaskCanvas(maskImage: HTMLImageElement | null): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = MASK_FRAME.width;
  c.height = MASK_FRAME.height;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.save();
  ctx.beginPath();
  OUTER_MASK_SILHOUETTE.forEach(([nx, ny], idx) => {
    const px = nx * MASK_FRAME.width;
    const py = ny * MASK_FRAME.height;
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.clip();

  if (maskImage && maskImage.complete && maskImage.naturalWidth > 0) {
    ctx.drawImage(maskImage, 0, 0, MASK_FRAME.width, MASK_FRAME.height);
  } else {
    // Rich procedural gold-and-lapis fallback if image is still loading
    const grad = ctx.createLinearGradient(0, 0, MASK_FRAME.width, MASK_FRAME.height);
    grad.addColorStop(0, '#E8C96A');
    grad.addColorStop(0.5, '#C89B2B');
    grad.addColorStop(1, '#7D5A12');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, MASK_FRAME.width, MASK_FRAME.height);

    ctx.strokeStyle = '#144B7A';
    ctx.lineWidth = 8;
    for (let y = 30; y < MASK_FRAME.height; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(MASK_FRAME.width, y);
      ctx.stroke();
    }
  }
  ctx.restore();
  return c;
}

export function buildPieceSprites(
  maskImage: HTMLImageElement | null
): Record<PieceId, PieceSpriteAsset> {
  const master = buildMasterMaskCanvas(maskImage);
  const assets = {} as Record<PieceId, PieceSpriteAsset>;
  const pad = 12;

  for (const def of PIECE_GEOMETRIES) {
    const b = getBounds(def.outer);
    const boxX = b.minX * MASK_FRAME.width;
    const boxY = b.minY * MASK_FRAME.height;
    const boxW = Math.max(40, (b.maxX - b.minX) * MASK_FRAME.width);
    const boxH = Math.max(40, (b.maxY - b.minY) * MASK_FRAME.height);

    const centerInMaskX = boxX + boxW / 2;
    const centerInMaskY = boxY + boxH / 2;

    const targetCenter: Point2D = {
      x: MASK_FRAME.x + centerInMaskX,
      y: MASK_FRAME.y + centerInMaskY,
    };

    const spriteW = Math.ceil(boxW + pad * 2);
    const spriteH = Math.ceil(boxH + pad * 2);

    const localOuter: Point2D[] = def.outer.map(([nx, ny]) => ({
      x: nx * MASK_FRAME.width - centerInMaskX,
      y: ny * MASK_FRAME.height - centerInMaskY,
    }));

    const localHoles: Point2D[][] = (def.holes ?? []).map((hole) =>
      hole.map(([nx, ny]) => ({
        x: nx * MASK_FRAME.width - centerInMaskX,
        y: ny * MASK_FRAME.height - centerInMaskY,
      }))
    );

    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = spriteW;
    spriteCanvas.height = spriteH;
    const ctx = spriteCanvas.getContext('2d');

    if (ctx) {
      const originX = spriteW / 2;
      const originY = spriteH / 2;

      ctx.save();
      ctx.beginPath();
      tracePoly(ctx, localOuter, originX, originY);
      localHoles.forEach((h) => tracePoly(ctx, h, originX, originY));
      ctx.clip('evenodd');

      // Draw exact slice from master mask canvas
      ctx.drawImage(
        master,
        originX - centerInMaskX,
        originY - centerInMaskY
      );

      // Subtle bevel edge along the inner cut seam
      ctx.strokeStyle = 'rgba(246, 226, 165, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      tracePoly(ctx, localOuter, originX, originY);
      localHoles.forEach((h) => tracePoly(ctx, h, originX, originY));
      ctx.stroke();

      ctx.restore();
    }

    assets[def.id] = {
      id: def.id,
      canvas: spriteCanvas,
      spriteWidth: spriteW,
      spriteHeight: spriteH,
      targetCenter,
      localOuter,
      localHoles,
    };
  }

  return assets;
}

export function createInitialPieces(
  sprites: Record<PieceId, PieceSpriteAsset>,
  rotationEnabled: boolean
): PuzzlePieceState[] {
  return PIECE_GEOMETRIES.map((def) => {
    const sprite = sprites[def.id];
    const jitterX = (Math.random() - 0.5) * 28;
    const jitterY = (Math.random() - 0.5) * 24;
    return {
      id: def.id,
      x: def.scatterPos.x + jitterX,
      y: def.scatterPos.y + jitterY,
      targetX: sprite.targetCenter.x,
      targetY: sprite.targetCenter.y,
      rotationDeg: rotationEnabled ? def.initialRotationDeg : 0,
      targetRotationDeg: 0,
      width: sprite.spriteWidth,
      height: sprite.spriteHeight,
      placed: false,
      attempts: 0,
      lastErrorFeedbackAt: 0,
    };
  });
}

export function pointInPolygon(px: number, py: number, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function toLocalPieceCoords(
  piece: PuzzlePieceState,
  canvasX: number,
  canvasY: number,
  pieceScale = 1
): Point2D {
  const safeScale = Math.max(0.01, pieceScale);
  const dx = (canvasX - piece.x) / safeScale;
  const dy = (canvasY - piece.y) / safeScale;
  const rad = (-piece.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: dx * cos - dy * sin,
    y: dx * sin + dy * cos,
  };
}

export function toCanvasPieceCoords(
  piece: PuzzlePieceState,
  localX: number,
  localY: number,
  pieceScale = 1
): Point2D {
  const rad = (piece.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: piece.x + (localX * cos - localY * sin) * pieceScale,
    y: piece.y + (localX * sin + localY * cos) * pieceScale,
  };
}

export function isPointInsidePieceHole(
  piece: PuzzlePieceState,
  sprite: PieceSpriteAsset,
  canvasX: number,
  canvasY: number,
  pieceScale = 1
): boolean {
  if (sprite.localHoles.length === 0) return false;
  const local = toLocalPieceCoords(piece, canvasX, canvasY, pieceScale);
  for (const hole of sprite.localHoles) {
    if (pointInPolygon(local.x, local.y, hole)) {
      return true;
    }
  }
  return false;
}

export function hitTestPiece(
  piece: PuzzlePieceState,
  sprite: PieceSpriteAsset,
  canvasX: number,
  canvasY: number,
  pieceScale = 1
): boolean {
  if (piece.placed) return false;
  const local = toLocalPieceCoords(piece, canvasX, canvasY, pieceScale);

  if (!pointInPolygon(local.x, local.y, sprite.localOuter)) {
    return false;
  }
  for (const hole of sprite.localHoles) {
    if (pointInPolygon(local.x, local.y, hole)) {
      return false;
    }
  }
  return true;
}

/**
 * Returns verified pickup/grab anchor coordinates strictly inside solid visible regions
 * of a piece (handling pieces like `cheeks` whose geometric center sits inside the nose cutout).
 */
export function getPieceSolidGrabAnchors(
  piece: PuzzlePieceState,
  sprite: PieceSpriteAsset,
  pieceScale = 1
): Point2D[] {
  const candidates: Point2D[] =
    piece.id === 'cheeks'
      ? [
          // Left visible cheek/wing center, right visible cheek/wing center,
          // and lower solid cheek pads under each eye socket
          toCanvasPieceCoords(piece, -118, 8, pieceScale),
          toCanvasPieceCoords(piece, 118, 8, pieceScale),
          toCanvasPieceCoords(piece, -52, 22, pieceScale),
          toCanvasPieceCoords(piece, 52, 22, pieceScale),
        ]
      : [{ x: piece.x, y: piece.y }];

  const valid = candidates.filter((pt) =>
    hitTestPiece(piece, sprite, pt.x, pt.y, pieceScale)
  );
  if (valid.length > 0) return valid;

  // Fallback scan over piece outer bounding box only if rotated/edge-case misses presets
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const v of sprite.localOuter) {
    minX = Math.min(minX, v.x);
    maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y);
    maxY = Math.max(maxY, v.y);
  }
  for (let gx = 0.2; gx <= 0.8; gx += 0.2) {
    for (let gy = 0.2; gy <= 0.8; gy += 0.2) {
      const cand = toCanvasPieceCoords(
        piece,
        minX + (maxX - minX) * gx,
        minY + (maxY - minY) * gy,
        pieceScale
      );
      if (hitTestPiece(piece, sprite, cand.x, cand.y, pieceScale)) {
        return [cand];
      }
    }
  }

  return [];
}

export function normalizeAngleDiff(a: number, b: number): number {
  let diff = ((a - b + 180) % 360 + 360) % 360 - 180;
  if (diff < -180) diff += 360;
  return Math.abs(diff);
}
