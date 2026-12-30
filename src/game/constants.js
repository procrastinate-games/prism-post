// Shared gameplay constants for Prism Post.
// Pure data: safe to import from unit tests, simulation and rendering.

export const COLORS = ['rose', 'amber', 'teal'];

// Fixed cyclic order of the prism sorter lobes. Index = orientation step.
export const RING = ['rose', 'amber', 'teal'];

export const SYMBOL_BY_COLOR = {
  rose: 'heart',
  amber: 'star',
  teal: 'moon',
};

export const COLOR_IDS = {
  rose: 'rose',
  amber: 'amber',
  teal: 'teal',
};

export const ROUND_SECONDS = 90;
export const START_SEALS = 3;

export const BASE_POINTS = 100;
export const RAINBOW_MULTIPLIER = 2;
export const RAINBOW_STREAK = 5; // streak that turns Rainbow Bonus on (and every milestone after)
export const MILESTONE_STREAK = 10; // streak that triggers the prism milestone celebration

// Approaching envelope is "telegraphed" during the last WARN_LEAD seconds.
export const WARN_LEAD = 0.9;

export const FIRST_ARRIVAL = 3.8;
export const PACES = {
  easy: { scale: 1, first: FIRST_ARRIVAL },
  normal: { scale: 2 / 3, first: 2.2 },
  pro: { scale: 0.5, first: 1.7 },
};
export const DIFFICULTIES = Object.keys(PACES);
export const LAST_ARRIVAL = 88.5;

// Approach duration (seconds) from spawn to the intake bay, per speed tier.
export const TRAVEL = {
  calm: 3.0,
  brisk: 2.1,
  express: 1.45,
};

// A run ramps through three readable speed tiers, keyed by envelope arrival time.
export const TIER_SCHEDULE = [
  { id: 'calm', until: 24 },
  { id: 'brisk', until: 54 },
  { id: 'express', until: 90 },
];

export const TIER_ORDER = TIER_SCHEDULE.map((band) => band.id);

// Seconds between consecutive arrivals: [min, max] for the outgoing envelope's tier.
export const GAPS = {
  calm: [2.5, 3.0],
  brisk: [2.0, 2.4],
  express: [1.55, 1.9],
};

// Occasional breathing room after an envelope.
export const BREATHER_CHANCE = 0.2;
export const BREATHER_EXTRA = 0.55;

// Internal storage keys (platform prefix `pg:<slug>:`).
export const STORAGE_KEYS = {
  best: 'pg:prism-post:best',
  difficulty: 'pg:prism-post:difficulty',
  music: 'pg:prism-post:music',
  effects: 'pg:prism-post:effects',
  locale: 'pg:prism-post:locale',
};

export const SUPPORTED_LOCALES = ['en', 'ru'];
export const DEFAULT_LOCALE = 'en';
