// movers.js: how every company in the S&P 500 has done, for the top and bottom ten of each sector.
//
// Finnhub answers for one company at a time and allows 60 questions a minute, so the numbers can't be asked for when a
// visitor arrives. Instead one Durable Object (a small program with a memory, run by Cloudflare) goes around the
// companies in the background, some each minute, and keeps what it learns. Visitors read that.
//   price and last close   every 15 to 25 minutes while the market is open, and once after it closes
//   week, 3 months, year   once a day, early in the morning, from Finnhub's own figures
//   who is in the index    once a week, from a public list
//
// GET /api/movers?sector=XLK returns { date, have, of, items: [{ s, n, c, d, w, q, y, m }] }: ticker, name, sector fund,
// then the change in percent over the day, week, 3 months and year, and market value in millions. A number that isn't
// known or is out of date is null.
import { parseCSV } from './csv.js';
import { MEMBERS } from './members.js';

const LIST = 'https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv';
const FUND = { 'Information Technology': 'XLK', Financials: 'XLF', Energy: 'XLE', 'Health Care': 'XLV', 'Consumer Discretionary': 'XLY', 'Consumer Staples': 'XLP', Industrials: 'XLI', Utilities: 'XLU', Materials: 'XLB', 'Real Estate': 'XLRE', 'Communication Services': 'XLC' };
export const SECTORS = [...Object.values(FUND), 'SPY'];
const MINUTE = 6e4, DAY = 864e5, TICKER = /^[A-Z]{1,5}(\.[A-Z])?$/;
const FAST = 38, SLOW = 24;                         // questions a minute while filling up, and after that. Cloudflare's free plan allows 50 a run.

// One line for each company. Where a company has two kinds of share, only the first is kept.
export function readMembers(rows) {
  const seen = new Set(), out = [];
  for (const [s, name, c] of rows) {
    const full = String(name || '').replace(/\s*\((The|Class [A-Z]|Series [A-Z])\)\s*/gi, ' ').trim().replace(/^Lilly \(Eli\)$/, 'Eli Lilly');
    const n = / & Co(mpany|\.)?$/.test(full) ? full.replace(/ & Co(mpany|\.)?$/, ' & Co.') : full.replace(/,? (Inc|Incorporated|Corporation|Corp|Company|Co|plc|Ltd|N\.V)\.?$/i, '').trim();
    if (!TICKER.test(s) || !n || !SECTORS.includes(c) || c === 'SPY' || seen.has(n)) continue;
    seen.add(n); out.push({ s, n: n.slice(0, 40), c });
  }
  return out;
}
const BUILT_IN = readMembers(MEMBERS.split('\n').map(l => l.split('|')));

// New York's clock: the day of the week, and the minute of the day.
const clock = t => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(t).map(x => [x.type, x.value])); return { weekend: /^S/.test(p.weekday), at: +p.hour * 60 + +p.minute }; };
const isOpen = t => { const { weekend, at } = clock(t); return !weekend && at >= 570 && at < 965; };
// The last time the day's closing prices were settled, 16:10 in New York on a weekday.
export function lastClose(now) {
  for (let t = now, k = 0; k < 8; k++, t -= DAY) {
    const { weekend, at } = clock(t), end = t - (at - 970) * MINUTE;
    if (!weekend && end <= now) return end;
  }
  return now - 4 * DAY;
}
const priceDue = (r, now) => !r.pAt || (isOpen(now) ? now - r.pAt > 15 * MINUTE : r.pAt < lastClose(now));
// Finnhub works its longer figures out overnight, so they are read at about 5 in the morning in New York.
const pastDue = (r, now) => { const ready = lastClose(now - 13 * 60 * MINUTE) + 13 * 60 * MINUTE; return !r.mAt || r.mAt < ready; };

// A share split can look like a crash, because the last close is still in old shares. Real moves rarely land on these ratios.
const looksSplit = x => [2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 50].some(k => Math.abs(x * k - 1) < 0.03 || Math.abs(x / k - 1) < 0.03);
const move = (x, least = -99.9, most = 5000) => Number.isFinite(x) && x >= least && x <= most ? +x.toFixed(2) : null;
export function readQuote(q) {
  if (!(q?.c > 0) || !(q.pc > 0) || !(q.t > 0)) return null;
  const k = q.c / q.pc;
  return { d: looksSplit(k) ? null : move((k - 1) * 100), on: new Date(q.t * 1000).toISOString().slice(0, 10) };
}
export function readPast(v) {
  const m = v?.metric;
  if (!m || typeof m !== 'object') return null;
  return { w: move(m['5DayPriceReturnDaily']), q: move(m['13WeekPriceReturnDaily']), y: move(m['52WeekPriceReturnDaily']), m: m.marketCapitalization > 0 ? Math.round(m.marketCapitalization) : null };
}

