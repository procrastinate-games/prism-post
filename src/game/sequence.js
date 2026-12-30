// Run schedule generation, validation and a reference solver.
// Every generated sequence is guaranteed solvable: any envelope needs at most
// two rotations and consecutive arrivals are spaced comfortably above that.

import {
  RING,
  SYMBOL_BY_COLOR,
  TRAVEL,
  TIER_SCHEDULE,
  GAPS,
  BREATHER_CHANCE,
  BREATHER_EXTRA,
  PACES,
  LAST_ARRIVAL,
} from './constants.js';
import { hashSeed, mulberry32 } from './rng.js';

const EPS = 1e-9;

/** Speed tier for an envelope arriving at `time` seconds. */
export function tierForArrival(time) {
  for (const band of TIER_SCHEDULE) {
    if (time < band.until) return band.id;
  }
  return TIER_SCHEDULE[TIER_SCHEDULE.length - 1].id;
}

/**
 * Generate a complete, deterministic run schedule from a seed.
 * @param {number|string} seed
 * @returns {{seed:number, initialRot:number, schedule:Array}}
 */
export function generateRunPlan(seed, difficulty = 'easy') {
  const { scale, first } = PACES[difficulty];
  const numericSeed = hashSeed(seed);
  const rng = mulberry32(numericSeed);

  const initialRot = Math.floor(rng() * 3) % 3;
  const startColor = RING[initialRot];

  const schedule = [];
  const pushEnvelope = (color, arriveAt) => {
    const tier = tierForArrival(arriveAt);
    const travel = TRAVEL[tier] * scale;
    schedule.push({
      id: schedule.length,
      color,
      symbol: SYMBOL_BY_COLOR[color],
      tier,
      arriveAt,
      spawnAt: arriveAt - travel,
      travel,
    });
  };

  // Warm-up envelope always matches the starting lobe: doing nothing sorts it.
  let arriveAt = first;
  pushEnvelope(startColor, arriveAt);
  let prevColor = startColor;
  let sameRun = 1;

  // Keep generating until the next arrival would cross LAST_ARRIVAL.
  for (let guard = 0; guard < 500; guard++) {
    const tier = tierForArrival(arriveAt);
    const [gMin, gMax] = GAPS[tier];
    let gap = gMin + rng() * (gMax - gMin);
    if (rng() < BREATHER_CHANCE) gap += BREATHER_EXTRA;
    const nextArrival = arriveAt + gap * scale;
    if (nextArrival > LAST_ARRIVAL) break;

    // Never three of the same seal in a row (keeps the read lively).
    const choices = RING.filter((c) => !(sameRun >= 2 && c === prevColor));
    const color = choices[Math.floor(rng() * choices.length) % choices.length];
    if (color === prevColor) sameRun += 1;
    else {
      prevColor = color;
      sameRun = 1;
    }
    arriveAt = nextArrival;
    pushEnvelope(color, arriveAt);
  }

  return { seed: numericSeed, initialRot, schedule };
}

/**
 * Validate the structural guarantees of a schedule.
 * @returns {{ok:boolean, errors:string[]}}
 */
export function validateSchedule(schedule, initialRot, difficulty = 'easy') {
  const { scale, first: firstTime } = PACES[difficulty];
  const errors = [];
  if (!Array.isArray(schedule) || schedule.length === 0) {
    return { ok: false, errors: ['schedule is empty'] };
  }
  if (![0, 1, 2].includes(initialRot)) errors.push(`invalid initialRot: ${initialRot}`);

  const first = schedule[0];
  if (first.color !== RING[initialRot]) errors.push('first envelope must match starting lobe');
  if (Math.abs(first.arriveAt - firstTime) > EPS) errors.push('first arrival time changed');

  let sameRun = 1;
  for (let i = 0; i < schedule.length; i++) {
    const env = schedule[i];
    if (env.id !== i) errors.push(`envelope ${i} has wrong id ${env.id}`);
    if (!RING.includes(env.color)) errors.push(`envelope ${i} has invalid color ${env.color}`);
    if (env.symbol !== SYMBOL_BY_COLOR[env.color]) errors.push(`envelope ${i} symbol mismatch`);
    const tier = tierForArrival(env.arriveAt);
    if (env.tier !== tier) errors.push(`envelope ${i} tier should be ${tier}, got ${env.tier}`);
    if (Math.abs(env.travel - TRAVEL[tier] * scale) > EPS) errors.push(`envelope ${i} travel mismatch`);
    if (Math.abs(env.spawnAt - (env.arriveAt - env.travel)) > EPS) {
      errors.push(`envelope ${i} spawn time mismatch`);
    }
    if (env.spawnAt < -EPS) errors.push(`envelope ${i} spawns before the round starts`);
    if (env.arriveAt > LAST_ARRIVAL + EPS) errors.push(`envelope ${i} arrives too late`);
    if (i > 0) {
      const prev = schedule[i - 1];
      const gap = (env.arriveAt - prev.arriveAt) / scale;
      const [gMin, gMax] = GAPS[prev.tier];
      if (gap < gMin - EPS) errors.push(`gap before envelope ${i} too short: ${gap}`);
      if (gap > gMax + BREATHER_EXTRA + EPS) errors.push(`gap before envelope ${i} too long: ${gap}`);
      if (env.color === prev.color) {
        sameRun += 1;
        if (sameRun > 2) errors.push(`three identical seals in a row ending at ${i}`);
      } else {
        sameRun = 1;
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Reference solver: a perfect player that rotates immediately after each arrival.
 * Returns the number of rotations required for every envelope.
 */
export function solveSchedule(schedule, initialRot) {
  let rot = initialRot;
  const taps = [];
  for (const env of schedule) {
    const target = RING.indexOf(env.color);
    const needed = (target - rot + 3) % 3;
    taps.push(needed);
    rot = target;
  }
  return {
    taps,
    totalTaps: taps.reduce((a, b) => a + b, 0),
    maxTaps: taps.reduce((a, b) => Math.max(a, b), 0),
  };
}
