// lab.js: the Lab screen. A shelf of research tools, each one a method from the academic literature run on the
// model portfolio. This file is the shell: the index of tools, the page that frames one tool, and what the tools
// share (their saved settings, applying a result to the portfolio with one-step undo, the list of papers).
// The tools themselves register with Lab.add() from lab-beliefs.js, lab-sizing.js and lab-evidence.js.
//
// A tool is an object:
//   id, group (0–2), name, defaults (its settings)
//   q (the question it answers, as an everyday person would ask it), ask (what it does, in plain words)
//   words (the terms on its screen, as [term, meaning])
//   reading(c)  → { n, label, note }: one number and a sentence for the index and the Overview screen
//   build(c)    → the HTML of its working area, drawn once when the tool opens
//   wire(box)     attach listeners to that HTML (optional)
//   draw(c)       fill in numbers and pictures; runs after every change. Pictures come from lab-scenes.js
//   idea          a paragraph of history and intuition
//   general, generalNote   the general formula (KaTeX) and how to read it
//   example(c)  → { tex, note }: the same formula with this portfolio's numbers
//   papers, assumptions
// c is the context: { P: portfolio, M: Engine model, s: the tool's settings, sim(): simulation, set(patch), apply(label, fn) }.
const Lab = (() => {
  const S = App.state;
  const GROUPS = [
    { name: 'Beliefs', note: 'Check what you expect, and what happens if you’re wrong.' },
    { name: 'Sizing And Structure', note: 'How much to invest, and where.' },
    { name: 'Evidence', note: 'Should you believe it?' }];
  const TOOLS = [], byId = {};
  const saved = store.json('lab', {});               // settings of every tool, kept in this browser
  S.lab = saved;
  let open = null, undo = null, applied = '', status = '';

  function add(tool) {
    TOOLS.push(tool); byId[tool.id] = tool;
    saved[tool.id] = { ...tool.defaults, ...(saved[tool.id] && typeof saved[tool.id] === 'object' ? saved[tool.id] : {}) };
  }
  const persist = () => store.set('lab', JSON.stringify(saved));
  function ctx(tool) {
    return {
      P: S.P, M: App.model(), s: saved[tool.id], sim: App.sim,
      // change the tool's own settings: nothing outside the tool moves, so only the tool is redrawn
      set(patch) { Object.assign(saved[tool.id], patch); persist(); draw(tool); },
      // change the portfolio itself, remembering how it was
      apply(label, fn) { undo = JSON.stringify(S.P); fn(S.P); applied = JSON.stringify(S.P); status = label; App.changed(); }
    };
  }

  // ---------- papers ----------
  // id: 'doi:…', 'arxiv:…' or 'ssrn:…'. Without one, the title links to a Google Scholar search for it.
  function paperLine(p) {
    const [kind, ref] = (p.id || '').split(/:(.*)/);
    const url = kind === 'doi' ? 'https://doi.org/' + ref : kind === 'arxiv' ? 'https://arxiv.org/abs/' + ref : kind === 'ssrn' ? 'https://ssrn.com/abstract=' + ref
      : 'https://scholar.google.com/scholar?q=' + encodeURIComponent(p.t);
    return `<li><b>${esc(p.a)} (${p.y}).</b> ${link(url, p.t)}. ${esc(p.v)}.${p.pre ? ' <span class="tag w">Preprint, not peer reviewed</span>' : ''}</li>`;
  }

  // ---------- one tool ----------
  function draw(tool) {
    if (undo && JSON.stringify(S.P) !== applied) { undo = null; status = ''; }   // the portfolio has moved on since; undo no longer applies
    const c = ctx(tool);
    tool.draw(c);
    const ex = tool.example(c);
    tex(ex.tex, $('lt-e'));
    $('lt-en').textContent = ex.note;
    $('lt-status').innerHTML = status ? `<span>${esc(status)}</span>${undo ? ' <button class="btn" id="lt-undo">Undo</button>' : ''}` : '';
  }
  function show(tool) {
    if (open !== tool) {
      open = tool; undo = null; status = '';
      Anim.reset('lab:');                            // the picture arrives with a movement each time a tool opens
      $('lt-name').textContent = tool.name;
      $('lt-q').textContent = tool.q;
      $('lt-ask').textContent = tool.ask;
      $('lt-guide').href = '/lab-guide#' + tool.id;
      $('lt-words').innerHTML = tool.words.map(([w, m]) => `<dt>${w}</dt><dd>${m}</dd>`).join('');
      $('lt-words').parentNode.open = false;
      $('lt-body').innerHTML = tool.build(ctx(tool));
      tool.wire?.($('lt-body'));
      $('lt-idea').innerHTML = tool.idea;
      tex(tool.general, $('lt-f'));
      $('lt-fn').textContent = tool.generalNote;
      $('lt-papers').innerHTML = tool.papers.map(paperLine).join('');
      $('lt-as').innerHTML = tool.assumptions.map(a => `<li>${a}</li>`).join('');
    }
    draw(tool);
  }

  // ---------- the index ----------
  const reading = id => byId[id].reading(ctx(byId[id]));
  // Base Rates is a screen of its own (baserates.js) that opens from here.
  function baseRates() {
    const id = SBR[S.base.sector] ? S.base.sector : 'XLK', b = SBR[id], k = b[1] ?? b[0];
    return `<button data-go="base"><span class="n num">${Math.round(k * 100)}%</span><b>How Do Companies Like This Usually Turn Out?</b><span class="note"><em>Base Rates.</em> How much of a company’s lead in ${SECT[id]} is usually left after ${b[1] == null ? 'one year' : id === 'XLF' ? 'four years' : 'five years'}. Look up any industry.</span></button>`;
  }
  function index() {
    open = null;
    $('lab-groups').innerHTML = GROUPS.map((g, k) => `<div class="card att"><h2>${g.name}</h2><p class="note" style="margin:6px 0">${g.note}</p>` +
      TOOLS.filter(t => t.group === k).map(t => { const r = reading(t.id); return `<button data-go="lab-${t.id}"><span class="n num">${r.n}</span><b>${t.q}</b><span class="note"><em>${t.name}.</em> ${r.note}</span></button>`; }).join('') +
      (k === GROUPS.length - 1 ? baseRates() : '') + '</div>').join('');
  }
  // Three readings for the Overview screen, as [label, number, chip, note, where it leads].
  App.labSignals = () => ['bets', 'kelly', 'robust'].filter(id => byId[id]).map(id => { const r = reading(id); return [r.label, r.n, '', r.note, 'lab-' + id]; });

  App.view('lab', {
    init() {
      // a chart inside a closed "See The Chart" has no size, so it is drawn when its box opens
      $('lt-body').addEventListener('toggle', e => { if (open && e.target.open) draw(open); }, true);
      $('v-lab').addEventListener('click', e => {
        if (e.target.id !== 'lt-undo' || !undo) return;
        S.P = JSON.parse(undo); undo = null; status = 'Undone. Your portfolio is back as it was.';
        App.changed();
      });
    },
    restore(d) { for (const id in d) if (saved[id] && d[id] && typeof d[id] === 'object') Object.assign(saved[id], d[id]); },
    render(sub) {
      const tool = byId[sub];
      $('lab-index').hidden = !!tool;
      $('lab-tool').hidden = !tool;
      if (tool) show(tool); else index();
    }
  });

  // What the tools share.
  return {
    add, ctx: id => ctx(byId[id]),
    // Show numbers as a picture that flows from its last state to this one. `from` is where it starts when the tool opens.
    scene(key, to, paint, from) { Anim.glide('lab:' + key, to, paint, { from }); },
    // The earlier chart of a tool, kept one tap away under its picture.
    chart: (inner, name = 'See The Chart') => `<details class="more" style="margin-top:8px"><summary>${name}</summary>${inner}</details>`,
    // Tie a slider to one of a tool's settings.
    slide(id, toolId, key) { $(id).oninput = e => ctx(byId[toolId]).set({ [key]: +e.target.value }); },
    // The stock part of a set of weights (as fractions that sum to one), or the index weights if it holds no stocks.
    stockSleeve(w) { const part = w.slice(0, Engine.NSEC), t = MX.sum(part); return t > 1e-9 ? part.map(x => x / t) : [...Engine.MKT]; },
    SHORT: ['Technology', 'Financials', 'Energy', 'Health Care', 'Discretionary', 'Staples', 'Industrials', 'Utilities', 'Materials', 'Real Estate', 'Communication', 'Treasuries', 'Gold', 'Cash'],
    years: n => n === 1 ? 'one year' : n + ' years',
    R: String.raw
  };
})();
