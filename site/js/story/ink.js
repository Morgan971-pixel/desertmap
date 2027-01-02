// Pen, paper and watercolor: the drawing tools every scene shares.
export const INK = '#2b2521';
export const PAPER = '#efe5cf';
export const SHEET = '#f8f1e0';
export const RED = '#c8503f';
export const WASH = { A: '#7faa68', B: '#79adb4', C: '#e8c83f', D: '#d9705c' };
export const SERIF = "'Goudy Bookletter 1911', Georgia, serif";
export const HAND = "'Nanum Pen Script', Georgia, serif";

export const rng = (s) => () => {
  s = Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5 | 0;
  return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
};

export function outline(rings) {
  const p = new Path2D();
  for (const r of rings) { trace(p, r); p.closePath(); }
  return p;
}
export function strokes(lines) {
  const p = new Path2D();
  for (const r of lines) trace(p, r);
  return p;
}
function trace(p, r) {
  p.moveTo(r[0], r[1]);
  for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]);
}

export function bounds(rings) {
  let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
  for (const r of rings) for (let i = 0; i < r.length; i += 2) {
    a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); e = Math.max(e, r[i + 1]);
  }
  return { x: a, y: b, w: c - a, h: e - b, cx: (a + c) / 2, cy: (b + e) / 2 };
}

const edges = (r, fn) => {
  for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; fn(r[i], r[i + 1], r[j] - r[i], r[j + 1] - r[i + 1]); }
};
export const girth = (r) => { let s = 0; edges(r, (x, y, dx, dy) => { s += Math.hypot(dx, dy); }); return s; };

// A pen that is never quite steady: long edges get extra points and every point is nudged.
export function wobble(rings, amp, seed, every = 130) {
  const R = rng(seed);
  return rings.map((r) => {
    const o = [];
    edges(r, (x, y, dx, dy) => {
      const k = Math.max(1, Math.round(Math.hypot(dx, dy) / every));
      for (let m = 0; m < k; m++) o.push(x + dx * m / k + (R() - 0.5) * amp, y + dy * m / k + (R() - 0.5) * amp);
    });
    return o;
  });
}

// An offscreen canvas in screen units.
export function layer(view, w = view.W, h = view.H) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * view.dpr)); c.height = Math.max(1, Math.round(h * view.dpr));
  const x = c.getContext('2d'); x.scale(view.dpr, view.dpr);
  return [c, x];
}

export function paper(view) {
  const [c, x] = layer(view), { W, H } = view, R = rng(4);
  x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
  for (let i = 0; i < W * H / 260; i++) { x.fillStyle = R() > 0.5 ? 'rgba(96,70,36,.07)' : 'rgba(255,252,240,.3)'; x.fillRect(R() * W, R() * H, 1 + R() * 1.6, 1 + R()); }
  x.lineWidth = 0.6; x.strokeStyle = 'rgba(96,70,36,.13)';
  for (let i = 0; i < W * H / 9000; i++) { const a = R() * W, b = R() * H; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + R() * 14, b + R() * 14 - 7, a + R() * 22 - 4, b + R() * 18 - 9); x.stroke(); }
  return c;
}

// Hand-ruled diagonal hatching. scale(s) keeps the line spacing constant when the context is scaled by s.
export function hatching(view, color = INK) {
  const T = 96, { dpr } = view, c = document.createElement('canvas'); c.width = c.height = T * dpr;
  const x = c.getContext('2d'), R = rng(8), gap = view.phone ? 4.8 : 6;
  x.scale(dpr, dpr); x.strokeStyle = color; x.lineCap = 'round';
  for (let k = 0; k < T; k += gap) {
    const phase = R() * 6.28; x.lineWidth = 0.9 + R() * 0.9;
    for (const o of [-T, 0, T]) { x.beginPath(); for (let u = 0; u <= T; u += 6) x[u ? 'lineTo' : 'moveTo'](u, k + o + T - u + Math.sin(u / T * 6.2832 + phase) * 0.7); x.stroke(); }
  }
  const pattern = x.createPattern(c, 'repeat');
  return (s = 1) => { pattern.setTransform(new DOMMatrix().scale(1 / s / dpr)); return pattern; };
}

export function text(cx, s, x, y, size, { font = SERIF, align = 'center', fill = INK, base = 'middle' } = {}) {
  cx.font = `${size}px ${font}`; cx.textAlign = align; cx.textBaseline = base; cx.fillStyle = fill; cx.fillText(s, x, y);
}

// The double ruled border every map sheet gets.
export function border(cx, x, y, w, h) {
  cx.strokeStyle = INK; cx.lineWidth = 2.2; cx.strokeRect(x, y, w, h); cx.lineWidth = 0.7; cx.strokeRect(x + 5, y + 5, w - 10, h - 10);
}

// The rolled edge of a sheet that is still opening.
export function curl(cx, edge, y, h) {
  const g = cx.createLinearGradient(edge - 26, 0, edge + 20, 0);
  g.addColorStop(0, 'rgba(60,42,22,0)'); g.addColorStop(0.45, 'rgba(60,42,22,.35)'); g.addColorStop(0.56, '#fbf5e6'); g.addColorStop(0.85, '#d8c8a6'); g.addColorStop(1, 'rgba(90,66,36,.55)');
  cx.fillStyle = g; cx.fillRect(edge - 26, y - 7, 46, h + 14);
}
