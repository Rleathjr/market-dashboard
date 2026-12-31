// viz.js: one interactive picture per Learn topic. VIZ[i] belongs to TOPICS[i].
// Each entry has a slider (lab, min, max, step, v: starting value, f: how to print the value) and a draw function
// d(width, height, value) that returns [the SVG markup, a sentence that reads the picture aloud].
// The SVG helpers (G, K, axes, range, q1, pc, lg, h2) come from ui.js.
const VIZ = [
  {
    lab: 'Odds Of The Favorite Outcome',
    min: 0.25,
    max: 0.97,
    step: 0.01,
    v: 0.35,
    f: x => pc(x),
    d(W, H, p) {
      const a = [p, (1 - p) / 3, (1 - p) / 3, (1 - p) / 3],
        A = axes(W, H, 0, 1, 0, 6.8, 'Probability (width)', 'Surprise in bits (height)');
      let x = 0,
        s = A.s;
      a.forEach((q, i) => {
        const h = -lg(q);
        s += G.R(A.X(x) + 1, A.Y(h), A.X(x + q) - A.X(x) - 2, A.Y(0) - A.Y(h), i ? K.up : K.sun);
        if (A.X(x + q) - A.X(x) > 34) s += G.T(A.X(x + q / 2), A.Y(h) - 6, q1(h, 1));
        x += q;
      });
      const e = -a.reduce((t, q) => t + q * lg(q), 0);
      return [
        s,
        `Each block is one outcome. Its area is odds times surprise. Add the four areas and you get the entropy: ${q1(e, 2)} bits. Make one outcome likely and the total area shrinks.`,
      ];
    },
  },
  {
    lab: 'What You Believed (Q)',
    min: 0.03,
    max: 0.95,
    step: 0.01,
    v: 0.6,
    f: x => pc(x),
    d(W, H, q) {
      const p = 0.26,
        A = axes(W, H, 0, 1, 0, 2.4, 'Chance of a recession', 'Bits', {
          tx: [[p, 'Truth 26%'], ...(Math.abs(q - p) > 0.22 ? [[q, 'Belief ' + pc(q)]] : [])],
        }),
        t = x => h2(q) + lg((1 - q) / q) * (x - q),
        ln = range(0, 1, 60)
          .filter(x => t(x) >= 0 && t(x) <= 2.4)
          .map(x => [A.X(x), A.Y(t(x))]);
      const top = Math.min(2.4, t(p));
      return [
        A.s +
          G.P(
            range(0, 1, 80).map(x => [A.X(x), A.Y(h2(x))]),
            K.up,
            4,
          ) +
          G.P(ln, K.plum, 2.5) +
          G.L(A.X(p), A.Y(h2(p)), A.X(p), A.Y(top), K.dn, 8) +
          G.C(A.X(q), A.Y(h2(q)), 6, K.plum) +
          G.C(A.X(p), A.Y(h2(p)), 6, K.deep),
        `The curve is the least surprise possible at each truth. The straight line is what you suffer by planning around ${pc(q)}. The thick gap between them at the truth is the divergence: ${q1(t(p) - h2(p), 3)} bits. It closes only when belief meets truth.`,
      ];
    },
  },
  {
    lab: 'Chance Of Winning',
    min: 0.51,
    max: 0.8,
    step: 0.01,
    v: 0.6,
    f: x => pc(x),
    d(W, H, p) {
      const g = f => p * lg(1 + f) + (1 - p) * lg(1 - f),
        fs = 2 * p - 1,
        m = Math.max(0.05, g(fs) * 1.35),
        A = axes(W, H, 0, 0.98, -m * 1.2, m, 'Share of money bet', 'Growth per bet', { tx: [[fs, 'Best ' + pc(fs)]] }),
        pt = range(0, 0.97, 120).filter(f => g(f) >= -m * 1.2);
      let z = fs;
      while (z < 0.97 && g(z) > 0) z += 0.002;
      return [
        A.s +
          G.R(A.X(z), A.Y(m), A.X(0.98) - A.X(z), A.Y(-m * 1.2) - A.Y(m), K.dn, 0.25) +
          G.L(A.X(0), A.Y(0), A.X(0.98), A.Y(0), K.soft, 1.5, '4 4') +
          G.P(
            pt.map(f => [A.X(f), A.Y(g(f))]),
            K.deep,
            4,
          ) +
          G.L(A.X(fs), A.Y(g(fs)), A.X(fs), A.Y(-m * 1.2), K.plum, 2, '4 4') +
          G.C(A.X(fs), A.Y(g(fs)), 8, K.plum),
        `Growth is a hill. The peak sits at ${pc(fs)}. Past about ${pc(z)}, in the shaded zone, you go broke slowly even though each bet favors you.`,
      ];
    },
  },
  {
    lab: 'Starting Odds Of A Recession',
    min: 0.02,
    max: 0.8,
    step: 0.01,
    v: 0.26,
    f: x => pc(x),
    d(W, H, p) {
      const S = Math.min(H - 50, W * 0.62),
        x = (W - S) / 2,
        y = 16,
        a = p * S,
        post = (0.7 * p) / (0.7 * p + 0.2 * (1 - p));
      let s =
        G.R(x, y, a - 1.5, S, K.dn, 0.3) +
        G.R(x + a + 1.5, y, S - a - 1.5, S, K.up, 0.3) +
        G.R(x, y + S * 0.3, a - 1.5, S * 0.7, K.dn) +
        G.R(x + a + 1.5, y + S * 0.8, S - a - 1.5, S * 0.2, K.up);
      s +=
        G.T(x, y + S + 20, 'Recession', 'start') +
        G.T(x + S, y + S + 20, 'No recession', 'end') +
        (a > 60 ? G.T(x + a / 2, y + S * 0.65, 'Flash 70%') : '') +
        (S - a > 90 ? G.T(x + a + (S - a) / 2, y + S * 0.9 + 5, 'Flash 20%') : '');
      return [
        s,
        `The square is every possible year. Solid areas are years when the warning flashed. Recession fills ${pc(post)} of the solid area, so that is the new estimate. Shrink the starting odds and watch false alarms take over. That is the base rate fallacy.`,
      ];
    },
  },
  {
    lab: 'Chance A Calm Month Stays Calm',
    min: 0.5,
    max: 0.98,
    step: 0.01,
    v: 0.9,
    f: x => pc(x),
    d(W, H, p) {
      const q = 0.75,
        sh = (1 - p) / (1 - p + 1 - q);
      let r = 5,
        c = 1,
        s = '';
      const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 20; i++) R();
      const n = 60,
        cols = 20,
        g = Math.min((W - 28) / cols, 24),
        x0 = (W - g * cols) / 2;
      for (let i = 0; i < n; i++) {
        s += G.R(x0 + (i % cols) * g + 1.5, H - 3 * g - 8 + Math.floor(i / cols) * g, g - 3, g - 3, c ? K.up : K.dn);
        c = c ? (R() < p ? 1 : 0) : R() < q ? 0 : 1;
      }
      const cy = (H - 3 * g - 20) / 2 + 6,
        R1 = 20 + 42 * Math.sqrt(1 - sh),
        R2 = 20 + 42 * Math.sqrt(sh),
        m = Math.min(R1, cy - 6, W * 0.14),
        k = Math.min(R2, cy - 6, W * 0.14),
        a = W * 0.27,
        b = W * 0.73;
      s +=
        G.L(a + m + 6, cy - 10, b - k - 6, cy - 10, K.dn, 1.5 + (1 - p) * 16) +
        G.L(a + m + 6, cy + 10, b - k - 6, cy + 10, K.up, 1.5 + (1 - q) * 16) +
        G.C(a, cy, m, K.up) +
        G.C(b, cy, k, K.dn) +
        G.T(a, cy + 5, 'Calm') +
        G.T(b, cy + 5, 'Stress') +
        G.T(W / 2, cy - 22, pc(1 - p) + ' →') +
        G.T(W / 2, cy + 32, '← ' + pc(1 - q));
      return [
        s,
        `Circles show the share of time spent in each mood, and the lines show how often it flips. Calm lasts ${q1(1 / (1 - p), 0)} months on average. The squares are 60 simulated months, and notice how stress comes in clumps.`,
      ];
    },
  },
  {
    lab: 'Gain, Then An Equal Loss',
    min: 0.05,
    max: 0.7,
    step: 0.01,
    v: 0.4,
    f: x => pc(x),
    d(W, H, x) {
      const S = Math.min((H - 60) / 1.0, (W - 40) / 1.75),
        ox = (W - S * (1 + x)) / 2,
        oy = 30,
        w = S * (1 + x),
        h = S * (1 - x);
      return [
        G.R(ox, oy, S, S, K.mid) +
          G.R(ox, oy + S - h, w, h, K.up, 0.85) +
          `<rect x="${ox}" y="${oy}" width="${S}" height="${S}" fill="none" stroke="${K.soft}" stroke-width="2" stroke-dasharray="4 4" />` +
          G.R(ox, oy, S * x, S * x, K.dn) +
          G.T(ox + w / 2, oy + S - h / 2 + 5, 'What you keep: ' + pc(1 - x * x, 1)) +
          (S * x > 56 ? G.T(ox + (S * x) / 2, oy + (S * x) / 2 + 5, '−' + pc(x * x, 1)) : '') +
          G.T(ox, oy - 10, 'Start: 100% (dashed square)', 'start', 600, K.soft),
        `Gaining ${pc(x)} stretches the square sideways, and losing ${pc(x)} squashes it. The area is always short by exactly the small square, ${pc(x)} × ${pc(x)} = ${pc(x * x, 1)}. Drag grows with the square of the swing.`,
      ];
    },
  },
  {
    lab: 'Average Roll You Were Told',
    min: 1.4,
    max: 5.6,
    step: 0.1,
    v: 4.5,
    f: x => q1(x, 1),
    d(W, H, m) {
      let lo = -6,
        hi = 6;
      const f = [1, 2, 3, 4, 5, 6],
        pr = l => {
          const w = f.map(i => Math.exp(l * (i - 3.5))),
            s = w.reduce((a, b) => a + b);
          return w.map(x => x / s);
        };
      for (let i = 0; i < 60; i++) {
        const l = (lo + hi) / 2;
        pr(l).reduce((s, x, i) => s + x * f[i], 0) < m ? (lo = l) : (hi = l);
      }
      const p = pr(lo),
        A = axes(W, H, 0.5, 6.5, 0, 0.8, 'Face of the die', 'Probability', { tx: f.map(i => [i, i]) }),
        bw = (A.X(2) - A.X(1)) * 0.74,
        e = -p.reduce((s, x) => s + x * lg(x), 0);
      return [
        A.s +
          p.map((x, i) => G.R(A.X(i + 1) - bw / 2, A.Y(x), bw, A.Y(0) - A.Y(x), K.up) + G.T(A.X(i + 1), A.Y(x) - 6, pc(x))).join('') +
          G.P(
            [
              [A.X(m), A.Y(0) - 2],
              [A.X(m) - 9, A.Y(0) + 14],
              [A.X(m) + 9, A.Y(0) + 14],
            ],
            K.plum,
            0,
            K.plum,
          ),
        `You know only the die’s average. These are the least presumptuous odds that balance at ${q1(m, 1)}, with ${q1(e, 2)} bits of entropy. At 3.5 every face is equal. Elsewhere the bars follow a smooth exponential tilt.`,
      ];
    },
  },
  {
    lab: 'Correlation',
    min: -0.95,
    max: 0.95,
    step: 0.01,
    v: 0.63,
    f: x => q1(x, 2),
    d(W, H, r) {
      const S = Math.min(H - 40, W - 40) / 2,
        cx = W / 2,
        cy = S + 10,
        u = S / 2.7,
        pt = k => range(0, 2 * Math.PI, 90).map(t => [cx + u * k * Math.cos(t), cy - u * k * (r * Math.cos(t) + Math.sqrt(1 - r * r) * Math.sin(t))]),
        w = Math.sqrt(1 - r * r);
      return [
        G.P(pt(2), K.up, 1.5, K.up, 0.35) +
          G.P(pt(1.2), K.up, 1.5, K.up, 0.8) +
          G.L(cx - S, cy, cx + S, cy, K.line, 1.5) +
          G.L(cx, cy - S, cx, cy + S, K.line, 1.5) +
          G.R(cx + u - 6, cy - u, 12, u * 2, K.soft, 0.45) +
          G.R(cx + u - 6, cy - u * (r + w), 12, u * 2 * w, K.plum) +
          G.T(cx + S, cy - 8, 'Industrials', 'end', 600, K.soft) +
          G.T(cx + 8, cy - S + 12, 'Technology', 'start', 600, K.soft),
        `The cloud holds pairs of daily returns. The solid bar is the range left for technology once you know industrials had a good day. It is ${pc(w)} of its full height, worth ${q1(-0.5 * lg(1 - r * r), 2)} bits. The thinner the cloud, the more one tells you about the other.`,
      ];
    },
  },
  {
    lab: 'Size Of The Move (Standard Deviations)',
    min: 2,
    max: 8,
    step: 0.1,
    v: 5,
    f: x => q1(x, 1),
    d(W, H, x) {
      const nt = z => {
          const t = 1 / (1 + (0.3275911 * z) / 1.41421356);
          return t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp((-z * z) / 2);
        },
        ft = z => nt(2) * Math.pow(z / 2, -3),
        A = axes(W, H, 2, 8, -15, -1, 'Size of the move', 'Odds (each line is 1,000 times rarer)', { tx: [2, 4, 6, 8].map(i => [i, i]) }),
        Lg = Math.log10,
        yr = o => {
          const d = 1 / o / 252;
          return d >= 0.7 && d < 1.5
            ? 'about once a year'
            : d < 1
              ? 'about ' + Math.round(1 / d) + ' times a year'
              : d < 1e4
                ? 'once every ' + Math.round(d).toLocaleString('en-US') + ' years'
                : d < 1e6
                  ? 'once every ' + Math.round(d / 1e3) + ' thousand years'
                  : d < 1e9
                    ? 'once every ' + Math.round(d / 1e6) + ' million years'
                    : 'once every ' + Math.round(d / 1e9).toLocaleString('en-US') + ' billion years';
        };
      return [
        A.s +
          [-3, -6, -9, -12].map(v => G.L(A.X(2), A.Y(v), A.X(8), A.Y(v), K.line, 1.5, '')).join('') +
          G.P(
            range(2, 8, 80).map(z => [A.X(z), A.Y(Lg(nt(z)))]),
            K.up,
            4,
          ) +
          G.P(
            range(2, 8, 80).map(z => [A.X(z), A.Y(Lg(ft(z)))]),
            K.dn,
            4,
          ) +
          G.T(A.X(7.9), A.Y(Lg(ft(8))) - 12, 'Real markets', 'end') +
          G.T(A.X(5.2), A.Y(-10.6), 'Bell curve', 'end') +
          G.C(A.X(x), A.Y(Lg(nt(x))), 7, K.deep) +
          G.C(A.X(x), A.Y(Lg(ft(x))), 7, K.plum),
        `A ${q1(x, 1)}-deviation day should come ${yr(nt(x))} under the bell curve, but ${yr(ft(x))} under the cube rule. The two are matched at 2 deviations.`,
      ];
    },
  },
  {
    lab: 'Correlation',
    min: -1,
    max: 1,
    step: 0.01,
    v: -0.32,
    f: x => q1(x, 2),
    d(W, H, r) {
      const th = Math.acos(r),
        a = 0.323,
        b = 0.161,
        u = Math.min((W - 60) / 0.5, (H - 70) / 0.19),
        ox = Math.max(24, (W - u * 0.42) / 2),
        oy = H - 44,
        A = [ox + u * a, oy],
        B = [ox + u * b * Math.cos(th), oy - u * b * Math.sin(th)],
        M = [ox + ((u * (a + b * Math.cos(th))) / 2) * 1, oy - (u * b * Math.sin(th)) / 2],
        sd = Math.sqrt(a * a + b * b + 2 * a * b * r) / 2,
        E = [ox + u * (a + b * Math.cos(th)), oy - u * b * Math.sin(th)];
      return [
        G.P([[ox, oy], A, E, B], K.line, 1.5, K.mid, 0.8) +
          G.L(ox, oy, ...A, K.up, 7) +
          G.L(ox, oy, ...B, K.sun, 7) +
          G.L(ox, oy, ...E, K.line, 2, '4 4') +
          G.L(ox, oy, ...M, K.plum, 7) +
          G.C(ox, oy, 6, K.ink) +
          G.T(A[0], oy + 24, 'Technology 32.3%', 'end') +
          G.T(Math.max(4, Math.min(B[0], W - 120)), B[1] - 14, 'Staples 16.1%', B[0] < 70 ? 'start' : 'middle') +
          G.T(Math.min(M[0] + 12, W - 110), M[1] - 10, 'Mix ' + pc(sd, 1), 'start', 800, K.plum),
        `Treat risk as arrows. Length is volatility, and the angle is correlation: ${Math.round((th * 180) / Math.PI)}° here. The half-and-half mix reaches the middle of the parallelogram. Arrows pointing apart give a short mix, and that is diversification.`,
      ];
    },
  },
  {
    lab: 'Months Ahead',
    min: 1,
    max: 36,
    step: 1,
    v: 16,
    f: x => x + (x == 1 ? ' month' : ' months'),
    d(W, H, T) {
      const s = 6.9,
        A = axes(W, H, 0, 36, -48, 48, 'Months', 'Return (%)'),
        B = k => range(0, 36, 72).map(t => [A.X(t), A.Y(k * s * Math.sqrt(t))]);
      let r = 11,
        o = '';
      const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
      for (let j = 0; j < 14; j++) {
        let x = 0;
        const p = [[A.X(0), A.Y(0)]];
        for (let t = 1; t <= 36; t++) {
          x += s * Math.sqrt(-2 * Math.log(R())) * Math.cos(6.2832 * R());
          p.push([A.X(t), A.Y(Math.max(-48, Math.min(48, x)))]);
        }
        o += G.P(p, K.up, 1.5, 'none', 0.7);
      }
      const y = s * Math.sqrt(T);
      return [
        A.s +
          G.P([...B(1), ...B(-1).reverse()], K.sun, 0, K.sun, 0.35) +
          o +
          G.P(B(1), K.plum, 2.5) +
          G.P(B(-1), K.plum, 2.5) +
          G.L(A.X(T), A.Y(y), A.X(T), A.Y(-y), K.plum, 6),
        `The typical spread after ${T} month${T > 1 ? 's' : ''} is ±${q1(y, 1)}%. At four times the wait it is only twice as wide, so the envelope is a sideways parabola and not a cone.`,
      ];
    },
  },
  {
    lab: 'Your Forecast',
    min: 0,
    max: 1,
    step: 0.01,
    v: 0.85,
    f: x => pc(x),
    d(W, H, p) {
      const S = Math.min(H - 70, (W - 70) / 2),
        y = H - 40,
        x1 = (W / 2 - S) / 2 + 4,
        x2 = W / 2 + (W / 2 - S) / 2 - 4,
        bx = (x, k, c, t) =>
          `<rect x="${x}" y="${y - S}" width="${S}" height="${S}" fill="${K.mid}" />` +
          G.R(x, y - S * k, S * k, S * k, c) +
          G.T(x + S / 2, y - S - 10, t) +
          G.T(x + S / 2, y + 24, 'Penalty ' + q1(k * k, 3));
      return [
        bx(x1, 1 - p, K.up, 'If it happens') + bx(x2, p, K.dn, 'If it doesn’t'),
        `Your miss is the side of the square, and the penalty is its area. Being ${pc(p)} sure costs ${q1((1 - p) ** 2, 3)} if you are right and ${q1(p * p, 3)} if you are wrong. Being twice as far off costs four times as much.`,
      ];
    },
  },
  {
    lab: 'Days Of Data',
    min: 30,
    max: 750,
    step: 10,
    v: 252,
    f: x => x + ' days',
    d(W, H, T) {
      const q = 11 / T,
        a = (1 - Math.sqrt(q)) ** 2,
        b = (1 + Math.sqrt(q)) ** 2,
        A = axes(W, H, 0, 4.8, 0, 1.15, 'Strength of the pattern (eigenvalue)', 'How common in pure noise', {
          tx: [
            [1, 1],
            [2, 2],
            [3, 3],
            [4, 4],
          ],
        }),
        d = x => Math.sqrt(Math.max(0, (b - x) * (x - a))) / (2 * Math.PI * q * x),
        xs = range(a, b, 80),
        m = Math.max(...xs.map(d)),
        ev = [4.4, 1.99, 1.2, 0.88, 0.62, 0.5, 0.41, 0.3, 0.27, 0.23, 0.19],
        n = ev.filter(e => e > b).length;
      return [
        A.s +
          G.P([[A.X(a), A.Y(0)], ...xs.map(x => [A.X(x), A.Y(d(x) / m)]), [A.X(b), A.Y(0)]], K.up, 2, K.up, 0.6) +
          ev.map(e => G.L(A.X(e), A.Y(0), A.X(e), A.Y(e > b ? 0.55 : 0.22), e > b ? K.plum : K.soft, e > b ? 6 : 3)).join('') +
          G.T(A.X(4.4), A.Y(0.62), 'Whole market', W < 500 ? 'end' : 'middle') +
          (b < 1.99 ? G.T(A.X(1.99) + 4, A.Y(0.62), 'Rotation', 'start') : ''),
        `The hill is what luck alone produces with 11 sectors. Bars are the real patterns. ${n === 1 ? 'Only one stands' : n + ' stand'} clear of the hill, whose edge is at ${q1(b, 2)}. Less data makes a wider hill, and real patterns drown in it.`,
      ];
    },
  },
  {
    lab: 'Move Priced In (Basis Points)',
    min: 0,
    max: 25,
    step: 0.25,
    v: 21.25,
    f: x => q1(x, 2),
    d(W, H, v) {
      const p = v / 25,
        l = 50,
        r = W - 50,
        y = H * 0.52,
        x = l + (r - l) * p,
        S = Math.min(64, H * 0.26);
      const a = Math.sqrt(1 - p) * S,
        b = Math.sqrt(p) * S;
      return [
        G.L(l, y, r, y, K.ink, 6) +
          G.R(l - a / 2, y - 4 - a, a, a, K.up) +
          G.R(r - b / 2, y - 4 - b, b, b, K.dn) +
          G.P(
            [
              [x, y + 4],
              [x - 18, y + 44],
              [x + 18, y + 44],
            ],
            K.plum,
            0,
            K.plum,
          ) +
          G.T(l - 36, y - S - 14, 'No hike ' + pc(1 - p), 'start') +
          G.T(r + 36, y - S - 14, 'Hike ' + pc(p), 'end') +
          G.T(l, y + 28, '0') +
          G.T(r, y + 28, '25') +
          G.T(Math.max(70, Math.min(W - 70, x)), y + 66, 'Price ' + q1(v, 2)),
        `Today’s price is the balance point. The weights that keep the beam level are the implied odds. Move the price toward 25 and more weight must sit on the hike.`,
      ];
    },
  },
  {
    lab: 'Curvature (γ)',
    min: 0.4,
    max: 1,
    step: 0.01,
    v: 0.61,
    f: x => q1(x, 2),
    d(W, H, g) {
      const w = p => (p <= 0 ? 0 : p >= 1 ? 1 : p ** g / (p ** g + (1 - p) ** g) ** (1 / g)),
        A = axes(W, H, 0, 1, 0, 1, 'True probability', 'Weight in the mind', {
          tx: [
            [0, '0%', 'start'],
            [0.5, '50%'],
            [1, '100%', 'end'],
          ],
        });
      const line = G.L(A.X(0), A.Y(0), A.X(1), A.Y(1), K.soft, 1.5, '4 4'),
        curve = G.P(
          range(0, 1, 100).map(p => [A.X(p), A.Y(w(p))]),
          K.deep,
          4,
        );
      if (g > 0.995)
        return [A.s + line + curve, 'At γ = 1 the curve is the dashed line, and every chance gets its true weight. Slide left to bend it.'];
      let lo = 0.05,
        hi = 0.95;
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2;
        if (w(m) > m) lo = m;
        else hi = m;
      }
      const cross = (lo + hi) / 2,
        gap = (a, b, n) => {
          const ps = range(a, b, n);
          return [...ps.map(p => [A.X(p), A.Y(w(p))]), ...ps.map(p => [A.X(p), A.Y(p)]).reverse()];
        };
      return [
        A.s +
          G.P(gap(0, cross, 40), 'none', 0, K.sun, 0.7) +
          G.P(gap(cross, 1, 60), 'none', 0, K.dn, 0.45) +
          line +
          curve +
          G.C(A.X(0.01), A.Y(w(0.01)), 6, K.plum) +
          G.C(A.X(0.99), A.Y(w(0.99)), 6, K.plum),
        `A 1% chance is felt as ${pc(w(0.01), 1)}, and a 99% chance as ${pc(w(0.99), 1)}. Yellow marks odds that get too much weight and red those that get too little. The curve crosses the dashed line of perfect judgment near ${pc(cross)}.`,
      ];
    },
  },
  {
    lab: 'Signal Compared With Noise',
    min: 0.25,
    max: 8,
    step: 0.25,
    v: 1,
    f: x => q1(x, 2) + '×',
    d(W, H, snr) {
      // error as a share of the error from ignoring the predictors, so the dashed line always sits at 1
      const R = g => (g < 1 ? g / ((1 - g) * snr) : 1 - 1 / g + 1 / (snr * (g - 1))),
        top = 3,
        A = axes(W, H, 0, 6, 0, top, 'Predictors per data point', 'Forecast error', {
          tx: [
            [1, '1'],
            [2, '2'],
            [4, '4'],
            [6, '6'],
          ],
        });
      const edge = (top * snr) / (1 + top * snr);
      let a = 1.0001,
        b = 1.5;
      for (let i = 0; i < 50; i++) {
        const m = (a + b) / 2;
        if (R(m) > top) a = m;
        else b = m;
      }
      const left = range(0.01, edge, 60).map(g => [A.X(g), A.Y(R(g))]),
        right = range(b, 6, 140).map(g => [A.X(g), A.Y(R(g))]),
        best = snr > 1 ? Math.sqrt(snr) / (Math.sqrt(snr) - 1) : null;
      const s =
        A.s +
        G.R(A.X(1) - 3, A.Y(top), 6, A.Y(0) - A.Y(top), K.dn, 0.6) +
        G.L(A.X(0), A.Y(1), A.X(6), A.Y(1), K.soft, 1.5, '4 4') +
        G.T(A.X(6), A.Y(1) + (snr > 1 ? -8 : 18), 'Error of ignoring the data', 'end', 600, K.soft) +
        G.P(left, K.deep, 4) +
        G.P(right, K.plum, 4) +
        (best && best <= 6 ? G.C(A.X(best), A.Y(R(best)), 8, K.plum) : '');
      const wall = 'The red wall is where the model has exactly as many predictors as data points. ';
      return [
        s,
        wall +
          (best
            ? `With a signal ${q1(snr, 2)} times the noise, the error past the wall is lowest at ${q1(best, 1)} predictors per data point, at ${pc(R(best))} of the do-nothing error.`
            : 'With a signal this weak, the error past the wall never drops below the dashed do-nothing line. More predictors only bring it back toward break-even.'),
      ];
    },
  },
  {
    lab: 'Strength Of The Link (c)',
    min: 0,
    max: 1.5,
    step: 0.05,
    v: 0.5,
    f: x => q1(x, 2),
    d(W, H, c) {
      let r = 9;
      const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647,
        gs = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.2832 * rnd());
      const n = 28,
        x = Array.from({ length: n }, gs),
        e = Array.from({ length: n }, gs),
        echo = x.map((_, t) => (t ? c * x[t - 1] : 0)),
        y = echo.map((v, t) => v + e[t]);
      const X = t => 18 + ((W - 36) * t) / (n - 1),
        mid1 = H * 0.24,
        mid2 = H * 0.68,
        u = H * 0.065,
        cl = v => Math.max(-3.3, Math.min(3.3, v));
      const s =
        G.L(18, mid1, W - 18, mid1, K.line, 1.5) +
        G.L(18, mid2, W - 18, mid2, K.line, 1.5) +
        G.P(
          x.map((v, t) => [X(t), mid1 - u * cl(v)]),
          K.up,
          3.5,
        ) +
        G.P(
          echo.map((v, t) => [X(t), mid2 - u * cl(v)]),
          K.up,
          9,
          'none',
          0.5,
        ) +
        G.P(
          y.map((v, t) => [X(t), mid2 - u * cl(v)]),
          K.plum,
          2.5,
        ) +
        G.T(18, 16, 'X, The Leader', 'start') +
        G.T(18, mid2 - u * 3.3 - 6, 'Y, The Follower', 'start') +
        G.T(W - 18, H - 8, 'Time →', 'end', 600, K.soft);
      return [
        s,
        c
          ? `The pale band is yesterday’s X scaled by ${q1(c, 2)}, and the dark line is Y. The closer Y hugs the band, the more yesterday’s X tells you about today’s Y: ${q1(0.5 * lg(1 + c * c), 3)} bits a step here. Nothing flows the other way.`
          : 'With the link at zero, Y is pure noise. Yesterday’s X says nothing about today’s Y, and no information flows.',
      ];
    },
  },
];

