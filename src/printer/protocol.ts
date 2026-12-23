import { MAX_FIRMWARE_INTENSITY, type PrinterErrorCode, type PrinterStatus } from '../types/printer';

// BLE Service & Characteristic UUIDs for MXW01 mini thermal printer
export const ADV_SERVICE_UUID = '0000af30-0000-1000-8000-00805f9b34fb';
export const GATT_SERVICE_UUID = '0000ae30-0000-1000-8000-00805f9b34fb';
export const CTRL_CHAR_UUID = '0000ae01-0000-1000-8000-00805f9b34fb';
export const NOTIFY_CHAR_UUID = '0000ae02-0000-1000-8000-00805f9b34fb';
export const DATA_CHAR_UUID = '0000ae03-0000-1000-8000-00805f9b34fb';

// MXW01 Command IDs
export const CMD = {
  GET_STATUS: 0xa1,
  SET_INTENSITY: 0xa2,
  COARSE_FEED: 0xa3,
  PRINT_REQUEST: 0xa9,
  PRINT_COMPLETE: 0xaa,
  GET_BATTERY: 0xab,
  CANCEL: 0xac,
  FLUSH: 0xad,
  GET_TYPE: 0xb0,
  GET_VERSION: 0xb1,
  CALIBRATE_LABEL: 0xb2,
} as const;

export type CommandId = (typeof CMD)[keyof typeof CMD];

// Print modes sent in 0xA9 payload
export const MODE_1BPP = 0x00;
export const MODE_4BPP = 0x02;
export const MODE_LABEL_1BPP = 0x03;

// Commands that require tail byte 0x00 instead of 0xFF
const ZERO_TAIL_COMMANDS = new Set<number>([
  CMD.PRINT_REQUEST,
  CMD.FLUSH,
  CMD.CALIBRATE_LABEL,
]);

// Precomputed CRC-8 lookup table (poly 0x07, init 0x00, non-reflected)
// Test vector: ASCII "123456789" -> 0xF4
const CRC8_TABLE = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  let crc = i;
  for (let bit = 0; bit < 8; bit++) {
    crc = (crc & 0x80) !== 0 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  CRC8_TABLE[i] = crc;
}

export function crc8(data: Uint8Array): number {
  let crc = 0x00;
  for (let i = 0; i < data.length; i++) {
    crc = CRC8_TABLE[(crc ^ data[i]) & 0xff];
  }
  return crc;
}

/**
 * Builds an MXW01 framed command packet:
 * [0x22, 0x21, cmd, 0x00, lenLo, lenHi, ...payload, crc8(payload), tail]
 * where tail = 0x00 for 0xA9, 0xAD, 0xB2 and 0xFF for control commands.
 */
export function makeCommand(cmd: number, payload: Uint8Array = new Uint8Array(0)): Uint8Array {
  const len = payload.length;
  const tail = ZERO_TAIL_COMMANDS.has(cmd) ? 0x00 : 0xff;
  const packet = new Uint8Array(6 + len + 2);
  packet[0] = 0x22;
  packet[1] = 0x21;
  packet[2] = cmd & 0xff;
  packet[3] = 0x00;
  packet[4] = len & 0xff;
  packet[5] = (len >> 8) & 0xff;
  if (len > 0) {
    packet.set(payload, 6);
  }
  packet[6 + len] = crc8(payload);
  packet[7 + len] = tail;
  return packet;
}

export function clampIntensity(pct: number): number {
  if (!Number.isFinite(pct)) return 0;
  return Math.max(0, Math.min(MAX_FIRMWARE_INTENSITY, Math.round(pct)));
}

export function makeGetStatusCommand(): Uint8Array {
  return makeCommand(CMD.GET_STATUS, new Uint8Array([0x00]));
}

export function makeSetIntensityCommand(intensity: number): Uint8Array {
  return makeCommand(CMD.SET_INTENSITY, new Uint8Array([clampIntensity(intensity)]));
}

export function makeGetBatteryCommand(): Uint8Array {
  return makeCommand(CMD.GET_BATTERY, new Uint8Array([0x00]));
}

export function makeGetVersionCommand(): Uint8Array {
  return makeCommand(CMD.GET_VERSION, new Uint8Array([0x00]));
}

export function makeGetTypeCommand(): Uint8Array {
  return makeCommand(CMD.GET_TYPE, new Uint8Array([0x00]));
}

export function makePrintRequestCommand(lines: number, mode: number = MODE_1BPP): Uint8Array {
  const safeLines = Math.max(1, Math.min(0xffff, Math.round(lines)));
  const payload = new Uint8Array([
    safeLines & 0xff,
    (safeLines >> 8) & 0xff,
    0x30,
    mode & 0xff,
  ]);
  return makeCommand(CMD.PRINT_REQUEST, payload);
}

export function makeFlushCommand(): Uint8Array {
  return makeCommand(CMD.FLUSH, new Uint8Array([0x00]));
}

export function makeCancelCommand(): Uint8Array {
  return makeCommand(CMD.CANCEL, new Uint8Array([0x00]));
}

