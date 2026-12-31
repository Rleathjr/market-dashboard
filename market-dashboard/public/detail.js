// detail.js: the window that opens from a reading on the Economy screen. Latest shows its recent past as a line.
// Revisions, for the readings that are revised, shows what was first published against how it stands now.
// Both come from /api/history (src/worker.js).
const Detail = (() => {
  const point = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(1), whole = x => Math.round(x).toLocaleString('en-US');
  const date = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
  const quarter = d => 'Q' + (Math.floor(+d.slice(5, 7) / 3.01) + 1) + ' ' + d.slice(0, 4), month = d => date(d, { month: 'short', year: 'numeric' }), dayOf = d => date(d, { month: 'short', day: 'numeric' });
  // How each reading is written: value, unit after it, name of a period, unit of a change, and a line on what the chart shows.
  const KIND = {
    gdp: { f: point, u: '%', p: quarter, d: x => point(x) + ' points', chart: 'Growth in each quarter, at an annual rate.', why: 'The first estimate comes a month after the quarter ends, before much of the data is in. Two more follow, and later yearly updates can reach back years.' },
    pce: { f: point, u: '%', p: month, d: x => point(x) + ' points', chart: 'Change in prices over the year to each month, without food and energy.', why: 'Later data on spending and prices, and new seasonal factors, change earlier months.' },
    jobs: { f: whole, u: '', p: dayOf, d: whole, chart: 'New claims for unemployment benefits in each week.', why: 'States send in late claims, so each week is corrected a week later. New seasonal factors come once a year.' },
    ffr: { f: x => x.toFixed(2), u: '%', p: month, chart: 'Top of the Fed’s target range at the end of each month.' },
    ust: { f: x => x.toFixed(2), u: '%', p: month, chart: 'Average yield in each month.' },
    oil: { f: x => '$' + x.toFixed(0), u: '', p: month, chart: 'Average price of a barrel in each month.' },
    gold: { f: x => '$' + whole(x), u: '', p: month, chart: 'Daily price of an ounce over the past year.' }
  };
  const held = {};                                   // by reading: the server's answer
  let id = '', tab = 'latest', failed = false;

  function line(points, k) {
    const svg = $('dpic'), size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, n = points.length, v = points.map(p => p[1]), lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * 0.12 || 1;
    const A = axes(W, H, 0, n - 1, id === 'gdp' ? Math.min(0, lo - pad) : lo - pad, hi + pad, '', '', { l: 72, tx: [[0, k.p(points[0][0]), 'start'], [n - 1, k.p(points[n - 1][0]), 'end']] });
    const marks = id === 'gdp' && lo < 0 ? [lo, 0, hi] : [lo, (lo + hi) / 2, hi];
    svg.innerHTML = A.s + guides(A, W, marks, k.f) + G.P(points.map((p, i) => [A.X(i), A.Y(p[1])]), K.deep, 3) + G.C(A.X(n - 1), A.Y(v[n - 1]), 7, 'var(--red)');
    svg.setAttribute('aria-label', `From ${k.f(v[0])}${k.u} in ${k.p(points[0][0])} to ${k.f(v[n - 1])}${k.u} in ${k.p(points[n - 1][0])}. Lowest ${k.f(lo)}${k.u}, highest ${k.f(hi)}${k.u}.`);
  }
  // First published (hollow) against now (solid), joined by a line. The longer the line, the bigger the revision.
  function revised(list, k) {
    const svg = $('dpic'), size = sizeOf(svg);
    if (!size) return;
    const [W, H] = size, ends = list.map(r => [r.steps[0][1], r.steps.at(-1)[1]]), all = ends.flat(), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.15 || 1;
    const A = axes(W, H, -0.5, list.length - 0.5, lo - pad, hi + pad, '', '', { l: 72, tx: [[0, k.p(list[0].date), 'start'], [list.length - 1, k.p(list.at(-1).date), 'end']] });
    svg.innerHTML = A.s + guides(A, W, [lo, (lo + hi) / 2, hi], k.f) + ends.map(([a, b], i) => G.L(A.X(i), A.Y(a), A.X(i), A.Y(b), b >= a ? K.up : K.dn, 6) + `<circle cx="${q1(A.X(i))}" cy="${q1(A.Y(a))}" r="6" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>` + G.C(A.X(i), A.Y(b), 6, K.ink)).join('');
    svg.setAttribute('aria-label', 'First published and current values. The same numbers are listed below.');
  }

  function draw() {
    const k = KIND[id], v = held[id], m = App.macro(id), canRevise = !!k.why;
    $('dname').textContent = m[1]; $('dvalue').textContent = m[2]; $('dwhen').textContent = m[3];
    $('dtabs').hidden = !canRevise;
    document.querySelectorAll('#dtabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tab));
    const list = (v?.revisions || []).slice(id === 'jobs' ? -10 : -8), showing = tab === 'latest' ? v?.points?.length > 1 : list.length > 1;
    $('dpic').hidden = !showing;
    if (!showing) { $('dbody').innerHTML = `<p>${v || failed ? (tab === 'latest' ? 'This history isn’t available right now.' : 'These revisions aren’t available right now.') : 'Getting the numbers…'}</p>`; return; }
    if (tab === 'latest') { line(v.points, k); $('dbody').innerHTML = `<p>${k.chart}</p>`; return; }
    revised(list, k);
    const moved = list.map(r => r.steps.at(-1)[1] - r.steps[0][1]), changed = moved.filter(x => Math.abs(x) > 1e-9), typical = MX.sum(moved.map(Math.abs)) / moved.length, up = changed.filter(x => x > 0).length;
    $('dbody').innerHTML = `<p class="note"><span class="ring"></span> First published <span class="dot"></span> Now</p>
      <p><b>${changed.length ? `${changed.length} of the last ${list.length} were revised, by ${k.d(typical)} on average.` : `None of the last ${list.length} has been revised so far.`}</b>${changed.length > 1 ? ` ${up === changed.length ? 'Every revision was up.' : up === 0 ? 'Every revision was down.' : `${up} went up and ${changed.length - up} down.`}` : ''} ${k.why}</p>
      <div class="scroll"><table class="num"><thead><tr><th>Period</th><th>Each Version</th><th>Change</th></tr></thead><tbody>${[...list].reverse().map(r => {
        const x = r.steps.at(-1)[1] - r.steps[0][1];
        return `<tr><td>${k.p(r.date)}</td><td>${r.steps.map(s => `<span title="Published ${date(s[0], { month: 'long', day: 'numeric', year: 'numeric' })}">${k.f(s[1])}${k.u}</span>`).join(' → ')}</td><td>${Math.abs(x) < 1e-9 ? 'None' : (x > 0 ? '+' : '−') + k.f(Math.abs(x))}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="note">Source: ${link('https://alfred.stlouisfed.org', 'ALFRED')}, the St. Louis Fed’s archive of past versions. Changes too small to show at this rounding are left out.</p>`;
  }
  async function open(which) {
    if (!KIND[which] || !App.macro(which)) return;
    id = which; tab = 'latest'; failed = false;
    if (!$('detail').open) $('detail').showModal();
    draw();
    if (held[id]) return;
    let v = null;
    try { const reply = await fetch('/api/history?id=' + which, { signal: AbortSignal.timeout(2e4) }); if (reply.ok) v = await reply.json(); } catch { /* said below */ }
    if (v && Array.isArray(v.points)) held[which] = v;
    if (id === which) { failed = !v; if ($('detail').open) draw(); }
  }
  function wire() {
    const box = $('detail');
    $('dclose').onclick = () => box.close();
    box.addEventListener('click', e => { if (e.target === box) box.close(); });       // a tap outside the window
    box.addEventListener('close', () => document.querySelector(`[data-ind="${id}"]`)?.focus());
    $('dtabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; draw(); } };
    addEventListener('resize', () => { if (box.open) draw(); });
    addEventListener('hashchange', () => box.close());
    document.addEventListener('click', e => { const b = e.target.closest('[data-ind]'); if (b) open(b.dataset.ind); });
  }
  return { wire, has: which => !!KIND[which], revises: which => !!KIND[which]?.why };
})();
