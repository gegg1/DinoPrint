import { useState } from 'react';
import { BookOpen, CheckCircle2, Flame, Scissors, ScrollText, X, XCircle } from 'lucide-react';

export interface TutorialsModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'paper' | 'tear' | 'modes';
}

type TutorialTab = 'paper' | 'tear' | 'modes';

function PaperReplaceDiagram() {
  return (
    <div className="space-y-3">
      <div
        className="overflow-hidden rounded-xl border p-3"
        style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
      >
        <svg viewBox="0 0 360 135" className="h-auto w-full" fill="none" aria-label="Схема заміни термопаперу">
          {/* Step 1: Open lid */}
          <g transform="translate(8, 12)">
            <rect x="0" y="0" width="102" height="108" rx="10" fill="#FFFFFF" stroke="#E2DFD7" strokeWidth="1.5" />
            <rect x="18" y="48" width="66" height="40" rx="8" fill="#FAF9F5" stroke="#141413" strokeWidth="2.5" />
            <path d="M22 48 L44 20 L84 34 L76 48" fill="#EFECE4" stroke="#141413" strokeWidth="2.5" strokeLinejoin="round" />
            <rect x="14" y="60" width="6" height="14" rx="2" fill="#D9481E" />
            <path d="M12 52 L6 46 M10 66 L2 66" stroke="#D9481E" strokeWidth="2" strokeLinecap="round" />
            <text x="51" y="101" textAnchor="middle" fontSize="10" fontWeight="700" fill="#141413">1. Відкрийте кришку</text>
          </g>

          {/* Arrow 1 */}
          <path d="M114 66 L124 66" stroke="#6B685E" strokeWidth="2" strokeLinecap="round" />
          <path d="M120 62 L124 66 L120 70" stroke="#6B685E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

          {/* Step 2: Nail scratch test */}
          <g transform="translate(129, 12)">
            <rect x="0" y="0" width="102" height="108" rx="10" fill="#FFFFFF" stroke="#E2DFD7" strokeWidth="1.5" />
            <rect x="20" y="26" width="62" height="52" rx="4" fill="#FAF9F5" stroke="#141413" strokeWidth="2" />
            <path d="M32 58 Q51 46 70 40" stroke="#141413" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="71" cy="39" r="5" fill="#D9481E" />
            <text x="51" y="90" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#6B685E">Темна риска = активна</text>
            <text x="51" y="101" textAnchor="middle" fontSize="10" fontWeight="700" fill="#141413">2. Тест нігтем</text>
          </g>

          {/* Arrow 2 */}
          <path d="M235 66 L245 66" stroke="#6B685E" strokeWidth="2" strokeLinecap="round" />
          <path d="M241 62 L245 66 L241 70" stroke="#6B685E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

          {/* Step 3: Insert roll with tail */}
          <g transform="translate(250, 12)">
            <rect x="0" y="0" width="102" height="108" rx="10" fill="#FFFFFF" stroke="#E2DFD7" strokeWidth="1.5" />
            <rect x="18" y="42" width="66" height="44" rx="8" fill="#FAF9F5" stroke="#141413" strokeWidth="2.5" />
            <circle cx="48" cy="64" r="15" fill="#FFFFFF" stroke="#141413" strokeWidth="2.5" />
            <circle cx="48" cy="64" r="5" fill="#141413" />
            {/* Paper tail coming up and out */}
            <path d="M62 60 L62 34 L72 22" fill="none" stroke="#D9481E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M66 26 L72 22 L73 29" stroke="#D9481E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <text x="51" y="101" textAnchor="middle" fontSize="10" fontWeight="700" fill="#141413">3. Хвостик 1–2 см</text>
          </g>
        </svg>
      </div>

      <ol className="space-y-2 text-xs leading-relaxed">
        <li
          className="flex items-start gap-2.5 rounded-xl border p-3"
          style={{ backgroundColor: 'var(--elevated)', borderColor: 'var(--border)' }}
        >
          <span
            className="font-mono-num flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
            style={{ backgroundColor: 'var(--ink)', color: 'var(--surface)' }}
          >
            1
          </span>
          <span>
            Натисніть бічну засувку або кнопку, щоб плавно відкрити кришку відсіку з папером.
          </span>
        </li>
        <li
          className="flex items-start gap-2.5 rounded-xl border p-3"
          style={{ backgroundColor: 'var(--elevated)', borderColor: 'var(--border)' }}
        >
          <span
            className="font-mono-num flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
            style={{ backgroundColor: 'var(--ink)', color: 'var(--surface)' }}
          >
            2
          </span>
          <span>
            <strong>Перевірте сторону:</strong> проведіть нігтем по стрічці — сторона, на якій
            залишається темна риска, є робочим термошаром.
          </span>
        </li>
        <li
          className="flex items-start gap-2.5 rounded-xl border p-3"
          style={{ backgroundColor: 'var(--elevated)', borderColor: 'var(--border)' }}
        >
          <span
            className="font-mono-num flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
            style={{ backgroundColor: 'var(--ink)', color: 'var(--surface)' }}
          >
            3
          </span>
          <span>
            Покладіть рулон так, щоб <strong>робоча сторона дивилась на термоголовку</strong>,
            витягніть хвостик <strong>1–2 см</strong> назовні та закрийте кришку до легкого
            клацання.
          </span>
        </li>
        <li
          className="flex items-start gap-2.5 rounded-xl border p-3"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--ink-secondary)' }}
        >
          <ScrollText className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Для <strong>етикеток з пробілами</strong> увімкніть режим «Етикетки» в Налаштуваннях
            та натисніть «Калібрувати етикетку».
          </span>
        </li>
      </ol>
    </div>
  );
}

