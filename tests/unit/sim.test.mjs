import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRun,
  stepSim,
  rotateSim,
  intakeColor,
  getInFlight,
  getSnapshot,
} from '../../src/game/sim.js';
import { RING, ROUND_SECONDS, RAINBOW_STREAK, WARN_LEAD, BASE_POINTS, RAINBOW_MULTIPLIER } from '../../src/game/constants.js';

/** Rotate the shortest way so `color` is at the intake bay. */
function aimAt(state, color) {
  const target = RING.indexOf(color);
  let guard = 0;
  while (state.rot !== target && guard++ < 4) rotateSim(state);
}

/** Advance to the next arrival and sort it perfectly. */
function sortNext(state) {
  const env = state.schedule[state.nextResolveIdx];
  assert.ok(env, 'no upcoming envelope');
  aimAt(state, env.color);
  return stepSim(state, env.arriveAt - state.elapsed).filter((e) => e.type === 'sorted');
}

test('fresh run state', () => {
  const state = createRun(42);
  assert.equal(state.elapsed, 0);
  assert.equal(state.seals, 3);
  assert.equal(state.score, 0);
  assert.equal(state.rainbow, false);
  assert.equal(state.ended, false);
  assert.equal(state.currentTier, 'calm');
  assert.equal(intakeColor(state), RING[state.rot]);
  assert.equal(getSnapshot(state).remaining, ROUND_SECONDS);
  assert.equal(getInFlight(state).length, 0);
  assert.equal(rotateSim(state).length, 1);
});

test('rotation cycles the three lobes in fixed order', () => {
  const state = createRun(5);
  const seen = [intakeColor(state)];
  for (let i = 0; i < 3; i++) {
    rotateSim(state);
    seen.push(intakeColor(state));
  }
  assert.equal(seen[3], seen[0]);
  assert.deepEqual(seen.slice(0, 3), [RING[state.initialRot], RING[(state.initialRot + 1) % 3], RING[(state.initialRot + 2) % 3]]);
});

test('doing nothing loses the shift early with three cracked seals', () => {
  const state = createRun(2026);
  const events = [];
  let guard = 0;
  while (!state.ended && guard++ < 200) events.push(...stepSim(state, 0.25));
  assert.equal(state.ended, true);
  assert.equal(state.endReason, 'seals');
  assert.ok(state.elapsed < ROUND_SECONDS, 'idle run ends early');
  assert.equal(state.seals, 0);
  assert.equal(state.misses, 3);

  // With no input the intake never changes; count how many early envelopes matched it.
  const intake = RING[state.initialRot];
  let expectedSorted = 0;
  let expectedMisses = 0;
  for (const env of state.schedule) {
    if (env.color === intake) expectedSorted += 1;
    else {
      expectedMisses += 1;
      if (expectedMisses === 3) break;
    }
  }
  assert.equal(state.sorted, expectedSorted);
  assert.equal(state.score, expectedSorted * BASE_POINTS);
  assert.equal(events.filter((e) => e.type === 'sorted' && !e.correct).length, 3);
  assert.equal(events[events.length - 1].type, 'ended');
  assert.equal(events[events.length - 1].reason, 'seals');
});

test('arrivals resolve exactly at their scheduled time, even inside a long step', () => {
  const state = createRun(99);
  const first = state.schedule[0];
  const events = stepSim(state, 4.0);
  const sorted = events.filter((e) => e.type === 'sorted');
  assert.equal(sorted.length, 1);
  assert.equal(sorted[0].correct, true);
  assert.equal(sorted[0].at, first.arriveAt);
  assert.equal(sorted[0].points, 100);
  assert.equal(state.elapsed, 4.0);
  assert.equal(state.score, 100);
});

test('no resolution before the envelope reaches the bay', () => {
  const state = createRun(7);
  const first = state.schedule[0];
  stepSim(state, first.arriveAt - 0.01);
  assert.equal(state.sorted, 0);
  assert.equal(state.score, 0);
  const inFlight = getInFlight(state);
  assert.ok(inFlight.length >= 1);
  // The lead envelope is the first one and is almost at the bay.
  assert.equal(inFlight[0].id, 0);
  assert.ok(inFlight[0].progress > 0.99);
  assert.equal(inFlight[0].locked, true);
});

