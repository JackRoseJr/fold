/* Paper geometry. A model is a list of folds made on a real sheet: every face of the paper keeps its shape and only turns over a line,
   so a fold that would tear the paper or push it through itself is reported by check().
   Sheet coordinates: the paper lying flat before the first fold, side length 1. Table coordinates: where it lies now. Side A is the side that faces up at the start. */
(function (root) {
'use strict';
const add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], crs = (a, b) => a[0] * b[1] - a[1] * b[0];
const len = a => Math.hypot(a[0], a[1]), sc = (a, s) => [a[0] * s, a[1] * s], unit = a => sc(a, 1 / len(a)), mix = (a, b, t) => a + (b - a) * t;
/* a placement on the table: [a,b,c,d,e,f] sends x,y to ax+cy+e, bx+dy+f */
const ID = [1, 0, 0, 1, 0, 0];
const ap = (M, p) => [M[0] * p[0] + M[2] * p[1] + M[4], M[1] * p[0] + M[3] * p[1] + M[5]];
const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
const inv = M => { const d = M[0] * M[3] - M[1] * M[2], a = M[3] / d, b = -M[1] / d, c = -M[2] / d, e = M[0] / d; return [a, b, c, e, -(a * M[4] + c * M[5]), -(b * M[4] + e * M[5])]; };
const det = M => M[0] * M[3] - M[1] * M[2];
const refl = (P, Q) => { const u = unit(sub(Q, P)), a = u[0] * u[0] - u[1] * u[1], b = 2 * u[0] * u[1]; return [a, b, b, -a, P[0] - a * P[0] - b * P[1], P[1] - b * P[0] + a * P[1]]; };
const spin = (deg, c = [0, 0]) => { const t = deg * Math.PI / 180, k = Math.cos(t), s = Math.sin(t); return [k, s, -s, k, c[0] - k * c[0] + s * c[1], c[1] - s * c[0] - k * c[1]]; };
const same = (A, B) => A.every((v, i) => Math.abs(v - B[i]) < 1e-5);

const area = P => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += crs(P[j], P[i]); return s / 2; };
const mean = P => sc(P.reduce(add, [0, 0]), 1 / P.length);
/* cut a convex shape by the line through p with normal n: [the part on the n side, the other part] */
function split(poly, p, n, eps = 1e-6) {
  const d = poly.map(q => dot(sub(q, p), n)); if (Math.max(...d) < eps) return [null, poly]; if (Math.min(...d) > -eps) return [poly, null];
  const A = [], B = [];
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length, a = d[i], b = d[j]; if (a >= -eps) A.push(poly[i]); if (a <= eps) B.push(poly[i]);
    if ((a > eps && b < -eps) || (a < -eps && b > eps)) { const t = a / (a - b), q = [mix(poly[i][0], poly[j][0], t), mix(poly[i][1], poly[j][1], t)]; A.push(q); B.push(q); }
  }
  const ok = P => P.length > 2 && Math.abs(area(P)) > 1e-8 ? P : null; return [ok(A), ok(B)];
}
const inside = (P, q, eps = 1e-6) => { const s = Math.sign(area(P)); for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], e = sub(b, a), l = len(e); if (l > 1e-9 && s * crs(e, sub(q, a)) / l < -eps) return false; } return true; };
/* the edges two faces have in common, on the sheet */
function shared(A, B) {
  const out = [];
  for (let i = 0; i < A.length; i++) {
    const a = A[i], b = A[(i + 1) % A.length], e = sub(b, a), l = len(e); if (l < 1e-6) continue; const u = sc(e, 1 / l);
    for (let j = 0; j < B.length; j++) {
      const c = B[j], d = B[(j + 1) % B.length], v = sub(c, a), w = sub(d, a); if (Math.abs(crs(u, v)) > 2e-6 || Math.abs(crs(u, w)) > 2e-6) continue;
      const s = dot(u, v), t = dot(u, w), lo = Math.max(0, Math.min(s, t)), hi = Math.min(l, Math.max(s, t)); if (hi - lo > 2e-5) out.push([add(a, sc(u, lo)), add(a, sc(u, hi))]);
    }
  }
  return out;
}
/* the edges where two faces are really joined: they belong to the same piece of paper and no scissors went along there */
const joined = (f, A, g, B) => { if ((f.piece || 0) !== (g.piece || 0)) return []; const L = shared(A, B); return f.s && f.s.length && L.length ? L.filter(e => { const m = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2]; return !f.s.some(c => segDist(m, c[0], c[1]) < 2e-5); }) : L; };
const boxOf = P => { let a = 9, b = 9, c = -9, d = -9; for (const p of P) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } return [a, b, c, d]; };
function neighbours(F) {
  if (F.adj) return F.adj; const out = [], bx = F.map(f => boxOf(f.poly));
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) { const a = bx[i], b = bx[j]; if (a[0] > b[2] + 1e-5 || b[0] > a[2] + 1e-5 || a[1] > b[3] + 1e-5 || b[1] > a[3] + 1e-5) continue; for (const seg of joined(F[i], F[i].poly, F[j], F[j].poly)) out.push({ i, j, seg }); }
  Object.defineProperty(F, 'adj', { value: out }); return out;
}
const onLine = (seg, P, n) => Math.abs(dot(sub(seg[0], P), n)) < 2e-5 && Math.abs(dot(sub(seg[1], P), n)) < 2e-5;
function segDist(q, a, b) { const e = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(q, a), e) / dot(e, e))); return Math.hypot(q[0] - a[0] - e[0] * t, q[1] - a[1] - e[1] * t); }

let uid = 1;
class Origami {
  constructor(o = {}) {
    const w = (o.w || 1) / 2, h = (o.h || 1) / 2; this.w = w * 2; this.h = h * 2; this.o = o;
    /* a model can start from several pieces: each has its own shape on the sheet and its own place on the table */
    const F = o.pieces ? o.pieces.flatMap((p, i) => (p.parts || [p.poly]).map((q, j) => ({ id: uid++, poly: q, T: p.T || ID, z: (p.z ?? i) + j * .001, piece: i, ...(p.wait ? { gone: true } : {}) }))) : [{ id: uid++, poly: o.poly || [[-w, -h], [w, -h], [w, h], [-w, h]], T: spin(o.turn || 0), z: 0 }];
    this.slits = []; F.forEach(f => f.s = this.slits); this.states = [F]; this.phases = []; this.steps = []; this.creases = []; this.open = []; this.parent = new Map();
  }
  get cur() { return this.states[this.states.length - 1]; }
  put(F) { const Z = [...new Set(F.map(f => f.z))].sort((a, b) => a - b), m = new Map(Z.map((z, i) => [z, i])); F.forEach(f => f.z = m.get(f.z)); this.states.push(F); return this.states.length - 1; }
  child(f, o) { const g = { ...f, ...o, id: uid++ }; this.parent.set(g.id, f.id); return g; }
  step(say, hint, fn, o = {}) { const n = this.phases.length; fn(this); this.steps.push({ say, hint, phases: this.phases.slice(n), ...o }); }
  /* the layer at a point, counted from the top. The point is nudged so that it never sits exactly on a crease */
  at(x, y, n = 0, F = this.cur) { x += .0013; y += .0009; const L = F.filter(f => !f.gone && inside(f.poly.map(p => ap(f.T, p)), [x, y], -1e-6)).sort((a, b) => b.z - a.z); if (n < 0) n += L.length; if (!L[n]) throw Error(`no layer ${n} at ${x.toFixed(3)},${y.toFixed(3)} (${L.length} there)`); return L[n]; }

