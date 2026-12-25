// Homerow charts: a small SVG line chart, no libraries.

const NS = 'http://www.w3.org/2000/svg';
const W = 640, H = 170;
const PAD = { l: 36, r: 12, t: 12, b: 24 };

// For each point, the average of y over points in the window ending at it.
export function rollingAverage(points, windowMs) {
  return points.map(p => {
    const inWin = points.filter(q => q.at <= p.at && q.at > p.at - windowMs);
    const avg = inWin.reduce((a, q) => a + q.y, 0) / inWin.length;
    return Math.round(avg * 10) / 10;
  });
}

function el(name, attrs, parent) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent.appendChild(e);
  return e;
}

function niceSteps(lo, hi) {
  const span = hi - lo;
  const raw = span / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 10) / 10);
  return out;
}

// points: [{ at: ms timestamp, y: number }] in time order.
// opts.avg: also draw the 7-day rolling average. opts.unit: label for tooltips.
export function lineChart(svg, points, opts = {}) {
  svg.innerHTML = '';
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.classList.add('chart');
  if (!points.length) return;

  const ys = points.map(p => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (opts.max !== undefined) hi = Math.min(Math.max(hi, lo + 1), opts.max);
  if (hi - lo < 4) { lo -= 2; hi += 2; }
  const padY = (hi - lo) * 0.1;
  lo -= padY; hi += padY;
  if (opts.max !== undefined) hi = Math.min(hi, opts.max);

  const n = points.length;
  const x = i => n === 1 ? (PAD.l + W - PAD.r) / 2 : PAD.l + (i / (n - 1)) * (W - PAD.l - PAD.r);
  const y = v => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);

  // Grid lines with labels.
  for (const v of niceSteps(lo, hi)) {
    el('line', { x1: PAD.l, x2: W - PAD.r, y1: y(v), y2: y(v), class: 'grid' }, svg);
    const t = el('text', { x: PAD.l - 6, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' }, svg);
    t.textContent = v;
  }

  // Date labels at the ends.
  const fmt = at => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const t0 = el('text', { x: PAD.l, y: H - 6, class: 'axis' }, svg);
  t0.textContent = fmt(points[0].at);
  if (n > 1) {
    const t1 = el('text', { x: W - PAD.r, y: H - 6, class: 'axis', 'text-anchor': 'end' }, svg);
    t1.textContent = fmt(points[n - 1].at);
  }

  const path = vals => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  if (n > 1) {
    const base = H - PAD.b;
    el('path', { d: `${path(ys)} L${x(n - 1).toFixed(1)},${base} L${x(0).toFixed(1)},${base} Z`, class: 'area' }, svg);
    el('path', { d: path(ys), class: 'line' }, svg);
  }
  if (opts.avg && n > 1) el('path', { d: path(rollingAverage(points, 7 * 86400000)), class: 'avg' }, svg);

  points.forEach((p, i) => {
    const c = el('circle', { cx: x(i), cy: y(p.y), r: n > 60 ? 2 : 3.5, class: 'dot' }, svg);
    const title = document.createElementNS(NS, 'title');
    title.textContent = `${new Date(p.at).toLocaleString()}: ${p.y}${opts.unit || ''}`;
    c.appendChild(title);
  });
}
