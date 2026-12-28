/* The lesson player. A step is one instruction; it holds one or more moves. The slider runs through the steps and through each fold,
   so 2.5 is half way through the third step. */
{
'use strict';
const $ = id => document.getElementById(id), { clamp, smooth } = PaperMath, mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('fold-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('fold-' + k, JSON.stringify(v)); } catch { } } };
/* on the web pages every file carries a mark of its contents (tools/stamp.py), so that a browser never mixes an old file with a new one */
const fresh = f => { const v = window.FOLD_V && window.FOLD_V[f]; return v ? f + '?' + v : f; };
const byId = new Map(MODELS.map(m => [m.id, m])), find = id => byId.get(id) || null; let LIB = { start: MODELS, plans: [], sheets: [], planes: [], techs: [] };

const ICON = { play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1v14l11-7z"/></svg>', pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1h4v14H3zM9 1h4v14H9z"/></svg>' };
const done = new Set(store.get('done', [])), opt = { wait1: false, loop: false, lines: true, ...store.get('opt', {}) }; opt.loop = false;
let stage = null, small = null, item = null, G = null, sheet = null, steps = [], at = 0, playing = false, target = null, paper = '', shown = '', marksKey = '', dirty = true, thumbs = [], last = 0, turn = { yaw: 0, pitch: 0, zoom: 1 }, cam = null, slow = 0, cameFrom = null;

/* ---------- time: how long each move takes, in seconds at normal speed ---------- */
const lengthOf = p => (p.quick || 1) * full(p), full = p => p.kind === 'hold' ? 1.2 : p.kind === 'warp' ? 2.8 : p.kind === 'copy' ? 1.2 + .5 * p.plates.length : p.kind === 'slit' ? 1.6 : p.kind === 'sink' ? 3 : p.kind === 'miura' ? 4.5 : p.kind === 'slide' ? 2 : p.kind === 'curl' || p.kind === 'puff' ? 2.6 : p.kind === 'reverse' ? 3 : p.kind === 'cut' ? 2 : p.kind === 'rig' ? 2.6 : p.kind === 'fold' ? (p.rev ? 1.15 : 1.75 + .5 * Math.min(1, p.reach)) : p.kind === 'sim' ? (p.pose ? 3 : 3.6) : p.kind === 'ink' ? .9 : 1.7;
function schedule(g) {
  return g.steps.map((s, i) => { let t = 0; const parts = []; s.phases.forEach((p, k) => { const show = p.rev ? (k && s.phases[k - 1].rev ? .05 : .3) : k ? .75 : 1.3; parts.push({ p, show: t, from: t + show, to: t + show + lengthOf(p) }); t += show + lengthOf(p); }); return { ...s, parts, long: t + .35, i }; });
}
/* where we are: step, seconds into it, and the move that is going on */
function place(x) { const n = steps.length, i = Math.min(n - 1, Math.max(0, Math.floor(x + 1e-9))), s = steps[i], t = x >= n ? s.long : (x - i) * s.long; let q = s.parts[0]; for (const p of s.parts) if (t >= p.show) q = p; return { i, s, t, q, k: clamp((t - q.from) / (q.to - q.from)), end: x >= n - 1e-6 }; }

/* ---------- camera: keeps the paper in the middle and as large as fits ---------- */
/* how much room the paper takes once a move is over: left, front, right, back, highest and lowest point */
function room(p) {
  if (p.room) return p.room; const z1 = p.rev ? p.a : p.b, S = G.states[z1], up = sheet.anc(z1), keep = sheet.pos; let a = 9, b = 9, c = -9, d = -9, e = 0, f = 9; sheet.pos = new Float32Array(keep.length); sheet.base(p, 1); sheet.keep(p, 1); const P = sheet.pos; sheet.pos = keep;
  for (let i = 0; i < sheet.n; i++) { if (S[up[sheet.k[i]]].gone) continue; const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); e = Math.max(e, z); f = Math.min(f, z); } return p.room = [a, b, c, d, e, Math.max(0, f)];
}
/* a step with paper that stands, bends or was moved is framed move by move, so that the flat paper, the way it goes and the place where it ends up all stay in the picture. p: the move that is going on, nothing when the step is over */
function frame(s, p) {
  const v = s.view || {}, lp = s.phases[s.phases.length - 1]; if (s.tall === undefined) s.tall = !v.at && !!(lp.pose || lp.kind === 'warp' || sheet.ends(G.phases.indexOf(lp)));
  if (s.tall) { const key = p || s; if (key.cam) return key.cam; const i = p ? G.phases.indexOf(p) : 0, q = p ? sheet.flat(p.rev ? p.b : p.a).box : 0, now = p ? [room(p), i ? room(G.phases[i - 1]) : [q[0], q[1], q[2], q[3], 0, 0]] : [room(lp)], R = p ? [...now, room(lp)] : now, lo = k => Math.min(...R.map(r => r[k])), hi = k => Math.max(...R.map(r => r[k])), h = Math.max(...now.map(r => r[4])), pitch = v.pitch || (h > .22 ? 34 : h > .09 ? 44 : 58), t = pitch * Math.PI / 180, e = hi(4);
    return key.cam = { x: (lo(0) + hi(2)) / 2, y: (lo(1) + hi(3)) / 2, z: (e + lo(5)) / 2, w: Math.max(.5, hi(2) - lo(0)), h: Math.max(.42, (hi(3) - lo(1)) * Math.sin(t) + e * Math.cos(t)) / Math.sin(t), pitch, yaw: v.yaw || 0, dist: 0 }; }
  if (s.cam) return s.cam; let a = 9, b = 9, c = -9, d = -9; for (const m of s.phases) for (const st of [m.a, m.b]) { const q = sheet.flat(st).box; a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[2]); d = Math.max(d, q[3]); }
  return s.cam = { x: v.at ? v.at[0] : (a + c) / 2, y: v.at ? v.at[1] : (b + d) / 2, z: v.at ? v.at[2] : .02, w: Math.max(.5, c - a), h: Math.max(.5, d - b), pitch: v.pitch || 58, yaw: v.yaw || 0, dist: v.dist || 0 };
}
function wanted(pos) {
  const s = pos.s, last = s.parts[s.parts.length - 1], f = frame(s, pos.end || (pos.q === last && pos.k >= 1) ? null : pos.q.p), as = stage.cw / stage.ch, half = Math.tan(15 * Math.PI / 180), si = Math.sin(f.pitch * Math.PI / 180); let e = 1; if (f.dist && pos.i) e = smooth(pos.t / s.long * 1.5);
  const fit = q => { const by = q.h * Math.sin(q.pitch * Math.PI / 180) / 2 / half, bx = q.w / 2 / (half * Math.min(as, as >= 1 ? 9 : 1) * (as >= 1 ? 1 : 1)); return q.dist ? q.dist * (as < 1 ? 1.05 : 1) : Math.max(by, bx) * 1.2 + .28; }, g = f.dist && pos.i ? frame(steps[pos.i - 1]) : f;
  /* paper that swings up comes closer: step back a little while it does */
  const m = pos.q.p, up = f.dist ? 0 : m.kind === 'turn' ? f.w * .8 : m.kind === 'fold' && !m.pose ? Math.min(m.reach || 0, 2) : m.kind === 'slide' ? m.over || 0 : 0, far = 1 + .42 * Math.min(1.1, up / Math.max(f.w, f.h)) * Math.sin(Math.PI * pos.k) * 2;
  return { x: mix(g.x, f.x, e), y: mix(g.y, f.y, e), z: mix(g.z, f.z, e), pitch: mix(g.pitch, f.pitch, e), yaw: mix(g.yaw, f.yaw, e), dist: mix(fit(g), fit(f), e) * far };
}
function look(dt, pos) {
  const w = wanted(pos), k = cam && dt < 1 ? 1 - Math.exp(-dt * 3) : 1; let moved = !cam; if (!cam) cam = { ...w }; for (const q in w) { const d = w[q] - cam[q]; if (Math.abs(d) > 4e-4) { cam[q] += d * k; moved = true; } else cam[q] = w[q]; }
  const v = stage.view, o = { yaw: cam.yaw + turn.yaw, pitch: clamp(cam.pitch + turn.pitch, 12, 89), dist: cam.dist * turn.zoom, at: [cam.x, cam.y, cam.z] }; if (Math.abs(o.yaw - v.yaw) + Math.abs(o.pitch - v.pitch) + Math.abs(o.dist - v.dist) > 1e-4) moved = true; Object.assign(v, o); return moved;
}

/* ---------- paper: shape, creases and pen marks for a moment ---------- */
function creases(cv, p) {
  const lo = Math.min(p.a, p.b), hi = Math.max(p.a, p.b), old = [], now = []; for (const e of sheet.E) if (e.from <= lo) old.push(e.wt < 1 ? [...e.seg, e.wt] : e.seg); else if (e.from <= hi) now.push(e.seg); const cuts = []; for (const q of G.phases) if (q.kind === 'slit' && q.b <= hi) for (const g of q.segs) (q.b <= lo ? old : now).push(g); Prints.marks(cv, G.w, G.h, old, now);
}
/* the parts of the paper that can be seen where something is drawn */
function showing(p) {
  if (p.shows) return p.shows; const F = G.states[p.a].filter(f => !f.gone), { ap } = Fold, P = F.map(f => f.poly.map(q => ap(f.T, q))), S = new Set(), n = 40; let a = 9, b = 9, c = -9, d = -9; for (const m of p.ink) for (const q of m.p) { a = Math.min(a, q[0]); c = Math.max(c, q[0]); b = Math.min(b, q[1]); d = Math.max(d, q[1]); }
  const inn = (Q, x, y) => { let k = 0; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > y) !== (Q[j][1] > y) && x < (Q[j][0] - Q[i][0]) * (y - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) k ^= 1; return k; };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const x = a - .004 + (c - a + .008) * i / n, y = b - .004 + (d - b + .008) * j / n; let t = -1; for (let k = 0; k < F.length; k++) if ((t < 0 || (p.under ? F[k].z < F[t].z : F[k].z > F[t].z)) && inn(P[k], x, y)) t = k; if (t >= 0) S.add(F[t]); } p.shows = [...S].sort((u, v) => u.z - v.z); p.shows.under = p.under; return p.shows;
}
const markCanvas = document.createElement('canvas'), smallMarks = document.createElement('canvas');
function pose(st, pos, cv) {
  const p = pos.q.p, k = pos.k, at = G.phases.indexOf(p); sheet.shape(p, k); st.setLayers(sheet.order(p, p.rev ? 1 - k : k)); st.setShape(sheet.pos, sheet.nor);
  const ink = p.kind === 'ink' ? p : null, inks = G.phases.filter((q, i) => q.kind === 'ink' && i <= at), key = `${item.id}|${p.a}|${p.b}`, pens = `${item.id}|${paper}|${inks.length}`; if (st.marked !== key) { st.marked = key; creases(cv, p); st.image('C', cv, { flip: true, repeat: true }); }
  if (inks.length && st.penned !== pens) { st.penned = pens; const d = st.draws || (st.draws = document.createElement('canvas')); if (d.height !== cv.height) { d.height = cv.height; d.width = 2 * cv.height; } else d.getContext('2d').clearRect(0, 0, d.width, d.height); for (const q of inks) Prints.draw(d, G, q.ink, showing(q), st.pen); st.image('INK', d, { flip: true, srgb: true }); }
  st.fresh = p.kind === 'fold' ? (p.rev ? 1 : smooth((k - .72) / .28)) : smooth(k); st.inkOn = !inks.length ? 0 : ink && inks.length === 1 ? smooth(k) : 1;
}

