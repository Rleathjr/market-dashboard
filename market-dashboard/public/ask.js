// ask.js: the simple way to set a view. Everyday questions, answered from 1 to 10, that set the same odds and levers
// as the detailed controls on the Portfolio screen. Nothing here is stored on its own: every answer is read back from
// App.state.P, so answers, sliders, saved views and the Lab always agree.
//
// How an answer becomes a number:
//   confidence in one event or scenario   c of 10 → a chance of 10c − 5 percent (1 → 5%, 5 → 45%, 10 → 95%)
//   confidence in a kind of year           the same, and the other three share what is left, so their answers come down
// links.js does the arithmetic, and carries each change on to the events and scenarios it bears on.
//   impact                                i of 10 → i ⁄ 5 times the model's usual effect (5 → as usual, 10 → twice)
(() => {
  const S = App.state, NEV = EV.length;
  const YEARS = ['The economy grows and prices calm down', 'The economy runs hot and prices keep climbing', 'Growth stalls while prices keep climbing', 'The economy shrinks and jobs are lost'];
  const SURE = ['Almost No Chance', 'Very Unlikely', 'Unlikely', 'Somewhat Unlikely', 'A Bit Less Than Even', 'A Bit More Than Even', 'Somewhat Likely', 'Likely', 'Very Likely', 'Almost Certain'];
  const SIZE = ['Barely Any', 'Very Small', 'Small', 'A Bit Less Than Usual', 'About The Usual Amount', 'A Bit More Than Usual', 'Large', 'Very Large', 'Huge', 'Twice The Usual Amount'];
  const answer = x => tenth((x + 5) / 10);
  const tenth = x => MX.clamp(Math.round(x), 1, 10);
  let topic = MX.clamp(+store.get('askTopic', '2') || 0, 0, NEV + SC.length - 1);   // events first, then scenarios
  let simple = store.get('askMode', 'simple') !== 'detail';

  // ---------- one event or one scenario ----------
  const scaled = (i, k) => Object.fromEntries(Object.entries(SC[i].l).map(([id, x]) => [id, Links.hold(i, id, x * k)]));
  // How many times its usual size a scenario is, or null when its levers were set by hand to something else.
  function sizeOfScenario(i) {
    const l = S.P.lv[SC[i].id];
    if (!l) return 1;
    const k = Math.max(...Object.entries(SC[i].l).map(([id, x]) => (l[id] ?? 0) / x)), want = scaled(i, k);
    return k >= 0 && k <= 2.001 && Object.keys({ ...l, ...want }).every(id => Math.abs((l[id] ?? 0) - (want[id] ?? 0)) < 1e-6) ? k : null;
  }
  const about = () => {
    const M = App.model();
    if (topic < NEV) return { name: EV[topic].n, chance: M.pe[topic] * 100, size: S.P.imp[topic], ret: M.hit[topic], each: M.hits[topic], sudden: true };
    const i = topic - NEV;
    return { name: SC[i].n, what: SC[i].d, chance: M.q[i] * 100, size: sizeOfScenario(i), ret: M.m[i], each: M.R[i], sudden: false };
  };

  // ---------- what the answers do to the portfolio ----------
  // The comparison is with the last save of the view in use, or the starting view. It is simulated once and kept.
  let before = { key: '', res: null };
  function baseline() {
    const P = { ...Saved.base(), hz: S.P.hz }, key = JSON.stringify([P, Engine.getRates()]);
    if (before.key !== key) { const r = Engine.simulate(Engine.model(P), P.hz); before = { key, res: { rough: r.rough, typ: r.typ, great: r.great, lossPct: r.lossPct } }; }
    return before.res;
  }

  function build() {
    const o = (v, n) => `<option value="${v}">${esc(n)}</option>`;
    $('ask').innerHTML = `<h3>How Confident Are You In Each Kind Of Year?</h3><p class="note">1 is almost no chance and 10 is almost certain.</p>
      ${REG.map((r, f) => sliderRow('ay' + f, r.n, YEARS[f], 1, 10, 1, 5)).join('')}
      <p class="note" style="margin-top:6px">Only one kind of year can happen, so these four share 100%. Raise one and the others come down.</p><p class="note" id="ayn" role="status" style="margin-top:8px"></p>`;
    $('ask2').innerHTML = `<h2>Now Pick One Thing That Could Happen</h2><div class="half" style="margin-top:14px"><div>
      <select id="at" aria-label="Something that could happen" style="width:100%"><optgroup label="Sudden Events">${EV.map((e, j) => o(j, e.n)).join('')}</optgroup>${REG.map((r, f) => `<optgroup label="${r.n} Years">${Engine.FAM[f].map(i => o(NEV + i, SC[i].n)).join('')}</optgroup>`).join('')}</select>
      <p class="note" id="atd" style="margin-top:6px"></p>
      ${sliderRow('ac', 'How Confident Are You That It Will Happen?', '<span id="acw"></span>', 1, 10, 1, 5)}
      <p class="note" id="acn" role="status"></p>
      ${sliderRow('ai', 'How Much Impact Do You Believe It Will Have?', '<span id="aiw"></span>', 1, 10, 1, 5)}
      </div><div><h3>How That Ripples Through Your Portfolio</h3><p id="ars" role="status" style="margin:8px 0 6px"></p><div id="arb"></div>
      <table class="num" style="width:100%;margin-top:18px"><thead><tr><th id="arh"></th><th>Before</th><th>Now</th></tr></thead><tbody id="art"></tbody></table><p class="note" id="arn" style="margin-top:8px"></p></div></div>`;
    REG.forEach((_, f) => { $('ay' + f).oninput = e => Links.move('ask', 'ay' + f, 'year' + f, (P, from) => Links.set.year(P, from, f, 10 * e.target.value - 5)); });
    $('at').onchange = e => { topic = +e.target.value; store.set('askTopic', String(topic)); show(); App.touch(); };
    $('ac').oninput = e => { const x = 10 * e.target.value - 5; Links.move('ask2', 'ac' + topic, 'event' + topic, (P, from) => topic < NEV ? Links.set.event(P, from, topic, x) : Links.set.scenario(P, from, topic - NEV, x)); };
    $('ai').oninput = e => {
      const k = e.target.value / 5;
      if (topic < NEV) S.P.imp[topic] = k;
      else if (k === 1) delete S.P.lv[SC[topic - NEV].id];
      else S.P.lv[SC[topic - NEV].id] = scaled(topic - NEV, k);
      App.changed();
    };
  }
  // The detailed controls open on whatever was picked here.
  function show() { if (topic < NEV) S.event = topic; else S.scen = topic - NEV; }

  function draw(R) {
    document.querySelectorAll('#askTabs button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.ask === 'simple') === simple));
    $('ask').hidden = $('ask2').hidden = !simple; $('oddsMap').hidden = simple;
    if (!simple) return;
    const total = MX.sum(S.P.p) || 1, y = S.P.p.map(x => x / total * 100), t = about(), amt = S.P.amt;
    REG.forEach((_, f) => { const c = answer(y[f]); setIf('ay' + f, c); $('ay' + f + 'v').textContent = `${c} → ${Math.round(y[f])}%`; $('ay' + f).setAttribute('aria-valuetext', `${c} of 10, ${Math.round(y[f])}% likely`); });
    $('ayn').innerHTML = Links.note('ask'); $('acn').innerHTML = Links.note('ask2');
    setIf('at', topic);
    $('atd').textContent = t.sudden ? 'It could strike once in the next 12 months.' : t.what + '.';
    const c = answer(t.chance), i = t.size == null ? 5 : tenth(t.size * 5);
    setIf('ac', c); setIf('ai', i);
    $('acv').textContent = `${c} → ${t.chance < 1 && t.chance > 0 ? 'Under 1' : Math.round(t.chance)}%`; $('acw').textContent = SURE[c - 1];
    $('aiv').textContent = t.size == null ? '–' : i + ' of 10'; $('aiw').textContent = t.size == null ? 'Set by hand with the levers. Moving this replaces them.' : SIZE[i - 1];

    // one belief, followed through: its chance, what it does to the mix, and which holdings carry it
    const w = App.model().w, part = w.map((x, a) => [a, x * t.each[a] * amt]).filter(x => Math.abs(x[1]) >= amt * 0.0005).sort((a, b) => a[1] - b[1]);
    $('ars').innerHTML = `<b>If ${esc(t.name)} happens, your ${usd(amt)} would ${t.ret < 0 ? 'lose' : 'gain'} about ${usd(Math.abs(t.ret) * amt)}${t.sudden ? '' : ' that year'}.</b> You’ve given it a ${Math.round(t.chance)}% chance.`;
    const pick = part.length <= 4 ? part : [...part.slice(0, 2), ...part.slice(-2)], top = Math.max(1e-9, ...pick.map(x => Math.abs(x[1])));
    $('arb').innerHTML = pick.map(([a, x]) => barRow(ANAME[AS[a]], (x > 0 ? '+' : '') + usd(x), Math.abs(x) / top * 100, { color: x < 0 ? 'var(--dn)' : 'var(--up)' })).join('');

    const b = baseline(), f = x => usd(App.money(x)), rows = [['Rough', f(b.rough), f(R.rough)], ['Typical', f(b.typ), f(R.typ)], ['Great', f(b.great), f(R.great)], ['Chance Of A Loss', b.lossPct + '%', R.lossPct + '%']];
    $('arh').textContent = 'After ' + (S.P.hz === 1 ? 'One Year' : S.P.hz + ' Years');
    $('art').innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[1] === r[2] ? r[2] : `<b>${r[2]}</b>`}</td></tr>`).join('');
    $('arn').textContent = `“Before” is ${Saved.baseName()}. ${t.sudden ? 'Markets already expect some sudden events, so changing one mostly widens or narrows the range.' : 'Your answers also change the Overview and the Lab.'}`;
  }
  App.ask = {
    init() { build(); show(); $('askTabs').onclick = e => { const b = e.target.closest('[data-ask]'); if (b) { simple = b.dataset.ask === 'simple'; store.set('askMode', b.dataset.ask); App.touch(); } }; },
    draw
  };
})();
