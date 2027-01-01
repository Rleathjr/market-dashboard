// Checks on the sector timelines: real dates in order, nothing in the future, a source for everything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { MEMBERS } from '../src/members.js';

const read = f => readFileSync(new URL(`../public/${f}.js`, import.meta.url), 'utf8');
const { EVENTS, EVENTS_NEW, EVENTS_AS_OF, IDS, SC } = vm.runInNewContext(['mathx', 'data', 'scen', 'events'].map(read).join('\n') + '\n;({ EVENTS, EVENTS_NEW, EVENTS_AS_OF, IDS, SC })', {});

test('every sector has a past and recent events', () => {
  assert.deepEqual(Object.keys(EVENTS).sort().join(), [...IDS].sort().join());
  for (const id of IDS) { const n = EVENTS[id].filter(e => e[0] >= EVENTS_NEW).length; assert.ok(n >= 2 && EVENTS[id].length - n >= 5, id); }
});
const mid = d => d.length === 7 ? d + '-15' : d;      // as timeline.js places a date known only to the month
test('dates are real, in order and not in the future', () => {
  for (const id of IDS) EVENTS[id].forEach((e, i, all) => {
    assert.match(e[0], /^\d{4}-\d{2}(-\d{2})?$/);
    const full = e[0].length === 7 ? e[0] + '-01' : e[0];
    assert.equal(new Date(full + 'T12:00:00Z').toISOString().slice(0, 10), full, e[1]);
    assert.ok(full <= EVENTS_AS_OF, e[1]);
    if (i) assert.ok(mid(all[i - 1][0]) <= mid(e[0]), `${id}: ${e[1]} is out of order`);
  });
});
test('each event is complete, short and sourced', () => {
  for (const id of IDS) for (const [, title, what, why, effect, source, like] of EVENTS[id]) {
    assert.ok(title.length <= 45 && what.length <= 190 && why.length <= 150, `${title}: too long`);
    assert.ok([1, 0, -1].includes(effect), title);
    assert.ok(typeof source === 'string' ? source.length > 2 : source[0] && source[1].startsWith('https://'), title);
    assert.ok(like === undefined || SC.some(s => s.id === like), `${title}: ${like}`);
  }
});
test('each event has its longer story and players, and each sector its key names', () => {
  const { STORIES, PLAYERS } = vm.runInNewContext(read('stories') + '\n;({ STORIES, PLAYERS })', {});
  const keys = IDS.flatMap(id => EVENTS[id].map(e => id + ' ' + e[0]));
  assert.equal(new Set(keys).size, keys.length, 'two events of a sector share a date');
  assert.deepEqual(Object.keys(STORIES).sort().join('\n'), [...keys].sort().join('\n'));
  for (const k in STORIES) { const [more, who] = STORIES[k]; assert.ok(more.length > 100 && more.length <= 330, `${k}: ${more.length}`); assert.ok(who.length >= 2 && who.length <= 4 && who.every(w => w[0] && w[1] && w[1].length <= 110), k); }
  const listed = Object.fromEntries(MEMBERS.split('\n').map(l => { const [s, , c] = l.split('|'); return [s, c]; }));
  for (const id of IDS) { assert.equal(PLAYERS[id].length, 5, id); for (const [s, n, what] of PLAYERS[id]) assert.ok(listed[s] && (id === 'SPY' || listed[s] === id) && n && what, `${s} in ${id}`); }
});
