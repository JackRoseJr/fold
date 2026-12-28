/* Turns a folded model into a sheet with thickness: fine mesh, layers that rest on each other, rounded edges, soft bends while a flap is on its way over.
   Lengths are in sheet sides, so on 15 cm origami paper .001 is about a seventh of a millimetre. */
(function (root) {
'use strict';
const { ap, det, neighbours, split, inside, boxOf, segDist, sub, dot, unit, mix, same, spin, mul } = root.Fold;
const NEAR = .016, WIDE = .05;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

/* turn smoothly from one placement in space to another: 9 numbers of rotation, 3 of position */
const quat = m => { const t = m[0] + m[4] + m[8]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [s / 4, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s]; } else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [(m[7] - m[5]) / s, s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s]; } else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[2] - m[6]) / s, (m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s]; } else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4]; } return q; };
const blend = (A, B, e) => { const a = quat(A); let b = quat(B), d = a.reduce((s, v, i) => s + v * b[i], 0); if (d < 0) { b = b.map(v => -v); d = -d; } const w = Math.acos(Math.min(1, d)), s = Math.sin(w), p = s < 1e-4 ? 1 - e : Math.sin((1 - e) * w) / s, q = s < 1e-4 ? e : Math.sin(e * w) / s, [W, x, y, z] = a.map((v, i) => v * p + b[i] * q); return [1 - 2 * (y * y + z * z), 2 * (x * y - W * z), 2 * (x * z + W * y), 2 * (x * y + W * z), 1 - 2 * (x * x + z * z), 2 * (y * z - W * x), 2 * (x * z - W * y), 2 * (y * z + W * x), 1 - 2 * (x * x + y * y), ...[9, 10, 11].map(i => A[i] + (B[i] - A[i]) * e)]; };

const hullOf = P => { P = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = L => { const o = []; for (const p of L) { while (o.length > 1 && cr(o[o.length - 2], o[o.length - 1], p) <= 1e-9) o.pop(); o.push(p); } o.pop(); return o; }; return h(P).concat(h(P.reverse())); };

class Sheet {
  constructor(g, sims = {}) {
    this.g = g; this.sims = sims; const F = g.cur, N = neighbours(F), edges = F.map(() => []); this.F = F;
    const crease = seg => { const m = [(seg[0][0] + seg[1][0]) / 2, (seg[0][1] + seg[1][1]) / 2]; let best = null; for (const c of g.creases) if (segDist(m, c.seg[0], c.seg[1]) < 2e-4 && (!best || c.ph < best.ph)) best = c; return best; };
    this.E = N.map(({ i, j, seg }) => { const c = crease(seg); const e = { i, j, seg, from: c ? g.phases[c.ph] ? g.phases[c.ph].b : 1e9 : 1e9, s: c ? c.s || 1 : 1, wt: c && c.w || 1 }; edges[i].push(e); edges[j].push(e); return e; });
    /* how many layers lie on top of each other at most, over the whole model: thick stacks are pressed flatter */
    let most = 1; for (const S of g.states) { const G = S.filter(f => !f.gone).map(f => f.poly.map(p => ap(f.T, p))); for (const P of G) { const c = root.Fold.mean(P); most = Math.max(most, G.reduce((n, Q) => n + (inside(Q, c) ? 1 : 0), 0)); } } this.most = most; const k0 = clamp(9 / most, .3, 1) * (g.thin || 1); this.TH = .00115 * k0; this.GAP = .0036 * k0; this.SLOPE = .034 * Math.sqrt(k0); this.KER = most > 24 ? .015 : most > 14 ? .0105 : .005;
    /* cut every face into small pieces along one shared grid, with narrow strips beside each fold so that it can be round */
    const step = most > 14 ? 1 / 50 : 1 / 40, P = [], K = [], I = [], nearE = [], nearD = [], bits = [];
    F.forEach((f, k) => {
      let parts = [f.poly]; const cut = (p, n) => { const out = []; for (const q of parts) { const [a, b] = split(q, p, n, 1e-7); if (a) out.push(a); if (b) out.push(b); } parts = out; };
      const c = f.poly.reduce((s, p) => [s[0] + p[0] / f.poly.length, s[1] + p[1] / f.poly.length], [0, 0]);
      for (const e of edges[k]) { const u = unit(sub(e.seg[1], e.seg[0])); let n = [-u[1], u[0]]; if (dot(sub(c, e.seg[0]), n) < 0) n = [-n[0], -n[1]]; const deep = Math.max(...f.poly.map(p => dot(sub(p, e.seg[0]), n))); for (const r of [.0011, .0028, .0068]) if (deep > r * 1.6) cut([e.seg[0][0] + n[0] * r, e.seg[0][1] + n[1] * r], n); }
      const b = boxOf(f.poly); for (let i = Math.ceil(b[0] / step); i * step < b[2]; i++) cut([i * step + .00031, 0], [1, 0]); for (let i = Math.ceil(b[1] / step); i * step < b[3]; i++) cut([0, i * step + .00017], [0, 1]);
      bits.push(parts);
    });
    /* both sides of a fold get the same points along it, so the sheet has no seams */
    for (const e of this.E) { const u = sub(e.seg[1], e.seg[0]), L = Math.hypot(...u), w = [u[0] / L, u[1] / L], on = p => { const v = sub(p, e.seg[0]); return Math.abs(w[0] * v[1] - w[1] * v[0]) < 1e-6 ? dot(w, v) : NaN; }; e.t = []; for (const k of [e.i, e.j]) for (const q of bits[k]) for (const p of q) { const t = on(p); if (t > -1e-6 && t < L + 1e-6 && !e.t.some(v => Math.abs(v - t) < 4e-6)) e.t.push(t); } e.t.sort((x, y) => x - y); e.on = on; e.w = w; }
    F.forEach((f, k) => {
      const seen = new Map(), at = p => { const h = Math.round(p[0] * 2e5) + ',' + Math.round(p[1] * 2e5); let v = seen.get(h); if (v === undefined) { v = P.length / 2; seen.set(h, v); P.push(p[0], p[1]); K.push(k); const L = edges[k].map(e => [e, segDist(p, e.seg[0], e.seg[1])]).filter(q => q[1] < WIDE).sort((x, y) => x[1] - y[1]).slice(0, 4); nearE.push(L.map(q => q[0])); nearD.push(L.map(q => q[1])); } return v; };
      for (let q of bits[k]) {
        let more = false; const o = []; q.forEach((p, i) => { const r = q[(i + 1) % q.length]; o.push(p); for (const e of edges[k]) { const a = e.on(p), b = e.on(r); if (isNaN(a) || isNaN(b) || Math.abs(a - b) < 1e-5) continue; const lo = Math.min(a, b) + 3e-6, hi = Math.max(a, b) - 3e-6, M = e.t.filter(t => t > lo && t < hi); if (a > b) M.reverse(); for (const t of M) { o.push([e.seg[0][0] + e.w[0] * t, e.seg[0][1] + e.w[1] * t]); more = true; } if (M.length) break; } });
        if (more) { const c = at([o.reduce((a, p) => a + p[0], 0) / o.length, o.reduce((a, p) => a + p[1], 0) / o.length]), v = o.map(at); v.forEach((a, i) => { const b = v[(i + 1) % v.length]; if (a !== b && a !== c && b !== c) I.push(c, a, b); }); }
        else { const v = q.map(at); for (let i = 2; i < v.length; i++) if (v[0] !== v[i - 1] && v[i] !== v[i - 1] && v[0] !== v[i]) I.push(v[0], v[i - 1], v[i]); }
      }
    });
    const spot = new Map(); this.weld = []; for (let v = 0; v < K.length; v++) { const h = Math.round(P[2 * v] * 5e4) + ',' + Math.round(P[2 * v + 1] * 5e4), L = spot.get(h); if (L) { for (const w of L) { const e = nearE[v].find((e, i) => nearD[v][i] < 1e-5 && (e.i === K[w] || e.j === K[w])); if (e) this.weld.push(v, w, e); } L.push(v); } else spot.set(h, [v]); }
    { const all = this.E.filter(e => e.from < 1e8).map(e => ({ e, c: crease(e.seg), b: boxOf(e.seg) })), cid = new Map(); let nc = 0; for (const q of all) { if (!cid.has(q.c)) cid.set(q.c, nc++); q.id = cid.get(q.c); }
      this.folds = []; for (let v = 0; v < K.length; v++) { const x = P[2 * v], y = P[2 * v + 1], m = new Map(); for (const q of all) { if (x < q.b[0] - WIDE || x > q.b[2] + WIDE || y < q.b[1] - WIDE || y > q.b[3] + WIDE) continue; const d = segDist([x, y], q.e.seg[0], q.e.seg[1]); if (d < WIDE && (!m.has(q.id) || d < m.get(q.id)[1])) m.set(q.id, [q.e, d]); } this.folds.push(m.size ? [...m.values()] : null); } }
    this.n = K.length; this.p = new Float32Array(P); this.k = new Uint16Array(K); this.tri = new Uint32Array(I); this.nearE = nearE; this.nearD = nearD;
    this.pos = new Float32Array(this.n * 3); this.nor = new Float32Array(this.n * 3); this.rest = []; this.up = []; this.role = new Map(); this.map = new Map(); this.fix = new Map();
  }
  /* which face of state s each final face belongs to */
  anc(s) { if (this.up[s]) return this.up[s]; const m = new Map(this.g.states[s].map((f, i) => [f.id, i])); return this.up[s] = Uint16Array.from(this.F, f => { let i = f.id; while (!m.has(i)) { i = this.g.parent.get(i); if (i === undefined) throw Error('lost face'); } return m.get(i); }); }

