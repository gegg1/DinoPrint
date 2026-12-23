export type FrameStyle =
  | 'none'
  | 'polaroid'
  | 'thin'
  | 'double'
  | 'film'
  | 'dashed'
  | 'corners'
  | 'stamp';

export type ShapeKind =
  | 'circle'
  | 'ellipse'
  | 'rect'
  | 'rounded_rect'
  | 'arrow'
  | 'underline';

export type FontFamilyId =
  | 'Inter'
  | 'JetBrains Mono'
  | 'Playfair Display'
  | 'Caveat'
  | 'Oswald'
  | 'Marck Script'
  | 'Rubik Mono One';

export const AVAILABLE_FONTS: { id: FontFamilyId; label: string; sample: string }[] = [
  { id: 'Inter', label: 'Inter', sample: 'Чіткий сучасний' },
  { id: 'Oswald', label: 'Oswald', sample: 'ЗАГОЛОВОК' },
  { id: 'Playfair Display', label: 'Playfair', sample: 'Класичний' },
  { id: 'Caveat', label: 'Caveat', sample: 'Рукописний' },
  { id: 'Marck Script', label: 'Marck', sample: 'Калліграфія' },
  { id: 'JetBrains Mono', label: 'Mono', sample: 'ЧЕК #042' },
  { id: 'Rubik Mono One', label: 'Rubik', sample: 'ПОСТЕР' },
];

export interface PhotoAdjustments {
  brightness: number; // -100..100
  contrast: number; // -100..100
  gamma: number; // 0.4..2.2
  sharpen: number; // 0..100
  invert: boolean;
  rotate: number; // degrees (-180..180, snaps near multiples of 90)
  flipX: boolean;
  flipY: boolean;
  fit: 'cover' | 'contain';
  cropAspect: 'original' | '1:1' | '3:4' | '4:3' | 'polaroid';
  scale?: number; // zoom factor (0.5..3.0), default 1
  offsetX?: number; // pan X in px, default 0
  offsetY?: number; // pan Y in px, default 0
}

export const DEFAULT_PHOTO_ADJUSTMENTS: PhotoAdjustments = {
  brightness: 0,
  contrast: 8,
  gamma: 1.1,
  sharpen: 10,
  invert: false,
  rotate: 0,
  flipX: false,
  flipY: false,
  fit: 'cover',
  cropAspect: 'original',
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

export interface BasePhoto {
  src: string; // data URL or object URL
  naturalWidth: number;
  naturalHeight: number;
  adjustments: PhotoAdjustments;
}

export interface TextLayer {
  id: string;
  type: 'text';
  text: string;
  x: number; // center x in 384px canvas coords
  y: number; // center y in canvas coords
  width: number; // wrapping box width
  rotation: number; // degrees
  fontFamily: FontFamilyId;
  fontSize: number; // 14..96
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  badgeStyle: 'none' | 'white_pill' | 'black_badge';
  color: '#000000' | '#FFFFFF';
}

export interface StickerLayer {
  id: string;
  type: 'sticker';
  stickerId: string;
  x: number;
  y: number;
  size: number; // px width/height
  rotation: number;
  invert?: boolean;
}

export interface ShapeLayer {
  id: string;
  type: 'shape';
  kind: ShapeKind;
  x: number; // bounding start x
  y: number; // bounding start y
  x2: number; // bounding end x
  y2: number; // bounding end y
  strokeWidth: number; // 2..16
  dashed: boolean;
  color: '#000000' | '#FFFFFF';
}

export interface DrawStrokeLayer {
  id: string;
  type: 'draw';
  points: { x: number; y: number }[];
  strokeWidth: number; // 2..24
  color: '#000000' | '#666666' | '#FFFFFF';
}

export type CanvasLayer = TextLayer | StickerLayer | ShapeLayer | DrawStrokeLayer;

export interface CanvasDocument {
  width: 384;
  height: number; // px (8 px = 1 mm)
  autoHeight: boolean;
  background: '#FFFFFF';
  frame: FrameStyle;
  basePhoto: BasePhoto | null;
  layers: CanvasLayer[];
}

export type StickerCategory =
  | 'dino'
  | 'org'
  | 'decor'
  | 'labels'
  | 'dividers';

export interface StickerDef {
  id: string;
  name: string;
  category: StickerCategory;
  svg: string; // clean monochrome SVG markup with viewBox="0 0 100 100"
}

export interface EditorIncomingPayload {
  id: string;
  source: 'photo' | 'todo' | 'sticker';
  dataUrl: string;
  width: number;
  height: number;
  adjustments?: PhotoAdjustments;
  frame?: FrameStyle;
}
