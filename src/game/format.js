// Locale-aware display formatting. Kept pure so tests can run in Node.

const formatters = new Map();

export function formatScore(value, locale = 'en') {
  const n = Number.isFinite(Number(value)) ? Math.floor(Number(value)) : 0;
  try {
    let fmt = formatters.get(locale);
    if (!fmt) {
      fmt = new Intl.NumberFormat(locale === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: 0 });
      formatters.set(locale, fmt);
    }
    // Use a plain space in Russian so canvas text does not depend on NBSP glyph fallback.
    return fmt.format(n).replace(/[\u00a0\u202f]/g, ' ');
  } catch {
    return String(n);
  }
}

/** Whole seconds remaining, rounded up (so the clock shows 1:30 at the start). */
export function remainingWholeSeconds(remaining) {
  return Math.max(0, Math.ceil(remaining - 1e-9));
}

/** Format seconds as m:ss (e.g. 90 -> "1:30"). */
export function formatClock(remaining) {
  const total = remainingWholeSeconds(remaining);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Short seconds value with a locale-aware unit ("42s" / "42 с"). */
export function formatSecondsShort(remaining, locale = 'en') {
  const n = remainingWholeSeconds(remaining);
  return locale === 'ru' ? `${n} с` : `${n}s`;
}