function TearGuideDiagram() {
  return (
    <div className="space-y-3">
      <div
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
      >
        {/* Wrong way */}
        <div
          className="rounded-xl border p-3"
          style={{ backgroundColor: 'var(--danger-soft)', borderColor: 'var(--danger)' }}
        >
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--danger)' }}>
            <XCircle className="h-4 w-4" />
            Неправильно
          </div>
          <svg viewBox="0 0 180 120" className="h-auto w-full rounded-lg bg-[#FAF9F5]" fill="none" aria-label="Не тягніть папір прямо вгору">
            {/* Printer slot + teeth */}
            <rect x="20" y="74" width="140" height="30" rx="6" fill="#141413" />
            <path d="M30 74 L35 67 L40 74 L45 67 L50 74 L55 67 L60 74 L65 67 L70 74 L75 67 L80 74 L85 67 L90 74 L95 67 L100 74 L105 67 L110 74 L115 67 L120 74 L125 67 L130 74 L135 67 L140 74 L145 67 L150 74" fill="#6B685E" />
            {/* Torn jagged paper pulled straight up */}
            <path d="M44 74 L44 36 L68 42 L86 24 L110 38 L136 28 L136 74 Z" fill="#FFFFFF" stroke="#141413" strokeWidth="2" />
            {/* Up arrow */}
            <path d="M90 62 L90 12" stroke="#DC2626" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M81 22 L90 11 L99 22" stroke="#DC2626" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p className="mt-2 text-[11px] leading-snug" style={{ color: 'var(--ink)' }}>
            Якщо тягнути прямо вгору або по центру — край рветься криво, а стрічка заминається.
          </p>
        </div>

        {/* Right way */}
        <div
          className="rounded-xl border p-3"
          style={{ backgroundColor: 'var(--success-soft)', borderColor: 'var(--success)' }}
        >
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--success)' }}>
            <CheckCircle2 className="h-4 w-4" />
            Правильно (рівний край)
          </div>
          <svg viewBox="0 0 180 120" className="h-auto w-full rounded-lg bg-[#FAF9F5]" fill="none" aria-label="Тягніть з краю вниз, потім вбік">
            {/* Printer slot + teeth */}
            <rect x="20" y="74" width="140" height="30" rx="6" fill="#141413" />
            <path d="M30 74 L35 67 L40 74 L45 67 L50 74 L55 67 L60 74 L65 67 L70 74 L75 67 L80 74 L85 67 L90 74 L95 67 L100 74 L105 67 L110 74 L115 67 L120 74 L125 67 L130 74 L135 67 L140 74 L145 67 L150 74" fill="#6B685E" />
            {/* Clean paper strip */}
            <rect x="44" y="24" width="92" height="50" fill="#FFFFFF" stroke="#141413" strokeWidth="2" />
            <line x1="56" y1="36" x2="122" y2="36" stroke="#D1CEC4" strokeWidth="2" strokeLinecap="round" />
            <line x1="56" y1="45" x2="108" y2="45" stroke="#D1CEC4" strokeWidth="2" strokeLinecap="round" />
            {/* Step 1: down from left edge */}
            <circle cx="44" cy="48" r="5" fill="#D9481E" />
            <path d="M44 50 L44 68" stroke="#D9481E" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M38 62 L44 69 L50 62" stroke="#D9481E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            {/* Step 2: swipe sideways across blade */}
            <path d="M52 67 L144 67" stroke="#15803D" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="5 3" />
            <path d="M136 61 L145 67 L136 73" stroke="#15803D" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p className="mt-2 text-[11px] leading-snug" style={{ color: 'var(--ink)' }}>
            Візьміться <strong>з одного краю</strong>, потягніть <strong>вниз на зубчики</strong> і
            проведіть <strong>вбік</strong> вздовж леза.
          </p>
        </div>
      </div>

      <div
        className="flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed"
        style={{ backgroundColor: 'var(--elevated)', borderColor: 'var(--border)' }}
      >
        <Scissors className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
        <p>
          <strong>Лайфхак:</strong> залиште у налаштуваннях друку протяжку <strong>6 мм</strong>{' '}
          (або більше), щоб текст і рамка не попадали на зубчики при відриванні.
        </p>
      </div>
    </div>
  );
}

