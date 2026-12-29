import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import en from '../../src/i18n/en.js';
import ru from '../../src/i18n/ru.js';
import {
  CATALOGS,
  translate,
  translatePlural,
  interpolate,
  setLocale,
  getLocale,
  normalizeLocale,
} from '../../src/i18n/index.js';
import { LOCALES } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PLURAL_CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'];

function baseKey(key) {
  for (const cat of PLURAL_CATEGORIES) {
    if (key.endsWith(`_${cat}`)) return key.slice(0, -(cat.length + 1));
  }
  return key;
}

function placeholders(str) {
  return [...str.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

test('both catalogs exist with identical base keys and matching parameters', () => {
  const bases = {};
  for (const locale of LOCALES) {
    const keys = Object.keys(CATALOGS[locale]);
    assert.ok(keys.length > 60, 'catalog is substantial');
    bases[locale] = new Set(keys.map(baseKey));
  }
  assert.deepEqual([...bases.en].sort(), [...bases.ru].sort());

  for (const locale of LOCALES) {
    for (const [key, value] of Object.entries(CATALOGS[locale])) {
      assert.equal(typeof value, 'string', `${locale}.${key}`);
      assert.ok(value.trim().length > 0, `${locale}.${key} is not empty`);
      // Brand wordmark, the bilingual language label and the bilingual help line stay as authored.
      if (['brand.prism', 'brand.post', 'lang.buttonAria', 'lang.en', 'lang.ru', 'sr.help'].includes(key)) continue;
      // No untranslated English leftovers in Russian strings (brand, Space, P/Esc, ×, numbers allowed).
      if (locale === 'ru') {
        const cyr = /[А-Яа-яЁё]/.test(value);
        assert.ok(cyr, `ru.${key} should contain Cyrillic text: ${value}`);
      }
    }
  }

  // Keys shared by both locales must use the same placeholders.
  for (const key of Object.keys(en)) {
    if (!(key in ru)) continue;
    assert.deepEqual(placeholders(en[key]), placeholders(ru[key]), `placeholders differ for ${key}`);
  }
});

test('plural families carry every category their locale needs', () => {
  const pluralBases = [...new Set(Object.keys(en).filter((k) => /_(one|other)$/.test(k)).map(baseKey))];
  assert.deepEqual(pluralBases.sort(), ['envelopeCount', 'mistakeCount', 'sealCount']);
  for (const base of pluralBases) {
    for (const suffix of ['one', 'other']) assert.ok(`${base}_${suffix}` in en, `en ${base}_${suffix}`);
    for (const suffix of ['one', 'few', 'many', 'other']) assert.ok(`${base}_${suffix}` in ru, `ru ${base}_${suffix}`);
  }
});

test('interpolation replaces provided parameters and leaves unknown ones visible', () => {
  assert.equal(interpolate('Score {score} / {missing}', { score: '1 200' }), 'Score 1 200 / {missing}');
  assert.equal(translate('en', 'result.best', { score: '1,600' }), 'Best: 1,600');
  assert.equal(translate('ru', 'result.best', { score: '1 600' }), 'Рекорд: 1 600');
  assert.equal(translate('en', 'does.not.exist'), 'does.not.exist');
  // Unknown locale falls back to English rather than failing.
  assert.equal(translate('de', 'menu.play'), 'Start sorting');
});

test('Russian plural forms: envelopes, mistakes and seals for 1, 2, 5, 11, 21, 22', () => {
  const env = [1, 2, 5, 11, 21, 22].map((n) => translatePlural('ru', 'envelopeCount', n));
  assert.deepEqual(env, ['1 конверт', '2 конверта', '5 конвертов', '11 конвертов', '21 конверт', '22 конверта']);
  const mis = [1, 2, 5, 11, 21, 22].map((n) => translatePlural('ru', 'mistakeCount', n));
  assert.deepEqual(mis, ['1 ошибка', '2 ошибки', '5 ошибок', '11 ошибок', '21 ошибка', '22 ошибки']);
  const seals = [1, 2, 5, 21].map((n) => translatePlural('ru', 'sealCount', n));
  assert.deepEqual(seals, ['1 печать', '2 печати', '5 печатей', '21 печать']);
  // English uses one/other only.
  assert.equal(translatePlural('en', 'envelopeCount', 1), '1 envelope');
  assert.equal(translatePlural('en', 'envelopeCount', 2), '2 envelopes');
  assert.equal(translatePlural('en', 'mistakeCount', 1), '1 mistake');
  assert.equal(translatePlural('en', 'mistakeCount', 5), '5 mistakes');
});

test('composed accessibility result sentences read naturally in both languages', () => {
  const build = (locale, sorted, misses, bestStreak, score) =>
    interpolate(translate(locale, 'sr.result'), {
      envelopes: translatePlural(locale, 'envelopeCount', sorted, { n: sorted }),
      mistakes: translatePlural(locale, 'mistakeCount', misses, { n: misses }),
      bestStreak,
      score,
    });
  assert.equal(build('en', 12, 1, 10, '1,600'), '12 envelopes sorted, 1 mistake, best streak 10, score 1,600.');
  assert.equal(build('ru', 12, 1, 10, '1 600'), 'Разобрано: 12 конвертов, 1 ошибка, лучшая серия 10, счёт 1 600.');
  assert.equal(build('ru', 2, 3, 1, '100'), 'Разобрано: 2 конверта, 3 ошибки, лучшая серия 1, счёт 100.');
  assert.equal(build('ru', 21, 22, 4, '900'), 'Разобрано: 21 конверт, 22 ошибки, лучшая серия 4, счёт 900.');
  // Singular agreement after 21 and zero mistakes must both read naturally.
  assert.equal(build('ru', 1, 0, 1, '100'), 'Разобрано: 1 конверт, 0 ошибок, лучшая серия 1, счёт 100.');
  assert.equal(build('ru', 21, 21, 8, '2 500'), 'Разобрано: 21 конверт, 21 ошибка, лучшая серия 8, счёт 2 500.');
  assert.equal(translatePlural('ru', 'envelopeCount', 21), '21 конверт');
  assert.equal(translatePlural('ru', 'mistakeCount', 21), '21 ошибка');
});

test('Russian catalog localizes the Space key and uses one consistent formal address', () => {
  for (const [key, value] of Object.entries(ru)) {
    assert.equal(/\bSpace\b/.test(value), false, `ru.${key} still mentions the English key name: ${value}`);
  }
  assert.ok(ru['menu.how2'].includes('Пробел'));
  assert.ok(ru['hud.tutorial'].includes('Пробел'));
  assert.ok(ru['result.spaceHint'].includes('Пробел'));
  assert.ok(ru['menu.how1'].startsWith('Посмотрите'));
  assert.ok(ru['menu.how2'].startsWith('Нажимайте'));
  assert.ok(ru['menu.how3'].startsWith('Сделайте'));
});

test('active locale state switches without side effects and normalizes bad input', () => {
  const before = getLocale();
  assert.equal(setLocale('ru'), 'ru');
  assert.equal(getLocale(), 'ru');
  assert.equal(setLocale('fr'), 'en');
  assert.equal(normalizeLocale(''), 'en');
  setLocale(before);
});

test('every literal translation key used in src exists in both catalogs', () => {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) files.push(full);
    }
  };
  walk(path.join(ROOT, 'src'));
  const used = new Set();
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/\bt\(\s*'([^']+)'/g)) used.add(m[1]);
    for (const m of text.matchAll(/\btp\(\s*'([^']+)'/g)) used.add(`${m[1]}_other`);
  }
  // Dynamic families composed at runtime.
  for (const tier of ['calm', 'brisk', 'express']) used.add(`tier.${tier}`);
  for (const tier of ['brisk', 'express']) used.add(`banner.${tier}`);
  assert.ok(used.size > 30, `expected many literal keys, saw ${used.size}`);
  for (const key of used) {
    assert.ok(key in en, `en missing ${key}`);
    assert.ok(key in ru, `ru missing ${key}`);
  }
});
