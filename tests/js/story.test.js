import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tally } from "../../site/js/story/city.js";
import { clueText, clues } from "../../site/js/story/pair.js";
import { hundreds, verdict } from "../../site/js/story/mistakes.js";
import { odometer, walked } from "../../site/js/story/road.js";
import { result, tested } from "../../site/js/story/needle.js";
import { countyLine, findCounty, listCounties, tallyDots } from "../../site/js/story/county.js";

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
  assert.deepEqual(hundreds(json("data/summary.json").fairness), { alarms: [7, 23], missed: [29, 65] });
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

test("the walk spends most of its scroll on the first mile and ends at ten", () => {
  assert.deepEqual([walked(0), walked(0.3), walked(0.6), walked(1)], [0, 0.5, 1, 10]);
});

test("the counter takes twenty minutes a mile", () => {
  assert.deepEqual(odometer(0.5), ["0.50 miles", "10 minutes on foot, one way"]);
  assert.deepEqual(odometer(0.05), ["0.05 miles", "1 minute on foot, one way"]);
  assert.deepEqual(odometer(3), ["3.0 miles", "1 hour on foot, one way"]);
  assert.deepEqual(odometer(10), ["10.0 miles", "3 hours 20 minutes on foot, one way"]);
});

test("the guess gets an answer that fits it", () => {
  assert.equal(verdict(23, 23), "You said 23. That is exactly right.");
  assert.equal(verdict(21, 23), "You said 21. That is very close.");
  assert.equal(verdict(7, 23), "You said 7. The real number is higher.");
  assert.equal(verdict(60, 23), "You said 60. The real number is lower.");
  assert.equal(verdict(null, 23), "");
});

test("the page states the same mistakes as the audit", () => {
  const [few, most] = hundreds(json("data/summary.json").fairness).alarms;
  assert.ok(html.includes(`the model wrongly flags ${few} of them`));
  assert.ok(html.includes(`The answer is ${most}.`));
});

test("the needle says whether the answer changed, and counts a hundred random tracts", () => {
  const { rows, fields, total } = json("data/story/flips.json"), changed = fields.indexOf("changed");
  assert.match(result(rows[0][changed]), /changed its answer/);
  assert.match(result(0), /kept its answer/);
  assert.equal(tested(rows.slice(1, 101).map((r) => r[changed])), "The model changed its answer for 23 of these 100.");
  assert.ok(html.includes(`all ${total.toLocaleString("en-US")} neighborhoods`));
});

test("a county is found by its full name or by an unmistakable start", () => {
  const list = listCounties(json("data/story/counties.json")), name = (q) => findCounty(list, q)?.name;
  assert.equal(list.length, 3140);
  assert.equal(name("Cook County, Illinois"), "Cook County, Illinois");
  assert.equal(name("  cook county, ILLINOIS "), "Cook County, Illinois");
  assert.equal(name("Baltimore city"), "Baltimore city, Maryland");
  assert.equal(name("Dona Ana"), name("Doña Ana"));
  assert.equal(name("Washington County"), undefined, "many states have one");
  assert.equal(name(""), undefined);
});

test("county counts add up to the national counts", () => {
  const b = read("data/story/dots.bin"), raw = new Uint16Array(b.buffer, b.byteOffset, b.length / 2);
  const sum = { n: 0, flagged: 0, actual: 0, both: 0 };
  for (const c of listCounties(json("data/story/counties.json"))) { const t = tallyDots(raw, c); for (const k in sum) sum[k] += t[k]; }
  assert.deepEqual([sum.n, sum.flagged, sum.actual], [us.n, us.flagged, us.actual]);
});

test("the county sentence reads well for any count", () => {
  assert.equal(countyLine("Cook County, Illinois", { n: 1314, flagged: 120, actual: 90, both: 70 }),
    "In Cook County, Illinois, the model calls 120 of 1,314 neighborhoods food deserts. The USDA counts 90. They agree on 70.");
  assert.equal(countyLine("A", { n: 5, flagged: 1, actual: 1, both: 0 }), "In A, the model calls 1 of 5 neighborhoods a food desert. The USDA counts 1. They agree on none.");
  assert.equal(countyLine("A", { n: 5, flagged: 0, actual: 0, both: 0 }), "In A, neither the model nor the USDA finds a food desert among its 5 neighborhoods.");
  assert.equal(countyLine("A", { n: 1, flagged: 1, actual: 0, both: 0 }), "A is a single neighborhood in this data. The model calls it a food desert. The USDA does not.");
  assert.equal(countyLine("A", { n: 1, flagged: 0, actual: 0, both: 0 }), "A is a single neighborhood in this data. The model and the USDA both say it is not a food desert.");
  assert.equal(countyLine("A", { n: 9, flagged: 2, actual: 0, both: 0 }), "In A, the model calls 2 of 9 neighborhoods food deserts. The USDA counts none.");
});

test("small steps are joined, and every sentence in them is kept", () => {
  const step = (name) => html.split(`data-step="${name}"`)[1]?.split('data-step="')[0] ?? "";
  assert.match(step("holc"), /Between 1935 and 1940[\s\S]*Now we zoom in on Birmingham, Alabama\./);
  assert.match(step("grades"), /Grade A[\s\S]*mostly white, affluent areas\.[\s\S]*Grade B[\s\S]*Grade C[\s\S]*“Declining\.”/);
  assert.match(step("overlay"), /never saw a single HOLC grade\.[\s\S]*Then we laid its predictions over the 1930s maps\./);
  assert.equal(html.match(/data-step="/g).length, 19);
});

test("the opening offers a way past the story", () => {
  const opening = html.slice(html.indexOf('data-step="hero"'), html.indexOf('data-step="road"'));
  assert.match(opening, /<a href="#explore">Skip the story and explore the map<\/a>/);
  assert.equal(html.match(/Skip the story/g).length, 1);
});

test("how the needle's neighborhoods were chosen is stated once, in the methodology", () => {
  const note = "We chose the Birmingham one because its answer changes. The others are random.";
  assert.equal(html.split(note).length, 2);
  assert.ok(html.indexOf(note) > html.indexOf("<summary>Methodology"));
});
