// The walk to the grocery store with a counter for the distance, and one person in sixteen.
import { ease, lerp, seg } from './timeline.js';
import { HAND, INK, PAPER, RED, SHEET, WASH, layer, outline, rng, text, wobble } from './ink.js';

const TONES = [WASH.A, WASH.B, WASH.C, WASH.D, '#cdb891'];

// The first city mile takes most of the scroll. The country miles after it speed up.
export const walked = (t) => (t <= 0.6 ? t / 0.6 : Math.min(10, 1 + 9 * ((t - 0.6) / 0.37) ** 2));

// A mile takes about 20 minutes on foot.
export function odometer(miles) {
  const shown = miles.toFixed(miles < 1 ? 2 : 1), min = Math.round(shown * 20), h = Math.floor(min / 60), m = min % 60;
  const time = [h && `${h} hour${h > 1 ? 's' : ''}`, (m || !h) && `${m} minute${m === 1 ? '' : 's'}`].filter(Boolean).join(' ');
  return [`${shown} miles`, `${time} on foot, one way`];
}

export function createRoad() {
  let v, U, ground, mile, things, store, crowd;
  const shape = (cx, pts, fill, seed, amp = 1.6, line = 1.5) => {
    const p = outline(wobble([pts], amp * v.unit, seed, 60));
    if (fill) { cx.fillStyle = PAPER; cx.fill(p); cx.globalAlpha *= 0.8; cx.fillStyle = fill; cx.fill(p); cx.globalAlpha /= 0.8; }
    cx.strokeStyle = INK; cx.lineWidth = line; cx.lineJoin = cx.lineCap = 'round'; cx.stroke(p);
  };
  const rect = (x, y, w, h) => [x, y, x + w, y, x + w, y + h, x, y + h];

  function house(cx, x, y, o) { // y is the ground line
    const { w, h, tone, seed, tall } = o, n = tall ? 3 : 1;
    shape(cx, rect(x, y - h, w, h), tone, seed);
    if (o.flat) shape(cx, rect(x - w * 0.04, y - h - w * 0.07, w * 1.08, w * 0.07), INK, seed + 1, 0.8);
    else {
      shape(cx, rect(x + w * 0.72, y - h - w * 0.42, w * 0.11, w * 0.3), '#a5826a', seed + 5, 0.8);
      shape(cx, [x - w * 0.09, y - h, x + w * 0.5, y - h - w * 0.45, x + w * 1.09, y - h], '#8b6d5c', seed + 1);
    }
    for (let r = 0; r < n; r++) for (const c of [0.15, 0.6]) if (!(r === n - 1 && c > 0.5)) shape(cx, rect(x + w * c, y - h + h / n * (r + 0.2), w * 0.24, h / n * 0.38), SHEET, seed + 7 + r + c * 10, 0.7, 1.1);
    shape(cx, rect(x + w * 0.6, y - h / n * 0.66, w * 0.22, h / n * 0.66), INK, seed + 3, 0.7);
  }
  function tree(cx, x, y, o) {
    cx.strokeStyle = INK; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + 1, y - o.h * 0.55); cx.stroke();
    const pts = [], r = o.h * 0.27; for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283, e = r * (0.94 + 0.12 * Math.abs(Math.sin(a * 4 + o.seed)) + 0.07 * Math.sin(a * 2 + o.seed * 3)); pts.push(x + Math.cos(a) * e, y - o.h * 0.72 + Math.sin(a) * e * 1.12); }
    shape(cx, pts, WASH.A, o.seed, 0.8);
  }
  function post(cx, x, y, o) {
    const big = o.n === 1 || o.n === 10, s = U * (big ? 0.085 : 0.05);
    cx.strokeStyle = INK; cx.lineWidth = big ? 3 : 2; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x, y - s * 2.1); cx.stroke();
    shape(cx, rect(x - s * 1.05, y - s * 3.1, s * 2.1, s * 1.15), big ? WASH.C : SHEET, o.n + 60, 0.9, big ? 2 : 1.3);
    text(cx, `${o.n} mile${o.n > 1 ? 's' : ''}`, x, y - s * 2.52, s * 0.72, { font: HAND });
    if (big) text(cx, o.n === 1 ? 'too far, in a city' : 'too far, in the country', x, y - s * 3.65, s * 0.66, { font: HAND });
  }
  function grocery(cx, x, y) {
    const w = U * 0.62, h = U * 0.27;
    shape(cx, rect(x, y - h, w, h), '#cdb891', 301); shape(cx, rect(x + w * 0.1, y - h * 1.32, w * 0.8, h * 0.34), SHEET, 302);
    text(cx, 'GROCERY', x + w / 2, y - h * 1.14, h * 0.25);
    for (let i = 0; i < 10; i++) shape(cx, [x + w * i / 10, y - h * 0.8, x + w * (i + 1) / 10, y - h * 0.8, x + w * (i + 1.1) / 10, y - h * 0.57, x + w * (i + 0.1) / 10 - w * 0.01, y - h * 0.57], i % 2 ? SHEET : WASH.D, 310 + i, 0.6, 1);
    shape(cx, rect(x + w * 0.07, y - h * 0.48, w * 0.32, h * 0.3), SHEET, 330, 0.8); shape(cx, rect(x + w * 0.62, y - h * 0.48, w * 0.3, h * 0.3), SHEET, 331, 0.8); shape(cx, rect(x + w * 0.44, y - h * 0.5, w * 0.13, h * 0.5), INK, 332, 0.8);
    for (let i = 0; i < 6; i++) { const q = x + w * (0.1 + (i < 3 ? i * 0.1 : 0.255 + i * 0.1)); cx.fillStyle = [WASH.D, WASH.C, WASH.A][i % 3]; cx.beginPath(); cx.arc(q + w * 0.02, y - h * 0.24, h * 0.055, 0, 7); cx.fill(); cx.strokeStyle = INK; cx.lineWidth = 1; cx.stroke(); }
  }

  // A small ink person. stride swings the legs, load adds grocery bags.
  function person(cx, x, y, h, { tone, stride = 0, seed = 1, load = false, skirt = false, hair = 0, lean = 0 } = {}) {
    const s = h / 100, R = rng(seed * 31), j = () => (R() - 0.5) * 2.4;
    const limb = (w, ...q) => { cx.lineWidth = Math.max(1.2, w * s); cx.beginPath(); cx.moveTo(x + q[0] * s, y - q[1] * s); cx.quadraticCurveTo(x + q[2] * s, y - q[3] * s, x + q[4] * s, y - q[5] * s); cx.stroke(); };
    cx.save(); cx.strokeStyle = cx.fillStyle = INK; cx.lineCap = cx.lineJoin = 'round';
    const k = Math.sin(stride) * 13;
    for (const d of [-1, 1]) { limb(4.2, 5 * d, 42, 6 * d, 22, 6 * d + k * d + lean, 1); limb(4.6, 6 * d + k * d + lean, 1, 8 * d + k * d + lean, 0, 11 * d + k * d + lean, 0.5); }
    limb(4, -9, 74, -18 + j(), 60, -15 + k * 0.6, 43); limb(4, 9, 74, 18 + j(), 60, 15 - k * 0.6, 43);
    const body = skirt ? [-7, 80, 7, 80, 9, 58, 18, 28, -17, 27, -9, 58] : [-9, 80, 9, 80, 12, 62, 11, 36, -11, 35, -12, 62];
    const p = outline(wobble([body.map((q, i) => (i % 2 ? y - q * s : x + q * s))], 1.8 * s, seed, 40));
    cx.lineWidth = Math.max(1, 1.8 * s); cx.fillStyle = PAPER; cx.fill(p); cx.globalAlpha *= 0.88; cx.fillStyle = tone; cx.fill(p); cx.globalAlpha /= 0.88; cx.stroke(p);
    if (!skirt) limb(1.3, 0, 78, 1, 58, 0, 37);
    const hx = x + j() * 0.6 * s, hy = y - 91 * s, r = 7.6 * s;
    cx.beginPath(); cx.ellipse(hx, hy, r * 0.92, r * 1.08, 0, 0, 7); cx.fillStyle = '#d9c3a0'; cx.fill(); cx.lineWidth = Math.max(1, 1.8 * s); cx.stroke();
    cx.fillStyle = INK; cx.beginPath();
    if (hair === 1) { cx.ellipse(hx, hy - r * 0.42, r * 1.12, r * 0.82, 0, Math.PI, 0); cx.rect(hx - r * 1.1, hy - r * 0.45, r * 0.38, r * 1.5); cx.rect(hx + r * 0.72, hy - r * 0.45, r * 0.38, r * 1.5); } // long
    else if (hair === 2) { cx.ellipse(hx, hy - r * 0.5, r * 1.02, r * 0.75, 0, Math.PI, 0); cx.moveTo(hx + r * 0.45, hy - r * 1.5); cx.arc(hx, hy - r * 1.5, r * 0.45, 0, 7); } // bun
    else if (hair === 3) { cx.rect(hx - r * 1.5, hy - r * 0.72, r * 3, r * 0.26); cx.rect(hx - r * 0.9, hy - r * 1.5, r * 1.8, r * 0.85); } // hat
    else cx.ellipse(hx, hy - r * 0.42, r * 1.02, r * 0.82, 0, Math.PI, 0); // short
    cx.fill();
    if (load) for (const q of [-19, 11]) { cx.beginPath(); cx.rect(x + q * s, y - 44 * s, 10 * s, 14 * s); cx.fillStyle = SHEET; cx.fill(); cx.stroke(); }
    cx.restore();
  }

  function layout(view) {
    v = { ...view, unit: view.phone ? 0.6 : 1 }; const { R, H, phone } = v;
    U = Math.min(R.w, R.h * 1.25); ground = phone ? R.y + R.h * 0.72 : H * 0.68; mile = U * 2.4;
    const rand = rng(12); things = [];
    const put = (x, draw, o) => things.push({ x, draw, o });
    const start = U * 0.28; let x = 0;
    for (let i = 0; x < start + mile * 1.5; i++) {
      const flat = i % 3 === 1, w = U * (0.1 + rand() * 0.045);
      for (let n = 1; n < 3; n++) if (x + w * 1.1 > start + n * mile - U * 0.1 && x < start + n * mile + U * 0.1) x = start + n * mile + U * 0.1;
      put(x, house, { w, h: U * (flat ? 0.24 + rand() * 0.08 : 0.11 + rand() * 0.05), tone: TONES[(i * 2 + 1) % 5], seed: i * 20 + 1, tall: flat, flat });
      x += w * 1.24;
    }
    for (let n = 1; n <= 10; n++) put(start + n * mile, post, { n });
    for (let i = 0, at = x + U * 0.05; at < start + 9.95 * mile; i++, at += U * 0.168) { if ((at - start) % mile > U * 0.12 && (at - start) % mile < mile - U * 0.12) { if (i % 6 === 4) put(at, house, { w: U * 0.13, h: U * 0.11, tone: TONES[i % 5], seed: 400 + i }); else put(at, tree, { h: U * (0.12 + rand() * 0.1), seed: i + 9 }); } }
    store = start + 10 * mile + U * 0.34; put(store, grocery, {});
    crowd = Array.from({ length: 16 }, (_, i) => {
      const o = { tall: 0.8 + rand() * 0.22, skirt: (i * 7) % 5 < 2, seed: 70 + i, hair: (i * 5 + 2) % 4, lean: (rand() - 0.5) * 5, tone: TONES[i * 3 % 5] === WASH.D ? '#cdb891' : TONES[i * 3 % 5] };
      // Drawn once each, in their own clothes and in red, so a fading figure stays one flat picture.
      const w = R.w / 8, h = Math.min(U * 0.42, w * 2.9), draw = (tone) => { const [c, x2] = layer(view, w * 1.4, h); person(x2, w * 0.7, h * 0.97, h * 0.9 * o.tall, { ...o, tone }); return c; };
      return { ...o, w, h, plain: draw(o.tone), red: i === 5 ? draw(RED) : null };
    });
  }

  return {
    layout,
    // s: { walk, people } each 0 to 1
    draw(cx, s) {
      const { R, W, phone } = v, left = R.x, alpha = cx.globalAlpha * (1 - seg(s.people, 0, 0.25));
      if (alpha > 0) {
        const walker = left + R.w * (phone ? 0.3 : 0.26), miles = walked(s.walk), ten = U * 0.28 + miles * mile - (walker - left);
        const cam = lerp(ten, store - U * 0.12 - (walker - left), seg(s.walk, 0.97, 1));
        cx.save(); cx.globalAlpha = alpha;
        cx.beginPath(); cx.rect(left - (phone ? 8 : 0), 0, W - left + 8, v.H); cx.clip();
        cx.strokeStyle = INK; cx.lineWidth = 2; cx.beginPath();
        for (let i = 0; i <= 60; i++) { const X = left - 10 + (W - left + 20) * i / 60; cx[i ? 'lineTo' : 'moveTo'](X, ground + Math.sin((X + cam) * 0.021) * 1.6); } cx.stroke();
        cx.lineWidth = 1.2; cx.setLineDash([U * 0.05, U * 0.04]); cx.lineDashOffset = cam; cx.beginPath(); cx.moveTo(left - 10, ground + U * 0.085); cx.lineTo(W, ground + U * 0.085); cx.stroke(); cx.setLineDash([]); cx.lineDashOffset = 0;
        cx.beginPath(); cx.moveTo(left - 10, ground + U * 0.15); cx.lineTo(W, ground + U * 0.15); cx.stroke();
        for (const t of things) { const X = left + t.x - cam; if (X > left - U * 0.75 && X < W + U * 0.3) t.draw(cx, X, ground, t.o); }
        person(cx, walker, ground + U * 0.075, U * 0.125, { tone: RED, stride: cam / U * 42, seed: 5, hair: 2, skirt: true, load: s.walk > 0.985 });
        const [distance, time] = odometer(miles), ox = left + R.w / 2, oy = R.y + (phone ? 26 : 90); cx.globalAlpha = alpha * seg(s.walk, 0, 0.04);
        text(cx, distance, ox, oy, phone ? 40 : 84, { font: HAND }); text(cx, time, ox, oy + (phone ? 28 : 56), phone ? 16 : 26);
        cx.restore();
      }
      if (s.people > 0.15) { // sixteen people, one of them in a food desert
        const mark = ease(seg(s.people, 0.66, 0.85));
        crowd.forEach((c, i) => {
          const q = seg(s.people, 0.18 + i * 0.022, 0.34 + i * 0.022); if (!q) return;
          const x = R.x + c.w * (i % 8), y = R.y + R.h * (phone ? 0.1 : 0.06) + Math.floor(i / 8) * c.h * 1.06 - Math.sin(q * 3.14) * 8;
          cx.save(); cx.globalAlpha *= q * (c.red ? 1 : 1 - 0.68 * mark); cx.drawImage(c.plain, x - c.w * 0.2, y, c.w * 1.4, c.h);
          if (c.red && mark > 0) {
            cx.globalAlpha *= mark; cx.drawImage(c.red, x - c.w * 0.2, y, c.w * 1.4, c.h); cx.strokeStyle = INK; cx.lineWidth = 2; cx.beginPath();
            for (let k = 0; k <= 44 * mark; k++) { const a = k / 44 * 6.7 - 1.2, e = 1 + 0.03 * Math.sin(a * 2.7); cx[k ? 'lineTo' : 'moveTo'](x + c.w / 2 + Math.cos(a) * c.w * 0.47 * e, y + c.h * 0.55 + Math.sin(a) * c.h * 0.5 * e); }
            cx.stroke();
          }
          cx.restore();
        });
      }
    },
  };
}
