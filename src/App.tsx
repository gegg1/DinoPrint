import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { PrinterProvider } from './printer/usePrinter';
import { Header } from './components/Header';
import { NavBar } from './components/NavBar';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { PrinterConnectSheet } from './components/PrinterConnectSheet';
import { SettingsModal } from './components/SettingsModal';
import { TutorialsModal } from './components/TutorialsModal';
import { DownloadPage } from './components/DownloadPage';
import { StudioTab } from './components/StudioTab';
import { PhotoTab } from './components/PhotoTab';
import { TodoTab } from './components/TodoTab';
import { StickersTab } from './components/StickersTab';
import { BatchTab } from './components/BatchTab';
import {
  canAddToBatch,
  canSwitchBatchMode,
  canUpdateBatchItemCopies,
} from './batch/batchRules';
import type {
  AppTab,
  BatchItem,
  BatchPrintSettings,
  EditorIncomingPayload,
  PaperType,
  PreviewRequest,
  PrintMode,
  ThemeMode,
} from './types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const THEME_STORAGE_KEY = 'dinoprint_theme';
const DEFAULTS_STORAGE_KEY = 'dinoprint_print_defaults_v2';

interface PrintDefaults {
  defaultMode: PrintMode;
  defaultFastIntensity: number;
  defaultHdIntensity: number;
  paperType: PaperType;
}

const INITIAL_DEFAULTS: PrintDefaults = {
  defaultMode: 'fast',
  defaultFastIntensity: 93,
  defaultHdIntensity: 98,
  paperType: 'continuous',
};

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function loadInitialDefaults(): PrintDefaults {
  try {
    const raw = localStorage.getItem(DEFAULTS_STORAGE_KEY);
    if (!raw) return INITIAL_DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<PrintDefaults>;
    return {
      defaultMode: parsed.defaultMode === 'hd' ? 'hd' : 'fast',
      defaultFastIntensity:
        typeof parsed.defaultFastIntensity === 'number'
          ? parsed.defaultFastIntensity
          : 93,
      defaultHdIntensity:
        typeof parsed.defaultHdIntensity === 'number'
          ? parsed.defaultHdIntensity
          : 98,
      paperType: parsed.paperType === 'labels' ? 'labels' : 'continuous',
    };
  } catch {
    return INITIAL_DEFAULTS;
  }
}

