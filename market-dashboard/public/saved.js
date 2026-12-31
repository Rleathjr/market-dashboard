// saved.js: saved views. A view is what someone believes and how they would invest on it: the mix, the odds, the
// levers, the events and the stock premium. There are three slots. Saving to a slot adds an entry to its history and
// never replaces one, so a person can look back at how their view has moved.
//
// Every screen already draws from one portfolio, App.state.P. Opening a view copies it into P, and P.view remembers
// which slot it came from. That is all that keeps the Overview, Portfolio and Lab screens in step: none of them reads
// a slot directly. The portfolio's size and horizon are not part of a view, so they stay put when views change.
//
// Storage key 'views': { v: 1, slots: [slot or null × 3] }, slot = { id, name, log: [entry, …] } with the oldest entry
// first, entry = { t: time saved, why: optional note, P: { preset, w, p, sh, lv, e, imp, prem } }. It stays in this browser.
const Saved = (() => {
  const S = App.state, SLOTS = 3, KEEP = 60, NAME = 28, WHY = 160;
  const ON = ['overview', 'portfolio', 'lab'];       // the screens that use the portfolio, and so show the bar
  const GROUPS = [['Stocks', w => MX.sum(w.slice(0, Engine.NSEC))], ['Bonds', w => w[Engine.BOND]], ['Gold', w => w[Engine.GOLD]], ['Cash', w => w[Engine.CASH]]];
  const clone = x => JSON.parse(JSON.stringify(x));
  const only = P => clone({ preset: P.preset, w: P.w, p: P.p, sh: P.sh, lv: P.lv, e: P.e, imp: P.imp, prem: Engine.premiumOf(P) });
  const date = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
  const saves = n => n === 1 ? '1 save' : n + ' saves';

  // ---------- reading and keeping ----------
  // Everything read back, from storage or from a file, is checked the same way a saved portfolio is.
  function readSlot(s) {
    if (!s || !/^[a-z0-9]{4,24}$/.test(s.id) || !Array.isArray(s.log)) return null;
    const log = s.log.map(x => {
      const P = num(x?.t) && App.readPortfolio(x.P);
      return P && { t: x.t, why: String(x.why ?? '').slice(0, WHY), P: only(P) };
    }).filter(Boolean).sort((a, b) => a.t - b.t);
    return log.length ? { id: s.id, name: String(s.name ?? '').trim().slice(0, NAME) || 'My View', log } : null;
  }
  const readAll = v => Array.from({ length: SLOTS }, (_, i) => readSlot(v?.slots?.[i]));
  let slots = readAll(store.json('views', {}));
  function keep() {
    const text = JSON.stringify({ v: 1, slots });
    store.set('views', text);
    return store.get('views', '') === text;          // false when the browser refuses to store it
  }
  const find = id => slots.find(s => s && s.id === id) || null;
  const last = s => s.log[s.log.length - 1];

  // ---------- comparing two views ----------
  const share = (list, ks, k) => { const t = MX.sum(ks.map(i => list[i])); return t > 0 ? list[k] / t * 100 : 100 / ks.length; };
  const lever = (P, i, k) => (P.lv[SC[i].id] || SC[i].l)[k] || 0;
  const mix = P => { const t = MX.sum(P.w) || 1; return P.w.map(x => x / t * 100); };
  const odds = P => { const t = MX.sum(P.p) || 1; return P.p.map(x => x / t * 100); };
  // What changed from view a to view b, in words, the kinds of year first.
  function changes(a, b) {
    const out = [], whole = x => Math.round(x) + '%', step = (name, x, y, f = whole) => { const [u, v] = [f(x), f(y)]; if (Math.abs(x - y) > 0.02) out.push(`${name} ${u === v ? q1(x) + '% → ' + q1(y) + '%' : u + ' → ' + v}`); };
    const pa = odds(a), pb = odds(b), wa = mix(a), wb = mix(b);
    REG.map((r, f) => f).sort((x, y) => Math.abs(pb[y] - pa[y]) - Math.abs(pb[x] - pa[x])).forEach(f => step(REG[f].n + ' odds', pa[f], pb[f]));
    const before = out.length;
    GROUPS.forEach(([name, g]) => step(name, g(wa), g(wb)));
    if (out.length === before) {                     // same split, so say which sectors moved
      wa.map((x, i) => [Math.abs(wb[i] - x), i]).filter(x => x[0] > 0.02).sort((x, y) => y[0] - x[0]).slice(0, 2).forEach(([, i]) => step(ANAME[AS[i]], wa[i], wb[i]));
    }
    step('Stock premium', a.prem ?? LONGRUN.premium, b.prem ?? LONGRUN.premium, x => q1(x) + '%');
    Engine.FAM.forEach(ks => { const moved = ks.map(k => [k, share(a.sh, ks, k), share(b.sh, ks, k)]).sort((x, y) => Math.abs(y[2] - y[1]) - Math.abs(x[2] - x[1]))[0]; step(`${SC[moved[0]].n}, as a share of ${REG[SC[moved[0]].f].n} years,`, moved[1], moved[2]); });
    SC.forEach((s, i) => { const n = Object.keys(LEV).filter(k => Math.abs(lever(a, i, k) - lever(b, i, k)) > 1e-6); if (n.length) out.push(`${n.map(k => LEV[k].n).join(' and ')} in ${s.n}`); });
    EV.forEach((e, j) => step(e.n, a.e[j], b.e[j]));
    EV.forEach((e, j) => step(e.n + ', size of impact,', a.imp[j] * 100, b.imp[j] * 100));
    return out;
  }
  const list = (c, most) => c.slice(0, most).map(esc).join('. ') + '.' + (c.length > most ? ` And ${c.length - most} more.` : '');
  const START = only(App.newPortfolio());

  // ---------- opening and saving ----------
  let aside = null, asideAt = '', said = '';         // edits set aside by a switch, the portfolio right after it, and what the bar says about it
  const base = () => { const s = find(S.P.view); return s ? last(s).P : START; };
  // Put a view on every screen. Unsaved edits can be brought back until the next change.
  function open(P, id, words) {
    const lost = changes(base(), only(S.P)).length ? JSON.stringify(S.P) : null;
    document.activeElement?.blur?.();                // a slider still in use would keep its old value
    S.P = { ...App.newPortfolio(), ...clone(P), hz: S.P.hz, amt: S.P.amt, view: id };
    aside = lost; asideAt = JSON.stringify(S.P); said = words + (lost ? ' Your unsaved changes were set aside.' : '');
    App.changed(); App.keepNow();
  }
  function use(id) {
    const s = find(id);
    if (s) open(last(s).P, s.id, `Now using ${s.name}.`); else open(START, null, 'Back to the starting view.');
  }
  function saveTo(n, name, why) {
    const entry = { t: Date.now(), why: why.trim().slice(0, WHY), P: only(S.P) };
    let s = slots[n];
    if (!s) s = slots[n] = { id: entry.t.toString(36), name: 'My View', log: [] };
    s.name = name.trim().slice(0, NAME) || s.name;
    s.log.push(entry);
    if (s.log.length > KEEP) s.log.splice(1, 1);     // the first save always stays, so the whole journey keeps its start
    S.P.view = s.id; aside = null; asideAt = JSON.stringify(S.P);
    const kept = keep();
    said = kept ? `Saved to ${s.name}.` : 'This browser won’t store saved views, so this one will be gone when you leave.';
    navigator.storage?.persist?.().catch(() => {});  // asks the browser not to clear it; most decide without a prompt
    App.changed(); App.keepNow();
  }

  // ---------- the bar at the top of each screen ----------
  function draw(screen) {
    const bar = $('vbar');
    bar.hidden = !ON.includes(screen);
    if (bar.hidden) return;
    if (asideAt && JSON.stringify(S.P) !== asideAt) { aside = null; asideAt = ''; said = ''; }     // moved on since
    const s = find(S.P.view), c = changes(base(), only(S.P)), options = [['', 'Starting View'], ...slots.filter(Boolean).map(x => [x.id, x.name])];
    const html = options.map(([id, name]) => `<option value="${id}">${esc(name)}${c.length && id === (s?.id || '') ? ' (Changed)' : ''}</option>`).join('');
    if ($('vsel').dataset.html !== html) { $('vsel').innerHTML = html; $('vsel').dataset.html = html; }
    $('vsel').value = s?.id || '';
    $('vsave').disabled = !!s && !c.length;
    $('vhist').hidden = !slots.some(Boolean);
    $('vnote').innerHTML = (said ? esc(said) : c.length ? (s ? `<b>Not saved yet.</b> Since ${date(last(s).t)}: ` : '<b>Not saved yet.</b> ') + list(c, 2)
      : s ? `Saved ${date(last(s).t)}. ${saves(s.log.length)} so far.` : 'Everyone starts here. Change the odds or the mix on Portfolio, then save it as your own view.') +
      (aside ? ' <button class="lk" id="vundo">Bring them back</button>' : c.length && s && !said ? ' <button class="lk" id="vback">Undo these changes</button>' : '');
  }

  // ---------- the window: saving, and looking back ----------
  let shown = 'save', slot = 0, metric = 'f3', sure = false, told = '';
  const METRICS = [...REG.map((r, f) => ['f' + f, r.n, e => odds(e.P)[f], r.n + ' odds']), ['st', 'Stocks', e => GROUPS[0][1](mix(e.P)), 'Stocks in your mix'],
    ['av', 'Average Return', e => Engine.model(e.P).mean * 100, 'Average yearly return']];
  function show(what) {
    const mine = slots.findIndex(s => s && s.id === S.P.view), free = slots.findIndex(s => !s), any = slots.findIndex(Boolean);
    shown = what; sure = false; told = '';
    slot = mine >= 0 ? mine : what === 'save' ? Math.max(0, free) : any;
    paint();
    if (!$('vwin').open) $('vwin').showModal();
    $('vwin').scrollTop = 0;
    if (what === 'history') chart();
  }
  const tabs = () => `<div class="vslots" role="group" aria-label="Slots">${slots.map((s, n) => shown === 'history' && !s ? '' :
    `<button type="button" data-slot="${n}" aria-pressed="${n === slot}"><b>${s ? esc(s.name) : 'Slot ' + (n + 1)}</b><span>${s ? saves(s.log.length) : 'Empty'}</span></button>`).join('')}</div>`;
  function paint() {
    const s = slots[slot];
    $('vtitle').textContent = shown === 'save' ? 'Save Your View' : 'How Your View Has Changed';
    if (shown === 'save') {
      const c = changes(s ? last(s).P : START, only(S.P));
      $('vbody').innerHTML = `<p>${s ? 'This adds to the slot’s history. Earlier saves are kept.' : 'A view is your mix and your odds, levers and events. Pick a slot for it.'}</p>${tabs()}
        <form id="vform"><label for="vname"><b>Name</b></label><input id="vname" maxlength="${NAME}" autocomplete="off" placeholder="${s ? esc(s.name) : 'My View'}" value="${s ? esc(s.name) : ''}">
        <label for="vwhy"><b>${s ? 'What Changed Your Mind?' : 'Why Do You See It This Way?'}</b> <span class="note">Optional</span></label><textarea id="vwhy" rows="2" maxlength="${WHY}"></textarea>
        <p class="note">${c.length ? `Compared with ${s ? 'your last save there' : 'the starting view'}: ${list(c, 4)}` : s ? 'This matches your last save there, so there’s nothing new to add.' : 'This is the same as the starting view.'}</p>
        <button class="btn main" id="vgo"${s && !c.length ? ' disabled' : ''}>${s ? 'Save to history' : 'Save this view'}</button></form>`;
      return;
    }
    if (!s) {
      $('vbody').innerHTML = `<p>No saved views yet.</p>${backup()}`;
      return;
    }
    const n = s.log.length;
    $('vbody').innerHTML = `${slots.filter(Boolean).length > 1 ? tabs() : `<p><b>${esc(s.name)}</b></p>`}
      ${n > 1 ? `<label class="row"><b>Show</b><select id="vmet">${METRICS.map(m => `<option value="${m[0]}"${m[0] === metric ? ' selected' : ''}>${m[3]}</option>`).join('')}</select></label><p id="vsay"></p><svg id="vpic" class="pic" role="img" aria-label="This view at each save"></svg>`
        : '<p class="note">Save here again when your view changes, and a chart of how it moved will appear.</p>'}
      <ol class="vlog">${s.log.map((e, k) => {
        const c = k ? changes(s.log[k - 1].P, e.P) : changes(START, e.P);
        return `<li><div class="row between"><b>${esc(when(e.t))}</b>${k === n - 1 ? '<span class="note">Latest</span>' : `<button class="btn" data-use="${k}">Use this one</button>`}</div>${e.why ? `<p>“${esc(e.why)}”</p>` : ''}<p class="note">${c.length ? (k ? '' : 'Against the starting view: ') + list(c, 4) : k ? 'No change.' : 'Same as the starting view.'}</p></li>`;
      }).reverse().join('')}</ol>${backup()}
      <div><button class="btn" id="vdel">${sure ? 'Tap again to delete ' + esc(s.name) + ' and its history' : 'Delete this view'}</button></div>`;
  }
  const backup = () => `<details class="more"><summary>Keep A Copy</summary><p class="note">Your views live only in this browser. Clearing its data erases them, and Safari may do that by itself if you don’t visit for a while. A copy also lets you move them to another device.</p>
    <div class="row" style="margin:12px 0"><button class="btn" id="vout"${slots.some(Boolean) ? '' : ' disabled'}>Download a copy</button><button class="btn" id="vin">Load a copy</button><input type="file" id="vfile" accept=".json,application/json" hidden></div><p id="vtold" role="status">${esc(told)}</p></details>`;
  // One measure across every save, each worked out with today's model so that they compare like with like.
  function chart() {
    const svg = $('vpic'), s = slots[slot], size = svg && sizeOf(svg);
    if (!size) return;
    const [W, H] = size, m = METRICS.find(x => x[0] === metric), v = s.log.map(m[2]), n = v.length, f = x => (x < 0 ? '−' : '') + q1(Math.abs(x), metric === 'av' ? 1 : 0) + '%';
    const spread = Math.max(...v) - Math.min(...v), step = niceStep(Math.max(spread, metric === 'av' ? 1 : 8) / 3), y0 = metric === 'av' ? Math.floor(Math.min(...v) / step - 0.5) * step : Math.max(0, Math.floor(Math.min(...v) / step - 0.5) * step), y1 = Math.min(metric === 'av' ? Infinity : 100, Math.ceil(Math.max(...v) / step + 0.5) * step);
    const A = axes(W, H, 0, n - 1, y0, y1, 'Each dot is one save', m[3], { l: 46, tx: [[0, date(s.log[0].t), 'start'], [n - 1, date(last(s).t), 'end']] }), marks = [];
    for (let y = y0; y <= y1 + step / 1e3; y += step) marks.push(y);
    const at = v.map((y, i) => [A.X(i), A.Y(y)]), under = y => y < A.Y(y1) + 22 ? 24 : -14;      // a label near the top goes under its dot
    svg.innerHTML = A.s + guides(A, W, marks, y => (y < 0 ? '−' : '') + +Math.abs(y).toFixed(1) + '%') + G.P(at, K.deep, 3) + at.map((p, i) => i === n - 1 ? '' : G.C(p[0], p[1], n > 25 ? 3 : 5, K.deep)).join('') + G.C(at[n - 1][0], at[n - 1][1], 7, 'var(--red)') +
      G.T(at[0][0] + 2, at[0][1] + under(at[0][1]), f(v[0]), 'start', 800) + G.T(at[n - 1][0], at[n - 1][1] + under(at[n - 1][1]), f(v[n - 1]), 'end', 800);
    const d = v[n - 1] - v[0];
    $('vsay').innerHTML = `<b>${m[3]}: ${f(v[0])} → ${f(v[n - 1])}</b> ${Math.abs(d) < 0.05 ? 'You’re back where you began' : d > 0 ? 'Higher than when you began' : 'Lower than when you began'}, over ${saves(n)}.`;
  }

  // ---------- copies ----------
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, slots })], { type: 'application/json' }));
    a.download = 'my-market-views.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  }
  // Loading never erases anything: a view already here gains the entries it lacks, and others take empty slots.
  function merge(text) {
    let data; try { data = JSON.parse(text); } catch { data = null; }
    const found = readAll(data).filter(Boolean), full = [];
    if (!found.length) return 'That file has no saved views in it.';
    let added = 0;
    for (const s of found) {
      const here = find(s.id), free = slots.indexOf(null);
      if (here) {
        const fresh = s.log.filter(e => !here.log.some(x => x.t === e.t));
        here.log = [...here.log, ...fresh].sort((a, b) => a.t - b.t); added += fresh.length;
        while (here.log.length > KEEP) here.log.splice(1, 1);
      } else if (free >= 0) { slots[free] = s; added += s.log.length; } else full.push(s.name);
    }
    keep();
    return (added ? `Loaded ${saves(added)}.` : 'Nothing new to load.') + (full.length ? ` There was no empty slot for ${full.join(' or ')}.` : '');
  }

  function init() {
    const win = $('vwin');
    $('vsel').onchange = e => use(e.target.value);
    $('vsave').onclick = () => show('save');
    $('vhist').onclick = () => show('history');
    $('vclose').onclick = () => win.close();
    win.addEventListener('close', () => App.touch());
    $('vnote').addEventListener('click', e => {
      if (e.target.id === 'vundo' && aside) { S.P = JSON.parse(aside); aside = null; asideAt = ''; said = ''; App.changed(); App.keepNow(); }
      if (e.target.id === 'vback') use(S.P.view);
    });
    win.addEventListener('submit', e => { e.preventDefault(); saveTo(slot, $('vname').value, $('vwhy').value); win.close(); });
    win.addEventListener('change', async e => {
      if (e.target.id === 'vmet') { metric = e.target.value; chart(); }
      if (e.target.id === 'vfile' && e.target.files[0]) {
        const text = await e.target.files[0].text().catch(() => '');
        told = merge(text); slot = slots[slot] ? slot : Math.max(0, slots.findIndex(Boolean));
        paint(); win.querySelector('details').open = true; chart(); App.touch();
      }
    });
    win.addEventListener('click', e => {
      const t = e.target, pick = t.closest('[data-slot]'), old = t.closest('[data-use]');
      if (t === win) win.close();                    // a tap outside the window
      if (pick) { slot = +pick.dataset.slot; sure = false; const why = $('vwhy')?.value; paint(); if (why) $('vwhy').value = why; chart(); }
      if (old) { const s = slots[slot], x = s.log[+old.dataset.use]; open(x.P, s.id, `Now using ${s.name} from ${date(x.t)}. Save it to make it your latest.`); win.close(); }
      if (t.id === 'vout') download();
      if (t.id === 'vin') $('vfile').click();
      if (t.id === 'vdel') {
        if (!sure) { sure = true; paint(); chart(); $('vdel').focus(); return; }
        const s = slots[slot];
        slots[slot] = null; keep();
        if (S.P.view === s.id) S.P.view = null;      // the numbers on screen stay as they are
        aside = null; asideAt = JSON.stringify(S.P); said = `${s.name} was deleted.`;
        App.changed(); App.keepNow(); win.close();
      }
    });
    addEventListener('hashchange', () => win.close());
    // The site may be open in two windows. Follow what the other one saves.
    addEventListener('storage', e => { if (e.key === 'views' || e.key === null) { slots = readAll(store.json('views', {})); App.touch(); } });
  }
  return { init, draw, use, base, baseName: () => { const s = find(S.P.view); return s ? `your last save of ${s.name}` : 'the starting view'; }, has: id => !!find(id) };
})();
