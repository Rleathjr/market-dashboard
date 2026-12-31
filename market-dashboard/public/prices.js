// prices.js: reads the price feed and works it into the market data the screens draw.
//
// The feed is a table of Google Finance quotes kept in a Google Sheet. The server (src/worker.js) passes on its
// cells at /api/prices. Everything is checked here before it is shown:
//   - Each quote carries the time of its last trade, and that must be a recent weekday.
//   - A number that is missing or out of range keeps the older one, and the screen says which those are.
//   - A reading from the middle of a day never replaces that day's close.
// Gold, oil and the economic readings arrive separately, from /api/economy (fromEconomy, near the end).
// Nothing here touches the screen.
//
// The market data:
//   sectors  { XLK: [1 day, 1 week, 1 month, 1 year, 5 years], … }   percent changes in price, without dividends
//   dates    what each of those five columns is as of, in words; days: the same as "2026-12-31"
//   kept     { XLK0: 'older: December 24' }   a sector that kept an older number inside a newer column
//   world    [[key, name, level, percent change, "2026-12-31"], …]   worldAsOf: the US rows' date in words
//   macro    [[key, name, value, short note], …]
//   note     what the last update found, in words
const Prices = (() => {
  const SECTORS = IDS.filter(i => i !== 'SPY');
  const DAY = 864e5;

  // ---------- dates ----------
  const NEW_YORK = { timeZone: 'America/New_York' };
  // Today's date in New York, as noon UTC of that calendar day, so that days can be subtracted safely.
  function today() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { ...NEW_YORK, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()).map(x => [x.type, +x.value]));
    return new Date(Date.UTC(p.year, p.month - 1, p.day, 12));
  }
  // "2026-12-28" as a date, but only if it is a real weekday, at most `back` days old and at most `ahead` days
  // past today in New York (Asian markets close a calendar day ahead).
  function tradingDay(text, ahead = 0, back = 6) {
    const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(text ?? '').trim());
    if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)), age = Math.round((today() - d) / DAY), weekday = d.getUTCDay();
    return isNaN(d) || d.getUTCDate() !== +m[3] || weekday === 0 || weekday === 6 || age < -ahead || age > back ? null : d;
  }
  const iso = d => d.toISOString().slice(0, 10);
  const long = d => d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
  const short = d => d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  const closing = time => !time || /clos/i.test(time);
  // "December 28, 2026 close", or "December 29, 2026, 12:05 PM ET" for a reading taken while the market was open
  const stamp = (d, time) => long(d) + (closing(time) ? ' close' : ', ' + time);
  const shortStamp = (d, time) => short(d) + (closing(time) ? ' close' : ', ' + time);

  // ---------- checking what comes back ----------
  // A number, or a number written as text: "−0.16%", "7,418.97".
  const toNumber = x => typeof x === 'number' ? x : typeof x === 'string' && /\d/.test(x) ? parseFloat(x.replace(/[−–]/g, '-').replace(/[,%+$\s]/g, '')) : NaN;
  const LIMIT = [20, 40, 60, 300, 2000];             // the largest believable sector move over a day, a week, a month, a year, five years
  const SANE = { ust: [0.2, 15], ffr: [0, 15], vix: [5, 100], oil: [5, 300], gold: [500, 20000], dxy: [60, 160], pce: [-3, 20], gdp: [-40, 40], jobs: [50, 8000] };
  const plainName = name => String(name).replace(/ \(.*\)$/, '');

  // One index: its level and move are taken only if both are believable, the level is near the last one known,
  // and the day is not older than the one already held.
  function indexRow(old, x, day) {
    const level = toNumber(x?.[0]), move = toNumber(x?.[1]), was = numberIn(old[2]);
    if (!day || !(level > 0) || !num(move) || Math.abs(move) > 15 || (was > 0 && Math.abs(level / was - 1) > 0.25) || (old[4] && iso(day) < old[4])) return null;
    const text = typeof x[0] === 'string' ? x[0].trim().slice(0, 16) : level.toLocaleString('en-US', { maximumFractionDigits: 2 });
    return [old[0], plainName(old[1]), text, move, iso(day)];
  }
  // One economic reading: its value must hold a number inside a wide sensible range.
  function macroRow(old, x) {
    const text = typeof x?.[0] === 'number' ? String(x[0]) : typeof x?.[0] === 'string' ? x[0].trim().slice(0, 18) : '';
    let value = numberIn(text);
    if (old[0] === 'jobs' && value > 1000) value /= 1000;
    const range = SANE[old[0]];
    if (!text || !isFinite(value) || (range && (value < range[0] || value > range[1]))) return null;
    return [old[0], old[1], text, String(x[1] ?? '').slice(0, 60)];
  }
  // Apply the rows of an answer to n.world or n.macro. Returns how many were taken.
  function takeRows(list, answers, row) {
    let taken = 0;
    list.forEach((old, k) => { const next = answers?.[old[0]] ? row(old, answers[old[0]]) : null; if (next) { list[k] = next; taken++; } });
    return taken;
  }

  const have = col => SECTORS.filter(id => id in col).length;
  // Would this answer step backwards from what column p already shows? An older day does, and so does a reading
  // from the middle of a day whose close is already held.
  const stale = (n, p, s) => n.days[p] && (iso(s.day) < n.days[p] || (iso(s.day) === n.days[p] && /close$/.test(n.dates[p]) && !closing(s.time)));
  // Put the sector columns into n. A column is replaced when enough of it was found: 6 of the 11 sectors for the
  // day, 9 for the week and the month. Sectors still missing keep their older number and are marked.
  function takeSectors(n, s) {
    const columns = [];
    s.cols.forEach((col, p) => {
      if (have(col) < (p ? 9 : 6) || stale(n, p, s)) return;
      const was = String(n.dates[p] || n.asOf || 'earlier').replace(/,? \d{4}.*/, '');
      for (const id of IDS) {
        if (id in col) { n.sectors[id][p] = col[id]; delete n.kept[id + p]; }
        else n.kept[id + p] = n.kept[id + p] || 'older: ' + was;
      }
      n.dates[p] = stamp(s.day, s.time); n.days[p] = iso(s.day);
      columns.push(p);
    });
    if (columns.includes(0)) n.asOf = n.dates[0];
    return columns;
  }

  // Is market data a newer than b? The later sector day wins. On the same day, or when a day is unknown, the later save does.
  const isNewer = (a, b) => { const x = a?.days?.[0] || '', y = b?.days?.[0] || ''; return x && y && x !== y ? x > y : a?.savedAt > b?.savedAt; };

  // ---------- the Google Sheet ----------
  const COLUMNS = { key: /^key$/i, price: /^price$/i, day: /^day change/i, trade: /^last trade/i, week: /^week change/i, month: /^month change/i, year: /^year change/i, five: /^five year change/i };
  // The sheet's cells as { XLK: { price, day, trade, week, … } }, all text. Columns are found by their headings, so
  // moving one does no harm. Cells still loading or in error hold no number and are dropped later by toNumber.
  function readSheet(values) {
    const top = Array.isArray(values) ? values.findIndex(r => COLUMNS.key.test(r?.[0])) : -1;
    if (top < 0) return null;
    const at = {}, rows = {};
    for (const name in COLUMNS) at[name] = values[top].findIndex(h => COLUMNS[name].test(String(h).trim()));
    for (const r of values.slice(top + 1)) if (r?.[0]) rows[r[0]] = Object.fromEntries(Object.keys(at).map(name => [name, String(r[at[name]] ?? '').trim()]));
    return rows;
  }
  // "2026-12-29 14:05" as a time to show: "close" once the session is over, else "2:05 PM ET".
  function tradeTime(d, trade) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { ...NEW_YORK, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, +x.value]));
    const m = /(\d\d?):(\d\d)/.exec(trade);
    // Quotes lag by up to 20 minutes, so a trade before 4 PM is final only some time after 4 PM.
    if (!m || iso(d) !== iso(today()) || +m[1] >= 16 || p.hour * 60 + p.minute >= 1005) return 'close';
    return `${(+m[1] + 11) % 12 + 1}:${m[2]} ${+m[1] < 12 ? 'AM' : 'PM'} ET`;
  }
  const onTheDay = x => Math.abs(x) < 0.05 ? 'Little changed on the day' : `${x > 0 ? 'Up' : 'Down'} ${Math.abs(x).toFixed(1)}% on the day`;

  // Works the cells into a copy of the market data. Returns
  // { market, brief, error }. market is null if nothing newer was found. A feed without a usable set of sectors
  // gives error "feed_empty" and changes nothing.
  function fromSheet(market, values) {
    const rows = readSheet(values), n = JSON.parse(JSON.stringify(market)), lines = [], brief = [];
    const dayOf = (id, ahead = 0) => tradingDay(rows?.[id]?.trade, ahead);
    const last = SECTORS.map(id => dayOf(id)).filter(Boolean).sort((a, b) => b - a)[0];
    const empty = { market: null, brief: [], error: 'feed_empty' };
    if (!last) return empty;

    // Sectors. A fund that last traded on an earlier day than the others counts as missing.
    const current = IDS.filter(id => dayOf(id) && iso(dayOf(id)) === iso(last));
    const latestTrade = current.map(id => rows[id].trade).sort().pop();
    const cols = ['day', 'week', 'month', 'year', 'five'].map((name, p) => {
      const out = {};
      for (const id of current) { const x = toNumber(rows[id][name]); if (num(x) && Math.abs(x) <= LIMIT[p]) out[id] = x; }
      return out;
    });
    const s = { day: last, time: tradeTime(last, latestTrade), cols }, found = have(cols[0]);
    if (found < 6) return empty;
    const columns = takeSectors(n, s);
    let changed = columns.length;
    lines.push(columns.includes(0) ? `Sectors: ${found} of 11, ${shortStamp(last, s.time)}${columns.length < 5 ? '. Some longer periods keep older numbers' : ''}.` : 'Sectors: nothing newer found.');
    brief.push(columns.includes(0) ? `sectors ${found} of 11` : 'sectors unchanged');

    // Indexes, then the three readings Google Finance has
    const spx = n.world.find(w => w[0] === 'spx'), spxDay = dayOf('spx'), spxTime = spxDay && tradeTime(spxDay, rows.spx.trade);
    const behind = spxDay && iso(spxDay) === spx[4] && /close$/.test(n.worldAsOf) && !closing(spxTime);
    const US = ['spx', 'ndq', 'dji', 'rut'], quotes = Object.fromEntries(n.world.filter(w => rows[w[0]] && !(behind && US.includes(w[0]))).map(w => [w[0], [rows[w[0]].price, rows[w[0]].day]]));
    const before = spx, indexes = takeRows(n.world, quotes, (old, x) => indexRow(old, x, dayOf(old[0], 1)));
    if (n.world.find(w => w[0] === 'spx') !== before) n.worldAsOf = stamp(spxDay, spxTime);
    const readings = {};
    for (const id of ['ust', 'vix', 'dxy']) {
      const price = toNumber(rows[id]?.price), move = toNumber(rows[id]?.day);
      if (!dayOf(id) || !num(price) || !num(move)) continue;
      const points = Math.round((price - price / (1 + move / 100)) * 100);
      readings[id] = id === 'ust' ? [price.toFixed(2) + '%', points ? `${points > 0 ? 'Up' : 'Down'} ${Math.abs(points)} basis point${Math.abs(points) > 1 ? 's' : ''} on the day` : 'Little changed on the day'] : [price.toFixed(2), onTheDay(move)];
    }
    const rates = takeRows(n.macro, readings, macroRow);
    changed += indexes + rates;
    lines.push(indexes + rates ? `Indexes and rates: ${indexes + rates} of 12.` : 'Indexes and rates: nothing newer found.');
    brief.push(indexes + rates ? `indexes and rates ${indexes + rates} of 12` : 'indexes unchanged');

    n.savedAt = Date.now();
    n.note = lines.join(' ');
    return { market: changed ? n : null, brief, error: '' };
  }

  // ---------- gold, oil and the economy ----------
  const asDate = text => new Date(String(text) + 'T12:00:00Z');
  const month = d => d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' });
  const dayName = d => d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' });
  const QUARTER = ['First', 'Second', 'Third', 'Fourth'];
  const from = (x, unit = '') => !num(x.was) || x.was.toFixed(1) === x.value.toFixed(1) ? 'Unchanged' : `${x.value > x.was ? 'Up' : 'Down'} from ${pc1(x.was)}${unit}`;
  const pc1 = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(1);
  const daily = x => num(x.was) && x.was > 0 ? onTheDay((x.value / x.was - 1) * 100) : '';
  // Each reading as [value, short note]. The note says what period it is for.
  const WORDS = {
    gold: x => ['$' + Math.round(x.value).toLocaleString('en-US'), daily(x) || 'Spot price'],
    oil: x => ['$' + x.value.toFixed(2), `${daily(x) ? daily(x).replace(' on the day', '') + ', ' : ''}${dayName(asDate(x.date))}`],
    pce: x => [pc1(x.value) + '%', `${from(x, '%')}, ${month(asDate(x.date))}`],
    gdp: x => [pc1(x.value) + '%', `${QUARTER[Math.floor(asDate(x.date).getUTCMonth() / 3)]} quarter, annual rate`],
    ffr: x => [`${x.low.toFixed(2)}–${x.high.toFixed(2)}%`, 'Target range, ' + dayName(asDate(x.date))],
    jobs: x => [Math.round(x.value).toLocaleString('en-US'), 'Week ending ' + dayName(asDate(x.date))]
  };
  // Works the answer of /api/economy into a copy of the market data, or returns null if nothing in it was usable.
  function fromEconomy(market, v) {
    const n = JSON.parse(JSON.stringify(market)), answers = {};
    for (const k in WORDS) { const x = v?.[k]; if (x && !isNaN(asDate(x.date)) && (k === 'ffr' ? num(x.low) && num(x.high) : num(x.value))) answers[k] = WORDS[k](x); }
    for (const m of n.macro) m[1] = SEED.macro.find(s => s[0] === m[0])?.[1] ?? m[1];      // prices saved by an earlier version may hold older names
    return takeRows(n.macro, answers, macroRow) ? n : null;
  }

  return { fromSheet, fromEconomy, isNewer, short };
})();
