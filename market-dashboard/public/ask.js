// ask.js: the simple way to set a view. Everyday questions, answered from 1 to 10, that set the same odds and levers
// as the detailed controls on the Portfolio screen. Nothing here is stored on its own: every answer is read back from
// App.state.P, so answers, sliders, saved views and the Lab always agree.
//
// How an answer becomes a number:
//   confidence in one event or scenario   c of 10 → a chance of 10c − 5 percent (1 → 5%, 5 → 45%, 10 → 95%)
//   confidence in the four kinds of year  only one can happen, so each answer's chance is turned into odds, x ⁄ (1 − x),
//                                         and the four are scaled to 100%. That is each kind's chance given that exactly one of them happens.
//   impact                                i of 10 → i ⁄ 5 times the model's usual effect (5 → as usual, 10 → twice)
(() => {
  const S = App.state, NEV = EV.length;
  const YEARS = ['The economy grows and prices calm down', 'The economy runs hot and prices keep climbing', 'Growth stalls while prices keep climbing', 'The economy shrinks and jobs are lost'];
  const SURE = ['Almost No Chance', 'Very Unlikely', 'Unlikely', 'Somewhat Unlikely', 'A Bit Less Than Even', 'A Bit More Than Even', 'Somewhat Likely', 'Likely', 'Very Likely', 'Almost Certain'];
  const SIZE = ['Barely Any', 'Very Small', 'Small', 'A Bit Less Than Usual', 'About The Usual Amount', 'A Bit More Than Usual', 'Large', 'Very Large', 'Huge', 'Twice The Usual Amount'];
  const oddsOf = c => (10 * c - 5) / (105 - 10 * c);
  const tenth = x => MX.clamp(Math.round(x), 1, 10);
  let topic = MX.clamp(+store.get('askTopic', '2') || 0, 0, NEV + SC.length - 1);   // events first, then scenarios
  let simple = store.get('askMode', 'simple') !== 'detail';

  // ---------- the four kinds of year ----------
  // The answers are remembered while they still give the odds on screen, so moving one doesn't move the others.
  // When the odds were changed elsewhere, answers that fit them are worked out afresh.
  let weights = null;
  const spread = w => { const t = MX.sum(w); return w.map(x => x / t * 100); };
  function years() {
    const t = MX.sum(S.P.p) || 1, p = S.P.p.map(x => x / t * 100);
    if (!weights || spread(weights).some((x, f) => Math.abs(x - p[f]) > 0.05)) {
      const k = 1 / (1 - Math.min(95, Math.max(...p)) / 100);       // the likeliest kind reads the same as a single event would
      weights = p.map(x => x / 100 * k);
    }
    return { p, c: weights.map(w => tenth(10 * w / (1 + w) + 0.5)) };
  }
  function setYear(f, c) { years(); weights[f] = oddsOf(c); S.P.p = spread(weights); App.changed(); }

  // ---------- one event or one scenario ----------
  const scaled = (i, k) => Object.fromEntries(Object.entries(SC[i].l).map(([id, x]) => [id, MX.clamp(x * k, LEV[id].min, LEV[id].max)]));
  // How many times its usual size a scenario is, or null when its levers were set by hand to something else.
  function sizeOfScenario(i) {
    const l = S.P.lv[SC[i].id];
    if (!l) return 1;
    const k = Math.max(...Object.entries(SC[i].l).map(([id, x]) => (l[id] ?? 0) / x)), want = scaled(i, k);
    return k >= 0 && k <= 2.001 && Object.keys({ ...l, ...want }).every(id => Math.abs((l[id] ?? 0) - (want[id] ?? 0)) < 1e-6) ? k : null;
  }
  // Give scenario i an overall chance of x percent. The others keep their proportions and share what is left.
  function setChance(i, x) {
    const q = App.model().q, rest = 1 - q[i], left = 1 - x / 100;
    const next = q.map((y, k) => k === i ? x / 100 : rest > 1e-9 ? y * left / rest : left / (SC.length - 1));
    Engine.FAM.forEach((ks, f) => {
      const total = MX.sum(ks.map(k => next[k]));
      S.P.p[f] = total * 100;
      if (total > 1e-9) ks.forEach(k => { S.P.sh[k] = next[k] / total * 100; });
    });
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
      <p class="note" style="margin-top:6px">Only one kind of year can happen, so your four answers are scaled to add up to 100%.</p>`;
    $('ask2').innerHTML = `<h2>Now Pick One Thing That Could Happen</h2><div class="half" style="margin-top:14px"><div>
      <select id="at" aria-label="Something that could happen" style="width:100%"><optgroup label="Sudden Events">${EV.map((e, j) => o(j, e.n)).join('')}</optgroup>${REG.map((r, f) => `<optgroup label="${r.n} Years">${Engine.FAM[f].map(i => o(NEV + i, SC[i].n)).join('')}</optgroup>`).join('')}</select>
      <p class="note" id="atd" style="margin-top:6px"></p>
      ${sliderRow('ac', 'How Confident Are You That It Will Happen?', '<span id="acw"></span>', 1, 10, 1, 5)}
      ${sliderRow('ai', 'How Much Impact Do You Believe It Will Have?', '<span id="aiw"></span>', 1, 10, 1, 5)}
      </div><div><h3>How That Ripples Through Your Portfolio</h3><p id="ars" role="status" style="margin:8px 0 6px"></p><div id="arb"></div>
      <table class="num" style="width:100%;margin-top:18px"><thead><tr><th id="arh"></th><th>Before</th><th>Now</th></tr></thead><tbody id="art"></tbody></table><p class="note" id="arn" style="margin-top:8px"></p></div></div>`;
    REG.forEach((_, f) => { $('ay' + f).oninput = e => setYear(f, +e.target.value); });
    $('at').onchange = e => { topic = +e.target.value; store.set('askTopic', String(topic)); show(); App.touch(); };
    $('ac').oninput = e => { const x = 10 * e.target.value - 5; if (topic < NEV) S.P.e[topic] = x; else setChance(topic - NEV, x); App.changed(); };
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
    const y = years(), t = about(), amt = S.P.amt;
    REG.forEach((_, f) => { setIf('ay' + f, y.c[f]); $('ay' + f + 'v').textContent = `${y.c[f]} → ${Math.round(y.p[f])}%`; $('ay' + f).setAttribute('aria-valuetext', `${y.c[f]} of 10, ${Math.round(y.p[f])}% likely`); });
    setIf('at', topic);
    $('atd').textContent = t.sudden ? 'It could strike once in the next 12 months.' : t.what + '.';
    const c = tenth((t.chance + 5) / 10), i = t.size == null ? 5 : tenth(t.size * 5);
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