export function makeCoarseFeedCommand(steps: number): Uint8Array {
  const safeSteps = Math.max(0, Math.min(0xffff, Math.round(steps)));
  return makeCommand(CMD.COARSE_FEED, new Uint8Array([safeSteps & 0xff, (safeSteps >> 8) & 0xff]));
}

export function makeCalibrateLabelCommand(): Uint8Array {
  return makeCommand(CMD.CALIBRATE_LABEL, new Uint8Array([0x00]));
}

export interface ParsedNotification {
  cmdId: number;
  status: number;
  payload: Uint8Array;
}

export function parseNotification(msg: Uint8Array): ParsedNotification | null {
  if (msg.length < 6) return null;
  if (msg[0] !== 0x22 || msg[1] !== 0x21) return null;

  const cmdId = msg[2];
  const status = msg[3];
  const len = msg[4] | (msg[5] << 8);
  if (msg.length < 6 + len) return null;

  const payload = msg.slice(6, 6 + len);
  return { cmdId, status, payload };
}

export interface ParsedStatus {
  state: PrinterStatus['state'];
  rawState: number;
  headTempC: number;
  voltageRaw: number;
  errorFlag: number;
  errorCode: PrinterErrorCode;
  lowBattery: boolean;
  paperLoaded: boolean;
}

function mapPrinterState(rawState: number): PrinterStatus['state'] {
  switch (rawState) {
    case 0:
      return 'idle';
    case 1:
      return 'printing';
    case 2:
      return 'feeding';
    case 3:
      return 'ejecting';
    default:
      return 'unknown';
  }
}

/**
 * Parses the 0xA1 status payload matching official FunPrint (v5x_print.js):
 * - payload[0] (msg[6]): state (0=idle, 1=printing, 2=feeding, 3=ejecting)
 * - payload[3] (msg[9]): raw voltage/battery byte (use 0xAB for authoritative battery %)
 * - payload[4] (msg[10]): headTempC (°C)
 * - payload[6] (msg[12]): hasError flag (0x00 = normal/OK, 0x01 = error present)
 * - payload[7] (msg[13]): errorType when hasError === 1 (0x01/0x09 = no_paper, 0x04 = overheat, 0x08 = low_battery)
 */
export function parseStatusPayload(payload: Uint8Array): ParsedStatus {
  const rawState = payload.length > 0 ? payload[0] : 0;
  const voltageRaw = payload.length > 3 ? payload[3] : 0;
  const headTempC = payload.length > 4 ? payload[4] : 0;
  const hasError = payload.length > 6 ? payload[6] : 0;
  const errorType = payload.length > 7 ? payload[7] : 0;

  let errorCode: PrinterErrorCode = 'ok';
  let paperLoaded = true;
  let lowBattery = false;

  if (hasError === 1) {
    if (errorType === 1 || errorType === 9) {
      errorCode = 'no_paper';
      paperLoaded = false;
    } else if (errorType === 4) {
      errorCode = 'overheat';
    } else if (errorType === 8) {
      errorCode = 'low_battery';
      lowBattery = true;
    } else if (errorType !== 0) {
      errorCode = 'unknown';
    }
  }

  return {
    state: mapPrinterState(rawState),
    rawState,
    headTempC,
    voltageRaw,
    errorFlag: hasError === 1 ? errorType : 0,
    errorCode,
    lowBattery,
    paperLoaded,
  };
}

/**
 * Parses authoritative 0xAB battery response, clamped 0..100.
 */
export function parseBatteryPayload(payload: Uint8Array): number | null {
  if (payload.length < 1) return null;
  const raw = payload[0];
  if (!Number.isFinite(raw)) return null;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function parseVersionPayload(payload: Uint8Array): string | null {
  if (payload.length === 0) return null;
  const decoder = new TextDecoder('utf-8');
  const text = decoder.decode(payload).replace(/\0/g, '').trim();
  return text.length > 0 ? text : null;
}

export function parseTypePayload(payload: Uint8Array): number | null {
  if (payload.length < 1) return null;
  return payload[0];
}

export function verifyPrintCompleteCrc(
  notification: ParsedNotification,
  expectedCrc: number,
): { ok: boolean; crcOk: boolean | undefined; reportedCrc: number | undefined } {
  const { status, payload } = notification;
  if (status !== 0x00) {
    return {
      ok: false,
      crcOk: payload.length > 0 ? payload[0] === expectedCrc : undefined,
      reportedCrc: payload.length > 0 ? payload[0] : undefined,
    };
  }
  if (payload.length === 0) {
    return { ok: true, crcOk: undefined, reportedCrc: undefined };
  }
  if (payload.length === 1) {
    const matches = payload[0] === expectedCrc;
    return { ok: true, crcOk: matches, reportedCrc: payload[0] };
  }
  // Some firmware variants place [flags, crc] or [crc, flags]
  const matches = payload[0] === expectedCrc || payload[1] === expectedCrc;
  return { ok: true, crcOk: matches, reportedCrc: payload[0] };
}
