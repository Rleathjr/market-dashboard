import { steps } from '../src/worker.js';
import { test, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';

const SHEET = 'https://docs.google.com/spreadsheets/d/e/TEST/pub?output=csv';
const CSV = 'Market Feed\r\n\r\nKey,Name,Price\r\nspx,S&P 500,"7,265.61"\r\nq,"Say ""hi""",1\r\n';
let worker, parseCSV, n = 0;
const get = (path = '/api/prices', env = { SHEET_CSV_URL: SHEET }, init) => worker.fetch(new Request('https://site.test' + path, init), env);

beforeEach(async () => {
  mock.restoreAll();
  mock.method(console, 'error', () => {});
  ({ default: worker, parseCSV } = await import('../src/worker.js?' + n++));   // a new copy, so nothing is remembered between tests
});

test('reads quoted cells, doubled quotes and Windows line ends', () => {
  assert.deepEqual(parseCSV('a,"b,c","d ""e"""\r\n1,,3'), [['a', 'b,c', 'd "e"'], ['1', '', '3']]);
});
test('returns the table from its heading row, and reuses it for a minute', async () => {
  const f = mock.method(globalThis, 'fetch', async () => new Response(CSV));
  const body = await (await get()).json();
  assert.deepEqual(body.values, [['Key', 'Name', 'Price'], ['spx', 'S&P 500', '7,265.61'], ['q', 'Say "hi"', '1']]);
  await get();
  assert.equal(f.mock.callCount(), 1);
});
test('keeps the last good table when the sheet fails', async () => {
  let now = 1e12, ok = true;
  mock.method(Date, 'now', () => now);
  mock.method(globalThis, 'fetch', async () => ok ? new Response(CSV) : new Response('', { status: 500 }));
  await get(); now += 1e6; ok = false;
  const r = await get();
  assert.equal(r.status, 200);
  assert.equal((await r.json()).readAt, 1e12);
});
test('says so when there is nothing to show, without giving the address away', async () => {
  mock.method(globalThis, 'fetch', async () => new Response('<html>Sign in</html>'));
  const r = await get();
  assert.equal(r.status, 502);
  assert.ok(!(await r.text()).includes('docs.google.com'));
});
test('uses the built-in sheet when no other is set', async () => {
  const f = mock.method(globalThis, 'fetch', async () => new Response(CSV));
  assert.equal((await get('/api/prices', {})).status, 200);
  assert.match(String(f.mock.calls[0].arguments[0]), /^https:\/\/docs\.google\.com\/.*format=csv/);
});
test('refuses an address that is not a Google Sheet', async () => {
  const f = mock.method(globalThis, 'fetch', async () => new Response(CSV));
  for (const url of ['nonsense', 'https://example.com/x.csv', 'http://docs.google.com/x']) assert.equal((await get('/api/prices', { SHEET_CSV_URL: url })).status, 503);
  assert.equal(f.mock.callCount(), 0);
});
test('answers only GET /api/prices', async () => {
  assert.equal((await get('/api/other')).status, 404);
  assert.equal((await get('/api/prices', undefined, { method: 'POST' })).status, 405);
});

const NOW = Date.now(), one = (headline, hoursAgo, more) => ({ headline, summary: 'A <b>short</b> summary.', source: 'Reuters', url: 'https://example.com/' + headline.length, datetime: (NOW - hoursAgo * 36e5) / 1000, ...more });
const KEY = { FINNHUB_KEY: 'secret-key' }, reply = x => new Response(JSON.stringify(x));
test('news: takes turns between companies, newest first, and drops what is off topic, old, repeated or unsafe', async () => {
  const f = mock.method(globalThis, 'fetch', async url => reply(
    /=NVDA&/.test(url) ? [one('Nvidia old', 5), one('Nvidia new', 1), one('Ten stocks to buy', 1), one('Nvidia last month', 900), one('Nvidia new', 2)]
      : /=MSFT&/.test(url) ? [one('Microsoft story', 3), one('Microsoft bad link', 1, { url: 'javascript:alert(1)' })] : []));
  const r = await get('/api/news?topic=XLK', KEY), { items } = await r.json();
  assert.deepEqual(items.map(i => i.title), ['Nvidia new', 'Microsoft story', 'Nvidia old']);
  assert.equal(items[0].text, 'A short summary.');
  assert.equal(f.mock.callCount(), 3);
  assert.ok(f.mock.calls.every(c => !c.arguments[0].includes('secret-key')));
  await get('/api/news?topic=XLK', KEY);
  assert.equal(f.mock.callCount(), 3);
});
test('news: one failing company does not lose the others', async () => {
  mock.method(globalThis, 'fetch', async url => /=JPM&/.test(url) ? new Response('', { status: 429 }) : reply([one('Goldman and Bank of America', 1)]));
  assert.equal((await (await get('/api/news?topic=XLF', KEY)).json()).items.length, 1);
});
test('news: world stories come from the general feed', async () => {
  mock.method(globalThis, 'fetch', async () => reply([one('ECB holds rates', 1), one('A local bakery opens', 1)]));
  assert.deepEqual((await (await get('/api/news?topic=WORLD', KEY)).json()).items.map(i => i.title), ['ECB holds rates']);
});
test('news: refuses unknown topics, a missing key and total failure calmly', async () => {
  mock.method(globalThis, 'fetch', async () => new Response('', { status: 401 }));
  assert.equal((await get('/api/news?topic=toString', KEY)).status, 400);
  assert.equal((await get('/api/news?topic=XLK', {})).status, 503);
  assert.equal((await get('/api/news?topic=XLK', KEY)).status, 502);
});
const ago = days => new Date(NOW - days * 864e5).toISOString().slice(0, 10);
const FRED = { ICSA: [['181000', 5], ['183000', 12]], PCEPILFE: [['3.41', 40], ['3.33', 70]], A191RL1Q225SBEA: [['4.3', 92]], DFEDTARU: [['4.25', 0]], DFEDTARL: [['4.00', 0]], DCOILWTICO: [['.', 1], ['80.90', 2], ['82.42', 3]] };
const sources = (broken = {}) => async url => {
  url = String(url);
  if (url.includes('/v1/spot')) return broken.gold ? new Response('', { status: 429 }) : reply({ spot_usd_oz: 3580.7, silver_usd_oz: 42.4, price_as_of: new Date(NOW).toISOString() });
  if (url.includes('/v1/history')) return broken.history ? new Response('', { status: 500 }) : reply({ trading_day: ago(0), points: [{ d: ago(1), c: 3600 }, { d: ago(0), c: 3580 }, { d: ago(2), c: 3500 }] });
  if (url.includes('stlouisfed')) return broken.fred ? new Response('', { status: 400 }) : reply({ observations: (FRED[new URL(url).searchParams.get('series_id')] || [['5.2', 1], ['5.1', 2]]).map(([value, d]) => ({ value, date: ago(d) })) });
  if (url.includes('/quote?')) return broken.quote ? new Response('', { status: 429 }) : reply({ c: 91.5, pc: 91, t: NOW / 1000 });
  if (url.includes('coinbase')) return url.includes('ADA') ? new Response('', { status: 404 }) : reply({ open: '100', last: '103' });
  return reply([one('Nvidia story', 1)]);
};
const ALL = { FINNHUB_KEY: 'secret-key', FRED_KEY: 'fred-key' };
test('economy: every reading, with the one before it, skipping days without a value', async () => {
  const f = mock.method(globalThis, 'fetch', sources());
  const v = await (await get('/api/economy', ALL)).json();
  assert.deepEqual(v.gold, { value: 3580.7, was: 3600, date: ago(0) });
  assert.deepEqual(v.oil, { value: 80.9, was: 82.42, date: ago(2) });
  assert.deepEqual(v.ffr, { low: 4, high: 4.25, date: ago(0) });
  assert.deepEqual([v.pce.value, v.gdp.value, v.jobs.was], [3.41, 4.3, 183000]);
  const n = f.mock.callCount();
  await get('/api/economy', ALL);
  assert.equal(f.mock.callCount(), n);
});
test('economy: works without a FRED key, and one source failing leaves the other', async () => {
  mock.method(globalThis, 'fetch', sources({ history: true }));
  assert.deepEqual(await (await get('/api/economy', {})).json(), { gold: { value: 3580.7, was: null, date: ago(0) } });
});
test('economy: a failing source is not asked again at once', async () => {
  const f = mock.method(globalThis, 'fetch', sources({ gold: true, fred: true })), r = await get('/api/economy', ALL);
  assert.deepEqual(await r.json(), {});
  const n = f.mock.callCount();
  await get('/api/economy', ALL);
  assert.equal(f.mock.callCount(), n);
});
test('economy: old readings are refused', async () => {
  mock.method(globalThis, 'fetch', async url => String(url).includes('stlouisfed') ? reply({ observations: [{ value: '5', date: '2020-01-01' }] }) : reply({ spot_usd_oz: 3580, price_as_of: '2020-01-01T00:00:00Z' }));
  assert.deepEqual(await (await get('/api/economy', ALL)).json(), {});
});
test('status says what is wrong without giving a key away', async () => {
  mock.method(globalThis, 'fetch', sources());
  assert.deepEqual(await (await get('/api/status', ALL)).json(), { news: 'working', gold: 'working', economy: 'working', funds: 'working', crypto: 'working', companies: 'Company numbers are unavailable right now' });
  assert.deepEqual(await (await get('/api/status', {})).json(), { news: 'FINNHUB_KEY is missing', gold: 'working', economy: 'FRED_KEY is missing', funds: 'FINNHUB_KEY is missing', crypto: 'working', companies: 'Company numbers are unavailable right now' });
  mock.restoreAll(); mock.method(console, 'error', () => {});
  mock.method(globalThis, 'fetch', sources({ fred: true, gold: true, quote: true }));
  assert.equal(await (await get('/api/status', ALL)).text(), '{"news":"working","gold":"XAUS answered 429","economy":"FRED answered 400","funds":"Finnhub answered 429","crypto":"working","companies":"Company numbers are unavailable right now"}');
});
test('assets: each group, leaving out what fails', async () => {
  mock.method(globalThis, 'fetch', sources());
  const list = async g => (await (await get('/api/assets?group=' + g, ALL)).json()).items;
  const rates = await list('rates');
  assert.equal(rates.length, 12); assert.deepEqual([rates[0].id, rates[0].value, rates[0].was], ['DGS3MO', 5.2, 5.1]);
  assert.deepEqual((await list('crypto')).map(x => x.id), ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE']);
  assert.equal((await list('bonds')).length, 8);
  assert.deepEqual((await list('commodities')).map(x => x.id), ['gold', 'silver', 'oil', 'brent', 'gas', 'CPER', 'CORN', 'WEAT', 'SOYB']);
  assert.equal((await list('privates')).length, 6);
  assert.equal((await get('/api/assets?group=constructor', ALL)).status, 400);
});
test('assets: without keys, the groups that need none still work', async () => {
  mock.method(globalThis, 'fetch', sources());
  assert.deepEqual((await (await get('/api/assets?group=bonds', {})).json()).items, []);
  assert.deepEqual((await (await get('/api/assets?group=commodities', {})).json()).items.map(x => x.id), ['gold', 'silver']);
});
test('revisions: every published version in order, without repeats', () => {
  const row = (date, value, from, to = '9999-12-31') => ({ date, value, from, to });
  assert.deepEqual(steps([row('2026-07-01', 3.8, '2026-10-29', '2026-11-24'), row('2026-07-01', 3.8, '2026-11-25', '2026-12-22'), row('2026-07-01', 4.3, '2026-12-23'), row('2026-04-01', 9, '2026-10-01')], '2026-07-01', false, 1),
    [{ date: '2026-07-01', steps: [['2026-10-29', 3.8], ['2026-12-23', 4.3]] }]);
  // a yearly change moves when the year-ago level is revised, even if this year's is not
  assert.deepEqual(steps([row('2025-11-01', 100, '2026-01-01', '2026-12-30'), row('2025-11-01', 101, '2026-12-31'), row('2026-11-01', 104, '2026-12-23')], '2026-06-01', true, 1),
    [{ date: '2026-11-01', steps: [['2026-12-23', 4], ['2026-12-31', 3]] }]);
});
test('history: points and revisions, and calm refusals', async () => {
  const f = mock.method(globalThis, 'fetch', sources());
  const v = await (await get('/api/history?id=ust', ALL)).json();
  assert.equal(v.points.length, 2); assert.deepEqual(v.revisions, []);
  assert.equal((await (await get('/api/history?id=gold', {})).json()).points.length, 3);
  assert.equal((await get('/api/history?id=gdp', {})).status, 503);
  assert.equal((await get('/api/history?id=nope', ALL)).status, 400);
  assert.ok(f.mock.callCount() > 0);
});
