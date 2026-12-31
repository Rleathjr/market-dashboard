// assets.js: the Assets screen. One group of assets at a time: rates, bonds, commodities, crypto, private markets.
// Prices come from /api/assets (src/worker.js) when a group is opened, and are reused for five minutes.
(() => {
  const GROUPS = [['rates', 'Rates'], ['bonds', 'Fixed Income'], ['commodities', 'Commodities'], ['crypto', 'Crypto'], ['privates', 'Privates']];
  // Every asset by id: its name, a few words on what it is, and how its number is written.
  const usd2 = x => '$' + x.toLocaleString('en-US', { minimumFractionDigits: x < 1000 ? 2 : 0, maximumFractionDigits: x < 1000 ? 2 : 0 });
  const RATE = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(2) + '%';
  const ABOUT = {
    DGS3MO: ['3-Month Treasury', ''], DGS1: ['1-Year Treasury', ''], DGS2: ['2-Year Treasury', 'Follows what the Fed is expected to do'], DGS5: ['5-Year Treasury', ''], DGS10: ['10-Year Treasury', 'The benchmark for mortgages and company debt'], DGS30: ['30-Year Treasury', ''],
    DFF: ['Fed Funds Rate', 'What banks charge each other overnight'], SOFR: ['SOFR', 'Overnight loans backed by Treasuries'], DPRIME: ['Bank Prime Rate', 'Where many business and card loans start'],
    T10Y2Y: ['10-Year Minus 2-Year', 'Below zero has often come before a recession'], DFII10: ['10-Year Real Yield', 'After expected inflation'], T10YIE: ['Expected Inflation', 'Yearly average over ten years'],
    SHY: ['Short Treasuries', '1 to 3 years'], IEF: ['Medium Treasuries', '7 to 10 years'], TLT: ['Long Treasuries', '20 years and more'], TIP: ['Inflation-Protected', 'Treasuries that rise with prices'], LQD: ['Investment Grade', 'Debt of stronger companies'], HYG: ['High Yield', 'Debt of weaker companies'], MUB: ['Municipal', 'States and cities'], EMB: ['Emerging Markets', 'Government debt in dollars'],
    gold: ['Gold', 'Per ounce'], silver: ['Silver', 'Per ounce'], oil: ['WTI Crude Oil', 'Per barrel'], brent: ['Brent Crude Oil', 'Per barrel'], gas: ['Natural Gas', 'Henry Hub, per million BTU'], CPER: ['Copper Fund', 'CPER'], CORN: ['Corn Fund', 'CORN'], WEAT: ['Wheat Fund', 'WEAT'], SOYB: ['Soybean Fund', 'SOYB'],
    BTC: ['Bitcoin', 'BTC'], ETH: ['Ethereum', 'ETH'], SOL: ['Solana', 'SOL'], XRP: ['XRP', 'XRP'], ADA: ['Cardano', 'ADA'], DOGE: ['Dogecoin', 'DOGE'],
    PSP: ['Listed Private Equity', 'A fund of listed private equity firms'], GPZ: ['Alternative Managers', 'A fund of firms that run private assets'], BIZD: ['Private Credit Lenders', 'A fund of listed lenders to private firms'], BX: ['Blackstone', 'BX'], KKR: ['KKR', 'KKR'], APO: ['Apollo', 'APO']
  };
  const FUNDS = new Set(['SHY', 'IEF', 'TLT', 'TIP', 'LQD', 'HYG', 'MUB', 'EMB', 'PSP', 'GPZ', 'BIZD']);
  const PARTS = {
    rates: [['Treasury Yields', ['DGS3MO', 'DGS1', 'DGS2', 'DGS5', 'DGS10', 'DGS30']], ['Short-Term Rates', ['DFF', 'SOFR', 'DPRIME']], ['What The Curve Says', ['T10Y2Y', 'DFII10', 'T10YIE']]],
    bonds: [['Government', ['SHY', 'IEF', 'TLT', 'TIP']], ['Credit', ['LQD', 'HYG', 'MUB', 'EMB']]],
    commodities: [['Metals', ['gold', 'silver', 'CPER']], ['Energy', ['oil', 'brent', 'gas']], ['Crops', ['CORN', 'WEAT', 'SOYB']]],
    crypto: [['Largest Coins', ['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE']]],
    privates: [['Listed Stand-Ins', ['PSP', 'GPZ', 'BIZD']], ['Largest Managers', ['BX', 'KKR', 'APO']]]
  };
  const FRED = () => `${link('https://fred.stlouisfed.org', 'FRED')}`, FINNHUB = () => link('https://finnhub.io', 'Finnhub');
  const NOTE = {
    rates: () => `Changes are in basis points: 100 make one percentage point. Rates are published a business day or so late, so the 10-year here can differ from the live one on the Economy screen. The prime rate is updated every few weeks. Sources: Federal Reserve Board, US Treasury and Federal Reserve Bank of New York (SOFR), through ${FRED()}. This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis. By using it, you agree to the ${link('https://fred.stlouisfed.org/docs/api/terms_of_use.html', 'FRED® API Terms of Use')}.`,
    bonds: () => `Each price is of a fund that holds these bonds, and leaves out the interest it pays. Changes are since the last close. Source: ${FINNHUB()}.`,
    commodities: () => `Metals are spot prices. Oil and gas are daily spot prices that are published about once a week, so each shows its date. Copper and crops are funds that hold futures, whose prices can drift from the raw material’s. Sources: ${link('https://xaus.com', 'XAUS')}, US Energy Information Administration through ${FRED()}, ${FINNHUB()}. This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.`,
    crypto: () => `Crypto trades day and night, so changes are over the last 24 hours. Source: ${link('https://www.coinbase.com', 'Coinbase')}.`,
    privates: () => `Private companies and loans have no daily price. These listed funds and firms show how public investors value that business today, and they swing more than the private assets behind them are marked to. Source: ${FINNHUB()}.`
  };
  const BASIS = 100, MATURITY = [['DGS3MO', '3M'], ['DGS1', '1Y'], ['DGS2', '2Y'], ['DGS5', '5Y'], ['DGS10', '10Y'], ['DGS30', '30Y']];
  const held = {};                                   // by group: { items, at, waiting }
  let group = GROUPS.some(g => g[0] === store.get('assets', '')) ? store.get('assets', '') : 'rates';

  async function load(g) {
    const h = held[g] = held[g] || { items: {}, at: 0, waiting: false };
    if (h.waiting || Date.now() - h.at < 3e5) return;
    h.waiting = true;
    try {
      const reply = await fetch('/api/assets?group=' + g, { signal: AbortSignal.timeout(2e4) });
      if (reply.ok) for (const x of (await reply.json()).items || []) if (ABOUT[x?.id] && num(x.value)) h.items[x.id] = x;
    } catch { /* what was there stays */ }
    h.at = Date.now(); h.waiting = false;
    App.touch();
  }

  const isRate = id => PARTS.rates.some(p => p[1].includes(id));
  // The day's move: percent for a price, basis points for a rate.
  const move = (id, x) => !num(x.was) ? NaN : isRate(id) ? Math.round((x.value - x.was) * BASIS) : x.was > 0 ? (x.value / x.was - 1) * 100 : NaN;
  const shortDay = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  function row(id, x) {
    const m = move(id, x), [name, about] = ABOUT[id], late = ['oil', 'brent', 'gas'].includes(id) ? shortDay(x.date) : '';
    const sub = [FUNDS.has(id) ? id : '', about, late].filter(Boolean).join(' · ');
    const price = isRate(id) ? RATE(x.value) : x.value < 1 ? '$' + x.value.toFixed(4) : usd2(x.value);
    const pill = !num(m) ? '' : `<span class="pill" style="${fill(m, isRate(id) ? 15 : group === 'crypto' ? 8 : 3)}">${isRate(id) ? arrow(m) + Math.abs(m) + ' bp' : chg(m)}</span>`;
    return `<div class="arow num"><span><b>${name}</b>${sub ? `<br><span class="note">${esc(sub)}</span>` : ''}</span><b class="aval">${price}</b>${pill || '<span></span>'}</div>`;
  }

  // One sentence on top that says what the numbers add up to.
  function lead(I) {
    const has = (...ids) => ids.every(id => I[id]), up = ids => ids.filter(id => I[id] && move(id, I[id]) > 0).length, known = ids => ids.filter(id => I[id] && num(move(id, I[id]))).length;
    const said = m => m > 0 ? 'rose ' + pct(m).slice(1) : m < 0 ? 'fell ' + pct(m).slice(1) : 'was flat';
    if (group === 'rates' && has('DGS10', 'DGS2')) {
      const gap = Math.round((I.DGS10.value - I.DGS2.value) * BASIS);
      return `<b>Lending to the US for ten years pays ${RATE(I.DGS10.value)}, and for two years ${RATE(I.DGS2.value)}.</b> ${gap > 0 ? `The longer loan pays ${gap} basis points more, which is the usual shape.` : gap < 0 ? `The longer loan pays ${-gap} basis points less, which is unusual and often a warning.` : 'Both pay the same, which is unusual.'}`;
    }
    if (group === 'bonds' && has('TLT', 'HYG')) return `<b>Long Treasuries ${said(move('TLT', I.TLT))}, and high-yield company debt ${said(move('HYG', I.HYG))}.</b> Bond prices fall when yields rise, and the longest bonds move most.`;
    if (group === 'commodities' && has('gold')) return `<b>Gold is ${usd2(I.gold.value)} an ounce${has('oil') ? `, and oil was ${usd2(I.oil.value)} a barrel on ${shortDay(I.oil.date)}` : ''}.</b> Raw materials often rise when inflation does, which is why investors hold them beside stocks.`;
    if (group === 'crypto' && has('BTC')) { const ids = PARTS.crypto[0][1]; return `<b>Bitcoin ${said(move('BTC', I.BTC))} over the last 24 hours.</b> ${up(ids)} of these ${known(ids)} coins rose.`; }
    if (group === 'privates' && has('PSP', 'BIZD')) return `<b>Listed private equity ${said(move('PSP', I.PSP))}, and private credit lenders ${said(move('BIZD', I.BIZD))}.</b> These are public stand-ins, since private assets have no daily price.`;
    return '';
  }

  // The yield curve: what each length of loan pays now, and a month ago.
  function curve(I) {
    const svg = $('acurve'), size = sizeOf(svg), pts = MATURITY.map(([id, name], k) => [k, I[id]?.value, name, I[id]?.month]).filter(p => num(p[1]));
    if (!size || pts.length < 3) return;
    const [W, H] = size, old = pts.filter(p => num(p[3])), all = [...pts.map(p => p[1]), ...old.map(p => p[3])];
    const lo = Math.floor(Math.min(...all) * 4 - 0.5) / 4, hi = Math.ceil(Math.max(...all) * 4 + 0.8) / 4;
    const A = axes(W, H, -0.2, 5.2, lo, hi, 'Length of the loan', 'Yield (%)', { l: 44, tx: MATURITY.map(([, n], k) => [k, n]) });
    const step = hi - lo > 2 ? 1 : 0.5, marks = [];
    for (let y = Math.ceil(lo / step) * step; y <= hi; y += step) marks.push(y);
    svg.innerHTML = A.s + guides(A, W, marks, v => v.toFixed(1)) + (old.length > 2 ? G.P(old.map(p => [A.X(p[0]), A.Y(p[3])]), K.soft, 2.5) : '') + G.P(pts.map(p => [A.X(p[0]), A.Y(p[1])]), K.deep, 4) +
      pts.map(p => G.C(A.X(p[0]), A.Y(p[1]), 6, K.deep) + G.T(A.X(p[0]), A.Y(p[1]) - 14, p[1].toFixed(2), 'middle', 800)).join('');
    svg.setAttribute('aria-label', 'Treasury yields by length: ' + pts.map(p => `${p[2]} ${p[1].toFixed(2)}%`).join(', '));
  }

  App.view('assets', {
    init() {
      $('atabs').innerHTML = GROUPS.map(([id, name]) => `<button data-g="${id}">${name}</button>`).join('');
      $('atabs').onclick = e => { const b = e.target.closest('[data-g]'); if (b) { group = b.dataset.g; store.set('assets', group); this.render(); } };
    },
    render(sub) {
      if (sub && GROUPS.some(g => g[0] === sub)) { group = sub; history.replaceState(null, '', '#assets'); }
      load(group);
      const h = held[group], I = h.items, any = Object.keys(I).length;
      document.querySelectorAll('#atabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === group));
      $('alead').innerHTML = lead(I);
      $('acurveCard').hidden = group !== 'rates' || !any;
      if (group === 'rates') { curve(I); $('acurveWhen').textContent = `Blue is ${I.DGS10 ? shortDay(I.DGS10.date) : 'now'}. Gray is about a month earlier.`; }
      $('alist').innerHTML = any ? PARTS[group].map(([title, ids]) => { const rows = ids.filter(id => I[id]).map(id => row(id, I[id])).join(''); return rows ? `<div class="card"><h2>${title}</h2>${rows}</div>` : ''; }).join('')
        : `<p>${h.waiting ? 'Getting prices…' : 'These prices aren’t available right now. They will be tried again in a few minutes.'}</p>`;
      $('anote').innerHTML = NOTE[group]();
    }
  });
})();
