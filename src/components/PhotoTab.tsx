import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  Images,
  ListPlus,
  Move,
  PenLine,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  SunMedium,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import type { PreviewRequest } from '../types/app';
import type { BatchItem } from '../types/batch';
import {
  DEFAULT_PHOTO_ADJUSTMENTS,
  type EditorIncomingPayload,
  type PhotoAdjustments,
} from '../types/editor';
import {
  DOTS_PER_MM,
  createProcessedPhotoDataUrl,
  loadImage,
} from '../editor/renderDocument';

export interface PhotoTabProps {
  onPreview: (req: PreviewRequest) => void;
  onOpenInStudio: (payload: EditorIncomingPayload) => void;
  onAddToBatch: (
    item: Omit<BatchItem, 'id' | 'addedAt'>
  ) => { allowed: boolean; reason?: string };
  onAddMultipleToBatch: (
    items: Omit<BatchItem, 'id' | 'addedAt'>[]
  ) => { allowed: boolean; reason?: string };
  onGoToBatch: () => void;
}

interface PresetDef {
  id: string;
  label: string;
  patch: Partial<PhotoAdjustments>;
}

const PHOTO_PRESETS: PresetDef[] = [
  {
    id: 'sharp',
    label: 'Чітке фото',
    patch: { brightness: 0, contrast: 10, gamma: 1.1, sharpen: 15, invert: false },
  },
  {
    id: 'doc',
    label: 'Документ',
    patch: { brightness: 10, contrast: 42, gamma: 0.92, sharpen: 40, invert: false },
  },
  {
    id: 'contrast',
    label: 'Контраст',
    patch: { brightness: 0, contrast: 32, gamma: 1.05, sharpen: 22, invert: false },
  },
];

const ASPECT_OPTIONS: { id: PhotoAdjustments['cropAspect']; label: string }[] = [
  { id: 'original', label: 'Ориг.' },
  { id: '1:1', label: '1:1' },
  { id: '3:4', label: '3:4' },
  { id: '4:3', label: '4:3' },
  { id: 'polaroid', label: 'Polaroid' },
];

const SNAP_ANGLES = [-180, -90, 0, 90, 180] as const;
const SNAP_THRESHOLD = 6; // degrees

function snapAngle(raw: number): { value: number; snapped: boolean } {
  for (const target of SNAP_ANGLES) {
    if (Math.abs(raw - target) <= SNAP_THRESHOLD) {
      return { value: target, snapped: true };
    }
  }
  return { value: raw, snapped: false };
}

const MAX_SOURCE_SIDE = 1600;

