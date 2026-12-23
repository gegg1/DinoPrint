import { Capacitor } from '@capacitor/core';
import {
  DEFAULT_FAST_OPTIONS,
  DEFAULT_HD_OPTIONS,
  DOTS_PER_MM,
  MAX_HEAD_TEMP_C,
  PRINTER_WIDTH,
  type ConnectionState,
  type PaperType,
  type PrintMode,
  type PrintOptions,
  type PrintProgress,
  type PrinterStatus,
  type PrinterTransport,
  type SavedPrinter,
} from '../types/printer';
import { CapacitorBleTransport } from './capacitorBleTransport';
import { MockPrinterTransport } from './mockTransport';
import {
  CMD,
  MODE_1BPP,
  MODE_4BPP,
  MODE_LABEL_1BPP,
  crc8,
  makeCalibrateLabelCommand,
  makeCancelCommand,
  makeCoarseFeedCommand,
  makeFlushCommand,
  makeGetBatteryCommand,
  makeGetStatusCommand,
  makeGetTypeCommand,
  makeGetVersionCommand,
  makePrintRequestCommand,
  makeSetIntensityCommand,
  parseBatteryPayload,
  parseNotification,
  parseStatusPayload,
  parseTypePayload,
  parseVersionPayload,
  verifyPrintCompleteCrc,
  type ParsedNotification,
} from './protocol';
import {
  BYTES_PER_ROW_1BPP,
  BYTES_PER_ROW_4BPP,
  encode1bpp,
  encode4bpp,
  preprocessCanvasToGray,
  renderCalibrationTestStrip,
} from './raster';
import {
  clearSavedPrinter,
  createManualSavedPrinter,
  loadSavedPrinter,
  saveSavedPrinter,
} from './storage';
import { WebBluetoothTransport } from './webBluetoothTransport';

const IDLE_POLL_INTERVAL_MS = 2_000; // Lightweight 0xA1 poll every 2s (pauses in background)
const BATTERY_POLL_EVERY_TICKS = 5; // Poll 0xAB battery every ~10s
const WRITE_RETRY_BACKOFFS_MS = [20, 60, 120];

export type PrinterPlatform = 'capacitor' | 'web' | 'unsupported';

export interface PrinterSnapshot {
  connectionState: ConnectionState;
  savedPrinter: SavedPrinter | null;
  status: PrinterStatus | null;
  progress: PrintProgress | null;
  lastError: string | null;
  statusMessage: string | null;
  bleLog: string[];
  demoMode: boolean;
  platform: PrinterPlatform;
  supportsBluetooth: boolean;
  isReadyToPrint: boolean;
}

