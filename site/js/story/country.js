// The whole country as a printed sheet of dots, and the dive from it into one city.
import { ease, lerp, seg } from './timeline.js';
import { INK, PAPER, RED, border, curl, layer, outline, rng, text } from './ink.js';

const BATCHES = 9;

export function createCountry(us, buffer) {
  const raw = new Uint16Array(buffer), n = raw.length / 3;
  if (n !== us.n) throw new Error(`dots.bin holds ${n} tracts, expected ${us.n}`);
  const states = outline(us.states), flagged = [];
  for (let i = 0; i < n; i++) if (raw[3 * i + 2] & 1) flagged.push(raw[3 * i], raw[3 * i + 1]);

  let v, S, OX, OY, x0, y0, w, h, land, batches, hits;

  function layout(view) {
    v = view; const { R, phone } = v, pad = phone ? 10 : 26, label = phone ? 0 : 8;
    S = Math.min((R.w - 2 * pad) / us.w, (R.h - 2 * pad - label) / us.h);
    w = us.w * S + 2 * pad; h = us.h * S + 2 * pad;
    const fx = R.x + (R.w - w) / 2, fy = R.y + (R.h - h) / 2; x0 = fx; y0 = fy; OX = fx + pad; OY = fy + pad;
    let x; [land, x] = layer(v);
    x.save(); x.translate(OX, OY); x.scale(S, S); x.lineJoin = 'round';
    x.fillStyle = 'rgba(255,250,236,.5)'; x.fill(states, 'evenodd'); x.strokeStyle = 'rgba(43,37,33,.45)'; x.lineWidth = (phone ? 0.5 : 0.8) / S; x.stroke(states); x.restore();
    border(x, fx, fy, w, h);

    // Dots arrive in batches, shuffled so the country fills in everywhere at once.
    const R1 = rng(21), size = phone ? 0.75 : 1.15; batches = [];
    const pens = Array.from({ length: BATCHES }, () => { const [c, p] = layer(v); p.fillStyle = 'rgba(43,37,33,.62)'; batches.push(c); return p; });
    for (let i = 0; i < n; i++) pens[Math.floor(R1() * BATCHES)].fillRect(OX + raw[3 * i] * S, OY + raw[3 * i + 1] * S, size, size);
    let q; [hits, q] = layer(v); q.fillStyle = RED; q.globalAlpha = 0.8;
    for (let i = 0; i < flagged.length; i += 2) q.fillRect(OX + flagged[i] * S, OY + flagged[i + 1] * S, size * 1.35, size * 1.35);
  }

  return {
    layout,
    sheet: () => ({ x: x0, y: y0, w, h, OX, OY, S, states }),
    // s: { open, dots, only } each 0 to 1
    draw(cx, s) {
      const { W, H, phone } = v, edge = x0 + w * ease(s.open);
      if (s.open <= 0) return;
      cx.save(); const alpha = cx.globalAlpha;
      if (s.open < 1) { cx.beginPath(); cx.rect(0, 0, edge, H); cx.clip(); }
      cx.drawImage(land, 0, 0, W, H);
      batches.forEach((b, i) => { cx.globalAlpha = alpha * seg(s.dots, i / BATCHES * 0.7, i / BATCHES * 0.7 + 0.3) * (1 - 0.86 * s.only); if (cx.globalAlpha > 0) cx.drawImage(b, 0, 0, W, H); });
      if (s.only > 0) { cx.globalAlpha = alpha * s.only; cx.drawImage(hits, 0, 0, W, H); }
      cx.restore();
      if (s.open < 1) curl(cx, edge, y0, h);
      if (!phone && s.open >= 1) {
        cx.save(); cx.globalAlpha = alpha * seg(s.dots, 0.6, 1);
        const line = s.only > 0.5 ? 'Tracts the model predicts are food deserts' : 'Every dot is one census tract';
        text(cx, line, x0, y0 + h + 24, 18, { align: 'left' }); cx.restore();
      }
    },

    // Fall from the national sheet into a city sheet. `to` is the city frame on screen, `base` its street layer.
    dive(cx, slug, t, to, base) {
      const { W, H, phone } = v, pad = phone ? 10 : 26, [px, py, wide] = us.cities[slug];
      const from = { cx: OX + px * S, cy: OY + py * S, w: wide * S }, K = to.w / from.w, k = K ** ease(t), q = (k - 1) / (K - 1);
      const mx = lerp(from.cx, to.x + to.w / 2, q), my = lerp(from.cy, to.y + to.h / 2, q), f = ease(t);
      const fr = { x: lerp(OX - pad, to.x, f), y: lerp(OY - pad, to.y, f), w: lerp(w, to.w, f), h: lerp(h, to.h, f) };
      const near = seg(t, 0.62, 0.95), scale = S * k;
      cx.save(); cx.beginPath(); cx.rect(fr.x, fr.y, fr.w, fr.h); cx.clip();
      cx.fillStyle = 'rgba(255,250,236,.5)'; cx.globalAlpha = 1 - near; cx.fillRect(fr.x, fr.y, fr.w, fr.h);
      cx.save(); cx.translate(mx - px * scale, my - py * scale); cx.scale(scale, scale);
      cx.strokeStyle = INK; cx.globalAlpha = 0.5 * (1 - near); cx.lineWidth = 1 / scale; cx.stroke(states); cx.restore();
      const dot = (phone ? 1 : 1.55) * (1 + 3.5 * seg(t, 0.2, 0.9)), dx = mx - px * scale, dy = my - py * scale;
      cx.fillStyle = RED; cx.globalAlpha = 0.8 * (1 - near);
      for (let i = 0; i < flagged.length; i += 2) {
        const X = dx + flagged[i] * scale, Y = dy + flagged[i + 1] * scale;
        if (X > fr.x && X < fr.x + fr.w && Y > fr.y && Y < fr.y + fr.h) cx.fillRect(X - dot / 2, Y - dot / 2, dot, dot);
      }
      const ring = 1 - seg(t, 0.45, 0.7), bw = from.w * k, bh = bw * to.h / to.w;
      if (near > 0) { // the street sheet, growing with the zoom
        cx.globalAlpha = near; cx.fillStyle = PAPER; cx.fillRect(mx - bw / 2, my - bh / 2, bw, bh);
        cx.drawImage(base, to.x * v.dpr, to.y * v.dpr, to.w * v.dpr, to.h * v.dpr, mx - bw / 2, my - bh / 2, bw, bh);
      }
      if (ring > 0) { cx.globalAlpha = ring * seg(t, 0, 0.08); cx.strokeStyle = INK; cx.lineWidth = 2.4; const r = Math.max(13, bw * 0.62); cx.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.7, e = r * (1 + 0.05 * Math.sin(a * 2.3)); cx[i ? 'lineTo' : 'moveTo'](mx + Math.cos(a) * e, my + Math.sin(a) * e); } cx.stroke(); }
      cx.restore(); border(cx, fr.x, fr.y, fr.w, fr.h);
      cx.globalAlpha = 1;
    },
  };
}