/* ---------- the lines, dots and arrows on top ---------- */
const N = v => v.toFixed(1), SVG = s => $('marks').innerHTML = s;
const styles = { v: '13 10', m: '15 8 .1 8 .1 8', c: '1 0' };
function bow(A, B, z, P) { const m = 26, L = Math.hypot(B[0] - A[0], B[1] - A[1]), side = [-(B[1] - A[1]) / (L || 1), (B[0] - A[0]) / (L || 1)], h = Math.min(.34, L * .3) + .02, out = []; const s = side[0] >= 0 ? 1 : -1; for (let i = 0; i <= m; i++) { const t = i / m, q = Math.sin(Math.PI * t); out.push(P([mix(A[0], B[0], t) + side[0] * s * q * L * .1, mix(A[1], B[1], t) + side[1] * s * q * L * .1, z + q * h])); } return out; }
function guides(P, p, z, u, thin = 1) {
  /* u: how far the arrow has been drawn, 0 to 1 */
  let o = ''; const w = v => N(v * thin), line = (a, b, st) => { const A = P([...a, z]), B = P([...b, z]); return `<path class="case" stroke-width="${w(7.5)}" stroke-opacity=".9" d="M${N(A[0])} ${N(A[1])}L${N(B[0])} ${N(B[1])}"/><path class="ink" stroke-width="${w(3.4)}" stroke-dasharray="${styles[st].split(' ').map(v => N(v * thin)).join(' ')}" d="M${N(A[0])} ${N(A[1])}L${N(B[0])} ${N(B[1])}"/>`; };
  const arrow = (a, b) => { const L = bow(a, b, z, P), n = Math.max(2, Math.round(u * (L.length - 1))), Q = L.slice(0, n + 1), e = Q[Q.length - 1], f = Q[Math.max(0, Q.length - 5)], an = Math.atan2(e[1] - f[1], e[0] - f[0]), r = 15 * thin, tip = [e[0], e[1]], c = [tip[0] - r * Math.cos(an) * .7, tip[1] - r * Math.sin(an) * .7], d = 'M' + Q.map(q => `${N(q[0])} ${N(q[1])}`).join('L').replace(/L[^L]*$/, `L${N(c[0])} ${N(c[1])}`), h = k => `${N(tip[0] - r * 1.25 * Math.cos(an + k))} ${N(tip[1] - r * 1.25 * Math.sin(an + k))}`; const s = P([...a, z]), t = P([...b, z]), R = 7.5 * thin; return `<circle class="rim" cx="${N(t[0])}" cy="${N(t[1])}" r="${N(R + 1)}"/><circle class="ring" cx="${N(t[0])}" cy="${N(t[1])}" r="${N(R + 1)}"/><path class="case" stroke-width="${w(9)}" d="${d}"/><path class="ink" stroke-width="${w(4.4)}" d="${d}"/><path class="head" d="M${N(tip[0])} ${N(tip[1])}L${h(.52)}L${h(-.52)}Z"/><circle class="dot" cx="${N(s[0])}" cy="${N(s[1])}" r="${N(R)}"/>`; };
  if (p.kind === 'fold' && !p.rev) { const e = .035, a = p.line[0], b = p.line[1]; o += line([a[0] - p.u[0] * e, a[1] - p.u[1] * e], [b[0] + p.u[0] * e, b[1] + p.u[1] * e], p.dir > 0 ? 'v' : 'm'); if (u > .06) o += arrow(p.tip, p.to); }
  else if (p.kind === 'sim') { for (const l of p.lines || (p.line ? [p.line] : [])) { const q = l.map((v, i) => p.lines ? v.map(x => x * .5) : v); o += p.lines ? line(edge(p, l, -1), edge(p, l, 1), 'v') : line(q[0], q[1], 'v'); } if (u > .06) for (const [a, b] of p.arrows || (p.tip ? [[p.tip, p.to]] : [])) o += arrow(a, b); }
  else if (p.kind === 'reverse') { const e = .02, a = p.line[0], b = p.line[1], v = Fold.unit(Fold.sub(b, a)); o += line([a[0] - v[0] * e, a[1] - v[1] * e], [b[0] + v[0] * e, b[1] + v[1] * e], 'v'); if (u > .06) o += arrow(p.tip, p.to); }
  else if (p.kind === 'hold' && p.lines) for (const l of p.lines) o += line(l[0], l[1], 'v');
  else if (p.rings) for (const R of p.rings) for (let i = 0; i + 1 < R.length; i++) o += line(R[i], R[i + 1], 'c');
  else if (p.kind === 'cut' || p.kind === 'slit') { const v = Fold.unit(Fold.sub(p.line[1], p.line[0])), e = .04; o += line([p.line[0][0] - v[0] * e, p.line[0][1] - v[1] * e], [p.line[1][0] + v[0] * e, p.line[1][1] + v[1] * e], 'c'); }
  else if (p.kind === 'sink') { o += line(p.line[0], p.line[1], 'v'); if (u > .06) o += arrow(p.tip, p.to); }
  else if (p.kind === 'turn' && u > .06) { const b = sheet.flat(p.a).box, c = P([(b[0] + b[2]) / 2, b[1], z]), l = P([b[0], b[1], z]), r = P([b[2], b[1], z]), W = Math.max(60, Math.min(150, (r[0] - l[0]) * .42)) * thin, x = c[0], y = Math.min(stage.ch * (thin < 1 ? 9 : 1) - 30, c[1] + 24 * thin), d = `M${N(x - W)} ${N(y)}C${N(x - W * .3)} ${N(y + 42 * thin)} ${N(x + W * .55)} ${N(y + 30 * thin)} ${N(x + W * .4)} ${N(y - 8 * thin)}C${N(x + W * .25)} ${N(y - 40 * thin)} ${N(x - W * .3)} ${N(y - 26 * thin)} ${N(x - W * .1)} ${N(y + 2 * thin)}C${N(x + W * .1)} ${N(y + 30 * thin)} ${N(x + W * .6)} ${N(y + 26 * thin)} ${N(x + W * .96)} ${N(y + 4 * thin)}`; o += `<path class="case" stroke-width="${w(9.5)}" d="${d}"/><path class="ink" stroke-width="${w(4.8)}" d="${d}"/><path class="head" d="M${N(x + W * 1.08)} ${N(y - 6 * thin)}l${w(-22)} ${w(-3)}l${w(11)} ${w(20)}z"/>`; }
  return o;
}
/* where a crease line meets the edge of the paper */
function edge(p, l, s) { const F = G.states[p.a], c = l[0], d = Fold.unit(Fold.sub(l[1], l[0])); let best = 0; for (const f of F) for (const q of f.poly) { const v = Fold.sub(Fold.ap(f.T, q), c), t = Fold.dot(v, d); if (Math.abs(Fold.crs(v, d)) < 1e-4) best = s > 0 ? Math.max(best, t) : Math.min(best, t); } return [c[0] + d[0] * best, c[1] + d[1] * best]; }
function overlay(pos, now) {
  const { q, t } = pos, p = q.p; let show = 0; if (opt.lines && !pos.end) { if (t < q.from) show = 1; else show = 1 - smooth((pos.k - .02) / .2); }
  if (!show) { if (marksKey) { SVG(''); marksKey = ''; } return; }
  const wait = !playing && !target, u = playing || target ? clamp((t - q.show) / Math.min(.8, (q.from - q.show) * .8)) : 1, A = sheet.flat(p.a); if (A.top === undefined) A.top = A.z.reduce((m, v) => Math.max(m, v), 0);
  const key = [item.id, p.a, p.b, u.toFixed(2), show.toFixed(2), stage.cw, stage.ch, ...stage.vp].join(); if (key === marksKey) return; marksKey = key; SVG(`<g opacity="${show.toFixed(2)}">${guides(v => stage.project(v), p, A.top + .003, u)}</g>`);
}

