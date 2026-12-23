import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Battery,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bluetooth,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Loader2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Thermometer,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { usePrinter } from '../printer/usePrinter';
import {
  encode1bpp,
  encode4bpp,
  estimatePrintSeconds,
  preprocessCanvasToGray,
  renderRasterPreview,
} from '../printer/raster';
import {
  CONCENTRATION_PRESETS,
  DEFAULT_FAST_OPTIONS,
  DEFAULT_HD_OPTIONS,
  DOTS_PER_MM,
  LOW_BATTERY_WARN_PCT,
  MAX_HEAD_TEMP_C,
  PRINTER_WIDTH,
  type PaperType,
  type PreviewRequest,
  type PrintMode,
  type PrintOptions,
  type PrintOrientation,
} from '../types';

export interface PrintPreviewModalProps {
  request: PreviewRequest | null;
  onClose: () => void;
  defaultMode: PrintMode;
  defaultFastIntensity: number;
  defaultHdIntensity: number;
  paperType: PaperType;
  onOpenConnect: () => void;
}

const ORIENTATIONS: { id: PrintOrientation; label: string; Icon: typeof Smartphone }[] = [
  { id: 'portrait', label: 'Звичайно', Icon: Smartphone },
  { id: 'landscape', label: 'Горизонт. 90°', Icon: RotateCw },
  { id: 'portrait_180', label: '180°', Icon: RotateCcw },
];

const HD_MAX_COPIES = 5;
const FAST_MAX_COPIES = 20;

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getBatteryColor(pct: number) {
  if (pct < 15) return { color: 'var(--danger)', bg: 'var(--danger-soft)', Icon: BatteryLow };
  if (pct <= 30) return { color: 'var(--warning)', bg: 'var(--warning-soft)', Icon: BatteryMedium };
  return { color: 'var(--success)', bg: 'var(--success-soft)', Icon: BatteryFull };
}

function buildInitialOptions(
  request: PreviewRequest,
  defaultMode: PrintMode,
  defaultFastIntensity: number,
  defaultHdIntensity: number,
  paperType: PaperType
): PrintOptions {
  const mode: PrintMode = request.suggestedMode ?? defaultMode;
  if (mode === 'hd') {
    return {
      ...DEFAULT_HD_OPTIONS,
      mode: 'hd',
      intensity: defaultHdIntensity,
      paperType,
    };
  }
  return {
    ...DEFAULT_FAST_OPTIONS,
    mode: 'fast',
    intensity: defaultFastIntensity,
    paperType,
  };
}

