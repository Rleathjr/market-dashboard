// news.js: the headline panels. Each shows one story at a time and moves to the next every eight seconds.
// Stories come from /api/news (src/worker.js). Until they arrive, or if they can't, the panel shows plain links to
// live coverage instead, so it is never empty.
//
// News.show(box, topic, links) puts a panel in `box`. topic is a sector's fund ("XLK"), "SPY" or "WORLD".
const News = (() => {
  const TURN = 8000, REUSE = 9e5;                    // milliseconds a story stays up, and a topic's stories are reused
  const topics = {};                                 // by topic: { items, at, waiting }
  const panels = new Map();                          // by box: { topic, links, at: story on show, playing, drawn }

  const age = t => {
    const minutes = Math.max(0, Math.round((Date.now() - t) / 6e4));
    return minutes < 60 ? (minutes < 2 ? 'Just now' : minutes + ' minutes ago') : minutes < 1440 ? (minutes < 90 ? '1 hour ago' : Math.round(minutes / 60) + ' hours ago') : day(t);
  };
  const clean = items => (Array.isArray(items) ? items : []).filter(i => i && typeof i.title === 'string' && i.title && https(i.url) && num(i.at)).slice(0, 5);

  async function load(topic) {
    const t = topics[topic] = topics[topic] || { items: [], at: 0, waiting: false };
    if (t.waiting || Date.now() - t.at < REUSE) return;
    t.waiting = true;
    try {
      const reply = await fetch('/api/news?topic=' + topic, { signal: AbortSignal.timeout(2e4) });
      const items = reply.ok ? clean((await reply.json()).items) : [];
      if (items.length) t.items = items;
    } catch { /* the older stories, or the links, stay */ }
    t.at = Date.now(); t.waiting = false;
    for (const [box, p] of panels) if (p.topic === topic) draw(box);
  }

  // Every story sits in the same spot and only one is visible, so the panel is as tall as its longest and never jumps.
  function draw(box) {
    const p = panels.get(box), t = topics[p.topic], items = t?.items || [];
    if (p.drawn === items && items.length) return;
    p.drawn = items; p.at = 0;
    box.innerHTML = items.length
      ? `<div class="reel">${items.map(i => `<article><h3>${link(i.url, i.title)}</h3>${i.text ? `<p>${esc(i.text)}</p>` : ''}<p class="note">${esc(i.source)}, ${age(i.at)}</p></article>`).join('')}</div>` +
        (items.length > 1 ? '<div class="reelbar"><button class="btn" data-turn="-1" aria-label="Previous story">←</button><button class="btn" data-turn="0"></button><button class="btn" data-turn="1" aria-label="Next story">→</button><span class="note num"></span></div>' : '')
      : `<ul>${p.links.map(([name, url, note]) => `<li><b>${link(url, name)}</b><span class="note">${esc(note)}</span></li>`).join('')}</ul>`;
    turn(box, 0);
  }
  function turn(box, step) {
    const p = panels.get(box), stories = box.querySelectorAll('article'), n = stories.length;
    if (!n) return;
    p.at = (p.at + step + n) % n;
    stories.forEach((a, k) => a.classList.toggle('on', k === p.at));
    const bar = box.querySelector('.reelbar');
    if (!bar) return;
    bar.children[1].textContent = p.playing ? 'Pause' : 'Play';
    bar.lastChild.textContent = `${p.at + 1} of ${n}`;
    box.querySelector('.reel').setAttribute('aria-live', p.playing ? 'off' : 'polite');    // read out only stories the reader asked for
  }

  function show(box, topic, links) {
    let p = panels.get(box);
    if (!p) {
      p = { playing: !reducedMotion(), wait: Date.now() };
      panels.set(box, p);
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-turn]');
        if (!b) return;
        const step = +b.dataset.turn;
        p.playing = step ? false : !p.playing;       // choosing a story by hand stops the rotation
        p.wait = Date.now();
        turn(box, step);
      });
    }
    if (p.topic !== topic) { Object.assign(p, { topic, links, drawn: null, wait: Date.now() }); draw(box); }
    load(topic);
  }

  setInterval(() => {
    if (document.hidden) return;
    for (const [box, p] of panels) {
      if (!box.offsetParent) continue;               // its screen is not open
      if (p.playing && Date.now() - p.wait >= TURN && !box.matches(':hover') && !box.contains(document.activeElement)) { p.wait = Date.now(); turn(box, 1); }
    }
  }, 500);

  return { show };
})();
