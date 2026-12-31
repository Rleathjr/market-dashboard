// ui.js: helpers every screen shares. Text and number formats, safe links, browser storage, math typesetting,
// heat colors, and the SVG building blocks the charts are made of. No market data or model code here.

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = x => typeof x === 'number' && isFinite(x);

// Number formats. pct takes a number already in percent; pp takes a decimal (0.07 → "+7.0%").
const pct = (x, d = 2) => num(x) ? (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(Math.abs(x) >= 100 ? 0 : d) + '%' : '–';
const pp = (x, d = 1) => pct(x * 100, d);
const q1 = (x, d = 1) => (+x).toFixed(d);
const pc = (x, d = 0) => q1(x * 100, d) + '%';                      // an unsigned share: 0.26 → "26%"
// Dollar amounts are rounded to four figures, since a simulation is no more exact than that: $10,740, $107,400, $1.074M.
const usd = x => {
  const size = Math.abs(x), unit = size >= 1e4 ? 10 ** (Math.floor(Math.log10(size)) - 3) : 1, r = Math.round(size / unit) * unit, sign = x < 0 && r ? '−$' : '$';
  return r >= 1e9 ? sign + +(r / 1e9).toFixed(3) + 'B' : r >= 1e6 ? sign + +(r / 1e6).toFixed(3) + 'M' : sign + r.toLocaleString('en-US');
};
const usdShort = x => { const v = Math.round(Math.abs(x)); return (x < 0 && v ? '−$' : '$') + (v >= 1e9 ? +(v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? +(v / 1e6).toFixed(2) + 'M' : v >= 1e4 ? +(v / 1e3).toFixed(1) + 'k' : v.toLocaleString('en-US')); };   // for chart labels
const niceStep = x => { const p = 10 ** Math.floor(Math.log10(x)); return [1, 2, 2.5, 5, 10].find(k => k * p >= x * 0.999) * p; };      // the next round number at or above x
const signed = (x, d = 1) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d);

// The number inside a reading's text. A range such as "4.00–4.25%" gives its middle.
const numberIn = t => { const a = String(t).replace(/,/g, '').match(/\d+\.?\d*/g); return a ? a.length > 1 ? (+a[0] + +a[1]) / 2 : +a[0] : NaN; };
const https = u => /^https:\/\//.test(u || '');
const link = (u, t) => https(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);

// Browser storage can be missing or refuse writes, so every use is guarded.
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage is a convenience only */ } },
  json(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : d; } catch { return d; } }
};

const day = (t = Date.now()) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const when = t => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const reducedMotion = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

// Typeset a formula so that it fits its box. Tried in order: on one line; stacked at each \qquad; stacked at each
// \BR as well (a break point that is invisible when not needed); then in smaller type, never below 13px.
function tex(s, el) {
  const draw = src => { try { katex.render(src, el, { displayMode: true, throwOnError: false, trust: false }); } catch { el.textContent = src; } };
  const stack = parts => '\\begin{gathered}' + parts.join('\\\\[8pt]') + '\\end{gathered}';
  const box = () => el.querySelector('.katex-display') || el, fits = () => box().scrollWidth <= box().clientWidth + 1;
  const plain = s.split('\\BR').join('');
  el.style.fontSize = '';
  draw(plain);
  if (fits()) return;
  if (plain.includes('\\qquad')) { draw(stack(plain.split('\\qquad'))); if (fits()) return; }
  if (s.includes('\\BR')) { draw(stack(s.split(/\\qquad|\\BR/))); if (fits()) return; }
  const size = parseFloat(getComputedStyle(el.querySelector('.katex') || el).fontSize) || 17;
  const ratio = Math.max(13 / size, box().clientWidth / box().scrollWidth * 0.98);
  if (ratio < 1) el.style.fontSize = Math.floor(ratio * 100) + '%';
}

// Some phones draw HTML text larger than a page asks for, through a system or app text-size setting. This returns
// that enlargement for text inside `host`: 1.25 means 25% larger, 1 means none. Text on a canvas is never enlarged,
// so the same letters measured there are the yardstick.
function textScale(host = document.body) {
  try {
    const letters = 'mmmmmmmmmmmmmmmmmmmm', probe = document.createElement('span');
    probe.textContent = letters;
    probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;white-space:nowrap;letter-spacing:0;font:normal 40px/1 monospace';
    host.append(probe);
    const drawn = probe.getBoundingClientRect().width;
    probe.remove();
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = 'normal 40px monospace';
    const k = drawn / pen.measureText(letters).width;
    return isFinite(k) && k > 1.03 && k < 3 ? k : 1;
  } catch { return 1; }
}

// Set a control's value unless the person is using it right now.
const setIf = (id, v) => { const e = $(id); if (e && document.activeElement !== e) e.value = v; };

// Heat color: blue for a rise, red for a fall, stronger as the move nears `cap`.
function fill(x, cap) {
  if (!num(x)) return 'background:var(--mid)';
  const k = Math.min(1, Math.abs(x) / cap) * 100;
  return `background:color-mix(in srgb,var(--${x < 0 ? 'dn' : 'up'}) ${k.toFixed(0)}%,var(--mid))`;
}
const arrow = x => !num(x) || !x ? '' : x > 0 ? '▲ ' : '▼ ';
const chg = x => num(x) ? arrow(x) + pct(Math.abs(x)).replace('+', '') : '–';

