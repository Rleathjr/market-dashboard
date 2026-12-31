// The server. Cloudflare serves everything in public/ by itself; this code runs only for /api/ addresses.
//   /api/prices   the price sheet
//   /api/news     recent headlines for one topic, such as /api/news?topic=XLK
//   /api/status   whether the headlines are working, and why not
//
// GET /api/prices returns { values, readAt }: the cells of the price sheet, as rows of text. The page checks
// the numbers (public/prices.js). To read another sheet, share it as "Anyone with the link, Viewer" and change SHEET,
// or set SHEET_CSV_URL in Cloudflare, which takes its place.

const SHEET = 'https://docs.google.com/spreadsheets/d/1-DCGjnuvYW_hLx-v3RyyuyH2lUL0u6-Z47Er0iUc6fw/export?format=csv&gid=0';

const FRESH_FOR = 60;                               // seconds a copy of the sheet is reused before it is read again
let last = null;                                    // the last good reading, used if the sheet can't be reached

// Comma-separated text to rows of cells. Quoted cells may hold commas, quotes ("") and line breaks.
export function parseCSV(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') { rows.at(-1).push(cell); cell = ''; if (c === '\n') rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter(r => r.some(Boolean));
}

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

// In words, for whoever looks after the site. It never includes the key.
async function status(env) {
  if (!env.FINNHUB_KEY?.trim()) return json({ news: 'FINNHUB_KEY is missing' });
  try { return json({ news: 'working', stories: (await gather('XLK', env.FINNHUB_KEY.trim())).length }); }
  catch (e) { return json({ news: e.name === 'TimeoutError' ? 'Finnhub took too long' : /^Finnhub answered/.test(e.message) ? e.message : 'Finnhub could not be reached' }); }
}

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    if (!['/api/prices', '/api/news', '/api/status'].includes(pathname)) return json({ error: 'Not found' }, 404);
    if (request.method !== 'GET') return json({ error: 'Use GET' }, 405);
    if (pathname === '/api/status') return status(env);
    return pathname === '/api/news' ? news(searchParams.get('topic') || '', env) : prices(env);
  }
};
