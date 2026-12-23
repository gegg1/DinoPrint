import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bold,
  Camera,
  Circle,
  Copy,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Frame,
  ImagePlus,
  Italic,
  Layers,
  ListPlus,
  Minus,
  MousePointer2,
  Move,
  PenTool,
  Plus,
  Printer,
  Redo2,
  RotateCw,
  Shapes,
  Smile,
  Square,
  SunMedium,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import type { PreviewRequest } from '../types/app';
import type { BatchItem } from '../types/batch';
import {
  AVAILABLE_FONTS,
  DEFAULT_PHOTO_ADJUSTMENTS,
  type CanvasDocument,
  type CanvasLayer,
  type DrawStrokeLayer,
  type EditorIncomingPayload,
  type FontFamilyId,
  type FrameStyle,
  type PhotoAdjustments,
  type ShapeKind,
  type ShapeLayer,
  type StickerCategory,
  type StickerLayer,
  type TextLayer,
} from '../types/editor';
import {
  STICKER_CATALOG,
  STICKER_CATEGORIES,
  getStickerById,
  stickerToDataUrl,
} from '../stickers/catalog';
import {
  CANVAS_WIDTH,
  DOTS_PER_MM,
  FRAME_STYLES,
  computeDocumentHeightForPhoto,
  createDefaultDocument,
  getSelectionHandles,
  hitTestLayer,
  loadImage,
  renderDocumentToCanvas,
  renderDocumentToDataUrl,
  renderSelectionOverlay,
} from '../editor/renderDocument';

export interface StudioTabProps {
  incomingPayload: EditorIncomingPayload | null;
  onConsumePayload: () => void;
  onPreview: (req: PreviewRequest) => void;
  onAddToBatch: (
    item: Omit<BatchItem, 'id' | 'addedAt'>
  ) => { allowed: boolean; reason?: string };
}

type ToolTab = 'text' | 'photo' | 'frames' | 'stickers' | 'shapes' | 'draw' | 'layers';
type InteractionMode = 'select' | 'draw' | 'shape';

const MAX_HISTORY = 40;
const BRUSH_SIZES = [3, 6, 12, 20];
const SHAPE_OPTIONS: { id: ShapeKind; label: string; icon: typeof Circle }[] = [
  { id: 'circle', label: 'Коло', icon: Circle },
  { id: 'ellipse', label: 'Овал', icon: Circle },
  { id: 'rect', label: 'Рамка', icon: Square },
  { id: 'rounded_rect', label: 'Заокругл.', icon: Square },
  { id: 'arrow', label: 'Стрілка', icon: ArrowUpRight },
  { id: 'underline', label: 'Лінія', icon: Minus },
];

const TOOL_TABS: { id: ToolTab; label: string; icon: typeof Type }[] = [
  { id: 'text', label: 'Текст', icon: Type },
  { id: 'photo', label: 'Фото', icon: ImagePlus },
  { id: 'frames', label: 'Рамки', icon: Frame },
  { id: 'stickers', label: 'Стікери', icon: Smile },
  { id: 'shapes', label: 'Обвести', icon: Shapes },
  { id: 'draw', label: 'Малювати', icon: PenTool },
  { id: 'layers', label: 'Шари', icon: Layers },
];

const ASPECT_OPTIONS: { id: PhotoAdjustments['cropAspect']; label: string }[] = [
  { id: 'original', label: 'Оригінал' },
  { id: '1:1', label: '1:1' },
  { id: '3:4', label: '3:4' },
  { id: '4:3', label: '4:3' },
  { id: 'polaroid', label: 'Polaroid' },
];

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function getLayerDisplayLabel(layer: CanvasLayer): string {
  switch (layer.type) {
    case 'text': {
      const clean = layer.text.replace(/\s+/g, ' ').trim();
      return clean ? `«${clean.slice(0, 22)}${clean.length > 22 ? '…' : ''}»` : 'Порожній текст';
    }
    case 'sticker':
      return getStickerById(layer.stickerId)?.name ?? 'Стікер';
    case 'shape': {
      const found = SHAPE_OPTIONS.find((s) => s.id === layer.kind);
      return found ? found.label : 'Фігура';
    }
    case 'draw':
      return layer.color === '#FFFFFF' ? 'Гумка' : 'Малюнок';
  }
}

function cloneDoc(doc: CanvasDocument): CanvasDocument {
  return {
    ...doc,
    basePhoto: doc.basePhoto
      ? { ...doc.basePhoto, adjustments: { ...doc.basePhoto.adjustments } }
      : null,
    layers: doc.layers.map((l) => {
      if (l.type === 'draw') {
        return { ...l, points: l.points.map((p) => ({ ...p })) };
      }
      return { ...l };
    }),
  };
}

function FrameThumb({ frame }: { frame: FrameStyle }) {
  return (
    <div className="relative h-11 w-10 rounded-[2px] bg-[#FAF9F5] border border-black/15 overflow-hidden">
      {frame === 'thin' && (
        <div className="absolute inset-1 border-[1.5px] border-black" />
      )}
      {frame === 'double' && (
        <>
          <div className="absolute inset-1 border-[2px] border-black" />
          <div className="absolute inset-[7px] border border-black" />
        </>
      )}
      {frame === 'polaroid' && (
        <>
          <div className="absolute inset-0 border border-black" />
          <div className="absolute top-1 left-1 right-1 bottom-3 border border-black bg-black/10" />
          <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-3 h-[1.5px] bg-black" />
        </>
      )}
      {frame === 'film' && (
        <>
          <div className="absolute inset-y-0 left-0 w-2 bg-black flex flex-col items-center justify-around py-1">
            <span className="w-1 h-1.5 rounded-[1px] bg-white" />
            <span className="w-1 h-1.5 rounded-[1px] bg-white" />
            <span className="w-1 h-1.5 rounded-[1px] bg-white" />
          </div>
          <div className="absolute inset-y-0 right-0 w-2 bg-black flex flex-col items-center justify-around py-1">
            <span className="w-1 h-1.5 rounded-[1px] bg-white" />
            <span className="w-1 h-1.5 rounded-[1px] bg-white" />
            <span className="w-1 h-1.5 rounded-[1px] bg-white" />
          </div>
          <div className="absolute inset-x-2 inset-y-[3px] border border-black" />
        </>
      )}
      {frame === 'dashed' && (
        <div className="absolute inset-1 rounded-[3px] border-[1.5px] border-dashed border-black" />
      )}
      {frame === 'corners' && (
        <>
          <span className="absolute top-1 left-1 w-2.5 h-2.5 border-t-2 border-l-2 border-black" />
          <span className="absolute top-1 right-1 w-2.5 h-2.5 border-t-2 border-r-2 border-black" />
          <span className="absolute bottom-1 left-1 w-2.5 h-2.5 border-b-2 border-l-2 border-black" />
          <span className="absolute bottom-1 right-1 w-2.5 h-2.5 border-b-2 border-r-2 border-black" />
        </>
      )}
      {frame === 'stamp' && (
        <>
          <div className="absolute inset-[5px] border border-dashed border-black" />
          <div className="absolute inset-[7px] border border-black" />
          <div className="absolute top-0 inset-x-0 flex justify-around">
            <span className="w-1 h-1 rounded-full bg-black -translate-y-0.5" />
            <span className="w-1 h-1 rounded-full bg-black -translate-y-0.5" />
            <span className="w-1 h-1 rounded-full bg-black -translate-y-0.5" />
          </div>
          <div className="absolute bottom-0 inset-x-0 flex justify-around">
            <span className="w-1 h-1 rounded-full bg-black translate-y-0.5" />
            <span className="w-1 h-1 rounded-full bg-black translate-y-0.5" />
            <span className="w-1 h-1 rounded-full bg-black translate-y-0.5" />
          </div>
        </>
      )}
      {frame === 'none' && (
        <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-black/30">
          —
        </div>
      )}
    </div>
  );
}

interface DragSession {
  kind: 'move' | 'resize' | 'rotate' | 'draw' | 'shape';
  layerId?: string;
  startX: number;
  startY: number;
  pointerId: number;
  snapshotBefore: CanvasDocument;
  origLayer?: CanvasLayer;
  origCenter?: { cx: number; cy: number };
  origDist?: number;
  origSize?: number;
  origFontSize?: number;
  origWidth?: number;
  didMutate: boolean;
}