interface PendingWaiter {
  resolve: (notif: ParsedNotification) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function detectPlatform(): PrinterPlatform {
  try {
    if (Capacitor.isNativePlatform()) {
      return 'capacitor';
    }
  } catch {
    // Ignore Capacitor detection errors
  }
  if (typeof navigator !== 'undefined' && typeof navigator.bluetooth !== 'undefined') {
    return 'web';
  }
  return 'unsupported';
}

function createInitialStatus(): PrinterStatus {
  return {
    state: 'unknown',
    rawState: 0,
    headTempC: 0,
    voltageRaw: 0,
    errorFlag: 0,
    errorCode: 'ok',
    lowBattery: false,
    paperLoaded: true,
    batteryPct: null,
    firmwareVersion: null,
    printerType: null,
    updatedAt: Date.now(),
  };
}

function computeRasterInkRatio(raster: Uint8Array, mode: PrintMode): number {
  if (raster.length === 0) return 0;
  let sum = 0;
  if (mode === 'hd') {
    for (let i = 0; i < raster.length; i++) {
      const b = raster[i];
      sum += ((b >> 4) & 0x0f) + (b & 0x0f);
    }
    return sum / (raster.length * 2 * 15);
  }
  for (let i = 0; i < raster.length; i++) {
    let b = raster[i];
    while (b) {
      b &= b - 1;
      sum++;
    }
  }
  return sum / (raster.length * 8);
}

function toHardwareIntensity(
  uiPct: number,
  headTempC: number = 0,
  mode: PrintMode = 'fast',
  inkRatio: number = 0,
): number {
  // Paranoid thermal head protection (stricter than official FunPrint):
  // - Hard cap <= 100 (0x64)
  // - Throttling starts at 45°C (FunPrint starts at 50°C), hard stop at 54°C (11°C below 65°C max)
  // - Extra -5% reduction on very dark images (>45% ink coverage) when head >= 44°C
  let target = Math.max(1, Math.min(100, Math.round(uiPct)));
  if (mode === 'hd') {
    if (headTempC >= 51) target = Math.min(target, 75);
    else if (headTempC >= 48) target = Math.min(target, 85);
    else if (headTempC >= 45) target = Math.min(target, 93);
  } else {
    if (headTempC >= 51) target = Math.min(target, 70);
    else if (headTempC >= 48) target = Math.min(target, 80);
    else if (headTempC >= 45) target = Math.min(target, 90);
  }

  if (inkRatio > 0.45 && headTempC >= 44) {
    target = Math.max(65, Math.min(target, 93) - 5);
  }
  return target;
}

function resolvePrintOptions(partial?: Partial<PrintOptions>): PrintOptions {
  const mode: PrintMode = partial?.mode ?? 'fast';
  const base = mode === 'hd' ? DEFAULT_HD_OPTIONS : DEFAULT_FAST_OPTIONS;
  return { ...base, ...partial, mode };
}

function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Не вдалося завантажити зображення для друку.'));
    img.src = dataUrl;
  });
}

export class PrinterService {
  private readonly platform: PrinterPlatform;
  private readonly supportsBluetooth: boolean;

  private transport: PrinterTransport | null = null;
  private unsubscribeNotify: (() => void) | null = null;
  private unsubscribeDisconnect: (() => void) | null = null;

  private connectionState: ConnectionState = 'disconnected';
  private savedPrinter: SavedPrinter | null = null;
  private status: PrinterStatus | null = null;
  private progress: PrintProgress | null = null;
  private lastError: string | null = null;
  private statusMessage: string | null = null;
  private bleLog: string[] = [];
  private demoMode = false;

  private waiters = new Map<number, PendingWaiter[]>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollingInFlight = false;
  private pollTick = 0;
  private cancelRequested = false;
  private busyPrinting = false;

  private listeners = new Set<(snapshot: PrinterSnapshot) => void>();

  constructor() {
    this.platform = detectPlatform();
    this.supportsBluetooth = this.platform !== 'unsupported';
    void this.hydrateSavedPrinter();
  }

  private async hydrateSavedPrinter(): Promise<void> {
    const saved = await loadSavedPrinter();
    if (saved) {
      this.savedPrinter = saved;
      this.emit();
    }
  }

  getSnapshot(): PrinterSnapshot {
    return {
      connectionState: this.connectionState,
      savedPrinter: this.savedPrinter,
      status: this.status,
      progress: this.progress,
      lastError: this.lastError,
      statusMessage: this.statusMessage,
      bleLog: this.bleLog,
      demoMode: this.demoMode,
      platform: this.platform,
      supportsBluetooth: this.supportsBluetooth,
      isReadyToPrint: this.connectionState === 'connected' && !this.busyPrinting,
    };
  }

