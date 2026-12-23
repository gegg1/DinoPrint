import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { DEFAULT_KNOWN_MAC, type SavedPrinter } from '../types/printer';

const STORAGE_KEY = 'dinoprint.savedPrinter.v1';

function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function parseSavedPrinter(raw: string | null | undefined): SavedPrinter | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedPrinter>;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.id.trim()) {
      return null;
    }
    return {
      id: parsed.id,
      mac: typeof parsed.mac === 'string' && parsed.mac.trim() ? parsed.mac : DEFAULT_KNOWN_MAC,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : 'Принтер',
      platform:
        parsed.platform === 'capacitor' || parsed.platform === 'web' || parsed.platform === 'mock'
          ? parsed.platform
          : isNativePlatform()
            ? 'capacitor'
            : 'web',
      pairedAt: typeof parsed.pairedAt === 'number' ? parsed.pairedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function normalizeMac(input: string): string {
  const cleaned = input.replace(/[^a-fA-F0-9]/g, '').toUpperCase();
  if (cleaned.length !== 12) {
    return input.trim().toUpperCase() || DEFAULT_KNOWN_MAC;
  }
  return cleaned.match(/.{2}/g)?.join(':') ?? DEFAULT_KNOWN_MAC;
}

export function createManualSavedPrinter(
  macInput: string,
  name: string = 'Принтер',
): SavedPrinter {
  const mac = normalizeMac(macInput || DEFAULT_KNOWN_MAC);
  const platform: SavedPrinter['platform'] = isNativePlatform() ? 'capacitor' : 'web';
  return {
    id: mac,
    mac,
    name: name.trim() || 'Принтер',
    platform,
    pairedAt: Date.now(),
  };
}

export async function loadSavedPrinter(): Promise<SavedPrinter | null> {
  if (isNativePlatform()) {
    try {
      const { value } = await Preferences.get({ key: STORAGE_KEY });
      const fromPrefs = parseSavedPrinter(value);
      if (fromPrefs) return fromPrefs;
    } catch {
      // Fall back to localStorage below
    }
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const fromLocal = parseSavedPrinter(localStorage.getItem(STORAGE_KEY));
      if (fromLocal) return fromLocal;
    }
  } catch {
    // Ignore storage access errors
  }

  return null;
}

export async function saveSavedPrinter(printer: SavedPrinter): Promise<void> {
  const serialized = JSON.stringify(printer);

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore storage access errors
  }

  if (isNativePlatform()) {
    try {
      await Preferences.set({ key: STORAGE_KEY, value: serialized });
    } catch {
      // Local mirror already written
    }
  }
}

export async function clearSavedPrinter(): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }

  if (isNativePlatform()) {
    try {
      await Preferences.remove({ key: STORAGE_KEY });
    } catch {
      // Ignore Preferences errors
    }
  }
}
