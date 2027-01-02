// Three audits as groups of one hundred tracts. Red always marks a call the model got wrong.
import { ease, lerp, seg } from './timeline.js';
import { HAND, INK, PAPER, RED, WASH, hatching, rng, text } from './ink.js';

// How many of each hundred to mark, from site/data/summary.json.
export function hundreds(f) {
  const n = (x) => Math.round(x * 100);
  return {
    alarms: [n(f.fpr_q1), n(f.fpr_q4)],
    missed: [n(1 - f.recall_q1_asian), n(1 - f.recall_q4_asian)],
    flips: n(f.counterfactual_flip_rate),
  };
}

export function createMistakes(tracts, fairness) {
  const marks = hundreds(fairness), shapes = tracts.slice(0, 84);
  const cells = Array.from({ length: 200 }, (_, i) => ({ g: i < 100 ? 0 : 1, i: i % 100, t: shapes[(i * 37) % shapes.length] }));
  // A fixed shuffle decides which cells are marked, so the marked ones are scattered.
  const order = [0, 1].map((g) => { const R = rng(51 + g), a = Array.from({ length: 100 }, (_, i) => i); for (let i = 99; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } const rank = []; a.forEach((c, r) => { rank[c] = r; }); return rank; });
  let v, hatch, pair, one, top;

  function layout(view) {
    v = view; hatch = hatching(v); const { R, phone } = v;
    const room = R.h - (phone ? 92 : 168), w = Math.min((R.w - (phone ? 18 : 60)) / 2, room);
    top = R.y + (phone ? 4 : 10) + Math.max(0, room - w) * 0.45; const y = top + (phone ? 56 : 92);
    const gap = phone ? 18 : 60, x0 = R.x + (R.w - 2 * w - gap) / 2;
    pair = [{ x: x0, y, w }, { x: x0 + w + gap, y, w }];
    const big = Math.min(R.w * 0.8, R.h - (phone ? 80 : 120)); one = { x: R.x + (R.w - big) / 2, y: R.y + (phone ? 38 : 60), w: big };
  }

  return {
    layout,
    // s: { alarms, missed, flips } each 0 to 1
    draw(cx, s) {
      const { R, phone } = v, base = cx.globalAlpha, merge = ease(seg(s.flips, 0, 0.35));
      const a = seg(s.alarms, 0, 0.2), swap = seg(s.missed, 0, 0.18), b = seg(s.missed, 0.1, 0.25), c = seg(s.flips, 0.2, 0.4);
      for (const q of cells) {
        const p = pair[q.g], box = { x: lerp(p.x, one.x, merge), y: lerp(p.y, one.y, merge), w: lerp(p.w, one.w, merge) };
        const show = q.g ? 1 - seg(s.flips, 0, 0.2) : 1; if (show <= 0) continue;
        const k = box.w / 10, x = (q.g ? p.x : box.x) + (q.i % 10 + 0.5) * (q.g ? p.w / 10 : k), y = (q.g ? p.y : box.y) + (Math.floor(q.i / 10) + 0.5) * (q.g ? p.w / 10 : k);
        const size = (q.g ? p.w / 10 : k) * 0.84 / Math.max(q.t.b.w, q.t.b.h), rank = order[q.g][q.i];
        const on = (n, t, from, to) => (rank < n ? seg(t, from + rank / n * (to - from) * 0.8, from + rank / n * (to - from) * 0.8 + (to - from) * 0.2) : 0);
        const alarm = on(marks.alarms[q.g], s.alarms, 0.25, 0.75) * (1 - swap), lost = on(marks.missed[q.g], s.missed, 0.35, 0.8) * (1 - c), flip = on(marks.flips, s.flips, 0.5, 0.9);
        // Hatched means the model flags it. In the second audit it catches every real food desert until the misses appear.
        const hatched = Math.max(alarm, b * (1 - lost) * (1 - c), c * (1 - flip)), red = Math.max(alarm, lost), gold = flip;
        cx.save(); cx.translate(x, y); cx.scale(size, size); cx.translate(-q.t.b.cx, -q.t.b.cy);
        const fill = (style, o) => { if (o > 0) { cx.globalAlpha = base * a * show * o; cx.fillStyle = style; cx.fill(q.t.path, 'evenodd'); } };
        fill(PAPER, 1); fill('#fffaf0', 0.55); fill(RED, red * 0.85); fill(WASH.C, gold * 0.95); fill(hatch(size), hatched * 0.9);
        cx.globalAlpha = base * a * show * (red || gold || hatched ? 1 : 0.55); cx.strokeStyle = INK; cx.lineWidth = (phone ? 0.8 : 1.2) / size; cx.stroke(q.t.path);
        cx.restore();
      }
      const say = (o, title, names, count) => {
        if (o <= 0) return; cx.save(); cx.globalAlpha = base * o;
        text(cx, title, R.x + R.w / 2, names ? top : one.y - (phone ? 20 : 34), phone ? 16.5 : 25);
        const places = names ? pair : [one];
        places.forEach((p, g) => {
          if (names) text(cx, names[g], p.x + p.w / 2, p.y - (phone ? 18 : 26), phone ? 14.5 : 21);
          text(cx, count(g), p.x + p.w / 2, p.y + p.w + (phone ? 18 : 32), phone ? 23 : 36, { font: HAND });
        }); cx.restore();
      };
      const so = (n, t) => Math.round(n * t);
      say(a * (1 - swap), 'Out of every 100 tracts that are not food deserts', ['Fewest Black residents', 'Most Black residents'], (g) => `${so(marks.alarms[g], seg(s.alarms, 0.25, 0.75))} wrongly flagged`);
      say(b * (1 - seg(s.flips, 0, 0.15)), 'Out of every 100 real food deserts', ['Fewest Asian residents', 'Most Asian residents'], (g) => `${so(marks.missed[g], seg(s.missed, 0.35, 0.8))} missed`);
      say(c, 'Out of every 100 tracts the model flags', null, () => `${so(marks.flips, seg(s.flips, 0.5, 0.9))} change their answer`);
      cx.globalAlpha = base;
    },
  };
}
