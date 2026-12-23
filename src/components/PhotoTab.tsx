import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  GripHorizontal,
  ImagePlus,
  Images,
  ListPlus,
  Maximize2,
  Minus,
  PenLine,
  Plus,
  Printer,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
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
  CANVAS_WIDTH,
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

type AspectPresetId = 'original' | '1:1' | '3:4' | '4:3' | 'polaroid';

const ASPECT_OPTIONS: { id: AspectPresetId; label: string }[] = [
  { id: 'original', label: 'Ориг.' },
  { id: '1:1', label: '1:1' },
  { id: '3:4', label: '3:4' },
  { id: '4:3', label: '4:3' },
  { id: 'polaroid', label: 'Polaroid' },
];

const MIN_RECEIPT_HEIGHT = 200; // 25 mm
const MAX_RECEIPT_HEIGHT = 2400; // 300 mm
const MIN_ITEM_WIDTH = 56;
const MAX_ITEM_WIDTH = 760;
const MIN_CROP_FRAC = 0.14;

const SNAP_ANGLES = [-180, -90, 0, 90, 180] as const;
const SNAP_THRESHOLD = 5;

function normalizeAngle(deg: number): number {
  let a = deg % 360;
  if (a > 180) a -= 360;
  if (a < -180) a += 360;
  return Math.round(a);
}

function snapAngle(raw: number): { value: number; snapped: boolean } {
  const norm = normalizeAngle(raw);
  for (const target of SNAP_ANGLES) {
    if (Math.abs(norm - target) <= SNAP_THRESHOLD) {
      return { value: target, snapped: true };
    }
  }
  return { value: norm, snapped: false };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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

interface CropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };

function makeCenteredAspectCrop(sourceAspect: number, targetAspect: number): CropRect {
  if (targetAspect <= 0 || sourceAspect <= 0) return { ...FULL_CROP };
  if (sourceAspect > targetAspect) {
    const w = clamp(targetAspect / sourceAspect, MIN_CROP_FRAC, 1);
    return { x: (1 - w) / 2, y: 0, w, h: 1 };
  } else {
    const h = clamp(sourceAspect / targetAspect, MIN_CROP_FRAC, 1);
    return { x: 0, y: (1 - h) / 2, w: 1, h };
  }
}

interface ReceiptPhotoItem {
  id: string;
  name: string;
  sourceUrl: string;
  sourceAspect: number;
  /** Uncropped photo with tone/sharpness/invert (used as background during interactive crop) */
  toneUrl: string;
  /** Final cropped (+ optional Polaroid) bitmap displayed on receipt */
  processedUrl: string;
  aspect: number; // width / height of processedUrl
  cropRect: CropRect;
  polaroid: boolean;
  x: number; // center X in receipt dots (0..384)
  y: number; // center Y in receipt dots (0..receiptHeight)
  width: number; // physical width in receipt dots
  height: number; // physical height in receipt dots
  rotate: number; // degrees
  flipX: boolean;
  flipY: boolean;
  adjustments: PhotoAdjustments;
  presetId: string;
}

async function cropSourceToImage(
  sourceUrl: string,
  cropRect: CropRect
): Promise<HTMLImageElement> {
  const img = await loadImage(sourceUrl);
  const isFull =
    cropRect.x <= 0.002 &&
    cropRect.y <= 0.002 &&
    cropRect.w >= 0.996 &&
    cropRect.h >= 0.996;
  if (isFull) return img;

  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const sx = Math.round(cropRect.x * natW);
  const sy = Math.round(cropRect.y * natH);
  const sw = Math.max(8, Math.round(cropRect.w * natW));
  const sh = Math.max(8, Math.round(cropRect.h * natH));

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d');
  if (!ctx) return img;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return loadImage(canvas.toDataURL('image/png'));
}

