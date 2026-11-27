// The Music page's play order (app/music): the tracks in the list's order, or shuffled once per visit, and what comes
// after or before the one playing, with repeat off, all or one.

// repeat: off (0), all (1: the list starts again) or one (2: the same track again)
export const REPEAT = { off: 0, all: 1, one: 2 };
export const nextRepeat = (repeat) => ((Number(repeat) || 0) + 1) % 3;

// A number in [0, 1) that stays the same for the same id and seed (as in feed.js), so the shuffle holds still while
// the library updates.
const chance = (id, seed) => {
  let h = seed >>> 0;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
  return (h ^ (h >>> 13)) / 2 ** 32;
};

// The order of ids: as they are, or shuffled by seed. first: the track to put first (the one asked for in the address).
export function playOrder(ids, { shuffle = false, seed = 0, first } = {}) {
  const list = shuffle ? [...ids].sort((a, b) => chance(a, seed) - chance(b, seed)) : [...ids];
  if (first === undefined || !list.includes(first)) return list;
  return shuffle ? [first, ...list.filter((id) => id !== first)] : list;
}

// The place to play once the track at index ends (or Next is pressed: one then moves on too); -1 for none.
export function after(index, length, repeat = REPEAT.off, { pressed = false } = {}) {
  if (!length) return -1;
  if (repeat === REPEAT.one && !pressed) return index;
  if (index + 1 < length) return index + 1;
  return repeat === REPEAT.off ? -1 : 0;
}

// The place Previous goes to: the one before, the last with repeat on, else the first.
export function before(index, length, repeat = REPEAT.off) {
  if (!length) return -1;
  if (index > 0) return index - 1;
  return repeat === REPEAT.off ? 0 : length - 1;
}