async function readFileAsResizedDataUrl(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не вдалося прочитати файл зображення'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const scale = Math.min(1, MAX_SOURCE_SIDE / Math.max(natW, natH, 1));
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D недоступний');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.92),
      width: targetW,
      height: targetH,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function makeCleanName(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').slice(0, 42) || 'Фото';
}

type ToolDrawer = 'none' | 'crop' | 'transform';

export function PhotoTab({
  onPreview,
  onOpenInStudio,
  onAddToBatch,
  onAddMultipleToBatch,
  onGoToBatch,
}: PhotoTabProps) {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const multiInputRef = useRef<HTMLInputElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string>('Фото');
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [adjustments, setAdjustments] = useState<PhotoAdjustments>({
    ...DEFAULT_PHOTO_ADJUSTMENTS,
  });
  const [activePreset, setActivePreset] = useState<string>('sharp');
  const [openTool, setOpenTool] = useState<ToolDrawer>('none');
  const [showTone, setShowTone] = useState(false);
  const [isSnapped, setIsSnapped] = useState(true);

  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewHeight, setPreviewHeight] = useState<number>(384);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);

  const showFeedback = useCallback(
    (type: 'ok' | 'warn' | 'error', text: string) => {
      setFeedback({ type, text });
    },
    []
  );

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const loadSingleFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) {
        showFeedback('error', 'Оберіть файл зображення (JPG, PNG, WebP).');
        return;
      }
      setIsProcessing(true);
      try {
        const res = await readFileAsResizedDataUrl(file);
        setSourceUrl(res.dataUrl);
        setSourceName(makeCleanName(file.name));
        setSourceDims({ w: res.width, h: res.height });
        setAdjustments({ ...DEFAULT_PHOTO_ADJUSTMENTS });
        setActivePreset('sharp');
        setOpenTool('none');
        setShowTone(false);
        setIsSnapped(true);
      } catch (err) {
        showFeedback(
          'error',
          err instanceof Error ? err.message : 'Помилка відкриття фото'
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [showFeedback]
  );

  const loadMultipleForBatch = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        showFeedback('error', 'Не знайдено файлів зображень.');
        return;
      }
      setIsProcessing(true);
      try {
        const items: Omit<BatchItem, 'id' | 'addedAt'>[] = [];
        for (const file of imageFiles) {
          const raw = await readFileAsResizedDataUrl(file);
          const img = await loadImage(raw.dataUrl);
          const processed = await createProcessedPhotoDataUrl(
            img,
            DEFAULT_PHOTO_ADJUSTMENTS,
            'none'
          );
          items.push({
            name: makeCleanName(file.name),
            kind: 'photo',
            dataUrl: processed.dataUrl,
            width: processed.width,
            height: processed.height,
            copies: 1,
          });
        }
        const res = onAddMultipleToBatch(items);
        if (!res.allowed) {
          showFeedback('warn', res.reason ?? 'Перевищено ліміт черги.');
          return;
        }
        onGoToBatch();
      } catch (err) {
        showFeedback(
          'error',
          err instanceof Error ? err.message : 'Не вдалося обробити фото'
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [onAddMultipleToBatch, onGoToBatch, showFeedback]
  );

  // Re-render 384px thermal preview whenever source or adjustments change
  useEffect(() => {
    if (!sourceUrl) {
      setPreviewDataUrl(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsProcessing(true);
      try {
        const img = await loadImage(sourceUrl);
        const frame = adjustments.cropAspect === 'polaroid' ? 'polaroid' : 'none';
        const res = await createProcessedPhotoDataUrl(img, adjustments, frame);
        if (!cancelled) {
          setPreviewDataUrl(res.dataUrl);
          setPreviewHeight(res.height);
        }
      } catch {
        if (!cancelled) {
          showFeedback('error', 'Не вдалося побудувати прев’ю фото.');
        }
      } finally {
        if (!cancelled) setIsProcessing(false);
      }
    }, 30);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sourceUrl, adjustments, showFeedback]);

  const updateAdj = <K extends keyof PhotoAdjustments>(
    key: K,
    value: PhotoAdjustments[K]
  ) => {
    if (key === 'brightness' || key === 'contrast' || key === 'gamma' || key === 'sharpen') {
      setActivePreset('custom');
    }
    setAdjustments((prev) => ({ ...prev, [key]: value }));
  };

  const applyPreset = (preset: PresetDef) => {
    setActivePreset(preset.id);
    setAdjustments((prev) => ({ ...prev, ...preset.patch }));
  };

  const handleAngleChange = (rawVal: number) => {
    const snapped = snapAngle(rawVal);
    setIsSnapped(snapped.snapped);
    setAdjustments((prev) => ({ ...prev, rotate: snapped.value }));
  };

  const handleResetTone = () => {
    setActivePreset('sharp');
    setAdjustments((prev) => ({
      ...prev,
      brightness: 0,
      contrast: 10,
      gamma: 1.1,
      sharpen: 15,
    }));
  };

  const handleResetTransform = () => {
    setIsSnapped(true);
    setAdjustments((prev) => ({
      ...prev,
      rotate: 0,
      flipX: false,
      flipY: false,
      invert: false,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    }));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (openTool !== 'transform') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: adjustments.offsetX ?? 0,
      oy: adjustments.offsetY ?? 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setAdjustments((prev) => ({
      ...prev,
      offsetX: Math.round(dragStartRef.current!.ox + dx * 1.25),
      offsetY: Math.round(dragStartRef.current!.oy + dy * 1.25),
    }));
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  const handleOpenDecor = () => {
    if (!sourceUrl || !sourceDims) return;
    const frame = adjustments.cropAspect === 'polaroid' ? 'polaroid' : 'none';
    onOpenInStudio({
      id: `photo-${Date.now()}`,
      source: 'photo',
      dataUrl: sourceUrl,
      width: sourceDims.w,
      height: sourceDims.h,
      adjustments: { ...adjustments },
      frame,
    });
  };

  const handlePreview = () => {
    if (!previewDataUrl) return;
    onPreview({
      title: sourceName,
      dataUrl: previewDataUrl,
      kind: 'photo',
      suggestedMode: 'fast',
    });
  };

  const handleAddToBatch = () => {
    if (!previewDataUrl) return;
    const res = onAddToBatch({
      name: sourceName,
      kind: 'photo',
      dataUrl: previewDataUrl,
      width: 384,
      height: previewHeight,
      copies: 1,
    });
    if (!res.allowed) {
      showFeedback('warn', res.reason ?? 'Не вдалося додати в чергу.');
    } else {
      showFeedback('ok', `«${sourceName}» додано в чергу.`);
    }
  };

  const heightMm = Math.round(previewHeight / DOTS_PER_MM);
  const isTransformOpen = openTool === 'transform';
  const isCropOpen = openTool === 'crop';

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 p-3 sm:p-4 lg:p-5">
      {/* Hidden file pickers */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadSingleFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadSingleFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={multiInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void loadMultipleForBatch(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Feedback banner */}
      {feedback && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium"
          style={{
            backgroundColor:
              feedback.type === 'ok'
                ? 'var(--success-soft)'
                : feedback.type === 'warn'
                ? 'var(--warning-soft)'
                : 'var(--danger-soft)',
            borderColor:
              feedback.type === 'ok'
                ? 'var(--success)'
                : feedback.type === 'warn'
                ? 'var(--warning)'
                : 'var(--danger)',
            color:
              feedback.type === 'ok'
                ? 'var(--success)'
                : feedback.type === 'warn'
                ? 'var(--warning)'
                : 'var(--danger)',
          }}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded-md p-0.5 opacity-80"
            aria-label="Закрити"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!sourceUrl ? (
        /* Clean empty state */
        <div className="flex flex-col gap-3 pt-2">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void loadSingleFile(f);
            }}
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors"
            style={{
              backgroundColor: isDraggingOver ? 'var(--accent-soft)' : 'var(--surface)',
              borderColor: isDraggingOver ? 'var(--accent)' : 'var(--border-strong)',
            }}
          >
            <div
              className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border"
              style={{
                backgroundColor: 'var(--elevated)',
                borderColor: 'var(--border)',
                color: 'var(--accent)',
              }}
            >
              <ImagePlus className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold" style={{ color: 'var(--ink)' }}>
              Оберіть фото
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
              Автоматично під папір 48 мм
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <ImagePlus className="h-4 w-4" />
                З галереї
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink)',
                }}
              >
                <Camera className="h-4 w-4" />
                Камера
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => multiInputRef.current?.click()}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            <Images className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            Кілька фото в чергу
          </button>
        </div>
      ) : (
        /* Clean, uncluttered mobile-first photo studio */
        <div
          className="flex flex-col overflow-hidden rounded-2xl border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Compact Top Bar */}
          <div
            className="flex items-center justify-between gap-2 border-b px-3 py-2"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-mono-num rounded-md border px-1.5 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: 'var(--elevated)', borderColor: 'var(--border)', color: 'var(--ink-secondary)' }}>
                48 × {heightMm} мм
              </span>
              {isTransformOpen && (
                <span className="truncate text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                  Тягніть фото
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Інше
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceUrl(null);
                  setPreviewDataUrl(null);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--danger)',
                }}
                aria-label="Видалити фото"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Photo Preview Canvas Area with optional Transform Overlays */}
          <div className="workspace-grid relative flex min-h-[260px] flex-col items-center justify-center overflow-hidden px-4 py-5">
            {/* TOP overlay icons when Transform is active: Mirror H, Mirror V, Invert */}
            {isTransformOpen && (
              <div
                className="mb-3 flex items-center gap-1.5 rounded-full border p-1 shadow-sm"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <button
                  type="button"
                  onClick={() => updateAdj('flipX', !adjustments.flipX)}
                  className="flex h-8 w-8 items-center justify-center rounded-full transition-colors"
                  style={{
                    backgroundColor: adjustments.flipX ? 'var(--accent-soft)' : 'transparent',
                    color: adjustments.flipX ? 'var(--accent)' : 'var(--ink)',
                  }}
                  title="Віддзеркалити по горизонталі"
                  aria-label="Віддзеркалити по горизонталі"
                >
                  <FlipHorizontal2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => updateAdj('flipY', !adjustments.flipY)}
                  className="flex h-8 w-8 items-center justify-center rounded-full transition-colors"
                  style={{
                    backgroundColor: adjustments.flipY ? 'var(--accent-soft)' : 'transparent',
                    color: adjustments.flipY ? 'var(--accent)' : 'var(--ink)',
                  }}
                  title="Віддзеркалити по вертикалі"
                  aria-label="Віддзеркалити по вертикалі"
                >
                  <FlipVertical2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => updateAdj('invert', !adjustments.invert)}
                  className="flex h-8 w-8 items-center justify-center rounded-full transition-colors"
                  style={{
                    backgroundColor: adjustments.invert ? 'var(--ink)' : 'transparent',
                    color: adjustments.invert ? 'var(--surface)' : 'var(--ink)',
                  }}
                  title="Інверсія кольорів"
                  aria-label="Інверсія кольорів"
                >
                  <SunMedium className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetTransform}
                  className="flex h-8 w-8 items-center justify-center rounded-full"
                  style={{ color: 'var(--ink-secondary)' }}
                  title="Скинути трансформацію"
                  aria-label="Скинути трансформацію"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Paper strip with tap-to-transform & drag-to-pan */}
            <div
              onClick={() => {
                if (openTool === 'none') setOpenTool('transform');
              }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="thermal-paper thermal-paper-serrated w-full max-w-[290px] sm:max-w-[320px] select-none"
              style={{
                touchAction: isTransformOpen ? 'none' : 'auto',
                cursor: isTransformOpen ? 'grab' : 'pointer',
              }}
            >
              {previewDataUrl ? (
                <img
                  src={previewDataUrl}
                  alt="Прев’ю фото"
                  draggable={false}
                  className="block h-auto w-full"
                  style={{ opacity: isProcessing ? 0.72 : 1 }}
                />
              ) : (
                <div className="flex h-52 items-center justify-center text-xs text-neutral-500">
                  Обробка…
                </div>
              )}
            </div>

            {/* BOTTOM overlay when Transform is active: Scale + Snap-to-90° Rotation */}
            {isTransformOpen && (
              <div
                className="mt-3 w-full max-w-[320px] space-y-2 rounded-xl border p-2.5 shadow-sm"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                {/* Scale */}
                <div className="flex items-center gap-2 text-[11px]">
                  <ZoomIn className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ink-secondary)' }} />
                  <input
                    type="range"
                    min={0.6}
                    max={2.6}
                    step={0.05}
                    value={adjustments.scale ?? 1}
                    onChange={(e) => updateAdj('scale', Number(e.target.value))}
                    className="dino-slider flex-1"
                    aria-label="Масштаб фото"
                  />
                  <span className="font-mono-num w-10 text-right font-semibold">
                    {Math.round((adjustments.scale ?? 1) * 100)}%
                  </span>
                </div>

                {/* Rotation with magnetic 90° lock */}
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="w-11 shrink-0 font-medium" style={{ color: 'var(--ink-secondary)' }}>
                    Кут
                  </span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={adjustments.rotate}
                    onChange={(e) => handleAngleChange(Number(e.target.value))}
                    className="dino-slider flex-1"
                    aria-label="Поворот фото"
                  />
                  <span
                    className="font-mono-num w-11 text-right font-bold"
                    style={{ color: isSnapped ? 'var(--accent)' : 'var(--ink)' }}
                  >
                    {adjustments.rotate}°
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Presets Row (clean: NO "Портрет HD") */}
          <div
            className="flex items-center gap-1.5 border-t px-3 py-2"
            style={{ borderColor: 'var(--border)' }}
          >
            {PHOTO_PRESETS.map((p) => {
              const active = activePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="flex-1 rounded-lg border py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--ink)' : 'var(--elevated)',
                    borderColor: active ? 'var(--ink)' : 'var(--border)',
                    color: active ? 'var(--surface)' : 'var(--ink)',
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Compact Icon Tool Strip: Crop, Transform, Decor (Frames/Stickers/Draw/Text) */}
          <div
            className="grid grid-cols-3 gap-1.5 border-t px-3 py-2"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
          >
            <button
              type="button"
              onClick={() => setOpenTool(isCropOpen ? 'none' : 'crop')}
              className="flex flex-col items-center gap-0.5 rounded-xl border py-2 text-[11px] font-semibold transition-colors"
              style={{
                backgroundColor: isCropOpen ? 'var(--accent-soft)' : 'var(--surface)',
                borderColor: isCropOpen ? 'var(--accent)' : 'var(--border)',
                color: isCropOpen ? 'var(--accent)' : 'var(--ink)',
              }}
            >
              <Crop className="h-4 w-4" />
              <span>Кадрувати</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenTool(isTransformOpen ? 'none' : 'transform')}
              className="flex flex-col items-center gap-0.5 rounded-xl border py-2 text-[11px] font-semibold transition-colors"
              style={{
                backgroundColor: isTransformOpen ? 'var(--accent-soft)' : 'var(--surface)',
                borderColor: isTransformOpen ? 'var(--accent)' : 'var(--border)',
                color: isTransformOpen ? 'var(--accent)' : 'var(--ink)',
              }}
            >
              <Move className="h-4 w-4" />
              <span>Трансформ</span>
            </button>

            <button
              type="button"
              onClick={handleOpenDecor}
              className="flex flex-col items-center gap-0.5 rounded-xl border py-2 text-[11px] font-semibold transition-colors"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              <PenLine className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>Оформити</span>
            </button>
          </div>

          {/* Expanded Crop aspect selector */}
          {isCropOpen && (
            <div
              className="flex flex-wrap justify-center gap-1.5 border-t px-3 py-2.5"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              {ASPECT_OPTIONS.map((opt) => {
                const active = adjustments.cropAspect === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateAdj('cropAspect', opt.id)}
                    className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--ink)' : 'var(--elevated)',
                      borderColor: active ? 'var(--ink)' : 'var(--border)',
                      color: active ? 'var(--surface)' : 'var(--ink)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Collapsible Tone & Sharpness Accordion (closed by default) */}
          <div className="border-t" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => setShowTone((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Тон і чіткість
              </span>
              {showTone ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showTone && (
              <div className="space-y-3 border-t px-3.5 pb-3.5 pt-2.5 text-xs" style={{ borderColor: 'var(--border)' }}>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span style={{ color: 'var(--ink-secondary)' }}>Яскравість</span>
                    <span className="font-mono-num font-semibold">{adjustments.brightness}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={adjustments.brightness}
                    onChange={(e) => updateAdj('brightness', Number(e.target.value))}
                    className="dino-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span style={{ color: 'var(--ink-secondary)' }}>Контраст</span>
                    <span className="font-mono-num font-semibold">{adjustments.contrast}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={adjustments.contrast}
                    onChange={(e) => updateAdj('contrast', Number(e.target.value))}
                    className="dino-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span style={{ color: 'var(--ink-secondary)' }}>Гамма</span>
                    <span className="font-mono-num font-semibold">{adjustments.gamma.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={adjustments.gamma}
                    onChange={(e) => updateAdj('gamma', Number(e.target.value))}
                    className="dino-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span style={{ color: 'var(--ink-secondary)' }}>Різкість</span>
                    <span className="font-mono-num font-semibold">{adjustments.sharpen}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={adjustments.sharpen}
                    onChange={(e) => updateAdj('sharpen', Number(e.target.value))}
                    className="dino-slider w-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleResetTone}
                  className="inline-flex items-center gap-1 text-xs font-medium"
                  style={{ color: 'var(--accent)' }}
                >
                  <RotateCcw className="h-3 w-3" />
                  Скинути тон
                </button>
              </div>
            )}
          </div>

          {/* Primary Action Bar */}
          <div
            className="flex gap-2 border-t p-3"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <button
              type="button"
              disabled={!previewDataUrl || isProcessing}
              onClick={handlePreview}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Printer className="h-4 w-4" />
              Прев’ю та друк
            </button>
            <button
              type="button"
              disabled={!previewDataUrl || isProcessing}
              onClick={handleAddToBatch}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold disabled:opacity-50"
              style={{
                backgroundColor: 'var(--elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink)',
              }}
            >
              <ListPlus className="h-4 w-4" />
              <span>Черга</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
