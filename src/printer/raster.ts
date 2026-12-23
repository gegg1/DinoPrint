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

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return Math.round(v);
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

  const width = PRINTER_WIDTH;
  const safeSrcWidth = Math.max(1, srcWidth);
  const safeSrcHeight = Math.max(1, srcHeight);
  const height = Math.max(1, Math.round((safeSrcHeight * width) / safeSrcWidth));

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
  ctx.drawImage(source, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const rgba = imageData.data;

  const brightness = options?.brightness ?? 0;
  const contrast = options?.contrast ?? 0;
  // Thermal-optimized gamma (> 1 darkens midtones so HD prints aren't pale)
  const gamma = options?.gamma ?? (options?.mode === 'hd' ? 1.15 : 1.0);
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

  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const val = clampByte(processed[i]);
    gray[i] = invert ? 255 - val : val;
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
  dither: DitherMethod = 'floyd',
  feedTailMm: number = 0,
): { data: Uint8Array; lines: number; bytesPerRow: number } {
  const bytesPerRow = BYTES_PER_ROW_1BPP;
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
      const oldVal = buf[idx];
      let isBlack: boolean;

      if (dither === 'bayer') {
        const threshold = ((BAYER_4X4[y & 3][x & 3] + 0.5) / 16) * 255;
        isBlack = oldVal < threshold;
      } else if (dither === 'threshold') {
        isBlack = oldVal < 128;
      } else {
        isBlack = oldVal < 128;
        const newVal = isBlack ? 0 : 255;
        const err = oldVal - newVal;

        if (dither === 'floyd') {
          if (x + 1 < w) buf[idx + 1] += (err * 7) / 16;
          if (y + 1 < height) {
            if (x > 0) buf[idx + w - 1] += (err * 3) / 16;
            buf[idx + w] += (err * 5) / 16;
            if (x + 1 < w) buf[idx + w + 1] += err / 16;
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
      const level = Math.max(0, Math.min(15, Math.round(((255 - clampedGray) / 255) * 15)));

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
  const perRowSec = mode === 'hd' ? 0.022 : 0.013;
  const overhead = mode === 'hd' ? 2.0 : 1.5;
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
  ctx.fillText(`MXW01 • 384px • 203 dpi • MAC ${mac}`, width / 2, 57);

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
  ctx.fillText('18px: Калібрування MXW01', 18, 270);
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
