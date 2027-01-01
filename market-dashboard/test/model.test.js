// Sanity checks on the model's numbers: do they add up, point the right way, and stay near what history shows?
// They run before every deploy (the build command in wrangler.jsonc), and a failure stops the deploy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['mathx', 'data', 'scen', 'base', 'engine', 'ui', 'links'];
const source = files.map(f => readFileSync(new URL(`../public/${f}.js`, import.meta.url), 'utf8')).join('\n');
const page = { document: { addEventListener() {} }, localStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({}) };
const { Engine, Links, MX, SC, EV, REG, LEV, PRE, AS, PREM, EVENT_LINK } = vm.runInNewContext(source + '\n;({ Engine, Links, MX, SC, EV, REG, LEV, PRE, AS, PREM: LONGRUN.premium, EVENT_LINK })', page);
Engine.setRates(4.125, 5);

const start = (mix = 'bal') => ({ w: [...PRE[mix]], p: REG.map(r => r.p), sh: SC.map(s => s.sh), lv: {}, e: EV.map(e => e.p), imp: EV.map(() => 1) });
const copy = x => JSON.parse(JSON.stringify(x));
const at = id => SC.findIndex(s => s.id === id), ev = id => EV.findIndex(e => e.id === id);
const stocks = (M, i) => 100 * MX.dot(Engine.MKT, M.R[i].slice(0, 11));           // the whole stock market, in percent
const holding = (M, i, name) => 100 * M.R[i][AS.indexOf(name)];
const near = (a, b, d, what) => assert.ok(Math.abs(a - b) <= d, `${what}: ${a} is not within ${d} of ${b}`);
const M = Engine.model(start());

test('odds, shares and preset mixes each add up to 100%', () => {
  near(MX.sum(REG.map(r => r.p)), 100, 1e-9, 'kinds of year');
  Engine.FAM.forEach((ks, f) => near(MX.sum(ks.map(i => SC[i].sh)), 100, 1e-9, REG[f].n));
  for (const k in PRE) near(MX.sum(PRE[k]), 100, 0.15, k);
  near(MX.sum(M.q), 1, 1e-12, 'scenarios');
});

test('the average over scenarios is the long-run return', () => {
  const t = Engine.targets(PREM);
  t.forEach((x, a) => near(100 * MX.sum(M.q.map((q, i) => q * M.R[i][a])), x, 1e-6, AS[a]));
});

test('stocks rise in good years and fall in bad ones', () => {
  SC.forEach((s, i) => { const r = stocks(M, i); assert.ok(s.f < 2 ? r > 5 : r < 0, `${s.n}: stocks ${r.toFixed(1)}%`); assert.ok(Math.abs(r) < 35, `${s.n} is extreme: ${r.toFixed(1)}%`); });
});

// Calendar-year returns with dividends, from Damodaran's data (pages.stern.nyu.edu/~adamodar, histretSP.html).
test('bad scenarios sit near comparable past years', () => {
  near(stocks(M, at('mild')), (0.34 - 8.24 - 3.06 - 11.85) / 4, 3, 'Mild Recession, against 1960, 1969, 1990 and 2001');
  near(stocks(M, at('bust')), (-9.03 - 11.85 - 21.97) / 3, 4, 'AI Bust, against 2000 to 2002');
  near(stocks(M, at('debt')), (1.33 - 4.23 - 18.04) / 3, 3, 'Debt Scare, against 1994, 2018 and 2022');
  const crunch = stocks(M, at('crunch')); assert.ok(crunch < -15 && crunch > -36.55, `Credit Crunch ${crunch.toFixed(1)}% should fall between a bad year and 2008`);
  assert.ok(stocks(M, at('crunch')) < stocks(M, at('bust')) && stocks(M, at('bust')) < stocks(M, at('mild')), 'the worst slump should hurt most');
});

test('in a recession, defensive sectors hold up and tech and banks do not', () => {
  for (const id of ['mild', 'crunch']) {
    const i = at(id), all = stocks(M, i);
    for (const x of ['XLP', 'XLU', 'XLV']) assert.ok(holding(M, i, x) > all, `${x} in ${id}`);
    for (const x of ['XLF', 'XLI', 'XLK']) assert.ok(holding(M, i, x) < all, `${x} in ${id}`);
  }
});

test('Treasuries follow the 10-year yield and nothing else', () => {
  for (const k in LEV) assert.equal(LEV[k].b[Engine.BOND], k === 'rate' ? -6 : 0, k);
  for (const id of ['mild', 'crunch', 'bust']) assert.ok(holding(M, at(id), 'BND') > 5, id);
  assert.ok(holding(M, at('debt'), 'BND') < 0, 'yields jump in a debt scare');
  near(holding(M, at('mild'), 'BND'), 5 + 6, 1.5, 'a yield of 5% plus a one-point fall');
});

