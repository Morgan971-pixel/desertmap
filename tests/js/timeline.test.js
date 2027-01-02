import { test } from "node:test";
import assert from "node:assert/strict";
import { clock, position, seg, settled } from "../../site/js/story/timeline.js";

// Three captions 1000px apart, a 800px screen, captions start at 640px.
const at = (scrolled) => position([300 - scrolled, 1300 - scrolled, 2300 - scrolled], 640, 2600 - scrolled, 800, scrolled);

test("the top of the page is always the very start", () => assert.equal(at(0), 0));
test("a step starts exactly when its caption reaches the line", () => {
  assert.equal(at(660), 1);
  assert.equal(at(1660), 2);
});
test("progress is even inside a step", () => assert.equal(at(1160), 1.5));
test("the last step finishes when the stage unpins", () => assert.equal(at(1800), 3));
test("position never runs backwards", () => {
  let last = -1;
  for (let s = 0; s <= 1800; s += 7) { const p = at(s); assert.ok(p >= last, `went back at ${s}`); last = p; }
});
test("seg clamps on both sides", () => assert.deepEqual([seg(0, 1, 2), seg(1.5, 1, 2), seg(9, 1, 2)], [0, 0.5, 1]));
test("clock measures inside a named step and rejects unknown names", () => {
  const t = clock(["a", "b"])(1.5);
  assert.equal(t("a"), 1); assert.equal(t("b"), 0.5); assert.equal(t("b", 0.5, 1), 0);
  assert.throws(() => t("c"), /unknown story step/);
});
test("reduced motion holds the finished picture of the current step", () => {
  assert.equal(settled(2.1, 5), 2.999); assert.equal(settled(5, 5), 4.999);
});