/* ---------- the loop ---------- */
function go(x, run) { at = clamp(x, 0, steps.length); target = run ?? null; dirty = true; label(); }
function stop() { playing = false; target = null; label(); dirty = true; }
function tick(now) {
  requestAnimationFrame(tick); if (!stage || !G || $('build').hidden) return; const gap = (now - last) / 1000, dt = Math.min(.1, gap); last = now; let moving = false;
  if ((playing || target !== null) && !document.hidden) {
    const pos = place(at), sp = +$('speed').value; let x = at + dt * sp / pos.s.long; const lim = target !== null ? target : opt.loop || opt.wait1 ? pos.i + 1 : steps.length;
    if (x >= lim - 1e-6) { x = lim; if (opt.loop && playing) x = pos.i; else { playing = false; target = null; } }
    at = x; moving = true; label();
  }
  const pos = place(at), cm = look(dt, pos); if (moving || dirty) { pose(stage, pos, markCanvas); dirty = false; if (!moving) stage.touch(); }
  if (moving || cm) { stage.draw(true); /* keep it smooth on slower machines */ slow = slow * .9 + gap * 100; if (gap < .25) { if (slow > 34 && stage.scale > .4) { stage.scale *= .85; slow = 24; } else if (slow < 13 && stage.scale < 1) { stage.scale = Math.min(1, stage.scale * 1.08); slow = 18; } } }
  else { /* the big picture comes first, then the small ones take turns with it */ const more = stage.draw(false); if (thumbs.length && (!more || stage.pass > 3)) thumb(); }
  overlay(pos, now);
}
function label() {
  const pos = place(at), n = steps.length, end = pos.end, s = pos.s, key = `${item.id}${end ? 'end' : pos.i}${playing}${target !== null}`; $('bar').value = at; if (key === shown) return; shown = key;
  $('count').textContent = end ? `All ${n} steps done` : `Step ${pos.i + 1} of ${n}`; const w = end ? { say: item.done || 'Finished', hint: item.kind === 'techs' ? 'Try it a few times on scrap paper until it feels easy.' : 'Drag the picture to look at it from every side. Fold it once more from memory, or pick another one from the shelves.', refs: [] } : wordsOf(s); $('say').textContent = w.say; $('say').classList.toggle('long', w.say.length > 78); $('hint').textContent = w.hint; $('refs').replaceChildren(...w.refs.filter(techName).map(n => { const b = document.createElement('button'); b.dataset.t = n; b.textContent = techName(n); return b; }));
  $('play').innerHTML = playing || target !== null ? ICON.pause + 'Pause' : ICON.play + (end ? 'Watch again' : 'Play'); $('prev').disabled = at <= 0; $('next').disabled = end; $('bar').setAttribute('aria-valuetext', end ? 'Finished' : `Step ${pos.i + 1}: ${w.say}`);
  const cur = end ? n : pos.i; [...$('strip').children].forEach((b, i) => b.setAttribute('aria-current', i === cur)); const c = $('strip').children[cur]; if (c && !c.seen) $('strip').scrollTo({ left: c.offsetLeft - $('strip').clientWidth / 2 + c.offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' });
  if (end && !done.has(item.id)) { done.add(item.id); store.set('done', [...done]); ticks(); }
}

const wordsOf = s => s.w || (s.w = s.text ? Library.words(s.text) : { say: s.say, hint: s.hint, refs: [] }), techName = n => { const t = byId.get('t-' + n); return t ? t.name : ''; };

/* ---------- small pictures of every step ---------- */
function strip() { $('strip').innerHTML = steps.map((s, i) => `<button data-n="${i}" aria-label="Step ${i + 1}: ${wordsOf(s).say.replace(/["<>&]/g, '')}"><canvas width="264" height="198"></canvas><b>${i + 1}</b></button>`).join('') + `<button data-n="${steps.length}" aria-label="Finished"><canvas width="264" height="198"></canvas></button>`; thumbs = steps.map((_, i) => i).concat(steps.length); }
function thumb() {
  if (!small) { try { const c = document.createElement('canvas'); small = new Stage(c, { K: 12, S: 1024, passes: 5, keep: true }); small.resize(264, 198, 1); for (const k of ['W', 'F']) small.image(k, ...stage.src[k]); smallMarks.width = smallMarks.height = 512; } catch { thumbs = []; return; } }
  const cur = thumbs.indexOf(Math.min(steps.length, Math.floor(at))), i = thumbs.splice(cur > 0 ? cur : 0, 1)[0], big = [sheet.pos, sheet.nor, sheet.nc], b = $('strip').children[i]; if (!b) return; if (!small.own || small.own.length !== big[0].length) small.own = new Float32Array(big[0].length), small.on = new Float32Array(big[0].length);
  if (small.ofItem !== item.id + paper) { small.ofItem = item.id + paper; small.marked = ''; mesh(small); dress(small, 512); } sheet.pos = small.own; sheet.nor = small.on; const pos = place(Math.min(steps.length, i)), sv = [stage, cam]; pose(small, pos, smallMarks); sheet.pos = big[0]; sheet.nor = big[1];
  stage = small; const w = wanted(pos); stage = sv[0]; Object.assign(small.view, { yaw: w.yaw, pitch: w.pitch, dist: w.dist * .96, at: [w.x, w.y, w.z] }); small.touch(); while (small.draw(false)); const g = b.firstChild.getContext('2d'); g.drawImage(small.cv, 0, 0, 264, 198);
  if (i < steps.length) { const A = sheet.flat(pos.q.p.a), z = A.z.reduce((m, v) => Math.max(m, v), 0) + .003, s = guides(v => small.project(v), pos.q.p, z, 1, .62), im = new Image(); im.onload = () => g.drawImage(im, 0, 0, 264, 198); im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="264" height="198"><style>.case{stroke:#fff;fill:none;stroke-linecap:round;stroke-linejoin:round}.ink{stroke:#1546d6;fill:none;stroke-linecap:round;stroke-linejoin:round}.dot{fill:#1546d6;stroke:#fff;stroke-width:2}.ring{fill:#fff;fill-opacity:.6;stroke:#1546d6;stroke-width:2.5}.rim{fill:none;stroke:#fff;stroke-width:5}.head{fill:#1546d6;stroke:#fff;stroke-width:2;paint-order:stroke}</style>${s}</svg>`); }
}

/* ---------- opening a model ---------- */
const recent = []; let opening = null, arrived; const opened = new Promise(r => { arrived = r; }); const lacks = m => m.g && !m.tried ? [...new Set(m.g.phases.filter(p => p.kind === 'sim').map(p => p.key))].filter(k => !SIMRAW[k]) : [];
function build(m) { if (!m.g) { m.g = m.make(); m.g.phases.forEach(p => { if (p.kind === 'sim') p.key = Fold.simKey(m.g, p); }); } return m; }
async function ready(m) { const L = lacks(build(m)); if (L.length) await Promise.all(L.map(k => fetch(`sims/${k}.json`).then(r => { if (!r.ok) throw Error(k); return r.json(); }).then(v => { SIMRAW[k] = v; }).catch(e => console.warn('no frames for', e.message)))); m.tried = true; return m; }
window.readyOf = id => ready(find(id)).then(() => true);
function mesh(st) { const uv = new Float32Array(sheet.n * 2); for (let v = 0; v < sheet.n; v++) { uv[2 * v] = sheet.p[2 * v] / G.w + .5; uv[2 * v + 1] = sheet.p[2 * v + 1] / G.h + .5; } st.setMesh(uv, sheet.tri, [G.w, G.h]); }
function dress(st, S) { const up = item.up === 'white', own = G.colors && paper === item.paper, a = own ? Prints.pieces(G, S, 0) : Prints.side(paper, S), w = own ? Prints.pieces(G, S, 1) : PAPERS[paper].both ? a : Prints.white(16, PAPERS[paper].back || (paper === 'letter' ? '#f4f4f0' : 0)), n = parseInt(PAPERS[paper].c.slice(1), 16); st.up = up ? 1 : 0; st.image('A', up ? w : a, { srgb: true, flip: true, repeat: true }); st.image('B', up ? a : w, { srgb: true, flip: true, repeat: true }); st.tint = [n >> 16, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2 * .3 + .03); /* a white pen on dark paper */ st.pen = (n >> 16) * .3 + (n >> 8 & 255) * .6 + (n & 255) * .1 < 74 ? '#f2eee4' : '#1d1a24'; st.penned = ''; }
function load(id, x = 0, run = false) {
  const next = build(find(id) || MODELS[0]); if (lacks(next).length) { opening = id; if (stage) $('wait').hidden = false; return ready(next).then(() => opening === id ? load(id, x, run) : null); } opening = null; if (stage) $('wait').hidden = true;
  playing = false; target = null; item = next; /* only the last few stay in memory */ recent.splice(0, recent.length, item, ...recent.filter(m => m !== item)); while (recent.length > 4) { const m = recent.pop(); m.g = m.sheet = m.steps = null; m.tried = false; } if (!item.steps) { item.sheet = new Sheet(item.g, SIMS); item.steps = schedule(item.g); } G = item.g; sheet = item.sheet; steps = item.steps; paper = store.get('paper-' + item.id, item.paper); if (!PAPERS[paper]) paper = item.paper;
  turn = { yaw: 0, pitch: 0, zoom: 1 }; $('reset').hidden = true; at = clamp(x, 0, steps.length); shown = marksKey = ''; $('name').textContent = item.name; $('about').textContent = item.about; $('facts').textContent = item.facts || ''; $('facts').hidden = !item.facts; const key = item.plan && item.plan.k; $('keyfold').hidden = !key; $('keyfold').open = false; $('keyfold').lastElementChild.textContent = key ? key.replace(/\s*\[\d+\]/g, '') : ''; $('back').hidden = !cameFrom; if (cameFrom) $('back').textContent = `Back to ${cameFrom.name}, step ${cameFrom.step}`; $('bar').max = steps.length; strip(); swatches();
  if (stage) { stage.marked = ''; mesh(stage); dress(stage, stage.phone ? 1024 : 2048); cam = null; dirty = true; } $('view').setAttribute('aria-label', `Folding a ${item.name.toLowerCase()} from paper on a table`); store.set('last', item.id); label();
  if (run) { playing = true; label(); } arrived();
}
const chips = {}; function swatches() { const g = $('papers'); if (g.children.length < 2) { g.insertAdjacentHTML('beforeend', Object.entries(PAPERS).filter(([, p]) => !p.own).map(([k, p]) => `<button data-p="${k}" aria-label="${p.name}" title="${p.name}"><i style="background-color:${p.c}"></i></button>`).join('')); for (const b of g.querySelectorAll('button')) if (PAPERS[b.dataset.p].draw) b.firstChild.style.backgroundImage = `url(${Prints.side(b.dataset.p, 256).toDataURL('image/jpeg', .85)})`; } /* the paper it came with, when that is a special one */ let o = g.querySelector('[data-own]'); if (!o) { o = document.createElement('button'); o.dataset.own = ''; o.title = 'The paper it came with'; o.setAttribute('aria-label', o.title); o.innerHTML = '<i></i>'; g.firstElementChild.after(o); } const P = PAPERS[item.paper]; o.hidden = !P.own; o.dataset.p = item.paper; o.firstChild.style.backgroundColor = P.c; o.firstChild.style.backgroundImage = P.own && P.draw ? `url(${Prints.side(item.paper, 256).toDataURL('image/jpeg', .85)})` : ''; g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === paper)); }

/* a technique named in a step opens on the same table, with a way back to where you were */
$('refs').onclick = e => { const b = e.target.closest('button'); if (!b) return; const id = 't-' + b.dataset.t; if (!find(id)) return; cameFrom = cameFrom || { id: item.id, name: item.name, at: Math.floor(at + 1e-6), step: place(at).i + 1 }; load(id, 0, true); };
$('back').onclick = () => { const f = cameFrom; cameFrom = null; if (f) load(f.id, f.at); };

/* ---------- buttons ---------- */
$('play').onclick = () => { if (playing || target !== null) return stop(); if (at >= steps.length - 1e-6) at = 0; playing = true; last = performance.now(); label(); };
$('next').onclick = () => { const i = place(at).i; if (target !== null) { go(target, null); return; } playing = false; go(at, Math.min(steps.length, i + 1)); };
$('prev').onclick = () => { const i = place(at).i; playing = false; go(at >= steps.length - 1e-6 ? steps.length - 1 : at - i > .02 ? i : i - 1); };
$('bar').oninput = e => { playing = false; go(+e.target.value); };
$('strip').onclick = e => { const b = e.target.closest('button'); if (b) { playing = false; go(+b.dataset.n); } };
$('papers').onclick = e => { const b = e.target.closest('button'); if (!b) return; paper = b.dataset.p; store.set('paper-' + item.id, paper); swatches(); if (stage) { dress(stage, stage.phone ? 1024 : 2048); dirty = true; thumbs = steps.map((_, i) => i).concat(steps.length); } };
for (const k of ['wait1', 'loop', 'lines']) $(k).onclick = () => { opt[k] = !opt[k]; if (opt[k] && k === 'loop') { opt.wait1 = false; if (!playing) { at = Math.min(steps.length - 1, place(at).i); target = null; playing = true; shown = ''; } } if (opt[k] && k === 'wait1') opt.loop = false; for (const q of ['wait1', 'loop', 'lines']) $(q).setAttribute('aria-pressed', opt[q]); store.set('opt', opt); marksKey = '?'; label(); };
$('speed').onchange = () => store.set('speed', $('speed').value); $('sharp').onchange = () => { store.set('sharp', $('sharp').value); size(); };
$('reset').onclick = () => { turn = { yaw: 0, pitch: 0, zoom: 1 }; $('reset').hidden = true; };
function big(on) { $('lesson').classList.toggle('big', on); $('full').textContent = on ? 'Exit full screen' : 'Full screen'; $('full').setAttribute('aria-pressed', on); document.body.style.overflow = on ? 'hidden' : ''; size(); }
$('full').onclick = () => { const on = !$('lesson').classList.contains('big'); big(on); try { const p = on ? $('lesson').requestFullscreen?.() : document.fullscreenElement && document.exitFullscreen(); p?.catch?.(() => { }); } catch { } };
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) big(false); else size(); });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); $('next').click(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); $('prev').click(); } else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('play').click(); } else if (e.key === 'Escape' && $('lesson').classList.contains('big')) big(false);
});
/* drag to look around, pinch or Ctrl and scroll to come closer */
{
  const P = new Map(); let d0 = 0, z0 = 1; const el = $('stage'), touched = () => { $('reset').hidden = Math.abs(turn.yaw) + Math.abs(turn.pitch) < 2 && Math.abs(turn.zoom - 1) < .03; };
  el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2) { const [a, b] = [...P.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = turn.zoom; } try { el.setPointerCapture(e.pointerId); } catch { } });
  el.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o) return; const n = [e.clientX, e.clientY]; if (P.size === 1) { turn.yaw = ((turn.yaw - (n[0] - o[0]) * .35 + 540) % 360) - 180; if (e.pointerType !== 'touch' || $('lesson').classList.contains('big')) turn.pitch = clamp(turn.pitch + (n[1] - o[1]) * .3, -46, 32); } P.set(e.pointerId, n); if (P.size === 2) { const [a, b] = [...P.values()]; turn.zoom = clamp(z0 * d0 / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), .35, 1.6); } touched(); });
  for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, e => P.delete(e.pointerId));
  el.addEventListener('wheel', e => { if (!e.ctrlKey && !$('lesson').classList.contains('big')) return; e.preventDefault(); turn.zoom = clamp(turn.zoom * Math.exp(e.deltaY * (e.ctrlKey ? .01 : .0012)), .35, 1.6); touched(); }, { passive: false });
}
function size() { if (!stage) return; const r = $('stage').getBoundingClientRect(), q = $('sharp').value, w = Math.round(r.width), h = Math.round(r.height); if (!w || !h) return; stage.maxW = 3840; const dpr = devicePixelRatio || 1; stage.resize(w, h, q === '4k' ? Math.max(dpr, 3840 / w) : q === 'fast' ? Math.min(1, dpr) : Math.min(dpr, stage.phone ? 2 : 3)); if (q === '4k') stage.scale = Math.min(stage.scale, .6); $('marks').setAttribute('viewBox', `0 0 ${w} ${h}`); cam = null; dirty = true; marksKey = '?'; }

