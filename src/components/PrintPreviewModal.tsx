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
  Printer,
  ShieldAlert,
  SlidersHorizontal,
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
  DEFAULT_FAST_OPTIONS,
  DEFAULT_HD_OPTIONS,
  DOTS_PER_MM,
  LOW_BATTERY_WARN_PCT,
  MAX_HEAD_TEMP_C,
  PRINTER_WIDTH,
  type DitherMethod,
  type PreviewRequest,
  type PrintMode,
  type PrintOptions,
} from '../types';

export interface PrintPreviewModalProps {
  request: PreviewRequest | null;
  onClose: () => void;
  defaultMode: PrintMode;
  defaultFastIntensity: number;
  defaultHdIntensity: number;
  onOpenConnect: () => void;
}

const FAST_PRESETS = [
  { value: 70, label: '70%', hint: 'економ' },
  { value: 88, label: '88%', hint: 'стандарт' },
  { value: 98, label: '98%', hint: 'темний' },
  { value: 100, label: '100%', hint: 'макс.' },
];

const HD_PRESETS = [
  { value: 88, label: '88%', hint: 'середній' },
  { value: 98, label: '98%', hint: 'насичений' },
  { value: 100, label: '100%', hint: 'макс. ✓' },
];

const DITHER_METHODS: { id: DitherMethod; label: string }[] = [
  { id: 'floyd', label: 'Floyd-Steinberg' },
  { id: 'atkinson', label: 'Atkinson' },
  { id: 'bayer', label: 'Bayer' },
  { id: 'threshold', label: 'Поріг' },
];

function getBatteryColor(pct: number) {
  if (pct < 15) return { color: 'var(--danger)', bg: 'var(--danger-soft)', Icon: BatteryLow };
  if (pct <= 30) return { color: 'var(--warning)', bg: 'var(--warning-soft)', Icon: BatteryMedium };
  return { color: 'var(--success)', bg: 'var(--success-soft)', Icon: BatteryFull };
}

function buildInitialOptions(
  request: PreviewRequest,
  defaultMode: PrintMode,
  defaultFastIntensity: number,
  defaultHdIntensity: number
): PrintOptions {
  const mode: PrintMode = request.suggestedMode ?? defaultMode;
  if (mode === 'hd') {
    return {
      ...DEFAULT_HD_OPTIONS,
      mode: 'hd',
      intensity: defaultHdIntensity,
      gamma: 1.15,
    };
  }
  return {
    ...DEFAULT_FAST_OPTIONS,
    mode: 'fast',
    intensity: defaultFastIntensity,
    gamma: 1.0,
  };
}

