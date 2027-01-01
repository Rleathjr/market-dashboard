// portfolio.js: the Portfolio screen. Pick a mix and a horizon, set the odds of each kind of year, pull the levers
// inside a scenario, and see the range of outcomes. All numbers come from Engine through App.model() and App.sim().
(() => {
  const S = App.state;
  const kidsOf = f => Engine.FAM[f];
  const leversOf = i => S.P.lv[SC[i].id] || SC[i].l;
  const heat = x => fill(x, 20);                    // color for a yearly return in percent

  // ---------- headline numbers and the fan chart ----------
  let fanData = null;                                // the simulation on show
  let fanNow = null;                                 // the fan's numbers as drawn this frame, while they glide to a new simulation
  let trails = [], live = null, trailKey = '', futureSeed = 1;   // single futures played over the fan: finished ones, and the one in flight
  function summary(R) {
    const shown = [R.rough, R.typ, R.great].map(x => usd(App.money(x)));
    $('kpi').style.setProperty('--fit', Math.min(1, 4.7 / Math.max(...shown.map(t => t.length))).toFixed(3));      // longer amounts in smaller type
    shown.forEach((t, k) => Anim.count('portfolio:k' + k, $('k' + k), t));
    $('lossT').textContent = `In ${R.lossPct} Of 100 Futures, You Lose Money`;
    const n = R.lossPct, [lose, gain] = $('dots').children;
    lose.style.flexGrow = n; lose.hidden = !n; lose.textContent = n < 14 ? n : 'Lose ' + n;
    gain.style.flexGrow = 100 - n; gain.hidden = n >= 100; gain.textContent = n > 86 ? 100 - n : 'Gain ' + (100 - n);
    $('deep').textContent = `Along the way, ${R.deepPct} in 100 fall at least 20% from a high point.`;
    $('typFrom').textContent = usd(S.P.amt);
    Anim.count('portfolio:typ', $('typ'), usd(App.money(R.typ)));
  }
  // Play one simulated future across the fan, month by month, then say what happened in it.
  function playFuture() {
    const P = S.P, path = Engine.samplePath(App.model(), P.hz, futureSeed++), T = path.v.length - 1;
    if (live) trails.push(live.v);
    if (trails.length > 7) trails.shift();
    live = { v: path.v, k: 0 };
    $('clearFan').hidden = false;
    $('fanStory').textContent = '';
    Anim.play('portfolio:future', 1500 + 600 * P.hz, k => {
      live.k = k;
      drawFan();
      const month = Math.round(k * T);
      $('fanTip').textContent = `Month ${month}: ${usd(App.money(path.v[month]))} in this future.`;
    }, () => {
      const names = path.kinds.map(i => SC[i].n), end = path.v[T], struck = path.events.map(j => EV[j].n);
      const years = names.length === 1 ? `a ${names[0]} year` : names.map((n, y) => `${y ? 'then ' : ''}${n}`).join(', ');
      $('fanStory').innerHTML = `<b>This future ends at ${usd(App.money(end))}.</b> It drew ${esc(years)}` +
        (struck.length ? `, and was struck by: ${esc(struck.join('; '))}.` : ', with no sudden event.') + ` <span class="note">${trails.length + 1} played so far.</span>`;
      drawFan();
    });
  }
  function clearFutures() { Anim.cancel('portfolio:future'); trails = []; live = null; $('clearFan').hidden = true; $('fanStory').textContent = ''; drawFan(); }
  // `at` is the point being read on the chart: an index into the stored points, which are `step` months apart.
  const FAN_LEFT = 58;                               // room for the dollar labels
  function drawFan(at) {
    const svg = $('fan'), size = sizeOf(svg);
    if (!fanData || !size) return;
    const [W, H] = size, T = fanData.T, step = fanData.step, l = FAN_LEFT, r = 8, t = 12, b = 26;
    const q = fanNow && fanNow.length === fanData.fan.length * 5 ? fanData.fan.map((_, i) => fanNow.slice(i * 5, i * 5 + 5)) : fanData.fan;
    const paths = live ? [...trails, live.v] : trails;
    const lo = Math.min(...q.map(a => a[0]), ...paths.flat()), hi = Math.max(...q.map(a => a[4]), ...paths.flat());
    const k = S.P.amt / 100, grid = niceStep((hi - lo) * k / 6) / k;             // round steps in dollars, drawn on the simulation's scale of 100
    const y0 = Math.floor(lo / grid) * grid, y1 = Math.max(y0 + grid, Math.ceil(hi / grid) * grid);
    const X = month => l + (W - l - r) * month / T, Y = v => t + (H - t - b) * (1 - (v - y0) / (y1 - y0));
    const edge = k => q.map((v, i) => X(i * step).toFixed(1) + ' ' + Y(v[k]).toFixed(1));
    const band = (a, z) => 'M' + edge(z).join('L') + 'L' + edge(a).reverse().join('L') + 'Z';
    let o = '';
    for (let v = y0; v <= y1 + 0.1; v += grid) o += `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width="1.5"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${usdShort(v * k)}</text>`;
    o += `<line x1="${l}" x2="${W - r}" y1="${Y(100)}" y2="${Y(100)}" stroke="var(--soft)" stroke-width="1.5" stroke-dasharray="4 4"/>`;      // where you started
    for (let i = 0; i <= T; i += T === 12 ? 3 : 12) o += `<text x="${X(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === T ? 'end' : 'middle'}">${i === 0 ? 'Today' : T === 12 ? i + ' mo' : 'Year ' + i / 12}</text>`;
    o += `<path d="${band(0, 4)}" fill="var(--up)" opacity=".28"/><path d="${band(1, 3)}" fill="var(--up)" opacity=".5"/><path d="M${edge(2).join('L')}" fill="none" stroke="var(--deep)" stroke-width="3.5"/>`;
    const trace = (v, upTo) => 'M' + v.slice(0, upTo + 1).map((x, m) => X(m).toFixed(1) + ' ' + Y(x).toFixed(1)).join('L');
    for (const v of trails) o += `<path d="${trace(v, T)}" fill="none" stroke="var(--soft)" stroke-width="1.5" opacity=".7"/>`;
    if (live) {
      const m = Math.round(live.k * T);
      o += `<path d="${trace(live.v, m)}" fill="none" stroke="var(--plum)" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${X(m).toFixed(1)}" cy="${Y(live.v[m]).toFixed(1)}" r="5" fill="var(--plum)" stroke="var(--bg)" stroke-width="2"/>`;
    }
    if (at != null) o += `<line x1="${X(at * step)}" x2="${X(at * step)}" y1="${t}" y2="${H - b}" stroke="var(--plum)" stroke-width="2"/><circle cx="${X(at * step)}" cy="${Y(q[at][2])}" r="5" fill="var(--plum)" stroke="var(--bg)" stroke-width="2"/>`;
    svg.innerHTML = o;
    if (Anim.playing('portfolio:future')) return;    // the playback writes its own line under the chart
    const v = at != null ? q[at] : null, f = x => usd(App.money(x));
    $('fanTip').textContent = v
      ? `Month ${at * step}: typically ${f(v[2])}. Half of futures land between ${f(v[1])} and ${f(v[3])}, and nine in ten between ${f(v[0])} and ${f(v[4])}.`
      : `The line is the typical path, and the dashes mark where you start. The dark band holds half of ${Engine.PATHS.toLocaleString('en-US')} simulated futures, and the light band nine in ten. Touch the chart to read any month, or play one future to watch a single path.`;
  }

  // ---------- odds map: column width = odds of a kind of year, block height = a scenario's share of it ----------
  function mosaic(M) {
    const P = S.P, width = $('mosaic').clientWidth || 340;
    REG.forEach((r, f) => {
      const col = $('mc' + f), on = f === SC[S.scen].f;
      col.style.flexGrow = Math.max(0.01, P.p[f]); col.hidden = P.p[f] < 0.5;
      $('rp' + f).textContent = Math.round(P.p[f]) + '%';
      $('fb' + f).setAttribute('aria-pressed', on);
    });
    SC.forEach((x, i) => {
      const b = $('mb' + i), w = width * P.p[x.f] / 100, h = 250 * M.q[i] * 100 / Math.max(0.01, P.p[x.f]), ret = M.m[i] * 100;
      b.style.cssText = heat(ret) + `;flex-grow:${Math.max(0.01, P.sh[i])}`;
      b.hidden = P.sh[i] < 0.5;
      b.setAttribute('aria-pressed', i === S.scen);
      b.setAttribute('aria-label', `${x.n}: ${Math.round(M.q[i] * 100)}% likely, your mix ${pct(ret, 0)}`);
      b.children[0].hidden = w < 84 || h < 44;       // name
      b.children[1].hidden = w < 40 || h < 24;       // return
      b.children[1].textContent = pct(ret, 0);
    });
    const H = MX.entropyBits(M.q);
    $('ent').innerHTML = `<b>Uncertainty: ${H.toFixed(1)} of ${Math.log2(12).toFixed(1)} bits.</b> <span class="note">Like choosing among ${Math.round(2 ** H)} equally likely scenarios.</span>`;
  }

  // ---------- the lever panel for the open scenario ----------
  let panelKey = '';
  function buildPanel() {
    const i = S.scen, f = SC[i].f, l = leversOf(i), key = i + Object.keys(l).join();
    if (key === panelKey) return;
    panelKey = key;
    const lever = k => {
      const L = LEV[k];
      const lim = Links.limit(i, k);
      return `<div class="lv"><label for="l_${k}"><b>${L.n}</b><span class="note" id="ld_${k}">${L.d}</span></label><span class="lvv"><b class="num" id="lv_${k}"></b><span class="note">Effect <b class="num" id="le_${k}"></b></span></span>` +
        `<input type="range" id="l_${k}" data-l="${k}" min="${lim.lo}" max="${lim.hi}" step="${L.step}" value="${l[k]}"></div>`;
    };
    $('panel').innerHTML = `<div class="tabs">${kidsOf(f).map(k => `<button data-sc="${k}" aria-pressed="${k === i}">${SC[k].n}</button>`).join('')}</div>
      <p>${SC[i].d}. <b>Your mix: <span class="num" id="pm"></span></b></p>
      ${sliderRow('fo', 'Odds Of ' + REG[f].n, 'Other kinds of year adjust to total 100%', 0, 100, 1, 0)}
      <div class="lv"><label for="so"><b>Share That Is ${SC[i].n}</b><span class="note" id="sot"></span></label><b class="num" id="sov"></b><input type="range" id="so" min="0" max="100"></div>
      <p class="note" id="pn" role="status" style="margin-top:6px"></p>
      <h3 style="margin-top:20px">Levers Inside ${SC[i].n}</h3><label class="row" style="min-height:44px"><input type="checkbox" id="lk" style="width:20px;height:20px;accent-color:var(--red)"><span>Let levers push on each other</span></label><p class="note">For example, higher inflation pushes the Fed rate up, and that slows growth.</p>${Object.keys(l).map(lever).join('')}
      <div class="row" style="margin-top:12px"><select id="addl" aria-label="Add a lever"><option value="">Add a lever</option>${Object.keys(LEV).filter(k => !(k in l)).map(k => `<option value="${k}">${LEV[k].n}</option>`).join('')}</select>
      <button class="btn" id="rsc">Reset this scenario</button></div>`;
  }
  // Today's level of a lever that has one, taken from the economic data.
  function nowOf(k) { const n = LEV[k].now, x = App.macroVal(n[0]); return isFinite(x) && x < 100 ? x : n[1]; }
  function leverText(k, x) {
    const L = LEV[k];
    if (L.now) return nowOf(k).toFixed(1) + ' → ' + Math.max(0, nowOf(k) + x).toFixed(1) + (L.raw ? '' : '%');
    return signed(x, L.step < 1 ? 1 : 0) + L.s;
  }
  function panel(M) {
    buildPanel();
    const P = S.P, i = S.scen, f = SC[i].f, l = leversOf(i), share = M.q[i] * 100 / Math.max(0.01, P.p[f]), none = P.p[f] < 0.5;
    $('pm').textContent = `${pp(M.m[i])}, or ${usd(M.m[i] * P.amt)}`;
    setIf('fo', P.p[f]); setIf('so', share * 100);
    $('fov').textContent = Math.round(P.p[f]) + '%';
    $('sov').textContent = none ? '–' : Math.round(share * 100) + '%';
    $('sot').textContent = `${Math.round(P.p[f])}% × ${none ? 0 : Math.round(share * 100)}% = ${(M.q[i] * 100).toFixed(0)}% overall`;
    $('pn').innerHTML = Links.note('panel'); $('lk').checked = Links.linked();
    for (const k in l) {
      const lim = Links.limit(i, k), end = l[k] <= lim.lo + 1e-9 || l[k] >= lim.hi - 1e-9;
      $('ld_' + k).textContent = end && lim.why ? `This stops here because ${lim.why}.` : LEV[k].d;
      $('lv_' + k).textContent = leverText(k, l[k]);
      $('le_' + k).textContent = pct(MX.dot(M.w, LEV[k].b) * l[k] / LEV[k].unit, 1);
      setIf('l_' + k, l[k]);
    }
    // Who wins and loses: each holding's return in this scenario.
    const R = M.R[i].map(x => x * 100), top = Math.max(20, ...R.map(Math.abs));
    $('winT').textContent = 'Who Wins And Loses In ' + SC[i].n;
    const box = $('wins'), settle = Anim.flip(box);
    if (box.children.length !== R.length) box.innerHTML = R.map((_, a) => `<div class="dv num" data-k="${a}"><span>${ANAME[AS[a]]}</span><span class="dvb"><i></i></span><b></b></div>`).join('');
    const rows = {};
    for (const row of box.children) rows[row.dataset.k] = row;
    const ranked = R.map((x, a) => [x, a]).sort((a, b) => b[0] - a[0]);
    ranked.forEach(([x, a]) => {
      const row = rows[a], width = Math.abs(x) / top * 50;
      row.children[1].firstChild.style.cssText = `left:${x < 0 ? 50 - width : 50}%;width:${width}%;background:var(--${x < 0 ? 'dn' : 'up'})`;
      row.lastChild.textContent = pct(x, 0);
    });
    if (ranked.some(([, a], k) => box.children[k] !== rows[a])) ranked.forEach(([, a]) => box.append(rows[a]));
    settle();
  }
  // links.js works out what each change does to everything tied to it.
  function onPanelInput(e) {
    const x = +e.target.value, id = e.target.id, i = S.scen, f = SC[i].f, k = e.target.dataset.l;
    if (id === 'fo') Links.move('panel', 'fo' + f, 'year' + f, (P, from) => Links.set.year(P, from, f, x));
    else if (id === 'so') Links.move('panel', 'so' + i, '', (P, from) => Links.set.share(P, from, i, x));
    else if (k) Links.move('panel', 'l' + i + k, '', (P, from) => { P.lv[SC[i].id] = Links.lever(i, from.lv[SC[i].id] || SC[i].l, k, x); });
  }

  // ---------- sudden events ----------
  let eventShown = -1;
  function events(M) {
    const P = S.P, i = S.event, e = EV[i], hit = M.hit.map(h => h * 100);
    EV.forEach((_, j) => { $('ev' + j).lastChild.textContent = Math.round(P.e[j]) + '%'; $('ev' + j).setAttribute('aria-pressed', j === i); });
    if (eventShown !== i) {
      eventShown = i;
      $('evs').innerHTML = sliderRow('eo', e.n, e.src ? 'Starting odds: ' + link(e.src[1], e.src[0]) : 'Starting odds are a guess', 1, 99, 1, P.e[i]) + '<p class="note" id="eot"></p><p class="note" id="evn" role="status" style="margin-top:8px"></p>';
      $('eo').oninput = ev => { const j = S.event, x = +ev.target.value; Links.move('events', 'eo' + j, 'event' + j, (P, from) => Links.set.event(P, from, j, x)); };
    }
    $('evn').innerHTML = Links.note('events');
    setIf('eo', P.e[i]);
    $('eov').textContent = Math.round(P.e[i]) + '%';
    $('eot').textContent = `If it happens, your mix moves about ${pct(hit[i], 1)}, or ${usd(hit[i] / 100 * P.amt)}. It would carry ${(-Math.log2(P.e[i] / 100)).toFixed(1)} bits of surprise.`;
    const svg = $('evmap'), size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, m = Math.max(8, ...hit.map(Math.abs)) * 1.15;
    const A = axes(W, H, 0, 100, -m, m, 'More likely →', 'Effect on your mix', { l: 46, tx: [[5, '0%'], [50, '50%']] });
    const dot = j => {
      const x = A.X(P.e[j]), y = A.Y(hit[j]), on = j === i, r = on ? 15 : 12;
      return `<g data-ev="${j}" style="cursor:pointer">${G.C(x, y, 18, 'transparent') + G.C(x, y, r, on ? K.plum : 'var(--card)')}<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="var(--plum)" stroke-width="2"/>${G.T(x, y + 5, j + 1, 'middle', 800, on ? 'var(--onplum)' : K.ink)}</g>`;
    };
    svg.innerHTML = G.R(46, A.Y(m), W - 60, A.Y(0) - A.Y(m), K.up, 0.18) + G.R(46, A.Y(0), W - 60, A.Y(-m) - A.Y(0), K.dn, 0.18) + A.s +
      [m * 0.75, 0, -m * 0.75].map(v => G.T(40, A.Y(v) + 4, pct(v, 0), 'end', 600, K.soft)).join('') +
      EV.map((_, j) => j).sort((a, b) => (a === i) - (b === i)).map(dot).join('');
  }

  // ---------- weights and assumptions ----------
  // The amount is read as it is typed, with or without commas, and tidied when the person leaves the box.
  function showAmount() { const e = $('amt'); e.value = Math.round(S.P.amt).toLocaleString('en-US'); fitAmount(); }
  const fitAmount = () => { const e = $('amt'); e.style.width = Math.max(3, e.value.length * 0.62 + 0.6) + 'em'; };
  function readAmount() {
    fitAmount();
    const text = $('amt').value.replace(/[$,\s]/g, ''), m = /^(\d+(?:\.\d*)?|\.\d+)([km]?)$/i.exec(text), x = m ? +m[1] * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] || 1) : NaN;
    if (!(x >= App.AMOUNT[0])) return;               // nothing usable yet, so keep the last amount
    S.P.amt = Math.min(App.AMOUNT[1], x);
    App.changed();
  }
  function controls() {
    const P = S.P, total = MX.sum(P.w);
    if (document.activeElement !== $('amt')) showAmount();
    setIf('preset', P.preset); setIf('hz', P.hz);
    P.w.forEach((x, a) => setIf('w' + a, x));
    $('wsum').textContent = `Total ${total.toFixed(1)}%.` + (Math.abs(total - 100) > 0.05 ? ' The simulation scales it to 100%.' : '');
    const prem = Engine.premiumOf(P), rates = Engine.getRates(), target = Engine.targets(prem);
    setIf('prem', prem);
    $('premv').textContent = q1(prem) + ' pts';
    $('ttab').innerHTML = '<table class="num"><tr><th>Holding</th><th>Long-Run Return</th><th>Moves With The Market</th></tr>' + AS.map((a, k) =>
      `<tr><td>${ANAME[a]}</td><td>${q1(target[k])}%</td><td>${k < Engine.NSEC ? q1(Engine.BETA[k], 2) + '×' : '–'}</td></tr>`).join('') +
      `</table><p class="note" style="margin-top:8px">Cash earns the Fed rate, ${q1(rates.cash, 2)}%, and Treasuries their yield, ${q1(rates.bond, 2)}%. Both follow the Economy screen.</p>`;
  }
  const ASSUMPTIONS = [
    `Stock volatility and correlations are measured from the past 252 trading days to December 24, 2026 (${link('https://mindrative.com/compare/sets/us-sector-funds.html', 'Mindrative')}). Bond and gold figures are guesses.`,
    'Long-run returns start from one number, the premium the whole stock market earns over cash. A sector’s share of it follows from how closely the sector moves with the market. This is reverse optimization, the starting point of Black and Litterman’s 1992 model. Gold is assumed to earn 4.0%.',
    `The premium starts at 3.5 points, and it is a judgment call. US stocks beat Treasury bills by about 6.6 points a year from 1928 to 2024 (${link('https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/histretSP.html', 'Damodaran’s data')}, as summarized by ${link('https://awealthofcommonsense.com/2025/01/historical-returns-for-stocks-bonds-cash-real-estate-and-gold/', 'A Wealth of Common Sense')}). Prices at the start of 2026 implied 4.23 points over Treasury bonds by ${link('https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/histimpl.html', 'Damodaran’s estimate')}.`,
    'A scenario’s return is the long-run return plus the sum of its levers, less the levers’ average pull at the starting odds. So at the starting odds, the average over all scenarios equals the long-run return.',
    'Each lever moves every holding by a fixed amount per step, shown in the last table. These sensitivities are judgments, set so that the bad scenarios land near past ones, and real effects are not this straight.',
    'Levers push on each other in the usual textbook directions, going round until they settle. For example, dearer oil lifts inflation and slows growth, and slower growth then pulls oil back a little. The strengths are guesses. Only the levers a scenario already has are moved.',
    'Some levers stop early so that a scenario stays true to its name. A recession can’t have rising growth, for one.',
    'Odds are kept consistent. The kinds of year always share 100%. Each sudden event is tied to the scenarios it fits, so raising the odds of one raises the other (Richard Jeffrey’s rule, 1965). How strong each tie is, is a guess.',
    `Bad scenarios are sized against past calendar years (${link('https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/histretSP.html', 'Damodaran’s data')}). US stocks returned −5.7% on average in 1960, 1969, 1990 and 2001, years when milder recessions began. They returned −14.3% a year from 2000 to 2002, −7.0% on average in the yield scares of 1994, 2018 and 2022, and −36.6% in 2008. Four or fewer years is a small sample, and some recession years were good ones: stocks gained 31.7% in 1980 and 18.0% in 2020.`,
    `In a recession, staples, utilities and health care hold up best, and technology, industrials and banks do worse. That follows their average order in seven past recessions (${link('https://www.visualcapitalist.com/the-top-performing-sp-500-sectors-over-the-business-cycle/', 'Visual Capitalist')}).`,
    'Treasuries move only with the 10-year yield, by 6% for each point, on top of the interest they pay.',
    'A scenario is drawn for each year from your odds, with no memory of the last one.',
    'In stagflation, recession and high-fear scenarios, prices swing more and stock correlations move toward 1.',
    'One month in ten is more than twice as volatile, which gives fat tails.',
    'Events can strike once, in the first year, and more often in the kind of year they fit: a banking crisis mostly turns up in a credit crunch. A scenario’s return already includes the usual damage of its events, so they widen the range without shifting its average.',
    'Weights are rebalanced monthly, with no fees or taxes.',
    `Recession starts at 25%, near published forecasts: ${link('https://www.rsmus.com/insights/economics/outlook-for-2027-growth-amid-rising-risks', 'RSM 15%')}, ${link('https://fattail.ai/cnbc-fed-survey-december-2026/', 'CNBC survey 26%')} and ${link('https://www.post-gazette.com/business/economy/economists-view-growth-inflation-pnc-6FVMYZRKXRB7ZAVAFIKO7DHIVE/', 'PNC about 30%')}. All other scenario odds are guesses.`];

  App.view('portfolio', {
    init() {
      App.ask.init();
      $('mosaic').innerHTML = REG.map((r, f) => `<div class="mcol" id="mc${f}">${kidsOf(f).map(i => `<button data-sc="${i}" id="mb${i}"><span>${SC[i].n}</span><b class="num"></b></button>`).join('')}</div>`).join('');
      $('fam').innerHTML = REG.map((r, f) => `<button data-fam="${f}" id="fb${f}"><svg viewBox="0 0 44 44" aria-hidden="true">${YEAR_ICON[r.id]}</svg><span>${r.n}</span><b class="num" id="rp${f}"></b></button>`).join('');
      $('evl').innerHTML = EV.map((e, i) => `<button data-ev="${i}" id="ev${i}"><i>${i + 1}</i><span>${e.n}</span><b class="num"></b></button>`).join('');
      $('weights').innerHTML = AS.map((a, i) => `<label><span>${ANAME[a]}</span><input type="number" inputmode="decimal" id="w${i}" min="0" max="100" step="0.1"></label>`).join('');
      $('assume').innerHTML = ASSUMPTIONS.map(x => `<p>${x}</p>`).join('');
      $('kpi').innerHTML = [['Rough', '1 in 20 ends here or lower'], ['Typical', 'The middle outcome'], ['Great', '1 in 20 ends here or higher']]
        .map((x, k) => `<div><span class="note">${x[0]}</span><b id="k${k}"></b><span class="note">${x[1]}</span></div>`).join('');
      $('dots').innerHTML = '<b class="l"></b><b></b>';
      $('playFan').onclick = playFuture;
      $('clearFan').onclick = clearFutures;
      const levers = Object.values(LEV);
      $('rtab').innerHTML = '<table class="num"><tr><th>Effect Of</th>' + levers.map(L => `<th>${L.n}<br><span class="note">per +${L.unit}${L.s || (L.raw ? '' : ' pt')}</span></th>`).join('') + '</tr>' +
        AS.map((a, i) => `<tr><td>${ANAME[a]}</td>${levers.map(L => `<td>${pct(L.b[i], 1)}</td>`).join('')}</tr>`).join('') + '</table>';

      const fan = $('fan'), read = e => {
        if (!fanData) return;
        const box = fan.getBoundingClientRect();
        const points = fanData.fan.length - 1;
        drawFan(Math.max(0, Math.min(points, Math.round((e.clientX - box.left - FAN_LEFT) / (box.width - FAN_LEFT - 8) * points))));
      };
      fan.onpointermove = fan.onpointerdown = e => { if (!Anim.playing('portfolio:future')) read(e); };
      fan.onpointerleave = () => { if (!Anim.playing('portfolio:future')) drawFan(); };

      $('v-portfolio').addEventListener('click', e => {
        const block = e.target.closest('[data-sc]'), kind = e.target.closest('[data-fam]'), ev = e.target.closest('[data-ev]');
        if (block) {
          S.scen = +block.dataset.sc; App.touch();
          if (e.target.closest('#mosaic') && innerWidth <= 860) $('panel').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
        }
        if (kind) { S.scen = kidsOf(+kind.dataset.fam)[0]; App.touch(); }
        if (ev) { S.event = +ev.dataset.ev; App.touch(); }
        if (e.target.id === 'rsc') {
          const i = S.scen;
          panelKey = '';
          Links.move('panel', 'rsc' + i, '', (P, from) => { delete P.lv[SC[i].id]; Links.set.odds(P, from, [...from.p], from.sh.map((x, k) => SC[k].f === SC[i].f ? SC[k].sh : x)); });
        }
      });
      $('panel').addEventListener('input', onPanelInput);
      $('panel').addEventListener('change', e => { if (e.target.id === 'lk') Links.link(e.target.checked); if (e.target.id === 'addl' && e.target.value) { S.P.lv[SC[S.scen].id] = { ...leversOf(S.scen), [e.target.value]: Links.hold(S.scen, e.target.value, 0) }; App.changed(); } });
      AS.forEach((_, i) => { $('w' + i).oninput = e => { S.P.w[i] = MX.clamp(+e.target.value || 0, 0, 100); S.P.preset = 'cus'; App.changed(); }; });
      $('amt').oninput = readAmount;
      $('amt').onfocus = e => e.target.select();
      $('amt').onblur = showAmount;
      $('amt').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
      $('preset').onchange = e => { S.P.preset = e.target.value; if (PRE[S.P.preset]) S.P.w = [...PRE[S.P.preset]]; App.changed(); };
      $('hz').onchange = e => { S.P.hz = +e.target.value; App.changed(); };
      $('prem').oninput = e => { S.P.prem = +e.target.value; App.changed(); };
      $('reset').onclick = () => { Saved.use(null); scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); };
    },
    render() {
      const M = App.model(), R = App.sim();
      fanData = R;
      const key = M.key + '|' + S.P.hz;
      if (key !== trailKey) { trailKey = key; if (live || trails.length) clearFutures(); }
      controls(); summary(R); App.ask.draw(R); mosaic(M); panel(M); events(M);
      // the fan opens out from where you start on arrival, then glides whenever the simulation changes
      const flat = R.fan.flat();
      Anim.glide('portfolio:fan' + flat.length, flat, v => { fanNow = v; drawFan(); }, { from: flat.map(() => 100) });
    }
  });
})();
