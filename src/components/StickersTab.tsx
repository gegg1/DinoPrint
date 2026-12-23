import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Grid3X3,
  Layers,
  PenLine,
  Printer,
  QrCode,
  Sparkles,
  Tag,
  Wifi,
} from 'lucide-react';
import {
  STICKER_CATALOG,
  STICKER_CATEGORIES,
  getStickerById,
  stickerToDataUrl,
} from '../stickers/catalog';
import type { BatchItem } from '../types/batch';
import type {
  EditorIncomingPayload,
  FontFamilyId,
  StickerCategory,
  StickerDef,
} from '../types/editor';
import type { PreviewRequest } from '../types/app';

export interface StickersTabProps {
  onPreview: (req: PreviewRequest) => void;
  onOpenInStudio: (payload: EditorIncomingPayload) => void;
  onAddToBatch: (item: Omit<BatchItem, 'id' | 'addedAt'>) => { allowed: boolean; reason?: string };
}

type StickerSubTab = 'stickers' | 'label' | 'qr';
type SheetLayoutId = '1x1' | '2x2' | '3x2' | '3x3';
type StickerSizeId = 'sm' | 'md' | 'lg';
type LabelBorderId = 'oval' | 'rounded' | 'stamp' | 'ribbon' | 'double';
type QrModeId = 'text' | 'wifi';
type QrSizeId = 180 | 240 | 304;

const SHEET_LAYOUTS: { id: SheetLayoutId; label: string; cols: number; rows: number }[] = [
  { id: '1x1', label: '1 шт', cols: 1, rows: 1 },
  { id: '2x2', label: '2×2', cols: 2, rows: 2 },
  { id: '3x2', label: '3×2', cols: 3, rows: 2 },
  { id: '3x3', label: '3×3', cols: 3, rows: 3 },
];

const SIZE_OPTIONS: { id: StickerSizeId; label: string; singlePx: number }[] = [
  { id: 'sm', label: 'Малий', singlePx: 140 },
  { id: 'md', label: 'Середній', singlePx: 220 },
  { id: 'lg', label: 'Великий', singlePx: 320 },
];

const LABEL_BORDERS: { id: LabelBorderId; label: string }[] = [
  { id: 'oval', label: 'Овал' },
  { id: 'rounded', label: 'Рамка' },
  { id: 'stamp', label: 'Штамп' },
  { id: 'ribbon', label: 'Стрічка' },
  { id: 'double', label: 'Подвійна' },
];

const LABEL_FONTS: { id: FontFamilyId; label: string }[] = [
  { id: 'Inter', label: 'Inter' },
  { id: 'Oswald', label: 'Oswald' },
  { id: 'Caveat', label: 'Caveat' },
  { id: 'JetBrains Mono', label: 'Mono' },
];

const WIDTH = 384;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Не вдалося завантажити зображення'));
    img.src = src;
  });
}

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      continue;
    }
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (ctx.measureText(next).width <= maxW) {
        line = next;
      } else {
        if (line) out.push(line);
        line = w;
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}

