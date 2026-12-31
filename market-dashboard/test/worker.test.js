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
  if (url.includes('/v1/spot')) return broken.gold ? new Response('', { status: 429 }) : reply({ spot_usd_oz: 3580.7, price_as_of: new Date(NOW).toISOString() });
  if (url.includes('/v1/history')) return broken.history ? new Response('', { status: 500 }) : reply({ trading_day: ago(0), points: [{ d: ago(1), c: 3600 }, { d: ago(0), c: 3580 }, { d: ago(2), c: 3500 }] });
  if (url.includes('stlouisfed')) return broken.fred ? new Response('', { status: 400 }) : reply({ observations: FRED[new URL(url).searchParams.get('series_id')].map(([value, d]) => ({ value, date: ago(d) })) });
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
  assert.deepEqual(await (await get('/api/status', ALL)).json(), { news: 'working', gold: 'working', economy: 'working' });
  assert.deepEqual(await (await get('/api/status', {})).json(), { news: 'FINNHUB_KEY is missing', gold: 'working', economy: 'FRED_KEY is missing' });
  mock.restoreAll(); mock.method(console, 'error', () => {});
  mock.method(globalThis, 'fetch', sources({ fred: true, gold: true }));
  assert.equal(await (await get('/api/status', ALL)).text(), '{"news":"working","gold":"XAUS answered 429","economy":"FRED answered 400"}');
});