async function renderPhotoBitmaps(
  sourceUrl: string,
  adj: PhotoAdjustments,
  cropRect: CropRect,
  polaroid: boolean
): Promise<{
  toneUrl: string;
  processedUrl: string;
  width: number;
  height: number;
  aspect: number;
}> {
  const neutralAdj: PhotoAdjustments = {
    ...adj,
    cropAspect: 'original',
    rotate: 0,
    flipX: false,
    flipY: false,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  const fullImg = await loadImage(sourceUrl);
  const toneRes = await createProcessedPhotoDataUrl(fullImg, neutralAdj, 'none');

  const croppedImg = await cropSourceToImage(sourceUrl, cropRect);
  const finalRes = await createProcessedPhotoDataUrl(
    croppedImg,
    neutralAdj,
    polaroid ? 'polaroid' : 'none'
  );

  return {
    toneUrl: toneRes.dataUrl,
    processedUrl: finalRes.dataUrl,
    width: finalRes.width,
    height: finalRes.height,
    aspect: finalRes.width / Math.max(1, finalRes.height),
  };
}

async function compositeReceiptToDataUrl(
  items: ReceiptPhotoItem[],
  receiptHeight: number
): Promise<{ dataUrl: string; width: number; height: number }> {
  const h = Math.max(MIN_RECEIPT_HEIGHT, Math.round(receiptHeight));
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D недоступний');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_WIDTH, h);

  for (const item of items) {
    const img = await loadImage(item.processedUrl);
    ctx.save();
    ctx.translate(item.x, item.y);
    if (item.rotate !== 0) {
      ctx.rotate((item.rotate * Math.PI) / 180);
    }
    if (item.flipX || item.flipY) {
      ctx.scale(item.flipX ? -1 : 1, item.flipY ? -1 : 1);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, -item.width / 2, -item.height / 2, item.width, item.height);
    ctx.restore();
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: CANVAS_WIDTH,
    height: h,
  };
}

interface PointerPt {
  x: number;
  y: number;
}

type CropCorner = 'nw' | 'ne' | 'sw' | 'se';

interface ItemGesture {
  kind: 'none' | 'pan' | 'pinch' | 'corner' | 'rotate';
  itemId: string;
  startX: number;
  startY: number;
  startWidth: number;
  startHeight: number;
  startRotate: number;
  startCenterX: number;
  startCenterY: number;
  startDist: number;
  startAngle: number;
}

interface CropDragState {
  active: boolean;
  pointerId: number;
  corner: CropCorner;
  itemId: string;
  startClientX: number;
  startClientY: number;
  startRect: CropRect;
  boxWidthPx: number;
  boxHeightPx: number;
  rotate: number;
  flipX: boolean;
  flipY: boolean;
}

export function PhotoTab({
  onPreview,
  onOpenInStudio,
  onAddToBatch,
  onAddMultipleToBatch,
  onGoToBatch,
}: PhotoTabProps) {
  const addPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const multiBatchInputRef = useRef<HTMLInputElement | null>(null);
  const receiptRef = useRef<HTMLDivElement | null>(null);

  const [photos, setPhotos] = useState<ReceiptPhotoItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [receiptHeight, setReceiptHeight] = useState<number>(384);

  const [isCropping, setIsCropping] = useState(false);
  const [draftCrop, setDraftCrop] = useState<CropRect>(FULL_CROP);
  const [showTone, setShowTone] = useState(false);
  const [isSnapped, setIsSnapped] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);

  // Refs for instant 60fps pointer math without stale closures
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const receiptHeightRef = useRef(receiptHeight);
  receiptHeightRef.current = receiptHeight;
  const draftCropRef = useRef(draftCrop);
  draftCropRef.current = draftCrop;

  const pointersRef = useRef<Map<number, PointerPt>>(new Map());
  const gestureRef = useRef<ItemGesture>({
    kind: 'none',
    itemId: '',
    startX: 0,
    startY: 0,
    startWidth: 384,
    startHeight: 384,
    startRotate: 0,
    startCenterX: 0,
    startCenterY: 0,
    startDist: 1,
    startAngle: 0,
  });

  const cropDragRef = useRef<CropDragState>({
    active: false,
    pointerId: -1,
    corner: 'se',
    itemId: '',
    startClientX: 0,
    startClientY: 0,
    startRect: FULL_CROP,
    boxWidthPx: 200,
    boxHeightPx: 200,
    rotate: 0,
    flipX: false,
    flipY: false,
  });

  const resizeReceiptRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientY: number;
    startHeight: number;
  }>({ active: false, pointerId: -1, startClientY: 0, startHeight: 384 });

  const selectedPhoto = photos.find((p) => p.id === selectedId) ?? null;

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

  const getDotsPerPx = (): number => {
    const rect = receiptRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 384 / 280;
    return CANVAS_WIDTH / rect.width;
  };

  // Fit & dead-center a photo on the receipt (auto-adjusting receipt height cleanly if needed)
  const applyFitAndCenter = useCallback(
    (itemId: string, itemAspect: number, forceSingleReceiptFit: boolean) => {
      const nextW = CANVAS_WIDTH;
      const nextH = Math.max(48, Math.round(nextW / Math.max(0.1, itemAspect)));
      const currentPhotos = photosRef.current;
      const isOnlyPhoto = currentPhotos.length <= 1;

      let targetReceiptH = receiptHeightRef.current;
      if (isOnlyPhoto || forceSingleReceiptFit) {
        const clampedH = Math.round(clamp(nextH, MIN_RECEIPT_HEIGHT, MAX_RECEIPT_HEIGHT));
        targetReceiptH = isOnlyPhoto ? clampedH : Math.max(targetReceiptH, clampedH);
      } else if (nextH > targetReceiptH) {
        targetReceiptH = Math.round(clamp(nextH, MIN_RECEIPT_HEIGHT, MAX_RECEIPT_HEIGHT));
      }

      setReceiptHeight(targetReceiptH);
      setIsSnapped(true);
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === itemId
            ? {
                ...p,
                x: CANVAS_WIDTH / 2,
                y: targetReceiptH / 2,
                width: nextW,
                height: nextH,
                rotate: 0,
              }
            : p
        )
      );
    },
    []
  );

  // Add 1 or more photos directly onto the current receipt
  const addFilesToReceipt = useCallback(
    async (files: FileList | File[]) => {
      const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        showFeedback('error', 'Оберіть файл зображення (JPG, PNG, WebP).');
        return;
      }

      setIsBusy(true);
      setIsCropping(false);
      try {
        const existing = photosRef.current;
        const added: ReceiptPhotoItem[] = [];
        let cursorY =
          existing.length === 0
            ? 0
            : Math.max(...existing.map((p) => p.y + p.height / 2)) + 16;

        for (const file of imageFiles) {
          const raw = await readFileAsResizedDataUrl(file);
          const adj: PhotoAdjustments = { ...DEFAULT_PHOTO_ADJUSTMENTS };
          const bitmaps = await renderPhotoBitmaps(raw.dataUrl, adj, FULL_CROP, false);
          const sourceAspect = raw.width / Math.max(1, raw.height);

          const isFirstEver = existing.length === 0 && added.length === 0;
          const itemW = isFirstEver ? CANVAS_WIDTH : Math.round(CANVAS_WIDTH * 0.84);
          const itemH = Math.max(48, Math.round(itemW / bitmaps.aspect));
          const centerY = isFirstEver ? itemH / 2 : cursorY + itemH / 2;

          added.push({
            id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: makeCleanName(file.name),
            sourceUrl: raw.dataUrl,
            sourceAspect,
            toneUrl: bitmaps.toneUrl,
            processedUrl: bitmaps.processedUrl,
            aspect: bitmaps.aspect,
            cropRect: { ...FULL_CROP },
            polaroid: false,
            x: CANVAS_WIDTH / 2,
            y: centerY,
            width: itemW,
            height: itemH,
            rotate: 0,
            flipX: false,
            flipY: false,
            adjustments: adj,
            presetId: 'sharp',
          });

          cursorY = centerY + itemH / 2 + 16;
        }

        const nextPhotos = [...existing, ...added];
        const neededH = Math.round(
          clamp(
            Math.max(...nextPhotos.map((p) => p.y + p.height / 2)) +
              (nextPhotos.length > 1 ? 20 : 0),
            MIN_RECEIPT_HEIGHT,
            MAX_RECEIPT_HEIGHT
          )
        );

        setPhotos(nextPhotos);
        setSelectedId(added[added.length - 1].id);
        setReceiptHeight((prev) => (existing.length === 0 ? neededH : Math.max(prev, neededH)));
      } catch (err) {
        showFeedback(
          'error',
          err instanceof Error ? err.message : 'Не вдалося відкрити фото'
        );
      } finally {
        setIsBusy(false);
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
      setIsBusy(true);
      try {
        const items: Omit<BatchItem, 'id' | 'addedAt'>[] = [];
        for (const file of imageFiles) {
          const raw = await readFileAsResizedDataUrl(file);
          const bitmaps = await renderPhotoBitmaps(
            raw.dataUrl,
            DEFAULT_PHOTO_ADJUSTMENTS,
            FULL_CROP,
            false
          );
          items.push({
            name: makeCleanName(file.name),
            kind: 'photo',
            dataUrl: bitmaps.processedUrl,
            width: bitmaps.width,
            height: bitmaps.height,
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
        setIsBusy(false);
      }
    },
    [onAddMultipleToBatch, onGoToBatch, showFeedback]
  );

  // Re-bake selected photo's bitmaps when tone/sharpness/invert changes
  const updateSelectedAdjustments = useCallback(
    async (patch: Partial<PhotoAdjustments>, nextPresetId?: string) => {
      const target = photosRef.current.find((p) => p.id === selectedId);
      if (!target) return;

      const nextAdj: PhotoAdjustments = { ...target.adjustments, ...patch };
      const preset = nextPresetId ?? target.presetId;

      setPhotos((prev) =>
        prev.map((p) =>
          p.id === target.id ? { ...p, adjustments: nextAdj, presetId: preset } : p
        )
      );

      try {
        const bitmaps = await renderPhotoBitmaps(
          target.sourceUrl,
          nextAdj,
          target.cropRect,
          target.polaroid
        );
        setPhotos((prev) =>
          prev.map((p) =>
            p.id === target.id
              ? {
                  ...p,
                  toneUrl: bitmaps.toneUrl,
                  processedUrl: bitmaps.processedUrl,
                  aspect: bitmaps.aspect,
                }
              : p
          )
        );
      } catch {
        // ignore transient slider error
      }
    },
    [selectedId]
  );

  // Commit interactive crop (and optionally toggle Polaroid + auto-fit)
  const commitCropAndFrame = useCallback(
    async (
      itemId: string,
      nextCrop: CropRect,
      nextPolaroid: boolean,
      autoFit: boolean
    ) => {
      const target = photosRef.current.find((p) => p.id === itemId);
      if (!target) return;

      setIsBusy(true);
      try {
        const bitmaps = await renderPhotoBitmaps(
          target.sourceUrl,
          target.adjustments,
          nextCrop,
          nextPolaroid
        );

        setPhotos((prev) =>
          prev.map((p) => {
            if (p.id !== target.id) return p;
            const nextH = Math.max(40, Math.round(p.width / bitmaps.aspect));
            return {
              ...p,
              cropRect: nextCrop,
              polaroid: nextPolaroid,
              toneUrl: bitmaps.toneUrl,
              processedUrl: bitmaps.processedUrl,
              aspect: bitmaps.aspect,
              height: nextH,
            };
          })
        );

        if (autoFit) {
          applyFitAndCenter(target.id, bitmaps.aspect, true);
        }
      } catch {
        showFeedback('error', 'Не вдалося застосувати кадрування.');
      } finally {
        setIsBusy(false);
      }
    },
    [applyFitAndCenter, showFeedback]
  );

  const toggleCropMode = useCallback(async () => {
    if (!selectedPhoto) return;
    if (!isCropping) {
      setDraftCrop({ ...selectedPhoto.cropRect });
      setIsCropping(true);
    } else {
      setIsCropping(false);
      await commitCropAndFrame(
        selectedPhoto.id,
        draftCropRef.current,
        selectedPhoto.polaroid,
        selectedPhoto.polaroid
      );
    }
  }, [commitCropAndFrame, isCropping, selectedPhoto]);

  const handleAspectPresetClick = useCallback(
    async (presetId: AspectPresetId) => {
      if (!selectedPhoto) return;

      if (presetId === 'polaroid') {
        const nextPolaroid = !selectedPhoto.polaroid;
        const activeCrop = isCropping ? draftCropRef.current : selectedPhoto.cropRect;
        setIsCropping(false);
        await commitCropAndFrame(selectedPhoto.id, activeCrop, nextPolaroid, nextPolaroid);
        return;
      }

      let nextCrop: CropRect;
      if (presetId === 'original') {
        nextCrop = { ...FULL_CROP };
      } else if (presetId === '1:1') {
        nextCrop = makeCenteredAspectCrop(selectedPhoto.sourceAspect, 1);
      } else if (presetId === '3:4') {
        nextCrop = makeCenteredAspectCrop(selectedPhoto.sourceAspect, 3 / 4);
      } else {
        nextCrop = makeCenteredAspectCrop(selectedPhoto.sourceAspect, 4 / 3);
      }

      setDraftCrop(nextCrop);
      if (!isCropping) {
        await commitCropAndFrame(
          selectedPhoto.id,
          nextCrop,
          selectedPhoto.polaroid,
          selectedPhoto.polaroid
        );
      }
    },
    [commitCropAndFrame, isCropping, selectedPhoto]
  );

  const patchSelectedItem = useCallback(
    (patch: Partial<ReceiptPhotoItem>) => {
      if (!selectedId) return;
      setPhotos((prev) =>
        prev.map((p) => (p.id === selectedId ? { ...p, ...patch } : p))
      );
    },
    [selectedId]
  );

  const bringToFront = useCallback((id: string) => {
    setSelectedId(id);
    setPhotos((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      if (idx === -1 || idx === prev.length - 1) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.push(item);
      return copy;
    });
  }, []);

  const deleteSelectedPhoto = useCallback(() => {
    if (!selectedId) return;
    setIsCropping(false);
    setPhotos((prev) => {
      const next = prev.filter((p) => p.id !== selectedId);
      setSelectedId(next.length > 0 ? next[next.length - 1].id : null);
      return next;
    });
  }, [selectedId]);

  const handleFitButton = useCallback(async () => {
    if (!selectedPhoto) return;
    if (isCropping) {
      setIsCropping(false);
      await commitCropAndFrame(
        selectedPhoto.id,
        draftCropRef.current,
        selectedPhoto.polaroid,
        true
      );
      return;
    }
    applyFitAndCenter(selectedPhoto.id, selectedPhoto.aspect, true);
  }, [applyFitAndCenter, commitCropAndFrame, isCropping, selectedPhoto]);

  // --- LIVE 60fps Interactive Crop Corner Drag ---
  const startCropCornerDrag = (
    corner: CropCorner,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.stopPropagation();
    if (!selectedPhoto) return;
    const rect = receiptRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const pxPerDot = rect.width / CANVAS_WIDTH;
    const uncroppedH = Math.max(48, Math.round(selectedPhoto.width / selectedPhoto.sourceAspect));

    cropDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      corner,
      itemId: selectedPhoto.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRect: { ...draftCropRef.current },
      boxWidthPx: Math.max(30, selectedPhoto.width * pxPerDot),
      boxHeightPx: Math.max(30, uncroppedH * pxPerDot),
      rotate: selectedPhoto.rotate,
      flipX: selectedPhoto.flipX,
      flipY: selectedPhoto.flipY,
    };
  };

  const handleCropCornerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const c = cropDragRef.current;
    if (!c.active || c.pointerId !== e.pointerId) return;

    const dxScreen = e.clientX - c.startClientX;
    const dyScreen = e.clientY - c.startClientY;

    // Project pointer delta into photo's local axes (handles rotation + flip)
    const rad = (-c.rotate * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let localDx = (dxScreen * cos - dyScreen * sin) / c.boxWidthPx;
    let localDy = (dxScreen * sin + dyScreen * cos) / c.boxHeightPx;
    if (c.flipX) localDx = -localDx;
    if (c.flipY) localDy = -localDy;

    const sr = c.startRect;
    let left = sr.x;
    let top = sr.y;
    let right = sr.x + sr.w;
    let bottom = sr.y + sr.h;

    if (c.corner === 'nw' || c.corner === 'sw') {
      left = clamp(sr.x + localDx, 0, right - MIN_CROP_FRAC);
    }
    if (c.corner === 'ne' || c.corner === 'se') {
      right = clamp(sr.x + sr.w + localDx, left + MIN_CROP_FRAC, 1);
    }
    if (c.corner === 'nw' || c.corner === 'ne') {
      top = clamp(sr.y + localDy, 0, bottom - MIN_CROP_FRAC);
    }
    if (c.corner === 'sw' || c.corner === 'se') {
      bottom = clamp(sr.y + sr.h + localDy, top + MIN_CROP_FRAC, 1);
    }

    setDraftCrop({
      x: left,
      y: top,
      w: right - left,
      h: bottom - top,
    });
  };

  const handleCropCornerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (cropDragRef.current.pointerId === e.pointerId) {
      cropDragRef.current.active = false;
    }
  };

  // --- LIVE 60fps Multi-Touch & Handle Gestures (Normal Transform Mode) ---
  const initPhotoGesture = (itemId: string) => {
    const item = photosRef.current.find((p) => p.id === itemId);
    if (!item) return;
    const pts = Array.from(pointersRef.current.values());

    if (pts.length === 1) {
      gestureRef.current = {
        kind: 'pan',
        itemId,
        startX: item.x,
        startY: item.y,
        startWidth: item.width,
        startHeight: item.height,
        startRotate: item.rotate,
        startCenterX: pts[0].x,
        startCenterY: pts[0].y,
        startDist: 1,
        startAngle: 0,
      };
    } else if (pts.length >= 2) {
      const [p1, p2] = pts;
      gestureRef.current = {
        kind: 'pinch',
        itemId,
        startX: item.x,
        startY: item.y,
        startWidth: item.width,
        startHeight: item.height,
        startRotate: item.rotate,
        startCenterX: (p1.x + p2.x) / 2,
        startCenterY: (p1.y + p2.y) / 2,
        startDist: Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
        startAngle: (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI,
      };
    } else {
      gestureRef.current.kind = 'none';
    }
  };

  const handlePhotoPointerDown = (
    itemId: string,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    // Let unselected photos pass vertical scroll cleanly to the page; tap (onClick) selects them
    if (itemId !== selectedId) {
      return;
    }
    e.stopPropagation();
    if (isCropping) {
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    initPhotoGesture(itemId);
  };

  const handlePhotoClick = (
    itemId: string,
    e: React.MouseEvent<HTMLDivElement>
  ) => {
    e.stopPropagation();
    if (itemId === selectedId) return;
    if (isCropping && selectedPhoto) {
      setIsCropping(false);
      void commitCropAndFrame(
        selectedPhoto.id,
        draftCropRef.current,
        selectedPhoto.polaroid,
        selectedPhoto.polaroid
      );
    }
    bringToFront(itemId);
  };

  const startCornerResize = (
    itemId: string,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.stopPropagation();
    const item = photosRef.current.find((p) => p.id === itemId);
    const rect = receiptRef.current?.getBoundingClientRect();
    if (!item || !rect || rect.width <= 0) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const pxPerDot = rect.width / CANVAS_WIDTH;
    const centerClientX = rect.left + item.x * pxPerDot;
    const centerClientY = rect.top + item.y * pxPerDot;
    const dist = Math.max(10, Math.hypot(e.clientX - centerClientX, e.clientY - centerClientY));

    pointersRef.current.clear();
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gestureRef.current = {
      kind: 'corner',
      itemId,
      startX: item.x,
      startY: item.y,
      startWidth: item.width,
      startHeight: item.height,
      startRotate: item.rotate,
      startCenterX: centerClientX,
      startCenterY: centerClientY,
      startDist: dist,
      startAngle: 0,
    };
  };

  const startRotateKnob = (
    itemId: string,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.stopPropagation();
    const item = photosRef.current.find((p) => p.id === itemId);
    const rect = receiptRef.current?.getBoundingClientRect();
    if (!item || !rect || rect.width <= 0) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const pxPerDot = rect.width / CANVAS_WIDTH;
    const centerClientX = rect.left + item.x * pxPerDot;
    const centerClientY = rect.top + item.y * pxPerDot;
    const angle =
      (Math.atan2(e.clientY - centerClientY, e.clientX - centerClientX) * 180) / Math.PI;

    pointersRef.current.clear();
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gestureRef.current = {
      kind: 'rotate',
      itemId,
      startX: item.x,
      startY: item.y,
      startWidth: item.width,
      startHeight: item.height,
      startRotate: item.rotate,
      startCenterX: centerClientX,
      startCenterY: centerClientY,
      startDist: 1,
      startAngle: angle,
    };
  };

  const handlePhotoPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const g = gestureRef.current;
    if (g.kind === 'none') return;

    const pts = Array.from(pointersRef.current.values());
    const dotsPerPx = getDotsPerPx();

    if (g.kind === 'pan' && pts.length === 1) {
      const nextX = Math.round(g.startX + (pts[0].x - g.startCenterX) * dotsPerPx);
      const nextY = Math.round(g.startY + (pts[0].y - g.startCenterY) * dotsPerPx);
      setPhotos((prev) =>
        prev.map((p) => (p.id === g.itemId ? { ...p, x: nextX, y: nextY } : p))
      );
      return;
    }

    if (g.kind === 'pinch' && pts.length >= 2) {
      const [p1, p2] = pts;
      const cx = (p1.x + p2.x) / 2;
      const cy = (p1.y + p2.y) / 2;
      const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;

      const ratio = dist / Math.max(10, g.startDist);
      const nextW = Math.round(clamp(g.startWidth * ratio, MIN_ITEM_WIDTH, MAX_ITEM_WIDTH));
      const nextX = Math.round(g.startX + (cx - g.startCenterX) * dotsPerPx);
      const nextY = Math.round(g.startY + (cy - g.startCenterY) * dotsPerPx);
      const snapped = snapAngle(g.startRotate + (angle - g.startAngle));

      setIsSnapped(snapped.snapped);
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === g.itemId
            ? {
                ...p,
                x: nextX,
                y: nextY,
                width: nextW,
                height: Math.max(36, Math.round(nextW / p.aspect)),
                rotate: snapped.value,
              }
            : p
        )
      );
      return;
    }

    if (g.kind === 'corner' && pts.length >= 1) {
      const dist = Math.max(
        10,
        Math.hypot(pts[0].x - g.startCenterX, pts[0].y - g.startCenterY)
      );
      const ratio = dist / Math.max(10, g.startDist);
      const nextW = Math.round(clamp(g.startWidth * ratio, MIN_ITEM_WIDTH, MAX_ITEM_WIDTH));
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === g.itemId
            ? {
                ...p,
                width: nextW,
                height: Math.max(36, Math.round(nextW / p.aspect)),
              }
            : p
        )
      );
      return;
    }

    if (g.kind === 'rotate' && pts.length >= 1) {
      const angle =
        (Math.atan2(pts[0].y - g.startCenterY, pts[0].x - g.startCenterX) * 180) / Math.PI;
      const snapped = snapAngle(g.startRotate + (angle - g.startAngle));
      setIsSnapped(snapped.snapped);
      setPhotos((prev) =>
        prev.map((p) => (p.id === g.itemId ? { ...p, rotate: snapped.value } : p))
      );
    }
  };

  const handlePhotoPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      gestureRef.current.kind = 'none';
    } else if (gestureRef.current.itemId) {
      initPhotoGesture(gestureRef.current.itemId);
    }
  };

  // --- LIVE 60fps Receipt Height Drag Handle ---
  const handleReceiptResizeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    resizeReceiptRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientY: e.clientY,
      startHeight: receiptHeightRef.current,
    };
  };

  const handleReceiptResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = resizeReceiptRef.current;
    if (!r.active || r.pointerId !== e.pointerId) return;
    const deltaDots = (e.clientY - r.startClientY) * getDotsPerPx();
    const nextH = Math.round(
      clamp(r.startHeight + deltaDots, MIN_RECEIPT_HEIGHT, MAX_RECEIPT_HEIGHT)
    );
    setReceiptHeight(nextH);
  };

  const handleReceiptResizeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (resizeReceiptRef.current.pointerId === e.pointerId) {
      resizeReceiptRef.current.active = false;
    }
  };

  const handleWorkspaceBackgroundTap = () => {
    if (isCropping && selectedPhoto) {
      setIsCropping(false);
      void commitCropAndFrame(
        selectedPhoto.id,
        draftCropRef.current,
        selectedPhoto.polaroid,
        selectedPhoto.polaroid
      );
      return;
    }
    setSelectedId(null);
  };

  // --- Export / Print / Queue / Decor ---
  const ensureCommittedPhotos = async (): Promise<ReceiptPhotoItem[]> => {
    if (isCropping && selectedPhoto) {
      setIsCropping(false);
      await commitCropAndFrame(
        selectedPhoto.id,
        draftCropRef.current,
        selectedPhoto.polaroid,
        false
      );
    }
    return photosRef.current;
  };

  const handlePreview = async () => {
    if (photos.length === 0) return;
    setIsBusy(true);
    try {
      const current = await ensureCommittedPhotos();
      const res = await compositeReceiptToDataUrl(current, receiptHeightRef.current);
      onPreview({
        title: current.length === 1 ? current[0].name : `Колаж (${current.length} фото)`,
        dataUrl: res.dataUrl,
        kind: 'photo',
        suggestedMode: 'fast',
      });
    } catch {
      showFeedback('error', 'Не вдалося підготувати чек до друку.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddToBatch = async () => {
    if (photos.length === 0) return;
    setIsBusy(true);
    try {
      const current = await ensureCommittedPhotos();
      const res = await compositeReceiptToDataUrl(current, receiptHeightRef.current);
      const name = current.length === 1 ? current[0].name : `Колаж (${current.length} фото)`;
      const added = onAddToBatch({
        name,
        kind: 'photo',
        dataUrl: res.dataUrl,
        width: res.width,
        height: res.height,
        copies: 1,
      });
      if (!added.allowed) {
        showFeedback('warn', added.reason ?? 'Не вдалося додати в чергу.');
      } else {
        showFeedback('ok', `«${name}» додано в чергу.`);
      }
    } catch {
      showFeedback('error', 'Не вдалося додати в чергу.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleOpenDecor = async () => {
    if (photos.length === 0) return;
    setIsBusy(true);
    try {
      const current = await ensureCommittedPhotos();
      const res = await compositeReceiptToDataUrl(current, receiptHeightRef.current);
      onOpenInStudio({
        id: `photo-${Date.now()}`,
        source: 'photo',
        dataUrl: res.dataUrl,
        width: res.width,
        height: res.height,
        adjustments: { ...DEFAULT_PHOTO_ADJUSTMENTS },
        frame: 'none',
      });
    } catch {
      showFeedback('error', 'Не вдалося відкрити оформлення.');
    } finally {
      setIsBusy(false);
    }
  };

  const heightMm = Math.round(receiptHeight / DOTS_PER_MM);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 p-3 sm:p-4 lg:p-5">
      {/* Hidden pickers */}
      <input
        ref={addPhotoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void addFilesToReceipt(e.target.files);
          }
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
          if (e.target.files && e.target.files.length > 0) {
            void addFilesToReceipt(e.target.files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={multiBatchInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void loadMultipleForBatch(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Feedback */}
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

      {photos.length === 0 ? (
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
              if (e.dataTransfer.files.length > 0) {
                void addFilesToReceipt(e.dataTransfer.files);
              }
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
              Можна обрати 1 або кілька фото на один чек
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => addPhotoInputRef.current?.click()}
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
            disabled={isBusy}
            onClick={() => multiBatchInputRef.current?.click()}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            <Images className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            Кілька фото окремо в чергу
          </button>
        </div>
      ) : (
        <div
          className="flex flex-col overflow-hidden rounded-2xl border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Top Bar: Receipt Size (- / mm / +) + Add Photo to Receipt + Clear */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setReceiptHeight((h) => clamp(h - 80, MIN_RECEIPT_HEIGHT, MAX_RECEIPT_HEIGHT))
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
                aria-label="Зменшити довжину чека"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span
                className="font-mono-num rounded-md border px-2 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                48 × {heightMm} мм
              </span>
              <button
                type="button"
                onClick={() =>
                  setReceiptHeight((h) => clamp(h + 80, MIN_RECEIPT_HEIGHT, MAX_RECEIPT_HEIGHT))
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
                aria-label="Збільшити довжину чека"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => addPhotoInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                Фото
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex h-8 w-8 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
                aria-label="Додати з камери"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhotos([]);
                  setSelectedId(null);
                  setIsCropping(false);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--danger)',
                }}
                aria-label="Очистити чек"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Live 60fps Physical Receipt Workspace */}
          <div
            onPointerDown={handleWorkspaceBackgroundTap}
            className="workspace-grid relative flex min-h-[300px] flex-col items-center px-5 pb-7 pt-4"
          >
            {/* Floating Top Toolbar for Selected Photo: Crop, Mirror H, Mirror V, Invert, Fit & Center, Delete */}
            {selectedPhoto ? (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="mb-3 flex items-center gap-1 rounded-full border p-1 shadow-sm"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <button
                  type="button"
                  onClick={() => void toggleCropMode()}
                  className="flex h-8 items-center justify-center gap-1 rounded-full px-2.5 text-xs font-semibold"
                  style={{
                    backgroundColor: isCropping ? 'var(--accent)' : 'transparent',
                    color: isCropping ? '#FFFFFF' : 'var(--ink)',
                  }}
                  title="Кадрувати кутами"
                  aria-label="Кадрувати"
                >
                  {isCropping ? <Check className="h-4 w-4" /> : <Crop className="h-4 w-4" />}
                  {isCropping && <span>Готово</span>}
                </button>

                <div className="mx-0.5 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

                <button
                  type="button"
                  onClick={() => patchSelectedItem({ flipX: !selectedPhoto.flipX })}
                  className="flex h-8 w-8 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: selectedPhoto.flipX ? 'var(--accent-soft)' : 'transparent',
                    color: selectedPhoto.flipX ? 'var(--accent)' : 'var(--ink)',
                  }}
                  aria-label="Дзеркало по горизонталі"
                >
                  <FlipHorizontal2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => patchSelectedItem({ flipY: !selectedPhoto.flipY })}
                  className="flex h-8 w-8 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: selectedPhoto.flipY ? 'var(--accent-soft)' : 'transparent',
                    color: selectedPhoto.flipY ? 'var(--accent)' : 'var(--ink)',
                  }}
                  aria-label="Дзеркало по вертикалі"
                >
                  <FlipVertical2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void updateSelectedAdjustments({
                      invert: !selectedPhoto.adjustments.invert,
                    })
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: selectedPhoto.adjustments.invert
                      ? 'var(--ink)'
                      : 'transparent',
                    color: selectedPhoto.adjustments.invert ? 'var(--surface)' : 'var(--ink)',
                  }}
                  aria-label="Інверсія"
                >
                  <SunMedium className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleFitButton()}
                  className="flex h-8 w-8 items-center justify-center rounded-full"
                  style={{ color: 'var(--ink)' }}
                  title="Вписати по центру"
                  aria-label="Вписати по центру"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>

                <div className="mx-0.5 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

                <button
                  type="button"
                  onClick={deleteSelectedPhoto}
                  className="flex h-8 w-8 items-center justify-center rounded-full"
                  style={{ color: 'var(--danger)' }}
                  aria-label="Видалити"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="mb-3 flex h-10 items-center text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                Торкніться фото, щоб рухати, кадрувати або тягнути кути
              </div>
            )}

            {/* Quick Crop Ratio / Polaroid Pills (shown when cropping OR always 1 tap away) */}
            {selectedPhoto && isCropping && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="mb-3 flex flex-wrap items-center justify-center gap-1.5"
              >
                {ASPECT_OPTIONS.map((opt) => {
                  const active = opt.id === 'polaroid' && selectedPhoto.polaroid;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void handleAspectPresetClick(opt.id)}
                      className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold"
                      style={{
                        backgroundColor: active ? 'var(--ink)' : 'var(--surface)',
                        borderColor: active ? 'var(--ink)' : 'var(--border-strong)',
                        color: active ? 'var(--surface)' : 'var(--ink)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Physical Thermal Paper Receipt */}
            <div className="relative w-full max-w-[276px] sm:max-w-[300px]">
              <div
                ref={receiptRef}
                className="thermal-paper relative w-full select-none"
                style={{
                  aspectRatio: `${CANVAS_WIDTH} / ${receiptHeight}`,
                  backgroundColor: '#FFFFFF',
                }}
              >
                {/* Clipped paper layer: photos crop cleanly to physical 48mm paper edges */}
                <div className="absolute inset-0 overflow-hidden">
                  {photos.map((item) => {
                    const isSel = item.id === selectedId;
                    const croppingThis = isSel && isCropping;
                    const displayH = croppingThis
                      ? Math.max(48, Math.round(item.width / item.sourceAspect))
                      : item.height;

                    return (
                      <div
                        key={item.id}
                        onClick={(e) => handlePhotoClick(item.id, e)}
                        onPointerDown={(e) => handlePhotoPointerDown(item.id, e)}
                        onPointerMove={handlePhotoPointerMove}
                        onPointerUp={handlePhotoPointerUp}
                        onPointerCancel={handlePhotoPointerUp}
                        className="absolute"
                        style={{
                          left: `${(item.x / CANVAS_WIDTH) * 100}%`,
                          top: `${(item.y / receiptHeight) * 100}%`,
                          width: `${(item.width / CANVAS_WIDTH) * 100}%`,
                          height: `${(displayH / receiptHeight) * 100}%`,
                          transform: `translate(-50%, -50%) rotate(${item.rotate}deg)`,
                          touchAction: isSel && !croppingThis ? 'none' : 'pan-y',
                          cursor: croppingThis ? 'default' : isSel ? 'grab' : 'pointer',
                        }}
                      >
                        <img
                          src={croppingThis ? item.toneUrl : item.processedUrl}
                          alt={item.name}
                          draggable={false}
                          className="pointer-events-none block h-full w-full object-fill"
                          style={{
                            transform: `scale(${item.flipX ? -1 : 1}, ${item.flipY ? -1 : 1})`,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Unclipped overlay: EITHER Interactive Crop Box OR Transform Handles */}
                {selectedPhoto &&
                  (isCropping ? (
                    (() => {
                      const uncroppedH = Math.max(
                        48,
                        Math.round(selectedPhoto.width / selectedPhoto.sourceAspect)
                      );
                      // Mirror visual crop rect if photo is flipped so corners match user's finger
                      const visX = selectedPhoto.flipX
                        ? 1 - draftCrop.x - draftCrop.w
                        : draftCrop.x;
                      const visY = selectedPhoto.flipY
                        ? 1 - draftCrop.y - draftCrop.h
                        : draftCrop.y;

                      return (
                        <div
                          onPointerDown={(e) => e.stopPropagation()}
                          className="pointer-events-none absolute z-20"
                          style={{
                            left: `${(selectedPhoto.x / CANVAS_WIDTH) * 100}%`,
                            top: `${(selectedPhoto.y / receiptHeight) * 100}%`,
                            width: `${(selectedPhoto.width / CANVAS_WIDTH) * 100}%`,
                            height: `${(uncroppedH / receiptHeight) * 100}%`,
                            transform: `translate(-50%, -50%) rotate(${selectedPhoto.rotate}deg)`,
                          }}
                        >
                          {/* Darkened outside-crop masks */}
                          <div
                            className="absolute left-0 right-0 top-0 bg-black/55"
                            style={{ height: `${visY * 100}%` }}
                          />
                          <div
                            className="absolute bottom-0 left-0 right-0 bg-black/55"
                            style={{ height: `${(1 - visY - draftCrop.h) * 100}%` }}
                          />
                          <div
                            className="absolute left-0 bg-black/55"
                            style={{
                              top: `${visY * 100}%`,
                              height: `${draftCrop.h * 100}%`,
                              width: `${visX * 100}%`,
                            }}
                          />
                          <div
                            className="absolute right-0 bg-black/55"
                            style={{
                              top: `${visY * 100}%`,
                              height: `${draftCrop.h * 100}%`,
                              width: `${(1 - visX - draftCrop.w) * 100}%`,
                            }}
                          />

                          {/* Active Crop Frame + 4 Draggable Crop Corners */}
                          <div
                            className="absolute"
                            style={{
                              left: `${visX * 100}%`,
                              top: `${visY * 100}%`,
                              width: `${draftCrop.w * 100}%`,
                              height: `${draftCrop.h * 100}%`,
                              border: '2px solid #FFFFFF',
                              boxShadow: '0 0 0 1px var(--accent)',
                            }}
                          >
                            {/* Subtle rule-of-thirds grid */}
                            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-35">
                              {Array.from({ length: 9 }).map((_, idx) => (
                                <div key={idx} className="border border-white/60" />
                              ))}
                            </div>

                            {(
                              [
                                {
                                  corner: (selectedPhoto.flipX
                                    ? selectedPhoto.flipY
                                      ? 'se'
                                      : 'ne'
                                    : selectedPhoto.flipY
                                    ? 'sw'
                                    : 'nw') as CropCorner,
                                  pos: '-left-4 -top-4',
                                  borderCls: 'border-l-[3px] border-t-[3px]',
                                },
                                {
                                  corner: (selectedPhoto.flipX
                                    ? selectedPhoto.flipY
                                      ? 'sw'
                                      : 'nw'
                                    : selectedPhoto.flipY
                                    ? 'se'
                                    : 'ne') as CropCorner,
                                  pos: '-right-4 -top-4',
                                  borderCls: 'border-r-[3px] border-t-[3px]',
                                },
                                {
                                  corner: (selectedPhoto.flipX
                                    ? selectedPhoto.flipY
                                      ? 'ne'
                                      : 'se'
                                    : selectedPhoto.flipY
                                    ? 'nw'
                                    : 'sw') as CropCorner,
                                  pos: '-left-4 -bottom-4',
                                  borderCls: 'border-l-[3px] border-b-[3px]',
                                },
                                {
                                  corner: (selectedPhoto.flipX
                                    ? selectedPhoto.flipY
                                      ? 'nw'
                                      : 'sw'
                                    : selectedPhoto.flipY
                                    ? 'ne'
                                    : 'se') as CropCorner,
                                  pos: '-right-4 -bottom-4',
                                  borderCls: 'border-r-[3px] border-b-[3px]',
                                },
                              ] as const
                            ).map((h) => (
                              <button
                                key={h.pos}
                                type="button"
                                onPointerDown={(e) => startCropCornerDrag(h.corner, e)}
                                onPointerMove={handleCropCornerMove}
                                onPointerUp={handleCropCornerUp}
                                onPointerCancel={handleCropCornerUp}
                                aria-label="Кадрувати кут"
                                className={`pointer-events-auto absolute ${h.pos} flex h-9 w-9 items-center justify-center`}
                                style={{ touchAction: 'none' }}
                              >
                                <span
                                  className={`h-4 w-4 ${h.borderCls}`}
                                  style={{
                                    borderColor: 'var(--accent)',
                                    backgroundColor: 'rgba(255,255,255,0.9)',
                                  }}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <div
                      className="pointer-events-none absolute z-20"
                      style={{
                        left: `${(selectedPhoto.x / CANVAS_WIDTH) * 100}%`,
                        top: `${(selectedPhoto.y / receiptHeight) * 100}%`,
                        width: `${(selectedPhoto.width / CANVAS_WIDTH) * 100}%`,
                        height: `${(selectedPhoto.height / receiptHeight) * 100}%`,
                        transform: `translate(-50%, -50%) rotate(${selectedPhoto.rotate}deg)`,
                        border: '2px solid var(--accent)',
                      }}
                    >
                      {/* Top Rotate Knob */}
                      <button
                        type="button"
                        onPointerDown={(e) => startRotateKnob(selectedPhoto.id, e)}
                        onPointerMove={handlePhotoPointerMove}
                        onPointerUp={handlePhotoPointerUp}
                        onPointerCancel={handlePhotoPointerUp}
                        aria-label="Повернути"
                        className="pointer-events-auto absolute -top-8 left-1/2 flex h-8 w-8 -translate-x-1/2 items-center justify-center"
                        style={{ touchAction: 'none' }}
                      >
                        <span
                          className="flex h-5 w-5 items-center justify-center rounded-full border-2 shadow"
                          style={{
                            backgroundColor: 'var(--surface)',
                            borderColor: 'var(--accent)',
                            color: 'var(--accent)',
                          }}
                        >
                          <RotateCw className="h-2.5 w-2.5" />
                        </span>
                      </button>

                      {/* 4 Touch-Friendly Corner Resize Handles */}
                      {[
                        '-left-4 -top-4',
                        '-right-4 -top-4',
                        '-left-4 -bottom-4',
                        '-right-4 -bottom-4',
                      ].map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onPointerDown={(e) => startCornerResize(selectedPhoto.id, e)}
                          onPointerMove={handlePhotoPointerMove}
                          onPointerUp={handlePhotoPointerUp}
                          onPointerCancel={handlePhotoPointerUp}
                          aria-label="Змінити розмір"
                          className={`pointer-events-auto absolute ${pos} flex h-8 w-8 items-center justify-center`}
                          style={{ touchAction: 'none' }}
                        >
                          <span
                            className="h-4 w-4 rounded-full border-2 shadow"
                            style={{
                              backgroundColor: 'var(--accent)',
                              borderColor: '#FFFFFF',
                            }}
                          />
                        </button>
                      ))}
                    </div>
                  ))}
              </div>

              {/* Draggable Bottom Handle to Resize the Receipt Length Live */}
              <div
                onPointerDown={handleReceiptResizeDown}
                onPointerMove={handleReceiptResizeMove}
                onPointerUp={handleReceiptResizeUp}
                onPointerCancel={handleReceiptResizeUp}
                className="mt-1 flex h-8 w-full cursor-ns-resize items-center justify-center gap-1.5 rounded-b-xl border border-t-0 select-none"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-secondary)',
                  touchAction: 'none',
                }}
              >
                <GripHorizontal className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span className="text-[11px] font-semibold">
                  Потягни довжину чека ({heightMm} мм)
                </span>
              </div>
            </div>

            {/* Bottom Rotation Slider (when photo selected & not cropping) */}
            {selectedPhoto && !isCropping && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="mt-3 flex w-full max-w-[300px] items-center gap-2 rounded-xl border px-3 py-2 text-[11px]"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                <span className="shrink-0 font-medium" style={{ color: 'var(--ink-secondary)' }}>
                  Кут
                </span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={selectedPhoto.rotate}
                  onChange={(e) => {
                    const snapped = snapAngle(Number(e.target.value));
                    setIsSnapped(snapped.snapped);
                    patchSelectedItem({ rotate: snapped.value });
                  }}
                  className="dino-slider flex-1"
                  aria-label="Поворот фото"
                />
                <span
                  className="font-mono-num w-10 text-right font-bold"
                  style={{ color: isSnapped ? 'var(--accent)' : 'var(--ink)' }}
                >
                  {selectedPhoto.rotate}°
                </span>
              </div>
            )}
          </div>

          {/* Presets Row (applies to selected photo) */}
          {selectedPhoto && (
            <div
              className="flex items-center gap-1.5 border-t px-3 py-2"
              style={{ borderColor: 'var(--border)' }}
            >
              {PHOTO_PRESETS.map((p) => {
                const active = selectedPhoto.presetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void updateSelectedAdjustments(p.patch, p.id)}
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
          )}

          {/* Compact Tool Icons: Polaroid (1-tap fit), + Photo, Decor */}
          <div
            className="grid grid-cols-3 gap-1.5 border-t px-3 py-2"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
          >
            <button
              type="button"
              disabled={!selectedPhoto}
              onClick={() => void handleAspectPresetClick('polaroid')}
              className="flex flex-col items-center gap-0.5 rounded-xl border py-2 text-[11px] font-semibold disabled:opacity-40"
              style={{
                backgroundColor: selectedPhoto?.polaroid ? 'var(--accent-soft)' : 'var(--surface)',
                borderColor: selectedPhoto?.polaroid ? 'var(--accent)' : 'var(--border)',
                color: selectedPhoto?.polaroid ? 'var(--accent)' : 'var(--ink)',
              }}
            >
              <Crop className="h-4 w-4" />
              <span>Polaroid</span>
            </button>

            <button
              type="button"
              onClick={() => addPhotoInputRef.current?.click()}
              className="flex flex-col items-center gap-0.5 rounded-xl border py-2 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              <ImagePlus className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>+ Ще фото</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleOpenDecor()}
              className="flex flex-col items-center gap-0.5 rounded-xl border py-2 text-[11px] font-semibold disabled:opacity-40"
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

          {/* Collapsible Tone & Sharpness */}
          {selectedPhoto && (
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
                <div
                  className="space-y-3 border-t px-3.5 pb-3.5 pt-2.5 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span style={{ color: 'var(--ink-secondary)' }}>Яскравість</span>
                      <span className="font-mono-num font-semibold">
                        {selectedPhoto.adjustments.brightness}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={selectedPhoto.adjustments.brightness}
                      onChange={(e) =>
                        void updateSelectedAdjustments(
                          { brightness: Number(e.target.value) },
                          'custom'
                        )
                      }
                      className="dino-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span style={{ color: 'var(--ink-secondary)' }}>Контраст</span>
                      <span className="font-mono-num font-semibold">
                        {selectedPhoto.adjustments.contrast}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={selectedPhoto.adjustments.contrast}
                      onChange={(e) =>
                        void updateSelectedAdjustments(
                          { contrast: Number(e.target.value) },
                          'custom'
                        )
                      }
                      className="dino-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span style={{ color: 'var(--ink-secondary)' }}>Гамма</span>
                      <span className="font-mono-num font-semibold">
                        {selectedPhoto.adjustments.gamma.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={selectedPhoto.adjustments.gamma}
                      onChange={(e) =>
                        void updateSelectedAdjustments(
                          { gamma: Number(e.target.value) },
                          'custom'
                        )
                      }
                      className="dino-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span style={{ color: 'var(--ink-secondary)' }}>Різкість</span>
                      <span className="font-mono-num font-semibold">
                        {selectedPhoto.adjustments.sharpen}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={selectedPhoto.adjustments.sharpen}
                      onChange={(e) =>
                        void updateSelectedAdjustments(
                          { sharpen: Number(e.target.value) },
                          'custom'
                        )
                      }
                      className="dino-slider w-full"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void updateSelectedAdjustments(
                        { brightness: 0, contrast: 10, gamma: 1.1, sharpen: 15 },
                        'sharp'
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium"
                    style={{ color: 'var(--accent)' }}
                  >
                    <RotateCcw className="h-3 w-3" />
                    Скинути тон
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Primary Print & Batch Bar */}
          <div
            className="flex gap-2 border-t p-3"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handlePreview()}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Printer className="h-4 w-4" />
              Прев’ю та друк
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleAddToBatch()}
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
