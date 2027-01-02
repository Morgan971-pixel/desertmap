import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tally } from "../../site/js/story/city.js";
import { clueText, clues } from "../../site/js/story/pair.js";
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

test("the pair is one A tract and one D tract from the Birmingham sheet, and only the left one is a food desert", () => {
  const sheet = json("data/story/birmingham.json").tracts;
  assert.deepEqual(us.pair.map((p) => p.grade), ["D", "A"]);
  for (const p of us.pair) assert.equal(sheet.find((t) => t.id === p.id).f, p.flag);
  assert.deepEqual(us.pair.map((p) => p.actual), [1, 0]);
  assert.deepEqual(us.pair.map((p) => p.flag), [1, 0]);
  assert.match(html, /The one on the left is a food desert\./);
  assert.match(html, /The left one was graded D\. The right one was graded A\./);
});

test("the pair is about 6 miles apart, as the page says", () => {
  const d = json("data/tracts.json"), rad = Math.PI / 180;
  const [a, b] = us.pair.map((p) => { const i = d.id.indexOf(p.id); return [d.lat[i] * rad, d.lon[i] * rad]; });
  const h = Math.sin((b[0] - a[0]) / 2) ** 2 + Math.cos(a[0]) * Math.cos(b[0]) * Math.sin((b[1] - a[1]) / 2) ** 2;
  assert.equal(Math.round(2 * 3959 * Math.asin(Math.sqrt(h))), 6);
  assert.match(html, /They are about 6 miles apart\./);
  assert.ok(a[1] < b[1], "the left one is also on the left of the map");
});

test("the facts about the pair are drawn and in the page", () => {
  assert.deepEqual(clues(us.pair[0]), ["$31,250", "typical family income", "14% of households", "have no car"]);
  for (const t of us.pair) assert.ok(html.includes(clueText(t)), clueText(t));
});

test("income and poverty lead the model, and the page says why that is expected", () => {
  const shap = json("data/summary.json").global_shap;
  const top = [...shap].sort((a, b) => b.total - a.total).slice(0, 2).map((f) => f.feature);
  assert.deepEqual(top, ["MedianFamilyIncome", "PovertyRate"]);
  assert.match(html, /poverty rate matter most\. That is expected because low income is part of the definition\./);
});

test("the audit section gives its findings once", () => {
  const section = html.slice(html.indexOf('id="impact"'), html.indexOf("Methodology"));
  assert.match(section, /<h2[^>]*>What the audit found<\/h2>/);
  assert.equal(section.match(/<ul/g).length, 1);
  assert.equal(section.match(/fairness\.fpr_disparity_q4_q1"/g).length, 1);
  assert.doesNotMatch(section, /With(out)? auditing/);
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
