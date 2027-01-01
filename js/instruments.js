// Инструменты: как выглядят (неоновые линии), как на них играют. Размеры — в долях сцены, {x, y} — центр.
import { hz } from './audio.js';
const T2 = Math.PI * 2, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const SCALES = { 'Мажор': [0, 2, 4, 5, 7, 9, 11], 'Минор': [0, 2, 3, 5, 7, 8, 10], 'Пентатоника': [0, 2, 4, 7, 9], 'Блюз': [0, 3, 5, 6, 7, 10], 'Восточная': [0, 1, 4, 5, 7, 8, 11] };
export const NOTES = ['До', 'До♯', 'Ре', 'Ре♯', 'Ми', 'Фа', 'Фа♯', 'Соль', 'Соль♯', 'Ля', 'Ля♯', 'Си'];
const note = m => NOTES[((m % 12) + 12) % 12];
const step = (root, sc, i) => { const a = SCALES[sc], n = a.length; return root + 12 * Math.floor(i / n) + a[((i % n) + n) % n]; };
export const tint = (m, l = 68, a = 1) => `hsla(${[6, 20, 34, 44, 52, 150, 172, 192, 208, 224, 258, 330][((m % 12) + 12) % 12]},95%,${l}%,${a})`;
const CH = { C: 'x32010', G: '320003', Am: 'x02210', F: '133211', Em: '022000', Dm: 'xx0231', D: 'xx0232', E: '022100', A: 'x02220', Bm: 'x24432', E5: '022xxx', A5: 'x022xx', D5: 'xx023x', G5: '355xxx', B5: 'x244xx', C5: 'x355xx', Cmaj7: 'x32000', Fmaj7: 'xx3210', Am7: 'x02010', Dm7: 'xx0211', G7: '320001', Em7: '022030' };
export const SETS = { 'Поп': ['C', 'G', 'Am', 'F', 'Em', 'Dm'], 'Рок': ['E5', 'G5', 'A5', 'B5', 'C5', 'D5'], 'Костёр': ['Am', 'Dm', 'E', 'G', 'C', 'F'], 'Лето': ['G', 'D', 'Em', 'C', 'A', 'Bm'], 'Джаз': ['Cmaj7', 'Am7', 'Dm7', 'G7', 'Em7', 'Fmaj7'] };
const OPEN = [40, 45, 50, 55, 59, 64];

