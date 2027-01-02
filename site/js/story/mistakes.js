// Two audits as groups of one hundred tracts. Red always marks a call the model got wrong.
// In the first one the reader guesses the second number before it is drawn.
import { ease, seg } from './timeline.js';
import { HAND, INK, PAPER, RED, WASH, hatching, rng, text } from './ink.js';

const REVEAL_MS = 1700;

// How many of each hundred to mark, from site/data/summary.json.
export function hundreds(f) {
  const n = (x) => Math.round(x * 100);
  return {
    alarms: [n(f.fpr_q1), n(f.fpr_q4)],
    missed: [n(1 - f.recall_q1_asian), n(1 - f.recall_q4_asian)],
  };
}

// guess is null when the reader scrolled on without guessing.
export function verdict(guess, real) {
  if (guess === null) return '';
  const off = guess - real;
  if (off === 0) return `You said ${guess}. That is exactly right.`;
  if (Math.abs(off) <= 3) return `You said ${guess}. That is very close.`;
  return `You said ${guess}. The real number is ${off < 0 ? 'higher' : 'lower'}.`;
}

export function createMistakes(root, tracts, fairness, { wake, since }) {
  const marks = hundreds(fairness), shapes = tracts.slice(0, 84);
  const cells = Array.from({ length: 200 }, (_, i) => ({ g: i < 100 ? 0 : 1, i: i % 100, t: shapes[(i * 37) % shapes.length] }));
  // A fixed shuffle decides which cells are marked, so the marked ones are scattered.
  const order = [0, 1].map((g) => { const R = rng(51 + g), a = Array.from({ length: 100 }, (_, i) => i); for (let i = 99; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } const rank = []; a.forEach((c, r) => { rank[c] = r; }); return rank; });
  let v, hatch, pair, top;

  const $ = (s) => root.querySelector(s), slider = $('#guess-n'), out = $('#guess-out'), controls = $('#guess-controls'), after = $('#guess-after');
  let guess = Number(slider.value), touched = false, shown = null; // shown is when the answer was asked for
  controls.hidden = false; after.hidden = true;
  slider.addEventListener('input', () => { guess = Number(slider.value); touched = true; out.textContent = guess; wake(); });
  function reveal(asked) {
    if (shown !== null) return;
    shown = performance.now(); if (!asked && !touched) guess = null;
    $('#guess-said').textContent = verdict(guess, marks.alarms[1]); slider.disabled = true; $('#guess-show').hidden = true; after.hidden = false; wake();
  }
  $('#guess-show').addEventListener('click', () => { reveal(true); after.focus({ preventScroll: true }); });

  function layout(view) {
    v = view; hatch = hatching(v); const { R, phone } = v;
    const room = R.h - (phone ? 92 : 168), w = Math.min((R.w - (phone ? 18 : 60)) / 2, room);
    top = R.y + (phone ? 4 : 10) + Math.max(0, room - w) * 0.45; const y = top + (phone ? 56 : 92);
    const gap = phone ? 18 : 60, x0 = R.x + (R.w - 2 * w - gap) / 2;
    pair = [{ x: x0, y, w }, { x: x0 + w + gap, y, w }];
  }

  return {
    layout,
    reveal: () => reveal(false),
    busy: () => since(shown, REVEAL_MS) < 1 && shown !== null,
    // s: { alarms, missed } each 0 to 1
    draw(cx, s) {
      const { R, phone } = v, base = cx.globalAlpha, told = shown === null ? 0 : since(shown, REVEAL_MS);
      const a = seg(s.alarms, 0, 0.12), swap = seg(s.missed, 0, 0.18), b = seg(s.missed, 0.1, 0.25);
      const found = [seg(s.alarms, 0.05, 0.3), told];
      for (const q of cells) {
        const p = pair[q.g], k = p.w / 10, x = p.x + (q.i % 10 + 0.5) * k, y = p.y + (Math.floor(q.i / 10) + 0.5) * k;
        const size = k * 0.84 / Math.max(q.t.b.w, q.t.b.h), rank = order[q.g][q.i];
        const on = (n, t) => (rank < n ? seg(t, rank / n * 0.8, rank / n * 0.8 + 0.2) : 0);
        const alarm = on(marks.alarms[q.g], found[q.g]) * (1 - swap), lost = on(marks.missed[q.g], seg(s.missed, 0.35, 0.8));
        const pencil = q.g && guess !== null && rank < guess ? (1 - alarm) * (1 - swap) : 0;
        // Hatched means the model flags it. In the second audit it catches every real food desert until the misses appear.
        const hatched = Math.max(alarm, b * (1 - lost)), red = Math.max(alarm, lost);
        cx.save(); cx.translate(x, y); cx.scale(size, size); cx.translate(-q.t.b.cx, -q.t.b.cy);
        const fill = (style, o) => { if (o > 0) { cx.globalAlpha = base * a * o; cx.fillStyle = style; cx.fill(q.t.path, 'evenodd'); } };
        fill(PAPER, 1); fill('#fffaf0', 0.55); fill(WASH.C, pencil); fill(RED, red * 0.85); fill(hatch(size), hatched * 0.9);
        cx.globalAlpha = base * a * (red || pencil || hatched ? 1 : 0.55); cx.strokeStyle = INK; cx.lineWidth = (phone ? 0.8 : 1.2) / size; cx.stroke(q.t.path);
        cx.restore();
      }
      const say = (o, title, names, count) => {
        if (o <= 0) return; cx.save(); cx.globalAlpha = base * o;
        text(cx, title, R.x + R.w / 2, top, phone ? 16.5 : 25);
        pair.forEach((p, g) => {
          text(cx, names[g], p.x + p.w / 2, p.y - (phone ? 18 : 26), phone ? 14.5 : 21);
          text(cx, count(g), p.x + p.w / 2, p.y + p.w + (phone ? 18 : 32), phone ? 23 : 36, { font: HAND });
        }); cx.restore();
      };
      const so = (n, t) => Math.round(n * t);
      say(a * (1 - swap), 'Out of every 100 tracts that are not food deserts', ['Fewest Black residents', 'Most Black residents'],
        (g) => (g && shown === null ? `your guess is ${guess}` : `${so(marks.alarms[g], ease(found[g]))} wrongly flagged`));
      say(b, 'Out of every 100 real food deserts', ['Fewest Asian residents', 'Most Asian residents'], (g) => `${so(marks.missed[g], seg(s.missed, 0.35, 0.8))} missed`);
      cx.globalAlpha = base;
    },
  };
}
