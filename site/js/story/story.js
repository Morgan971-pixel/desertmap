// The pinned stage: turns scroll position into pictures. Captions are ordinary page text.
import { clock, ease, position, seg, settled } from './timeline.js';
import { layer, paper } from './ink.js';
import { createCity, tally } from './city.js';
import { createCountry } from './country.js';
import { createCounty } from './county.js';
import { createMistakes } from './mistakes.js';
import { createNeedle } from './needle.js';
import { createPair } from './pair.js';
import { createRoad } from './road.js';

const load = async (file) => {
  const res = await fetch(`data/story/${file}`);
  if (!res.ok) throw new Error(`${file} HTTP ${res.status}`);
  return file.endsWith('.json') ? res.json() : res.arrayBuffer();
};

export async function startStory(root, summary) {
  const canvas = root.querySelector('canvas'), cx = canvas.getContext('2d');
  const steps = [...root.querySelectorAll('.step')], captions = steps.map((s) => s.querySelector('.caption'));
  const at = clock(steps.map((s) => s.dataset.step));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const [home, us, dots, flips, counties] = await Promise.all([
    load('birmingham.json'), load('us.json'), load('dots.bin'), load('flips.json'), load('counties.json'),
    document.fonts.load("20px 'Goudy Bookletter 1911'"), document.fonts.load("20px 'Nanum Pen Script'"),
  ]);
  const city = createCity(home), country = createCountry(us, dots), road = createRoad(), pair = createPair(city, us.pair);
  // What the parts readers operate need: redraw, and how far through `ms` a moment that began at `t0` is.
  const play = { wake: () => wake(), calm, since: (t0, ms) => (calm.matches ? 1 : seg(performance.now() - t0, 0, ms)) };
  const mistakes = createMistakes(root, home.tracts, summary.fairness, play), needle = createNeedle(root, city, flips, play);
  const county = createCounty(root, country, new Uint16Array(dots), counties, play), toys = [mistakes, needle, county];
  // The count can show other cities. `shown` is the one on stage and `since` when it arrived.
  const towns = new Map([['birmingham', city]]), TOWN_MS = 3200;
  let shown = city, since = -Infinity, wanted = 'birmingham';
  const countLine = (d) => `In ${d.city}, the model flags ${tally(d.tracts, 'CD', true)} of the ${tally(d.tracts, 'CD')} tracts graded C or D. It flags ${tally(d.tracts, 'AB', true)} of the ${tally(d.tracts, 'AB')} graded A or B.`;
  const buttons = [...root.querySelectorAll('[data-town]')], line = root.querySelector('#count-line');
  line.textContent = countLine(home);

  async function visit(slug, replay = true) {
    wanted = slug;
    if (!towns.has(slug)) {
      try { const next = createCity(await load(`${slug}.json`)); next.layout(view); towns.set(slug, next); } catch (e) {
        console.warn(`${slug} unavailable:`, e);
        if (wanted === slug) line.textContent = 'That city could not load. Please try again.';
        return;
      }
    }
    if (wanted !== slug) return; // a later click won
    shown = towns.get(slug); since = replay ? performance.now() : -Infinity; line.textContent = countLine(shown.data);
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.town === slug)));
    wake();
  }
  buttons.forEach((b) => b.addEventListener('click', () => visit(b.dataset.town)));

  root.querySelector('#flag-count').textContent = us.flagged.toLocaleString('en-US');
  root.querySelector('#real-count').textContent = us.actual.toLocaleString('en-US');

  let view, sheet, finale, cur = 0, running = false;

  function layout() {
    const W = root.clientWidth, screen = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2), phone = W <= 820;
    const H = phone ? Math.max(260, canvas.parentNode.clientHeight) : screen; // phones give the picture the top of the screen
    const R = phone ? { x: 8, y: 36, w: W - 16, h: H - 50 } : { x: W * 0.38, y: 34, w: W * 0.58, h: H - 92 };
    view = { W, H, screen, dpr, phone, R }; settle();
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    sheet = paper(view); finale = layer(view); for (const scene of [...towns.values(), country, road, pair, ...toys]) scene.layout(view);
  }

  // A phone caption taller than the space under the picture scrolls on until its last line shows, then waits.
  function settle() {
    for (const c of captions) c.style.setProperty('--rest', view.phone ? `${Math.min(view.H, view.screen - c.offsetHeight)}px` : '0px');
  }

  // Lay fresh paper over the last scene, so the next one starts on a clean sheet.
  function cover(a) { cx.globalAlpha = Math.min(1, a); cx.drawImage(sheet, 0, 0, view.W, view.H); }

  function render(p) {
    const t = at(p), { W, H, dpr } = view;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.globalAlpha = 1; cx.drawImage(sheet, 0, 0, W, H);
    const nation = t('nation', 0.05, 0.5);
    const dive = t('holc', 0.05, 0.75), met = t('pair', 0, 0.4), opened = t('tracts', 0, 0.35);
    if (met < 1) road.draw(cx, { walk: t('road', 0.02, 1) * 0.94 + t('health', 0, 0.35) * 0.06, people: t('people', 0.02, 0.8) });
    if (met > 0) cover(met / 0.4);
    if (met > 0 && opened < 1) pair.draw(cx, seg(met, 0.2, 1), t('pair', 0.2, 0.38));
    if (opened > 0) cover(opened / 0.2);
    cx.globalAlpha = 1;
    if (opened <= 0) return;
    if (dive <= 0) country.draw(cx, { open: opened, dots: t('tracts', 0.2, 0.7), only: t('predicted', 0.05, 0.4) });
    else if (dive < 1) country.dive(cx, 'birmingham', dive, city.frame(), city.base());
    else if (nation < 0.3) {
      // A newly chosen city shows its map for a moment, then lifts off into the count.
      const age = calm.matches ? 1 : seg(performance.now() - since, 0, TOWN_MS), fly = Math.min(t('count', 0.02, 0.65), seg(age, 0.35, 1));
      const replay = shown !== city || age < 1;
      (replay ? shown : city).draw(cx, {
        sheet: 1, A: t('grades', 0.03, 0.25), B: t('grades', 0.22, 0.4), C: t('grades', 0.35, 0.55), D: t('gradeD', 0.05, 0.65),
        quiet: 1 - 0.5 * t('overlay', 0, 0.2) + 0.28 * t('overlay', 0.22, 0.38), stamp: t('overlay', 0.22, 0.58), fly,
      });
      cx.globalAlpha = 1 - t('overlay', 0, 0.15); pair.pins(cx, t('shaped', 0.15, 0.55)); cx.globalAlpha = 1;
    }
    const alarms = t('alarms', 0, 0.75), missed = t('missed', 0, 0.75), flip = t('flips', 0, 0.2), local = t('county', 0, 0.2), lesson = t('lesson', 0, 0.35);
    if (nation > 0 && alarms < 0.15) { cover(nation / 0.3); city.drawNation(cx, summary.holc.rates, ease(nation)); }
    if (missed > 0) mistakes.reveal(); // for a reader who scrolled past the question
    if (alarms > 0 && flip < 1) { cover(alarms / 0.15); cx.globalAlpha = 1; mistakes.draw(cx, { alarms, missed }); }
    if (flip > 0 && local < 1) { cover(flip * 2); cx.globalAlpha = seg(flip, 0.5, 1); needle.draw(cx); }
    if (local > 0 && lesson < 1) { cover(local * 2); cx.globalAlpha = seg(local, 0.5, 1); county.draw(cx, seg(local, 0.5, 1)); }
    if (lesson > 0) { // back to the map the story is about
      cover(lesson / 0.5); const [c, x] = finale; x.clearRect(0, 0, W, H); city.draw(x, { sheet: 1, A: 1, B: 1, C: 1, D: 1, quiet: 0.78, stamp: 1, fly: 0 });
      cx.globalAlpha = seg(lesson, 0.4, 1); cx.drawImage(c, 0, 0, W, H);
    }
    cx.globalAlpha = 1;
  }

  function target() {
    const marks = view.phone ? steps : captions.map((c, i) => (steps[i].matches('.held') ? steps[i] : c)); // held captions stay put, and a phone caption sits at the top of its step until it parks
    const tops = marks.map((el) => el.getBoundingClientRect().top), box = root.getBoundingClientRect();
    const p = position(tops, view.screen * (view.phone ? 0.92 : 0.8), box.bottom, view.screen, -box.top);
    return calm.matches ? settled(p, steps.length) : p;
  }
  function frame() {
    const goal = target();
    if (shown !== city && at(goal)('count') <= 0) visit('birmingham', false); // the story before the count is Birmingham's
    cur = calm.matches || Math.abs(goal - cur) < 0.0015 ? goal : cur + (goal - cur) * 0.16;
    render(cur);
    if (cur !== goal || toys.some((s) => s.busy()) || performance.now() - since < TOWN_MS) requestAnimationFrame(frame); else running = false;
  }
  const wake = () => { if (!running) { running = true; requestAnimationFrame(frame); } };

  layout(); cur = target(); render(cur); root.classList.add('drawn');
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', () => {
    // Phone browsers resize the window when their toolbar slides away; that is no reason to redraw.
    if (view.phone && root.clientWidth === view.W && Math.abs(window.innerHeight - view.screen) < 120) return;
    layout(); wake();
  });
  calm.addEventListener('change', wake);
  const grown = new ResizeObserver(settle); captions.forEach((c) => grown.observe(c)); // the count line changes length with the city
  return { render, steps };
}
