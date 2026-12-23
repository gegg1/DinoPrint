import { useEffect, useState } from 'react';
import {
  Battery,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BookOpen,
  Check,
  Download,
  FlaskConical,
  Loader2,
  Moon,
  Printer,
  RefreshCw,
  ScrollText,
  Smartphone,
  Sun,
  Thermometer,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { usePrinter } from '../printer/usePrinter';
import { CONCENTRATION_PRESETS, DEFAULT_KNOWN_MAC, type PaperType, type PrintMode, type ThemeMode } from '../types';

export interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  defaultMode: PrintMode;
  defaultFastIntensity: number;
  defaultHdIntensity: number;
  paperType: PaperType;
  marginCompensation: boolean;
  onUpdateDefaults: (patch: {
    defaultMode?: PrintMode;
    defaultFastIntensity?: number;
    defaultHdIntensity?: number;
    paperType?: PaperType;
    marginCompensation?: boolean;
  }) => void;
  onOpenTutorials: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => Promise<boolean>;
  onNotify: (msg: string) => void;
}

function getBatteryVisual(pct: number) {
  if (pct < 15) return { color: 'var(--danger)', bg: 'var(--danger-soft)', Icon: BatteryLow };
  if (pct <= 30) return { color: 'var(--warning)', bg: 'var(--warning-soft)', Icon: BatteryMedium };
  return { color: 'var(--success)', bg: 'var(--success-soft)', Icon: BatteryFull };
}

