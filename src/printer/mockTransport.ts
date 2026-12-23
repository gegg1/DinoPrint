import {
  DEFAULT_KNOWN_MAC,
  type ConnectOptions,
  type PrinterTransport,
  type SavedPrinter,
} from '../types/printer';
import { CMD, MODE_4BPP, crc8, makeCommand, parseNotification } from './protocol';

const MOCK_FIRMWARE = '1.9.3.1.2';
const MOCK_TYPE = 0x01;

export class MockPrinterTransport implements PrinterTransport {
  readonly kind = 'mock' as const;

  private connected = false;
  private notificationListeners = new Set<(data: Uint8Array) => void>();
  private disconnectListeners = new Set<() => void>();

  private batteryPct = 86;
  private headTempC = 28;
  private paperLoaded = true;
  private printerState = 0; // 0 idle, 1 printing
  private currentMode = 0;
  private receivedRasterChunks: Uint8Array[] = [];
  private coolTimer: ReturnType<typeof setInterval> | null = null;

  isSupported(): boolean {
    return true;
  }

  isConnected(): boolean {
    return this.connected;
  }

  getPreferredChunkSize(): number {
    return 48;
  }

  onNotification(cb: (data: Uint8Array) => void): () => void {
    this.notificationListeners.add(cb);
    return () => this.notificationListeners.delete(cb);
  }

  onDisconnect(cb: () => void): () => void {
    this.disconnectListeners.add(cb);
    return () => this.disconnectListeners.delete(cb);
  }

  setPaperLoaded(loaded: boolean): void {
    this.paperLoaded = loaded;
  }

  setHeadTempC(temp: number): void {
    this.headTempC = temp;
  }

  setBatteryPct(pct: number): void {
    this.batteryPct = Math.max(0, Math.min(100, Math.round(pct)));
  }

  private emit(packet: Uint8Array): void {
    for (const cb of this.notificationListeners) {
      cb(packet);
    }
  }

  private startCooling(): void {
    this.stopCooling();
    this.coolTimer = setInterval(() => {
      if (this.printerState === 0 && this.headTempC > 28) {
        this.headTempC = Math.max(28, this.headTempC - 1);
      }
    }, 15_000);
  }

  private stopCooling(): void {
    if (this.coolTimer !== null) {
      clearInterval(this.coolTimer);
      this.coolTimer = null;
    }
  }

  async connect(options?: ConnectOptions): Promise<SavedPrinter> {
    options?.onStep?.('Підключення до віртуального принтера (демо)...');
    await new Promise((r) => setTimeout(r, 120));
    this.connected = true;
    this.printerState = 0;
    this.startCooling();

    return {
      id: DEFAULT_KNOWN_MAC,
      mac: DEFAULT_KNOWN_MAC,
      name: 'Принтер (Демо)',
      platform: 'mock',
      pairedAt: Date.now(),
    };
  }

  async disconnect(): Promise<void> {
    this.stopCooling();
    this.connected = false;
    this.printerState = 0;
    this.receivedRasterChunks = [];
    for (const cb of this.disconnectListeners) {
      cb();
    }
  }

  async writeControl(data: Uint8Array): Promise<void> {
    if (!this.connected) {
      throw new Error('Віртуальний принтер не підключено.');
    }

    const parsed = parseNotification(data);
    if (!parsed) return;

    const { cmdId, payload } = parsed;

    switch (cmdId) {
      case CMD.GET_STATUS: {
        const errorFlag = !this.paperLoaded
          ? 1
          : this.headTempC > 45
            ? 4
            : this.batteryPct <= 15
              ? 8
              : 0;
        const statusPayload = new Uint8Array([
          this.printerState,
          0x00,
          0x00,
          0x54, // raw voltage byte (NOT battery %)
          Math.round(this.headTempC),
          0x00,
          errorFlag,
          0x00,
          0x00,
          this.paperLoaded ? 0x00 : 0x07,
          0x00,
          0x00,
        ]);
        setTimeout(() => this.emit(makeCommand(CMD.GET_STATUS, statusPayload)), 15);
        break;
      }

      case CMD.GET_BATTERY: {
        const batteryPayload = new Uint8Array([Math.max(0, Math.min(100, this.batteryPct))]);
        setTimeout(() => this.emit(makeCommand(CMD.GET_BATTERY, batteryPayload)), 15);
        break;
      }

      case CMD.GET_VERSION: {
        const verBytes = new TextEncoder().encode(MOCK_FIRMWARE);
        setTimeout(() => this.emit(makeCommand(CMD.GET_VERSION, verBytes)), 15);
        break;
      }

      case CMD.GET_TYPE: {
        setTimeout(() => this.emit(makeCommand(CMD.GET_TYPE, new Uint8Array([MOCK_TYPE]))), 15);
        break;
      }

      case CMD.SET_INTENSITY: {
        setTimeout(() => this.emit(makeCommand(CMD.SET_INTENSITY, new Uint8Array([0x00]))), 10);
        break;
      }

      case CMD.PRINT_REQUEST: {
        this.receivedRasterChunks = [];
        this.currentMode = payload.length > 3 ? payload[3] : 0;
        this.printerState = 1;
        setTimeout(() => this.emit(makeCommand(CMD.PRINT_REQUEST, new Uint8Array([0x00]))), 20);
        break;
      }

      case CMD.CANCEL: {
        this.printerState = 0;
        this.receivedRasterChunks = [];
        setTimeout(() => this.emit(makeCommand(CMD.CANCEL, new Uint8Array([0x00]))), 15);
        break;
      }

      case CMD.FLUSH: {
        const totalLength = this.receivedRasterChunks.reduce((sum, c) => sum + c.length, 0);
        const merged = new Uint8Array(totalLength);
        let offset = 0;
        for (const chunk of this.receivedRasterChunks) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }
        const rasterCrc = crc8(merged);
        this.receivedRasterChunks = [];
        this.printerState = 0;

        // Simulate realistic battery drain & thermal rise per job
        this.batteryPct = Math.max(5, this.batteryPct - 1);
        const tempDelta = this.currentMode === MODE_4BPP ? 4 : 2;
        this.headTempC = Math.min(60, this.headTempC + tempDelta);

        setTimeout(() => {
          this.emit(makeCommand(CMD.PRINT_COMPLETE, new Uint8Array([rasterCrc])));
        }, 80);
        break;
      }

      case CMD.CALIBRATE_LABEL: {
        setTimeout(() => this.emit(makeCommand(CMD.CALIBRATE_LABEL, new Uint8Array([0x00]))), 20);
        break;
      }

      case CMD.COARSE_FEED: {
        setTimeout(() => this.emit(makeCommand(CMD.COARSE_FEED, new Uint8Array([0x00]))), 20);
        break;
      }

      default:
        break;
    }
  }

  async writeData(data: Uint8Array): Promise<void> {
    if (!this.connected) {
      throw new Error('Віртуальний принтер не підключено.');
    }
    this.receivedRasterChunks.push(data.slice());
  }
}
