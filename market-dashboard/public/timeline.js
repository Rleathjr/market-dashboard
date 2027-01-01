// timeline.js: the Historical Context timeline on the Sectors screen. Events come from events.js. Recent shows the past
// two years by month, and History everything before, on a scale true to time. One event is open at a time: tap its dot,
// drag along the line, or step with the arrows.
const Timeline = (() => {
  const S = App.state, EFFECT = { 1: ['▲', 'Helped The Sector', 'var(--up)'], '-1': ['▼', 'Hurt The Sector', 'var(--dn)'], 0: ['◆', 'Reshaped The Sector', 'var(--sun)'] };
  let spots = [], from = null;                       // where each dot is across the line, and where a drag began
  let id = '', span = store.get('histSpan', 'new') === 'old' ? 'old' : 'new', at = 0;
  const list = () => EVENTS[id].filter(e => (e[0] >= EVENTS_NEW) === (span === 'new'));
  const time = d => Date.parse((d.length === 7 ? d + '-15' : d) + 'T12:00:00Z');
  const when = d => new Date(time(d)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', ...(d.length === 7 ? {} : { day: 'numeric' }), year: 'numeric' });
  // An article's title goes through Wikipedia's own look-up, which still lands somewhere useful if the article is renamed.
  const source = s => typeof s === 'string' ? link('https://en.wikipedia.org/w/index.php?title=Special:Search&go=Go&search=' + encodeURIComponent(s), 'Wikipedia: ' + s) : link(s[1], s[0]);

  function build() {
    $('hist').innerHTML = `<div class="row between"><h2 id="htT"></h2><div class="tabs" id="htabs"><button data-span="new">Recent</button><button data-span="old">History</button></div></div>
      <svg id="hline" class="pic" role="img"></svg>
      <p class="note">Tap a dot or drag along the line.</p>
      <div class="reelbar"><button class="btn" id="hprev" aria-label="Earlier event">← Earlier</button><button class="btn" id="hnext" aria-label="Later event">Later →</button><span class="note num" id="hof"></span></div>
      <div id="hcard" aria-live="polite"></div>
      <details class="more" style="margin-top:8px"><summary>About This Timeline</summary><p class="note" style="max-width:70ch">Recent covers 2025 and 2026, and was last checked on ${when(EVENTS_AS_OF)}. It doesn’t update by itself. Whether an event helped or hurt is a judgment about the sector as a whole, and some companies did the opposite. Past events don’t tell you what happens next.</p></details>`;
    $('htabs').onclick = e => { const b = e.target.closest('[data-span]'); if (!b) return; span = b.dataset.span; store.set('histSpan', span); at = list().length - 1; draw(); };
    $('hprev').onclick = () => { at--; draw(); };
    $('hnext').onclick = () => { at++; draw(); };
    const svg = $('hline'), pick = i => { if (i >= 0 && i !== at) { at = i; draw(); } };
    svg.onpointerdown = e => { const g = e.target.closest('[data-e]'); pick(g ? +g.dataset.e : nearest(e)); from = e.clientX; };
    // a drag starts only after a clear sideways move, so a tap on a stacked dot isn't taken over by its neighbor
    svg.onpointermove = e => { if (e.buttons && from != null && Math.abs(e.clientX - from) > 8) pick(nearest(e)); };
    svg.onpointerup = svg.onpointercancel = () => { from = null; };
    $('hcard').onclick = e => {
      const b = e.target.closest('[data-like]');
      if (b) App.go('portfolio', () => { S.scen = +b.dataset.like; });
    };
  }

  const nearest = e => { const x = e.clientX - $('hline').getBoundingClientRect().left; return spots.reduce((b, s, i) => Math.abs(s - x) < Math.abs(spots[b] - x) ? i : b, 0); };

  // Dots sit at their true dates. Ones that would overlap are moved up a row and keep a stem down to the line.
  function line(ev) {
    const svg = $('hline'), W = svg.clientWidth;
    if (!W) return;
    const l = 23, r = 23, t = ev.map(e => time(e[0])), year = 31557600000, now = time(EVENTS_AS_OF);
    const t0 = span === 'new' ? time(EVENTS_NEW) : t[0] - year, t1 = span === 'new' ? now : time(EVENTS_NEW);
    const X = x => l + (W - l - r) * (x - t0) / (t1 - t0), rows = [], row = [];
    t.forEach((x, i) => { let k = 0; while (rows[k] != null && X(x) - rows[k] < 42) k++; rows[k] = X(x); row[i] = k; });
    spots = t.map(X);
    const H = 96 + 42 * Math.max(...row), base = H - 30, Y = i => base - 36 - 42 * row[i];
    svg.style.height = H + 'px';
    const ticks = [], first = new Date(t0).getUTCFullYear(), last = new Date(t1).getUTCFullYear();
    if (span === 'new') for (const m of ['2025-01-01', '2025-07-01', '2026-01-01', '2026-07-01']) ticks.push([time(m), m.endsWith('01-01') ? m.slice(0, 4) : 'July']);
    else { const step = [5, 10, 20, 25, 50].find(s => (last - first) / s <= (W < 480 ? 4 : 8)) || 50; for (let y = Math.ceil(first / step) * step; y <= last; y += step) if (Date.UTC(y, 0, 1) >= t0) ticks.push([Date.UTC(y, 0, 1), String(y)]); }
    const edge = x => X(x) < 34 ? 'start' : X(x) > W - 34 ? 'end' : 'middle';
    const order = ev.map((_, i) => i).sort((a, b) => (a === at) - (b === at));
    svg.innerHTML = G.L(l, base, W - r, base, K.ink, 3) + ticks.map(([x, s]) => G.L(X(x), base, X(x), base + 7, K.ink, 2) + G.T(X(x), base + 23, s, edge(x), 600, K.soft)).join('') +
      order.map(i => {
        const e = ev[i], x = X(t[i]), y = Y(i), on = i === at, c = EFFECT[e[4]];
        return `<g data-e="${i}" style="cursor:pointer">${G.L(x, y, x, base, on ? K.ink : K.soft, on ? 3 : 1.5)}${G.C(x, y, 21, 'transparent')}<circle cx="${q1(x)}" cy="${q1(y)}" r="${on ? 19 : 15}" fill="${c[2]}" stroke="var(--ink)" stroke-width="${on ? 4 : 1.5}"/><text x="${q1(x)}" y="${q1(y + 4.5)}" text-anchor="middle" style="font-size:13px" fill="var(--ink)">${c[0]}</text><title>${esc(when(e[0]) + ': ' + e[1])}</title></g>`;
      }).join('');
    svg.setAttribute('aria-label', `Timeline of ${ev.length} events from ${when(ev[0][0])} to ${when(ev.at(-1)[0])}. Each is described below.`);
  }
  function draw() {
    const ev = list(), n = ev.length;
    at = MX.clamp(at, 0, n - 1);
    const e = ev[at], c = EFFECT[e[4]], like = SC.findIndex(s => s.id === e[6]);
    $('htT').textContent = 'Historical Context: ' + SECT[id];
    document.querySelectorAll('#htabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.span === span));
    line(ev);
    const [more, who] = STORIES[id + ' ' + e[0]] || ['', []];
    $('hcard').innerHTML = `<div><p class="row"><b class="num">${when(e[0])}</b><span class="tag" style="background:${c[2]}">${c[0]} ${id === 'SPY' ? c[1].replace('Sector', 'Market') : c[1]}</span></p><h3>${esc(e[1])}</h3><p class="big">${esc(e[2])}</p>${more ? `<p>${esc(more)}</p>` : ''}<p><b>Why it matters:</b> ${esc(e[3])}</p><p class="note">Source: ${source(e[5])}</p>` +
      (like >= 0 ? `<button class="btn" data-like="${like}">Try a similar scenario: ${esc(SC[like].n)}</button>` : '') +
      `</div>${who.length ? `<div><h4>Key Players</h4><div class="who">${who.map(w => `<p><b>${esc(w[0])}</b>${esc(w[1])}.</p>`).join('')}</div></div>` : ''}`;
    $('hprev').disabled = at === 0; $('hnext').disabled = at === n - 1;
    $('hof').textContent = `${at + 1} of ${n}`;
  }
  // Called each time the Sectors screen is drawn. A new sector opens on its latest event.
  function show(sector) {
    if (!$('hist').children.length) build();
    if (sector !== id) { id = sector; at = 1e9; }
    draw();
  }
  return { show };
})();
