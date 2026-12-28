/* The models, as folds on a real sheet. Points are on a square standing on its corner: the centre is 0,0 and the corners are 1 away.
   All of these are traditional designs. o.fold(line, which part moves), o.bring(corner, target), o.crease = fold and unfold. */
(function (root) {
'use strict';
const D = Math.SQRT1_2, d = (x, y) => [x * D, y * D], T = Math.tan(Math.PI / 8), T2 = Math.tan(Math.PI / 16);
const L = (a, b, c, e) => [d(a, b), d(c, e)];
const all = { all: true };
const M = root.MODELS = [];
const model = (id, name, o, make) => M.push({ id, name, ...o, make() { const g = new root.Fold.Origami({ turn: 45, ...o.sheet }); make(g); return g; } });

model('dog', 'Dog', { level: 'Easy', paper: 'biscuit', up: 'white', about: 'Four folds and a pen. The best first model there is.' }, o => {
  o.step('Fold the top corner down to the bottom corner', 'Line up the two dots, hold them together, then press the fold flat.', () => o.bring(d(0, 1), d(0, -1)));
  o.step('Fold in half, then open it again', 'This crease marks the middle. You only need it as a guide.', () => o.crease(d(1, 0), d(-1, 0)));
  o.step('Fold the right corner down for an ear', 'The fold slants a little. The tip should poke out past the edge.', () => o.fold(d(.32, 0), d(.72, -.28), { move: d(1, 0), all: true }));
  o.step('Fold the left corner down to match', 'Check that both ears hang at the same angle.', () => o.fold(d(-.32, 0), d(-.72, -.28), { move: d(-1, 0), all: true }));
  o.step('Fold the bottom tip up, top layer only', 'There are two layers at the tip. Lift just the front one.', () => o.fold(d(-1, -.7), d(1, -.7), { pick: [d(0, -.9)] }));
  o.step('Fold the other tip behind', 'Pick the dog up and push the last tip away from you, along the same line.', () => o.fold(d(-1, -.7), d(1, -.7), { pick: [d(0, -.9)], behind: true }));
  o.step('Draw the face', 'Two eyes and a nose on the white part.', () => o.ink([['dot', ...d(-.2, -.33), .03], ['dot', ...d(.2, -.33), .03], ['nose', ...d(0, -.475), .036]]));
});

model('cat', 'Cat', { level: 'Easy', paper: 'charcoal', up: 'white', about: 'The cat face children in Japan learn right after the dog.' }, o => {
  o.step('Fold the bottom corner up to the top corner', 'Match the dots exactly, then crease from the middle outwards.', () => o.bring(d(0, -1), d(0, 1)));
  o.step('Fold the top tip down', 'Take both layers together. This makes the flat top of the head.', () => o.fold(d(-1, .62), d(1, .62), { move: d(0, 1), all: true }));
  const e = [d(.22, 0), d(.6440, .3560)];
  o.step('Fold the right corner up for an ear', 'The tip should stand up above the flat top.', () => o.fold(e[0], e[1], { move: d(1, 0), all: true }));
  o.step('Fold the left corner up to match', 'Leave a small flat piece at the bottom for the chin.', () => o.fold(d(-.22, 0), d(-.6440, .3560), { move: d(-1, 0), all: true }));
  o.step('Turn it over', 'The smooth side is the face.', () => o.turn());
  o.step('Draw the face', 'Eyes, a small nose and whiskers.', () => o.ink([['eye', ...d(-.21, .37), .034], ['eye', ...d(.21, .37), .034], ['nose', ...d(0, .245), .02], ['line', ...d(-.1, .21), ...d(-.34, .25)], ['line', ...d(-.1, .18), ...d(-.33, .16)], ['line', ...d(.1, .21), ...d(.34, .25)], ['line', ...d(.1, .18), ...d(.33, .16)]]));
});

model('whale', 'Whale', { level: 'Easy', paper: 'ocean', up: 'white', about: 'A long kite fold that turns into a whale with one flick of the tail.' }, o => {
  o.step('Fold in half and open it again', 'Bottom corner to top corner. The crease across the middle is your guide line.', () => o.crease(d(0, -1), d(0, 1)));
  o.step('Fold the top left edge to the middle crease', 'The whole edge should lie along the crease, right into the left corner.', () => o.fold(d(-1, 0), d(Math.SQRT2 - 1, 2 - Math.SQRT2), { move: d(0, 1), all: true, tip: d(0, 1) }));
  o.step('Fold the bottom left edge to the middle', 'The two edges should meet without overlapping.', () => o.fold(d(-1, 0), d(Math.SQRT2 - 1, Math.SQRT2 - 2), { move: d(0, -1), all: true, tip: d(0, -1) }));
  o.step('Fold the right corner in', 'Bring the tip to where the two flaps meet.', () => o.bring(d(1, 0), d(Math.SQRT2 - 1, 0)));
  o.step('Fold in half, top down over the bottom', 'The fold along the top becomes the whale\u2019s back.', () => o.fold(d(-1, 0), d(1, 0), { move: d(0, .4), all: true }));
  o.step('Fold the pointed end up for the tail', 'Fold all the layers together. Choose any angle you like.', () => o.bring(d(-1, 0), d(-.63, .37)));
  o.step('Draw an eye and a smile', 'Low down, close to the front.', () => o.ink([['dot', ...d(.46, -.2), .02], ['curve', ...d(.655, -.27), ...d(.55, -.335), ...d(.4, -.31)]]));
});

model('tulip', 'Tulip', { level: 'Easy', paper: 'tulip', up: 'white', about: 'Three folds. Make a bunch and tape them to green straws.' }, o => {
  o.step('Fold the bottom corner up to the top corner', 'Match the dots, then press the fold.', () => o.bring(d(0, -1), d(0, 1)));
  const a = 32.5 * Math.PI / 180, t = .88 / (Math.cos(a) + Math.sin(a)), q = [.12 + t * Math.cos(a), t * Math.sin(a)];
  o.step('Fold the right corner up', 'It leans outwards, so the tip shows beside the middle point.', () => o.fold(d(.12, 0), d(...q), { move: d(1, 0), all: true }));
  o.step('Fold the left corner up to match', 'Now there are three petals.', () => o.fold(d(-.12, 0), d(-q[0], q[1]), { move: d(-1, 0), all: true }));
  o.step('Fold the two bottom corners behind', 'Small folds, away from you. They round off the flower.', () => { o.fold(d(.03, 0), d(.33, .135 + .0338), { move: d(.13, .0), all: true, behind: true }); o.fold(d(-.03, 0), d(-.33, .135 + .0338), { move: d(-.13, .0), all: true, behind: true }); });
});

model('envelope', 'Envelope', { level: 'Simple', paper: 'indigo', up: 'white', about: 'A real envelope from one square, with no glue until you seal it.' }, o => {
  o.step('Fold the bottom corner up', 'Stop a little short of the top corner. Leave a gap about as wide as your thumb.', () => o.bring(d(0, -1), d(0, .8)));
  o.step('Fold that corner back down to the bottom edge', 'Only the flap you just made. Its tip touches the folded edge.', () => o.bring(d(0, .8), d(0, -.1), { pick: [d(0, .7)] }));
  o.step('Fold the right corner to the middle', 'Keep the top and bottom edges lined up as it comes across.', () => o.bring(d(1, 0), d(0, 0)));
  o.step('Fold the left corner to the middle', 'The two tips should just meet.', () => o.bring(d(-1, 0), d(0, 0)));
  o.step('Fold the top down to close it', 'Put your letter in first. Then close it with a sticker.', () => o.bring(d(0, 1), d(0, 0)));
});

model('cup', 'Drinking cup', { level: 'Simple', paper: 'mint', up: 'white', about: 'It really holds water for a few minutes if you use clean baking paper.' }, o => {
  const k = Math.SQRT2 - 1, y = 2 - Math.SQRT2;
  o.step('Fold the bottom corner up to the top corner', 'A neat first fold makes the rest easy.', () => o.bring(d(0, -1), d(0, 1)));
  o.step('Fold the right corner across to the left edge', 'The top of the flap should run level, straight across.', () => o.bring(d(1, 0), d(-k, y)));
  o.step('Fold the left corner across to the right edge', 'It lands on the corner opposite, level with the first flap.', () => o.bring(d(-1, 0), d(k, y)));
  o.step('Fold the front point down', 'One layer only. Tuck it into the slot in the flap to lock the cup.', () => o.fold(d(-1, y), d(1, y), { pick: [d(0, .9)] }));
  o.step('Turn it over', 'Keep the point at the top.', () => o.turn());
  o.step('Fold the last point down', 'Then squeeze the sides gently and the cup opens.', () => o.fold(d(-1, y), d(1, y), { move: d(0, 1), all: true }));
});

model('heart', 'Heart', { level: 'Simple', paper: 'crimson', up: 'white', about: 'One square, no cutting. Write a message inside before you start.' }, o => {
  o.step('Fold in half both ways and open it', 'Corner to corner, twice. The creases cross in the middle.', () => { o.crease(d(1, 0), d(-1, 0)); o.crease(d(0, -1), d(0, 1)); });
  o.step('Fold the top corner to the middle', 'The tip touches the point where the creases cross.', () => o.bring(d(0, 1), d(0, 0)));
  o.step('Fold the bottom corner up to the top edge', 'All the way up, until it meets the fold you just made.', () => o.bring(d(0, -1), d(0, .5)));
  o.step('Fold the right side up along the middle', 'The bottom edge now stands upright on the middle crease.', () => o.bring(d(.75, -.25), d(0, .5)));
  o.step('Fold the left side up to match', 'The two sides meet in the middle and the heart appears.', () => o.bring(d(-.75, -.25), d(0, .5)));
  o.step('Turn it over', 'Four small folds on the back will round it off.', () => o.turn());
  const right = { all: true, where: p => p[0] > 0 }, left = { all: true, where: p => p[0] < 0 };
  o.step('Fold down the two top points', 'Fold each tip down until the top looks flat.', () => { o.fold(d(-1, .61), d(1, .61), { move: d(0, 1), ...right }); o.fold(d(-1, .61), d(1, .61), { move: d(0, 1), ...left }); });
  o.step('Fold in the two side points', 'Just a little, the same on both sides.', () => { o.fold(d(.54, -1), d(.54, 1), { move: d(1, 0), all: true }); o.fold(d(-.54, -1), d(-.54, 1), { move: d(-1, 0), all: true }); });
  o.step('Turn it over', 'Your heart is finished.', () => o.turn());
});

model('helmet', 'Samurai helmet', { level: 'Simple', paper: 'indigo', up: 'white', about: 'A kabuto. Fold one from a big sheet of newspaper and you can wear it.' }, o => {
  o.step('Fold the top corner down to the bottom corner', 'Match the dots, then crease along the top.', () => o.bring(d(0, 1), d(0, -1)));
  o.step('Fold the right corner down to the bottom', 'The top edge now runs straight down the middle.', () => o.bring(d(1, 0), d(0, -1)));
  o.step('Fold the left corner down to match', 'You should have a square standing on its corner.', () => o.bring(d(-1, 0), d(0, -1)));
  o.step('Fold both bottom tips up to the top', 'These are the two loose flaps, one on each side.', () => { o.fold(d(-1, -.5), d(1, -.5), { pick: [d(.05, -.9)], tip: d(.012, -.985) }); o.fold(d(-1, -.5), d(1, -.5), { pick: [d(-.05, -.9)], tip: d(-.012, -.985) }); });
  o.step('Fold the tips out to make horns', 'The points should stick out past the edges.', () => { o.fold(d(0, -.5), d(.18, -.18), { pick: [d(.02, -.1)] }); o.fold(d(0, -.5), d(-.18, -.18), { pick: [d(-.02, -.1)] }); });
  o.step('Fold the front corner up', 'One layer only. The fold sits a finger\u2019s width below the horns.', () => o.fold(d(-1, -.59), d(1, -.59), { pick: [d(0, -.85)] }));
  o.step('Fold the band up again', 'Roll the lower edge up once more to make the brim.', () => o.fold(d(-1, -.5), d(1, -.5), { pick: [d(0, -.55)], tip: d(0, -.59) }));
  o.step('Turn it over', 'One corner is left.', () => o.turn());
  o.step('Fold the last corner up', 'To wear the helmet, tuck this corner inside instead.', () => o.bring(d(0, -1), d(0, 0)));
  o.step('Turn it back over', 'Open it from below and put it on.', () => o.turn());
});

model('cicada', 'Cicada', { level: 'Simple', paper: 'leaf', up: 'white', about: 'The summer insect of Japan, with folded wings and a striped head.' }, o => {
  o.step('Fold the bottom corner up to the top corner', 'Match the dots, then press the fold.', () => o.bring(d(0, -1), d(0, 1)));
  o.step('Fold the right corner up to the top', 'The bottom edge now runs straight up the middle.', () => o.bring(d(1, 0), d(0, 1)));
  o.step('Fold the left corner up to match', 'Another square standing on its corner.', () => o.bring(d(-1, 0), d(0, 1)));
  o.step('Fold the right flap down for a wing', 'The point should stick out below the bottom edge.', () => o.fold(d(0, .42), d(.5, .5), { pick: [d(.03, .93)] }));
  o.step('Fold the left flap down to match', 'Leave a little space between the wings.', () => o.fold(d(0, .42), d(-.5, .5), { pick: [d(-.03, .93)] }));
  o.step('Fold the top corner down', 'One layer only. It covers the tops of the wings.', () => o.fold(d(-1, .56), d(1, .56), { pick: [d(0, .9)] }));
  o.step('Fold the last corner down', 'Stop a little higher, so a thin stripe shows.', () => o.fold(d(-1, .66), d(1, .66), { pick: [d(0, .9)] }));
  o.step('Turn it over', 'Now you will shape the sides.', () => o.turn());
  o.step('Fold both sides in', 'Slant the folds so that the body is narrow at the top.', () => { o.fold(d(.2, .66), d(.37, .1), { move: d(.5, .5), all: true }); o.fold(d(-.2, .66), d(-.37, .1), { move: d(-.5, .5), all: true }); });
  o.step('Turn it back over', 'Add two eyes at the corners of the head if you like.', () => o.turn());
});

const W = 8.5 / 11;
model('plane', 'Paper dart', { level: 'Simple', paper: 'sky', up: 'white', sheet: { w: W, h: 1, turn: 0 }, about: 'The classic. Use a sheet of printer paper, A4 or Letter.' }, o => {
  const w = W / 2, n = [0, .5], e1 = [T, -.5], q = Math.tan(Math.PI / 16);
  o.step('Fold in half the long way, then open it', 'Edge to edge. The crease down the middle keeps the plane straight.', () => o.crease([w, 0], [-w, 0]));
  o.step('Fold the top right corner to the middle', 'The top edge lies along the middle crease.', () => o.bring([w, .5], [0, .5 - w]));
  o.step('Fold the top left corner to match', 'Now you have a point at the top. That is the nose.', () => o.bring([-w, .5], [0, .5 - w]));
  o.step('Fold the right slanted edge to the middle', 'Start at the nose and make it sharp.', () => o.fold(n, e1, { move: [w, -.2], all: true, tip: [w, .5 - w] }));
  o.step('Fold the left slanted edge to match', 'The edges meet in the middle without overlapping.', () => o.fold(n, [-T, -.5], { move: [-w, -.2], all: true, tip: [-w, .5 - w] }));
  o.step('Fold in half, left over right', 'Fold along the first crease, with the flaps on the inside.', () => o.fold([0, 0], [0, 1], { move: [-.1, 0], all: true, tip: [-.386, -.46] }));
  o.step('Fold the top wing over', 'Bring the slanted edge to the fold on the left side.', () => o.fold(n, [q, -.5], { pick: [0, 1, 2, 3].map(k => [.1, .2, k]), tip: [.386, -.433] }));
  o.step('Turn it over', 'The other wing is waiting.', () => o.turn());
});

/* the crane and the bird base */
const A = 1 - Math.SQRT1_2;
const kR = L(0, -1, A, -A), kL = L(0, -1, -A, -A), h = L(-A, -A, A, -A), up = L(0, 0, 1, 1), dn = L(0, 0, 1, -1), ax = L(-1, 0, 1, 0);
const square = o => {
  o.step('Fold corner to corner both ways and open it', 'Start with the coloured side up. Make two sharp creases.', () => { o.crease(d(0, 1), d(0, -1)); o.crease(d(1, 0), d(-1, 0)); });
  o.step('Turn it over', 'White side up.', () => o.turn());
  o.step('Fold edge to edge both ways and open it', 'Now you have a star of creases.', () => { o.crease(d(-.5, -.5), d(.5, .5)); o.crease(d(.5, -.5), d(-.5, .5)); });
  o.step('Bring three corners down to the bottom corner', 'Push the left and right corners in and down. The top corner follows and lands on top.', () => o.refold({
    bars: [up, dn, ax], plates: [{ pick: [d(-.5, -.1)], refl: [up] }, { pick: [d(.5, -.1)], refl: [dn] }, { pick: [d(-.5, .1)], refl: [ax, up] }, { pick: [d(.5, .1)], refl: [ax, dn] }, { pick: [d(0, .5)], refl: [ax] }],
    lines: [up, dn, ax], tip: d(0, 1), to: d(0, -1), arrows: [[d(0, 1), d(0, -1)], [d(-1, 0), d(-.06, -.95)], [d(1, 0), d(.06, -.95)]] }));
};
const petal = { bars: [kR, kL, h], plates: [{ pick: [d(-.35, -.5).concat(1)], refl: [kL] }, { pick: [d(.35, -.5).concat(1)], refl: [kR] }, { pick: [d(.02, -.6)], refl: [h] }, { pick: [d(-.35, -.5)], refl: [kL, h] }, { pick: [d(.35, -.5)], refl: [kR, h] }], line: h, tip: d(0, -1), to: d(0, Math.SQRT2 - 1) };
const bird = o => {
  square(o);
  const side = () => { o.fold(...kR, { pick: [d(.4, -.5)], tip: d(.5, -.5) }); o.fold(...kL, { pick: [d(-.4, -.5)], tip: d(-.5, -.5) }); };
  o.step('Fold the lower edges to the middle', 'Top layer only, left and right. The open end points at you.', side);
  o.step('Fold the top point down', 'Fold over all the layers and press hard.', () => o.fold(...h, { move: d(0, 0), all: true }));
  o.step('Open those three folds again', 'You only wanted the creases.', () => { o.unfold(); o.unfold(); o.unfold(); });
  o.step('Lift the bottom corner and stretch it up', 'Top layer only. The sides fold in by themselves along your creases. Press it flat into a long diamond.', () => o.refold(petal));
  o.step('Turn it over', 'The other side gets the same folds.', () => o.turn());
  o.step('Fold the lower edges to the middle, then open them', 'Top layer only, as before.', () => { side(); o.unfold(); o.unfold(); });
  o.step('Lift the bottom corner and stretch it up again', 'Now you have a long diamond on both sides. Folders call this the bird base.', () => o.refold(petal));
};
model('crane', 'Crane', { level: 'Medium', paper: 'waves', up: 'color', about: 'The most famous origami of all. Fold a thousand and, they say, you get a wish.' }, o => {
  bird(o);
  const nR = [d(0, -1), d(T2, 0)], nL = [d(0, -1), d(-T2, 0)], thin = () => { o.fold(...nR, { pick: [d(.17, -.4)], tip: d(A, -A) }); o.fold(...nL, { pick: [d(-.17, -.4)], tip: d(-A, -A) }); };
  o.step('Fold the lower edges to the middle again', 'Work at the end with the split in it. Those two thin points become the neck and the tail.', thin);
  o.step('Turn it over', 'Same again on this side.', () => o.turn());
  o.step('Fold the lower edges to the middle', 'Press hard, there are many layers now.', thin);
  /* neck and tail: four layers in front and four behind, turned inside out along a slanted line */
  const sd = 14 * Math.PI / 180, leg = s => { const l = [d(0, -.3), d(-s * Math.cos(sd), -.3 - Math.sin(sd))], p = d(-s * .03, -.72), q = d(-s * .06, -.303), four = [0, 1, 2, 3], w = four.map(k => [...p, k]), b = four.map(k => [...p, k + 4]);
    return { cuts: [[...l, ...w, ...b]], plates: [{ pick: b, refl: [l], under: [...q, 3] }, { pick: w, refl: [l], under: [...q, 3] }], soft: [{ above: [...q, 3], where: m => m[0] * s < -1e-6 && m[1] > l[0][1] - .001 + (m[0] - l[0][0]) * s * Math.tan(sd) }], sim: { hold: .004 }, line: l, tip: d(0, -1), to: d(-s * .3286, .318) }; };
  o.step('Push the left point up inside the model', 'Open the thin point a little, then push it up between the front and the back. This is an inside reverse fold, and it makes the neck.', () => o.refold(leg(1)));
  o.step('Do the same with the right point', 'This one is the tail.', () => o.refold(leg(-1)));
  const c = [-.2394, .1502], hd = 159 * Math.PI / 180, hl = [d(...c), d(c[0] + Math.cos(hd), c[1] + Math.sin(hd))], tip = d(-.3, .245), nk = d(-.2, .02);
  o.step('Push the tip of the neck down for the head', 'The same kind of fold again, only smaller. Now it has a beak.', () => o.refold({ cuts: [[...hl, ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => [...tip, k])]], plates: [{ pick: [4, 5, 6, 7].map(k => [...tip, k]), refl: [hl], under: [...nk, 3] }, { pick: [0, 1, 2, 3].map(k => [...tip, k]), refl: [hl], under: [...nk, 3] }], soft: [[0, 1, 2, 3].map(k => [...nk, k])], sim: { hold: .004, step: .06 }, line: hl, tip: d(-.3286, .318), to: d(-.42, .1) }));
  const wing = () => o.fold(d(-1, -.03), d(1, -.03), { pick: [d(.02, .2)], tip: d(0, Math.SQRT2 - 1) });
  o.step('Fold the front wing down', 'Fold it as far as it will go.', wing);
  o.step('Turn it over', 'One wing left.', () => o.turn(0));
  o.step('Fold the other wing down', 'The same height as the first.', wing);
  const wl = [d(-1, -.03), d(1, -.03)], pk = k => [[...d(.02, -.35), k], [...d(-.02, -.35), k]];
  o.step('Lift both wings and stand it up', 'Pull the wings out gently until the body opens. Your crane is finished.', () => o.pose({ bars: [wl], plates: [{ pick: [...pk(0), ...pk(1)], curl: -.5 }, { pick: [...pk(2), ...pk(3)], curl: .5 }], hinge: [{ line: wl, k: .47 }], sim: { free: true }, stand: { at: d(0, -.15), to: [0, 0], turns: [['x', 90], ['z', -32]] }, line: wl }), { view: { pitch: 27, dist: 1.75, at: [0, 0, .16] } });
});
/* how many steps each model has, for the gallery; kept in step with the models by tools/sheet.mjs */
const COUNT = {dog: 7, cat: 6, whale: 7, tulip: 4, envelope: 5, cup: 6, heart: 9, helmet: 10, cicada: 10, plane: 8, crane: 21};
for (const m of M) m.n = COUNT[m.id];
})(typeof window === 'undefined' ? globalThis : window);
