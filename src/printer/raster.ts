import {
  DEFAULT_KNOWN_MAC,
  DOTS_PER_MM,
  MIN_PRINT_LINES,
  PRINTER_WIDTH,
  type DitherMethod,
  type PrintMode,
  type PrintOptions,
} from '../types/printer';

export const BYTES_PER_ROW_1BPP = PRINTER_WIDTH / 8; // 48 bytes/row
export const BYTES_PER_ROW_4BPP = PRINTER_WIDTH / 2; // 192 bytes/row

const PAPER_RGB: readonly [number, number, number] = [250, 249, 245]; // #FAF9F5
const INK_RGB: readonly [number, number, number] = [26, 26, 26]; // #1A1A1A

const BAYER_8X8 = [
  [0, 48, 12, 60, 3, 51, 15, 63],
  [32, 16, 44, 28, 35, 19, 47, 31],
  [8, 56, 4, 52, 11, 59, 7, 55],
  [40, 24, 36, 20, 43, 27, 39, 23],
  [2, 50, 14, 62, 1, 49, 13, 61],
  [34, 18, 46, 30, 33, 17, 45, 29],
  [10, 58, 6, 54, 9, 57, 5, 53],
  [42, 26, 38, 22, 41, 25, 37, 21],
];

const BAYER_DITHER_FACTOR = 0.65;

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return Math.round(v);
}

/**
 * OpenCV-equivalent CLAHE (Contrast Limited Adaptive Histogram Equalization)
 * with configurable clipLimit and tileGridSize (8x8).
 */
function applyClahe(
  src: Uint8Array,
  width: number,
  height: number,
  clipLimit: number = 2.5,
  gridSize: number = 8,
): Uint8Array {
  if (width <= 1 || height <= 1) return src.slice();

  const tilesX = Math.max(1, Math.min(gridSize, width));
  const tilesY = Math.max(1, Math.min(gridSize, height));
  const luts = new Array<Uint8Array>(tilesX * tilesY);
  const hist = new Uint32Array(256);

  for (let ty = 0; ty < tilesY; ty++) {
    const y0 = Math.floor((ty * height) / tilesY);
    const y1 = Math.floor(((ty + 1) * height) / tilesY);
    for (let tx = 0; tx < tilesX; tx++) {
      const x0 = Math.floor((tx * width) / tilesX);
      const x1 = Math.floor(((tx + 1) * width) / tilesX);

      hist.fill(0);
      let tilePixels = 0;
      for (let y = y0; y < y1; y++) {
        const row = y * width;
        for (let x = x0; x < x1; x++) {
          hist[src[row + x]]++;
          tilePixels++;
        }
      }

      if (tilePixels === 0) {
        const idLut = new Uint8Array(256);
        for (let i = 0; i < 256; i++) idLut[i] = i;
        luts[ty * tilesX + tx] = idLut;
        continue;
      }

      const limit = Math.max(1, Math.round((clipLimit * tilePixels) / 256));
      let excess = 0;
      for (let i = 0; i < 256; i++) {
        if (hist[i] > limit) {
          excess += hist[i] - limit;
          hist[i] = limit;
        }
      }

      const addAll = Math.floor(excess / 256);
      const rem = excess - addAll * 256;
      if (addAll > 0) {
        for (let i = 0; i < 256; i++) hist[i] += addAll;
      }
      if (rem > 0) {
        const step = Math.max(1, Math.floor(256 / rem));
        let distributed = 0;
        for (let i = 0; i < 256 && distributed < rem; i += step) {
          hist[i]++;
          distributed++;
        }
      }

      const lut = new Uint8Array(256);
      let cdf = 0;
      const scale = 255 / tilePixels;
      for (let i = 0; i < 256; i++) {
        cdf += hist[i];
        lut[i] = Math.min(255, Math.round(cdf * scale));
      }
      luts[ty * tilesX + tx] = lut;
    }
  }

  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const gy = ((y + 0.5) * tilesY) / height - 0.5;
    const ty0 = Math.max(0, Math.min(tilesY - 1, Math.floor(gy)));
    const ty1 = Math.min(tilesY - 1, ty0 + 1);
    const fy = Math.max(0, Math.min(1, gy - ty0));
    const iy = 1 - fy;
    const row = y * width;

    for (let x = 0; x < width; x++) {
      const gx = ((x + 0.5) * tilesX) / width - 0.5;
      const tx0 = Math.max(0, Math.min(tilesX - 1, Math.floor(gx)));
      const tx1 = Math.min(tilesX - 1, tx0 + 1);
      const fx = Math.max(0, Math.min(1, gx - tx0));
      const ix = 1 - fx;

      const v = src[row + x];
      const v00 = luts[ty0 * tilesX + tx0][v];
      const v10 = luts[ty0 * tilesX + tx1][v];
      const v01 = luts[ty1 * tilesX + tx0][v];
      const v11 = luts[ty1 * tilesX + tx1][v];

      const interp = (v00 * ix + v10 * fx) * iy + (v01 * ix + v11 * fx) * fy;
      out[row + x] = clampByte(interp);
    }
  }

  return out;
}

