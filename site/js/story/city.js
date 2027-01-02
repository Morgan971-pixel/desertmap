// One city: the street sheet, the 1930s grades inking in, the model's hatching, and the count by grade.
import { clamp, ease, seg } from './timeline.js';
import { HAND, INK, PAPER, WASH, border, bounds, girth, hatching, layer, outline, rng, strokes, text, wobble } from './ink.js';

export const GRADES = ['A', 'B', 'C', 'D'];
const WORD = { A: 'Best', B: 'Still desirable', C: 'Declining', D: 'Hazardous' };

export const tally = (tracts, grades, flaggedOnly) => tracts.filter((t) => grades.includes(t.g) && (!flaggedOnly || t.f)).length;

export function createCity(d) {
  d.areas.forEach((a, i) => {
    a.b = bounds(a.r); a.len = Math.max(...a.r.map(girth));
    a.line = outline(wobble(a.r, 26, i + 1)); a.line2 = outline(wobble(a.r, 40, i + 99));
    a.coats = [0, 1, 2].map((k) => outline(wobble(a.r, 50 + k * 45, i * 7 + k + 500)));
  });
  d.tracts.forEach((t, i) => { t.b = bounds(t.r); t.path = outline(wobble(t.r, 14, i + 3000)); });
  const areas = Object.fromEntries(GRADES.map((g) => {
    const list = d.areas.filter((a) => a.g === g).sort((a, b) => a.b.cx - b.b.cx);
    list.forEach((a, i) => { a.t0 = list.length > 1 ? i / (list.length - 1) * 0.6 : 0; });
    return [g, list];
  }));
  const flagged = d.tracts.filter((t) => t.f).sort((a, b) => b.p - a.p);
  flagged.forEach((t, i) => { t.t0 = flagged.length > 1 ? i / (flagged.length - 1) * 0.75 : 0; });
  const ink = { streets: strokes(d.streets), major: strokes(d.major), rails: strokes(d.rails), water: d.water.map(outline) };

  let v, S, OX, OY, base, wash, mask, hatch, cols;
  const onMap = (x) => { x.translate(OX, OY); x.scale(S, S); };

  function streetsOn(x, px, thin = 1) { // px is one screen pixel in map units
    x.lineCap = x.lineJoin = 'round';
    x.fillStyle = 'rgba(112,143,148,.42)'; x.strokeStyle = 'rgba(52,82,90,.75)'; x.lineWidth = 0.8 * px;
    for (const w of ink.water) { x.fill(w, 'evenodd'); x.stroke(w); }
    x.strokeStyle = 'rgba(70,56,44,.34)'; x.lineWidth = 0.55 * thin * px; x.stroke(ink.streets);
    x.strokeStyle = 'rgba(70,56,44,.7)'; x.lineWidth = 1.3 * thin * px; x.stroke(ink.major);
    x.strokeStyle = 'rgba(43,37,33,.6)'; x.lineWidth = 0.7 * px; x.stroke(ink.rails);
    x.setLineDash([0.8 * px, 5 * px]); x.lineWidth = 4 * px; x.lineCap = 'butt'; x.stroke(ink.rails); x.setLineDash([]);
  }

  function layout(view) {
    v = view; const { R, phone } = v;
    S = Math.min(R.w / d.w, R.h / d.h); OX = R.x + (R.w - d.w * S) / 2; OY = R.y + (R.h - d.h * S) / 2;
    const px = 1 / S, rand = rng(4); let x;
    [base, x] = layer(v); x.save(); onMap(x); x.beginPath(); x.rect(0, 0, d.w, d.h); x.clip(); streetsOn(x, px, phone ? 0.58 : 1); x.restore();
    border(x, OX, OY, d.w * S, d.h * S);

    // One watercolor sheet per grade: three loose coats, then pigment pooled at the edge.
    wash = {};
    for (const g of GRADES) {
      const [c, w] = layer(v); w.save(); onMap(w); w.fillStyle = w.strokeStyle = WASH[g]; w.lineJoin = 'round';
      for (const a of areas[g]) {
        w.globalAlpha = 0.36; for (const p of a.coats) w.fill(p, 'evenodd');
        w.save(); w.clip(a.coats[0], 'evenodd'); w.globalAlpha = 0.35; w.lineWidth = 9 * px; w.stroke(a.coats[0]); w.globalAlpha = 0.5; w.lineWidth = 3.5 * px; w.stroke(a.coats[0]); w.restore();
      }
      w.restore(); w.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 260; i++) {
        const rx = OX + rand() * d.w * S, ry = OY + rand() * d.h * S, q = 8 + rand() * 46, gr = w.createRadialGradient(rx, ry, 0, rx, ry, q);
        gr.addColorStop(0, 'rgba(0,0,0,.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); w.fillStyle = gr; w.fillRect(rx - q, ry - q, 2 * q, 2 * q);
      }
      wash[g] = c;
    }
    mask = layer(v); hatch = hatching(v);

    // Where each tract lands when the map turns into a count.
    const A = { x: R.x, y: R.y + (phone ? 26 : 46), w: R.w, h: R.h - (phone ? 66 : 112) }, gap = phone ? 10 : 26, cw = (A.w - 3 * gap) / 4;
    const most = Math.max(...GRADES.map((g) => tally(d.tracts, g)));
    let per = 1; while (Math.ceil(most / per) * (cw / per) > A.h) per++;
    const k = cw / per; cols = { A, cw, gap };
    GRADES.forEach((g, c) => d.tracts.filter((t) => t.g === g).sort((a, b) => b.f - a.f || b.p - a.p).forEach((t, i) => {
      t.to = { x: A.x + c * (cw + gap) + (i % per + 0.5) * k, y: A.y + A.h - (Math.floor(i / per) + 0.5) * k, s: k * 0.84 / Math.max(t.b.w, t.b.h) };
      t.delay = c * 0.07 + i / most * 0.3;
    }));
  }

  function paintGrade(cx, g, t, alpha) {
    if (t <= 0 || alpha <= 0) return;
    const { W, H, phone } = v; let src = wash[g];
    if (t < 1) { // pigment spreads outward from the middle of each area
      const [c, m] = mask; m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, W, H); m.fillStyle = '#000'; m.beginPath();
      for (const a of areas[g]) {
        const q = ease(seg(t, a.t0 + 0.1, a.t0 + 0.4)); if (!q) continue;
        const X = OX + a.b.cx * S, Y = OY + a.b.cy * S, r = q * (Math.hypot(a.b.w, a.b.h) / 2 * S + 8);
        for (let i = 0; i <= 28; i++) { const th = i / 28 * 6.2832, e = r * (1 + 0.13 * Math.sin(th * 3 + a.b.cx) + 0.07 * Math.sin(th * 7 + a.b.cy)); m[i ? 'lineTo' : 'moveTo'](X + Math.cos(th) * e, Y + Math.sin(th) * e); }
      }
      m.fill(); m.globalCompositeOperation = 'source-in'; m.drawImage(wash[g], 0, 0, W, H); src = c;
    }
    cx.save(); cx.globalAlpha = alpha; cx.globalCompositeOperation = 'multiply'; cx.drawImage(src, 0, 0, W, H); cx.restore();
    cx.save(); onMap(cx); cx.strokeStyle = INK; cx.lineJoin = 'round';
    for (const a of areas[g]) {
      const q = seg(t, a.t0, a.t0 + 0.28); if (!q) continue;
      cx.setLineDash(q < 1 ? [a.len * 1.1 * q, a.len * 2] : []);
      cx.globalAlpha = 0.9 * alpha; cx.lineWidth = (phone ? 0.9 : 1.5) / S; cx.stroke(a.line);
      cx.globalAlpha = 0.4 * alpha; cx.lineWidth = 0.7 / S; cx.stroke(a.line2);
    }
    cx.restore();
    for (const a of areas[g]) if (a.l && Math.min(a.b.w, a.b.h) * S > (phone ? 24 : 34)) {
      cx.globalAlpha = alpha * seg(t, a.t0 + 0.3, a.t0 + 0.4); text(cx, a.l, OX + a.b.cx * S, OY + a.b.cy * S, phone ? 17 : 25, { font: HAND });
    }
    cx.globalAlpha = 1;
  }

  function paintTract(cx, t, f, o) { // f: 0 on the map, 1 in its column. o: how dark the hatching is
    const e = ease(f), s = S + (t.to.s - S) * e, hop = Math.sin(e * Math.PI), { phone } = v;
    cx.save();
    cx.translate((OX + t.b.cx * S) * (1 - e) + t.to.x * e, (OY + t.b.cy * S) * (1 - e) + t.to.y * e - hop * (phone ? 20 : 46));
    cx.rotate(hop * (t.b.cx % 7 - 3) * 0.05); cx.scale(s, s); cx.translate(-t.b.cx, -t.b.cy);
    if (f > 0) { cx.globalAlpha = seg(f, 0, 0.25); cx.fillStyle = PAPER; cx.fill(t.path, 'evenodd'); cx.globalAlpha *= t.f ? 0.85 : 0.42; cx.fillStyle = WASH[t.g]; cx.fill(t.path, 'evenodd'); }
    if (t.f && o > 0) {
      cx.globalAlpha = o; cx.fillStyle = hatch(s); cx.fill(t.path, 'evenodd');
      cx.strokeStyle = INK; cx.lineWidth = (phone ? 1.2 : 2) / s; cx.stroke(t.path);
    } else if (f > 0) { cx.globalAlpha = 0.6 * seg(f, 0, 0.25); cx.strokeStyle = INK; cx.lineWidth = 0.8 / s; cx.stroke(t.path); }
    cx.restore();
  }

  function paintHeads(cx, o, label, top) {
    if (o <= 0) return;
    const { A, cw, gap } = cols, { phone } = v; cx.save(); cx.globalAlpha *= o; cx.strokeStyle = INK; cx.lineWidth = 1.6;
    GRADES.forEach((g, c) => {
      const x = A.x + c * (cw + gap), y = A.y + A.h + 8;
      cx.beginPath(); cx.moveTo(x, y); cx.quadraticCurveTo(x + cw / 2, y + 1.6, x + cw, y - 0.5); cx.stroke();
      text(cx, g, x + cw / 2, y + (phone ? 17 : 28), phone ? 25 : 40);
      text(cx, WORD[g], x + cw / 2, y + (phone ? 35 : 57), phone ? 11.5 : 18);
      text(cx, label(g), x + cw / 2, top(g), phone ? 17 : 26);
    });
    cx.restore();
  }

  return {
    data: d, layout, streetsOn,
    frame: () => ({ x: OX, y: OY, w: d.w * S, h: d.h * S }),
    spot: (t) => ({ x: OX + t.b.cx * S, y: OY + t.b.cy * S }),
    base: () => base,

    // s: { sheet, A, B, C, D, quiet, stamp, fly } each 0 to 1
    draw(cx, s) {
      const { W, H, phone } = v, map = s.sheet * (1 - seg(s.fly, 0, 0.35)), w = d.w * S, h = d.h * S;
      if (map > 0) {
        cx.globalAlpha = map; cx.drawImage(base, 0, 0, W, H); cx.globalAlpha = 1;
        for (const g of GRADES) paintGrade(cx, g, s[g], map * s.quiet);
        cx.globalAlpha = map;
        const y = phone ? OY - 15 : OY + h + 24;
        text(cx, `${d.city}, ${d.state}`, OX + w, y, phone ? 20 : 23, { align: 'right' });
        cx.globalAlpha = map * seg(s.A, 0, 0.5);
        text(cx, phone ? '1930s grades, today’s streets' : '1930s grades over today’s streets', OX, y, phone ? 15 : 18, { align: 'left' });
        cx.globalAlpha = 1;
      }
      if (s.stamp <= 0 && s.fly <= 0) return;
      // Tracts stay inside the sheet until they lift off it.
      const m = ease(seg(s.fly, 0, 0.3)), x0 = (OX + 6) * (1 - m), y0 = (OY + 6) * (1 - m), x1 = OX + w - 6, y1 = OY + h - 6;
      cx.save(); cx.beginPath(); cx.rect(x0, y0, x1 + (W - x1) * m - x0, y1 + (H - y1) * m - y0); cx.clip();
      for (const t of s.fly > 0 ? d.tracts : flagged) paintTract(cx, t, seg(s.fly, t.delay, t.delay + 0.55), t.f ? seg(s.stamp, t.t0, t.t0 + 0.14) : 0);
      cx.restore();
      paintHeads(cx, seg(s.fly, 0.6, 1), (g) => `${tally(d.tracts, g, true)} of ${tally(d.tracts, g)}`, () => cols.A.y - (phone ? 14 : 24));
    },

    // The national rate by grade, drawn in the same four columns.
    drawNation(cx, rates, t) {
      const { A, cw, gap } = cols, { phone } = v, e = ease(t), full = A.h * 0.9 / (Math.max(...Object.values(rates)) * 1.2);
      GRADES.forEach((g, c) => {
        const h = rates[g] * full * e, x = A.x + c * (cw + gap), y = A.y + A.h - h;
        cx.fillStyle = WASH[g]; cx.fillRect(x, y, cw, h); cx.fillStyle = hatch(); cx.fillRect(x, y, cw, h); cx.strokeStyle = INK; cx.lineWidth = phone ? 1.4 : 2; cx.strokeRect(x, y, cw, h);
      });
      paintHeads(cx, 1, (g) => `${(rates[g] * 100).toFixed(1)}%`, (g) => A.y + A.h - rates[g] * full * e - (phone ? 13 : 18));
      cx.save(); cx.globalAlpha *= clamp(t * 2 - 1); text(cx, 'Share flagged as food deserts, all graded cities', A.x + A.w / 2, phone ? A.y - 6 : A.y - 14, phone ? 16 : 24); cx.restore();
    },
  };
}