/* ---------- the start page: every finished model on a shelf ---------- */
const KINDS = { all: 'Everything', kids: 'Fun for kids', start: 'Start here', plans: 'Origami', techs: 'Techniques', planes: 'Airplanes' }; let kind = 'all', signs = [], wide = 0; const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const every = () => { const S = new Set(), L = []; for (const k of ['start', 'sheets', 'plans', 'techs', 'planes']) for (const m of LIB[k]) if (!S.has(m.id)) { S.add(m.id); L.push(m); } return L; }, ofKind = k => k === 'all' ? every() : k === 'plans' ? [...LIB.sheets, ...LIB.plans] : LIB[k], shelfOf = m => kind !== 'kids' && LIB.start.includes(m) ? 'Start here' : m.kind === 'techs' ? 'Folding techniques' : m.kind === 'planes' ? 'Airplanes: ' + m.cat.toLowerCase() : m.cat;
/* cut-out pictures come in sheets of fifty, ten across; a model without one yet is shown as a photo on a card */
const spot = m => { const k = m.kind, i = k === 'plans' || k === 'sheets' ? m.plan.n - 1 : k === 'start' ? MODELS.findIndex(q => q.id === m.id) : LIB[k].indexOf(m), n = i % 50, f = `${k}-${Math.floor(i / 50)}`; return [n, f, !!(window.CUTS && CUTS[f] && CUTS[f][n] === '1')]; };
const picture = m => { const [n, f, cut] = spot(m); return `${cut ? '' : 'class="photo" '}data-s="${cut ? `cut-${f}.webp` : f + '.jpg'}" style="background-position:${n % 10 / 9 * 100}% ${Math.floor(n / 10) / 4 * 100}%"`; };
const place1 = m => `<button class="m${done.has(m.id) ? ' done' : ''}" data-id="${m.id}" title="${esc(m.name)}${m.kind === 'techs' ? '' : `. ${m.level}, ${m.n} steps`}"><i ${picture(m)}></i><b>${esc(m.name)}</b></button>`;
const near = 'IntersectionObserver' in window ? new IntersectionObserver(E => { for (const e of E) if (e.isIntersecting) { e.target.style.backgroundImage = `url(${fresh('img/' + e.target.dataset.s)})`; near.unobserve(e.target); } }, { rootMargin: '900px 0px' }) : null;
function hits() { const w = $('q').value.toLowerCase().trim().split(/\s+/).filter(Boolean), l = $('lev').value, L = ofKind(kind).filter(m => (!l || m.level === l) && w.every(q => m.hay.includes(q))); if (w.length) { const s = m => w.every(q => m.name.toLowerCase().includes(q)) ? 0 : 1; L.sort((a, b) => s(a) - s(b)); } return L; }
function fill() {
  const H = hits(), found = $('q').value.trim(), G = new Map(); /* the favourites stand on top, and on their own shelves too */ if (kind === 'all' && !found && !$('lev').value && LIB.best.length) G.set('Fun for kids', LIB.best.slice()); for (const m of H) { const k = found ? 'Found' : shelfOf(m); G.has(k) ? G.get(k).push(m) : G.set(k, [m]); } const row = k => kind === 'kids' && k.startsWith('Toys') ? -1 : Library.rank(k), R = [...G].sort((a, b) => row(a[0]) - row(b[0])); G.clear(); for (const [k, L] of R) G.set(k, L); for (const [k, L] of G) if (!found && k !== 'Fun for kids' && k !== 'Start here' && k !== 'Folding techniques') L.sort((a, b) => Library.LEVEL.indexOf(a.level) - Library.LEVEL.indexOf(b.level) || a.n - b.n);
  near?.disconnect(); $('shelves').innerHTML = [...G].map(([k, L], i) => `<section aria-label="${esc(k)}"><div class="sign band" id="shelf-${i}"><h2>${esc(k)}</h2>${k === 'Fun for kids' ? `<button class="pill" data-kids>See all ${LIB.kids.length}</button>` : `<span>${L.length}</span>`}</div><div class="case">${L.map(place1).join('')}</div></section>`).join(''); for (const e of $('shelves').querySelectorAll('.m i')) near ? near.observe(e) : e.style.backgroundImage = `url(${fresh('img/' + e.dataset.s)})`;
  signs = [...$('shelves').querySelectorAll('.sign')]; $('go').innerHTML = [...G].map(([k, L], i) => `<option value="${i}">${esc(k)} (${L.length})</option>`).join(''); $('go').disabled = signs.length < 2; $('none').hidden = H.length > 0;
  const n = H.filter(m => done.has(m.id)).length, all = kind === 'all' && !found && !$('lev').value; const T = H.filter(m => m.kind === 'techs').length, M = H.length - T, num = (v, w) => v ? `${v.toLocaleString('en-US')} ${w}${v === 1 ? '' : 's'}` : ''; $('sum').textContent = H.length ? `${[num(M, all ? 'finished model' : kind === 'planes' ? 'airplane' : 'model'), num(T, 'technique')].filter(Boolean).join(' and ')}. Tap one to fold it yourself.${n ? ` You have folded ${n}.` : ''}` : 'Nothing found';
}
function setKind(k) { kind = KINDS[k] && (k === 'all' || LIB[k].length) ? k : 'all'; store.set('kind2', kind); $('kinds').innerHTML = Object.keys(KINDS).filter(q => q === 'all' || LIB[q].length).map(q => `<button class="pill" data-k="${q}" aria-pressed="${q === kind}">${KINDS[q]}</button>`).join(''); const L = ofKind(kind), v = $('lev').value; $('lev').innerHTML = '<option value="">Any difficulty</option>' + Library.LEVEL.slice(1).filter(l => L.some(m => m.level === l)).map(l => `<option${l === v ? ' selected' : ''}>${l}</option>`).join(''); fill(); }
const across = () => { const w = $('shelves').clientWidth; if (!w || w === wide) return; wide = w; $('shelves').style.setProperty('--n', Math.max(2, Math.round(w / 182))); }; new ResizeObserver(across).observe($('shelves'));
const jump = y => scrollTo({ top: y, behavior: 'instant' }), upTop = () => { if (scrollY > $('find').offsetTop) jump($('find').offsetTop); };
$('kinds').onclick = e => { const b = e.target.closest('button'); if (b) { setKind(b.dataset.k); upTop(); } }; $('q').oninput = $('lev').onchange = () => { fill(); upTop(); }; $('go').onchange = () => signs[+$('go').value]?.scrollIntoView({ behavior: 'instant' });
addEventListener('scroll', () => { if ($('home').hidden || signs.length < 2) return; let i = 0; while (i + 1 < signs.length && signs[i + 1].getBoundingClientRect().top < 90) i++; if ($('go').value !== '' + i) $('go').value = i; }, { passive: true });
$('shelves').onclick = e => { if (e.target.closest('[data-kids]')) { setKind('kids'); upTop(); return; } const b = e.target.closest('.m'); if (b) open(b.dataset.id); }; $('lucky').onclick = () => { const H = hits().filter(m => m !== item); if (H.length) open(H[Math.floor(Math.random() * H.length)].id); };
function ticks() { for (const b of document.querySelectorAll(`#shelves [data-id="${item.id}"]`)) b.classList.add('done'); }

