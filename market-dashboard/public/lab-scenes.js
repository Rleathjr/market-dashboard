// lab-scenes.js: the Lab's pictures. Each tool shows its answer as a physical thing: water in tanks, a dial, a balance
// scale, piles of bricks, a river, eggs in baskets, a fork in the road, a web, a field of lucky runs.
// A painter takes the SVG element, the numbers to show (v, which Anim.glide moves frame by frame, so the picture
// flows from one state to the next) and the fixed facts it needs for labels (d). It draws nothing while hidden.
const Scene = (() => {
  const txt = (x, y, s, a = 'middle', w = 600, f = K.ink, size = 0) =>
    `<text x="${q1(x)}" y="${q1(y)}" text-anchor="${a}" font-weight="${w}" fill="${f}"${size ? ` style="font-size:${size}px"` : ''}>${s}</text>`;
  const clamp01 = x => Math.max(0, Math.min(1, x));

  // ---------- Entropy Pooling: twelve water tanks, grouped by kind of year ----------
  // v: the odds now (12), then the odds before (12). d: { sel: tank picked out, top: the level that fills a tank }
  function tanks(svg, v, d) {
    const size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, gap = 10, gw = (W - gap * 3) / 4, tw = (gw - 6) / 3, y0 = 8, y1 = H - 72, th = y1 - y0;
    const level = p => y1 - th * clamp01(p / d.top);
    let o = '';
    Engine.FAM.forEach((ks, f) => {
      const gx = f * (gw + gap);
      let now = 0, was = 0;
      ks.forEach((i, k) => {
        const x = gx + k * (tw + 3), p = v[i], q = v[12 + i], yp = level(p), yq = level(q);
        now += p; was += q;
        o += G.R(x, y0, tw, th, K.mid) + G.R(x, yp, tw, y1 - yp, K.up);
        if (p > q + 0.002) o += G.R(x, yp, tw, yq - yp, K.deep);                            // water that arrived
        else if (q > p + 0.002) o += `<rect x="${q1(x + 1)}" y="${q1(yq)}" width="${q1(tw - 2)}" height="${q1(yp - yq)}" fill="none" stroke="${K.soft}" stroke-width="1.5" stroke-dasharray="4 3"/>`;   // water that left
        o += G.L(x - 1, yq, x + tw + 1, yq, K.ink, 2.5);
        if (i === d.sel) o += `<rect x="${q1(x - 1)}" y="${q1(y0 - 1)}" width="${q1(tw + 2)}" height="${q1(th + 2)}" fill="none" stroke="${K.ink}" stroke-width="3"/>`;
        o += `<rect data-tank="${i}" x="${q1(x - 1)}" y="0" width="${q1(tw + 3)}" height="${q1(y1 + 4)}" fill="transparent" style="cursor:pointer"><title>${SC[i].n}</title></rect>`;
      });
      const cx = gx + gw / 2, moved = Math.abs(now - was) >= 0.005;
      o += `<svg x="${q1(cx - 13)}" y="${q1(y1 + 6)}" width="26" height="26" viewBox="0 0 44 44" style="color:var(--ink)">${YEAR_ICON[REG[f].id]}</svg>` +
        txt(cx, y1 + 49, pc(now), 'middle', 800, K.ink, 16) + (moved ? txt(cx, y1 + 66, 'Was ' + pc(was), 'middle', 600, K.soft) : '');
    });
    svg.innerHTML = o;
  }

  // ---------- Robust Worst Case: a dial whose needle swings toward the worst case as doubt grows ----------
  // v: [worst, best, expected, cash] average return in percent. d: { lo, hi }: the ends of the dial
  function dial(svg, v, d) {
    const size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, cx = W / 2, cy = H - 64, r = Math.min(W / 2 - 44, cy - 34);
    const ang = x => Math.PI * (1 - clamp01((x - d.lo) / (d.hi - d.lo)));
    const at = (x, rad) => [cx + rad * Math.cos(ang(x)), cy - rad * Math.sin(ang(x))];
    const arc = (a, b, rad, color, width, o = 1) => {
      const p = at(a, rad), q = at(b, rad);
      return `<path d="M${q1(p[0])} ${q1(p[1])}A${q1(rad)} ${q1(rad)} 0 0 1 ${q1(q[0])} ${q1(q[1])}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${o}"/>`;
    };
    const [worst, best, mean, cash] = v;
    const tick = (x, name, side) => {
      const a = at(x, r - 16), b = at(x, r + 22), c = at(x, r + 30);
      return G.L(a[0], a[1], b[0], b[1], K.ink, 2) + txt(c[0] + (side < 0 ? -4 : 4), c[1] + 2, name, side < 0 ? 'end' : 'start', 700);
    };
    const tip = at(worst, r - 22), fmt = x => (x < 0 ? '−' : x > 0 ? '+' : '') + Math.abs(x).toFixed(0) + '%';
    svg.innerHTML =
      arc(d.lo, d.hi, r + 14, K.mid, 8) + (cash > d.lo ? arc(d.lo, Math.min(cash, d.hi), r + 14, K.dn, 8) : '') +      // outer ring: red where the mix trails cash
      arc(d.lo, d.hi, r, K.mid, 20) + arc(worst, Math.max(best, worst + 0.01), r, K.up, 20) +                         // inner ring: the averages still plausible
      tick(cash, 'Cash', mean >= cash ? -1 : 1) + tick(mean, 'You Expect', mean >= cash ? 1 : -1) +
      G.L(cx, cy, tip[0], tip[1], K.ink, 5) + G.C(cx, cy, 10, K.ink) + G.C(tip[0], tip[1], 5, K.ink) +
      txt(cx - r - 14, cy + 20, fmt(d.lo), 'middle', 600, K.soft) + txt(cx + r + 14, cy + 20, fmt(d.hi), 'middle', 600, K.soft) +
      txt(cx, cy + 34, 'Worst-Case Average', 'middle', 600, K.soft) + txt(cx, cy + 60, pct(worst, 1), 'middle', 800, K.ink, 26);
  }

  // ---------- Probability Weighting: two pies (a rare event, real and felt) and a balance scale (loss against gain) ----------
  // v: [the weight a 1-in-20 event gets in the mind]
  function pies(svg, v) {
    const size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, r = Math.min(58, W / 4 - 18, (H - 62) / 2), cy = r + 6;
    const pie = (cx, share, name, line) => {
      const a = 2 * Math.PI * clamp01(share), x = cx + r * Math.sin(a), y = cy - r * Math.cos(a);
      return G.C(cx, cy, r, K.mid) + `<path d="M${q1(cx)} ${q1(cy)}L${q1(cx)} ${q1(cy - r)}A${q1(r)} ${q1(r)} 0 ${a > Math.PI ? 1 : 0} 1 ${q1(x)} ${q1(y)}Z" fill="${K.dn}" stroke="${K.ink}" stroke-width="1.5"/>` +
        `<circle cx="${q1(cx)}" cy="${q1(cy)}" r="${q1(r)}" fill="none" stroke="${K.ink}" stroke-width="2"/>` + txt(cx, cy + r + 22, name, 'middle', 600, K.soft) + txt(cx, cy + r + 44, line, 'middle', 800, K.ink, 18);
    };
    svg.innerHTML = pie(W / 4, 0.05, 'How Often It Happens', '1 In 20') + pie(W * 3 / 4, v[0], 'How Big It Feels', '1 In ' + Math.max(1, Math.round(1 / Math.max(v[0], 0.001)))) +
      txt(W / 2, cy + 6, '→', 'middle', 800, K.ink, 24);
  }
  // v: [how many times more a loss hurts than an equal gain pleases]
  function balance(svg, v) {
    const size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, cx = W / 2, py = 30, L = Math.min(118, W / 2 - 54), th = Math.min(24, (v[0] - 1) * 8) * Math.PI / 180;
    const dx = L * Math.cos(th), dy = L * Math.sin(th), drop = 38, bw = 92, bh = 40;
    const pan = (x, y, color, label) => G.L(x, y, x, y + drop, K.ink, 2) + G.L(x - bw / 2 - 6, y + drop + bh, x + bw / 2 + 6, y + drop + bh, K.ink, 3) +
      G.R(x - bw / 2, y + drop, bw, bh, color) + txt(x, y + drop + bh / 2 + 5, label, 'middle', 800, K.ink, 15);
    svg.innerHTML = G.L(cx, py, cx, H - 14, K.ink, 4) + G.L(cx - 44, H - 14, cx + 44, H - 14, K.ink, 4) +
      G.L(cx - dx, py + dy, cx + dx, py - dy, K.ink, 5) + G.C(cx, py, 8, K.ink) +
      pan(cx - dx, py + dy, K.dn, 'Lose $100') + pan(cx + dx, py - dy, K.up, 'Gain $100');
  }

  // ---------- Growth-Optimal Sizing: a hill made of money, one pile of bricks per stake size ----------
  // v: [years gone by, then the yearly growth at each stake]. d: { stakes, names, you, g0: cash growth, span: years in full, top: tallest value }
  const brick = top => [500, 1000, 2000, 2500, 5000, 10000, 20000, 50000].find(u => top / u <= 15) || 100000;   // dollars per brick
  function piles(svg, v, d) {
    const size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, l = 46, r = 6, t = 54, b = 46, n = d.stakes.length, years = v[0];
    const worth = g => g > -5 ? 10000 * Math.exp(g * years) : 0, vals = d.stakes.map((_, k) => worth(v[1 + k])), cash = worth(d.g0);
    const unit = brick(d.top);
    const Y = x => H - b - (H - t - b) * x / d.top, slot = (W - l - r) / n, pw = Math.min(46, slot - 8);
    const step = [5000, 10000, 20000, 50000, 100000].find(s => d.top / s <= 4) || 200000;
    let o = '';
    for (let x = step; x <= d.top; x += step) o += G.L(l, Y(x), W - r, Y(x), K.line, 1.5) + txt(l - 6, Y(x) + 5, '$' + x / 1000 + 'k', 'end', 600, K.soft);
    o += G.L(l, Y(0), W - r, Y(0), K.soft, 1.5);
    const best = vals.indexOf(Math.max(...vals)), crest = Y(vals[best]);   // labels sit in one row above the tallest pile
    vals.forEach((x, k) => {
      const cx = l + slot * (k + 0.5), color = k === d.you ? K.plum : k === 0 ? K.soft : v[1 + k] >= d.g0 - 1e-9 ? K.up : K.dn;
      for (let u = 0; u < x; u += unit) {             // one brick per `unit` dollars; the top brick may be part of one
        const top = Math.min(x, u + unit), h = Y(u) - Y(top);
        o += G.R(cx - pw / 2, Y(top) + (h > 3 ? 1 : 0), pw, Math.max(0.5, h - (h > 3 ? 2 : 0)), color);
      }
      o += txt(cx, H - b + 18, d.names[k], 'middle', k === d.you ? 800 : 600, k === d.you ? K.ink : K.soft);
      // "You" and the tallest pile are named. The tallest gives its value too unless it stands next to yours, where the two would touch.
      const tag = k === d.you ? 'You' : k === best && x > cash * 1.001 ? 'Peak' : '', value = k === d.you || Math.abs(k - d.you) > 1;
      if (tag) o += txt(cx, crest - 24, tag, 'middle', 800) + (value ? txt(cx, crest - 7, x >= 1000 ? '$' + (x / 1000).toFixed(x < 99500 ? 1 : 0) + 'k' : '$' + x.toFixed(0), 'middle', 600, K.soft) : '');
    });
    if (vals.some(x => x <= 0)) o += txt(W - r, Y(0) - 10, 'Wiped Out', 'end', 800);
    o += G.L(l, Y(cash), W - r, Y(cash), K.ink, 1.5, '5 4');
    svg.innerHTML = o + txt(W - r, 20, 'Year ' + Math.round(years), 'end', 800, K.ink, 20) + txt(W - r, H - 6, 'Size Of Your Stake', 'end', 600, K.soft);
  }

  // ---------- Hierarchical Risk Parity: a river of money that divides at each fork ----------
  // v: [the 11 weights, then your own 11]. d: { order: sectors from top to bottom, names }
  function river(svg, v, d) {
    const size = sizeOf(svg);
    if (!size) return;
    const [W] = size, n = d.order.length, row = 27, nameW = W < 480 ? 114 : 136, x1 = W - nameW - 56, y = k => 8 + row * k + row / 2;
    const w = i => v[i], yours = i => v[n + i], T = Math.min(118, 23 / Math.max(...d.order.map(w), ...d.order.map(yours), 0.01));
    // the tree: cut the ordered list in two, again and again, as the method does
    const cut = (from, to, depth) => {
      const node = { from, to, depth, sum: 0, yc: 0 };
      for (let k = from; k < to; k++) { node.sum += w(d.order[k]); node.yc += w(d.order[k]) * y(k); }
      node.yc = node.sum > 1e-9 ? node.yc / node.sum : (y(from) + y(to - 1)) / 2;
      if (to - from > 1) { const mid = from + Math.floor((to - from) / 2); node.kids = [cut(from, mid, depth + 1), cut(mid, to, depth + 1)]; }
      else node.yc = y(from);
      return node;
    };
    const root = cut(0, n, 0), depthMax = Math.ceil(Math.log2(n)), xs = k => 10 + (x1 - 10) * k / depthMax;
    let bands = '', flow = '';
    const walk = node => {
      if (!node.kids) return;
      const xa = xs(node.depth);
      let top = node.yc - T * node.sum / 2;
      for (const kid of node.kids) {
        const xb = kid.kids ? xs(kid.depth) : x1, xm = (xa + xb) / 2, h = T * kid.sum, a0 = top, a1 = top + h, b0 = kid.yc - h / 2, b1 = kid.yc + h / 2;
        bands += `<path d="M${q1(xa)} ${q1(a0)}C${q1(xm)} ${q1(a0)} ${q1(xm)} ${q1(b0)} ${q1(xb)} ${q1(b0)}L${q1(xb)} ${q1(b1)}C${q1(xm)} ${q1(b1)} ${q1(xm)} ${q1(a1)} ${q1(xa)} ${q1(a1)}Z" fill="${K.up}"/>`;
        if (h > 5) flow += `<path class="flow" d="M${q1(xa)} ${q1((a0 + a1) / 2)}C${q1(xm)} ${q1((a0 + a1) / 2)} ${q1(xm)} ${q1(kid.yc)} ${q1(xb)} ${q1(kid.yc)}" fill="none" stroke="${K.deep}" stroke-width="2" stroke-dasharray="3 11"/>`;
        top += h;
        walk(kid);
      }
    };
    walk(root);
    svg.innerHTML = G.R(0, root.yc - T * root.sum / 2, 10, T * root.sum, K.up) + bands + flow + d.order.map((i, k) =>
      G.R(x1, y(k) - T * yours(i) / 2, 4, Math.max(1, T * yours(i)), K.ink) + txt(x1 + 12, y(k) + 5, d.names[i], 'start', 600) + txt(W - 2, y(k) + 5, pc(w(i), 1), 'end', 700)).join('');
    svg.style.height = (n * row + 16) + 'px';
  }

  // ---------- Effective Bets: twenty eggs, each 5% of your risk, in the baskets that hold them ----------
  // v: the x and y of each egg. d: { home: the basket of each egg, counts: eggs per basket, shades }
  const EGGS = 20, BASKETS = 5;
  function basketLayout(W, H) {
    const bw = Math.min(66, W / BASKETS - 6), bottom = H - 50, top = bottom - 132;
    const cx = k => W * (k + 0.5) / BASKETS;
    // where the s-th egg of basket k sits: rows of three, filled from the bottom
    const spot = (k, s) => [cx(k) + (s % 3 - 1) * Math.min(19, bw / 3 - 2), bottom - 13 - Math.floor(s / 3) * 18];
    return { bw, bottom, top, cx, spot };
  }
  // Share twenty eggs among the parts in proportion, giving leftovers to the largest remainders.
  function eggCounts(shares) {
    const raw = shares.map(s => s * EGGS), n = raw.map(Math.floor);
    let left = EGGS - MX.sum(n);
    raw.map((x, k) => [x - n[k], k]).sort((a, b) => b[0] - a[0]).forEach(([, k]) => { if (left > 0 && shares[k] > 0) { n[k]++; left--; } });
    return n;
  }
  function eggTargets(svg, counts) {
    const size = sizeOf(svg);
    if (!size) return null;
    const L = basketLayout(size[0], size[1]), pos = [], home = [];
    counts.forEach((c, k) => { for (let s = 0; s < c; s++) { pos.push(...L.spot(k, s)); home.push(k); } });
    return { pos, home };
  }
  function baskets(svg, v, d) {
    const size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, L = basketLayout(W, H);
    let o = '';
    for (let k = 0; k < BASKETS; k++) {
      const x = L.cx(k), used = d.counts[k] > 0, ink = used ? K.ink : K.line, hw = L.bw / 2;
      o += `<path d="M${q1(x - hw)} ${q1(L.top)}L${q1(x - hw + 5)} ${q1(L.bottom)}L${q1(x + hw - 5)} ${q1(L.bottom)}L${q1(x + hw)} ${q1(L.top)}" fill="none" stroke="${ink}" stroke-width="${used ? 3 : 2}" stroke-linejoin="miter"/>`;
      if (used) o += txt(x, L.bottom + 22, pc(d.shares[k]), 'middle', 800, K.ink, 16) + txt(x, L.bottom + 40, k < BASKETS - 1 ? 'Bet ' + (k + 1) : 'The Rest', 'middle', 600, K.soft);
    }
    for (let e = 0; e < d.home.length; e++) o += `<ellipse cx="${q1(v[2 * e])}" cy="${q1(v[2 * e + 1])}" rx="7.5" ry="9" fill="${d.shades[d.home[e]]}" stroke="var(--bg)" stroke-width="1.5"/>`;
    svg.innerHTML = o;
  }

  // ---------- Value Of Information: a fork in the road, and what you would hold down each branch ----------
  // v: for each answer shown [how often it is forecast, stocks, Treasuries, gold, cash], then the same four for no forecast.
  // d: { names: the answers shown, more: how many are not shown }
  const HOLD = [K.up, K.deep, K.sun, K.soft];
  function fork(svg, v, d) {
    const W = svg.clientWidth;
    if (!W) return;
    const n = d.names.length, rowH = 56, x0 = 16, x1 = 74, top = 12, yr = r => top + rowH * r + 24, yBase = top + rowH * n + (d.more ? 22 : 0) + 30, H = yBase + 30;
    const bar = (x, y, w, parts) => { let o = '', at = x; const total = MX.sum(parts) || 1; parts.forEach((p, k) => { const seg = w * p / total; if (seg > 0.5) o += G.R(at, y, Math.max(0, seg - 1), 16, HOLD[k]); at += seg; }); return o; };
    const yMid = (yr(0) + yr(n - 1)) / 2;
    let o = '';
    for (let r = 0; r < n; r++) {
      const p = v[r * 5], y = yr(r), xm = (x0 + x1) / 2, h = Math.max(2, 34 * p);
      o += `<path d="M${x0} ${q1(yMid)}C${xm} ${q1(yMid)} ${xm} ${q1(y)} ${x1} ${q1(y)}" fill="none" stroke="${K.ink}" stroke-width="${q1(h)}" opacity="${r % 2 ? 0.55 : 0.8}"/>` +
        txt(x1 + 8, y - 6, d.names[r], 'start', 700) + txt(W - 2, y - 6, pc(p), 'end', 600, K.soft) + bar(x1 + 8, y + 2, W - x1 - 10, [v[r * 5 + 1], v[r * 5 + 2], v[r * 5 + 3], v[r * 5 + 4]]);
    }
    o += G.C(x0, yMid, 13, K.ink) + txt(x0, yMid + 6, '?', 'middle', 800, 'var(--bg)', 17);
    if (d.more) o += txt(x1 + 8, yr(n - 1) + 42, `And ${d.more} less likely answers`, 'start', 600, K.soft);
    const base = n * 5;
    o += G.L(0, yBase - 24, W, yBase - 24, K.line, 1.5) + txt(0, yBase - 4, 'With No Forecast', 'start', 700) + bar(0, yBase + 4, W, [v[base], v[base + 1], v[base + 2], v[base + 3]]);
    svg.innerHTML = o;
    svg.style.height = H + 'px';
  }

  // ---------- Spurious Information: a web of the links that stand clear of noise ----------
  // v: [the weakest correlation that can be told from zero]. d: { cor: correlations, names }
  function web(svg, v, d) {
    const size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, n = d.names.length, cx = W / 2, cy = H / 2, r = Math.min(W / 2 - 66, H / 2 - 26), floor = v[0];
    const at = (i, rad) => { const a = 2 * Math.PI * i / n - Math.PI / 2; return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)]; };
    let lost = '', kept = '';
    for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) {
      const c = d.cor[i][j], size = Math.abs(c), p = at(i, r), q = at(j, r), on = clamp01((size - floor) / 0.03);
      if (on < 1) lost += `<line x1="${q1(p[0])}" y1="${q1(p[1])}" x2="${q1(q[0])}" y2="${q1(q[1])}" stroke="${K.line}" stroke-width="1" stroke-dasharray="2 4" opacity="${q1(1 - on, 2)}"/>`;
      if (on > 0) kept += `<line x1="${q1(p[0])}" y1="${q1(p[1])}" x2="${q1(q[0])}" y2="${q1(q[1])}" stroke="${c > 0 ? K.up : K.dn}" stroke-width="${q1(1 + 5 * size)}" opacity="${q1(on * (0.45 + 0.55 * size), 2)}"/>`;
    }
    svg.innerHTML = lost + kept + d.names.map((name, i) => {
      const p = at(i, r), t = at(i, r + 12), side = Math.abs(t[0] - cx) < 12 ? 'middle' : t[0] > cx ? 'start' : 'end';
      return G.C(p[0], p[1], 6, K.ink) + txt(t[0], t[1] + (t[1] < cy - r * 0.8 ? -2 : t[1] > cy + r * 0.8 ? 12 : 5), name, side, 600);
    }).join('');
  }
  // Two unrelated series, drawn on as k goes from 0 to 1. d: { a, b: the two paths }
  function strangers(svg, v, d) {
    const size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, n = d.a.length, shown = Math.max(2, Math.round(n * v[0])), lo = Math.min(...d.a, ...d.b), hi = Math.max(...d.a, ...d.b);
    const X = t => 2 + (W - 4) * t / (n - 1), Y = x => 8 + (H - 16) * (1 - (x - lo) / (hi - lo || 1));
    const line = (path, color) => `<path d="M${Array.from(path.subarray(0, shown), (x, t) => q1(X(t)) + ' ' + q1(Y(x))).join('L')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`;
    svg.innerHTML = G.L(0, H - 1, W, H - 1, K.line, 1.5) + line(d.a, K.deep) + line(d.b, K.ink);
  }

  // ---------- Deflated Sharpe Ratio: a field of worthless strategies, the luckiest one, and the record ----------
  // v: [how much of the run has been drawn]. d: { runs: paths drawn in grey, best: the luckiest path, end: where the record ends, years }
  function records(svg, v, d) {
    const size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, l = 48, r = 8, t = 22, b = 30, n = d.best.length, shown = Math.max(2, Math.round(n * v[0]));
    let lo = Math.min(0, ...d.best), hi = Math.max(d.end, ...d.best);
    for (const p of d.runs) for (const x of p) { if (x < lo) lo = x; if (x > hi) hi = x; }
    const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    const X = k => l + (W - l - r) * k / (n - 1), Y = x => t + (H - t - b) * (1 - (x - lo) / (hi - lo));
    const line = (path, color, width, o = 1) => `<path d="M${Array.from(path.subarray(0, shown), (x, k) => q1(X(k)) + ' ' + q1(Y(x))).join('L')}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${o}" stroke-linejoin="round"/>`;
    const step = [10, 20, 50, 100, 200].find(s => (hi - lo) / s <= 5) || 500;
    let o = '';
    for (let x = Math.ceil(lo / step) * step; x <= hi; x += step) o += G.L(l, Y(x), W - r, Y(x), x === 0 ? K.soft : K.line, 1.5) + txt(l - 6, Y(x) + 5, (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x) + '%', 'end', 600, K.soft);
    o += d.runs.map(p => line(p, K.soft, 1, 0.5)).join('') + line(d.best, K.deep, 3.5);
    const k = (shown - 1) / (n - 1), ye = Y(d.end * k), xe = X(shown - 1);
    o += G.L(X(0), Y(0), xe, ye, K.ink, 3.5) + G.C(xe, ye, 5, K.ink) + G.C(xe, Y(d.best[shown - 1]), 5, K.deep);
    svg.innerHTML = o + txt(l, 14, 'Gain Above Cash', 'start', 600, K.soft) + txt(W - r, H - 8, d.years + (d.years === 1 ? ' Year' : ' Years'), 'end', 600, K.soft) + txt(l, H - 8, 'Start', 'start', 600, K.soft);
  }

  return { tanks, dial, pies, balance, piles, brick, river, baskets, eggTargets, eggCounts, fork, web, strangers, records, EGGS, BASKETS, HOLD };
})();
