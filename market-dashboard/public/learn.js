// learn.js: the Learn screen. One concept a day from topics.js, each with a picture from viz.js, a general formula
// beside a worked example, and a practice question whose hints reveal one step at a time.
(() => {
  const T = App.state.topic;                        // { off: days from today }
  const now = new Date(), dayNumber = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5);
  let built = null, redraw = null, note = '';

  const dailyIndex = () => { const n = TOPICS.length; return ((dayNumber + T.off) % n + n) % n; };
  const currentTopic = () => TOPICS[dailyIndex()];

  function build(cur) {
    built = cur;
    let given = 0;                                   // hints revealed so far
    $('topicBox').innerHTML = `<div><h2 style="font-size:clamp(28px,4vw,38px);margin-bottom:12px">${esc(cur.t)}</h2><p class="lead">${esc(cur.idea)}</p></div>
      <div id="pic"></div>
      <div><h3>Where It Came From</h3><p>${esc(cur.hist)}</p></div>
      <div class="two"><div><h3>General Form</h3><div id="fx"></div><p>${esc(cur.fx)}</p></div><div><h3>Real Example</h3><div id="ex"></div><p>${esc(cur.ex)}</p></div></div>
      <div><h3>Try It</h3><p>${esc(cur.q)}</p><div id="hints"></div><button class="btn main" id="hb" style="margin-top:12px">Give me a hint</button></div>
      <div><h3>Key Assumptions</h3><ul style="padding-left:20px">${cur.as.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div>`;
    tex(cur.f, $('fx')); tex(cur.e, $('ex'));
    const index = TOPICS.indexOf(cur);
    redraw = viz($('pic'), index);
    document.querySelectorAll('#chips button').forEach((b, i) => b.setAttribute('aria-pressed', i === index));
    // Hints come one at a time, and the answer only after the last one.
    $('hb').onclick = () => {
      const p = document.createElement('p');
      p.className = 'hint';
      if (given < cur.h.length) p.textContent = `Hint ${given + 1}: ${cur.h[given]}`;
      else { p.textContent = 'Answer: ' + cur.a; $('hb').hidden = true; }
      $('hints').append(p);
      given++;
      $('hb').textContent = given === cur.h.length ? 'Show the answer' : 'Next hint';
    };
  }
  function dateLine() {
    if (note) return note;
    return T.off === 0 ? 'Topic for ' + day() : day(Date.now() + T.off * 864e5);
  }
  const step = d => { T.off += d; note = ''; App.touch(); };

  App.view('topic', {
    init() {
      $('chips').innerHTML = TOPICS.map((t, i) => `<button data-t="${i}">${esc(t.t)}</button>`).join('');
      $('chips').onclick = e => {
        const b = e.target.closest('[data-t]');
        if (!b) return;
        const n = TOPICS.length;
        T.off = ((+b.dataset.t - dayNumber) % n + n) % n; note = ' ';
        this.render();
        $('topicBox').scrollIntoView({ block: 'start' });
      };
      $('tp').onclick = () => step(-1);
      $('tn').onclick = () => step(1);
    },
    render() {
      const cur = currentTopic();
      if (cur !== built) build(cur); else if (redraw) redraw();   // a resize only redraws the picture, so hints and the slider stay put
      $('tdate').textContent = dateLine().trim();
    }
  });
})();
