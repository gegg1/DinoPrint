export const DEFAULT_KNOWN_MAC = '48:0F:57:13:38:F7';
export const PRINTER_WIDTH = 384; // 48mm @ 8 dots/mm (203 dpi)
export const DOTS_PER_MM = 8;
export const MIN_PRINT_LINES = 90;
export const MAX_SAFE_INTENSITY = 100;
export const MAX_FIRMWARE_INTENSITY = 0xc0; // 192
export const MAX_HEAD_TEMP_C = 54; // Paranoid cutoff: 11°C below 65°C JX-2R-01/LTP02 datasheet absolute max
export const LOW_BATTERY_WARN_PCT = 20;

export type PrintMode = 'fast' | 'hd';
export type QualityPreset = 'standard' | 'normal' | 'normal_v2';
export type PaperType = 'continuous' | 'labels';
export type PrintOrientation = 'portrait' | 'landscape' | 'portrait_180';
export type DitherMethod = 'sierra' | 'bayer' | 'halftone' | 'floyd' | 'atkinson' | 'threshold';
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'printing' | 'error';

export const CONCENTRATION_PRESETS = [
  { value: 88, label: 'Неглибокий', pct: '88%' },
  { value: 93, label: 'Середній', pct: '93%' },
  { value: 98, label: 'Глибокий', pct: '98%' },
  { value: 100, label: 'Нетиповий', pct: '100%' },
] as const;

export type PrinterErrorCode =
  | 'ok'
  | 'no_paper'
  | 'overheat'
  | 'low_battery'
  | 'unknown';

export interface PrinterStatus {
  state: 'idle' | 'printing' | 'feeding' | 'ejecting' | 'unknown';
  rawState: number;
  headTempC: number;
  voltageRaw: number;
  errorFlag: number;
  errorCode: PrinterErrorCode;
  lowBattery: boolean;
  paperLoaded: boolean;
  batteryPct: number | null; // Authoritative 0xAB response (0..100)
  firmwareVersion: string | null;
  printerType: number | null;
  updatedAt: number;
}

export interface SavedPrinter {
  id: string; // Android MAC address OR Web Bluetooth device.id
  mac: string; // Display / known MAC (e.g. 48:0F:57:13:38:F7)
  name: string;
  platform: 'capacitor' | 'web' | 'mock';
  pairedAt: number;
}

export interface PrintOptions {
  mode: PrintMode;
  qualityPreset?: QualityPreset; // 'standard' (High Speed / HD), 'normal' (fine 1bpp), 'normal_v2' (rich 4bpp)
  intensity: number; // FunPrint scale: 88 (Неглибокий), 93 (Середній), 98 (Глибокий), 100 (Нетиповий)
  dither: DitherMethod;
  brightness: number; // -100..100
  contrast: number; // -100..100
  gamma: number; // 0.4..2.2
  sharpen: number; // 0..100
  invert: boolean;
  feedTailMm: number; // extra blank paper feed at the end (mm)
  orientation: PrintOrientation;
  paperType: PaperType;
}

export const DEFAULT_FAST_OPTIONS: PrintOptions = {
  mode: 'fast',
  intensity: 93, // Середній (0x5D, офіційний FunPrint High Speed)
  dither: 'sierra', // Офіційний FunPrint High Speed: CLAHE + адаптивна гамма + sharpen + Sierra-3
  brightness: 0,
  contrast: 0,
  gamma: 1.0,
  sharpen: 0,
  invert: false,
  feedTailMm: 3,
  orientation: 'portrait',
  paperType: 'continuous',
};

export const DEFAULT_HD_OPTIONS: PrintOptions = {
  mode: 'hd',
  intensity: 98, // Глибокий (офіційний FunPrint: 98 = 0x62, макс. 100 = 0x64)
  dither: 'sierra',
  brightness: 0,
  contrast: 0,
  gamma: 1.0,
  sharpen: 0,
  invert: false,
  feedTailMm: 3,
  orientation: 'portrait',
  paperType: 'continuous',
};

export interface PrintProgress {
  phase: 'preparing' | 'sending' | 'flushing' | 'waiting' | 'cooldown' | 'done' | 'cancelled' | 'error';
  sentRows: number;
  totalRows: number;
  percent: number;
  message: string;
  crcOk?: boolean;
}

export interface ConnectOptions {
  forceScan?: boolean;
  savedPrinter?: SavedPrinter | null;
  onStep?: (message: string) => void;
}

export interface PrinterTransport {
  readonly kind: 'capacitor' | 'web' | 'mock';
  isSupported(): boolean;
  connect(options?: ConnectOptions): Promise<SavedPrinter>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
  writeControl(data: Uint8Array): Promise<void>;
  writeData(data: Uint8Array): Promise<void>;
  onNotification(cb: (data: Uint8Array) => void): () => void;
  onDisconnect(cb: () => void): () => void;
  getPreferredChunkSize(): number;
}
