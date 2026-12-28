/* Models whose folds come as exact lines: the printer and poster paper plans. Lengths are in inches, the middle of the paper is 0,0.
   A move is [kind, numbers..., parts]: v fold towards you and m away (point on the line, direction of the side that moves), i inside reverse fold,
   c crease only, t turn over, r turn round, x cut off, k slit. parts: when only some layers move, their outlines on the open sheet. */
(function (root) {
'use strict';
const { Origami, ap, inv, mul, spin, inside, mean } = root.Fold, S45 = Math.SQRT1_2;
const INK = { k: '#1d1a24', w: '#fffdf8', r: '#e0342b', y: '#ffcf2a', g: '#3fa34d', b: '#2a7de1', o: '#f58a1f', p: '#f7a1b8', n: '#8a5a3b', v: '#8e5bd0', a: '#a9b0ba', c: '#2fbcd8', t: '#d9b48a', d: '#4a4f59', l: '#a6dd6a', m: '#e4007c', e: '#f4efe6', s: '#7a3b1d', K: 'rgba(255,120,140,.6)' }, PAPER = { ...INK, w: '#f3efe7', k: '#26252b', r: '#d8352b', g: '#43a052', y: '#f7c92f' };
const col = (c, T = INK) => T[c] || c || T.w;
/* where the paper for a model is cut from: how far the whole sheet reaches past it to the right and below, and how it is folded first */
function prep(o, k, d) {
  const [w, h, kind] = [d.w, d.h, d.from], L = (x, y, nx, ny) => [[x * k, y * k], [(x - ny) * k, (y + nx) * k]], fold = (x, y, nx, ny) => { const [A, B] = L(x, y, nx, ny); o.fold(A, B, { move: [A[0] + nx * .02, A[1] + ny * .02], all: true }); }, cut = (x, y, nx, ny) => { const [A, B] = L(x, y, nx, ny); o.cut(A, B, { move: [A[0] + nx * .02, A[1] + ny * .02] }); };
  if (kind === 'square') { fold(0, 0, S45, S45); cut(0, -h / 2, 0, -1); o.unfold(); if (d.turn) o.rotate(45); return; }
  const [ex, ey] = d.past; if (d.crease) { if (ex) { fold(w / 2, 0, 1, 0); o.unfold(); } if (ey) { fold(0, -h / 2, 0, -1); o.unfold(); } } if (ex) cut(w / 2, 0, 1, 0); if (ey) cut(0, -h / 2, 0, -1);
}
root.sheetModel = function (p) {
  const d = p.z; return { id: 's-' + p.n, n: p.s.length, kind: 'sheets', cat: p.c, name: p.name, level: root.Library ? root.Library.LEVEL[p.lv] : p.lv, about: p.d, facts: 'You need: ' + p.paper + '.', plan: p, up: 'white', paper: root.pairPaper(col(d.a, PAPER), col(d.b, PAPER)), make() {
    const past = d.from ? d.past : [0, 0], W = d.w + past[0], H = d.h + past[1], k = 1 / Math.max(d.w, d.h), first = d.from && d.turn ? 1 : 0, own = d.turn ? 45 : 0;
    /* the sheet as it is drawn on: main sheet on the left, small extra pieces in a column beside it */
    const X = d.extra || [], bx = X.map(e => { const x = e.p.map(q => q[0]), y = e.p.map(q => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; }), cw = X.length ? Math.max(...bx.map(b => b[2] - b[0])) + .3 : 0; let cols = 1, need = 0; if (X.length) { const tot = bx.reduce((s, b) => s + b[3] - b[1] + .3, 0); cols = Math.max(1, Math.ceil(tot / Math.max(H, 4))); need = cw * cols; }
    const tw = (W + need) * k, th = Math.max(H, ...bx.map(b => b[3] - b[1] + .3)) * k, cx = (-need / 2) * k, S0 = [k, 0, 0, k, cx - past[0] / 2 * k, past[1] / 2 * k], pieces = [{ poly: [[-d.w / 2, -d.h / 2 - past[1]], [d.w / 2 + past[0], -d.h / 2 - past[1]], [d.w / 2 + past[0], d.h / 2], [-d.w / 2, d.h / 2]].map(q => ap(S0, q)), T: null }];
    const toTable = mul([k, 0, 0, k, 0, 0], inv(S0)), start = own && !d.from ? mul(spin(45), toTable) : toTable; pieces[0].T = start; let x = -tw / 2 + W * k + cw * k / 2, y = th / 2; const cs = [[root.pairPaper ? null : null, null]]; void cs;
    X.forEach((e, i) => { const b = bx[i], hh = (b[3] - b[1] + .3) * k; if (y - hh < -th / 2 - 1e-6) { y = th / 2; x += cw * k; } const dx = x - (b[0] + b[2]) / 2 * k, dy = y - hh / 2 - (b[1] + b[3]) / 2 * k; y -= hh; pieces.push({ poly: e.p.map(q => [q[0] * k + dx, q[1] * k + dy]), T: [1, 0, 0, 1, -dx, -dy], wait: true }); });
    const o = new Origami({ w: tw, h: th, pieces }); if (X.length) o.colors = [[this.paper, pieces[0].poly, false], ...X.map((e, i) => [root.pairPaper(col(e.c, PAPER), col(e.c, PAPER)), pieces[i + 1].poly, true])];
    /* outlines on the open sheet, given for the model's own paper */
    const R = own ? spin(-45) : [1, 0, 0, 1, 0, 0], onSheet = q => ap(S0, ap(R, q)), test = P => { const Q = P.map(p => p.map(onSheet)); return m => Q.some(q => inside(q, m, 1e-7) || inside([...q].reverse(), m, 1e-7)); };
    const step = (text, f) => { o.step('', '', f); const st = o.steps[o.steps.length - 1]; st.text = text; if (!st.phases.length) { const a = o.states.length - 1; st.phases.push({ kind: 'hold', a, b: a }); o.phases.push(st.phases[0]); } };
    p.s.forEach((text, i) => { const m = d.mv[i]; step(text, () => { if (m === 'prep') return prep(o, k, d); if (m === 'done') return finish(); if (!m) return; for (const [op, ...v] of m) {
      const parts = Array.isArray(v[v.length - 1]) ? test(v.pop()) : null; if (op === 't') o.turn(0); else if (op === 'r') o.rotate(v[0]); else if ('vmc'.includes(op)) { const [px, py, nx, ny] = v, A = [px * k, py * k], B = [A[0] - ny, A[1] + nx]; o.fold(A, B, { move: [A[0] + nx * .01, A[1] + ny * .01], all: true, behind: op === 'm', sheet: parts }); if (op === 'c') o.unfold(); }
      else if (op === 'i') { const [px, py, nx, ny, tx, ty, again] = v, A = [px * k, py * k], q = [...o.phases].reverse().find(p => p.kind === 'reverse'), was = f => { let i = f.id; while (i !== undefined) { if (q.ids.tf.has(i) || q.ids.tb.has(i)) return true; i = o.parent.get(i); } return false; }; o.reverse(A, [A[0] - ny, A[1] + nx], { tip: [tx * k, ty * k], sets: again ? was : true }); } else if (op === 'x') { const [px, py, nx, ny] = v, A = [px * k, py * k]; o.cut(A, [A[0] - ny, A[1] + nx], { move: [A[0] + nx * .01, A[1] + ny * .01] }); } else if (op === 'k') o.slit([v[0] * k, v[1] * k], [v[2] * k, v[3] * k], { only: parts ? f => parts(mean(f.poly)) : null }); } }); });
    function finish() { const on = [], add = () => { X.forEach((e, i) => { const S = o.cur, top = Math.max(...S.filter(f => !f.gone).map(f => f.z)), bot = Math.min(...S.filter(f => !f.gone).map(f => f.z)), a = o.states.length - 1, ids = new Set(S.filter(f => f.piece === i + 1).map(f => f.id)), b = o.put(S.map(f => ids.has(f.id) ? { ...f, gone: false, z: e.u ? bot - 1 : top + 1 } : { ...f })), last = o.phases[o.phases.length - 1]; if (last && last.kind === 'copy' && last.b === a) { last.b = b; last.plates.push(ids); } else o.phases.push({ kind: 'copy', a, b, plates: [ids] }); }); }; if (X.length) add(); for (const m of d.ink || []) on.push({ c: m[0] === '' ? null : col(m[0]), w: m[1] * k, p: m[2].map(q => [q[0] * k, q[1] * k]) }); if (on.length) o.ink(on); }
    return o; } };
};
})(typeof window === 'undefined' ? globalThis : window);
