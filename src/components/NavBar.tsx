import {
  CheckSquare,
  Image as ImageIcon,
  Layers,
  PenTool,
  Sparkles,
} from 'lucide-react';
import type { AppTab } from '../types';

export interface NavBarProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  batchCount: number;
}

const NAV_ITEMS: { id: AppTab; label: string; Icon: typeof PenTool }[] = [
  { id: 'studio', label: 'Полотно', Icon: PenTool },
  { id: 'photo', label: 'Фото', Icon: ImageIcon },
  { id: 'todo', label: 'Тудушки', Icon: CheckSquare },
  { id: 'stickers', label: 'Стікери', Icon: Sparkles },
  { id: 'batch', label: 'Черга', Icon: Layers },
];

export function NavBar({ activeTab, onChangeTab, batchCount }: NavBarProps) {
  return (
    <>
      {/* Desktop left rail (>= md) */}
      <nav
        aria-label="Основна навігація"
        className="hidden md:flex md:w-[78px] md:shrink-0 md:flex-col md:items-center md:gap-1.5 md:border-r md:py-3"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              className="relative flex w-16 flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[11px] font-medium transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--ink-secondary)',
              }}
              aria-current={active ? 'page' : undefined}
            >
              <div className="relative">
                <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.8} />
                {id === 'batch' && batchCount > 0 && (
                  <span
                    className="font-mono-num absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: '#FFFFFF',
                    }}
                  >
                    {batchCount}
                  </span>
                )}
              </div>
              <span className="truncate">{label}</span>
              {active && (
                <span
                  className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Mobile bottom tab bar (< md) */}
      <nav
        aria-label="Нижня навігація"
        className="fixed inset-x-0 bottom-0 z-30 border-t safe-bottom md:hidden"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="grid grid-cols-5 px-1 pt-1">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                className="relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition-colors"
                style={{
                  color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                }}
                aria-current={active ? 'page' : undefined}
              >
                <div className="relative">
                  <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.8} />
                  {id === 'batch' && batchCount > 0 && (
                    <span
                      className="font-mono-num absolute -right-2.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: '#FFFFFF',
                      }}
                    >
                      {batchCount}
                    </span>
                  )}
                </div>
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