/**
 * Official FunPrint (com.fun.mxw) adaptive gamma lookup from mean luminance
 * (ProcessPictures.getChecksumsForGamma).
 */
function getFunPrintAdaptiveGamma(mean: number): number {
  if (mean < 130) return 0.9;
  if (mean < 150) return 0.95;
  if (mean < 180) return 1.0;
  if (mean < 190) return 1.05;
  if (mean < 210) return 1.1;
  if (mean < 230) return 1.2;
  if (mean >= 240) return 1.3;
  return 1.0;
}

/**
 * Exact official FunPrint (com.fun.mxw) preprocessing pipeline
 * from OpencvUtilsWXModule + ProcessPictures (never pushes darker/hotter than stock):
 * 1. Adaptive gamma based on mean luminance
 * 2. Contrast scale (alpha = mean >= 200 ? 1.07 : 1.06)
 * 3. CLAHE local histogram equalization (clipLimit = 2.0, 8x8 tiles)
 * 4. 3x3 Laplacian sharpen [0,-1,0; -1,5,-1; 0,-1,0]
 */
export function applyFunPrintHdPipeline(
  gray: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const len = gray.length;
  if (len === 0) return gray.slice();

  let sum = 0;
  for (let i = 0; i < len; i++) sum += gray[i];
  const mean = sum / len;

  const adaptiveGamma = getFunPrintAdaptiveGamma(mean);
  const alpha = mean >= 200 ? 1.07 : 1.06;

  // Step 1 + 2: Adaptive gamma + contrast scale via 256-entry LUT
  const toneLut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const g = Math.pow(i / 255, adaptiveGamma) * 255;
    toneLut[i] = clampByte(g * alpha);
  }

  const toned = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    toned[i] = toneLut[gray[i]];
  }

  // Step 3: CLAHE (clipLimit = 2.0, 8x8 tile grid)
  const clahe = applyClahe(toned, width, height, 2.0, 8);

  // Step 4: 3x3 Laplacian sharpen [0,-1,0; -1,5,-1; 0,-1,0]
  const sharpened = new Uint8Array(len);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        sharpened[idx] = clahe[idx];
      } else {
        const val =
          clahe[idx] * 5 -
          clahe[idx - 1] -
          clahe[idx + 1] -
          clahe[idx - width] -
          clahe[idx + width];
        sharpened[idx] = clampByte(val);
      }
    }
  }

  return sharpened;
}

/**
 * Scales a canvas/image proportionally to 384px wide on a white background,
 * converts to grayscale, and applies brightness, contrast, thermal gamma,
 * optional 3x3 unsharp-mask sharpen, and optional invert.
 */
