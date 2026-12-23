import type {
  CanvasDocument,
  CanvasLayer,
  DrawStrokeLayer,
  FontFamilyId,
  FrameStyle,
  PhotoAdjustments,
  ShapeLayer,
  StickerLayer,
  TextLayer,
} from '../types/editor';
import { getStickerById, stickerToDataUrl } from '../stickers/catalog';

export const CANVAS_WIDTH = 384;
export const DOTS_PER_MM = 8;

export const FRAME_STYLES: { id: FrameStyle; label: string }[] = [
  { id: 'none', label: 'Без рамки' },
  { id: 'thin', label: 'Тонка' },
  { id: 'double', label: 'Подвійна' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'film', label: 'Плівка 35mm' },
  { id: 'dashed', label: 'Пунктир' },
  { id: 'corners', label: 'Кутики' },
  { id: 'stamp', label: 'Марка' },
];

export function getFrameLabel(frame: FrameStyle): string {
  return FRAME_STYLES.find((f) => f.id === frame)?.label ?? 'Без рамки';
}

export function createDefaultDocument(): CanvasDocument {
  return {
    width: CANVAS_WIDTH,
    height: 304, // 38 mm
    autoHeight: false,
    background: '#FFFFFF',
    frame: 'thin',
    basePhoto: null,
    layers: [
      {
        id: 'welcome-text',
        type: 'text',
        text: 'Привіт!\nЦе DinoPrint 🦖',
        x: CANVAS_WIDTH / 2,
        y: 128,
        width: 320,
        rotation: 0,
        fontFamily: 'Oswald',
        fontSize: 40,
        bold: true,
        italic: false,
        align: 'center',
        badgeStyle: 'none',
        color: '#000000',
      },
      {
        id: 'welcome-sub',
        type: 'text',
        text: 'Додай фото, стікер або намалюй пальцем',
        x: CANVAS_WIDTH / 2,
        y: 222,
        width: 310,
        rotation: 0,
        fontFamily: 'Inter',
        fontSize: 16,
        bold: false,
        italic: false,
        align: 'center',
        badgeStyle: 'white_pill',
        color: '#000000',
      },
    ],
  };
}

// ---------- Image cache ----------

const MAX_IMAGE_CACHE = 64;
const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      imageCache.delete(src);
      reject(new Error('Не вдалося завантажити зображення'));
    };
    img.src = src;
  });

  if (imageCache.size >= MAX_IMAGE_CACHE) {
    const firstKey = imageCache.keys().next().value;
    if (firstKey !== undefined) imageCache.delete(firstKey);
  }
  imageCache.set(src, promise);
  return promise;
}

async function ensureFontLoaded(
  fontFamily: FontFamilyId,
  fontSize: number,
  bold: boolean,
  italic: boolean
): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const style = italic ? 'italic ' : '';
  const weight = bold ? '700 ' : '400 ';
  try {
    await document.fonts.load(`${style}${weight}${fontSize}px "${fontFamily}"`);
  } catch {
    // Fallback gracefully to system font
  }
}

// ---------- Photo geometry & adjustments ----------

export function getFrameInsets(frame: FrameStyle): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  switch (frame) {
    case 'polaroid':
      return { top: 20, right: 20, bottom: 88, left: 20 };
    case 'film':
      return { top: 10, right: 38, bottom: 10, left: 38 };
    case 'stamp':
      return { top: 22, right: 22, bottom: 22, left: 22 };
    case 'double':
      return { top: 20, right: 20, bottom: 20, left: 20 };
    case 'thin':
    case 'dashed':
    case 'corners':
      return { top: 14, right: 14, bottom: 14, left: 14 };
    case 'none':
    default:
      return { top: 0, right: 0, bottom: 0, left: 0 };
  }
}

function getRotatedDims(
  w: number,
  h: number,
  rotate: number
): { w: number; h: number } {
  const rad = (rotate * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    w: w * cos + h * sin,
    h: w * sin + h * cos,
  };
}

