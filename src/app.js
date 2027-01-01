import { catalog } from './catalog.js';
import { kit, W, H, C } from './kit.js';
import { start, setControl, blocked, agrees, makeRow, repeats, lineOf, rng } from './engine.js';

const page = document.getElementById('page'), levels = ['9', '10', '11', '12', 'JEE', 'Olympiad'], subjects = ['Physics', 'Chemistry', 'Mathematics'];
const levelName = x => (/^\d/.test(x) ? `Class ${x}` : x);
let visit = 0; // Goes up on every page change, so an old lab stops drawing.

const el = (tag, props, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) k.startsWith('on') ? n.addEventListener(k.slice(2), v) : v === true ? n.setAttribute(k, '') : v !== false && v != null && n.setAttribute(k, v);
  n.append(...kids.flat(2).filter(x => x != null && x !== false)); return n;
};
const show = (v, dp) => (typeof v === 'number' ? (dp === undefined ? String(+v.toPrecision(6)) : v.toFixed(dp)) : String(v));
const number = text => (text.trim() ? Number(text.trim().replace(',', '.').replace('−', '-')) : NaN);
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

// Work is kept in this browser only. Without storage the site still works, it just forgets.
const load = id => { try { return JSON.parse(localStorage.getItem(`practical:${id}`)) ?? {}; } catch { return {}; } };
const save = (id, data) => { try { localStorage.setItem(`practical:${id}`, JSON.stringify(data)); } catch { /* storage is off or full */ } };

function canvas(width, height, label, paint) {
  const c = el('canvas', { role: 'img', 'aria-label': label }), x = c.getContext('2d'), k = kit(x);
  c.style.aspectRatio = `${width} / ${height}`;
  const draw = () => {
    const w = Math.round(c.clientWidth * (devicePixelRatio || 1)); if (!w) return;
    if (c.width !== w) { c.width = w; c.height = Math.round((w * height) / width); }
    x.setTransform(c.width / width, 0, 0, c.width / width, 0, 0); x.clearRect(0, 0, width, height); paint(k);
  };
  new ResizeObserver(draw).observe(c);
  return { node: c, draw };
}

// ---------- Index ----------

function warmUp() {
  let reading; const pick = () => { reading = 11 + Math.floor(Math.random() * 280) / 10; };
  pick();
  const pic = canvas(440, 118, 'Vernier callipers scale, least count 0.1 millimetre', k => k.vernier(20, 60, reading, { px: 22, count: 18 }));
  const answer = el('input', { id: 'warm', inputmode: 'decimal', autocomplete: 'off', size: 6 }), said = el('p', { class: 'said', role: 'status' });
  return el('form', { class: 'warm', onsubmit: e => {
    e.preventDefault(); const v = number(answer.value);
    if (!Number.isFinite(v)) { said.textContent = 'Type your reading in centimetres, such as 2.34.'; return; }
    if (Math.abs(v * 10 - reading) < 0.06) { said.textContent = `Yes, ${(reading / 10).toFixed(2)} cm. Here is another one.`; pick(); pic.draw(); answer.value = ''; answer.focus(); }
    else said.textContent = 'Not quite. Read the main scale just before the vernier zero, then find the vernier line that meets a line above it.';
  } }, pic.node, el('div', { class: 'ask' }, el('label', { for: 'warm' }, 'What does it read?'), answer, el('span', {}, 'cm'), el('button', {}, 'Check')), said);
}

