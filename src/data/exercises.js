/**
 * Exercises: id, group, duration (s) and list icon.
 * gl: { T } — draw the path over T seconds; 'lid' | 'depth' | 'far' — fixed icon.
 * Texts (name, instruction, benefit) live in src/locales/*.js → ex[id].
 */
export const GROUPS = ['warmup', 'moves', 'saccades', 'focus', 'closed', 'relax'];

export const EXERCISES = [
  { id: 'blink', group: 'warmup', dur: 20, gl: 'lid' },
  { id: 'slowBlink', group: 'warmup', dur: 24, gl: 'lid' },
  { id: 'cross', group: 'warmup', dur: 24, gl: { T: 8 } },
  { id: 'smallCircle', group: 'warmup', dur: 24, gl: { T: 4 } },

  { id: 'hor', group: 'moves', dur: 30, gl: { T: 4 } },
  { id: 'ver', group: 'moves', dur: 30, gl: { T: 4 } },
  { id: 'diag1', group: 'moves', dur: 24, gl: { T: 4 } },
  { id: 'diag2', group: 'moves', dur: 24, gl: { T: 4 } },
  { id: 'circle', group: 'moves', dur: 40, gl: { T: 5 } },
  { id: 'eight', group: 'moves', dur: 30, gl: { T: 6 } },
  { id: 'butterfly', group: 'moves', dur: 30, gl: { T: 6 } },
  { id: 'square', group: 'moves', dur: 32, gl: { T: 8 } },
  { id: 'rect', group: 'moves', dur: 30, gl: { T: 8.8 } },
  { id: 'diamond', group: 'moves', dur: 28, gl: { T: 7.2 } },
  { id: 'triangle', group: 'moves', dur: 28, gl: { T: 6.6 } },
  { id: 'star', group: 'moves', dur: 32, gl: { T: 8 } },
  { id: 'spiral', group: 'moves', dur: 36, gl: { T: 18 } },
  { id: 'wave', group: 'moves', dur: 32, gl: { T: 16 } },
  { id: 'rainbow', group: 'moves', dur: 26, gl: { T: 5 } },
  { id: 'pendulum', group: 'moves', dur: 24, gl: { T: 3 } },
  { id: 'heart', group: 'moves', dur: 28, gl: { T: 7 } },
  { id: 'fly', group: 'moves', dur: 30, gl: { T: 24 } },

  { id: 'sacc', group: 'saccades', dur: 26, gl: { T: 13 } },
  { id: 'clock', group: 'saccades', dur: 24, gl: { T: 9.6 } },
  { id: 'horJump', group: 'saccades', dur: 20, gl: { T: 1.8 } },
  { id: 'verJump', group: 'saccades', dur: 20, gl: { T: 1.8 } },
  { id: 'reading', group: 'saccades', dur: 30, gl: { T: 15 } },
  { id: 'horFast', group: 'saccades', dur: 20, gl: { T: 1.6 } },

  { id: 'near', group: 'focus', dur: 35, gl: 'depth' },
  { id: 'conv', group: 'focus', dur: 35, gl: 'depth' },
  { id: 'depthSteps', group: 'focus', dur: 30, gl: 'depth' },
  { id: 'focusFlex', group: 'focus', dur: 25, gl: 'depth' },
  { id: 'glass', group: 'focus', dur: 40, gl: 'far' },
  { id: 'far', group: 'focus', dur: 20, gl: 'far' },

  { id: 'closedHor', group: 'closed', dur: 24, gl: 'lid' },
  { id: 'closedCircle', group: 'closed', dur: 30, gl: 'lid' },
  { id: 'squeeze', group: 'closed', dur: 20, gl: 'lid' },
  { id: 'flutter', group: 'closed', dur: 15, gl: 'lid' },
  { id: 'squint', group: 'closed', dur: 20, gl: 'lid' },
  { id: 'massage', group: 'closed', dur: 40, gl: 'lid' },

  { id: 'palm', group: 'relax', dur: 60, gl: 'lid' },
  { id: 'defocus', group: 'relax', dur: 20, gl: 'far' }
];
export const EXMAP = Object.fromEntries(EXERCISES.map(e => [e.id, e]));

const items = list => list.map(x => (Array.isArray(x) ? { id: x[0], dur: x[1] } : { id: x }));

/** Ready-made routines. Names live in locales → progs[id]. */
export const PROGRAMS = [
  { id: 'full', items: items(['blink', 'hor', 'ver', 'diag1', 'diag2', 'circle', 'eight', 'square', 'sacc', 'near', 'conv', 'far', 'squeeze', 'palm']) },
  { id: 'quick', items: items([['blink', 15], ['hor', 20], ['ver', 20], ['circle', 30], ['near', 21], ['palm', 30]]) },
  { id: 'office', items: items([['far', 20], ['blink', 15], ['eight', 24], ['near', 28], ['squeeze', 15], ['palm', 40]]) },
  { id: 'morning', items: items([['slowBlink', 18], ['cross', 24], ['smallCircle', 24], ['rainbow', 24], ['butterfly', 24], ['clock', 20], ['focusFlex', 24], ['flutter', 15]]) },
  { id: 'reading', items: items([['reading', 30], ['sacc', 24], ['conv', 28], ['near', 28], ['horJump', 20], ['glass', 30], ['blink', 15], ['palm', 30]]) },
  { id: 'evening', items: items([['slowBlink', 20], ['closedHor', 24], ['closedCircle', 30], ['squint', 20], ['massage', 40], ['palm', 60]]) },
  { id: 'shapes', items: items([['diamond', 22], ['triangle', 22], ['star', 24], ['heart', 28], ['pendulum', 20], ['fly', 30], ['spiral', 36]]) }
];
