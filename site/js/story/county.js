// The reader's own county: find it by name, fall into it, and count what the model and the USDA say there.
import { ease, lerp, seg } from './timeline.js';
import { HAND, INK, RED, SHEET, border, text } from './ink.js';

const ZOOM_MS = 1900;
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// counties.json lists counties in the order of the dots, so each one is a run of neighboring dots.
export function listCounties(byState) {
  const list = []; let from = 0;
  for (const [state, rows] of Object.entries(byState)) for (const [county, n] of rows) { const name = `${county}, ${state}`; list.push({ name, key: plain(name), from, n }); from += n; }
  return list;
}
export function findCounty(list, typed) {
  const q = plain(typed); if (!q) return undefined;
  const hits = list.filter((c) => c.key.startsWith(q));
  return hits.find((c) => c.key === q) ?? (hits.length === 1 ? hits[0] : undefined);
}
// Each dot is x, y and a flag: 1 when the model calls it a food desert, plus 2 when the USDA does.
export function tallyDots(raw, { from, n }) {
  const t = { n, flagged: 0, actual: 0, both: 0 };
  for (let i = from; i < from + n; i++) { const f = raw[3 * i + 2]; t.flagged += f & 1; t.actual += f >> 1; t.both += f === 3; }
  return t;
}
export function countyLine(name, { n, flagged, actual, both }) {
  const num = (x) => x.toLocaleString('en-US');
  if (n === 1) {
    const intro = `${name} is a single neighborhood in this data.`;
    if (both) return `${intro} The model and the USDA both call it a food desert.`;
    if (!flagged && !actual) return `${intro} The model and the USDA both say it is not a food desert.`;
    return flagged ? `${intro} The model calls it a food desert. The USDA does not.` : `${intro} The USDA calls it a food desert. The model does not.`;
  }
  if (!flagged && !actual) return `In ${name}, neither the model nor the USDA finds a food desert among its ${num(n)} neighborhoods.`;
  const first = `In ${name}, the model calls ${flagged ? num(flagged) : 'none'} of ${flagged ? '' : 'its '}${num(n)} neighborhoods ${flagged === 1 ? 'a food desert' : 'food deserts'}. The USDA counts ${actual ? num(actual) : 'none'}.`;
  return flagged && actual ? `${first} They agree on ${both ? num(both) : 'none'}.` : first;
}

export function createCounty(root, country, raw, byState, { wake, since }) {
  const list = listCounties(byState), $ = (s) => root.querySelector(s), form = $('#county-form'), input = $('#county-name'), line = $('#county-line');
  let v, here = null, began = null;
  $('#county-names').append(...list.map((c) => Object.assign(document.createElement('option'), { value: c.name })));
  form.hidden = false;
  function visit(c) {
    const xs = [], ys = []; for (let i = c.from; i < c.from + c.n; i++) { xs.push(raw[3 * i]); ys.push(raw[3 * i + 1]); }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    here = { ...c, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: Math.max(260, x1 - x0), h: Math.max(260, y1 - y0) };
    input.value = c.name; line.textContent = countyLine(c.name, tallyDots(raw, c)); began = performance.now(); wake();
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault(); const c = findCounty(list, input.value);
    if (c) { input.blur(); visit(c); } else line.textContent = input.value.trim() ? 'We could not find one county with that name. Please add the state, as in Cook County, Illinois.' : 'Please type the name of a county first.';
  });
  input.addEventListener('input', () => { const c = list.find((x) => x.name === input.value); if (c) visit(c); }); // picked from the suggestions
  $('#county-any').addEventListener('click', () => visit(list[Math.floor(Math.random() * list.length)]));

  return {
    layout(view) { v = view; },
    busy: () => began !== null && since(began, ZOOM_MS) < 1,
    draw(cx, arrive) {
      const a = cx.globalAlpha;
      if (!here) { country.draw(cx, { open: 1, dots: 1, only: arrive }); cx.globalAlpha = a; return; }
      const { phone, W, H } = v, { x, y, w, h, OX, OY, S, states } = country.sheet(), t = since(began, ZOOM_MS), f = ease(t);
      const end = Math.min(w * 0.76 / here.w, h * 0.7 / here.h), K = end / S, k = K ** f, q = K === 1 ? f : (k - 1) / (K - 1), scale = S * k;
      const dx = lerp(OX + here.cx * S, x + w / 2, q) - here.cx * scale, dy = lerp(OY + here.cy * S, y + h * 0.47, q) - here.cy * scale;
      cx.save(); cx.beginPath(); cx.rect(x, y, w, h); cx.clip(); cx.fillStyle = 'rgba(255,250,236,.5)'; cx.fillRect(x, y, w, h);
      cx.save(); cx.translate(dx, dy); cx.scale(scale, scale); cx.globalAlpha = a * 0.5; cx.strokeStyle = INK; cx.lineWidth = 1 / scale; cx.stroke(states); cx.restore();
      // Every other tract nearby, as faint dots.
      const dot = (phone ? 1 : 1.5) * (1 + 1.6 * f); cx.fillStyle = INK; cx.globalAlpha = a * 0.28;
      for (let i = 0; i < raw.length / 3; i++) {
        if (i === here.from) { i += here.n - 1; continue; }
        const X = dx + raw[3 * i] * scale, Y = dy + raw[3 * i + 1] * scale;
        if (X > x && X < x + w && Y > y && Y < y + h) cx.fillRect(X - dot / 2, Y - dot / 2, dot, dot);
      }
      const r = lerp(1, Math.max(phone ? 1.7 : 2.4, Math.min(phone ? 9 : 15, 0.19 * Math.sqrt(w * h / here.n))), f);
      const mark = (X, Y, flag, size) => {
        cx.beginPath(); cx.arc(X, Y, size, 0, 7); cx.fillStyle = flag & 1 ? RED : SHEET; cx.globalAlpha = a; cx.fill();
        cx.strokeStyle = INK; cx.lineWidth = flag & 2 ? Math.max(1.5, size * 0.42) : Math.max(0.6, size * 0.1); if (!flag) cx.globalAlpha = a * 0.45; cx.stroke();
      };
      for (const want of [0, 1, 2, 3]) for (let i = here.from; i < here.from + here.n; i++) if (raw[3 * i + 2] === want) mark(dx + raw[3 * i] * scale, dy + raw[3 * i + 1] * scale, want, r);
      cx.restore(); cx.globalAlpha = a; border(cx, x, y, w, h);
      cx.globalAlpha = a * seg(t, 0.6, 1); const size = phone ? 13 : 19, ky = y + h + (phone ? 15 : 30), kr = phone ? 5 : 8;
      text(cx, here.name, x + w / 2, y - (phone ? 15 : 30), phone ? 22 : 40, { font: HAND });
      const keys = [[1, 'The model flags it'], [2, 'The USDA counts it'], [3, 'Both agree']]; cx.font = `${size}px 'Goudy Bookletter 1911'`;
      const gap = phone ? 14 : 30, wide = keys.map(([, s]) => kr * 2 + 7 + cx.measureText(s).width), sum = wide.reduce((m, n2) => m + n2, gap * 2); let kx = Math.min(x + w / 2 - sum / 2, W - sum - 4); const alpha = a * seg(t, 0.6, 1);
      if (ky < H) keys.forEach(([flag, s], i) => { mark(kx + kr, ky, flag, kr); cx.globalAlpha = alpha; text(cx, s, kx + kr * 2 + 7, ky, size, { align: 'left' }); kx += wide[i] + gap; });
      cx.globalAlpha = a;
    },
  };
}
