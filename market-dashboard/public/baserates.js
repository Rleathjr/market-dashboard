// baserates.js: the Base Rates screen, after Mauboussin. How long an edge in return on capital lasts by sector and
// industry, what margins are normal, and how often companies have grown at a given pace. Data is in base.js.
(() => {
  const B = App.state.base;                         // { sector, industry (−1 = whole sector), x: today's return, growth: measure, gx: growth in mind }
  const R = String.raw;
  const inSector = () => IBR.map((_, i) => i).filter(i => IBR[i][0] === B.sector);
  // The base rate on show: n name, r1 and r5 the share of an edge left after 1 and ~5 years, m the typical return.
  function current() {
    const a = B.industry < 0 ? null : IBR[B.industry], s = SBR[B.sector], cashFlowBased = B.sector === 'XLF' || B.sector === 'XLRE';
    return a ? { n: a[1], r1: a[2], r5: a[3], m: a[4], y5: 5, cashFlowBased } : { n: SECT[B.sector], r1: s[0], r5: s[1], m: s[2], y5: B.sector === 'XLF' ? 4 : 5, cashFlowBased };
  }

  // ---------- the fade chart: today's return sliding toward the typical one ----------
  function fade() {
    const c = current(), x = B.x, f1 = c.m + c.r1 * (x - c.m), f5 = c.r5 == null ? null : c.m + c.r5 * (x - c.m), top = Math.max(45, x) * 1.05;
    $('bxv').textContent = x + '%';
    const svg = $('fade'), size = sizeOf(svg);
    if (size) {
      const [W, H] = size, A = axes(W, H, -0.25, 5.6, 0, top, 'Years from now', 'Return on capital (%)', { l: 40, tx: [[0, 'Now'], [1, '1'], [c.y5, c.y5]] });
      const pts = [[0, x], [1, f1]];
      if (f5 != null) pts.push([c.y5, f5]);
      const spring = [], y1 = A.Y(x), y0 = A.Y(c.m), n = 36;   // a zigzag from today's return to the typical one
      for (let i = 0; i <= n; i++) spring.push([A.X(0) + (i && i < n ? Math.sin(i * Math.PI / 2) * 7 : 0), y1 + (y0 - y1) * i / n]);
      svg.innerHTML = A.s + guides(A, W, [10, 20, 30, 40]) + G.L(40, A.Y(c.m), W - 14, A.Y(c.m), K.deep, 3) +
        G.T(W - 14, A.Y(c.m) + (x < c.m ? -9 : 19), 'Typical ' + q1(c.m) + '%', 'end', 800, K.deep) + (Math.abs(y1 - y0) > 16 ? G.P(spring, K.soft, 1.5) : '') +
        G.P(pts.map(p => [A.X(p[0]), A.Y(p[1])]), K.plum, 4) +
        pts.map((p, i) => G.C(A.X(p[0]), A.Y(p[1]), 8, K.plum) + G.T(A.X(p[0]) + (i ? 0 : 12), A.Y(p[1]) + (x < c.m ? 24 : -14), q1(p[1]) + '%', i ? 'middle' : 'start', 800)).join('');
    }
    const left = c.r5 ?? c.r1, span = c.r5 == null ? 'one year' : (c.y5 === 4 ? 'four' : 'five') + ' years';
    $('fadeT').textContent = `A company in ${c.n} earning ${x}% today would be expected to earn about ${q1(f5 ?? f1)}% in ${span}. On average, ${Math.round(left * 100)}% of its gap from the typical company remains.`;
    tex(R`${q1(c.m)}+${left.toFixed(2)}\,(${x}-${q1(c.m)})\approx ${q1(f5 ?? f1)}\%`, $('be'));
  }

  // ---------- every industry: how long an edge lasts against the typical return ----------
  function industryMap() {
    const svg = $('imap'), size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, A = axes(W, H, 0.08, 0.68, 4.5, 16, 'Edge lasts longer →', 'Typical return on capital (%)', { l: 36 });
    const on = i => B.industry >= 0 ? i === B.industry : IBR[i][0] === B.sector, labelsAt = [];
    const dots = IBR.map((x, i) => [x, i]).filter(d => d[0][3] != null).sort((a, b) => on(a[1]) - on(b[1]));
    svg.innerHTML = A.s + guides(A, W, [6, 10, 14]) + dots.map(([x, i]) => {
      const X = A.X(x[3]), Y = A.Y(x[4]);
      let label = '';
      if (on(i)) {                                   // stack labels upward so they never overlap
        let y = Y - 13;
        while (labelsAt.some(q => Math.abs(q - y) < 16)) y -= 16;
        labelsAt.push(y);
        label = G.T(Math.max(40, Math.min(W - 14, X)), y, esc(x[1]), X > W * 0.68 ? 'end' : X < W * 0.3 ? 'start' : 'middle', 800);
      }
      return `<g data-mi="${i}" style="cursor:pointer">${G.C(X, Y, 18, 'transparent') + G.C(X, Y, on(i) ? 9 : 7, on(i) ? K.plum : K.up, on(i) ? 1 : 0.75) + label}</g>`;
    }).join('');
  }

  // ---------- what is normal in this sector ----------
  function margins() {
    const s = B.sector, mr = MAR[s], g = GDPR[s], byIndustry = DAM[s] || [];
    $('mar').innerHTML =
      (mr ? `<p><b>${mr[0]}%</b> average operating margin in this sector, 1950–2015. In most years it stayed between ${q1(mr[0] - mr[1])}% and ${q1(mr[0] + mr[1])}%.</p>` : '') +
      (g != null ? `<p style="margin-top:8px"><b>${g > 0.7 ? 'Closely tied' : g > 0.4 ? 'Partly tied' : 'Barely tied'} to the economy.</b> Its sales growth had a ${g.toFixed(2)} correlation with US growth.</p>` : '') +
      (byIndustry.length ? `<h3 style="margin:18px 0 6px">Operating Margins By Industry, January 2026</h3>` + byIndustry.map(d =>
        `<div class="dv num"><span>${d[0]}</span><span class="dvb"><i style="left:0;width:${d[1] / 45 * 100}%;background:var(--up)"></i></span><b>${q1(d[1])}%</b></div>`).join('') : '') +
      `<p class="note" style="margin-top:10px">Sources: ${mr ? link(SRC.book[1], SRC.book[0]) + ', ' : ''}${link(SRC.dam[1], SRC.dam[0])}.${s === 'XLC' ? ' The historical margin covers telecom only.' : ''}${s === 'XLF' ? ' Banks are left out, since operating margin doesn’t apply to them.' : ''}</p>`;
    const c = current(), narrow = B.industry >= 0 || s === 'XLRE', src = narrow ? SRC.moat : SRC.book;
    $('bnote').innerHTML = c.cashFlowBased
      ? `Mauboussin’s newer study leaves out financial and real estate companies, so this uses his 2016 figures. They measure cash flow return on investment (CFROI), which can’t be compared directly with other sectors. ${narrow ? 'Only a one-year figure and an average are published here.' : ''} Source: ${link(src[1], src[0])}.`
      : `Return on invested capital, US companies with at least $250 million in sales, 1970–2024. “Typical” is the median. Source: ${link(SRC.cap[1], SRC.cap[0])}.`;
  }

  // ---------- is that growth realistic? ----------
  function growth() {
    const d = GRO[B.growth], n = d.h.length, lo = d.lo + d.w, hi = d.lo + (n - 1) * d.w;
    B.gx = MX.clamp(B.gx, lo, hi);
    const gx = $('gx'); gx.min = lo; gx.max = hi; setIf('gx', B.gx); setIf('gk', B.growth);
    const x = B.gx, total = MX.sum(d.h);
    let above = 0;                                   // share of companies that grew at least this fast
    d.h.forEach((v, i) => { const a = d.lo + i * d.w; above += x <= a ? v : x >= a + d.w ? 0 : v * (a + d.w - x) / d.w; });
    const k = above / total * 100;
    $('gxv').textContent = pct(x, 0) + ' a year';
    const svg = $('ghist'), size = sizeOf(svg);
    if (size) {
      const [W, H] = size, A = axes(W, H, d.lo, d.lo + n * d.w, 0, Math.max(...d.h) * 1.08, 'Growth per year', 'Share of companies', { tx: (d.w === 5 ? [-20, 0, 20, 40] : [-40, 0, 40, 80]).map(v => [v, v + '%']) });
      svg.innerHTML = A.s + d.h.map((v, i) => {
        const a = d.lo + i * d.w, l = A.X(a) + 1, w = A.X(a + d.w) - A.X(a) - 2, cut = MX.clamp((x - a) / d.w, 0, 1);
        return G.R(l, A.Y(v), w, A.Y(0) - A.Y(v), K.mid) + (cut < 1 ? G.R(l + w * cut, A.Y(v), w * (1 - cut), A.Y(0) - A.Y(v), K.up) : '');
      }).join('') + G.L(A.X(x), A.Y(0), A.X(x), 24, K.plum, 3);
    }
    $('gT').innerHTML = `<b>${k < 1 ? 'Fewer than 1' : Math.round(k)} of 100 companies</b> grew at least this fast. The middle company grew ${d.med}% a year.`;
  }

  App.view('base', {
    init() {
      $('bsel').innerHTML = IDS.filter(i => i !== 'SPY').map(i => `<option value="${i}">${SECT[i]}</option>`).join('');
      tex(R`E[x_t]=\mu+r_t\,(x_0-\mu)`, $('bf'));
      $('tall').innerHTML = '<table class="num"><tr><th>Industry</th><th>Sector</th><th>Left After 1 Year</th><th>Left After 5 Years</th><th>Typical Return</th></tr>' + IBR.map(x =>
        `<tr><td>${x[1]}</td><td>${SECT[x[0]]}</td><td>${Math.round(x[2] * 100)}%</td><td>${x[3] == null ? '–' : Math.round(x[3] * 100) + '%'}</td><td>${q1(x[4])}%${x[1] === 'Banks' ? '*' : ''}</td></tr>`).join('') +
        '</table><p class="note" style="margin-top:8px">* Banks use the 2016 cash return measure.</p>';
      $('bsel').onchange = e => { B.sector = e.target.value; B.industry = -1; App.touch(); };
      $('bx').oninput = e => { B.x = +e.target.value; fade(); };          // only the fade chart depends on this slider
      $('gx').oninput = e => { B.gx = +e.target.value; growth(); };       // and only the histogram on this one
      $('gk').onchange = e => { B.growth = e.target.value; growth(); };
      $('v-base').addEventListener('click', e => {
        const pill = e.target.closest('[data-bi]'), dot = e.target.closest('[data-mi]');
        if (pill) { B.industry = +pill.dataset.bi; App.touch(); }
        if (dot) {
          B.industry = +dot.dataset.mi; B.sector = IBR[B.industry][0];
          if (IBR[B.industry][1] === SECT[B.sector]) B.industry = -1;      // an industry that is the whole sector
          App.touch();
        }
      });
    },
    render() {
      setIf('bsel', B.sector); setIf('bx', B.x);
      $('bind').innerHTML = `<button data-bi="-1" aria-pressed="${B.industry < 0}">Whole Sector</button>` + inSector().filter(i => IBR[i][1] !== SECT[B.sector]).map(i =>
        `<button data-bi="${i}" aria-pressed="${i === B.industry}">${esc(IBR[i][1])}</button>`).join('');
      fade(); industryMap(); margins(); growth();
    }
  });
})();
