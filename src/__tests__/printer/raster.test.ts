import { describe, expect, it } from 'vitest';
import { MIN_PRINT_LINES, PRINTER_WIDTH } from '../../types/printer';
import {
  BYTES_PER_ROW_1BPP,
  BYTES_PER_ROW_4BPP,
  applyFunPrintHdPipeline,
  encode1bpp,
  encode4bpp,
  estimatePrintSeconds,
  renderRasterPreview,
} from '../../printer/raster';

describe('encode1bpp', () => {
  it('uses 48 bytes/row, LSB-first bit order (bit 0 = leftmost pixel, 1 = ink), and pads >= 90 lines', () => {
    const height = 2;
    const gray = new Uint8Array(PRINTER_WIDTH * height).fill(255); // all white

    // Set x=0 (bit 0 of byte 0) and x=7 (bit 7 of byte 0) and x=8 (bit 0 of byte 1) to black
    gray[0] = 0;
    gray[7] = 0;
    gray[8] = 0;

    const encoded = encode1bpp(gray, PRINTER_WIDTH, height, 'threshold', 0);

    expect(encoded.bytesPerRow).toBe(BYTES_PER_ROW_1BPP);
    expect(encoded.bytesPerRow).toBe(48);
    expect(encoded.lines).toBe(MIN_PRINT_LINES);
    expect(encoded.data.length).toBe(MIN_PRINT_LINES * 48);

    expect(encoded.data[0]).toBe(0b10000001); // bit 0 and bit 7
    expect(encoded.data[1]).toBe(0b00000001); // x=8 => bit 0 of byte 1
    expect(encoded.data[2]).toBe(0x00);

    // Tail padding rows must be white (0x00)
    for (let i = height * 48; i < encoded.data.length; i++) {
      expect(encoded.data[i]).toBe(0x00);
    }
  });

  it('adds feedTailMm * 8 white rows when total exceeds MIN_PRINT_LINES', () => {
    const height = 100;
    const gray = new Uint8Array(PRINTER_WIDTH * height).fill(0);
    const encoded = encode1bpp(gray, PRINTER_WIDTH, height, 'threshold', 5);
    expect(encoded.lines).toBe(100 + 40);
    expect(encoded.data[100 * 48]).toBe(0x00);
  });

  it('supports sierra (FunPrint High Speed), floyd, atkinson, bayer (8x8), and halftone (4x4) dithering without throwing', () => {
    const height = 16;
    const gray = new Uint8Array(PRINTER_WIDTH * height).fill(128);
    for (const method of ['sierra', 'floyd', 'atkinson', 'bayer', 'halftone'] as const) {
      const encoded = encode1bpp(gray, PRINTER_WIDTH, height, method, 0);
      expect(encoded.bytesPerRow).toBe(48);
      expect(encoded.lines).toBe(MIN_PRINT_LINES);
      // Mid-gray should produce some black dots and some white dots across the block
      const blockBytes = encoded.data.slice(0, 48 * 4);
      const nonZero = blockBytes.some((b) => b !== 0);
      const nonFull = blockBytes.some((b) => b !== 0xff);
      expect(nonZero && nonFull).toBe(true);
    }
  });
});