function makeBatchId(): string {
  return `b_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

interface ToastState {
  id: number;
  message: string;
  tone: 'info' | 'warning';
}

function isDownloadLandingUrl(): boolean {
  if (typeof window === 'undefined' || Capacitor.isNativePlatform()) {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  return (
    params.get('utm_source') === 'qr' ||
    params.has('download') ||
    hash === '#download' ||
    path.endsWith('/download') ||
    path.endsWith('/download/')
  );
}

function AppShell() {
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [showDownloadPage, setShowDownloadPage] = useState<boolean>(isDownloadLandingUrl);
  const [defaults, setDefaults] = useState<PrintDefaults>(loadInitialDefaults);
  const [activeTab, setActiveTab] = useState<AppTab>('photo');
  const [incomingPayload, setIncomingPayload] = useState<EditorIncomingPayload | null>(null);
  const [previewRequest, setPreviewRequest] = useState<PreviewRequest | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorialsOpen, setTutorialsOpen] = useState(false);

  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [batchSettings, setBatchSettings] = useState<BatchPrintSettings>({
    mode: defaults.defaultMode,
    intensity:
      defaults.defaultMode === 'hd'
        ? defaults.defaultHdIntensity
        : defaults.defaultFastIntensity,
    gapMm: 6,
    cooldownSec: 2,
  });

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const deferredInstallPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const [canInstallPwa, setCanInstallPwa] = useState(false);

  const showToast = useCallback((message: string, tone: 'info' | 'warning' = 'info') => {
    const id = Date.now();
    setToast({ id, message, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3800);
  }, []);

  // Sync theme to DOM, meta theme-color, localStorage, and Capacitor StatusBar
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }

    const bgHex = theme === 'dark' ? '#111110' : '#F6F5F1';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', bgHex);
    }

    if (Capacitor.isNativePlatform()) {
      void (async () => {
        try {
          await StatusBar.setBackgroundColor({ color: bgHex });
          await StatusBar.setStyle({
            style: theme === 'dark' ? Style.Dark : Style.Light,
          });
        } catch {
          // ignore on unsupported WebViews
        }
      })();
    }
  }, [theme]);

  // Persist print defaults
  useEffect(() => {
    try {
      localStorage.setItem(DEFAULTS_STORAGE_KEY, JSON.stringify(defaults));
    } catch {
      // ignore
    }
  }, [defaults]);

  // Capture PWA beforeinstallprompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      deferredInstallPromptRef.current = e as BeforeInstallPromptEvent;
      setCanInstallPwa(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleInstallPwa = useCallback(async (): Promise<boolean> => {
    const evt = deferredInstallPromptRef.current;
    if (!evt) return false;
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    deferredInstallPromptRef.current = null;
    setCanInstallPwa(false);
    return outcome === 'accepted';
  }, []);

  const handleUpdateDefaults = useCallback((patch: Partial<PrintDefaults>) => {
    setDefaults((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleOpenInStudio = useCallback((payload: EditorIncomingPayload) => {
    setIncomingPayload(payload);
    setActiveTab('studio');
    showToast('Відкрито в редакторі');
  }, [showToast]);

  const handleConsumePayload = useCallback(() => {
    setIncomingPayload(null);
  }, []);

  const handleAddMultipleToBatch = useCallback(
    (newItems: Omit<BatchItem, 'id' | 'addedAt'>[]): { allowed: boolean; reason?: string } => {
      const check = canAddToBatch(batchItems, newItems, batchSettings.mode);
      if (!check.allowed) {
        showToast(check.reason || 'Перевищено ліміт фото для режиму HD.', 'warning');
        return { allowed: false, reason: check.reason };
      }

      const now = Date.now();
      const created: BatchItem[] = newItems.map((item) => ({
        ...item,
        id: makeBatchId(),
        addedAt: now,
      }));
      setBatchItems((prev) => [...prev, ...created]);
      showToast(
        created.length === 1
          ? `Додано в чергу: ${created[0].name}`
          : `Додано в чергу: ${created.length} шт.`
      );
      return { allowed: true };
    },
    [batchItems, batchSettings.mode, showToast]
  );

  const handleAddToBatch = useCallback(
    (item: Omit<BatchItem, 'id' | 'addedAt'>) => handleAddMultipleToBatch([item]),
    [handleAddMultipleToBatch]
  );

  const handleUpdateBatchSettings = useCallback(
    (patch: Partial<BatchPrintSettings>) => {
      if (patch.mode && patch.mode !== batchSettings.mode) {
        const check = canSwitchBatchMode(batchItems, patch.mode);
        if (!check.allowed) {
          showToast(check.reason || 'Забагато фото для режиму HD (макс. 5).', 'warning');
          return;
        }
        const nextIntensity =
          patch.intensity ??
          (patch.mode === 'hd' ? defaults.defaultHdIntensity : defaults.defaultFastIntensity);
        setBatchSettings((prev) => ({
          ...prev,
          ...patch,
          intensity: nextIntensity,
        }));
        return;
      }
      setBatchSettings((prev) => ({ ...prev, ...patch }));
    },
    [batchItems, batchSettings.mode, defaults.defaultFastIntensity, defaults.defaultHdIntensity, showToast]
  );

  const handleRemoveBatchItem = useCallback((id: string) => {
    setBatchItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleUpdateCopies = useCallback(
    (id: string, delta: number) => {
      const target = batchItems.find((item) => item.id === id);
      if (!target) return;
      const nextCopies = Math.max(1, target.copies + delta);
      if (delta > 0) {
        const check = canUpdateBatchItemCopies(
          batchItems,
          id,
          nextCopies,
          batchSettings.mode
        );
        if (!check.allowed) {
          showToast(check.reason || 'У режимі HD максимум 5 фото.', 'warning');
          return;
        }
      }
      setBatchItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, copies: nextCopies } : item))
      );
    },
    [batchItems, batchSettings.mode, showToast]
  );

  const handleMoveBatchItem = useCallback((id: string, direction: 'up' | 'down') => {
    setBatchItems((prev) => {
      const idx = prev.findIndex((item) => item.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  }, []);

  const handleClearBatch = useCallback(() => {
    setBatchItems([]);
    showToast('Чергу очищено');
  }, [showToast]);

  const handlePreviewBatchItem = useCallback(
    (item: BatchItem) => {
      setPreviewRequest({
        title: item.name,
        dataUrl: item.dataUrl,
        kind: item.kind,
        suggestedMode: batchSettings.mode,
      });
    },
    [batchSettings.mode]
  );

  const totalBatchCopies = batchItems.reduce((sum, i) => sum + i.copies, 0);

  if (showDownloadPage) {
    return (
      <div
        className="h-full overflow-y-auto"
        style={{ backgroundColor: 'var(--bg)', color: 'var(--ink)' }}
      >
        <DownloadPage
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          onOpenTutorials={() => setTutorialsOpen(true)}
          onOpenWebVersion={() => {
            setShowDownloadPage(false);
            try {
              const url = new URL(window.location.href);
              url.searchParams.delete('utm_source');
              url.searchParams.delete('download');
              url.hash = '';
              window.history.replaceState({}, '', url.pathname + url.search);
            } catch {
              // ignore
            }
          }}
        />
        <TutorialsModal
          open={tutorialsOpen}
          onClose={() => setTutorialsOpen(false)}
        />
      </div>
    );
  }

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--ink)' }}
    >
      <Header
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenConnect={() => setConnectOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenTutorials={() => setTutorialsOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <NavBar
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          batchCount={totalBatchCopies}
        />

        <main className="dino-scroll relative min-h-0 flex-1 overflow-y-auto pb-20 md:pb-0">
          <div className={activeTab === 'studio' ? 'block' : 'hidden'}>
            <StudioTab
              incomingPayload={incomingPayload}
              onConsumePayload={handleConsumePayload}
              onPreview={setPreviewRequest}
              onAddToBatch={handleAddToBatch}
            />
          </div>

          <div className={activeTab === 'photo' ? 'block' : 'hidden'}>
            <PhotoTab
              onPreview={setPreviewRequest}
              onOpenInStudio={handleOpenInStudio}
              onAddToBatch={handleAddToBatch}
              onAddMultipleToBatch={handleAddMultipleToBatch}
              onGoToBatch={() => setActiveTab('batch')}
            />
          </div>

          <div className={activeTab === 'todo' ? 'block' : 'hidden'}>
            <TodoTab
              onPreview={setPreviewRequest}
              onOpenInStudio={handleOpenInStudio}
              onAddToBatch={handleAddToBatch}
            />
          </div>

          <div className={activeTab === 'stickers' ? 'block' : 'hidden'}>
            <StickersTab
              onPreview={setPreviewRequest}
              onOpenInStudio={handleOpenInStudio}
              onAddToBatch={handleAddToBatch}
            />
          </div>

          <div className={activeTab === 'batch' ? 'block' : 'hidden'}>
            <BatchTab
              items={batchItems}
              settings={batchSettings}
              paperType={defaults.paperType}
              onUpdateSettings={handleUpdateBatchSettings}
              onAddItems={handleAddMultipleToBatch}
              onRemoveItem={handleRemoveBatchItem}
              onUpdateCopies={handleUpdateCopies}
              onMoveItem={handleMoveBatchItem}
              onClearAll={handleClearBatch}
              onPreviewItem={handlePreviewBatchItem}
            />
          </div>
        </main>
      </div>

      {/* Toast notification banner */}
      {toast && (
        <div
          className="fixed left-1/2 top-16 z-[60] flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-lg"
          style={{
            backgroundColor:
              toast.tone === 'warning' ? 'var(--warning-soft)' : 'var(--ink)',
            borderColor:
              toast.tone === 'warning' ? 'var(--warning)' : 'var(--ink)',
            color:
              toast.tone === 'warning' ? 'var(--warning)' : 'var(--paper)',
          }}
          role="status"
          aria-live="polite"
        >
          {toast.tone === 'warning' ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--success)' }} />
          )}
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 opacity-70 hover:opacity-100"
            aria-label="Закрити сповіщення"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <PrintPreviewModal
        request={previewRequest}
        onClose={() => setPreviewRequest(null)}
        defaultMode={defaults.defaultMode}
        defaultFastIntensity={defaults.defaultFastIntensity}
        defaultHdIntensity={defaults.defaultHdIntensity}
        paperType={defaults.paperType}
        onOpenConnect={() => setConnectOpen(true)}
      />

      <PrinterConnectSheet
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onSetTheme={setTheme}
        defaultMode={defaults.defaultMode}
        defaultFastIntensity={defaults.defaultFastIntensity}
        defaultHdIntensity={defaults.defaultHdIntensity}
        paperType={defaults.paperType}
        onUpdateDefaults={handleUpdateDefaults}
        onOpenTutorials={() => setTutorialsOpen(true)}
        canInstallPwa={canInstallPwa}
        onInstallPwa={handleInstallPwa}
        onNotify={(msg) => showToast(msg)}
      />

      <TutorialsModal
        open={tutorialsOpen}
        onClose={() => setTutorialsOpen(false)}
      />
    </div>
  );
}

export function App() {
  return (
    <PrinterProvider>
      <AppShell />
    </PrinterProvider>
  );
}
