import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  Flame,
  ImagePlus,
  Layers,
  Minus,
  Plus,
  Printer,
  Square,
  Thermometer,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  HD_MAX_PHOTOS,
  canAddToBatch,
  canSwitchBatchMode,
  canUpdateBatchItemCopies,
  countBatchPhotos,
} from '../batch/batchRules';
import { usePrinter } from '../printer/usePrinter';
import type { BatchItem, BatchItemKind, BatchPrintSettings } from '../types/batch';
import { MAX_HEAD_TEMP_C, PRINTER_WIDTH, type PaperType, type PrintMode } from '../types/printer';

export interface BatchTabProps {
  items: BatchItem[];
  settings: BatchPrintSettings;
  paperType: PaperType;
  onUpdateSettings: (patch: Partial<BatchPrintSettings>) => void;
  onAddItems: (items: Omit<BatchItem, 'id' | 'addedAt'>[]) => { allowed: boolean; reason?: string };
  onRemoveItem: (id: string) => void;
  onUpdateCopies: (id: string, delta: number) => void;
  onMoveItem: (id: string, direction: 'up' | 'down') => void;
  onClearAll: () => void;
  onPreviewItem: (item: BatchItem) => void;
}

const KIND_LABELS: Record<BatchItemKind, string> = {
  photo: 'Фото',
  studio: 'Полотно',
  todo: 'Туду',
  sticker: 'Стікер',
};

const INTENSITY_PRESETS = [
  { val: 88, label: 'Негл.' },
  { val: 93, label: 'Серед.' },
  { val: 98, label: 'Глиб.' },
  { val: 100, label: 'Нетип.' },
] as const;
const GAP_PRESETS: (3 | 6 | 10)[] = [3, 6, 10];