function ModesAndHeadGuide() {
  return (
    <div className="space-y-2.5 text-xs leading-relaxed">
      <div
        className="rounded-xl border p-3"
        style={{ backgroundColor: 'var(--elevated)', borderColor: 'var(--border)' }}
      >
        <p className="mb-1.5 text-sm font-bold">High Speed (Швидкий, 1bpp)</p>
        <p style={{ color: 'var(--ink-secondary)' }}>
          Стандартний режим із відтінками та дрібною «ряб’ю» (<strong>Floyd-Steinberg</strong>),
          як у стоковому FunPrint. Найкраще підходить для всього одразу: фото, тексту, тудушок,
          чеків, QR-кодів і великих партій без ліміту.
        </p>
      </div>

      <div
        className="rounded-xl border p-3"
        style={{ backgroundColor: 'var(--elevated)', borderColor: 'var(--border)' }}
      >
        <p className="mb-1.5 text-sm font-bold">HD (4bpp, 16 відтінків)</p>
        <p style={{ color: 'var(--ink-secondary)' }}>
          Передає плавні півтони без «зерна». Щоб берегти термоголовку, одночасно дозволено не
          більше <strong>5 фото</strong> в черзі або 5 копій підряд.
        </p>
      </div>

      <div
        className="rounded-xl border p-3"
        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
      >
        <p className="mb-2 font-bold">Концентрація (нагрів термоголовки)</p>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { pct: '88%', name: 'Неглибокий', note: 'економ, для чорного тексту' },
            { pct: '93%', name: 'Середній', note: 'дефолт для High Speed' },
            { pct: '98%', name: 'Глибокий', note: 'дефолт для HD (безпечно)' },
            { pct: '100%', name: 'Нетиповий', note: 'макс. яскравість, не зловживати' },
          ].map((item) => (
            <div
              key={item.pct}
              className="rounded-lg border px-2.5 py-2"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">{item.name}</span>
                <span className="font-mono-num font-bold" style={{ color: 'var(--accent)' }}>
                  {item.pct}
                </span>
              </div>
              <p className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                {item.note}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div
        className="flex items-start gap-2 rounded-xl border px-3 py-2.5"
        style={{ backgroundColor: 'var(--warning-soft)', borderColor: 'var(--warning)', color: 'var(--warning)' }}
      >
        <Flame className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Якщо температура головки перевищить <strong>45°C</strong>, додаток автоматично зупинить
          друк, поки принтер трохи не охолоне. Раз на місяць протирайте термоголовку сухою ватною
          паличкою.
        </p>
      </div>
    </div>
  );
}

export function TutorialsModal({ open, onClose, initialTab = 'paper' }: TutorialsModalProps) {
  const [tab, setTab] = useState<TutorialTab>(initialTab);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      style={{ backgroundColor: 'var(--overlay)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Посібник користувача"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border shadow-xl sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between border-b px-4 py-3.5 sm:px-5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <BookOpen className="h-4.5 w-4.5" style={{ color: 'var(--accent)' }} />
            <h2 className="text-[15px] font-bold">Посібник та підказки</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border"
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

        {/* Tab switcher */}
        <div
          className="grid shrink-0 grid-cols-3 gap-1 border-b p-2"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
        >
          {[
            { id: 'paper' as const, label: 'Заміна паперу' },
            { id: 'tear' as const, label: 'Як відірвати' },
            { id: 'modes' as const, label: 'Режими й нагрів' },
          ].map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="rounded-lg border px-2 py-2 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--surface)' : 'transparent',
                  borderColor: active ? 'var(--border-strong)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="dino-scroll flex-1 overflow-y-auto p-4 safe-bottom sm:p-5">
          {tab === 'paper' && <PaperReplaceDiagram />}
          {tab === 'tear' && <TearGuideDiagram />}
          {tab === 'modes' && <ModesAndHeadGuide />}
        </div>
      </div>
    </div>
  );
}
