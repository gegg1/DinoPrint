import { useState } from 'react';
import {
  Battery,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bluetooth,
  BluetoothConnected,
  BluetoothOff,
  CheckCircle2,
  FlaskConical,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Thermometer,
  X,
} from 'lucide-react';
import { usePrinter } from '../printer/usePrinter';
import { DEFAULT_KNOWN_MAC } from '../types';

export interface PrinterConnectSheetProps {
  open: boolean;
  onClose: () => void;
}

function getBatteryStyle(pct: number) {
  if (pct < 15) return { color: 'var(--danger)', bg: 'var(--danger-soft)', Icon: BatteryLow };
  if (pct <= 30) return { color: 'var(--warning)', bg: 'var(--warning-soft)', Icon: BatteryMedium };
  return { color: 'var(--success)', bg: 'var(--success-soft)', Icon: BatteryFull };
}

export function PrinterConnectSheet({ open, onClose }: PrinterConnectSheetProps) {
  const {
    connectionState,
    savedPrinter,
    status,
    statusMessage,
    lastError,
    demoMode,
    platform,
    supportsBluetooth,
    setDemoMode,
    connect,
    disconnect,
    refreshTelemetry,
    clearError,
  } = usePrinter();

  const [refreshing, setRefreshing] = useState(false);

  if (!open) return null;

  const isConnected = connectionState === 'connected' || connectionState === 'printing';
  const isConnecting = connectionState === 'connecting';
  const batteryPct = status?.batteryPct ?? null;
  const batteryStyle = batteryPct !== null ? getBatteryStyle(batteryPct) : null;
  const BatteryIcon = batteryStyle?.Icon ?? Battery;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshTelemetry();
    } finally {
      setRefreshing(false);
    }
  };

  const handleConnectSaved = async () => {
    clearError();
    await connect({ forceScan: false });
  };

  const handleScanNew = async () => {
    clearError();
    await connect({ forceScan: true });
  };

  const handleToggleDemo = async () => {
    clearError();
    const next = !demoMode;
    setDemoMode(next);
    if (next) {
      await connect({ forceScan: false });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      style={{ backgroundColor: 'var(--overlay)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Підключення принтера"
    >
      <div
        className="w-full max-w-md rounded-t-2xl border p-4 shadow-xl safe-bottom sm:rounded-2xl sm:p-5"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div
          className="mx-auto mb-3 h-1 w-10 rounded-full sm:hidden"
          style={{ backgroundColor: 'var(--border-strong)' }}
        />

        {/* Header */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: isConnected ? 'var(--success-soft)' : 'var(--elevated)',
                borderColor: isConnected ? 'var(--success)' : 'var(--border)',
                color: isConnected ? 'var(--success)' : 'var(--ink)',
              }}
            >
              {isConnected ? (
                <BluetoothConnected className="h-4.5 w-4.5" />
              ) : (
                <Bluetooth className="h-4.5 w-4.5" />
              )}
            </div>
            <div>
              <h2 className="text-[15px] font-bold leading-tight">Підключення принтера</h2>
              <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                {isConnected
                  ? demoMode
                    ? 'Підключено (Демо-режим)'
                    : 'Підключено по Bluetooth'
                  : isConnecting
                    ? 'Триває підключення…'
                    : 'Не підключено'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: 'var(--elevated)',
              borderColor: 'var(--border)',
              color: 'var(--ink-secondary)',
            }}
            aria-label="Закрити"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Saved printer card */}
        <div
          className="mb-3.5 rounded-xl border p-3.5"
          style={{
            backgroundColor: 'var(--elevated)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">
                  {savedPrinter?.name || 'Принтер'}
                </span>
                {isConnected && (
                  <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--success)' }} />
                )}
              </div>
              <p
                className="font-mono-num mt-0.5 text-xs"
                style={{ color: 'var(--ink-secondary)' }}
              >
                MAC: {savedPrinter?.mac || DEFAULT_KNOWN_MAC}
              </p>
              {status?.firmwareVersion && (
                <p
                  className="font-mono-num mt-0.5 text-[11px]"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  FW: {status.firmwareVersion}
                </p>
              )}
            </div>

            {isConnected && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing || connectionState === 'printing'}
                className="flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Оновити
              </button>
            )}
          </div>

          {/* Live telemetry row when connected */}
          {isConnected && status && (
            <div
              className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3"
              style={{ borderColor: 'var(--border)' }}
            >
              <span
                className="font-mono-num flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: batteryStyle?.bg ?? 'var(--surface)',
                  color: batteryStyle?.color ?? 'var(--ink-secondary)',
                }}
              >
                <BatteryIcon className="h-3.5 w-3.5" />
                {batteryPct !== null ? `${batteryPct}%` : '—'}
              </span>

              <span
                className="font-mono-num flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium"
                style={{
                  backgroundColor: status.headTempC > 45 ? 'var(--danger-soft)' : 'var(--surface)',
                  color: status.headTempC > 45 ? 'var(--danger)' : 'var(--ink)',
                }}
              >
                <Thermometer className="h-3.5 w-3.5" />
                {status.headTempC}°C
              </span>

              <span
                className="rounded-lg px-2 py-1 text-xs font-medium"
                style={{
                  backgroundColor: status.paperLoaded ? 'var(--success-soft)' : 'var(--danger-soft)',
                  color: status.paperLoaded ? 'var(--success)' : 'var(--danger)',
                }}
              >
                {status.paperLoaded ? 'Є папір' : 'Немає паперу'}
              </span>
            </div>
          )}
        </div>

        {/* Status / step feedback */}
        {(statusMessage || lastError) && (
          <div
            className="mb-3.5 rounded-xl border px-3 py-2.5 text-xs leading-relaxed"
            style={{
              backgroundColor: lastError ? 'var(--danger-soft)' : 'var(--accent-soft)',
              borderColor: lastError ? 'var(--danger)' : 'var(--accent)',
              color: lastError ? 'var(--danger)' : 'var(--ink)',
            }}
          >
            {lastError || statusMessage}
          </div>
        )}

        {/* Auto-BT & Location note */}
        <div
          className="mb-4 flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
            color: 'var(--ink-secondary)',
          }}
        >
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--ink-secondary)' }} />
          <div>
            {platform === 'capacitor' ? (
              <p>
                У Android APK додаток автоматично вмикає <strong>Bluetooth</strong> і підключається
                напряму за MAC <strong>{savedPrinter?.mac || DEFAULT_KNOWN_MAC}</strong> — без
                авто-пошуку та без геолокації.
              </p>
            ) : supportsBluetooth ? (
              <p>
                Браузер сам не вміє вмикати Bluetooth/геолокацію — увімкніть їх вручну, потім
                оберіть <strong>MXW01</strong> у вікні вибору. (В APK конект йде напряму за MAC.)
              </p>
            ) : (
              <p>
                Цей браузер не підтримує Web Bluetooth. Скористайтеся{' '}
                <strong>Chrome на Android</strong>, APK-версією DinoPrint або{' '}
                <strong>Демо-принтером</strong> нижче.
              </p>
            )}
          </div>
        </div>

        {/* Primary action buttons */}
        <div className="space-y-2">
          {!isConnected ? (
            <>
              <button
                type="button"
                onClick={handleConnectSaved}
                disabled={isConnecting || (!supportsBluetooth && !demoMode)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: '#FFFFFF',
                }}
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Підключення…
                  </>
                ) : (
                  <>
                    <Bluetooth className="h-4 w-4" />
                    Підключити збережений
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleScanNew}
                disabled={isConnecting || (!supportsBluetooth && !demoMode)}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink)',
                }}
              >
                <Search className="h-4 w-4" />
                Сканувати заново
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => disconnect()}
              disabled={connectionState === 'printing'}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors disabled:opacity-50"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink)',
              }}
            >
              <BluetoothOff className="h-4 w-4" />
              Відключити принтер
            </button>
          )}

          {/* Demo printer toggle */}
          <button
            type="button"
            onClick={handleToggleDemo}
            className="flex h-10 w-full items-center justify-between rounded-xl border px-3.5 text-sm font-medium transition-colors"
            style={{
              backgroundColor: demoMode ? 'var(--warning-soft)' : 'var(--elevated)',
              borderColor: demoMode ? 'var(--warning)' : 'var(--border)',
              color: demoMode ? 'var(--warning)' : 'var(--ink)',
            }}
          >
            <span className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4" />
              Демо-принтер (без заліза)
            </span>
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: demoMode ? 'var(--warning)' : 'var(--border-strong)',
                color: demoMode ? '#FFFFFF' : 'var(--surface)',
              }}
            >
              {demoMode ? 'УВІМК' : 'ВИМК'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
