import {
  Battery,
  BatteryLow,
  BatteryMedium,
  BatteryFull,
  HelpCircle,
  Loader2,
  Moon,
  Printer,
  Settings,
  Sun,
  Thermometer,
} from 'lucide-react';
import { usePrinter } from '../printer/usePrinter';
import { MAX_HEAD_TEMP_C, type ThemeMode } from '../types';

export interface HeaderProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenConnect: () => void;
  onOpenSettings: () => void;
  onOpenTutorials: () => void;
}

export function getBatteryTone(pct: number): {
  color: string;
  bg: string;
  Icon: typeof Battery;
} {
  if (pct < 15) {
    return { color: 'var(--danger)', bg: 'var(--danger-soft)', Icon: BatteryLow };
  }
  if (pct <= 30) {
    return { color: 'var(--warning)', bg: 'var(--warning-soft)', Icon: BatteryMedium };
  }
  return { color: 'var(--success)', bg: 'var(--success-soft)', Icon: BatteryFull };
}

export function Header({
  theme,
  onToggleTheme,
  onOpenConnect,
  onOpenSettings,
  onOpenTutorials,
}: HeaderProps) {
  const { connectionState, status, progress, demoMode } = usePrinter();

  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';
  const isPrinting = connectionState === 'printing';
  const batteryPct = status?.batteryPct ?? null;
  const headTempC = status?.headTempC ?? null;
  const batteryTone = batteryPct !== null ? getBatteryTone(batteryPct) : null;
  const BatteryIcon = batteryTone?.Icon ?? Battery;

  return (
    <header
      className="sticky top-0 z-30 safe-top border-b select-none"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-1.5 px-2.5 sm:gap-2 sm:px-4">
        {/* Brand stamp */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border sm:h-9 sm:w-9"
            style={{
              backgroundColor: 'var(--ink)',
              borderColor: 'var(--ink)',
              color: 'var(--paper)',
            }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none">
              <rect x="6" y="3" width="12" height="5" rx="1" fill="var(--accent)" />
              <rect x="4" y="6" width="16" height="9" rx="2" fill="currentColor" />
              <rect x="6.5" y="13" width="11" height="8" rx="1" fill="currentColor" stroke="#141413" strokeWidth="1.2" />
              <line x1="8.5" y1="16" x2="15.5" y2="16" stroke="#141413" strokeWidth="1.3" strokeLinecap="round" />
              <line x1="8.5" y1="18.5" x2="13.5" y2="18.5" stroke="#141413" strokeWidth="1.3" strokeLinecap="round" />
              <circle cx="17" cy="9.5" r="1.2" fill="var(--accent)" />
            </svg>
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span
                className="truncate text-[14.5px] font-bold tracking-tight sm:text-[15.5px]"
                style={{ color: 'var(--ink)' }}
              >
                DinoPrint
              </span>
              {demoMode && (
                <span
                  className="hidden rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide sm:inline-block"
                  style={{
                    backgroundColor: 'var(--warning-soft)',
                    color: 'var(--warning)',
                  }}
                >
                  Демо
                </span>
              )}
            </div>
            <p
              className="hidden truncate text-[11px] font-medium sm:block"
              style={{ color: 'var(--ink-secondary)' }}
            >
              48 мм · 203 dpi
            </p>
          </div>
        </div>

        {/* Center/Right actions */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Printer status pill */}
          <button
            type="button"
            onClick={onOpenConnect}
            className={`flex h-9 items-center rounded-full border font-medium transition-colors ${
              isConnected
                ? 'gap-2 px-2.5 text-xs sm:px-3'
                : 'gap-1.5 px-2 text-[11px] sm:gap-2 sm:px-3 sm:text-xs'
            }`}
            style={{
              backgroundColor: isPrinting
                ? 'var(--accent-soft)'
                : isConnected
                  ? 'var(--elevated)'
                  : 'var(--surface)',
              borderColor: isPrinting
                ? 'var(--accent)'
                : isConnected
                  ? 'var(--border-strong)'
                  : 'var(--border)',
              color: isPrinting ? 'var(--accent)' : 'var(--ink)',
            }}
            title="Стан підключення принтера"
          >
            {isConnecting && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} />
                <span className="truncate">Підключення…</span>
              </>
            )}

            {isPrinting && (
              <>
                <Printer className="h-3.5 w-3.5 animate-pulse" style={{ color: 'var(--accent)' }} />
                <span className="font-mono-num font-semibold">
                  Друк {progress ? `${Math.round(progress.percent)}%` : '…'}
                </span>
              </>
            )}

            {isConnected && (
              <>
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: 'var(--success)' }}
                />
                <span className="hidden font-semibold sm:inline">Принтер</span>

                {batteryPct !== null && batteryTone && (
                  <span
                    className="font-mono-num flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] font-semibold"
                    style={{
                      color: batteryTone.color,
                      backgroundColor: batteryTone.bg,
                    }}
                    title="Заряд акумулятора (0xAB)"
                  >
                    <BatteryIcon className="h-3.5 w-3.5" />
                    {batteryPct}%
                  </span>
                )}

                {headTempC !== null && (
                  <span
                    className="font-mono-num hidden items-center gap-0.5 text-[11px] font-medium sm:flex"
                    style={{
                      color:
                        headTempC >= MAX_HEAD_TEMP_C
                          ? 'var(--danger)'
                          : 'var(--ink-secondary)',
                    }}
                    title="Температура термоголовки"
                  >
                    <Thermometer className="h-3 w-3" />
                    {headTempC}°C
                  </span>
                )}
              </>
            )}

            {!isConnecting && !isPrinting && !isConnected && (
              <>
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: demoMode ? 'var(--warning)' : 'var(--ink-secondary)',
                  }}
                />
                <span className="truncate">
                  {demoMode ? 'Демо' : 'Підключити'}
                </span>
              </>
            )}
          </button>

          {/* Tutorials button */}
          <button
            type="button"
            onClick={onOpenTutorials}
            className="flex h-9 w-9 items-center justify-center rounded-lg border transition-colors"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
            aria-label="Посібник та підказки"
            title="Посібник: заміна паперу та відрив"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-lg border transition-colors"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
            aria-label={theme === 'light' ? 'Увімкнути темну тему Графіт' : 'Увімкнути світлу тему Папір'}
            title={theme === 'light' ? 'Тема: Папір (змінити на Графіт)' : 'Тема: Графіт (змінити на Папір)'}
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>

          {/* Settings button */}
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-9 w-9 items-center justify-center rounded-lg border transition-colors"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
            aria-label="Налаштування"
            title="Налаштування"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
