// node src/utils/musicQueue.test.js
import assert from "node:assert/strict";
import { REPEAT, nextRepeat, playOrder, after, before } from "./musicQueue.js";
const { off, all, one } = REPEAT;

const ids = ["a", "b", "c", "d", "e", "f"];

assert.deepEqual(REPEAT, { off: 0, all: 1, one: 2 });
assert.deepEqual([off, all, one].map(nextRepeat), [all, one, off]);
assert.equal(nextRepeat(undefined), all);

// in order: as listed; the first asked for keeps its place
assert.deepEqual(playOrder(ids), ids);
assert.deepEqual(playOrder(ids, { first: "c" }), ids);
// shuffled: every track once, the same order for the same seed, another for another seed
const mixed = playOrder(ids, { shuffle: true, seed: 7 });
assert.deepEqual([...mixed].sort(), ids);
assert.deepEqual(playOrder(ids, { shuffle: true, seed: 7 }), mixed);
assert.notDeepEqual(playOrder(ids, { shuffle: true, seed: 8 }), mixed);
// shuffled with a track asked for: that one first, the rest shuffled
const first = playOrder(ids, { shuffle: true, seed: 7, first: "d" });
assert.equal(first[0], "d");
assert.deepEqual([...first].sort(), ids);
// an id that isn't there is ignored
assert.deepEqual(playOrder(ids, { first: "z" }), ids);
assert.deepEqual(playOrder([], { shuffle: true }), []);

// what plays when a track ends
assert.equal(after(0, 3), 1);
assert.equal(after(2, 3), -1);
assert.equal(after(2, 3, all), 0);
assert.equal(after(1, 3, one), 1);
// Next pressed with repeat one moves on, and wraps around
assert.equal(after(1, 3, one, { pressed: true }), 2);
assert.equal(after(2, 3, one, { pressed: true }), 0);
assert.equal(after(0, 0), -1);
// Previous
assert.equal(before(2, 3), 1);
assert.equal(before(0, 3), 0);
assert.equal(before(0, 3, all), 2);
assert.equal(before(0, 0), -1);

console.log("music queue ok");