  /* fold along the line P-Q. o.move: a point on the part that moves. Which layers: o.all, or o.pick = [[x,y,layer from the top]...].
     Whatever is joined to a picked layer on the moving side goes with it, as real paper would. o.behind folds away from you */
  fold(P, Q, o = {}) {
    if (Math.hypot(Q[0] - P[0], Q[1] - P[1]) < 1e-9) throw Error('fold line has no length'); const S = this.cur, u = unit(sub(Q, P)); let n = [-u[1], u[0]]; const mv0 = o.move || (o.corner ? o.corner.p : o.pick[0]); if (dot(sub(mv0, P), n) < 0) n = sc(n, -1);
    const items = S.map(f => { if (f.gone) return { f, mv: null, st: f.poly }; const M = inv(f.T), [mv, st] = split(f.poly, ap(M, P), [M[0] * n[0] + M[2] * n[1], M[1] * n[0] + M[3] * n[1]]); return { f, mv, st }; });
    let sel = items.filter(it => it.mv);
    if (!o.all) {
      const at = o.corner && (() => { const L = sel.filter(it => inside(it.mv.map(p => ap(it.f.T, p)), o.corner.p, 2e-5)), Z = [...new Set(L.map(it => it.f.z))].sort((a, b) => b - a), out = L.filter(it => o.corner.k.includes(Z.indexOf(it.f.z))); if (out.length < 1 || Z.length <= Math.max(...o.corner.k)) throw Error(`fold: only ${Z.length} layers at that corner`); return out; })();
      const seeds = new Set(at || (o.seed ? sel.filter(it => o.seed(it.f, mean(it.mv.map(p => ap(it.f.T, p))))) : o.pick.map(([x, y, k = 0]) => { x += .0013; y += .0009; const L = sel.filter(it => inside(it.mv.map(p => ap(it.f.T, p)), [x, y], -1e-6)).sort((a, b) => b.f.z - a.f.z); if (!L[k]) throw Error(`fold: no layer ${k} at ${x.toFixed(3)},${y.toFixed(3)}`); return L[k]; })));
      const todo = [...seeds]; while (todo.length) { const a = todo.pop(); for (const b of sel) if (!seeds.has(b)) for (const g of joined(a.f, a.mv, b.f, b.mv)) if (!onLine(g.map(p => ap(a.f.T, p)), P, n)) { seeds.add(b); todo.push(b); break; } }
      sel = sel.filter(it => seeds.has(it));
    } else { if (o.test) sel = sel.filter(it => o.test(it.f)); if (o.sheet) sel = sel.filter(it => o.sheet(mean(it.mv))); if (o.pieceAt) { const id = this.pieceNear(...o.pieceAt); sel = sel.filter(it => it.f.piece === id); } if (o.where) sel = sel.filter(it => o.where(mean(it.mv.map(p => ap(it.f.T, p))))); }
    if (!sel.length) throw Error('nothing to fold there');
    const R = refl(P, Q), zs = sel.map(it => it.f.z), hi = Math.max(...zs), lo = Math.min(...zs), top = Math.max(...S.map(f => f.z)), bot = Math.min(...S.map(f => f.z)), dir = o.behind ? -1 : 1;
    const mvIds = new Set(), F = [], a = this.states.length - 1; let far = null, fd = 0; const ext = [];
    let zr = null; if (o.under) zr = this.at(...o.under).z; if (o.over) zr = this.at(...o.over).z + 1;
    for (const it of items) {
      if (!sel.includes(it)) { F.push({ ...it.f }); continue; }
      const f = it.f, z = zr != null ? zr - .5 + .4 * ((hi - f.z) / (hi - lo + 1) + (f.z > zr - .5 ? 1 : 0)) / 2 : dir > 0 ? top + 1 + hi - f.z : bot - 1 - (f.z - lo);
      if (it.st) { F.push(this.child(f, { poly: it.st })); const c = it.mv.filter(p => Math.abs(dot(sub(ap(f.T, p), P), n)) < 1e-5); if (c.length > 1) this.creases.push({ seg: [c[0], c[c.length - 1]], ph: this.phases.length, s: dir * Math.sign(det(f.T)) }); }
      const g = this.child(f, { poly: it.mv, T: mul(R, f.T), z }); F.push(g); mvIds.add(g.id);
      for (const p of it.mv) { const q = ap(f.T, p), d = dot(sub(q, P), n); if (d > fd + 1e-6) { fd = d; far = q; } if (d < 1e-5) ext.push(dot(sub(q, P), u)); }
    }
    const b = this.put(F), B = this.states[b], stIds = new Set();
    for (const { i, j, seg } of neighbours(B)) { const I = mvIds.has(B[i].id), J = mvIds.has(B[j].id); if (I !== J && onLine(seg.map(p => ap(B[I ? j : i].T, p)), P, n)) stIds.add(B[I ? j : i].id); }
    const e0 = Math.min(...ext), e1 = Math.max(...ext); if (o.tip) far = o.tip;
    /* the soft bend may only spill over to the still side where no other layer lies on top of it */
    const lowZ = Math.max(...B.filter(f => stIds.has(f.id)).map(f => f.z)), pinned = B.some(f => !mvIds.has(f.id) && !stIds.has(f.id) && (f.z - lowZ) * dir > 0 && f.poly.some(p => { const q = sub(ap(f.T, p), P), s = dot(q, n), l = dot(q, u); return s > -.06 && s < .02 && l > e0 - .02 && l < e1 + .02; }));
    this.open.push(this.phases.length); this.phases.push({ kind: 'fold', a, b, at: b, P, u, n, dir, mv: mvIds, st: stIds, reach: fd, e0, e1, pinned, line: [add(P, sc(u, e0)), add(P, sc(u, e1))], tip: far, to: ap(R, far) });
    return this;
  }
  /* bring point A to point B */
  bring(A, B, o = {}) { const m = sc(add(A, B), .5), d = sub(B, A), t = [-d[1], d[0]]; return this.fold(m, add(m, t), { move: A, all: !o.pick, tip: A, ...o }); }
  /* open the last fold again; the crease stays */
  unfold() {
    const p = this.phases[this.open.pop()], now = this.states.length - 1, A = new Map(this.states[p.a].map(f => [f.id, f])), F = this.cur.map(f => { let i = f.id; while (!A.has(i)) i = this.parent.get(i); const g = A.get(i); return { ...f, T: g.T, z: g.z }; });
    const a = this.put(F); this.phases.push({ ...p, a, b: now, rev: true }); return this;
  }
  crease(A, B, o) { return this.bring(A, B, o).unfold(); }
  /* turn the model over, left to right */
  turn(at) {
    const F = this.cur, bx = boxOf(F.filter(f => !f.gone).flatMap(f => f.poly.map(p => ap(f.T, p)))), cx = at ?? (bx[0] + bx[2]) / 2, M = [-1, 0, 0, 1, 2 * cx, 0], a = this.states.length - 1;
    /* pieces that still wait beside the table stay as they are */
    const b = this.put(F.map(f => f.gone ? { ...f, z: -f.z } : { ...f, T: mul(M, f.T), z: -f.z })); this.phases.push({ kind: 'turn', a, b, cx, half: Math.max(bx[2] - cx, cx - bx[0]) }); return this;
  }
  rotate(deg) { const F = this.cur, a = this.states.length - 1, b = this.put(F.map(f => f.gone ? { ...f } : { ...f, T: mul(spin(deg), f.T) })); this.phases.push({ kind: 'rot', a, b, deg }); return this; }
  /* pen marks, given on the table: outlines to fill (w 0) or lines w thick, each in its own colour. A short form: ['dot', x, y, r] */
  ink(list) { const a = this.states.length - 1, el = (x, y, f) => Array.from({ length: 30 }, (_, i) => { const q = f(i / 15 * Math.PI); return [x + q[0], y + q[1]]; }), bow = (a, b, c) => Array.from({ length: 15 }, (_, i) => { const t = i / 14, u = 1 - t; return [0, 1].map(q => u * u * a[q] + 2 * u * t * b[q] + t * t * c[q]); });
    this.phases.push({ kind: 'ink', a, b: a, ink: list.map(m => { if (!Array.isArray(m)) return m; const [k, x, y, ...r] = m, w = .0088, c = Math.cos, s = Math.sin; if (k === 'line') return { c: null, w, p: [[x, y], [r[0], r[1]]] }; if (k === 'curve') return { c: null, w, p: bow([x, y], [r[0], r[1]], [r[2], r[3]]) }; const R = r[0]; return { c: null, w: 0, p: el(x, y, k === 'nose' ? A => [R * 1.25 * c(A), R * .85 * s(A) - R * .25 * c(2 * A)] : k === 'eye' ? A => [R * .62 * c(A), R * 1.15 * s(A)] : A => [R * c(A), R * s(A)]) }; }) }); return this; }

