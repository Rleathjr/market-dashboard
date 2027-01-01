// The server. Cloudflare serves everything in public/ by itself; this code runs only for /api/ addresses.
//   /api/prices   the price sheet
//   /api/news     recent headlines for one topic, such as /api/news?topic=XLK
//   /api/economy  gold, oil and the main US economic readings
//   /api/assets   prices for one group of assets, such as /api/assets?group=crypto
//   /api/history  the past of one economic reading and how it was revised, such as /api/history?id=gdp
//   /api/movers   how each company of a sector has done, such as /api/movers?sector=XLK (see movers.js)
//   /api/status   whether each outside source is working, and why not
//
// GET /api/prices returns { values, readAt }: the cells of the price sheet, as rows of text. The page checks
// the numbers (public/prices.js). To read another sheet, share it as "Anyone with the link, Viewer" and change SHEET,
// or set SHEET_CSV_URL in Cloudflare, which takes its place.

import { parseCSV } from './csv.js';
import { Movers, SECTORS } from './movers.js';
export { parseCSV, Movers };

const SHEET = 'https://docs.google.com/spreadsheets/d/1-DCGjnuvYW_hLx-v3RyyuyH2lUL0u6-Z47Er0iUc6fw/export?format=csv&gid=0';

const FRESH_FOR = 60;                               // seconds a copy of the sheet is reused before it is read again
let last = null;                                    // the last good reading, used if the sheet can't be reached

const json = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' } });

async function readSheet(address) {
  const reply = await fetch(address, { cf: { cacheTtl: FRESH_FOR, cacheEverything: true }, signal: AbortSignal.timeout(15000) });
  if (!reply.ok) throw new Error(`The sheet answered ${reply.status}`);
  const rows = parseCSV(await reply.text()), top = rows.findIndex(r => /^key$/i.test(r[0]));
  if (top < 0) throw new Error('The sheet has no row starting with "Key"');   // a sign-in page, or the wrong tab
  return rows.slice(top);
}

async function prices(env) {
  if (last && Date.now() - last.readAt < FRESH_FOR * 1000) return json(last, 200, `public, max-age=${FRESH_FOR}`);
  let address;
  try { address = new URL(env.SHEET_CSV_URL || SHEET); } catch { /* reported below */ }
  if (address?.protocol !== 'https:' || address.hostname !== 'docs.google.com') return json({ error: 'The price sheet’s address is not a Google Sheet' }, 503);
  try {
    last = { values: await readSheet(address), readAt: Date.now() };
    return json(last, 200, `public, max-age=${FRESH_FOR}`);
  } catch (e) {
    console.error('Price sheet:', e.message);
    return last ? json(last) : json({ error: 'Prices are unavailable right now' }, 502);
  }
}

