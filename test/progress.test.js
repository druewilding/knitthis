import assert from "node:assert/strict";
import { test } from "node:test";

import { readProgress } from "../js/progress.js";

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
