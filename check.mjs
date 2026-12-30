// Performs every experiment without a browser. `node check.mjs` checks all, `node check.mjs p11a c10` only those files.
// It fails when a lab is missing, a drawing breaks, or perfect readings don't lead to the right result.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { catalog } from './src/catalog.js';
import { kit, W, H } from './src/kit.js';
import { start, setControl, blocked, agrees, makeRow, repeats, lineOf, rng, number } from './src/engine.js';

// Test the same numeric input parser used for table readings and answers.
for (const [text, expected] of [
  ['1,000', 1000], ['1,275', 1275], ['1,275.5', 1275.5], ['+1,234,567', 1234567],
  ['2,5', 2.5], ['0,125', 0.125], ['−3.4', -3.4], [' −1,275 ', -1275], ['−1e−2', -0.01],
  [' ', NaN], ['1,23,456', NaN]
]) assert.equal(number(text), expected, text);

// A pretend canvas that refuses bad numbers and remembers where text was written.
function sheet() {
  let m = [1, 0, 0, 1, 0, 0], clip = 0;
  const stack = [], texts = [], p = { font: '17px x', textAlign: 'left' };
  const by = (a, b, c, d, e, f) => { const [A, B, C, D, E, F] = m; m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; };
  const size = () => +/([\d.]+)px/.exec(p.font)[1];
  const own = {
    save: () => stack.push([m, clip, { ...p }]),
    restore: () => { const [a, b, q] = stack.pop(); m = a; clip = b; Object.assign(p, q); },
    translate: (x, y) => by(1, 0, 0, 1, x, y), scale: (x, y) => by(x, 0, 0, y, 0, 0),
    rotate: a => by(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0), clip: () => { clip++; },
    measureText: t => ({ width: String(t).length * size() * 0.5 }),
    fillText: (t, x, y) => {
      if (/undefined|NaN|null|\[object/.test(t)) throw new Error(`text says "${t}"`);
      if (clip || !t.trim()) return;
      const w = t.length * size() * 0.48, h = size() * 0.75, x0 = p.textAlign === 'center' ? x - w / 2 : p.textAlign === 'right' ? x - w : x;
      const c = [[x0, y - h / 2], [x0 + w, y - h / 2], [x0, y + h / 2], [x0 + w, y + h / 2]].map(([a, b]) => [m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]]);
      texts.push({ t, px: size() * Math.hypot(m[0], m[1]), l: Math.min(...c.map(q => q[0])), r: Math.max(...c.map(q => q[0])), u: Math.min(...c.map(q => q[1])), d: Math.max(...c.map(q => q[1])) });
    },
  };
  const ctx = new Proxy({}, {
    set: (_, key, v) => { p[key] = v; return true; },
    get: (_, key) => (key in p ? p[key] : (...a) => {
      for (const v of a) if (v === undefined || (typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${String(key)}() was given ${v}`);
      return own[key]?.(...a);
    }),
  });
  return { ctx, texts };
}

function look(lab, s, strict) {
  const { ctx, texts } = sheet(), bad = [];
  lab.draw(kit(ctx), s);
  for (const a of texts) {
    if (a.l < -2 || a.r > W + 2 || a.u < -2 || a.d > H + 2) bad.push(`text "${a.t}" is off the page`);
    if (a.px < 13.5) bad.push(`text "${a.t}" is too small (${a.px.toFixed(1)}px, use 14 or more)`);
  }
  for (let i = 0; i < texts.length; i++) for (let j = 0; j < i; j++) {
    const a = texts[i], b = texts[j], w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.d, b.d) - Math.max(a.u, b.u);
    if (w > 0 && h > 0 && w * h > 0.25 * Math.min((a.r - a.l) * (a.d - a.u), (b.r - b.l) * (b.d - b.u))) bad.push(`text "${a.t}" covers "${b.t}"`);
  }
  if (!strict) return bad.filter(x => !x.includes('covers'));
  return bad;
}

const run = (lab, s, seconds) => { if (lab.tick) for (let i = 0; i < seconds * 30; i++) lab.tick(s, 1 / 30); };

function perform(lab, item) {
  const bad = new Set(), need = (ok, msg) => { if (!ok) bad.add(msg); };
  for (const f of ['aim', 'idea', 'why']) need(typeof lab[f] === 'string' && lab[f].length > 15, `${f} is missing`);
  for (const [f, n] of [['needs', 2], ['steps', 3], ['care', 1], ['viva', 3], ['columns', 2], ['controls', 1], ['trials', 1], ['results', 1]]) need(Array.isArray(lab[f]) && lab[f].length >= n, `${f} needs at least ${n}`);
  need(item.level !== 'JEE' || lab.problems?.length >= 3, 'JEE labs need 3 problems'); need(item.level !== 'Olympiad' || lab.problems?.length >= 2, 'Olympiad labs need 2 problems');
  if (bad.size) return [...bad];
  need(lab.columns.some(c => c.read), 'the student never takes a reading: one column needs read');
  need((lab.rows ?? 1) <= lab.trials.length, `trials has ${lab.trials.length} entries but rows asks for ${lab.rows}`);
  const known = new Set(lab.columns.map(c => c.key)); if (lab.graph) need(known.has(lab.graph.x) && known.has(lab.graph.y), 'graph uses an unknown column');
  const sliders = lab.controls.filter(c => c.key), buttons = lab.controls.filter(c => c.act);

  for (const seed of [1, 22, 333]) {
    let s = start(lab, seed); const rows = [];
    for (const c of sliders) need(c.options ? c.options.includes(s[c.key]) : s[c.key] >= c.min && s[c.key] <= c.max, `setup gives ${c.key} = ${s[c.key]}, outside its control`);
    look(lab, s, true).forEach(x => bad.add(`at the start: ${x}`));
    lab.trials.forEach((t, n) => {
      const where = `trial ${n + 1}`;
      for (const [key, v] of Object.entries(t.set ?? {})) {
        const c = sliders.find(q => q.key === key); if (!c) { bad.add(`${where}: no control called ${key}`); continue; }
        need(c.options ? c.options.includes(v) : v >= c.min - 1e-9 && v <= c.max + 1e-9 && Math.abs((v - c.min) / c.step - Math.round((v - c.min) / c.step)) < 1e-6, `${where}: ${key} = ${v} can't be set with its control`);
        setControl(lab, s, key, v);
      }
      for (const name of t.do ?? []) { const b = buttons.find(q => q.label === name); if (!b) { bad.add(`${where}: no button "${name}"`); continue; } need(!b.when || b.when(s), `${where}: button "${name}" is switched off`); b.act(s); run(lab, s, t.wait ?? 0); }
      if (!t.do) run(lab, s, t.wait ?? 0);
      look(lab, s, true).forEach(x => bad.add(`${where}: ${x}`));
      const stop = blocked(lab, s); if (stop) { bad.add(`${where}: can't take the reading: ${stop}`); return; }
      const typed = {};
      for (const c of lab.columns.filter(q => q.read)) { const v = c.read(s); typed[c.key] = v; need(c.pick ? c.pick.includes(v) : Number.isFinite(v), `${where}: ${c.key} reads ${v}`); need(c.pick || c.tol > 0, `${c.key} needs a tol`); need(agrees(c, v, v), `${where}: ${c.key} rejects its own value`); }
      const row = makeRow(lab, s, typed);
      for (const [key, v] of Object.entries(row)) need(v !== undefined && v !== null && !Number.isNaN(v), `${where}: column ${key} is ${v}`);
      need(!repeats(lab, rows, row), `${where} repeats an earlier row`); rows.push(row);
    });
    if (bad.size) continue;
    const line = lineOf(lab, rows);
    for (const q of lab.results) {
      if (q.pick) { need(q.pick.includes(q.answer(s, rows)), `"${q.ask}": the answer is not one of the choices`); continue; }
      const got = q.from(rows, line, s), real = q.true(s);
      need(Number.isFinite(got) && Number.isFinite(real), `"${q.ask}": from gives ${got}, true gives ${real}`);
      need(Math.abs(got - real) <= (q.tol ?? 0.05) * Math.max(Math.abs(real), 1e-12), `"${q.ask}": the table gives ${got}, but the true value is ${real} (seed ${seed})`);
    }
    for (const make of lab.problems ?? []) for (let i = 0; i < 20; i++) { const q = make(rng(seed * 100 + i)); need(typeof q.q === 'string' && !/NaN|undefined/.test(q.q + q.how) && Number.isFinite(q.a) && q.how, `a problem has no proper question, answer or working: ${q.q}`); }
    // Every control at both ends must still draw.
    for (const c of sliders) for (const v of c.options ?? [c.min, c.max]) {
      s = start(lab, seed); setControl(lab, s, c.key, v); buttons.forEach(b => { if (!b.when || b.when(s)) b.act(s); }); run(lab, s, 2);
      look(lab, s, false).forEach(x => bad.add(`${c.key} = ${v}: ${x}`));
    }
  }
  return [...bad];
}

const only = process.argv.slice(2), files = [...new Set(catalog.map(x => x.file))].filter(f => !only.length || only.includes(f));
for (const f of only) if (!files.includes(f)) { console.log(`no file called ${f} in the catalog`); process.exitCode = 1; }
let good = 0, missing = 0, failed = 0;
for (const f of files) {
  const items = catalog.filter(x => x.file === f), path = new URL(`./labs/${f}.js`, import.meta.url);
  let labs = [];
  if (existsSync(path)) try { labs = (await import(path)).default; } catch (e) { console.log(`${f}: won't load: ${e.message}`); failed++; }
  for (const lab of labs) if (!items.some(x => x.id === lab.id)) { console.log(`${lab.id}: not in the catalog`); failed++; }
  const none = [];
  for (const item of items) {
    const lab = labs.find(x => x.id === item.id); if (!lab) { none.push(item.id); continue; }
    let bad; try { bad = perform(lab, item); } catch (e) { bad = [`broke: ${e.message} ${(e.stack.split('\n').find(x => x.includes('/labs/')) ?? '').trim()}`]; }
    if (bad.length) { failed++; console.log(`${lab.id} ${item.title}`); bad.slice(0, 8).forEach(x => console.log(`   ${x}`)); } else good++;
  }
  if (none.length) { missing += none.length; console.log(`${f}: not written yet: ${none.join(' ')}`); }
}
console.log(`\n${good} work, ${failed} have problems, ${missing} not written yet`);
if (failed || missing) process.exitCode = 1;