// A slider row: label on the left, live value on the right, the slider underneath.
const sliderRow = (id, label, note, min, max, step, value) =>
  `<div class="lv"><label for="${id}"><b>${label}</b>${note ? `<span class="note">${note}</span>` : ''}</label><b class="num" id="${id}v"></b>` +
  `<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"></div>`;

// A labeled bar: name and value on one line, the bar underneath. `tick` marks a comparison value (both in 0–100).
const barRow = (label, value, width, { tick = null, color = 'var(--up)', note = '' } = {}) =>
  `<div class="bar2"><div class="row between"><span>${label}</span><b class="num">${value}</b></div>` +
  `<div class="dvb"><i style="left:0;width:${Math.max(0, Math.min(100, width)).toFixed(1)}%;background:${color}"></i>` +
  (tick == null ? '' : `<u style="left:${Math.max(0, Math.min(100, tick)).toFixed(1)}%"></u>`) + `</div>${note ? `<span class="note">${note}</span>` : ''}</div>`;

// Icons for the four kinds of year, keyed by the kind's id in REG. Drawn in a 44 by 44 box in the current text color.
const YEAR_ICON = (() => {
  const sun = '<circle cx="22" cy="22" r="9" fill="currentColor"/>', cloud = '<path d="M12 26a7 7 0 0 1 1-14 10 10 0 0 1 19 2 6 6 0 0 1 1 12z" fill="currentColor"/>';
  return {
    gold: sun + '<path d="M22 5v5M22 34v5M5 22h5M34 22h5M10 10l3.5 3.5M30.5 30.5l3.5 3.5M34 10l-3.5 3.5M13.5 30.5L10 34" stroke="currentColor" stroke-width="3"/>',
    hot: '<path d="M22 5c2 8 11 11 11 21a11 11 0 0 1-22 0c0-5 3-7 4-11 2 2 3 4 3 6 3-4 5-9 4-16z" fill="currentColor"/><path d="M22 23c1 4 5 5 5 9a5 5 0 0 1-10 0c0-4 4-5 5-9z" fill="var(--card)"/>',
    stag: cloud + '<path d="M8 33h22M14 39h22" stroke="currentColor" stroke-width="3.5"/>',
    rec: cloud + '<path d="M14 32l-2 6M22 32l-2 6M30 32l-2 6" stroke="currentColor" stroke-width="3.5"/>'
  };
})();

// ---------- SVG building blocks ----------
const K = { up: 'var(--up)', dn: 'var(--dn)', mid: 'var(--mid)', ink: 'var(--ink)', soft: 'var(--soft)', line: 'var(--line)', plum: 'var(--plum)', deep: 'var(--deep)', sun: 'var(--sun)' };
const G = {
  L: (a, b, c, d, s = K.soft, w = 2, dash = '') => `<line x1="${q1(a)}" y1="${q1(b)}" x2="${q1(c)}" y2="${q1(d)}" stroke="${s}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`,
  R: (x, y, w, h, f, o = 1) => `<rect x="${q1(x)}" y="${q1(y)}" width="${q1(Math.max(0, w))}" height="${q1(Math.max(0, h))}" fill="${f}" opacity="${o}"/>`,
  C: (x, y, r, f, o = 1) => `<circle cx="${q1(x)}" cy="${q1(y)}" r="${q1(r)}" fill="${f}" opacity="${o}"/>`,
  T: (x, y, s, a = 'middle', b = 600, f = K.ink) => `<text x="${q1(x)}" y="${q1(y)}" text-anchor="${a}" font-weight="${b}" fill="${f}">${s}</text>`,
  P: (p, s = K.deep, w = 3, f = 'none', o = 1) => `<path d="M${p.map(a => q1(a[0]) + ' ' + q1(a[1])).join('L')}${f !== 'none' ? 'Z' : ''}" fill="${f}" opacity="${o}" stroke="${s}" stroke-width="${w}" stroke-linejoin="miter"/>`
};
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const lg = Math.log2;
const h2 = p => p <= 0 || p >= 1 ? 0 : -(p * lg(p) + (1 - p) * lg(1 - p));   // entropy of a yes/no question, in bits

// Axes for a chart W by H: returns the two scale functions and the SVG for the baseline, axis titles and x labels.
// o.l is the left margin. o.tx lists x labels as [value, text, anchor]; anchor 'start' or 'end' keeps an edge label inside.
function axes(W, H, x0, x1, y0, y1, xLabel, yLabel, o = {}) {
  const l = o.l ?? 14, r = 14, t = 26, b = 44;
  const X = x => l + (W - l - r) * (x - x0) / (x1 - x0), Y = y => t + (H - t - b) * (1 - (y - y0) / (y1 - y0));
  return {
    X, Y, l, r: W - r, top: t, bottom: H - b,
    s: G.L(l, H - b, W - r, H - b, K.soft, 1.5) + G.T(W - r, H - 10, xLabel, 'end', 600, K.soft) + G.T(l, 14, yLabel, 'start', 600, K.soft) +
      (o.tx || []).map(v => G.T(X(v[0]), H - b + 17, v[1], v[2] || 'middle', 600, K.soft)).join('')
  };
}
// Horizontal guide lines with their values in the left margin.
const guides = (A, W, values, fmt = v => v) => values.map(v => G.L(A.l, A.Y(v), W - 14, A.Y(v), K.line, 1.5) + G.T(A.l - 8, A.Y(v) + 4, fmt(v), 'end', 600, K.soft)).join('');
// The drawn size of an SVG element, or null while it is hidden.
const sizeOf = svg => { const W = svg.clientWidth, H = svg.clientHeight; return W && H ? [W, H] : null; };
