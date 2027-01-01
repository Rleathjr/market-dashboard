// Checks on the company lists: who is in them, how numbers are read, and how the background rounds behave.
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Movers, SECTORS, readMembers, readQuote, readPast, summary, lastClose } from '../src/movers.js';

const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });
const memory = () => { const m = new Map(); let alarm = null; return { get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, getAlarm: async () => alarm, setAlarm: async t => { alarm = t; } }; };
const ask = async (o, s) => (await o.fetch(new Request('https://movers/?sector=' + s))).json();

test('the built-in list covers every sector, once per company', async () => {
  const o = new Movers({ storage: memory() }, {});
  const all = await ask(o, 'SPY');
  assert.ok(all.of > 480 && all.of < 510, String(all.of));
  assert.equal(new Set(all.items.map(x => x.s)).size, all.of); assert.equal(new Set(all.items.map(x => x.n)).size, all.of);
  for (const s of SECTORS) { const b = await ask(o, s); assert.ok(b.of >= 18, `${s}: ${b.of}`); assert.ok(s === 'SPY' || b.items.every(x => x.c === s)); }
  assert.ok(all.items.every(x => x.d === null && x.y === null), 'nothing is made up before it is known');
});
test('two kinds of share count once, and odd rows are dropped', () => {
  assert.deepEqual(readMembers([['GOOGL', 'Alphabet Inc. (Class A)', 'XLC'], ['GOOG', 'Alphabet Inc. (Class C)', 'XLC'], ['bad one', 'X', 'XLK'], ['ZZ', 'No Sector', undefined]]), [{ s: 'GOOGL', n: 'Alphabet', c: 'XLC' }]);
});
test('a day’s change is worked out from the prices, and splits are not crashes', () => {
  assert.equal(readQuote({ c: 174.38, pc: 62.96, t: 1787155200 }).d, 176.97);
  assert.equal(readQuote({ c: 50.2, pc: 100, t: 1787155200 }).d, null);
  assert.equal(readQuote({ c: 10.1, pc: 100, t: 1787155200 }).d, null);
  assert.equal(readQuote({ c: 91, pc: 100, t: 1787155200 }).d, -9);
  assert.equal(readQuote({ c: 0, pc: 0, t: 0 }), null);
  assert.deepEqual(readPast({ metric: { '5DayPriceReturnDaily': 1.234, '13WeekPriceReturnDaily': -120, marketCapitalization: 5000.4 } }), { w: 1.23, q: null, y: null, m: 5000 });
});
test('a list never mixes trading days or shows old figures', () => {
  const now = Date.UTC(2026, 11, 31, 22), row = (s, on, d, mAt) => ({ s, n: s, c: 'XLE', on, d, y: 5, mAt });
  const b = summary([row('A', '2026-12-31', 1, now), row('B', '2026-12-30', 9, now), row('C', '2026-12-31', -2, now - 9 * 864e5)], 'XLE', now);
  assert.equal(b.date, '2026-12-31'); assert.deepEqual(b.items.map(x => x.d), [1, null, -2]); assert.deepEqual(b.items.map(x => x.y), [5, 5, null]);
});
test('the last close is the latest weekday at 16:10 in New York', () => {
  assert.equal(new Date(lastClose(Date.UTC(2026, 11, 31, 22))).toISOString().slice(0, 16), '2026-12-31T21:10');
  assert.equal(new Date(lastClose(Date.UTC(2027, 0, 3, 12))).toISOString().slice(0, 16), '2027-01-01T21:10');
  assert.equal(new Date(lastClose(Date.UTC(2026, 6, 6, 12))).toISOString().slice(0, 16), '2026-07-03T20:10');
});
test('rounds fill the board within the limits, then rest', async () => {
  const o = new Movers({ storage: memory() }, { FINNHUB_KEY: 'secret-key' });
  let calls = 0, rounds = 0;
  globalThis.fetch = async u => { calls++; u = String(u); assert.ok(!u.includes('secret-key'));
    if (u.includes('githubusercontent')) return new Response('nope', { status: 404 });
    return Response.json(u.includes('/quote') ? { c: 101, pc: 100, t: Date.now() / 1000 } : { metric: { '5DayPriceReturnDaily': 1, '13WeekPriceReturnDaily': 2, '52WeekPriceReturnDaily': 3, marketCapitalization: 9 } }); };
  while (rounds++ < 40) { const was = calls; await o.alarm(); assert.ok(calls - was <= 40, `a round asked ${calls - was} times`); if ((await ask(o, 'SPY')).known === (await ask(o, 'SPY')).of) break; }
  const b = await ask(o, 'SPY');
  assert.equal(b.have, b.of); assert.ok(rounds < 30, `${rounds} rounds`);
  const again = new Movers({ storage: o.ctx.storage }, {}); assert.equal((await ask(again, 'XLK')).items[0].d, 1, 'it remembers');
});
test('longer figures are read once each morning', async () => {
  const o = new Movers({ storage: memory() }, { FINNHUB_KEY: 'k' }), clock = Date.now; let past = 0;
  globalThis.fetch = async u => { if (!String(u).includes('finnhub')) return new Response('', { status: 500 }); if (String(u).includes('/quote')) return Response.json({ c: 2.2, pc: 2, t: 1 }); past++; return Response.json({ metric: {} }); };
  const at = async (t, rounds) => { Date.now = () => t; past = 0; for (let i = 0; i < rounds; i++) await o.alarm(); return past; };
  try {
    const all = (await ask(o, 'SPY')).of, evening = Date.UTC(2026, 11, 30, 23);
    assert.equal(await at(evening, 40), all); assert.equal(await at(evening + 5 * 36e5, 5), 0, 'not again that night'); assert.ok(await at(evening + 12 * 36e5, 5) > 0, 'again the next morning');
  } finally { Date.now = clock; }
});
test('told to slow down, it stops asking and tries again later', async () => {
  const o = new Movers({ storage: memory() }, { FINNHUB_KEY: 'k' });
  let calls = 0; globalThis.fetch = async u => { if (!String(u).includes('finnhub')) return new Response('', { status: 500 }); calls++; return new Response('', { status: 429 }); };
  await o.alarm(); assert.ok(calls <= 6); assert.ok(await o.ctx.storage.getAlarm() > Date.now());
});
