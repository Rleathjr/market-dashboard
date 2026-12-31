// links.js: what keeps a set of beliefs consistent. Every control that changes odds or levers goes through here.
//
// 1. Odds share 100%. Only one kind of year can happen, so raising one lowers the others in proportion.
// 2. Events and years inform each other. A credit crisis is likelier in a Credit Crunch year, so raising either raises
//    the other. EVENT_LINK holds the strength of each tie as a log odds ratio. A change of odds rescales the table of
//    scenario against event and leaves those ties alone (Jeffrey's rule, 1965), so moving a control there and back
//    returns everything to where it was. Events touch each other only through the scenarios they share.
// 3. A scenario stays what its name says. LIMITS stops a lever before it would turn a recession into a boom.
// 4. Levers push on each other. PUSH holds how far one moves when another rises by one, and the effects go round until
//    they settle: dearer oil lifts inflation and slows growth,
//    and slower growth then pulls oil back a little.
//
// The numbers in EVENT_LINK, LIMITS and PUSH are illustrative guesses. Their directions are the usual textbook ones.
const Links = (() => {
  const S = SC.length, none = SC.map(() => 0);
  //         Soft Boom Slow  Long Melt Comm  Oil Trade Debt  Mild Crunch Bust
  const EVENT_LINK = {
    fed:    [-.5, 0, -.5, 1.5, .7, .9, .5, .3, .3, -1.2, -1.8, -1.5],
    cool:   [1.6, .9, .6, -1.2, -.3, -1.3, -1.8, -1.2, -.6, .6, .7, .5],
    ai:     [-.6, -1.2, -.2, .2, -1, 0, .4, .5, .5, .6, 1.1, 2.5],
    china:  [-.5, -.3, -.2, 0, -.2, .2, .3, 2.5, .3, .2, .3, .3],
    oil:    [-.7, -.5, -.4, .2, .1, 1.3, 2.8, .2, .1, -.5, -.6, -.6],
    cred:   [-1, -1, -.5, .3, 0, -.2, .3, .3, 1.2, .7, 2.6, 1],
    beat:   [.6, 1.5, -.2, .3, 1.3, .4, -.8, -.8, -.7, -1.5, -2, -1.4],
    usd:    [.2, 0, .1, -.7, -.2, .6, 0, -.4, 1.5, .4, .3, .3],
    taiwan: [-.2, 0, 0, 0, 0, 0, .2, 1, .1, .1, .4, .6]
  };
  // By kind of year first, then by scenario: [lowest, highest, why].
  const LIMITS = [
    { growth: [-.5, 4, 'steady growth means the economy isn’t shrinking'], infl: [-3, .3, 'steady growth means prices calm down'] },
    { growth: [0, 4, 'overheating means growth is strong'], infl: [0, 4, 'overheating means prices keep climbing'] },
    { growth: [-6, 0, 'stagflation means growth stalls'], infl: [0, 4, 'stagflation means prices keep climbing'] },
    { growth: [-6, -.3, 'a recession means the economy shrinks'], infl: [-3, .5, 'a slump with fast-rising prices would be stagflation'] }];
  const OWN = {
    soft: { infl: [-3, -.1, 'a soft landing means inflation cools'] }, boom: { prod: [.1, 3, 'this boom comes from workers getting more done'] },
    long: { fed: [0, 3, 'here the Fed keeps rates high'] }, melt: { ai: [5, 60, 'this boom comes from AI spending'] },
    comm: { oil: [5, 120, 'here raw materials get dearer'] }, oils: { oil: [10, 120, 'an oil shock means oil jumps'] },
    trade: { tariff: [1, 25, 'a trade war means higher tariffs'] }, debt: { rate: [.1, 3, 'here lenders demand higher yields'] },
    crunch: { credit: [.5, 6, 'a crunch means loans cost more'] }, bust: { ai: [-70, -5, 'an AI bust means AI spending falls'] }
  };
  // PUSH[a][b]: how far a moves when b rises by 1, each in its own unit (LEV in scen.js).
  const PUSH = {
    growth: { oil: -.01, credit: -.6, ai: .01, prod: .6, tariff: -.06, house: .04, fear: -.02, rate: -.3, fed: -.2, usd: -.02 },
    infl: { oil: .012, growth: .2, tariff: .06, usd: -.02, prod: -.3 },
    fed: { infl: .8, growth: .4, fear: -.02 },
    rate: { fed: .4, infl: .3, growth: .1 },
    credit: { growth: -.35, fear: .04 },
    oil: { growth: 4, usd: -.5 },
    ai: { growth: 3, fear: -.3 },
    prod: { ai: .01 },
    usd: { fed: 1.5 },
    house: { rate: -2.5, growth: 1, credit: -1.5 },
    fear: { growth: -2.5, credit: 4, ai: -.15 }
  };

  // ---------- odds ----------
  const parts = (w, start) => { const t = MX.sum(w); return t > 1e-9 ? w.map(x => x / t) : parts(start); };
  const chances = (p, sh) => { const k = parts(p, REG.map(r => r.p)), q = [...none]; Engine.FAM.forEach((ks, f) => parts(ks.map(i => sh[i]), ks.map(i => SC[i].sh)).forEach((x, n) => { q[ks[n]] = k[f] * x; })); return q; };
  // The chance of event j in each scenario, given its overall chance e under the odds q.
  const logistic = x => 1 / (1 + Math.exp(-x));
  function within(j, q, e) {
    const t = EVENT_LINK[EV[j].id] || none;
    const a = MX.bisect(x => MX.dot(q, t.map(y => logistic(x + y))) - e, -14, 14, 60);
    return t.map(y => logistic(a + y));
  }
  // Move to new odds of years and scenarios, and let the events follow. `fixed` is an event that must keep its odds.
  function settle(P, from, p, sh, fixed = -1) {
    const before = chances(from.p, from.sh), after = chances(p, sh);
    P.p = p; P.sh = sh;
    P.e = from.e.map((e, j) => j === fixed ? e : MX.clamp(100 * MX.dot(after, within(j, before, e / 100)), 1, 99));
  }
  // Give one item x percent. The others keep their proportions, or their starting ones if they had nothing.
  const raise = (list, start, i, x) => { const o = parts(list.map((y, k) => k === i ? 0 : y), start.map((y, k) => k === i ? 0 : y)); return o.map((y, k) => k === i ? x : y * (100 - x)); };
  function fromChances(P, from, q, fixed) {
    const p = Engine.FAM.map(ks => 100 * MX.sum(ks.map(i => q[i]))), sh = [...from.sh];
    Engine.FAM.forEach((ks, f) => { if (p[f] > 1e-7) ks.forEach(i => { sh[i] = q[i] * 1e4 / p[f]; }); });
    settle(P, from, p, sh, fixed);
  }
  const set = {
    year(P, from, f, x) { settle(P, from, raise(from.p, REG.map(r => r.p), f, x), [...from.sh]); },
    share(P, from, i, x) {
      const ks = Engine.FAM[SC[i].f], sh = [...from.sh];
      raise(ks.map(k => sh[k]), ks.map(k => SC[k].sh), ks.indexOf(i), x).forEach((y, n) => { sh[ks[n]] = y; });
      settle(P, from, [...from.p], sh);
    },
    scenario(P, from, i, x) { fromChances(P, from, raise(chances(from.p, from.sh), chances(REG.map(r => r.p), SC.map(s => s.sh)), i, x).map(y => y / 100)); },
    event(P, from, j, x) {
      const q = chances(from.p, from.sh), e = from.e[j] / 100, c = within(j, q, e), y = x / 100;
      const next = q.map((v, i) => v * (c[i] * y / e + (1 - c[i]) * (1 - y) / (1 - e)));
      fromChances(P, { ...from, e: from.e }, parts(next), j);
      P.e[j] = x;
    },
    // Odds that come from elsewhere, such as the Lab.
    odds(P, from, p, sh) { settle(P, from, p, sh); }
  };

  // ---------- levers ----------
  const limit = (i, k) => { const L = LEV[k], a = LIMITS[SC[i].f][k], b = OWN[SC[i].id]?.[k]; return { lo: Math.max(L.min, a?.[0] ?? L.min, b?.[0] ?? L.min), hi: Math.min(L.max, a?.[1] ?? L.max, b?.[1] ?? L.max), why: b?.[2] || a?.[2] || '' }; };
  const hold = (i, k, x) => { const l = limit(i, k); return MX.clamp(x, l.lo, l.hi); };
  // How far every lever has moved once a change of dx in lever k has gone round and settled. k itself stays where it was put.
  function pushed(k, dx) {
    let d = { [k]: dx };
    for (let n = 0; n < 40; n++) {
      const next = { [k]: dx };
      for (const a in PUSH) if (a !== k) next[a] = Object.entries(PUSH[a]).reduce((t, [b, c]) => t + c * (d[b] || 0), 0);
      d = next;
    }
    return d;
  }
  let linked = store.get('levers', 'linked') !== 'alone';
  function lever(i, levers, k, x) {
    const to = hold(i, k, x), d = linked ? pushed(k, to - (levers[k] || 0)) : {}, out = {};
    for (const a in levers) out[a] = a === k ? to : d[a] ? hold(i, a, Math.round((levers[a] + d[a]) * 100) / 100) : levers[a];
    out[k] = to;
    return out;
  }

  // ---------- one edit ----------
  // While a slider is being dragged, every step is worked out from where things stood when the drag began, so nothing
  // drifts. `where` is the part of the screen that shows what else moved.
  let edit = { id: '', from: null, after: '', where: '', skip: '' };
  function move(where, id, skip, fn) {
    const P = App.state.P, now = JSON.stringify(P);
    if (edit.id !== id || edit.after !== now) edit = { id, where, skip, from: JSON.parse(now) };
    fn(P, edit.from);
    edit.after = JSON.stringify(P);
    App.changed();
  }
  document.addEventListener('change', () => { edit.id = ''; });
  // What else the last edit moved, for the part of the screen it was made in. Empty once anything else changes.
  function note(where) {
    const P = App.state.P, a = edit.from;
    if (edit.where !== where || edit.after !== JSON.stringify(P)) return '';
    const moved = [], step = (key, name, x, y) => { if (key !== edit.skip && Math.round(x) !== Math.round(y)) moved.push([Math.abs(x - y), `${esc(name)} ${Math.round(x)}% → ${Math.round(y)}%`]); };
    REG.forEach((r, f) => step('year' + f, r.n, a.p[f], P.p[f]));
    const top = () => moved.sort((x, y) => y[0] - x[0]).splice(0, 3).map(x => x[1]), years = top();
    moved.length = 0;
    EV.forEach((e, j) => step('event' + j, e.n, a.e[j], P.e[j]));
    const all = [...years, ...top().slice(0, 2)];
    return all.length ? `<b>That also moved:</b> ${all.join('. ')}.` : '';
  }
  return { set, move, note, limit, hold, lever, pushed, linked: () => linked, link(on) { linked = on; store.set('levers', on ? 'linked' : 'alone'); } };
})();
