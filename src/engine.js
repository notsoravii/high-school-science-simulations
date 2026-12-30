// The rules of the lab: each student's hidden values, their table, the best line and the marking. No drawing here.

// r(min, max, step) picks a number, r([a, b, c]) picks an item.
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (min, max, step) => {
    if (Array.isArray(min)) return min[Math.floor(next() * min.length)];
    if (!step) return min + next() * (max - min);
    return +(min + Math.floor(next() * (Math.round((max - min) / step) + 1)) * step).toFixed(6);
  };
}

// Prefer thousands groups for 1,275 but keep a decimal comma for 2,5 and 0,125.
export function number(text) {
  const value = text.trim().replaceAll('−', '-');
  if (!value) return NaN;
  if (/^[+-]?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(value)) return Number(value.replaceAll(',', ''));
  return Number(value.replace(',', '.'));
}

export const round = (v, dp = 2) => +v.toFixed(dp);

// Best straight line y = mx + c through [x, y] points; 'origin' forces c = 0.
export function fit(points, through = 'line') {
  if (points.length < 2) return null;
  const sum = f => points.reduce((t, p) => t + f(p[0], p[1]), 0);
  if (through === 'origin') {
    const d = sum(x => x * x);
    return d ? { m: sum((x, y) => x * y) / d, c: 0 } : null;
  }
  const mx = sum(x => x) / points.length, my = sum((_, y) => y) / points.length, d = sum(x => (x - mx) ** 2);
  if (!d) return null;
  const m = sum((x, y) => (x - mx) * (y - my)) / d;
  return { m, c: my - m * mx };
}

export function start(lab, seed) {
  const r = rng(seed), s = lab.setup(r);
  s.r = r;
  return s;
}

export function setControl(lab, s, key, value) {
  s[key] = value;
  lab.change?.(s, key);
}

// What the instruments really show now. A string means "not yet", and tells the student why.
export function blocked(lab, s) {
  for (const c of lab.columns) {
    const ok = c.when ? c.when(s) : true;
    if (ok !== true) return ok || 'Finish this step before you take the reading.';
  }
  return null;
}

export const agrees = (col, typed, truth) =>
  col.pick ? typed === truth : Number.isFinite(typed) && Math.abs(typed - truth) <= (col.tol ?? 0) + 1e-9;

export function makeRow(lab, s, typed) {
  const row = {};
  for (const c of lab.columns) row[c.key] = c.from ? c.from(s) : c.calc ? c.calc(row, s) : typed[c.key];
  return row;
}

export const repeats = (lab, rows, row) =>
  !!lab.unique && rows.some(old => lab.columns.filter(c => c.from).every(c => old[c.key] === row[c.key]));

export function lineOf(lab, rows) {
  const g = lab.graph;
  return g && (g.fit === 'line' || g.fit === 'origin') ? fit(rows.map(r => [r[g.x], r[g.y]]), g.fit) : null;
}