export function StudioTab({
  incomingPayload,
  onConsumePayload,
  onPreview,
  onAddToBatch,
}: StudioTabProps) {
  const [doc, setDoc] = useState<CanvasDocument>(() => createDefaultDocument());
  const [past, setPast] = useState<CanvasDocument[]>([]);
  const [future, setFuture] = useState<CanvasDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>('welcome-text');
  const [activeTab, setActiveTab] = useState<ToolTab>('text');
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('select');

  // Brush / Shape tool settings
  const [brushColor, setBrushColor] = useState<'#000000' | '#666666' | '#FFFFFF'>('#000000');
  const [brushSize, setBrushSize] = useState<number>(6);
  const [shapeKind, setShapeKind] = useState<ShapeKind>('circle');
  const [shapeWidth, setShapeWidth] = useState<number>(4);
  const [shapeDashed, setShapeDashed] = useState<boolean>(false);
  const [shapeColor, setShapeColor] = useState<'#000000' | '#FFFFFF'>('#000000');

  // Stickers filter
  const [stickerCat, setStickerCat] = useState<StickerCategory | 'all'>('all');

  // Clear confirm state
  const [confirmClear, setConfirmClear] = useState(false);

  // Toast/banner feedback
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const liveDrawRef = useRef<DrawStrokeLayer | null>(null);
  const liveShapeRef = useRef<ShapeLayer | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const renderTokenRef = useRef(0);
  const docRef = useRef<CanvasDocument>(doc);
  docRef.current = doc;

  const showFeedback = useCallback((type: 'ok' | 'warn' | 'error', text: string) => {
    setFeedback({ type, text });
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // History helpers
  const commitDoc = useCallback(
    (updater: (prev: CanvasDocument) => CanvasDocument, pushUndo = true) => {
      setDoc((prev) => {
        if (pushUndo) {
          setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), cloneDoc(prev)]);
          setFuture([]);
        }
        return updater(prev);
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setFuture((f) => [cloneDoc(doc), ...f.slice(0, MAX_HISTORY - 1)]);
      setDoc(previous);
      setSelectedId((sel) =>
        sel && previous.layers.some((l) => l.id === sel) ? sel : null
      );
      return prevPast.slice(0, -1);
    });
  }, [doc]);

  const handleRedo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), cloneDoc(doc)]);
      setDoc(next);
      setSelectedId((sel) =>
        sel && next.layers.some((l) => l.id === sel) ? sel : null
      );
      return prevFuture.slice(1);
    });
  }, [doc]);

  // Switch interaction mode automatically when changing tool tabs
  const selectToolTab = (tab: ToolTab) => {
    setActiveTab(tab);
    setConfirmClear(false);
    if (tab === 'draw') {
      setInteractionMode('draw');
    } else if (tab === 'shapes') {
      setInteractionMode('shape');
    } else {
      setInteractionMode('select');
    }
  };

  // Consume incomingPayload from PhotoTab / TodoTab / StickersTab
  useEffect(() => {
    if (!incomingPayload) return;

    const payload = incomingPayload;
    const neutralAdj: PhotoAdjustments = {
      ...DEFAULT_PHOTO_ADJUSTMENTS,
      contrast: 0,
      gamma: 1.0,
      sharpen: 0,
    };
    const nextAdj = payload.adjustments
      ? { ...payload.adjustments }
      : payload.source === 'photo'
      ? { ...DEFAULT_PHOTO_ADJUSTMENTS }
      : neutralAdj;
    const nextFrame: FrameStyle = payload.frame ?? 'none';
    const nextHeight = computeDocumentHeightForPhoto(
      { naturalWidth: payload.width, naturalHeight: payload.height },
      nextAdj,
      nextFrame
    );

    setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), cloneDoc(docRef.current)]);
    setFuture([]);
    setDoc({
      width: CANVAS_WIDTH,
      height: nextHeight,
      autoHeight: true,
      background: '#FFFFFF',
      frame: nextFrame,
      basePhoto: {
        src: payload.dataUrl,
        naturalWidth: payload.width,
        naturalHeight: payload.height,
        adjustments: nextAdj,
      },
      layers: [],
    });
    setSelectedId(null);
    setActiveTab(payload.source === 'photo' ? 'frames' : 'stickers');
    setInteractionMode('select');
    showFeedback(
      'ok',
      'Завантажено у редактор. Можна додати рамку, стікери або малювати. (Undo поверне попереднє)'
    );
    onConsumePayload();
  }, [incomingPayload, onConsumePayload, showFeedback]);

  // Paint visible canvas (base rendered doc + live overlay + active draw/shape preview)
  const paintDisplayCanvas = useCallback(
    (baseCanvas?: HTMLCanvasElement | null) => {
      const display = canvasRef.current;
      const base = baseCanvas ?? baseCanvasRef.current;
      if (!display || !base) return;
      if (display.width !== base.width || display.height !== base.height) {
        display.width = base.width;
        display.height = base.height;
      }
      const ctx = display.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, display.width, display.height);
      ctx.drawImage(base, 0, 0);

      // Live shape preview during drag
      if (liveShapeRef.current) {
        const s = liveShapeRef.current;
        const minX = Math.min(s.x, s.x2);
        const minY = Math.min(s.y, s.y2);
        const w = Math.abs(s.x2 - s.x);
        const h = Math.abs(s.y2 - s.y);
        const cx = (s.x + s.x2) / 2;
        const cy = (s.y + s.y2) / 2;

        ctx.save();
        ctx.strokeStyle = s.color;
        ctx.fillStyle = s.color;
        ctx.lineWidth = s.strokeWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (s.dashed) {
          ctx.setLineDash([
            Math.max(8, s.strokeWidth * 2.2),
            Math.max(6, s.strokeWidth * 1.4),
          ]);
        }
        if (s.kind === 'circle') {
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(4, Math.min(w, h) / 2), 0, Math.PI * 2);
          ctx.stroke();
        } else if (s.kind === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(cx, cy, Math.max(4, w / 2), Math.max(4, h / 2), 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (s.kind === 'rect') {
          ctx.strokeRect(minX, minY, Math.max(4, w), Math.max(4, h));
        } else if (s.kind === 'rounded_rect') {
          const rw = Math.max(6, w);
          const rh = Math.max(6, h);
          const r = Math.min(20, rw / 4, rh / 4);
          ctx.beginPath();
          ctx.roundRect(minX, minY, rw, rh, r);
          ctx.stroke();
        } else if (s.kind === 'underline') {
          ctx.beginPath();
          ctx.moveTo(minX, cy);
          ctx.lineTo(minX + Math.max(8, w), cy);
          ctx.stroke();
        } else if (s.kind === 'arrow') {
          const angle = Math.atan2(s.y2 - s.y, s.x2 - s.x);
          const headLen = Math.max(14, s.strokeWidth * 3.4);
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(
            s.x2 - Math.cos(angle) * (headLen * 0.55),
            s.y2 - Math.sin(angle) * (headLen * 0.55)
          );
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(s.x2, s.y2);
          ctx.lineTo(
            s.x2 - headLen * Math.cos(angle - Math.PI / 6.5),
            s.y2 - headLen * Math.sin(angle - Math.PI / 6.5)
          );
          ctx.lineTo(
            s.x2 - headLen * Math.cos(angle + Math.PI / 6.5),
            s.y2 - headLen * Math.sin(angle + Math.PI / 6.5)
          );
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Live freehand draw preview
      if (liveDrawRef.current && liveDrawRef.current.points.length > 0) {
        const pts = liveDrawRef.current.points;
        ctx.save();
        ctx.strokeStyle = liveDrawRef.current.color;
        ctx.fillStyle = liveDrawRef.current.color;
        ctx.lineWidth = liveDrawRef.current.strokeWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, liveDrawRef.current.strokeWidth / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i].x + pts[i + 1].x) / 2;
            const my = (pts[i].y + pts[i + 1].y) / 2;
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last.x, last.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Selection overlay on top
      if (selectedId && interactionMode === 'select') {
        const selLayer = doc.layers.find((l) => l.id === selectedId);
        if (selLayer) {
          renderSelectionOverlay(ctx, selLayer);
        }
      }
    },
    [doc.layers, selectedId, interactionMode]
  );

  // Render document to offscreen canvas whenever doc changes
  useEffect(() => {
    const token = ++renderTokenRef.current;
    void renderDocumentToCanvas(doc).then((rendered) => {
      if (renderTokenRef.current !== token) return;
      baseCanvasRef.current = rendered;
      paintDisplayCanvas(rendered);
    });
  }, [doc, paintDisplayCanvas]);

  // Repaint overlay when selection or mode changes without re-rendering photo
  useEffect(() => {
    paintDisplayCanvas();
  }, [selectedId, interactionMode, paintDisplayCanvas]);

  // Coordinate helper: client pointer -> 384px canvas coords
  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = canvasRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / Math.max(1, rect.width);
    const scaleY = doc.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  // Pointer event handlers on interactive canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const { x, y } = getCanvasCoords(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (interactionMode === 'draw') {
      const stroke: DrawStrokeLayer = {
        id: makeId('draw'),
        type: 'draw',
        points: [{ x, y }],
        strokeWidth: brushSize,
        color: brushColor,
      };
      liveDrawRef.current = stroke;
      dragRef.current = {
        kind: 'draw',
        startX: x,
        startY: y,
        pointerId: e.pointerId,
        snapshotBefore: cloneDoc(doc),
        didMutate: true,
      };
      paintDisplayCanvas();
      return;
    }

    if (interactionMode === 'shape') {
      const shape: ShapeLayer = {
        id: makeId('shape'),
        type: 'shape',
        kind: shapeKind,
        x,
        y,
        x2: x,
        y2: y,
        strokeWidth: shapeWidth,
        dashed: shapeDashed,
        color: shapeColor,
      };
      liveShapeRef.current = shape;
      dragRef.current = {
        kind: 'shape',
        startX: x,
        startY: y,
        pointerId: e.pointerId,
        snapshotBefore: cloneDoc(doc),
        didMutate: false,
      };
      paintDisplayCanvas();
      return;
    }

    // Select mode: first check handles on currently selected layer
    if (selectedId) {
      const selLayer = doc.layers.find((l) => l.id === selectedId);
      if (selLayer) {
        const handles = getSelectionHandles(selLayer);
        if (
          handles.rotate &&
          Math.hypot(x - handles.rotate.x, y - handles.rotate.y) <= 18
        ) {
          const cx =
            selLayer.type === 'text' || selLayer.type === 'sticker' ? selLayer.x : 0;
          const cy =
            selLayer.type === 'text' || selLayer.type === 'sticker' ? selLayer.y : 0;
          dragRef.current = {
            kind: 'rotate',
            layerId: selLayer.id,
            startX: x,
            startY: y,
            pointerId: e.pointerId,
            snapshotBefore: cloneDoc(doc),
            origLayer: { ...selLayer },
            origCenter: { cx, cy },
            didMutate: false,
          };
          return;
        }
        if (
          handles.resize &&
          Math.hypot(x - handles.resize.x, y - handles.resize.y) <= 18
        ) {
          const cx =
            selLayer.type === 'text' || selLayer.type === 'sticker'
              ? selLayer.x
              : (selLayer.type === 'shape' ? (selLayer.x + selLayer.x2) / 2 : 0);
          const cy =
            selLayer.type === 'text' || selLayer.type === 'sticker'
              ? selLayer.y
              : (selLayer.type === 'shape' ? (selLayer.y + selLayer.y2) / 2 : 0);
          dragRef.current = {
            kind: 'resize',
            layerId: selLayer.id,
            startX: x,
            startY: y,
            pointerId: e.pointerId,
            snapshotBefore: cloneDoc(doc),
            origLayer: { ...selLayer },
            origCenter: { cx, cy },
            origDist: Math.max(12, Math.hypot(x - cx, y - cy)),
            origSize: selLayer.type === 'sticker' ? selLayer.size : undefined,
            origFontSize: selLayer.type === 'text' ? selLayer.fontSize : undefined,
            origWidth: selLayer.type === 'text' ? selLayer.width : undefined,
            didMutate: false,
          };
          return;
        }
      }
    }

    // Hit-test layers top-down
    const hit = hitTestLayer(doc, x, y);
    if (hit) {
      setSelectedId(hit.id);
      if (hit.type === 'text') setActiveTab('text');
      else if (hit.type === 'sticker') setActiveTab('stickers');

      dragRef.current = {
        kind: 'move',
        layerId: hit.id,
        startX: x,
        startY: y,
        pointerId: e.pointerId,
        snapshotBefore: cloneDoc(doc),
        origLayer:
          hit.type === 'draw'
            ? { ...hit, points: hit.points.map((p) => ({ ...p })) }
            : { ...hit },
        didMutate: false,
      };
    } else {
      setSelectedId(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    const { x, y } = getCanvasCoords(e);

    if (session.kind === 'draw' && liveDrawRef.current) {
      const pts = liveDrawRef.current.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(x - last.x, y - last.y) >= 2.2) {
        pts.push({ x, y });
        paintDisplayCanvas();
      }
      return;
    }

    if (session.kind === 'shape' && liveShapeRef.current) {
      liveShapeRef.current.x2 = x;
      liveShapeRef.current.y2 = y;
      session.didMutate = Math.hypot(x - session.startX, y - session.startY) >= 6;
      paintDisplayCanvas();
      return;
    }

    if (!session.layerId || !session.origLayer) return;
    const dx = x - session.startX;
    const dy = y - session.startY;
    if (Math.hypot(dx, dy) > 1) session.didMutate = true;

    if (session.kind === 'move') {
      const orig = session.origLayer;
      setDoc((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => {
          if (l.id !== session.layerId) return l;
          if (orig.type === 'text' && l.type === 'text') {
            return { ...l, x: Math.round(orig.x + dx), y: Math.round(orig.y + dy) };
          }
          if (orig.type === 'sticker' && l.type === 'sticker') {
            return { ...l, x: Math.round(orig.x + dx), y: Math.round(orig.y + dy) };
          }
          if (orig.type === 'shape' && l.type === 'shape') {
            return {
              ...l,
              x: Math.round(orig.x + dx),
              y: Math.round(orig.y + dy),
              x2: Math.round(orig.x2 + dx),
              y2: Math.round(orig.y2 + dy),
            };
          }
          if (orig.type === 'draw' && l.type === 'draw') {
            return {
              ...l,
              points: orig.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
            };
          }
          return l;
        }),
      }));
      return;
    }

    if (session.kind === 'rotate' && session.origCenter) {
      const angle =
        (Math.atan2(y - session.origCenter.cy, x - session.origCenter.cx) * 180) /
          Math.PI +
        90;
      const snapped = Math.abs(((angle + 360) % 90)) < 4 ? Math.round(angle / 90) * 90 : Math.round(angle);
      const normalized = ((snapped + 180) % 360 + 360) % 360 - 180;
      setDoc((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => {
          if (l.id !== session.layerId) return l;
          if (l.type === 'text' || l.type === 'sticker') {
            return { ...l, rotation: normalized };
          }
          return l;
        }),
      }));
      return;
    }

    if (session.kind === 'resize' && session.origCenter && session.origDist) {
      const dist = Math.max(10, Math.hypot(x - session.origCenter.cx, y - session.origCenter.cy));
      const scale = dist / session.origDist;
      setDoc((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => {
          if (l.id !== session.layerId) return l;
          if (l.type === 'sticker' && session.origSize) {
            return {
              ...l,
              size: Math.max(28, Math.min(340, Math.round(session.origSize * scale))),
            };
          }
          if (l.type === 'text' && session.origFontSize && session.origWidth) {
            return {
              ...l,
              fontSize: Math.max(14, Math.min(96, Math.round(session.origFontSize * scale))),
              width: Math.max(80, Math.min(372, Math.round(session.origWidth * scale))),
            };
          }
          if (l.type === 'shape') {
            return { ...l, x2: Math.round(x), y2: Math.round(y) };
          }
          return l;
        }),
      }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (session.kind === 'draw' && liveDrawRef.current) {
      const finished = liveDrawRef.current;
      liveDrawRef.current = null;
      if (finished.points.length > 0) {
        setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), session.snapshotBefore]);
        setFuture([]);
        setDoc((prev) => ({ ...prev, layers: [...prev.layers, finished] }));
      }
    } else if (session.kind === 'shape' && liveShapeRef.current) {
      const finished = liveShapeRef.current;
      liveShapeRef.current = null;
      if (session.didMutate) {
        setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), session.snapshotBefore]);
        setFuture([]);
        setDoc((prev) => ({ ...prev, layers: [...prev.layers, finished] }));
      } else {
        paintDisplayCanvas();
      }
    } else if (session.didMutate) {
      setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), session.snapshotBefore]);
      setFuture([]);
    }

    dragRef.current = null;
  };

  // Selected layer helpers
  const selectedLayer = useMemo(
    () => doc.layers.find((l) => l.id === selectedId) ?? null,
    [doc.layers, selectedId]
  );

  const selectedTextLayer = selectedLayer?.type === 'text' ? selectedLayer : null;
  const selectedStickerLayer = selectedLayer?.type === 'sticker' ? selectedLayer : null;
  const selectedShapeLayer = selectedLayer?.type === 'shape' ? selectedLayer : null;

  const updateLayer = useCallback(
    (id: string, patch: Partial<CanvasLayer>, pushUndo = false) => {
      commitDoc(
        (prev) => ({
          ...prev,
          layers: prev.layers.map((l) =>
            l.id === id ? ({ ...l, ...patch } as CanvasLayer) : l
          ),
        }),
        pushUndo
      );
    },
    [commitDoc]
  );

  const addTextLayer = () => {
    const textCount = doc.layers.filter((l) => l.type === 'text').length;
    const yOffset = Math.min(doc.height - 56, Math.max(56, doc.height / 2 + (textCount % 4) * 26 - 30));
    const newLayer: TextLayer = {
      id: makeId('text'),
      type: 'text',
      text: 'Новий текст',
      x: CANVAS_WIDTH / 2,
      y: Math.round(yOffset),
      width: 300,
      rotation: 0,
      fontFamily: 'Inter',
      fontSize: 28,
      bold: true,
      italic: false,
      align: 'center',
      badgeStyle: doc.basePhoto ? 'white_pill' : 'none',
      color: '#000000',
    };
    commitDoc((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedId(newLayer.id);
    setInteractionMode('select');
  };

  const addStickerLayer = (stickerId: string) => {
    const existingCount = doc.layers.filter((l) => l.type === 'sticker').length;
    const offset = ((existingCount % 4) - 1.5) * 18;
    const newLayer: StickerLayer = {
      id: makeId('sticker'),
      type: 'sticker',
      stickerId,
      x: Math.round(CANVAS_WIDTH / 2 + offset),
      y: Math.round(Math.max(64, Math.min(doc.height - 64, doc.height / 2 + offset))),
      size: 112,
      rotation: 0,
      invert: false,
    };
    commitDoc((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedId(newLayer.id);
    setInteractionMode('select');
  };

  const deleteLayerById = (id: string) => {
    commitDoc((prev) => ({
      ...prev,
      layers: prev.layers.filter((l) => l.id !== id),
    }));
    if (selectedId === id) setSelectedId(null);
  };

  const deleteLastLayer = () => {
    if (doc.layers.length === 0) return;
    const last = doc.layers[doc.layers.length - 1];
    deleteLayerById(last.id);
  };

  const duplicateLayer = (layer: CanvasLayer) => {
    const id = makeId(layer.type);
    let copy: CanvasLayer;
    if (layer.type === 'text') {
      copy = { ...layer, id, x: Math.min(350, layer.x + 14), y: Math.min(doc.height - 30, layer.y + 18) };
    } else if (layer.type === 'sticker') {
      copy = { ...layer, id, x: Math.min(350, layer.x + 18), y: Math.min(doc.height - 30, layer.y + 18) };
    } else if (layer.type === 'shape') {
      copy = { ...layer, id, x: layer.x + 14, y: layer.y + 14, x2: layer.x2 + 14, y2: layer.y2 + 14 };
    } else {
      copy = { ...layer, id, points: layer.points.map((p) => ({ x: p.x + 12, y: p.y + 12 })) };
    }
    commitDoc((prev) => ({ ...prev, layers: [...prev.layers, copy] }));
    setSelectedId(id);
  };

  const moveLayer = (id: string, dir: 'up' | 'down') => {
    commitDoc((prev) => {
      const idx = prev.layers.findIndex((l) => l.id === id);
      if (idx < 0) return prev;
      const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= prev.layers.length) return prev;
      const next = [...prev.layers];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return { ...prev, layers: next };
    });
  };

  // Base photo upload from StudioTab
  const handleBasePhotoFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showFeedback('error', 'Оберіть зображення (JPG, PNG, WebP).');
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    try {
      const rawImg = await loadImage(objectUrl);
      const natW = rawImg.naturalWidth || rawImg.width;
      const natH = rawImg.naturalHeight || rawImg.height;
      const scale = Math.min(1, 1400 / Math.max(natW, natH, 1));
      const tw = Math.max(1, Math.round(natW * scale));
      const th = Math.max(1, Math.round(natH * scale));
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, tw, th);
      ctx.drawImage(rawImg, 0, 0, tw, th);
      const dataUrl = c.toDataURL('image/jpeg', 0.92);

      const adj = doc.basePhoto?.adjustments ?? { ...DEFAULT_PHOTO_ADJUSTMENTS };
      const nextHeight = computeDocumentHeightForPhoto(
        { naturalWidth: tw, naturalHeight: th },
        adj,
        doc.frame
      );
      commitDoc((prev) => ({
        ...prev,
        height: nextHeight,
        autoHeight: true,
        basePhoto: {
          src: dataUrl,
          naturalWidth: tw,
          naturalHeight: th,
          adjustments: { ...adj },
        },
      }));
    } catch {
      showFeedback('error', 'Не вдалося відкрити фото.');
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const updatePhotoAdj = (patch: Partial<PhotoAdjustments>, pushUndo = false) => {
    commitDoc((prev) => {
      if (!prev.basePhoto) return prev;
      const nextAdj = { ...prev.basePhoto.adjustments, ...patch };
      const nextHeight = prev.autoHeight
        ? computeDocumentHeightForPhoto(
            {
              naturalWidth: prev.basePhoto.naturalWidth,
              naturalHeight: prev.basePhoto.naturalHeight,
            },
            nextAdj,
            prev.frame
          )
        : prev.height;
      return {
        ...prev,
        height: nextHeight,
        basePhoto: { ...prev.basePhoto, adjustments: nextAdj },
      };
    }, pushUndo);
  };

  const handleSetFrame = (frame: FrameStyle) => {
    commitDoc((prev) => {
      const nextHeight =
        prev.autoHeight && prev.basePhoto
          ? computeDocumentHeightForPhoto(
              {
                naturalWidth: prev.basePhoto.naturalWidth,
                naturalHeight: prev.basePhoto.naturalHeight,
              },
              prev.basePhoto.adjustments,
              frame
            )
          : prev.height;
      return { ...prev, frame, height: nextHeight };
    });
  };

  const handleClearDoc = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      window.setTimeout(() => setConfirmClear(false), 3500);
      return;
    }
    setConfirmClear(false);
    commitDoc(() => ({
      width: CANVAS_WIDTH,
      height: 280,
      autoHeight: false,
      background: '#FFFFFF',
      frame: 'none',
      basePhoto: null,
      layers: [],
    }));
    setSelectedId(null);
    showFeedback('ok', 'Очищено. Можна повернути назад.');
  };

  const handlePreview = async () => {
    try {
      const dataUrl = await renderDocumentToDataUrl(doc);
      onPreview({
        title: doc.basePhoto ? 'Композиція з фото' : 'Листівка / Нотатка',
        dataUrl,
        kind: 'studio',
        suggestedMode: 'fast',
      });
    } catch {
      showFeedback('error', 'Не вдалося згенерувати прев’ю.');
    }
  };

  const handleAddToBatch = async () => {
    try {
      const dataUrl = await renderDocumentToDataUrl(doc);
      const res = onAddToBatch({
        name: doc.basePhoto ? 'Студія (фото)' : 'Студія (макет)',
        kind: doc.basePhoto ? 'photo' : 'studio',
        dataUrl,
        width: CANVAS_WIDTH,
        height: doc.height,
        copies: 1,
      });
      if (!res.allowed) {
        showFeedback('warn', res.reason ?? 'Перевищено ліміт черги.');
      } else {
        showFeedback('ok', 'Макет додано в чергу друку.');
      }
    } catch {
      showFeedback('error', 'Не вдалося додати макет у чергу.');
    }
  };

  const filteredStickers = useMemo(() => {
    if (stickerCat === 'all') return STICKER_CATALOG;
    return STICKER_CATALOG.filter((s) => s.category === stickerCat);
  }, [stickerCat]);

  const heightMm = Math.round(doc.height / DOTS_PER_MM);
  const drawLayerCount = doc.layers.filter((l) => l.type === 'draw').length;

  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4 lg:p-5">
      {/* Hidden pickers for studio base photo */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleBasePhotoFile(f);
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
          if (f) void handleBasePhotoFile(f);
          e.target.value = '';
        }}
      />

      {/* Inline feedback toast */}
      {feedback && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium"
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
            className="rounded p-0.5 opacity-80 hover:opacity-100"
            aria-label="Закрити"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_370px] lg:items-start">
        {/* Left: Workspace & Canvas */}
        <div
          className="flex flex-col overflow-hidden rounded-2xl border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Mini top bar: Undo/Redo, Mode pill, Height, Clear */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={past.length === 0}
                onClick={handleUndo}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
                title="Скасувати"
                aria-label="Скасувати"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={future.length === 0}
                onClick={handleRedo}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
                title="Повторити"
                aria-label="Повторити"
              >
                <Redo2 className="h-4 w-4" />
              </button>

              <span className="mx-1 h-5 w-px" style={{ backgroundColor: 'var(--border)' }} />

              <button
                type="button"
                onClick={() => setInteractionMode('select')}
                className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold"
                style={{
                  backgroundColor:
                    interactionMode === 'select' ? 'var(--ink)' : 'var(--elevated)',
                  borderColor:
                    interactionMode === 'select' ? 'var(--ink)' : 'var(--border)',
                  color:
                    interactionMode === 'select' ? 'var(--surface)' : 'var(--ink)',
                }}
                title="Режим вибору та переміщення"
              >
                <MousePointer2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Вибір</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  commitDoc((prev) => {
                    const nextAuto = !prev.autoHeight;
                    const nextH =
                      nextAuto && prev.basePhoto
                        ? computeDocumentHeightForPhoto(
                            {
                              naturalWidth: prev.basePhoto.naturalWidth,
                              naturalHeight: prev.basePhoto.naturalHeight,
                            },
                            prev.basePhoto.adjustments,
                            prev.frame
                          )
                        : prev.height;
                    return { ...prev, autoHeight: nextAuto, height: nextH };
                  })
                }
                className="font-mono-num inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-medium"
                style={{
                  backgroundColor: doc.autoHeight ? 'var(--accent-soft)' : 'var(--elevated)',
                  borderColor: doc.autoHeight ? 'var(--accent)' : 'var(--border)',
                  color: doc.autoHeight ? 'var(--accent)' : 'var(--ink)',
                }}
                title="Перемкнути автовисоту чека"
              >
                {doc.autoHeight ? 'Авто' : 'Фікс'}: {heightMm} мм
              </button>

              {selectedId && (
                <button
                  type="button"
                  onClick={() => deleteLayerById(selectedId)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--danger-soft)',
                    borderColor: 'var(--danger)',
                    color: 'var(--danger)',
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Видалити</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleClearDoc}
                className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold"
                style={{
                  backgroundColor: confirmClear ? 'var(--danger)' : 'var(--elevated)',
                  borderColor: confirmClear ? 'var(--danger)' : 'var(--border)',
                  color: confirmClear ? '#FFFFFF' : 'var(--danger)',
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{confirmClear ? 'Точно?' : 'Очистити'}</span>
              </button>
            </div>
          </div>

          {/* Paper Height mini slider when manual */}
          {!doc.autoHeight && (
            <div
              className="flex items-center gap-3 border-b px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
            >
              <span className="shrink-0 font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Висота паперу:
              </span>
              <input
                type="range"
                min={15}
                max={220}
                value={heightMm}
                onChange={(e) =>
                  setDoc((prev) => ({
                    ...prev,
                    height: Number(e.target.value) * DOTS_PER_MM,
                  }))
                }
                className="dino-slider flex-1"
              />
              <span className="font-mono-num w-14 text-right font-semibold" style={{ color: 'var(--ink)' }}>
                {heightMm} мм
              </span>
            </div>
          )}

          {/* Graph-paper canvas workspace */}
          <div className="workspace-grid flex min-h-[280px] flex-col items-center justify-start overflow-auto px-3 py-6 sm:px-6">
            {interactionMode !== 'select' && (
              <div
                className="mb-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent)',
                }}
              >
                {interactionMode === 'draw' ? (
                  <>
                    <PenTool className="h-3.5 w-3.5" />
                    Малюйте пальцем прямо по паперу
                  </>
                ) : (
                  <>
                    <Shapes className="h-3.5 w-3.5" />
                    Потягніть по паперу, щоб обвести область
                  </>
                )}
              </div>
            )}

            <div className="thermal-paper thermal-paper-serrated w-full max-w-[340px] sm:max-w-[384px]">
              <canvas
                ref={canvasRef}
                width={CANVAS_WIDTH}
                height={doc.height}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="block w-full h-auto select-none"
                style={{
                  touchAction:
                    interactionMode === 'draw' ||
                    interactionMode === 'shape' ||
                    selectedId !== null
                      ? 'none'
                      : 'pan-y',
                  cursor:
                    interactionMode === 'draw' || interactionMode === 'shape'
                      ? 'crosshair'
                      : 'default',
                }}
              />
            </div>

            <div
              className="font-mono-num mt-4 text-[11px]"
              style={{ color: 'var(--ink-secondary)' }}
            >
              384 × {doc.height} px · 48 × {heightMm} мм · Шарів: {doc.layers.length}
            </div>
          </div>

          {/* Desktop inline action bar */}
          <div
            className="hidden lg:flex items-center gap-2 border-t p-3"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <button
              type="button"
              onClick={() => void handlePreview()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Printer className="h-4 w-4" />
              Прев’ю та друк
            </button>
            <button
              type="button"
              onClick={() => void handleAddToBatch()}
              className="flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink)',
              }}
            >
              <ListPlus className="h-4 w-4" />
              + В чергу
            </button>
          </div>
        </div>

        {/* Right / Bottom: Tool Tabs & Panel */}
        <div
          className="flex flex-col overflow-hidden rounded-2xl border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Compact Tool Tab Bar */}
          <div
            className="grid grid-cols-4 gap-1 border-b p-1.5"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
          >
            {TOOL_TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectToolTab(t.id)}
                  className="flex flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 text-[11px] font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--surface)' : 'transparent',
                    borderColor: active ? 'var(--border-strong)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate max-w-full leading-tight">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tool Body */}
          <div className="flex flex-col gap-3 p-3.5 max-h-[420px] lg:max-h-[560px] overflow-y-auto dino-scroll">
            {/* ---------- TEXT TAB ---------- */}
            {activeTab === 'text' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={addTextLayer}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-white"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    <Plus className="h-4 w-4" />
                    Текст
                  </button>
                  <button
                    type="button"
                    disabled={!selectedLayer}
                    onClick={() => selectedLayer && deleteLayerById(selectedLayer.id)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold disabled:opacity-40"
                    style={{
                      backgroundColor: selectedLayer ? 'var(--danger-soft)' : 'var(--elevated)',
                      borderColor: selectedLayer ? 'var(--danger)' : 'var(--border-strong)',
                      color: 'var(--danger)',
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Видалити
                  </button>
                </div>

                {selectedTextLayer ? (
                  <>
                    <textarea
                      rows={2}
                      value={selectedTextLayer.text}
                      onChange={(e) =>
                        updateLayer(selectedTextLayer.id, { text: e.target.value })
                      }
                      placeholder="Введіть текст…"
                      className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--bg)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--ink)',
                      }}
                    />

                    {/* Font picker */}
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
                        Шрифт (Кирилиця)
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {AVAILABLE_FONTS.map((f) => {
                          const active = selectedTextLayer.fontFamily === f.id;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() =>
                                updateLayer(
                                  selectedTextLayer.id,
                                  { fontFamily: f.id as FontFamilyId },
                                  true
                                )
                              }
                              className="flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left"
                              style={{
                                backgroundColor: active
                                  ? 'var(--accent-soft)'
                                  : 'var(--elevated)',
                                borderColor: active ? 'var(--accent)' : 'var(--border)',
                                color: active ? 'var(--accent)' : 'var(--ink)',
                              }}
                            >
                              <span
                                className="text-sm leading-tight truncate w-full"
                                style={{ fontFamily: `"${f.id}", sans-serif` }}
                              >
                                {f.sample}
                              </span>
                              <span className="text-[10px] opacity-70">{f.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Size slider */}
                    <label className="flex flex-col gap-1">
                      <div className="flex justify-between text-xs">
                        <span style={{ color: 'var(--ink)' }}>Розмір шрифту</span>
                        <span className="font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                          {selectedTextLayer.fontSize} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={14}
                        max={96}
                        value={selectedTextLayer.fontSize}
                        onChange={(e) =>
                          updateLayer(selectedTextLayer.id, {
                            fontSize: Number(e.target.value),
                          })
                        }
                        className="dino-slider w-full"
                      />
                    </label>

                    {/* Bold / Italic / Align */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateLayer(
                              selectedTextLayer.id,
                              { bold: !selectedTextLayer.bold },
                              true
                            )
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border"
                          style={{
                            backgroundColor: selectedTextLayer.bold
                              ? 'var(--ink)'
                              : 'var(--elevated)',
                            borderColor: selectedTextLayer.bold
                              ? 'var(--ink)'
                              : 'var(--border)',
                            color: selectedTextLayer.bold
                              ? 'var(--surface)'
                              : 'var(--ink)',
                          }}
                          aria-label="Жирний"
                        >
                          <Bold className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateLayer(
                              selectedTextLayer.id,
                              { italic: !selectedTextLayer.italic },
                              true
                            )
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border"
                          style={{
                            backgroundColor: selectedTextLayer.italic
                              ? 'var(--ink)'
                              : 'var(--elevated)',
                            borderColor: selectedTextLayer.italic
                              ? 'var(--ink)'
                              : 'var(--border)',
                            color: selectedTextLayer.italic
                              ? 'var(--surface)'
                              : 'var(--ink)',
                          }}
                          aria-label="Курсив"
                        >
                          <Italic className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex gap-1">
                        {(
                          [
                            ['left', AlignLeft],
                            ['center', AlignCenter],
                            ['right', AlignRight],
                          ] as const
                        ).map(([al, Icon]) => (
                          <button
                            key={al}
                            type="button"
                            onClick={() =>
                              updateLayer(selectedTextLayer.id, { align: al }, true)
                            }
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border"
                            style={{
                              backgroundColor:
                                selectedTextLayer.align === al
                                  ? 'var(--accent-soft)'
                                  : 'var(--elevated)',
                              borderColor:
                                selectedTextLayer.align === al
                                  ? 'var(--accent)'
                                  : 'var(--border)',
                              color:
                                selectedTextLayer.align === al
                                  ? 'var(--accent)'
                                  : 'var(--ink)',
                            }}
                            aria-label={`Вирівнювання ${al}`}
                          >
                            <Icon className="h-4 w-4" />
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Badge Style */}
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
                        Стиль плашки
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            ['none', 'Прозорий'],
                            ['white_pill', 'Біла плашка'],
                            ['black_badge', 'Чорна мітка'],
                          ] as const
                        ).map(([styleId, label]) => {
                          const active = selectedTextLayer.badgeStyle === styleId;
                          return (
                            <button
                              key={styleId}
                              type="button"
                              onClick={() =>
                                updateLayer(
                                  selectedTextLayer.id,
                                  { badgeStyle: styleId },
                                  true
                                )
                              }
                              className="rounded-lg border px-2 py-1.5 text-xs font-semibold"
                              style={{
                                backgroundColor: active
                                  ? 'var(--accent-soft)'
                                  : 'var(--elevated)',
                                borderColor: active ? 'var(--accent)' : 'var(--border)',
                                color: active ? 'var(--accent)' : 'var(--ink)',
                              }}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Color (only relevant when transparent) */}
                    {selectedTextLayer.badgeStyle === 'none' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium" style={{ color: 'var(--ink)' }}>
                          Колір тексту
                        </span>
                        <div className="flex gap-1.5">
                          {(
                            [
                              ['#000000', 'Чорний'],
                              ['#FFFFFF', 'Білий'],
                            ] as const
                          ).map(([c, label]) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() =>
                                updateLayer(selectedTextLayer.id, { color: c }, true)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium"
                              style={{
                                backgroundColor:
                                  selectedTextLayer.color === c
                                    ? 'var(--accent-soft)'
                                    : 'var(--elevated)',
                                borderColor:
                                  selectedTextLayer.color === c
                                    ? 'var(--accent)'
                                    : 'var(--border)',
                                color: 'var(--ink)',
                              }}
                            >
                              <span
                                className="h-3 w-3 rounded-full border border-black/30"
                                style={{ backgroundColor: c }}
                              />
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Rotation */}
                    <label className="flex flex-col gap-1">
                      <div className="flex justify-between text-xs">
                        <span style={{ color: 'var(--ink)' }}>Поворот</span>
                        <span className="font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                          {selectedTextLayer.rotation}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        value={selectedTextLayer.rotation}
                        onChange={(e) =>
                          updateLayer(selectedTextLayer.id, {
                            rotation: Number(e.target.value),
                          })
                        }
                        className="dino-slider w-full"
                      />
                    </label>

                    {/* Duplicate / Delete selected */}
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => duplicateLayer(selectedTextLayer)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--elevated)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Дублювати
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteLayerById(selectedTextLayer.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--danger-soft)',
                          borderColor: 'var(--danger)',
                          color: 'var(--danger)',
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Видалити
                      </button>
                    </div>
                  </>
                ) : (
                  <p
                    className="rounded-xl border px-3 py-4 text-center text-xs"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    Торкніться тексту на папері для редагування або натисніть «+ Текст».
                  </p>
                )}
              </div>
            )}

            {/* ---------- PHOTO TAB ---------- */}
            {activeTab === 'photo' && (
              <div className="flex flex-col gap-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-white"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    <ImagePlus className="h-4 w-4" />
                    {doc.basePhoto ? 'Замінити фото' : 'Додати фото'}
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold"
                    style={{
                      backgroundColor: 'var(--elevated)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink)',
                    }}
                    aria-label="Камера"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                </div>

                {doc.basePhoto ? (
                  <>
                    {/* Fit / Cover & Rotate / Flip */}
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updatePhotoAdj(
                            {
                              rotate: (((doc.basePhoto!.adjustments.rotate + 90) % 360) as
                                | 0
                                | 90
                                | 180
                                | 270),
                            },
                            true
                          )
                        }
                        className="flex flex-col items-center gap-1 rounded-lg border py-1.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--elevated)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        {doc.basePhoto.adjustments.rotate}°
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updatePhotoAdj(
                            { flipX: !doc.basePhoto!.adjustments.flipX },
                            true
                          )
                        }
                        className="flex flex-col items-center gap-1 rounded-lg border py-1.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: doc.basePhoto.adjustments.flipX
                            ? 'var(--accent-soft)'
                            : 'var(--elevated)',
                          borderColor: doc.basePhoto.adjustments.flipX
                            ? 'var(--accent)'
                            : 'var(--border)',
                          color: doc.basePhoto.adjustments.flipX
                            ? 'var(--accent)'
                            : 'var(--ink)',
                        }}
                      >
                        <FlipHorizontal2 className="h-3.5 w-3.5" />↔
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updatePhotoAdj(
                            { flipY: !doc.basePhoto!.adjustments.flipY },
                            true
                          )
                        }
                        className="flex flex-col items-center gap-1 rounded-lg border py-1.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: doc.basePhoto.adjustments.flipY
                            ? 'var(--accent-soft)'
                            : 'var(--elevated)',
                          borderColor: doc.basePhoto.adjustments.flipY
                            ? 'var(--accent)'
                            : 'var(--border)',
                          color: doc.basePhoto.adjustments.flipY
                            ? 'var(--accent)'
                            : 'var(--ink)',
                        }}
                      >
                        <FlipVertical2 className="h-3.5 w-3.5" />↕
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updatePhotoAdj(
                            { invert: !doc.basePhoto!.adjustments.invert },
                            true
                          )
                        }
                        className="flex flex-col items-center gap-1 rounded-lg border py-1.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: doc.basePhoto.adjustments.invert
                            ? 'var(--ink)'
                            : 'var(--elevated)',
                          borderColor: doc.basePhoto.adjustments.invert
                            ? 'var(--ink)'
                            : 'var(--border)',
                          color: doc.basePhoto.adjustments.invert
                            ? 'var(--surface)'
                            : 'var(--ink)',
                        }}
                      >
                        <SunMedium className="h-3.5 w-3.5" />
                        Інв.
                      </button>
                    </div>

                    <div className="flex gap-1.5">
                      {(['cover', 'contain'] as const).map((fit) => (
                        <button
                          key={fit}
                          type="button"
                          onClick={() => updatePhotoAdj({ fit }, true)}
                          className="flex-1 rounded-lg border py-1.5 text-xs font-semibold"
                          style={{
                            backgroundColor:
                              doc.basePhoto!.adjustments.fit === fit
                                ? 'var(--ink)'
                                : 'var(--elevated)',
                            borderColor:
                              doc.basePhoto!.adjustments.fit === fit
                                ? 'var(--ink)'
                                : 'var(--border)',
                            color:
                              doc.basePhoto!.adjustments.fit === fit
                                ? 'var(--surface)'
                                : 'var(--ink)',
                          }}
                        >
                          {fit === 'cover' ? 'Заповнити' : 'Вмістити'}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {ASPECT_OPTIONS.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => updatePhotoAdj({ cropAspect: a.id }, true)}
                          className="rounded-lg border px-2 py-1 text-[11px] font-semibold"
                          style={{
                            backgroundColor:
                              doc.basePhoto!.adjustments.cropAspect === a.id
                                ? 'var(--accent-soft)'
                                : 'var(--elevated)',
                            borderColor:
                              doc.basePhoto!.adjustments.cropAspect === a.id
                                ? 'var(--accent)'
                                : 'var(--border)',
                            color:
                              doc.basePhoto!.adjustments.cropAspect === a.id
                                ? 'var(--accent)'
                                : 'var(--ink)',
                          }}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>

                    {/* Sliders */}
                    {(
                      [
                        ['brightness', 'Яскравість', -100, 100, 1],
                        ['contrast', 'Контраст', -100, 100, 1],
                        ['gamma', 'Гамма', 0.4, 2.2, 0.05],
                        ['sharpen', 'Різкість', 0, 100, 1],
                      ] as const
                    ).map(([key, label, min, max, step]) => (
                      <label key={key} className="flex flex-col gap-1">
                        <div className="flex justify-between text-xs">
                          <span style={{ color: 'var(--ink)' }}>{label}</span>
                          <span className="font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                            {key === 'gamma'
                              ? doc.basePhoto!.adjustments.gamma.toFixed(2)
                              : doc.basePhoto!.adjustments[key]}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={doc.basePhoto!.adjustments[key]}
                          onChange={(e) =>
                            updatePhotoAdj({ [key]: Number(e.target.value) })
                          }
                          className="dino-slider w-full"
                        />
                      </label>
                    ))}

                    <button
                      type="button"
                      onClick={() =>
                        commitDoc((prev) => ({ ...prev, basePhoto: null }))
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--danger-soft)',
                        borderColor: 'var(--danger)',
                        color: 'var(--danger)',
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Прибрати фонове фото
                    </button>
                  </>
                ) : (
                  <p
                    className="rounded-xl border px-3 py-4 text-center text-xs"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    Додайте фото як фон — потім можна накладати текст, стікери, рамки та малювати зверху.
                  </p>
                )}
              </div>
            )}

            {/* ---------- FRAMES TAB ---------- */}
            {activeTab === 'frames' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
                {FRAME_STYLES.map((f) => {
                  const active = doc.frame === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleSetFrame(f.id)}
                      className="flex items-center gap-2.5 rounded-xl border p-2 text-left transition-colors"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent-soft)'
                          : 'var(--elevated)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        color: active ? 'var(--accent)' : 'var(--ink)',
                      }}
                    >
                      <FrameThumb frame={f.id} />
                      <span className="text-xs font-semibold leading-tight">{f.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* ---------- STICKERS TAB ---------- */}
            {activeTab === 'stickers' && (
              <div className="flex flex-col gap-3">
                <div className="dino-scroll flex gap-1.5 overflow-x-auto pb-1">
                  {STICKER_CATEGORIES.map((c) => {
                    const active = stickerCat === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setStickerCat(c.id)}
                        className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: active ? 'var(--ink)' : 'var(--elevated)',
                          borderColor: active ? 'var(--ink)' : 'var(--border)',
                          color: active ? 'var(--surface)' : 'var(--ink)',
                        }}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {filteredStickers.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => addStickerLayer(st.id)}
                      className="flex flex-col items-center justify-center gap-1 rounded-xl border p-2 transition-colors hover:border-[var(--accent)]"
                      style={{
                        backgroundColor: 'var(--paper)',
                        borderColor: 'var(--border)',
                        color: '#141413',
                      }}
                      title={st.name}
                    >
                      <img
                        src={stickerToDataUrl(st, false)}
                        alt={st.name}
                        className="h-10 w-10 object-contain"
                      />
                      <span className="w-full truncate text-center text-[10px] font-medium text-neutral-700">
                        {st.name}
                      </span>
                    </button>
                  ))}
                </div>

                {selectedStickerLayer && (
                  <div
                    className="mt-1 flex flex-col gap-2.5 rounded-xl border p-3"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <label className="flex flex-col gap-1">
                      <div className="flex justify-between text-xs">
                        <span>Розмір стікера</span>
                        <span className="font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                          {selectedStickerLayer.size} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={32}
                        max={320}
                        value={selectedStickerLayer.size}
                        onChange={(e) =>
                          updateLayer(selectedStickerLayer.id, {
                            size: Number(e.target.value),
                          })
                        }
                        className="dino-slider w-full"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <div className="flex justify-between text-xs">
                        <span>Поворот</span>
                        <span className="font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                          {selectedStickerLayer.rotation}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        value={selectedStickerLayer.rotation}
                        onChange={(e) =>
                          updateLayer(selectedStickerLayer.id, {
                            rotation: Number(e.target.value),
                          })
                        }
                        className="dino-slider w-full"
                      />
                    </label>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateLayer(
                            selectedStickerLayer.id,
                            { invert: !selectedStickerLayer.invert },
                            true
                          )
                        }
                        className="flex-1 rounded-lg border py-1.5 text-xs font-semibold"
                        style={{
                          backgroundColor: selectedStickerLayer.invert
                            ? 'var(--ink)'
                            : 'var(--elevated)',
                          borderColor: selectedStickerLayer.invert
                            ? 'var(--ink)'
                            : 'var(--border)',
                          color: selectedStickerLayer.invert
                            ? 'var(--surface)'
                            : 'var(--ink)',
                        }}
                      >
                        Інверсія
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateLayer(selectedStickerLayer)}
                        className="inline-flex items-center justify-center rounded-lg border px-2.5 py-1.5"
                        style={{
                          backgroundColor: 'var(--elevated)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                        aria-label="Дублювати"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteLayerById(selectedStickerLayer.id)}
                        className="inline-flex items-center justify-center rounded-lg border px-2.5 py-1.5"
                        style={{
                          backgroundColor: 'var(--danger-soft)',
                          borderColor: 'var(--danger)',
                          color: 'var(--danger)',
                        }}
                        aria-label="Видалити"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ---------- SHAPES ("ОБВЕСТИ") TAB ---------- */}
            {activeTab === 'shapes' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-3 gap-1.5">
                  {SHAPE_OPTIONS.map((s) => {
                    const Icon = s.icon;
                    const active = shapeKind === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setShapeKind(s.id);
                          setInteractionMode('shape');
                        }}
                        className="flex flex-col items-center gap-1 rounded-xl border py-2 text-[11px] font-semibold"
                        style={{
                          backgroundColor: active
                            ? 'var(--accent-soft)'
                            : 'var(--elevated)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                          color: active ? 'var(--accent)' : 'var(--ink)',
                        }}
                      >
                        <Icon
                          className="h-4 w-4"
                          style={
                            s.id === 'ellipse'
                              ? { transform: 'scaleX(1.3)' }
                              : s.id === 'rounded_rect'
                              ? { borderRadius: 4 }
                              : undefined
                          }
                        />
                        {s.label}
                      </button>
                    );
                  })}
                </div>

                <label className="flex flex-col gap-1">
                  <div className="flex justify-between text-xs">
                    <span>Товщина лінії</span>
                    <span className="font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                      {shapeWidth} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={16}
                    value={shapeWidth}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setShapeWidth(val);
                      if (selectedShapeLayer) {
                        updateLayer(selectedShapeLayer.id, { strokeWidth: val });
                      }
                    }}
                    className="dino-slider w-full"
                  />
                </label>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !shapeDashed;
                      setShapeDashed(next);
                      if (selectedShapeLayer) {
                        updateLayer(selectedShapeLayer.id, { dashed: next }, true);
                      }
                    }}
                    className="flex-1 rounded-lg border py-2 text-xs font-semibold"
                    style={{
                      backgroundColor: shapeDashed
                        ? 'var(--accent-soft)'
                        : 'var(--elevated)',
                      borderColor: shapeDashed ? 'var(--accent)' : 'var(--border)',
                      color: shapeDashed ? 'var(--accent)' : 'var(--ink)',
                    }}
                  >
                    Пунктир: {shapeDashed ? 'Так' : 'Ні'}
                  </button>

                  <div className="flex gap-1">
                    {(
                      [
                        ['#000000', 'Чорний'],
                        ['#FFFFFF', 'Білий'],
                      ] as const
                    ).map(([c, label]) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setShapeColor(c);
                          if (selectedShapeLayer) {
                            updateLayer(selectedShapeLayer.id, { color: c }, true);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold"
                        style={{
                          backgroundColor:
                            shapeColor === c ? 'var(--accent-soft)' : 'var(--elevated)',
                          borderColor:
                            shapeColor === c ? 'var(--accent)' : 'var(--border)',
                          color: 'var(--ink)',
                        }}
                        title={label}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/30"
                          style={{ backgroundColor: c }}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setInteractionMode((m) => (m === 'shape' ? 'select' : 'shape'))
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold"
                    style={{
                      backgroundColor:
                        interactionMode === 'select'
                          ? 'var(--ink)'
                          : 'var(--elevated)',
                      borderColor:
                        interactionMode === 'select'
                          ? 'var(--ink)'
                          : 'var(--border)',
                      color:
                        interactionMode === 'select'
                          ? 'var(--surface)'
                          : 'var(--ink)',
                    }}
                  >
                    <Move className="h-3.5 w-3.5" />
                    {interactionMode === 'select' ? 'Переміщувати (активно)' : 'Переміщувати'}
                  </button>
                  {selectedShapeLayer && (
                    <button
                      type="button"
                      onClick={() => deleteLayerById(selectedShapeLayer.id)}
                      className="inline-flex items-center justify-center rounded-lg border px-3 py-2 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--danger-soft)',
                        borderColor: 'var(--danger)',
                        color: 'var(--danger)',
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ---------- DRAW ("МАЛЮВАТИ") TAB ---------- */}
            {activeTab === 'draw' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['#000000', 'Чорний', PenTool],
                      ['#666666', 'Сірий', PenTool],
                      ['#FFFFFF', 'Гумка', Eraser],
                    ] as const
                  ).map(([c, label, Icon]) => {
                    const active = brushColor === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setBrushColor(c);
                          setInteractionMode('draw');
                        }}
                        className="flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-semibold"
                        style={{
                          backgroundColor: active
                            ? 'var(--accent-soft)'
                            : 'var(--elevated)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                          color: active ? 'var(--accent)' : 'var(--ink)',
                        }}
                      >
                        <div className="flex items-center gap-1">
                          <span
                            className="h-3 w-3 rounded-full border border-black/30"
                            style={{ backgroundColor: c }}
                          />
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
                    Товщина пензля
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {BRUSH_SIZES.map((sz) => {
                      const active = brushSize === sz;
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => {
                            setBrushSize(sz);
                            setInteractionMode('draw');
                          }}
                          className="flex flex-col items-center justify-center gap-1 rounded-xl border py-2"
                          style={{
                            backgroundColor: active
                              ? 'var(--accent-soft)'
                              : 'var(--elevated)',
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                            color: active ? 'var(--accent)' : 'var(--ink)',
                          }}
                        >
                          <span
                            className="rounded-full"
                            style={{
                              width: Math.min(18, Math.max(4, sz)),
                              height: Math.min(18, Math.max(4, sz)),
                              backgroundColor:
                                brushColor === '#FFFFFF' ? '#888888' : brushColor,
                            }}
                          />
                          <span className="font-mono-num text-[10px] font-semibold">{sz} px</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={drawLayerCount === 0}
                    onClick={() => {
                      const revIdx = [...doc.layers]
                        .reverse()
                        .findIndex((l) => l.type === 'draw');
                      if (revIdx >= 0) {
                        const target = doc.layers[doc.layers.length - 1 - revIdx];
                        deleteLayerById(target.id);
                      }
                    }}
                    className="flex-1 rounded-lg border py-2 text-xs font-semibold disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--elevated)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink)',
                    }}
                  >
                    Скасувати штрих
                  </button>
                  <button
                    type="button"
                    disabled={drawLayerCount === 0}
                    onClick={() => {
                      commitDoc((prev) => ({
                        ...prev,
                        layers: prev.layers.filter((l) => l.type !== 'draw'),
                      }));
                    }}
                    className="rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--danger-soft)',
                      borderColor: 'var(--danger)',
                      color: 'var(--danger)',
                    }}
                  >
                    Очистити ({drawLayerCount})
                  </button>
                </div>
              </div>
            )}

            {/* ---------- LAYERS TAB ---------- */}
            {activeTab === 'layers' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <span className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                    Усього шарів: {doc.layers.length}
                  </span>
                  <button
                    type="button"
                    disabled={doc.layers.length === 0}
                    onClick={deleteLastLayer}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--danger-soft)',
                      borderColor: 'var(--danger)',
                      color: 'var(--danger)',
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                    Видалити останній
                  </button>
                </div>

                {doc.layers.length === 0 ? (
                  <p
                    className="rounded-xl border px-3 py-4 text-center text-xs"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    Поки немає елементів.
                  </p>
                ) : (
                  [...doc.layers].reverse().map((layer, revIdx) => {
                    const realIdx = doc.layers.length - 1 - revIdx;
                    const active = selectedId === layer.id;
                    const Icon =
                      layer.type === 'text'
                        ? Type
                        : layer.type === 'sticker'
                        ? Smile
                        : layer.type === 'shape'
                        ? Shapes
                        : PenTool;
                    return (
                      <div
                        key={layer.id}
                        className="flex items-center gap-2 rounded-xl border px-2.5 py-2"
                        style={{
                          backgroundColor: active
                            ? 'var(--accent-soft)'
                            : 'var(--elevated)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(layer.id);
                            setInteractionMode('select');
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <Icon
                            className="h-4 w-4 shrink-0"
                            style={{
                              color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                            }}
                          />
                          <span
                            className="truncate text-xs font-semibold"
                            style={{ color: 'var(--ink)' }}
                          >
                            {getLayerDisplayLabel(layer)}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={realIdx === doc.layers.length - 1}
                          onClick={() => moveLayer(layer.id, 'up')}
                          className="rounded p-1 disabled:opacity-30"
                          style={{ color: 'var(--ink)' }}
                          title="Вище"
                          aria-label="Вище"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={realIdx === 0}
                          onClick={() => moveLayer(layer.id, 'down')}
                          className="rounded p-1 disabled:opacity-30"
                          style={{ color: 'var(--ink)' }}
                          title="Нижче"
                          aria-label="Нижче"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteLayerById(layer.id)}
                          className="rounded p-1"
                          style={{ color: 'var(--danger)' }}
                          title="Видалити шар"
                          aria-label="Видалити шар"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile / Tablet sticky bottom action bar */}
      <div
        className="sticky bottom-2 z-20 flex items-center gap-2 rounded-2xl border p-2 shadow-sm lg:hidden"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <button
          type="button"
          onClick={() => void handlePreview()}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          <Printer className="h-4 w-4" />
          Прев’ю та друк
        </button>
        <button
          type="button"
          onClick={() => void handleAddToBatch()}
          className="flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold"
          style={{
            backgroundColor: 'var(--elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--ink)',
          }}
        >
          <ListPlus className="h-4 w-4" />
          + В чергу
        </button>
      </div>
    </div>
  );
}

export default StudioTab;