test('telegraph flags: locked when matching, warning when not, only inside the warning window', () => {
  const state = createRun(11);
  const first = state.schedule[0];
  stepSim(state, first.arriveAt - WARN_LEAD - 0.2);
  let env = getInFlight(state)[0];
  assert.equal(env.id, 0);
  assert.equal(env.warning, false);
  assert.equal(env.locked, false);

  stepSim(state, 0.25); // inside the window, lobe still matches
  env = getInFlight(state).find((e) => e.id === 0);
  assert.equal(env.locked, true);
  assert.equal(env.warning, false);

  rotateSim(state); // now the intake no longer matches the approaching seal
  env = getInFlight(state).find((e) => e.id === 0);
  assert.equal(env.warning, true);
  assert.equal(env.locked, false);

  rotateSim(state);
  rotateSim(state); // two more taps bring the matching lobe back
  env = getInFlight(state).find((e) => e.id === 0);
  assert.equal(env.warning, false);
  assert.equal(env.locked, true);
});

test('ten-sort perfect streak: 100s, then rainbow ×2 from the fifth, prism milestone at ten', () => {
  const state = createRun(314159);
  const sortedEvents = [];
  for (let i = 0; i < 10; i++) sortedEvents.push(...sortNext(state));

  assert.equal(sortedEvents.length, 10);
  assert.equal(state.streak, 10);
  assert.equal(state.bestStreak, 10);
  assert.equal(state.sorted, 10);
  assert.equal(state.misses, 0);
  assert.equal(state.seals, 3);

  // Sorts 1-4: 100 each. Sort 5 triggers Rainbow and is already doubled. Sorts 6-10: 200 each.
  assert.deepEqual(sortedEvents.map((e) => e.points), [100, 100, 100, 100, 200, 200, 200, 200, 200, 200]);
  assert.equal(state.score, 400 + 6 * 200);
  assert.equal(state.score, 1600);
  assert.equal(state.rainbow, true);
  assert.equal(state.rainbowSorts, 6);
  assert.equal(sortedEvents[4].rainbowStarted, true);
  assert.equal(sortedEvents[4].milestone, RAINBOW_STREAK);
  assert.equal(sortedEvents[4].rainbow, true);
  assert.equal(sortedEvents[3].rainbow, false);
  assert.equal(sortedEvents[5].rainbowStarted, false);
  assert.equal(sortedEvents[9].isPrismMilestone, true);
  assert.equal(sortedEvents[9].milestone, 10);
  assert.equal(sortedEvents[8].isPrismMilestone, false);
  for (let i = 0; i < 10; i++) assert.equal(sortedEvents[i].correct, true);
});

test('a miss cracks one seal, resets the streak and ends Rainbow; scores are untouched', () => {
  const state = createRun(808);
  for (let i = 0; i < 5; i++) sortNext(state);
  assert.equal(state.score, 600);
  assert.equal(state.rainbow, true);

  // Deliberately aim one lobe past the needed seal on the sixth envelope.
  const env = state.schedule[state.nextResolveIdx];
  aimAt(state, RING[(RING.indexOf(env.color) + 1) % 3]);
  const events = stepSim(state, env.arriveAt - state.elapsed);
  const miss = events.find((e) => e.type === 'sorted');
  assert.equal(miss.correct, false);
  assert.equal(miss.points, 0);
  assert.equal(miss.previousStreak, 5);
  assert.equal(miss.rainbowEnded, true);
  assert.equal(state.seals, 2);
  assert.equal(state.streak, 0);
  assert.equal(state.rainbow, false);
  assert.equal(state.score, 600);
  assert.equal(state.misses, 1);

  // Next good sort starts over at base value.
  const next = sortNext(state);
  assert.equal(next[0].correct, true);
  assert.equal(next[0].points, 100);
  assert.equal(state.score, 700);
  assert.equal(state.streak, 1);
  assert.equal(state.rainbow, false);
});

test('a perfect shift survives to 90 seconds and scores the whole schedule', () => {
  const state = createRun(271828);
  const events = [];
  for (let i = 0; i < state.schedule.length; i++) events.push(...sortNext(state));
  let guard = 0;
  while (!state.ended && guard++ < 50) events.push(...stepSim(state, 1));
  const n = state.schedule.length;
  assert.equal(state.ended, true);
  assert.equal(state.endReason, 'time');
  assert.equal(state.elapsed, ROUND_SECONDS);
  assert.equal(state.sorted, n);
  assert.equal(state.misses, 0);
  assert.equal(state.seals, 3);
  assert.equal(state.streak, n);
  assert.equal(state.bestStreak, n);
  assert.equal(state.rainbow, true);
  assert.equal(state.rainbowSorts, n - 4);
  const expected = 4 * BASE_POINTS + (n - 4) * BASE_POINTS * RAINBOW_MULTIPLIER;
  assert.equal(state.score, expected);
  const ended = events.filter((e) => e.type === 'ended');
  assert.equal(ended.length, 1);
  assert.equal(ended[0].reason, 'time');
  assert.equal(ended[0].score, expected);
});