async function fileToResizedBatchItem(file: File): Promise<Omit<BatchItem, 'id' | 'addedAt'>> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не вдалося прочитати файл'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Не вдалося відкрити зображення'));
    el.src = dataUrl;
  });

  const targetW = PRINTER_WIDTH;
  const targetH = Math.max(48, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * targetW));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return {
    name: file.name.replace(/\.[^.]+$/, '') || 'Фото',
    kind: 'photo',
    dataUrl: canvas.toDataURL('image/png'),
    width: targetW,
    height: targetH,
    copies: 1,
  };
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function BatchTab({
  items,
  settings,
  paperType,
  onUpdateSettings,
  onAddItems,
  onRemoveItem,
  onUpdateCopies,
  onMoveItem,
  onClearAll,
  onPreviewItem,
}: BatchTabProps) {
  const printer = usePrinter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelRef = useRef(false);

  const [limitWarning, setLimitWarning] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isAddingFiles, setIsAddingFiles] = useState(false);

  // Batch execution state
  const [isRunning, setIsRunning] = useState(false);
  const [runIndex, setRunIndex] = useState(0);
  const [runTotal, setRunTotal] = useState(0);
  const [runLabel, setRunLabel] = useState('');
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [runBanner, setRunBanner] = useState<{ kind: 'success' | 'warning' | 'danger'; text: string } | null>(null);

  const photoCount = countBatchPhotos(items);
  const totalPrints = items.reduce((s, i) => s + Math.max(1, i.copies), 0);
  const isOverLimitInHd = settings.mode === 'hd' && photoCount > HD_MAX_PHOTOS;
  const isHeadHot = printer.status !== null && printer.status.headTempC > MAX_HEAD_TEMP_C;

  const handleModeSwitch = (targetMode: PrintMode) => {
    const check = canSwitchBatchMode(items, targetMode);
    if (!check.allowed) {
      setLimitWarning(
        check.reason ||
          `У режимі HD не можна друкувати більше ${HD_MAX_PHOTOS} фото за раз — термоголовка може перегрітися.`
      );
      return;
    }
    setLimitWarning(null);
    onUpdateSettings({
      mode: targetMode,
      intensity: targetMode === 'hd' ? 98 : 93,
    });
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    // Check thermal limit before expensive canvas resizing
    const prospective = files.map(() => ({ kind: 'photo' as const, copies: 1 }));
    const check = canAddToBatch(items, prospective, settings.mode);
    if (!check.allowed) {
      setLimitWarning(
        check.reason ||
          `У режимі HD не можна додати більше ${HD_MAX_PHOTOS} фото за раз — термоголовка може перегрітися.`
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setIsAddingFiles(true);
    try {
      const built: Omit<BatchItem, 'id' | 'addedAt'>[] = [];
      for (const file of files) {
        built.push(await fileToResizedBatchItem(file));
      }
      const res = onAddItems(built);
      if (!res.allowed) {
        setLimitWarning(res.reason || 'Перевищено ліміт фото для режиму HD.');
      } else {
        setLimitWarning(null);
      }
    } catch {
      setLimitWarning('Не вдалося обробити одне з обраних зображень.');
    } finally {
      setIsAddingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCopyChange = (item: BatchItem, delta: number) => {
    const nextCopies = item.copies + delta;
    if (nextCopies < 1) return;
    if (delta > 0) {
      const check = canUpdateBatchItemCopies(items, item.id, nextCopies, settings.mode);
      if (!check.allowed) {
        setLimitWarning(
          check.reason ||
            `У режимі HD не можна друкувати більше ${HD_MAX_PHOTOS} фото за раз — термоголовка може перегрітися.`
        );
        return;
      }
    }
    setLimitWarning(null);
    onUpdateCopies(item.id, delta);
  };

  const handleRemove = (id: string) => {
    onRemoveItem(id);
    setLimitWarning(null);
  };

  const handleCancelBatch = async () => {
    cancelRef.current = true;
    setCooldownLeft(0);
    await printer.cancelPrint();
    setRunBanner({ kind: 'warning', text: 'Пакетний друк скасовано користувачем.' });
  };

  const handleStartBatch = async () => {
    if (items.length === 0) return;

    const modeCheck = canSwitchBatchMode(items, settings.mode);
    if (!modeCheck.allowed) {
      setLimitWarning(modeCheck.reason || 'Перевищено ліміт фото для режиму HD.');
      return;
    }

    if (!printer.isReadyToPrint) {
      setRunBanner({
        kind: 'warning',
        text: 'Спочатку підключіть принтер або увімкніть демо-режим у верхній панелі.',
      });
      return;
    }

    const jobs: { item: BatchItem; copyNo: number; totalCopies: number }[] = [];
    for (const item of items) {
      const copies = Math.max(1, item.copies);
      for (let c = 1; c <= copies; c++) {
        jobs.push({ item, copyNo: c, totalCopies: copies });
      }
    }

    cancelRef.current = false;
    setIsRunning(true);
    setRunBanner(null);
    setLimitWarning(null);
    setRunTotal(jobs.length);
    setRunIndex(0);

    try {
      for (let i = 0; i < jobs.length; i++) {
        if (cancelRef.current) break;

        // Check head temperature before each item
        const latestTemp = printer.status?.headTempC ?? 0;
        if (latestTemp > MAX_HEAD_TEMP_C) {
          setRunBanner({
            kind: 'danger',
            text: `Зупинено: термоголовка нагрілась до ${latestTemp}°C (макс. ${MAX_HEAD_TEMP_C}°C). Дайте принтеру охолонути.`,
          });
          return;
        }

        const job = jobs[i];
        setRunIndex(i + 1);
        setRunLabel(
          job.totalCopies > 1
            ? `${job.item.name} (${job.copyNo}/${job.totalCopies})`
            : job.item.name
        );

        await printer.printDataUrl(job.item.dataUrl, {
          mode: settings.mode,
          intensity: settings.intensity,
          feedTailMm: paperType === 'labels' ? 0 : settings.gapMm,
          gamma: settings.mode === 'hd' ? 1.18 : 1.22,
          contrast: settings.mode === 'hd' ? 12 : 12,
          sharpen: settings.mode === 'hd' ? 10 : 15,
          dither: 'floyd',
          brightness: 0,
          invert: false,
          orientation: 'portrait',
          paperType,
        });

        // Cooldown pause between consecutive HD photos
        const nextJob = jobs[i + 1];
        if (
          !cancelRef.current &&
          nextJob &&
          settings.mode === 'hd' &&
          job.item.kind === 'photo' &&
          nextJob.item.kind === 'photo' &&
          settings.cooldownSec > 0
        ) {
          for (let sec = settings.cooldownSec; sec > 0; sec--) {
            if (cancelRef.current) break;
            setCooldownLeft(sec);
            await waitMs(1000);
          }
          setCooldownLeft(0);
        }
      }

      if (!cancelRef.current) {
        setRunBanner({
          kind: 'success',
          text: `Готово! Успішно надруковано ${jobs.length} елемент(ів).`,
        });
      }
    } catch (err) {
      if (!cancelRef.current) {
        const msg = err instanceof Error ? err.message : 'Помилка під час друку черги.';
        setRunBanner({ kind: 'danger', text: msg });
      }
    } finally {
      setCooldownLeft(0);
      setIsRunning(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 pb-28 md:p-6 md:pb-8">
      {/* Header & Mode Selector */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold tracking-tight text-[var(--ink)]">Черга пакетного друку</h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Послідовний друк із захистом термоголовки від перегріву.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {printer.status && (
              <span
                className={`font-mono-num inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold ${
                  isHeadHot
                    ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                }`}
              >
                <Thermometer className="h-3.5 w-3.5" />
                {printer.status.headTempC}°C
              </span>
            )}
            <span
              className={`font-mono-num inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${
                isOverLimitInHd
                  ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                  : settings.mode === 'hd'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
              }`}
            >
              {settings.mode === 'hd' ? `${photoCount} / ${HD_MAX_PHOTOS} фото` : `${photoCount} фото`}
            </span>
          </div>
        </div>

        {/* Mode cards */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => handleModeSwitch('fast')}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
              settings.mode === 'fast'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
            }`}
          >
            <Zap
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                settings.mode === 'fast' ? 'text-[var(--accent)]' : 'text-[var(--ink-secondary)]'
              }`}
            />
            <div>
              <div className="text-sm font-bold text-[var(--ink)]">Швидкий (High Speed, без ліміту)</div>
              <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                Ідеально для чеків, тудушок, стікерів та великих партій фото.
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => handleModeSwitch('hd')}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
              settings.mode === 'hd'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
            }`}
          >
            <Flame
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                settings.mode === 'hd' ? 'text-[var(--accent)]' : 'text-[var(--ink-secondary)]'
              }`}
            />
            <div>
              <div className="text-sm font-bold text-[var(--ink)]">HD (4bpp, макс. 5 фото)</div>
              <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                16 відтінків сірого. Автоматична пауза охолодження між кадрами.
              </div>
            </div>
          </button>
        </div>

        {/* Settings Row: Intensity, Gap, Cooldown */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-3">
          <div>
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              Концентрація
            </span>
            <div className="grid grid-cols-4 gap-1">
              {INTENSITY_PRESETS.map(({ val, label }) => (
                <button
                  key={val}
                  type="button"
                  disabled={isRunning}
                  onClick={() => onUpdateSettings({ intensity: val })}
                  className={`rounded-lg border py-1 text-center ${
                    settings.intensity === val
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                  }`}
                >
                  <span className="block text-[9px] font-semibold leading-tight">{label}</span>
                  <span className="font-mono-num block text-[10px] opacity-85">{val}%</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              Відступ між кадрами
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {GAP_PRESETS.map((mm) => (
                <button
                  key={mm}
                  type="button"
                  disabled={isRunning}
                  onClick={() => onUpdateSettings({ gapMm: mm })}
                  className={`font-mono-num rounded-lg border py-1.5 text-xs font-bold ${
                    settings.gapMm === mm
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                  }`}
                >
                  {mm} мм
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                Пауза HD
              </span>
              <span className="font-mono-num text-xs font-bold text-[var(--ink)]">
                {settings.cooldownSec} с
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={1}
              disabled={isRunning}
              value={settings.cooldownSec}
              onChange={(e) => onUpdateSettings({ cooldownSec: Number(e.target.value) })}
              className="dino-slider mt-2 w-full"
            />
          </div>
        </div>
      </section>

      {/* HD Limit Warning Banner */}
      {limitWarning && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[var(--warning)] bg-[var(--warning-soft)] p-3.5 text-sm text-[var(--warning)]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="flex-1">
            <div className="font-bold">Обмеження безпеки термоголовки</div>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--ink)]">{limitWarning}</p>
          </div>
          <button
            type="button"
            onClick={() => setLimitWarning(null)}
            className="text-xs font-bold underline"
          >
            Закрити
          </button>
        </div>
      )}

      {/* Overheat Live Warning */}
      {isHeadHot && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-[var(--danger)] bg-[var(--danger-soft)] p-3.5 text-xs font-semibold text-[var(--danger)]"
        >
          <Thermometer className="h-5 w-5 shrink-0" />
          <span>
            Увага! Температура термоголовки {printer.status?.headTempC}°C (ліміт {MAX_HEAD_TEMP_C}°C).
            Зачекайте охолодження перед запуском черги.
          </span>
        </div>
      )}

      {/* Status Banner */}
      {runBanner && (
        <div
          className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            runBanner.kind === 'success'
              ? 'border-[var(--success)] bg-[var(--success-soft)] text-[var(--success)]'
              : runBanner.kind === 'warning'
                ? 'border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]'
                : 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
          }`}
        >
          {runBanner.kind === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{runBanner.text}</span>
        </div>
      )}

      {/* Active Print Progress */}
      {isRunning && (
        <section className="rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-[var(--ink)]">
              {cooldownLeft > 0
                ? `Охолодження головки… (${cooldownLeft} с)`
                : `Друк ${runIndex} / ${runTotal}: ${runLabel}`}
            </div>
            <button
              type="button"
              onClick={handleCancelBatch}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--danger)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--danger)]"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Скасувати
            </button>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-300"
              style={{
                width: `${
                  runTotal > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (((runIndex - 1) + (printer.progress?.percent ?? 0) / 100) / runTotal) * 100
                        )
                      )
                    : 0
                }%`,
              }}
            />
          </div>
          {printer.progress && cooldownLeft === 0 && (
            <p className="font-mono-num mt-1.5 text-[11px] text-[var(--ink-secondary)]">
              {printer.progress.message} • {printer.progress.percent}%
            </p>
          )}
        </section>
      )}

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => handleFilesSelected(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            disabled={isRunning || isAddingFiles}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-bold text-[var(--ink)] hover:bg-[var(--elevated)] disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4 text-[var(--accent)]" />
            {isAddingFiles ? 'Обробка…' : 'Додати фото'}
          </button>

          {items.length > 0 && (
            confirmClear ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--danger)] bg-[var(--danger-soft)] px-2.5 py-1.5 text-xs">
                <span className="font-semibold text-[var(--danger)]">Очистити все?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                    setLimitWarning(null);
                  }}
                  className="rounded-md bg-[var(--danger)] px-2 py-0.5 font-bold text-white"
                >
                  Так
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-1.5 font-semibold text-[var(--ink)]"
                >
                  Ні
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isRunning}
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--danger)] hover:text-[var(--danger)] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Очистити
              </button>
            )
          )}
        </div>

        <button
          type="button"
          disabled={items.length === 0 || isRunning || isHeadHot}
          onClick={handleStartBatch}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45"
        >
          <Printer className="h-4 w-4" />
          Друкувати чергу ({totalPrints})
        </button>
      </div>

      {/* Queue List */}
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--elevated)] text-[var(--ink-secondary)]">
            <Layers className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-[var(--ink)]">Черга порожня</p>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Додайте кілька фото кнопкою вище або натисніть «+ В чергу» в інших вкладках.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5"
            >
              {/* Thumbnail */}
              <button
                type="button"
                onClick={() => onPreviewItem(item)}
                className="relative h-20 w-16 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-white"
              >
                <img
                  src={item.dataUrl}
                  alt={item.name}
                  className="h-full w-full object-cover object-top"
                />
              </button>

              {/* Details */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num text-[11px] font-bold text-[var(--ink-secondary)]">
                    #{idx + 1}
                  </span>
                  <span className="rounded bg-[var(--elevated)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                    {KIND_LABELS[item.kind]}
                  </span>
                </div>
                <p className="mt-1 truncate text-sm font-bold text-[var(--ink)]">{item.name}</p>
                <p className="font-mono-num text-[11px] text-[var(--ink-secondary)]">
                  48 × {Math.round(item.height / 8)} мм
                </p>

                {/* Copies control */}
                <div className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5">
                  <button
                    type="button"
                    disabled={isRunning || item.copies <= 1}
                    onClick={() => handleCopyChange(item, -1)}
                    className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink)] hover:bg-[var(--elevated)] disabled:opacity-30"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono-num min-w-[3.2rem] text-center text-xs font-bold text-[var(--ink)]">
                    {item.copies} шт
                  </span>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => handleCopyChange(item, 1)}
                    className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink)] hover:bg-[var(--elevated)] disabled:opacity-30"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Actions */}
              <div className="flex shrink-0 flex-col gap-1">
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={isRunning || idx === 0}
                    onClick={() => onMoveItem(item.id, 'up')}
                    title="Вгору"
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink)] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isRunning || idx === items.length - 1}
                    onClick={() => onMoveItem(item.id, 'down')}
                    title="Вниз"
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink)] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => onPreviewItem(item)}
                    title="Перегляд"
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-1.5 text-[var(--ink-secondary)] hover:text-[var(--accent)]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => handleRemove(item.id)}
                    title="Видалити"
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-1.5 text-[var(--ink-secondary)] hover:border-[var(--danger)] hover:text-[var(--danger)] disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
