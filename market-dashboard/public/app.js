// app.js: the shell around the screens. It holds the state, loads and saves it, fetches prices, and decides which
// screen is showing. Each screen lives in its own file and registers with App.view().
//
// How drawing works: only the screen on show is ever drawn. A change calls App.touch(), which redraws that screen
// once on the next frame. Other screens draw from the same state when they are opened. The model and the
// simulation are cached inside Engine, so redrawing never repeats a calculation whose inputs are unchanged.
const App = (() => {
  const TITLES = { overview: 'Overview', markets: 'Sectors', assets: 'Assets', economy: 'Economy', portfolio: 'Portfolio', lab: 'Lab', base: 'Base Rates', topic: 'Learn' };
  const views = {};
  const newPortfolio = () => ({ v: 2, preset: 'bal', hz: 1, w: [...PRE.bal], p: REG.map(r => r.p), sh: SC.map(s => s.sh), lv: {}, e: EV.map(e => e.p), imp: EV.map(() => 1), amt: 1e4, view: null });
  const AMOUNT = [1, 1e9];                          // the smallest and largest portfolio, in dollars
  const firstSector = SECT[store.get('sel', 'XLK')] ? store.get('sel', 'XLK') : 'XLK';

  const state = {
    market: SEED,                      // prices, world indexes and economic readings (its shape is described in prices.js)
    sel: firstSector,                               // sector chosen on the heat map
    period: Math.min(4, Math.max(0, +store.get('period', '0') || 0)),
    P: newPortfolio(), touched: false,              // the model portfolio, and whether it was edited this visit
    scen: 9, event: 2,                              // scenario and event open on the Portfolio screen
    base: { sector: firstSector === 'SPY' ? 'XLK' : firstSector, industry: -1, x: 35, growth: 's5', gx: 20 },
    topic: { off: 0 },                              // Learn: days from today
    lab: null                                       // filled in by lab.js
  };
  let fetching = false;
  let current = 'overview', sub = '', frame = 0, saveTimer = 0, lastWidth = 0, arriveTimer = 0;

  // ---------- reading the market data ----------
  // Rough normal range of each economic reading: [scale start, scale end, normal low, normal high].
  const RANGES = { gdp: [-2, 6, 1.5, 3], pce: [0, 6, 1.5, 2.5], jobs: [150, 400, 200, 300], ffr: [0, 7, 2, 4], ust: [0, 8, 2, 5], dxy: [80, 120, 92, 105], vix: [8, 45, 12, 20], oil: [20, 130, 50, 85] };
  const macro = k => state.market.macro.find(m => m[0] === k);
  const macroVal = k => { const m = macro(k); return m ? numberIn(m[2]) : NaN; };
  // +1 above the normal range, −1 below it, 0 inside, null when unknown.
  const signal = k => { const t = RANGES[k], x = macroVal(k); return !t || !isFinite(x) ? null : x > t[3] ? 1 : x < t[2] ? -1 : 0; };

  // Cash and Treasuries are assumed to earn today's Fed rate and 10-year yield, so the model follows the data.
  function syncRates() {
    const ok = x => isFinite(x) && x > 0 && x < 15 ? x : NaN;
    return Engine.setRates(ok(macroVal('ffr')), ok(macroVal('ust')));
  }
  function setMarket(m) { state.market = m; syncRates(); header(); touch(); }
  // The header gives the date of the sector prices. The foot of the page says what the last update found.
  function header() {
    const M = state.market;
    $('asof').textContent = 'Prices as of ' + (M.dates?.[0] || M.asOf);
    $('upd').textContent = M.note ? `Last price update, ${when(M.savedAt)}. ${M.note}` : '';
  }

  // The sectors, best first, for period p (0 is the day, 4 is five years). A sector that kept an older number
  // when its column was last updated is left out, so rankings never mix two dates.
  const fresh = p => IDS.filter(i => i !== 'SPY' && num(state.market.sectors[i]?.[p]) && !state.market.kept?.[i + p]).sort((a, b) => state.market.sectors[b][p] - state.market.sectors[a][p]);

  // ---------- the model portfolio ----------
  const model = () => Engine.model(state.P);
  const money = x => x / 100 * state.P.amt;          // the simulation runs on 100; this turns its values into the portfolio's dollars
  const sim = () => Engine.simulate(model(), state.P.hz);
  function changed() {
    state.touched = true;
    touch();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(keepNow, 900);
  }
  function keepNow() { clearTimeout(saveTimer); saveTimer = 0; save('portfolio', state.P); }
  // Read a saved portfolio. The first version had no scenarios or levers: keep its odds and weights and fill in the rest.
  function readPortfolio(v) {
    const o = newPortfolio(), list = (a, n) => Array.isArray(a) && a.length === n && a.every(x => num(x) && x >= 0);
    if (!list(v?.w, 14) || !list(v?.p, 4)) return null;
    const total = MX.sum(v.p);
    if (!(total > 0)) return null;
    const lv = {};
    for (const id in v.lv || {}) {
      if (!SC.some(s => s.id === id)) continue;
      const l = {};
      for (const k in v.lv[id]) if (LEV[k] && num(v.lv[id][k])) l[k] = Links.hold(SC.findIndex(s => s.id === id), k, v.lv[id][k]);
      lv[id] = l;
    }
    const P = {
      ...o, preset: PRE[v.preset] ? v.preset : 'cus', hz: [1, 3, 5].includes(v.hz) ? v.hz : 1,
      w: v.w.map(x => Math.min(100, x)), p: v.p.map(x => x / total * 100), sh: list(v.sh, 12) ? [...v.sh] : o.sh, lv,
      e: EV.map((e, i) => num(v.e?.[i]) ? MX.clamp(v.e[i], 1, 99) : e.p),
      imp: EV.map((_, i) => num(v.imp?.[i]) ? MX.clamp(v.imp[i], 0, 2) : 1)
    };
    if (num(v.amt)) P.amt = MX.clamp(v.amt, ...AMOUNT);
    if (num(v.prem)) P.prem = MX.clamp(v.prem, 0, 10);
    if (typeof v.view === 'string') P.view = v.view;  // the saved view it came from (saved.js)
    return P;
  }

  // ---------- saving ----------
  // The portfolio and the last good prices are kept in this browser only.
  const save = (key, data) => store.set(key, JSON.stringify(data));
  const saved = key => { try { return JSON.parse(store.get(key, 'null')); } catch { return null; } };

  // ---------- live prices ----------
  // The checking is in prices.js. This part fetches the feed, keeps the result and says how it went.
  const CAP = [2, 6, 12, 40, 120];                  // the move that earns full color, by period
  const FIVE_MINUTES = 3e5;
  const say = text => { $('msg').textContent = text; };
  let lastRead = 0;
  async function refresh() {
    if (fetching) return;
    fetching = true; $('refresh').disabled = true;
    lastRead = Date.now();
    say('Getting prices…');
    refreshEconomy();
    try {
      const reply = await fetch('/api/prices', { signal: AbortSignal.timeout(2e4) });
      if (!reply.ok) throw new Error('feed ' + reply.status);
      const { values } = await reply.json();         // awaited first, so state.market is read only once nothing else can change it
      const r = Prices.fromSheet(state.market, values);
      if (r.error) throw new Error(r.error);
      const at = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), brief = r.brief.join(', ');
      if (r.market) { setMarket(r.market); save('market', r.market); say(`Updated ${at}. ${brief[0].toUpperCase() + brief.slice(1)}.`); }
      else say(`Nothing newer at ${at}.`);
    } catch { say('Prices couldn’t be updated just now. The last good ones are still shown.'); }
    fetching = false; $('refresh').disabled = false;
  }
  // Gold, oil and the economic readings change slowly, so they are fetched at most every half hour. If they can't be
  // had, the older ones stay, each with its own date.
  let lastEconomy = 0;
  async function refreshEconomy() {
    if (Date.now() - lastEconomy < 18e5) return;
    lastEconomy = Date.now();
    try {
      const reply = await fetch('/api/economy', { signal: AbortSignal.timeout(2e4) });
      if (!reply.ok) throw new Error('economy ' + reply.status);
      const readings = await reply.json(), m = Prices.fromEconomy(state.market, readings);
      if (m) { setMarket(m); save('market', m); }
    } catch { lastEconomy = 0; }
  }
  function maybeRefresh() {
    if (!document.hidden && $('auto').value === 'on' && Date.now() - lastRead >= FIVE_MINUTES) refresh();
  }

  // ---------- which screen is showing ----------
  function parseHash() {
    const m = /^#([a-z]+)(?:-([a-z0-9]+))?$/.exec(location.hash);
    return m && views[m[1]] ? [m[1], m[2] || ''] : ['overview', ''];
  }
  function route() {
    [current, sub] = parseHash();
    for (const name in views) $('v-' + name).hidden = name !== current;
    $('hello').textContent = TITLES[current];
    document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === '#' + (current === 'base' ? 'lab' : current) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    showTab();
    // Arriving: forget where every moving picture and counting figure stood, so they play in from the start, and
    // let the screen's blocks rise into place (the .arrive rules in index.html).
    Anim.reset('');
    const screen = $('v-' + current);
    screen.classList.remove('arrive'); void screen.offsetWidth; screen.classList.add('arrive');
    clearTimeout(arriveTimer);
    arriveTimer = setTimeout(() => screen.classList.remove('arrive'), 1300);
    render();
    scrollTo(0, 0);
  }
  // On a phone the tab bar scrolls sideways when its labels can't all fit. Keep the current tab in view.
  function showTab() {
    const bar = document.querySelector('nav'), tab = bar.querySelector('[aria-current]');
    if (tab && bar.scrollWidth > bar.clientWidth + 1) bar.scrollLeft = tab.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
  }
  // The tab bar and other compact parts opt out of a phone's text enlargement (see the note in index.html). Measure
  // what is still left inside one of them and pass it to the styles as --ts, which undoes the rest.
  function fitType() {
    document.documentElement.style.setProperty('--ts', textScale(document.querySelector('nav')).toFixed(3));
    showTab();
  }
  function render() { cancelAnimationFrame(frame); frame = 0; Saved.draw(current); views[current]?.render(sub); }
  function touch() { if (!frame) frame = requestAnimationFrame(render); }
  // Open a screen, after first changing some state if needed.
  function go(target, before) {
    if (before) before();
    if (location.hash === '#' + target) route(); else location.hash = target;
  }

  // ---------- start ----------
  function start() {
    const market = saved('market'), P = saved('portfolio');
    if (Array.isArray(market?.days) && Prices.isNewer(market, state.market)) state.market = market;
    state.P = (P && readPortfolio(P)) || state.P;
    if (!Saved.has(state.P.view)) state.P.view = null;
    Saved.init();
    for (const name in views) views[name].init?.();
    $('refresh').onclick = () => refresh();
    $('auto').value = store.get('auto', 'on') === 'off' ? 'off' : 'on';
    $('auto').onchange = () => store.set('auto', $('auto').value);
    setInterval(maybeRefresh, 6e4);
    document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); });
    // Charts are sized to their boxes, so redraw when the width changes. Height changes need nothing.
    new ResizeObserver(([entry]) => { const w = Math.round(entry.contentRect.width); if (w !== lastWidth) { lastWidth = w; fitType(); touch(); } }).observe($('mainw'));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { fitType(); maybeRefresh(); } });   // the text-size setting may have changed meanwhile
    fitType(); syncRates(); header(); route();
    addEventListener('hashchange', route);
    addEventListener('pagehide', () => { if (saveTimer) keepNow(); });       // don't lose an edit made just before leaving
    addEventListener('storage', e => {                // the same site open in another window: keep the two in step
      const P = e.key === 'portfolio' && readPortfolio(saved('portfolio'));
      if (P) { clearTimeout(saveTimer); saveTimer = 0; state.P = P; touch(); }
    });
    maybeRefresh();
  }

  return {
    state, RANGES, CAP, view: (name, v) => { views[name] = v; }, start, touch, go, changed, keepNow, readPortfolio, refresh,
    model, sim, money, AMOUNT, newPortfolio, val: numberIn, macro, macroVal, signal, fresh
  };
})();
