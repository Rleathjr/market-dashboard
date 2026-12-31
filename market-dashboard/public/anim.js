// anim.js: motion. Numbers that glide to a new value, figures that count up, items that slide to a new place in a
// list, and timed playback. Each helper is keyed by a name, so a new call for the same thing takes over from the
// old one in mid-flight. Everything finishes at once when the system asks for reduced motion or the tab is hidden.
const Anim = (() => {
  const ease = t => 1 - Math.pow(1 - t, 3);          // quick start, soft landing
  const shown = new Map();                           // glide: the numbers last painted, by key
  const seen = new Map();                            // count: the text last shown, by key
  const running = new Map();                         // frame requests in flight, by key
  const still = () => reducedMotion() || document.hidden;

  function cancel(key) {
    const id = running.get(key);
    if (id) cancelAnimationFrame(id);
    running.delete(key);
  }
  // Forget everything whose key starts with `prefix`: the next glide or count for it starts afresh.
  function reset(prefix) {
    for (const k of [...running.keys()]) if (k.startsWith(prefix)) cancel(k);
    for (const m of [shown, seen]) for (const k of [...m.keys()]) if (k.startsWith(prefix)) m.delete(k);
  }

  // Move a list of numbers from where they were last painted to `to`, calling paint(values) on every frame.
  // `from` is where to start the very first time, so that a picture can arrive with a movement.
  function glide(key, to, paint, { from = null, ms = 420 } = {}) {
    cancel(key);
    const a = shown.get(key) || (from && from.length === to.length ? from : null);
    if (still() || !a || a.length !== to.length || a.every((x, i) => Math.abs(x - to[i]) < 1e-9)) { shown.set(key, to.slice()); paint(to); return; }
    const t0 = performance.now();
    const step = t => {
      const k = ease(Math.min(1, Math.max(0, (t - t0) / ms))), now = to.map((x, i) => a[i] + (x - a[i]) * k);
      shown.set(key, now);
      paint(now);
      if (k < 1) running.set(key, requestAnimationFrame(step)); else running.delete(key);
    };
    shown.set(key, a.slice());
    paint(a);                                        // paint at once, so a resize never leaves a stale picture
    running.set(key, requestAnimationFrame(step));
  }

  // Count a figure up or down to its new value, keeping its format: "$1,204", "+3.4%", "0.61×".
  // Text holding no number, or more than one (a range such as "4.00–4.25%"), is simply shown.
  const NUMBER = /[\d,]*\.?\d+/g;
  function parse(text) {
    const all = typeof text === 'string' ? text.match(NUMBER) : null;
    if (!all || all.length !== 1) return null;
    const token = all[0], at = text.indexOf(token), before = text.slice(0, at), sign = /[+−-]$/.exec(before)?.[0] || '';
    return {
      v: (sign && sign !== '+' ? -1 : 1) * +token.replace(/,/g, ''), head: sign ? before.slice(0, -1) : before, tail: text.slice(at + token.length),
      digits: (token.split('.')[1] || '').length, plus: sign === '+', comma: token.includes(',')
    };
  }
  function print(f, v) {
    const size = Math.abs(v), zero = +size.toFixed(f.digits) === 0;
    const body = f.comma ? size.toLocaleString('en-US', { minimumFractionDigits: f.digits, maximumFractionDigits: f.digits }) : size.toFixed(f.digits);
    return f.head + (zero ? '' : v < 0 ? '−' : f.plus ? '+' : '') + body + f.tail;
  }
  function count(key, el, text, ms = 650) {
    const to = parse(text), was = parse(seen.get(key)), id = '#' + key;
    seen.set(key, text);
    cancel(id);
    if (!el) return;
    const a = was ? was.v : 0;
    if (still() || !to || a === to.v) { el.textContent = text; return; }
    const t0 = performance.now();
    const step = t => {
      const k = ease(Math.min(1, Math.max(0, (t - t0) / ms)));
      if (k < 1) { el.textContent = print(to, a + (to.v - a) * k); running.set(id, requestAnimationFrame(step)); }
      else { el.textContent = text; running.delete(id); }
    };
    el.textContent = print(to, a);
    running.set(id, requestAnimationFrame(step));
  }

  // Slide the children of `box` from where they were to where they end up. Call it before changing the list, then
  // call the function it returns. Children are matched by their data-k attribute.
  function flip(box, ms = 420) {
    if (still() || !box) return () => {};
    const was = new Map();
    for (const e of box.children) if (e.dataset.k) was.set(e.dataset.k, e.getBoundingClientRect());
    return () => {
      for (const e of box.children) {
        const a = was.get(e.dataset.k);
        if (!a || !e.animate) continue;
        const b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
        if (Math.abs(dx) + Math.abs(dy) < 1) continue;
        e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    };
  }

  // Run frame(k) with k going from 0 to 1 over `ms`, then done(). Anim.cancel(key) stops it without calling done.
  function play(key, ms, frame, done) {
    cancel(key);
    if (still()) { frame(1); done?.(); return; }
    const t0 = performance.now();
    const step = t => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      frame(k);
      if (k < 1) running.set(key, requestAnimationFrame(step)); else { running.delete(key); done?.(); }
    };
    frame(0);
    running.set(key, requestAnimationFrame(step));
  }

  // Repeatable random numbers from a seed: u() is uniform on 0–1, n() is a standard bell-curve draw.
  function rng(seed) {
    let s = seed | 0, spare = NaN;
    const u = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const n = () => {
      if (spare === spare) { const g = spare; spare = NaN; return g; }
      const r = Math.sqrt(-2 * Math.log(1 - u())), th = 6.283185307179586 * u();
      spare = r * Math.sin(th);
      return r * Math.cos(th);
    };
    return { u, n };
  }

  return { glide, count, flip, play, cancel, reset, rng, playing: key => running.has(key), still };
})();
