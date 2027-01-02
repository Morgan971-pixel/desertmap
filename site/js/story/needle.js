// The model as a dial. The reader resets one tract's race numbers and watches the answer move.
import { ease, lerp, seg } from './timeline.js';
import { HAND, INK, PAPER, SHEET, WASH, hatching, text } from './ink.js';

const SHARES = [['White', 'pct_white10'], ['Black', 'pct_black10'], ['Asian', 'pct_asian10'], ['Other races', 'pct_other10'], ['Hispanic', 'pct_hisp10']];
const SWING_MS = 1500, PAUSE_MS = 900, RUN_MS = 6000;
// A needle on a spring: it overshoots, then rests.
const spring = (t) => (t >= 1 ? 1 : 1 - Math.exp(-5.5 * t) * Math.cos(t * 11) * (1 - t));

export const result = (changed) => (changed ? 'The model changed its answer. It no longer calls this a food desert.' : 'The model kept its answer. It still calls this a food desert.');
export const tested = (all) => `The model changed its answer for ${all.filter(Boolean).length} of these ${all.length}.`;

export function createNeedle(root, city, flips, { wake, since, calm }) {
  const tracts = flips.rows.map((r) => Object.fromEntries(flips.fields.map((f, i) => [f, r[i]])));
  const lead = tracts[0], shape = city.data.tracts.find((t) => t.id === lead.id);
  if (!shape) throw new Error(`lead tract ${lead.id} is not in ${city.data.city}`);
  const $ = (s) => root.querySelector(s), act = $('#flip-go'), many = $('#flip-many'), say = $('#flip-say'), who = $('#flip-who');
  let v, hatch, n = 0, turned = null, running = null, tried = []; // turned and running are start times
  $('#flip-controls').hidden = false;
  const wait = (ms) => new Promise((r) => { setTimeout(r, calm.matches ? 0 : ms); });

  async function turn() {
    act.disabled = many.disabled = true;
    if (turned !== null) { // the next tract arrives with its own numbers first
      if (tried.length >= 100) tried = [];
      n = n % (tracts.length - 1) + 1; turned = null; say.textContent = '';
      who.textContent = `This real neighborhood is in ${tracts[n].place}. The model calls it a food desert.`; wake(); await wait(PAUSE_MS);
    }
    turned = performance.now(); wake(); await wait(SWING_MS * 0.75);
    tried.push(tracts[n].changed); say.textContent = result(tracts[n].changed);
    act.textContent = 'Try another neighborhood'; act.disabled = many.disabled = false; many.hidden = false; wake();
  }
  function run() {
    act.disabled = many.disabled = true; tried = []; running = performance.now(); say.textContent = '';
    who.textContent = 'These are 100 real neighborhoods picked at random. The model calls all of them food deserts.';
    const step = () => {
      const want = Math.min(100, Math.floor(ease(since(running, RUN_MS)) * 100) + 1);
      while (tried.length < want) { n = tried.length + 1; tried.push(tracts[n].changed); } // tract 0 was hand-picked, so it sits out
      wake(); if (tried.length < 100) { requestAnimationFrame(step); return; }
      running = null; turned = -Infinity; act.disabled = many.disabled = false; many.hidden = true; say.textContent = tested(tried); act.focus({ preventScroll: true });
    };
    step();
  }
  act.addEventListener('click', turn); many.addEventListener('click', run);

  return {
    layout(view) { v = view; hatch = hatching(v); },
    busy: () => running !== null || (turned !== null && since(turned, SWING_MS) < 1),
    draw(cx) {
      const { R, phone } = v, a = cx.globalAlpha, mid = R.x + R.w / 2, r = tracts[n];
      const k = running !== null ? 1 : turned === null ? 0 : since(turned, SWING_MS), slide = ease(seg(k, 0, 0.45)), swing = spring(k), yes = !(r.changed && k > 0.3);
      const rad = phone ? R.h * 0.37 : Math.min(R.h * 0.36, R.w * 0.34), cy = R.y + rad + (phone ? 2 : 24), inner = rad * 0.66, at = (p) => Math.PI * (1 + p);
      const band = (p0, p1) => { cx.beginPath(); cx.arc(mid, cy, rad, at(p0), at(p1)); cx.arc(mid, cy, inner, at(p1), at(p0), true); cx.closePath(); };
      cx.save(); cx.lineCap = 'round';
      // The hatched half of the dial is the food desert half.
      for (const [p0, p1, style, o] of [[0, 0.5, SHEET, 1], [0.5, 1, WASH.D, 0.85], [0.5, 1, hatch(), 0.8]]) { cx.globalAlpha = a * o; cx.fillStyle = style; band(p0, p1); cx.fill(); }
      cx.globalAlpha = a; cx.strokeStyle = INK; cx.lineWidth = phone ? 1.8 : 2.6; band(0, 1); cx.stroke(); cx.lineWidth = 1.4;
      for (let i = 1; i < 20; i++) { const q = at(i / 20), e = i % 5 ? 0.94 : 0.89; cx.beginPath(); cx.moveTo(mid + Math.cos(q) * rad, cy + Math.sin(q) * rad); cx.lineTo(mid + Math.cos(q) * rad * e, cy + Math.sin(q) * rad * e); cx.stroke(); }
      if (n === 0) { // only the first tract has an outline on the page
        const s = Math.min(rad * 0.5 / shape.b.w, rad * 0.36 / shape.b.h); cx.save(); cx.translate(mid - rad * 0.3, cy - rad * 0.25); cx.scale(s, s); cx.translate(-shape.b.cx, -shape.b.cy);
        cx.fillStyle = SHEET; cx.fill(shape.path, 'evenodd'); if (yes) { cx.fillStyle = WASH.D; cx.fill(shape.path, 'evenodd'); cx.fillStyle = hatch(s); cx.fill(shape.path, 'evenodd'); }
        cx.strokeStyle = INK; cx.lineWidth = 1.8 / s; cx.stroke(shape.path); cx.restore();
      }
      const q = at(Math.max(0.01, Math.min(0.99, lerp(r.before, r.after, swing)))), side = q + Math.PI / 2, b = phone ? 4 : 7;
      cx.fillStyle = INK; cx.beginPath(); cx.moveTo(mid + Math.cos(q) * rad * 0.97, cy + Math.sin(q) * rad * 0.97); cx.lineTo(mid + Math.cos(side) * b, cy + Math.sin(side) * b); cx.lineTo(mid - Math.cos(side) * b, cy - Math.sin(side) * b); cx.fill();
      cx.beginPath(); cx.arc(mid, cy, b * 1.5, 0, 7); cx.fill();
      let y = cy + (phone ? 22 : 44);
      text(cx, yes ? 'food desert' : 'not a food desert', mid, y, phone ? 27 : 48, { font: HAND, fill: yes ? '#a53a2c' : INK });
      y += phone ? 20 : 38; text(cx, r.place, mid, y, phone ? 14 : 21);
      // The five numbers the reader resets.
      const bw = Math.min(R.w * 0.46, 330), bx = mid - bw / 2 + (phone ? 18 : 30), rh = phone ? 14.5 : 25, th = rh * 0.64, size = phone ? 12.5 : 18; y += phone ? 18 : 36;
      SHARES.forEach(([name, key], i) => {
        const val = lerp(r[key], flips.median[key], slide), yy = y + i * rh;
        text(cx, name, bx - 9, yy, size, { align: 'right' }); text(cx, `${Math.round(val)}%`, bx + bw + 8, yy, size, { align: 'left' });
        cx.fillStyle = SHEET; cx.fillRect(bx, yy - th / 2, bw, th); cx.fillStyle = WASH.B; cx.fillRect(bx, yy - th / 2, bw * val / 100, th); cx.strokeStyle = INK; cx.lineWidth = 1; cx.strokeRect(bx, yy - th / 2, bw, th);
      });
      // One square for every tract tried. Yellow means the answer changed.
      y += 5 * rh + (phone ? 2 : 14); const per = phone ? 34 : 25, g = Math.min(R.w * 0.9 / per, phone ? 10 : 21), x0 = mid - per * g / 2;
      tried.forEach((c, i) => { const x = x0 + (i % per) * g + 1, yy = y + Math.floor(i / per) * g + 1; cx.fillStyle = c ? WASH.C : PAPER; cx.fillRect(x, yy, g - 3, g - 3); cx.lineWidth = c ? 1.5 : 0.7; cx.strokeRect(x, yy, g - 3, g - 3); });
      cx.restore();
    },
  };
}
