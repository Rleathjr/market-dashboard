// lab-sizing.js: three Lab tools about how much to hold and how the risk is spread.
//   kelly  Growth-Optimal Sizing: the stake in your mix that grows money fastest (Kelly 1956)
//   hrp    Hierarchical Risk Parity: stock weights from the sectors' family tree (López de Prado 2016)
//   bets   Effective Bets: how many independent bets the mix really makes (Meucci 2009)
(() => {
  const R = Lab.R, NSEC = Engine.NSEC, CASH = Engine.CASH, S = App.state;
  const growth = g => (g < 0 ? '−' : '') + Math.abs(g * 100).toFixed(2) + '%';   // a yearly growth rate
  const round1 = x => Math.round(x * 10) / 10;
  const listOf = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];

  // =====================================================================================================
  // Growth-Optimal Sizing
  // =====================================================================================================
  const STAKES = [0, 0.5, 1, 1.5, 2, 2.5, 3], STAKE_NAMES = ['Cash', '½×', '1×', '1½×', '2×', '2½×', '3×'], SPAN = 20;   // the piles in the picture, and its years
  let hill = null;                                   // what the picture last showed, for the play button
  const standing = k => k.flat ? 'Your mix is all cash, so its size makes no difference.' : k.fStar === 0 ? 'No stake in this mix beats cash for growth.'
    : Math.abs(k.fStar - 1) < 0.05 ? 'You hold 1×, right at the point of fastest growth.'
    : k.fStar < 1 ? 'You hold 1×, past the point of fastest growth.' : 'You hold 1×, short of the point of fastest growth.';
  // Hold f times the mix and keep the rest in cash. Weights are in percent and end up summing to 100.
  function scaleMix(P, f) {
    const total = MX.sum(P.w) || 1;
    let rest = 100;
    P.w.forEach((x, a) => { if (a !== CASH) { P.w[a] = round1(x / total * 100 * f); rest -= P.w[a]; } });
    P.w[CASH] = Math.max(0, round1(rest));
    P.preset = 'cus';
  }
  Lab.add({
    id: 'kelly', group: 1, name: 'Growth-Optimal Sizing',
    q: 'How Much Should I Invest, And How Much Should Stay In Cash?',
    ask: 'Invest too little and your money barely grows. Invest too much, by borrowing, and one bad year can undo several good ones. This looks for the point in between.',
    words: [['1×, 0.5×, 2×', 'How much of your mix you hold. 1× is your mix as it stands, 0.5× is half of it with the rest in cash, and 2× means borrowing to double it.'], ['Full Kelly', 'The size that grows money fastest over the long run. It’s named after John Kelly, who worked out the rule.'], ['Half Kelly', 'Half that size. It’s a calmer choice that gives up a little growth.'], ['Stock premium', 'How much better you expect stocks to do than cash each year.']],
    defaults: {},
    reading(c) { const k = Engine.kelly(c.M); return { n: k.flat ? '–' : q1(k.fStar, 2) + '×', label: 'Growth-Optimal Size', note: (k.flat ? '' : 'How much of your mix to hold for the fastest growth. ') + standing(k) }; },
    build() {
      return `<p class="find" id="kl-find"></p><div class="half">
        <div><svg class="pic" id="kl-scene" role="img" aria-label="What your portfolio typically becomes after 20 years at each size of stake"></svg>
          <div class="row" style="margin-top:10px"><button class="btn" id="kl-play">Play 20 years</button><span class="note" id="kl-brick"></span></div>
          <p class="note" style="margin-top:8px">Every pile starts as <span id="kl-start"></span>, the size of your portfolio, and grows at its typical long-run pace. They stand in order of how much is invested, so together they trace a hill. The dashed line is cash alone, and a red pile ends below it.</p>
          ${Lab.chart('<svg class="pic" id="kl-pic" role="img" aria-label="Long-run growth rate against the size of your stake"></svg><p class="note">Growth is a hill. To the left of the peak you leave growth unused. To the right, bigger swings eat more than the extra return adds.</p>')}</div>
        <div>${sliderRow('kl-prem', 'Stock Premium Over Cash', 'How much better stocks do than cash each year. This also changes your Portfolio screen.', 0, 8, 0.1, 3.5)}
          <p id="kl-half" style="margin-top:12px"></p>
          <div class="row" style="margin-top:12px"><button class="btn main" id="kl-full">Use full Kelly</button><button class="btn" id="kl-halfb">Use half Kelly</button></div><p class="note" id="kl-why" style="margin-top:8px"></p>
          <details class="more" style="margin-top:8px"><summary>The Fastest-Growing Mix Of All 14 Holdings</summary><p id="kl-optT" style="margin-bottom:8px"></p><div id="kl-opt"></div><button class="btn" id="kl-optb" style="margin:12px 0">Use this mix</button></details></div></div>`;
    },
    wire(box) {
      box.querySelector('#kl-prem').oninput = e => { S.P.prem = +e.target.value; App.changed(); };
      box.querySelector('#kl-play').onclick = () => {
        if (!hill) return;
        const { gs, d } = hill, svg = $('kl-scene');
        Anim.cancel('lab:kelly');
        Anim.play('lab:kelly-play', 4200, k => Scene.piles(svg, [SPAN * k, ...gs], d));
      };
      const stake = half => { const c = Lab.ctx('kelly'), k = Engine.kelly(c.M), f = half ? k.fStar / 2 : k.fStar; c.apply(`Done. You now hold ${q1(f, 2)}× your earlier mix, with the rest in cash.`, P => scaleMix(P, f)); };
      box.querySelector('#kl-full').onclick = () => stake(false);
      box.querySelector('#kl-halfb').onclick = () => stake(true);
      box.querySelector('#kl-optb').onclick = () => {
        const c = Lab.ctx('kelly'), best = Engine.growthOpt(c.M);
        c.apply('Done. Your portfolio now holds the fastest-growing mix.', P => {
          P.w = best.w.map(x => round1(x * 100)); P.preset = 'cus';
        });
      };
    },
    draw(c) {
      const M = c.M, k = Engine.kelly(M), prem = Engine.premiumOf(c.P);
      setIf('kl-prem', prem); $('kl-premv').textContent = q1(prem) + '%';
      // the hill of money: what your portfolio typically becomes at each stake, from the growth rate there
      const gs = STAKES.map(f => { const g = Engine.growthOf(M, f); return isFinite(g) ? g : -9; });
      const tallest = Math.max(c.P.amt * 1.2, ...gs.map(g => g > -5 ? c.P.amt * Math.exp(g * SPAN) : 0)), d = { stakes: STAKES, names: STAKE_NAMES, you: 2, g0: k.g0, top: tallest * 1.02, start: c.P.amt };
      hill = { gs, d };
      Anim.cancel('lab:kelly-play');
      Lab.scene('kelly', [SPAN, ...gs], v => { const pic = $('kl-scene'); if (pic) Scene.piles(pic, v, d); }, [0, ...gs]);
      $('kl-brick').textContent = `A brick is ${usd(Scene.brick(d.top))}.`;
      $('kl-start').textContent = usd(c.P.amt);
      const svg = $('kl-pic'), size = sizeOf(svg);
      if (size) {
        const [W, H] = size, fTop = Math.min(k.fmax, 4, Math.max(2, (k.fCash ?? k.fStar * 2) * 1.2));
        const span = Math.max(k.gStar - k.g0, 0.004), y1 = (k.gStar + span * 0.35) * 100, y0 = (k.g0 - span * 1.3) * 100;
        const A = axes(W, H, 0, fTop, y0, y1, 'How much of your mix you hold', 'Growth a year', { l: 50, tx: [[0, '0'], [1, '1×'], [2, '2×'], [3, '3×'], [4, '4×']].filter(t => t[0] <= fTop) });
        const pts = range(0, fTop, 90).map(f => [f, Engine.growthOf(M, f) * 100]).filter(p => p[1] >= y0).map(p => [A.X(p[0]), A.Y(p[1])]);
        // labels sit where the curve isn't: "You" above it, the two Kelly marks inside the hill
        const mark = (f, g, name, color, side) => f > fTop ? '' : G.C(A.X(f), A.Y(g * 100), 8, color) +
          (side === 'above' ? G.T(A.X(f), A.Y(g * 100) - 15, name, 'middle', 800) : side === 'under' ? G.T(A.X(f), A.Y(g * 100) + 30, name, 'middle', 800) : G.T(A.X(f) + 6, A.Y(g * 100) + 28, name, 'end', 800));
        const step = [0.25, 0.5, 1, 2, 5].find(s => (y1 - y0) / s <= 5) || 10, lines = [];
        for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) lines.push(v);
        svg.innerHTML = A.s + guides(A, W, lines, v => q1(v, step < 1 ? 2 : 1) + '%') +
          (k.fCash && k.fCash < fTop ? G.R(A.X(k.fCash), A.Y(y1), A.X(fTop) - A.X(k.fCash), A.Y(y0) - A.Y(y1), K.dn, 0.3) + G.T(A.X(k.fCash) - 8, A.Y(y0) - 10, 'Slower Than Cash →', 'end', 700) : '') +
          G.L(A.X(0), A.Y(k.g0 * 100), A.X(fTop), A.Y(k.g0 * 100), K.soft, 2, '5 4') + G.P(pts, K.deep, 4) +
          (k.fStar > 0 && !k.flat ? mark(k.fStar / 2, k.gHalf, 'Half', K.deep, 'left') + mark(k.fStar, k.gStar, 'Full Kelly', K.deep, 'under') : '') + mark(1, k.g1, 'You', K.plum, 'above');
      }
      const peak = k.flat ? '<b>Your mix is all cash, so it grows at the same rate at any size.</b>'
        : k.fStar === 0 ? '<b>At these odds, plain cash grows faster than any amount of this mix.</b>'
        : `<b>Your money grows fastest holding ${q1(k.fStar, 2)}× this mix${k.fStar > 1.005 ? ', which would take borrowing' : k.fStar < 0.995 ? ', with the rest in cash' : ''}.</b>`;
      $('kl-find').innerHTML = `${peak} As it stands (1×) it grows ${growth(k.g1)} a year. The best size grows ${growth(k.gStar)}, and cash alone grows ${growth(k.g0)}.` +
        (k.fCash ? ` Past ${q1(k.fCash, 2)}×, it would grow more slowly than cash.` : '');
      const kept = k.gStar > k.g0 ? (k.gHalf - k.g0) / (k.gStar - k.g0) : 0;
      $('kl-half').innerHTML = k.fStar > 0 && !k.flat ? `<b>Half Kelly is ${q1(k.fStar / 2, 2)}×.</b> It keeps ${pc(kept)} of the extra growth over cash with half the swings, which is why many professionals prefer it when the odds are only estimates.` : '';
      const canFull = !k.flat && k.fStar > 0 && k.fStar < 0.995, canHalf = !k.flat && k.fStar > 0 && k.fStar / 2 < 0.995;
      $('kl-full').disabled = !canFull; $('kl-halfb').disabled = !canHalf;
      $('kl-why').textContent = k.fStar === 0 || k.flat ? '' : !canFull ? (Math.abs(k.fStar - 1) < 0.005 ? 'You are already at full Kelly.' : 'Full Kelly is above 1×, and the model portfolio can’t borrow.') : 'Each button scales your mix down and puts the rest in cash.';

      // the long-only mix of all 14 holdings that grows fastest under your odds
      const best = Engine.growthOpt(M), rows = AS.map((_, a) => a).filter(a => Math.max(best.w[a], M.w[a]) >= 0.005).sort((a, b) => best.w[b] - best.w[a]);
      const top = Math.max(...rows.map(a => Math.max(best.w[a], M.w[a])));
      $('kl-optT').innerHTML = `It would grow <b>${growth(best.g)}</b> a year against ${growth(k.g1)} for yours. It trusts your odds completely, which is why it is so concentrated.`;
      $('kl-opt').innerHTML = rows.map(a => barRow(Lab.SHORT[a], pc(best.w[a]), best.w[a] / top * 100, { tick: M.w[a] / top * 100 })).join('') + '<p class="note" style="margin-top:6px">Black marks show what you hold now.</p>';
    },
    idea: 'John Kelly was a physicist at Bell Labs and a colleague of Claude Shannon. In 1956 he asked what a gambler should do with a noisy private wire carrying race results, and found that the best growth rate of the gambler’s money equals the information rate of the wire. The stake that achieves it maximizes the average logarithm of wealth. Leo Breiman proved in 1961 that no other rule grows faster in the long run, and Ed Thorp carried it from blackjack to markets. A 2026 preprint by Ati Sharma closes the circle with information theory: the growth you lose by holding anything other than the Kelly portfolio is a Kullback–Leibler divergence.',
    general: R`g(f)=\sum_i q_i\Big[\ln\!\big(1+c_i+f\,(m_i-c_i)\big)\BR-\tfrac12 f^{2}\sigma_i^{2}\Big]\qquad f^{*}\approx\frac{\mu-r_c}{\sigma^{2}}`,
    generalNote: 'g is long-run growth when you hold f times the mix. In scenario i the mix returns m, cash returns c and the mix swings σ. The shortcut on the right is the textbook answer when every year is alike.',
    example(c) {
      const k = Engine.kelly(c.M), cash = c.M.mean - k.excess;
      return {
        tex: R`f^{*}\approx\frac{${q1(c.M.mean * 100)}\%-${q1(cash * 100)}\%}{(${q1(k.vol * 100)}\%)^{2}}=${q1(k.simple, 2)}`,
        note: `That is the shortcut. Counting your scenarios, fat tails and sudden events, the exact peak is ${q1(k.fStar, 2)}×. Holding 1× costs ${growth(Math.max(0, k.gStar - k.g1))} of growth a year against the peak.`
      };
    },
    papers: [
      { a: 'Kelly, J. L.', y: 1956, t: 'A New Interpretation of Information Rate', v: 'Bell System Technical Journal 35(4), 917–926', id: 'doi:10.1002/j.1538-7305.1956.tb03809.x' },
      { a: 'Breiman, L.', y: 1961, t: 'Optimal Gambling Systems for Favorable Games', v: 'Proceedings of the Fourth Berkeley Symposium on Mathematical Statistics and Probability 1, 65–78' },
      { a: 'MacLean, L. C., Thorp, E. O. and Ziemba, W. T. (eds.)', y: 2011, t: 'The Kelly Capital Growth Investment Criterion: Theory and Practice', v: 'World Scientific' },
      { a: 'Sharma, A. S.', y: 2026, t: 'Objective and subjective entropy measures of portfolio suboptimality', v: 'arXiv 2607.09505', id: 'arxiv:2607.09505', pre: true }],
    assumptions: [
      'Your odds and the returns behind them are right. Kelly sizing is very sensitive to the stock premium, so try the slider.',
      'Growth is all that matters. Kelly accepts deep drawdowns on the way.',
      'Above 1× you could borrow at the cash rate, and the mix is rebalanced continuously.',
      'Growth is computed scenario by scenario from averages and swings. It is an approximation of the simulation, not a rerun of it.']
  });

  // =====================================================================================================
  // Hierarchical Risk Parity
  // =====================================================================================================
  function tree(c) {
    const cov = Engine.SECTOR_COV, h = Engine.hrp(cov), gamma = MX.clamp(num(+c.s.gamma) ? +c.s.gamma : 0.5, 0, 1);
    const dial = Engine.bridge(cov, gamma) || { w: h.w, dropped: 0 }, mode = c.s.mode === 'dial' ? 'dial' : 'tree';
    const own = MX.sum(c.M.w.slice(0, NSEC)) > 1e-9;   // false when the mix holds no stocks; the index stands in for comparison
    return { cov, h, gamma, dial, mode, own, w: mode === 'dial' ? dial.w : h.w, yours: Lab.stockSleeve(c.M.w), vol: w => Engine.volOf(cov, w) };
  }
  Lab.add({
    id: 'hrp', group: 1, name: 'Hierarchical Risk Parity',
    q: 'Am I Leaning Too Hard On One Part Of The Market?',
    ask: 'This splits your stock money so that no single part of the market causes most of the ups and downs.',
    words: [['Swing', 'How far something tends to move up or down in a year. A smaller swing is a smoother ride.'], ['Link', 'How closely two things move together. Statisticians call it correlation. It runs from −1 (always opposite) through 0 (unrelated) to 1 (always together).'], ['Risk parity', 'Sharing the ups and downs out evenly, so calmer parts of the market get more money.'], ['The index', 'The US stock market as a whole, with bigger companies counting for more.']],
    defaults: { mode: 'tree', gamma: 0.5 },
    reading(c) { const t = tree(c); return { n: pc(t.vol(t.h.w), 1), label: 'Smoother Stock Mix', note: `How much your stocks would swing in a year if the risk were shared out evenly. ${t.own ? 'Your stock mix' : 'The index'} swings ${pc(t.vol(t.yours), 1)}.` }; },
    build(c) {
      return `<p class="find" id="hr-find"></p><div class="half">
        <div><svg class="pic" id="hr-scene" style="height:313px" role="img" aria-label="Your stock money as a river that divides among the sectors"></svg><p class="note" id="hr-note" style="margin-top:6px"></p>
          ${Lab.chart('<svg class="pic" id="hr-pic" style="height:306px" role="img" aria-label="Family tree of the sectors with the weight each receives"></svg><p class="note">Left, a family tree that puts sectors that move together on nearby branches. Bars are the share of money it gives each. Black marks are your stock mix today, and an arrow means the mark is off the scale.</p>')}</div>
        <div><div class="tabs"><button data-mode="tree">Family Tree</button><button data-mode="dial">Trust Dial</button></div>
          <div id="hr-dial">${sliderRow('hr-g', 'How Much To Trust Past Links', '0% ignores how sectors moved together. 100% trusts it fully.', 0, 1, 0.01, c.s.gamma)}</div>
          <h3 style="margin:18px 0 4px">Yearly Swing Of Each Approach</h3><div id="hr-vols"></div>
          <button class="btn main" id="hr-use" style="margin-top:14px">Use these stock weights</button><p class="note" style="margin-top:8px">This reshuffles your stock money only. Treasuries, gold and cash stay put.</p></div></div>`;
    },
    wire(box) {
      Lab.slide('hr-g', 'hrp', 'gamma');
      box.querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-mode]'); if (b) Lab.ctx('hrp').set({ mode: b.dataset.mode }); };
      box.querySelector('#hr-use').onclick = () => {
        const c = Lab.ctx('hrp'), t = tree(c);
        c.apply('Done. Your stock money now follows these weights.', P => {
          const stock = MX.sum(P.w.slice(0, NSEC));
          t.w.forEach((x, i) => { P.w[i] = round1(stock * x); });
          P.preset = 'cus';
        });
      };
    },
    draw(c) {
      const t = tree(c), order = t.h.order, n = order.length;
      document.querySelectorAll('#lt-body [data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === t.mode));
      $('hr-dial').hidden = t.mode !== 'dial';
      $('hr-gv').textContent = pc(t.gamma);
      Lab.scene('hrp', [...t.w, ...t.yours], v => { const pic = $('hr-scene'); if (pic) Scene.river(pic, v, { order, names: Lab.SHORT }); }, [...t.w.map(() => 1 / n), ...t.yours]);
      $('hr-note').textContent = (t.mode === 'tree' ? 'All your stock money enters on the left and divides at each fork, with more going to the calmer side.' : 'The same forks, with each stream as wide as the share the dial gives.') +
        ' A wider stream means more money. The bar at each mouth is what you hold today.';
      const svg = $('hr-pic'), size = sizeOf(svg);
      if (size) {
        const [W] = size, row = 26, y = k => 10 + row * k + row / 2, treeW = Math.min(110, W * 0.2), nameW = W < 480 ? 108 : 132, x0 = treeW + nameW + 10, barW = W - x0 - 58;
        const top = Math.max(...t.w) * 1.9, mark = i => Math.min(1, t.yours[i] / top), hMax = t.h.merges[t.h.merges.length - 1].h, at = {};
        order.forEach((i, k) => { at[i] = [treeW - 4, y(k)]; });
        let lines = '';
        for (const m of t.h.merges) {                // each merge joins two branches at a depth set by their distance
          const a = at[m.a], b = at[m.b], x = 4 + (treeW - 8) * (1 - m.h / hMax);
          lines += G.L(a[0], a[1], x, a[1], K.ink, 1.5) + G.L(b[0], b[1], x, b[1], K.ink, 1.5) + G.L(x, a[1], x, b[1], K.ink, 1.5);
          at[m.id] = [x, (a[1] + b[1]) / 2];
        }
        svg.innerHTML = lines + order.map((i, k) => G.T(treeW + 6, y(k) + 5, Lab.SHORT[i], 'start', 600) +
          G.R(x0, y(k) - 7, barW * t.w[i] / top, 14, K.up) + G.L(x0 + barW * mark(i), y(k) - 10, x0 + barW * mark(i), y(k) + 10, K.plum, 3) +
          (t.yours[i] > top ? G.T(x0 + barW + 4, y(k) + 5, '›', 'start', 800) : '') + G.T(W - 2, y(k) + 5, pc(t.w[i], 1), 'end', 700)).join('');
        svg.style.height = (n * row + 20) + 'px';
      }
      const far = order.map(i => i).sort((a, b) => Math.abs(t.w[b] - t.yours[b]) - Math.abs(t.w[a] - t.yours[a]))[0];
      const who = t.own ? 'Your stock mix' : 'The index', gap = t.own ? `It gives ${ANAME[AS[far]]} ${pc(t.w[far])} where you hold ${pc(t.yours[far])}.`
        : 'You hold no stocks at the moment, so the black marks show the index for comparison.';
      $('hr-find').innerHTML = t.mode === 'tree'
        ? `<b>Split this way, your stocks would swing about ${pc(t.vol(t.w), 1)} a year. ${who} swings ${pc(t.vol(t.yours), 1)}.</b> ${gap}`
        : `<b>With ${pc(t.gamma)} trust in past links, your stocks would swing about ${pc(t.vol(t.w), 1)} a year. ${who} swings ${pc(t.vol(t.yours), 1)}.</b> ${gap}` +
          (t.dial.dropped ? ` ${t.dial.dropped === 1 ? 'One sector drops' : t.dial.dropped + ' sectors drop'} out, because the math would bet against ${t.dial.dropped === 1 ? 'it' : 'them'} and this portfolio can’t.` : '');
      const all = [t.own ? ['Your Stock Mix', t.yours, false] : null, ['The Index', Engine.MKT, false], ['Family Tree', t.h.w, t.mode === 'tree'],
        t.mode === 'dial' ? [`Dial At ${pc(t.gamma)}`, t.dial.w, true] : null, ['Ignore Past Links', Engine.bridge(t.cov, 0).w, false], ['Trust Them Fully', Engine.bridge(t.cov, 1).w, false]].filter(Boolean);
      const most = Math.max(...all.map(a => t.vol(a[1])));
      $('hr-vols').innerHTML = all.map(([name, w, on]) => barRow(name, pc(t.vol(w), 1), t.vol(w) / most * 100, { color: on ? 'var(--plum)' : 'var(--up)' })).join('');
      $('hr-use').disabled = !t.own;
    },
    idea: 'Harry Markowitz’s 1952 optimizer needs the inverse of the covariance matrix, and inverting a matrix estimated from limited data amplifies its errors. Richard Michaud called the result “error maximization” in 1989. In 2016 Marcos López de Prado sidestepped the inversion. Turn correlations into distances, cluster the holdings into a tree, line them up in tree order, and split the money top-down in inverse proportion to each branch’s variance. Peter Cotton showed in 2024 that the tree and the classic minimum-variance answer are two ends of one family. A 2026 preprint by Bernd Wuebben puts a dial between them and reports that the middle of the dial did best in his simulations.',
    general: R`d_{ij}=\sqrt{\tfrac12\,(1-\rho_{ij})}\qquad \alpha=1-\frac{V_L}{V_L+V_R}`,
    generalNote: 'd turns a correlation ρ into a distance for building the tree. At each cut, α is the share of money that goes to the left branch, where V is each branch’s variance.',
    example(c) {
      const t = tree(c);
      if (t.mode === 'dial') return {
        tex: R`P_{${q1(t.gamma, 2)}}=${q1(1 - t.gamma, 2)}\,\mathrm{diag}(\Sigma)+${q1(t.gamma, 2)}\,\Sigma\qquad w\propto P^{-1}\mathbf{1}`,
        note: 'The dial shrinks every correlation toward zero before the classic formula is applied. At 0% each sector’s weight is 1 over its variance. At 100% the measured correlations are used in full.'
      };
      const cut = t.h.splits[0];
      return {
        tex: R`\alpha=1-\frac{${q1(cut.vL, 4)}}{${q1(cut.vL, 4)}+${q1(cut.vR, 4)}}=${q1(cut.aL, 2)}`,
        note: `The first cut puts ${listOf(cut.L.map(i => Lab.SHORT[i]))} on one side and gives that side ${pc(cut.aL)} of the stock money. Each side is then cut again, down to single sectors.`
      };
    },
    papers: [
      { a: 'López de Prado, M.', y: 2016, t: 'Building Diversified Portfolios that Outperform Out of Sample', v: 'Journal of Portfolio Management 42(4), 59–69', id: 'doi:10.3905/jpm.2016.42.4.059' },
      { a: 'Michaud, R. O.', y: 1989, t: 'The Markowitz Optimization Enigma: Is “Optimized” Optimal?', v: 'Financial Analysts Journal 45(1), 31–42', id: 'doi:10.2469/faj.v45.n1.31' },
      { a: 'Cotton, P.', y: 2024, t: 'Schur Complementary Allocation: A Unification of Hierarchical Risk Parity and Minimum Variance Portfolios', v: 'arXiv 2411.05807', id: 'arxiv:2411.05807', pre: true },
      { a: 'Wuebben, B. J.', y: 2026, t: 'Beyond De Prado and Cotton: Hierarchical and Iterative Methods for General Mean-Variance Portfolios', v: 'arXiv 2604.23833', id: 'arxiv:2604.23833', pre: true }],
    assumptions: [
      'Sector volatilities and correlations from the 252 trading days to December 24, 2026 will persist.',
      'The tree uses single linkage, as in the 2016 paper. Other linkage rules give somewhat different trees.',
      'Only risk is used. Expected returns play no part, so this is not a forecast of which sectors will do well.',
      'The dial here is the simple shrinkage form the two preprints share, solved without short positions. Wuebben’s evidence for the middle of the dial comes from simulated data only.']
  });

  // =====================================================================================================
  // Effective Bets
  // =====================================================================================================
  // Name an uncorrelated source of risk by the holdings that dominate it.
  function describe(vec) {
    const byWeight = vec.map((_, i) => i).filter(i => i !== CASH).sort((a, b) => Math.abs(vec[b]) - Math.abs(vec[a]));
    const stocks = byWeight.filter(i => i < NSEC && Math.abs(vec[i]) > 0.12);
    if (stocks.length >= 7 && stocks.every(i => Math.sign(vec[i]) === Math.sign(vec[stocks[0]]))) return 'The Stock Market As A Whole';
    const big = byWeight.filter(i => Math.abs(vec[i]) >= 0.3).slice(0, 3);
    if (!big.length) return 'A Blend Of Many Holdings';
    const lead = Math.sign(vec[big[0]]), same = big.filter(i => Math.sign(vec[i]) === lead), other = big.filter(i => Math.sign(vec[i]) !== lead);
    const names = a => a.map(i => Lab.SHORT[i]).join(' And ');
    return other.length ? `${names(same)} Against ${names(other)}` : same.length === 1 ? `${names(same)} Alone` : names(same);
  }
  const betsIn = (f, w) => Engine.bets(Engine.regimeCov(f), w);
  const SHADE = [['var(--plum)', 'var(--onplum)'], ['var(--deep)', 'var(--bg)'], ['var(--up)', 'var(--ink)'], ['var(--sun)', 'var(--ink)'], ['var(--mid)', 'var(--ink)']];
  Lab.add({
    id: 'bets', group: 1, name: 'Effective Bets',
    q: 'Am I Really Diversified?',
    ask: 'Owning many things doesn’t help much if they all fall together. This counts how many truly separate bets you’re making.',
    words: [['Independent bet', 'Something that rises and falls for its own reasons, whatever the rest is doing.'], ['Risk', 'Here, how much your money moves up and down.'], ['Mix', 'How your money is split among stocks, bonds, gold and cash.']],
    defaults: { f: 0 },
    reading(c) {
      const calm = betsIn(0, c.M.w).n, rec = betsIn(3, c.M.w).n;
      const risky = Engine.volOf(Engine.regimeCov(0), c.M.w) > 1e-9;
      return risky ? { n: q1(calm), label: 'Separate Bets', note: `How many truly separate bets your mix makes in a steady year. In a recession, ${q1(rec)}.` }
        : { n: '–', label: 'Separate Bets', note: 'Your mix is all cash, so there is no risk to spread.' };
    },
    build() {
      return `<p class="find" id="bt-find"></p><div class="half">
        <div><svg class="pic" id="bt-scene" style="height:236px" role="img" aria-label="Twenty eggs, each five percent of your risk, in the baskets that hold them"></svg>
          <p class="note" style="margin:6px 0 14px">Twenty eggs, each 5% of your mix’s risk. A basket is a source of risk that moves on its own. Eggs in one basket break together.</p><div id="bt-rows"></div></div>
        <div><h3 style="margin-bottom:8px">Kind Of Year</h3><div class="pills" id="bt-kind">${REG.map((r, f) => `<button data-f="${f}">${r.n}</button>`).join('')}</div>
          <p class="note" style="margin-top:10px">In rougher years prices swing more and stocks move more alike, so separate bets merge.</p>
          <details class="more" style="margin-top:8px"><summary>Compare With The Preset Mixes</summary><div class="scroll" id="bt-tab"></div></details></div></div>`;
    },
    wire(box) { box.querySelector('#bt-kind').onclick = e => { const b = e.target.closest('[data-f]'); if (b) Lab.ctx('bets').set({ f: +b.dataset.f }); }; },
    draw(c) {
      const f = REG[c.s.f] ? c.s.f : 0, b = betsIn(f, c.M.w), parts = b.parts.filter(p => p.share >= 0.005);
      document.querySelectorAll('#bt-kind button').forEach(x => x.setAttribute('aria-pressed', +x.dataset.f === f));
      const shown = parts.slice(0, 4), rest = 1 - MX.sum(shown.map(p => p.share));
      // the baskets: eggs fly to their new basket when the kind of year changes
      const shares = [0, 1, 2, 3].map(k => shown[k]?.share || 0).concat(Math.max(0, rest)), counts = parts.length ? Scene.eggCounts(shares) : shares.map(() => 0);
      const pic = $('bt-scene'), eggs = Scene.eggTargets(pic, counts);
      if (eggs) {
        const d = { home: eggs.home, counts, shares, shades: SHADE.map((x, k) => k === 4 ? 'var(--soft)' : x[0]) }, W = pic.clientWidth;
        Lab.scene('bets', eggs.pos, v => { const svg = $('bt-scene'); if (svg) Scene.baskets(svg, v, d); }, eggs.pos.map((_, j) => j % 2 ? 14 : W * ((j >> 1) + 0.5) / Scene.EGGS));
      }
      $('bt-rows').innerHTML = shown.map((p, k) => barRow(`Bet ${k + 1}: ${describe(p.vec)}`, pc(p.share), p.share * 100, { color: SHADE[k][0] })).join('') +
        (rest > 0.005 ? barRow('The Rest', pc(rest), rest * 100, { color: 'var(--soft)' }) : '');
      $('bt-find').innerHTML = !parts.length ? '<b>Your mix is all cash, so there is no risk to split.</b>'
        : `<b>In a ${REG[f].n} year, your mix acts like ${q1(b.n)} separate ${Math.abs(b.n - 1) < 0.05 ? 'bet' : 'bets'}.</b> The biggest one carries ${pc(parts[0].share)} of the risk.`;
      const mixes = [['Your Mix', c.M.w]].concat(Object.keys(PRE).filter(k => k !== c.P.preset).map(k => [PRENAME[k], Engine.mixOn(c.M, PRE[k]).w]));
      $('bt-tab').innerHTML = '<table class="num"><tr><th>Mix</th>' + REG.map(r => `<th>${r.n}</th>`).join('') + '</tr>' +
        mixes.map(([name, w]) => `<tr><td>${name}</td>${REG.map((_, k) => `<td>${q1(betsIn(k, w).n)}</td>`).join('')}</tr>`).join('') + '</table>';
    },
    idea: 'Harry Markowitz made diversification a matter of arithmetic in 1952, but counting holdings says little when they move together. In 2009 Attilio Meucci proposed a count that can’t be fooled that way. Rotate the holdings into sources of risk that are uncorrelated with one another, the principal components of the covariance matrix. See what share of your portfolio’s variance each source carries. Then take the exponential of the entropy of those shares. Shannon’s entropy does here what it does everywhere: it counts how many equally likely things you are in effect choosing among. In 2015 Meucci, Santangelo and Deguest replaced principal components with “minimum-torsion” bets that stay closer to the original holdings. This tool uses the 2009 version.',
    general: R`p_k=\frac{\lambda_k\,(e_k^{\top}w)^{2}}{w^{\top}\Sigma\,w}\qquad N=\exp\!\Big(-\sum_k p_k\ln p_k\Big)`,
    generalNote: 'λ and e are the eigenvalues and eigenvectors of the covariance matrix Σ, and w your weights. p is the share of variance from each uncorrelated source, and N is the effective number of bets.',
    example(c) {
      const f = REG[c.s.f] ? c.s.f : 0, b = betsIn(f, c.M.w), p = b.parts.map(x => x.share);
      if (!p.length) return { tex: R`N=1`, note: 'A mix with no risk has nothing to split.' };
      const shares = p.slice(0, 3).map(x => q1(x, 2)).join(',\\ ') + (p.length > 3 ? ',\\ \\dots' : '');
      return {
        tex: R`p=(${shares})\qquad N=e^{${q1(Math.log(b.n), 2)}}=${q1(b.n, 2)}`,
        note: `One source carrying all the risk would give N = 1. ${p.length} equal sources would give ${p.length}. Your mix in a ${REG[f].n} year gives ${q1(b.n, 2)}.`
      };
    },
    papers: [
      { a: 'Meucci, A.', y: 2009, t: 'Managing Diversification', v: 'Risk 22(5), 74–79', id: 'ssrn:1358533' },
      { a: 'Meucci, A., Santangelo, A. and Deguest, R.', y: 2015, t: 'Risk Budgeting and Diversification Based on Optimized Uncorrelated Factors', v: 'Risk 28(11), 70–75' },
      { a: 'Markowitz, H.', y: 1952, t: 'Portfolio Selection', v: 'Journal of Finance 7(1), 77–91', id: 'doi:10.1111/j.1540-6261.1952.tb01525.x' }],
    assumptions: [
      'Sector volatilities and correlations are measured. Everything involving Treasuries, gold and cash is a guess.',
      'How a rough year reshapes the covariance matrix is a model assumption: bigger swings, and stock correlations pulled toward 1.',
      'Principal components are statistical objects. The plain-word names given to them here are rough readings of their largest loadings.',
      'Sources of risk are worked out among the holdings you own. A holding at zero weight is left out, so one holding alone always counts as one bet.',
      'Variance is the measure of risk, so fat tails and sudden events are left out of this count.']
  });
})();