export function computeDocumentHeightForPhoto(
  img: { naturalWidth: number; naturalHeight: number; width?: number; height?: number },
  adjustments: PhotoAdjustments,
  frame: FrameStyle = 'none'
): number {
  const natW = img.naturalWidth || img.width || CANVAS_WIDTH;
  const natH = img.naturalHeight || img.height || CANVAS_WIDTH;
  const rotated = getRotatedDims(natW, natH, adjustments.rotate);
  const insets = getFrameInsets(frame);
  const innerW = Math.max(80, CANVAS_WIDTH - insets.left - insets.right);

  let innerH: number;
  switch (adjustments.cropAspect) {
    case '1:1':
      innerH = innerW;
      break;
    case '3:4':
      innerH = Math.round((innerW * 4) / 3);
      break;
    case '4:3':
      innerH = Math.round((innerW * 3) / 4);
      break;
    case 'polaroid':
      innerH = innerW;
      break;
    case 'original':
    default: {
      const ratio = rotated.h / Math.max(1, rotated.w);
      innerH = Math.round(innerW * ratio);
      break;
    }
  }

  let extraBottom = 0;
  if (adjustments.cropAspect === 'polaroid' && frame !== 'polaroid') {
    extraBottom = 72;
  }

  const totalH = Math.round(insets.top + innerH + insets.bottom + extraBottom);
  return Math.max(120, Math.min(2400, totalH));
}

function clampByte(v: number): number {
  if (v < 0) return 0;
  if (v > 255) return 255;
  return v | 0;
}

/**
 * Applies grayscale thermal toning: brightness (-100..100), contrast (-100..100),
 * gamma (0.4..2.2), 3x3 unsharp-mask sharpen (0..100), and invert.
 */
export function applyAdjustmentsToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  adj: PhotoAdjustments
): void {
  if (w <= 0 || h <= 0) return;

  const isNeutral =
    adj.brightness === 0 &&
    adj.contrast === 0 &&
    Math.abs(adj.gamma - 1) < 0.005 &&
    adj.sharpen === 0 &&
    !adj.invert;

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const pixelCount = w * h;

  // Build 256-entry lookup table for brightness + contrast + gamma
  const lut = new Uint8ClampedArray(256);
  const bOffset = adj.brightness * 2.55;
  const cVal = Math.max(-100, Math.min(100, adj.contrast)) * 2.55;
  const cFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
  const invGamma = 1 / Math.max(0.25, Math.min(3, adj.gamma || 1));

  for (let i = 0; i < 256; i++) {
    let v = i + bOffset;
    v = cFactor * (v - 128) + 128;
    v = Math.max(0, Math.min(255, v));
    if (Math.abs(invGamma - 1) >= 0.005) {
      v = Math.pow(v / 255, invGamma) * 255;
    }
    lut[i] = clampByte(Math.round(v));
  }

  // Grayscale + LUT pass
  const lum = new Uint8Array(pixelCount);
  for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
    const a = data[i + 3];
    // Composite transparent pixels over crisp white thermal paper
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];
    if (a < 255) {
      const alpha = a / 255;
      r = r * alpha + 255 * (1 - alpha);
      g = g * alpha + 255 * (1 - alpha);
      b = b * alpha + 255 * (1 - alpha);
    }
    const gray = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    lum[p] = isNeutral ? gray : lut[gray];
  }

  // Optional 3x3 unsharp-mask sharpen pass
  let out = lum;
  if (adj.sharpen > 0 && w >= 3 && h >= 3) {
    const amount = (Math.max(0, Math.min(100, adj.sharpen)) / 100) * 1.5;
    const sharpened = new Uint8Array(pixelCount);
    sharpened.set(lum);

    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        const blur =
          (lum[idx - w - 1] +
            2 * lum[idx - w] +
            lum[idx - w + 1] +
            2 * lum[idx - 1] +
            4 * lum[idx] +
            2 * lum[idx + 1] +
            lum[idx + w - 1] +
            2 * lum[idx + w] +
            lum[idx + w + 1]) >>
          4;
        const detail = lum[idx] - blur;
        sharpened[idx] = clampByte(Math.round(lum[idx] + detail * amount));
      }
    }
    out = sharpened;
  }

  // Write back RGBA (always opaque on thermal paper)
  for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
    const v = adj.invert ? 255 - out[p] : out[p];
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
}

