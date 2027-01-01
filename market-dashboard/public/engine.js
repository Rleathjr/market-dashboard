// engine.js: the market model and the math behind each research tool. No page code here.
// Needs mathx.js, data.js and scen.js. Returns are decimals inside the engine (0.07 = 7%) unless a name says percent.
const Engine = (() => {
  const { sum, dot, clamp, LN2 } = MX;
  const NA = AS.length, NSEC = 11, BOND = 11, GOLD = 12, CASH = 13;
  const NS = SC.length, NE = EV.length;
  const FAM = REG.map((_, f) => SC.map((_, i) => i).filter(i => SC[i].f === f));   // scenarios in each kind of year
  const quad = (S, w) => { let v = 0; for (let i = 0; i < w.length; i++) if (w[i]) v += w[i] * dot(S[i], w); return v; };

  // ---------- covariance of the 14 holdings ----------
  // vm scales volatility, cx pulls stock correlations toward 1, bc is the Treasury–stock correlation.
  // Sector volatilities and correlations are measured; everything touching Treasuries, gold or cash is a guess.
  const covCache = new Map();
  function cov(vm, cx, bc) {
    const key = vm + '|' + cx + '|' + bc;
    let S = covCache.get(key);
    if (S) return S;
    const sd = VOL.map((v, k) => v / 100 * (k < GOLD ? vm : 1));
    S = AS.map((_, i) => AS.map((_, j) => {
      const c = i === j ? 1
        : i < NSEC && j < NSEC ? COR[i][j] * (1 - cx) + cx
        : (i === BOND || j === BOND) && Math.min(i, j) < NSEC ? bc
        : 0.1;
      return sd[i] * sd[j] * c;
    }));
    if (covCache.size > 300) covCache.clear();
    covCache.set(key, S);
    return S;
  }
  const regimeCov = f => cov(REG[f].vm, REG[f].cx, REG[f].bc);
  const SECTOR_COV = cov(1, 0, 0).slice(0, NSEC).map(r => r.slice(0, NSEC));   // as measured, no adjustment
  const SECTOR_COR = COR;

  // ---------- long-run returns ----------
  // Stocks: the returns under which holding the whole market is optimal (reverse optimization, Black and Litterman
  // 1992), scaled so the market earns LONGRUN.premium above cash. A sector that moves with the market earns more.
  const MKT = BROAD.map(x => x / sum(BROAD));
  const COV_MKT = SECTOR_COV.map(r => dot(r, MKT));
  const VAR_MKT = dot(MKT, COV_MKT);
  const BETA = COV_MKT.map(c => c / VAR_MKT);                                // each sector's sensitivity to the whole market
  const PREMIA = BETA.map(b => LONGRUN.premium * b);                         // percent above cash at the default premium

  let rates = { cash: LONGRUN.cash, bond: LONGRUN.bond };                    // percent; follow the Fed rate and the 10-year yield
  let memo = { key: '', model: null }, simMemo = { key: '', res: null };
  function setRates(cash, bond) {
    const c = Number.isFinite(cash) ? clamp(cash, 0, 12) : LONGRUN.cash, b = Number.isFinite(bond) ? clamp(bond, 0, 14) : LONGRUN.bond;
    if (c === rates.cash && b === rates.bond) return false;
    rates = { cash: c, bond: b };
    return true;
  }
  const getRates = () => ({ ...rates });
  const premiumOf = P => Number.isFinite(P && P.prem) ? clamp(P.prem, 0, 10) : LONGRUN.premium;
  // Long-run yearly return of each holding, in percent, when the stock market earns `prem` above cash.
  const targets = (prem = LONGRUN.premium) => [...BETA.map(b => rates.cash + prem * b), rates.bond, LONGRUN.gold, rates.cash];

  const leverEffect = levers => {
    const e = new Array(NA).fill(0);
    for (const k in levers) { const L = LEV[k]; if (!L) continue; const x = levers[k] / L.unit; for (let a = 0; a < NA; a++) e[a] += x * L.b[a]; }
    return e;
  };
  function probsFrom(p, sh) {
    const q = new Array(NS).fill(0);
    FAM.forEach((ks, f) => {
      const tot = ks.reduce((t, k) => t + Math.max(0, sh[k]), 0);
      ks.forEach(k => { q[k] = Math.max(0, p[f]) * (tot > 0 ? Math.max(0, sh[k]) / tot : 1 / ks.length); });
    });
    const t = sum(q);
    return t > 0 ? q.map(x => x / t) : q.map(() => 1 / NS);
  }
  // The levers pull returns down on average at the starting odds. EBAR is that average pull, so the starting
  // return of each holding is set to (long-run target − EBAR) and the odds-weighted average lands on the target.
  const Q0 = probsFrom(REG.map(r => r.p), SC.map(s => s.sh));
  const EBAR = (() => { const e = new Array(NA).fill(0); SC.forEach((s, i) => leverEffect(s.l).forEach((x, a) => { e[a] += Q0[i] * x; })); return e; })();
  const startReturns = prem => targets(prem).map((t, a) => t - EBAR[a]);       // percent

  // ---------- sudden events ----------
  // The chance of event j in each scenario, given its overall chance e under the odds q. The ties in EVENT_LINK stay
  // fixed and the level is found so that the average over scenarios is e.
  const NO_TIE = SC.map(() => 0), logistic = x => 1 / (1 + Math.exp(-x));
  function eventIn(j, q, e) {
    const t = EVENT_LINK[EV[j].id];
    if (!t || !(e > 0 && e < 1)) return NO_TIE.map(() => e);
    const a = MX.bisect(x => dot(q, t.map(y => logistic(x + y))) - e, -14, 14, 60);
    return t.map(y => logistic(a + y));
  }

  // ---------- the model for one portfolio state ----------
  // P: { p: odds of each kind of year, sh: share of each scenario within its kind, lv: lever overrides by scenario id,
  //      w: weights in percent, e: event odds in percent, imp: event size against its usual (1 = as listed), prem: stock premium over cash in percent (optional) }
  function model(P) {
    const prem = premiumOf(P);
    const key = JSON.stringify([P.p, P.sh, P.lv, P.w, P.e, P.imp, prem, rates]);
    if (memo.key === key) return memo.model;
    const q = probsFrom(P.p, P.sh), b = startReturns(prem);
    const pos = P.w.map(x => Math.max(0, +x || 0)), wt = sum(pos) || 1, w = pos.map(x => x / wt);
    const lev = SC.map(s => P.lv[s.id] || s.l);
    const R = lev.map(l => leverEffect(l).map((e, a) => Math.max(-75, b[a] + e) / 100));
    const S = lev.map((l, i) => {
      const r = REG[SC[i].f], fear = l.fear || 0;
      return cov(Math.max(0.5, r.vm + fear * 0.03), clamp(r.cx + fear * 0.008, 0, 0.9), r.bc);
    });
    const M = {
      key, prem, q, w, lev, R, S,
      m: R.map(r => dot(w, r)),                                   // the mix's return in each scenario
      s: S.map(Si => Math.sqrt(Math.max(0, quad(Si, w)))),         // and its volatility
      pe: EV.map((e, j) => clamp((P.e[j] ?? e.p) / 100, 0, 1)),
      hits: EV.map((e, j) => e.m.map(x => Math.max(-90, x * (P.imp?.[j] ?? 1)) / 100)),   // each event's hit to each holding
      famP: FAM.map(ks => ks.reduce((t, k) => t + q[k], 0))
    };
    M.pin = M.pe.map((e, j) => eventIn(j, q, e));                 // pin[j][i]: the chance of event j in a year of scenario i
    M.hit = M.hits.map(h => dot(w, h));                           // and to the mix
    M.mean = dot(q, M.m);
    memo = { key, model: M };
    return M;
  }
  // Return and volatility in each scenario for some other set of weights (percent), same scenarios.
  function mixOn(M, weights) {
    const t = sum(weights) || 1, w = weights.map(x => x / t);
    return { w, m: M.R.map(r => dot(w, r)), s: M.S.map(Si => Math.sqrt(Math.max(0, quad(Si, w)))) };
  }

  // ---------- simulation ----------
  // 4,000 paths of monthly returns. Each year draws a scenario from the odds; one month in ten swings 2.2 times as
  // much (fat tails); each event can strike once in the first year, more
  // often in the scenarios it fits. Results are cached until the inputs change.
  // The fan chart needs the spread of values at about twenty points in time, not at every month, so on longer
  // horizons values are kept (and sorted) every second or third month. Every path still runs month by month.
  // An event is drawn with its chance in that year's scenario. A scenario's return already includes the average damage of
  // the events that go with it, so that average is taken back out month by month and events only widen the range.
  const pricedIn = M => NO_TIE.map((_, i) => sum(M.hit.map((h, j) => Math.log(1 + M.pin[j][i] * h))) / 12);
  const PATHS = 4000;
  let buf = new Float64Array(0);
  function simulate(M, years) {
    const key = M.key + '|' + years;
    if (simMemo.key === key) return simMemo.res;
    const T = years * 12, K = PATHS;
    let step = Math.max(1, Math.round(T / 20));
    while (T % step) step--;
    const cols = T / step;
    if (buf.length < (cols + 1) * K) buf = new Float64Array((cols + 1) * K);
    const nz = Math.sqrt(0.9 + 0.1 * 2.2 * 2.2);                   // keeps yearly volatility as stated once fat months are mixed in
    const drift = M.m.map((m, i) => (Math.log(1 + m) - M.s[i] * M.s[i] / 2) / 12);
    const vol = M.s.map(s => s / Math.sqrt(12) / nz);
    const cum = []; let c = 0; M.q.forEach(x => cum.push(c += x));
    const hitLog = M.hit.map(h => Math.log(1 + h));
    const priced = pricedIn(M);
    const add = new Float64Array(13);
    let seed = 7;
    const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    let spare = NaN;
    const gauss = () => {
      if (spare === spare) { const g = spare; spare = NaN; return g; }
      const r = Math.sqrt(-2 * Math.log(1 - rnd())), th = 6.283185307179586 * rnd();
      spare = r * Math.sin(th);
      return r * Math.cos(th);
    };
    const deepLimit = Math.log(0.8);
    let deep = 0;
    for (let k = 0; k < K; k++) {
      add.fill(0);
      let x = 0, peak = 0, worst = 0, sc = 0;
      buf[k] = 100;
      for (let t = 1; t <= T; t++) {
        // the first year's scenarios are dealt out evenly, so their shares match the odds exactly and not just by chance
        if ((t - 1) % 12 === 0) { const u = (t === 1 ? (k + rnd()) / K : rnd()) * c; sc = 0; while (sc < NS - 1 && u > cum[sc]) sc++; }
        if (t === 1) for (let j = 0; j < NE; j++) if (rnd() < M.pin[j][sc]) add[1 + Math.floor(rnd() * 12)] += hitLog[j];
        x += drift[sc] + vol[sc] * gauss() * (rnd() < 0.1 ? 2.2 : 1);
        if (t <= 12) x += add[t] - priced[sc];
        if (x > peak) peak = x; else if (x - peak < worst) worst = x - peak;
        if (t % step === 0) buf[t / step * K + k] = 100 * Math.exp(x);
      }
      if (worst < deepLimit) deep++;
    }
    const fan = [];
    for (let c = 0; c <= cols; c++) {                                   // fan[c] describes month c × step
      const col = buf.subarray(c * K, (c + 1) * K);
      if (c) col.sort();
      fan.push([0.05, 0.25, 0.5, 0.75, 0.95].map(f => MX.quantile(col, f)));
    }
    const term = Float64Array.from(buf.subarray(cols * K, (cols + 1) * K));   // final values, sorted, starting from 100
    let loss = 0; while (loss < K && term[loss] < 100) loss++;
    const res = { T, years, step, fan, term, rough: fan[cols][0], typ: fan[cols][2], great: fan[cols][4], mean: sum(term) / K, lossPct: Math.round(loss / K * 100), deepPct: Math.round(deep / K * 100) };
    simMemo = { key, res };
    return res;
  }

  // One simulated future, month by month, drawn by the same recipe as simulate(). It is for showing a single path
  // on screen: `kinds` is the scenario drawn for each year and `events` the sudden events that struck.
  function samplePath(M, years, seed) {
    const T = years * 12, nz = Math.sqrt(0.9 + 0.1 * 2.2 * 2.2), cum = [];
    let c = 0; M.q.forEach(x => cum.push(c += x));
    let s = seed | 0, spare = NaN;
    const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const gauss = () => {
      if (spare === spare) { const g = spare; spare = NaN; return g; }
      const r = Math.sqrt(-2 * Math.log(1 - rnd())), th = 6.283185307179586 * rnd();
      spare = r * Math.sin(th);
      return r * Math.cos(th);
    };
    const priced = pricedIn(M), add = new Float64Array(13), events = [], kinds = [], v = [100];
    let x = 0, sc = 0;
    for (let t = 1; t <= T; t++) {
      if ((t - 1) % 12 === 0) { const u = rnd() * c; sc = 0; while (sc < NS - 1 && u > cum[sc]) sc++; kinds.push(sc); }
      if (t === 1) for (let j = 0; j < NE; j++) if (rnd() < M.pin[j][sc]) { add[1 + Math.floor(rnd() * 12)] += Math.log(1 + M.hit[j]); events.push(j); }
      x += (Math.log(1 + M.m[sc]) - M.s[sc] * M.s[sc] / 2) / 12 + M.s[sc] / Math.sqrt(12) / nz * gauss() * (rnd() < 0.1 ? 2.2 : 1);
      if (t <= 12) x += add[t] - priced[sc];
      v.push(100 * Math.exp(x));
    }
    return { v, kinds, events };
  }

  // ---------- entropy pooling (Meucci 2008) ----------
  // The odds closest to q, in relative entropy, under which every view holds. A view is { f: value in each scenario,
  // v: the average you believe }. The answer tilts q exponentially: p ∝ q·exp(Σ λ·f). Solved by Newton's method.
  function pool(q, views) {
    const act = []; q.forEach((x, i) => { if (x > 0) act.push(i); });
    const done = (p, lam) => ({ ok: true, p, lam, bits: Math.max(0, MX.klBits(p, q)) });
    if (!views.length) return done(Array.from(q), []);
    const k = views.length, g = [], span = [];
    for (const v of views) {
      let lo = Infinity, hi = -Infinity;
      for (const i of act) { lo = Math.min(lo, v.f[i]); hi = Math.max(hi, v.f[i]); }
      if (!(v.v > lo && v.v < hi)) return { ok: false };
      g.push(act.map(i => (v.f[i] - v.v) / (hi - lo)));
      span.push(hi - lo);
    }
    const lq = act.map(i => Math.log(q[i]));
    const at = lam => {
      const a = lq.map((x, n) => { let s = x; for (let j = 0; j < k; j++) s += lam[j] * g[j][n]; return s; });
      const z = MX.logSumExp(a), p = a.map(x => Math.exp(x - z));
      return { phi: z, p, grad: g.map(gj => dot(p, gj)) };
    };
    let lam = new Array(k).fill(0), st = at(lam);
    for (let it = 0; it < 120; it++) {
      if (Math.max(...st.grad.map(Math.abs)) < 1e-11) break;
      const H = g.map((gj, j) => g.map((gl, l) => { let s = 0; for (let n = 0; n < act.length; n++) s += st.p[n] * gj[n] * gl[n]; return s - st.grad[j] * st.grad[l] + (j === l ? 1e-12 : 0); }));
      const d = MX.solve(H, st.grad.map(x => -x)) || st.grad.map(x => -x), slope = dot(st.grad, d);
      let t = 1, next = null;
      for (let ls = 0; ls < 60; ls++, t /= 2) {
        const cand = lam.map((x, j) => x + t * d[j]), s2 = at(cand);
        if (s2.phi <= st.phi + 1e-4 * t * slope) { next = [cand, s2]; break; }
      }
      if (!next) break;
      [lam, st] = next;
      if (Math.max(...lam.map(Math.abs)) > 1e5) return { ok: false };
    }
    if (Math.max(...st.grad.map(Math.abs)) > 1e-7) return { ok: false };   // the views can't all hold together
    const p = new Array(q.length).fill(0);
    act.forEach((i, n) => { p[i] = st.p[n]; });
    return done(p, lam.map((x, j) => x / span[j]));
  }

  // ---------- robust worst case (Hansen and Sargent 2001) ----------
  // Among all odds within `bits` of q in relative entropy, the ones that make the average of x lowest (dir −1) or
  // highest (dir +1). The answer is again an exponential tilt, p ∝ q·exp(∓θ·x), with θ set by the distance allowed.
  function tilt(q, x, bits, dir = -1) {
    const act = []; q.forEach((v, i) => { if (v > 0) act.push(i); });
    let lo = Infinity, hi = -Infinity;
    for (const i of act) { lo = Math.min(lo, x[i]); hi = Math.max(hi, x[i]); }
    if (!(bits > 0) || hi - lo < 1e-12) return { p: Array.from(q), value: dot(q, x), bits: 0, theta: 0 };
    const z = act.map(i => dir * (x[i] - lo) / (hi - lo));
    const at = th => {
      const a = act.map((i, n) => Math.log(q[i]) + th * z[n]), s = MX.logSumExp(a), p = a.map(v => Math.exp(v - s));
      let kl = 0; p.forEach((v, n) => { if (v > 0) kl += v * Math.log2(v / q[act[n]]); });
      return { p, kl };
    };
    const ext = dir < 0 ? lo : hi, isExt = i => Math.abs(x[i] - ext) < 1e-12;
    let mass = 0; for (const i of act) if (isExt(i)) mass += q[i];
    const cap = -Math.log2(mass);                                   // the distance at which all weight sits on the extreme
    let p, theta = Infinity;
    if (bits >= cap - 1e-9) { p = act.map(i => isExt(i) ? q[i] / mass : 0); bits = cap; }
    else {
      let top = 1; while (at(top).kl < bits && top < 1e7) top *= 2;
      const th = MX.bisect(t => at(t).kl - bits, 0, top, 70);
      p = at(th).p; theta = th / (hi - lo);
    }
    const full = new Array(q.length).fill(0);
    act.forEach((i, n) => { full[i] = p[n]; });
    return { p: full, value: dot(full, x), bits, theta, cap };
  }

  // ---------- probability weighting (Tversky and Kahneman 1992) ----------
  const weightFn = (p, g) => { if (p <= 0) return 0; if (p >= 1) return 1; const a = Math.pow(p, g), b = Math.pow(1 - p, g); return a / Math.pow(a + b, 1 / g); };
  // Cumulative prospect theory over equally likely outcomes. r: returns sorted from worst to best.
  // gamma, delta: how strongly rare gains and rare losses are overweighted (1 = not at all). lambda: loss aversion.
  function cpt(r, { gamma = 0.61, delta = 0.69, lambda = 2.25, alpha = 0.88 } = {}) {
    const n = r.length, pi = new Float64Array(n);
    let V = 0;
    for (let k = 0; k < n; k++) {
      if (r[k] < 0) { pi[k] = weightFn((k + 1) / n, delta) - weightFn(k / n, delta); V -= pi[k] * lambda * Math.pow(-r[k], alpha); }
      else { pi[k] = weightFn((n - k) / n, gamma) - weightFn((n - k - 1) / n, gamma); V += pi[k] * Math.pow(r[k], alpha); }
    }
    return { value: V, ce: V >= 0 ? Math.pow(V, 1 / alpha) : -Math.pow(-V / lambda, 1 / alpha), pi };
  }

  // ---------- growth-optimal sizing (Kelly 1956) ----------
  // Long-run growth rate from holding f times the mix with the rest in cash (borrowing at the cash rate above 1).
  // Each event's average effect on growth: what it takes when it strikes, less what was already priced in.
  const strike = (q, pin, h) => { const l = Math.log(1 + h); let s = 0; for (let i = 0; i < NS; i++) if (q[i] > 0) s += q[i] * (pin[i] * l - Math.log(1 + pin[i] * h)); return s; };
  const strikeSlope = (q, pin, h) => { const l = 1 / (1 + h); let s = 0; for (let i = 0; i < NS; i++) if (q[i] > 0) s += q[i] * (pin[i] * l - pin[i] / (1 + pin[i] * h)); return s; };
  function growthOf(M, f) {
    let g = 0;
    for (let i = 0; i < NS; i++) if (M.q[i] > 0) {
      const c = M.R[i][CASH], b = 1 + c + f * (M.m[i] - c);
      if (b <= 0) return -Infinity;
      g += M.q[i] * (Math.log(b) - f * f * M.s[i] * M.s[i] / 2);
    }
    for (let j = 0; j < NE; j++) {
      const h = f * M.hit[j];
      if (1 + h <= 0) return -Infinity;
      g += strike(M.q, M.pin[j], h);
    }
    return g;
  }
  function kelly(M) {
    let fmax = 4;
    for (let i = 0; i < NS; i++) { const ex = M.m[i] - M.R[i][CASH]; if (M.q[i] > 0 && ex < 0) fmax = Math.min(fmax, 0.98 * (1 + M.R[i][CASH]) / -ex); }
    for (const h of M.hit) if (h < 0) fmax = Math.min(fmax, 0.98 / -h);
    const g0 = growthOf(M, 0);
    // A mix that is all cash grows at the same rate at any size. Report that instead of an arbitrary peak.
    const flat = Math.abs(growthOf(M, 1) - g0) < 1e-12 && Math.abs(growthOf(M, fmax) - g0) < 1e-12;
    const best = flat ? { x: 1 } : MX.goldenMax(f => growthOf(M, f), 0, fmax, 1e-6);
    const fStar = best.x < 0.005 ? 0 : best.x;
    let fCash = null;                                               // beyond this exposure the mix grows more slowly than cash
    if (fStar > 0 && growthOf(M, fmax) < g0) fCash = MX.bisect(f => g0 - growthOf(M, f), fStar, fmax, 60);
    // the textbook one-regime shortcut, for comparison: excess return over variance
    const cash = sum(M.q.map((q, i) => q * M.R[i][CASH]));
    let v = 0; M.q.forEach((q, i) => { v += q * (M.s[i] * M.s[i] + (M.m[i] - M.mean) ** 2); });
    return { flat, fStar, fmax, fCash, g0, g1: growthOf(M, 1), gStar: growthOf(M, fStar), gHalf: growthOf(M, fStar / 2), simple: v > 0 ? (M.mean - cash) / v : 0, excess: M.mean - cash, vol: Math.sqrt(v) };
  }
  // The long-only mix of the 14 holdings that grows fastest under odds q. Projected gradient ascent on a concave function.
  function growthFn(M, q) {
    const Sbar = AS.map(() => new Float64Array(NA));               // odds-weighted covariance, built once
    for (let i = 0; i < NS; i++) if (q[i] > 0) for (let a = 0; a < NA; a++) { const row = M.S[i][a], out = Sbar[a]; for (let b = 0; b < NA; b++) out[b] += q[i] * row[b]; }
    const value = w => {
      let g = 0;
      for (let i = 0; i < NS; i++) if (q[i] > 0) { const b = 1 + dot(w, M.R[i]); if (b <= 0) return -Infinity; g += q[i] * Math.log(b); }
      let v = 0; for (let a = 0; a < NA; a++) if (w[a]) v += w[a] * dot(Sbar[a], w);
      g -= v / 2;
      for (let j = 0; j < NE; j++) { g += strike(q, M.pin[j], dot(w, M.hits[j])); }
      return g;
    };
    const grad = w => {
      const g = new Array(NA).fill(0);
      for (let i = 0; i < NS; i++) if (q[i] > 0) { const k = q[i] / (1 + dot(w, M.R[i])); for (let a = 0; a < NA; a++) g[a] += k * M.R[i][a]; }
      for (let a = 0; a < NA; a++) g[a] -= dot(Sbar[a], w);
      for (let j = 0; j < NE; j++) { const k = strikeSlope(q, M.pin[j], dot(w, M.hits[j])); for (let a = 0; a < NA; a++) g[a] += k * M.hits[j][a]; }
      return g;
    };
    return { value, grad };
  }
  function growthOpt(M, q = M.q, start) {
    const { value, grad } = growthFn(M, q);
    let w = start ? Array.from(start) : new Array(NA).fill(1 / NA), f = value(w), t = 2;
    for (let it = 0; it < 600; it++) {
      const g = grad(w);
      let moved = 0;
      for (let ls = 0; ls < 50; ls++, t /= 2) {
        const cand = MX.projSimplex(w.map((x, a) => x + t * g[a])), fc = value(cand);
        let lin = 0, dist = 0;
        for (let a = 0; a < NA; a++) { lin += g[a] * (cand[a] - w[a]); dist += Math.abs(cand[a] - w[a]); }
        if (fc >= f + 1e-4 * lin) { w = cand; f = fc; moved = dist; t *= 1.8; break; }
      }
      if (moved < 1e-9) break;
    }
    return { w, g: f };
  }

  // ---------- hierarchical risk parity (López de Prado 2016) ----------
  // 1. Turn correlations into distances and join the closest holdings into a tree (single linkage).
  // 2. Line the holdings up in tree order. 3. Split the line in halves, again and again, giving each half risk in
  // inverse proportion to its variance. No matrix is ever inverted.
  function hrp(S) {
    const n = S.length, sd = S.map((r, i) => Math.sqrt(r[i]));
    const d = S.map((r, i) => r.map((v, j) => Math.sqrt(Math.max(0, (1 - v / (sd[i] * sd[j])) / 2))));
    const D = d.map(ri => d.map(rj => { let s = 0; for (let k = 0; k < n; k++) s += (ri[k] - rj[k]) ** 2; return Math.sqrt(s); }));
    const clusters = new Map();
    for (let i = 0; i < n; i++) clusters.set(i, [i]);
    const merges = [];
    let next = n;
    const gap = (A, B) => { let m = Infinity; for (const a of A) for (const b of B) if (D[a][b] < m) m = D[a][b]; return m; };
    while (clusters.size > 1) {
      const ids = [...clusters.keys()];
      let best = [Infinity, 0, 0];
      for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) { const h = gap(clusters.get(ids[x]), clusters.get(ids[y])); if (h < best[0]) best = [h, ids[x], ids[y]]; }
      const [h, a, b] = best;
      merges.push({ id: next, a, b, h });
      clusters.set(next, [...clusters.get(a), ...clusters.get(b)]);
      clusters.delete(a); clusters.delete(b); next++;
    }
    const byId = new Map(merges.map(m => [m.id, m])), order = [];
    (function walk(id) { const m = byId.get(id); if (!m) order.push(id); else { walk(m.a); walk(m.b); } })(next - 1);
    const w = new Array(n).fill(1);
    const clusterVar = items => {
      const iv = items.map(i => 1 / S[i][i]), t = sum(iv);
      let v = 0;
      for (let x = 0; x < items.length; x++) for (let y = 0; y < items.length; y++) v += iv[x] * iv[y] * S[items[x]][items[y]];
      return v / (t * t);
    };
    const splits = [];
    let level = [order];
    while (level.length) {
      const below = [];
      for (const items of level) {
        if (items.length < 2) continue;
        const cut = items.length >> 1, L = items.slice(0, cut), Rt = items.slice(cut), vL = clusterVar(L), vR = clusterVar(Rt), aL = 1 - vL / (vL + vR);
        splits.push({ L, R: Rt, vL, vR, aL });
        L.forEach(i => { w[i] *= aL; }); Rt.forEach(i => { w[i] *= 1 - aL; });
        below.push(L, Rt);
      }
      level = below;
    }
    return { w, order, merges, splits };
  }
  // The dial between ignoring correlations (gamma 0, inverse-variance weights) and trusting them fully (gamma 1,
  // minimum variance): weights ∝ P⁻¹·1 with P = (1−gamma)·diag(S) + gamma·S (Cotton 2024; Wuebben 2026).
  // The model portfolio can't short, so a holding that would go negative is dropped and the rest solved again.
  function bridge(S, gamma) {
    const n = S.length;
    let active = S.map((_, i) => i), x = null, dropped = 0;
    for (let pass = 0; pass < n; pass++) {
      const P = active.map(i => active.map(j => i === j ? S[i][i] : gamma * S[i][j]));
      x = MX.solve(P, active.map(() => 1));
      if (!x) return null;
      let worst = -1;
      x.forEach((v, k) => { if (v < 0 && (worst < 0 || v < x[worst])) worst = k; });
      if (worst < 0) break;
      active = active.filter((_, k) => k !== worst); dropped++;
    }
    const t = sum(x), w = new Array(n).fill(0);
    active.forEach((i, k) => { w[i] = x[k] / t; });
    return { w, dropped };
  }
  const volOf = (S, w) => Math.sqrt(Math.max(0, quad(S, w)));

  // ---------- effective number of bets (Meucci 2009) ----------
  // Split the mix's risk across uncorrelated sources (the principal components of what it holds) and count how
  // evenly it is spread: N = exp(entropy of the risk shares). One source carrying everything gives 1.
  // Only holdings with some weight and some risk take part, so one holding is always one bet and N can never
  // exceed the number of risky holdings. Each source's vector is reported over all 14 holdings, zero where unheld.
  function bets(S, w) {
    const held = [];
    w.forEach((x, i) => { if (Math.abs(x) > 1e-9 && S[i][i] > 1e-14) held.push(i); });
    if (!held.length) return { n: 1, parts: [] };
    const { values, vectors } = MX.eigSym(held.map(i => held.map(j => S[i][j]))), own = held.map(i => w[i]);
    const parts = values.map((l, k) => {
      const e = dot(vectors[k], own), vec = new Array(S.length).fill(0);
      held.forEach((i, n) => { vec[i] = vectors[k][n]; });
      return { share: Math.max(0, l) * e * e, vec };
    });
    const t = sum(parts.map(p => p.share)) || 1;
    parts.forEach(p => { p.share /= t; });
    parts.sort((a, b) => b.share - a.share);
    let h = 0; for (const p of parts) if (p.share > 0) h -= p.share * Math.log(p.share);
    return { n: Math.exp(h), parts };
  }

  // ---------- spurious information ----------
  // Shared information among jointly normal series, in bits: −½·log2 det(correlation matrix).
  function sharedBits(C) { return -sum(MX.eigSym(C).values.map(v => Math.log2(Math.max(v, 1e-300)))) / 2; }
  // How much of that measure is pure sampling noise with N series and T observations. Exact for independent normal
  // observations: it comes from the Wishart law of sample covariances, the same source as Rice (2026).
  function noiseBits(N, T) {
    const n = T - 1, top = MX.digamma(n / 2);
    let b = 0;
    for (let i = 1; i <= N; i++) b += top - MX.digamma((n - i + 1) / 2);
    return b / 2 / LN2;
  }
  // Smallest correlation that stands clear of noise at the given sample size, for `tests` comparisons at once
  // (Fisher's z-transform, with a Bonferroni correction).
  const corrFloor = (T, tests = 1, alpha = 0.05) => Math.tanh(MX.normInv(1 - alpha / (2 * tests)) / Math.sqrt(Math.max(1, T - 3)));

  // ---------- deflated Sharpe ratio (Bailey and López de Prado 2014) ----------
  const EULER = 0.5772156649015329;
  function deflatedSharpe(srYear, years, trials, perYear = 12) {
    const T = Math.max(3, Math.round(years * perYear)), sr = srYear / Math.sqrt(perYear);
    const se = Math.sqrt((1 + sr * sr / 2) / (T - 1));               // sampling error of a Sharpe ratio (Lo 2002), normal returns
    const luck = trials > 1 ? Math.sqrt(1 / (T - 1)) * ((1 - EULER) * MX.normInv(1 - 1 / trials) + EULER * MX.normInv(1 - 1 / (trials * Math.E))) : 0;
    return { psr: MX.normCdf(sr / se), dsr: MX.normCdf((sr - luck) / se), luck: luck * Math.sqrt(perYear), se: se * Math.sqrt(perYear), t: sr * Math.sqrt(T) };
  }
  function yearsNeeded(srYear, trials, level = 0.95) {
    for (let y = 0.5; y <= 100; y += 0.25) if (deflatedSharpe(srYear, y, trials).dsr >= level) return y;
    return null;
  }

  // ---------- value of information (Kelly 1956; Barron and Cover 1988) ----------
  // groups: the possible answers to a question, each a list of scenarios. A signal names the right answer with
  // probability `acc` and otherwise one of the others at random. The value is the extra long-run growth from
  // choosing the mix after hearing the signal, compared with the best mix chosen without it.
  function infoValue(M, groups, acc = 1, baseMix) {
    const live = groups.map(g => g.filter(i => M.q[i] > 0)).filter(g => g.length);
    const A = live.length;
    if (A < 2) return null;
    const PA = live.map(g => sum(g.map(i => M.q[i])));
    const like = (s, a) => A === 1 ? 1 : s === a ? acc : (1 - acc) / (A - 1);
    const base = baseMix || growthOpt(M, M.q, M.w);
    const within = live.map((g, a) => { const q = new Array(NS).fill(0); g.forEach(i => { q[i] = M.q[i] / PA[a]; }); return q; });
    const growthGiven = within.map(q => growthFn(M, q).value);       // growth of any mix when the answer is a
    const plans = [];
    let value = -base.g, bits = 0, right = 0, wrong = 0, pRight = 0, pWrong = 0;
    for (let s = 0; s < A; s++) {
      const Ps = sum(PA.map((p, a) => p * like(s, a)));
      if (!(Ps > 0)) continue;
      const post = new Array(NS).fill(0);
      live.forEach((g, a) => g.forEach(i => { post[i] = M.q[i] * like(s, a) / Ps; }));
      const best = growthOpt(M, post, base.w);
      plans.push({ answer: s, p: Ps, w: best.w, g: best.g });
      value += Ps * best.g;
      for (let a = 0; a < A; a++) {
        const joint = PA[a] * like(s, a);
        if (!(joint > 0)) continue;
        bits += joint * Math.log2(like(s, a) / Ps);
        const gain = growthGiven[a](best.w) - growthGiven[a](base.w);
        if (s === a) { right += joint * gain; pRight += joint; } else { wrong += joint * gain; pWrong += joint; }
      }
    }
    return { value: Math.max(0, value), bits, answers: A, live, plans, whenRight: pRight ? right / pRight : 0, whenWrong: pWrong ? wrong / pWrong : 0, base };
  }

  return {
    NA, NSEC, NS, NE, BOND, GOLD, CASH, FAM, PATHS, MKT, BETA, PREMIA, SECTOR_COV, SECTOR_COR, Q0,
    quad, cov, regimeCov, setRates, getRates, premiumOf, targets, startReturns, probsFrom, leverEffect,
    model, mixOn, simulate, eventIn,
    samplePath, pool, tilt, weightFn, cpt, growthOf, kelly, growthFn, growthOpt, hrp, bridge, volOf, bets,
    sharedBits, noiseBits, corrFloor, deflatedSharpe, yearsNeeded, infoValue
  };
})();