/* ---------- going between the shelves and the table ---------- */
let shelfY = 0;
function show(id, run) {
  const b = !!id; if (b && $('build').hidden) shelfY = scrollY; $('home').hidden = b; $('build').hidden = !b; if (b) { cameFrom = null; const l = load(id, 0, false); table().then(() => l).then(() => { if (stage && run && item.id === id && !$('build').hidden) { playing = true; label(); } }); document.title = find(id).name + ', step by step'; jump(0); } else { if ($('lesson').classList.contains('big')) big(false); stop(); document.title = 'Learn to fold'; across(); jump(shelfY); }
}
const idOf = () => { const h = decodeURIComponent(location.hash.slice(1)); return byId.has(h) ? h : ''; };
function open(id) { try { history.pushState({ home: true }, '', '#' + id); } catch { } show(id, !calm.matches); }
$('home2').onclick = () => { if (history.state && history.state.home) history.back(); else { try { history.pushState(null, '', location.pathname + location.search); } catch { } show(''); } };
addEventListener('popstate', () => { const id = idOf(); if (id && item && id === item.id && !$('build').hidden) return; show(id, !calm.matches); });

/* for tools/covers.mjs and tools/sprites.mjs, which make the pictures in the gallery */
window.libIds = k => LIB[k].map(m => m.id);
window.coverOf = (id, w, h, passes) => shotOf(id, 1e9, w, h, passes);
window.shotOf = (id, when, w, h, passes, light) => {
  playing = false; target = null; load(id, 0); at = Math.min(when, steps.length); const k = light ? 'light' : 'full'; let st = window.shotStage?.[k]; if (!st) { const c = document.createElement('canvas'); st = new Stage(c, { K: light ? 12 : 16, S: light ? 1024 : 2048, passes: 99, keep: true }); for (const q of ['W', 'F']) st.image(q, ...stage.src[q]); (window.shotStage ||= {})[k] = st; st.mk = document.createElement('canvas'); st.mk.width = st.mk.height = 1024; }
  st.resize(w, h, 1); st.passes = passes; st.marked = ''; mesh(st); dress(st, light ? 512 : 1024); const pos = place(at); pose(st, pos, st.mk); const sv = stage; stage = st; const v = wanted(pos); stage = sv; Object.assign(st.view, { yaw: v.yaw, pitch: v.pitch, dist: v.dist * .93, at: [v.x, v.y, v.z] }); st.touch(); while (st.draw(false)); return st.cv.toDataURL('image/png');
};