const MAX_PHOTO_CACHE = 4;
const processedPhotoCache = new Map<string, HTMLCanvasElement>();

function makeProcessedPhotoKey(
  src: string,
  canvasW: number,
  canvasH: number,
  adj: PhotoAdjustments,
  frame: FrameStyle
): string {
  const srcTag = `${src.length}:${src.slice(0, 32)}:${src.slice(-24)}`;
  return `${srcTag}|${canvasW}x${canvasH}|${frame}|${adj.brightness}|${adj.contrast}|${adj.gamma}|${adj.sharpen}|${adj.invert}|${adj.rotate}|${adj.flipX}|${adj.flipY}|${adj.fit}|${adj.cropAspect}|${adj.scale ?? 1}|${adj.offsetX ?? 0}|${adj.offsetY ?? 0}`;
}

function drawBasePhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasW: number,
  canvasH: number,
  adj: PhotoAdjustments,
  frame: FrameStyle,
  cacheKey?: string
): void {
  const insets = getFrameInsets(frame);
  const extraBottom = adj.cropAspect === 'polaroid' && frame !== 'polaroid' ? 72 : 0;
  const destX = insets.left;
  const destY = insets.top;
  const destW = Math.max(1, canvasW - insets.left - insets.right);
  const destH = Math.max(1, canvasH - insets.top - insets.bottom - extraBottom);

  const key = cacheKey
    ? makeProcessedPhotoKey(cacheKey, canvasW, canvasH, adj, frame)
    : null;
  let photoCanvas = key ? processedPhotoCache.get(key) ?? null : null;

  if (!photoCanvas) {
    // Offscreen canvas for the photo slot so adjustments don't affect frame or layers
    photoCanvas = document.createElement('canvas');
    photoCanvas.width = Math.round(destW);
    photoCanvas.height = Math.round(destH);
    const pCtx = photoCanvas.getContext('2d');
    if (!pCtx) return;

    pCtx.fillStyle = '#FFFFFF';
    pCtx.fillRect(0, 0, photoCanvas.width, photoCanvas.height);

    // Rotate, flip, zoom & pan smoothly for both 90°-snapped and free angles
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const rotated = getRotatedDims(natW, natH, adj.rotate);

    const scaleX = photoCanvas.width / Math.max(1, rotated.w);
    const scaleY = photoCanvas.height / Math.max(1, rotated.h);
    const baseScale = adj.fit === 'contain' ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY);
    const userScale = Math.max(0.4, Math.min(3.5, adj.scale ?? 1));
    const totalScale = baseScale * userScale;

    const drawW = natW * totalScale;
    const drawH = natH * totalScale;

    pCtx.save();
    pCtx.translate(
      photoCanvas.width / 2 + (adj.offsetX ?? 0),
      photoCanvas.height / 2 + (adj.offsetY ?? 0)
    );
    if (adj.flipX || adj.flipY) {
      pCtx.scale(adj.flipX ? -1 : 1, adj.flipY ? -1 : 1);
    }
    if (adj.rotate !== 0) {
      pCtx.rotate((adj.rotate * Math.PI) / 180);
    }
    pCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    pCtx.restore();

    applyAdjustmentsToCanvas(pCtx, photoCanvas.width, photoCanvas.height, adj);

    if (key) {
      if (processedPhotoCache.size >= MAX_PHOTO_CACHE) {
        const firstKey = processedPhotoCache.keys().next().value;
        if (firstKey !== undefined) processedPhotoCache.delete(firstKey);
      }
      processedPhotoCache.set(key, photoCanvas);
    }
  }

  ctx.drawImage(photoCanvas, destX, destY);

  // Bold polaroid border when aspect is polaroid without explicit polaroid frame
  if (adj.cropAspect === 'polaroid' && frame === 'none') {
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.strokeRect(destX + 2, destY + 2, destW - 4, destH - 4);
    ctx.restore();
  }
}