export function preprocessCanvasToGray(
  source: HTMLCanvasElement | HTMLImageElement,
  options?: Partial<PrintOptions>,
): { gray: Uint8Array; width: number; height: number } {
  const srcWidth =
    source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const srcHeight =
    source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;

  const orientation = options?.orientation ?? 'portrait';
  const safeSrcWidth = Math.max(1, srcWidth);
  const safeSrcHeight = Math.max(1, srcHeight);

  // Rotate source first when printing landscape (90° CW) or upside-down (180°)
  let orientedSource: HTMLCanvasElement | HTMLImageElement = source;
  let orientedWidth = safeSrcWidth;
  let orientedHeight = safeSrcHeight;

  if (orientation === 'landscape' || orientation === 'portrait_180') {
    const rotCanvas = document.createElement('canvas');
    if (orientation === 'landscape') {
      rotCanvas.width = safeSrcHeight;
      rotCanvas.height = safeSrcWidth;
    } else {
      rotCanvas.width = safeSrcWidth;
      rotCanvas.height = safeSrcHeight;
    }
    const rotCtx = rotCanvas.getContext('2d');
    if (rotCtx) {
      rotCtx.fillStyle = '#FFFFFF';
      rotCtx.fillRect(0, 0, rotCanvas.width, rotCanvas.height);
      rotCtx.save();
      if (orientation === 'landscape') {
        rotCtx.translate(rotCanvas.width, 0);
        rotCtx.rotate(Math.PI / 2);
      } else {
        rotCtx.translate(rotCanvas.width, rotCanvas.height);
        rotCtx.rotate(Math.PI);
      }
      rotCtx.drawImage(source, 0, 0, safeSrcWidth, safeSrcHeight);
      rotCtx.restore();
      orientedSource = rotCanvas;
      orientedWidth = rotCanvas.width;
      orientedHeight = rotCanvas.height;
    }
  }

  const width = PRINTER_WIDTH;
  const height = Math.max(1, Math.round((orientedHeight * width) / Math.max(1, orientedWidth)));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Не вдалося ініціалізувати 2D-контекст для обробки зображення.');
  }

  // White background for transparent PNG/stickers
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(orientedSource, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const rgba = imageData.data;

  const brightness = options?.brightness ?? 0;
  const preset = options?.qualityPreset ?? 'standard';
  const contrast =
    (options?.contrast ?? 0) +
    (preset === 'normal' ? 8 : preset === 'normal_v2' ? 10 : preset === 'hd_dither' ? 8 : 0);
  const isHd = options?.mode === 'hd';
  const useFunPrintPipeline =
    isHd || (options?.dither ?? 'sierra') === 'sierra' || preset === 'normal';
  // FunPrint pipeline computes adaptive gamma + CLAHE + sharpen itself
  const baseGamma = options?.gamma ?? (useFunPrintPipeline ? 1.0 : 1.22);
  const gamma =
    preset === 'normal_v2'
      ? baseGamma + 0.1
      : preset === 'hd_dither'
        ? baseGamma + 0.08
        : baseGamma;
  const sharpen = options?.sharpen ?? 0;
  const invert = options?.invert ?? false;

  // Classic contrast factor for range -100..100 mapped into -255..255
  const c = Math.max(-100, Math.min(100, contrast)) * 2.55;
  const contrastFactor = (259 * (c + 255)) / (255 * (259 - c));
  const brightnessShift = Math.max(-100, Math.min(100, brightness)) * 2.55;
  const safeGamma = Math.max(0.2, Math.min(3.0, gamma));

  const base = new Float32Array(width * height);
  for (let i = 0, p = 0; i < base.length; i++, p += 4) {
    const a = rgba[p + 3] / 255;
    const r = rgba[p] * a + 255 * (1 - a);
    const g = rgba[p + 1] * a + 255 * (1 - a);
    const b = rgba[p + 2] * a + 255 * (1 - a);
    let lum = 0.299 * r + 0.587 * g + 0.114 * b;

    lum += brightnessShift;
    lum = contrastFactor * (lum - 128) + 128;
    const norm = Math.max(0, Math.min(1, lum / 255));
    lum = Math.pow(norm, safeGamma) * 255;
    base[i] = Math.max(0, Math.min(255, lum));
  }

  let processed = base;
  if (sharpen > 0) {
    const amount = Math.min(1, sharpen / 100) * 0.65;
    const sharpened = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
          sharpened[idx] = base[idx];
          continue;
        }
        const center = base[idx];
        const laplacian =
          center * 5 -
          base[idx - 1] -
          base[idx + 1] -
          base[idx - width] -
          base[idx + width];
        sharpened[idx] = center + (laplacian - center) * amount;
      }
    }
    processed = sharpened;
  }

  let gray: Uint8Array = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = clampByte(processed[i]);
  }

  if (useFunPrintPipeline) {
    gray = applyFunPrintHdPipeline(gray, width, height);
  }

  // In Normal (1bpp), snap near-black (<=22) to pure 0 and near-white (>=245) to 255
  // so Floyd-Steinberg never leaves stray white speckles on solid black backgrounds
  if (preset === 'normal') {
    for (let i = 0; i < gray.length; i++) {
      if (gray[i] <= 22) gray[i] = 0;
      else if (gray[i] >= 245) gray[i] = 255;
    }
  }

  if (invert) {
    for (let i = 0; i < gray.length; i++) {
      gray[i] = 255 - gray[i];
    }
  }

  return { gray, width, height };
}

