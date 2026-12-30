import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../../src/game/app-state.js';
import { createStore } from '../../src/game/storage.js';
import { generateRunPlan, solveSchedule, validateSchedule } from '../../src/game/sequence.js';
import { createRun, rotateSim, stepSim } from '../../src/game/sim.js';

for (const [id, first, scale, count] of [['easy', 3.8, 1, 38], ['normal', 2.2, 2 / 3, 59], ['pro', 1.7, 0.5, 79]]) {
  test(id + ' has three solvable tiers and a 90-second shift', () => {
    assert.equal(generateRunPlan(42, id).schedule.length, count);
    for (let seed = 0; seed < 250; seed++) {
      const run = createRun(seed, id);
      const { schedule, initialRot } = run;
      assert.equal(schedule[0].arriveAt, first);
      assert.deepEqual(validateSchedule(schedule, initialRot, id).errors, []);
      assert.deepEqual([...new Set(schedule.map(e => e.travel))], [3, 2.1, 1.45].map(n => n * scale));
      const { taps, maxTaps } = solveSchedule(schedule, initialRot);
      assert.ok(maxTaps <= 2);
      for (const e of schedule) {
        for (let n = 0; n < taps[e.id]; n++) rotateSim(run);
        stepSim(run, e.arriveAt - run.elapsed);
      }
      assert.equal(stepSim(run, 100).filter(e => e.type === 'ended').length, 1);
      assert.equal(run.elapsed, 90);
      assert.equal(run.sorted, schedule.length);
      assert.equal(run.seals, 3);
    }
  });
}

test('the legacy record stays on Easy and the selected mode survives a reload', () => {
  const values = new Map([['pg:prism-post:best', '{"score":6000}']]);
  const store = createStore({ getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) });
  const app = createApp({ store });
  assert.equal(app.getDifficulty(), 'normal');
  assert.equal(app.getBest(), null);
  assert.equal(app.setDifficulty('invalid'), false);
  app.setDifficulty('easy');
  assert.equal(app.getBest().score, 6000);
  app.setDifficulty('pro');
  app.startRun(42);
  assert.equal(app.setDifficulty('easy'), false);
  app.pause();
  assert.equal(app.setDifficulty('easy'), false);
  app.resume();
  app.advance(100);
  assert.equal(app.setDifficulty('easy'), false);
  const reloaded = createApp({ store });
  assert.equal(reloaded.getDifficulty(), 'pro');
  assert.equal(reloaded.getBest().score, app.getResult().score);
  reloaded.setDifficulty('easy');
  assert.equal(reloaded.getBest().score, 6000);
  reloaded.setDifficulty('normal');
  assert.equal(reloaded.getBest(), null);
});

test('per-mode records survive menu changes in memory without storage', () => {
  const app = createApp({ store: createStore(null) });
  app.startRun(42);
  app.advance(100);
  const best = app.getBest();
  assert.ok(best.score > 0);
  app.toMenu();
  app.setDifficulty('easy');
  assert.equal(app.getBest(), null);
  app.setDifficulty('normal');
  assert.deepEqual(app.getBest(), best);
});
