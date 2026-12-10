import { EXMAP } from '../data/exercises.js';

/** Preparation seconds before each exercise (3-2-1 countdown). */
export const PREP = 3;

/**
 * Exercise queue: start, pause, transitions, completion.
 * Callbacks: onBegin(run), onFinish(run), onStop(run), onPause(run), onSkip(dir).
 */
export function createTrainer(h = {}) {
  const run = { active: false, paused: false, queue: [], qi: 0, t: 0, ex: null, dur: 0, prog: null };

  function begin() {
    const it = run.queue[run.qi];
    run.ex = EXMAP[it.id];
    run.dur = it.dur || run.ex.dur;
    run.t = 0;
    h.onBegin?.(run);
  }

  const api = {
    run,
    start(items, prog = null) {
      Object.assign(run, { active: true, paused: false, queue: items, qi: 0, prog });
      begin();
    },
    next(dir = 1) {
      if (!run.active) return;
      const ni = run.qi + dir;
      if (ni < 0) { run.t = 0; return; }
      if (ni >= run.queue.length) {
        run.active = false;
        h.onFinish?.(run);
        run.ex = null;
        return;
      }
      run.qi = ni;
      h.onSkip?.(dir);
      begin();
    },
    stop() { run.active = false; run.ex = null; h.onStop?.(run); },
    togglePause() { if (!run.active) return; run.paused = !run.paused; h.onPause?.(run); },
    tick(dt) {
      if (!run.active) return;
      if (!run.paused) run.t += dt;
      if (run.t >= PREP + run.dur) api.next(1);
    }
  };
  return api;
}