/**
 * Encodes grayscale (0 = black, 255 = white) into 1bpp thermal raster:
 * - 48 bytes/row (384px)
 * - Bit 0 (1 << (x % 8)) = leftmost pixel
 * - Bit value 1 = black ink, 0 = white
 * - Pads < MIN_PRINT_LINES with white 0x00 rows + feedTailMm * 8 white tail rows.
 */
export function encode1bpp(
  gray: Uint8Array,
  width: number,
  height: number,
  dither: DitherMethod = 'sierra',
  feedTailMm: number = 0,
): { data: Uint8Array; lines: number; bytesPerRow: number } {
  const bytesPerRow = BYTES_PER_ROW_1BPP;
  const tailRows = Math.max(0, Math.round(feedTailMm * DOTS_PER_MM));
  const lines = Math.max(MIN_PRINT_LINES, height + tailRows);
  const data = new Uint8Array(lines * bytesPerRow);

  const w = Math.min(width, PRINTER_WIDTH);

  if (dither === 'sierra') {
    // Exact official FunPrint High Speed (OpencvUtilsWXModule.SierraDithering):
    // 3-row Sierra-3 integer error diffusion (/ 32):
    //        *  5  3
    //     2  4  5  4  2
    //        2  3  2
    const errBuf = new Int32Array(w * height);
    for (let y = 0; y < height; y++) {
      const srcRow = y * width;
      const dstRow = y * w;
      for (let x = 0; x < w; x++) {
        errBuf[dstRow + x] = gray[srcRow + x];
      }
    }

    for (let y = 0; y < height; y++) {
      const rowOffset = y * bytesPerRow;
      const y0 = y * w;
      const y1 = (y + 1) * w;
      const y2 = (y + 2) * w;
      const hasNext1 = y + 1 < height;
      const hasNext2 = y + 2 < height;

      for (let x = 0; x < w; x++) {
        const idx = y0 + x;
        const val = errBuf[idx];
        let err: number;
        if (val > 127) {
          err = val - 255;
        } else {
          err = val;
          data[rowOffset + (x >> 3)] |= 1 << (x & 7);
        }

        if (err === 0) continue;
        const e5 = Math.trunc((err * 5) / 32);
        const e4 = Math.trunc((err * 4) / 32);
        const e3 = Math.trunc((err * 3) / 32);
        const e2 = Math.trunc((err * 2) / 32);

        if (x + 1 < w) errBuf[idx + 1] += e5;
        if (x + 2 < w) errBuf[idx + 2] += e3;

        if (hasNext1) {
          if (x - 2 >= 0) errBuf[y1 + x - 2] += e2;
          if (x - 1 >= 0) errBuf[y1 + x - 1] += e4;
          errBuf[y1 + x] += e5;
          if (x + 1 < w) errBuf[y1 + x + 1] += e4;
          if (x + 2 < w) errBuf[y1 + x + 2] += e2;
        }

        if (hasNext2) {
          if (x - 1 >= 0) errBuf[y2 + x - 1] += e2;
          errBuf[y2 + x] += e3;
          if (x + 1 < w) errBuf[y2 + x + 1] += e2;
        }
      }
    }
    return { data, lines, bytesPerRow };
  }

  const buf = new Float32Array(w * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < w; x++) {
      buf[y * w + x] = gray[y * width + x];
    }
  }

  if (dither === 'halftone') {
    // Clustered-dot 4x4 halftone screen — crisp printable micro-dots like FunPrint High Speed
    const spot = 4;
    const center = 1.5;
    for (let by = 0; by < height; by += spot) {
      for (let bx = 0; bx < w; bx += spot) {
        let sum = 0;
        let count = 0;
        for (let dy = 0; dy < spot && by + dy < height; dy++) {
          for (let dx = 0; dx < spot && bx + dx < w; dx++) {
            sum += buf[(by + dy) * w + (bx + dx)];
            count++;
          }
        }
        const darkness = 1 - sum / Math.max(1, count * 255); // 0=white, 1=black
        const targetBlack = Math.round(darkness * spot * spot);

        // Sort cell positions by distance from center for clean clustered dots
        const cells: { dx: number; dy: number; dist: number }[] = [];
        for (let dy = 0; dy < spot && by + dy < height; dy++) {
          for (let dx = 0; dx < spot && bx + dx < w; dx++) {
            cells.push({
              dx,
              dy,
              dist: Math.hypot(dx - center, dy - center) + (dx === 1 && dy === 1 ? -0.1 : 0),
            });
          }
        }
        cells.sort((a, b) => a.dist - b.dist);

        const rowFill = Math.min(cells.length, targetBlack);
        for (let k = 0; k < rowFill; k++) {
          const x = bx + cells[k].dx;
          const y = by + cells[k].dy;
          data[y * bytesPerRow + (x >> 3)] |= 1 << (x & 7);
        }
      }
    }
    return { data, lines, bytesPerRow };
  }

  const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * bytesPerRow;
    // Serpentine traversal for Floyd-Steinberg eliminates diagonal worms & preserves rich shades
    const reverse = dither === 'floyd' && (y & 1) === 1;
    const xStart = reverse ? w - 1 : 0;
    const xEnd = reverse ? -1 : w;
    const xStep = reverse ? -1 : 1;

    for (let x = xStart; x !== xEnd; x += xStep) {
      const idx = y * w + x;
      const oldVal = clamp255(buf[idx]);
      let isBlack: boolean;

      if (dither === 'bayer') {
        // Bold 8x8 ordered Bayer dot matrix tuned for 203 dpi thermal printers
        const bayerValue = BAYER_8X8[y & 7][x & 7];
        const shifted = oldVal + (bayerValue - 31.5) * BAYER_DITHER_FACTOR * 4.0;
        isBlack = shifted < 128;
      } else if (dither === 'threshold') {
        isBlack = oldVal < 128;
      } else {
        isBlack = oldVal < 128;
        const newVal = isBlack ? 0 : 255;
        const err = oldVal - newVal;

        if (dither === 'floyd') {
          const nextX = x + xStep;
          const prevX = x - xStep;
          if (nextX >= 0 && nextX < w) {
            buf[y * w + nextX] = clamp255(buf[y * w + nextX] + (err * 7) / 16);
          }
          if (y + 1 < height) {
            const nextRow = (y + 1) * w;
            if (prevX >= 0 && prevX < w) {
              buf[nextRow + prevX] = clamp255(buf[nextRow + prevX] + (err * 3) / 16);
            }
            buf[nextRow + x] = clamp255(buf[nextRow + x] + (err * 5) / 16);
            if (nextX >= 0 && nextX < w) {
              buf[nextRow + nextX] = clamp255(buf[nextRow + nextX] + err / 16);
            }
          }
        } else if (dither === 'atkinson') {
          const share = err / 8;
          if (x + 1 < w) buf[idx + 1] += share;
          if (x + 2 < w) buf[idx + 2] += share;
          if (y + 1 < height) {
            if (x > 0) buf[idx + w - 1] += share;
            buf[idx + w] += share;
            if (x + 1 < w) buf[idx + w + 1] += share;
          }
          if (y + 2 < height) {
            buf[idx + w * 2] += share;
          }
        }
      }

      if (isBlack) {
        data[rowOffset + (x >> 3)] |= 1 << (x & 7);
      }
    }
  }

  return { data, lines, bytesPerRow };
}