describe('encode4bpp', () => {
  it('uses 192 bytes/row, high nibble = left pixel (15 = black, 0 = white), and pads >= 90 lines', () => {
    const height = 2;
    const gray = new Uint8Array(PRINTER_WIDTH * height).fill(255); // all white

    // Row 0: x=0 black (level 15), x=1 white (level 0)
    gray[0] = 0;
    gray[1] = 255;

    // Row 0: x=2 white (level 0), x=3 black (level 15)
    gray[2] = 255;
    gray[3] = 0;

    // Row 0: x=4 mid-gray (~level 8), x=5 light gray
    gray[4] = 128;
    gray[5] = 255;

    const encoded = encode4bpp(gray, PRINTER_WIDTH, height, false, 0);

    expect(encoded.bytesPerRow).toBe(BYTES_PER_ROW_4BPP);
    expect(encoded.bytesPerRow).toBe(192);
    expect(encoded.lines).toBe(MIN_PRINT_LINES);
    expect(encoded.data.length).toBe(MIN_PRINT_LINES * 192);

    expect(encoded.data[0]).toBe(0xf0); // high nibble 15, low nibble 0
    expect(encoded.data[1]).toBe(0x0f); // high nibble 0, low nibble 15
    expect((encoded.data[2] >> 4) & 0x0f).toBeGreaterThanOrEqual(7);
    expect((encoded.data[2] >> 4) & 0x0f).toBeLessThanOrEqual(8);
    expect(encoded.data[2] & 0x0f).toBe(0);

    // Padded tail is all white (0x00)
    for (let i = height * 192; i < encoded.data.length; i++) {
      expect(encoded.data[i]).toBe(0x00);
    }
  });
});

describe('renderRasterPreview', () => {
  it('renders 1bpp thermal preview with exact dimensions and paper/ink colors', () => {
    const raster = new Uint8Array(2 * 48);
    raster[0] = 0b00000001; // (x=0, y=0) black ink; (x=1, y=0) warm white paper

    const img = renderRasterPreview(raster, PRINTER_WIDTH, 2, 'fast');
    expect(img.width).toBe(PRINTER_WIDTH);
    expect(img.height).toBe(2);
    expect(img.data.length).toBe(PRINTER_WIDTH * 2 * 4);

    // Pixel (0, 0) => ink #1A1A1A (26, 26, 26, 255)
    expect(img.data[0]).toBe(26);
    expect(img.data[1]).toBe(26);
    expect(img.data[2]).toBe(26);
    expect(img.data[3]).toBe(255);

    // Pixel (1, 0) => paper #FAF9F5 (250, 249, 245, 255)
    expect(img.data[4]).toBe(250);
    expect(img.data[5]).toBe(249);
    expect(img.data[6]).toBe(245);
    expect(img.data[7]).toBe(255);
  });

  it('renders 4bpp thermal preview interpolating between paper and ink', () => {
    const raster = new Uint8Array(1 * 192);
    raster[0] = 0xf0; // x=0 full ink (15), x=1 full paper (0)
    raster[1] = 0x80; // x=2 mid tone (8/15)

    const img = renderRasterPreview(raster, PRINTER_WIDTH, 1, 'hd');
    expect(img.data[0]).toBe(26);
    expect(img.data[4]).toBe(250);
    expect(img.data[5]).toBe(249);
    expect(img.data[6]).toBe(245);

    // Mid tone must lie strictly between ink (26) and paper (250)
    expect(img.data[8]).toBeGreaterThan(26);
    expect(img.data[8]).toBeLessThan(250);
  });
});

describe('applyFunPrintHdPipeline', () => {
  it('expands dynamic range of a low-contrast 384px grayscale photo via adaptive gamma + CLAHE + sharpen', () => {
    const w = PRINTER_WIDTH;
    const h = 256;
    const img = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // Low-contrast 2D pattern squeezed between 90 and 170 (span 80)
        const wave = Math.sin(x * 0.15) * 0.5 + Math.cos(y * 0.15) * 0.5;
        img[y * w + x] = Math.round(130 + wave * 40);
      }
    }

    const out = applyFunPrintHdPipeline(img, w, h);
    expect(out.length).toBe(img.length);

    let min = 255;
    let max = 0;
    for (let i = 0; i < out.length; i++) {
      if (out[i] < min) min = out[i];
      if (out[i] > max) max = out[i];
    }
    // CLAHE (clipLimit=2.0, 8x8) + sharpen must expand the original 80-level range
    expect(max - min).toBeGreaterThan(100);
  });
});

describe('estimatePrintSeconds', () => {
  it('estimates HD jobs slower than fast jobs', () => {
    expect(estimatePrintSeconds(300, 'hd')).toBeGreaterThan(estimatePrintSeconds(300, 'fast'));
  });
});