export async function createProcessedPhotoDataUrl(
  img: HTMLImageElement,
  adj: PhotoAdjustments,
  frame: FrameStyle = 'none'
): Promise<{ dataUrl: string; width: number; height: number }> {
  const height = computeDocumentHeightForPhoto(img, adj, frame);
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D недоступний');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_WIDTH, height);
  drawBasePhoto(ctx, img, CANVAS_WIDTH, height, adj, frame);
  if (frame !== 'none') {
    drawFrame(ctx, CANVAS_WIDTH, height, frame);
  }
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: CANVAS_WIDTH,
    height,
  };
}

// ---------- Frames ----------

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: FrameStyle
): void {
  if (frame === 'none') return;
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';

  switch (frame) {
    case 'thin': {
      ctx.lineWidth = 3;
      ctx.strokeRect(8.5, 8.5, w - 17, h - 17);
      break;
    }

    case 'double': {
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 16, w - 32, h - 32);
      break;
    }

    case 'polaroid': {
      // Bold outer Polaroid frame (clearly visible on 203 dpi thermal paper)
      ctx.lineWidth = 5;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      // Bold inner photo aperture border
      const insets = getFrameInsets('polaroid');
      ctx.lineWidth = 4;
      ctx.strokeRect(
        insets.left - 2,
        insets.top - 2,
        w - insets.left - insets.right + 4,
        h - insets.top - insets.bottom + 4
      );
      // Clean minimal polaroid bottom accent line
      ctx.fillStyle = '#000000';
      ctx.fillRect(w / 2 - 26, h - 24, 52, 4);
      break;
    }

    case 'film': {
      const railW = 36;
      // Top and bottom black bars
      ctx.fillRect(0, 0, w, 10);
      ctx.fillRect(0, h - 10, w, 10);
      // Left and right film rails
      ctx.fillRect(0, 0, railW, h);
      ctx.fillRect(w - railW, 0, railW, h);
      // Inner frame hairline
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      ctx.strokeRect(railW, 10, w - railW * 2, h - 20);
      // White sprocket holes
      ctx.fillStyle = '#FFFFFF';
      const holeW = 16;
      const holeH = 22;
      const step = 38;
      const startY = 18;
      for (let y = startY; y + holeH < h - 12; y += step) {
        drawRoundedRectPath(ctx, (railW - holeW) / 2, y, holeW, holeH, 4);
        ctx.fill();
        drawRoundedRectPath(ctx, w - railW + (railW - holeW) / 2, y, holeW, holeH, 4);
        ctx.fill();
      }
      break;
    }

    case 'dashed': {
      ctx.lineWidth = 3.5;
      ctx.setLineDash([12, 8]);
      ctx.lineCap = 'round';
      drawRoundedRectPath(ctx, 10, 10, w - 20, h - 20, 10);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }

    case 'corners': {
      const m = 10;
      const len = Math.min(34, Math.min(w, h) / 4);
      ctx.lineWidth = 5;
      ctx.lineCap = 'square';
      ctx.beginPath();
      // Top-left
      ctx.moveTo(m, m + len);
      ctx.lineTo(m, m);
      ctx.lineTo(m + len, m);
      // Top-right
      ctx.moveTo(w - m - len, m);
      ctx.lineTo(w - m, m);
      ctx.lineTo(w - m, m + len);
      // Bottom-left
      ctx.moveTo(m, h - m - len);
      ctx.lineTo(m, h - m);
      ctx.lineTo(m + len, h - m);
      // Bottom-right
      ctx.moveTo(w - m - len, h - m);
      ctx.lineTo(w - m, h - m);
      ctx.lineTo(w - m, h - m - len);
      ctx.stroke();
      break;
    }

    case 'stamp': {
      const step = 20;
      const r = 6;
      // Scalloped outer perforations (black semicircle notches along white border)
      ctx.fillStyle = '#000000';
      // Top & bottom
      for (let x = step / 2; x < w - step / 4; x += step) {
        ctx.beginPath();
        ctx.arc(x, 0, r, 0, Math.PI, false);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, h, r, Math.PI, 0, false);
        ctx.fill();
      }
      // Left & right
      for (let y = step / 2; y < h - step / 4; y += step) {
        ctx.beginPath();
        ctx.arc(0, y, r, -Math.PI / 2, Math.PI / 2, false);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(w, y, r, Math.PI / 2, (Math.PI * 3) / 2, false);
        ctx.fill();
      }
      // Crisp inner postage border
      ctx.lineWidth = 2.5;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.setLineDash([]);
      break;
    }
  }

  ctx.restore();
}

