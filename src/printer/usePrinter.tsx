import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { PrintMode, PrintOptions, PrinterStatus, PrintProgress, SavedPrinter } from '../types/printer';
import { printerService, type PrinterSnapshot } from './printerService';

export interface PrinterContextValue extends PrinterSnapshot {
  setDemoMode: (enabled: boolean) => void;
  connect: (options?: { forceScan?: boolean }) => Promise<SavedPrinter>;
  disconnect: () => Promise<void>;
  unpair: () => Promise<void>;
  saveManualMac: (mac: string, name?: string) => Promise<SavedPrinter>;
  refreshTelemetry: () => Promise<PrinterStatus | null>;
  printDataUrl: (dataUrl: string, options?: Partial<PrintOptions>) => Promise<void>;
  printCanvas: (
    canvas: HTMLCanvasElement | HTMLImageElement,
    options?: Partial<PrintOptions>,
  ) => Promise<void>;
  cancelPrint: () => Promise<void>;
  feedPaper: (mm?: number) => Promise<void>;
  calibrateLabels: () => Promise<void>;
  feedToNextLabel: () => Promise<void>;
  printTestStrip: (mode?: PrintMode) => Promise<void>;
  clearError: () => void;
}

const PrinterContext = createContext<PrinterContextValue | null>(null);

export const PrinterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [snapshot, setSnapshot] = useState<PrinterSnapshot>(() => printerService.getSnapshot());

  useEffect(() => {
    return printerService.subscribe((next) => {
      setSnapshot(next);
    });
  }, []);

  const setDemoMode = useCallback((enabled: boolean) => {
    printerService.setDemoMode(enabled);
  }, []);

  const connect = useCallback((options?: { forceScan?: boolean }) => {
    return printerService.connect(options);
  }, []);

  const disconnect = useCallback(() => {
    return printerService.disconnect();
  }, []);

  const unpair = useCallback(() => {
    return printerService.unpair();
  }, []);

  const saveManualMac = useCallback((mac: string, name?: string) => {
    return printerService.saveManualMac(mac, name);
  }, []);

  const refreshTelemetry = useCallback(() => {
    return printerService.refreshTelemetry();
  }, []);

  const printDataUrl = useCallback((dataUrl: string, options?: Partial<PrintOptions>) => {
    return printerService.printDataUrl(dataUrl, options);
  }, []);

  const printCanvas = useCallback(
    (canvas: HTMLCanvasElement | HTMLImageElement, options?: Partial<PrintOptions>) => {
      return printerService.printCanvas(canvas, options);
    },
    [],
  );

  const cancelPrint = useCallback(() => {
    return printerService.cancelPrint();
  }, []);

  const feedPaper = useCallback((mm?: number) => {
    return printerService.feedPaper(mm);
  }, []);

  const calibrateLabels = useCallback(() => {
    return printerService.calibrateLabels();
  }, []);

  const feedToNextLabel = useCallback(() => {
    return printerService.feedToNextLabel();
  }, []);

  const printTestStrip = useCallback((mode?: PrintMode) => {
    return printerService.printTestStrip(mode);
  }, []);

  const clearError = useCallback(() => {
    printerService.clearError();
  }, []);

  const value = useMemo<PrinterContextValue>(
    () => ({
      ...snapshot,
      setDemoMode,
      connect,
      disconnect,
      unpair,
      saveManualMac,
      refreshTelemetry,
      printDataUrl,
      printCanvas,
      cancelPrint,
      feedPaper,
      calibrateLabels,
      feedToNextLabel,
      printTestStrip,
      clearError,
    }),
    [
      snapshot,
      setDemoMode,
      connect,
      disconnect,
      unpair,
      saveManualMac,
      refreshTelemetry,
      printDataUrl,
      printCanvas,
      cancelPrint,
      feedPaper,
      calibrateLabels,
      feedToNextLabel,
      printTestStrip,
      clearError,
    ],
  );

  return <PrinterContext.Provider value={value}>{children}</PrinterContext.Provider>;
};

export function usePrinter(): PrinterContextValue {
  const ctx = useContext(PrinterContext);
  if (!ctx) {
    throw new Error('usePrinter() must be used inside a <PrinterProvider>.');
  }
  return ctx;
}

export type { PrintProgress };