// What visitors get. A price change counts only if it belongs to the latest trading day seen in the index, and the
// longer ones only if they were read in the past four days, so that a list never mixes dates.
export function summary(rows, sector, now) {
  const days = {};
  for (const r of rows) if (r.on) days[r.on] = (days[r.on] || 0) + 1;
  // the newest day that at least a tenth of the index has reached, so one early trade doesn't empty the lists
  const date = Object.keys(days).sort().reverse().find(d => days[d] >= rows.length / 10) || null;
  const items = rows.filter(r => sector === 'SPY' || r.c === sector).map(r => {
    const late = !(now - r.mAt < 4 * DAY);
    return { s: r.s, n: r.n, c: r.c, d: date && r.on === date ? r.d : null, w: late ? null : r.w ?? null, q: late ? null : r.q ?? null, y: late ? null : r.y ?? null, m: r.m ?? null };
  });
  return { date, have: items.filter(x => x.d != null).length, known: items.filter(x => x.y != null).length, of: items.length, items };
}

export class Movers {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; this.board = null; }
  async load() {
    if (!this.board) this.board = await this.ctx.storage.get('board') || { rows: BUILT_IN.map(x => ({ ...x })), listAt: 0 };
    return this.board;
  }
  // A visitor's question. It also makes sure the rounds are running.
  async fetch(request) {
    const { rows } = await this.load();
    if (await this.ctx.storage.getAlarm() == null) await this.ctx.storage.setAlarm(Date.now() + 500);
    return Response.json(summary(rows, new URL(request.url).searchParams.get('sector'), Date.now()));
  }
  async ask(path) {
    const reply = await fetch('https://finnhub.io/api/v1/' + path, { headers: { 'X-Finnhub-Token': this.env.FINNHUB_KEY.trim() }, signal: AbortSignal.timeout(12000) });
    if (reply.status === 429) throw new Error('slow down');
    return reply.ok ? reply.json() : null;
  }
  // One round: the companies whose numbers are missing or oldest, prices first.
  async alarm() {
    const board = await this.load(), now = Date.now();
    let busy = false;
    try {
      if (now - board.listAt > 7 * DAY) await this.renew(board, now);
      if (!this.env.FINNHUB_KEY) return;
      const first = (key, due) => board.rows.filter(r => due(r, now)).sort((a, b) => (a[key] || 0) - (b[key] || 0)).map(r => [key, r]);
      const jobs = [...first('pAt', priceDue), ...first('mAt', pastDue)], filling = board.rows.some(r => !r.pAt || !r.mAt), most = filling ? FAST : SLOW;
      // while the market is open prices never stop falling due, so the daily figures get a third of each round
      const past = jobs.filter(j => j[0] === 'mAt').slice(0, Math.ceil(most / 3)), turn = [...jobs.filter(j => j[0] === 'pAt').slice(0, most - past.length), ...past];
      const more = jobs.filter(j => !turn.includes(j)).slice(0, most - turn.length), todo = [...turn, ...more];
      busy = jobs.length > 0;
      for (let i = 0; i < todo.length; i += 6) {
        const replies = await Promise.allSettled(todo.slice(i, i + 6).map(async ([key, r]) => {
          const got = key === 'pAt' ? readQuote(await this.ask('quote?symbol=' + r.s)) : readPast(await this.ask(`stock/metric?symbol=${r.s}&metric=all`));
          r[key] = now;                             // asked, even if the answer was empty, so that one bad ticker can't block the line
          if (got) Object.assign(r, got);
        }));
        if (replies.some(x => x.status === 'rejected' && x.reason?.message === 'slow down')) break;
      }
      await this.ctx.storage.put('board', board);
    } catch (e) { console.error('Movers:', e.message); }
    finally { await this.ctx.storage.setAlarm(Date.now() + (busy ? MINUTE : 5 * MINUTE)); }
  }
  // Read who is in the index now. Numbers already known are carried over. A list that looks wrong is ignored.
  async renew(board, now) {
    board.listAt = now - 6 * DAY;                   // if this fails, try again tomorrow
    try {
      const reply = await fetch(LIST, { signal: AbortSignal.timeout(12000) });
      if (!reply.ok) throw new Error('the list answered ' + reply.status);
      const rows = parseCSV(await reply.text()), list = readMembers(rows.slice(1).map(r => [r[0], r[1], FUND[r[2]]]));
      if (rows[0]?.[2] !== 'GICS Sector' || list.length < 470 || list.length > 510) throw new Error('the list looks wrong');
      const old = Object.fromEntries(board.rows.map(r => [r.s, r]));
      board.rows = list.map(x => ({ ...old[x.s], ...x }));
      board.listAt = now;
    } catch (e) { console.error('Movers:', e.message); }
  }
}