test('speed tiers are announced once each as their first envelope spawns', () => {
  const state = createRun(555);
  const tierEvents = [];
  const stepSize = 1 / 120;
  for (let i = 0; i < state.schedule.length; i++) {
    const env = state.schedule[state.nextResolveIdx];
    aimAt(state, env.color);
    while (state.elapsed < env.arriveAt - 1e-9) {
      const events = stepSim(state, Math.min(stepSize, env.arriveAt - state.elapsed));
      tierEvents.push(...events.filter((e) => e.type === 'tierChanged'));
    }
  }
  assert.deepEqual(tierEvents.map((e) => e.tier), ['brisk', 'express']);
  assert.equal(tierEvents[0].previous, 'calm');
  assert.equal(tierEvents[1].previous, 'brisk');
  const firstBrisk = state.schedule.find((e) => e.tier === 'brisk');
  const firstExpress = state.schedule.find((e) => e.tier === 'express');
  assert.ok(Math.abs(tierEvents[0].at - firstBrisk.spawnAt) <= stepSize + 1e-6);
  assert.ok(Math.abs(tierEvents[1].at - firstExpress.spawnAt) <= stepSize + 1e-6);
});

test('events of a single step are event-accurate and do not double count', () => {
  const stateA = createRun(1234);
  const stateB = createRun(1234);
  // No input: use step sizes that sum to exactly 9 seconds (36 * 0.25).
  for (let i = 0; i < 36; i++) stepSim(stateA, 0.25);
  stepSim(stateB, 9);
  assert.equal(stateB.elapsed, 9);
  assert.deepEqual(getSnapshot(stateA), getSnapshot(stateB));
});

test('spawn events fire at their scheduled times even inside one long step', () => {
  const state = createRun(42);
  const first = state.schedule[0];
  const events = stepSim(state, 4);
  const spawns = events.filter((e) => e.type === 'spawn');
  assert.ok(spawns.length >= 1);
  assert.equal(spawns[0].envelope.id, 0);
  assert.ok(Math.abs(spawns[0].at - first.spawnAt) < 1e-9, `expected ${first.spawnAt}, got ${spawns[0].at}`);
  for (const ev of spawns) {
    const env = state.schedule[ev.envelope.id];
    assert.ok(Math.abs(ev.at - env.spawnAt) < 1e-9, `spawn ${env.id} at ${ev.at}, expected ${env.spawnAt}`);
  }
  // A tier change happens on the first spawn of that tier, never at the step end.
  const tierEvents = events.filter((e) => e.type === 'tierChanged');
  for (const ev of tierEvents) {
    const firstOfTier = state.schedule.find((e) => e.tier === ev.tier);
    assert.ok(Math.abs(ev.at - firstOfTier.spawnAt) < 1e-9);
  }
});

test('small and large steps emit the same events with the same timestamps', () => {
  for (const seed of [42, 2026, 314159]) {
    const fine = createRun(seed);
    const coarse = createRun(seed);
    const fineEvents = [];
    for (let i = 0; i < 200 && !fine.ended; i++) fineEvents.push(...stepSim(fine, 0.05));
    const coarseEvents = [];
    for (let i = 0; i < 20 && !coarse.ended; i++) coarseEvents.push(...stepSim(coarse, 0.5));

    const slim = (list) =>
      list.map((e) => ({
        type: e.type,
        at: Number(e.at.toFixed(6)),
        id: e.envelope ? e.envelope.id : null,
        correct: e.correct,
        points: e.points,
        tier: e.tier,
      }));
    assert.deepEqual(slim(fineEvents), slim(coarseEvents), `seed ${seed} events differ`);
    const snap = (st) => {
      const s = getSnapshot(st);
      return {
        ...s,
        elapsed: Number(s.elapsed.toFixed(6)),
        remaining: Number(s.remaining.toFixed(6)),
        inFlight: s.inFlight.map((e) => ({
          ...e,
          progress: Number(e.progress.toFixed(6)),
          timeToGate: Number(e.timeToGate.toFixed(6)),
        })),
      };
    };
    assert.deepEqual(snap(fine), snap(coarse), `seed ${seed} snapshots differ`);
  }
});

test('one run emits exactly one ended event, even when stepped past the finish', () => {
  const state = createRun(271828);
  const all = [];
  for (const env of state.schedule) {
    aimAt(state, env.color);
    all.push(...stepSim(state, env.arriveAt - state.elapsed));
  }
  while (!state.ended) all.push(...stepSim(state, 1));
  all.push(...stepSim(state, 5), ...stepSim(state, 5));
  const ended = all.filter((e) => e.type === 'ended');
  assert.equal(ended.length, 1);
  assert.equal(ended[0].reason, 'time');
  assert.equal(ended[0].elapsed, ROUND_SECONDS);
  assert.equal(state.ended, true);
  assert.equal(stepSim(state, 1).length, 0);
});
