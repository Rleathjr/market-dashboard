// views.js: the three market screens. Overview (what needs attention), Sectors (heat map and sector headlines) and
// Economy (US readings and world indexes). They only read App.state and draw; the data arrives through app.js.
(() => {
  const S = App.state;
  const PERIOD = ['Daily', 'Weekly', 'Monthly', 'Yearly', 'Five Year'];
  const SPAN = ['on the last trading day', 'over the past week', 'over the past month', 'over the past year', 'over the past five years'];
  const sayMove = x => x > 0 ? 'rose ' + pct(x).slice(1) : x < 0 ? 'fell ' + pct(x).slice(1) : 'was flat';
  const tag = (kind, text) => `<span class="tag ${kind}">${text}</span>`;

  // ---------- news panel (a sector's, or the world's) ----------
  function baseRateLine(id) {
    const b = SBR[id];
    if (!b) return '';
    const k = b[1] ?? b[0];
    const text = b[1] == null
      ? `about ${Math.round(k * 100)}% of a real estate company’s edge lasts one year.`
      : `on average, ${Math.round(k * 100)}% of a company’s edge in this sector is left after ${id === 'XLF' ? 'four' : 'five'} years.`;
    return `<button class="brl" data-base="${id}"><span class="mini" aria-hidden="true"><i style="width:${(k * 100).toFixed(0)}%"></i></span><span><b>Base rate:</b> ${text} See more</span></button>`;
  }
  // Where to read more, shown when the headlines in news.js can't be had.
  const search = words => 'https://news.google.com/search?q=' + encodeURIComponent(words + ' when:7d');
  const PLACES = {
    WORLD: [['World Economy Headlines', search('world economy central banks'), 'Google News, past week'], ['Federal Reserve Announcements', 'https://www.federalreserve.gov/newsevents.htm', 'Decisions, minutes and speeches']],
    SPY: [['Stock Market Headlines', search('US stock market S&P 500'), 'Google News, past week'], ['S&P 500 Fund News', 'https://finance.yahoo.com/quote/SPY/news/', 'Yahoo Finance']]
  };
  const placesFor = id => PLACES[id] || [[SECT[id] + ' Headlines', search(`${SECT[id]} sector stocks`), 'Google News, past week'], [`${id} Fund News`, `https://finance.yahoo.com/quote/${id}/news/`, 'Yahoo Finance']];
  // A panel's frame is drawn once and kept, so a redraw of the screen doesn't restart its headlines.
  function newsPanel(box, id, title) {
    if (!box.children.length) box.innerHTML = '<h2></h2><div class="stories"></div><div class="after"></div>';
    box.children[0].textContent = title;
    News.show(box.children[1], id, placesFor(id));
    if (box.dataset.id !== id) { box.dataset.id = id; box.children[2].innerHTML = baseRateLine(id) + (id === 'WORLD' ? '' : '<button class="btn" id="back">Back to sectors</button>'); }
  }
  document.addEventListener('click', e => {
    const base = e.target.closest('[data-base]');
    if (base) App.go('base', () => { S.base.sector = base.dataset.base; S.base.industry = -1; });
    if (e.target.id === 'back') $('heatCard').scrollIntoView({ block: 'start' });
  });

  // ---------- Sectors ----------
  function heat() {
    const p = S.period, M = S.market;
    const order = IDS.filter(i => i !== 'SPY').sort((a, b) => (M.sectors[b]?.[p] ?? -1e9) - (M.sectors[a]?.[p] ?? -1e9)).concat('SPY');
    const box = $('heat'), settle = Anim.flip(box);
    if (!box.children.length) box.innerHTML = IDS.map(i => `<button class="tile num" data-s="${i}" data-k="${i}"><span>${esc(SECT[i])}</span><b></b><small class="note" style="color:inherit"></small></button>`).join('');
    const tiles = {};
    for (const e of box.children) tiles[e.dataset.s] = e;
    order.forEach(i => {
      const e = tiles[i], x = M.sectors[i]?.[p], older = M.kept?.[i + p];
      e.setAttribute('aria-pressed', i === S.sel);
      e.style.cssText = fill(x, App.CAP[p]);
      Anim.count('markets:' + i, e.children[1], chg(x), 500);
      e.children[2].textContent = (i === 'SPY' ? 'Whole market' : i) + (older ? ' · ' + older : '');
    });
    if (order.some((i, k) => box.children[k] !== tiles[i])) order.forEach(i => box.append(tiles[i]));   // re-order only when the ranking changed, so a focused tile keeps focus
    settle();
    // A sector that kept an older number, because the last update didn't find a new one, is left out of the ranking in words.
    const known = App.fresh(p), up = known.filter(i => M.sectors[i][p] > 0).length, waiting = 11 - known.length;
    if (known.length > 1) {
      const best = known[0], worst = known[known.length - 1];
      const count = up === known.length ? (waiting ? `All ${up} sectors with new numbers rose` : 'Every sector rose') : up === 0 ? 'No sector rose' : `${up} of ${known.length} sectors rose`;
      $('sum').innerHTML = `<b>${count} ${SPAN[p]}.</b> ${SECT[best]} did best and ${sayMove(M.sectors[best][p])}. ${SECT[worst]} came last and ${sayMove(M.sectors[worst][p])}.` +
        (waiting ? ` <span class="note">${waiting === 1 ? 'One sector is' : waiting + ' sectors are'} still on older numbers and left out here. Their tiles say so.</span>` : '');
    }
    $('heatDate').textContent = `As of ${M.dates[p]}.`;                       // each period column carries its own date
    $('basis').innerHTML = `Price change of each sector’s SPDR fund, without dividends${p > 2 ? ' and not per year' : ''}. Source: ${link('https://www.google.com/finance/', 'Google Finance')}, which can lag by up to 20 minutes.`;
  }
  App.view('markets', {
    init() {
      $('period').value = S.period;
      $('period').onchange = () => { S.period = +$('period').value; store.set('period', S.period); App.touch(); };
      $('heat').onclick = e => {
        const t = e.target.closest('[data-s]');
        if (!t) return;
        S.sel = t.dataset.s; store.set('sel', S.sel);
        this.render();
        if (innerWidth <= 860) $('news').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      };
    },
    render() {
      setIf('period', S.period);
      heat();
      newsPanel($('news'), S.sel, S.sel === 'SPY' ? 'Broad Market News' : SECT[S.sel] + ' News');
      Names.show(S.sel);
      Timeline.show(S.sel);
    }
  });

  // ---------- Economy ----------
  // A thin scale: the blue band is the rough normal range and the red mark is today.
  function track(m) {
    const t = App.RANGES[m[0]];
    let x = App.val(m[2]);
    if (!t || !isFinite(x)) return '';
    if (m[0] === 'jobs' && x > 1000) x /= 1000;
    if (/^[−-]/.test(m[2])) x = -x;
    const at = y => Math.max(1, Math.min(99, (y - t[0]) / (t[1] - t[0]) * 100));
    return `<span class="trk" aria-hidden="true"><i style="left:${at(t[2])}%;width:${at(t[3]) - at(t[2])}%"></i><u style="left:${at(x)}%"></u></span>`;
  }
  const GROUPS = [['Growth And Prices', ['gdp', 'pce', 'jobs']], ['Interest Rates And The Dollar', ['ffr', 'ust', 'dxy']], ['Mood And Commodities', ['vix', 'oil', 'gold']]];
  // A reading whose past is known is a button that opens it (detail.js).
  const reading = m => {
    const inside = `<span class="note">${esc(m[1])}</span><b class="num">${esc(m[2])}</b>${track(m)}<span class="note">${esc(m[3])}</span>`;
    return Detail.has(m[0]) ? `<button class="it" data-ind="${m[0]}">${inside}<span class="see">${Detail.revises(m[0]) ? 'History and revisions' : 'History'}</span></button>` : `<div class="it">${inside}</div>`;
  };
  App.view('economy', {
    init: Detail.wire,
    render() {
      const M = S.market, text = k => esc(App.macro(k)?.[2] ?? '–');
      $('macro').innerHTML = GROUPS.map(([title, keys]) => `<div class="card"><h3>${title}</h3>${keys.map(App.macro).filter(Boolean).map(m =>
        reading(m)).join('')}</div>`).join('');
      $('ecoLead').innerHTML = `<b>The US economy grew at a ${text('gdp')} rate, and core inflation is ${text('pce')}.</b> The Fed’s target is 2%, and its rate now sits at ${text('ffr')}. <span class="note">On each line, the red mark is today and the blue band is a rough normal range.</span>`;
      const usDay = M.world.find(w => w[0] === 'spx')?.[4];
      const dayOf = w => w[4] && usDay && w[4] !== usDay ? ` (${Prices.short(new Date(w[4] + 'T12:00:00Z'))})` : '';
      $('world').innerHTML = M.world.map(w => `<div class="wrow num"><span><b>${esc(w[1])}${dayOf(w)}</b><br><span class="note">${esc(w[2])}</span></span><span class="pill" style="${fill(w[3], 2)}">${chg(w[3])}</span></div>`).join('');
      newsPanel($('worldNews'), 'WORLD', 'World Economy News');
      $('ecoNote').innerHTML = `US indexes as of ${esc(M.worldAsOf)}. A date beside another index is the day of its latest reading. Indexes, the 10-year yield, the VIX and the dollar come from ${link('https://www.google.com/finance/', 'Google Finance')}, gold from ${link('https://xaus.com', 'XAUS')}, and oil and the economic readings from ${link('https://fred.stlouisfed.org', 'FRED')}.<br><br>This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis. By using it, you agree to the ${link('https://fred.stlouisfed.org/docs/api/terms_of_use.html', 'FRED® API Terms of Use')}.`;
    }
  });

  // ---------- Overview ----------
  let actions = [];                                  // what each "Needs Attention" row opens
  // Headline figures count up when the screen opens, and from their old value when the data changes.
  const countUp = (name, selector) => document.querySelectorAll(selector).forEach((e, k) => Anim.count(`overview:${name}${k}`, e, e.textContent));
  const rangeTag = k => { const g = App.signal(k); return g == null ? '' : g > 0 ? tag('w', 'High') : g < 0 ? tag('w', 'Low') : tag('', 'Normal'); };
  const tile = ([label, value, chip, note, target]) => `<button data-go="${target}"><span class="h"><span>${label}</span>${chip}</span><b>${value}</b><span class="note">${note}</span></button>`;

  function attention(M, mm) {
    const P = S.P, sectors = S.market.sectors, list = [];
    const worstScenario = SC.map((_, i) => i).sort((a, b) => M.q[a] * M.m[a] - M.q[b] * M.m[b])[0];
    const worstEvent = EV.map((_, i) => i).sort((a, b) => M.pe[a] * M.hit[a] - M.pe[b] * M.hit[b])[0];
    const weakest = App.fresh(2).slice(-1)[0];
    if (M.m[worstScenario] < 0) list.push([pp(M.m[worstScenario]), SC[worstScenario].n + ' Would Hurt You Most',
      `A ${Math.round(M.q[worstScenario] * 100)}% chance. This weighs both the odds and the loss to your mix.`, () => App.go('portfolio', () => { S.scen = worstScenario; })]);
    if (M.hit[worstEvent] < 0) list.push([pp(M.hit[worstEvent]), EV[worstEvent].n,
      `The sudden event with the most weight on your mix, at ${Math.round(P.e[worstEvent])}% odds.`, () => App.go('portfolio', () => { S.event = worstEvent; })]);
    if (App.signal('pce') > 0) list.push([esc(mm.pce[2]), 'Inflation Is Above Target', 'That keeps pressure on the Fed to raise rates.', () => App.go('economy')]);
    if (weakest && sectors[weakest][2] < 0) list.push([pct(sectors[weakest][2], 1), SECT[weakest] + ' Is The Weakest Sector', 'Its change over the past month.',
      () => App.go('markets', () => { S.sel = weakest; S.period = 2; })]);
    return list;
  }

  App.view('overview', {
    init() {
      $('v-overview').addEventListener('click', e => {
        const act = e.target.closest('[data-act]');
        if (act) actions[+act.dataset.act]();
      });
    },
    render() {
      const market = S.market, P = S.P, M = App.model(), R = App.sim();
      const mm = Object.fromEntries(market.macro.map(m => [m[0], m])), spx = market.world.find(x => x[0] === 'spx');
      const month = market.sectors.SPY[2], years = P.hz === 1 ? 'one year' : P.hz + ' years', inflation = App.signal('pce');

      const stocks = month > 0 ? 'are up ' + pct(month, 1).slice(1) + ' this month' : month < 0 ? 'are down ' + pct(month, 1).slice(1) + ' this month' : 'are flat this month';
      const prices = inflation > 0 ? (month > 0 ? ', but' : ', and') + ' inflation is still high' : inflation === 0 ? ', and inflation is near normal' : '';
      $('bottom').innerHTML = `<b>Stocks ${stocks}${prices}.</b> Your mix typically turns ${usd(P.amt)} into ${usd(App.money(R.typ))} in ${years}, with a ${R.lossPct}% chance of a loss.`;

      $('kpis').innerHTML = [
        ['S&amp;P 500', esc(spx[2]), num(month) ? tag(month > 0 ? 'g' : 'b', month > 0 ? 'Rising' : 'Falling') : '', chg(spx[3]) + ' on the day', 'markets'],
        ['10-Year Yield', esc(mm.ust[2]), rangeTag('ust'), esc(mm.ust[3]), 'economy'],
        ['Core Inflation', esc(mm.pce[2]), rangeTag('pce'), 'The Fed’s target is 2%', 'economy'],
        ['Market Fear', esc(mm.vix[2]), rangeTag('vix'), 'VIX index. ' + esc(mm.vix[3]), 'economy'],
        ['Your Portfolio', usd(App.money(R.typ)), tag(R.typ >= 100 ? 'g' : 'b', R.typ >= 100 ? 'Gain' : 'Loss'), `Typical, after ${years}. You start with ${usd(P.amt)}`, 'portfolio'],
        ['Chance Of A Loss', R.lossPct + '%', '', 'After ' + years, 'portfolio']].map(tile).join('');
      countUp('kpis', '#kpis button > b');

      const list = attention(M, mm);
      actions = list.map(a => a[3]);
      $('att').innerHTML = list.map((a, i) => `<button data-act="${i}"><span class="n num">${a[0]}</span><b>${a[1]}</b><span class="note">${a[2]}</span></button>`).join('')
        || '<p style="padding:12px 0">Nothing stands out right now.</p>';
      countUp('att', '#att .n');

      // Leaders and laggards for the period chosen on the Sectors screen.
      const p = S.period, sectors = market.sectors;
      const ranked = App.fresh(p);
      const show = [...ranked.slice(0, 3), ...ranked.slice(-3)], top = Math.max(...show.map(i => Math.abs(sectors[i][p])), 0.01);
      $('lead').innerHTML = `<p class="note" style="margin-bottom:8px">${PERIOD[p]} change. The top three, then the bottom three.</p>` + show.map((i, k) => {
        const x = sectors[i][p];
        return `<div class="dv num" ${k === 3 ? 'style="border-top:1px solid var(--ink);margin-top:8px;padding-top:11px"' : ''}><span>${SECT[i]}</span>` +
          `<span class="dvb"><i style="left:0;width:${Math.abs(x) / top * 100}%;background:var(--${x < 0 ? 'dn' : 'up'})"></i></span><b>${pct(x, 1)}</b></div>`;
      }).join('');

      // Three readings from the Lab, each opening its tool.
      $('sig').innerHTML = (App.labSignals?.() || []).map(tile).join('');
      countUp('sig', '#sig button > b');

News.show($('heads'), 'SPY', [placesFor('SPY')[0], placesFor('WORLD')[0], placesFor(ranked[0] || 'XLK')[0]]);

      const now = new Date(), today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      $('dates').innerHTML = DATES.filter(d => d[0] >= today).map(d =>
        `<div class="dt"><b class="num">${new Date(d[0] + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</b><span><b>${d[1]}</b><br><span class="note">${d[2]}. ${link(d[3], 'Source')}</span></span></div>`).join('')
        || '<p class="note" style="padding:12px 0">No dates are listed right now.</p>';
    }
  });
})();