/**
 * Encodes grayscale (0 = black, 255 = white) into 4bpp HD thermal raster:
 * - 192 bytes/row (384px, 2 pixels/byte)
 * - Left pixel in HIGH nibble: shift = ((x & 1) ^ 1) << 2
 * - 0 = white .. 15 = black
 * - Optional 16-level Floyd-Steinberg dithering.
 * - Pads < MIN_PRINT_LINES with white 0x00 rows + feedTailMm * 8 white tail rows.
 */
export function encode4bpp(
  gray: Uint8Array,
  width: number,
  height: number,
  useDither: boolean = false,
  feedTailMm: number = 0,
  liftDeadZone: boolean = false,
): { data: Uint8Array; lines: number; bytesPerRow: number } {
  const bytesPerRow = BYTES_PER_ROW_4BPP;
  const tailRows = Math.max(0, Math.round(feedTailMm * DOTS_PER_MM));
  const lines = Math.max(MIN_PRINT_LINES, height + tailRows);
  const data = new Uint8Array(lines * bytesPerRow);

  const w = Math.min(width, PRINTER_WIDTH);
  const buf = new Float32Array(w * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < w; x++) {
      buf[y * w + x] = gray[y * width + x];
    }
  }

  for (let y = 0; y < height; y++) {
    const rowOffset = y * bytesPerRow;
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const clampedGray = Math.max(0, Math.min(255, buf[idx]));
      let level = useDither
        ? Math.max(0, Math.min(15, Math.round(((255 - clampedGray) / 255) * 15)))
        : 15 - Math.min(15, Math.floor(clampedGray) >> 4);

      if (liftDeadZone && level > 0) {
        // Normal v2: lift pale thermal dead-zone (levels 1..4) into visible range 4..15 while keeping 0 spotless white
        level = Math.min(15, Math.round(3 + (level / 15) * 12));
      }

      if (useDither) {
        const quantizedGray = 255 - (level / 15) * 255;
        const err = clampedGray - quantizedGray;
        if (x + 1 < w) buf[idx + 1] += (err * 7) / 16;
        if (y + 1 < height) {
          if (x > 0) buf[idx + w - 1] += (err * 3) / 16;
          buf[idx + w] += (err * 5) / 16;
          if (x + 1 < w) buf[idx + w + 1] += err / 16;
        }
      }

      const shift = ((x & 1) ^ 1) << 2;
      data[rowOffset + (x >> 1)] |= (level & 0x0f) << shift;
    }
  }

  return { data, lines, bytesPerRow };
}

