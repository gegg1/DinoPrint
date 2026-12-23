import QRCode from 'qrcode';

export type TodoTemplateId = 'daily' | 'shopping' | 'habits' | 'pomodoro' | 'receipt';

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  priority: boolean;
  days?: boolean[]; // 7 booleans: Пн..Нд
}

export interface TodoState {
  template: TodoTemplateId;
  title: string;
  date: string;
  subtitle: string;
  notes: string;
  items: TodoItem[];
  focusTarget: 4 | 6 | 8;
  focusDone: number;
  qrText: string;
  showQr: boolean;
}

export interface TodoTemplateMeta {
  id: TodoTemplateId;
  label: string;
  shortDesc: string;
}

export const TODO_TEMPLATES: TodoTemplateMeta[] = [
  { id: 'daily', label: 'Чекліст дня', shortDesc: 'Задачі, пріоритети та нотатки' },
  { id: 'shopping', label: 'Список покупок', shortDesc: 'Чорна шапка, номери та відріз' },
  { id: 'habits', label: 'Трекер звичок', shortDesc: 'Матриця Пн–Нд на 8 звичок' },
  { id: 'pomodoro', label: 'Focus / Задача', shortDesc: 'Таймери 4/6/8 і підзадачі' },
  { id: 'receipt', label: 'Чек-нотатка', shortDesc: 'Стиль касового чеку + QR' },
];

const WIDTH = 384;
const PAD = 18;
const INNER = WIDTH - PAD * 2;
const DAY_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];

