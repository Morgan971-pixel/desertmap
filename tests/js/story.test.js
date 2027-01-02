import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tally } from "../../site/js/story/city.js";
import { answerText, clueText, clues } from "../../site/js/story/guess.js";
import { hundreds } from "../../site/js/story/mistakes.js";

const read = (f) => readFileSync(new URL(`../../site/${f}`, import.meta.url));
const json = (f) => JSON.parse(read(f));
const us = json("data/story/us.json");
const html = read("index.html").toString();

test("dots.bin holds one record per mapped tract, with the same flags as tracts.json", () => {
  const b = read("data/story/dots.bin"), raw = new Uint16Array(b.buffer, b.byteOffset, b.length / 2), tracts = json("data/tracts.json");
  assert.equal(raw.length / 3, tracts.n);
  let flagged = 0, actual = 0;
  for (let i = 0; i < tracts.n; i++) {
    assert.equal(raw[3 * i + 2], tracts.pred[i] + 2 * tracts.actual[i]);
    assert.ok(raw[3 * i] <= us.w && raw[3 * i + 1] <= us.h);
    flagged += tracts.pred[i]; actual += tracts.actual[i];
  }
  assert.deepEqual([us.n, us.flagged, us.actual], [tracts.n, flagged, actual]);
});

test("city counts shown in the story", () => {
  const counts = (slug) => { const t = json(`data/story/${slug}.json`).tracts; return [tally(t, "CD", true), tally(t, "CD"), tally(t, "AB", true), tally(t, "AB")]; };
  assert.deepEqual(counts("birmingham"), [47, 69, 1, 15]);
  assert.deepEqual(counts("louisville"), [37, 60, 1, 22]);
  assert.deepEqual(counts("nashville"), [26, 49, 1, 21]);
  assert.deepEqual(counts("baltimore"), [11, 155, 13, 120]);
});

test("the guess uses one A tract and one D tract from the Birmingham sheet", () => {
  const sheet = json("data/story/birmingham.json").tracts;
  assert.deepEqual(us.pair.map((p) => p.grade), ["A", "D"]);
  for (const p of us.pair) assert.equal(sheet.find((t) => t.id === p.id).f, p.flag);
  assert.deepEqual(us.pair.map((p) => p.flag), us.pair.map((p) => p.actual), "the text says the USDA agrees");
});

test("the guess answers a right and a wrong pick", () => {
  assert.equal(answerText(us.pair, 1)[0], "Yes, the right one.");
  assert.equal(answerText(us.pair, 0)[0], "It’s the right one.");
});

test("the clues come before the guess, drawn and in the page", () => {
  assert.deepEqual(clues(us.pair[1]), ["$31,250", "typical family income", "14% of households", "have no car"]);
  for (const t of us.pair) assert.ok(html.toString().includes(clueText(t)), clueText(t));
});

test("income is the model's strongest clue, as the answer says", () => {
  const shap = json("data/summary.json").global_shap;
  assert.equal([...shap].sort((a, b) => b.total - a.total)[0].feature, "MedianFamilyIncome");
});

test("groups of one hundred come from the audit summary", () => {
  assert.deepEqual(hundreds(json("data/summary.json").fairness), { alarms: [7, 23], missed: [29, 65], flips: 21 });
});

test("every step the drawings ask for exists once in the page", () => {
  const steps = [...html.matchAll(/data-step="(\w+)"/g)].map((m) => m[1]);
  assert.equal(new Set(steps).size, steps.length);
  const used = new Set([...read("js/story/story.js").toString().matchAll(/\bt\('(\w+)'/g)].map((m) => m[1]));
  for (const name of used) assert.ok(steps.includes(name), `missing step: ${name}`);
});

test("every bound number exists in the summary", () => {
  const summary = json("data/summary.json");
  for (const [, key] of html.matchAll(/data-bind="([\w.]+)"/g)) {
    const value = key.split(".").reduce((o, k) => o?.[k], summary);
    assert.ok(Number.isFinite(value), `no number for ${key}`);
  }
});