export function PrintPreviewModal({
  request,
  onClose,
  defaultMode,
  defaultFastIntensity,
  defaultHdIntensity,
  onOpenConnect,
}: PrintPreviewModalProps) {
  const {
    connectionState,
    status,
    progress,
    lastError,
    demoMode,
    setDemoMode,
    connect,
    printDataUrl,
    cancelPrint,
    clearError,
  } = usePrinter();

  const [options, setOptions] = useState<PrintOptions>(() =>
    request
      ? buildInitialOptions(request, defaultMode, defaultFastIntensity, defaultHdIntensity)
      : DEFAULT_FAST_OPTIONS
  );
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [showFineTune, setShowFineTune] = useState(false);
  const [showBoost, setShowBoost] = useState(false);
  const [boostConfirmed, setBoostConfirmed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Reset options when opening a new preview request
  useEffect(() => {
    if (!request) {
      setSourceImg(null);
      return;
    }
    setOptions(buildInitialOptions(request, defaultMode, defaultFastIntensity, defaultHdIntensity));
    setShowFineTune(false);
    setShowBoost(false);
    setBoostConfirmed(false);
    setZoomed(false);
    setLocalError(null);
    clearError();

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setSourceImg(img);
    img.onerror = () => setLocalError('Не вдалося завантажити зображення для прев’ю.');
    img.src = request.dataUrl;
  }, [request, defaultMode, defaultFastIntensity, defaultHdIntensity, clearError]);

  // Compute actual thermal raster output & preview stats
  const rasterInfo = useMemo(() => {
    if (!sourceImg) return null;
    try {
      const { gray, width, height } = preprocessCanvasToGray(sourceImg, options);
      const encoded =
        options.mode === 'hd'
          ? encode4bpp(gray, width, height, true, options.feedTailMm)
          : encode1bpp(gray, width, height, options.dither, options.feedTailMm);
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
  const isPrinting = connectionState === 'printing';
  const batteryPct = status?.batteryPct ?? null;
  const batteryTone = batteryPct !== null ? getBatteryColor(batteryPct) : null;
  const BatteryIcon = batteryTone?.Icon ?? Battery;

  const showLowBatteryBanner =
    (isConnected || isPrinting) &&
    ((batteryPct !== null && batteryPct <= LOW_BATTERY_WARN_PCT) || Boolean(status?.lowBattery));
  const showOverheatBanner =
    (isConnected || isPrinting) && status !== null && status.headTempC > MAX_HEAD_TEMP_C;
  const showNoPaperBanner =
    (isConnected || isPrinting) && status !== null && !status.paperLoaded;

  const switchMode = (nextMode: PrintMode) => {
    setOptions((prev) => {
      if (prev.mode === nextMode) return prev;
      return {
        ...prev,
        mode: nextMode,
        intensity: nextMode === 'hd' ? defaultHdIntensity : defaultFastIntensity,
        gamma: nextMode === 'hd' ? 1.15 : 1.0,
      };
    });
    if (nextMode !== 'hd') {
      setShowBoost(false);
    }
  };

  const handlePrint = async () => {
    if (!request) return;
    setLocalError(null);
    clearError();
    try {
      await printDataUrl(request.dataUrl, options);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Помилка друку');
    }
  };

  const handleQuickDemoConnect = async () => {
    setLocalError(null);
    clearError();
    setDemoMode(true);
    await connect({ forceScan: false });
  };

  const activeError = localError || lastError;
  const isDone = progress?.phase === 'done';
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

        {/* Main body: split on desktop, stacked on mobile */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[1fr_340px]">
          {/* Paper preview viewport */}
          <div className="dino-scroll workspace-grid flex min-h-[220px] flex-col items-center overflow-y-auto px-4 py-6 sm:py-8">
            {/* Badges row */}
            <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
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
                {options.mode === 'hd' ? 'HD 4bpp · 16 відтінків' : 'Швидкий 1bpp'}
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
                  ~{rasterInfo.estSeconds} с · {rasterInfo.lines} ліній
                </span>
              )}
            </div>

            {/* Serrated thermal paper strip */}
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
                  style={{ imageRendering: options.mode === 'fast' ? 'pixelated' : 'auto' }}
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
                      ? 'Демо MXW01'
                      : 'MXW01 онлайн'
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
                    title="Заряд акумулятора (0xAB)"
                  >
                    <BatteryIcon className="h-3.5 w-3.5" />
                    {batteryPct !== null ? `${batteryPct}%` : '—'}
                  </span>
                  <span
                    className="font-mono-num flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: status.headTempC > MAX_HEAD_TEMP_C ? 'var(--danger-soft)' : 'var(--surface)',
                      color: status.headTempC > MAX_HEAD_TEMP_C ? 'var(--danger)' : 'var(--ink)',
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

            {status?.firmwareVersion && (isConnected || isPrinting) && (
              <p className="font-mono-num -mt-2 px-1 text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                Прошивка MXW01: {status.firmwareVersion}
              </p>
            )}

            {/* Safety Warning Banners */}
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
                <span>Немає паперу в принтері MXW01. Вставте рулон та закрийте кришку.</span>
              </div>
            )}

            {/* Mode switcher */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => switchMode('fast')}
                  disabled={isPrinting}
                  className="rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-60"
                  style={{
                    backgroundColor: options.mode === 'fast' ? 'var(--accent-soft)' : 'var(--elevated)',
                    borderColor: options.mode === 'fast' ? 'var(--accent)' : 'var(--border)',
                    color: options.mode === 'fast' ? 'var(--accent)' : 'var(--ink)',
                  }}
                >
                  <p className="text-xs font-bold">Швидкий (1bpp)</p>
                  <p className="text-[10px] opacity-80">Текст, стікери, чеки</p>
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('hd')}
                  disabled={isPrinting}
                  className="rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-60"
                  style={{
                    backgroundColor: options.mode === 'hd' ? 'var(--accent-soft)' : 'var(--elevated)',
                    borderColor: options.mode === 'hd' ? 'var(--accent)' : 'var(--border)',
                    color: options.mode === 'hd' ? 'var(--accent)' : 'var(--ink)',
                  }}
                >
                  <p className="text-xs font-bold">HD (4bpp)</p>
                  <p className="text-[10px] opacity-80">Фото, 16 відтінків</p>
                </button>
              </div>
            </div>

            {/* Intensity presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Щільність нагріву</span>
                <span className="font-mono-num font-bold" style={{ color: 'var(--accent)' }}>
                  {options.intensity}%
                </span>
              </div>

              {options.mode === 'fast' ? (
                <>
                  <div className="grid grid-cols-4 gap-1.5">
                    {FAST_PRESETS.map((p) => {
                      const active = options.intensity === p.value;
                      return (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => setOptions((o) => ({ ...o, intensity: p.value }))}
                          disabled={isPrinting}
                          className="rounded-lg border px-1 py-1.5 text-center transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--ink)' : 'var(--elevated)',
                            borderColor: active ? 'var(--ink)' : 'var(--border)',
                            color: active ? 'var(--surface)' : 'var(--ink)',
                          }}
                        >
                          <span className="font-mono-num block text-xs font-bold">{p.label}</span>
                          <span className="block text-[9px] opacity-75">{p.hint}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Dither method pills */}
                  <div className="pt-1">
                    <p className="mb-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                      Дизеринг (растр)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {DITHER_METHODS.map((d) => {
                        const active = options.dither === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setOptions((o) => ({ ...o, dither: d.id }))}
                            disabled={isPrinting}
                            className="rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors"
                            style={{
                              backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface)',
                              borderColor: active ? 'var(--accent)' : 'var(--border)',
                              color: active ? 'var(--accent)' : 'var(--ink)',
                            }}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    {HD_PRESETS.map((p) => {
                      const active = options.intensity === p.value;
                      return (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => setOptions((o) => ({ ...o, intensity: p.value }))}
                          disabled={isPrinting}
                          className="rounded-lg border px-1.5 py-2 text-center transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--ink)' : 'var(--elevated)',
                            borderColor: active ? 'var(--ink)' : 'var(--border)',
                            color: active ? 'var(--surface)' : 'var(--ink)',
                          }}
                        >
                          <span className="font-mono-num block text-xs font-bold">{p.label}</span>
                          <span className="block text-[10px] opacity-75">{p.hint}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Fine slider 60–100% */}
                  <div className="pt-1">
                    <input
                      type="range"
                      min={60}
                      max={100}
                      step={1}
                      value={Math.min(100, options.intensity)}
                      onChange={(e) =>
                        setOptions((o) => ({ ...o, intensity: Number(e.target.value) }))
                      }
                      disabled={isPrinting}
                      className="dino-slider w-full"
                      aria-label="Тонке налаштування щільності HD"
                    />
                    <div className="font-mono-num mt-1 flex justify-between text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                      <span>60%</span>
                      <span>80%</span>
                      <span>100%</span>
                    </div>
                  </div>

                  {/* Guarded expandable Boost 101–105% */}
                  <div
                    className="rounded-xl border px-3 py-2"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: options.intensity > 100 ? 'var(--warning)' : 'var(--border)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setShowBoost((v) => !v)}
                      className="flex w-full items-center justify-between text-[11px] font-semibold"
                      style={{ color: 'var(--warning)' }}
                    >
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Boost (101–105%) — для блідого паперу
                      </span>
                      {showBoost ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>

                    {showBoost && (
                      <div className="mt-2 space-y-2 border-t pt-2" style={{ borderColor: 'var(--border)' }}>
                        <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                          <input
                            type="checkbox"
                            checked={boostConfirmed}
                            onChange={(e) => {
                              setBoostConfirmed(e.target.checked);
                              if (!e.target.checked && options.intensity > 100) {
                                setOptions((o) => ({ ...o, intensity: 100 }));
                              }
                            }}
                            className="mt-0.5 accent-[#D9481E]"
                          />
                          <span>
                            Розумію, що нагрів &gt;100% прискорює нагрівання термоголовки MXW01.
                          </span>
                        </label>
                        {boostConfirmed && (
                          <div className="flex items-center gap-2">
                            <input
                              type="range"
                              min={100}
                              max={105}
                              step={1}
                              value={Math.max(100, options.intensity)}
                              onChange={(e) =>
                                setOptions((o) => ({ ...o, intensity: Number(e.target.value) }))
                              }
                              disabled={isPrinting}
                              className="dino-slider flex-1"
                            />
                            <span className="font-mono-num w-10 text-right text-xs font-bold" style={{ color: 'var(--warning)' }}>
                              {options.intensity}%
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Expandable Fine-Tuning Controls */}
            <div
              className="rounded-xl border"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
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
                  {/* Brightness */}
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

                  {/* Contrast */}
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

                  {/* Gamma */}
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span style={{ color: 'var(--ink-secondary)' }}>Гамма {options.mode === 'hd' ? '(авто 1.15)' : ''}</span>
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

                  {/* Sharpen */}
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

                  {/* Feed tail */}
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span style={{ color: 'var(--ink-secondary)' }}>Протяжка паперу в кінці</span>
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

                  {/* Invert toggle */}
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

            {/* Print Progress / CRC verification / Errors */}
            {progress && (
              <div
                className="rounded-xl border p-3 text-xs"
                style={{
                  backgroundColor:
                    progress.phase === 'error'
                      ? 'var(--danger-soft)'
                      : isDone
                        ? 'var(--success-soft)'
                        : 'var(--elevated)',
                  borderColor:
                    progress.phase === 'error'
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
                    {progress.message}
                  </span>
                  <span className="font-mono-num">{Math.round(progress.percent)}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--border)' }}>
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${Math.max(0, Math.min(100, progress.percent))}%`,
                      backgroundColor:
                        progress.phase === 'error'
                          ? 'var(--danger)'
                          : isDone
                            ? 'var(--success)'
                            : 'var(--accent)',
                    }}
                  />
                </div>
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
                Підключити MXW01
              </button>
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
                Демо-режим
              </button>
            </>
          ) : isPrinting ? (
            <button
              type="button"
              onClick={() => cancelPrint()}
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
              Друкувати {options.mode === 'hd' ? 'HD (4bpp)' : 'Швидко (1bpp)'} · {options.intensity}%
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
