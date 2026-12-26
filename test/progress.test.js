import assert from "node:assert/strict";
import { test } from "node:test";

import { placeAfterTicks, readProgress, resumeAt } from "../js/progress.js";

const steps = [{ id: "a" }, { id: "b" }, { id: "c" }];

test("reads progress saved by version 1.1.0", () => {
  const progress = readProgress({ completedSteps: [0, 1], stepIndex: 2 }, steps);
  assert.deepEqual([...progress.done], ["a", "b"]);
  assert.equal(progress.at, 2);
});

test("drops ticks for steps that are gone, and finds the next step", () => {
  const progress = readProgress({ done: ["a", "gone"], at: "gone" }, steps);
  assert.deepEqual([...progress.done], ["a"]);
  assert.equal(progress.at, 1);
});

test("has nothing for a pattern that isn't started", () => {
  assert.equal(readProgress(null, steps), null);
});

const ten = Array.from({ length: 10 }, (_, i) => ({ id: `step${i}` }));
const ticked = (...indexes) => new Set(indexes.map((i) => ten[i].id));

test("carries on where you were, or from a step you skipped", () => {
  assert.equal(resumeAt({ steps: ten, done: ticked(), at: 0 }), 0);
  assert.equal(resumeAt({ steps: ten, done: ticked(), at: 6 }), 6);
  assert.equal(resumeAt({ steps: ten, done: ticked(0, 1, 3, 4, 5, 6, 7, 8, 9), at: 10 }), 2);
  assert.equal(resumeAt({ steps: ten, done: new Set(ten.map((step) => step.id)), at: 4 }), 10);
});

test("ticking a step in the list keeps your place", () => {
  // Step 3 was skipped, and the one you're on is ticked
  assert.equal(placeAfterTicks({ steps: ten, done: ticked(0, 1, 3, 4), at: 4 }, [4], true), 5);
  // Filling in the skipped step
  assert.equal(placeAfterTicks({ steps: ten, done: ticked(0, 1, 2, 3), at: 4 }, [2], true), 4);
  // Ticking the last step goes back for the skipped one
  assert.equal(placeAfterTicks({ steps: ten, done: ticked(0, 1, 3, 4, 5, 6, 7, 8, 9), at: 9 }, [9], true), 2);
});

test("unticking a step goes back to it", () => {
  assert.equal(placeAfterTicks({ steps: ten, done: ticked(0, 1), at: 4 }, [2, 3], false), 2);
  assert.equal(placeAfterTicks({ steps: ten, done: ticked(0, 1), at: 2 }, [8], false), 2);
});