async function renderStickerSheet(
  sticker: StickerDef,
  layoutId: SheetLayoutId,
  sizeId: StickerSizeId,
  invert: boolean
): Promise<{ dataUrl: string; width: number; height: number }> {
  const layout = SHEET_LAYOUTS.find((l) => l.id === layoutId) ?? SHEET_LAYOUTS[0];
  const sizeOpt = SIZE_OPTIONS.find((s) => s.id === sizeId) ?? SIZE_OPTIONS[1];
  const isDivider = sticker.category === 'dividers';

  const pad = 16;
  const img = await loadImage(stickerToDataUrl(sticker, invert));

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;

  if (layout.cols === 1 && layout.rows === 1) {
    if (isDivider) {
      // Dividers use a 100x100 square SVG with artwork centered in the middle band (~y 30..70).
      // Draw 1:1 without stretching, cropped vertically to keep crisp circles & perforation.
      const side = Math.min(WIDTH - pad * 2, Math.round(sizeOpt.singlePx * 1.15));
      const stripH = Math.max(72, Math.round(side * 0.42));
      canvas.height = stripH + pad * 2;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = invert ? '#000000' : '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const x = Math.round((WIDTH - side) / 2);
      const y = Math.round((canvas.height - side) / 2);
      ctx.drawImage(img, x, y, side, side);
      return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
    }

    const drawW = sizeOpt.singlePx;
    const drawH = sizeOpt.singlePx;
    canvas.height = drawH + pad * 2;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = invert ? '#000000' : '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const x = Math.round((WIDTH - drawW) / 2);
    const y = pad;
    ctx.drawImage(img, x, y, drawW, drawH);
    return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
  }

  // Tile repeat sheet with crisp dashed cut lines
  const gap = 12;
  const cellW = Math.floor((WIDTH - pad * 2 - gap * (layout.cols - 1)) / layout.cols);
  const scaleFactor = sizeId === 'sm' ? 0.72 : sizeId === 'lg' ? 0.94 : 0.84;
  const cellH = isDivider ? Math.round(cellW * 0.62) : cellW;

  canvas.height = pad * 2 + layout.rows * cellH + (layout.rows - 1) * gap;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      const cx = pad + c * (cellW + gap);
      const cy = pad + r * (cellH + gap);

      drawRoundedRect(ctx, cx, cy, cellW, cellH, 10);
      if (invert) {
        ctx.fillStyle = '#000000';
        ctx.fill();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.restore();
      }

      // Keep 1:1 aspect ratio so dividers (perforation, dots, waves) never distort
      const iconSide = Math.round(cellW * scaleFactor);
      const ix = cx + Math.round((cellW - iconSide) / 2);
      const iy = cy + Math.round((cellH - iconSide) / 2);
      ctx.save();
      drawRoundedRect(ctx, cx + 2, cy + 2, cellW - 4, cellH - 4, 8);
      ctx.clip();
      ctx.drawImage(img, ix, iy, iconSide, iconSide);
      ctx.restore();
    }
  }

  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
}

