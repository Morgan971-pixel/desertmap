// charts.js - Plotly chart specs and renderers for the static site.
//
// Design: each chart has a pure spec builder (globalShapSpec, tractShapSpec) that returns a plain { data, layout, config } object and
// touches no DOM, no Plotly, and no browser globals, so this module can be
// imported in Node for unit tests. The two thin renderers at the bottom
// are the only functions that touch the browser; they look up Plotly lazily
// via globalThis at call time, never at module-evaluation time.

const FONT_STACK = "'Sorts Mill Goudy', Georgia, serif";

function baseLayout(narrow) {
  return {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    font: { family: FONT_STACK, color: '#2b2521', size: narrow ? 14 : 15 },
    showlegend: false,
    hoverlabel: {
      bgcolor: '#f8f1e0',
      bordercolor: '#2b2521',
      font: { color: '#2b2521', family: FONT_STACK },
    },
  };
}

function baseConfig() {
  return { displayModeBar: false, responsive: true, staticPlot: false };
}

// Wrap a long label onto at most 2 lines by inserting a <br> at the last
// space at or before maxChars (hard break at maxChars when there is no space).
function wrapLabel(label, maxChars) {
  if (label.length <= maxChars) return label;
  let idx = label.lastIndexOf(' ', maxChars);
  if (idx <= 0) idx = maxChars;
  return label.slice(0, idx).trimEnd() + '<br>' + label.slice(idx).trimStart();
}

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

// Values that round to 0.000 at 3 dp carry no direction, so they get no sign.
const SHAP_EPS = 0.0005;

export function fmtShap(v) {
  if (Math.abs(v) < SHAP_EPS) return '0.000';
  return (v > 0 ? '+' : '-') + Math.abs(v).toFixed(3);
}

function shapColor(v) {
  if (Math.abs(v) < SHAP_EPS) return '#5b4f45';
  return v > 0 ? '#c8503f' : '#3f7f93';
}

export function globalShapSpec(rows, { narrow = false } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('globalShapSpec: rows must be a non-empty array');
  }
  rows.forEach((row, i) => {
    if (!row || typeof row.label !== 'string' || row.label.length === 0) {
      throw new Error('globalShapSpec: row ' + i + ' must have a non-empty string label');
    }
    if (!isFiniteNumber(row.total) || row.total < 0) {
      throw new Error('globalShapSpec: row ' + i + ' must have a finite, non-negative number total');
    }
  });
  const sorted = rows.slice().sort((a, b) => b.total - a.total);
  const totals = sorted.map((r) => r.total);
  const maxTotal = Math.max(...totals);
  if (maxTotal <= 0) {
    throw new Error('globalShapSpec: at least one total must be greater than 0');
  }
  const labels = sorted.map((r) => (narrow ? wrapLabel(r.label, 16) : r.label));
  const colors = totals.map((t) => {
    // Floor of 0.55 keeps the faintest bar at 3:1 non-text contrast on the card.
    const a = Math.round((0.55 + (0.45 * t) / maxTotal) * 1000) / 1000;
    return 'rgba(200,80,63,' + a + ')';
  });
  const data = [{
    type: 'bar',
    orientation: 'h',
    x: totals,
    y: labels,
    marker: { color: colors },
    text: totals.map((t) => (t / 1000).toFixed(1) + 'k'),
    textposition: 'outside',
    textfont: { color: '#5b4f45', size: narrow ? 13 : 14 },
    cliponaxis: false,
    hovertemplate: '%{y}: %{x:,.0f}<extra></extra>',
  }];
  const layout = {
    ...baseLayout(narrow),
    height: narrow ? 460 : 420,
    margin: narrow ? { l: 8, r: 44, t: 8, b: 36 } : { l: 8, r: 60, t: 10, b: 40 },
    xaxis: {
      title: { text: 'Cumulative |SHAP| across all tracts', font: { size: narrow ? 13 : 14, color: '#5b4f45' } },
      showticklabels: false,
      gridcolor: '#d3c4a6',
      zeroline: false,
      range: [0, maxTotal * (narrow ? 1.25 : 1.18)],
      fixedrange: true,
    },
    yaxis: {
      autorange: 'reversed',
      automargin: true,
      tickfont: { size: narrow ? 13 : 15, color: '#2b2521' },
      fixedrange: true,
    },
    bargap: 0.3,
  };
  return { data, layout, config: baseConfig() };
}

export function tractShapSpec(entries, { narrow = false } = {}) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('tractShapSpec: entries must be a non-empty array');
  }
  entries.forEach((entry, i) => {
    if (!entry || typeof entry.label !== 'string' || entry.label.length === 0) {
      throw new Error('tractShapSpec: entry ' + i + ' must have a non-empty string label');
    }
    if (!isFiniteNumber(entry.value)) {
      throw new Error('tractShapSpec: entry ' + i + ' must have a finite number value');
    }
  });
  const values = entries.map((e) => e.value);
  const labels = entries.map((e) => (narrow ? wrapLabel(e.label, 18) : e.label));
  const m = Math.max(...values.map((v) => Math.abs(v))) || 1;
  const allPos = values.every((v) => v >= 0);
  const allNeg = values.every((v) => v <= 0);
  const range = allPos ? [-m * 0.05, m * 1.45]
    : allNeg ? [-m * 1.45, m * 0.05]
    : [-m * 1.45, m * 1.45];
  // Numeric y positions with tick labels, so two entries with the same label
  // stay two bars instead of merging into one category.
  const positions = entries.map((_, i) => i);
  const data = [{
    type: 'bar',
    orientation: 'h',
    x: values,
    y: positions,
    customdata: entries.map((e) => e.label),
    marker: { color: values.map(shapColor) },
    text: values.map(fmtShap),
    textposition: 'outside',
    textfont: { color: '#2b2521', size: narrow ? 13 : 14 },
    cliponaxis: false,
    hovertemplate: '%{customdata}: %{text}<extra></extra>',
  }];
  const layout = {
    ...baseLayout(narrow),
    height: 185,
    margin: narrow ? { l: 4, r: 8, t: 6, b: 34 } : { l: 4, r: 16, t: 8, b: 36 },
    xaxis: {
      title: { text: 'SHAP value', font: { size: 14, color: '#5b4f45' } },
      gridcolor: '#d3c4a6',
      zeroline: false,
      tickfont: { color: '#5b4f45', size: 13 },
      fixedrange: true,
      range,
    },
    yaxis: {
      autorange: 'reversed',
      automargin: true,
      tickmode: 'array',
      tickvals: positions,
      ticktext: labels,
      tickfont: { size: narrow ? 13 : 15, color: '#2b2521' },
      fixedrange: true,
      zeroline: false,
      showgrid: false,
    },
    bargap: 0.35,
    shapes: [{ type: 'line', xref: 'x', yref: 'paper', x0: 0, x1: 0, y0: 0, y1: 1, line: { color: '#2b2521', width: 1 } }],
  };
  return { data, layout, config: baseConfig() };
}

function render(el, build, input) {
  if (!el) throw new Error('chart element missing');
  const Plotly = globalThis.window && globalThis.window.Plotly;
  if (!Plotly || typeof Plotly.newPlot !== 'function') throw new Error('Plotly is not loaded');
  const { data, layout, config } = build(input, { narrow: el.clientWidth > 0 && el.clientWidth < 600 });
  return Plotly.newPlot(el, data, layout, config);
}

export function renderGlobalShap(el, rows) { return render(el, globalShapSpec, rows); }
export function renderTractShap(el, entries) { return render(el, tractShapSpec, entries); }