  /* the model lying still in state s: where every point is, and how high the layers under it lift it */
  flat(s) {
    if (this.rest[s]) return this.rest[s]; const { TH: THICK, GAP, SLOPE, KER } = this, S = this.g.states[s], A = this.anc(s), G = S.map(f => f.poly.map(p => ap(f.T, p))), n = this.n, x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n);
    for (let v = 0; v < n; v++) { const M = S[A[this.k[v]]].T, a = this.p[2 * v], b = this.p[2 * v + 1]; x[v] = M[0] * a + M[2] * b + M[4]; y[v] = M[1] * a + M[3] * b + M[5]; }
    const live = S.map(f => !f.gone), reg = S.map((_, i) => i), root_ = i => reg[i] === i ? i : reg[i] = root_(reg[i]), N = neighbours(S).filter(e => live[e.i] && live[e.j]); for (const e of N) if (same(S[e.i].T, S[e.j].T)) reg[root_(e.i)] = root_(e.j);
    const segs = S.map(() => []); for (const e of N) if (!same(S[e.i].T, S[e.j].T)) { const t = e.seg.map(p => ap(S[e.i].T, p)); segs[root_(S[e.i].z > S[e.j].z ? e.i : e.j)].push(t); }
    const bx = boxOf(G.filter((_, i) => live[i]).flat()), pad = .03, x0 = bx[0] - pad, y0 = bx[1] - pad, W = Math.max(bx[2] - bx[0], bx[3] - bx[1]) + 2 * pad, R = 150, c = W / (R - 1), out = KER + c, H = new Float32Array(R * R), total = new Uint8Array(R * R), left = [], raw = [];
    const cover = G.map((P, k) => { if (!live[k]) return []; const b = boxOf(P), L = [], sgn = Math.sign(root.Fold.area(P)), E = P.map((a, i) => { const e = unit(sub(P[(i + 1) % P.length], a)); return [-e[1] * sgn, e[0] * sgn, a]; }).filter(e => !isNaN(e[0]));
      for (let j = Math.max(0, Math.floor((b[1] - out - y0) / c)); j <= Math.min(R - 1, Math.ceil((b[3] + out - y0) / c)); j++) for (let i = Math.max(0, Math.floor((b[0] - out - x0) / c)); i <= Math.min(R - 1, Math.ceil((b[2] + out - x0) / c)); i++) { const px = x0 + i * c, py = y0 + j * c; let ok = true; for (const e of E) if ((px - e[2][0]) * e[0] + (py - e[2][1]) * e[1] < -out) { ok = false; break; } if (ok) L.push(j * R + i); } return L; });
    cover.forEach(L => L.forEach(i => total[i]++));
    for (const f of [...S.keys()].filter(i => live[i]).sort((a, b) => S[a].z - S[b].z)) {
      const sg = segs[root_(f)], Q = H.slice(), b = boxOf(G[f]), i0 = Math.max(0, Math.floor((b[0] - x0) / c) - 5), i1 = Math.min(R - 1, Math.ceil((b[2] - x0) / c) + 5), j0 = Math.max(0, Math.floor((b[1] - y0) / c) - 5), j1 = Math.min(R - 1, Math.ceil((b[3] - y0) / c) + 5);
      if (sg.length) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = [x0 + i * c, y0 + j * c], o = j * R + i; let m = 9; for (const t of sg) m = Math.min(m, segDist(q, t[0], t[1])); Q[o] += Math.min(GAP, SLOPE * m) / (1 + .9 * Math.max(0, total[o] - 1)); }
      raw[f] = Q; for (const i of cover[f]) { H[i] = Math.max(H[i], Q[i] + THICK); total[i]--; }
    }
    /* where the sheet lies alone, with nothing over or under it */
    const alone = new Uint8Array(R * R); for (let k = 0; k < G.length; k++) if (live[k]) { const P = G[k], sg = Math.sign(root.Fold.area(P)), E = P.map((a, i) => { const e = unit(sub(P[(i + 1) % P.length], a)); return [-e[1] * sg, e[0] * sg, a]; }).filter(e => !isNaN(e[0])); for (const i of cover[k]) { const px = x0 + i % R * c, py = y0 + Math.floor(i / R) * c; let ok = true; for (const e of E) if ((px - e[2][0]) * e[0] + (py - e[2][1]) * e[1] <= 1e-7) { ok = false; break; } if (ok) alone[i]++; } }
    const single = (a, b) => { const i = clamp((a - x0) / c, 1, R - 3) | 0, j = clamp((b - y0) / c, 1, R - 3) | 0; for (let v = -1; v < 3; v++) for (let u = -1; u < 3; u++) if (alone[(j + v) * R + i + u] > 1) return false; return true; };
    const O = [[0, 0]]; for (let i = 0; i < 6; i++) O.push([Math.cos(i * 1.0472) * KER, Math.sin(i * 1.0472) * KER]);
    const lift = (f, a, b) => { const Q = raw[f]; let t = 0; for (const o of O) { const u = clamp((a + o[0] - x0) / c, 0, R - 1.001), v = clamp((b + o[1] - y0) / c, 0, R - 1.001), i = u | 0, j = v | 0, fu = u - i, fv = v - j, q = j * R + i; t += (Q[q] * (1 - fu) + Q[q + 1] * fu) * (1 - fv) + (Q[q + R] * (1 - fu) + Q[q + R + 1] * fu) * fv; } return t / O.length; };
    for (let v = 0; v < n; v++) {
      const k = this.k[v], f = A[k]; if (!live[f]) { x[v] = (bx[0] + bx[2]) / 2; y[v] = (bx[1] + bx[3]) / 2; z[v] = .001; continue; } const a = x[v], b = y[v], z0 = lift(f, a, b); let h = z0; const E = this.nearE[v], D = this.nearD[v], one = single(a, b);
      /* a crease that has been opened again: where the sheet lies alone it keeps a soft fold there */
      if (one && this.folds[v]) { let up = 0; for (const [e, d] of this.folds[v]) { if (s < e.from || !same(S[A[e.i]].T, S[A[e.j]].T)) continue; const q = d / WIDE, am = .0056 * e.wt; up += e.s * det(S[f].T) > 0 ? am * 6.75 * q * (1 - q) * (1 - q) : am * (1 - q) * (1 - q); } h += Math.min(up, .009); }
      for (let i = 0; i < E.length; i++) {
        const e = E[i], m = A[e.i === k ? e.j : e.i]; if (!live[m]) continue; if (m !== f && !same(S[f].T, S[m].T)) { const z1 = lift(m, a, b), r = clamp(.5 * Math.abs(z1 - z0) + .0012, .0014, .0045); if (D[i] < r) { const q = 1 - D[i] / r; h += Math.max(-.34 * THICK, Math.min(.34 * THICK, (z1 - z0) * .4)) * (1 - Math.sqrt(1 - q * q)); } }
        else if (!one && s >= e.from) { const q = D[i] / NEAR; if (q < 1) { const am = .5 * THICK * e.wt; h += e.s * det(S[f].T) > 0 ? am * 6.75 * q * (1 - q) * (1 - q) : am * (1 - q) * (1 - q); } }
      }
      const r = Math.hypot(a, b); z[v] = h + .0011 * (1 + Math.sin(a * 5.3 + 1.1) * Math.cos(b * 4.4 - .6)) + .02 * Math.max(0, r - .42) ** 2 + .0004;
    }
    return left, this.rest[s] = { x, y, z, box: bx };
  }
  layers(s, ph) {
    if (!this.lay) this.lay = []; if (ph && ph.pose) { if (ph.lay) return ph.lay; const L = this.layers(s), S = this.g.states[s], A = this.anc(s), own = f => ph.plates.findIndex(p => p.ids.has(f.id)), lo = new Map(), e = Math.min(.0008, .05 / S.length); S.forEach(f => { const o = own(f); lo.set(o, Math.min(lo.get(o) ?? 1e9, f.z)); }); const a = new Float32Array(L.length); for (let v = 0; v < this.n; v++) { const f = S[A[this.k[v]]]; a[v] = (f.z - lo.get(own(f))) * e * Math.sign(det(f.T)); } return ph.lay = a; } if (this.lay[s]) return this.lay[s]; const S = this.g.states[s], A = this.anc(s), e = Math.min(.0006, .036 / S.length), a = new Float32Array(this.n); for (let v = 0; v < this.n; v++) { const f = S[A[this.k[v]]]; a[v] = f.z * e * Math.sign(det(f.T)); } return this.lay[s] = a; }
  order(ph, t) { const L = this.order0(ph, t); if (!(ph.kind === 'warp' || ph.kind === 'puff' || ph.kind === 'curl' || this.ends(this.g.phases.indexOf(ph)))) return L; const C = this.far || (this.far = new Map()); if (!C.has(L)) { if (C.size > 24) C.clear(); C.set(L, L.map(v => v * (this.g.thin ? 1.8 : 3.6))); } return C.get(L); }
  order0(ph, t) { if (!ph.pose || ph.kind === 'curl' || ph.kind === 'puff' || ph.kind === 'miura' || ph.kind === 'warp') return this.layers(t < .5 ? ph.a : ph.b); if (ph.kind === 'rig') { if (t >= .25 || ph.first === false) return this.layers(ph.H); const A = this.layers(ph.a), B = this.layers(ph.H), k = smooth(t * 4), o = new Float32Array(A.length); for (let i = 0; i < o.length; i++) o[i] = A[i] * (1 - k) + B[i] * k; return o; } if (t >= .25) return this.layers(ph.a, ph); const A = this.layers(ph.a), B = this.layers(ph.a, ph), k = smooth(t * 4), o = new Float32Array(A.length); for (let i = 0; i < o.length; i++) o[i] = A[i] * (1 - k) + B[i] * k; return o; }
  roles(ph) { if (this.role.has(ph)) return this.role.get(ph); const S = this.g.states[ph.at], A = this.anc(ph.at), r = Uint8Array.from(this.F, (_, k) => ph.mv.has(S[A[k]].id) ? 1 : ph.st.has(S[A[k]].id) ? 2 : 0); this.role.set(ph, r); return r; }

  /* the shape at moment t (0 to 1) of a phase */
  shape(ph, t0) { this.base(ph, t0); this.keep(ph, t0); this.normals(ph, ph.rev ? 1 - t0 : t0); return this.pos; }
  base(ph, t) {
    const out = this.pos, n = this.n; if (ph.rev) t = 1 - t;
    if (ph.kind === 'fold') this.bend(ph, t);
    else if (ph.kind === 'sim') this.play(ph, t);
    else if (ph.kind === 'reverse') this.push(ph, t);
    else if (ph.kind === 'cut') this.snip(ph, t);
    else if (ph.kind === 'rig') this.rig(ph, t);
    else if (ph.kind === 'slide') this.move(ph, t);
    else if (ph.kind === 'sink') this.sink(ph, t);
    else if (ph.kind === 'miura') this.miura(ph, t);
    else if (ph.kind === 'copy') this.lay2(ph, t);
    else if (ph.kind === 'curl') this.roll(ph, t);
    else if (ph.kind === 'puff') this.puff(ph, t);
    else {
      const A = this.flat(ph.a), B = this.flat(ph.b), e = smooth(t), an = ph.kind === 'turn' ? Math.PI * e : 0, co = Math.cos(an), si = Math.sin(an), cx = ph.cx || 0; let lo = 9; const R = ph.kind === 'rot' ? spin(ph.deg * e) : null;
      for (let v = 0; v < n; v++) { const o = 3 * v; if (R) { const q = ap(R, [A.x[v], A.y[v]]); out[o] = q[0]; out[o + 1] = q[1]; out[o + 2] = mix(A.z[v], B.z[v], e); } else if (an) { const u = A.x[v] - cx, bow = .1 * si * u * u; out[o] = cx + u * co + (A.z[v] + bow) * si; out[o + 1] = A.y[v]; out[o + 2] = -u * si + (A.z[v] + bow) * co + (A.z[v] + B.z[v]) * e; } else { out[o] = A.x[v]; out[o + 1] = A.y[v]; out[o + 2] = A.z[v]; } if (out[o + 2] < lo) lo = out[o + 2]; }
      if (an) { const g = (lo < .0004 ? .0004 - lo : 0) + .03 * si; for (let v = 0; v < n; v++) out[3 * v + 2] += g; }
    }
  }
  /* parts that were bent, rolled or stood up earlier stay as they are while other parts move, travel with a part that slides, and ease back flat when they are folded again */
  parts() { if (this.comp) return this.comp; const r = this.F.map((_, i) => i), f = i => r[i] === i ? i : r[i] = f(r[i]); for (const e of this.E) r[f(e.i)] = f(e.j); return this.comp = Uint16Array.from(this.F, (_, i) => f(i)); }
  ends(i) {
    if (i < 0) return null; this.end = this.end || []; if (this.end[i] !== undefined) return this.end[i]; const ph = this.g.phases[i], prev = this.ends(i - 1), posing = ph.pose || ph.kind === 'warp'; if (!prev && !posing) return this.end[i] = null; const sv = this.pos; this.pos = new Float32Array(3 * this.n); this.base(ph, 1); this.keep(ph, 1); const E = this.pos; this.pos = sv; const C = this.parts(), F = this.flat(ph.rev ? ph.a : ph.b), on = new Uint8Array(this.F.length); let any = false;
    for (let v = 0; v < this.n; v++) { const c = C[this.k[v]]; if (on[c]) continue; if (Math.abs(E[3 * v] - F.x[v]) + Math.abs(E[3 * v + 1] - F.y[v]) + Math.abs(E[3 * v + 2] - F.z[v]) > .004) { on[c] = 1; any = true; } } const S = this.g.states[ph.b], up = this.anc(ph.b); return this.end[i] = any ? { on, pos: E, soft: ph.soft || null, sim: (ph.kind === 'sim' && ph.pose) || !!(prev && prev.sim), gone: this.F.map((_, k) => !!S[up[k]].gone) } : null;
  }
  keep(ph, t) {
    if (ph.i === undefined) this.g.phases.forEach((p, i) => p.i = i); const prev = ph.reset ? null : this.ends(ph.i - 1); if (!prev && ph.kind !== 'warp') { ph.soft = ph.pose ? null : []; return; } const o = this.pos, n = this.n, C = this.parts(), tt = ph.rev ? 1 - t : t;
    /* only bends so far, and nothing that would move them off their lines: bend the new shape in the same way */
    const list = !prev ? [] : prev.soft, plain = list && !ph.pose && !['turn', 'rot', 'miura'].includes(ph.kind) && !(ph.kind === 'slide' && list.some(([q, w]) => { this.mask(q, w); const S = this.g.states[ph.a], up = this.anc(ph.a); return this.F.some((_, k) => w.mask[k] && ph.plates.some(p => p.ids.has(S[up[k]].id))); }));
    if (plain) { for (const [q, w] of list) this.warp(q, w, 1); ph.soft = ph.kind === 'warp' ? [...list, ...ph.warps.map(w => [ph, w])] : list; }
    else if (prev) { ph.soft = null; if (!ph.hits) { const S = this.g.states[ph.a], up = this.anc(ph.a), SB = this.g.states[ph.b], ub = this.anc(ph.b), h = new Uint8Array(this.F.length), all = ph.kind === 'turn' || ph.kind === 'rot' || ph.kind === 'miura'; this.F.forEach((_, k) => { const a = S[up[k]].id, b = SB[ub[k]].id; if (all || (ph.mv && (ph.mv.has(a) || ph.mv.has(b))) || (ph.kind === 'reverse' && (ph.ids.tf.has(b) || ph.ids.tb.has(b))) || (ph.kind === 'sink' && ph.ids.has(b)) || (ph.kind === 'sim' && ph.plates.some(p => p.ids.has(a) || p.ids.has(this.g.states[ph.at ?? ph.a][this.anc(ph.at ?? ph.a)[k]].id))) || (ph.kind === 'rig' && !S[up[k]].gone && ph.byId && ph.byId.get(a)?.length) || (ph.kind === 'rig' && !ph.byId)) h[C[k]] = 1; }); ph.hits = h; ph.rides = ph.kind === 'slide' ? this.F.map((_, k) => ph.plates.findIndex(p => p.ids.has(S[up[k]].id))) : null; }
      /* from one shape in space straight to the next */
      const direct = ph.kind === 'sim' && ph.pose && !ph.span && prev.sim; if (direct && t < 1) this.base(ph, 1); const w = direct ? 1 - smooth(t) : 1 - smooth(t * 3), E = prev.pos; for (let v = 0; v < n; v++) { const k = this.k[v]; if (!prev.on[C[k]] || prev.gone[k]) continue; const i = 3 * v; if (ph.hits[C[k]]) { for (let q = 0; q < 3; q++) o[i + q] += (E[i + q] - o[i + q]) * w; continue; }
        const r = ph.rides ? ph.rides[k] : -1; if (r < 0) { const off = ph.kind === 'cut' && ph.off.has(this.g.states[ph.b][this.anc(ph.b)[k]].id); if (off && t > .97) continue; const q = off ? smooth((t - .25) / .7) * .34 : 0; o[i] = E[i] + (off ? ph.n[0] * q : 0); o[i + 1] = E[i + 1] + (off ? ph.n[1] * q : 0); o[i + 2] = E[i + 2]; continue; } const p = ph.plates[r], q = ph.mid[r], e = smooth(clamp(t * (1 + p.after) - p.after)), dx = E[i] - q.x, dy = E[i + 1] - q.y, c = Math.cos(q.a * e), s = Math.sin(q.a * e); o[i] = mix(q.x, q.X, e) + dx * c - dy * s; o[i + 1] = mix(q.y, q.Y, e) + dx * s + dy * c; o[i + 2] = E[i + 2] + p.lift * Math.sin(Math.PI * e) + (p.up || 0) * e; } }
    else ph.soft = ph.warps.map(w => [ph, w]);
    if (ph.kind === 'warp') for (const w of ph.warps) this.warp(ph, w, smooth(tt));
  }
  mask(ph, w) { if (w.mask && w.maskOf === this) return; const S = this.g.states[ph.a], up = this.anc(ph.a); w.mask = Uint8Array.from(this.F, (_, k) => !w.ids || w.ids.has(S[up[k]].id) ? 1 : 0); w.maskOf = this; }
  /* bends without a crease and moves in space. Each changes the points of its own part, from wherever they are now */
  warp(ph, w, e) {
    const o = this.pos, n = this.n; this.mask(ph, w); const on = v => w.mask[this.k[v]], P = w.P, N = w.n, U = N ? [-N[1], N[0]] : null; if (e <= 0 && !w.from) return;
    if (w.type === 'curl') { const th = mix(w.from || 0, w.deg, e) * Math.PI / 180, W = w.w, FL = w.flat ? this.flat(ph.a) : null; for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - P[0], y = o[i + 1] - P[1], s = x * N[0] + y * N[1], far = FL ? (FL.x[v] - P[0]) * N[0] + (FL.y[v] - P[1]) * N[1] : s; if (far <= 0) continue; let T = th; if (w.taper) { const l = (x * U[0] + y * U[1] - w.taper[0]) / w.taper[1]; T *= Math.max(0, 1 - l * l); } const k = T / W, g = Math.min(far, W), f = k * g, X = Math.abs(k) < 1e-6 ? s : Math.sin(f) / k + (s - g) * Math.cos(f), Z = Math.abs(k) < 1e-6 ? 0 : (1 - Math.cos(f)) / k + (s - g) * Math.sin(f), h = o[i + 2] - (w.z || 0); o[i] += N[0] * (X - s - h * Math.sin(f)); o[i + 1] += N[1] * (X - s - h * Math.sin(f)); o[i + 2] = (w.z || 0) + Z + h * Math.cos(f); } }
    else if (w.type === 'spiral') { /* rolled up from the far end towards the line */ const L = w.len, b = w.pitch, r0 = w.r, R = q => Math.sqrt(r0 * r0 + b * q / Math.PI), A = q => 2 * Math.PI / b * (R(q) - r0), got = L * e, s0 = L - got, Re = R(got), Ae = A(got); for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - P[0], y = o[i + 1] - P[1], s = x * N[0] + y * N[1]; if (s <= s0) continue; const q = Math.max(0, L - s), r = R(q), a = Ae - A(q), h = Math.min(o[i + 2] - (w.z || 0), b * .8), rr = r - h, ns = s0 + rr * Math.sin(a); o[i] += N[0] * (ns - s); o[i + 1] += N[1] * (ns - s); o[i + 2] = (w.z || 0) + Re - rr * Math.cos(a); } }
    else if (w.type === 'cone') { const k0 = 1 / (w.from || 1), k = 1 / (k0 + (1 / w.k - k0) * e), ca = Math.sqrt(1 - k * k), d = N, tt = U, m = w.over; for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - P[0], y = o[i + 1] - P[1], z = o[i + 2] - (w.z || 0), rho = Math.hypot(x, y); if (rho < 1e-6) continue; const ph_ = Math.atan2(x * tt[0] + y * tt[1], x * d[0] + y * d[1]), ps = ph_ / k, c = Math.cos(ps), s = Math.sin(ps); let h = z; if (m && ps * m > Math.PI * .72) h -= .007 * smooth((ps * m - Math.PI * .72) / .8); /* axis a = d*ca + up*k, r0 = d*k - up*ca */ const gd = ca * ca + k * c * k, gt = k * s, gz = ca * k - k * c * ca, nd = ca * k - ca * c * k, nt = -ca * s, nz = k * k + ca * c * ca; const D = rho * gd + h * nd, T = rho * gt + h * nt; o[i] = P[0] + d[0] * D + tt[0] * T; o[i + 1] = P[1] + d[1] * D + tt[1] * T; o[i + 2] = (w.z || 0) + rho * gz + h * nz; } }
    else if (w.type === 'twist') { const zc = w.zc ?? .004; for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - P[0], y = o[i + 1] - P[1], s = x * N[0] + y * N[1], l = x * U[0] + y * U[1], z = o[i + 2] - zc, a = w.deg * Math.PI / 180 * e * clamp(s / w.len), c = Math.cos(a), q = Math.sin(a), sq = w.pinch ? 1 - w.pinch * e * Math.exp(-(((s - w.at) / w.wide) ** 2)) : 1, l1 = sq * (l * c - z * q), z1 = sq * (l * q + z * c); o[i] = P[0] + N[0] * s + U[0] * l1; o[i + 1] = P[1] + N[1] * s + U[1] * l1; o[i + 2] = zc + z1; } }
    else if (w.type === 'fan') { /* a bundle of N pleats opens round the held end P, lengthwise along N. Which pleat a point is on comes from the open sheet */ const p = w.width, dth = w.deg * Math.PI / 180 * e / w.N, st = smooth(e * 4), sp = Math.sin(st * Math.PI / 2); for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - P[0], y = o[i + 1] - P[1], r = x * N[0] + y * N[1] + (w.r0 || 0), l = x * U[0] + y * U[1], q0 = w.ax0[0] * this.p[2 * v] + w.ax0[1] * this.p[2 * v + 1] + w.ax0[2], tr = clamp(((w.both ? Math.abs(q0) : q0) - w.lo) / w.pw, 0, w.N), j = Math.min(w.N - 1, Math.floor(tr)), sd = w.halves ? (w.hx[0] * this.p[2 * v] + w.hx[1] * this.p[2 * v + 1] + w.hx[2] > 0 ? 1 : -1) : 1, an = w.halves ? sd * tr * dth : (tr - w.N / 2) * dth * w.way, arc = Math.abs(r * dth), H = Math.sqrt(Math.max(0, p * p - arc * arc)), tri = j % 2 ? 1 - (tr - j) : tr - j, X = r * Math.cos(an), Y = r * Math.sin(an) + (j - w.N / 2) * w.way * .0022 * (1 - e); o[i] = P[0] + N[0] * (X - (w.r0 || 0)) + U[0] * (mix(l - w.l0 - p / 2, Y, sp) + w.l0 + p / 2); o[i + 1] = P[1] + N[1] * (X - (w.r0 || 0)) + U[1] * (mix(l - w.l0 - p / 2, Y, sp) + w.l0 + p / 2); o[i + 2] = mix(o[i + 2], H * tri + o[i + 2] * .3, sp) + .0006; } }
    else if (w.type === 'flaps') { /* flaps that share one axis, like the four of a waterbomb base, spread round it: the upper layers to one side, the lower ones to the other */ const S = this.g.states[ph.a], up = this.anc(ph.a); if (w.cut === undefined) { const Z = this.F.map((_, k) => w.mask[k] ? S[up[k]].z : -1).filter(z => z >= 0).sort((a, b) => a - b); w.cut = w.mid ?? Z[Z.length >> 1]; } if (w.ribs) { /* more than two flaps to a side: spread evenly, top one first */ if (!w.tk) { const L = this.F.map(() => [0, 0]); for (let v = 0; v < n; v++) { const i = 3 * v; L[this.k[v]][0] += (o[i] - P[0]) * U[0] + (o[i + 1] - P[1]) * U[1]; L[this.k[v]][1]++; } w.tk = this.F.map(() => 0); for (const sd of [1, -1]) { const K = this.F.map((_, k) => k).filter(k => w.mask[k] && L[k][1] && L[k][0] / L[k][1] * sd > 0).sort((x, y) => S[up[y]].z - S[up[x]].z), m = K.length / w.ribs; K.forEach((k, r) => { w.tk[k] = 1 - 2 * Math.floor(r / m) / (w.ribs - 1); }); } } for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - P[0], y = o[i + 1] - P[1], l = x * U[0] + y * U[1], s = Math.sign(l) || 1, A = w.deg * Math.PI / 180 * e * w.tk[this.k[v]], c = Math.cos(A), q = Math.sin(A), h = o[i + 2], l1 = s * (Math.abs(l) * c - h * q), z1 = Math.abs(l) * q + h * c; o[i] += U[0] * (l1 - l); o[i + 1] += U[1] * (l1 - l); o[i + 2] = z1; } } else { const a = w.deg * Math.PI / 180 * e, c = Math.cos(a), q = Math.sin(a), zc = w.zc || 0; for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - P[0], y = o[i + 1] - P[1], l = x * U[0] + y * U[1], s = Math.sign(l) || 1, t = S[up[this.k[v]]].z >= w.cut ? 1 : -1, h = o[i + 2] - zc, l1 = s * (Math.abs(l) * c - h * t * q * t), z1 = Math.abs(l) * q * t + h * c; o[i] += U[0] * (l1 - l); o[i + 1] += U[1] * (l1 - l); o[i + 2] = zc + z1; } } }
    else if (w.type === 'hull') { const S = this.g.states[ph.a], up = this.anc(ph.a), F = w.phi * e; if (F > 1e-4) for (let v = 0; v < n; v++) { if (!on(v)) continue; const q = w.of.get(S[up[this.k[v]]].id); if (!q) continue; const i = 3 * v, t = Math.max(0, Math.min(1, (o[i + 1] - w.yb) / (w.yt - w.yb))), W = q[1] ? w.wb + (w.wt - w.wb) * t : Math.max(1e-4, w.wb * (1 - t)), s = Math.max(-1, Math.min(1, o[i] / W)); o[i] = W / F * Math.sin(F * s); o[i + 2] += q[0] * W / F * (Math.cos(F * s) - Math.cos(F)); } }
    else if (w.type === 'peel') { /* beyond the line the upper layers curl to one side, the lower ones to the other, like petals */ const S = this.g.states[ph.a], up = this.anc(ph.a); if (w.cut === undefined) { const Z = this.F.map((_, k) => w.mask[k] ? S[up[k]].z : -1).filter(z => z >= 0).sort((x, y) => x - y); w.cut = Z[Z.length >> 1]; } const T = w.deg * Math.PI / 180 * e, W = w.w; for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, s = (o[i] - P[0]) * N[0] + (o[i + 1] - P[1]) * N[1]; if (s <= 0) continue; const k = T / W, g = Math.min(s, W), f = k * g, X = Math.abs(k) < 1e-6 ? s : Math.sin(f) / k + (s - g) * Math.cos(f), Z = Math.abs(k) < 1e-6 ? 0 : (1 - Math.cos(f)) / k + (s - g) * Math.sin(f), q = S[up[this.k[v]]].z >= w.cut ? 1 : -1; o[i] += N[0] * (X - s); o[i + 1] += N[1] * (X - s); o[i + 2] += q * Z; } }
    else if (w.type === 'rim') { /* everything further out than r bends up all round, like the rim of a dish */ const A = w.deg * Math.PI / 180 * e, W = w.w; for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - P[0], y = o[i + 1] - P[1], r = Math.hypot(x, y), s = r - w.r; if (s <= 0) continue; const g = Math.min(s, W), k = A / W, f = k * g, X = Math.abs(k) < 1e-6 ? s : Math.sin(f) / k + (s - g) * Math.cos(f), Z = Math.abs(k) < 1e-6 ? 0 : (1 - Math.cos(f)) / k + (s - g) * Math.sin(f), h = o[i + 2], q = (w.r + X - h * Math.sin(f)) / r; o[i] = P[0] + x * q; o[i + 1] = P[1] + y * q; o[i + 2] = Z + h * Math.cos(f); } }
    else if (w.type === 'place') { /* from where it lies straight to its place in a solid */ const M = blend([1, 0, 0, 0, 1, 0, 0, 0, 1, ...w.C], [...w.R, ...w.to], e), h = (w.hop || 0) * Math.sin(Math.PI * e); for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - w.C[0], y = o[i + 1] - w.C[1], z = o[i + 2] - w.C[2]; o[i] = M[0] * x + M[1] * y + M[2] * z + M[9]; o[i + 1] = M[3] * x + M[4] * y + M[5] * z + M[10]; o[i + 2] = M[6] * x + M[7] * y + M[8] * z + M[11] + h; } }
    else if (w.type === 'swing') { const T = w.deg * Math.PI / 180 * e; for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - P[0], y = o[i + 1] - P[1], a = T * smooth(Math.hypot(x, y) / w.r), c = Math.cos(a), q = Math.sin(a); o[i] = P[0] + x * c - y * q; o[i + 1] = P[1] + x * q + y * c; o[i + 2] += .004 * e; } }
    else if (w.type === 'star') { /* a flat stack creased like the spokes of a wheel round C goes up or down: every second spoke rises by deg, the ones between follow so that nothing stretches */ const n2 = w.N * 2, de = Math.PI / w.N, a = Math.abs(w.deg) * Math.PI / 180 * e, sg = Math.sign(w.deg), cd = Math.cos(de), R0 = Math.hypot(Math.cos(a) * cd, Math.sin(a)), b = Math.atan2(Math.sin(a), Math.cos(a) * cd) - Math.acos(Math.min(1, cd / R0)), dir = i => { const t = w.start + i * de, l = i % 2 ? b : a; return [Math.cos(t) * Math.cos(l), Math.sin(t) * Math.cos(l), Math.sin(l) * sg]; }, D = Array.from({ length: n2 }, (_, i) => dir(i)), sd = Math.sin(de);
      for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i] - P[0], y = o[i + 1] - P[1], z = o[i + 2], r = Math.hypot(x, y); if (r < 1e-7) continue; let f = (Math.atan2(y, x) - w.start) / de; f = ((f % n2) + n2) % n2; const k = Math.min(n2 - 1, Math.floor(f)), t = (f - k) * de, A = D[k], B = D[(k + 1) % n2], p = r * Math.sin(de - t) / sd, q = r * Math.sin(t) / sd; let nx = A[1] * B[2] - A[2] * B[1], ny = A[2] * B[0] - A[0] * B[2], nz = A[0] * B[1] - A[1] * B[0]; const l = Math.hypot(nx, ny, nz) || 1; o[i] = P[0] + p * A[0] + q * B[0] + nx / l * z; o[i + 1] = P[1] + p * A[1] + q * B[1] + ny / l * z; o[i + 2] = p * A[2] + q * B[2] + nz / l * z; } }
    else if (w.type === 'puff') { const S = this.g.states[ph.a], up = this.anc(ph.a), A = this.flat(ph.a); if (!w.in) { const G = this.F.map((f, k) => w.mask[k] && !S[up[k]].gone ? f.poly.map(p => ap(S[up[k]].T, p)) : null).filter(Boolean), H = hullOf(G.flat()), E = H.map((a, i) => { const u = unit(sub(H[(i + 1) % H.length], a)); return [a, [-u[1], u[0]]]; }), b = boxOf(H); let m = 0; w.in = new Float32Array(n); for (let v = 0; v < n; v++) { if (!on(v)) continue; let d = 9; for (const [a, k] of E) d = Math.min(d, (A.x[v] - a[0]) * k[0] + (A.y[v] - a[1]) * k[1]); w.in[v] = Math.max(0, d); m = Math.max(m, d); } for (let v = 0; v < n; v++) w.in[v] /= m || 1; w.c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; const Z = this.F.map((_, k) => w.mask[k] ? S[up[k]].z : -1).filter(z => z >= 0).sort((a, b) => a - b); w.cut = w.mid ?? Z[Z.length >> 1]; }
      for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, q = w.in[v], dome = Math.sqrt(Math.max(0, 1 - (1 - q) ** 2)), top = S[up[this.k[v]]].z >= w.cut, k = 1 - .13 * e; o[i] = w.c[0] + (o[i] - w.c[0]) * k; o[i + 1] = w.c[1] + (o[i + 1] - w.c[1]) * k; o[i + 2] += e * w.high * (top ? dome : (w.both ? -.9 : .1) * dome); } }
    else if (w.type === 'move') { /* lift, turn about a point and set down */ const C = w.C; for (const [k, deg] of w.turns) { const a = deg * Math.PI / 180 * e, c = Math.cos(a), q = Math.sin(a), [I, J, K] = k === 'x' ? [1, 2] : k === 'y' ? [2, 0] : [0, 1]; void K; for (let v = 0; v < n; v++) { if (!on(v)) continue; const i = 3 * v, x = o[i + I] - C[I], y = o[i + J] - C[J]; o[i + I] = C[I] + x * c - y * q; o[i + J] = C[J] + x * q + y * c; } } const h = (w.hop || 0) * Math.sin(Math.PI * e); for (let v = 0; v < n; v++) if (on(v)) { const i = 3 * v; o[i] += w.to[0] * e; o[i + 1] += w.to[1] * e; o[i + 2] += w.to[2] * e + h; } }
    if (!w.float) { let lo = 9; for (let v = 0; v < n; v++) if (on(v)) lo = Math.min(lo, o[3 * v + 2]); const g = lo < .0004 ? .0004 - lo : w.rest ? (.0004 - lo) * e : 0; if (g) for (let v = 0; v < n; v++) if (on(v)) o[3 * v + 2] += g; }
  }
  /* another piece folded the same way comes in from the side */
  lay2(ph, t) { const B = this.flat(ph.b), S = this.g.states[ph.b], up = this.anc(ph.b), o = this.pos, N = ph.plates.length; for (let v = 0; v < this.n; v++) { const w = ph.plates.findIndex(p => p.has(S[up[this.k[v]]].id)), i = 3 * v; o[i] = B.x[v]; o[i + 1] = B.y[v]; o[i + 2] = B.z[v]; if (w < 0) continue; const e = 1 - smooth(clamp((t * (1 + (N - 1) * .25) - w * .25))); if (!ph.from_) { const b = B.box, c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; ph.from_ = ph.plates.map(p => { const F = S.filter(f => p.has(f.id)), m = root.Fold.mean(F.map(f => ap(f.T, root.Fold.mean(f.poly)))), d = sub(m, c), l = Math.hypot(...d) || 1; return l < .02 ? [0, -1.5] : [d[0] / l * 1.5, d[1] / l * 1.5]; }); } o[i] += ph.from_[w][0] * e; o[i + 1] += ph.from_[w][1] * e; o[i + 2] += .05 * Math.sin(Math.PI * e); } }
  bend(ph, t) {
    /* the bend leaves layers at a fold a hair off where they come to rest, so that small difference is worked out once and eased in */
    let fix = this.fix.get(ph); if (!fix) { this.fix.set(ph, fix = new Float32Array(3 * this.n)); this.bend1(ph, 1); const B = this.flat(ph.b); for (let v = 0; v < this.n; v++) { fix[3 * v] = B.x[v] - this.pos[3 * v]; fix[3 * v + 1] = B.y[v] - this.pos[3 * v + 1]; fix[3 * v + 2] = B.z[v] - this.pos[3 * v + 2]; } }
    this.bend1(ph, t); const e = smooth(t), o = this.pos; let lo = 9; for (let i = 0; i < o.length; i++) o[i] += fix[i] * e; for (let i = 2; i < o.length; i += 3) if (o[i] < lo) lo = o[i]; if (lo < .0004) for (let i = 2; i < o.length; i += 3) o[i] += .0004 - lo;
  }
  bend1(ph, t) {
    const out = this.pos, n = this.n, A = this.flat(ph.a), B = this.flat(ph.b), role = this.roles(ph), { P, u, dir } = ph, N = ph.n, near = this.crest(ph, A, B, role), bA = near[0], bB = near[1];
    const swing = smooth(t / .76), press = clamp((t - .74) / .26), th = Math.PI * (.968 * swing + .032 * smooth(press)), e = smooth(t), w0 = Math.min(.62 * ph.reach, .36), w1 = Math.min(.17 * ph.reach, .05), wm = mix(w0, w1, Math.pow(swing, .7)) , c = (ph.e0 + ph.e1) / 2, half = Math.max(.01, (ph.e1 - ph.e0) / 2);
    for (let v = 0; v < n; v++) {
      const o = 3 * v, r = role[this.k[v]], x = A.x[v], y = A.y[v], dx = x - P[0], dy = y - P[1], s = dx * N[0] + dy * N[1];
      if (r) {
        const l = dx * u[0] + dy * u[1], q = clamp(press * 1.7 - .7 * Math.min(1, Math.abs(l - c) / half)), w = Math.max(2e-4, wm * (1 - smooth(q))), a = ph.pinned ? 0 : -w / 2, g = s - a;
        const d = mix(A.z[v] - bA, r === 1 ? bB - B.z[v] : B.z[v] - bB, e), base = mix(bA, bB, e);
        if (g > 0 && (r === 1 || s > -w)) {
          const k = th / w; let f, X, Y; if (g < w) { f = k * g; X = a + Math.sin(f) / (k || 1e-9); Y = (1 - Math.cos(f)) / (k || 1e-9); if (th < 1e-4) { X = s; Y = 0; } } else { f = th; if (th < 1e-4) { X = s; Y = 0; } else { X = a + Math.sin(th) / k + (g - w) * Math.cos(th); Y = (1 - Math.cos(th)) / k + (g - w) * Math.sin(th); } }
          const nx = -dir * Math.sin(f), h = X + d * nx; out[o] = P[0] + u[0] * l + N[0] * h; out[o + 1] = P[1] + u[1] * l + N[1] * h; out[o + 2] = base + dir * Y + d * Math.cos(f);
        } else { out[o] = x; out[o + 1] = y; out[o + 2] = base + d; }
      } else { out[o] = x; out[o + 1] = y; out[o + 2] = mix(A.z[v], B.z[v], e); }
    }
  }
  /* mean height of the fold itself before and after */
  crest(ph, A, B, role) { if (ph.crest && ph.crest.o === this) return ph.crest; let a = 0, b = 0, c = 0; for (let v = 0; v < this.n; v++) if (role[this.k[v]] === 1) { const s = (A.x[v] - ph.P[0]) * ph.n[0] + (A.y[v] - ph.P[1]) * ph.n[1]; if (s < 1e-4) { a += A.z[v]; b += B.z[v]; c++; } } const r = c ? [a / c, b / c] : [0, 0]; r.o = this; return ph.crest = r; }

  /* parts that move together: positions come from the solved frames, detail from the resting states */
  play(ph, t) {
    const sim = this.sims[ph.key]; if (!sim) { const A = this.flat(t < .5 ? ph.a : ph.b), o = this.pos; for (let v = 0; v < this.n; v++) { o[3 * v] = A.x[v]; o[3 * v + 1] = A.y[v]; o[3 * v + 2] = A.z[v]; } return; }
    if (ph.span) t = ph.span[0] + (ph.span[1] - ph.span[0]) * t; const m = this.link(ph, sim), A = this.flat(ph.a), B = ph.pose ? A : this.flat(ph.b), out = this.pos, n = this.n; this.frame(sim, t); const SG = this.g.states[ph.b], ug = this.anc(ph.b); const Q = this.fp, M = this.fn, e = smooth(t);
    for (let v = 0; v < n; v++) {
      const o = 3 * v, tr = m.tri[v]; if (tr < 0 || SG[ug[this.k[v]]].gone) { out[o] = A.x[v]; out[o + 1] = A.y[v]; out[o + 2] = mix(A.z[v], B.z[v], e); continue; }
      const a = sim.tri[3 * tr] * 3, b = sim.tri[3 * tr + 1] * 3, c = sim.tri[3 * tr + 2] * 3, wa = m.w[3 * v], wb = m.w[3 * v + 1], wc = m.w[3 * v + 2], d = mix(m.d0[v], m.d1[v], e);
      for (let i = 0; i < 3; i++) out[o + i] = (i === 0 ? m.off[0] : i === 1 ? m.off[1] : 0) + Q[a + i] * wa + Q[b + i] * wb + Q[c + i] * wc + (M[a + i] * wa + M[b + i] * wb + M[c + i] * wc) * d + m.e0[o + i] * (1 - e) + m.e1[o + i] * e;
    }
    if (ph.stand) this.stand(ph.stand, t); let lo = 9; for (let v = 0; v < n; v++) lo = Math.min(lo, out[3 * v + 2]); const g = lo < .0004 ? .0004 - lo : ph.stand && !ph.stand.lift ? (.0004 - lo) * e : 0; if (g) for (let v = 0; v < n; v++) out[3 * v + 2] += g;
  }
  /* a reverse fold: the front lifts like a page beside the line, and the closed edge of the tip swings round between front and back */
  push(ph, t) {
    const out = this.pos, n = this.n, A = this.flat(ph.a), B = this.flat(ph.b), g = this.g, up = this.anc(ph.b), S = g.states[ph.b], ua = this.anc(ph.a), SA = g.states[ph.a]; if (!ph.who) ph.who = Uint8Array.from(this.F, (_, k) => { const f = S[up[k]]; return f.gone ? 9 : ph.ids.tf.has(f.id) ? 1 : ph.ids.tb.has(f.id) ? 2 : SA[ua[k]].z >= ph.zf ? 3 : 0; });
    const { V, d, m, c, beta } = ph, e = smooth(t), open = Math.sin(Math.PI * t), phi = .62 * Math.pow(open, .8), gk = t < .5 ? mix(0, Math.cos(phi), smooth(t * 2)) : Math.cos(phi), psi0 = 2 * Math.atan(Math.tan(beta) * gk), psi = beta > Math.PI / 2 && psi0 > 0 ? psi0 - 2 * Math.PI : psi0, cb = [Math.cos(beta), Math.sin(beta)], R = Math.max(.12, ph.wide * 2.2), D = cb[1] || 1e-6;
    const F2 = [Math.cos(2 * phi), Math.sin(2 * phi)], mid = [Math.cos(phi), Math.sin(phi)], cp = Math.cos(psi), sp = Math.sin(psi); let ref = 0, cnt = 0; for (let v = 0; v < n; v += 7) if (ph.who[this.k[v]] === 1 || ph.who[this.k[v]] === 2) { ref += A.z[v]; cnt++; } ref /= cnt || 1;
    for (let v = 0; v < n; v++) {
      const o = 3 * v, w = ph.who[this.k[v]], X = A.x[v] - V[0], Y = A.y[v] - V[1], x = X * d[0] + Y * d[1], y = X * m[0] + Y * m[1], z = mix(A.z[v], B.z[v], e);
      if (w === 1 || w === 2) { /* along the crease and along the closed edge */
        const a = y / D, b = x - a * cb[0], cy = w === 1 ? F2 : [1, 0], px = a * cb[0] + b * cp, q1 = a * cb[1] * cy[0] + b * sp * mid[0], q2 = a * cb[1] * cy[1] + b * sp * mid[1]; out[o] = V[0] + d[0] * px + m[0] * q1; out[o + 1] = V[1] + d[1] * px + m[1] * q1; out[o + 2] = mix(ref, z, Math.abs(2 * t - 1) ** 2) + q2 + (z - ref) * .6 * (1 - Math.abs(2 * t - 1) ** 2);
      } else if (w === 3 && y > 0) { const s = -((A.x[v] - ph.P[0]) * ph.n[0] + (A.y[v] - ph.P[1]) * ph.n[1]), k = s < 0 ? 0 : 1 - smooth(s / R), an = 2 * phi * k * smooth(1.2 - y / (ph.wide * 3)); out[o] = V[0] + d[0] * x + m[0] * y * Math.cos(an); out[o + 1] = V[1] + d[1] * x + m[1] * y * Math.cos(an); out[o + 2] = z + y * Math.sin(an); }
      else { out[o] = w === 9 ? B.x[v] : A.x[v]; out[o + 1] = w === 9 ? B.y[v] : A.y[v]; out[o + 2] = z; }
    }
    this.settle(ph, t, A, B);
  }
  /* close the small difference between a worked-out move and the resting shapes at both ends */
  settle(ph, t, A, B) {
    const n = this.n, o = this.pos; if (!this.fix.has(ph)) { const k = [new Float32Array(3 * n), new Float32Array(3 * n)], keep = this.pos; this.fix.set(ph, null); for (const i of [0, 1]) { this.pos = new Float32Array(3 * n); ph.kind === 'rig' ? this.rig(ph, i) : this.push(ph, i); const F = i ? B : A; if (F) for (let v = 0; v < n; v++) { k[i][3 * v] = F.x[v] - this.pos[3 * v]; k[i][3 * v + 1] = F.y[v] - this.pos[3 * v + 1]; k[i][3 * v + 2] = F.z[v] - this.pos[3 * v + 2]; } } this.pos = keep; this.fix.set(ph, k); }
    const k = this.fix.get(ph); if (!k) return; const e = smooth(t), a = (1 - smooth(t * 1.6)), b = smooth((t - .375) * 1.6); let lo = 9; for (let i = 0; i < 3 * n; i++) o[i] += k[0][i] * a + k[1][i] * b; for (let i = 2; i < 3 * n; i += 3) if (o[i] < lo) lo = o[i]; if (lo < .0004) for (let i = 2; i < 3 * n; i += 3) o[i] += .0004 - lo;
  }
  /* scissors: the piece slides away and is gone */
  snip(ph, t) {
    const A = this.flat(ph.a), B = this.flat(ph.b), S = this.g.states[ph.b], up = this.anc(ph.b), o = this.pos, e = smooth((t - .25) / .7), g = t > .97 ? 1 : 0;
    for (let v = 0; v < this.n; v++) { const f = S[up[this.k[v]]], off = ph.off.has(f.id); o[3 * v] = off && !g ? A.x[v] + ph.n[0] * e * .34 : off ? B.x[v] : mix(A.x[v], B.x[v], f.gone ? 0 : 0); o[3 * v + 1] = off && !g ? A.y[v] + ph.n[1] * e * .34 : off ? B.y[v] : A.y[v]; o[3 * v + 2] = off && !g ? A.z[v] : mix(A.z[v], B.z[v], e); }
  }
  /* whole parts slide, swing round or flip over to their new place */
  move(ph, t) {
    const A = this.flat(ph.a), B = this.flat(ph.b), S = this.g.states[ph.a], up = this.anc(ph.a), o = this.pos, n = this.n; if (!ph.who) ph.who = this.F.map((_, k) => ph.plates.findIndex(p => p.ids.has(S[up[k]].id)));
    if (!ph.mid) ph.mid = ph.plates.map((p, i) => { let x = 0, y = 0, c = 0; for (let v = 0; v < n; v++) if (ph.who[this.k[v]] === i) { x += A.x[v]; y += A.y[v]; c++; } const M = p.M, d = det(M), a = Math.atan2(M[1], M[0]); x /= c || 1; y /= c || 1; return { x, y, flip: d < 0, a, X: M[0] * x + M[2] * y + M[4], Y: M[1] * x + M[3] * y + M[5] }; });
    const N = ph.plates.length; for (let v = 0; v < n; v++) { const w = ph.who[this.k[v]], i = 3 * v; if (w < 0) { const e = smooth(t); o[i] = mix(A.x[v], B.x[v], e); o[i + 1] = mix(A.y[v], B.y[v], e); o[i + 2] = mix(A.z[v], B.z[v], e); continue; }
      const p = ph.plates[w], q = ph.mid[w], e = smooth(clamp((t * (1 + p.after) - p.after))), dx = A.x[v] - q.x, dy = A.y[v] - q.y, h = p.lift * Math.sin(Math.PI * e), cx = mix(q.x, q.X, e), cy = mix(q.y, q.Y, e), z = mix(A.z[v], B.z[v], e);
      if (!q.flip) { const c = Math.cos(q.a * e), s = Math.sin(q.a * e); o[i] = cx + dx * c - dy * s; o[i + 1] = cy + dx * s + dy * c; o[i + 2] = z + h; }
      else { /* over like a page, about the axis that the flip leaves alone */ const ux = Math.cos(q.a / 2), uy = Math.sin(q.a / 2), l = dx * ux + dy * uy, r = -dx * uy + dy * ux, c = Math.cos(Math.PI * e), s = Math.sin(Math.PI * e); o[i] = cx + ux * l - uy * r * c; o[i + 1] = cy + uy * l + ux * r * c; o[i + 2] = z + Math.abs(r * s) * (r > 0 ? 1 : -1) + h + .3 * Math.abs(s) * p.lift * 4; } }
    let lo = 9; for (let i = 2; i < 3 * n; i += 3) lo = Math.min(lo, o[i]); if (lo < .0004) for (let i = 2; i < 3 * n; i += 3) o[i] += .0004 - lo;
  }
  /* the tip drops in through the top while the layers around it spread a little */
  sink(ph, t) {
    const A = this.flat(ph.a), B = this.flat(ph.b), S = this.g.states[ph.b], up = this.anc(ph.b), SA = this.g.states[ph.a], ua = this.anc(ph.a), o = this.pos, e = smooth(t), c = Math.cos(Math.PI * e), si = Math.sin(Math.PI * e);
    for (let v = 0; v < this.n; v++) { const i = 3 * v, k = this.k[v], z = mix(A.z[v], B.z[v], e), s = (A.x[v] - ph.P[0]) * ph.n[0] + (A.y[v] - ph.P[1]) * ph.n[1], front = SA[ua[k]].z > ph.mid; if (ph.ids.has(S[up[k]].id)) { const d = s * c; o[i] = A.x[v] + ph.n[0] * (d - s); o[i + 1] = A.y[v] + ph.n[1] * (d - s); o[i + 2] = z + .05 * si + (front ? 1 : -1) * s * si * .16; } else { const near = Math.max(0, 1 + s / .22); o[i] = A.x[v]; o[i + 1] = A.y[v]; o[i + 2] = z + (front ? .075 : 0) * si * smooth(near); } }
    let lo = 9; for (let i = 2; i < 3 * this.n; i += 3) lo = Math.min(lo, o[i]); if (lo < .0004) for (let i = 2; i < 3 * this.n; i += 3) o[i] += .0004 - lo;
  }
  miura(ph, t) {
    const o = this.pos, th = mix(ph.from, ph.to_, smooth(t)) * Math.PI / 180, { la: a, lb: b, g } = ph, sg = Math.sin(g), cg = Math.cos(g), q = Math.sqrt(1 + Math.cos(th) ** 2 * Math.tan(g) ** 2), H = a * Math.sin(th) * sg, S = b * Math.cos(th) * Math.tan(g) / q, L = a * Math.sqrt(1 - (Math.sin(th) * sg) ** 2), V = b / q;
    for (let v = 0; v < this.n; v++) { /* cell coordinates on the flat sheet */ const X = (this.p[2 * v] - ph.x0) / (b * sg), i = Math.min(ph.nx - 1, Math.max(0, Math.floor(X + 1e-6))), fu = X - i, off = (i % 2 ? 1 - fu : fu) * b * cg, Y = (this.p[2 * v + 1] - ph.y0 - off) / a, j = Math.min(ph.ny - 1, Math.max(0, Math.floor(Y + 1e-6))), fv = Y - j; o[3 * v] = (X - ph.nx / 2) * S; o[3 * v + 1] = (Y - ph.ny / 2) * L + (i % 2 ? 1 - fu : fu) * V - V / 2; o[3 * v + 2] = .001 + H * (j % 2 ? 1 - fv : fv); }
  }
  /* a soft roll with no crease */
  roll(ph, t) {
    const A = this.flat(ph.a), o = this.pos, n = this.n, e = smooth(t); for (let v = 0; v < n; v++) { o[3 * v] = A.x[v]; o[3 * v + 1] = A.y[v]; o[3 * v + 2] = A.z[v]; }
    for (const c of ph.list) { const th = c.deg * Math.PI / 180 * e, w = c.w, k = th / w || 1e-9; for (let v = 0; v < n; v++) { const i = 3 * v, s = (A.x[v] - c.P[0]) * c.n[0] + (A.y[v] - c.P[1]) * c.n[1]; if (s <= 0) continue; const g = Math.min(s, w), f = k * g, x = Math.abs(k) < 1e-6 ? s : Math.sin(f) / k + (s - g) * Math.cos(f), z = Math.abs(k) < 1e-6 ? 0 : (1 - Math.cos(f)) / k + (s - g) * Math.sin(f), h = A.z[v]; o[i] += c.n[0] * (x - s - h * Math.sin(f)); o[i + 1] += c.n[1] * (x - s - h * Math.sin(f)); o[i + 2] += z + h * (Math.cos(f) - 1); } }
    if (ph.stand) this.stand(ph.stand, t); let lo = 9; for (let i = 2; i < 3 * n; i += 3) lo = Math.min(lo, o[i]); if (lo < .0004) for (let i = 2; i < 3 * n; i += 3) o[i] += .0004 - lo;
  }
  puff(ph, t) {
    const A = this.flat(ph.a), o = this.pos, n = this.n, e = smooth(t), bx = A.box, cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2, S = this.g.states[ph.a], up = this.anc(ph.a);
    if (!ph.in) { /* how deep inside the outline each point lies */ const G = S.filter(f => !f.gone).map(f => f.poly.map(p => ap(f.T, p))), H = hullOf(G.flat()), E = H.map((a, i) => { const u = unit(sub(H[(i + 1) % H.length], a)); return [a, [-u[1], u[0]]]; }); let m = 0; ph.in = new Float32Array(n); for (let v = 0; v < n; v++) { let d = 9; for (const [a, k] of E) d = Math.min(d, (A.x[v] - a[0]) * k[0] + (A.y[v] - a[1]) * k[1]); ph.in[v] = Math.max(0, d); m = Math.max(m, d); } for (let v = 0; v < n; v++) ph.in[v] /= m || 1; const Z = S.filter(f => !f.gone).map(f => f.z).sort((a, b) => a - b); ph.cutZ = ph.mid ?? Z[Z.length >> 1]; }
    for (let v = 0; v < n; v++) { const q = ph.in[v], dome = Math.sqrt(Math.max(0, 1 - (1 - q) ** 2)), f = S[up[this.k[v]]], s = f.z >= ph.cutZ ? 1 : 0, k = 1 - .13 * e; o[3 * v] = cx + (A.x[v] - cx) * k; o[3 * v + 1] = cy + (A.y[v] - cy) * k; o[3 * v + 2] = A.z[v] + e * ph.high * (s ? dome : .1 * dome); }
    if (ph.stand) this.stand(ph.stand, t);
  }
  /* parts hanging on parts, from one set of angles to the next */
  rig(ph, t) {
    const H = this.flat(ph.H), n = this.n, o = this.pos, g = this.g, SH = g.states[ph.H], uh = this.anc(ph.H), A = this.flat(ph.a), S = g.states[ph.a], ua = this.anc(ph.a), e = smooth(t), I = Math.PI / 180;
    if (!ph.ch) ph.ch = this.F.map((f, k) => S[ua[k]].gone ? null : ph.byId ? ph.byId.get(S[ua[k]].id) : ph.chain(ap(SH[uh[k]].T, root.Fold.mean(f.poly))));
    const an = ph.hinges.map((h, i) => mix(ph.from[i], ph.to_[i], e) * I), co = an.map(Math.cos), si = an.map(Math.sin), M = blend(ph.frame0, ph.frame1, e);
    for (let v = 0; v < n; v++) { const c = ph.ch[this.k[v]]; if (!c) { o[3 * v] = o[3 * v + 1] = 0; o[3 * v + 2] = .05; continue; } let x = H.x[v], y = H.y[v], z = H.z[v]; for (let q = c.length - 1; q >= 0; q--) { const i = c[q], h = ph.hinges[i], s = (x - h.p[0]) * h.m[0] + (y - h.p[1]) * h.m[1], s1 = s * co[i] - z * si[i]; z = s * si[i] + z * co[i]; x += (s1 - s) * h.m[0]; y += (s1 - s) * h.m[1]; } o[3 * v] = M[0] * x + M[1] * y + M[2] * z + M[9]; o[3 * v + 1] = M[3] * x + M[4] * y + M[5] * z + M[10]; o[3 * v + 2] = M[6] * x + M[7] * y + M[8] * z + M[11]; }
    if (ph.first !== false) this.settle(ph, t, A, null); if (ph.byId) { let lo = 9; for (let v = 2; v < 3 * n; v += 3) lo = Math.min(lo, o[v]); for (let v = 2; v < 3 * n; v += 3) o[v] += (.0004 - lo) * (lo < 0 ? 1 : e); } for (let v = 0; v < n; v++) if (!ph.ch[this.k[v]]) { o[3 * v] = o[0]; o[3 * v + 1] = o[1]; o[3 * v + 2] = o[2]; }
  }
  frame(sim, t) {
    const nv = sim.nv, f = clamp(t) * (sim.nf - 1), i = Math.min(sim.nf - 2, f | 0), u = f - i, a = i * nv * 3, b = a + nv * 3, S = sim.pos; if (!this.fp || this.fp.length < nv * 3) { this.fp = new Float32Array(nv * 3); this.fn = new Float32Array(nv * 3); } const P = this.fp, N = this.fn;
    for (let k = 0; k < nv * 3; k++) P[k] = S[a + k] * (1 - u) + S[b + k] * u; N.fill(0);
    for (let k = 0; k < sim.tri.length; k += 3) { const a = sim.tri[k] * 3, b = sim.tri[k + 1] * 3, c = sim.tri[k + 2] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], X = P[c] - P[a], Y = P[c + 1] - P[a + 1], Z = P[c + 2] - P[a + 2], nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X; for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; } }
    for (let k = 0; k < nv; k++) { const l = Math.hypot(N[3 * k], N[3 * k + 1], N[3 * k + 2]) || 1; N[3 * k] /= l; N[3 * k + 1] /= l; N[3 * k + 2] /= l; }
  }
  link(ph, sim) {
    if (this.map.has(ph)) return this.map.get(ph); const S = this.g.states[ph.at ?? ph.a], up = this.anc(ph.at ?? ph.a), n = this.n, tri = new Int32Array(n).fill(-1), w = new Float32Array(3 * n), d0 = new Float32Array(n), d1 = new Float32Array(n), e0 = new Float32Array(3 * n), e1 = new Float32Array(3 * n), A = this.flat(ph.a), B = ph.pose ? A : this.flat(ph.b);
    const at = sim.c ? root.Fold.simAt(this.g, ph) : [0, 0], off = sim.c ? [at[0] - sim.c[0], at[1] - sim.c[1]] : [0, 0], own = this.F.map((_, k) => ph.plates.findIndex(p => p.ids.has(S[up[k]].id))), ref0 = ph.plates.map(() => [0, 0]), ref1 = ph.plates.map(() => [0, 0]);
    for (let v = 0; v < n; v++) { const g = own[this.k[v]]; if (g < 0) continue; ref0[g][0] += A.z[v]; ref0[g][1]++; ref1[g][0] += B.z[v]; ref1[g][1]++; }
    for (let v = 0; v < n; v++) {
      const g = own[this.k[v]]; if (g < 0) continue; const x = A.x[v] - off[0], y = A.y[v] - off[1]; let best = -9, bt = -1, bw;
      for (let k = sim.first[g]; k < sim.first[g + 1]; k++) { const a = sim.tri[3 * k], b = sim.tri[3 * k + 1], c = sim.tri[3 * k + 2], X = sim.xy, ax = X[2 * a], ay = X[2 * a + 1], bx = X[2 * b] - ax, by = X[2 * b + 1] - ay, cx = X[2 * c] - ax, cy = X[2 * c + 1] - ay, D = bx * cy - by * cx, px = x - ax, py = y - ay, wb = (px * cy - py * cx) / D, wc = (bx * py - by * px) / D, m = Math.min(wb, wc, 1 - wb - wc); if (m > best) { best = m; bt = k; bw = [1 - wb - wc, wb, wc]; if (m >= 0) break; } }
      tri[v] = bt; w.set(bw, 3 * v); const up_ = det(ph.plates[g].R) > 0 ? 1 : -1; d0[v] = A.z[v] - ref0[g][0] / ref0[g][1]; d1[v] = up_ * (B.z[v] - ref1[g][0] / ref1[g][1]);
    }
    const m = { tri, w, d0, d1, e0, e1, off }; this.map.set(ph, m); const sv = this.pos, T = new Float32Array(3 * n); this.pos = T; const st = ph.stand; ph.stand = null;
    for (const [t, F, e] of [[0, A, e0], [1, B, e1]]) { if (t && ph.pose) break; this.play(ph, t); for (let v = 0; v < n; v++) if (tri[v] >= 0) { e[3 * v] = F.x[v] - T[3 * v]; e[3 * v + 1] = F.y[v] - T[3 * v + 1]; e[3 * v + 2] = F.z[v] - T[3 * v + 2]; } }
    ph.stand = st; this.pos = sv; return m;
  }
  /* pick the finished model up and set it on its feet */
  stand(o, t) {
    const e = smooth((t - (o.from || 0)) / (1 - (o.from || 0))), P = this.pos, r = d => d * Math.PI / 180 * e, turn = (i, j, a) => { const c = Math.cos(a), s = Math.sin(a); for (let v = 0; v < P.length; v += 3) { const x = P[v + i], y = P[v + j]; P[v + i] = x * c - y * s; P[v + j] = x * s + y * c; } };
    const at = o.at || [0, 0]; for (let v = 0; v < P.length; v += 3) { P[v] -= at[0]; P[v + 1] -= at[1]; } for (const [k, d] of o.turns) k === 'x' ? turn(1, 2, r(d)) : k === 'y' ? turn(2, 0, r(d)) : turn(0, 1, r(d)); const to = o.to || at; for (let v = 0; v < P.length; v += 3) { P[v] += mix(at[0], to[0], e); P[v + 1] += mix(at[1], to[1], e); }
    if (o.lift) { let lo = 9; for (let v = 2; v < P.length; v += 3) lo = Math.min(lo, P[v]); const g = Math.max(0, -lo) + o.lift * e; for (let v = 2; v < P.length; v += 3) P[v] += g; }
  }

  normals(ph, t) {
    const P = this.pos, N = this.nor, T = this.tri; N.fill(0);
    for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], X = P[c] - P[a], Y = P[c + 1] - P[a + 1], Z = P[c + 2] - P[a + 2], nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X; N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz; }
    if (ph) { const s = Math.min(ph.a, ph.b), W = this.weld, k = ph.kind === 'fold' && !ph.rev ? 1 - clamp((t - .8) / .2) : 0, C = this.nc || (this.nc = new Float32Array(N.length)); C.set(N); for (let i = 0; i < W.length; i += 3) { const e = W[i + 2], f = e.from > Math.max(ph.a, ph.b) ? 1 : e.from > s ? k : 0; if (f) { const v = W[i] * 3, w = W[i + 1] * 3; for (let q = 0; q < 3; q++) { N[v + q] += C[w + q] * f; N[w + q] += C[v + q] * f; } } } }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  }
}
root.Sheet = Sheet; root.PaperMath = { clamp, smooth };
})(typeof window === 'undefined' ? globalThis : window);
