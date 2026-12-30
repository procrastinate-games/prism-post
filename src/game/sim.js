// Pure, deterministic round simulation for Prism Post.
// No Phaser or DOM dependencies: used by the renderer and by node:test suites.

import {
  RING,
  ROUND_SECONDS,
  START_SEALS,
  BASE_POINTS,
  RAINBOW_MULTIPLIER,
  RAINBOW_STREAK,
  MILESTONE_STREAK,
  WARN_LEAD,
} from './constants.js';
import { generateRunPlan } from './sequence.js';

const EPS = 1e-9;

/** Create a fresh 90-second run from a seed. */
export function createRun(seed, difficulty = 'easy') {
  const plan = generateRunPlan(seed, difficulty);
  return {
    seed: plan.seed,
    initialRot: plan.initialRot,
    schedule: plan.schedule,
    rot: plan.initialRot,
    rotations: 0,
    elapsed: 0,
    ended: false,
    endReason: null,
    score: 0,
    streak: 0,
    bestStreak: 0,
    rainbow: false,
    rainbowSorts: 0,
    seals: START_SEALS,
    sorted: 0,
    misses: 0,
    nextSpawnIdx: 0,
    nextResolveIdx: 0,
    currentTier: plan.schedule[0] ? plan.schedule[0].tier : 'calm',
    events: [],
  };
}

/** Color of the lobe currently sitting at the intake bay. */
export function intakeColor(state) {
  return RING[state.rot];
}

/** Seconds left on the round clock. */
export function remainingSeconds(state) {
  return Math.max(0, ROUND_SECONDS - state.elapsed);
}

/**
 * Rotate the sorter one step (120 degrees clockwise). One tap = one step.
 * Returns the emitted event(s) for the renderer.
 */
export function rotateSim(state) {
  if (state.ended) return [];
  const from = intakeColor(state);
  state.rot = (state.rot + 1) % RING.length;
  state.rotations += 1;
  const intake = intakeColor(state);
  return [{ type: 'rotate', rot: state.rot, rotations: state.rotations, from, intake }];
}

/**
 * Envelopes currently approaching the intake bay (spawned, not yet resolved),
 * with progress, telegraph flags and time to arrival.
 */
export function getInFlight(state) {
  if (state.ended) return [];
  const out = [];
  const intake = intakeColor(state);
  for (let i = state.nextResolveIdx; i < state.nextSpawnIdx; i++) {
    const env = state.schedule[i];
    if (!env || env.arriveAt <= state.elapsed + EPS) continue;
    const progress = Math.min(1, Math.max(0, (state.elapsed - env.spawnAt) / (env.arriveAt - env.spawnAt)));
    const timeToGate = Math.max(0, env.arriveAt - state.elapsed);
    const telegraphed = timeToGate <= WARN_LEAD + EPS;
    out.push({
      ...env,
      progress,
      timeToGate,
      warning: telegraphed && env.color !== intake,
      locked: telegraphed && env.color === intake,
    });
  }
  return out;
}

/** Compact serialisable snapshot, used by tests and the debug bridge. */
export function getSnapshot(state) {
  return {
    seed: state.seed,
    rot: state.rot,
    rotations: state.rotations,
    intake: intakeColor(state),
    elapsed: state.elapsed,
    remaining: remainingSeconds(state),
    score: state.score,
    streak: state.streak,
    bestStreak: state.bestStreak,
    rainbow: state.rainbow,
    rainbowSorts: state.rainbowSorts,
    seals: state.seals,
    sorted: state.sorted,
    misses: state.misses,
    tier: state.currentTier,
    ended: state.ended,
    endReason: state.endReason,
    inFlight: getInFlight(state).map((e) => ({
      id: e.id,
      color: e.color,
      tier: e.tier,
      progress: e.progress,
      timeToGate: e.timeToGate,
      warning: e.warning,
      locked: e.locked,
    })),
  };
}

function emitSpawn(state, env) {
  if (env.tier !== state.currentTier) {
    const previous = state.currentTier;
    state.currentTier = env.tier;
    state.events.push({ type: 'tierChanged', tier: env.tier, previous, at: state.elapsed });
  }
  state.events.push({ type: 'spawn', envelope: env, at: state.elapsed });
}

function endRun(state, reason) {
  if (state.ended) return;
  state.ended = true;
  state.endReason = reason;
  state.events.push({
    type: 'ended',
    reason,
    score: state.score,
    sorted: state.sorted,
    misses: state.misses,
    bestStreak: state.bestStreak,
    rainbowSorts: state.rainbowSorts,
    streak: state.streak,
    seals: state.seals,
    elapsed: state.elapsed,
  });
}