export function formatTodayLabel(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export function formatNowTimestamp(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}.${yyyy}  ${hh}:${min}`;
}

function makeId(prefix: string, idx: number): string {
  return `${prefix}-${idx}-${Date.now().toString(36)}`;
}

export function createTemplateDefaults(template: TodoTemplateId): TodoState {
  const today = formatTodayLabel();
  switch (template) {
    case 'daily':
      return {
        template,
        title: 'План на день',
        date: today,
        subtitle: 'Головні справи',
        notes: 'Випити води, пройтися 20 хв на свіжому повітрі.',
        items: [
          { id: makeId('d', 1), text: 'Завершити дизайн етикеток', done: false, priority: true },
          { id: makeId('d', 2), text: 'Відправити посилку на пошті', done: false, priority: true },
          { id: makeId('d', 3), text: 'Купити каву в зернах', done: true, priority: false },
          { id: makeId('d', 4), text: 'Розібрати стіл і кабелі', done: false, priority: false },
        ],
        focusTarget: 4,
        focusDone: 1,
        qrText: '',
        showQr: false,
      };
    case 'shopping':
      return {
        template,
        title: 'СПИСОК ПОКУПОК',
        date: today,
        subtitle: 'Продукти та дрібниці',
        notes: 'Не забути еко-торбу!',
        items: [
          { id: makeId('s', 1), text: 'Молоко вівсяне 1 л', done: false, priority: false },
          { id: makeId('s', 2), text: 'Хліб на заквасці', done: false, priority: true },
          { id: makeId('s', 3), text: 'Авокадо — 2 шт', done: false, priority: false },
          { id: makeId('s', 4), text: 'Яблука сезонні — 1 кг', done: true, priority: false },
          { id: makeId('s', 5), text: 'Термопапір 57×30 мм', done: false, priority: true },
        ],
        focusTarget: 4,
        focusDone: 0,
        qrText: '',
        showQr: false,
      };
    case 'habits':
      return {
        template,
        title: 'Трекер звичок',
        date: `Тиждень • ${today}`,
        subtitle: 'Малі кроки щодня',
        notes: 'Фіксуй прогрес щовечора перед сном.',
        items: [
          { id: makeId('h', 1), text: 'Вода 2 л', done: false, priority: false, days: [true, true, true, false, false, false, false] },
          { id: makeId('h', 2), text: 'Читання 20 хв', done: false, priority: false, days: [true, false, true, true, false, false, false] },
          { id: makeId('h', 3), text: 'Зарядка зранку', done: false, priority: false, days: [true, true, false, false, false, false, false] },
          { id: makeId('h', 4), text: 'Без цукру', done: false, priority: false, days: [false, true, true, false, false, false, false] },
          { id: makeId('h', 5), text: 'Прогулянка', done: false, priority: false, days: [true, true, true, false, false, false, false] },
        ],
        focusTarget: 4,
        focusDone: 0,
        qrText: '',
        showQr: false,
      };
    case 'pomodoro':
      return {
        template,
        title: 'Розібрати архів фото і роздрукувати альбом',
        date: `До ${today}`,
        subtitle: 'Глибокий фокус • 25/5 хв',
        notes: 'Що вдалося найкраще:',
        items: [
          { id: makeId('p', 1), text: 'Відібрати 10 найкращих кадрів', done: true, priority: true },
          { id: makeId('p', 2), text: 'Налаштувати контраст і рамки', done: false, priority: true },
          { id: makeId('p', 3), text: 'Надрукувати двома партіями по 5', done: false, priority: false },
        ],
        focusTarget: 6,
        focusDone: 2,
        qrText: '',
        showQr: false,
      };
    case 'receipt':
      return {
        template,
        title: 'DINO PRINT EXPRESS',
        date: formatNowTimestamp(),
        subtitle: 'ЧЕК-НОТАТКА #042',
        notes: 'Нехай сьогодні буде день легких рішень, смачної кави і гарних ідей!\n\nЗапам’ятай: усе вийде вчасно.',
        items: [
          { id: makeId('r', 1), text: 'Тепла кава', done: true, priority: false },
          { id: makeId('r', 2), text: 'Ясна голова', done: true, priority: false },
        ],
        focusTarget: 4,
        focusDone: 0,
        qrText: 'https://dinoprint.app',
        showQr: true,
      };
  }
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const result: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      result.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) result.push(current);
        // Break overly long single words
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) result.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) result.push(current);
  }
  return result.length ? result : [''];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawDashedLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y: number,
  x2: number,
  dash = [6, 5],
  lineWidth = 2
) {
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = lineWidth;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawCheckmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color = '#FFFFFF',
  lineWidth = 3
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x + size * 0.22, y + size * 0.52);
  ctx.lineTo(x + size * 0.43, y + size * 0.74);
  ctx.lineTo(x + size * 0.8, y + size * 0.28);
  ctx.stroke();
  ctx.restore();
}

function drawDecorativeBarcode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  seedText: string
) {
  let seed = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    seed ^= seedText.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const nextBit = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return Math.abs(seed);
  };

  ctx.save();
  ctx.fillStyle = '#000000';
  let cx = x;
  const end = x + width;
  // Guard bars
  ctx.fillRect(cx, y, 3, height);
  cx += 5;
  ctx.fillRect(cx, y, 3, height);
  cx += 6;

  while (cx < end - 14) {
    const barW = [2, 3, 4, 2, 5][nextBit() % 5];
    const gapW = [2, 3, 4, 2][nextBit() % 4];
    if (cx + barW > end - 14) break;
    ctx.fillRect(cx, y, barW, height - 2);
    cx += barW + gapW;
  }

  ctx.fillRect(end - 8, y, 3, height);
  ctx.fillRect(end - 3, y, 3, height);
  ctx.restore();
}

function drawMiniDinoMark(ctx: CanvasRenderingContext2D, cx: number, y: number, size: number) {
  ctx.save();
  ctx.translate(cx - size / 2, y);
  const s = size / 100;
  ctx.scale(s, s);
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(52, 14);
  ctx.lineTo(84, 14);
  ctx.lineTo(84, 38);
  ctx.lineTo(72, 38);
  ctx.lineTo(72, 48);
  ctx.lineTo(62, 58);
  ctx.lineTo(62, 86);
  ctx.lineTo(48, 86);
  ctx.lineTo(48, 72);
  ctx.lineTo(38, 72);
  ctx.lineTo(38, 86);
  ctx.lineTo(24, 86);
  ctx.lineTo(24, 68);
  ctx.lineTo(12, 68);
  ctx.lineTo(12, 54);
  ctx.lineTo(34, 48);
  ctx.lineTo(34, 28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(64, 25, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function prepareCanvas(height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = Math.max(120, Math.ceil(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.textBaseline = 'top';
  return { canvas, ctx };
}

function renderDaily(state: TodoState): HTMLCanvasElement {
  const measure = prepareCanvas(400).ctx;
  measure.font = 'bold 26px "Inter", system-ui, sans-serif';
  const titleLines = wrapText(measure, state.title || 'План на день', INNER - 120);

  measure.font = '500 18px "Inter", system-ui, sans-serif';
  const itemLayouts = state.items.map((item) => {
    const lines = wrapText(measure, item.text || '...', INNER - (item.priority ? 66 : 42));
    return { item, lines, h: Math.max(36, lines.length * 24 + 14) };
  });

  measure.font = '500 15px "Inter", system-ui, sans-serif';
  const noteLines = state.notes.trim() ? wrapText(measure, state.notes, INNER - 28) : [];

  const doneCount = state.items.filter((i) => i.done).length;
  const totalH =
    PAD +
    Math.max(46, titleLines.length * 32) +
    (state.subtitle ? 26 : 0) +
    22 +
    (itemLayouts.length ? itemLayouts.reduce((s, l) => s + l.h, 0) : 44) +
    18 +
    (noteLines.length ? 34 + noteLines.length * 21 + 14 : 62) +
    32 +
    PAD;

  const { canvas, ctx } = prepareCanvas(totalH);
  let y = PAD;

  // Date badge top-right
  const dateText = state.date || formatTodayLabel();
  ctx.font = '700 13px "JetBrains Mono", monospace';
  const badgeW = Math.max(88, Math.ceil(ctx.measureText(dateText).width) + 20);
  drawRoundedRect(ctx, WIDTH - PAD - badgeW, y + 2, badgeW, 30, 6);
  ctx.fillStyle = '#000000';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(dateText, WIDTH - PAD - badgeW / 2, y + 10);

  // Title left
  ctx.textAlign = 'left';
  ctx.fillStyle = '#000000';
  ctx.font = '800 26px "Inter", system-ui, sans-serif';
  for (const line of titleLines) {
    ctx.fillText(line, PAD, y);
    y += 32;
  }
  y = Math.max(y, PAD + 44);

  if (state.subtitle) {
    ctx.font = '600 14px "Inter", system-ui, sans-serif';
    ctx.fillText(state.subtitle.toUpperCase(), PAD, y);
    y += 26;
  }

  // Thick hairline divider
  ctx.fillStyle = '#000000';
  ctx.fillRect(PAD, y + 2, INNER, 3);
  y += 18;

  // Items
  if (!itemLayouts.length) {
    ctx.font = 'italic 16px "Inter", system-ui, sans-serif';
    ctx.fillText('Додайте справи у списку…', PAD, y + 8);
    y += 44;
  } else {
    for (let i = 0; i < itemLayouts.length; i++) {
      const { item, lines, h } = itemLayouts[i];
      const boxY = y + 5;
      drawRoundedRect(ctx, PAD, boxY, 24, 24, 5);
      if (item.done) {
        ctx.fillStyle = '#000000';
        ctx.fill();
        drawCheckmark(ctx, PAD, boxY, 24, '#FFFFFF', 3);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#000000';
        ctx.stroke();
      }

      if (item.priority) {
        ctx.fillStyle = '#000000';
        drawStar(ctx, WIDTH - PAD - 12, boxY + 12, 10, 4.5);
      }

      ctx.fillStyle = '#000000';
      ctx.font = `${item.priority ? '700' : '500'} 18px "Inter", system-ui, sans-serif`;
      let ly = y + 6;
      for (const line of lines) {
        ctx.fillText(line, PAD + 36, ly);
        if (item.done) {
          const tw = ctx.measureText(line).width;
          ctx.fillRect(PAD + 36, ly + 10, tw, 2.2);
        }
        ly += 24;
      }

      y += h;
      if (i < itemLayouts.length - 1) {
        drawDashedLine(ctx, PAD + 36, y - 4, WIDTH - PAD, [3, 5], 1.2);
      }
    }
  }

  y += 14;

  // Notes footer box
  const notesBoxH = noteLines.length ? 30 + noteLines.length * 21 + 12 : 58;
  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#000000';
  drawRoundedRect(ctx, PAD, y, INNER, notesBoxH, 8);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#000000';
  ctx.font = '800 12px "Inter", system-ui, sans-serif';
  ctx.fillText('НОТАТКИ', PAD + 12, y + 10);

  if (noteLines.length) {
    ctx.font = '500 15px "Inter", system-ui, sans-serif';
    let ny = y + 29;
    for (const line of noteLines) {
      ctx.fillText(line, PAD + 12, ny);
      ny += 21;
    }
  } else {
    drawDashedLine(ctx, PAD + 12, y + 40, WIDTH - PAD - 12, [2, 4], 1.2);
  }
  y += notesBoxH + 14;

  // Summary strip
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`ВИКОНАНО: ${doneCount}/${state.items.length}`, PAD, y);
  ctx.textAlign = 'right';
  ctx.fillText('DINOPRINT', WIDTH - PAD, y);

  return canvas;
}

function renderShopping(state: TodoState): HTMLCanvasElement {
  const measure = prepareCanvas(400).ctx;
  measure.font = '800 24px "Oswald", "Inter", system-ui, sans-serif';
  const titleLines = wrapText(measure, (state.title || 'СПИСОК ПОКУПОК').toUpperCase(), INNER - 28);

  measure.font = '600 18px "Inter", system-ui, sans-serif';
  const itemLayouts = state.items.map((item) => {
    const lines = wrapText(measure, item.text || '...', INNER - 72);
    return { item, lines, h: Math.max(38, lines.length * 24 + 14) };
  });

  measure.font = '500 14px "Inter", system-ui, sans-serif';
  const noteLines = state.notes.trim() ? wrapText(measure, state.notes, INNER - 24) : [];

  const headerH = 26 + titleLines.length * 30 + (state.subtitle ? 22 : 0) + (state.date ? 20 : 0);
  const totalH =
    PAD +
    headerH +
    18 +
    (itemLayouts.length ? itemLayouts.reduce((s, l) => s + l.h, 0) : 44) +
    (noteLines.length ? noteLines.length * 20 + 20 : 0) +
    52 +
    PAD;

  const { canvas, ctx } = prepareCanvas(totalH);
  let y = PAD;

  // Inverted black header banner
  drawRoundedRect(ctx, PAD, y, INNER, headerH, 8);
  ctx.fillStyle = '#000000';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  let hy = y + 14;
  ctx.font = '800 24px "Oswald", "Inter", system-ui, sans-serif';
  for (const line of titleLines) {
    ctx.fillText(line, WIDTH / 2, hy);
    hy += 30;
  }
  if (state.subtitle) {
    ctx.font = '600 13px "Inter", system-ui, sans-serif';
    ctx.fillText(state.subtitle.toUpperCase(), WIDTH / 2, hy + 2);
    hy += 20;
  }
  if (state.date) {
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillText(state.date, WIDTH / 2, hy + 4);
  }
  y += headerH + 18;

  // Numbered shopping list with circle checkboxes
  ctx.textAlign = 'left';
  if (!itemLayouts.length) {
    ctx.fillStyle = '#000000';
    ctx.font = 'italic 16px "Inter", system-ui, sans-serif';
    ctx.fillText('Список порожній', PAD + 8, y + 8);
    y += 44;
  } else {
    for (let i = 0; i < itemLayouts.length; i++) {
      const { item, lines, h } = itemLayouts[i];
      const cy = y + 17;

      // Circle checkbox
      ctx.beginPath();
      ctx.arc(PAD + 13, cy, 12, 0, Math.PI * 2);
      if (item.done) {
        ctx.fillStyle = '#000000';
        ctx.fill();
        drawCheckmark(ctx, PAD + 2, cy - 11, 22, '#FFFFFF', 2.8);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#000000';
        ctx.stroke();
      }

      // Item number
      ctx.fillStyle = '#000000';
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillText(`${String(i + 1).padStart(2, '0')}.`, PAD + 34, y + 9);

      // Item text
      ctx.font = `${item.priority ? '800' : '600'} 18px "Inter", system-ui, sans-serif`;
      let ly = y + 6;
      for (const line of lines) {
        const display = item.priority && ly === y + 6 ? `★ ${line}` : line;
        ctx.fillText(display, PAD + 68, ly);
        if (item.done) {
          const tw = ctx.measureText(display).width;
          ctx.fillRect(PAD + 68, ly + 10, tw, 2.2);
        }
        ly += 24;
      }

      y += h;
      drawDashedLine(ctx, PAD, y - 3, WIDTH - PAD, [4, 4], 1.5);
    }
  }

  if (noteLines.length) {
    y += 10;
    ctx.fillStyle = '#000000';
    ctx.font = '600 14px "Inter", system-ui, sans-serif';
    for (const line of noteLines) {
      ctx.fillText(`• ${line}`, PAD + 6, y);
      y += 20;
    }
    y += 6;
  }

  // Dashed cut footer with count
  y += 14;
  drawDashedLine(ctx, 8, y, WIDTH - 8, [8, 6], 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(PAD, y - 10, 26, 20);
  ctx.fillStyle = '#000000';
  ctx.font = '700 16px "Inter", system-ui, sans-serif';
  ctx.fillText('✂', PAD + 4, y - 9);

  const remaining = state.items.filter((i) => !i.done).length;
  y += 16;
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`УСЬОГО: ${state.items.length} ШТ`, PAD, y);
  ctx.textAlign = 'right';
  ctx.fillText(`ЗАЛИШИЛОСЬ: ${remaining}`, WIDTH - PAD, y);

  return canvas;
}

function renderHabits(state: TodoState): HTMLCanvasElement {
  const habits = state.items.slice(0, 8);
  const labelColW = 148;
  const cellW = Math.floor((INNER - labelColW) / 7);
  const gridLeft = PAD + labelColW;
  const rowH = 38;

  const measure = prepareCanvas(200).ctx;
  measure.font = '500 14px "Inter", system-ui, sans-serif';
  const noteLines = state.notes.trim() ? wrapText(measure, state.notes, INNER) : [];

  const totalH =
    PAD +
    56 +
    (state.subtitle ? 20 : 0) +
    28 +
    Math.max(1, habits.length) * rowH +
    46 +
    (noteLines.length ? noteLines.length * 19 + 14 : 0) +
    PAD;

  const { canvas, ctx } = prepareCanvas(totalH);
  let y = PAD;

  // Header
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.font = '800 24px "Inter", system-ui, sans-serif';
  ctx.fillText(state.title || 'Трекер звичок', PAD, y);
  y += 30;
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText(state.date || formatTodayLabel(), PAD, y);
  if (state.subtitle) {
    ctx.textAlign = 'right';
    ctx.font = '600 13px "Inter", system-ui, sans-serif';
    ctx.fillText(state.subtitle, WIDTH - PAD, y);
  }
  y += 26;

  // Outer header bar
  ctx.fillStyle = '#000000';
  ctx.fillRect(PAD, y, INNER, 26);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.font = '700 12px "Inter", system-ui, sans-serif';
  ctx.fillText('ЗВИЧКА', PAD + 8, y + 7);

  ctx.textAlign = 'center';
  for (let d = 0; d < 7; d++) {
    ctx.fillText(DAY_LABELS[d], gridLeft + d * cellW + cellW / 2, y + 7);
  }
  y += 26;

  let checkedSlots = 0;
  const totalSlots = habits.length * 7;

  if (!habits.length) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(PAD, y, INNER, rowH);
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.font = 'italic 15px "Inter", system-ui, sans-serif';
    ctx.fillText('Додайте до 8 звичок', WIDTH / 2, y + 11);
    y += rowH;
  } else {
    habits.forEach((habit, idx) => {
      const days = habit.days && habit.days.length === 7 ? habit.days : [false, false, false, false, false, false, false];
      // Row border
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(PAD, y, INNER, rowH);

      // Habit name (clipped safely)
      ctx.save();
      ctx.beginPath();
      ctx.rect(PAD + 4, y + 2, labelColW - 8, rowH - 4);
      ctx.clip();
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'left';
      ctx.font = '700 14px "Inter", system-ui, sans-serif';
      const label = `${idx + 1}. ${habit.text || '...'}`;
      ctx.fillText(label, PAD + 6, y + 12);
      ctx.restore();

      // Vertical separator
      ctx.beginPath();
      ctx.moveTo(gridLeft, y);
      ctx.lineTo(gridLeft, y + rowH);
      ctx.stroke();

      // 7 day squares
      for (let d = 0; d < 7; d++) {
        const cx = gridLeft + d * cellW + cellW / 2;
        const cy = y + rowH / 2;
        const isOn = Boolean(days[d]);
        if (isOn) checkedSlots++;

        drawRoundedRect(ctx, cx - 9, cy - 9, 18, 18, 4);
        if (isOn) {
          ctx.fillStyle = '#000000';
          ctx.fill();
          drawCheckmark(ctx, cx - 9, cy - 9, 18, '#FFFFFF', 2.4);
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#000000';
          ctx.stroke();
        }
      }
      y += rowH;
    });
  }

  // Summary row with progress bar
  y += 14;
  const pct = totalSlots > 0 ? Math.round((checkedSlots / totalSlots) * 100) : 0;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.fillText(`ПРОГРЕС: ${checkedSlots}/${totalSlots}`, PAD, y);
  ctx.textAlign = 'right';
  ctx.fillText(`${pct}%`, WIDTH - PAD, y);
  y += 20;

  drawRoundedRect(ctx, PAD, y, INNER, 12, 6);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#000000';
  ctx.stroke();
  if (pct > 0) {
    drawRoundedRect(ctx, PAD + 2, y + 2, Math.max(8, ((INNER - 4) * pct) / 100), 8, 4);
    ctx.fillStyle = '#000000';
    ctx.fill();
  }
  y += 22;

  if (noteLines.length) {
    ctx.textAlign = 'left';
    ctx.font = '500 14px "Inter", system-ui, sans-serif';
    for (const line of noteLines) {
      ctx.fillText(line, PAD, y);
      y += 19;
    }
  }

  return canvas;
}

function renderPomodoro(state: TodoState): HTMLCanvasElement {
  const measure = prepareCanvas(400).ctx;
  measure.font = '800 22px "Inter", system-ui, sans-serif';
  const titleLines = wrapText(measure, state.title || 'Головна задача', INNER - 28);

  measure.font = '500 17px "Inter", system-ui, sans-serif';
  const subLayouts = state.items.map((item) => {
    const lines = wrapText(measure, item.text || '...', INNER - 44);
    return { item, lines, h: Math.max(32, lines.length * 22 + 12) };
  });

  const target = state.focusTarget || 4;
  const done = Math.max(0, Math.min(target, state.focusDone));
  const titleCardH = 28 + titleLines.length * 28 + (state.subtitle ? 22 : 0);

  const totalH =
    PAD +
    36 +
    titleCardH +
    18 +
    78 +
    18 +
    26 +
    (subLayouts.length ? subLayouts.reduce((s, l) => s + l.h, 0) : 36) +
    18 +
    76 +
    PAD;

  const { canvas, ctx } = prepareCanvas(totalH);
  let y = PAD;

  // Top label + deadline badge
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.fillText('FOCUS CARD', PAD, y + 7);

  if (state.date) {
    ctx.font = '700 12px "JetBrains Mono", monospace';
    const bw = Math.max(82, Math.ceil(ctx.measureText(state.date).width) + 18);
    drawRoundedRect(ctx, WIDTH - PAD - bw, y, bw, 26, 13);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(state.date, WIDTH - PAD - bw / 2, y + 7);
  }
  y += 36;

  // Task title framed card
  drawRoundedRect(ctx, PAD, y, INNER, titleCardH, 10);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#000000';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#000000';
  ctx.font = '800 22px "Inter", system-ui, sans-serif';
  let ty = y + 14;
  for (const line of titleLines) {
    ctx.fillText(line, PAD + 14, ty);
    ty += 28;
  }
  if (state.subtitle) {
    ctx.font = '600 13px "Inter", system-ui, sans-serif';
    ctx.fillText(state.subtitle, PAD + 14, ty + 2);
  }
  y += titleCardH + 18;

  // Focus circles bar
  drawRoundedRect(ctx, PAD, y, INNER, 74, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#000000';
  ctx.stroke();

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.font = '800 12px "JetBrains Mono", monospace';
  ctx.fillText(`ПОМОДОРО СЕСІЇ (${done}/${target})`, PAD + 14, y + 11);

  const circleGap = target === 8 ? 38 : target === 6 ? 48 : 62;
  const startX = WIDTH / 2 - ((target - 1) * circleGap) / 2;
  const cy = y + 46;
  const r = target === 8 ? 13 : 15;
  for (let i = 0; i < target; i++) {
    const cx = startX + i * circleGap;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (i < done) {
      ctx.fillStyle = '#000000';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.font = '800 12px "JetBrains Mono", monospace';
      ctx.fillText(String(i + 1), cx, cy - 6);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = '#000000';
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(String(i + 1), cx, cy - 6);
    }
  }
  y += 92;

  // Subtasks
  ctx.textAlign = 'left';
  ctx.fillStyle = '#000000';
  ctx.font = '800 12px "JetBrains Mono", monospace';
  ctx.fillText('ПІДЗАДАЧІ', PAD, y);
  y += 22;
  ctx.fillRect(PAD, y, INNER, 2);
  y += 8;

  if (!subLayouts.length) {
    ctx.font = 'italic 15px "Inter", system-ui, sans-serif';
    ctx.fillText('Без підзадач', PAD, y + 6);
    y += 34;
  } else {
    for (const { item, lines, h } of subLayouts) {
      drawRoundedRect(ctx, PAD, y + 5, 20, 20, 4);
      if (item.done) {
        ctx.fillStyle = '#000000';
        ctx.fill();
        drawCheckmark(ctx, PAD, y + 5, 20, '#FFFFFF', 2.6);
      } else {
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#000000';
        ctx.stroke();
      }
      ctx.fillStyle = '#000000';
      ctx.font = `${item.priority ? '700' : '500'} 17px "Inter", system-ui, sans-serif`;
      let ly = y + 5;
      for (const line of lines) {
        ctx.fillText(line, PAD + 32, ly);
        if (item.done) {
          const tw = ctx.measureText(line).width;
          ctx.fillRect(PAD + 32, ly + 9, tw, 2);
        }
        ly += 22;
      }
      y += h;
    }
  }

  y += 14;
  // Mini reflection lines
  ctx.fillStyle = '#000000';
  ctx.font = '800 12px "Inter", system-ui, sans-serif';
  ctx.fillText((state.notes.trim() || 'РЕФЛЕКСІЯ ПІСЛЯ ФОКУСУ:').toUpperCase(), PAD, y);
  y += 26;
  drawDashedLine(ctx, PAD, y, WIDTH - PAD, [4, 4], 1.5);
  y += 26;
  drawDashedLine(ctx, PAD, y, WIDTH - PAD, [4, 4], 1.5);

  return canvas;
}

async function renderReceipt(state: TodoState): Promise<HTMLCanvasElement> {
  const measure = prepareCanvas(400).ctx;
  measure.font = '500 16px "JetBrains Mono", monospace';
  const bodyText = state.notes.trim() || 'Нотатка для себе...';
  const bodyLines = wrapText(measure, bodyText, INNER - 12);

  let qrCanvas: HTMLCanvasElement | null = null;
  const qrPayload = state.qrText.trim();
  if (state.showQr && qrPayload) {
    qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, qrPayload, {
      width: 156,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    });
  }

  const totalH =
    PAD +
    52 + // dino mark
    32 + // shop title
    (state.subtitle ? 22 : 0) +
    22 + // timestamp
    24 + // dashed sep
    (state.items.length ? state.items.length * 24 + 22 : 0) +
    bodyLines.length * 23 +
    24 +
    (qrCanvas ? qrCanvas.height + 36 : 0) +
    22 +
    54 + // barcode
    42 + // thanks footer
    PAD;

  const { canvas, ctx } = prepareCanvas(totalH);
  let y = PAD;

  drawMiniDinoMark(ctx, WIDTH / 2, y, 48);
  y += 54;

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText((state.title || 'DINO PRINT').toUpperCase(), WIDTH / 2, y);
  y += 28;

  if (state.subtitle) {
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(state.subtitle.toUpperCase(), WIDTH / 2, y);
    y += 20;
  }

  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText(state.date || formatNowTimestamp(), WIDTH / 2, y);
  y += 24;

  drawDashedLine(ctx, PAD, y, WIDTH - PAD, [7, 5], 2);
  y += 14;

  // Optional short receipt lines from items
  if (state.items.length) {
    ctx.textAlign = 'left';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    for (const item of state.items) {
      ctx.fillText(item.text.slice(0, 26), PAD + 4, y);
      ctx.textAlign = 'right';
      ctx.fillText(item.done ? '[OK]' : '[  ]', WIDTH - PAD - 4, y);
      ctx.textAlign = 'left';
      y += 24;
    }
    y += 4;
    drawDashedLine(ctx, PAD, y, WIDTH - PAD, [3, 4], 1.5);
    y += 14;
  }

  // Body message
  ctx.textAlign = 'left';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  for (const line of bodyLines) {
    ctx.fillText(line, PAD + 6, y);
    y += 23;
  }
  y += 16;

  // Optional crisp QR code
  if (qrCanvas) {
    drawDashedLine(ctx, PAD, y, WIDTH - PAD, [3, 5], 1.5);
    y += 14;
    const qx = Math.floor((WIDTH - qrCanvas.width) / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrCanvas, qx, y);
    ctx.imageSmoothingEnabled = true;
    y += qrCanvas.height + 6;
    ctx.textAlign = 'center';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    const shortQr = qrPayload.length > 32 ? `${qrPayload.slice(0, 30)}…` : qrPayload;
    ctx.fillText(shortQr, WIDTH / 2, y);
    y += 18;
  }

  drawDashedLine(ctx, PAD, y, WIDTH - PAD, [7, 5], 2);
  y += 16;

  // Decorative barcode
  drawDecorativeBarcode(ctx, PAD + 20, y, INNER - 40, 44, `${state.title}|${state.date}|${bodyText}`);
  y += 50;

  ctx.textAlign = 'center';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillText('DINO-0042-MXW01', WIDTH / 2, y);
  y += 22;

  ctx.font = '800 15px "JetBrains Mono", monospace';
  ctx.fillText('★ ДЯКУЄМО! ★', WIDTH / 2, y);

  return canvas;
}

export async function renderTodoToCanvas(state: TodoState): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts
    }
  }

  switch (state.template) {
    case 'daily':
      return renderDaily(state);
    case 'shopping':
      return renderShopping(state);
    case 'habits':
      return renderHabits(state);
    case 'pomodoro':
      return renderPomodoro(state);
    case 'receipt':
      return renderReceipt(state);
  }
}

export async function renderTodoToDataUrl(
  state: TodoState
): Promise<{ dataUrl: string; width: number; height: number }> {
  const canvas = await renderTodoToCanvas(state);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
  };
}