  /* a fold where several parts move at once (squash, petal, reverse fold). Cuts are new creases; each plate is a part that keeps its shape
     and lands where its mirror lines put it. How it gets there is worked out by the paper solver in tools/bake.js */
  plan(o) {
    let F = this.cur.map(f => ({ ...f })); const bars = (o.bars || []).map(b => [...b]);
    const find = (x, y, k = 0) => this.at(x, y, k, F);
    for (const cut of o.cuts || []) {
      const [P, Q, ...picks] = cut; if (!cut.open) bars.push([P, Q]); const u = unit(sub(Q, P)), n = [-u[1], u[0]];
      for (const k of picks[0] === 'all' ? F.slice() : picks) { const f = picks[0] === 'all' ? k : find(...k), M = inv(f.T), [A, B] = split(f.poly, ap(M, P), [M[0] * n[0] + M[2] * n[1], M[1] * n[0] + M[3] * n[1]]); if (!A || !B) continue; const c = A.filter(p => Math.abs(dot(sub(ap(f.T, p), P), n)) < 1e-5); this.creases.push({ seg: [c[0], c[c.length - 1]], ph: this.phases.length, s: 0 }); F = F.filter(g => g !== f); F.push(this.child(f, { poly: A }), this.child(f, { poly: B })); }
    }
    const N = neighbours(F), bar = seg => bars.some(([P, Q, part]) => { const u = unit(sub(Q, P)); if (!onLine(seg, P, [-u[1], u[0]])) return false; if (!part) return true; /* only this stretch of the line */ const t = dot(sub(sc(add(...seg), .5), P), u); return t > -1e-4 && t < len(sub(Q, P)) + 1e-4; });
    const grow = L => { const S = new Set(L), todo = [...S]; while (todo.length) { const f = todo.pop(), i = F.indexOf(f); for (const e of N) if (e.i === i || e.j === i) { const g = F[e.i === i ? e.j : e.i]; if (!S.has(g) && !g.gone && same(g.T, f.T) && !bar(e.seg.map(p => ap(f.T, p)))) { S.add(g); todo.push(g); } } } return [...S]; };
    const a = this.put(F), plates = o.plates.map(p => ({ faces: p.where ? F.filter(f => !f.gone && p.where(f, mean(f.poly.map(q => ap(f.T, q))))) : grow(p.pick.map(k => find(...k))), R: (p.refl || []).reduce((M, l) => mul(l.length === 6 ? l : refl(...l), M), ID), ...p })), soft = (o.soft || []).map(k => k.above ? { faces: F.filter(f => f.z >= find(...k.above).z - 1e-9 && k.where(mean(f.poly.map(p => ap(f.T, p))))), R: ID, soft: true } : ({ faces: grow((Array.isArray(k[0]) ? k : [k]).map(q => find(...q))), R: ID, soft: true }));
    return { a, F, plates, soft };
  }
  refold(o) {
    const { a, F, plates, soft } = this.plan(o); let top = Math.max(...F.map(f => f.z)); const where = new Map();
    plates.forEach((p, k) => { const L = [...p.faces].sort((x, y) => det(p.R) > 0 ? x.z - y.z : y.z - x.z), ref = p.under ? this.at(...p.under, F).z - .5 : p.over ? this.at(...p.over, F).z + .5 : null; L.forEach((f, i) => { if (where.has(f)) throw Error('face in two plates'); where.set(f, { T: mul(p.R, f.T), z: p.z ? p.z(f, F) : ref == null ? ++top : ref + (k * 40 + i) * 1e-4 }); }); });
    const b = this.put(F.map(f => where.has(f) ? { ...f, ...where.get(f) } : { ...f }));
    this.open.push(this.phases.length); this.phases.push({ kind: 'sim', a, b, at: a, plates: [...plates, ...soft].map(p => ({ ids: new Set(p.faces.map(f => f.id)), R: p.R, soft: !!p.soft, moves: !p.soft })), opt: o.sim || {}, line: o.line, lines: o.lines, tip: o.tip, to: o.to, arrows: o.arrows }); return this;
  }
  /* go from the shape it has now to the shape another folded copy of the same sheet has, all in one movement. keep: a point on the sheet that stays where it is */
  morph(G, o = {}) {
    const clip = (P, C) => {  if (area(C) < 0) C = [...C].reverse(); for (let i = 0; P && i < C.length; i++) { const a = C[i], e = sub(C[(i + 1) % C.length], a); if (len(e) < 1e-9) continue; P = split(P, a, unit([-e[1], e[0]]))[0]; } return P; }, N = [], tar = new Map(), W = o.place || ID; for (const f of this.cur) for (const g of G) { const P = clip(f.poly, g.poly); if (!P || Math.abs(area(P)) < 1e-7) continue; const h = this.child(f, { poly: P }); N.push(h); tar.set(h.id, { T: mul(W, g.T), z: g.z }); }
    const a = this.put(N), R = f => mul(tar.get(f.id).T, inv(f.T)), groups = [], hullArea = L => { const P = L.flatMap(f => f.poly.map(p => ap(f.T, p))).sort((x, y) => x[0] - y[0] || x[1] - y[1]), h = Q => { const o = []; for (const p of Q) { while (o.length > 1 && crs(sub(o[o.length - 1], o[o.length - 2]), sub(p, o[o.length - 2])) <= 1e-9) o.pop(); o.push(p); } o.pop(); return o; }; return Math.abs(area(h(P).concat(h([...P].reverse())))); }, sum = L => L.reduce((s, f) => s + Math.abs(area(f.poly)), 0);
    for (const f of N) groups.push([f]); for (let go = true; go;) { go = false; for (let i = 0; i < groups.length && !go; i++) for (let j = i + 1; j < groups.length && !go; j++) { const A = groups[i], B = groups[j]; if (!same(A[0].T, B[0].T) || !same(R(A[0]), R(B[0])) || !A.some(x => B.some(y => shared(x.poly, y.poly).length))) continue; const U = [...A, ...B]; if (hullArea(U) > sum(U) + 1e-6) continue; groups[i] = U; groups.splice(j, 1); go = true; } }
    const b = this.put(N.map(f => ({ ...f, ...tar.get(f.id) }))); this.open.push(this.phases.length); this.phases.push({ kind: 'sim', a, b, at: a, plates: groups.map(L => ({ ids: new Set(L.map(f => f.id)), R: R(L[0]), soft: false, moves: true })), opt: o.sim || {}, lines: o.lines, line: o.line, arrows: o.arrows, tip: o.tip, to: o.to }); return this;
  }
  /* the last step of a model that stands up: parts swing to the angles given, and it stays in three dimensions */
  pose(o) {
    const { a, plates, soft } = this.plan(o);
    this.phases.push({ kind: 'sim', pose: true, a, b: a, plates: [...plates, ...soft].map(p => ({ ids: new Set(p.faces.map(f => f.id)), R: ID, soft: !!p.soft, moves: true, curl: p.curl, axis: p.axis })), opt: o.sim || {}, hinge: o.hinge, stand: o.stand, span: o.span, line: o.line, lines: o.lines, tip: o.tip, to: o.to, arrows: o.arrows, part: o.part || 0 }); return this;
  }
  /* the next part of the last pose */
  poseOn(span) { const p = this.phases[this.phases.length - 1]; this.phases.push({ ...p, span, i: undefined }); return this; }
  /* a hole with straight sides, cut through the layers there */
  hole(P, o = {}) { const F = [], off = new Set(), C = mean(P); for (const f of this.cur) { if (f.gone || (o.ids && !o.ids.has(f.id))) { F.push({ ...f }); continue; } let In = f.poly; const out = [], M = inv(f.T); for (let i = 0; In && i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], u = unit(sub(b, a)); let n = [-u[1], u[0]]; if (dot(sub(C, a), n) < 0) n = sc(n, -1); const [x, y] = split(In, ap(M, a), [M[0] * n[0] + M[2] * n[1], M[1] * n[0] + M[3] * n[1]]); if (y) out.push(y); In = x; } if (!In) { F.push({ ...f }); continue; } for (const y of out) F.push(this.child(f, { poly: y })); const g = this.child(f, { poly: In }); F.push(g); off.add(g.id); }
    const a = this.put(F), b = this.put(F.map(f => off.has(f.id) ? { ...f, gone: true } : { ...f })), u = unit(sub(P[1], P[0])); this.phases.push({ kind: 'cut', a, b, off, n: [0, -1], u, dir: 1, line: [P[0], P[1]], ring: P }); return this; }
  /* scissors along an outline: many pieces with straight sides fall away at once. draw: the line of the cut */
  holes(L, o = {}) { const n0 = this.phases.length, s0 = this.states.length - 1, off = new Set(); for (const P of L) this.hole(P, o); for (const p of this.phases.splice(n0)) p.off.forEach(i => off.add(i)); const F = this.cur, a = this.put(F.map(f => off.has(f.id) ? { ...f, gone: false } : { ...f })), b = this.put(F.map(f => ({ ...f }))); void s0; this.phases.push({ kind: 'cut', a, b, off, n: [0, -1], u: [1, 0], dir: 1, line: [L[0][0], L[0][1]], rings: o.draw || L }); return this; }
  /* new crease lines without folding: each [P, Q, point beside it] cuts only the face at that point */
  score(L) { const a0 = this.states.length - 1, { a } = this.plan({ cuts: L.map(([P, Q, m]) => [P, Q, [...m, 0]]), plates: [] }); this.phases.push({ kind: 'hold', a: a0, b: a, lines: L.map(l => [l[0], l[1]]) }); return this; }
  /* push or wrap the end of a flap over a line that crosses it: inside reverse fold, or outside reverse fold when the line leans the other way.
     o.tip: a point on the part that turns. o.half: how many of the layers there belong to the front (default: half of them) */
  reverse(P, Q, o) {
    if (o.gap === undefined) { let best = null; const keep = [this.states.length, this.phases.length, this.creases.length]; for (const gap of [.5, .02, .98]) { this.reverse(P, Q, { ...o, gap }); const n = check(this.cur).length; this.states.length = keep[0]; this.phases.length = keep[1]; this.creases.length = keep[2]; if (!best || n < best[1]) best = [gap, n]; if (!n) break; } return this.reverse(P, Q, { ...o, gap: best[0] }); }
    const S = this.cur, u0 = unit(sub(Q, P)); let n = [-u0[1], u0[0]]; if (dot(sub(o.tip, P), n) < 0) n = sc(n, -1); const [tx, ty] = [o.tip[0] + .0013, o.tip[1] + .0009];
    const items = S.map(f => { if (f.gone) return { f, mv: null, st: f.poly }; const M = inv(f.T), [mv, st] = split(f.poly, ap(M, P), [M[0] * n[0] + M[2] * n[1], M[1] * n[0] + M[3] * n[1]]); return { f, mv, st }; }), can = items.filter(it => it.mv);
    const half_ = o.sets && (() => { const L = can.filter(it => o.sets === true || o.sets(it.f)).sort((a, b) => b.f.z - a.f.z); return [L.slice(0, L.length / 2), L.slice(L.length / 2)]; })();
    let at = half_ ? [half_[0][half_[0].length - 1], half_[1][0]] : can.filter(it => inside(it.mv.map(p => ap(it.f.T, p)), [tx, ty], -1e-6)).sort((a, b) => b.f.z - a.f.z); if (o.skip) at = at.slice(o.skip); if (o.take) at = at.slice(0, o.take); const k = o.half || at.length / 2; if (!at.length || k % 1) throw Error(`reverse fold: ${at.length} layers at the tip`);
    const zf = at[k - 1].f.z, zb = at[k].f.z, flood = (seed, ok) => { const G = new Set(seed), todo = [...seed]; while (todo.length) { const a = todo.pop(); for (const b of can) if (!G.has(b) && ok(b)) for (const g of joined(a.f, a.mv, b.f, b.mv)) if (!onLine(g.map(p => ap(a.f.T, p)), P, n)) { G.add(b); todo.push(b); break; } } return [...G]; };
    const tf = half_ ? half_[0] : flood(at.slice(0, k), b => b.f.z >= zf), tb = half_ ? half_[1] : flood(at.slice(k), b => b.f.z <= zb), R = refl(P, Q);
    /* the closed edge that joins front and back at the tip */
    let e = null, el = 0; for (const a of tf) for (const b of tb) for (const g of joined(a.f, a.mv, b.f, b.mv)) { const q = g.map(p => ap(a.f.T, p)), l = len(sub(q[0], q[1])); if (l > el && !onLine(q, P, n)) { el = l; e = q; } } if (!e) throw Error('reverse fold: front and back are not joined at the tip');
    let d = unit(sub(e[1], e[0])); if (dot(d, n) < 0) d = sc(d, -1); const V = add(e[0], sc(d, -dot(sub(e[0], P), n) / dot(d, n))); let m = [-d[1], d[0]]; if (dot(sub([tx, ty], V), m) < 0) m = sc(m, -1); let c = dot(u0, m) < 0 ? sc(u0, -1) : u0; const beta = Math.atan2(dot(c, m), dot(c, d)), out = beta > Math.PI / 2;
    const F = [], ids = { tf: new Set(), tb: new Set() }, top = Math.max(...S.map(f => f.z)), bot = Math.min(...S.map(f => f.z)), rank = L => new Map([...L].sort((a, b) => b.f.z - a.f.z).map((it, i) => [it, i])), rf = rank(tf), rb = rank(tb), all = new Map([...tf.map(it => [it, 'tf']), ...tb.map(it => [it, 'tb'])]); let far = null, fd = 0; const wide = [];
    for (const it of items) {
      const g = all.get(it); if (!g) { F.push({ ...it.f }); continue; } const f = it.f, z = out ? g === 'tf' ? top + 1 + rf.get(it) : bot - 1 - (tb.length - rb.get(it)) : zb + (zf - zb) * o.gap + .01 * (g === 'tf' ? .2 + .2 * rf.get(it) / tf.length : -.4 + .2 * rb.get(it) / tb.length);
      if (it.st) { F.push(this.child(f, { poly: it.st })); const cs = it.mv.filter(p => Math.abs(dot(sub(ap(f.T, p), P), n)) < 1e-5); if (cs.length > 1) this.creases.push({ seg: [cs[0], cs[cs.length - 1]], ph: this.phases.length, s: 1 }); }
      const h = this.child(f, { poly: it.mv, T: mul(R, f.T), z }); F.push(h); ids[g].add(h.id); for (const p of it.mv) { const q = ap(f.T, p), t = dot(sub(q, P), n); if (t > fd + 1e-6) { fd = t; far = q; } if (Math.abs(t) < 1e-5) wide.push(dot(sub(q, V), m)); }
    }
    const a = this.states.length - 1, b = this.put(F); if (o.tipAt) far = o.tipAt; this.phases.push({ kind: 'reverse', a, b, V, d, m, c, beta, zf, wide: Math.max(.02, ...wide), ids, long: fd, line: [V, add(V, sc(c, Math.max(.03, ...wide) / Math.max(.2, dot(c, m))))], u: c, dir: 1, tip: far, to: ap(R, far), P, n }); return this;
  }
  sink(P, Q, o) {
    const S = this.cur, u = unit(sub(Q, P)); let n = [-u[1], u[0]]; if (dot(sub(o.move, P), n) < 0) n = sc(n, -1); const R = refl(P, Q), items = S.map(f => { const M = inv(f.T), [mv, st] = split(f.poly, ap(M, P), [M[0] * n[0] + M[2] * n[1], M[1] * n[0] + M[3] * n[1]]); return { f, mv, st }; }), sel = items.filter(it => it.mv && (!o.only || o.only(it.f))), F = [], ids = new Set(); let far = null, fd = 0;
    const Z = [...new Set(sel.map(it => it.f.z))].sort((a, b) => b - a); for (const it of items) { if (!sel.includes(it)) { F.push({ ...it.f }); continue; } const f = it.f, own = sel.filter(x => Math.sign(mean(x.mv.map(p => ap(x.f.T, p)))[0]) === Math.sign(mean(it.mv.map(p => ap(f.T, p)))[0]) || Math.abs(mean(x.mv.map(p => ap(x.f.T, p)))[0]) < 1e-6), L = [...new Set(own.map(x => x.f.z))].sort((a, b) => b - a), odd = L.indexOf(f.z) % 2; if (it.st) { F.push(this.child(f, { poly: it.st })); const c = it.mv.filter(p => Math.abs(dot(sub(ap(f.T, p), P), n)) < 1e-5); if (c.length > 1) this.creases.push({ seg: [c[0], c[c.length - 1]], ph: this.phases.length, s: 1 }); } const at_ = L.indexOf(f.z), pk = o.pocket, zp = pk ? (L[pk - 1] + L[pk]) / 2 : 0, g = this.child(f, { poly: it.mv, T: mul(R, f.T), z: pk ? (f.z > zp ? zp + .3 * (Z[0] - f.z + 1) / (Z[0] - zp + 2) : zp - .3 * (f.z - Z[Z.length - 1] + 1) / (zp - Z[Z.length - 1] + 2)) : f.z + (odd ? .3 : -.3) }); F.push(g); ids.add(g.id); for (const p of it.mv) { const q = ap(f.T, p), d = dot(sub(q, P), n); if (d > fd) { fd = d; far = q; } } }
    const a = this.states.length - 1, b = this.put(F); this.phases.push({ kind: 'sink', a, b, P, n, u, dir: 1, ids, mid: (Z[0] + Z[Z.length - 1]) / 2, line: [P, Q], tip: far, to: ap(R, far) }); return this;
  }
  /* zigzag map fold: the grid of slanted cells folds up in one movement */
  miura(g) { const a = this.states.length - 1; this.phases.push({ kind: 'miura', pose: true, a, b: a, ...g }); return this; }
  /* cut along a line and take away the part that o.move lies on */
  cut(P, Q, o) {
    const u = unit(sub(Q, P)); let n = [-u[1], u[0]]; if (dot(sub(o.move, P), n) < 0) n = sc(n, -1); const F = [], off = new Set(), ext = [];
    for (const f of this.cur) { if (f.gone || (o.ids && !o.ids.has(f.id))) { F.push({ ...f }); continue; } const M = inv(f.T), [A, B] = split(f.poly, ap(M, P), [M[0] * n[0] + M[2] * n[1], M[1] * n[0] + M[3] * n[1]]); if (!A) { F.push({ ...f }); continue; } if (o.also) { const [C, D] = o.also, w = unit(sub(D, C)); let k = [-w[1], w[0]]; if (dot(sub(o.move, C), k) < 0) k = sc(k, -1); const [In, Out] = split(A, ap(M, C), [M[0] * k[0] + M[2] * k[1], M[1] * k[0] + M[3] * k[1]]); if (!In) { F.push({ ...f }); continue; } if (B) F.push(this.child(f, { poly: B })); if (Out) F.push(this.child(f, { poly: Out })); const g = B || Out ? this.child(f, { poly: In }) : { ...f }; F.push(g); off.add(g.id); for (const p of In) { const q = sub(ap(f.T, p), P); if (Math.abs(dot(q, n)) < 1e-5) ext.push(dot(q, u)); } continue; } for (const p of A) { const q = sub(ap(f.T, p), P); if (Math.abs(dot(q, n)) < 1e-5) ext.push(dot(q, u)); } const g = B ? this.child(f, { poly: A }) : { ...f }; if (B) F.push(this.child(f, { poly: B })); F.push(g); off.add(g.id); }
    const a = this.put(F), b = this.put(F.map(f => off.has(f.id) ? { ...f, gone: true } : { ...f })); this.phases.push({ kind: 'cut', a, b, off, n, u, dir: 1, line: ext.length ? [add(P, sc(u, Math.min(...ext))), add(P, sc(u, Math.max(...ext)))] : [P, Q] }); return this;
  }
  /* cut along the stretch P-Q; both sides stay. o.pick: which layers there, otherwise all */
  slit(P, Q, o = {}) {
    const u = unit(sub(Q, P)), n = [-u[1], u[0]], l = len(sub(Q, P)), F = [], add_ = []; for (const f of this.cur) { const M = inv(f.T), [A, B] = f.gone || (o.only && !o.only(f)) ? [] : split(f.poly, ap(M, P), [M[0] * n[0] + M[2] * n[1], M[1] * n[0] + M[3] * n[1]]); if (!A || !B) { F.push({ ...f }); continue; }
      const c = A.map(p => ap(f.T, p)).filter(q => Math.abs(dot(sub(q, P), n)) < 1e-5).map(q => dot(sub(q, P), u)), lo = Math.max(0, Math.min(...c)), hi = Math.min(l, Math.max(...c)); if (hi - lo < 1e-6) { F.push({ ...f }); continue; } let parts = [f.poly]; for (const t of [0, l]) if (t > Math.min(...c) + 1e-6 && t < Math.max(...c) - 1e-6) { const q = add(P, sc(u, t)); parts = parts.flatMap(R => split(R, ap(M, q), [M[0] * u[0] + M[2] * u[1], M[1] * u[0] + M[3] * u[1]]).filter(Boolean)); }
      for (const R of parts) { const [a, b] = split(R, ap(M, P), [M[0] * n[0] + M[2] * n[1], M[1] * n[0] + M[3] * n[1]]), m = dot(sub(ap(f.T, mean(R)), P), u); if (a && b && m > -1e-6 && m < l + 1e-6) F.push(this.child(f, { poly: a }), this.child(f, { poly: b })); else F.push(this.child(f, { poly: R })); } add_.push([ap(M, add(P, sc(u, lo))), ap(M, add(P, sc(u, hi)))]); }
    for (const { i, j, seg } of neighbours(F.slice())) { const f = F[i]; if (o.only && !(o.only(f) || o.only(F[j]))) continue; const e = seg.map(p => ap(f.T, p)); if (!onLine(e, P, n) || !same(f.T, F[j].T) && !e) continue; const t = e.map(q => dot(sub(q, P), u)), lo = Math.max(0, Math.min(...t)), hi = Math.min(l, Math.max(...t)); if (hi - lo > 1e-5) add_.push([ap(inv(f.T), add(P, sc(u, lo))), ap(inv(f.T), add(P, sc(u, hi)))]); }
    const a = this.states.length - 1, b = this.put(F); this.slits.push(...add_); this.phases.push({ kind: 'slit', a, b, n, u, dir: 1, line: [P, Q], segs: add_ }); return this;
  }
  /* lay down another piece folded in the same way as the one at point M */
  copy(M, list, alt) {
    const S = this.cur.slice(), id = this.at(...M).piece || 0, own = S.filter(f => (f.piece || 0) === id && !f.gone), F = S.map(f => ({ ...f })), a = this.states.length - 1, W = this.w, plates = []; let top = Math.max(...S.map(f => f.z)) + 1; this.copies = this.copies || 0;
    for (const A of list) { const k = ++this.copies, pid = 1000 + k, ids = new Set(); for (const f of own) { const g = { ...f, id: uid++, piece: pid, poly: f.poly.map(([x, y]) => [x + k * W, y]), T: mul(A, mul(f.T, [1, 0, 0, 1, -k * W, 0])), z: alt != null ? f.z + alt * (Math.max(...own.map(q => q.z)) + 1) : top + f.z }; const ghost = { id: uid++, poly: g.poly, T: ID, z: 0, gone: true, piece: pid, s: f.s }; for (let i = 0; i <= a; i++) this.states[i].push(ghost); this.parent.set(g.id, ghost.id); F.push(g); ids.add(g.id); } top += Math.max(...own.map(f => f.z)) + 1; for (const c of this.creases.slice()) if (own.some(f => inside(f.poly, mean(c.seg), 1e-5))) this.creases.push({ ...c, seg: c.seg.map(([x, y]) => [x + k * W, y]) }); plates.push(ids); }
    const b = this.put(F); this.phases.push({ kind: 'copy', a, b, plates }); return this;
  }
  /* bend, roll or stand a part in space. The shape stays while later steps go on */
  warp(warps, o = {}) { const a = this.states.length - 1; this.phases.push({ kind: 'warp', a, b: a, warps, ...o }); return this; }
  pieceNear(x, y) { try { return this.at(x, y).piece; } catch { const L = this.cur.filter(f => !f.gone && inside(f.poly.map(p => ap(f.T, p)), [x, y], .006)).sort((a, b) => b.z - a.z); if (!L.length) throw Error(`no piece at ${x.toFixed(3)},${y.toFixed(3)}`); return L[0].piece; } }
  /* every face joined to the one at a point */
  part(x, y, k = 0) { const S = this.cur, N = neighbours(S), G = new Set([this.at(x, y, k)]), todo = [...G]; while (todo.length) { const i = S.indexOf(todo.pop()); for (const e of N) if (e.i === i || e.j === i) { const g = S[e.i === i ? e.j : e.i]; if (!g.gone && !G.has(g)) { G.add(g); todo.push(g); } } } return new Set([...G].map(f => f.id)); }
  /* divide the sheet along a line without folding it, so that a mark can be made on part of the line */
  slice(P, Q) { const u = unit(sub(Q, P)), n = [-u[1], u[0]], F = []; for (const f of this.cur) { const M = inv(f.T), [A, B] = f.gone ? [] : split(f.poly, ap(M, P), [M[0] * n[0] + M[2] * n[1], M[1] * n[0] + M[3] * n[1]]); if (A && B) F.push(this.child(f, { poly: A }), this.child(f, { poly: B })); else F.push({ ...f }); } this.states[this.states.length - 1] = F; F.forEach(f => 0); return this; }
  /* parts slide, swing or flip to a new place without a fold line of their own. moves: [{pick, M}], M a placement on the table, or z to change the order */
  slide(moves, o = {}) {
    const S = this.cur, where = new Map(); let top = Math.max(...S.map(f => f.z)); const plates = [];
    for (const m of moves) { const G = new Set(m.faces || m.pick.map(k => this.at(...k))), N = neighbours(S), todo = [...G]; if (!m.only) while (todo.length) { const i = S.indexOf(todo.pop()); for (const e of N) if (e.i === i || e.j === i) { const g = S[e.i === i ? e.j : e.i]; if (!g.gone && !G.has(g)) { G.add(g); todo.push(g); } } } const L = [...G].sort((a, b) => det(m.M || ID) > 0 ? a.z - b.z : b.z - a.z); let row = -1; L.forEach((f, i) => { /* faces side by side in one layer stay in one layer */ if (!i || f.z - L[i - 1].z > 1e-9 || L[i - 1].z - f.z > 1e-9) { row++; if (!m.z && !m.under && !m.keep) top++; } where.set(f, { T: mul(m.M || ID, f.T), z: m.z ? m.z(f) : m.under ? this.at(...m.under).z - .5 + row * 1e-3 : m.keep ? f.z : top }); }); plates.push({ ids: new Set(L.map(f => f.id)), M: m.M || ID, lift: m.lift ?? .05, after: m.after || 0 }); }
    const a = this.states.length - 1, b = this.put(S.map(f => where.has(f) ? { ...f, ...where.get(f) } : { ...f })); this.phases.push({ kind: 'slide', a, b, plates, tip: o.tip, to: o.to, arrows: o.arrows }); return this;
  }
  /* bend without a crease: the part beyond the line rolls up by so many degrees over a width w, and stays that way */
  curl(list, o = {}) { const a = this.states.length - 1; this.phases.push({ kind: 'curl', pose: true, a, b: a, list: list.map(c => { const u = unit(sub(c.Q, c.P)); let n = [-u[1], u[0]]; if (dot(sub(c.move, c.P), n) < 0) n = sc(n, -1); return { P: c.P, n, deg: c.deg, w: c.w }; }), damp: o.damp, stand: o.stand }); return this; }
  /* air inside: the upper layers rise into a dome */
  puff(high, o = {}) { const a = this.states.length - 1; this.phases.push({ kind: 'puff', pose: true, a, b: a, high, mid: o.mid, stand: o.stand }); return this; }
  /* open earlier folds part of the way, so the model stands in three dimensions. list: [[how many folds back, degrees], ...] */
  open3(list, o = {}) {
    const prev = this.phases[this.phases.length - 1]; if (prev && prev.kind === 'rig' && prev.byId) { const to = prev.to_.slice(); for (const [k, d] of list) prev.hinges.forEach((h, i) => { if (h.back === k) to[i] = Math.sign(prev.full[i]) * d; }); this.phases.push({ ...prev, from: prev.to_, to_: to, frame0: prev.frame1, frame1: o.turns && o.turns.length ? stand(prev.frame1, o) : prev.frame1, first: false }); return this; }
    const folds = this.phases.map((p, i) => i).filter(i => this.phases[i].kind === 'fold' && !this.phases[i].rev && !this.phases.slice(i).some(q => q.rev && q.at === this.phases[i].at)), want = new Map(list.map(([k, d]) => [folds[folds.length - k], d])); const first = Math.min(...want.keys()); if (!isFinite(first)) throw Error('no such fold to open');
    const H = this.phases[first].a, SH = new Map(this.states[H].map(f => [f.id, f])), hinges = [], from = [], to = [], ids = new Map(), use = folds.filter(i => i >= first), up = (f, m) => { let i = f.id; while (!m.has(i)) { i = this.parent.get(i); if (i === undefined) return null; } return m.get(i); };
    const chains = this.cur.map(f => { const h = up(f, SH), c = []; for (const i of use) { const p = this.phases[i], A = up(f, p.am || (p.am = new Map(this.states[p.a].map(g => [g.id, g])))), B = up(f, p.bm || (p.bm = new Map(this.states[p.b].map(g => [g.id, g])))); if (!p.mv.has(B.id)) continue; const Q = mul(h.T, inv(A.T)), P = ap(Q, p.P), m = [Q[0] * p.n[0] + Q[2] * p.n[1], Q[1] * p.n[0] + Q[3] * p.n[1]], s = p.dir * Math.sign(det(Q)), key = [i, ...P, ...m, s].map(v => Math.round(v * 1e4)).join(); if (!ids.has(key)) { ids.set(key, hinges.length); hinges.push({ p: P, m, back: folds.length - folds.indexOf(i) }); from.push(s * 180); to.push(s * (want.has(i) ? want.get(i) : 180)); } c.push(ids.get(key)); } return c; });
    /* the largest part that has not moved since then stays where it is */
    const cur = this.cur, still = cur.filter((f, i) => !f.gone && !chains[i].length), R = (still.length ? still : cur).reduce((a, b) => Math.abs(area(a.poly)) > Math.abs(area(b.poly)) ? a : b), M = mul(R.T, inv(up(R, SH).T)), d3 = det(M), byId = new Map(cur.map((f, i) => [f.id, chains[i]]));
    const f0 = [M[0], M[2], 0, M[1], M[3], 0, 0, 0, Math.sign(d3), M[4], M[5], 0], a = this.states.length - 1; this.phases.push({ kind: 'rig', pose: true, a, b: a, H, hinges, byId, from, full: from, to_: to, frame0: f0, frame1: stand(f0, o) }); return this;
  }
  /* a finished shape in three dimensions: parts of the flat model H turn about lines in it, one hanging on the other.
     o.hinges: {p, m: towards the part that turns}; o.chain(point) lists the hinges a part hangs on, nearest the root first; o.angles in degrees */
  rig(o) {
    let F = this.cur; if (o.split) { const H = new Map(this.states[o.H].map(f => [f.id, f])), up = f => { let i = f.id; while (!H.has(i)) i = this.parent.get(i); return H.get(i); }; F = F.map(f => ({ ...f })); for (const { P, Q, where } of o.split) { const n0 = unit(sub(Q, P)), n = [-n0[1], n0[0]], N = []; for (const f of F) { const h = up(f), M = inv(h.T), c = ap(h.T, mean(f.poly)); if (f.gone || !where(c, f.poly.map(p => ap(h.T, p)))) { N.push(f); continue; } const [A, B] = split(f.poly, ap(M, P), [M[0] * n[0] + M[2] * n[1], M[1] * n[0] + M[3] * n[1]]); if (!A || !B) { N.push(f); continue; } const cs = A.filter(p => Math.abs(dot(sub(ap(h.T, p), P), n)) < 1e-5); this.creases.push({ seg: [cs[0], cs[cs.length - 1]], ph: this.phases.length, s: 1 }); N.push(this.child(f, { poly: A }), this.child(f, { poly: B })); } F = N; } this.put(F); }
    const a = this.states.length - 1; this.phases.push({ kind: 'rig', pose: true, a, b: a, H: o.H, hinges: o.hinges, chain: o.chain, from: o.from, to_: o.to, frame0: o.frame0, frame1: o.frame1, root: o.root, mark: o.mark }); return this;
  }
}

