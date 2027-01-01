import { SaveState } from './types';

const STORAGE_KEY = 'dieworks_tycoon_save_v1';

export function saveGameState(state: SaveState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadGameState(): SaveState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveState;
    if (!parsed || parsed.version !== 1 || typeof parsed.cashM !== 'number') return null;
    if (parsed.activeDraft && typeof parsed.activeDraft.tdpWatts !== 'number') {
      parsed.activeDraft.tdpWatts = 65;
    }
    if (Array.isArray(parsed.launchedSkus)) {
      for (const sku of parsed.launchedSkus) {
        if (sku?.design && typeof sku.design.tdpWatts !== 'number') {
          sku.design.tdpWatts = 65;
        }
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hasSavedGame(): boolean {
  return loadGameState() !== null;
}

export function clearSavedGame(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
