// lab-evidence.js: three Lab tools about what evidence is worth.
//   voi    Value Of Information: the growth a forecast adds, against the bits it carries (Kelly 1956; Barron and Cover 1988)
//   noise  Spurious Information: how much measured co-movement is an artifact of short samples (Wishart 1928; Rice 2026)
//   dsr    Deflated Sharpe Ratio: a track record's confidence after counting every version tried (Bailey and López de Prado 2014)
(() => {
  const R = Lab.R, NSEC = Engine.NSEC, LN2 = Math.LN2;
  const points = (x, d = 1) => (x * 100).toFixed(d);  // log growth as points a year

  // =====================================================================================================
  // Value Of Information
  // =====================================================================================================
  const bySign = (M, lever) => { const yes = [], no = []; M.lev.forEach((l, i) => ((l[lever] || 0) > 0 ? yes : no).push(i)); return [['Yes', yes], ['No', no]]; };
  // Each question splits the twelve scenarios into its possible answers.
  const QUESTIONS = {
    kind: ['What Kind Of Year Is Coming?', () => Engine.FAM.map((g, f) => [REG[f].n, g])],
    rec: ['Recession Or Not?', () => [['Recession', Engine.FAM[3]], ['No Recession', [...Engine.FAM[0], ...Engine.FAM[1], ...Engine.FAM[2]]]]],
    scen: ['Which Exact Scenario?', () => SC.map((s, i) => [s.n, [i]])],
    growth: ['Will Growth Beat Its Usual Pace?', M => bySign(M, 'growth')],
    infl: ['Will Inflation Rise?', M => bySign(M, 'infl')],
    rate: ['Will Long-Term Yields Rise?', M => bySign(M, 'rate')]
  };
  let curveMemo = { key: '', pts: [] };
  function forecast(c) {
    const M = c.M, id = QUESTIONS[c.s.q] ? c.s.q : 'kind';
    const answers = QUESTIONS[id][1](M).filter(([, g]) => g.some(i => M.q[i] > 0)), A = answers.length, groups = answers.map(a => a[1]);
    if (A < 2) return { id, A, answers };
    const chance = 1 / A, acc = MX.clamp(num(+c.s.acc) ? +c.s.acc : 0.7, chance, 1);
    const key = M.key + '|' + id;
    if (curveMemo.key !== key) {                      // value at a spread of accuracies, reused until the model or question changes
      const base = Engine.growthOpt(M, M.q, M.w);
      curveMemo = { key, base, pts: range(chance, 1, 8).map(a => [a, Engine.infoValue(M, groups, a, base).value]) };
    }
    const v = Engine.infoValue(M, groups, acc, curveMemo.base);
    return { id, A, answers, chance, acc, v, curve: curveMemo.pts, best: curveMemo.pts[curveMemo.pts.length - 1][1], cap: v.bits * LN2 };
  }
  const holdings = w => w.map((x, a) => [x, a]).filter(p => p[0] >= 0.05).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([x, a]) => `${Lab.SHORT[a]} ${pc(x)}`).join(', ');
  Lab.add({
    id: 'voi', group: 2, name: 'Value Of Information',
    q: 'Is This Forecast Worth Paying For?',
    ask: 'A forecast only helps if it changes what you do. This shows how much faster your money could grow if you acted on a good one.',
    words: [['Forecast', 'Someone’s answer to the question you pick, given before the year begins.'], ['Extra growth', 'How much more your money would grow each year, compared with having no forecast.']],
    defaults: { q: 'kind', acc: 0.7 },
    reading(c) {
      const f = forecast(c);
      return f.A < 2 ? { n: '–', label: 'Value Of Information', note: 'Your odds leave this question with one answer.' }
        : { n: '+' + points(f.v.value) + '%', label: 'Value Of Information', note: `Extra growth a year from a forecast that is right ${pc(f.acc)} of the time.` };
    },
    build(c) {
      return `<p class="find" id="vi-find"></p><div class="half">
        <div><svg class="pic" id="vi-scene" role="img" aria-label="What you would hold after each thing the forecaster might say, against what you hold with no forecast"></svg>
          <p class="note" style="margin-top:10px">${['Stocks', 'Treasuries', 'Gold', 'Cash'].map((n, k) => `<span class="sw"><i style="background:${Scene.HOLD[k]}"></i>${n}</span>`).join('')}</p>
          <p class="note" style="margin-top:6px">Each branch is one thing the forecaster might say, thicker when it is said more often. The bar is what you would hold after hearing it. A forecast is worth something only when it changes what you hold.</p>
          ${Lab.chart('<svg class="pic" id="vi-pic" role="img" aria-label="Value of a forecast against how often it is right"></svg><p class="note">The curve starts flat. A forecast only a little better than chance is worth almost nothing, and most of the value arrives near certainty.</p>')}</div>
        <div><label for="vi-q"><b>The Question</b></label><select id="vi-q" style="width:100%;margin:6px 0 4px">${Object.keys(QUESTIONS).map(k => `<option value="${k}"${k === c.s.q ? ' selected' : ''}>${QUESTIONS[k][0]}</option>`).join('')}</select>
          ${sliderRow('vi-acc', 'How Often The Forecast Is Right', '<span id="vi-chance"></span>', 0, 100, 1, 70)}
          <p id="vi-side" style="margin-top:12px"></p><p id="vi-cap" style="margin-top:10px"></p>
          <details class="more" style="margin-top:8px"><summary>What You Would Hold After Each Answer</summary><div id="vi-plans"></div></details></div></div>`;
    },
    wire(box) {
      box.querySelector('#vi-q').onchange = e => Lab.ctx('voi').set({ q: e.target.value });
      box.querySelector('#vi-acc').oninput = e => Lab.ctx('voi').set({ acc: +e.target.value / 100 });
    },
    draw(c) {
      const f = forecast(c), acc = $('vi-acc');
      if (f.A < 2) {
        $('vi-find').innerHTML = '<b>Under your odds this question has only one possible answer,</b> so a forecast of it is worth nothing. Pick another question.';
        $('vi-pic').innerHTML = ''; $('vi-scene').innerHTML = ''; $('vi-side').textContent = ''; $('vi-cap').textContent = ''; $('vi-plans').innerHTML = ''; $('vi-accv').textContent = '–'; acc.disabled = true;
        return;
      }
      acc.disabled = false; acc.min = Math.ceil(f.chance * 100); setIf('vi-acc', Math.round(f.acc * 100));
      $('vi-accv').textContent = pc(f.acc);
      $('vi-chance').textContent = `A random guess among ${f.A} answers is right ${pc(f.chance)} of the time`;
      // the fork: up to four answers, the likeliest ones, in their usual order
      const prior = g => MX.sum(g.map(k => c.M.q[k])), split = w => [MX.sum(w.slice(0, NSEC)), w[Engine.BOND], w[Engine.GOLD], w[Engine.CASH]];
      const rows = f.v.plans.slice().sort((a, b) => prior(f.answers[b.answer][1]) - prior(f.answers[a.answer][1])).slice(0, 4).sort((a, b) => a.answer - b.answer);
      const base = split(f.v.base.w), d = { names: rows.map(p => f.answers[p.answer][0]), more: f.v.plans.length - rows.length };
      Lab.scene('voi-' + f.id + rows.length, rows.flatMap(p => [p.p, ...split(p.w)]).concat(base), v => { const pic = $('vi-scene'); if (pic) Scene.fork(pic, v, d); }, rows.flatMap(p => [p.p, ...base]).concat(base));
      const svg = $('vi-pic'), size = sizeOf(svg);
      if (size) {
        const [W, H] = size, top = Math.max(f.best * 100, 0.2) * 1.15;
        const A = axes(W, H, f.chance, 1, 0, top, 'How often the forecast is right', 'Extra growth a year', { l: 46, tx: [[f.chance, 'Chance', 'start'], [1, 'Always', 'end']] });
        const step = [0.1, 0.25, 0.5, 1, 2, 5].find(s => top / s <= 5) || 10, lines = [];
        for (let v = step; v <= top; v += step) lines.push(v);
        svg.innerHTML = A.s + guides(A, W, lines, v => '+' + q1(v, step < 1 ? 2 : 0)) +
          G.P([...f.curve.map(p => [A.X(p[0]), A.Y(p[1] * 100)]), [A.X(1), A.Y(0)], [A.X(f.chance), A.Y(0)]], 'none', 0, K.up, 0.35) +
          G.P(f.curve.map(p => [A.X(p[0]), A.Y(p[1] * 100)]), K.deep, 4) +
          G.L(A.X(f.acc), A.Y(0), A.X(f.acc), A.Y(f.v.value * 100), K.plum, 2) + G.C(A.X(f.acc), A.Y(f.v.value * 100), 8, K.plum) +
          (A.X(f.acc) > A.l + 80 ? G.T(A.X(f.acc) - 12, A.Y(f.v.value * 100) - 12, '+' + points(f.v.value, 2), 'end', 800) : G.T(A.X(f.acc) + 12, A.Y(f.v.value * 100) - 12, '+' + points(f.v.value, 2), 'start', 800));
      }
      $('vi-find').innerHTML = `<b>A forecaster who answers this right ${pc(f.acc)} of the time could add about ${points(f.v.value)}% to your growth each year.</b> One who is never wrong could add ${points(f.best)}%.`;
      $('vi-side').innerHTML = f.acc < 0.9995
        ? `In a year when the forecast is right, acting on it adds <b>${points(f.v.whenRight)}%</b>. When it is wrong, it costs you <b>${points(-f.v.whenWrong)}%</b>.`
        : 'A forecast that is never wrong can only help.';
      $('vi-cap').innerHTML = f.cap > 1e-9 ? `There’s a ceiling on what any forecast can add. For this one it’s ${points(f.cap)}% a year, for someone who could bet on the answer directly. Buying and holding these 14 things captures ${pc(Math.min(1, f.v.value / f.cap))} of that.` : '';
      $('vi-plans').innerHTML = f.v.plans.slice().sort((a, b) => b.p - a.p).map(p => `<p style="padding:6px 0;border-bottom:1px solid var(--line)"><b>${f.answers[p.answer][0]}</b> <span class="note">forecast ${pc(p.p)} of the time</span><br>${holdings(p.w)}</p>`).join('') +
        `<p class="note" style="margin-top:8px">With no forecast you would hold ${holdings(f.v.base.w)}. These are the fastest-growing mixes, so they are concentrated.</p>`;
    },
    idea: 'Kelly’s 1956 paper carried a second message beyond bet sizing: a gambler with inside information can grow wealth at a rate equal to the information reaching him. Andrew Barron and Thomas Cover proved in 1988 that this is a ceiling in any market. No forecast can raise your growth rate by more than its mutual information with the outcome. Roy Radner and Joseph Stiglitz had shown in 1984 that the first sliver of information is worth nothing at the margin, which is why the curve starts flat. Christopher Sims then turned the logic around in 2003: attention is the scarce thing, so investors must choose what to learn. Van Nieuwerburgh and Veldkamp used that in 2010 to explain why investors specialize. A 2026 preprint by Pohlschmidt and Zhu adds a caution: information helps on average before the fact, yet in particular scenarios acting on it leaves you worse off.',
    general: R`V=\sum_{y}P(y)\,\max_{w}\,g(w\mid y)\;-\;\max_{w}\,g(w)\ \le\ I(X;Y)`,
    generalNote: 'g is long-run growth, w the mix, y the forecast and X the true answer. The left side is what the forecast is worth to you. The right side is the mutual information between forecast and truth.',
    example(c) {
      const f = forecast(c);
      if (f.A < 2) return { tex: R`V=0`, note: 'A question with one possible answer carries no information.' };
      return {
        tex: R`V=${points(f.v.value, 2)}\%\ \le\ ${q1(f.v.bits, 2)}\ \text{bits}\times\ln 2=${points(f.cap)}\%`,
        note: `Growth is measured in natural-log units, so bits are multiplied by ln 2. The ceiling is reached only where each answer can be bet on directly. A wrong forecast is assumed to name one of the other ${f.A - 1} answers at random.`
      };
    },
    papers: [
      { a: 'Barron, A. R. and Cover, T. M.', y: 1988, t: 'A Bound on the Financial Value of Information', v: 'IEEE Transactions on Information Theory 34(5), 1097–1100' },
      { a: 'Kelly, J. L.', y: 1956, t: 'A New Interpretation of Information Rate', v: 'Bell System Technical Journal 35(4), 917–926', id: 'doi:10.1002/j.1538-7305.1956.tb03809.x' },
      { a: 'Radner, R. and Stiglitz, J. E.', y: 1984, t: 'A Nonconcavity in the Value of Information', v: 'In Bayesian Models in Economic Theory, North-Holland, 33–52' },
      { a: 'Sims, C. A.', y: 2003, t: 'Implications of Rational Inattention', v: 'Journal of Monetary Economics 50(3), 665–690', id: 'doi:10.1016/S0304-3932(03)00029-1' },
      { a: 'Van Nieuwerburgh, S. and Veldkamp, L.', y: 2010, t: 'Information Acquisition and Under-Diversification', v: 'Review of Economic Studies 77(2), 779–805' },
      { a: 'Pohlschmidt, T. and Zhu, S.', y: 2026, t: 'Ex Ante and Scenario-Conditional Value of Information in Dynamic Portfolio Choice', v: 'arXiv 2610.14821', id: 'arxiv:2610.14821', pre: true }],
    assumptions: [
      'The forecast arrives once a year, before you choose the mix, and you then hold the mix that grows fastest given what you heard.',
      'A wrong forecast names one of the other answers at random. Real forecasters make patterned mistakes.',
      'Value is counted in long-run growth, which suits an investor who cares about compounding and nothing else.',
      'The model portfolio can’t borrow or sell short, which is the main reason so little of the ceiling is captured.']
  });

  // =====================================================================================================
  // Spurious Information
  // =====================================================================================================
  const ABBR = ['Tech', 'Financ.', 'Energy', 'Health', 'Discr.', 'Staples', 'Indust.', 'Util.', 'Mater.', 'Real Est.', 'Comm.'];
  const PAIRS = NSEC * (NSEC - 1) / 2;
  // Two independent series of daily moves and the correlation luck gives them. The same seed gives the same days,
  // so moving the slider lengthens or shortens the same pair.
  let pairSeed = 62, pairFresh = true, pairMemo = { key: '' };
  function strangers(T) {
    const key = T + '|' + pairSeed;
    if (pairMemo.key === key) return pairMemo;
    const rand = Anim.rng(pairSeed), a = new Float64Array(T + 1), b = new Float64Array(T + 1);
    let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let t = 1; t <= T; t++) {
      const x = rand.n(), y = rand.n();
      a[t] = a[t - 1] + x; b[t] = b[t - 1] + y;
      sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y;
    }
    const r = (sab - sa * sb / T) / Math.sqrt((saa - sa * sa / T) * (sbb - sb * sb / T));
    return (pairMemo = { key, a, b, r });
  }
  function sample(c) {
    const T = Math.round(MX.clamp(+c.s.T || 252, 30, 750)), floor = Engine.corrFloor(T, PAIRS), shared = Engine.sharedBits(COR), noise = Engine.noiseBits(NSEC, T);
    let clear = 0;
    for (let i = 1; i < NSEC; i++) for (let j = 0; j < i; j++) if (Math.abs(COR[i][j]) > floor) clear++;
    return { T, floor, shared, noise, clear };
  }
  Lab.add({
    id: 'noise', group: 2, name: 'Spurious Information',
    q: 'Is This Pattern Real, Or Just Chance?',
    ask: 'Two things can seem to move together by luck, especially when you’ve only watched them for a short time. This shows which links are strong enough to trust.',
    words: [['Link', 'How closely two things move together. Statisticians call it correlation. It runs from −1 (always opposite) through 0 (unrelated) to 1 (always together).'], ['Sector', 'One part of the stock market, such as energy or health care.'], ['Trading day', 'A day the stock market is open. There are about 252 in a year.']],
    defaults: { T: 252 },
    reading(c) { const s = sample(c); return { n: `${s.clear}/${PAIRS}`, label: 'Links You Can Trust', note: `Links between sectors strong enough to trust after ${s.T} days of data. The rest could be luck.` }; },
    build(c) {
      pairFresh = true;
      return `<p class="find" id="ns-find"></p><div class="half">
        <div><svg class="pic" id="ns-scene" role="img" aria-label="A web joining the sector pairs whose link is strong enough to trust"></svg>
          <p class="note" style="margin-top:6px">A solid line joins two sectors whose link you can trust. It is blue when they move together and red when they move apart, and thicker when the link is stronger. A dotted line could be luck.</p>
          ${Lab.chart('<svg class="pic" id="ns-pic" role="img" aria-label="Which sector pairs have links strong enough to trust"></svg><p class="note">Each square is one pair of sectors, the one at the end of its row and the one above its column. Blue pairs move together and red pairs move apart. Grey ones could be luck.</p>', 'See The Grid')}</div>
        <div>${sliderRow('ns-T', 'Days Of Data', 'These links were measured over 252 trading days, about a year', 30, 750, 10, c.s.T)}<p id="ns-info" style="margin-top:12px"></p><p id="ns-edge" style="margin-top:10px"></p>
          <h3 style="margin-top:22px">Two Strangers</h3><svg class="pic" id="ns-pair" style="height:120px;margin-top:10px" role="img" aria-label="Two unrelated random series drawn side by side"></svg>
          <p id="ns-luck" style="margin-top:8px"></p><button class="btn" id="ns-deal" style="margin-top:10px">Deal two more</button></div></div>`;
    },
    wire(box) { Lab.slide('ns-T', 'noise', 'T'); box.querySelector('#ns-deal').onclick = () => { pairSeed++; pairFresh = true; Lab.ctx('noise').set({}); }; },
    draw(c) {
      const s = sample(c);
      $('ns-Tv').textContent = s.T + ' days';
      Lab.scene('noise', [s.floor], v => { const pic = $('ns-scene'); if (pic) Scene.web(pic, v, { cor: COR, names: ABBR }); }, [0]);
      // two series with nothing in common, to show how large a correlation luck alone produces
      const pair = strangers(s.T), pairPic = $('ns-pair');
      if (pairFresh) { pairFresh = false; Anim.play('lab:noise-pair', 900, k => Scene.strangers(pairPic, [k], pair)); } else if (!Anim.playing('lab:noise-pair')) Scene.strangers(pairPic, [1], pair);
      $('ns-luck').innerHTML = `Two series of coin flips with nothing in common, over ${s.T} days. By luck alone, the link between them measures <b>${Math.abs(pair.r) < 0.005 ? '0.00' : signed(pair.r, 2)}</b>, ` +
        (Math.abs(pair.r) > s.floor ? 'which would pass for a real link.' : `too weak to trust, since anything under ${q1(s.floor, 2)} could be luck.`);
      const svg = $('ns-pic'), size = sizeOf(svg);
      if (size) {
        const [W] = size, cell = Math.min(34, (W - 66) / (NSEC - 1)), y = i => 4 + i * cell;
        let o = '';
        for (let i = 0; i < NSEC; i++) {
          for (let j = 0; j < i; j++) {
            const r = COR[i][j], on = Math.abs(r) > s.floor;
            o += `<rect x="${q1(j * cell)}" y="${q1(y(i))}" width="${q1(cell - 2)}" height="${q1(cell - 2)}" fill="${on ? (r > 0 ? K.up : K.dn) : K.mid}" opacity="${on ? q1(0.4 + 0.6 * Math.abs(r), 2) : 1}"><title>${SECT[AS[i]]} and ${SECT[AS[j]]}: ${q1(r, 2)}${on ? '' : ', could be luck'}</title></rect>`;
          }
          o += G.T(i * cell + 5, y(i) + cell / 2 + 4, ABBR[i], 'start', 600);
        }
        svg.innerHTML = o;
        svg.style.height = q1(NSEC * cell + 8) + 'px';
      }
      $('ns-find').innerHTML = `<b>With ${s.T} days of data, ${s.clear} of the ${PAIRS} links between sectors are strong enough to trust.</b> Any link weaker than ${q1(s.floor, 2)}, on a scale from 0 to 1, could be luck.`;
      $('ns-info').innerHTML = `<b>How much is luck?</b> With ${s.T} days of data, luck alone could create ${s.noise < s.shared ? 'about ' + pc(s.noise / s.shared) + ' of the pattern you see here' : 'as much pattern as you see here'}.`;
      // strongest link that survives, and the strongest one that doesn't
      const all = [];
      for (let i = 1; i < NSEC; i++) for (let j = 0; j < i; j++) all.push([Math.abs(COR[i][j]), COR[i][j], i, j]);
      all.sort((a, b) => b[0] - a[0]);
      const lost = all.find(p => p[0] <= s.floor), name = p => `${SECT[AS[p[2]]]} with ${SECT[AS[p[3]]]} (${q1(p[1], 2)})`;
      $('ns-edge').innerHTML = (s.clear ? `Strongest link: ${name(all[0])}.` : 'No link survives.') + (lost ? ` Strongest link that could still be luck: ${name(lost)}.` : '');
    },
    idea: 'John Wishart worked out in 1928 how a covariance matrix estimated from a sample scatters around the truth. In 1967 Vladimir Marchenko and Leonid Pastur found the law that the eigenvalues of pure noise follow, and in 1999 Laloux, Cizeau, Bouchaud and Potters showed that most eigenvalues of a measured stock correlation matrix sit inside that noise band. A 2026 preprint by James Rice applies the same mathematics to information itself. Mutual information estimated from a sample contains a predictable excess that depends on how many series and how many observations you have, and not on any real link between them. He calls it spurious information. In his test on industry returns, adding 24 columns of pure noise raised the naive estimate by almost half while the corrected one barely moved.',
    general: R`\hat I=-\tfrac12\log_2\det\hat R\qquad \mathbb{E}\big[\hat I\big]-I=\BR\frac{1}{2\ln 2}\sum_{i=1}^{N}\Big[\psi\!\big(\tfrac{n}{2}\big)-\psi\!\big(\tfrac{n-i+1}{2}\big)\Big]`,
    generalNote: 'Î is the information N series appear to share, from their sample correlation matrix. The right side is how much of it pure noise creates with n = T − 1 observations. ψ is the digamma function.',
    example(c) {
      const s = sample(c), n = s.T - 1;
      return {
        tex: R`\frac{1}{2\ln 2}\sum_{i=1}^{11}\Big[\psi\!\big(\tfrac{${n}}{2}\big)-\psi\!\big(\tfrac{${n + 1}-i}{2}\big)\Big]=${q1(s.noise, 3)}\ \text{bits}`,
        note: `Eleven sectors and ${s.T} days. The floor for a single pair is tanh(z ⁄ √(T − 3)) = ${q1(s.floor, 2)}, with z chosen so that all ${PAIRS} pairs together leave a 1 in 20 chance of one false alarm.`
      };
    },
    papers: [
      { a: 'Rice, J.', y: 2026, t: 'Spurious Information in Large Markets: Random Matrix Laws for Entropy, Mutual Information and the Value of Information', v: 'arXiv 2611.30998', id: 'arxiv:2611.30998', pre: true },
      { a: 'Laloux, L., Cizeau, P., Bouchaud, J.-P. and Potters, M.', y: 1999, t: 'Noise Dressing of Financial Correlation Matrices', v: 'Physical Review Letters 83(7), 1467–1470', id: 'doi:10.1103/PhysRevLett.83.1467' },
      { a: 'Marchenko, V. A. and Pastur, L. A.', y: 1967, t: 'Distribution of Eigenvalues for Some Sets of Random Matrices', v: 'Matematicheskii Sbornik 72(114), 507–536' },
      { a: 'Wishart, J.', y: 1928, t: 'The Generalised Product Moment Distribution in Samples from a Normal Multivariate Population', v: 'Biometrika 20A, 32–52' }],
    assumptions: [
      'Daily returns are independent and bell-shaped. Real returns have fat tails and clustered volatility, so the true noise is larger than shown.',
      'The slider asks what these same correlations would be worth had they come from more or fewer days. It doesn’t re-measure them.',
      'The bias formula is the many-series form of the one in the preprint. It follows from Wishart’s law and was checked against simulation for this page.',
      'The floor uses Fisher’s transform with a Bonferroni correction for all 55 pairs, which errs on the cautious side.']
  });

  // =====================================================================================================
  // Deflated Sharpe Ratio
  // =====================================================================================================
  const TRIES = [1, 2, 3, 5, 10, 20, 50, 100, 200, 500, 1000];
  // Simulate `tries` strategies with no skill over `months`, each swinging 10% a year. Returns up to 40 of their
  // paths for drawing (cumulative gain in percent), the path with the highest Sharpe ratio, and that ratio.
  let runSeed = 3, runFresh = true, runMemo = { key: '' };
  function luckyRuns(tries, months) {
    const key = tries + '|' + months + '|' + runSeed;
    if (runMemo.key === key) return runMemo;
    const rand = Anim.rng(runSeed), sd = 10 / Math.sqrt(12), runs = [];
    let best = null, bestSR = -Infinity;
    for (let n = 0; n < tries; n++) {
      const path = new Float64Array(months + 1);
      let sum = 0, squares = 0;
      for (let t = 1; t <= months; t++) { const x = sd * rand.n(); path[t] = path[t - 1] + x; sum += x; squares += x * x; }
      const mean = sum / months, spread = Math.sqrt(Math.max(1e-12, (squares - sum * mean) / Math.max(1, months - 1))), sr = mean / spread * Math.sqrt(12);
      if (sr > bestSR) { bestSR = sr; best = path; }
      if (n < 40) runs.push(path);
    }
    return (runMemo = { key, runs, best, bestSR });
  }
  function record(c) {
    const sr = MX.clamp(num(+c.s.sr) ? +c.s.sr : 1, 0, 3), years = MX.clamp(+c.s.years || 3, 0.5, 20);
    const at = TRIES.reduce((best, n, i) => Math.abs(n - c.s.tries) < Math.abs(TRIES[best] - c.s.tries) ? i : best, 5), tries = TRIES[at];
    return { sr, years, tries, at, d: Engine.deflatedSharpe(sr, years, tries), need: Engine.yearsNeeded(sr, tries), months: Math.max(3, Math.round(years * 12)) };
  }
  Lab.add({
    id: 'dsr', group: 2, name: 'Deflated Sharpe Ratio',
    q: 'Is This Person Skilled, Or Just Lucky?',
    ask: 'If enough people flip coins, someone gets ten heads in a row. Test enough strategies and one will look brilliant by luck too.',
    words: [['Sharpe ratio', 'A score for how much an investment earned for the bumps along the way. Higher is better. Above 1 is usually seen as good.'], ['Track record', 'How an investment did in the past.'], ['Versions tried', 'Every strategy that was tested, including the ones thrown away. More tries means more chances to get lucky.'], ['Deflated', 'Marked down to allow for all those tries.']],
    defaults: { sr: 1, years: 3, tries: 20 },
    reading(c) { const r = record(c); return { n: pc(r.d.dsr), label: 'Skill, Not Luck', note: `How sure you can be that a good ${+q1(r.years)}-year record is skill, when it was the best of ${r.tries} ${r.tries === 1 ? 'try' : 'tries'}.` }; },
    build(c) {
      const r = record(c);
      runFresh = true;
      return `<p class="find" id="ds-find"></p><div class="half">
        <div><svg class="pic" id="ds-scene" role="img" aria-label="Strategies with no skill, the luckiest of them, and the record being judged"></svg>
          <p class="note" style="margin-top:8px"><span class="sw"><i style="background:var(--ink)"></i>The Record</span><span class="sw"><i style="background:var(--deep)"></i><span id="ds-key"></span></span><span class="sw"><i style="background:var(--soft)"></i>No Skill</span></p>
          <p id="ds-run" style="margin-top:10px"></p><button class="btn" id="ds-again" style="margin-top:10px">Run it again</button>
          <p class="note" style="margin-top:8px">Each thin line is a strategy with no skill at all, scaled to swing 10% a year. The straight line is a steady record with the Sharpe ratio you set.</p>
          ${Lab.chart('<svg class="pic" id="ds-pic" role="img" aria-label="Confidence in a track record as it gets longer"></svg><p class="note">The thick line counts every version tried. The thin line is what the record would earn if it were the only one. The dashed line is 95%.</p>')}</div>
        <div>${sliderRow('ds-sr', 'Sharpe Ratio Of The Record', 'Return above cash, divided by its swings. Higher is better.', 0, 3, 0.05, r.sr)}
          ${sliderRow('ds-years', 'Years Of Record', 'How long it has been running', 0.5, 20, 0.5, r.years)}
          ${sliderRow('ds-tries', 'Versions Tried', 'Count the ones that were dropped too', 0, TRIES.length - 1, 1, r.at)}
          <p id="ds-side" style="margin-top:12px"></p></div></div>`;
    },
    wire(box) {
      Lab.slide('ds-sr', 'dsr', 'sr'); Lab.slide('ds-years', 'dsr', 'years');
      box.querySelector('#ds-tries').oninput = e => Lab.ctx('dsr').set({ tries: TRIES[+e.target.value] });
      box.querySelector('#ds-again').onclick = () => { runSeed++; runFresh = true; Lab.ctx('dsr').set({}); };
    },
    draw(c) {
      const r = record(c), d = r.d;
      $('ds-srv').textContent = q1(r.sr, 2); $('ds-yearsv').textContent = q1(r.years) + (r.years === 1 ? ' year' : ' years'); $('ds-triesv').textContent = r.tries.toLocaleString('en-US');
      // the field of lucky runs
      const run = luckyRuns(r.tries, r.months), field = { runs: run.runs, best: run.best, end: r.sr * r.years * 10, years: r.years }, pic = $('ds-scene');
      if (runFresh) { runFresh = false; Anim.play('lab:dsr-run', 1200, k => Scene.records(pic, [k], field)); } else if (!Anim.playing('lab:dsr-run')) Scene.records(pic, [1], field);
      const many = r.tries.toLocaleString('en-US');
      $('ds-key').textContent = r.tries > 1 ? 'Luckiest Of ' + many : 'One Try With No Skill';
      $('ds-run').innerHTML = (r.tries > 1 ? `In this run, the luckiest of ${many} worthless strategies scored a Sharpe ratio of <b>${q1(run.bestSR, 2)}</b>.` : `In this run, one worthless strategy scored a Sharpe ratio of <b>${q1(run.bestSR, 2)}</b>.`) +
        ` The record’s is ${q1(r.sr, 2)}${r.sr > run.bestSR ? ', which is higher.' : ', which is no better.'}`;
      const svg = $('ds-pic'), size = sizeOf(svg);
      if (size) {
        const [W, H] = size, ys = range(0.5, 20, 78), A = axes(W, H, 0, 20, 0, 1.04, 'Years of record', 'Confidence it is skill', { l: 50, tx: [[5, '5'], [10, '10'], [15, '15'], [20, '20']] });
        const line = n => ys.map(y => [A.X(y), A.Y(Engine.deflatedSharpe(r.sr, y, n).dsr)]);
        svg.innerHTML = A.s + guides(A, W, [0.25, 0.5, 0.75, 1], v => pc(v)) + G.L(A.X(0), A.Y(0.95), A.X(20), A.Y(0.95), K.soft, 2, '5 4') +
          (r.tries > 1 ? G.P(line(1), K.up, 2.5) : '') + G.P(line(r.tries), K.deep, 4) +
          G.L(A.X(r.years), A.Y(0), A.X(r.years), A.Y(d.dsr), K.plum, 2) + G.C(A.X(r.years), A.Y(d.dsr), 8, K.plum) +
          (A.X(r.years) > A.l + 70 ? G.T(A.X(r.years) - 12, A.Y(d.dsr) - 12, pc(d.dsr), 'end', 800) : G.T(A.X(r.years) + 14, A.Y(d.dsr) + 22, pc(d.dsr), 'start', 800));
      }
      $('ds-find').innerHTML = `<b>You can be ${pc(d.dsr)} sure this record is skill and not luck.</b> ` +
        (r.tries > 1 ? `On its own it would look ${pc(d.psr)} sure, but it was the best of ${r.tries.toLocaleString('en-US')}.` : 'Only one version was tried, so nothing needs marking down.');
      $('ds-side').innerHTML = (r.tries > 1 ? `Luck alone would hand the best of ${r.tries.toLocaleString('en-US')} worthless strategies a score of about <b>${q1(d.luck, 2)}</b> over ${q1(r.years)} years. ` : '') +
        `` +
        (r.sr <= 0 ? '' : d.dsr >= 0.95 ? 'This record is already past 95% sure.' : r.need ? `With this score, it would take <b>${q1(r.need)} years</b> of results to be 95% sure.` : 'With this score, even 100 years of results wouldn’t make you 95% sure.');
    },
    idea: 'William Sharpe’s ratio dates from 1966, but its sampling error was pinned down only in 2002, when Andrew Lo showed how wide the uncertainty around a measured Sharpe ratio is. Selection is the harder problem. A researcher who tries twenty variations and reports the best has not measured a Sharpe ratio. He has measured the largest of twenty noisy ones. In 2014 David Bailey and Marcos López de Prado worked out how large that maximum is expected to be when nothing works, and subtracted it. Harvey, Liu and Zhu made the same point about published research in 2016: with hundreds of factors already tested, they argued a new one should clear a t-statistic of 3.0 and not the usual 2.0.',
    general: R`\mathrm{DSR}=\Phi\!\left(\frac{(\widehat{SR}-SR_0)\sqrt{T-1}}{\sqrt{1+\tfrac12\widehat{SR}^{2}}}\right)\qquad SR_0=\sqrt{V}\,\Big[(1-\gamma)\,\Phi^{-1}\!\big(1-\tfrac1N\big)\BR+\gamma\,\Phi^{-1}\!\big(1-\tfrac{1}{Ne}\big)\Big]`,
    generalNote: 'SR-hat is the record’s Sharpe ratio per period over T periods. SR₀ is the best Sharpe ratio that N worthless tries would be expected to show, V is the variance of the tries’ Sharpe ratios, γ ≈ 0.577 is Euler’s constant and Φ is the bell curve’s distribution function.',
    example(c) {
      const r = record(c), m = r.sr / Math.sqrt(12), m0 = r.d.luck / Math.sqrt(12);
      return {
        tex: R`\Phi\!\left(\frac{(${q1(m, 3)}-${q1(m0, 3)})\sqrt{${r.months - 1}}}{\sqrt{1+\tfrac12\,(${q1(m, 3)})^{2}}}\right)=${q1(r.d.dsr, 3)}`,
        note: `Sharpe ratios are monthly inside the formula: ${q1(r.sr, 2)} a year is ${q1(m, 3)} a month, and the luck benchmark is ${q1(m0, 3)}. T is ${r.months} months, and V is taken as 1 ⁄ (T − 1), the scatter of a worthless strategy’s Sharpe ratio.`
      };
    },
    papers: [
      { a: 'Bailey, D. H. and López de Prado, M.', y: 2014, t: 'The Deflated Sharpe Ratio: Correcting for Selection Bias, Backtest Overfitting, and Non-Normality', v: 'Journal of Portfolio Management 40(5), 94–107', id: 'doi:10.3905/jpm.2014.40.5.094' },
      { a: 'Harvey, C. R., Liu, Y. and Zhu, H.', y: 2016, t: '… and the Cross-Section of Expected Returns', v: 'Review of Financial Studies 29(1), 5–68', id: 'doi:10.1093/rfs/hhv059' },
      { a: 'Lo, A. W.', y: 2002, t: 'The Statistics of Sharpe Ratios', v: 'Financial Analysts Journal 58(4), 36–52' },
      { a: 'Sharpe, W. F.', y: 1966, t: 'Mutual Fund Performance', v: 'Journal of Business 39(1), 119–138' }],
    assumptions: [
      'Monthly returns are independent and bell-shaped. Skew and fat tails, which the full formula adjusts for, would lower the confidence further.',
      'Every version tried is independent of the others and worthless on average. Versions that resemble each other count as fewer tries.',
      'The count of versions is honest. It should include every variation that was looked at and dropped.',
      '“Confidence” is the chance the true Sharpe ratio is above the luck benchmark, given this model. It is not a promise about the future.']
  });
})();
