import { useEffect, useState, useCallback } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardList,
  Layers,
  ListChecks,
  PenLine,
  Plus,
  Printer,
  QrCode,
  Receipt,
  ShoppingBasket,
  Star,
  Target,
  Trash2,
} from 'lucide-react';
import type { BatchItem } from '../types/batch';
import type { EditorIncomingPayload } from '../types/editor';
import type { PreviewRequest } from '../types/app';
import {
  TODO_TEMPLATES,
  createTemplateDefaults,
  renderTodoToDataUrl,
  type TodoItem,
  type TodoState,
  type TodoTemplateId,
} from '../templates/todoRenderer';

export interface TodoTabProps {
  onPreview: (req: PreviewRequest) => void;
  onOpenInStudio: (payload: EditorIncomingPayload) => void;
  onAddToBatch: (item: Omit<BatchItem, 'id' | 'addedAt'>) => { allowed: boolean; reason?: string };
}

const DAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];

const TEMPLATE_ICONS: Record<TodoTemplateId, typeof ListChecks> = {
  daily: ListChecks,
  shopping: ShoppingBasket,
  habits: ClipboardList,
  pomodoro: Target,
  receipt: Receipt,
};

export function TodoTab({ onPreview, onOpenInStudio, onAddToBatch }: TodoTabProps) {
  const [state, setState] = useState<TodoState>(() => createTemplateDefaults('daily'));
  const [newItemText, setNewItemText] = useState('');
  const [preview, setPreview] = useState<{ dataUrl: string; width: number; height: number } | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);

  const showFeedback = useCallback((kind: 'success' | 'danger', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    let active = true;
    renderTodoToDataUrl(state)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch(() => {
        // Ignore transient render errors
      });
    return () => {
      active = false;
    };
  }, [state]);

  const switchTemplate = (template: TodoTemplateId) => {
    setState(createTemplateDefaults(template));
    setNewItemText('');
  };

  const addItem = () => {
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    if (state.template === 'habits' && state.items.length >= 8) {
      showFeedback('danger', 'У трекері звичок поміщається до 8 пунктів.');
      return;
    }
    const item: TodoItem = {
      id: `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      text: trimmed,
      done: false,
      priority: false,
      days: state.template === 'habits' ? [false, false, false, false, false, false, false] : undefined,
    };
    setState((prev) => ({ ...prev, items: [...prev.items, item] }));
    setNewItemText('');
  };

  const updateItem = (id: string, patch: Partial<TodoItem>) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const toggleHabitDay = (id: string, dayIdx: number) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== id) return item;
        const nextDays = item.days && item.days.length === 7 ? [...item.days] : [false, false, false, false, false, false, false];
        nextDays[dayIdx] = !nextDays[dayIdx];
        return { ...item, days: nextDays };
      }),
    }));
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= state.items.length) return;
    setState((prev) => {
      const next = [...prev.items];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, items: next };
    });
  };

  const removeItem = (id: string) => {
    setState((prev) => ({ ...prev, items: prev.items.filter((i) => i.id !== id) }));
  };

  const ensureRendered = async () => {
    if (preview) return preview;
    return renderTodoToDataUrl(state);
  };

  const handlePreview = async () => {
    const rendered = await ensureRendered();
    onPreview({
      title: state.title || 'Список',
      dataUrl: rendered.dataUrl,
      kind: 'todo',
      suggestedMode: 'fast',
    });
  };

  const handleOpenInStudio = async () => {
    const rendered = await ensureRendered();
    onOpenInStudio({
      id: `todo-${Date.now()}`,
      source: 'todo',
      dataUrl: rendered.dataUrl,
      width: rendered.width,
      height: rendered.height,
    });
  };

  const handleAddToBatch = async () => {
    const rendered = await ensureRendered();
    const res = onAddToBatch({
      name: state.title || 'Шаблон',
      kind: 'todo',
      dataUrl: rendered.dataUrl,
      width: rendered.width,
      height: rendered.height,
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
      {/* Left: Template & Controls */}
      <div className="flex flex-1 flex-col gap-4 min-w-0">
        {/* Template Switcher */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-tight text-[var(--ink)]">Оберіть шаблон</h2>
            <span className="font-mono-num text-[11px] font-semibold text-[var(--ink-secondary)]">
              384 px / 48 мм
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {TODO_TEMPLATES.map((tpl) => {
              const Icon = TEMPLATE_ICONS[tpl.id];
              const active = state.template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => switchTemplate(tpl.id)}
                  className={`flex flex-col items-start gap-1.5 rounded-lg border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[var(--accent)]' : ''}`} />
                  <span className="text-xs font-bold leading-tight text-[var(--ink)]">{tpl.label}</span>
                  <span className="text-[10px] leading-snug text-[var(--ink-secondary)]">
                    {tpl.shortDesc}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Header Fields */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
            Заголовок картки
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">Назва</span>
              <input
                type="text"
                value={state.title}
                onChange={(e) => setState((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Наприклад, План на день"
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm font-medium outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">Дата / мітка</span>
              <input
                type="text"
                value={state.date}
                onChange={(e) => setState((prev) => ({ ...prev, date: e.target.value }))}
                className="font-mono-num rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">Підзаголовок</span>
              <input
                type="text"
                value={state.subtitle}
                onChange={(e) => setState((prev) => ({ ...prev, subtitle: e.target.value }))}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>

          {state.template === 'pomodoro' && (
            <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[var(--border)] pt-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Ціль сесій:</span>
                {([4, 6, 8] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        focusTarget: n,
                        focusDone: Math.min(prev.focusDone, n),
                      }))
                    }
                    className={`font-mono-num rounded-md border px-2.5 py-1 text-xs font-bold ${
                      state.focusTarget === n
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Пройдено:</span>
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, focusDone: Math.max(0, prev.focusDone - 1) }))}
                  className="h-7 w-7 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm font-bold"
                >
                  −
                </button>
                <span className="font-mono-num w-10 text-center text-sm font-bold">
                  {state.focusDone}/{state.focusTarget}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      focusDone: Math.min(prev.focusTarget, prev.focusDone + 1),
                    }))
                  }
                  className="h-7 w-7 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm font-bold"
                >
                  +
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Items List Editor */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              {state.template === 'habits'
                ? `Звички (${state.items.length}/8)`
                : state.template === 'receipt'
                  ? 'Позиції чеку (необов’язково)'
                  : `Пункти списку (${state.items.length})`}
            </h3>
          </div>

          <div className="mb-3 flex gap-2">
            <input
              type="text"
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addItem();
                }
              }}
              placeholder={
                state.template === 'habits'
                  ? 'Нова звичка, наприклад «Спорт»'
                  : 'Новий пункт…'
              }
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={addItem}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-4 w-4" />
              Додати
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {state.items.map((item, idx) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2.5"
              >
                <div className="flex items-center gap-2">
                  {state.template !== 'habits' && (
                    <button
                      type="button"
                      onClick={() => updateItem(item.id, { done: !item.done })}
                      title="Позначити виконаним"
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        item.done
                          ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]'
                          : 'border-[var(--border-strong)] bg-[var(--surface)]'
                      }`}
                    >
                      {item.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </button>
                  )}

                  <input
                    type="text"
                    value={item.text}
                    onChange={(e) => updateItem(item.id, { text: e.target.value })}
                    className={`min-w-0 flex-1 bg-transparent text-sm outline-none ${
                      item.done && state.template !== 'habits'
                        ? 'line-through text-[var(--ink-secondary)]'
                        : 'text-[var(--ink)] font-medium'
                    }`}
                  />

                  <div className="flex shrink-0 items-center gap-1">
                    {state.template !== 'habits' && state.template !== 'receipt' && (
                      <button
                        type="button"
                        onClick={() => updateItem(item.id, { priority: !item.priority })}
                        title="Пріоритет"
                        className={`rounded p-1 transition-colors ${
                          item.priority
                            ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'text-[var(--ink-secondary)] hover:bg-[var(--elevated)]'
                        }`}
                      >
                        <Star className="h-4 w-4" fill={item.priority ? 'currentColor' : 'none'} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => moveItem(idx, -1)}
                      disabled={idx === 0}
                      title="Вгору"
                      className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--elevated)] disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, 1)}
                      disabled={idx === state.items.length - 1}
                      title="Вниз"
                      className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--elevated)] disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      title="Видалити"
                      className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {state.template === 'habits' && (
                  <div className="flex items-center justify-between gap-1 pt-1">
                    {DAY_SHORT.map((day, dIdx) => {
                      const checked = Boolean(item.days?.[dIdx]);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleHabitDay(item.id, dIdx)}
                          className={`flex h-8 flex-1 items-center justify-center rounded-md border text-[11px] font-bold transition-colors ${
                            checked
                              ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {state.items.length === 0 && (
              <p className="rounded-lg border border-dashed border-[var(--border-strong)] py-4 text-center text-xs text-[var(--ink-secondary)]">
                Список порожній — додайте перший пункт вище.
              </p>
            )}
          </div>
        </section>

        {/* Notes & QR Section */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              {state.template === 'receipt'
                ? 'Текст повідомлення чеку'
                : state.template === 'pomodoro'
                  ? 'Підпис блоку рефлексії'
                  : 'Нотатки внизу'}
            </span>
            <textarea
              rows={state.template === 'receipt' ? 4 : 2}
              value={state.notes}
              onChange={(e) => setState((prev) => ({ ...prev, notes: e.target.value }))}
              className="resize-y rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>

          {state.template === 'receipt' && (
            <div className="mt-4 border-t border-[var(--border)] pt-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
                  <QrCode className="h-4 w-4 text-[var(--accent)]" />
                  QR-код на чеку
                </span>
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, showQr: !prev.showQr }))}
                  className={`rounded-full border px-3 py-0.5 text-xs font-semibold transition-colors ${
                    state.showQr
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {state.showQr ? 'Увімкнено' : 'Вимкнено'}
                </button>
              </div>
              {state.showQr && (
                <input
                  type="text"
                  value={state.qrText}
                  onChange={(e) => setState((prev) => ({ ...prev, qrText: e.target.value }))}
                  placeholder="Посилання або текст для QR…"
                  className="font-mono-num w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
                />
              )}
            </div>
          )}
        </section>
      </div>

      {/* Right: Live 384px Thermal Paper Preview */}
      <aside className="flex w-full shrink-0 flex-col gap-3 md:sticky md:top-20 md:w-[360px]">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--elevated)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              Прев’ю чеку
            </span>
            <span className="font-mono-num rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink)]">
              48 × {heightMm} мм
            </span>
          </div>

          <div className="flex justify-center py-2">
            <div className="thermal-paper thermal-paper-serrated w-full max-w-[300px] overflow-hidden rounded-[2px]">
              {preview ? (
                <img
                  src={preview.dataUrl}
                  alt="Прев’ю списку"
                  className="block h-auto w-full"
                />
              ) : (
                <div className="flex h-64 items-center justify-center text-xs text-neutral-500">
                  Формування прев’ю…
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
