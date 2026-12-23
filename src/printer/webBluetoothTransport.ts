import {
  DEFAULT_KNOWN_MAC,
  type ConnectOptions,
  type PrinterTransport,
  type SavedPrinter,
} from '../types/printer';
import {
  ADV_SERVICE_UUID,
  CTRL_CHAR_UUID,
  DATA_CHAR_UUID,
  GATT_SERVICE_UUID,
  NOTIFY_CHAR_UUID,
} from './protocol';
import { saveSavedPrinter } from './storage';

const INITIAL_CHUNK_SIZE = 180;
const MID_FALLBACK_CHUNK_SIZE = 48;
const SAFE_FALLBACK_CHUNK_SIZE = 20;

function toBufferSource(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

export class WebBluetoothTransport implements PrinterTransport {
  readonly kind = 'web' as const;

  private device: BluetoothDevice | null = null;
  private ctrlChar: BluetoothRemoteGATTCharacteristic | null = null;
  private dataChar: BluetoothRemoteGATTCharacteristic | null = null;
  private notifyChar: BluetoothRemoteGATTCharacteristic | null = null;
  private chunkSize = INITIAL_CHUNK_SIZE;

  private notificationListeners = new Set<(data: Uint8Array) => void>();
  private disconnectListeners = new Set<() => void>();

  private readonly handleValueChanged = (event: Event): void => {
    const target = event.target as BluetoothRemoteGATTCharacteristic | null;
    const view = target?.value;
    if (!view) return;
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();
    for (const cb of this.notificationListeners) {
      cb(bytes);
    }
  };

  private readonly handleGattDisconnected = (): void => {
    this.ctrlChar = null;
    this.dataChar = null;
    this.notifyChar = null;
    for (const cb of this.disconnectListeners) {
      cb();
    }
  };

  isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.bluetooth !== 'undefined';
  }

  isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.ctrlChar && this.dataChar);
  }

  getPreferredChunkSize(): number {
    return this.chunkSize;
  }

  onNotification(cb: (data: Uint8Array) => void): () => void {
    this.notificationListeners.add(cb);
    return () => this.notificationListeners.delete(cb);
  }

  onDisconnect(cb: () => void): () => void {
    this.disconnectListeners.add(cb);
    return () => this.disconnectListeners.delete(cb);
  }

  private async attachDevice(device: BluetoothDevice, onStep?: (msg: string) => void): Promise<void> {
    if (!device.gatt) {
      throw new Error('Обраний пристрій не підтримує GATT.');
    }

    onStep?.('Підключення GATT...');
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(GATT_SERVICE_UUID);

    onStep?.('Відкриття характеристик принтера...');
    const [ctrlChar, notifyChar, dataChar] = await Promise.all([
      service.getCharacteristic(CTRL_CHAR_UUID),
      service.getCharacteristic(NOTIFY_CHAR_UUID),
      service.getCharacteristic(DATA_CHAR_UUID),
    ]);

    device.removeEventListener('gattserverdisconnected', this.handleGattDisconnected);
    device.addEventListener('gattserverdisconnected', this.handleGattDisconnected);

    notifyChar.removeEventListener('characteristicvaluechanged', this.handleValueChanged);
    notifyChar.addEventListener('characteristicvaluechanged', this.handleValueChanged);
    await notifyChar.startNotifications();

    this.device = device;
    this.ctrlChar = ctrlChar;
    this.notifyChar = notifyChar;
    this.dataChar = dataChar;
    this.chunkSize = INITIAL_CHUNK_SIZE;
  }

  async connect(options?: ConnectOptions): Promise<SavedPrinter> {
    if (!this.isSupported()) {
      throw new Error('Цей браузер не підтримує Web Bluetooth. Використовуйте Chrome або Android APK.');
    }

    const onStep = options?.onStep;
    const saved = options?.savedPrinter;

    // Subsequent connects: try auto-reconnect via getDevices()
    if (
      !options?.forceScan &&
      saved?.id &&
      typeof navigator.bluetooth.getDevices === 'function'
    ) {
      try {
        onStep?.('Спроба повторного підключення до збереженого принтера...');
        const known = await navigator.bluetooth.getDevices();
        const match = known.find((d) => d.id === saved.id);
        if (match) {
          await this.attachDevice(match, onStep);
          const updated: SavedPrinter = {
            id: match.id,
            mac: saved.mac || DEFAULT_KNOWN_MAC,
            name: match.name || saved.name || 'Принтер',
            platform: 'web',
            pairedAt: saved.pairedAt || Date.now(),
          };
          await saveSavedPrinter(updated);
          return updated;
        }
      } catch {
        // Fall through to interactive picker
      }
    }

    onStep?.('Оберіть принтер у вікні Bluetooth...');
    let device: BluetoothDevice;
    try {
      device = await navigator.bluetooth.requestDevice({
        filters: [
          { services: [ADV_SERVICE_UUID] },
          { services: [GATT_SERVICE_UUID] },
          { namePrefix: 'MXW' },
        ],
        optionalServices: [GATT_SERVICE_UUID],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/cancel|chosen/i.test(msg)) {
        throw new Error('Вибір принтера скасовано.');
      }
      throw new Error(`Не вдалося обрати принтер: ${msg}`);
    }

    await this.attachDevice(device, onStep);

    const printer: SavedPrinter = {
      id: device.id,
      mac: saved?.mac || DEFAULT_KNOWN_MAC,
      name: device.name || 'Принтер',
      platform: 'web',
      pairedAt: Date.now(),
    };
    await saveSavedPrinter(printer);
    return printer;
  }

  async disconnect(): Promise<void> {
    if (this.notifyChar) {
      this.notifyChar.removeEventListener('characteristicvaluechanged', this.handleValueChanged);
      try {
        await this.notifyChar.stopNotifications();
      } catch {
        // Ignore if already disconnected
      }
    }
    if (this.device) {
      this.device.removeEventListener('gattserverdisconnected', this.handleGattDisconnected);
      if (this.device.gatt?.connected) {
        this.device.gatt.disconnect();
      }
    }
    this.ctrlChar = null;
    this.dataChar = null;
    this.notifyChar = null;
    this.device = null;
  }

  private async writeChar(
    char: BluetoothRemoteGATTCharacteristic | null,
    data: Uint8Array,
  ): Promise<void> {
    if (!char || !this.isConnected()) {
      throw new Error('Принтер не підключено.');
    }
    const payload = toBufferSource(data);
    if (typeof char.writeValueWithoutResponse === 'function') {
      await char.writeValueWithoutResponse(payload);
    } else {
      await char.writeValue(payload);
    }
  }

  async writeControl(data: Uint8Array): Promise<void> {
    await this.writeChar(this.ctrlChar, data);
  }

  async writeData(data: Uint8Array): Promise<void> {
    try {
      await this.writeChar(this.dataChar, data);
    } catch (err) {
      // Automatic step-down: 180 -> 48 -> 20 bytes if browser/BLE MTU rejects larger packets
      const nextChunk =
        this.chunkSize > MID_FALLBACK_CHUNK_SIZE
          ? MID_FALLBACK_CHUNK_SIZE
          : SAFE_FALLBACK_CHUNK_SIZE;
      if (data.byteLength > nextChunk && this.chunkSize > nextChunk) {
        this.chunkSize = nextChunk;
        for (let offset = 0; offset < data.byteLength; offset += nextChunk) {
          const piece = data.subarray(offset, Math.min(offset + nextChunk, data.byteLength));
          await this.writeData(piece);
        }
        return;
      }
      throw err;
    }
  }
}
