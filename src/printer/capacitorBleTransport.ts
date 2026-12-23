import { BleClient, ConnectionPriority } from '@capacitor-community/bluetooth-le';
import { Capacitor } from '@capacitor/core';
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

const DEFAULT_SAFE_CHUNK_SIZE = 20;
const MAX_CHUNK_SIZE = 192;

function toDataView(bytes: Uint8Array): DataView {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new DataView(copy.buffer);
}

function isUserCancelError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /cancel|cancelled|aborted|no device selected/i.test(msg);
}

export class CapacitorBleTransport implements PrinterTransport {
  readonly kind = 'capacitor' as const;

  private deviceId: string | null = null;
  private connected = false;
  private chunkSize = DEFAULT_SAFE_CHUNK_SIZE;
  private notificationListeners = new Set<(data: Uint8Array) => void>();
  private disconnectListeners = new Set<() => void>();

  isSupported(): boolean {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  }

  isConnected(): boolean {
    return this.connected && this.deviceId !== null;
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

  private emitDisconnect(): void {
    this.connected = false;
    this.deviceId = null;
    for (const cb of this.disconnectListeners) {
      cb();
    }
  }

  private emitNotification(view: DataView): void {
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();
    for (const cb of this.notificationListeners) {
      cb(bytes);
    }
  }

  private async setupDeviceConnection(deviceId: string, onStep?: (msg: string) => void): Promise<void> {
    onStep?.('Підключення до принтера...');
    await BleClient.connect(
      deviceId,
      () => {
        this.emitDisconnect();
      },
      { timeout: 10000 },
    );

    this.deviceId = deviceId;
    this.connected = true;
    this.chunkSize = DEFAULT_SAFE_CHUNK_SIZE;

    try {
      await BleClient.requestConnectionPriority(
        deviceId,
        ConnectionPriority.CONNECTION_PRIORITY_HIGH,
      );
    } catch {
      // Optional optimization; safe to ignore on iOS or unsupported devices
    }

    // Query negotiated ATT MTU so Android BLE never silently truncates packets
    try {
      if (typeof BleClient.getMtu === 'function') {
        const mtu = await BleClient.getMtu(deviceId);
        if (typeof mtu === 'number' && mtu > 23) {
          this.chunkSize = Math.max(DEFAULT_SAFE_CHUNK_SIZE, Math.min(MAX_CHUNK_SIZE, mtu - 3));
        } else {
          this.chunkSize = DEFAULT_SAFE_CHUNK_SIZE;
        }
      }
    } catch {
      this.chunkSize = DEFAULT_SAFE_CHUNK_SIZE;
    }

    onStep?.('Налаштування каналу сповіщень...');
    await BleClient.startNotifications(
      deviceId,
      GATT_SERVICE_UUID,
      NOTIFY_CHAR_UUID,
      (value) => this.emitNotification(value),
      { timeout: 8000 },
    );
  }

  async connect(options?: ConnectOptions): Promise<SavedPrinter> {
    const onStep = options?.onStep;

    onStep?.('Ініціалізація Bluetooth...');
    await BleClient.initialize({ androidNeverForLocation: false });

    onStep?.('Перевірка Bluetooth...');
    try {
      const enabled = await BleClient.isEnabled();
      if (!enabled) {
        onStep?.('Увімкніть Bluetooth...');
        await BleClient.requestEnable();
      }
    } catch {
      // On iOS or some Android builds requestEnable may throw if already enabled / unavailable
    }

    // Always connect directly by known/saved MAC first (no scan or location needed!)
    const saved = options?.savedPrinter;
    const targetMac = (saved?.mac || saved?.id || DEFAULT_KNOWN_MAC).trim().toUpperCase();
    if (!options?.forceScan && targetMac) {
      try {
        onStep?.(`Пряме підключення до ${targetMac}...`);
        await this.setupDeviceConnection(targetMac, onStep);
        const directPrinter: SavedPrinter = {
          id: targetMac,
          mac: targetMac,
          name: saved?.name || 'Принтер',
          platform: 'capacitor',
          pairedAt: saved?.pairedAt || Date.now(),
        };
        await saveSavedPrinter(directPrinter);
        return directPrinter;
      } catch {
        // Direct connect failed — fall through to scan flow
        this.connected = false;
        this.deviceId = null;
        onStep?.('Пряме підключення не вдалося, запускаю пошук...');
      }
    }

    // First connect / scan flow: ensure Location Services are enabled on Android
    try {
      const locationEnabled = await BleClient.isLocationEnabled();
      if (!locationEnabled) {
        onStep?.('Увімкніть Геолокацію (GPS) для пошуку BLE-принтера та повторіть спробу.');
        try {
          await BleClient.openLocationSettings();
        } catch {
          // Ignore if settings could not be opened
        }
        throw new Error(
          'Для пошуку принтера по Bluetooth потрібно увімкнути Геолокацію (GPS). Увімкніть її у відкритих налаштуваннях і натисніть «Підключити» ще раз.',
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('Геолокацію')) {
        throw err;
      }
      // On iOS/platforms without isLocationEnabled, continue scanning
    }

    onStep?.('Пошук принтера...');
    let device;
    try {
      device = await BleClient.requestDevice({
        services: [ADV_SERVICE_UUID],
        optionalServices: [GATT_SERVICE_UUID, ADV_SERVICE_UUID],
      });
    } catch (err) {
      if (isUserCancelError(err)) {
        throw new Error('Вибір принтера скасовано.');
      }
      onStep?.('Повторний пошук за назвою MXW...');
      try {
        device = await BleClient.requestDevice({
          namePrefix: 'MXW',
          optionalServices: [GATT_SERVICE_UUID, ADV_SERVICE_UUID],
        });
      } catch (fallbackErr) {
        if (isUserCancelError(fallbackErr)) {
          throw new Error('Вибір принтера скасовано.');
        }
        throw new Error(
          `Не вдалося знайти принтер. Перевірте, що він увімкнений. (${
            fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)
          })`,
        );
      }
    }

    await this.setupDeviceConnection(device.deviceId, onStep);

    const printer: SavedPrinter = {
      id: device.deviceId,
      mac: device.deviceId || DEFAULT_KNOWN_MAC,
      name: device.name || 'Принтер',
      platform: 'capacitor',
      pairedAt: Date.now(),
    };
    await saveSavedPrinter(printer);
    return printer;
  }

  async disconnect(): Promise<void> {
    const id = this.deviceId;
    this.connected = false;
    this.deviceId = null;
    if (!id) return;

    try {
      await BleClient.stopNotifications(id, GATT_SERVICE_UUID, NOTIFY_CHAR_UUID);
    } catch {
      // Ignore if already disconnected
    }
    try {
      await BleClient.disconnect(id);
    } catch {
      // Ignore if already disconnected
    }
  }

  async writeControl(data: Uint8Array): Promise<void> {
    if (!this.deviceId || !this.connected) {
      throw new Error('Принтер не підключено.');
    }
    await BleClient.writeWithoutResponse(
      this.deviceId,
      GATT_SERVICE_UUID,
      CTRL_CHAR_UUID,
      toDataView(data),
      { timeout: 5000 },
    );
  }

  async writeData(data: Uint8Array): Promise<void> {
    if (!this.deviceId || !this.connected) {
      throw new Error('Принтер не підключено.');
    }
    await BleClient.writeWithoutResponse(
      this.deviceId,
      GATT_SERVICE_UUID,
      DATA_CHAR_UUID,
      toDataView(data),
      { timeout: 5000 },
    );
  }
}
