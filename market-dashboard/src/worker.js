// The server. Cloudflare serves everything in public/ by itself; this code runs only for /api/ addresses.
//
// GET /api/prices returns { values, readAt }: the cells of the price sheet, as rows of text. The sheet's address is
// kept in the secret SHEET_CSV_URL, so it never reaches the browser. The page checks the numbers (public/prices.js).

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
  try { address = new URL(env.SHEET_CSV_URL); } catch { /* reported below */ }
  if (address?.protocol !== 'https:' || address.hostname !== 'docs.google.com') return json({ error: 'SHEET_CSV_URL is not set to a published Google Sheet' }, 503);
  try {
    last = { values: await readSheet(address), readAt: Date.now() };
    return json(last, 200, `public, max-age=${FRESH_FOR}`);
  } catch (e) {
    console.error('Price sheet:', e.message);
    return last ? json(last) : json({ error: 'Prices are unavailable right now' }, 502);
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/api/prices') return json({ error: 'Not found' }, 404);
    if (request.method !== 'GET') return json({ error: 'Use GET' }, 405);
    return prices(env);
  }
};