export function SettingsModal({
  open,
  onClose,
  theme,
  onSetTheme,
  defaultMode,
  defaultFastIntensity,
  defaultHdIntensity,
  paperType,
  marginCompensation,
  onUpdateDefaults,
  onOpenTutorials,
  canInstallPwa,
  onInstallPwa,
  onNotify,
}: SettingsModalProps) {
  const {
    connectionState,
    savedPrinter,
    status,
    demoMode,
    setDemoMode,
    saveManualMac,
    unpair,
    refreshTelemetry,
    feedPaper,
    calibrateLabels,
    feedToNextLabel,
    printTestStrip,
  } = usePrinter();

  const [macInput, setMacInput] = useState(savedPrinter?.mac || DEFAULT_KNOWN_MAC);
  const [confirmUnpair, setConfirmUnpair] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState<'feed5' | 'feed20' | 'test' | 'calibrate' | 'nextLabel' | null>(null);
  const [showPwaHint, setShowPwaHint] = useState(false);
  const [macSaved, setMacSaved] = useState(false);

  useEffect(() => {
    if (open) {
      setMacInput(savedPrinter?.mac || DEFAULT_KNOWN_MAC);
      setConfirmUnpair(false);
    }
  }, [open, savedPrinter?.mac]);

  if (!open) return null;

  const isConnected = connectionState === 'connected';
  const isBusy = connectionState === 'printing' || busyAction !== null;
  const batteryPct = status?.batteryPct ?? null;
  const batVisual = batteryPct !== null ? getBatteryVisual(batteryPct) : null;
  const BatteryIcon = batVisual?.Icon ?? Battery;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshTelemetry();
      onNotify('Телеметрію оновлено');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveMac = async () => {
    const clean = macInput.trim().toUpperCase();
    if (!clean) return;
    await saveManualMac(clean);
    setMacSaved(true);
    onNotify(`MAC збережено: ${clean}`);
    setTimeout(() => setMacSaved(false), 1800);
  };

  const handleUnpair = async () => {
    if (!confirmUnpair) {
      setConfirmUnpair(true);
      return;
    }
    await unpair();
    setConfirmUnpair(false);
    setMacInput(DEFAULT_KNOWN_MAC);
    onNotify('Принтер відв’язано');
  };

  const handleFeed = async (mm: 5 | 20) => {
    setBusyAction(mm === 5 ? 'feed5' : 'feed20');
    try {
      await feedPaper(mm);
      onNotify(`Протягнуто +${mm} мм`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Помилка протяжки паперу');
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestPrint = async () => {
    setBusyAction('test');
    try {
      await printTestStrip();
      onNotify('Тестовий чек надруковано');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Помилка тестового друку');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCalibrate = async () => {
    setBusyAction('calibrate');
    try {
      await calibrateLabels();
      onNotify('Етикетки відкалібровано');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Помилка калібрування');
    } finally {
      setBusyAction(null);
    }
  };

  const handleNextLabel = async () => {
    setBusyAction('nextLabel');
    try {
      await feedToNextLabel();
      onNotify('Протягнуто до наступної етикетки');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Помилка протяжки етикетки');
    } finally {
      setBusyAction(null);
    }
  };

  const handleInstallClick = async () => {
    if (canInstallPwa) {
      const accepted = await onInstallPwa();
      if (accepted) onNotify('DinoPrint встановлюється…');
    } else {
      setShowPwaHint((v) => !v);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      style={{ backgroundColor: 'var(--overlay)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Налаштування DinoPrint"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border shadow-xl sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between border-b px-4 py-3.5 sm:px-5"
          style={{ borderColor: 'var(--border)' }}
        >
          <h2 className="text-[15px] font-bold">Налаштування</h2>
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

        {/* Body */}
        <div className="dino-scroll flex-1 space-y-5 overflow-y-auto p-4 safe-bottom sm:p-5">
          {/* Printer Telemetry Card */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--ink-secondary)' }}>
                Збережений принтер
              </h3>
              {isConnected && (
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing || isBusy}
                  className="flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--elevated)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                >
                  <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
                  Оновити
                </button>
              )}
            </div>

            <div
              className="rounded-xl border p-3.5"
              style={{
                backgroundColor: 'var(--elevated)',
                borderColor: 'var(--border)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold">{savedPrinter?.name || 'Принтер'}</p>
                  <p className="font-mono-num text-xs" style={{ color: 'var(--ink-secondary)' }}>
                    {savedPrinter?.mac || DEFAULT_KNOWN_MAC}
                    {status?.firmwareVersion ? ` · FW ${status.firmwareVersion}` : ''}
                  </p>
                </div>
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: isConnected ? 'var(--success-soft)' : 'var(--surface)',
                    color: isConnected ? 'var(--success)' : 'var(--ink-secondary)',
                  }}
                >
                  {isConnected ? (demoMode ? 'Демо онлайн' : 'Підключено') : 'Офлайн'}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <div
                  className="rounded-lg border p-2 text-center"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div className="mb-0.5 flex items-center justify-center gap-1 text-[10px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                    <BatteryIcon className="h-3.5 w-3.5" style={{ color: batVisual?.color ?? 'var(--ink-secondary)' }} />
                    Акум.
                  </div>
                  <p
                    className="font-mono-num text-sm font-bold"
                    style={{ color: batVisual?.color ?? 'var(--ink)' }}
                  >
                    {batteryPct !== null ? `${batteryPct}%` : '—'}
                  </p>
                </div>

                <div
                  className="rounded-lg border p-2 text-center"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div className="mb-0.5 flex items-center justify-center gap-1 text-[10px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                    <Thermometer className="h-3.5 w-3.5" />
                    Головка
                  </div>
                  <p
                    className="font-mono-num text-sm font-bold"
                    style={{
                      color:
                        status && status.headTempC > 45
                          ? 'var(--danger)'
                          : 'var(--ink)',
                    }}
                  >
                    {status ? `${status.headTempC}°C` : '—'}
                  </p>
                </div>

                <div
                  className="rounded-lg border p-2 text-center"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div className="mb-0.5 flex items-center justify-center gap-1 text-[10px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                    <ScrollText className="h-3.5 w-3.5" />
                    Папір
                  </div>
                  <p
                    className="text-xs font-bold leading-5"
                    style={{
                      color: !status
                        ? 'var(--ink)'
                        : status.paperLoaded
                          ? 'var(--success)'
                          : 'var(--danger)',
                    }}
                  >
                    {!status ? '—' : status.paperLoaded ? 'Є папір' : 'Немає'}
                  </p>
                </div>
              </div>

              {/* Editable known MAC */}
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={macInput}
                  onChange={(e) => setMacInput(e.target.value)}
                  placeholder={DEFAULT_KNOWN_MAC}
                  className="font-mono-num h-9 flex-1 rounded-lg border px-2.5 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border-strong)',
                  }}
                  aria-label="MAC-адреса принтера"
                />
                <button
                  type="button"
                  onClick={handleSaveMac}
                  className="flex h-9 items-center gap-1 rounded-lg border px-3 text-xs font-semibold"
                  style={{
                    backgroundColor: macSaved ? 'var(--success-soft)' : 'var(--surface)',
                    borderColor: macSaved ? 'var(--success)' : 'var(--border-strong)',
                    color: macSaved ? 'var(--success)' : 'var(--ink)',
                  }}
                >
                  {macSaved ? <Check className="h-3.5 w-3.5" /> : null}
                  {macSaved ? 'Збережено' : 'Зберегти'}
                </button>
              </div>

              {/* Unpair danger button */}
              <div className="mt-2.5 flex items-center justify-between gap-2">
                {confirmUnpair ? (
                  <div className="flex w-full items-center gap-2">
                    <button
                      type="button"
                      onClick={handleUnpair}
                      className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--danger)',
                        color: '#FFFFFF',
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Так, відв’язати
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmUnpair(false)}
                      className="h-9 rounded-lg border px-3 text-xs font-medium"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      Скасувати
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleUnpair}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: 'transparent',
                      borderColor: 'var(--danger)',
                      color: 'var(--danger)',
                    }}
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    Відв’язати принтер
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Maintenance */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--ink-secondary)' }}>
              Обслуговування
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleFeed(5)}
                disabled={!isConnected || isBusy}
                className="flex h-10 items-center justify-center gap-1 rounded-xl border text-xs font-medium disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                }}
              >
                {busyAction === 'feed5' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  'Протягнути +5 мм'
                )}
              </button>
              <button
                type="button"
                onClick={() => handleFeed(20)}
                disabled={!isConnected || isBusy}
                className="flex h-10 items-center justify-center gap-1 rounded-xl border text-xs font-medium disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                }}
              >
                {busyAction === 'feed20' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  'Протягнути +20 мм'
                )}
              </button>
              <button
                type="button"
                onClick={handleTestPrint}
                disabled={!isConnected || isBusy}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                {busyAction === 'test' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Printer className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                )}
                Тестовий друк
              </button>
            </div>
            {!isConnected && (
              <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                Підключіть принтер для протяжки та тесту.
              </p>
            )}
          </section>

          {/* Paper Type (Continuous vs Gap Labels) */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--ink-secondary)' }}>
              Тип паперу
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateDefaults({ paperType: 'continuous' })}
                className="rounded-xl border px-3 py-2 text-left text-xs"
                style={{
                  backgroundColor: paperType === 'continuous' ? 'var(--accent-soft)' : 'var(--elevated)',
                  borderColor: paperType === 'continuous' ? 'var(--accent)' : 'var(--border)',
                  color: paperType === 'continuous' ? 'var(--accent)' : 'var(--ink)',
                }}
              >
                <p className="font-bold">Неперервний</p>
                <p className="text-[11px] opacity-80">Без пробілів (за замовч.)</p>
              </button>
              <button
                type="button"
                onClick={() => onUpdateDefaults({ paperType: 'labels' })}
                className="rounded-xl border px-3 py-2 text-left text-xs"
                style={{
                  backgroundColor: paperType === 'labels' ? 'var(--accent-soft)' : 'var(--elevated)',
                  borderColor: paperType === 'labels' ? 'var(--accent)' : 'var(--border)',
                  color: paperType === 'labels' ? 'var(--accent)' : 'var(--ink)',
                }}
              >
                <p className="font-bold">Етикетки</p>
                <p className="text-[11px] opacity-80">З пробілами (датчик)</p>
              </button>
            </div>

            {paperType === 'labels' && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCalibrate}
                  disabled={!isConnected || isBusy}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  {busyAction === 'calibrate' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Калібрувати етикетку
                </button>
                <button
                  type="button"
                  onClick={handleNextLabel}
                  disabled={!isConnected || isBusy}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--elevated)',
                    borderColor: 'var(--border)',
                  }}
                >
                  {busyAction === 'nextLabel' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Наступна етикетка
                </button>
              </div>
            )}

            {/* Physical Head Margin Compensation (5mm left / 4mm right -> 5mm / 5mm) */}
            <button
              type="button"
              onClick={() => {
                const next = !marginCompensation;
                onUpdateDefaults({ marginCompensation: next });
                onNotify(
                  next
                    ? 'Компенсацію зміщення увімкнено (5 мм / 5 мм)'
                    : 'Компенсацію зміщення вимкнено'
                );
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors"
              style={{
                backgroundColor: marginCompensation ? 'var(--accent-soft)' : 'var(--elevated)',
                borderColor: marginCompensation ? 'var(--accent)' : 'var(--border)',
                color: marginCompensation ? 'var(--accent)' : 'var(--ink)',
              }}
            >
              <div>
                <p className="font-bold">Компенсація зміщення головки</p>
                <p className="text-[11px] opacity-80">
                  Вирівнює поля 5 мм / 4 мм до 5 мм / 5 мм
                </p>
              </div>
              <span
                className="shrink-0 rounded px-2 py-0.5 text-[10px] font-bold"
                style={{
                  backgroundColor: marginCompensation ? 'var(--accent)' : 'var(--border-strong)',
                  color: marginCompensation ? '#FFFFFF' : 'var(--surface)',
                }}
              >
                {marginCompensation ? 'УВІМК' : 'ВИМК'}
              </span>
            </button>
          </section>

          {/* Appearance */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--ink-secondary)' }}>
              Тема оформлення
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                className="flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-semibold"
                style={{
                  backgroundColor: theme === 'light' ? 'var(--accent-soft)' : 'var(--elevated)',
                  borderColor: theme === 'light' ? 'var(--accent)' : 'var(--border)',
                  color: theme === 'light' ? 'var(--accent)' : 'var(--ink)',
                }}
              >
                <Sun className="h-4 w-4" />
                Світла — Папір
              </button>
              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                className="flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-semibold"
                style={{
                  backgroundColor: theme === 'dark' ? 'var(--accent-soft)' : 'var(--elevated)',
                  borderColor: theme === 'dark' ? 'var(--accent)' : 'var(--border)',
                  color: theme === 'dark' ? 'var(--accent)' : 'var(--ink)',
                }}
              >
                <Moon className="h-4 w-4" />
                Темна — Графіт
              </button>
            </div>
          </section>

          {/* Default Print Settings */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--ink-secondary)' }}>
              Друк за замовчуванням
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateDefaults({ defaultMode: 'fast' })}
                className="rounded-xl border px-3 py-2 text-left text-xs"
                style={{
                  backgroundColor: defaultMode === 'fast' ? 'var(--accent-soft)' : 'var(--elevated)',
                  borderColor: defaultMode === 'fast' ? 'var(--accent)' : 'var(--border)',
                  color: defaultMode === 'fast' ? 'var(--accent)' : 'var(--ink)',
                }}
              >
                <p className="font-bold">High Speed (1bpp)</p>
                <p className="text-[11px] opacity-80">Дефолт · як у FunPrint</p>
              </button>
              <button
                type="button"
                onClick={() => onUpdateDefaults({ defaultMode: 'hd' })}
                className="rounded-xl border px-3 py-2 text-left text-xs"
                style={{
                  backgroundColor: defaultMode === 'hd' ? 'var(--accent-soft)' : 'var(--elevated)',
                  borderColor: defaultMode === 'hd' ? 'var(--accent)' : 'var(--border)',
                  color: defaultMode === 'hd' ? 'var(--accent)' : 'var(--ink)',
                }}
              >
                <p className="font-bold">HD (4bpp)</p>
                <p className="text-[11px] opacity-80">Фото, плавні градації</p>
              </button>
            </div>

            <div className="space-y-2 rounded-xl border p-3" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--ink-secondary)' }}>Концентрація High Speed</span>
                <span className="font-mono-num font-bold">{defaultFastIntensity}%</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {CONCENTRATION_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => onUpdateDefaults({ defaultFastIntensity: p.value })}
                    className="rounded-lg border py-1.5 text-center"
                    style={{
                      backgroundColor: defaultFastIntensity === p.value ? 'var(--ink)' : 'var(--surface)',
                      borderColor: defaultFastIntensity === p.value ? 'var(--ink)' : 'var(--border)',
                      color: defaultFastIntensity === p.value ? 'var(--surface)' : 'var(--ink)',
                    }}
                  >
                    <span className="block text-[9px] font-semibold leading-tight">{p.label}</span>
                    <span className="font-mono-num block text-[10px] opacity-85">{p.pct}</span>
                  </button>
                ))}
              </div>

              <div className="mt-2 flex items-center justify-between pt-1 text-xs">
                <span style={{ color: 'var(--ink-secondary)' }}>Концентрація HD</span>
                <span className="font-mono-num font-bold">{defaultHdIntensity}%</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {CONCENTRATION_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => onUpdateDefaults({ defaultHdIntensity: p.value })}
                    className="rounded-lg border py-1.5 text-center"
                    style={{
                      backgroundColor: defaultHdIntensity === p.value ? 'var(--ink)' : 'var(--surface)',
                      borderColor: defaultHdIntensity === p.value ? 'var(--ink)' : 'var(--border)',
                      color: defaultHdIntensity === p.value ? 'var(--surface)' : 'var(--ink)',
                    }}
                  >
                    <span className="block text-[9px] font-semibold leading-tight">{p.label}</span>
                    <span className="font-mono-num block text-[10px] opacity-85">{p.pct}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Tutorials, Demo mode & PWA */}
          <section className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTutorials();
              }}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-xs font-semibold"
              style={{
                backgroundColor: 'var(--elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink)',
              }}
            >
              <BookOpen className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              Посібник: заміна паперу та відрив
            </button>

            {import.meta.env.DEV && (
              <button
                type="button"
                onClick={() => {
                  setDemoMode(!demoMode);
                  onNotify(!demoMode ? 'Демо-принтер увімкнено' : 'Демо-принтер вимкнено');
                }}
                className="flex h-11 w-full items-center justify-between rounded-xl border px-3.5 text-xs font-semibold"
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
                  className="rounded px-2 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: demoMode ? 'var(--warning)' : 'var(--border-strong)',
                    color: demoMode ? '#FFFFFF' : 'var(--surface)',
                  }}
                >
                  {demoMode ? 'УВІМК' : 'ВИМК'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleInstallClick}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-xs font-semibold"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink)',
              }}
            >
              <Download className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              Встановити як додаток (PWA)
            </button>

            {showPwaHint && (
              <div
                className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  У Chrome на Android відкрийте меню <strong>⋮</strong> →{' '}
                  <strong>«Встановити додаток»</strong> або «Додати на головний екран». На iOS —
                  «Поділитися» → «На Початковий екран».
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
