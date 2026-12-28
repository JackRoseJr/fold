/* Paper airplanes. Every plane in the library is a list of measured folds in inches on a sheet of letter paper; here each one is folded for real.
   Nose at the top, centre line at x = 0, y counted up from the bottom edge. One unit in the engine is 11 inches. */
(function (root) {
'use strict';
const { Origami, ap, inv, mul, det, mean, inside } = root.Fold, IN = 1 / 11;
/* a turned-in fin can lie on either side of a loose layer; try the places in order until no layer crosses another */
root.foldPlane = function (d) { if (d.tail !== 'fin') return build(d); let o = null; for (const gap of [undefined, .02, .98]) { o = build(d, gap); if (!o.states.slice(-4).some(F => root.Fold.check(F).length)) break; } return o; };
function build(d, gap) {
  const W = d.w ? 11 : 8.5, H = d.w ? 8.5 : 11, o = new Origami({ w: W * IN, h: H * IN, turn: 0 }), P = (x, y) => [x * IN, (y - H / 2) * IN], back = q => [q[0] / IN, q[1] / IN + H / 2];
  const live = () => o.cur.filter(f => !f.gone).map(f => ({ f, p: f.poly.map(q => back(ap(f.T, q))) }));
  const from = (f, ids) => { let i = f.id; while (i !== undefined) { if (ids.has(i)) return true; i = o.parent.get(i); } return false; };
  const top = L => Math.max(...L.flatMap(a => a.p.map(q => q[1]))), low = L => Math.min(...L.flatMap(a => a.p.map(q => q[1])));
  const half = (L, Y) => Math.max(...L.flatMap(a => a.p.filter(q => q[1] > Y - 1e-4).map(q => q[0])));
  /* a line through x,y with normal nx,ny pointing at the part that moves; both: do the mirror image too */
  const line = (x, y, nx, ny, opt = {}) => { const k = Math.hypot(nx, ny), t = [-ny / k, nx / k], go = s => o.fold(P(s * x, y), P(s * x + s * t[0], y + t[1]), { all: !opt.seed, move: P(s * (x + nx / k * .01), y + ny / k * .01), ...opt, seed: opt.seed, tip: opt.tip && P(s * opt.tip[0], opt.tip[1]) }); go(1); if (opt.both) go(-1); };
  let last = null, base = null, meet = null; const moved = () => new Set(o.phases.slice(-1).flatMap(p => [...p.mv]));
  o.step('', '', () => o.crease(P(W / 2, H / 2), P(-W / 2, H / 2)));
  for (const op of d.n) o.step('', '', () => {
    const L = live(), Y = top(L), t = half(L, Y), k = op[0];
    if (k === 'C') { const g = op[1] || 0, s = Math.sqrt((t - g) ** 2 - g * g), n = o.phases.length; line(t / 2, Y - s / 2, t, s, { both: true, tip: [t, Y] }); const ids = new Set(o.phases.slice(n).flatMap(p => [...p.mv])); base = low(live().filter(a => from(a.f, ids))); meet = Y - s; }
    else if (k === 'A') { const n = o.phases.length; line(0, Y, op[1], t, { both: true, tip: [t, Y] }); const ids = new Set(o.phases.slice(n).flatMap(p => [...p.mv])); base = low(live().filter(a => from(a.f, ids))); meet = null; }
    else if (k === 'B') { let al = 0, far = [0, 0]; for (const a of L) for (const q of a.p) if (q[1] < Y - .05) { const v = Math.atan2(Math.abs(q[0]), Y - q[1]); if (v > al + 1e-6) { al = v; far = [Math.abs(q[0]), q[1]]; } } const n = o.phases.length; line(0, Y, Math.cos(al / 2), Math.sin(al / 2), { both: true, tip: far }); const ids = new Set(o.phases.slice(n).flatMap(p => [...p.mv])); base = Math.max(low(live().filter(a => from(a.f, ids))), 1); }
    else if (k === 'P') { const b = base ?? Y - 3; let c = op[1] === 'base' ? (Y + b) / 2 : op[1] === 'under' ? b - (op[2] || 0) : op[1] === 'tip' ? Y - op[2] : (Y + op[2]) / 2; c = Math.round(c * 8) / 8; line(0, c, 0, 1, { tip: [t < .01 ? 0 : 0, Y] }); last = moved(); meet = null; }
    else if (k === 'R') { let c = Y; for (let j = 0; j < op[2]; j++) { c -= op[1]; line(0, c, 0, 1, { tip: [0, c + op[1]] }); } base = c - op[1]; }
    else if (k === 'U') { const M = L.filter(a => from(a.f, last)), lo = low(M), c = lo + (Y + op[1] - lo) / 2, ids = last; line(0, c, 0, -1, { seed: f => from(f, ids), tip: [0, lo] }); }
    else if (k === 'K') { const M = L.filter(a => from(a.f, last)), lo = low(M), ids = last; let best = null; for (let c = Math.floor(meet * 16) / 16; c > lo + .4; c -= 1 / 16) if (free(L, ids, c)) { best = c; break; } if (best === null) throw Error('lock fold does not fit'); line(0, best, 0, -1, { seed: f => from(f, ids), tip: [0, lo] }); }
    else if (k === 'S') { const w = Math.max(...L.flatMap(a => a.p.map(q => q[0]))); line(w - op[1], 0, 1, 0, { both: true, tip: [w, Y / 2] }); }
    else if (k === 'W') { const w = t, c = Y - w, q = Y - 2 * w, A = P(0, c), dR = [A, P(w, q)], dL = [A, P(-w, q)], hz = [P(-w, c), P(w, c)]; o.crease(P(w, Y), P(-w, q)); o.crease(P(-w, Y), P(w, q)); o.turn(0); o.crease(P(0, Y), P(0, q)); o.turn(0);
      o.refold({ bars: [dR, dL, hz], plates: [{ pick: [P(w * .8, c - w * .1)], refl: [dR] }, { pick: [P(-w * .8, c - w * .1)], refl: [dL] }, { pick: [P(w * .8, c + w * .1)], refl: [hz, dR] }, { pick: [P(-w * .8, c + w * .1)], refl: [hz, dL] }, { pick: [P(w * .02, Y - w * .1), P(-w * .02, Y - w * .1)], refl: [hz] }], lines: [dR, dL, hz], arrows: [[P(0, Y), P(0, q)], [P(w, c), P(w * .1, q + .3)], [P(-w, c), P(-w * .1, q + .3)]] }); base = q; o.wb = { c, q, w }; }
    else if (k === 'F') { const { q, w, c } = o.wb; /* the two loose front corners, up to the point */ for (const s of [1, -1]) o.fold(P(s * w / 2, q + w / 2), P(s * (w / 2 - 1), q + w / 2 - 1), { move: P(s * w * .9, q + w * .05), pick: [[...P(s * w * .8, q + w * .08), 0], [...P(s * w * .8, q + w * .08), 1]], tip: P(s * w, q) }); base = q; }
  });
  function free(L, ids, c) { /* is the little flap uncovered above the line? */ const M = L.filter(a => from(a.f, ids)), zs = Math.min(...M.map(a => a.f.z)); return !L.some(a => !from(a.f, ids) && a.f.z > zs && a.p.some(q => q[1] < c - 1e-3) && M.some(m => m.f.z < a.f.z && touch(m.p, a.p, c))); }
  function touch(p, q, c) { let k = root.Fold.split(p, [0, c], [0, -1])[0]; const s = Math.sign(root.Fold.area(q)); for (let i = 0; i < q.length && k; i++) { const a = q[i], e = [q[(i + 1) % q.length][0] - a[0], q[(i + 1) % q.length][1] - a[1]], l = Math.hypot(...e); if (l > 1e-7) k = root.Fold.split(k, a, [-e[1] * s / l, e[0] * s / l])[0]; } return !!k && Math.abs(root.Fold.area(k)) > 1e-4; }

  /* the flat plane: everything after this hangs on it */
  const flat = o.states.length - 1, HF = new Map(o.cur.map(f => [f.id, f])), L = live(), Y = top(L), sideOf = f => { let i = f.id; while (!HF.has(i)) i = o.parent.get(i); return ap(HF.get(i).T, mean(f.poly))[0]; }, tl = d.tail || '', xm = Math.max(...L.flatMap(a => a.p.map(q => q[0]))), [h0, h1] = d.h;
  const fl = Math.min(2.25, h1 * 2), fin = new Set();
  /* where a point of the flat plane lies now, seen on the half with x of sign s */
  const to = s => { const f = o.cur.find(f => !f.gone && Math.sign(sideOf(f)) === s && !from(f, fin)); let i = f.id; while (!HF.has(i)) i = o.parent.get(i); const M = mul(f.T, inv(HF.get(i).T)); return (x, y) => ap(M, P(x, y)); };
  o.step('', '', () => { o.fold(P(0, 0), P(0, 1), { move: P(-1, 1), all: true, behind: true, tip: P(-xm, 1.2) }); o.rotate(90); });
  if (tl === 'sweep' || tl === 'notch') o.step('', '', () => { const M = to(1), a = tl === 'sweep' ? [[0, 0], [xm, 1.25], [xm, 0]] : [[0, 1.25], [xm, 0], [0, 0]]; o.cut(M(...a[0]), M(...a[1]), { move: M(a[2][0] * .98 + (tl === 'notch' ? .02 : 0), .01) }); });
  if (tl === 'fin') o.step('', '', () => { const M = to(1); o.reverse(M(0, fl), M(h1, 0), { tip: M(h1 * .12, fl * .12), tipAt: M(0, 0), gap }); const p = o.phases[o.phases.length - 1]; for (const i of [...p.ids.tf, ...p.ids.tb]) fin.add(i); });
  /* wing line: h1 above the keel at the back, h0 at the nose */
  const nx = Y, ny = h1 - h0, nk = Math.hypot(nx, ny), side = (x, y) => ((Math.abs(x) - h1) * nx + y * ny) / nk;
  const wing = s => { const M = to(s); let far = [0, 0], fd = 0; for (const a of L) for (const q of a.p) { const v = side(q[0], q[1]); if (q[0] * s > 0 && v > fd) { fd = v; far = q; } } o.fold(M(s * h1, 0), M(s * h0, Y), { move: M(s * (h1 + 1), .5 * Y), seed: f => Math.sign(sideOf(f)) === s && !from(f, fin), tip: M(...far) }); };
  o.step('', '', () => { wing(1); o.turn(); wing(-1); });
  /* from here on in the air */
  const span = Math.max(...live().map(a => { let i = a.f.id; while (!HF.has(i)) i = o.parent.get(i); const T = HF.get(i).T; return Math.max(...a.f.poly.map(q => { const p = back(ap(T, q)); return side(...p); })); })), tip = d.tip && d.tip[0] ? d.tip[1] : 0, tu = span - tip, n2 = [nx / nk, ny / nk], hinges = [{ p: P(0, 0), m: [-1, 0] }], c0 = (tu) * .45;
  for (const s of [1, -1]) { hinges.push({ p: P(s * h1, 0), m: [s * n2[0], n2[1]] }, { p: P(s * (h1 + tu * n2[0]), tu * n2[1]), m: [s * n2[0], n2[1]] }, { p: P(0, .5), m: [0, -1] }); }
  const fk = Math.hypot(fl, h1); for (const s of [1, -1]) hinges.push({ p: P(0, fl), m: [-s * fl / fk, -h1 / fk] }); const inFin = b => tl === 'fin' && Math.abs(b[0]) * fl + b[1] * h1 < fl * h1;
  const el = tl === 'elev' ? [c0, c0 + 1.25] : null, sd = q => { const b = back(q); return side(...b); }, chain = q => { const s = q[0] >= 0 ? 0 : 3, c = s ? [0] : [], b = back(q), v = side(...b); if (inFin(b)) { c.push(s ? 8 : 7); return c; } if (v > 0) c.push(1 + s); if (tip && v > tu) c.push(2 + s); if (el && v > el[0] && v < el[1] && b[1] < .5) c.push(3 + s); return c; };
  const RF = o.cur.find(f => !f.gone && !from(f, fin) && sideOf(f) > 0 && sd(ap(HF.get((() => { let i = f.id; while (!HF.has(i)) i = o.parent.get(i); return i; })()).T, mean(f.poly))) < 0), M0 = (() => { let i = RF.id; while (!HF.has(i)) i = o.parent.get(i); return mul(RF.T, inv(HF.get(i).T)); })(), dt = det(M0);
  const f0 = [M0[0], M0[2], 0, M0[1], M0[3], 0, 0, 0, dt, M0[4], M0[5], 0];
  /* seen from the front quarter: nose, left wing and up, as directions on the table */
  const place = (yaw, pitch, up) => { const a = yaw * Math.PI / 180, p = pitch * Math.PI / 180, F = [Math.cos(a) * Math.cos(p), Math.sin(a) * Math.cos(p), Math.sin(p)], R = [-Math.sin(a), Math.cos(a), 0], U = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]], c = P(h1 * .5, Y * .45), A = [U[0], F[0], R[0], U[1], F[1], R[1], U[2], F[2], R[2]]; return [...A, -(A[0] * c[0] + A[1] * c[1]), -(A[3] * c[0] + A[4] * c[1]), up - (A[6] * c[0] + A[7] * c[1])]; };
  const f1 = place(222, 3, .2), td = tip ? (d.tip[0] === 'up' ? -90 : 90) : 0, ke = tl === 'fin' ? -177 : -170, S0 = [-180, 180, 0, 0, 180, 0, 0, -180, -180], S1 = [ke, 90, td, 0, 90, td, 0, -180, -180], S2 = [ke, 90, td, -32, 90, td, -32, -180, -180], S3 = [ke, 80, td, el ? -32 : 0, 80, td, el ? -32 : 0, -180, -180]; let at = S0, fr = f0, first = true;
  const pose = (to_, frame, split, lines) => { o.rig({ H: flat, hinges, chain, from: at, to: to_, frame0: fr, frame1: frame, split, lines }); const p = o.phases[o.phases.length - 1]; p.first = first; first = false; p.lineH = lines; at = to_; fr = frame; };
  const w3 = (x, y) => P(x, y), strip = (v, s) => [w3(s * (h1 + v * n2[0]), v * n2[1]), w3(s * (h1 + v * n2[0] - ny / nk), v * n2[1] + nx / nk)], V = { view: { pitch: 40, yaw: 0, dist: 2.05, at: [-.02, .02, .2] } };
  if (tip) o.step('', '', () => pose(S1, f1, [1, -1].map(s => ({ P: strip(tu, s)[0], Q: strip(tu, s)[1], where: c => c[0] * s > 0 && sd(c) > 0 }))), V);
  if (el) o.step('', '', () => pose(S2, f1, [1, -1].flatMap(s => [...el.map(e => ({ P: strip(e, s)[0], Q: strip(e, s)[1], where: c => c[0] * s > 0 && sd(c) > 0 && back(c)[1] < 3 })), { P: P(0, .5), Q: P(1, .5), where: c => c[0] * s > 0 && sd(c) > el[0] && sd(c) < el[1] }])), V);
  o.step('', '', () => pose(S3, place(216, 7, .3)), V);
  o.plane = true; return o;
}
/* the plane as a model for the player: the words come from the library, one step for each step of the fold */
root.planeModel = p => ({ id: 'p-' + p.n, n: p.s.length, name: p.name, about: p.d, level: ['', 'Easy', 'Simple', 'Medium', 'Hard', 'Expert'][p.lv], paper: 'letter', up: 'white', plan: p, make() { const g = root.foldPlane(p.a); if (g.steps.length !== p.s.length) throw Error(`${p.name}: ${g.steps.length} folds for ${p.s.length} steps`); g.steps.forEach((s, i) => s.text = p.s[i]); return g; } });
})(typeof window === 'undefined' ? globalThis : window);