function index(level, subject) {
  document.title = `${levelName(level)} ${subject} | Practical File`;
  const rows = el('div', { class: 'rows' }), find = el('input', { type: 'search', placeholder: 'Find a practical', 'aria-label': 'Find a practical in any class' });
  const list = () => {
    const words = find.value.toLowerCase().split(/\s+/).filter(Boolean);
    const items = catalog.filter(x => (words.length ? words.every(w => `${x.title} ${x.subject} ${levelName(x.level)}`.toLowerCase().includes(w)) : x.level === level && x.subject === subject));
    const parts = [...new Set(items.map(x => (words.length ? `${levelName(x.level)} ${x.subject}` : x.part)))];
    rows.replaceChildren(...(items.length ? parts.map(part => el('section', {}, el('h2', {}, part), el('ol', {}, items.filter(x => (words.length ? `${levelName(x.level)} ${x.subject}` : x.part) === part).map((x, i) => {
      const done = load(x.id).done;
      return el('li', {}, el('span', { class: 'no' }, String(i + 1)), el('a', { href: `#/lab/${x.id}` }, x.title), el('span', { class: 'done' }, done ? `Done ${done}` : ''));
    })))) : [el('p', { class: 'notice' }, 'No practical has those words. Try fewer words, such as "pendulum" or "pH".')]));
  };
  find.addEventListener('input', list); list();
  page.className = 'home';
  page.replaceChildren(
    el('header', { class: 'cover' }, el('h1', {}, 'Practical File'),
      el('p', {}, `${catalog.length} physics, chemistry and maths practicals. You set up the apparatus, read the scale yourself and work out the result. Try reading this one.`), warmUp(),
      el('p', { class: 'small' }, 'Class 9 to 12 follow the CBSE 2026-27 lists and the NCERT maths activities. Biology is not included. Your work is saved in this browser only.')),
    el('div', { class: 'file' },
      el('nav', { class: 'levels', 'aria-label': 'Class or exam' }, levels.map(x => el('a', { href: `#/${x}/${subject}`, 'aria-current': x === level ? 'page' : null }, levelName(x)))),
      el('div', { class: 'ruled' }, el('div', { class: 'bar' }, el('nav', { 'aria-label': 'Subject' }, subjects.map(x => el('a', { href: `#/${level}/${x}`, 'aria-current': x === subject ? 'page' : null }, x))), find), rows)));
}

// ---------- One practical ----------

function nice(values, zero) {
  let lo = Math.min(...values), hi = Math.max(...values);
  if (zero || (lo > 0 && lo < hi * 0.5)) lo = Math.min(0, lo);
  if (zero) hi = Math.max(0, hi);
  const raw = (hi - lo || Math.abs(hi) || 1) / 5, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(m => m * p >= raw * 0.999) * p;
  const a = Math.floor(lo / step + 1e-9), b = Math.max(a + 1, Math.ceil(hi / step - 1e-9));
  return { min: a * step, max: b * step, n: b - a };
}