// ---------- headlines ----------
// GET /api/news?topic=XLK returns { items: [{ title, text, source, url, at }] }, up to five stories from the past week.
// They come from Finnhub, whose key is the secret FINNHUB_KEY. A sector's news is that of its largest companies.
const COMPANIES = {
  SPY: ['SPY'], XLK: ['NVDA', 'MSFT', 'AAPL'], XLF: ['JPM', 'BAC', 'GS'], XLE: ['XOM', 'CVX', 'COP'], XLV: ['LLY', 'JNJ', 'UNH'],
  XLY: ['AMZN', 'TSLA', 'HD'], XLP: ['WMT', 'COST', 'PG'], XLI: ['GE', 'CAT', 'BA'], XLU: ['NEE', 'SO', 'DUK'], XLB: ['LIN', 'FCX', 'NEM'],
  XLRE: ['PLD', 'AMT', 'SPG'], XLC: ['META', 'GOOGL', 'NFLX'], WORLD: []
};
// Words that show a story is about the company and not a list that happens to mention it.
const NAMES = {
  SPY: /S&P|stock|market|Wall Street|Dow|Nasdaq|Fed\b/i, NVDA: /Nvidia/i, MSFT: /Microsoft/i, AAPL: /Apple/i, JPM: /JP ?Morgan/i, BAC: /Bank of America|BofA/i, GS: /Goldman/i,
  XOM: /Exxon/i, CVX: /Chevron/i, COP: /ConocoPhillips/i, LLY: /Lilly/i, JNJ: /Johnson & Johnson|J&J/i, UNH: /UnitedHealth/i, AMZN: /Amazon/i, TSLA: /Tesla/i, HD: /Home Depot/i,
  WMT: /Walmart/i, COST: /Costco/i, PG: /Procter|P&G/i, GE: /\bGE\b/, CAT: /Caterpillar/i, BA: /Boeing/i, NEE: /NextEra/i, SO: /Southern Co/i, DUK: /Duke Energy/i, LIN: /Linde/i, FCX: /Freeport/i, NEM: /Newmont/i,
  PLD: /Prologis/i, AMT: /American Tower/i, SPG: /Simon Property/i, META: /\bMeta\b/, GOOGL: /Google|Alphabet/i, NFLX: /Netflix/i
};
const WORLD = /\b(global|world|Europe|European|ECB|euro|Bank of England|UK|Britain|China|Chinese|Japan|Bank of Japan|yen|India|Asia|emerging|OPEC|tariffs?|trade|central banks?|Germany|France|Korea|Mexico|Brazil)\b/i;
const WEEK = 7 * 864e5, NEWS_FOR = 1800;            // stories older than a week are dropped; answers are reused for half an hour
const headlines = {};                               // by topic: { items, readAt }