  subscribe(cb: (snapshot: PrinterSnapshot) => void): () => void {
    this.listeners.add(cb);
    cb(this.getSnapshot());
    return () => this.listeners.delete(cb);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const cb of this.listeners) {
      cb(snap);
    }
  }

  private createTransport(): PrinterTransport {
    if (this.demoMode) {
      return new MockPrinterTransport();
    }
    if (this.platform === 'capacitor') {
      return new CapacitorBleTransport();
    }
    return new WebBluetoothTransport();
  }

  private detachTransportListeners(): void {
    if (this.unsubscribeNotify) {
      this.unsubscribeNotify();
      this.unsubscribeNotify = null;
    }
    if (this.unsubscribeDisconnect) {
      this.unsubscribeDisconnect();
      this.unsubscribeDisconnect = null;
    }
  }

  private rejectAllWaiters(reason: Error): void {
    for (const [, queue] of this.waiters) {
      for (const waiter of queue) {
        clearTimeout(waiter.timer);
        waiter.reject(reason);
      }
    }
    this.waiters.clear();
  }

  private startIdlePolling(): void {
    this.stopIdlePolling();
    this.pollTick = 0;
    this.pollTimer = setInterval(() => {
      if (this.connectionState !== 'connected' || this.busyPrinting || this.pollingInFlight) {
        return;
      }
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void this.pollLightweightTelemetry();
    }, IDLE_POLL_INTERVAL_MS);
  }

  private async pollLightweightTelemetry(): Promise<void> {
    if (!this.transport || !this.transport.isConnected() || this.busyPrinting || this.pollingInFlight) {
      return;
    }
    this.pollingInFlight = true;
    try {
      this.pollTick++;
      try {
        await this.sendAndWait(makeGetStatusCommand(), CMD.GET_STATUS, 1500);
      } catch {
        // Ignore single tick timeout
      }
      if (
        this.pollTick % BATTERY_POLL_EVERY_TICKS === 0 &&
        this.transport?.isConnected() &&
        !this.busyPrinting
      ) {
        try {
          await this.sendAndWait(makeGetBatteryCommand(), CMD.GET_BATTERY, 1500);
        } catch {
          // Ignore single tick timeout
        }
      }
    } finally {
      this.pollingInFlight = false;
    }
  }

  private stopIdlePolling(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.pollingInFlight = false;
  }

  private pushBleLog(line: string): void {
    const ts = new Date().toTimeString().slice(0, 8);
    this.bleLog = [...this.bleLog.slice(-29), `${ts} ${line}`];
  }

  private handleRawNotification(bytes: Uint8Array): void {
    const hex = Array.from(bytes.slice(0, 16))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ');
    const parsed = parseNotification(bytes);
    if (!parsed) {
      this.pushBleLog(`RX raw(${bytes.length}): ${hex}`);
      this.emit();
      return;
    }

    if (parsed.cmdId !== CMD.GET_STATUS && parsed.cmdId !== CMD.GET_BATTERY) {
      this.pushBleLog(`RX 0x${parsed.cmdId.toString(16).toUpperCase()}: ${hex}`);
    } else if (parsed.cmdId === CMD.GET_STATUS && parsed.payload.length > 6 && parsed.payload[6] !== 0) {
      this.pushBleLog(`RX A1 err: ${hex}`);
    }

    this.applyPassiveNotification(parsed);

    const queue = this.waiters.get(parsed.cmdId);
    if (queue && queue.length > 0) {
      const waiter = queue.shift()!;
      clearTimeout(waiter.timer);
      if (queue.length === 0) {
        this.waiters.delete(parsed.cmdId);
      }
      waiter.resolve(parsed);
    }
  }

  private applyPassiveNotification(notif: ParsedNotification): void {
    const now = Date.now();
    switch (notif.cmdId) {
      case CMD.GET_STATUS: {
        const parsed = parseStatusPayload(notif.payload);
        const prev = this.status;
        const changed =
          !prev ||
          prev.headTempC !== parsed.headTempC ||
          prev.paperLoaded !== parsed.paperLoaded ||
          prev.errorCode !== parsed.errorCode ||
          prev.lowBattery !== parsed.lowBattery ||
          prev.state !== parsed.state;
        this.status = {
          ...(prev ?? createInitialStatus()),
          ...parsed,
          updatedAt: now,
        };
        if (changed) this.emit();
        break;
      }
      case CMD.GET_BATTERY: {
        const batteryPct = parseBatteryPayload(notif.payload);
        if (batteryPct !== null) {
          const prev = this.status;
          const changed = !prev || prev.batteryPct !== batteryPct;
          this.status = {
            ...(prev ?? createInitialStatus()),
            batteryPct,
            updatedAt: now,
          };
          if (changed) this.emit();
        }
        break;
      }
      case CMD.GET_VERSION: {
        const firmwareVersion = parseVersionPayload(notif.payload);
        if (firmwareVersion !== null) {
          this.status = {
            ...(this.status ?? createInitialStatus()),
            firmwareVersion,
            updatedAt: now,
          };
          this.emit();
        }
        break;
      }
      case CMD.GET_TYPE: {
        const printerType = parseTypePayload(notif.payload);
        if (printerType !== null) {
          this.status = {
            ...(this.status ?? createInitialStatus()),
            printerType,
            updatedAt: now,
          };
          this.emit();
        }
        break;
      }
      default:
        break;
    }
  }

  private waitForCommand(cmdId: number, timeoutMs: number): Promise<ParsedNotification> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const queue = this.waiters.get(cmdId);
        if (queue) {
          const idx = queue.indexOf(entry);
          if (idx >= 0) queue.splice(idx, 1);
          if (queue.length === 0) this.waiters.delete(cmdId);
        }
        reject(new Error(`Таймаут очікування відповіді від принтера (0x${cmdId.toString(16).toUpperCase()}).`));
      }, timeoutMs);

      const entry: PendingWaiter = { resolve, reject, timer };
      const list = this.waiters.get(cmdId) ?? [];
      list.push(entry);
      this.waiters.set(cmdId, list);
    });
  }

  private async sendAndWait(
    packet: Uint8Array,
    expectCmdId: number,
    timeoutMs: number,
  ): Promise<ParsedNotification> {
    if (!this.transport || !this.transport.isConnected()) {
      throw new Error('Принтер не підключено.');
    }
    const waiter = this.waitForCommand(expectCmdId, timeoutMs);
    try {
      await this.transport.writeControl(packet);
    } catch (err) {
      this.rejectAllWaiters(err instanceof Error ? err : new Error(String(err)));
      throw err;
    }
    return waiter;
  }

  private async writeDataWithRetry(chunk: Uint8Array): Promise<void> {
    if (!this.transport || !this.transport.isConnected()) {
      throw new Error('З’єднання з принтером втрачено.');
    }

    let lastErr: unknown;
    for (let attempt = 0; attempt <= WRITE_RETRY_BACKOFFS_MS.length; attempt++) {
      try {
        await this.transport.writeData(chunk);
        return;
      } catch (err) {
        lastErr = err;
        if (attempt < WRITE_RETRY_BACKOFFS_MS.length) {
          await sleep(WRITE_RETRY_BACKOFFS_MS[attempt]);
        }
      }
    }
    throw lastErr instanceof Error
      ? lastErr
      : new Error('Помилка передачі даних друку по Bluetooth.');
  }

  setDemoMode(enabled: boolean): void {
    if (!import.meta.env.DEV) return;
    if (this.demoMode === enabled) return;
    if (this.connectionState === 'connected' || this.connectionState === 'printing') {
      void this.disconnect();
    }
    this.demoMode = enabled;
    this.lastError = null;
    this.statusMessage = enabled
      ? 'Увімкнено демо-режим (віртуальний принтер).'
      : 'Демо-режим вимкнено.';
    this.emit();
  }

  clearError(): void {
    this.lastError = null;
    if (this.connectionState === 'error') {
      this.connectionState = this.transport?.isConnected() ? 'connected' : 'disconnected';
    }
    this.emit();
  }

  async saveManualMac(mac: string, name: string = 'Принтер'): Promise<SavedPrinter> {
    const printer = createManualSavedPrinter(mac, name);
    await saveSavedPrinter(printer);
    this.savedPrinter = printer;
    this.statusMessage = `Збережено MAC: ${printer.mac}`;
    this.emit();
    return printer;
  }

  async connect(options?: { forceScan?: boolean }): Promise<SavedPrinter> {
    if (this.connectionState === 'connecting') {
      throw new Error('Підключення вже триває...');
    }

    this.stopIdlePolling();
    this.detachTransportListeners();
    if (this.transport) {
      try {
        await this.transport.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    }

    this.lastError = null;
    this.connectionState = 'connecting';
    this.statusMessage = 'Підготовка до підключення...';
    this.emit();

    const transport = this.createTransport();
    this.transport = transport;

    this.unsubscribeNotify = transport.onNotification((bytes) => this.handleRawNotification(bytes));
    this.unsubscribeDisconnect = transport.onDisconnect(() => {
      this.stopIdlePolling();
      this.busyPrinting = false;
      this.connectionState = 'disconnected';
      this.statusMessage = 'Принтер відключено.';
      this.rejectAllWaiters(new Error('Принтер відключився під час виконання команди.'));
      this.emit();
    });

    try {
      const saved = this.savedPrinter ?? (await loadSavedPrinter());
      const connectedPrinter = await transport.connect({
        forceScan: options?.forceScan,
        savedPrinter: saved,
        onStep: (message) => {
          this.statusMessage = message;
          this.emit();
        },
      });

      if (!this.demoMode) {
        this.savedPrinter = connectedPrinter;
      }
      this.connectionState = 'connected';
      this.statusMessage = `Підключено: ${connectedPrinter.name}`;
      this.emit();

      // Fetch initial telemetry immediately after connect (0xAB, 0xA1, 0xB1, 0xB0)
      await this.refreshTelemetry();
      this.startIdlePolling();

      return connectedPrinter;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Не вдалося підключитися до принтера.';
      this.connectionState = 'error';
      this.lastError = message;
      this.statusMessage = null;
      this.detachTransportListeners();
      this.transport = null;
      this.emit();
      throw new Error(message);
    }
  }

  async disconnect(): Promise<void> {
    this.stopIdlePolling();
    this.cancelRequested = true;
    this.rejectAllWaiters(new Error('З’єднання закрито користувачем.'));

    const transport = this.transport;
    this.detachTransportListeners();
    this.transport = null;

    if (transport) {
      try {
        await transport.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }

    this.busyPrinting = false;
    this.connectionState = 'disconnected';
    this.statusMessage = 'Принтер відключено.';
    this.progress = null;
    this.emit();
  }

  async unpair(): Promise<void> {
    await this.disconnect();
    await clearSavedPrinter();
    this.savedPrinter = null;
    this.status = null;
    this.statusMessage = 'Принтер відв’язано.';
    this.emit();
  }

  async refreshTelemetry(): Promise<PrinterStatus | null> {
    if (!this.transport || !this.transport.isConnected() || this.busyPrinting) {
      return this.status;
    }

    // Query authoritative battery (0xAB), status (0xA1), version (0xB1), and type (0xB0)
    try {
      await this.sendAndWait(makeGetBatteryCommand(), CMD.GET_BATTERY, 2500);
    } catch {
      // Ignore individual telemetry timeout so remaining queries still run
    }
    try {
      await this.sendAndWait(makeGetStatusCommand(), CMD.GET_STATUS, 2500);
    } catch {
      // Ignore
    }
    if (!this.status?.firmwareVersion) {
      try {
        await this.sendAndWait(makeGetVersionCommand(), CMD.GET_VERSION, 2500);
      } catch {
        // Ignore
      }
    }
    if (this.status?.printerType === null || this.status?.printerType === undefined) {
      try {
        await this.sendAndWait(makeGetTypeCommand(), CMD.GET_TYPE, 2500);
      } catch {
        // Ignore
      }
    }

    return this.status;
  }

  async cancelPrint(): Promise<void> {
    this.cancelRequested = true;
    this.progress = {
      phase: 'cancelled',
      sentRows: this.progress?.sentRows ?? 0,
      totalRows: this.progress?.totalRows ?? 0,
      percent: this.progress?.percent ?? 0,
      message: 'Скасування друку...',
    };
    this.emit();

    if (this.transport?.isConnected()) {
      try {
        await this.transport.writeControl(makeCancelCommand());
      } catch {
        // Best-effort cancel
      }
    }

    this.rejectAllWaiters(new Error('Друк скасовано користувачем.'));
  }

  private async printRasterInternal(
    raster: Uint8Array,
    lines: number,
    mode: PrintMode,
    intensity: number,
    skipSafetyStatusCheck: boolean = false,
    paperType: PaperType = 'continuous',
  ): Promise<void> {
    if (!this.transport || !this.transport.isConnected()) {
      const msg = 'Спочатку підключіть принтер.';
      this.lastError = msg;
      this.emit();
      throw new Error(msg);
    }
    if (this.busyPrinting) {
      throw new Error('Принтер уже друкує.');
    }

    const transport = this.transport;
    const isMock = transport.kind === 'mock';
    const bytesPerRow = mode === 'hd' ? BYTES_PER_ROW_4BPP : BYTES_PER_ROW_1BPP;
    const modeByte =
      mode === 'hd'
        ? MODE_4BPP
        : paperType === 'labels'
          ? MODE_LABEL_1BPP
          : MODE_1BPP;
    // Match sniffed FunPrint / printwire-go pacing:
    // - 1bpp: 15 ms per 48B row
    // - 4bpp HD: 35 ms per 192B row (sent in MTU-sized chunks with zero mid-row pause)
    const rowDelayMs = isMock ? 3 : mode === 'hd' ? 35 : 15;

    this.busyPrinting = true;
    this.cancelRequested = false;
    this.lastError = null;
    this.connectionState = 'printing';
    this.stopIdlePolling();

    this.progress = {
      phase: 'preparing',
      sentRows: 0,
      totalRows: lines,
      percent: 0,
      message: 'Підготовка до друку...',
    };
    this.emit();

    let wakeLock: { release: () => Promise<void> } | null = null;
    try {
      const wl = (navigator as unknown as { wakeLock?: { request: (type: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      if (wl) {
        wakeLock = await wl.request('screen');
      }
    } catch {
      // Optional; ignore if unsupported or page is already backgrounded
    }

    try {
      // 1. Check status (0xA1) before printing
      let currentHeadTempC = this.status?.headTempC ?? 0;
      if (!skipSafetyStatusCheck) {
        try {
          const statusNotif = await this.sendAndWait(makeGetStatusCommand(), CMD.GET_STATUS, 3000);
          const parsed = parseStatusPayload(statusNotif.payload);
          currentHeadTempC = parsed.headTempC;
          if (!parsed.paperLoaded || parsed.errorCode === 'no_paper') {
            throw new Error('У принтері закінчився папір! Вставте новий рулон і спробуйте ще раз.');
          }
          if (parsed.errorCode === 'overheat' || parsed.headTempC >= MAX_HEAD_TEMP_C) {
            throw new Error(
              `Друкуюча головка перегрілася (${parsed.headTempC}°C). Дайте принтеру охолонути до <${MAX_HEAD_TEMP_C}°C.`,
            );
          }
        } catch (err) {
          if (
            err instanceof Error &&
            (err.message.includes('папір') || err.message.includes('перегрілася'))
          ) {
            throw err;
          }
          // Non-fatal timeout on quirky firmware — proceed cautiously
        }
      }

      if (this.cancelRequested) {
        throw new Error('Друк скасовано користувачем.');
      }

      // 2. Set thermal intensity (0xA2) right before 0xA9 (paranoid <= 100 + temp & ink-density throttling)
      const inkRatio = computeRasterInkRatio(raster, mode);
      const hwIntensity = toHardwareIntensity(intensity, currentHeadTempC, mode, inkRatio);
      this.pushBleLog(
        `TX A2 intensity=${hwIntensity} (0x${hwIntensity.toString(16)}) ui=${intensity}% temp=${currentHeadTempC}C ink=${Math.round(inkRatio * 100)}%`,
      );
      await transport.writeControl(makeSetIntensityCommand(hwIntensity));
      await sleep(100);

      // 3. Send Print Request (0xA9) and wait for A9 00 ACK
      this.progress = {
        phase: 'preparing',
        sentRows: 0,
        totalRows: lines,
        percent: 2,
        message: 'Запит на старт друку...',
      };
      this.emit();

      const reqPkt = makePrintRequestCommand(lines, modeByte);
      this.pushBleLog(
        `TX A9 lines=${lines} mode=0x${modeByte.toString(16)} chunk=${transport.getPreferredChunkSize()} bytes=${raster.length}`,
      );
      const ack = await this.sendAndWait(reqPkt, CMD.PRINT_REQUEST, 5000);
      const ackCode = ack.payload.length > 0 ? ack.payload[0] : ack.status;
      if (ack.status !== 0x00 || ackCode !== 0x00) {
        throw new Error(`Принтер відхилив команду друку (код 0x${ackCode.toString(16)}).`);
      }

      // 4. Compute expected CRC-8 over full raster payload
      const expectedCrc = crc8(raster);

      // Watch for early PRINT_COMPLETE (0xAA) if printer aborts mid-stream
      let earlyComplete: ParsedNotification | null = null;
      const earlyWaiter: PendingWaiter = {
        resolve: (n: ParsedNotification) => {
          earlyComplete = n;
        },
        reject: () => {},
        timer: setTimeout(() => {}, 600_000),
      };
      const existingWaiters = this.waiters.get(CMD.PRINT_COMPLETE) ?? [];
      existingWaiters.push(earlyWaiter);
      this.waiters.set(CMD.PRINT_COMPLETE, existingWaiters);

      try {
        // 5. Stream AE03 raster rows chunked <= preferredChunkSize
        for (let row = 0; row < lines; row++) {
          if (this.cancelRequested) {
            try {
              await transport.writeControl(makeCancelCommand());
            } catch {
              // Ignore
            }
            throw new Error('Друк скасовано користувачем.');
          }
          if (earlyComplete) {
            break;
          }

          const rowStart = row * bytesPerRow;
          const rowEnd = Math.min(rowStart + bytesPerRow, raster.length);
          const chunkSize = Math.max(20, Math.min(bytesPerRow, transport.getPreferredChunkSize()));

          for (let offset = rowStart; offset < rowEnd; offset += chunkSize) {
            if (this.cancelRequested || earlyComplete) break;
            const piece = raster.subarray(offset, Math.min(offset + chunkSize, rowEnd));
            await this.writeDataWithRetry(piece);
            if (!isMock && chunkSize <= 20 && offset + chunkSize < rowEnd) {
              await sleep(6);
            }
          }

          const sentRows = row + 1;
          const percent = Math.min(92, Math.round(4 + (sentRows / lines) * 88));
          if (sentRows === lines || sentRows % 4 === 0 || sentRows === 1) {
            this.progress = {
              phase: 'sending',
              sentRows,
              totalRows: lines,
              percent,
              message:
                mode === 'hd'
                  ? `HD-друк: ${sentRows}/${lines} рядків`
                  : `Друк: ${sentRows}/${lines} рядків`,
            };
            this.emit();
          }

          if (rowDelayMs > 0 && !earlyComplete) {
            await sleep(rowDelayMs);
          }
        }
      } finally {
        clearTimeout(earlyWaiter.timer);
        const list = this.waiters.get(CMD.PRINT_COMPLETE);
        if (list) {
          const next = list.filter((w) => w !== earlyWaiter);
          if (next.length > 0) {
            this.waiters.set(CMD.PRINT_COMPLETE, next);
          } else {
            this.waiters.delete(CMD.PRINT_COMPLETE);
          }
        }
      }

      // 6. Send Flush (0xAD) and wait for PRINT_COMPLETE (0xAA)
      this.progress = {
        phase: 'flushing',
        sentRows: lines,
        totalRows: lines,
        percent: 94,
        message: 'Завершення та перевірка CRC...',
      };
      this.emit();

      const waitMs = mode === 'hd' ? 15_000 + lines * 50 : 10_000 + lines * 15;
      const completeNotif: ParsedNotification =
        earlyComplete ??
        (await this.sendAndWait(makeFlushCommand(), CMD.PRINT_COMPLETE, waitMs));

      const verification = verifyPrintCompleteCrc(completeNotif, expectedCrc);
      if (!verification.ok) {
        throw new Error(`Помилка завершення друку (код 0x${completeNotif.status.toString(16)}).`);
      }

      this.progress = {
        phase: 'done',
        sentRows: lines,
        totalRows: lines,
        percent: 100,
        message:
          verification.crcOk === false
            ? 'Друк завершено (увага: CRC не збігся).'
            : 'Готово! Надруковано.',
        crcOk: verification.crcOk,
      };
      this.emit();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Помилка під час друку.';
      const isCancelled = this.cancelRequested || /скасовано/i.test(msg);
      if (!isCancelled) {
        this.lastError = msg;
      }
      this.progress = {
        phase: isCancelled ? 'cancelled' : 'error',
        sentRows: this.progress?.sentRows ?? 0,
        totalRows: lines,
        percent: this.progress?.percent ?? 0,
        message: isCancelled ? 'Друк скасовано.' : msg,
      };
      this.emit();
      if (!isCancelled) {
        throw new Error(msg);
      }
    } finally {
      if (wakeLock) {
        void wakeLock.release().catch(() => {});
      }
      this.busyPrinting = false;
      this.cancelRequested = false;
      this.connectionState = this.transport?.isConnected() ? 'connected' : 'disconnected';
      this.emit();

      if (this.transport?.isConnected()) {
        this.startIdlePolling();
        void this.refreshTelemetry();
      }
    }
  }

  async printCanvas(
    canvas: HTMLCanvasElement | HTMLImageElement,
    options?: Partial<PrintOptions>,
  ): Promise<void> {
    const resolved = resolvePrintOptions(options);
    const { gray, width, height } = preprocessCanvasToGray(canvas, resolved);
    const tailMm = resolved.paperType === 'labels' ? 0 : resolved.feedTailMm;

    if (resolved.mode === 'hd') {
      const liftDeadZone = resolved.qualityPreset === 'normal_v2';
      const encoded = encode4bpp(gray, width, height, false, tailMm, liftDeadZone);
      await this.printRasterInternal(
        encoded.data,
        encoded.lines,
        'hd',
        resolved.intensity,
        false,
        resolved.paperType,
      );
    } else {
      const encoded = encode1bpp(gray, width, height, resolved.dither, tailMm);
      await this.printRasterInternal(
        encoded.data,
        encoded.lines,
        'fast',
        resolved.intensity,
        false,
        resolved.paperType,
      );
    }
  }

  async printDataUrl(dataUrl: string, options?: Partial<PrintOptions>): Promise<void> {
    const img = await loadImageFromDataUrl(dataUrl);
    await this.printCanvas(img, options);
  }

  async feedPaper(mm: number = 10): Promise<void> {
    const lines = Math.max(1, Math.round(mm * DOTS_PER_MM));
    const blank = new Uint8Array(lines * BYTES_PER_ROW_1BPP);
    await this.printRasterInternal(blank, lines, 'fast', DEFAULT_FAST_OPTIONS.intensity, true);
  }

  async calibrateLabels(): Promise<void> {
    if (!this.transport || !this.transport.isConnected()) {
      throw new Error('Спочатку підключіть принтер.');
    }
    if (this.busyPrinting) {
      throw new Error('Принтер уже друкує.');
    }
    this.statusMessage = 'Калібрування етикеток...';
    this.emit();
    await this.sendAndWait(makeCalibrateLabelCommand(), CMD.CALIBRATE_LABEL, 30_000);
    await sleep(700);
    await this.feedToNextLabel();
    this.statusMessage = 'Етикетки відкалібровано.';
    this.emit();
  }

  async feedToNextLabel(): Promise<void> {
    if (!this.transport || !this.transport.isConnected()) {
      throw new Error('Спочатку підключіть принтер.');
    }
    await this.transport.writeControl(makeCoarseFeedCommand(0));
    await sleep(300);
  }

  async printTestStrip(mode: PrintMode = 'fast'): Promise<void> {
    const strip = renderCalibrationTestStrip(this.savedPrinter?.mac);
    await this.printCanvas(strip, {
      mode,
      intensity: mode === 'hd' ? DEFAULT_HD_OPTIONS.intensity : DEFAULT_FAST_OPTIONS.intensity,
      feedTailMm: 8,
    });
  }

  // Exported helper used by UI previews or diagnostics
  getPrinterWidth(): number {
    return PRINTER_WIDTH;
  }
}

export const printerService = new PrinterService();