function lab(item, def) {
  const me = visit, kept = load(item.id);
  let seed = kept.seed ?? newSeed(), rows = kept.rows ?? [], solved = new Set(kept.solved ?? []), s = start(def, seed), done = kept.done;
  const keep = () => save(item.id, { seed, rows, solved: [...solved], done });
  const need = def.rows ?? 1, unit = c => (c.unit ? `${c.label} (${c.unit})` : c.label), sync = [];
  document.title = `${item.title} | Practical File`;

  // Left page: apparatus and controls.
  const stage = canvas(W, H, `Apparatus: ${item.title}`, k => def.draw(k, s));
  const controls = def.controls.map((c, i) => {
    const id = `c${i}`;
    if (c.act) { const b = el('button', { type: 'button', class: 'act', onclick: () => { c.act(s); stage.draw(); } }, c.label); sync.push(() => { const off = !!c.when && !c.when(s); if (b.disabled !== off) b.disabled = off; }); return b; }
    if (c.options) {
      const box = el('select', { id, onchange: () => { setControl(def, s, c.key, c.options.find(o => String(o) === box.value)); stage.draw(); } }, c.options.map(o => el('option', { value: o }, String(o))));
      sync.push(() => { if (box.value !== String(s[c.key])) box.value = String(s[c.key]); });
      return el('div', { class: 'control' }, el('label', { for: id }, c.label), box);
    }
    const dp = Math.max(0, ...[c.step, c.min].map(q => (String(q).split('.')[1] ?? '').length));
    const to = v => { setControl(def, s, c.key, +Math.max(c.min, Math.min(c.max, v)).toFixed(dp)); stage.draw(); };
    const slide = el('input', { id, type: 'range', min: c.min, max: c.max, step: c.step, oninput: () => to(Number(slide.value)) }), out = el('output', { for: id });
    sync.push(() => { if (Number(slide.value) !== s[c.key]) slide.value = s[c.key]; const t = `${Number(s[c.key]).toFixed(dp)} ${c.unit ?? ''}`.trim(); if (out.textContent !== t) out.textContent = t; });
    const nudge = (sign, name) => el('button', { type: 'button', class: 'nudge', 'aria-label': `${name} ${c.label}`, onclick: () => to(s[c.key] + sign * c.step) }, sign > 0 ? '+' : '−');
    return el('div', { class: 'control' }, el('label', { for: id }, c.label), nudge(-1, 'Lower'), slide, nudge(1, 'Raise'), out);
  });

  // Right page: observations.
  const said = el('p', { class: 'said', role: 'status' }), body = el('tbody'), plotBox = el('div', { class: 'plot' }), count = el('p', { class: 'small' }), misses = {};
  const inputs = Object.fromEntries(def.columns.filter(c => c.read).map(c => [c.key, c.pick
    ? el('select', { 'aria-label': unit(c) }, el('option', { value: '' }, 'Choose'), c.pick.map(o => el('option', { value: o }, o)))
    : el('input', { inputmode: 'text', autocomplete: 'off', size: 7, 'aria-label': unit(c) })]));
  const live = def.columns.filter(c => c.from).map(c => [c, el('td')]);
  sync.push(() => live.forEach(([c, td]) => { const t = show(c.from(s)); if (td.textContent !== t) td.textContent = t; }));
  const write = e => {
    e.preventDefault();
    const stop = blocked(def, s); if (stop) { said.textContent = stop; return; }
    const typed = {};
    for (const c of def.columns.filter(q => q.read)) {
      const v = c.pick ? inputs[c.key].value : number(inputs[c.key].value), real = c.read(s);
      if (v === '' || Number.isNaN(v)) { said.textContent = `Fill in "${c.label}" first.`; inputs[c.key].focus(); return; }
      if (!agrees(c, v, real)) {
        misses[c.key] = (misses[c.key] ?? 0) + 1; inputs[c.key].focus();
        said.textContent = misses[c.key] < 3 ? `Look at "${c.label}" again. ${c.pick ? 'That is not what the apparatus shows.' : 'Your reading does not match the instrument.'}` : `"${c.label}" should be ${show(real)}${c.unit ? ` ${c.unit}` : ''}. Look at the apparatus to see why, then type it in.`;
        return;
      }
      typed[c.key] = v; misses[c.key] = 0;
    }
    const row = makeRow(def, s, typed);
    if (repeats(def, rows, row)) { said.textContent = 'You already have this one. Change something and take a new reading.'; return; }
    rows.push(row); Object.values(inputs).forEach(i => { i.value = ''; }); keep(); table();
    said.textContent = rows.length < need ? 'Written in your table.' : rows.length === need ? 'That is enough readings. Open Result, or take more.' : 'Written in your table.';
  };
  const entry = el('tr', { class: 'entry' }, el('td', { class: 'no' }, '✎'), def.columns.map(c => (c.from ? live.find(q => q[0] === c)[1] : c.read ? el('td', {}, inputs[c.key]) : el('td', { class: 'calc' }, 'worked out'))), el('td', {}, el('button', {}, 'Write it down')));
  // 44.0 stays 44.0: a column shows as many decimals as its most exact reading.
  const places = c => (c.calc ? c.dp ?? 2 : rows.every(r => typeof r[c.key] === 'number') ? Math.max(0, ...rows.map(r => (show(r[c.key]).split('.')[1] ?? '').length)) : undefined);
  function table() {
    body.replaceChildren(...rows.map((r, i) => el('tr', {}, el('td', { class: 'no' }, String(i + 1)), def.columns.map(c => el('td', {}, show(r[c.key], places(c)))),
      el('td', {}, el('button', { type: 'button', class: 'plain', 'aria-label': `Remove reading ${i + 1}`, onclick: () => { rows.splice(i, 1); keep(); table(); } }, 'Remove')))), entry);
    count.textContent = `${rows.length} of ${need} ${need === 1 ? 'reading' : 'readings'}`;
    if (def.graph) {
      const g = def.graph, pts = rows.map(r => [r[g.x], r[g.y]]).filter(p => p.every(Number.isFinite)), name = key => unit(def.columns.find(c => c.key === key));
      if (pts.length < 2) plotBox.replaceChildren(el('p', { class: 'small' }, `Your graph of ${name(g.y)} against ${name(g.x)} appears after two readings.`));
      else {
        const zero = g.fit === 'origin', x = nice(pts.map(p => p[0]), zero), y = nice(pts.map(p => p[1]), zero), line = lineOf(def, rows);
        const pic = canvas(560, 360, `Graph of ${name(g.y)} against ${name(g.x)}`, k => {
          const a = k.graph(66, 34, 480, 274, { xmin: x.min, xmax: x.max, ymin: y.min, ymax: y.max, nx: x.n, ny: y.n, xlabel: name(g.x), ylabel: name(g.y) });
          if (line) a.plot(q => line.m * q + line.c, { w: 2 }); else if (g.fit === 'smooth') a.line([...pts].sort((p, q) => p[0] - q[0]), { w: 2 });
          pts.forEach(p => a.dot(...p, { fill: C.red, r: 6 }));
        });
        plotBox.replaceChildren(pic.node, line ? el('p', { class: 'small' }, `Best line: slope ${show(+line.m.toPrecision(4))}, crosses the y-axis at ${show(+line.c.toPrecision(3))}`) : '');
      }
    }
    results();
  }

  // Result.
  const resultBox = el('div');
  // A table can have enough rows and still miss a case, such as only one of two wires.
  const fromTable = (q, line) => { try { return q.from(rows, line, s); } catch { return NaN; } };
  function results() {
    const left = need - rows.length;
    if (left > 0) { resultBox.replaceChildren(el('p', { class: 'notice' }, `Take ${left} more ${left === 1 ? 'reading' : 'readings'} first. Then you can work out the result here.`)); return; }
    const line = lineOf(def, rows), why = el('div', { class: 'why' }, el('h3', {}, 'What it shows'), el('p', {}, def.why)); why.hidden = solved.size < def.results.length;
    const finish = i => { solved.add(i); if (solved.size === def.results.length) { why.hidden = false; done ??= new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); } keep(); };
    resultBox.replaceChildren(...def.results.map((q, i) => {
      const id = `r${i}`, note = el('p', { class: 'said', role: 'status' }, solved.has(i) ? 'You have answered this one.' : ''); let tries = 0;
      const box = q.pick ? el('select', { id }, el('option', { value: '' }, 'Choose'), q.pick.map(o => el('option', { value: o }, o))) : el('input', { id, inputmode: 'text', autocomplete: 'off', size: 9 });
      return el('form', { class: 'question', onsubmit: e => {
        e.preventDefault(); tries++;
        if (q.pick) {
          if (!box.value) { note.textContent = 'Choose an answer first.'; return; }
          const right = q.answer(s, rows); if (box.value === right) { note.textContent = 'Yes, your readings show this.'; finish(i); }
          else note.textContent = tries < 3 ? 'Your table does not support that. Look at it again.' : `Your table shows: ${right}.`;
          return;
        }
        const v = number(box.value), real = q.true(s), own = fromTable(q, line), tol = Math.max(q.tol ?? 0.05, 0.02), off = (a, b) => Math.abs(a - b) / (Math.abs(b) || 1), u = q.unit ? ` ${q.unit}` : '';
        if (!Number.isFinite(v)) { note.textContent = 'Type a number first.'; return; }
        if (!Number.isFinite(own)) { note.textContent = 'Your table does not have every reading this needs yet. Go back to Observations and take the missing ones.'; return; }
        if (off(v, real) <= tol) { note.textContent = `Correct. The accepted value is ${show(+real.toPrecision(4))}${u}, and yours is ${(off(v, real) * 100).toFixed(1)}% away.`; finish(i); }
        else if (off(v, own) <= 0.02) note.textContent = `Your working is right for this table, but the accepted value is ${show(+real.toPrecision(4))}${u}. Check your readings for a mistake.`;
        else note.textContent = tries < 3 ? 'This does not match your table. Check the formula, the units and the slope.' : `Your table gives ${show(+own.toPrecision(4))}${u}. Work backwards to see how.`;
      } }, el('label', { for: id }, q.ask), el('div', { class: 'ask' }, box, q.unit ? el('span', {}, q.unit) : null, el('button', {}, 'Check')), note);
    }), why);
  }

  const problem = (make, i) => {
    const box = el('li');
    const fresh = () => {
      const p = make(rng(newSeed())), note = el('p', { class: 'said', role: 'status' }), how = el('p', { class: 'how', hidden: true }, p.how), answer = el('input', { id: `p${i}`, inputmode: 'text', autocomplete: 'off', size: 10 });
      box.replaceChildren(el('form', { onsubmit: e => {
        e.preventDefault(); const v = number(answer.value); if (!Number.isFinite(v)) { note.textContent = 'Type a number first.'; return; }
        const ok = Math.abs(v - p.a) <= Math.max(Math.abs(p.a) * (p.tol ?? 0.01), 1e-9); note.textContent = ok ? 'Correct.' : 'Not yet. Try again, or open the working.'; if (ok) how.hidden = false;
      } }, el('label', { for: `p${i}` }, p.q), el('div', { class: 'ask' }, answer, p.unit ? el('span', {}, p.unit) : null, el('button', {}, 'Check'), el('button', { type: 'button', class: 'plain', onclick: () => { how.hidden = false; } }, 'Show the working'), el('button', { type: 'button', class: 'plain', onclick: fresh }, 'New numbers')), note, how));
    };
    fresh(); return box;
  };

  const list = (tag, items) => el(tag, {}, items.map(x => el('li', {}, x)));
  const panels = {
    Method: el('div', {}, el('p', {}, def.aim), el('h3', {}, 'You need'), el('ul', { class: 'needs' }, def.needs.map(x => el('li', {}, x))), el('h3', {}, 'The idea'), el('p', {}, def.idea), el('h3', {}, 'Steps'), list('ol', def.steps), el('h3', {}, 'Take care'), list('ul', def.care), el('button', { type: 'button', onclick: () => open('Observations') }, 'Take readings')),
    Observations: el('div', {}, count, el('form', { onsubmit: write }, el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', { class: 'no', scope: 'col' }, 'No.'), def.columns.map(c => el('th', { scope: 'col' }, unit(c))), el('th', { scope: 'col' }, el('span', { class: 'hide' }, 'Action')))), body))), said, plotBox),
    Result: resultBox,
    Viva: el('div', {}, def.viva.map(([q, a]) => el('details', {}, el('summary', {}, q), el('p', {}, a)))),
    ...(def.problems ? { Problems: el('ol', { class: 'problems' }, def.problems.map(problem)) } : {}),
  };
  const names = Object.keys(panels), tabs = names.map(n => el('button', { type: 'button', role: 'tab', id: `t-${n}`, 'aria-controls': `p-${n}`, onclick: () => open(n) }, n));
  for (const n of names) for (const [k, v] of [['id', `p-${n}`], ['role', 'tabpanel'], ['aria-labelledby', `t-${n}`], ['class', `panel ${panels[n].className}`]]) panels[n].setAttribute(k, v);
  function open(name) { names.forEach((n, i) => { panels[n].hidden = n !== name; tabs[i].setAttribute('aria-selected', n === name); tabs[i].tabIndex = n === name ? 0 : -1; }); }
  const bar = el('div', { role: 'tablist', 'aria-label': 'Pages of this practical', onkeydown: e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const n = names[(names.findIndex(q => panels[q].hidden === false) + d + names.length) % names.length]; open(n); tabs[names.indexOf(n)].focus(); } }, tabs);
  const again = el('button', { type: 'button', class: 'plain', onclick: () => {
    if (rows.length && !confirm('Start again with a new sample? This clears your table for this practical.')) return;
    seed = newSeed(); rows = []; solved = new Set(); s = start(def, seed); keep(); said.textContent = ''; table(); stage.draw();
  } }, 'Start again with a new sample');

  page.className = 'lab';
  page.replaceChildren(el('header', {}, el('a', { href: `#/${item.level}/${item.subject}` }, `Back to ${levelName(item.level)} ${item.subject}`), el('h1', {}, item.title)),
    el('div', { class: 'spread' }, el('section', { class: 'plainpage', 'aria-label': 'Apparatus' }, el('div', { class: 'scroll' }, stage.node), el('div', { class: 'controls' }, controls), again), el('section', { class: 'ruled', 'aria-label': 'Record' }, bar, el('div', { class: 'panels' }, Object.values(panels)))));
  open(rows.length ? 'Observations' : 'Method'); table(); keep();

  let last = performance.now();
  const frame = now => {
    if (me !== visit) return;
    let dt = Math.min(0.25, (now - last) / 1000); last = now;
    if (def.tick) { while (dt > 1e-4) { const step = Math.min(dt, 1 / 30); def.tick(s, step); dt -= step; } stage.draw(); }
    sync.forEach(f => f()); requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

async function route() {
  const me = ++visit, [a, b] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  if (a !== 'lab') { index(levels.includes(a) ? a : '10', subjects.includes(b) ? b : 'Physics'); return; }
  const item = catalog.find(x => x.id === b), back = item ? `#/${item.level}/${item.subject}` : '#/';
  const stop = text => { page.className = 'lab'; page.replaceChildren(el('p', { class: 'notice' }, text, ' ', el('a', { href: back }, 'Go back to the list'))); };
  if (!item) { stop('There is no practical at this address.'); return; }
  try {
    const def = (await import(`../labs/${item.file}.js`)).default.find(x => x.id === item.id);
    if (me !== visit) return;
    def ? lab(item, def) : stop(`"${item.title}" is not ready yet.`);
  } catch (e) { console.error(e); if (me === visit) stop(`"${item.title}" could not be opened.`); }
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();