function resolveEnvelope(state, env) {
  const intake = intakeColor(state);
  const correct = env.color === intake;

  if (correct) {
    state.streak += 1;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;
    const wasRainbow = state.rainbow;
    state.rainbow = state.streak >= RAINBOW_STREAK;
    const points = BASE_POINTS * (state.rainbow ? RAINBOW_MULTIPLIER : 1);
    state.score += points;
    state.sorted += 1;
    if (state.rainbow) state.rainbowSorts += 1;
    const milestone = state.streak % RAINBOW_STREAK === 0 ? state.streak : 0;
    state.events.push({
      type: 'sorted',
      correct: true,
      envelope: env,
      points,
      streak: state.streak,
      bestStreak: state.bestStreak,
      rainbow: state.rainbow,
      rainbowStarted: !wasRainbow && state.rainbow,
      rainbowEnded: false,
      milestone,
      isPrismMilestone: state.streak > 0 && state.streak % MILESTONE_STREAK === 0,
      intake,
      seals: state.seals,
      score: state.score,
      at: state.elapsed,
    });
    return;
  }

  state.seals = Math.max(0, state.seals - 1);
  const previousStreak = state.streak;
  state.streak = 0;
  state.rainbow = false;
  state.misses += 1;
  state.events.push({
    type: 'sorted',
    correct: false,
    envelope: env,
    points: 0,
    streak: 0,
    bestStreak: state.bestStreak,
    previousStreak,
    rainbow: false,
    rainbowStarted: false,
    rainbowEnded: previousStreak >= RAINBOW_STREAK,
    milestone: 0,
    isPrismMilestone: false,
    intake,
    seals: state.seals,
    score: state.score,
    at: state.elapsed,
  });
  if (state.seals <= 0) endRun(state, 'seals');
}

/**
 * Advance the run by `dt` seconds (event-accurate: arrivals resolve exactly at
 * their scheduled time even if `dt` spans several events).
 * Emitted events are returned and also stored on `state.events`.
 */
export function stepSim(state, dt) {
  state.events = [];
  if (state.ended) return state.events;
  if (!(dt > 0) || !Number.isFinite(dt)) return state.events;

  const target = state.elapsed + dt;
  const schedule = state.schedule;
  const n = schedule.length;

  for (let guard = 0; guard < 4000; guard++) {
    if (state.ended) break;

    // Process everything that is due at the current instant first: spawns
    // (with their tier change) before any envelope that resolves right now.
    let progressed = false;
    while (state.nextSpawnIdx < n && schedule[state.nextSpawnIdx].spawnAt <= state.elapsed + EPS) {
      const env = schedule[state.nextSpawnIdx];
      state.nextSpawnIdx += 1;
      // Snap to the scheduled instant so small fixed steps (which can land a
      // few ulps early) still emit the exact same timestamps as one big step.
      if (env.spawnAt > state.elapsed) state.elapsed = env.spawnAt;
      emitSpawn(state, env);
      progressed = true;
    }

    while (state.nextResolveIdx < n && schedule[state.nextResolveIdx].arriveAt <= state.elapsed + EPS) {
      const env = schedule[state.nextResolveIdx];
      state.nextResolveIdx += 1;
      if (env.arriveAt > state.elapsed) state.elapsed = env.arriveAt;
      resolveEnvelope(state, env);
      progressed = true;
      if (state.ended) break;
    }
    if (state.ended) break;

    if (state.elapsed >= ROUND_SECONDS - EPS) {
      state.elapsed = ROUND_SECONDS;
      endRun(state, 'time');
      break;
    }
    if (state.elapsed >= target - EPS) break;

    // Jump to the next interesting moment (spawn, arrival or the step end)
    // so event timestamps are exact regardless of the step size.
    const nextSpawn = state.nextSpawnIdx < n ? schedule[state.nextSpawnIdx].spawnAt : Infinity;
    const nextArrival = state.nextResolveIdx < n ? schedule[state.nextResolveIdx].arriveAt : Infinity;
    const stopAt = Math.min(target, ROUND_SECONDS, nextSpawn, nextArrival);
    if (stopAt > state.elapsed + EPS) {
      state.elapsed = stopAt;
    } else if (!progressed) {
      // No time left to advance and nothing due: guard against a stall.
      if (target > state.elapsed + EPS) state.elapsed = Math.min(target, ROUND_SECONDS);
      break;
    }
  }

  return state.events;
}
