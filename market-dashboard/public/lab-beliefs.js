// lab-beliefs.js: three Lab tools about the odds themselves.
//   pool   Entropy Pooling: state a view, get the smallest change of odds that fits it (Meucci 2008)
//   robust Robust Worst Case: how bad the average gets if the odds are off by a given distance (Hansen and Sargent 2001)
//   feel   Probability Weighting: how the range of outcomes feels to a typical mind (Tversky and Kahneman 1992)
(() => {
  const R = Lab.R, CASH = Engine.CASH;

  // =====================================================================================================
  // Entropy Pooling
  // =====================================================================================================
  const KIND = ['Steady', 'Overheating', 'Stagflation', 'Recession'];
  // What a view can be about. k is 'mix', 'fam:<kind of year>', 'ret:<holding>' or 'lev:<lever>'.
  // Returns the quantity's value in each scenario (f), its range, and its average at the current odds (prior).
  function viewOf(k, M) {
    const [kind, arg] = String(k).split(':');
    let f, label, unit = '%', digits = 1, step = 0.1;
    if (kind === 'mix') { f = M.m.map(x => x * 100); label = 'Average Return Of Your Mix'; }
    else if (kind === 'fam' && REG[+arg]) { f = SC.map(s => s.f === +arg ? 100 : 0); label = 'Odds Of ' + REG[+arg].n; digits = 0; step = 1; }
    else if (kind === 'ret' && AS[+arg]) { f = M.R.map(r => r[+arg] * 100); label = 'Average Return Of ' + ANAME[AS[+arg]]; }
    else if (kind === 'lev' && LEV[arg]) { f = M.lev.map(l => l[arg] || 0); label = 'Average Change In ' + LEV[arg].n; unit = LEV[arg].s || ' pts'; step = LEV[arg].unit >= 5 ? 0.5 : 0.05; digits = LEV[arg].unit >= 5 ? 1 : 2; }
    else return null;
    const live = f.filter((_, i) => M.q[i] > 0), lo = Math.min(...live), hi = Math.max(...live);
    const fmt = v => digits === 0 ? Math.round(v) + '%' : signed(v, digits) + unit;
    return { k, f, label, fmt, step, lo, hi, prior: MX.dot(M.q, f), usable: hi - lo > 1e-9 };
  }
  const options = sel => {
    const o = (k, n) => `<option value="${k}"${k === sel ? ' selected' : ''}>${n}</option>`;
    return o('mix', 'Your Mix’s Return') +
      `<optgroup label="Kind Of Year">${REG.map((r, f) => o('fam:' + f, 'Odds Of ' + r.n)).join('')}</optgroup>` +
      `<optgroup label="A Holding’s Return">${AS.slice(0, CASH).map((a, i) => o('ret:' + i, ANAME[a])).join('')}</optgroup>` +
      `<optgroup label="The Economy, On Average">${Object.keys(LEV).map(k => o('lev:' + k, LEV[k].n)).join('')}</optgroup>`;
  };
  // Solve for the new odds. Each view's value is kept inside what the scenarios can produce.
  function pooled(c) {
    if (!Array.isArray(c.s.views)) c.s.views = [];
    const defs = c.s.views.map(v => viewOf(v.k, c.M)).map((d, n) => {
      if (!d) return null;
      const pad = (d.hi - d.lo) * 0.02, v = c.s.views[n].v;
      d.v = d.usable ? MX.clamp(num(v) ? v : d.prior, d.lo + pad, d.hi - pad) : d.prior;
      d.min = d.lo + pad; d.max = d.hi - pad;
      return d;
    });
    const used = defs.filter(d => d && d.usable);
    const res = Engine.pool(c.M.q, used.map(d => ({ f: d.f, v: d.v })));
    return { defs, used, res, p: res.ok ? res.p : c.M.q };
  }
  let poolKey = '', poolPick = -1;                  // the tank picked out; −1 follows the biggest change
  // the scenario whose odds move most
  function biggest(p, q) { const i = p.map((x, k) => k).sort((a, b) => Math.abs(p[b] - q[b]) - Math.abs(p[a] - q[a]))[0]; return { i, was: q[i], now: p[i] }; }
  Lab.add({
    id: 'pool', group: 0, name: 'Entropy Pooling',
    q: 'I Think Something Will Happen. What Else Would Have To Be True?',
    ask: 'Tell it one thing you expect. It adjusts the odds of everything else to match, changing as little as it can.',
    words: [['Odds', 'How likely you think each kind of year is. You set them on the Portfolio screen.'], ['View', 'One thing you expect, such as “technology will gain 6%”.'], ['Scenario', 'One possible version of the future, such as a mild recession.']],
    defaults: { views: [{ k: 'ret:0', v: null }] },
    reading(c) {
      const { res, used } = pooled(c), moved = res.ok && res.bits > 5e-5;
      if (!moved) return { n: '–', label: 'Your Views', note: res.ok ? 'Say what you expect to see which odds would change.' : 'Your views can’t all be true at once.' };
      const { i, was, now } = biggest(res.p, c.M.q);
      return { n: pc(now), label: 'Your Views', note: `The chance of ${SC[i].n} if ${used.length > 1 ? 'your views are' : 'your view is'} right. It was ${pc(was)}.` };
    },
    build() {
      poolKey = ''; poolPick = -1;
      return `<p class="find" id="pl-find"></p><div class="half">
        <div><svg class="pic" id="pl-scene" role="img" aria-label="The odds of the twelve scenarios as water in tanks, before and after your views"></svg>
          <p id="pl-pick" style="margin-top:10px"></p>
          <p class="note" style="margin-top:6px">Water is odds. Each group of three tanks is one kind of year. The line across a tank is its level before your view. Water above that line has arrived, and a dashed outline is water that left. Tap a tank to read it.</p>
          ${Lab.chart(`<div class="twin"><span class="note">Before</span><div class="seg" id="pl-before"></div></div><div class="twin"><span class="note">After</span><div class="seg" id="pl-after"></div></div>
          <p class="note" style="margin:8px 0 18px">The four kinds of year. Color shows how your mix does in each.</p><h3>Biggest Changes</h3><div id="pl-moves"></div>`, 'See The Numbers')}</div>
        <div><h3>Your Views</h3><div id="pl-views"></div><div class="row" style="margin-top:14px"><button class="btn" id="pl-add">Add a view</button><button class="btn main" id="pl-use">Use these odds</button></div>
          <p class="note" style="margin-top:10px">“Use these odds” copies the result to the Portfolio screen.</p></div></div>`;
    },
    wire(box) {
      const settings = () => Lab.ctx('pool');
      box.addEventListener('input', e => {
        const n = e.target.dataset.pv;
        if (n == null) return;
        const c = settings(); c.s.views[+n].v = +e.target.value; c.set({});
      });
      box.addEventListener('change', e => {
        const n = e.target.dataset.pk;
        if (n == null) return;
        const c = settings(); c.s.views[+n] = { k: e.target.value, v: null }; c.set({});
      });
      box.addEventListener('click', e => {
        const c = settings(), rm = e.target.closest('[data-rm]'), tank = e.target.closest('[data-tank]');
        if (tank) { poolPick = +tank.dataset.tank; c.set({}); }
        if (rm) { c.s.views.splice(+rm.dataset.rm, 1); c.set({}); }
        if (e.target.id === 'pl-add' && c.s.views.length < 3) {
          const taken = c.s.views.map(v => v.k), next = ['fam:3', 'lev:infl', 'mix', 'ret:0'].find(k => !taken.includes(k));
          c.s.views.push({ k: next, v: null }); c.set({});
        }
        if (e.target.id === 'pl-use') {
          const { res } = pooled(c);
          if (!res.ok) return;
          c.apply('Done. The Portfolio screen now uses these odds.', P => {
            // the events tied to these scenarios follow (links.js)
            const p = Engine.FAM.map(ks => 100 * MX.sum(ks.map(i => res.p[i]))), sh = [...P.sh];
            Engine.FAM.forEach((ks, f) => { if (p[f] > 1e-7) ks.forEach(i => { sh[i] = res.p[i] * 1e4 / p[f]; }); });
            Links.set.odds(P, { ...P }, p, sh);
          });
        }
      });
    },
    draw(c) {
      c.s.views = (Array.isArray(c.s.views) ? c.s.views : []).filter(v => v && viewOf(v.k, c.M)).slice(0, 3);
      // the default view starts a little below what your odds imply, so the picture has something to show
      c.s.views.forEach((v, n) => { if (!num(v.v) && n === 0 && v.k === 'ret:0') { const d = viewOf(v.k, c.M); v.v = Math.max(d.prior - 4, (d.prior + d.lo) / 2); } });
      const { defs, used, res, p } = pooled(c), M = c.M, q = M.q;

      // the views editor is rebuilt only when the list of views changes, so a slider in use is never replaced
      const key = c.s.views.map(v => v.k).join('|');
      if (key !== poolKey) {
        poolKey = key;
        $('pl-views').innerHTML = defs.map((d, n) => `<div class="pv"><div class="row between" style="flex-wrap:nowrap"><select data-pk="${n}" aria-label="What view ${n + 1} is about">${options(d.k)}</select>` +
          `<button class="btn" data-rm="${n}" aria-label="Remove view ${n + 1}">Remove</button></div>` +
          `<div class="lv"><label for="pl-v${n}"><b>I Expect</b><span class="note" id="pl-p${n}"></span></label><b class="num" id="pl-v${n}v"></b><input type="range" id="pl-v${n}" data-pv="${n}"></div></div>`).join('') ||
          '<p class="note" style="padding:8px 0">No views yet. Add one to see the odds respond.</p>';
      }
      defs.forEach((d, n) => {
        const e = $('pl-v' + n);
        e.min = d.min; e.max = d.max; e.step = d.step; e.disabled = !d.usable;
        setIf('pl-v' + n, d.v);
        $('pl-v' + n + 'v').textContent = d.usable ? d.fmt(d.v) : '–';
        $('pl-p' + n).textContent = d.usable ? `Your odds now point to ${d.fmt(d.prior)}` : 'This doesn’t vary across your scenarios';
      });
      $('pl-add').disabled = c.s.views.length >= 3;

      // before and after, by kind of year
      const strip = odds => Engine.FAM.map((ks, f) => {
        const share = MX.sum(ks.map(i => odds[i])), ret = share > 0 ? MX.sum(ks.map(i => odds[i] * M.m[i])) / share * 100 : 0;
        return share < 0.005 ? '' : `<i style="flex:${(share * 100).toFixed(2)};${fill(ret, 20)}" title="${REG[f].n}: ${pc(share)}"><b>${share >= 0.09 ? pc(share) : ''}</b><span>${share >= 0.24 ? KIND[f] : ''}</span></i>`;
      }).join('');
      $('pl-before').innerHTML = strip(q);
      $('pl-after').innerHTML = strip(p);

      const moves = SC.map((s, i) => ({ s, i, d: p[i] - q[i] })).filter(x => Math.abs(x.d) >= 0.0005).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 5);
      const top = Math.max(0.01, ...moves.map(x => Math.max(p[x.i], q[x.i])));
      $('pl-moves').innerHTML = moves.map(x => barRow(x.s.n, `${pc(q[x.i])} → ${pc(p[x.i])}`, p[x.i] / top * 100, { tick: q[x.i] / top * 100, color: x.d > 0 ? 'var(--plum)' : 'var(--soft)' })).join('') ||
        '<p class="note" style="padding:8px 0">No scenario moves.</p>';

      // the tanks: water glides from the old odds to the new
      const sel = SC[poolPick] && Math.max(p[poolPick], q[poolPick]) > 0 ? poolPick : moves[0]?.i ?? q.indexOf(Math.max(...q));
      const full = Math.max(0.12, ...p, ...q) * 1.06;
      Lab.scene('pool', [...p, ...q], v => { const svg = $('pl-scene'); if (svg) Scene.tanks(svg, v, { sel, top: full }); }, [...q, ...q]);
      $('pl-pick').innerHTML = `<b>${SC[sel].n}.</b> ${Math.abs(p[sel] - q[sel]) >= 0.0005 ? `${pc(q[sel])} likely before, ${pc(p[sel])} now` : pc(q[sel]) + ' likely'}. Your mix returns ${pp(M.m[sel])} in it.`;

      const before = MX.dot(q, M.m), after = MX.dot(p, M.m), moved = res.ok && res.bits > 5e-5;
      const live = q.filter(x => x > 0).length, big = moved ? biggest(p, q) : null;
      $('pl-find').innerHTML = live < 2 ? '<b>Your odds allow only one scenario,</b> so there is nothing for a view to move.'
        : !res.ok ? '<b>These views can’t all be true at once.</b> Loosen one of them.'
        : defs.length && !used.length ? '<b>What this view is about comes out the same in every scenario you allow,</b> so it can’t move the odds. Pick something else.'
        : !moved ? `<b>Your odds already agree with ${used.length > 1 ? 'these views' : used.length ? 'this view' : 'you'}.</b> ${used.length ? 'Move a slider to say something different.' : 'Add a view to begin.'}`
        : `<b>For ${used.length > 1 ? 'these views' : 'this view'} to be right, ${SC[big.i].n} has to become ${big.now > big.was ? 'more' : 'less'} likely: ${pc(big.was)} → ${pc(big.now)}.</b> Your mix’s average return would go from ${pp(before)} to ${pp(after)}.`;
      $('pl-use').disabled = !moved;
    },
    idea: 'Fischer Black and Robert Litterman showed in 1992 how to blend an investor’s views with a neutral starting point, but only for bell-curve returns. In 2008 Attilio Meucci removed that limit with an idea from information theory. Of all the odds that satisfy your views, pick the ones closest to where you started, with distance measured by the relative entropy of Kullback and Leibler. Solomon Kullback had proposed that rule in 1959 for updating beliefs under new constraints. The answer always has the same shape: every scenario’s odds are multiplied by an exponential in the quantity your view is about.',
    general: R`\min_{p}\ \sum_i p_i\ln\frac{p_i}{q_i}\ \ \text{s.t.}\ \ \sum_i p_i f_i=v\qquad\Rightarrow\ \ p_i=\frac{q_i\,e^{\lambda f_i}}{Z}`,
    generalNote: 'q are your odds, f is the quantity in each scenario, v is your view of its average, and λ is set so the view holds. Z rescales the odds to sum to one.',
    example(c) {
      const { used, res, p } = pooled(c), q = c.M.q;
      if (!res.ok || !used.length || res.bits < 5e-5) return { tex: R`\lambda=0\ \Rightarrow\ p_i=q_i`, note: 'With no view that differs from your odds, nothing is tilted.' };
      const tilt = SC.map((_, i) => MX.sum(used.map((d, k) => res.lam[k] * d.f[i]))), Z = MX.sum(q.map((x, i) => x * Math.exp(tilt[i])));
      const i = SC.map((_, k) => k).sort((a, b) => Math.abs(p[b] - q[b]) - Math.abs(p[a] - q[a]))[0];
      const note = used.length === 1
        ? `λ is ${signed(res.lam[0], 3)} for each unit of the quantity. ${SC[i].n} moves the most, from ${pc(q[i], 1)} to ${pc(p[i], 1)}.`
        : `The exponent adds the tilt from each of your ${used.length} views. ${SC[i].n} moves the most, from ${pc(q[i], 1)} to ${pc(p[i], 1)}.`;
      return { tex: R`p_{\text{${SC[i].n}}}=\frac{${q1(q[i], 3)}\times e^{${q1(tilt[i], 2)}}}{${q1(Z, 3)}}=${q1(p[i], 3)}`, note };
    },
    papers: [
      { a: 'Meucci, A.', y: 2008, t: 'Fully Flexible Views: Theory and Practice', v: 'Risk 21(10), 97–102', id: 'ssrn:1213325' },
      { a: 'Black, F. and Litterman, R.', y: 1992, t: 'Global Portfolio Optimization', v: 'Financial Analysts Journal 48(5), 28–43', id: 'doi:10.2469/faj.v48.n5.28' },
      { a: 'Kullback, S.', y: 1959, t: 'Information Theory and Statistics', v: 'Wiley' },
      { a: 'Jaynes, E. T.', y: 1957, t: 'Information Theory and Statistical Mechanics', v: 'Physical Review 106(4), 620–630', id: 'doi:10.1103/PhysRev.106.620' }],
    assumptions: [
      'The twelve scenarios cover everything that can happen. A view can shift weight among them but can’t invent a new one.',
      'Each view is about an average. A view such as “technology won’t fall more than 10%” would need a different constraint.',
      'Returns inside each scenario stay as they are. Only the odds move.',
      'Closeness is measured by relative entropy, which treats every scenario alike.']
  });

  // =====================================================================================================
  // Robust Worst Case
  // =====================================================================================================
  // How far off a set of odds is, in everyday words.
  const doubt = bits => bits < 0.005 ? 'spot on' : bits <= 0.04 ? 'very slightly off' : bits <= 0.15 ? 'a little off' : bits <= 0.4 ? 'well off' : 'far off';
  const cap = t => t[0].toUpperCase() + t.slice(1);
  // A coin you believe is fair but which lands heads this often is `bits` away from your belief.
  const coin = bits => MX.bisect(p => 1 - h2(p) - bits, 0.5, 0.99999, 50);
  function robust(c, weights) {
    const M = c.M, bits = MX.clamp(+c.s.bits || 0, 0, 1), mix = weights ? Engine.mixOn(M, weights).m : M.m;
    const mean = MX.dot(M.q, mix);
    const worst = Engine.tilt(M.q, mix, bits, -1), best = Engine.tilt(M.q, mix, bits, 1);
    return { bits, mix, mean, worst, best };
  }
  Lab.add({
    id: 'robust', group: 0, name: 'Robust Worst Case',
    q: 'What If I’m Wrong?',
    ask: 'Your odds are a best guess. This shows how low your average result could go if they’re a bit off.',
    words: [['Odds', 'How likely you think each kind of year is. You set them on the Portfolio screen.'], ['Mix', 'How your money is split among stocks, bonds, gold and cash.'], ['Average return', 'What you’d earn in a typical year if you could live through every possible future and take the average.']],
    defaults: { bits: 0.1 },
    reading(c) {
      const r = robust(c);
      return { n: pp(r.worst.value), label: 'Worst-Case Average Return', note: `Your average return if your odds are ${doubt(r.bits)}. You expect ${pp(r.mean)}.` };
    },
    build(c) {
      return `<p class="find" id="rb-find"></p><div class="half">
        <div><svg class="pic" id="rb-scene" role="img" aria-label="A dial showing the worst average return your mix could have if your odds are off"></svg>
          <p class="note" style="margin-top:6px">The needle points at the worst average. The blue band is every average that odds this close to yours could give, and it widens as you allow more doubt. Red on the rim is where your mix trails cash.</p>
          ${Lab.chart('<svg class="pic" id="rb-pic" role="img" aria-label="Best and worst average return as your odds become less certain"></svg><p class="note" id="rb-cap"></p>')}</div>
        <div>${sliderRow('rb-bits', 'How Far Off Your Odds Might Be', '<span id="rb-coin"></span>', 0, 1, 0.01, c.s.bits)}<p id="rb-lean" style="margin-top:12px"></p>
          <details class="more" style="margin-top:8px"><summary>Compare With The Preset Mixes</summary><div class="scroll" id="rb-tab"></div></details></div></div>`;
    },
    wire() { Lab.slide('rb-bits', 'robust', 'bits'); },
    draw(c) {
      const r = robust(c), M = c.M, q = M.q;
      $('rb-bitsv').textContent = cap(doubt(r.bits));
      $('rb-coin').textContent = r.bits > 0 ? `As wrong as calling a coin fair when it lands heads ${pc(coin(r.bits))} of the time` : 'No doubt at all';
      // the dial: its ends are the best and worst averages at the largest doubt the slider allows
      const cashAvg = MX.dot(q, M.R.map(x => x[CASH])) * 100, ends = [Engine.tilt(q, r.mix, 1, -1).value * 100, Engine.tilt(q, r.mix, 1, 1).value * 100, cashAvg];
      const dLo = Math.floor(Math.min(...ends) / 2) * 2, dHi = Math.max(dLo + 2, Math.ceil(Math.max(...ends) / 2) * 2);
      Lab.scene('robust', [r.worst.value * 100, r.best.value * 100, r.mean * 100, cashAvg], v => { const dial = $('rb-scene'); if (dial) Scene.dial(dial, v, { lo: dLo, hi: dHi }); }, [r.mean * 100, r.mean * 100, r.mean * 100, cashAvg]);
      const svg = $('rb-pic'), size = sizeOf(svg);
      if (size) {
        const [W, H] = size, bs = range(0, 1, 40), lo = bs.map(b => Engine.tilt(q, r.mix, b, -1).value * 100), hi = bs.map(b => Engine.tilt(q, r.mix, b, 1).value * 100);
        const cash = MX.dot(q, M.R.map(x => x[CASH])) * 100, y0 = Math.floor(Math.min(...lo, cash) - 1), y1 = Math.ceil(Math.max(...hi) + 1);
        const A = axes(W, H, 0, 1, y0, y1, 'How far off your odds are', 'Average return of your mix', { l: 44, tx: [[0, 'Spot On', 'start'], [1, 'Far Off', 'end']] });
        const step = [1, 2, 5, 10, 20].find(s => (y1 - y0) / s <= 6) || 25, lines = [];
        for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) lines.push(v);
        const X = A.X(r.bits), Yw = A.Y(r.worst.value * 100);
        svg.innerHTML = A.s + guides(A, W, lines, v => (v < 0 ? '−' : '') + Math.abs(v) + '%') +
          G.P([...bs.map((b, i) => [A.X(b), A.Y(hi[i])]), ...bs.map((b, i) => [A.X(b), A.Y(lo[i])]).reverse()], 'none', 0, K.up, 0.35) +
          G.L(A.X(0), A.Y(cash), A.X(1), A.Y(cash), K.soft, 2, '5 4') + G.T(A.X(1), A.Y(cash) - 7, 'Cash', 'end', 600, K.soft) +
          G.P(bs.map((b, i) => [A.X(b), A.Y(hi[i])]), K.deep, 2.5) + G.P(bs.map((b, i) => [A.X(b), A.Y(lo[i])]), K.plum, 4) +
          G.L(X, A.Y(r.best.value * 100), X, Yw, K.plum, 2) + G.C(X, Yw, 8, K.plum) +
          (X < W * 0.6 ? G.T(X + 12, Yw - 12, pp(r.worst.value), 'start', 800) : G.T(X - 12, Yw - 12, pp(r.worst.value), 'end', 800));
      }
      $('rb-cap').textContent = 'The thick line is the worst average any nearby set of odds can produce, and the thin line is the best. The band between them is how much the answer depends on your odds being right.';
      const isCash = Math.max(...r.mix.map((m, i) => Math.abs(m - M.R[i][CASH]))) < 1e-9;
      const ahead = isCash ? '' : Math.abs(r.worst.value * 100 - cashAvg) < 0.1 ? `That’s about what plain cash would earn.` : r.worst.value > cashAvg / 100 ? `That would still beat plain cash, at ${pp(cashAvg / 100)}.` : `Plain cash would do better, at ${pp(cashAvg / 100)}.`;
      $('rb-find').innerHTML = r.bits < 0.005 ? `<b>If your odds are spot on, your mix averages ${pp(r.mean)} a year.</b> Move the slider to see what happens if they aren’t.`
        : `<b>If your odds are ${doubt(r.bits)}, your mix’s average return could be as low as ${pp(r.worst.value)} a year.</b> You expect ${pp(r.mean)}. On ${usd(c.P.amt)}, that’s ${usd(r.worst.value * c.P.amt)} instead of ${usd(r.mean * c.P.amt)}. ${ahead}`;
      const gain = SC.map((s, i) => ({ s, i, d: r.worst.p[i] - q[i] })).sort((a, b) => b.d - a.d).slice(0, 2).filter(x => x.d > 0.001);
      $('rb-lean').innerHTML = gain.length ? `The futures that do the damage: ${gain.map(x => `<b>${x.s.n}</b> (${pc(q[x.i])} → ${pc(r.worst.p[x.i])})`).join(' and ')}.` : '';
      const rows = [['Your Mix', r]].concat(Object.keys(PRE).filter(k => k !== c.P.preset).map(k => [PRENAME[k], robust(c, PRE[k])])).sort((a, b) => b[1].worst.value - a[1].worst.value);
      $('rb-tab').innerHTML = '<table class="num"><tr><th>Mix</th><th>Worst Case</th><th>Expected</th></tr>' + rows.map(([name, x]) => `<tr><td>${name}</td><td>${pp(x.worst.value)}</td><td>${pp(x.mean)}</td></tr>`).join('') +
        `</table><p class="note" style="margin-top:8px">Sorted by worst case, with your odds ${doubt(r.bits)}. The top row holds up best if you’re wrong.</p>`;
    },
    idea: 'In 1989 Itzhak Gilboa and David Schmeidler gave a rule for deciding when you don’t trust any single set of odds: judge each choice by its worst case over all the odds you find plausible. Lars Peter Hansen and Thomas Sargent made that workable in 2001 by borrowing from control engineering. Plausible odds are those within a set distance, in relative entropy, of your best guess. The worst case inside that ball is again an exponential tilt, this time toward the scenarios that hurt. A 2026 paper in the Journal of Finance by Balter, Maenhout and Xing separates two fears this tool blends, not knowing which model is right and suspecting that every model is wrong, and finds they change portfolios in different ways.',
    general: R`\min_{p\,:\,D(p\,\|\,q)\le\eta}\ \sum_i p_i r_i\qquad\Rightarrow\ \ p^{*}_i\propto q_i\,e^{-\theta r_i}`,
    generalNote: 'η is the distance allowed, in bits. θ grows with η and measures how hard the odds are pushed toward bad scenarios.',
    example(c) {
      const r = robust(c);
      if (!(r.bits > 0)) return { tex: R`\eta=0\ \Rightarrow\ p^{*}=q`, note: 'With no doubt allowed, the worst case is your own forecast.' };
      if (!isFinite(r.worst.theta)) return { tex: R`\eta=${q1(r.bits, 2)}:\quad \sum_i p^{*}_i r_i=${q1(r.worst.value * 100)}\%`, note: 'At this distance all the weight sits on the single worst scenario.' };
      return {
        tex: R`\eta=${q1(r.bits, 2)}:\quad p^{*}_i\propto q_i\,e^{-${q1(r.worst.theta, 1)}\,r_i}\qquad \sum_i p^{*}_i r_i=${q1(r.worst.value * 100)}\%`,
        note: `θ is ${q1(r.worst.theta, 1)}, so a scenario where your mix returns 10 points less gets ${q1(Math.exp(r.worst.theta * 0.1), 2)} times the weight.`
      };
    },
    papers: [
      { a: 'Hansen, L. P. and Sargent, T. J.', y: 2001, t: 'Robust Control and Model Uncertainty', v: 'American Economic Review 91(2), 60–66', id: 'doi:10.1257/aer.91.2.60' },
      { a: 'Gilboa, I. and Schmeidler, D.', y: 1989, t: 'Maxmin Expected Utility with Non-Unique Prior', v: 'Journal of Mathematical Economics 18(2), 141–153', id: 'doi:10.1016/0304-4068(89)90018-9' },
      { a: 'Balter, A., Maenhout, P. and Xing, H.', y: 2026, t: 'Model Ambiguity versus Model Misspecification in Dynamic Portfolio Choice', v: 'Journal of Finance 81(3), 1741–1795' },
      { a: 'Blanchet, J., Chen, L. and Zhou, X. Y.', y: 2022, t: 'Distributionally Robust Mean-Variance Portfolio Selection with Wasserstein Distances', v: 'Management Science 68(9), 6382–6410' }],
    assumptions: [
      'Only the odds of the twelve scenarios are in doubt. The return of each holding inside a scenario is trusted.',
      'The worst case is over one year’s scenario draw, and it is about the average return, not the full range of outcomes.',
      'Relative entropy is one way to measure distance between odds. Blanchet, Chen and Zhou use another, the Wasserstein distance, which also lets outcomes shift.',
      'How many bits of doubt to allow is your call. The tool shows the consequences and can’t pick the number.']
  });

  // =====================================================================================================
  // Probability Weighting
  // =====================================================================================================
  const deltaOf = g => 1 - (1 - g) * (0.31 / 0.39);  // losses bend a little less than gains: 0.61 for gains pairs with 0.69
  function felt(c) {
    const g = MX.clamp(+c.s.g || 0.61, 0.4, 1), lam = MX.clamp(+c.s.lam || 2.25, 1, 4), sim = c.sim(), n = sim.term.length;
    const r = new Float64Array(n);
    for (let k = 0; k < n; k++) r[k] = sim.term[k] / 100 - 1;       // already sorted from worst to best
    const delta = deltaOf(g), v = Engine.cpt(r, { gamma: g, delta, lambda: lam });
    return { g, lam, delta, r, n, pi: v.pi, ce: v.ce, mean: sim.mean / 100 - 1, lossPct: sim.lossPct, tail: Engine.weightFn(0.05, delta) };
  }
  Lab.add({
    id: 'feel', group: 0, name: 'Probability Weighting',
    q: 'Could I Actually Live With This?',
    ask: 'Most people feel a loss about twice as strongly as an equal gain, and dread rare disasters more than the odds justify. This shows how your mix would feel to them.',
    words: [['Mix', 'How your money is split among stocks, bonds, gold and cash.'], ['Sure thing', 'A guaranteed amount that would feel just as good as taking your chances with this mix.'], ['Loom', 'To feel bigger or likelier than it really is.']],
    defaults: { g: 0.61, lam: 2.25 },
    reading(c) {
      const f = felt(c);
      return { n: pp(f.ce), label: 'How Your Mix Feels', note: `What ${Lab.years(c.P.hz)} of your mix feels like as a sure thing. Its true average is ${pp(f.mean)}${c.P.hz > 1 ? ' in total' : ''}.` };
    },
    build(c) {
      return `<p class="find" id="fl-find"></p><div class="half">
        <div><h3>Rare Events Loom Large</h3><svg class="pic" id="fl-pies" style="height:182px;margin-top:12px" role="img" aria-label="A one in twenty event, as often as it happens and as big as it feels"></svg>
          ${sliderRow('fl-g', 'How Much Rare Events Loom', '1.00 means not at all. Experiments find about 0.61.', 0.4, 1, 0.01, c.s.g)}</div>
        <div><h3>Losses Weigh More Than Gains</h3><svg class="pic" id="fl-scale" style="height:182px;margin-top:12px" role="img" aria-label="A balance scale with a loss on one side and an equal gain on the other"></svg>
          <p id="fl-bal" style="margin-top:6px"></p>
          ${sliderRow('fl-lam', 'How Much More A Loss Hurts', 'Than an equal gain pleases. Experiments find about 2.25.', 1, 4, 0.05, c.s.lam)}</div></div>
        <div style="max-width:560px;margin-top:22px"><h3 id="fl-barsT"></h3><div id="fl-bars" style="margin-top:6px"></div><button class="btn" id="fl-reset" style="margin-top:12px">Reset to the 1992 estimates</button></div>
        ${Lab.chart('<svg class="pic" id="fl-pic" role="img" aria-label="How often each outcome happens against the weight it gets in the mind"></svg><p class="note">Bars show how often each outcome turns up in the simulated futures. Black lines show the weight it gets in the mind.</p>')}`;
    },
    wire(box) {
      Lab.slide('fl-g', 'feel', 'g'); Lab.slide('fl-lam', 'feel', 'lam');
      box.querySelector('#fl-reset').onclick = () => { $('fl-g').value = 0.61; $('fl-lam').value = 2.25; Lab.ctx('feel').set({ g: 0.61, lam: 2.25 }); };
    },
    draw(c) {
      const f = felt(c), yrs = Lab.years(c.P.hz);
      $('fl-gv').textContent = q1(f.g, 2); $('fl-lamv').textContent = q1(f.lam, 2) + '×';
      // the two pictures: a rare event swelling in the mind, and a loss outweighing an equal gain
      Lab.scene('feel-pies', [f.tail], v => { const svg = $('fl-pies'); if (svg) Scene.pies(svg, v); }, [0.05]);
      Lab.scene('feel-scale', [f.lam], v => { const svg = $('fl-scale'); if (svg) Scene.balance(svg, v); }, [1]);
      $('fl-bal').innerHTML = f.lam > 1.005 ? `Losing $100 hurts as much as gaining <b>$${Math.round(f.lam * 100)}</b> pleases.` : 'A loss and an equal gain weigh the same.';
      const span = Math.max(0.02, Math.abs(f.mean), Math.abs(f.ce));
      $('fl-barsT').textContent = 'What That Does To ' + (c.P.hz === 1 ? 'A Year' : c.P.hz + ' Years') + ' Of Your Mix';
      $('fl-bars').innerHTML = [['Its Average Return', f.mean, 'var(--up)'], ['How It Feels, As A Sure Thing', f.ce, 'var(--plum)']].map(([name, x, color]) =>
        `<div class="bar2"><div class="row between"><span>${name}</span><b class="num">${pp(x)}</b></div><div class="dvb"><i style="${x < 0 ? 'right' : 'left'}:50%;width:${(Math.abs(x) / span * 50).toFixed(1)}%;background:${x < 0 ? 'var(--dn)' : color}"></i><u style="left:50%"></u></div></div>`).join('');
      const svg = $('fl-pic'), size = sizeOf(svg);
      if (size) {
        const [W, H] = size, nb = W < 480 ? 13 : 17, lo = MX.quantile(f.r, 0.005), hi = MX.quantile(f.r, 0.995), w = (hi - lo) / nb || 1;
        const share = new Array(nb).fill(0), weight = new Array(nb).fill(0), total = MX.sum(f.pi) || 1;
        for (let k = 0; k < f.n; k++) { const b = MX.clamp(Math.floor((f.r[k] - lo) / w), 0, nb - 1); share[b] += 1 / f.n; weight[b] += f.pi[k] / total; }
        const top = Math.max(...share, ...weight) * 1.1;
        const A = axes(W, H, lo, hi, 0, top, `Return after ${yrs}`, 'Share of outcomes', { tx: [[lo, pp(lo, 0), 'start'], ...((0 - lo) / (hi - lo) > 0.18 && (0 - lo) / (hi - lo) < 0.82 ? [[0, '0%']] : []), [hi, pp(hi, 0), 'end']] });
        svg.innerHTML = A.s + share.map((v, b) => {
          const x0 = A.X(lo + b * w) + 1, x1 = A.X(lo + (b + 1) * w) - 1, loss = lo + (b + 0.5) * w < 0;
          return G.R(x0, A.Y(v), x1 - x0, A.Y(0) - A.Y(v), loss ? K.dn : K.up) + G.L(x0, A.Y(weight[b]), x1, A.Y(weight[b]), K.plum, 3.5);
        }).join('') + (lo < 0 && hi > 0 ? G.L(A.X(0), A.Y(0), A.X(0), A.top, K.soft, 1.5, '4 4') : '');
      }
      const tail = f.lossPct >= 5 && f.g < 0.995 ? ` The worst 1 in 20 futures weigh as if they were 1 in ${Math.round(1 / f.tail)}.` : '';
      $('fl-find').innerHTML = `<b>Over ${yrs} your mix returns ${pp(f.mean)} on average${c.P.hz > 1 ? ', in total' : ''}, but it feels like a sure ${pp(f.ce)}.</b>${tail}`;
    },
    idea: 'Daniel Kahneman and Amos Tversky spent the 1970s documenting how people choose under risk, and in 1992 they gave the result its lasting form. Three things happen at once. Outcomes are judged as gains and losses from where you stand. A loss hurts about twice as much as the same gain pleases. And probabilities are bent: rare events get too much weight and near-certain ones too little. Nicholas Barberis and Ming Huang showed in 2008 that the bending alone makes lottery-like stocks overpriced. In 2021 Barberis, Jin and Wang found that the theory helps explain a majority of 23 well-known return anomalies, and a 2025 paper by Driessen, Ebert and Koëter built the bending into the standard pricing model.',
    general: R`w(p)=\frac{p^{\gamma}}{\big(p^{\gamma}+(1-p)^{\gamma}\big)^{1/\gamma}}\qquad V=\sum_i \pi_i\,v(x_i)`,
    generalNote: 'w bends a probability p. Each outcome’s weight π is a difference of w along the ranked outcomes. v is x^0.88 for a gain and −λ(−x)^0.88 for a loss.',
    example(c) {
      const f = felt(c), d = q1(f.delta, 2);
      return {
        tex: R`w^{-}(0.05)=\frac{0.05^{${d}}}{\big(0.05^{${d}}+0.95^{${d}}\big)^{1/${d}}}=${q1(f.tail, 3)}`,
        note: `The curve for losses uses ${d}. The worst 5% of your outcomes get a weight of ${pc(f.tail, 1)}, and that pulls the sure equivalent down to ${pp(f.ce)}.`
      };
    },
    papers: [
      { a: 'Tversky, A. and Kahneman, D.', y: 1992, t: 'Advances in Prospect Theory: Cumulative Representation of Uncertainty', v: 'Journal of Risk and Uncertainty 5(4), 297–323', id: 'doi:10.1007/BF00122574' },
      { a: 'Barberis, N. and Huang, M.', y: 2008, t: 'Stocks as Lotteries: The Implications of Probability Weighting for Security Prices', v: 'American Economic Review 98(5), 2066–2100', id: 'doi:10.1257/aer.98.5.2066' },
      { a: 'Barberis, N., Jin, L. and Wang, B.', y: 2021, t: 'Prospect Theory and Stock Market Anomalies', v: 'Journal of Finance 76(5), 2639–2687' },
      { a: 'Driessen, J., Ebert, S. and Koëter, J.', y: 2025, t: 'Π-CAPM: The Classical CAPM with Probability Weighting and Skewed Assets', v: 'Review of Financial Studies 38(12), 3497–3541', id: 'doi:10.1093/rfs/hhaf045' }],
    assumptions: [
      'The 0.61, 0.69, 2.25 and 0.88 are median estimates from laboratory gambles in Tversky and Kahneman’s 1992 study. People differ widely.',
      'You judge the result once, at the end of the horizon, against today’s value. Checking more often makes losses loom larger.',
      'The outcomes are the simulated futures from the Portfolio screen, so every assumption there carries over.',
      'One slider moves both curves together: the loss curve bends a little less than the gain curve, as in the 1992 estimates.']
  });
})();
