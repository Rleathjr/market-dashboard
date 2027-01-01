// names.js: the companies inside a sector, on the Sectors screen. Key Players says who matters most and why. Top 10 And
// Bottom 10 ranks every company of the sector in the S&P 500. The numbers come from /api/movers (src/movers.js).
const Names = (() => {
  const SPANS = [['d', 'Day'], ['w', 'Week'], ['q', '3 Months'], ['y', 'Year']], REUSE = 12e4;
  const held = {};                                   // by sector: { body, at, waiting, failed }
  let id = '', span = SPANS.some(s => s[0] === store.get('nameSpan', 'd')) ? store.get('nameSpan', 'd') : 'd';
  const number = x => num(x) ? x : null;
  // Only well-formed rows get in, whatever the server sent.
  const clean = b => ({ date: /^\d{4}-\d{2}-\d{2}$/.test(b?.date) ? b.date : null, items: (Array.isArray(b?.items) ? b.items : []).filter(x => x && typeof x.s === 'string' && typeof x.n === 'string').map(x => ({ s: x.s, n: x.n, c: x.c, m: number(x.m), ...Object.fromEntries(SPANS.map(([k]) => [k, number(x[k])])) })) });
  const shortDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });

  async function load(sector) {
    const h = held[sector] = held[sector] || { body: null, at: 0, waiting: false, failed: false };
    if (h.waiting || Date.now() - h.at < REUSE) return;
    h.waiting = true;
    try {
      const reply = await fetch('/api/movers?sector=' + sector, { signal: AbortSignal.timeout(2e4) }), body = reply.ok ? clean(await reply.json()) : null;
      if (body?.items.length) h.body = body;
      h.failed = !body?.items.length;
    } catch { h.failed = true; }
    h.at = Date.now(); h.waiting = false;
    if (sector === id) draw();
  }
  function build() {
    $('names').innerHTML = `<div class="card"><h2 id="kpT"></h2><div id="kpl"></div></div>
      <div class="card"><div class="row between"><h2>Top 10 And Bottom 10</h2><div class="tabs" id="ntabs">${SPANS.map(([k, n]) => `<button data-n="${k}">${n}</button>`).join('')}</div></div><p class="note" id="nnote" role="status" style="margin-top:10px"></p><div class="half" id="nlist" style="margin-top:14px"></div></div>`;
    $('ntabs').onclick = e => { const b = e.target.closest('[data-n]'); if (b) { span = b.dataset.n; store.set('nameSpan', span); draw(); } };
  }
  const size = m => m >= 1e6 ? `$${q1(m / 1e6, 1)} trillion` : m >= 1e3 ? `$${Math.round(m / 1e3).toLocaleString('en-US')} billion` : m ? `$${Math.round(m)} million` : '';
  const change = x => x == null ? '–' : pct(x, Math.abs(x) >= 100 ? 0 : 1);
  // The ranking in a span: best first. Companies without a number for it are left out.
  const ranked = (items, k) => items.filter(x => x[k] != null).sort((a, b) => b[k] - a[k]);

  function draw() {
    const body = held[id]?.body, items = body?.items || [], by = Object.fromEntries(items.map(x => [x.s, x])), whole = id === 'SPY';
    $('kpT').textContent = 'Key Players: ' + SECT[id];
    $('kpl').innerHTML = PLAYERS[id].map(([s, name, what]) => {
      const x = by[s], facts = [x?.m ? 'Worth ' + size(x.m) : '', x?.d != null ? `${change(x.d)} on the day` : '', x?.y != null ? `${change(x.y)} over a year` : ''].filter(Boolean);
      return `<div class="kpr"><b>${esc(name)}</b><span class="note">${s}</span><p>${esc(what)}</p>${facts.length ? `<p class="note num">${facts.join(' · ')}</p>` : ''}</div>`;
    }).join('');
    document.querySelectorAll('#ntabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.n === span));
    const list = ranked(items, span), n = Math.min(10, Math.floor(list.length / 2)), missing = items.length - list.length;
    const over = { d: body?.date ? 'on ' + shortDate(body.date) : 'on the day', w: 'over the past five trading days', q: 'over the past 13 weeks', y: 'over the past 52 weeks' }[span];
    $('nnote').textContent = !items.length ? (held[id]?.failed ? 'Company numbers couldn’t be reached just now.' : 'Getting company numbers…')
      : n < 1 ? `Company numbers are still being gathered. Check back in a few minutes.`
      : `Price change ${over}, without dividends. Every ${whole ? 'company' : SECT[id] + ' company'} in the S&P 500 is ranked${missing ? `, except ${missing} of ${items.length} that ${missing === 1 ? 'has' : 'have'} no up-to-date number yet` : ''}.${span === 'd' ? '' : ' These figures are worked out overnight, so they can be a trading day behind the heat map.'}`;
    if (n < 1) { $('nlist').innerHTML = ''; return; }
    const top = list.slice(0, n), low = list.slice(-n).reverse(), most = Math.max(0.01, ...[...top, ...low].map(x => Math.abs(x[span])));
    const rows = l => l.map((x, i) => `<li><span class="num">${i + 1}</span><span><b>${esc(x.n)}</b> <span class="note">${esc(x.s)}${whole && SECT[x.c] ? ' · ' + SECT[x.c] : ''}</span><i style="width:${q1(Math.max(1, Math.abs(x[span]) / most * 100))}%;background:var(--${x[span] < 0 ? 'dn' : 'up'})"></i></span><b class="num">${change(x[span])}</b></li>`).join('');
    $('nlist').innerHTML = `<div><h3>Top ${n}</h3><ol class="nl10">${rows(top)}</ol></div><div><h3>Bottom ${n}</h3><ol class="nl10">${rows(low)}</ol></div>`;
  }
  function show(sector) {
    if (!$('names').children.length) build();
    id = sector; draw(); load(sector);
  }
  return { show };
})();
