// The pinned stage: turns scroll position into pictures. Captions are ordinary page text.
import { clock, ease, position, settled } from './timeline.js';
import { paper } from './ink.js';
import { createCity, tally } from './city.js';

const json = async (file) => {
  const res = await fetch(`data/story/${file}.json`);
  if (!res.ok) throw new Error(`${file}.json HTTP ${res.status}`);
  return res.json();
};

export async function startStory(root, summary) {
  const canvas = root.querySelector('canvas'), cx = canvas.getContext('2d');
  const steps = [...root.querySelectorAll('.step')], captions = steps.map((s) => s.querySelector('.caption'));
  const at = clock(steps.map((s) => s.dataset.step));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const [home] = await Promise.all([
    json('birmingham'),
    document.fonts.load("20px 'Goudy Bookletter 1911'"), document.fonts.load("20px 'Nanum Pen Script'"),
  ]);
  const city = createCity(home);
  root.querySelector('#count-line').textContent =
    `In ${home.city}, the model flags ${tally(home.tracts, 'CD', true)} of the ${tally(home.tracts, 'CD')} tracts graded C or D, and ${tally(home.tracts, 'AB', true)} of the ${tally(home.tracts, 'AB')} graded A or B.`;

  let view, sheet, cur = 0, running = false;

  function layout() {
    const W = root.clientWidth, H = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2), phone = W <= 820;
    const R = phone ? { x: 8, y: 36, w: W - 16, h: H * 0.56 } : { x: W * 0.38, y: 34, w: W * 0.58, h: H - 92 };
    view = { W, H, dpr, phone, R };
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    sheet = paper(view); city.layout(view);
  }

  function render(p) {
    const t = at(p), { W, H, dpr } = view;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.globalAlpha = 1; cx.drawImage(sheet, 0, 0, W, H);
    const nation = t('nation', 0.05, 0.5);
    if (nation < 0.3) {
      cx.save(); cx.globalAlpha = 1;
      city.draw(cx, {
        sheet: 1, A: t('gradeA', 0.05, 0.6), B: t('gradeBC', 0.05, 0.4), C: t('gradeBC', 0.3, 0.65), D: t('gradeD', 0.05, 0.65),
        quiet: 1 - 0.5 * t('unseen', 0, 0.5) + 0.28 * t('overlay', 0, 0.3), stamp: t('overlay', 0.05, 0.6), fly: t('count', 0.02, 0.65),
      });
      cx.restore();
    }
    if (nation > 0) {
      cx.globalAlpha = Math.min(1, nation / 0.3); cx.drawImage(sheet, 0, 0, W, H);
      city.drawNation(cx, summary.holc.rates, ease(nation)); cx.globalAlpha = 1;
    }
  }

  function target() {
    const tops = captions.map((c) => c.getBoundingClientRect().top), box = root.getBoundingClientRect();
    const p = position(tops, view.H * (view.phone ? 0.92 : 0.8), box.bottom, view.H, -box.top);
    return calm.matches ? settled(p, steps.length) : p;
  }
  function frame() {
    const goal = target();
    cur = calm.matches || Math.abs(goal - cur) < 0.0015 ? goal : cur + (goal - cur) * 0.16;
    render(cur);
    if (cur !== goal) requestAnimationFrame(frame); else running = false;
  }
  const wake = () => { if (!running) { running = true; requestAnimationFrame(frame); } };

  layout(); cur = target(); render(cur); root.classList.add('drawn');
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', () => {
    // Phone browsers resize the window when their toolbar slides away; that is no reason to redraw.
    if (view.phone && root.clientWidth === view.W && Math.abs(window.innerHeight - view.H) < 120) return;
    layout(); wake();
  });
  calm.addEventListener('change', wake);
  return { render, steps };
}