// ---------- Layer renderers ----------

function drawShape(ctx: CanvasRenderingContext2D, layer: ShapeLayer): void {
  const minX = Math.min(layer.x, layer.x2);
  const minY = Math.min(layer.y, layer.y2);
  const w = Math.abs(layer.x2 - layer.x);
  const h = Math.abs(layer.y2 - layer.y);
  const cx = (layer.x + layer.x2) / 2;
  const cy = (layer.y + layer.y2) / 2;

  ctx.save();
  ctx.strokeStyle = layer.color;
  ctx.fillStyle = layer.color;
  ctx.lineWidth = layer.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (layer.dashed) {
    ctx.setLineDash([Math.max(8, layer.strokeWidth * 2.2), Math.max(6, layer.strokeWidth * 1.4)]);
  }

  switch (layer.kind) {
    case 'circle': {
      const r = Math.max(4, Math.min(w, h) / 2);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'ellipse': {
      const rx = Math.max(4, w / 2);
      const ry = Math.max(4, h / 2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'rect': {
      ctx.strokeRect(minX, minY, Math.max(4, w), Math.max(4, h));
      break;
    }

    case 'rounded_rect': {
      const rw = Math.max(6, w);
      const rh = Math.max(6, h);
      const radius = Math.min(20, rw / 4, rh / 4);
      drawRoundedRectPath(ctx, minX, minY, rw, rh, radius);
      ctx.stroke();
      break;
    }

    case 'underline': {
      const ly = cy;
      ctx.beginPath();
      ctx.moveTo(minX, ly);
      ctx.lineTo(minX + Math.max(8, w), ly);
      ctx.stroke();
      break;
    }

    case 'arrow': {
      const dx = layer.x2 - layer.x;
      const dy = layer.y2 - layer.y;
      const angle = Math.atan2(dy, dx);
      const headLen = Math.max(14, layer.strokeWidth * 3.4);
      const lineEndX = layer.x2 - Math.cos(angle) * (headLen * 0.55);
      const lineEndY = layer.y2 - Math.sin(angle) * (headLen * 0.55);

      ctx.beginPath();
      ctx.moveTo(layer.x, layer.y);
      ctx.lineTo(lineEndX, lineEndY);
      ctx.stroke();

      // Solid arrowhead (never dashed)
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(layer.x2, layer.y2);
      ctx.lineTo(
        layer.x2 - headLen * Math.cos(angle - Math.PI / 6.5),
        layer.y2 - headLen * Math.sin(angle - Math.PI / 6.5)
      );
      ctx.lineTo(
        layer.x2 - headLen * Math.cos(angle + Math.PI / 6.5),
        layer.y2 - headLen * Math.sin(angle + Math.PI / 6.5)
      );
      ctx.closePath();
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

function drawStroke(ctx: CanvasRenderingContext2D, layer: DrawStrokeLayer): void {
  const pts = layer.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.strokeStyle = layer.color;
  ctx.fillStyle = layer.color;
  ctx.lineWidth = layer.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, layer.strokeWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) / 2;
    const midY = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

async function drawSticker(
  ctx: CanvasRenderingContext2D,
  layer: StickerLayer
): Promise<void> {
  const def = getStickerById(layer.stickerId);
  if (!def) return;
  const dataUrl = stickerToDataUrl(def, Boolean(layer.invert));
  const img = await loadImage(dataUrl);

  ctx.save();
  ctx.translate(layer.x, layer.y);
  if (layer.rotation) {
    ctx.rotate((layer.rotation * Math.PI) / 180);
  }
  ctx.drawImage(img, -layer.size / 2, -layer.size / 2, layer.size, layer.size);
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = (text || ' ').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        // Handle single very long word by splitting chars
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            const next = chunk + ch;
            if (chunk && ctx.measureText(next).width > maxWidth) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk = next;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [' '];
}

function measureTextBlock(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer
): {
  lines: string[];
  lineHeight: number;
  boxW: number;
  boxH: number;
  padX: number;
  padY: number;
  fontStr: string;
} {
  const style = layer.italic ? 'italic ' : '';
  const weight = layer.bold ? '700 ' : '400 ';
  const fontStr = `${style}${weight}${layer.fontSize}px "${layer.fontFamily}", sans-serif`;
  ctx.font = fontStr;

  const padX = layer.badgeStyle !== 'none' ? Math.max(10, Math.round(layer.fontSize * 0.4)) : 6;
  const padY = layer.badgeStyle !== 'none' ? Math.max(6, Math.round(layer.fontSize * 0.25)) : 4;
  const innerMaxW = Math.max(36, layer.width - padX * 2);
  const lines = wrapTextLines(ctx, layer.text, innerMaxW);
  const lineHeight = Math.round(layer.fontSize * 1.24);

  let maxLineW = 0;
  for (const line of lines) {
    const lw = ctx.measureText(line).width;
    if (lw > maxLineW) maxLineW = lw;
  }

  const boxW = Math.max(40, Math.min(layer.width, Math.ceil(maxLineW) + padX * 2));
  const boxH = Math.max(layer.fontSize + padY * 2, lines.length * lineHeight + padY * 2);

  return { lines, lineHeight, boxW, boxH, padX, padY, fontStr };
}

function drawTextLayer(ctx: CanvasRenderingContext2D, layer: TextLayer): void {
  ctx.save();
  ctx.translate(layer.x, layer.y);
  if (layer.rotation) {
    ctx.rotate((layer.rotation * Math.PI) / 180);
  }

  const { lines, lineHeight, boxW, boxH, padX, padY, fontStr } = measureTextBlock(ctx, layer);
  ctx.font = fontStr;
  ctx.textBaseline = 'middle';

  const left = -boxW / 2;
  const top = -boxH / 2;

  if (layer.badgeStyle === 'white_pill') {
    const radius = Math.min(18, boxH / 2);
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRectPath(ctx, left, top, boxW, boxH, radius);
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (layer.badgeStyle === 'black_badge') {
    const radius = Math.min(12, boxH / 4);
    ctx.fillStyle = '#000000';
    drawRoundedRectPath(ctx, left, top, boxW, boxH, radius);
    ctx.fill();
  }

  // Contrast-safe text color for badges
  if (layer.badgeStyle === 'white_pill') {
    ctx.fillStyle = '#000000';
  } else if (layer.badgeStyle === 'black_badge') {
    ctx.fillStyle = '#FFFFFF';
  } else {
    ctx.fillStyle = layer.color;
  }

  let anchorX = 0;
  if (layer.align === 'left') {
    ctx.textAlign = 'left';
    anchorX = left + padX;
  } else if (layer.align === 'right') {
    ctx.textAlign = 'right';
    anchorX = -left - padX;
  } else {
    ctx.textAlign = 'center';
    anchorX = 0;
  }

  const startY = top + padY + lineHeight / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, anchorX, startY + idx * lineHeight);
  });

  ctx.restore();
}

// ---------- Main document renderer ----------

export async function renderDocumentToCanvas(
  doc: CanvasDocument
): Promise<HTMLCanvasElement> {
  const width = CANVAS_WIDTH;
  const height = Math.max(96, Math.round(doc.height));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D недоступний');
  }

  // 1. Crisp white thermal paper base
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // 2. Preload fonts used in text layers
  const fontLoads: Promise<void>[] = [];
  for (const layer of doc.layers) {
    if (layer.type === 'text') {
      fontLoads.push(
        ensureFontLoaded(layer.fontFamily, layer.fontSize, layer.bold, layer.italic)
      );
    }
  }
  if (fontLoads.length > 0) {
    await Promise.all(fontLoads);
  }

  // 3. Base photo (adjusted & fit inside frame aperture)
  if (doc.basePhoto?.src) {
    try {
      const img = await loadImage(doc.basePhoto.src);
      drawBasePhoto(
        ctx,
        img,
        width,
        height,
        doc.basePhoto.adjustments,
        doc.frame,
        doc.basePhoto.src
      );
    } catch {
      // Keep blank paper if image fails to load
    }
  }

  // 4. Frame overlay
  if (doc.frame !== 'none') {
    drawFrame(ctx, width, height, doc.frame);
  }

  // 5. Layers in stack order
  for (const layer of doc.layers) {
    switch (layer.type) {
      case 'shape':
        drawShape(ctx, layer);
        break;
      case 'draw':
        drawStroke(ctx, layer);
        break;
      case 'sticker':
        try {
          await drawSticker(ctx, layer);
        } catch {
          // Ignore missing sticker image
        }
        break;
      case 'text':
        drawTextLayer(ctx, layer);
        break;
    }
  }

  return canvas;
}

export async function renderDocumentToDataUrl(doc: CanvasDocument): Promise<string> {
  const canvas = await renderDocumentToCanvas(doc);
  return canvas.toDataURL('image/png');
}

// ---------- Hit testing & selection overlay ----------

let measureCanvas: HTMLCanvasElement | null = null;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
    measureCanvas.width = 400;
    measureCanvas.height = 400;
  }
  return measureCanvas.getContext('2d');
}

export interface LayerBounds {
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotation: number;
}

export function getLayerBounds(layer: CanvasLayer): LayerBounds {
  switch (layer.type) {
    case 'text': {
      const ctx = getMeasureCtx();
      if (ctx) {
        const m = measureTextBlock(ctx, layer);
        return {
          cx: layer.x,
          cy: layer.y,
          width: m.boxW,
          height: m.boxH,
          rotation: layer.rotation,
        };
      }
      const approxLines = Math.max(1, (layer.text || '').split('\n').length);
      return {
        cx: layer.x,
        cy: layer.y,
        width: layer.width,
        height: approxLines * layer.fontSize * 1.28 + 16,
        rotation: layer.rotation,
      };
    }
    case 'sticker':
      return {
        cx: layer.x,
        cy: layer.y,
        width: layer.size,
        height: layer.size,
        rotation: layer.rotation,
      };
    case 'shape': {
      const pad = Math.max(8, layer.strokeWidth);
      const minX = Math.min(layer.x, layer.x2);
      const maxX = Math.max(layer.x, layer.x2);
      const minY = Math.min(layer.y, layer.y2);
      const maxY = Math.max(layer.y, layer.y2);
      return {
        cx: (minX + maxX) / 2,
        cy: (minY + maxY) / 2,
        width: Math.max(20, maxX - minX) + pad,
        height: Math.max(20, maxY - minY) + pad,
        rotation: 0,
      };
    }
    case 'draw': {
      if (layer.points.length === 0) {
        return { cx: 0, cy: 0, width: 20, height: 20, rotation: 0 };
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of layer.points) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = Math.max(10, layer.strokeWidth + 6);
      return {
        cx: (minX + maxX) / 2,
        cy: (minY + maxY) / 2,
        width: Math.max(16, maxX - minX) + pad,
        height: Math.max(16, maxY - minY) + pad,
        rotation: 0,
      };
    }
  }
}

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function toLocalPoint(
  x: number,
  y: number,
  bounds: LayerBounds
): { lx: number; ly: number } {
  const dx = x - bounds.cx;
  const dy = y - bounds.cy;
  if (!bounds.rotation) return { lx: dx, ly: dy };
  const rad = (-bounds.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    lx: dx * cos - dy * sin,
    ly: dx * sin + dy * cos,
  };
}

export function hitTestLayer(
  doc: CanvasDocument,
  x: number,
  y: number
): CanvasLayer | null {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const layer = doc.layers[i];

    if (layer.type === 'draw') {
      const tol = Math.max(12, layer.strokeWidth / 2 + 8);
      for (let j = 0; j < layer.points.length; j++) {
        const p = layer.points[j];
        if (j === 0 && layer.points.length === 1) {
          if (Math.hypot(x - p.x, y - p.y) <= tol) return layer;
        } else if (j > 0) {
          const prev = layer.points[j - 1];
          if (pointToSegmentDist(x, y, prev.x, prev.y, p.x, p.y) <= tol) return layer;
        }
      }
      continue;
    }

    if (layer.type === 'shape' && (layer.kind === 'arrow' || layer.kind === 'underline')) {
      const tol = Math.max(14, layer.strokeWidth + 8);
      const yA = layer.kind === 'underline' ? (layer.y + layer.y2) / 2 : layer.y;
      const yB = layer.kind === 'underline' ? (layer.y + layer.y2) / 2 : layer.y2;
      if (pointToSegmentDist(x, y, layer.x, yA, layer.x2, yB) <= tol) {
        return layer;
      }
      continue;
    }

    const bounds = getLayerBounds(layer);
    const { lx, ly } = toLocalPoint(x, y, bounds);
    const pad = 8;
    if (
      Math.abs(lx) <= bounds.width / 2 + pad &&
      Math.abs(ly) <= bounds.height / 2 + pad
    ) {
      return layer;
    }
  }

  return null;
}

