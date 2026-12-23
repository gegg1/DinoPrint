import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  Images,
  ListPlus,
  PenLine,
  Printer,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  SunMedium,
  Trash2,
  X,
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
  desc: string;
  patch: Partial<PhotoAdjustments>;
}

const PHOTO_PRESETS: PresetDef[] = [
  {
    id: 'sharp',
    label: 'Чітке фото',
    desc: 'Баланс',
    patch: { brightness: 0, contrast: 10, gamma: 1.1, sharpen: 15, invert: false },
  },
  {
    id: 'portrait',
    label: 'Портрет HD',
    desc: 'М’які тони',
    patch: { brightness: 4, contrast: 6, gamma: 1.18, sharpen: 6, invert: false },
  },
  {
    id: 'doc',
    label: 'Документ / Текст',
    desc: 'Контраст + різкість',
    patch: { brightness: 10, contrast: 42, gamma: 0.92, sharpen: 40, invert: false },
  },
  {
    id: 'contrast',
    label: 'Контраст',
    desc: 'Виразно',
    patch: { brightness: 0, contrast: 32, gamma: 1.05, sharpen: 22, invert: false },
  },
];

const ASPECT_OPTIONS: { id: PhotoAdjustments['cropAspect']; label: string }[] = [
  { id: 'original', label: 'Оригінал' },
  { id: '1:1', label: '1:1' },
  { id: '3:4', label: '3:4' },
  { id: '4:3', label: '4:3' },
  { id: 'polaroid', label: 'Polaroid' },
];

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

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string>('Фото');
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [adjustments, setAdjustments] = useState<PhotoAdjustments>({
    ...DEFAULT_PHOTO_ADJUSTMENTS,
  });
  const [activePreset, setActivePreset] = useState<string>('sharp');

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
    const t = window.setTimeout(() => setFeedback(null), 4200);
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
    }, 35);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sourceUrl, adjustments, showFeedback]);

  const updateAdj = <K extends keyof PhotoAdjustments>(
    key: K,
    value: PhotoAdjustments[K]
  ) => {
    setActivePreset('custom');
    setAdjustments((prev) => ({ ...prev, [key]: value }));
  };

  const applyPreset = (preset: PresetDef) => {
    setActivePreset(preset.id);
    setAdjustments((prev) => ({ ...prev, ...preset.patch }));
  };

  const handleRotate = () => {
    setAdjustments((prev) => ({
      ...prev,
      rotate: (((prev.rotate + 90) % 360) as 0 | 90 | 180 | 270),
    }));
  };

  const handleReset = () => {
    setActivePreset('sharp');
    setAdjustments({ ...DEFAULT_PHOTO_ADJUSTMENTS });
  };

  const handleOpenInStudio = () => {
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
      showFeedback('ok', `«${sourceName}» додано до черги друку.`);
    }
  };

  const heightMm = Math.round(previewHeight / DOTS_PER_MM);

  return (
    <div className="flex flex-col gap-4 p-3 sm:p-4 lg:p-5">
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

      {/* Inline feedback banner */}
      {feedback && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium"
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
            className="rounded-md p-0.5 opacity-80 hover:opacity-100"
            aria-label="Закрити"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!sourceUrl ? (
        /* Empty dropzone state */
        <div className="flex flex-col gap-3">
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
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors"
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
            <h2 className="text-lg font-semibold" style={{ color: 'var(--ink)' }}>
              Оберіть фото для термодруку
            </h2>
            <p
              className="mt-1.5 max-w-sm text-sm"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Автоматичне переведення у 384 px (48 мм) з налаштуванням чіткості,
              гамми та кадрування під термопапір 48 мм.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <ImagePlus className="h-4 w-4" />
                З галереї
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors"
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
            className="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            <Images className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            Обрати декілька фото (Черга)
          </button>
        </div>
      ) : (
        /* Loaded photo editor workspace */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Preview Column */}
          <div
            className="flex flex-col rounded-2xl border overflow-hidden"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            {/* Top meta bar */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="truncate text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  {sourceName}
                </span>
                <span
                  className="font-mono-num shrink-0 rounded-md border px-1.5 py-0.5 text-xs"
                  style={{
                    backgroundColor: 'var(--elevated)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  48 × {heightMm} мм
                </span>
                <span
                  className="font-mono-num hidden sm:inline shrink-0 text-xs"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  384×{previewHeight} px
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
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
                  onClick={() => multiInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--elevated)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                  title="Обрати декілька фото в чергу"
                >
                  <Images className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceUrl(null);
                    setPreviewDataUrl(null);
                  }}
                  className="inline-flex items-center justify-center rounded-lg border p-1.5"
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

            {/* Paper preview backdrop */}
            <div className="workspace-grid flex min-h-[260px] flex-1 items-start justify-center overflow-auto px-4 py-7">
              <div className="thermal-paper thermal-paper-serrated w-full max-w-[300px] sm:max-w-[340px]">
                {previewDataUrl ? (
                  <img
                    src={previewDataUrl}
                    alt="Прев’ю фото"
                    className="block w-full h-auto select-none"
                    style={{ opacity: isProcessing ? 0.65 : 1 }}
                  />
                ) : (
                  <div className="flex h-60 items-center justify-center text-sm text-neutral-500">
                    Обробка…
                  </div>
                )}
              </div>
            </div>

            {/* Action buttons bar */}
            <div
              className="flex flex-col gap-2 border-t p-3 sm:flex-row"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <button
                type="button"
                disabled={!sourceUrl || isProcessing}
                onClick={handleOpenInStudio}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent)',
                }}
              >
                <PenLine className="h-4 w-4 shrink-0" />
                <span className="truncate">Редактор (рамки, стікери, малювати)</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!previewDataUrl || isProcessing}
                  onClick={handlePreview}
                  className="flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Printer className="h-4 w-4" />
                  Прев’ю та друк
                </button>
                <button
                  type="button"
                  disabled={!previewDataUrl || isProcessing}
                  onClick={handleAddToBatch}
                  className="flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors"
                  style={{
                    backgroundColor: 'var(--elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--ink)',
                  }}
                >
                  <ListPlus className="h-4 w-4" />
                  <span className="whitespace-nowrap">+ В чергу</span>
                </button>
              </div>
            </div>
          </div>

          {/* Controls Column */}
          <div
            className="flex flex-col gap-4 rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            {/* Thermal Presets */}
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
                <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                Швидкі пресети
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PHOTO_PRESETS.map((p) => {
                  const active = activePreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className="flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--elevated)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        color: active ? 'var(--accent)' : 'var(--ink)',
                      }}
                    >
                      <span className="text-sm font-semibold leading-tight">{p.label}</span>
                      <span
                        className="mt-0.5 text-[11px]"
                        style={{ color: active ? 'var(--accent)' : 'var(--ink-secondary)' }}
                      >
                        {p.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Crop Aspect */}
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
                Пропорції / Кадрування
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ASPECT_OPTIONS.map((opt) => {
                  const active = adjustments.cropAspect === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateAdj('cropAspect', opt.id)}
                      className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors"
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
            </div>

            {/* Transform buttons */}
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
                Трансформація
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={handleRotate}
                  className="flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--elevated)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                >
                  <RotateCw className="h-4 w-4" />
                  {adjustments.rotate}°
                </button>
                <button
                  type="button"
                  onClick={() => updateAdj('flipX', !adjustments.flipX)}
                  className="flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-medium"
                  style={{
                    backgroundColor: adjustments.flipX ? 'var(--accent-soft)' : 'var(--elevated)',
                    borderColor: adjustments.flipX ? 'var(--accent)' : 'var(--border)',
                    color: adjustments.flipX ? 'var(--accent)' : 'var(--ink)',
                  }}
                >
                  <FlipHorizontal2 className="h-4 w-4" />
                  Дзерк. ↔
                </button>
                <button
                  type="button"
                  onClick={() => updateAdj('flipY', !adjustments.flipY)}
                  className="flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-medium"
                  style={{
                    backgroundColor: adjustments.flipY ? 'var(--accent-soft)' : 'var(--elevated)',
                    borderColor: adjustments.flipY ? 'var(--accent)' : 'var(--border)',
                    color: adjustments.flipY ? 'var(--accent)' : 'var(--ink)',
                  }}
                >
                  <FlipVertical2 className="h-4 w-4" />
                  Дзерк. ↕
                </button>
                <button
                  type="button"
                  onClick={() => updateAdj('invert', !adjustments.invert)}
                  className="flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-medium"
                  style={{
                    backgroundColor: adjustments.invert ? 'var(--ink)' : 'var(--elevated)',
                    borderColor: adjustments.invert ? 'var(--ink)' : 'var(--border)',
                    color: adjustments.invert ? 'var(--surface)' : 'var(--ink)',
                  }}
                >
                  <SunMedium className="h-4 w-4" />
                  Інверс.
                </button>
              </div>
            </div>

            {/* Sliders */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Тон і чіткість
                </span>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 text-xs font-medium"
                  style={{ color: 'var(--accent)' }}
                >
                  <RotateCcw className="h-3 w-3" />
                  Скинути
                </button>
              </div>

              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-xs">
                  <span style={{ color: 'var(--ink)' }}>Яскравість</span>
                  <span className="font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                    {adjustments.brightness > 0 ? `+${adjustments.brightness}` : adjustments.brightness}
                  </span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={adjustments.brightness}
                  onChange={(e) => updateAdj('brightness', Number(e.target.value))}
                  className="dino-slider w-full"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-xs">
                  <span style={{ color: 'var(--ink)' }}>Контраст</span>
                  <span className="font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                    {adjustments.contrast > 0 ? `+${adjustments.contrast}` : adjustments.contrast}
                  </span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={adjustments.contrast}
                  onChange={(e) => updateAdj('contrast', Number(e.target.value))}
                  className="dino-slider w-full"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-xs">
                  <span style={{ color: 'var(--ink)' }}>Гамма (світлота)</span>
                  <span className="font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                    {adjustments.gamma.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  value={adjustments.gamma}
                  onChange={(e) => updateAdj('gamma', Number(e.target.value))}
                  className="dino-slider w-full"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-xs">
                  <span style={{ color: 'var(--ink)' }}>Різкість (unsharp)</span>
                  <span className="font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                    {adjustments.sharpen}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={adjustments.sharpen}
                  onChange={(e) => updateAdj('sharpen', Number(e.target.value))}
                  className="dino-slider w-full"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default PhotoTab;
