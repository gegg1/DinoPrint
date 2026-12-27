import type { PrintMode, QualityPreset } from './printer';

export const HD_MAX_PHOTOS = 5;

export type BatchItemKind = 'photo' | 'studio' | 'todo' | 'sticker';

export interface BatchItem {
  id: string;
  name: string;
  kind: BatchItemKind;
  dataUrl: string; // 384px wide PNG data URL (or original photo resized for batch)
  width: number;
  height: number;
  copies: number;
  addedAt: number;
}

export interface BatchValidationResult {
  allowed: boolean;
  hdPhotoCount: number;
  limit: number;
  reason?: string;
}

export interface BatchPrintSettings {
  mode: PrintMode;
  qualityPreset?: QualityPreset;
  intensity: number;
  gapMm: 3 | 6 | 10;
  cooldownSec: number; // pause between HD photos
}
