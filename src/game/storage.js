// Safe persistence helpers. Storage failures never break gameplay or language
// switching: the app keeps working with in-memory values.

import { STORAGE_KEYS, SUPPORTED_LOCALES, DEFAULT_LOCALE } from './constants.js';

function defaultAdapter() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // Storage can throw on access (private mode / sandboxed iframes).
  }
  return null;
}

export function normalizeLocale(value) {
  return SUPPORTED_LOCALES.includes(value) ? value : DEFAULT_LOCALE;
}

export function sanitizeBest(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const score = Number(raw.score);
  if (!Number.isFinite(score) || score < 0) return null;
  const bestStreak = Number.isFinite(Number(raw.bestStreak)) ? Math.max(0, Math.floor(Number(raw.bestStreak))) : 0;
  const sorted = Number.isFinite(Number(raw.sorted)) ? Math.max(0, Math.floor(Number(raw.sorted))) : 0;
  return {
    score: Math.floor(score),
    bestStreak,
    sorted,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

export function createStore(adapter) {
  const storage = adapter === undefined ? defaultAdapter() : adapter;

  const read = (key) => {
    if (!storage) return null;
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  };
  const write = (key, value) => {
    if (!storage) return false;
    try {
      storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  };

  return {
    loadLocale() {
      return normalizeLocale(read(STORAGE_KEYS.locale));
    },
    saveLocale(locale) {
      return write(STORAGE_KEYS.locale, normalizeLocale(locale));
    },
    loadBest() {
      const raw = read(STORAGE_KEYS.best);
      if (!raw) return null;
      try {
        return sanitizeBest(JSON.parse(raw));
      } catch {
        return null;
      }
    },
    saveBest(best) {
      const clean = sanitizeBest(best);
      if (!clean) return false;
      return write(STORAGE_KEYS.best, JSON.stringify(clean));
    },
  };
}