/* stand a model up: turns are [axis, degrees] in order, and the whole is set down on the table by the drawing code */
function stand(f, o) { let m = f.slice(); for (const [k, d] of o.turns || []) { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), R = k === 'x' ? [1, 0, 0, 0, c, -s, 0, s, c] : k === 'y' ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1], n = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) n[i * 3 + j] = R[i * 3] * m[j] + R[i * 3 + 1] * m[3 + j] + R[i * 3 + 2] * m[6 + j]; for (let i = 0; i < 3; i++) n[9 + i] = R[i * 3] * m[9] + R[i * 3 + 1] * m[10] + R[i * 3 + 2] * m[11]; m = n; } if (o.lift) m[11] += o.lift; return m; }

/* a folded shape given by its parts: each {p: corners on the flat sheet as it lies, T: where it goes, k: name}. above(a, b) says which of two parts lies on top where they meet,
   and parts that lie over one neighbour and under another are divided so that every spot has its own order */
function stack(parts, above, base = ID) {
  const Bi = inv(base), G = parts.map(q => q.p.map(v => ap(q.T, v))), lines = []; for (const P of G) P.forEach((a, i) => { const b = P[(i + 1) % P.length], u = unit(sub(b, a)); if (!lines.some(([c, v]) => Math.abs(crs(u, v)) < 1e-6 && Math.abs(crs(sub(a, c), v)) < 1e-6)) lines.push([a, u]); });
  const cells = []; G.forEach((P, k) => { let L = [P]; for (const [a, u] of lines) L = L.flatMap(Q => split(Q, a, [-u[1], u[0]]).filter(Boolean)); for (const Q of L) { const c = mean(Q), on = G.map((q, i) => i).filter(i => inside(G[i], c, -1e-7)); const over = new Map(on.map(i => [i, new Set(on.filter(j => j !== i && above(parts[i].k, parts[j].k)))])); for (let go = true; go;) { go = false; for (const [i, S] of over) for (const j of [...S]) for (const m of over.get(j)) if (!S.has(m)) { S.add(m); go = true; } } if (over.get(k).has(k)) throw Error('stack: parts lie over each other in a ring'); cells.push({ k, Q, z: [...over.values()].filter(S => S.has(k)).length === 0 ? on.length - 1 : on.length - 1 - [...over].filter(([i, S]) => S.has(k)).length }); } });
  for (let go = true; go;) { go = false; for (let i = 0; i < cells.length && !go; i++) for (let j = i + 1; j < cells.length && !go; j++) { const a = cells[i], b = cells[j]; if (a.k !== b.k || a.z !== b.z || !shared(a.Q, b.Q).length) continue; const P = [...a.Q, ...b.Q].sort((x, y) => x[0] - y[0] || x[1] - y[1]), h = R => { const o = []; for (const p of R) { while (o.length > 1 && crs(sub(o[o.length - 1], o[o.length - 2]), sub(p, o[o.length - 2])) <= 1e-9) o.pop(); o.push(p); } o.pop(); return o; }, H = h(P).concat(h([...P].reverse())); if (Math.abs(area(H)) > Math.abs(area(a.Q)) + Math.abs(area(b.Q)) + 1e-7) continue; a.Q = H; cells.splice(j, 1); go = true; } }
  return cells.map(c => { const q = parts[c.k0 ?? c.k], M = inv(q.T); return { poly: c.Q.map(v => ap(Bi, ap(M, v))), T: mul(q.T, base), z: c.z }; });
}