test('starting levers are inside their limits', () => {
  SC.forEach((s, i) => { for (const k in s.l) assert.equal(Links.hold(i, k, s.l[k]), s.l[k], `${s.n}: ${k}`); });
});

test('levers push stocks the right way, with their knock-on effects', () => {
  const good = { growth: 1, infl: -1, credit: -1, fear: -1, ai: 1, prod: 1, tariff: -1, house: 1, rate: -1, fed: -1 };
  SC.forEach((s, i) => { for (const k in s.l) {
    if (!good[k]) continue;
    const { lo, hi } = Links.limit(i, k), value = x => { const P = start(); P.lv[s.id] = Links.lever(i, s.l, k, x); return stocks(Engine.model(P), i); };
    const d = value(hi) - value(lo);
    assert.ok(d * good[k] > 0, `${s.n}: raising ${k} moves stocks by ${d.toFixed(1)}`);
  } });
});

test('knock-on effects settle instead of blowing up', () => {
  for (const k in LEV) { const d = Links.pushed(k, LEV[k].unit); for (const a in d) assert.ok(Math.abs(d[a]) < LEV[a].max - LEV[a].min, `${k} moves ${a} by ${d[a]}`); }
  assert.ok(Links.pushed('infl', 1).fed > 0 && Links.pushed('infl', 1).growth < 0);
  assert.ok(Links.pushed('growth', -1).fed < 0 && Links.pushed('growth', -1).credit > 0);
});

test('two kinds of year can never both be near certain', () => {
  const P = start(); Links.set.year(P, copy(P), 3, 95); Links.set.year(P, copy(P), 2, 95);
  near(MX.sum(P.p), 100, 1e-9, 'total'); assert.ok(P.p[3] <= 5);
});

test('events and years inform each other, and going back restores both', () => {
  const a = start(), b = start();
  Links.set.year(a, start(), 3, 75); assert.ok(a.e[ev('cred')] > EV[ev('cred')].p && a.e[ev('beat')] < EV[ev('beat')].p);
  Links.set.event(b, start(), ev('cred'), 75); assert.ok(b.p[3] > 35);
  Links.set.event(b, copy(b), ev('cred'), EV[ev('cred')].p);
  b.p.forEach((x, f) => near(x, REG[f].p, 1e-6, REG[f].n)); b.e.forEach((x, j) => near(x, EV[j].p, 1e-6, EV[j].n));
});

test('an event is likelier in the scenarios it fits, and averages to its stated odds', () => {
  EV.forEach((e, j) => near(MX.dot(M.q, M.pin[j]), e.p / 100, 1e-9, e.n));
  for (const [e, id] of [['cred', 'crunch'], ['ai', 'bust'], ['oil', 'oils'], ['china', 'trade']]) assert.ok(M.pin[ev(e)][at(id)] > 2 * M.pin[ev(e)][at('soft')], `${e} in ${id}`);
  for (const id in EVENT_LINK) { assert.ok(ev(id) >= 0, id); assert.equal(EVENT_LINK[id].length, SC.length, id); }
  let crunch = 0, hits = 0, calm = 0, calmHits = 0;
  for (let n = 1; n <= 6000; n++) { const f = Engine.samplePath(M, 1, n * 7919), hit = f.events.includes(ev('cred')); if (f.kinds[0] === at('crunch')) { crunch++; hits += hit; } if (SC[f.kinds[0]].f === 0) { calm++; calmHits += hit; } }
  assert.ok(hits / crunch > 4 * calmHits / calm, `played futures: ${hits}/${crunch} against ${calmHits}/${calm}`);
});

test('the simulation agrees with the model and with common sense', () => {
  for (const mix in PRE) {
    const m = Engine.model(start(mix)), a = copy(Engine.simulate(m, 1)), P = start(mix);
    near(a.mean - 100, 100 * m.mean, 0.6, `${mix}: average`);
    assert.ok(a.rough < a.typ && a.typ < a.great);
    Links.set.year(P, start(mix), 3, 95);
    const b = copy(Engine.simulate(Engine.model(P), 1));
    assert.ok(b.typ < a.typ && b.lossPct > a.lossPct, `${mix}: a near-certain recession should hurt`);
  }
  const risk = ['def', 'bal', 'gro'].map(k => Engine.simulate(Engine.model(start(k)), 1).rough);
  assert.ok(risk[0] > risk[1] && risk[1] > risk[2], 'more stocks should mean a worse bad year');
  const P = start(); P.imp = P.imp.map(() => 2);
  const a = copy(Engine.simulate(M, 1)), b = copy(Engine.simulate(Engine.model(P), 1));
  assert.ok(b.great - b.rough > a.great - a.rough, 'bigger events should widen the range');
});
