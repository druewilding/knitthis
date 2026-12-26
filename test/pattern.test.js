import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildSteps,
  formatHours,
  formatTimeLeft,
  parseInstruction,
  substituteVariables,
  timeSpan,
} from "../js/pattern.js";

test("substitutes variables and maths", () => {
  assert.equal(substituteVariables("{sts} and {sts / 4}", { sts: 10 }), "10 and 2.5");
});

test("pulls an instruction apart", () => {
  assert.deepEqual(parseInstruction("**Rnd 1**|Make a magic ring|8 sc into the ring **[8 sts]** -- *Tip: go slowly*"), {
    name: "Rnd 1",
    lines: ["Make a magic ring", "8 sc into the ring"],
    count: "8 sts",
    tip: "Tip: go slowly",
  });
  assert.equal(parseInstruction("Row 1 (RS): Knit all stitches").name, "Row 1 (RS)");
});

test("only treats a wholly italic ending as a tip", () => {
  const step = parseInstruction("**LEFT FOOT:** K2 -- **RIGHT FOOT:** K3");
  assert.deepEqual(step.lines, ["**LEFT FOOT:** K2", "**RIGHT FOOT:** K3"]);
  assert.equal(step.tip, "");
  assert.equal(step.name, "");
});

test("writes out repeats, and groups them for the list", () => {
  const { steps, sections } = buildSteps(
    { sections: [{ name: "Body", instructions: ["Start", { repeat: "{n}", steps: ["Knit", "Purl"] }, "End"] }] },
    { n: 3 }
  );
  assert.equal(steps.length, 8);
  assert.deepEqual(sections[0].items[1].rounds, [
    [1, 2],
    [3, 4],
    [5, 6],
  ]);
  assert.deepEqual(steps[3].repeat, { name: "Repeat", current: 2, total: 3 });
  assert.equal(new Set(steps.map((step) => step.id)).size, 8);
});

test("keeps a step's id when another is added before it", () => {
  const before = buildSteps({ instructions: ["Cast on", "Knit"] }).steps;
  const after = buildSteps({ instructions: ["Cast on", "Purl", "Knit"] }).steps;
  assert.equal(before[1].id, after[2].id);
});

test("takes photos from an instruction", () => {
  const { steps } = buildSteps({ instructions: [{ text: "Knit", photos: [{ file: "a.jpg", alt: "A" }] }] });
  assert.equal(steps[0].photos[0].file, "a.jpg");
  assert.deepEqual(steps[0].lines, ["Knit"]);
});

test("describes times", () => {
  assert.equal(formatHours(0.5), "About 30 minutes");
  assert.equal(formatHours(1), "About 1 hour");
  assert.equal(formatHours("2-3"), "About 2–3 hours");
  assert.equal(formatHours(undefined), "");
  assert.equal(formatTimeLeft("2-3", 7, 30), "About 2 hours left");
  assert.equal(formatTimeLeft("2-3", 12, 30), "About 1½ hours left");
  assert.equal(formatTimeLeft("2-3", 30, 30), "All done");
  assert.equal(timeSpan("2-3"), "evening");
  assert.equal(timeSpan("10-14"), "weekend");
  assert.equal(timeSpan("25-35"), "weeks");
});

test("reads an instruction whose colon wasn't quoted", () => {
  const { steps } = buildSteps({ instructions: [{ Note: "keep the yarn loose" }] });
  assert.deepEqual(steps[0].lines, ["Note: keep the yarn loose"]);
});

test("leaves out blanks and what it can't read", (t) => {
  t.mock.method(console, "warn", () => {});
  const { steps, sections } = buildSteps({
    sections: [
      { name: "Empty", instructions: null },
      { name: "Body", instructions: [null, "", { a: 1, b: 2 }, { repeat: 2, steps: null }, "Knit"] },
    ],
  });
  assert.deepEqual(
    steps.map((step) => step.lines[0]),
    ["Knit"]
  );
  assert.deepEqual(sections[0].items, []);
});
