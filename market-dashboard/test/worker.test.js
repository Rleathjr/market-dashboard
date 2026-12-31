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
test('status says what is wrong without giving the key away', async () => {
  let code = 401;
  mock.method(globalThis, 'fetch', async () => code === 200 ? reply([one('Nvidia story', 1)]) : new Response('', { status: code }));
  assert.equal((await (await get('/api/status', {})).json()).news, 'FINNHUB_KEY is missing');
  assert.equal(await (await get('/api/status', KEY)).text(), '{"news":"Finnhub answered 401"}');
  code = 200;
  assert.deepEqual(await (await get('/api/status', KEY)).json(), { news: 'working', stories: 1 });
});