/* ---------- start ---------- */
async function start(d) {
  try { const [a, b, c, e] = await Promise.all(['plans', 'planes', 'techniques', 'sheets'].map(n => fetch(fresh(`data/${n}.json`)).then(r => { if (!r.ok) throw Error(n); return r.json(); }))); LIB = Library.build({ plans: a, planes: b, techs: c, sheets: e }); if (!location.search.includes('tools')) LIB.sheets = LIB.sheets.filter(m => spot(m)[2]); for (const k in LIB) for (const m of LIB[k]) byId.set(m.id, m); } catch (e) { console.warn('library not loaded', e.message); }
  for (const q of ['wait1', 'loop', 'lines']) $(q).setAttribute('aria-pressed', opt[q]); const sp = store.get('speed', ''), sh = store.get('sharp', ''); if (sp) $('speed').value = sp; if (!$('speed').value) $('speed').value = '.55'; if (sh) $('sharp').value = sh; if (!$('sharp').value) $('sharp').value = 'auto';
  across(); setKind(store.get('kind2', 'all')); if (location.search.includes('tools')) { show(MODELS[0].id); await table(); return; }
  const id = d && byId.has(d.id) ? d.id : idOf(); if (id) { show(id, !d?.id && !calm.matches); if (d?.id) opened.then(() => go(d.at || 0)); } else if (d?.y) jump(d.y);
}
/* the table is only laid when somebody starts to fold */
let laying = null; const table = () => laying || (laying = (async () => {
  await opened; await ready(item); try { stage = new Stage($('view')); } catch (e) { stage = null; $('wait').textContent = 'This browser cannot draw the 3D paper. Try a recent version of Chrome, Edge, Safari or Firefox.'; console.warn(e.message); return; }
  markCanvas.width = markCanvas.height = stage.phone ? 1024 : 2048; stage.image('F', Prints.fibres(stage.phone ? 512 : 1024), { repeat: true }); size(); new ResizeObserver(size).observe($('stage')); load(item.id, at); last = performance.now(); requestAnimationFrame(tick); $('wait').hidden = true;
  const im = new Image(); im.onload = () => { stage.image('W', im, { srgb: true, repeat: true }); if (small) small.image('W', im, { srgb: true, repeat: true }); }; im.src = 'img/oak.webp';
})());
const hot = window.claude?.hot; hot?.snapshot?.(() => ($('build').hidden ? { y: scrollY } : { id: item?.id, at })); if (hot?.ready) hot.ready(start); else start(hot?.data);
}