export function PrintPreviewModal({
  request,
  onClose,
  defaultMode,
  defaultFastIntensity,
  defaultHdIntensity,
  paperType,
  onOpenConnect,
}: PrintPreviewModalProps) {
  const {
    connectionState,
    status,
    progress,
    lastError,
    bleLog,
    demoMode,
    setDemoMode,
    connect,
    printDataUrl,
    cancelPrint,
    clearError,
  } = usePrinter();

  const [options, setOptions] = useState<PrintOptions>(() =>
    request
      ? buildInitialOptions(request, defaultMode, defaultFastIntensity, defaultHdIntensity, paperType)
      : { ...DEFAULT_FAST_OPTIONS, paperType }
  );
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [showFineTune, setShowFineTune] = useState(false);
  const [copies, setCopies] = useState(1);
  const [copiesWarning, setCopiesWarning] = useState<string | null>(null);
  const [isMultiRunning, setIsMultiRunning] = useState(false);
  const [currentCopy, setCurrentCopy] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cancelMultiRef = useRef(false);

  // Reset options when opening a new preview request
  useEffect(() => {
    if (!request) {
      setSourceImg(null);
      return;
    }
    setOptions(
      buildInitialOptions(request, defaultMode, defaultFastIntensity, defaultHdIntensity, paperType)
    );
    setShowFineTune(false);
    setZoomed(false);
    setCopies(1);
    setCopiesWarning(null);
    setIsMultiRunning(false);
    setCurrentCopy(0);
    setCooldownLeft(0);
    setLocalError(null);
    cancelMultiRef.current = false;
    clearError();

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setSourceImg(img);
    img.onerror = () => setLocalError('Не вдалося завантажити зображення для прев’ю.');
    img.src = request.dataUrl;
  }, [request, defaultMode, defaultFastIntensity, defaultHdIntensity, paperType, clearError]);

  // Compute actual thermal raster output & preview stats
  const rasterInfo = useMemo(() => {
    if (!sourceImg) return null;
    try {
      const effectiveTailMm = options.paperType === 'labels' ? 0 : options.feedTailMm;
      const { gray, width, height } = preprocessCanvasToGray(sourceImg, options);
      const encoded =
        options.mode === 'hd'
          ? encode4bpp(
              gray,
              width,
              height,
              options.qualityPreset === 'hd_dither',
              effectiveTailMm,
              options.qualityPreset === 'normal_v2' || options.qualityPreset === 'hd_dither'
            )
          : encode1bpp(gray, width, height, options.dither, effectiveTailMm);
      const imageData = renderRasterPreview(
        encoded.data,
        width,
        encoded.lines,
        options.mode
      );
      const estSeconds = estimatePrintSeconds(encoded.lines, options.mode);
      const lengthMm = Math.round((encoded.lines / DOTS_PER_MM) * 10) / 10;
      return {
        imageData,
        width,
        lines: encoded.lines,
        lengthMm,
        estSeconds,
      };
    } catch {
      return null;
    }
  }, [sourceImg, options]);

  // Draw raster preview ImageData onto the canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !rasterInfo) return;
    canvas.width = rasterInfo.width;
    canvas.height = rasterInfo.lines;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(rasterInfo.imageData, 0, 0);
  }, [rasterInfo]);

  if (!request) return null;

  const isConnected = connectionState === 'connected';
  const isPrinting = connectionState === 'printing' || isMultiRunning;
  const batteryPct = status?.batteryPct ?? null;
  const batteryTone = batteryPct !== null ? getBatteryColor(batteryPct) : null;
  const BatteryIcon = batteryTone?.Icon ?? Battery;
  const maxCopies = options.mode === 'hd' ? HD_MAX_COPIES : FAST_MAX_COPIES;

  const showLowBatteryBanner =
    (isConnected || isPrinting) &&
    ((batteryPct !== null && batteryPct <= LOW_BATTERY_WARN_PCT) || Boolean(status?.lowBattery));
  const showOverheatBanner =
    (isConnected || isPrinting) && status !== null && status.headTempC >= MAX_HEAD_TEMP_C;
  const showNoPaperBanner =
    (isConnected || isPrinting) && status !== null && !status.paperLoaded;

  const selectModeCard = (card: 'normal' | 'fast' | 'normal_v2' | 'hd_dither' | 'hd') => {
    setCopiesWarning(null);
    const nextMode: PrintMode =
      card === 'hd' || card === 'normal_v2' || card === 'hd_dither' ? 'hd' : 'fast';
    if (nextMode === 'hd' && copies > HD_MAX_COPIES) {
      setCopies(HD_MAX_COPIES);
      setCopiesWarning(`У режимі HD обмежено до ${HD_MAX_COPIES} копій підряд, щоб не перегріти головку.`);
    }
    setOptions((prev) => {
      if (card === 'hd' || card === 'normal_v2' || card === 'hd_dither') {
        return {
          ...prev,
          mode: 'hd',
          qualityPreset: card === 'hd' ? 'standard' : card,
          dither: 'sierra',
          intensity: defaultHdIntensity,
          gamma: DEFAULT_HD_OPTIONS.gamma,
          contrast: DEFAULT_HD_OPTIONS.contrast,
          sharpen: DEFAULT_HD_OPTIONS.sharpen,
        };
      }
      if (card === 'normal') {
        return {
          ...prev,
          mode: 'fast',
          qualityPreset: 'normal',
          dither: 'floyd',
          intensity: defaultFastIntensity,
          gamma: DEFAULT_FAST_OPTIONS.gamma,
          contrast: DEFAULT_FAST_OPTIONS.contrast,
          sharpen: DEFAULT_FAST_OPTIONS.sharpen,
        };
      }
      return {
        ...prev,
        mode: 'fast',
        qualityPreset: 'standard',
        dither: 'sierra',
        intensity: defaultFastIntensity,
        gamma: DEFAULT_FAST_OPTIONS.gamma,
        contrast: DEFAULT_FAST_OPTIONS.contrast,
        sharpen: DEFAULT_FAST_OPTIONS.sharpen,
      };
    });
  };

  const activeModeCard: 'normal' | 'fast' | 'normal_v2' | 'hd_dither' | 'hd' =
    options.qualityPreset === 'normal'
      ? 'normal'
      : options.qualityPreset === 'normal_v2'
        ? 'normal_v2'
        : options.qualityPreset === 'hd_dither'
          ? 'hd_dither'
          : options.mode === 'hd'
            ? 'hd'
            : 'fast';

  const adjustCopies = (delta: number) => {
    const next = copies + delta;
    if (next < 1) return;
    if (next > maxCopies) {
      setCopiesWarning(
        options.mode === 'hd'
          ? `У режимі HD максимум ${HD_MAX_COPIES} копій підряд — термоголовка може перегрітися.`
          : `Максимум ${FAST_MAX_COPIES} копій за один запуск.`
      );
      return;
    }
    setCopiesWarning(null);
    setCopies(next);
  };

  const handleCancel = async () => {
    cancelMultiRef.current = true;
    setCooldownLeft(0);
    await cancelPrint();
  };

  const handlePrint = async () => {
    if (!request) return;
    setLocalError(null);
    setCopiesWarning(null);
    clearError();
    cancelMultiRef.current = false;

    const total = Math.max(1, copies);
    const effectiveOptions: PrintOptions = {
      ...options,
      feedTailMm:
        options.paperType === 'labels'
          ? 0
          : total > 1
            ? Math.max(4, options.feedTailMm)
            : options.feedTailMm,
    };

    if (total === 1) {
      try {
        await printDataUrl(request.dataUrl, effectiveOptions);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Помилка друку');
      }
      return;
    }

    setIsMultiRunning(true);
    try {
      for (let i = 1; i <= total; i++) {
        if (cancelMultiRef.current) break;

        if (status && status.headTempC > MAX_HEAD_TEMP_C) {
          setLocalError(
            `Зупинено на копії ${i}: термоголовка нагрілась до ${status.headTempC}°C (макс. ${MAX_HEAD_TEMP_C}°C).`
          );
          break;
        }

        setCurrentCopy(i);
        await printDataUrl(request.dataUrl, effectiveOptions);

        if (cancelMultiRef.current) break;

        if (i < total && options.mode === 'hd') {
          for (let sec = 2; sec > 0; sec--) {
            if (cancelMultiRef.current) break;
            setCooldownLeft(sec);
            await waitMs(1000);
          }
          setCooldownLeft(0);
        }
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Помилка друку');
    } finally {
      setIsMultiRunning(false);
      setCooldownLeft(0);
      setCurrentCopy(0);
    }
  };

  const handleQuickDemoConnect = async () => {
    setLocalError(null);
    clearError();
    setDemoMode(true);
    await connect({ forceScan: false });
  };

  const activeError = localError || lastError;
  const isDone = !isMultiRunning && progress?.phase === 'done';
  const isCancelled = progress?.phase === 'cancelled';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      style={{ backgroundColor: 'var(--overlay)' }}
      onClick={() => {
        if (!isPrinting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Прев’ю та друк"
    >
      <div
        className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border shadow-2xl sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3 sm:px-5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-bold">Прев’ю та друк</h2>
            <p className="truncate text-xs" style={{ color: 'var(--ink-secondary)' }}>
              {request.title}
              {rasterInfo ? ` · 48 × ${rasterInfo.lengthMm} мм · ~${rasterInfo.estSeconds} с` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--elevated)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
              title={zoomed ? 'Масштаб 100%' : 'Збільшити'}
            >
              {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{zoomed ? '100%' : 'Збільшити'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={isPrinting}
              className="flex h-8 w-8 items-center justify-center rounded-lg border disabled:opacity-40"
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
        </div>

        {/* Main body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[1fr_350px]">
          {/* Paper preview viewport */}
          <div className="dino-scroll workspace-grid flex min-h-[210px] flex-col items-center overflow-y-auto px-4 py-6 sm:py-8">
            <div className="mb-4 flex flex-wrap items-center justify-center gap-1.5">
              <span
                className="font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink)',
                }}
              >
                {rasterInfo ? `48 × ${rasterInfo.lengthMm} мм` : '48 мм'}
              </span>
              <span
                className="font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink)',
                }}
              >
                {activeModeCard === 'normal'
                  ? 'Normal 1bpp'
                  : activeModeCard === 'normal_v2'
                    ? 'Normal v2'
                    : activeModeCard === 'hd_dither'
                      ? 'HD+ 4bpp'
                      : options.mode === 'hd'
                        ? 'HD 4bpp'
                        : 'High Speed'}
              </span>
              <span
                className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink-secondary)',
                }}
              >
                {options.paperType === 'labels' ? 'Етикетки' : 'Неперервний'}
              </span>
              {rasterInfo && (
                <span
                  className="font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  ~{Math.round(rasterInfo.estSeconds * copies * 10) / 10} с
                </span>
              )}
            </div>

            <div
              className="thermal-paper thermal-paper-serrated transition-transform duration-150"
              style={{
                width: zoomed ? '384px' : 'min(100%, 300px)',
                maxWidth: zoomed ? 'none' : '300px',
              }}
            >
              {sourceImg ? (
                <canvas
                  ref={previewCanvasRef}
                  width={PRINTER_WIDTH}
                  className="block h-auto w-full"
                  style={{ imageRendering: 'auto' }}
                />
              ) : (
                <div className="flex h-48 items-center justify-center text-xs text-neutral-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Підготовка растру…
                </div>
              )}
            </div>
          </div>

          {/* Right controls panel */}
          <div
            className="dino-scroll flex flex-col gap-3.5 overflow-y-auto border-t p-4 md:border-l md:border-t-0"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            {/* Live telemetry strip */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{
                backgroundColor: 'var(--elevated)',
                borderColor: 'var(--border)',
              }}
            >
              <div className="flex items-center gap-1.5 font-medium">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor:
                      isConnected || isPrinting
                        ? 'var(--success)'
                        : demoMode
                          ? 'var(--warning)'
                          : 'var(--ink-secondary)',
                  }}
                />
                <span>
                  {isConnected || isPrinting
                    ? demoMode
                      ? 'Демо'
                      : 'Принтер онлайн'
                    : 'Не підключено'}
                </span>
              </div>

              {(isConnected || isPrinting) && status && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="font-mono-num flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: batteryTone?.bg ?? 'var(--surface)',
                      color: batteryTone?.color ?? 'var(--ink)',
                    }}
                    title="Заряд акумулятора"
                  >
                    <BatteryIcon className="h-3.5 w-3.5" />
                    {batteryPct !== null ? `${batteryPct}%` : '—'}
                  </span>
                  <span
                    className="font-mono-num flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: status.headTempC >= MAX_HEAD_TEMP_C ? 'var(--danger-soft)' : 'var(--surface)',
                      color: status.headTempC >= MAX_HEAD_TEMP_C ? 'var(--danger)' : 'var(--ink)',
                    }}
                  >
                    <Thermometer className="h-3 w-3" />
                    {status.headTempC}°C
                  </span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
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

            {showLowBatteryBanner && (
              <div
                className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-snug"
                style={{
                  backgroundColor: 'var(--warning-soft)',
                  borderColor: 'var(--warning)',
                  color: 'var(--warning)',
                }}
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Низький заряд акумулятора принтера — друк може бути блідішим, радимо підзарядити.
                </span>
              </div>
            )}

            {showOverheatBanner && (
              <div
                className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-snug"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  borderColor: 'var(--danger)',
                  color: 'var(--danger)',
                }}
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Термоголовка перегріта ({status?.headTempC}°C &gt; {MAX_HEAD_TEMP_C}°C). Зачекайте,
                  поки принтер охолоне.
                </span>
              </div>
            )}

            {showNoPaperBanner && (
              <div
                className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-snug"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  borderColor: 'var(--danger)',
                  color: 'var(--danger)',
                }}
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Немає паперу в принтері. Вставте рулон та закрийте кришку.</span>
              </div>
            )}

            {/* Mode switcher (Normal default / High Speed / Normal v2 / HD+ / HD) */}
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'normal', title: 'Normal', sub: 'Дрібне зерно · 1bpp' },
                  { id: 'fast', title: 'High Speed', sub: 'Швидкий · відтінки' },
                  { id: 'normal_v2', title: 'Normal v2', sub: 'Насичений · 4bpp' },
                  { id: 'hd_dither', title: 'HD+', sub: '4bpp + мікро-зерно' },
                  { id: 'hd', title: 'HD (4bpp)', sub: '16 відтінків · до 5 фото' },
                ] as const
              ).map((m, idx) => {
                const active = activeModeCard === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => selectModeCard(m.id)}
                    disabled={isPrinting}
                    className={`rounded-xl border px-2.5 py-2 text-left transition-colors disabled:opacity-60 ${
                      idx === 4 ? 'col-span-2' : ''
                    }`}
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--elevated)',
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                      color: active ? 'var(--accent)' : 'var(--ink)',
                    }}
                  >
                    <p className="text-xs font-bold">{m.title}</p>
                    <p className="text-[10px] opacity-80">{m.sub}</p>
                  </button>
                );
              })}
            </div>

            {/* Concentration presets (4 levels) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Концентрація</span>
                <span className="font-mono-num font-bold" style={{ color: 'var(--accent)' }}>
                  {options.intensity}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {CONCENTRATION_PRESETS.map((p) => {
                  const active = options.intensity === p.value;
                  return (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setOptions((o) => ({ ...o, intensity: p.value }))}
                      disabled={isPrinting}
                      className="rounded-lg border px-1.5 py-1.5 text-center transition-colors disabled:opacity-60"
                      style={{
                        backgroundColor: active ? 'var(--ink)' : 'var(--elevated)',
                        borderColor: active ? 'var(--ink)' : 'var(--border)',
                        color: active ? 'var(--surface)' : 'var(--ink)',
                      }}
                    >
                      <span className="block truncate text-[10px] font-semibold">{p.label}</span>
                      <span className="font-mono-num block text-[11px] opacity-80">{p.pct}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Print Direction */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold">Напрямок друку</span>
              <div className="grid grid-cols-3 gap-1.5">
                {ORIENTATIONS.map(({ id, label, Icon }) => {
                  const active = options.orientation === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setOptions((o) => ({ ...o, orientation: id }))}
                      disabled={isPrinting}
                      className="flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-60"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--elevated)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        color: active ? 'var(--accent)' : 'var(--ink)',
                      }}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Copies Stepper */}
            <div
              className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              <div>
                <p className="text-xs font-semibold">Копії підряд</p>
                <p className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  {options.mode === 'hd' ? `Макс. ${HD_MAX_COPIES} у HD` : `До ${FAST_MAX_COPIES} шт.`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustCopies(-1)}
                  disabled={isPrinting || copies <= 1}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border disabled:opacity-40"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                  aria-label="Менше копій"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono-num min-w-[24px] text-center text-sm font-bold">
                  {copies}
                </span>
                <button
                  type="button"
                  onClick={() => adjustCopies(1)}
                  disabled={isPrinting}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border disabled:opacity-40"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                  aria-label="Більше копій"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {copiesWarning && (
              <p className="text-[11px] leading-snug" style={{ color: 'var(--warning)' }}>
                {copiesWarning}
              </p>
            )}

            {/* Expandable Fine-Tuning Controls */}
            <div
              className="rounded-xl border"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setShowFineTune((v) => !v)}
                className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-semibold"
              >
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: 'var(--ink-secondary)' }} />
                  Тонкі налаштування зображення
                </span>
                {showFineTune ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {showFineTune && (
                <div className="space-y-3 border-t px-3 pb-3 pt-2.5 text-xs" style={{ borderColor: 'var(--border)' }}>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span style={{ color: 'var(--ink-secondary)' }}>Яскравість</span>
                      <span className="font-mono-num font-semibold">{options.brightness}</span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={options.brightness}
                      onChange={(e) => setOptions((o) => ({ ...o, brightness: Number(e.target.value) }))}
                      className="dino-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span style={{ color: 'var(--ink-secondary)' }}>Контраст</span>
                      <span className="font-mono-num font-semibold">{options.contrast}</span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={options.contrast}
                      onChange={(e) => setOptions((o) => ({ ...o, contrast: Number(e.target.value) }))}
                      className="dino-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span style={{ color: 'var(--ink-secondary)' }}>Гамма</span>
                      <span className="font-mono-num font-semibold">{options.gamma.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={options.gamma}
                      onChange={(e) => setOptions((o) => ({ ...o, gamma: Number(e.target.value) }))}
                      className="dino-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span style={{ color: 'var(--ink-secondary)' }}>Різкість</span>
                      <span className="font-mono-num font-semibold">{options.sharpen}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={options.sharpen}
                      onChange={(e) => setOptions((o) => ({ ...o, sharpen: Number(e.target.value) }))}
                      className="dino-slider w-full"
                    />
                  </div>
                  {options.paperType === 'continuous' && (
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span style={{ color: 'var(--ink-secondary)' }}>Протяжка в кінці</span>
                        <span className="font-mono-num font-semibold">{options.feedTailMm} мм</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={20}
                        step={1}
                        value={options.feedTailMm}
                        onChange={(e) => setOptions((o) => ({ ...o, feedTailMm: Number(e.target.value) }))}
                        className="dino-slider w-full"
                      />
                    </div>
                  )}
                  <label className="flex cursor-pointer items-center justify-between pt-0.5">
                    <span style={{ color: 'var(--ink-secondary)' }}>Інверсія (негатив)</span>
                    <input
                      type="checkbox"
                      checked={options.invert}
                      onChange={(e) => setOptions((o) => ({ ...o, invert: e.target.checked }))}
                      className="h-4 w-4 accent-[#D9481E]"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Print Progress / CRC verification */}
            {(progress || cooldownLeft > 0) && (
              <div
                className="rounded-xl border p-3 text-xs"
                style={{
                  backgroundColor:
                    progress?.phase === 'error'
                      ? 'var(--danger-soft)'
                      : isDone
                        ? 'var(--success-soft)'
                        : 'var(--elevated)',
                  borderColor:
                    progress?.phase === 'error'
                      ? 'var(--danger)'
                      : isDone
                        ? 'var(--success)'
                        : 'var(--border-strong)',
                }}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2 font-semibold">
                  <span className="flex items-center gap-1.5">
                    {isDone && <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--success)' }} />}
                    {isPrinting && <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} />}
                    {cooldownLeft > 0
                      ? `Охолодження головки (${cooldownLeft} с)…`
                      : isMultiRunning && currentCopy > 0
                        ? `Копія ${currentCopy} з ${copies}: ${progress?.message ?? 'Друк…'}`
                        : progress?.message}
                  </span>
                  <span className="font-mono-num">{Math.round(progress?.percent ?? 0)}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--border)' }}>
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${Math.max(0, Math.min(100, progress?.percent ?? 0))}%`,
                      backgroundColor:
                        progress?.phase === 'error'
                          ? 'var(--danger)'
                          : isDone
                            ? 'var(--success)'
                            : 'var(--accent)',
                    }}
                  />
                </div>
                {progress && (
                  <div className="font-mono-num mt-1.5 flex items-center justify-between text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    <span>
                      Рядків: {progress.sentRows} / {progress.totalRows}
                    </span>
                    {progress.crcOk === true && (
                      <span className="font-semibold" style={{ color: 'var(--success)' }}>
                        CRC ✓ Перевірено
                      </span>
                    )}
                    {progress.crcOk === false && (
                      <span className="font-semibold" style={{ color: 'var(--danger)' }}>
                        CRC ✕ Помилка
                      </span>
                    )}
                    {isCancelled && <span>Скасовано</span>}
                  </div>
                )}
              </div>
            )}

            {activeError && progress?.phase !== 'error' && (
              <div
                className="rounded-xl border px-3 py-2 text-xs leading-snug"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  borderColor: 'var(--danger)',
                  color: 'var(--danger)',
                }}
              >
                {activeError}
              </div>
            )}

            {bleLog.length > 0 && (
              <details
                className="rounded-xl border px-3 py-2 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <summary className="cursor-pointer select-none font-medium">
                  BLE-лог ({bleLog.length})
                </summary>
                <pre className="font-mono-num mt-1.5 max-h-32 overflow-auto whitespace-pre-wrap break-all text-[10px] leading-relaxed">
                  {bleLog.join('\n')}
                </pre>
              </details>
            )}
          </div>
        </div>

        {/* Sticky action bar */}
        <div
          className="flex shrink-0 flex-wrap items-center gap-2 border-t px-4 py-3 safe-bottom sm:px-5"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {!isConnected && !isPrinting ? (
            <>
              <button
                type="button"
                onClick={onOpenConnect}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: '#FFFFFF',
                }}
              >
                <Bluetooth className="h-4 w-4" />
                Підключити принтер
              </button>
              {import.meta.env.DEV && (
                <button
                  type="button"
                  onClick={handleQuickDemoConnect}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: 'var(--elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--ink)',
                  }}
                >
                  <FlaskConical className="h-4 w-4" style={{ color: 'var(--warning)' }} />
                  Демо
                </button>
              )}
            </>
          ) : isPrinting ? (
            <button
              type="button"
              onClick={handleCancel}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-sm font-semibold"
              style={{
                backgroundColor: 'var(--danger-soft)',
                borderColor: 'var(--danger)',
                color: 'var(--danger)',
              }}
            >
              <X className="h-4 w-4" />
              Скасувати друк
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePrint}
              disabled={!sourceImg || showNoPaperBanner || showOverheatBanner}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent)',
                color: '#FFFFFF',
              }}
            >
              <Printer className="h-4 w-4" />
              Друкувати {copies > 1 ? `(${copies} шт.) · ` : ''}
              {options.mode === 'hd' ? 'HD' : 'High Speed'} · {options.intensity}%
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