export function getSelectionHandles(layer: CanvasLayer): {
  resize: { x: number; y: number } | null;
  rotate: { x: number; y: number } | null;
} {
  if (layer.type === 'draw') {
    return { resize: null, rotate: null };
  }

  const bounds = getLayerBounds(layer);
  const pad = 6;
  const hw = bounds.width / 2 + pad;
  const hh = bounds.height / 2 + pad;
  const rad = (bounds.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const transform = (lx: number, ly: number) => ({
    x: bounds.cx + lx * cos - ly * sin,
    y: bounds.cy + lx * sin + ly * cos,
  });

  return {
    resize: transform(hw, hh),
    rotate: layer.type === 'shape' ? null : transform(0, -hh - 26),
  };
}

export function renderSelectionOverlay(
  ctx: CanvasRenderingContext2D,
  layer: CanvasLayer
): void {
  const bounds = getLayerBounds(layer);
  const pad = 6;
  const hw = bounds.width / 2 + pad;
  const hh = bounds.height / 2 + pad;

  ctx.save();
  ctx.translate(bounds.cx, bounds.cy);
  if (bounds.rotation) {
    ctx.rotate((bounds.rotation * Math.PI) / 180);
  }

  // Crisp dashed terracotta selection outline
  ctx.strokeStyle = '#D9481E';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
  ctx.setLineDash([]);

  // Rotate handle (top-center)
  if (layer.type === 'text' || layer.type === 'sticker') {
    ctx.beginPath();
    ctx.moveTo(0, -hh);
    ctx.lineTo(0, -hh - 22);
    ctx.strokeStyle = '#D9481E';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -hh - 26, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#D9481E';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Resize handle (bottom-right corner)
  if (layer.type !== 'draw') {
    ctx.beginPath();
    ctx.arc(hw, hh, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = '#D9481E';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.restore();
}
