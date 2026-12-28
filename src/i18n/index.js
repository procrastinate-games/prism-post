// Tiny dependency-free i18n layer: flat catalogs, interpolation and plural rules.
import en from './en.js';
import ru from './ru.js';
import { SUPPORTED_LOCALES, DEFAULT_LOCALE } from '../game/constants.js';

export const CATALOGS = { en, ru };
export const LOCALE_NAMES = { en: 'English', ru: 'Русский' };

let activeLocale = DEFAULT_LOCALE;
const pluralRules = new Map();

export function normalizeLocale(value) {
  return SUPPORTED_LOCALES.includes(value) ? value : DEFAULT_LOCALE;
}

export function setLocale(locale) {
  activeLocale = normalizeLocale(locale);
  return activeLocale;
}

export function getLocale() {
  return activeLocale;
}

export function interpolate(template, params) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    const value = params[key];
    return value === undefined || value === null ? match : String(value);
  });
}

export function translate(locale, key, params) {
  const cat = CATALOGS[locale] || CATALOGS[DEFAULT_LOCALE];
  const template = cat[key] !== undefined ? cat[key] : CATALOGS[DEFAULT_LOCALE][key];
  if (template === undefined) return key;
  return interpolate(template, params);
}

/** Translate with the active locale. */
export function t(key, params) {
  return translate(activeLocale, key, params);
}

export function pluralCategory(locale, n) {
  let rules = pluralRules.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale === 'ru' ? 'ru-RU' : 'en-US');
    pluralRules.set(locale, rules);
  }
  return rules.select(n);
}

/** Translate a plural key family (`<key>_one`, `_few`, `_many`, `_other`) with `{n}` available. */
export function translatePlural(locale, key, n, params = {}) {
  const loc = normalizeLocale(locale);
  const form = pluralCategory(loc, n);
  const cat = CATALOGS[loc];
  const fallback = CATALOGS[DEFAULT_LOCALE];
  const template =
    cat[`${key}_${form}`] !== undefined
      ? cat[`${key}_${form}`]
      : cat[`${key}_other`] !== undefined
        ? cat[`${key}_other`]
        : fallback[`${key}_${form}`] !== undefined
          ? fallback[`${key}_${form}`]
          : fallback[`${key}_other`];
  if (template === undefined) return key;
  return interpolate(template, { ...params, n });
}

export function tp(key, n, params = {}) {
  return translatePlural(activeLocale, key, n, params);
}
