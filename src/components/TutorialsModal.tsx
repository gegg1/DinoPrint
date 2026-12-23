import { useState } from 'react';
import { BookOpen, CheckCircle2, Flame, ScrollText, X, XCircle } from 'lucide-react';

export interface TutorialsModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'paper' | 'tear' | 'modes';
}

type TutorialTab = 'paper' | 'tear' | 'modes';

function PaperReplaceGuide() {
  return (
    <ol className="space-y-2.5 text-xs leading-relaxed">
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
        <span>Візьмись за 2 фіксатори та відкрий кришку (вона на петлі).</span>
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
          Візьми новий рулон і поклади його так, щоб <strong>глянець</strong> (сторона з
          термошаром, на якій залишається темна риска від нігтя) дивився{' '}
          <strong>вгору (на термоголовку)</strong>. Вирівняй стрічку{' '}
          <strong>рівно посередині по направляючих</strong> і залиш невеликий хвостик назовні,
          щоб друк не йшов під кутом.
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
        <span>Закрий кришку рівно з обох боків до легкого клацання фіксаторів.</span>
      </li>

      <li
        className="flex items-start gap-2.5 rounded-xl border p-3"
        style={{
          backgroundColor: 'var(--bg)',
          borderColor: 'var(--border)',
          color: 'var(--ink-secondary)',
        }}
      >
        <ScrollText className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Для <strong>етикеток із пробілами</strong> увімкни режим «Етикетки» в Налаштуваннях і
          натисни «Калібрувати етикетку».
        </span>
      </li>
    </ol>
  );
}

function TearGuide() {
  return (
    <div className="space-y-2.5 text-xs leading-relaxed">
      <div
        className="rounded-xl border p-3.5"
        style={{ backgroundColor: 'var(--success-soft)', borderColor: 'var(--success)' }}
      >
        <div
          className="mb-1.5 flex items-center gap-1.5 font-bold"
          style={{ color: 'var(--success)' }}
        >
          <CheckCircle2 className="h-4 w-4" />
          Правильно (рівний край)
        </div>
        <p style={{ color: 'var(--ink)' }}>
          Притримуй принтер, візьмись за <strong>один край</strong> паперу,{' '}
          <strong>плавно</strong> потягни його <strong>вниз на зубчики</strong> і так само плавно
          проведи <strong>вбік</strong> вздовж леза.
        </p>
        <p className="mt-1.5" style={{ color: 'var(--ink-secondary)' }}>
          Якщо з перших разів вийде не ідеально — це нормально, рука швидко приловчиться.
        </p>
      </div>

      <div
        className="rounded-xl border p-3.5"
        style={{ backgroundColor: 'var(--danger-soft)', borderColor: 'var(--danger)' }}
      >
        <div
          className="mb-1.5 flex items-center gap-1.5 font-bold"
          style={{ color: 'var(--danger)' }}
        >
          <XCircle className="h-4 w-4" />
          Неправильно
        </div>
        <p style={{ color: 'var(--ink)' }}>
          Не смикай різко і не тягни папір прямо вгору чи по центру — край порветься криво, а
          стрічка може зам’ятись.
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
        <p className="mb-1.5 text-sm font-bold">High Speed (Швидкий)</p>
        <p style={{ color: 'var(--ink-secondary)' }}>
          Стандартний режим із відтінками та дрібною «ряб’ю». Підходить для всього: фото, тексту,
          тудушок, чеків, QR-кодів і великих черг без ліміту.
        </p>
      </div>

      <div
        className="rounded-xl border p-3"
        style={{ backgroundColor: 'var(--elevated)', borderColor: 'var(--border)' }}
      >
        <p className="mb-1.5 text-sm font-bold">HD (16 відтінків)</p>
        <p style={{ color: 'var(--ink-secondary)' }}>
          Передає плавні півтони без «зерна». Одночасно в черзі або підряд дозволено до{' '}
          <strong>5 фото</strong>.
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
            { pct: '98%', name: 'Глибокий', note: 'дефолт для HD' },
            { pct: '100%', name: 'Нетиповий', note: 'максимальна насиченість' },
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
        className="space-y-1.5 rounded-xl border p-3"
        style={{ backgroundColor: 'var(--elevated)', borderColor: 'var(--border)' }}
      >
        <p style={{ color: 'var(--ink-secondary)' }}>
          <strong style={{ color: 'var(--ink)' }}>Автозахист:</strong> програма сама стежить за
          температурою головки, автоматично знижує нагрів при нагріванні та зупиняє друк, якщо
          головка перегрілась.
        </p>
        <p style={{ color: 'var(--ink-secondary)' }}>
          <strong style={{ color: 'var(--ink)' }}>Якщо фото блідне:</strong> перед друком відкрий{' '}
          <strong style={{ color: 'var(--ink)' }}>«Тонкі налаштування»</strong> й трішки підкрути
          контрастність та гаму (наприклад, гаму на <strong style={{ color: 'var(--ink)' }}>+0.10</strong>).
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
      aria-label="Посібник"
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
          {tab === 'paper' && <PaperReplaceGuide />}
          {tab === 'tear' && <TearGuide />}
          {tab === 'modes' && <ModesAndHeadGuide />}
        </div>
      </div>
    </div>
  );
}