/**
 * Renders an exact thermal print preview on warm off-white paper (#FAF9F5)
 * with dark charcoal ink (#1A1A1A).
 */
export function renderRasterPreview(
  raster: Uint8Array,
  width: number,
  lines: number,
  mode: PrintMode,
): ImageData {
  const safeWidth = Math.max(1, width);
  const safeLines = Math.max(1, lines);
  const rgba = new Uint8ClampedArray(safeWidth * safeLines * 4);

  for (let y = 0; y < safeLines; y++) {
    for (let x = 0; x < safeWidth; x++) {
      const outIdx = (y * safeWidth + x) * 4;
      let t = 0;

      if (x < PRINTER_WIDTH) {
        if (mode === 'hd') {
          const byteIdx = y * BYTES_PER_ROW_4BPP + (x >> 1);
          if (byteIdx < raster.length) {
            const shift = ((x & 1) ^ 1) << 2;
            const nibble = (raster[byteIdx] >> shift) & 0x0f;
            t = nibble / 15;
          }
        } else {
          const byteIdx = y * BYTES_PER_ROW_1BPP + (x >> 3);
          if (byteIdx < raster.length) {
            t = (raster[byteIdx] >> (x & 7)) & 1;
          }
        }
      }

      rgba[outIdx] = Math.round(PAPER_RGB[0] + (INK_RGB[0] - PAPER_RGB[0]) * t);
      rgba[outIdx + 1] = Math.round(PAPER_RGB[1] + (INK_RGB[1] - PAPER_RGB[1]) * t);
      rgba[outIdx + 2] = Math.round(PAPER_RGB[2] + (INK_RGB[2] - PAPER_RGB[2]) * t);
      rgba[outIdx + 3] = 255;
    }
  }

  if (typeof ImageData !== 'undefined') {
    return new ImageData(rgba, safeWidth, safeLines);
  }
  return {
    data: rgba,
    width: safeWidth,
    height: safeLines,
    colorSpace: 'srgb',
  } as ImageData;
}