// Put a picture in `box` and return a function that redraws it (after a resize, say).
// It draws VIZ[i] with its slider.
function viz(box, i) {
  const c = VIZ[i],
    id = 'vz';
  box.innerHTML = `<svg class="viz" role="img"></svg><div class="row between" style="flex-wrap:nowrap"><label for="${id}"><b>${c.lab}</b></label><b class="num" id="vzv"></b></div><input type="range" id="${id}" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.v}"><button class="btn" id="vzp" style="margin:4px 0 10px">Play it</button><p class="say2" aria-live="polite"></p>`;
  const s = box.querySelector('svg'),
    t = box.querySelector('.say2'),
    go = () => {
      const W = s.clientWidth,
        H = s.clientHeight;
      if (!W) return;
      const e = box.querySelector('input'),
        r = c.d(W, H, +e.value);
      s.innerHTML = r[0];
      t.textContent = r[1];
      box.querySelector('#vzv').textContent = c.f(+e.value);
      s.setAttribute('aria-label', r[1]);
    };
  const e = box.querySelector('input'),
    b = box.querySelector('#vzp'),
    rest = () => {
      b.textContent = 'Play it';
      t.setAttribute('aria-live', 'polite');
    };
  e.oninput = () => {
    Anim.cancel('learn:play');
    rest();
    go();
  };
  // Sweep the slider from one end of its range to the other and back to where it stood, so the picture shows
  // what the concept does without any dragging.
  b.onclick = () => {
    if (Anim.playing('learn:play')) {
      Anim.cancel('learn:play');
      return rest();
    }
    const home = +e.value,
      stops = [home, c.max, c.min, home],
      legs = stops.slice(1).map((x, k) => Math.abs(x - stops[k])),
      total = legs.reduce((a, x) => a + x, 0) || 1;
    b.textContent = 'Stop';
    t.setAttribute('aria-live', 'off'); // the sentence changes every frame while it plays
    Anim.play(
      'learn:play',
      5200,
      k => {
        let left = k * total,
          leg = 0;
        while (leg < legs.length - 1 && left > legs[leg]) left -= legs[leg++];
        const span = legs[leg] || 1,
          u = Math.min(1, left / span),
          smooth = u * u * (3 - 2 * u);
        e.value = stops[leg] + (stops[leg + 1] - stops[leg]) * smooth;
        go();
      },
      () => {
        e.value = home;
        go();
        rest();
      },
    );
  };
  go();
  return go;
}