/* would real paper do this? Lists tears and places where one layer would pass through another */
function check(F) {
  F = F.filter(f => !f.gone);
  const bad = [], N = neighbours(F), G = F.map(f => f.poly.map(p => ap(f.T, p))), short = p => p.map(v => v.toFixed(3)).join(',');
  const E = N.map(({ i, j, seg }) => { const s = seg.map(p => ap(F[i].T, p)), t = seg.map(p => ap(F[j].T, p)); if (len(sub(s[0], t[0])) > 2e-4 || len(sub(s[1], t[1])) > 2e-4) bad.push(`tear at ${short(s[0])}-${short(s[1])} / ${short(t[0])}-${short(t[1])}`); return { i, j, s, flat: same(F[i].T, F[j].T) }; });
  const over = (s, P) => { let lo = 0, hi = 1; const A = Math.sign(area(P)), d = sub(s[1], s[0]); for (let k = 0; k < P.length; k++) { const a = P[k], e = sub(P[(k + 1) % P.length], a), l = len(e); if (l < 1e-7) continue; const c0 = A * crs(e, sub(s[0], a)) / l - 1e-4, c1 = A * crs(e, d) / l; if (Math.abs(c1) < 1e-9) { if (c0 < 0) return 0; } else { const t = -c0 / c1; if (c1 > 0) lo = Math.max(lo, t); else hi = Math.min(hi, t); } } return Math.max(0, hi - lo) * len(d); };
  for (const e of E) { const a = Math.min(F[e.i].z, F[e.j].z), b = Math.max(F[e.i].z, F[e.j].z); for (let k = 0; k < F.length; k++) if (k !== e.i && k !== e.j && F[k].z > a && F[k].z < b && over(e.s, G[k]) > 2e-3) bad.push(`layer ${k} (z${F[k].z}) passes through the ${e.flat ? 'flat' : 'folded'} crease ${short(e.s[0])}-${short(e.s[1])} between z${a} and z${b}`); }
  const C = E.filter(e => !e.flat);
  /* a sheet that runs straight across a folded edge has to pass in front of it or behind it, also when it has its own crease lying right there */
  for (const p of C) for (const q of E) if (q.flat && p !== q) {
    const u = unit(sub(p.s[1], p.s[0])), n = [-u[1], u[0]]; if (!onLine(q.s, p.s[0], n)) continue; const t = q.s.map(v => dot(u, sub(v, p.s[0]))), L = len(sub(p.s[1], p.s[0])); if (Math.min(L, Math.max(...t)) - Math.max(0, Math.min(...t)) < 2e-3) continue;
    const sd = k => Math.sign(dot(sub(mean(G[k]), p.s[0]), n)), k = sd(q.i) === sd(p.i) ? q.i : q.j, a = Math.min(F[p.i].z, F[p.j].z), b = Math.max(F[p.i].z, F[p.j].z); if (k !== p.i && k !== p.j && F[k].z > a && F[k].z < b) bad.push(`flat layer z${F[k].z} is caught inside the fold ${short(p.s[0])}-${short(p.s[1])} between z${a} and z${b}`);
  }
  for (let x = 0; x < C.length; x++) for (let y = x + 1; y < C.length; y++) {
    const p = C[x], q = C[y], u = unit(sub(p.s[1], p.s[0])), n = [-u[1], u[0]]; if (!onLine(q.s, p.s[0], n)) continue;
    const t = q.s.map(v => dot(u, sub(v, p.s[0]))), L = len(sub(p.s[1], p.s[0])); if (Math.min(L, Math.max(...t)) - Math.max(0, Math.min(...t)) < 2e-3) continue;
    const sp = Math.sign(dot(sub(mean(G[p.i]), p.s[0]), n)), sq = Math.sign(dot(sub(mean(G[q.i]), p.s[0]), n)); if (sp !== sq) continue;
    const [a, b] = [F[p.i].z, F[p.j].z].sort((m, k) => m - k), [c, d] = [F[q.i].z, F[q.j].z].sort((m, k) => m - k); if ((a < c && c < b && b < d) || (c < a && a < d && d < b)) bad.push(`folds cross at ${short(p.s[0])}-${short(p.s[1])}: ${a}-${b} and ${c}-${d}`);
  }
  return bad;
}
/* the middle of the parts that move */
function simAt(g, ph) { const S = new Map(g.states[ph.at ?? ph.a].map(f => [f.id, f])), P = ph.plates.flatMap(p => [...p.ids].flatMap(i => { const f = S.get(i); return f ? f.poly.map(q => ap(f.T, q)) : []; })), b = boxOf(P); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
/* folds with the same shape share one set of solved frames, whichever model they are in */
function simKey(g, ph) {
  const S = new Map(g.states[ph.at ?? ph.a].map(f => [f.id, f])), r = v => Math.round(v * 500), o = simAt(g, ph), rt = R => { /* mirror lines measured from that place */ const q = mul([1, 0, 0, 1, -o[0], -o[1]], mul(R, [1, 0, 0, 1, o[0], o[1]])); return q.map(r).join(','); }, parts = ph.plates.map(p => { const L = [...p.ids].map(i => { const f = S.get(i), c = mean(f.poly.map(q => ap(f.T, q))); return `${r(c[0] - o[0])},${r(c[1] - o[1])},${r(Math.abs(area(f.poly)))}`; }).sort(); return L.join(';') + '/' + rt(p.R) + (p.soft ? 's' : '') + (p.curl || ''); });
  const s = parts.join('|') + JSON.stringify([ph.opt || 0, ph.pose ? 1 : 0, (ph.hinge || []).map(h => [h.line.map(p => [r(p[0] - o[0]), r(p[1] - o[1])]), h.k, h.to])]); let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; } return a.toString(36) + b.toString(36);
}
root.Fold = { simKey, simAt, Origami, check, stack, joined, neighbours, ap, inv, mul, det, refl, spin, split, inside, area, mean, boxOf, segDist, add, sub, dot, crs, len, sc, unit, mix, same, onLine, shared };
})(typeof window === 'undefined' ? globalThis : window);
