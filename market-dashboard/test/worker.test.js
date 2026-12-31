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
test('refuses a missing address or one that is not a Google Sheet', async () => {
  const f = mock.method(globalThis, 'fetch', async () => new Response(CSV));
  for (const url of [undefined, 'nonsense', 'https://example.com/x.csv', 'http://docs.google.com/x']) assert.equal((await get('/api/prices', { SHEET_CSV_URL: url })).status, 503);
  assert.equal(f.mock.callCount(), 0);
});
test('answers only GET /api/prices', async () => {
  assert.equal((await get('/api/other')).status, 404);
  assert.equal((await get('/api/prices', undefined, { method: 'POST' })).status, 405);
});