async function renderLabelCanvas(
  border: LabelBorderId,
  title: string,
  subtitle: string,
  font: FontFamilyId,
  iconId: string | null,
  invert: boolean
): Promise<{ dataUrl: string; width: number; height: number }> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const H = 200;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bg = invert ? '#000000' : '#FFFFFF';
  const fg = invert ? '#FFFFFF' : '#000000';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, H);
  ctx.strokeStyle = fg;
  ctx.fillStyle = fg;

  const padX = 18;
  const padY = 16;
  const boxW = WIDTH - padX * 2;
  const boxH = H - padY * 2;

  if (border === 'oval') {
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(WIDTH / 2, H / 2, boxW / 2 - 4, boxH / 2 - 4, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(WIDTH / 2, H / 2, boxW / 2 - 14, boxH / 2 - 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (border === 'rounded') {
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, padX, padY, boxW, boxH, 24);
    ctx.stroke();
  } else if (border === 'double') {
    ctx.lineWidth = 5;
    drawRoundedRect(ctx, padX, padY, boxW, boxH, 10);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, padX + 9, padY + 9, boxW - 18, boxH - 18, 6);
    ctx.stroke();
    // Corner dots
    const dotPos = [
      [padX + 18, padY + 18],
      [WIDTH - padX - 18, padY + 18],
      [padX + 18, H - padY - 18],
      [WIDTH - padX - 18, H - padY - 18],
    ];
    for (const [dx, dy] of dotPos) {
      ctx.beginPath();
      ctx.arc(dx, dy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (border === 'stamp') {
    ctx.fillStyle = fg;
    drawRoundedRect(ctx, padX + 4, padY + 4, boxW - 8, boxH - 8, 6);
    ctx.fill();
    ctx.fillStyle = bg;
    const step = 18;
    for (let x = padX + 12; x <= WIDTH - padX - 12; x += step) {
      ctx.beginPath();
      ctx.arc(x, padY + 4, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, H - padY - 4, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let y = padY + 18; y <= H - padY - 18; y += step) {
      ctx.beginPath();
      ctx.arc(padX + 4, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(WIDTH - padX - 4, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    drawRoundedRect(ctx, padX + 14, padY + 14, boxW - 28, boxH - 28, 4);
    ctx.fill();
    ctx.strokeStyle = fg;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = fg;
  } else if (border === 'ribbon') {
    // Side swallowtails
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(8, 56);
    ctx.lineTo(44, 56);
    ctx.lineTo(44, H - 40);
    ctx.lineTo(8, H - 40);
    ctx.lineTo(24, (H + 16) / 2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(WIDTH - 8, 56);
    ctx.lineTo(WIDTH - 44, 56);
    ctx.lineTo(WIDTH - 44, H - 40);
    ctx.lineTo(WIDTH - 8, H - 40);
    ctx.lineTo(WIDTH - 24, (H + 16) / 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = bg;
    ctx.strokeStyle = fg;
    ctx.lineWidth = 5.5;
    drawRoundedRect(ctx, 34, 34, WIDTH - 68, H - 84, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fg;
  }

  // Optional icon
  const iconSticker = iconId ? getStickerById(iconId) : undefined;
  let textCenterY = border === 'ribbon' ? H / 2 - 8 : H / 2;
  if (iconSticker) {
    const iconImg = await loadImage(stickerToDataUrl(iconSticker, invert));
    const iconSize = 44;
    ctx.drawImage(iconImg, WIDTH / 2 - iconSize / 2, border === 'ribbon' ? 42 : 34, iconSize, iconSize);
    textCenterY += 24;
  }

  const fontStack =
    font === 'JetBrains Mono'
      ? '"JetBrains Mono", monospace'
      : font === 'Caveat'
        ? '"Caveat", cursive'
        : font === 'Oswald'
          ? '"Oswald", sans-serif'
          : '"Inter", system-ui, sans-serif';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;

  const titleText = title.trim() || 'НАЗВА';
  const subText = subtitle.trim();
  const titleSize = font === 'Caveat' ? 40 : titleText.length > 14 ? 26 : 34;
  ctx.font = `800 ${titleSize}px ${fontStack}`;

  const titleY = subText ? textCenterY - 12 : textCenterY;
  ctx.fillText(titleText, WIDTH / 2, titleY, WIDTH - 96);

  if (subText) {
    ctx.font = `700 15px "JetBrains Mono", monospace`;
    ctx.fillText(subText.toUpperCase(), WIDTH / 2, titleY + 30, WIDTH - 104);
  }

  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
}

async function renderQrSheet(
  payload: string,
  caption: string,
  qrSize: QrSizeId,
  invert: boolean
): Promise<{ dataUrl: string; width: number; height: number }> {
  const safePayload = payload.trim() || 'https://dinoprint.app';
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, safePayload, {
    width: qrSize,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: invert ? '#FFFFFF' : '#000000',
      light: invert ? '#000000' : '#FFFFFF',
    },
  });

  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = '700 17px "Inter", system-ui, sans-serif';
  const captionLines = caption.trim() ? wrapLines(measure, caption.trim(), WIDTH - 44) : [];

  const pad = 22;
  const totalH = pad + qrSize + (captionLines.length ? 16 + captionLines.length * 23 : 0) + pad;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = invert ? '#000000' : '#FFFFFF';
  ctx.fillRect(0, 0, WIDTH, totalH);

  // Subtle frame around QR
  ctx.strokeStyle = invert ? '#FFFFFF' : '#000000';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 14, 14, WIDTH - 28, totalH - 28, 12);
  ctx.stroke();

  const qx = Math.round((WIDTH - qrSize) / 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrCanvas, qx, pad);
  ctx.imageSmoothingEnabled = true;

  if (captionLines.length) {
    ctx.fillStyle = invert ? '#FFFFFF' : '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '700 17px "Inter", system-ui, sans-serif';
    let cy = pad + qrSize + 12;
    for (const line of captionLines) {
      ctx.fillText(line, WIDTH / 2, cy);
      cy += 23;
    }
  }

  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
}

export function StickersTab({ onPreview, onOpenInStudio, onAddToBatch }: StickersTabProps) {
  const [subTab, setSubTab] = useState<StickerSubTab>('stickers');

  // Stickers state
  const [category, setCategory] = useState<StickerCategory | 'all'>('all');
  const [selectedStickerId, setSelectedStickerId] = useState<string>(STICKER_CATALOG[0].id);
  const [sheetLayout, setSheetLayout] = useState<SheetLayoutId>('1x1');
  const [stickerSize, setStickerSize] = useState<StickerSizeId>('md');
  const [stickerInvert, setStickerInvert] = useState(false);

  // Label state
  const [labelBorder, setLabelBorder] = useState<LabelBorderId>('stamp');
  const [labelTitle, setLabelTitle] = useState('АРАБІКА');
  const [labelSubtitle, setLabelSubtitle] = useState('ЗЕРНО • 250 Г');
  const [labelFont, setLabelFont] = useState<FontFamilyId>('Oswald');
  const [labelIconId, setLabelIconId] = useState<string | null>('decor-coffee');
  const [labelInvert, setLabelInvert] = useState(false);

  // QR state
  const [qrMode, setQrMode] = useState<QrModeId>('text');
  const [qrText, setQrText] = useState('https://dinoprint.app');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiOpen, setWifiOpen] = useState(false);
  const [qrCaption, setQrCaption] = useState('Відскануй мене');
  const [qrSize, setQrSize] = useState<QrSizeId>(240);
  const [qrInvert, setQrInvert] = useState(false);

  const [preview, setPreview] = useState<{ dataUrl: string; width: number; height: number } | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);

  const showFeedback = useCallback((kind: 'success' | 'danger', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  const selectedSticker = getStickerById(selectedStickerId) ?? STICKER_CATALOG[0];
  const filteredStickers =
    category === 'all'
      ? STICKER_CATALOG
      : STICKER_CATALOG.filter((s) => s.category === category);

  const computedQrPayload =
    qrMode === 'wifi'
      ? `WIFI:T:${wifiOpen ? 'nopass' : 'WPA'};S:${escapeWifiField(wifiSsid || 'HomeWiFi')};P:${wifiOpen ? '' : escapeWifiField(wifiPass)};;`
      : qrText;

  const currentItemTitle =
    subTab === 'stickers'
      ? `${selectedSticker.name}${sheetLayout !== '1x1' ? ` (${sheetLayout})` : ''}`
      : subTab === 'label'
        ? `Ярлик: ${labelTitle || 'Новий'}`
        : qrMode === 'wifi'
          ? `Wi-Fi: ${wifiSsid || 'HomeWiFi'}`
          : 'QR-код';

  useEffect(() => {
    let active = true;
    const job =
      subTab === 'stickers'
        ? renderStickerSheet(selectedSticker, sheetLayout, stickerSize, stickerInvert)
        : subTab === 'label'
          ? renderLabelCanvas(labelBorder, labelTitle, labelSubtitle, labelFont, labelIconId, labelInvert)
          : renderQrSheet(computedQrPayload, qrCaption, qrSize, qrInvert);

    job
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch(() => {
        // Ignore transient render failure
      });

    return () => {
      active = false;
    };
  }, [
    subTab,
    selectedSticker,
    sheetLayout,
    stickerSize,
    stickerInvert,
    labelBorder,
    labelTitle,
    labelSubtitle,
    labelFont,
    labelIconId,
    labelInvert,
    computedQrPayload,
    qrCaption,
    qrSize,
    qrInvert,
  ]);

  const handlePreview = () => {
    if (!preview) return;
    onPreview({
      title: currentItemTitle,
      dataUrl: preview.dataUrl,
      kind: 'sticker',
      suggestedMode: 'fast',
    });
  };

  const handleOpenInStudio = () => {
    if (!preview) return;
    onOpenInStudio({
      id: `sticker-${Date.now()}`,
      source: 'sticker',
      dataUrl: preview.dataUrl,
      width: preview.width,
      height: preview.height,
    });
  };

  const handleAddToBatch = () => {
    if (!preview) return;
    const res = onAddToBatch({
      name: currentItemTitle,
      kind: 'sticker',
      dataUrl: preview.dataUrl,
      width: preview.width,
      height: preview.height,
      copies: 1,
    });
    if (res.allowed) {
      showFeedback('success', 'Додано в чергу друку!');
    } else {
      showFeedback('danger', res.reason || 'Не вдалося додати в чергу.');
    }
  };

  const heightMm = preview ? Math.round(preview.height / 8) : 0;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 pb-28 md:flex-row md:items-start md:p-6 md:pb-8">
      {/* Left controls */}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {/* Sub-tab bar */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5">
          {[
            { id: 'stickers' as const, label: 'Стікери', icon: Sparkles },
            { id: 'label' as const, label: 'Ярлик', icon: Tag },
            { id: 'qr' as const, label: 'QR-код', icon: QrCode },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* STICKERS */}
        {subTab === 'stickers' && (
          <>
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                {STICKER_CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  const count =
                    cat.id === 'all'
                      ? STICKER_CATALOG.length
                      : STICKER_CATALOG.filter((s) => s.category === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                        active
                          ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {cat.label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {filteredStickers.map((sticker) => {
                  const active = selectedStickerId === sticker.id;
                  return (
                    <button
                      key={sticker.id}
                      type="button"
                      onClick={() => setSelectedStickerId(sticker.id)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-[var(--border)] bg-white p-1.5">
                        <img
                          src={stickerToDataUrl(sticker, false)}
                          alt={sticker.name}
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <span className="line-clamp-1 text-center text-[10px] font-semibold text-[var(--ink)]">
                        {sticker.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                    Розмір
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SIZE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStickerSize(opt.id)}
                        className={`rounded-lg border px-2 py-2 text-xs font-bold ${
                          stickerSize === opt.id
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-2 flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                    <Grid3X3 className="h-3.5 w-3.5" />
                    Аркуш
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SHEET_LAYOUTS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setSheetLayout(l.id)}
                        className={`font-mono-num rounded-lg border px-1.5 py-2 text-xs font-bold ${
                          sheetLayout === l.id
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                    Колір фону
                  </span>
                  <button
                    type="button"
                    onClick={() => setStickerInvert((v) => !v)}
                    className={`w-full rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                      stickerInvert
                        ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                    }`}
                  >
                    {stickerInvert ? 'Інверсія: Чорний фон' : 'Звичайний: Білий фон'}
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        {/* LABEL MAKER */}
        {subTab === 'label' && (
          <section className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Головний напис</span>
                <input
                  type="text"
                  value={labelTitle}
                  onChange={(e) => setLabelTitle(e.target.value)}
                  placeholder="Наприклад, КАВА"
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm font-bold outline-none focus:border-[var(--accent)]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Підпис</span>
                <input
                  type="text"
                  value={labelSubtitle}
                  onChange={(e) => setLabelSubtitle(e.target.value)}
                  placeholder="ЗЕРНО • 250 Г"
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                />
              </label>
            </div>

            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                Рамка ярлика
              </span>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {LABEL_BORDERS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setLabelBorder(b.id)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-bold ${
                      labelBorder === b.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                  Шрифт
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {LABEL_FONTS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setLabelFont(f.id)}
                      className={`rounded-lg border px-2 py-2 text-xs font-bold ${
                        labelFont === f.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                  Фон
                </span>
                <button
                  type="button"
                  onClick={() => setLabelInvert((v) => !v)}
                  className={`w-full rounded-lg border px-3 py-2 text-xs font-bold ${
                    labelInvert
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                  }`}
                >
                  {labelInvert ? 'Інвертований (чорний фон)' : 'Класичний (білий фон)'}
                </button>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                  Іконка (необов’язково)
                </span>
                {labelIconId && (
                  <button
                    type="button"
                    onClick={() => setLabelIconId(null)}
                    className="text-xs font-semibold text-[var(--accent)] hover:underline"
                  >
                    Без іконки
                  </button>
                )}
              </div>
              <div className="dino-scroll flex gap-2 overflow-x-auto pb-1">
                {STICKER_CATALOG.filter((s) => s.category !== 'dividers' && s.category !== 'labels').map((s) => {
                  const active = labelIconId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setLabelIconId(active ? null : s.id)}
                      title={s.name}
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-white p-1.5 ${
                        active ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]' : 'border-[var(--border)]'
                      }`}
                    >
                      <img src={stickerToDataUrl(s, false)} alt={s.name} className="h-full w-full object-contain" />
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* QR CODE */}
        {subTab === 'qr' && (
          <section className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setQrMode('text')}
                className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-bold ${
                  qrMode === 'text'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                }`}
              >
                <QrCode className="h-4 w-4" />
                Текст / URL
              </button>
              <button
                type="button"
                onClick={() => setQrMode('wifi')}
                className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-bold ${
                  qrMode === 'wifi'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                }`}
              >
                <Wifi className="h-4 w-4" />
                Wi-Fi гість
              </button>
            </div>

            {qrMode === 'text' ? (
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Посилання або текст</span>
                <textarea
                  rows={3}
                  value={qrText}
                  onChange={(e) => setQrText(e.target.value)}
                  placeholder="https://example.com або будь-який текст…"
                  className="font-mono-num rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
                />
              </label>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-[var(--ink-secondary)]">Назва мережі (SSID)</span>
                  <input
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    placeholder="MyHomeWiFi"
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-[var(--ink-secondary)]">Пароль</span>
                  <input
                    type="text"
                    value={wifiPass}
                    disabled={wifiOpen}
                    onChange={(e) => setWifiPass(e.target.value)}
                    placeholder={wifiOpen ? 'Відкрита мережа' : '••••••••'}
                    className="font-mono-num rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)] disabled:opacity-50"
                  />
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink)] sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={wifiOpen}
                    onChange={(e) => setWifiOpen(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  Без пароля (відкрита мережа)
                </label>
              </div>
            )}

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">Підпис під QR (необов’язково)</span>
              <input
                type="text"
                value={qrCaption}
                onChange={(e) => setQrCaption(e.target.value)}
                placeholder="Наприклад, Гостьовий Wi-Fi"
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                  Розмір QR
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { v: 180 as const, label: 'Малий' },
                    { v: 240 as const, label: 'Середній' },
                    { v: 304 as const, label: 'Великий' },
                  ]).map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      onClick={() => setQrSize(opt.v)}
                      className={`rounded-lg border px-2 py-2 text-xs font-bold ${
                        qrSize === opt.v
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                  Стиль
                </span>
                <button
                  type="button"
                  onClick={() => setQrInvert((v) => !v)}
                  className={`w-full rounded-lg border px-3 py-2 text-xs font-bold ${
                    qrInvert
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                  }`}
                >
                  {qrInvert ? 'Інверсія (білий на чорному)' : 'Стандарт (чорний на білому)'}
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Right Preview */}
      <aside className="flex w-full shrink-0 flex-col gap-3 md:sticky md:top-20 md:w-[360px]">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--elevated)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              Прев’ю стікера
            </span>
            <span className="font-mono-num rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink)]">
              48 × {heightMm} мм
            </span>
          </div>

          <div className="flex justify-center py-2">
            <div className="thermal-paper thermal-paper-serrated w-full max-w-[300px] overflow-hidden rounded-[2px]">
              {preview ? (
                <img src={preview.dataUrl} alt={currentItemTitle} className="block h-auto w-full" />
              ) : (
                <div className="flex h-48 items-center justify-center text-xs text-neutral-500">
                  Рендер…
                </div>
              )}
            </div>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              feedback.kind === 'success'
                ? 'border-[var(--success)] bg-[var(--success-soft)] text-[var(--success)]'
                : 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handlePreview}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Printer className="h-4 w-4" />
            Прев'ю та друк
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleOpenInStudio}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2.5 text-xs font-bold text-[var(--ink)] hover:bg-[var(--elevated)]"
            >
              <PenLine className="h-3.5 w-3.5" />
              В редактор
            </button>
            <button
              type="button"
              onClick={handleAddToBatch}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2.5 text-xs font-bold text-[var(--ink)] hover:bg-[var(--elevated)]"
            >
              <Layers className="h-3.5 w-3.5" />
              + В чергу
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
