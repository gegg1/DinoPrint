import { BookOpen, Download, Globe, Moon, Power, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';

export const APK_DOWNLOAD_URL =
  'https://github.com/gegg1/DinoPrint/releases/latest/download/DinoPrint-release.apk';

export interface DownloadPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenTutorials: () => void;
  onOpenWebVersion: () => void;
}

export function DownloadPage({
  theme,
  onToggleTheme,
  onOpenTutorials,
  onOpenWebVersion,
}: DownloadPageProps) {
  return (
    <div
      className="flex min-h-full flex-col justify-between px-5 py-8 safe-top safe-bottom"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--ink)' }}
    >
      {/* Top theme switch */}
      <div className="mx-auto flex w-full max-w-sm justify-end">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-lg border transition-colors"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
          aria-label="Перемкнути тему"
        >
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </div>

      {/* Main card */}
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center py-6">
        <div
          className="mb-5 flex h-20 w-20 items-center justify-center rounded-2xl border shadow-lg"
          style={{
            backgroundColor: 'var(--ink)',
            borderColor: 'var(--ink)',
            color: 'var(--paper)',
          }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="h-11 w-11" fill="none">
            <rect x="6" y="3" width="12" height="5" rx="1" fill="var(--accent)" />
            <rect x="4" y="6" width="16" height="9" rx="2" fill="currentColor" />
            <rect
              x="6.5"
              y="13"
              width="11"
              height="8"
              rx="1"
              fill="currentColor"
              stroke="#141413"
              strokeWidth="1.2"
            />
            <line
              x1="8.5"
              y1="16"
              x2="15.5"
              y2="16"
              stroke="#141413"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
            <line
              x1="8.5"
              y1="18.5"
              x2="13.5"
              y2="18.5"
              stroke="#141413"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
            <circle cx="17" cy="9.5" r="1.2" fill="var(--accent)" />
          </svg>
        </div>

        <h1 className="text-3xl font-extrabold tracking-tight">DinoPrint</h1>
        <p
          className="mt-1.5 text-center text-sm"
          style={{ color: 'var(--ink-secondary)' }}
        >
          Друкуй фото, стікери та нотатки
        </p>

        <div className="mt-8 w-full space-y-3">
          <a
            href={APK_DOWNLOAD_URL}
            className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-[15px] font-bold shadow-md transition-opacity active:opacity-90"
            style={{
              backgroundColor: 'var(--accent)',
              color: '#FFFFFF',
            }}
          >
            <Download className="h-5 w-5" />
            Скачати APK
          </a>

          <p
            className="text-center text-[11px]"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Android · v1.0.0 · 3.2 МБ
          </p>

          <button
            type="button"
            onClick={onOpenTutorials}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition-colors"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          >
            <BookOpen className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            Подивитись туторіал
          </button>

          <div
            className="space-y-2 rounded-2xl border p-3.5 text-left text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink-secondary)',
            }}
          >
            <p className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--ink)' }}>
              <Power className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              Як увімкнути та вимкнути
            </p>
            <p>
              <strong style={{ color: 'var(--ink)' }}>Увімкнути:</strong> затисни й утримуй кнопку
              живлення пару секунд.
              <br />
              <strong style={{ color: 'var(--ink)' }}>Вимкнути:</strong> так само затисни й утримуй
              цю ж кнопку.
            </p>
          </div>

          <div
            className="rounded-2xl border px-3.5 py-3 text-left text-[11px] leading-relaxed"
            style={{
              backgroundColor: 'var(--elevated)',
              borderColor: 'var(--border)',
              color: 'var(--ink-secondary)',
            }}
          >
            Стокова прога —{' '}
            <a
              href="https://play.google.com/store/apps/details?id=com.fun.mxw"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline underline-offset-2"
              style={{ color: 'var(--accent)' }}
            >
              FunPrint
            </a>
            , але китайці нарішали какіша, у ній немає адекватних алгоритмів з дрібним зерном, а
            також там убогий переклад. Якщо раптом треба — вона, звісно, теж працює.
          </div>
        </div>
      </div>

      {/* Bottom web version button */}
      <div className="mx-auto w-full max-w-sm pt-4">
        <button
          type="button"
          onClick={onOpenWebVersion}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border text-sm font-semibold shadow-sm transition-colors active:opacity-90"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border-strong)',
            color: 'var(--ink)',
          }}
        >
          <Globe className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          Відкрити веб-версію
        </button>
      </div>
    </div>
  );
}