const plain = (x, most) => { const t = String(x ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > most ? t.slice(0, most).replace(/\s+\S*$/, '') + '…' : t; };
function story(n) {
  const title = plain(n?.headline, 160), at = Number(n?.datetime) * 1000;
  if (!title || !/^https:\/\//.test(n.url || '') || !(at > Date.now() - WEEK) || at > Date.now() + 36e5) return null;
  const text = plain(n.summary, 220);
  return { title, text: text === title ? '' : text, source: plain(n.source, 40) || 'Source', url: n.url, at };
}
async function finnhub(path, key) {
  const reply = await fetch('https://finnhub.io/api/v1/' + path, { headers: { 'X-Finnhub-Token': key }, cf: { cacheTtl: NEWS_FOR, cacheEverything: true }, signal: AbortSignal.timeout(12000) });
  if (!reply.ok) throw new Error(`Finnhub answered ${reply.status}`);
  const list = await reply.json();
  return Array.isArray(list) ? list : [];
}
// The newest story of each company in turn, so that one busy company doesn't fill the panel.
export function pick(lists, most = 5) {
  const seen = new Set(), out = [], queues = lists.map(l => [...l].sort((a, b) => b.at - a.at));
  while (out.length < most && queues.some(q => q.length)) {
    for (const q of queues) {
      let s;
      while ((s = q.shift()) && seen.has(s.title.toLowerCase()));
      if (s && out.length < most) { seen.add(s.title.toLowerCase()); out.push(s); }
    }
  }
  return out;
}
async function gather(topic, key) {
  if (topic === 'WORLD') {
    const all = await finnhub('news?category=general', key);
    return pick([all.filter(n => WORLD.test(n?.headline)).map(story).filter(Boolean)]);
  }
  const date = t => new Date(t).toISOString().slice(0, 10), span = `&from=${date(Date.now() - WEEK)}&to=${date(Date.now())}`;
  const answers = await Promise.allSettled(COMPANIES[topic].map(async c => (await finnhub(`company-news?symbol=${c}${span}`, key)).filter(n => NAMES[c].test(n?.headline)).map(story).filter(Boolean)));
  if (answers.every(a => a.status === 'rejected')) throw answers[0].reason;
  return pick(answers.filter(a => a.status === 'fulfilled').map(a => a.value));
}
async function news(topic, env) {
  if (!Object.hasOwn(COMPANIES, topic)) return json({ error: 'Unknown topic' }, 400);
  if (!env.FINNHUB_KEY) return json({ error: 'News is not set up' }, 503);
  const held = headlines[topic];
  if (held && Date.now() - held.readAt < NEWS_FOR * 1000) return json(held, 200, 'public, max-age=300');
  try {
    const items = await gather(topic, env.FINNHUB_KEY.trim());
    if (items.length || !held) headlines[topic] = { items, readAt: Date.now() };
    return json(headlines[topic], 200, 'public, max-age=300');
  } catch (e) {
    console.error('News:', topic, e.message);
    return held ? json(held) : json({ error: 'News is unavailable right now' }, 502);
  }
}

// ---------- gold, oil and the economy ----------
// GET /api/economy returns { gold, oil, pce, gdp, ffr, jobs }, each { value, was, date } or missing if it can't be had.
// `was` is the reading before it. Gold comes from XAUS, which needs no key. The rest come from FRED, the St. Louis
// Fed's public data service, whose key is the secret FRED_KEY.
const SERIES = {                                    // FRED's name for it, how to ask, and the age in days at which it is too old to show
  oil: ['DCOILWTICO', '', 21], pce: ['PCEPILFE', '&units=pc1', 130], gdp: ['A191RL1Q225SBEA', '', 230],
  brent: ['DCOILBRENTEU', '', 21], gas: ['DHHNGSP', '', 21], DPRIME: ['DPRIME', '', 45], jobs: ['ICSA', '', 28], ffrHigh: ['DFEDTARU', '', 14], ffrLow: ['DFEDTARL', '', 14]
};
const held = {};                                    // by reading: { value, at, tried }
// The reading if it was taken under `seconds` ago, else a new one. If that fails, the old one, for up to a week, and
// another try after half as long.
async function keep(name, seconds, take) {
  const h = held[name] = held[name] || { value: null, at: 0, tried: 0 };
  if (Date.now() - Math.max(h.at, h.tried - seconds * 500) < seconds * 1000) return h.value;
  try { h.value = await take(); h.at = Date.now(); }
  catch (e) { console.error('Economy:', name, e.message); if (Date.now() - h.at > WEEK) h.value = null; h.tried = Date.now(); }
  return h.value;
}
async function getJSON(who, address, seconds, headers = {}) {
  const reply = await fetch(address, { headers: { 'User-Agent': 'market-dashboard', ...headers }, cf: { cacheTtl: seconds, cacheEverything: true }, signal: AbortSignal.timeout(12000) });
  if (!reply.ok) throw new Error(`${who} answered ${reply.status}`);
  return reply.json();
}
async function gold() {
  const [now, past] = await Promise.all([getJSON('XAUS', 'https://xaus.com/api/v1/spot', 60), getJSON('XAUS', 'https://xaus.com/api/v1/history?days=30&compact=1', 3600).catch(() => null)]);
  const value = Number(now?.spot_usd_oz), at = Date.parse(now?.price_as_of || now?.updated_at);
  if (!(value > 0) || !(Date.now() - at < 5 * 864e5)) throw new Error('XAUS gave no recent price');
  const date = new Date(at).toISOString().slice(0, 10), today = past?.trading_day || date;
  const before = (Array.isArray(past?.points) ? past.points : []).filter(p => p?.d < today && Number(p.c) > 0).sort((a, b) => a.d < b.d ? 1 : -1)[0];
  return { value, was: before ? Number(before.c) : null, date };
}
// Observations of a FRED series, leaving out days without a value.
async function observations(id, more, key) {
  const v = await getJSON('FRED', `https://api.stlouisfed.org/fred/series/observations?series_id=${id}${more}&file_type=json&api_key=${key}`, 3600);
  return (v?.observations || []).map(o => ({ value: parseFloat(o.value), date: o.date, from: o.realtime_start, to: o.realtime_end })).filter(o => Number.isFinite(o.value) && Number.isFinite(Date.parse(o.date)));
}
async function fred(name, key) {
  const [id, more, days] = SERIES[name] || [name, '', 14];
  const seen = await observations(id, `${more}&sort_order=desc&limit=30`, key);
  if (!seen.length || Date.now() - Date.parse(seen[0].date) > days * 864e5) throw new Error('FRED gave no recent reading');
  return { value: seen[0].value, was: seen[1]?.value ?? null, month: seen[21]?.value ?? null, date: seen[0].date };
}
async function economy(env) {
  const key = env.FRED_KEY?.trim(), names = key ? ['oil', 'pce', 'gdp', 'jobs', 'ffrHigh', 'ffrLow'] : [];
  const [g, ...rest] = await Promise.all([keep('gold', 300, gold), ...names.map(n => keep(n, 3600, () => fred(n, key)))]);
  const got = Object.fromEntries(names.map((n, k) => [n, rest[k]])), out = { gold: g, oil: got.oil, pce: got.pce, gdp: got.gdp, jobs: got.jobs };
  if (got.ffrHigh && got.ffrLow) out.ffr = { low: got.ffrLow.value, high: got.ffrHigh.value, date: got.ffrHigh.date };
  for (const k in out) { if (!out[k]) delete out[k]; else { const { month, ...rest } = out[k]; out[k] = rest; } }
  return json(out, 200, 'public, max-age=120');
}

// ---------- assets ----------
// GET /api/assets?group=rates returns { items: [{ id, value, was, month, date }] }. For rates `was` and `month` are the
// readings a day and a month earlier. For prices `was` is the last close, or the price a day ago for crypto, which
// never closes. An item whose source fails is left out.
const RATES = ['DGS3MO', 'DGS1', 'DGS2', 'DGS5', 'DGS10', 'DGS30', 'DFF', 'SOFR', 'DPRIME', 'T10Y2Y', 'DFII10', 'T10YIE'];
const FUNDS = { bonds: ['SHY', 'IEF', 'TLT', 'TIP', 'LQD', 'HYG', 'MUB', 'EMB'], commodities: ['CPER', 'CORN', 'WEAT', 'SOYB'], privates: ['PSP', 'GPZ', 'BIZD', 'BX', 'KKR', 'APO'] };
const COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE'];
const isoDay = t => new Date(t).toISOString().slice(0, 10);

async function quote(symbol, key) {
  const q = await getJSON('Finnhub', 'https://finnhub.io/api/v1/quote?symbol=' + symbol, 300, { 'X-Finnhub-Token': key });
  if (!(q?.c > 0) || !(Date.now() - q.t * 1000 < WEEK)) throw new Error('Finnhub gave no recent price for ' + symbol);
  return { value: q.c, was: q.pc > 0 ? q.pc : null, date: isoDay(q.t * 1000) };
}
async function coin(symbol) {
  const s = await getJSON('Coinbase', `https://api.exchange.coinbase.com/products/${symbol}-USD/stats`, 60), value = Number(s?.last), was = Number(s?.open);
  if (!(value > 0)) throw new Error('Coinbase gave no price for ' + symbol);
  return { value, was: was > 0 ? was : null, date: isoDay(Date.now()) };
}
async function silver() {
  const s = await getJSON('XAUS', 'https://xaus.com/api/v1/spot', 60), value = Number(s?.silver_usd_oz), at = Date.parse(s?.price_as_of || s?.updated_at);
  if (!(value > 0) || !(Date.now() - at < 5 * 864e5)) throw new Error('XAUS gave no recent silver price');
  return { value, was: null, date: isoDay(at) };
}
async function assets(group, env) {
  const fredKey = env.FRED_KEY?.trim(), finnhubKey = env.FINNHUB_KEY?.trim();
  const series = (name, id = name) => fredKey ? [[name, () => keep(id, 3600, () => fred(id, fredKey))]] : [];
  const funds = list => finnhubKey ? list.map(s => [s, () => keep(s, 300, () => quote(s, finnhubKey))]) : [];
  const asks = {
    rates: () => RATES.flatMap(id => series(id)),
    bonds: () => funds(FUNDS.bonds),
    commodities: () => [['gold', () => keep('gold', 300, gold)], ['silver', () => keep('silver', 300, silver)], ...series('oil'), ...series('brent'), ...series('gas'), ...funds(FUNDS.commodities)],
    crypto: () => COINS.map(c => [c, () => keep(c, 60, () => coin(c))]),
    privates: () => funds(FUNDS.privates)
  };
  if (!Object.hasOwn(asks, group)) return json({ error: 'Unknown group' }, 400);
  const items = (await Promise.all(asks[group]().map(async ([id, ask]) => ({ id, ...(await ask()) })))).filter(x => x.value != null);
  return json({ items }, 200, 'public, max-age=60');
}

// ---------- history and revisions ----------
// GET /api/history?id=gdp returns { points: [[date, value], …], revisions: [{ date, steps: [[reported on, value], …] }] }.
// The first step is the number as first published and the last is how it stands now. Only readings that are
// revised have revisions. FRED keeps every past version of a series, each with the dates between which it held.
const PAST = {                                      // FRED's name, how to ask for it, and the days of history
  gdp: ['A191RL1Q225SBEA', '', 1900], pce: ['PCEPILFE', '&units=pc1', 1130], jobs: ['ICSA', '', 370],
  ffr: ['DFEDTARU', '&frequency=m&aggregation_method=eop', 1900], ust: ['DGS10', '&frequency=m', 1900], oil: ['DCOILWTICO', '&frequency=m', 1900], gold: null
};
const REVISED = { gdp: 800, pce: 330, jobs: 75 };   // days of readings whose revisions are shown
const yearBefore = date => (+date.slice(0, 4) - 1) + date.slice(4);
export function steps(rows, since, yearly, digits) {
  const byDate = {};
  for (const r of rows) (byDate[r.date] = byDate[r.date] || []).push(r);
  const asOf = (date, on) => byDate[date]?.find(r => r.from <= on && on <= r.to)?.value;
  return Object.keys(byDate).filter(d => d >= since).sort().map(date => {
    const first = byDate[date].reduce((a, r) => r.from < a ? r.from : a, '9999'), before = yearly ? byDate[yearBefore(date)] || [] : [];
    const dates = [...new Set([...byDate[date], ...before].map(r => r.from))].filter(d => d >= first).sort(), out = [];
    for (const on of dates) {
      const now = asOf(date, on), then = yearly ? asOf(yearBefore(date), on) : 1;
      if (now == null || then == null) continue;
      const value = +(yearly ? (now / then - 1) * 100 : now).toFixed(digits);
      if (!out.length || out.at(-1)[1] !== value) out.push([on, value]);
    }
    return { date, steps: out };
  }).filter(r => r.steps.length);
}
async function past(id, env) {
  if (!Object.hasOwn(PAST, id)) return json({ error: 'Unknown reading' }, 400);
  if (id === 'gold') {
    const points = await keep('past:gold', 3600, async () => {
      const v = await getJSON('XAUS', 'https://xaus.com/api/v1/history?days=370&compact=1', 3600), list = (v?.points || []).filter(p => p?.d >= isoDay(Date.now() - 366 * 864e5) && Number(p.c) > 0).map(p => [p.d, Number(p.c)]);
      if (list.length < 2) throw new Error('XAUS gave no history');
      return list;
    });
    return points ? json({ points, revisions: [] }, 200, 'public, max-age=600') : json({ error: 'History is unavailable right now' }, 502);
  }
  const key = env.FRED_KEY?.trim();
  if (!key) return json({ error: 'FRED_KEY is missing' }, 503);
  const [series, more, days] = PAST[id];
  const points = await keep('past:' + id, 3600, async () => {
    const list = await observations(series, `${more}&observation_start=${isoDay(Date.now() - days * 864e5)}`, key);
    if (list.length < 2) throw new Error('FRED gave no history');
    return list.map(o => [o.date, o.value]);
  });
  const revisions = !REVISED[id] ? [] : await keep('revisions:' + id, 6 * 3600, async () => {
    // Versions are asked for from the start of the window on, so the first version seen of each reading in it is the first published.
    const since = isoDay(Date.now() - REVISED[id] * 864e5), yearly = id === 'pce';
    return steps(await observations(series, `&realtime_start=${since}&realtime_end=9999-12-31&observation_start=${yearly ? isoDay(Date.parse(since) - 400 * 864e5) : since}`, key), since, yearly, id === 'jobs' ? 0 : 1);
  });
  return points ? json({ points, revisions: revisions || [] }, 200, 'public, max-age=600') : json({ error: 'History is unavailable right now' }, 502);
}

// ---------- companies ----------
const boards = {};                                  // by sector: { body, at }
async function movers(sector, env) {
  if (!SECTORS.includes(sector)) return json({ error: 'Unknown sector' }, 400);
  const b = boards[sector];
  if (b && Date.now() - b.at < 6e4) return json(b.body, 200, 'public, max-age=60');
  try {
    const reply = await env.MOVERS.get(env.MOVERS.idFromName('board')).fetch('https://movers/?sector=' + sector);
    if (!reply.ok) throw new Error('answered ' + reply.status);
    boards[sector] = { body: await reply.json(), at: Date.now() };
    return json(boards[sector].body, 200, 'public, max-age=60');
  } catch (e) { console.error('Movers:', e.message); return json({ error: 'Company numbers are unavailable right now' }, 502); }
}

// ---------- status ----------
// In words, for whoever looks after the site. It never includes a key.
async function status(env) {
  const say = async (key, name, run) => {
    if (name && !key) return name + ' is missing';
    try { await run(key); return 'working'; }
    catch (e) { return e.name === 'TimeoutError' ? 'took too long to answer' : /^(Finnhub|XAUS|FRED|Coinbase) (answered|gave)/.test(e.message) ? e.message : 'could not be reached'; }
  };
  const [news, goldPrice, fredData, funds, crypto] = await Promise.all([say(env.FINNHUB_KEY?.trim(), 'FINNHUB_KEY', k => gather('XLK', k)), say('', '', gold), say(env.FRED_KEY?.trim(), 'FRED_KEY', k => fred('jobs', k)), say(env.FINNHUB_KEY?.trim(), 'FINNHUB_KEY', k => quote('TLT', k)), say('', '', () => coin('BTC'))]);
  const names = await movers('SPY', env).then(r => r.json()).then(b => b.error ? b.error : `${b.have} of ${b.of} companies have a price for ${b.date}, and ${b.known} have longer figures`);
  return json({ news, gold: goldPrice, economy: fredData, funds, crypto, companies: names });
}

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    if (!['/api/prices', '/api/news', '/api/economy', '/api/assets', '/api/history', '/api/movers', '/api/status'].includes(pathname)) return json({ error: 'Not found' }, 404);
    if (request.method !== 'GET') return json({ error: 'Use GET' }, 405);
    if (pathname === '/api/status') return status(env);
    if (pathname === '/api/movers') return movers(searchParams.get('sector') || '', env);
    if (pathname === '/api/economy') return economy(env);
    if (pathname === '/api/assets') return assets(searchParams.get('group') || '', env);
    if (pathname === '/api/history') return past(searchParams.get('id') || '', env);
    return pathname === '/api/news' ? news(searchParams.get('topic') || '', env) : prices(env);
  }
};
