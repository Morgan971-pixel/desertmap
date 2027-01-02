// The opening guess: two Birmingham tracts cut out of the street sheet.
import { ease, seg } from './timeline.js';
import { HAND, INK, SHEET, WASH, hatching, layer, text } from './ink.js';

const money = (x) => `$${Math.round(x).toLocaleString('en-US')}`;

export function answerText(pair, pick) {
  const hit = pair.findIndex((t) => t.flag), side = ['left', 'right'], t = pair[hit], o = pair[1 - hit];
  return [
    `${pick === hit ? 'Yes.' : 'The model picked the other one.'} It flags the ${side[hit]} one, and the USDA agrees.`,
    `There, a typical family earns ${money(t.income)} a year and ${Math.round(t.nocar)}% of households have no car. In the ${side[1 - hit]} one, those numbers are ${money(o.income)} and ${Math.round(o.nocar)}%.`,
  ];
}

export function createGuess(city, pair) {
  const tracts = pair.map((p) => {
    const t = city.data.tracts.find((c) => c.id === p.id);
    if (!t) throw new Error(`guess tract ${p.id} is not in ${city.data.city}`);
    return t;
  });
  let v, slots, hatch, picked = null, at = 0;
  return {
    pick(i) { if (picked === null) at = performance.now(); picked = i; },
    settling: () => picked !== null && performance.now() - at < 900,
    layout(view) {
      v = view; hatch = hatching(v); const { R, phone } = v;
      slots = tracts.map((t, i) => {
        const box = { x: R.x + R.w * (i ? 0.52 : 0), w: R.w * 0.48, y: R.y + R.h * 0.1, h: R.h * (phone ? 0.72 : 0.68) };
        const s = Math.min(box.w / t.b.w, box.h / t.b.h) * 0.96, [c, x] = layer(v, box.w, box.h);
        x.translate(box.w / 2, box.h / 2); x.scale(s, s); x.translate(-t.b.cx, -t.b.cy);
        x.fillStyle = SHEET; x.fill(t.path, 'evenodd');
        x.save(); x.clip(t.path, 'evenodd'); city.streetsOn(x, 1 / s, phone ? 1 : 1.9); x.restore();
        x.strokeStyle = INK; x.lineWidth = 2.4 / s; x.stroke(t.path);
        return { c, box, s, t };
      });
    },
    draw(cx, arrive) {
      const done = picked === null ? 0 : ease(seg(performance.now() - at, 0, 900)), base = cx.globalAlpha;
      slots.forEach(({ c, box, s, t }, i) => {
        const q = ease(seg(arrive, i * 0.25, 0.7 + i * 0.25)), flag = pair[i].flag;
        cx.save(); cx.globalAlpha = base * q; cx.translate(0, (1 - q) * 40);
        cx.drawImage(c, box.x, box.y, box.w, box.h);
        if (done && flag) {
          cx.save(); cx.translate(box.x + box.w / 2, box.y + box.h / 2); cx.scale(s, s); cx.translate(-t.b.cx, -t.b.cy); cx.globalAlpha = base * done;
          cx.fillStyle = WASH.D; cx.globalCompositeOperation = 'multiply'; cx.fill(t.path, 'evenodd'); cx.globalCompositeOperation = 'source-over'; cx.fillStyle = hatch(s); cx.fill(t.path, 'evenodd'); cx.restore();
        }
        const y = box.y + box.h / 2 + t.b.h * s / 2 + (v.phone ? 20 : 34), size = v.phone ? 21 : 30;
        cx.globalAlpha = base * q * (1 - done); text(cx, i ? 'right' : 'left', box.x + box.w / 2, y, size, { font: HAND });
        cx.globalAlpha = base * q * done; text(cx, flag ? 'food desert' : 'not a food desert', box.x + box.w / 2, y, size, { font: HAND });
        cx.restore();
      });
    },
    // Pins that find the same two tracts again on the 1930s map.
    pins(cx, t) {
      if (t <= 0) return;
      tracts.forEach((tr, i) => {
        const q = ease(seg(t, i * 0.3, 0.6 + i * 0.3)); if (!q) return;
        const { x, y } = city.spot(tr), k = v.phone ? 0.62 : 1, up = (1 - q) * 60, label = `the ${i ? 'right' : 'left'} one`;
        cx.save(); cx.globalAlpha *= q; cx.translate(x, y - up); cx.strokeStyle = INK; cx.lineWidth = 2;
        cx.font = `${26 * k}px ${HAND}`; const w = cx.measureText(label).width + 22 * k, h = 32 * k, lift = 46 * k;
        cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(0, -lift); cx.stroke(); cx.beginPath(); cx.arc(0, 0, 4.5 * k, 0, 7); cx.fillStyle = INK; cx.fill();
        cx.fillStyle = SHEET; cx.fillRect(-w / 2, -lift - h, w, h); cx.strokeRect(-w / 2, -lift - h, w, h); text(cx, label, 0, -lift - h / 2, 26 * k, { font: HAND });
        cx.restore();
      });
    },
  };
}
