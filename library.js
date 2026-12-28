/* One list of everything that can be folded: the starter models, the 500 origami plans, the 500 airplanes and the 100 techniques. */
(function (root) {
'use strict';
const LEVEL = ['', 'Easy', 'Simple', 'Medium', 'Hard', 'Expert'];
/* "Fold both corners in[9]. Press." -> the instruction, the rest, and the techniques it names */
const words = t => { const refs = [...new Set([...t.matchAll(/\[(\d+)\]/g)].map(m => +m[1]))], s = t.replace(/\s*\[\d+\]/g, '').split(/(?<=[.!?])\s+(?=[A-Z0-9"])/); let say = s.shift(); return { say: say.replace(/\.$/, ''), hint: s.join(' '), refs }; };
/* each family of airplanes has its own colour of printer paper */
const TINT = { 'Pointed darts': 'copyred', 'Blunt-nose darts': 'copyorange', 'Rolled-front gliders': 'letter', 'Wide gliders': 'copyblue', 'Folded-front gliders': 'copyyellow', 'Double-corner gliders': 'copygreen', 'Strong-edge gliders': 'copypink', 'Stunt planes': 'copylime', 'Locked-nose gliders': 'copypurple', 'Beak-nose planes': 'copyteal', 'Waterbomb-nose planes': 'copygray' };
root.Library = { LEVEL, words,
  build({ plans, planes, techs }) {
    const L = { start: root.MODELS.map(m => ({ kind: 'start', cat: 'Start here', ...m })), plans: [], planes: planes.map(p => ({ ...root.planeModel(p), kind: 'planes', cat: p.c, paper: TINT[p.c] || 'letter', fly: p.g.fly, facts: `${p.g.fly === 'Tricks' ? 'A stunt plane' : p.g.fly === 'All-round' ? 'An all-rounder' : p.g.fly === 'Glider' ? 'A glider' : 'A fast flyer'}. Wingspan ${p.g.span}, length ${p.g.len}. It balances ${p.g.cg}.` })), techs: [] };
    if (root.Plans) L.plans = plans.filter(p => root.Plans.F[p.n]).map(p => root.Plans.model(p)); if (root.Techs) L.techs = techs.filter(t => root.Techs.T[t.n] && !root.Techs.todo.has(t.n)).map(t => root.Techs.model(t));
    /* a hundred models to begin with: the hand-made ones and the easiest of the plans, short ones first */
    const easy = L.plans.filter(m => m.plan.lv === 1).sort((a, b) => a.n - b.n || a.plan.n - b.plan.n); L.start = [...L.start, ...easy.slice(0, 100 - L.start.length)];
    const name = n => techs[n - 1] ? techs[n - 1].name : ''; for (const m of [...L.start, ...L.plans, ...L.planes, ...L.techs]) { const p = m.plan; m.hay = [m.name, m.cat, m.level, m.about, m.fly || '', p ? p.paper || '' : '', ...(p && p.t ? p.t.map(name) : [])].join(' ').toLowerCase(); }
    return L;
  }
};
/* for the tools */
root.allModels = load => { const L = root.Library.build({ plans: load('plans'), planes: load('planes'), techs: load('techniques') }); return [...L.start.filter(m => m.kind === 'start'), ...L.plans, ...L.planes.filter(m => m.plan.a.n.some(o => o[0] === 'W')), ...L.techs]; };
})(typeof window === 'undefined' ? globalThis : window);