export function estimatePrintSeconds(lines: number, mode: PrintMode): number {
  const safeLines = Math.max(0, lines);
  const perRowSec = mode === 'hd' ? 0.066 : 0.015;
  const overhead = mode === 'hd' ? 2.5 : 1.5;
  return Math.round((overhead + safeLines * perRowSec) * 10) / 10;
}

/**
 * Generates a crisp 384px calibration test strip with DinoPrint header,
 * MAC address, 16-level grayscale ramp, text sizes, dithering test bar,
 * and checkerboard pattern.
 */
export function renderCalibrationTestStrip(mac: string = DEFAULT_KNOWN_MAC): HTMLCanvasElement {
  const width = PRINTER_WIDTH;
  const height = 420;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Не вдалося створити canvas для тестової смужки.');
  }

  // White paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Outer frame
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  // Edge alignment tick marks
  ctx.lineWidth = 1;
  for (let y = 20; y < height - 10; y += 20) {
    ctx.beginPath();
    ctx.moveTo(4, y);
    ctx.lineTo(12, y);
    ctx.moveTo(width - 12, y);
    ctx.lineTo(width - 4, y);
    ctx.stroke();
  }

  // Header band
  ctx.fillStyle = '#000000';
  ctx.fillRect(14, 14, width - 28, 50);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('DINOPRINT TEST', width / 2, 42);
  ctx.font = '11px monospace';
  ctx.fillText(`384px • 203 dpi • MAC ${mac}`, width / 2, 57);

  // 16-level grayscale ramp
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('16-LEVEL GRAYSCALE RAMP (0..15)', 18, 86);

  const rampX = 18;
  const rampW = width - 36;
  const cellW = rampW / 16;
  for (let level = 0; level < 16; level++) {
    const shade = Math.round(255 - (level / 15) * 255);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(rampX + level * cellW, 92, cellW + 0.5, 36);
    ctx.fillStyle = level >= 8 ? '#FFFFFF' : '#000000';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(level), rampX + level * cellW + cellW / 2, 114);
  }
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1;
  ctx.strokeRect(rampX, 92, rampW, 36);

  // Smooth gradient dithering test bar
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('DITHERING GRADIENT BAR', 18, 150);

  const grad = ctx.createLinearGradient(18, 0, width - 18, 0);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(1, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(18, 156, width - 36, 30);
  ctx.strokeRect(18, 156, width - 36, 30);

  // Text size samples
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('TEXT SIZES & SHARPNESS', 18, 210);
  ctx.font = '10px sans-serif';
  ctx.fillText('10px: Привіт, DinoPrint! 0123456789 АБВГҐДЕ', 18, 226);
  ctx.font = '14px sans-serif';
  ctx.fillText('14px: Чіткий термодрук 203 dpi', 18, 246);
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('18px: Калібрування друку', 18, 270);
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('26px: OK 100%', 18, 300);

  // Checkerboard patterns (1px, 2px, 4px, 8px)
  ctx.font = 'bold 11px monospace';
  ctx.fillText('CHECKERBOARD (1px / 2px / 4px / 8px)', 18, 326);
  const blockY = 334;
  const blockH = 48;
  const sizes = [1, 2, 4, 8];
  const sectionW = Math.floor((width - 36 - 18) / 4);
  sizes.forEach((sz, idx) => {
    const startX = 18 + idx * (sectionW + 6);
    for (let y = 0; y < blockH; y += sz) {
      for (let x = 0; x < sectionW; x += sz) {
        const dark = (Math.floor(x / sz) + Math.floor(y / sz)) % 2 === 0;
        ctx.fillStyle = dark ? '#000000' : '#FFFFFF';
        ctx.fillRect(
          startX + x,
          blockY + y,
          Math.min(sz, sectionW - x),
          Math.min(sz, blockH - y),
        );
      }
    }
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    ctx.strokeRect(startX, blockY, sectionW, blockH);
  });

  // Footer
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.font = '11px monospace';
  ctx.fillText('Перевірка країв та контрасту завершена', width / 2, 402);

  return canvas;
}
