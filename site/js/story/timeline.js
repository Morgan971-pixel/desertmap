// Pure scroll arithmetic for the story, shared with the unit tests.
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const seg = (x, a, b) => clamp((x - a) / (b - a));
export const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const lerp = (a, b, t) => a + (b - a) * t;

// Position in the story, counted in steps: 2.4 is 40% of the way through step 2.
// A step starts when its caption crosses `line` and ends when the next one does.
// `tops` are caption tops and `end` is the story's bottom edge, all in viewport pixels.
export function position(tops, line, end, viewH, scrolled) {
  let i = -1;
  while (i + 1 < tops.length && tops[i + 1] <= line) i++;
  if (i <= 0) { // step 0 is on screen at the top of the page, so it counts from the first scroll
    const travel = (tops.length > 1 ? tops[1] : end) + scrolled - line;
    return travel > 0 ? clamp(scrolled / travel) : 0;
  }
  const last = i === tops.length - 1;
  const span = last ? line - tops[i] + Math.max(0, end - viewH) : tops[i + 1] - tops[i];
  return i + (span > 0 ? clamp((line - tops[i]) / span) : 1);
}

// Reduced motion shows each step's finished picture instead of the movement into it.
export const settled = (p, count) => Math.min(Math.floor(p), count - 1) + 0.999;

// at('count', .2, .8): how far the story is between 20% and 80% of the 'count' step.
export function clock(names) {
  const index = new Map(names.map((n, i) => [n, i]));
  return (p) => (name, a = 0, b = 1) => {
    if (!index.has(name)) throw new Error(`unknown story step: ${name}`);
    return seg(p, index.get(name) + a, index.get(name) + b);
  };
}
