import level1 from './level1.js';
import level2 from './level2.js';

export const LEVELS = [level1, level2];

export function levelByIndex(i) {
  return LEVELS[i] ?? null;
}

export function levelById(id) {
  return LEVELS.find((l) => l.id === id) ?? null;
}

export const LEVEL_COUNT = LEVELS.length;

export { level1, level2 };
