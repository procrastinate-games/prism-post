import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, sanitizeBest, normalizeLocale } from '../../src/game/storage.js';
import { STORAGE_KEYS } from '../../src/game/constants.js';

function memoryAdapter(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

test('storage keys use the platform pg:<slug>: prefix', () => {
  assert.equal(STORAGE_KEYS.best, 'pg:prism-post:best');
  assert.equal(STORAGE_KEYS.locale, 'pg:prism-post:locale');
});

test('fresh storage defaults to English and no best score', () => {
  const store = createStore(memoryAdapter());
  assert.equal(store.loadLocale(), 'en');
  assert.equal(store.loadBest(), null);
});

test('locale choice persists independently from best score', () => {
  const adapter = memoryAdapter();
  const store = createStore(adapter);
  store.saveBest({ score: 1600, bestStreak: 10, sorted: 12 });
  assert.equal(store.saveLocale('ru'), true);
  assert.equal(store.loadLocale(), 'ru');
  assert.equal(adapter.data.get(STORAGE_KEYS.locale), 'ru');
  assert.equal(store.loadBest().score, 1600, 'saving locale never touches the best score');
  assert.equal(store.loadBest().bestStreak, 10);
  // Invalid or missing preferences fall back to English.
  adapter.data.set(STORAGE_KEYS.locale, 'de');
  assert.equal(store.loadLocale(), 'en');
  adapter.data.delete(STORAGE_KEYS.locale);
  assert.equal(store.loadLocale(), 'en');
  assert.equal(normalizeLocale(undefined), 'en');
  assert.equal(normalizeLocale(null), 'en');
});

test('corrupt or hostile saved data falls back safely', () => {
  const adapter = memoryAdapter({
    [STORAGE_KEYS.best]: '{not json',
  });
  const store = createStore(adapter);
  assert.equal(store.loadBest(), null);
  adapter.data.set(STORAGE_KEYS.best, JSON.stringify({ score: -50 }));
  assert.equal(store.loadBest(), null);
  adapter.data.set(STORAGE_KEYS.best, JSON.stringify({ score: 'oops' }));
  assert.equal(store.loadBest(), null);
  adapter.data.set(STORAGE_KEYS.best, JSON.stringify({ score: 1200.9, bestStreak: -3, sorted: '7', updatedAt: 12 }));
  assert.deepEqual(store.loadBest(), { score: 1200, bestStreak: 0, sorted: 7, updatedAt: null });
  assert.equal(sanitizeBest(null), null);
  assert.equal(store.saveBest({ score: 'nope' }), false);
});

test('storage failures never throw and never block the session', () => {
  const broken = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('quota');
    },
  };
  const store = createStore(broken);
  assert.equal(store.loadLocale(), 'en');
  assert.equal(store.loadBest(), null);
  assert.equal(store.saveLocale('ru'), false);
  assert.equal(store.saveBest({ score: 500, bestStreak: 3, sorted: 4 }), false);

  const missing = createStore(null);
  assert.equal(missing.loadLocale(), 'en');
  assert.equal(missing.saveLocale('ru'), false);
  assert.equal(missing.loadBest(), null);
  assert.equal(missing.saveBest({ score: 1 }), false);
});
