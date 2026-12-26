import assert from "node:assert/strict";
import { test } from "node:test";

import { doneUpTo, readProgress, resumeAt } from "../js/progress.js";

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

test("counts everything before the last tick as done", () => {
  const progress = readProgress({ done: ["b"], at: "c" }, steps);
  assert.deepEqual([...progress.done], ["a", "b"]);
  assert.equal(progress.at, 2);
});

test("ticks steps in order", () => {
  assert.deepEqual([...doneUpTo(steps, 0)], []);
  assert.deepEqual([...doneUpTo(steps, 2)], ["a", "b"]);
});

test("carries on where you were, or at the end when it's finished", () => {
  assert.equal(resumeAt({ steps, done: new Set(), at: 0 }), 0);
  assert.equal(resumeAt({ steps, done: new Set(["a"]), at: 2 }), 2);
  assert.equal(resumeAt({ steps, done: doneUpTo(steps, 3), at: 1 }), 3);
});
