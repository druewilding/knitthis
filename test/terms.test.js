import assert from "node:assert/strict";
import { test } from "node:test";

import { convertTerms } from "../js/terms.js";

const toUk = (text) => convertTerms(text, "us", "uk");
const toUs = (text) => convertTerms(text, "uk", "us");

test("converts each stitch once, without chaining into the next", () => {
  assert.equal(toUk("2 sc, 3 dc, 1 tr, 1 hdc"), "2 dc, 3 tr, 1 dtr, 1 htr");
});

test("converts decreases, whole words, plurals and capitals", () => {
  assert.equal(toUk("sc2tog 8 times"), "dc2tog 8 times");
  assert.equal(toUk("dc2tog"), "tr2tog");
  assert.equal(toUk("Single crochet, half double crochet"), "Double crochet, half treble crochet");
  assert.equal(toUk("Double crochets"), "Treble crochets");
});

test("converts stitches written straight after a number", () => {
  assert.equal(toUk("3dc in corner, dc in next st, 2sc2tog"), "3tr in corner, tr in next st, 2dc2tog");
});

test("leaves shared terms and other words alone", () => {
  const text = "ch 4, sl st in the 2nd ch, sts, scissors, stretch";
  assert.equal(toUk(text), text);
});

test("goes back to where it started", () => {
  const text = "sc, hdc, dc, tr, dtr, sc2tog, half double crochet, single crochet, double treble crochet";
  assert.equal(toUs(toUk(text)), text);
  assert.equal(convertTerms(text, "us", "us"), text);
});
