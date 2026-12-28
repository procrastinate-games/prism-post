import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateRunPlan,
  validateSchedule,
  solveSchedule,
  tierForArrival,
} from '../../src/game/sequence.js';
import {
  RING,
  TRAVEL,
  TIER_ORDER,
  GAPS,
  ROUND_SECONDS,
  FIRST_ARRIVAL,
  LAST_ARRIVAL,
  WARN_LEAD,
} from '../../src/game/constants.js';

test('tier boundaries follow the three speed classes', () => {
  assert.equal(tierForArrival(0), 'calm');
  assert.equal(tierForArrival(23.99), 'calm');
  assert.equal(tierForArrival(24), 'brisk');
  assert.equal(tierForArrival(53.99), 'brisk');
  assert.equal(tierForArrival(54), 'express');
  assert.equal(tierForArrival(90), 'express');
  assert.ok(TRAVEL.calm > TRAVEL.brisk && TRAVEL.brisk > TRAVEL.express, 'approach shortens per tier');
});

test('same seed yields the identical plan; different seeds diverge', () => {
  const a = generateRunPlan(12345);
  const b = generateRunPlan(12345);
  assert.deepEqual(a, b);
  const c = generateRunPlan(12346);
  assert.notDeepEqual(a.schedule, c.schedule);
});

test('250 seeds: valid, solvable, all three tiers present, comfortably spaced', () => {
  let seenTaps = new Set();
  for (let seed = 1; seed <= 250; seed++) {
    const plan = generateRunPlan(seed * 2654435761);
    const { schedule, initialRot } = plan;
    const check = validateSchedule(schedule, initialRot);
    assert.deepEqual(check.errors, [], `seed ${seed} errors`);
    assert.ok(check.ok);

    // Size check: 90 s at these cadences always lands in a full shift.
    assert.ok(schedule.length >= 35 && schedule.length <= 50, `seed ${seed}: ${schedule.length} envelopes`);

    // Reference solver: every envelope is sortable, at most two taps each.
    const solved = solveSchedule(schedule, initialRot);
    assert.equal(solved.taps.length, schedule.length);
    assert.ok(solved.maxTaps <= 2, `seed ${seed} max taps ${solved.maxTaps}`);
    for (const taps of solved.taps) seenTaps.add(taps);

    // First envelope is a freebie for the starting lobe.
    assert.equal(schedule[0].color, RING[initialRot]);
    assert.equal(schedule[0].arriveAt, FIRST_ARRIVAL);

    // All three speed tiers appear in order.
    const tiers = [];
    for (const env of schedule) if (tiers[tiers.length - 1] !== env.tier) tiers.push(env.tier);
    assert.deepEqual(tiers, TIER_ORDER, `seed ${seed} tiers`);

    // Arrival gaps respect the tier minimums and leave reaction time for two taps.
    for (let i = 1; i < schedule.length; i++) {
      const gap = schedule[i].arriveAt - schedule[i - 1].arriveAt;
      const [gMin] = GAPS[schedule[i - 1].tier];
      assert.ok(gap >= gMin - 1e-9, `seed ${seed} gap ${gap} below ${gMin}`);
      assert.ok(gap > WARN_LEAD, 'next envelope never arrives before the previous warning window closes');
    }

    // No three identical seals in a row; last arrival leaves room before time-up.
    for (let i = 2; i < schedule.length; i++) {
      const triple = schedule[i].color === schedule[i - 1].color && schedule[i].color === schedule[i - 2].color;
      assert.equal(triple, false, `seed ${seed} triple at ${i}`);
    }
    assert.ok(schedule[schedule.length - 1].arriveAt <= LAST_ARRIVAL + 1e-9);
    assert.ok(schedule[schedule.length - 1].arriveAt < ROUND_SECONDS);
    assert.ok(schedule[0].spawnAt >= 0, 'first envelope spawns after the round starts');
  }
  assert.deepEqual([...seenTaps].sort(), [0, 1, 2], 'runs exercise 0, 1 and 2 tap rotations');
});

test('validator rejects broken schedules', () => {
  const plan = generateRunPlan(7);
  const broken = structuredClone(plan.schedule);
  broken[0].color = RING[(plan.initialRot + 1) % 3];
  assert.equal(validateSchedule(broken, plan.initialRot).ok, false);

  const tooCrowded = structuredClone(plan.schedule);
  tooCrowded[2].arriveAt = tooCrowded[1].arriveAt + 0.4;
  assert.equal(validateSchedule(tooCrowded, plan.initialRot).ok, false);

  const triple = structuredClone(plan.schedule);
  triple[2].color = triple[1].color = triple[0].color;
  assert.equal(validateSchedule(triple, plan.initialRot).ok, false);
});
