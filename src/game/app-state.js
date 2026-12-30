// Application state machine for Prism Post: menu | playing | paused | result.
// Pure JS (no Phaser/DOM): owns the run, safe persistence and locale choices.

import { DIFFICULTIES } from './constants.js';
import { createRun, stepSim, rotateSim, getSnapshot } from './sim.js';
import { randomSeed } from './rng.js';
import { setLocale as setI18nLocale, normalizeLocale } from '../i18n/index.js';

export function createApp({ store, seedSource = randomSeed } = {}) {
  let mode = 'menu';
  let run = null;
  let result = null;
  let runCounter = 0;
  let locale = normalizeLocale(store ? store.loadLocale() : 'en');
  let difficulty = store?.loadDifficulty() ?? 'normal';
  const records = new Map(DIFFICULTIES.map(id => [id, store?.loadBest(id) ?? null]));
  let best = records.get(difficulty);
  setI18nLocale(locale);

  function finalize() {
    const prevBest = best;
    const score = run.score;
    const isNewBest = score > 0 && (!prevBest || score > prevBest.score);
    if (isNewBest) {
      best = {
        score,
        bestStreak: run.bestStreak,
        sorted: run.sorted,
        updatedAt: new Date().toISOString(),
      };
      records.set(difficulty, best);
      store?.saveBest(best, difficulty);
    }
    result = {
      reason: run.endReason,
      score: run.score,
      sorted: run.sorted,
      misses: run.misses,
      bestStreak: run.bestStreak,
      rainbowSorts: run.rainbowSorts,
      seals: run.seals,
      elapsed: run.elapsed,
      newBest: isNewBest,
      previousBest: prevBest ? prevBest.score : 0,
      best: best ? { ...best } : null,
      seed: run.seed,
    };
  }

  const app = {
    getMode() {
      return mode;
    },
    getLocale() {
      return locale;
    },
    getDifficulty() {
      return difficulty;
    },
    setDifficulty(id) {
      if (mode !== 'menu' || !DIFFICULTIES.includes(id) || id === difficulty) return false;
      difficulty = id;
      best = records.get(id);
      store?.saveDifficulty(id);
      return true;
    },
    getBest() {
      return best ? { ...best } : null;
    },
    getResult() {
      return result ? { ...result } : null;
    },
    getRun() {
      return run;
    },
    getRunId() {
      return runCounter;
    },
    getSnapshot() {
      if (!run) return null;
      return { ...getSnapshot(run), mode, best: best ? best.score : 0 };
    },
    getSchedule() {
      return run ? run.schedule.map((env) => ({ ...env })) : null;
    },

    /** Start a fresh shift. A run never touches the language preference. */
    startRun(seed = seedSource()) {
      run = createRun(seed, difficulty);
      result = null;
      runCounter += 1;
      mode = 'playing';
      return [{ type: 'started', seed: run.seed, runId: runCounter, at: 0 }];
    },

    /** Advance the active run. Does nothing unless playing. */
    advance(dt) {
      if (mode !== 'playing' || !run) return [];
      if (!(dt > 0) || !Number.isFinite(dt)) return [];
      const events = stepSim(run, dt);
      if (run.ended) {
        finalize();
        mode = 'result';
      }
      return events;
    },

    /** One rotate input = one 120 degree step. */
    rotate() {
      if (mode !== 'playing' || !run || run.ended) return [];
      return rotateSim(run);
    },

    /** Pause only while playing; repeated pause calls emit nothing. */
    pause() {
      if (mode !== 'playing' || !run) return [];
      mode = 'paused';
      return [{ type: 'paused', at: run.elapsed }];
    },

    /** Resume only while paused. */
    resume() {
      if (mode !== 'paused' || !run) return [];
      mode = 'playing';
      return [{ type: 'resumed', at: run.elapsed }];
    },

    /** Leave the current run and return to the menu. */
    toMenu() {
      if (mode === 'menu') return [];
      mode = 'menu';
      run = null;
      result = null;
      return [{ type: 'menu' }];
    },

    /** Switch the active language without touching run progress. */
    setLocale(next) {
      const normalized = normalizeLocale(next);
      const changed = normalized !== locale;
      locale = normalized;
      setI18nLocale(locale);
      if (changed && store) store.saveLocale(locale);
      return changed;
    },
  };

  return app;
}