/* ---------- рисование ---------- */
// Неон: тонкая яркая линия, внутри светлая жилка, снаружи едва заметный ореол
const C = { cy: '#3fe3ff', pk: '#ff4fa3', vi: '#a583ff', ye: '#ffe15a', mi: '#46f5b0', or: '#ff9d52', bl: '#5f93ff', re: '#ff6272' }, INKY = 'rgba(8,12,34,.56)', DEEP = '#0a0f2a';
export const pen = { w: 1 };               // толщина пера: в меню картинки мельче, линии толще
const neon = (g, c, w, path, fill, a = 1) => { w *= pen.w; g.save(); g.lineCap = g.lineJoin = 'round'; g.beginPath(); path(g); if (fill) { g.fillStyle = fill; g.fill(); } g.strokeStyle = c; for (const [k, al] of [[2.8, .09], [1, 1]]) { g.globalAlpha = a * al; g.lineWidth = w * k; g.stroke(); } g.strokeStyle = '#fff'; g.globalAlpha = a * .5; g.lineWidth = w * .3; g.stroke(); g.restore(); };
const O = (x, y, a, b = a) => g => g.ellipse(x, y, a, b, 0, 0, T2), B = (x, y, w, h, q) => g => g.roundRect(x, y, w, h, q), L = (...p) => g => p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
// трубки и дуги двойной линией: сначала все цветные, потом все тёмные, поэтому стыки сливаются
const pipes = (g, c, list) => { g.save(); g.lineCap = g.lineJoin = 'round'; for (const [col, d, a] of [[c, .02, .09], [c, 0, 1], [DEEP, -.016, 1]]) for (const [w, path] of list) { g.beginPath(); path(g); g.strokeStyle = col; g.globalAlpha = a; g.lineWidth = Math.max(.002, w + d); g.stroke(); } g.restore(); };
const rr = (g, x, y, w, h, r, f) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (f) { g.fillStyle = f; g.fill(); } };
const el = (g, x, y, a, b, f) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, T2); if (f) { g.fillStyle = f; g.fill(); } };
const line = (g, c, w, ...p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
const txt = (g, s, x, y, h, c = '#fff', w = 800) => { g.save(); g.translate(x, y); g.scale(h / 20, h / 20); g.font = `${w} 20px Onest,"Segoe UI",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); };
// струна, которая дрожит после щипка
function wire(g, x0, y0, x1, y1, w, base, v, now, col) {
  const age = v ? now - v.t : 9, a = age < 2.4 ? v.a * Math.exp(-age * 2.6) : 0, L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
  const path = k => { g.beginPath(); g.moveTo(x0, y0); if (a > .0006) { for (let i = 1; i < 24; i++) { const u = i / 24, d = a * k * (Math.sin(Math.PI * u) * Math.sin(age * 95) + .3 * Math.sin(2 * Math.PI * u) * Math.sin(age * 151)); g.lineTo(x0 + (x1 - x0) * u + nx * d, y0 + (y1 - y0) * u + ny * d); } } g.lineTo(x1, y1); };
  path(1); g.strokeStyle = base; g.globalAlpha *= .12; g.lineWidth = w * 3; g.stroke(); g.globalAlpha /= .12; g.lineWidth = w; g.stroke();
  if (a > .0006) { const q = cl(a * 60); g.save(); g.globalCompositeOperation = 'lighter'; for (const [k, lw, al] of [[-1, 1.6, .28], [1, 3.2, .16], [1, 1.5, .95]]) { path(k); g.strokeStyle = col; g.globalAlpha = al * q; g.lineWidth = w * lw; g.stroke(); } g.restore(); }
}

/* ---------- гитара ---------- */
const GX = [-.9, .14], SY = i => -.1375 + i * .055;
function bodyPath(g) { const t = [[.07, -.24, .15, -.285, .25, -.28], [.35, -.275, .38, -.212, .46, -.212], [.55, -.212, .6, -.38, .76, -.375], [.93, -.37, 1.03, -.2, 1.03, 0]]; g.beginPath(); g.moveTo(.055, -.1); t.forEach(c => g.bezierCurveTo(...c)); g.bezierCurveTo(1.03, .2, .93, .37, .76, .375); g.bezierCurveTo(.6, .38, .55, .212, .46, .212); g.bezierCurveTo(.38, .212, .35, .275, .25, .28); g.bezierCurveTo(.15, .285, .07, .24, .055, .1); g.closePath(); }
const guitar = {
  name: 'Гитара', say: 'Одна рука выбирает аккорд на грифе, другая проводит по струнам', w: 2.16, h: .84, s: .9,
  art(g, o, c) {
    const E = c.snd === 'Электро', K = { 'Акустика': C.or, 'Нейлон': C.ye, 'Электро': C.pk }[c.snd];
    neon(g, K, .01, () => bodyPath(g), INKY); g.save(); g.translate(.56, 0); g.scale(.9, .87); g.translate(-.56, 0); neon(g, K, .005, () => bodyPath(g), 0, .45); g.restore();
    if (E) { for (const x of [.3, .56]) neon(g, C.cy, .007, B(x, -.19, .075, .38, .02)); neon(g, C.cy, .007, O(.72, .27, .032)); neon(g, C.cy, .007, O(.84, .2, .032)); }
    else { neon(g, C.pk, .008, O(.345, 0, .12), DEEP); neon(g, C.pk, .004, O(.345, 0, .142), 0, .5); neon(g, K, .005, h => { h.moveTo(.42, .17); h.bezierCurveTo(.5, .14, .6, .18, .6, .25); h.bezierCurveTo(.56, .3, .47, .25, .42, .17); }, 0, .6); }
    neon(g, E ? C.cy : K, .007, B(.76, -.18, .05, .36, .018), DEEP);
    neon(g, C.cy, .008, B(-.93, -.168, E ? 1.2 : 1.14, .336, .012), 'rgba(8,12,34,.8)'); for (let i = 1; i < 7; i++) { const x = GX[0] + i * (GX[1] - GX[0]) / 6; neon(g, C.cy, .004, L([x, -.165], [x, .165]), 0, .5); } for (const i of [2, 4]) neon(g, C.cy, .004, O(GX[0] + (i + .5) * .1733, 0, .012), 0, .6);
    neon(g, K, .008, h => { L([-.93, -.15], [-1.07, -.2], [-1.06, .2], [-.93, .15])(h); h.closePath(); }, INKY); for (let i = 0; i < 3; i++) for (const q of [-1, 1]) { const x = -.965 - i * .035; neon(g, C.cy, .005, L([x, q * .2], [x, q * .23])); neon(g, C.cy, .004, O(x, q * .12, .009)); }
  },
  init(o) { o.ch ??= 0; o.v = []; },
  shape(o, c) { return CH[SETS[c.set][o.ch]]; },
  pluck(o, e, i, vel, at) { const f = this.shape(o, e.c)[i]; if (f === 'x') return; const m = OPEN[i] + +f; e.emit('pluck', 'g' + i, m, vel, e.c.snd, at); o.v[i] = { t: e.now, a: .012 + .018 * vel, m }; o.glow = e.now; },
  step(o, e) {
    for (const f of e.F) {
      if (f.tip !== 8) continue; const [x, y] = e.L(o, f.x, f.y), [px, py] = e.L(o, f.px, f.py);
      if (x > -1.02 && x < GX[1] && Math.abs(y) < .33) { const z = cl(Math.floor((x - GX[0]) / .1733), 0, 5); if (z !== o.ch) { o.ch = z; o.pop = e.now; } continue; }
      const hit = []; for (let i = 0; i < 6; i++) { const s = SY(i); if ((py < s) !== (y < s)) { const t = (s - py) / (y - py), xx = px + (x - px) * t; if (xx > .16 && xx < 1.02 && e.now - (o.v[i]?.t || 0) > .06) hit.push([i, t]); } }
      const v = cl(.34 + Math.abs(f.vy) / o.s * .16, .34, 1); for (const [i, t] of hit) this.pluck(o, e, i, v, e.at(t));
    }
  },
  live(g, o, e) {
    const set = SETS[e.c.set], sh = this.shape(o, e.c), SC = [C.pk, C.re, C.or, C.ye, C.mi, C.cy];
    set.forEach((n, i) => { const x = GX[0] + (i + .5) * .1733, on = i === o.ch, k = on ? 1 + .22 * Math.exp(-(e.now - (o.pop || 0)) * 9) : 1; if (on) { g.fillStyle = 'rgba(255,79,163,.2)'; g.fillRect(x - .0837, -.165, .1673, .33); } neon(g, on ? C.pk : C.cy, .006, B(x - .075 * k, -.325, .15 * k, .12, .02), on ? 'rgba(255,79,163,.34)' : 'rgba(8,12,34,.8)', on ? 1 : .6); txt(g, n, x, -.262, n.length > 3 ? .05 : .076, on ? '#fff' : '#bfeaff'); });
    for (let i = 0; i < 6; i++) { const f = sh[i], fx = f === 'x' || f === '0' ? -.92 : GX[0] + (o.ch + .5) * .1733, mu = f === 'x'; g.save(); g.globalAlpha *= mu ? .28 : .6; wire(g, -.92, SY(i), fx, SY(i), .005, SC[i]); g.restore(); g.save(); if (mu) g.globalAlpha *= .28; wire(g, fx, SY(i), .782, SY(i), .0078 - i * .0006, SC[i], o.v[i], e.now, SC[i]); g.restore(); if (f !== 'x' && f !== '0') neon(g, SC[i], .006, O(fx, SY(i), .015), '#fff'); }
  },
};

/* ---------- барабаны: каждый — отдельный предмет ---------- */
export const KIT = { kick: [0, .25, .25], snare: [-.37, .25, .18], tom3: [.42, .25, .2], hat: [-.74, .1, .17], tom1: [-.175, -.13, .15], tom2: [.185, -.13, .165], crash: [-.56, -.27, .22], ride: [.68, -.17, .25] };
const DN = { kick: 'Бочка', snare: 'Малый', tom3: 'Напольный том', hat: 'Хай-хэт', tom1: 'Том 1', tom2: 'Том 2', crash: 'Крэш', ride: 'Райд' };
const CY = { hat: 1, crash: 1, ride: 1 };
const HUE = { kick: ['pk', 'vi'], snare: ['cy', 'pk'], tom1: ['vi', 'cy'], tom2: ['bl', 'mi'], tom3: ['mi', 'bl'], hat: ['ye', 'ye'], crash: ['or', 're'], ride: ['ye', 'or'] }, hue = (o, c) => C[HUE[o.k][c.kit === 'Электронные' ? 1 : 0]];
const drum = {
  name: 'Барабаны', say: 'Взмахни рукой вниз, и палочка ударит', s: 1,
  size: o => { const r = KIT[o.k][2]; return o.k === 'kick' ? [r * 2.1, r * 2.1] : CY[o.k] ? [r * 2.1, r * 1.1] : [r * 2.1, r * 1.9]; },
  label: o => DN[o.k],
  art(g, o, c) {
    const r = KIT[o.k][2], el8 = c.kit === 'Электронные', K = hue(o, c), N = (w, p, f, a) => neon(g, K, w, p, f, a);
    if (o.k === 'kick') { N(.011, O(0, 0, r), INKY); N(.006, O(0, 0, r * .88), 0, .75); for (let i = 0; i < 8; i++) { const a = i * T2 / 8 + .39, q = t => [r * t * Math.cos(a), r * t * Math.sin(a)]; N(.008, L(q(.84), q(1.03))); } if (el8) N(.005, O(0, 0, r * .6), 0, .5); g.save(); g.scale(r / 100, r / 100); g.font = '800 20px Unbounded,Onest,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = K; g.globalAlpha = .85; g.fillText('Airloom', 0, 2); g.restore(); return; }
    if (CY[o.k]) { const q = .24, disc = y => { N(.009, O(0, y, r, r * q), INKY); for (const [k, a] of [[.78, .45], [.56, .35], [.36, .3]]) N(.004, O(0, y, r * k, r * q * k), 0, a); N(.007, O(0, y - r * .03, r * .17, r * .065), DEEP); }; N(.007, L([0, 0], [0, r * .52])); if (o.k === 'hat') disc(.05); disc(0); N(.007, L([0, -r * .06], [0, -r * .17])); return; }
    const q = .36, h = o.k === 'snare' ? r * .62 : r * 1.02, arc = y => t => t.ellipse(0, y, r, r * q, 0, 0, Math.PI);
    g.beginPath(); g.moveTo(-r, 0); g.lineTo(-r, h); g.ellipse(0, h, r, r * q, 0, Math.PI, 0, true); g.lineTo(r, 0); g.closePath(); g.fillStyle = INKY; g.fill(); N(.009, arc(h)); N(.005, arc(h - .02), 0, .5); N(.008, L([-r, 0], [-r, h])); N(.008, L([r, 0], [r, h]));
    for (let i = 0; i < 5; i++) { const a = Math.PI * (.12 + i * .19), x = r * Math.cos(a), y = r * q * Math.sin(a); N(.005, L([x, y + .02], [x, y + h * .9]), 0, .4); N(.006, B(x - .008, y + h * .3, .016, h * .3, .006), DEEP, .85); }
    N(.005, arc(.022), 0, .6); N(.011, O(0, 0, r, r * q), 'rgba(12,18,46,.72)'); N(.005, O(0, 0, r * .9, r * q * .88), 0, .55); if (el8) N(.005, O(0, 0, r * .5, r * q * .48), 0, .5);
  },
  init(o) { o.st = {}; },
  inside(o, x, y, m = 1) { const r = KIT[o.k][2] * m; return o.k === 'kick' ? x * x + y * y < r * r : (x / r) ** 2 + (y / (r * (CY[o.k] ? .36 : .46))) ** 2 < 1; },
  hit(o, e, v, at, x = 0) { e.emit('drum', o.k, v, e.c.kit, at); o.hit = { t: e.now, v, d: x < 0 ? -1 : 1 }; const [X, Y] = e.P(o, 0, 0); e.fx(X, Y, KIT[o.k][2] * e.k(o), hue(o, e.c), v, o.k === 'kick' ? 1 : CY[o.k] ? .3 : .4); },
  step(o, e) {
    for (const s of e.sticks) { // палочка: удар — это движение вниз через поверхность
      const a = e.L(o, s.px, s.py), b = e.L(o, s.x + s.vx * e.U * .028, s.y + s.vy * e.U * .028), st = o.st[s.id] ||= { on: true };
      const vy = s.vy; if (!st.on && (vy < -.12 || !this.inside(o, ...e.L(o, s.x, s.y), 1.25)) && e.now - st.t > .07) st.on = true;
      if (!st.on || vy < .55 || vy < Math.abs(s.vx) * .45) continue;
      for (let i = 0; i <= 8; i++) { const x = a[0] + (b[0] - a[0]) * i / 8, y = a[1] + (b[1] - a[1]) * i / 8; if (this.inside(o, x, y)) { if (e.claim(s, o)) { st.on = false; st.t = e.now; this.hit(o, e, cl(.3 + (vy - .55) * .2, .3, 1), 0, x); } break; } }
    }
  },
  sway(o, e) { if (!o.hit) return [0, 0]; const t = e.now - o.hit.t; if (t > 1.6) return [0, 0]; return CY[o.k] ? [Math.sin(t * 15) * Math.exp(-t * 2.6) * .17 * o.hit.v * o.hit.d, 0] : [0, .014 * o.hit.v * Math.exp(-t * 22)]; },
  live(g, o, e) { const t = o.hit ? e.now - o.hit.t : 9; if (t < .35) { const r = KIT[o.k][2], a = Math.exp(-t * 12) * o.hit.v; g.save(); g.globalAlpha = a * .5; const q = o.k === 'kick' ? .865 : CY[o.k] ? .24 : .34, rx = o.k === 'kick' ? r * .865 : r * .95; el(g, 0, 0, rx, o.k === 'kick' ? rx : r * q, hue(o, e.c)); g.restore(); } },
};

/* ---------- синтезатор ---------- */
const BL = { 0: 1, 1: 3, 3: 6, 4: 8, 5: 10 }, WH = [0, 2, 4, 5, 7, 9, 11], KX = .9, K0 = -.03, K1 = .36;
const synth = {
  name: 'Синтезатор', say: 'Поднеси палец к клавише: звучит, пока палец на ней. Выше палец — ярче звук', w: 1.96, h: .76, s: .95,
  n: (e) => e.c.keys === 'По гамме' ? (e.small ? 7 : 11) : e.small ? 8 : 12,
  at(o, e, x, y) { if (Math.abs(x) >= KX || y < K0 || y > K1 + .03) return null; const n = this.n(e), w = 2 * KX / n, b = 12 * (+e.c.oct + 1); if (e.c.keys === 'По гамме') return step(b + e.g.root, e.g.scale, Math.floor((x + KX) / w)); if (y < K0 + (K1 - K0) * .58) { const j = Math.round((x + KX) / w) - 1; if (j >= 0 && j < n - 1 && BL[j % 7] !== undefined && Math.abs(x + KX - (j + 1) * w) < w * .31) return b + 12 * Math.floor(j / 7) + BL[j % 7]; } const i = Math.floor((x + KX) / w); return b + 12 * Math.floor(i / 7) + WH[i % 7]; },
  art(g) {
    neon(g, C.cy, .01, B(-.97, -.37, 1.94, .77, .035), INKY); neon(g, C.cy, .005, B(-.93, -.345, 1.86, .27, .02), 0, .5); neon(g, C.vi, .007, B(-.29, -.325, .58, .215, .014), 'rgba(8,12,34,.85)');
    for (let i = 0; i < 6; i++) { const x = (i < 3 ? -.85 : .45) + (i % 3) * .2, k = [C.pk, C.ye, C.mi][i % 3], a = -2.2 + ((i * 37) % 11) * .42; neon(g, k, .007, O(x, -.225, .046), DEEP); neon(g, k, .007, L([x + .014 * Math.sin(a), -.225 - .014 * Math.cos(a)], [x + .034 * Math.sin(a), -.225 - .034 * Math.cos(a)])); for (let j = 0; j < 7; j++) { const b = -2.3 + j * .767; el(g, x + .066 * Math.sin(b), -.225 - .066 * Math.cos(b), .003, .003, k); } }
  },
  init(o) { o.on = new Map(); },
  step(o, e) {
    const seen = new Set();
    for (const f of e.F) {
      if (!(f.tip === 8 || (e.c.fing === 'Все пальцы' && f.tip !== 4)) || !f.ext) continue;
      const [x, y] = e.L(o, f.x, f.y), m = this.at(o, e, x, y); if (m === null) continue; seen.add(f.id); const old = o.on.get(f.id), br = cl(1 - (y - K0) / (K1 - K0));
      if (old !== m) { o.on.set(f.id, m); e.emit('on', 's' + o.id + f.id, m, .62, e.c.snd, br); o.last = { m, t: e.now }; const [X, Y] = e.P(o, x, y); e.fx(X, Y, .05 * e.k(o), tint(m), .6, 1); } else if (Math.abs(br - (f.b0 ?? br)) > .05 || f.b0 === undefined) { f.b0 = br; e.emit('bright', 's' + o.id + f.id, br); }
    }
    for (const id of o.on.keys()) if (!seen.has(id)) { o.on.delete(id); e.emit('off', 's' + o.id + id); }
  },
  quiet(o, e) { for (const id of o.on.keys()) e.emit('off', 's' + o.id + id); o.on.clear(); },
  live(g, o, e) {
    const n = this.n(e), w = 2 * KX / n, H = K1 - K0, on = new Set(o.on.values()), b = 12 * (+e.c.oct + 1), sc = e.c.keys === 'По гамме';
    for (let i = 0; i < n; i++) { const m = sc ? step(b + e.g.root, e.g.scale, i) : b + 12 * Math.floor(i / 7) + WH[i % 7], x = -KX + i * w, p = on.has(m), k = sc ? tint(m) : C.cy; neon(g, p ? tint(m) : k, p ? .009 : .006, B(x + .005, K0, w - .01, H - .004, [0, 0, .014, .014]), p ? tint(m, 62, .55) : 'rgba(10,16,42,.62)', p ? 1 : .75); txt(g, note(m), x + w / 2, K1 - .045, Math.min(.034, w * .26), p ? '#fff' : '#a9dcf2', 700); }
    if (!sc) for (let j = 0; j < n - 1; j++) if (BL[j % 7] !== undefined) { const m = b + 12 * Math.floor(j / 7) + BL[j % 7], p = on.has(m), x = -KX + (j + 1) * w - w * .29; neon(g, p ? tint(m) : C.pk, p ? .009 : .007, B(x, K0, w * .58, H * .58, [0, 0, .01, .01]), p ? tint(m, 58, .85) : '#0b0f2c'); }
    txt(g, e.c.snd, 0, -.28, .05, '#d8ccff', 700); const k = (o.amp = (o.amp || 0) + ((on.size ? 1 : 0) - (o.amp || 0)) * .2); g.beginPath(); for (let i = 0; i <= 60; i++) { const u = i / 60; g.lineTo(-.25 + u * .5, -.19 + .045 * k * Math.sin(u * 22 + e.now * 16) * Math.sin(u * Math.PI)); } g.strokeStyle = o.last ? tint(o.last.m) : '#4a6fb8'; g.lineWidth = .009; g.stroke();
  },
};

/* ---------- труба ---------- */
const PART = [60, 67, 72, 76, 79, 84], RY = (i, n) => .4 - i * .8 / (n - 1);
const trumpet = {
  name: 'Труба', say: 'Сведи большой и указательный пальцы, чтобы дуть. Выше рука — выше нота', w: 1.9, h: 1, s: .95,
  notes(e) { return e.c.mode === 'Настоящая' ? PART : Array.from({ length: 8 }, (_, i) => step(60 + e.g.root, e.g.scale, i)); },
  art() { },
  horn(g, v) {
    const Y = C.ye; neon(g, Y, .009, q => { q.moveTo(.3, -.095); q.bezierCurveTo(.44, -.1, .5, -.14, .575, -.25); q.lineTo(.575, .11); q.bezierCurveTo(.5, 0, .44, -.04, .3, -.045); }, DEEP); neon(g, Y, .009, O(.575, -.07, .05, .18), DEEP); neon(g, C.or, .005, O(.58, -.07, .03, .12), 0, .7);
    pipes(g, Y, [[.046, q => { q.moveTo(.22, .1); q.arc(.24, .015, .085, Math.PI / 2, -Math.PI / 2, true); q.lineTo(-.1, -.07); }], [.046, q => { q.moveTo(.22, .1); q.lineTo(-.24, .1); q.arc(-.24, .015, .085, Math.PI / 2, Math.PI * 1.5); q.lineTo(.32, -.07); }], [.028, L([-.5, .1], [-.2, .1])]]);
    neon(g, C.cy, .007, q => { L([-.5, .086], [-.6, .062], [-.6, .138], [-.5, .114])(q); q.closePath(); }, DEEP);
    for (let i = 0; i < 3; i++) { const x = -.09 + i * .09, d = v?.[i] ? .035 : 0, k = v?.[i] ? C.pk : C.cy; neon(g, k, .007, L([x, -.2 + d], [x, -.15])); neon(g, k, .007, B(x - .022, -.222 + d, .044, .02, .008), DEEP); neon(g, Y, .008, B(x - .034, -.15, .068, .31, .014), DEEP); neon(g, Y, .004, L([x - .03, -.108], [x + .03, -.108]), 0, .6); neon(g, Y, .004, L([x - .03, .115], [x + .03, .115]), 0, .6); }
  },
  init(o) { o.idx = 0; o.y0 = 0; },
  step(o, e) {
    let b = null; const val = [false, false, false];
    for (const t of e.T) if (t.down && !t.busy) { const [x, y] = e.L(o, t.rx, t.ry); if (Math.abs(x) < 1.02 && Math.abs(y) < .62) { b = { x, y, t }; break; } }
    const N = this.notes(e), n = N.length, real = e.c.mode === 'Настоящая'; if (real) for (const t of e.T) if (!t.down && t !== b?.t) [8, 12, 16].forEach((q, i) => { if (!t.ext[q]) val[i] = true; });
    o.val = real ? val : null; if (b) { const u = (.4 - b.y) / .8 * (n - 1); if (!o.b || Math.abs(u - o.idx) > .64) o.idx = cl(Math.round(u), 0, n - 1); }
    const m = N[o.idx] - (real ? val[0] * 2 + val[1] * 1 + val[2] * 3 : 0), vol = b ? cl(.66 + b.x * .22, .4, .9) : 0; o.b = b;
    if (b ? m !== o.m || !o.vol || Math.abs(vol - o.vol) > .05 || e.c.mute !== o.mt : o.vol) { e.emit('sing', 't' + o.id, 'trumpet', hz(m), vol, { mute: e.c.mute }); if (b && m !== o.m) { const [X, Y] = e.P(o, .55, RY(o.idx, n) - .07); e.fx(X, Y, .1 * e.k(o), tint(m), .7, 1); } o.m = m; o.vol = vol; o.mt = e.c.mute; }
  },
  quiet(o, e) { if (o.vol) e.emit('sing', 't' + o.id, 'trumpet', 440, 0); o.vol = 0; o.b = null; },
  live(g, o, e) {
    const N = this.notes(e), n = N.length; for (let i = 0; i < n; i++) { const y = RY(i, n), on = o.b && o.idx === i; g.save(); g.setLineDash(on ? [] : [.012, .018]); line(g, tint(N[i], 70, on ? 1 : .5), on ? .01 : .0045, [-.78, y], [.92, y]); g.restore(); const h = Math.min(.1, .66 / n); neon(g, tint(N[i]), .006, B(-.95, y - h * .44, .165, h * .88, .014), on ? tint(N[i], 62, .55) : 'rgba(8,12,34,.8)', on ? 1 : .7); txt(g, note(N[i]), -.8675, y, h * .56, '#fff', 700); }
    const ty = o.b ? cl(o.b.y, -.42, .42) : 0; o.y0 += (ty - o.y0) * .35; const tx = o.b ? cl(o.b.x, -.35, .3) : .05; o.x0 = (o.x0 ?? .05) + (tx - (o.x0 ?? .05)) * .35; const pu = o.vol ? 1 + Math.sin(e.now * 30) * .004 : 1;
    g.save(); g.translate(o.x0, o.y0); g.rotate(-.05 - (o.vol ? .05 : 0)); g.scale(pu, pu); this.horn(g, o.val); if (e.c.mute) neon(g, C.pk, .007, q => { L([.57, -.15], [.68, -.12], [.68, -.02], [.57, .01])(q); q.closePath(); }, DEEP);
    if (o.vol) { for (let i = 0; i < 4; i++) { const u = (e.now * 2.2 + i / 4) % 1; g.beginPath(); g.arc(.5, -.07, .14 + u * .3, -.55, .55); g.strokeStyle = tint(o.m || 60, 68, (1 - u) * .8); g.lineWidth = .008 * (1 - u) + .003; g.stroke(); } } g.restore();
  },
};

/* ---------- арфа ---------- */
const HN = 15, HX = i => -.4 + i * .061, HT = u => -.47 + .17 * Math.sin(Math.PI * Math.min(1, u * 1.15)), HB = u => .5 - .44 * u;
const harp = {
  name: 'Арфа', say: 'Проводи по струнам всеми пальцами', w: 1.3, h: 1.28, s: .86,
  m: (e, i) => step(48 + e.g.root, e.g.scale, i),
  art(g) {
    pipes(g, C.vi, [[.12, q => { q.moveTo(-.44, .575); q.quadraticCurveTo(.2, .4, .5, .08); q.quadraticCurveTo(.6, -.06, .57, -.34); }], [.084, q => { q.moveTo(-.5, -.53); q.bezierCurveTo(-.3, -.56, -.2, -.33, .1, -.34); q.bezierCurveTo(.32, -.35, .42, -.5, .56, -.36); }], [.08, L([-.5, .55], [-.5, -.5])]]);
    neon(g, C.pk, .005, q => { q.moveTo(-.42, .55); q.quadraticCurveTo(.18, .38, .47, .07); }, 0, .7); neon(g, C.pk, .005, q => { q.moveTo(-.44, -.51); q.bezierCurveTo(-.28, -.53, -.2, -.33, .1, -.34); q.bezierCurveTo(.32, -.35, .42, -.47, .52, -.39); }, 0, .7); for (let i = 0; i < 12; i++) neon(g, C.vi, .004, L([-.53, .48 - i * .08], [-.47, .45 - i * .08]), 0, .6);
    neon(g, C.ye, .008, O(-.5, -.57, .065, .055), DEEP); neon(g, C.ye, .008, B(-.6, .55, .32, .07, .03), DEEP); for (let i = 0; i < HN; i++) neon(g, C.ye, .004, O(HX(i), HT(i / (HN - 1)) - .005, .008), DEEP);
  },
  init(o) { o.v = []; },
  pluck(o, e, i, v, at) { const m = this.m(e, i); e.emit('pluck', 'h' + o.id + i, m, v, 'harp', at); o.v[i] = { t: e.now, a: .01 + .014 * v, m }; const u = i / (HN - 1), [X, Y] = e.P(o, HX(i), (HT(u) + HB(u)) / 2); e.fx(X, Y, .035 * e.k(o), tint(m), v * .7, 1); },
  step(o, e) {
    for (const f of e.F) { const [x, y] = e.L(o, f.x, f.y), [px, py] = e.L(o, f.px, f.py); 
      for (let i = 0; i < HN; i++) { const X = HX(i); if ((px < X) === (x < X)) continue; const t = (X - px) / (x - px), yy = py + (y - py) * t, u = i / (HN - 1); if (yy > HT(u) && yy < HB(u) && e.now - (o.v[i]?.t || 0) > .1) this.pluck(o, e, i, cl(.3 + Math.abs(f.vx) / o.s * .2, .3, .95), e.at(t)); } }
  },
  live(g, o, e) { for (let i = 0; i < HN; i++) { const u = i / (HN - 1), m = this.m(e, i); wire(g, HX(i), HT(u), HX(i), HB(u), .0064 - u * .0024, tint(m, 72), o.v[i], e.now, tint(m)); } },
};

/* ---------- терменвокс ---------- */
const AX = .72;
const theremin = {
  name: 'Терменвокс', say: 'Ближе к антенне справа — выше нота. Выше рука — громче. Касаться ничего не нужно', w: 1.84, h: 1.2, s: .92,
  art(g) {
    neon(g, C.mi, .01, B(-.61, .325, 1.44, .2, .026), INKY); neon(g, C.mi, .004, L([-.58, .5], [.8, .5]), 0, .5); neon(g, C.vi, .006, B(-.2, .365, .5, .12, .012), DEEP); for (let i = 0; i < 4; i++) { const x = -.12 + i * .113; neon(g, [C.pk, C.ye, C.cy, C.mi][i], .006, O(x, .425, .032)); neon(g, '#fff', .005, L([x, .425], [x + .018, .404])); }
    pipes(g, C.cy, [[.022, L([AX, -.5], [AX, .31])], [.022, q => { q.moveTo(-.62, .42); q.lineTo(-.7, .42); q.bezierCurveTo(-.95, .42, -.95, .26, -.76, .26); q.bezierCurveTo(-.58, .26, -.58, .35, -.68, .35); }]]); neon(g, C.cy, .007, O(AX, -.53, .022), DEEP); neon(g, C.cy, .006, B(AX - .035, .3, .07, .03, .008), DEEP);
  },
  init(o) { },
  step(o, e) {
    const inB = (x, y) => x > -.95 && x < AX + .08 && y > -.6 && y < .34, H = []; for (const f of e.F) if (f.tip === 8) { const [x, y] = e.L(o, f.x, f.y); if (inB(x, y)) H.push([x, y]); } H.sort((a, b) => b[0] - a[0]);
    const p = H[0]; if (!p) return this.quiet(o, e);
    const u = cl((p[0] + .85) / (AX + .8)), v = cl((.32 - (H[1] || p)[1]) / .75), base = 48 + e.g.root; let m = base + u * 31; if (e.c.mode === 'По нотам') { let b = base, d = 99; for (let i = 0; i < 24; i++) { const q = step(base, e.g.scale, i); const k = Math.abs(q - m) - (q === o.m ? .35 : 0); if (k < d) { d = k; b = q; } } m = b; }
    const vol = v * v * .85; o.pt = [p, H[1]]; if (!o.vol || Math.abs(m - o.m) > .03 || Math.abs(vol - o.vol) > .012) { o.m = m; o.vol = Math.max(.002, vol); e.emit('sing', 'w' + o.id, 'theremin', hz(m), o.vol, { glide: e.c.mode === 'По нотам' ? .045 : .03 }); }
  },
  quiet(o, e) { if (o.vol) e.emit('sing', 'w' + o.id, 'theremin', hz(o.m || 60), 0); o.vol = 0; o.pt = null; },
  live(g, o, e) {
    const on = o.vol > 0, c = on ? tint(Math.round(o.m)) : C.mi; g.save(); for (let i = 1; i < 9; i++) { const x = AX - i * .19, w = on ? .035 * Math.sin(e.now * (8 + o.m * .25) - i * .9) * (.3 + o.vol) : .006 * Math.sin(e.now * 1.4 - i * .7); g.beginPath(); for (let j = 0; j <= 20; j++) { const y = -.5 + j * .04; g.lineTo(x + w * Math.sin(j * .55 + i) - .05 * Math.cos((y + .1) * 2.4), y); } g.strokeStyle = c; g.globalAlpha = (on ? .75 : .5) * (1 - i / 10.5); g.lineWidth = on ? .008 : .004; g.stroke(); } g.globalAlpha = 1;
    if (o.pt) for (const p of o.pt) if (p) { neon(g, c, .005, O(p[0], p[1], .035)); line(g, c, .004, p, [AX, p[1]]); } g.restore(); if (on) { neon(g, c, .006, B(-.14, -.57, .28, .1, .018), 'rgba(8,12,34,.8)'); txt(g, note(Math.round(o.m)), 0, -.52, .056, '#fff', 700); }
  },
};

export const INS = { synth, guitar, drums: drum, trumpet, harp, theremin };
export const ORDER = ['synth', 'guitar', 'drums', 'trumpet', 'harp', 'theremin'];
export const CFG = {
  synth: { snd: ['Звук', ['Мягкий', 'Яркий', 'Пианино', 'Орган', '8 бит'], 'Пианино'], keys: ['Клавиши', ['Пианино', 'По гамме'], 'Пианино'], oct: ['Октава', ['2', '3', '4', '5'], '4'], fing: ['Чем играть', ['Указательный', 'Все пальцы'], 'Указательный'] },
  guitar: { snd: ['Звук', ['Акустика', 'Нейлон', 'Электро'], 'Акустика'], set: ['Аккорды', Object.keys(SETS), 'Поп'] },
  drums: { kit: ['Звук', ['Акустические', 'Электронные'], 'Акустические'], stick: ['Чем бить', ['Палочки', 'Пальцы'], 'Палочки'] },
  trumpet: { mode: ['Как играть', ['Простая', 'Настоящая'], 'Простая'], mute: ['Сурдина', [false, true], false] },
  harp: {},
  theremin: { mode: ['Высота', ['Плавно', 'По нотам'], 'По нотам'] },
};
export const size = o => { const d = INS[o.t]; return d.size ? d.size(o) : [d.w, d.h]; };
