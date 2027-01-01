// Инструменты: как выглядят, как на них играют. Размеры — в долях сцены, {x, y} — центр.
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
const lg = (g, x0, y0, x1, y1, ...s) => { const q = g.createLinearGradient(x0, y0, x1, y1); s.forEach((c, i) => q.addColorStop(Array.isArray(c) ? c[0] : i / (s.length - 1), Array.isArray(c) ? c[1] : c)); return q; };
const rg = (g, x, y, r, ...s) => { const q = g.createRadialGradient(x, y, 0, x, y, r); s.forEach((c, i) => q.addColorStop(Array.isArray(c) ? c[0] : i / (s.length - 1), Array.isArray(c) ? c[1] : c)); return q; };
const rr = (g, x, y, w, h, r, f) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (f) { g.fillStyle = f; g.fill(); } };
const el = (g, x, y, a, b, f) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, T2); if (f) { g.fillStyle = f; g.fill(); } };
const line = (g, c, w, ...p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
const txt = (g, s, x, y, h, c = '#fff', w = 800) => { g.save(); g.translate(x, y); g.scale(h / 20, h / 20); g.font = `${w} 20px Onest,"Segoe UI",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); };
const tube = (g, w, path) => { g.lineCap = g.lineJoin = 'round'; for (const [k, c, d] of [[1, '#7a4a12', 0], [.82, '#d99a2b', 0], [.5, '#ffd777', -.1], [.16, '#fff6d8', -.2]]) { g.save(); g.translate(0, d * w); g.beginPath(); path(g); g.strokeStyle = c; g.lineWidth = w * k; g.stroke(); g.restore(); } };
// струна, которая дрожит после щипка
function wire(g, x0, y0, x1, y1, w, base, v, now, col) {
  const age = v ? now - v.t : 9, a = age < 2.4 ? v.a * Math.exp(-age * 2.6) : 0, L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
  const path = k => { g.beginPath(); g.moveTo(x0, y0); if (a > .0006) { for (let i = 1; i < 24; i++) { const u = i / 24, d = a * k * (Math.sin(Math.PI * u) * Math.sin(age * 95) + .3 * Math.sin(2 * Math.PI * u) * Math.sin(age * 151)); g.lineTo(x0 + (x1 - x0) * u + nx * d, y0 + (y1 - y0) * u + ny * d); } } g.lineTo(x1, y1); };
  path(1); g.strokeStyle = 'rgba(8,16,40,.5)'; g.lineWidth = w * 2.2; g.stroke(); g.strokeStyle = base; g.lineWidth = w; g.stroke();
  if (a > .0006) { const q = cl(a * 60); g.save(); g.globalCompositeOperation = 'lighter'; for (const [k, lw, al] of [[1, 7, .16], [-1, 3.4, .3], [1, 1.5, .9]]) { path(k); g.strokeStyle = col; g.globalAlpha = al * q; g.lineWidth = w * lw; g.stroke(); } g.restore(); }
}

/* ---------- гитара ---------- */
const GX = [-.9, .14], SY = i => -.1375 + i * .055;
function bodyPath(g) { const t = [[.07, -.24, .15, -.285, .25, -.28], [.35, -.275, .38, -.212, .46, -.212], [.55, -.212, .6, -.38, .76, -.375], [.93, -.37, 1.03, -.2, 1.03, 0]]; g.beginPath(); g.moveTo(.055, -.1); t.forEach(c => g.bezierCurveTo(...c)); g.bezierCurveTo(1.03, .2, .93, .37, .76, .375); g.bezierCurveTo(.6, .38, .55, .212, .46, .212); g.bezierCurveTo(.38, .212, .35, .275, .25, .28); g.bezierCurveTo(.15, .285, .07, .24, .055, .1); g.closePath(); }
const guitar = {
  name: 'Гитара', say: 'Одна рука выбирает аккорд на грифе, другая проводит по струнам', w: 2.16, h: .84, s: .9,
  art(g, o, c) {
    const E = c.snd === 'Электро';
    bodyPath(g); g.fillStyle = E ? rg(g, .55, -.12, .62, '#ff8f7a', '#e8412f', '#8d1414') : rg(g, .52, -.06, .58, '#ffdc9a', '#eea94f', '#a4561b'); g.fill();
    g.save(); g.clip(); if (!E) for (let i = -38; i < 39; i++) line(g, `rgba(122,62,16,${i % 3 ? .07 : .14})`, .003, [0, i * .01], [1.1, i * .01 + Math.sin(i) * .004]);
    bodyPath(g); g.strokeStyle = 'rgba(40,10,0,.34)'; g.lineWidth = .09; g.stroke(); bodyPath(g); g.strokeStyle = E ? '#fff3e2' : '#fff0cf'; g.lineWidth = .022; g.stroke(); g.restore(); bodyPath(g); g.strokeStyle = '#4d230b'; g.lineWidth = .008; g.stroke();
    if (E) { for (const x of [.3, .56]) { rr(g, x, -.19, .075, .38, .02, '#161c2b'); for (let i = 0; i < 6; i++) el(g, x + .0375, SY(i), .011, .011, '#c9d1de'); } for (const [x, y] of [[.72, .27], [.84, .2]]) { el(g, x, y, .034, .034, '#1b2334'); line(g, '#fff', .006, [x, y], [x + .02, y - .02]); } }
    else { el(g, .345, 0, .135, .135, '#6b3410'); el(g, .345, 0, .126, .126, '#f3cf8d'); el(g, .345, 0, .116, .116, '#8a4a1b'); el(g, .345, 0, .105, .105, rg(g, .36, .03, .11, '#2c1306', '#120602')); g.beginPath(); g.moveTo(.4, .15); g.bezierCurveTo(.5, .13, .6, .17, .6, .25); g.bezierCurveTo(.56, .3, .47, .24, .38, .205); g.closePath(); g.fillStyle = 'rgba(70,24,8,.82)'; g.fill(); }
    rr(g, .76, -.18, .055, .36, .018, E ? '#aeb8c8' : '#3a1a0a'); rr(g, .775, -.155, .012, .31, .004, '#fff3da');
    rr(g, -.93, -.168, E ? 1.2 : 1.16, .336, .012, lg(g, 0, -.17, 0, .17, '#5b3320', '#3b1d10', '#25110a')); g.fillStyle = '#f5ead2'; g.fillRect(-.93, -.168, .014, .336);
    for (let i = 1; i < 7; i++) { const x = GX[0] + i * (GX[1] - GX[0]) / 6; g.fillStyle = lg(g, x - .006, 0, x + .006, 0, '#7f8894', '#f4f7fb', '#8b95a2'); g.fillRect(x - .005, -.168, .01, .336); } for (const i of [2, 4]) el(g, GX[0] + (i + .5) * .1733, 0, .013, .013, '#efe3c8');
    g.beginPath(); g.moveTo(-.925, -.15); g.lineTo(-1.07, -.2); g.lineTo(-1.06, .2); g.lineTo(-.925, .15); g.closePath(); g.fillStyle = lg(g, 0, -.2, 0, .2, '#a65d25', '#6b3312'); g.fill();
    for (let i = 0; i < 3; i++) for (const q of [-1, 1]) { const x = -.965 - i * .035; rr(g, x - .011, q > 0 ? .185 : -.225, .022, .04, .008, '#e9dfcb'); el(g, x, q * .12, .009, .009, '#dfe5ec'); }
  },
  init(o) { o.ch ??= 0; o.v = []; },
  shape(o, c) { return CH[SETS[c.set][o.ch]]; },
  pluck(o, e, i, vel, at) { const f = this.shape(o, e.c)[i]; if (f === 'x') return; const m = OPEN[i] + +f; e.emit('pluck', 'g' + i, m, vel, e.c.snd, at); o.v[i] = { t: e.now, a: .012 + .018 * vel, m }; o.glow = e.now; },
  step(o, e) {
    for (const f of e.F) {
      if (!f.ptr && f.tip !== 8) continue; const [x, y] = e.L(o, f.x, f.y), [px, py] = e.L(o, f.px, f.py);
      if (x > -1.02 && x < GX[1] && Math.abs(y) < .33 && (!f.ptr || f.fresh || px < GX[1])) { const z = cl(Math.floor((x - GX[0]) / .1733), 0, 5); if (z !== o.ch) { o.ch = z; o.pop = e.now; } continue; }
      if (f.fresh && f.ptr) { if (x > .16 && x < 1.02 && Math.abs(y) < .17) this.pluck(o, e, cl(Math.round((y + .1375) / .055), 0, 5), .7, 0); continue; }
      const hit = []; for (let i = 0; i < 6; i++) { const s = SY(i); if ((py < s) !== (y < s)) { const t = (s - py) / (y - py), xx = px + (x - px) * t; if (xx > .16 && xx < 1.02 && e.now - (o.v[i]?.t || 0) > .06) hit.push([i, t]); } }
      const v = cl(.34 + Math.abs(f.vy) / o.s * .16, .34, 1); for (const [i, t] of hit) this.pluck(o, e, i, v, e.at(t));
    }
  },
  live(g, o, e) {
    const set = SETS[e.c.set], sh = this.shape(o, e.c);
    set.forEach((n, i) => { const x = GX[0] + (i + .5) * .1733, on = i === o.ch; if (on) { g.fillStyle = 'rgba(255,111,94,.34)'; g.fillRect(x - .0837, -.168, .1673, .336); } const k = on ? 1 + .25 * Math.exp(-(e.now - (o.pop || 0)) * 9) : 1; rr(g, x - .077 * k, -.325, .154 * k, .125, .02, on ? '#ff6f5e' : 'rgba(14,32,72,.86)'); txt(g, n, x, -.26, n.length > 3 ? .05 : .078, on ? '#0b1633' : '#eef3ff'); });
    for (let i = 0; i < 6; i++) { const f = sh[i], fx = f === 'x' || f === '0' ? -.92 : GX[0] + (o.ch + .5) * .1733; wire(g, -.92, SY(i), fx, SY(i), .0045, '#aeb6c2'); wire(g, fx, SY(i), .782, SY(i), .008 - i * .0008, f === 'x' ? 'rgba(190,198,212,.35)' : i < 3 ? '#e2b46c' : '#eef2f8', o.v[i], e.now, tint(o.v[i]?.m || 0)); if (f !== 'x' && f !== '0') el(g, fx, SY(i), .017, .017, '#fff'); }
  },
  key(o, e, k, d) { if (!d) return; if (/^Digit[1-6]$/.test(k)) { o.ch = +k[5] - 1; o.pop = e.now; } if (k === 'Space' || k === 'ArrowDown') for (let i = 0; i < 6; i++) this.pluck(o, e, i, .8, e.at(0) + i * .012); if (k === 'ArrowUp') for (let i = 5; i >= 0; i--) this.pluck(o, e, i, .6, e.at(0) + (5 - i) * .01); },
};

/* ---------- барабаны: каждый — отдельный предмет ---------- */
export const KIT = { kick: [0, .25, .25], snare: [-.37, .25, .18], tom3: [.42, .25, .2], hat: [-.74, .1, .17], tom1: [-.175, -.13, .15], tom2: [.185, -.13, .165], crash: [-.56, -.27, .22], ride: [.68, -.17, .25] };
const DN = { kick: 'Бочка', snare: 'Малый', tom3: 'Напольный том', hat: 'Хай-хэт', tom1: 'Том 1', tom2: 'Том 2', crash: 'Крэш', ride: 'Райд' };
const CY = { hat: 1, crash: 1, ride: 1 };
const drum = {
  name: 'Барабаны', say: 'Взмахни рукой вниз, и палочка ударит', s: 1,
  size: o => { const r = KIT[o.k][2]; return o.k === 'kick' ? [r * 2.1, r * 2.1] : CY[o.k] ? [r * 2.1, r * 1.1] : [r * 2.1, r * 1.9]; },
  label: o => DN[o.k],
  art(g, o, c) {
    const r = KIT[o.k][2], el8 = c.kit === 'Электронные', A = el8 ? ['#20306b', '#4f6fe0', '#9db7ff', '#3a55c4', '#16224f'] : ['#5d0f12', '#d33a2f', '#ff9a86', '#c52c25', '#4a0b0f'], chrome = (x0, x1) => lg(g, x0, 0, x1, 0, '#5d6878', '#f5f8fc', '#8b97a8', '#ffffff', '#566072');
    if (o.k === 'kick') {
      el(g, 0, 0, r, r, lg(g, -r, -r, r, r, A[2], A[1], A[4])); el(g, 0, 0, r * .9, r * .9, chrome(-r, r)); el(g, 0, 0, r * .865, r * .865, rg(g, -r * .2, -r * .3, r * 1.3, '#fffdf7', '#e9e4d8', '#b9b3a6'));
      g.save(); g.scale(r, r); g.font = '800 .2px Unbounded,Onest,sans-serif'; g.scale(.01, .01); g.font = '800 20px Unbounded,Onest,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = A[1]; g.fillText('Airloom', 0, 2); g.restore();
      for (let i = 0; i < 8; i++) { const a = i * T2 / 8 + .39; g.save(); g.rotate(a); rr(g, r * .84, -.014, r * .17, .028, .008, chrome(r * .84, r)); g.restore(); } return;
    }
    if (CY[o.k]) {
      const q = .24, disc = (y, R) => { el(g, 0, y + .012, R, R * q, '#5b3a0c'); el(g, 0, y, R, R * q, lg(g, -R, 0, R, 0, '#a8741d', '#ffe9a6', '#c98f2c', '#fff2c4', '#d6a03a', '#8e5d14')); g.lineWidth = .0016; for (let i = 3; i < 15; i++) { g.beginPath(); g.ellipse(0, y, R * i / 15, R * q * i / 15, 0, 0, T2); g.strokeStyle = i % 2 ? 'rgba(96,58,8,.3)' : 'rgba(255,246,208,.3)'; g.stroke(); } el(g, 0, y - R * .035, R * .2, R * .075, rg(g, -R * .05, y - R * .07, R * .2, '#fff5cf', '#dca63c', '#9a6818')); };
      line(g, lg(g, -.012, 0, .012, 0, '#6b7686', '#f4f7fb', '#6b7686'), .018, [0, 0], [0, r * .52]); if (o.k === 'hat') disc(.05, r * .98); disc(0, r); rr(g, -.009, -r * .16, .018, r * .12, .005, chrome(-.009, .009)); return;
    }
    const q = .36, h = o.k === 'snare' ? r * .62 : r * 1.02, side = f => { g.beginPath(); g.moveTo(-r, 0); g.lineTo(-r, h); g.ellipse(0, h, r, r * q, 0, Math.PI, 0, true); g.lineTo(r, 0); g.closePath(); g.fillStyle = f; g.fill(); };
    side(o.k === 'snare' ? lg(g, -r, 0, r, 0, '#657183', '#eef3f8', '#98a4b5', '#ffffff', '#8995a7', '#4f5a6b') : lg(g, -r, 0, r, 0, A[4], A[1], A[2], A[3], A[0])); g.save(); side('rgba(0,0,0,0)'); g.clip(); g.fillStyle = lg(g, 0, 0, 0, h + r * q, 'rgba(0,0,0,.0)', 'rgba(0,0,0,.0)', 'rgba(5,8,24,.45)'); g.fillRect(-r, 0, r * 2, h * 2); g.restore();
    const hoop = (y, w) => { g.beginPath(); g.ellipse(0, y, r * 1.015, r * q * 1.02, 0, 0, Math.PI); g.strokeStyle = chrome(-r, r); g.lineWidth = w; g.stroke(); }; hoop(h - .004, .016);
    for (let i = 0; i < 5; i++) { const a = Math.PI * (.12 + i * .19), x = r * Math.cos(a), y = r * q * Math.sin(a); rr(g, x - .009, y + h * .28, .018, h * .34, .006, chrome(x - .009, x + .009)); line(g, '#dfe6ee', .005, [x, y], [x, y + h * .4]); }
    el(g, 0, 0, r * 1.02, r * q * 1.04, chrome(-r, r)); el(g, 0, .004, r * .965, r * q * .95, '#6b655b'); el(g, 0, 0, r * .955, r * q * .93, rg(g, -r * .2, -r * .1, r * 1.1, '#fffdf8', '#efe9dd', '#c9c2b4')); hoop(.016, .015);
  },
  init(o) { o.st = {}; },
  inside(o, x, y, m = 1) { const r = KIT[o.k][2] * m; return o.k === 'kick' ? x * x + y * y < r * r : (x / r) ** 2 + (y / (r * (CY[o.k] ? .36 : .46))) ** 2 < 1; },
  hit(o, e, v, at, x = 0) { e.emit('drum', o.k, v, e.c.kit, at); o.hit = { t: e.now, v, d: x < 0 ? -1 : 1 }; const [X, Y] = e.P(o, 0, 0); e.fx(X, Y, KIT[o.k][2] * e.k(o), CY[o.k] ? '#ffe08a' : '#ffffff', v, o.k === 'kick' ? 1 : CY[o.k] ? .3 : .4); },
  step(o, e) {
    for (const f of e.F) if (f.ptr && f.fresh) { const [x, y] = e.L(o, f.x, f.y); if (this.inside(o, x, y, 1.1) && e.top(o, f)) this.hit(o, e, .85, 0, x); }
    for (const s of e.sticks) { // палочка: удар — это движение вниз через поверхность
      const a = e.L(o, s.px, s.py), b = e.L(o, s.x + s.vx * e.U * .028, s.y + s.vy * e.U * .028), st = o.st[s.id] ||= { on: true };
      const vy = s.vy; if (!st.on && (vy < -.12 || !this.inside(o, ...e.L(o, s.x, s.y), 1.25)) && e.now - st.t > .07) st.on = true;
      if (!st.on || vy < .55 || vy < Math.abs(s.vx) * .45) continue;
      for (let i = 0; i <= 8; i++) { const x = a[0] + (b[0] - a[0]) * i / 8, y = a[1] + (b[1] - a[1]) * i / 8; if (this.inside(o, x, y)) { if (e.claim(s, o)) { st.on = false; st.t = e.now; this.hit(o, e, cl(.3 + (vy - .55) * .2, .3, 1), 0, x); } break; } }
    }
  },
  sway(o, e) { if (!o.hit) return [0, 0]; const t = e.now - o.hit.t; if (t > 1.6) return [0, 0]; return CY[o.k] ? [Math.sin(t * 15) * Math.exp(-t * 2.6) * .17 * o.hit.v * o.hit.d, 0] : [0, .014 * o.hit.v * Math.exp(-t * 22)]; },
  live(g, o, e) { const t = o.hit ? e.now - o.hit.t : 9; if (t < .35) { const r = KIT[o.k][2], a = Math.exp(-t * 12) * o.hit.v; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * .8; const q = o.k === 'kick' ? .865 : CY[o.k] ? .24 : .34, rx = o.k === 'kick' ? r * .865 : r * .95; el(g, 0, 0, rx, o.k === 'kick' ? rx : r * q, CY[o.k] ? '#ffb52e' : '#ff8a6b'); g.restore(); } },
};
const DK = { Space: 'kick', KeyX: 'kick', KeyS: 'snare', KeyD: 'hat', KeyF: 'tom1', KeyG: 'tom2', KeyH: 'tom3', KeyJ: 'crash', KeyK: 'ride' };
drum.key = (o, e, k, d) => { if (d && DK[k] === o.k) drum.hit(o, e, .85, 0); };

/* ---------- синтезатор ---------- */
const BL = { 0: 1, 1: 3, 3: 6, 4: 8, 5: 10 }, WH = [0, 2, 4, 5, 7, 9, 11], KX = .9, K0 = -.03, K1 = .36;
const synth = {
  name: 'Синтезатор', say: 'Поднеси палец к клавише: звучит, пока палец на ней. Выше палец — ярче звук', w: 1.96, h: .76, s: .95,
  n: (e) => e.c.keys === 'По гамме' ? (e.small ? 7 : 11) : e.small ? 8 : 12,
  at(o, e, x, y) { if (Math.abs(x) >= KX || y < K0 || y > K1 + .03) return null; const n = this.n(e), w = 2 * KX / n, b = 12 * (+e.c.oct + 1); if (e.c.keys === 'По гамме') return step(b + e.g.root, e.g.scale, Math.floor((x + KX) / w)); if (y < K0 + (K1 - K0) * .58) { const j = Math.round((x + KX) / w) - 1; if (j >= 0 && j < n - 1 && BL[j % 7] !== undefined && Math.abs(x + KX - (j + 1) * w) < w * .31) return b + 12 * Math.floor(j / 7) + BL[j % 7]; } const i = Math.floor((x + KX) / w); return b + 12 * Math.floor(i / 7) + WH[i % 7]; },
  art(g, o, c) {
    rr(g, -.98, -.36, 1.96, .76, .035, '#3a1608'); rr(g, -.94, -.37, 1.88, .78, .02, lg(g, 0, -.37, 0, .41, '#ff8570', '#e9503f', '#a92a22')); rr(g, -.93, -.355, 1.86, .29, .015, lg(g, 0, -.355, 0, -.06, '#22335f', '#15224a'));
    for (const x of [-.975, .937]) rr(g, x, -.355, .038, .75, .012, lg(g, x, 0, x + .038, 0, '#6b3312', '#b7702f', '#5b2a0e'));
    rr(g, -.29, -.325, .58, .215, .014, '#071026'); for (let i = 0; i < 6; i++) { const x = (i < 3 ? -.85 : .45) + (i % 3) * .2; el(g, x, -.225, .052, .052, '#0a1330'); el(g, x, -.23, .044, .044, rg(g, x - .015, -.25, .06, '#f4f7ff', '#aab6d4', '#5e6c94')); const a = -2.2 + ((i * 37) % 11) * .42; line(g, '#ff6f5e', .01, [x + .012 * Math.sin(a), -.23 - .012 * Math.cos(a)], [x + .038 * Math.sin(a), -.23 - .038 * Math.cos(a)]); for (let j = 0; j < 7; j++) { const b = -2.3 + j * .767; el(g, x + .066 * Math.sin(b), -.23 - .066 * Math.cos(b), .0035, .0035, '#8ea0cf'); } }
    rr(g, -KX - .012, K0 - .012, 2 * KX + .024, K1 - K0 + .024, .008, '#0a0f1e');
  },
  init(o) { o.on = new Map(); o.hist = []; },
  step(o, e) {
    const seen = new Set();
    for (const f of e.F) {
      if (!f.ptr && !(f.tip === 8 || (e.c.fing === 'Все пальцы' && f.tip !== 4))) continue; if (!f.ptr && !f.ext) continue;
      const [x, y] = e.L(o, f.x, f.y), m = e.top(o, f) ? this.at(o, e, x, y) : null; if (m === null) continue; seen.add(f.id); const old = o.on.get(f.id), br = cl(1 - (y - K0) / (K1 - K0));
      if (old !== m) { o.on.set(f.id, m); e.emit('on', 's' + o.id + f.id, m, .62, e.c.snd, br); o.last = { m, t: e.now }; const [X, Y] = e.P(o, x, y); e.fx(X, Y, .05 * e.k(o), tint(m), .6, 1); } else if (Math.abs(br - (f.b0 ?? br)) > .05 || f.b0 === undefined) { f.b0 = br; e.emit('bright', 's' + o.id + f.id, br); }
    }
    for (const id of o.on.keys()) if (!seen.has(id) && !String(id).startsWith('k:')) { o.on.delete(id); e.emit('off', 's' + o.id + id); }
  },
  quiet(o, e) { for (const id of o.on.keys()) e.emit('off', 's' + o.id + id); o.on.clear(); },
  live(g, o, e) {
    const n = this.n(e), w = 2 * KX / n, H = K1 - K0, on = new Set(o.on.values()), b = 12 * (+e.c.oct + 1), sc = e.c.keys === 'По гамме';
    for (let i = 0; i < n; i++) { const m = sc ? step(b + e.g.root, e.g.scale, i) : b + 12 * Math.floor(i / 7) + WH[i % 7], x = -KX + i * w, p = on.has(m), d = p ? .01 : 0; rr(g, x + .003, K0, w - .006, H - .004 + d, [0, 0, .012, .012], p ? lg(g, 0, K0, 0, K1, '#fff', tint(m, 74)) : sc ? lg(g, 0, K0, 0, K1, '#fffdf8', tint(m, 86)) : lg(g, 0, K0, 0, K1, '#d9d4c8', '#fffdf8', '#fffdf8')); if (!p) { g.fillStyle = 'rgba(40,40,70,.2)'; g.fillRect(x + .003, K1 - .014, w - .006, .008); } txt(g, note(m), x + w / 2, K1 - .045, Math.min(.034, w * .26), p ? '#0b1633' : '#66708c', 700); }
    if (!sc) for (let j = 0; j < n - 1; j++) if (BL[j % 7] !== undefined) { const m = b + 12 * Math.floor(j / 7) + BL[j % 7], p = on.has(m), x = -KX + (j + 1) * w - w * .29; rr(g, x, K0, w * .58, H * .58 + (p ? .008 : 0), [0, 0, .01, .01], p ? tint(m, 60) : '#0c1020'); if (!p) rr(g, x + w * .06, K0, w * .46, H * .52, [0, 0, .008, .008], lg(g, 0, K0, 0, K0 + H * .55, '#2b3350', '#1a2038')); }
    o.hist.push(on.size ? 1 : 0); if (o.hist.length > 60) o.hist.shift(); txt(g, e.c.snd, 0, -.28, .05, '#8fb4ff', 700); const k = (o.amp = (o.amp || 0) + ((on.size ? 1 : 0) - (o.amp || 0)) * .2); g.beginPath(); for (let i = 0; i <= 60; i++) { const u = i / 60; g.lineTo(-.25 + u * .5, -.19 + .045 * k * Math.sin(u * 22 + e.now * 16) * Math.sin(u * Math.PI)); } g.strokeStyle = o.last ? tint(o.last.m) : '#4a6fb8'; g.lineWidth = .009; g.stroke();
  },
  key(o, e, k, d) { const i = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP'].indexOf(k); if (i < 0) return; const id = 'k:' + k, b = 12 * (+e.c.oct + 1); if (d) { const m = b + i; o.on.set(id, m); o.last = { m, t: e.now }; e.emit('on', 's' + o.id + id, m, .62, e.c.snd, .5); } else if (o.on.delete(id)) e.emit('off', 's' + o.id + id); },
};

/* ---------- труба ---------- */
const PART = [60, 67, 72, 76, 79, 84], RY = (i, n) => .4 - i * .8 / (n - 1);
const trumpet = {
  name: 'Труба', say: 'Сведи большой и указательный пальцы, чтобы дуть. Выше рука — выше нота', w: 1.9, h: 1, s: .95,
  notes(e) { return e.c.mode === 'Настоящая' ? PART : Array.from({ length: 8 }, (_, i) => step(60 + e.g.root, e.g.scale, i)); },
  art() { },
  horn(g, v) {
    g.beginPath(); g.moveTo(.3, -.1); g.bezierCurveTo(.44, -.105, .5, -.14, .575, -.25); g.lineTo(.575, .11); g.bezierCurveTo(.5, 0, .44, -.035, .3, -.04); g.closePath(); g.fillStyle = lg(g, 0, -.25, 0, .11, '#8a5816', '#ffe79c', '#e3a634', '#b87a1f', '#6f430f'); g.fill(); el(g, .575, -.07, .05, .18, lg(g, .53, 0, .62, 0, '#5a3409', '#b57a22')); el(g, .582, -.07, .04, .163, rg(g, .57, -.07, .15, '#2a1503', '#7a4a12', '#d99a2b')); g.beginPath(); g.ellipse(.575, -.07, .05, .18, 0, 0, T2); g.strokeStyle = '#fff0bd'; g.lineWidth = .007; g.stroke();
    tube(g, .046, q => { q.moveTo(.22, .1); q.arc(.24, .015, .085, Math.PI / 2, -Math.PI / 2, true); q.lineTo(-.1, -.07); }); tube(g, .046, q => { q.moveTo(.22, .1); q.lineTo(-.24, .1); q.arc(-.24, .015, .085, Math.PI / 2, Math.PI * 1.5); q.lineTo(-.1, -.07); }); tube(g, .046, q => { q.moveTo(-.1, -.07); q.lineTo(.34, -.07); }); tube(g, .03, q => { q.moveTo(-.52, .1); q.lineTo(-.2, .1); });
    g.beginPath(); g.moveTo(-.5, .088); g.lineTo(-.6, .062); g.lineTo(-.6, .138); g.lineTo(-.5, .112); g.closePath(); g.fillStyle = lg(g, 0, .06, 0, .14, '#8b97a8', '#fff', '#7d8898'); g.fill();
    for (let i = 0; i < 3; i++) { const x = -.09 + i * .09, d = v?.[i] ? .035 : 0; rr(g, x - .006, -.2 + d, .012, .08, .003, '#dfe6ee'); rr(g, x - .024, -.222 + d, .048, .024, .01, lg(g, x - .024, 0, x + .024, 0, '#aeb8c6', '#fff', '#8c98a8')); rr(g, x - .036, -.15, .072, .31, .014, lg(g, x - .036, 0, x + .036, 0, '#7a4a12', '#ffe08a', '#e0a233', '#fff0bd', '#8a5816')); g.fillStyle = 'rgba(90,50,8,.5)'; g.fillRect(x - .036, -.11, .072, .006); g.fillRect(x - .036, .11, .072, .006); }
  },
  init(o) { o.idx = 0; o.y0 = 0; },
  step(o, e) {
    let b = null, val = e.valves.slice();
    for (const t of e.T) if (t.down && !t.busy) { const [x, y] = e.L(o, t.rx, t.ry); if (Math.abs(x) < 1.02 && Math.abs(y) < .62) { b = { x, y, t }; break; } }
    if (!b) for (const f of e.F) if (f.ptr && e.top(o, f)) { const [x, y] = e.L(o, f.x, f.y); if (Math.abs(x) < .95 && Math.abs(y) < .52) { b = { x, y }; break; } }
    const N = this.notes(e), n = N.length, real = e.c.mode === 'Настоящая'; if (real) for (const t of e.T) if (!t.down && t !== b?.t) [8, 12, 16].forEach((q, i) => { if (!t.ext[q]) val[i] = true; });
    o.val = real ? val : null; if (b) { const u = (.4 - b.y) / .8 * (n - 1); if (!o.b || Math.abs(u - o.idx) > .64) o.idx = cl(Math.round(u), 0, n - 1); }
    if (o.kx !== undefined && !b) { b = { x: 0, y: RY(o.kx, n) }; o.idx = Math.min(o.kx, n - 1); }
    const m = N[o.idx] - (real ? val[0] * 2 + val[1] * 1 + val[2] * 3 : 0), vol = b ? cl(.66 + b.x * .22, .4, .9) : 0; o.b = b;
    if (b ? m !== o.m || !o.vol || Math.abs(vol - o.vol) > .05 || e.c.mute !== o.mt : o.vol) { e.emit('sing', 't' + o.id, 'trumpet', hz(m), vol, { mute: e.c.mute }); if (b && m !== o.m) { const [X, Y] = e.P(o, .55, RY(o.idx, n) - .07); e.fx(X, Y, .1 * e.k(o), tint(m), .7, 1); } o.m = m; o.vol = vol; o.mt = e.c.mute; }
  },
  quiet(o, e) { if (o.vol) e.emit('sing', 't' + o.id, 'trumpet', 440, 0); o.vol = 0; o.b = null; },
  live(g, o, e) {
    const N = this.notes(e), n = N.length; for (let i = 0; i < n; i++) { const y = RY(i, n), on = o.b && o.idx === i; g.save(); g.setLineDash(on ? [] : [.012, .018]); line(g, on ? tint(N[i]) : 'rgba(190,208,255,.5)', on ? .012 : .005, [-.78, y], [.92, y]); g.restore(); const h = Math.min(.1, .66 / n); rr(g, -.95, y - h / 2, .165, h, .014, on ? tint(N[i]) : 'rgba(14,32,72,.86)'); txt(g, note(N[i]), -.8675, y, h * .58, on ? '#0b1633' : '#eef3ff', 700); }
    const ty = o.b ? cl(o.b.y, -.42, .42) : 0; o.y0 += (ty - o.y0) * .35; const tx = o.b ? cl(o.b.x, -.35, .3) : .05; o.x0 = (o.x0 ?? .05) + (tx - (o.x0 ?? .05)) * .35; const pu = o.vol ? 1 + Math.sin(e.now * 30) * .004 : 1;
    g.save(); g.translate(o.x0, o.y0); g.rotate(-.05 - (o.vol ? .05 : 0)); g.scale(pu, pu); this.horn(g, o.val); if (e.c.mute) { g.beginPath(); g.moveTo(.56, -.16); g.lineTo(.68, -.12); g.lineTo(.68, -.02); g.lineTo(.56, .02); g.closePath(); g.fillStyle = '#c3301f'; g.fill(); }
    if (o.vol) { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 4; i++) { const u = (e.now * 2.2 + i / 4) % 1; g.beginPath(); g.arc(.5, -.07, .14 + u * .3, -.55, .55); g.strokeStyle = tint(o.m || 60, 68, (1 - u) * .8); g.lineWidth = .014 * (1 - u) + .003; g.stroke(); } } g.restore();
  },
  key(o, e, k, d) { if (/^Digit[1-8]$/.test(k)) { const i = +k[5] - 1; if (d) o.kx = i; else if (o.kx === i) o.kx = undefined; } },
};

/* ---------- арфа ---------- */
const HN = 15, HX = i => -.4 + i * .061, HT = u => -.47 + .17 * Math.sin(Math.PI * Math.min(1, u * 1.15)), HB = u => .5 - .44 * u;
const harp = {
  name: 'Арфа', say: 'Проводи по струнам всеми пальцами', w: 1.3, h: 1.28, s: .86,
  m: (e, i) => step(48 + e.g.root, e.g.scale, i),
  art(g) {
    const W = '#ffd777', wood = (x0, y0, x1, y1) => lg(g, x0, y0, x1, y1, '#5b2a0e', '#b7702f', '#e0a25a', '#8a4a1b');
    g.lineCap = g.lineJoin = 'round'; const P = (w, f, c) => { g.beginPath(); f(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
    const sb = () => { g.moveTo(-.44, .575); g.quadraticCurveTo(.2, .4, .5, .08); g.quadraticCurveTo(.6, -.06, .57, -.3); }, nk = () => { g.moveTo(-.5, -.53); g.bezierCurveTo(-.3, -.56, -.2, -.33, .1, -.34); g.bezierCurveTo(.32, -.35, .42, -.5, .56, -.36); };
    P(.15, sb, '#3b1a08'); P(.13, sb, wood(-.3, .6, .2, .2)); P(.02, () => { g.moveTo(-.42, .525); g.quadraticCurveTo(.17, .36, .46, .06); }, 'rgba(255,236,196,.55)');
    P(.1, () => { g.moveTo(-.5, .55); g.lineTo(-.5, -.5); }, '#3b1a08'); P(.084, () => { g.moveTo(-.5, .55); g.lineTo(-.5, -.5); }, lg(g, -.55, 0, -.45, 0, '#8a5816', W, '#fff3c4', '#c58a28')); for (let i = 0; i < 12; i++) P(.005, () => { g.moveTo(-.54, .48 - i * .08); g.lineTo(-.46, .45 - i * .08); }, 'rgba(110,62,10,.5)');
    P(.1, nk, '#3b1a08'); P(.084, nk, wood(0, -.58, 0, -.28)); P(.012, nk, 'rgba(255,240,205,.6)'); el(g, -.5, -.57, .075, .06, rg(g, -.52, -.59, .09, '#fff3c4', '#d99a2b', '#7a4a12')); rr(g, -.6, .54, .36, .08, .03, wood(0, .54, 0, .62)); for (let i = 0; i < HN; i++) { const u = i / (HN - 1); el(g, HX(i), HT(u) - .005, .009, .009, W); }
  },
  init(o) { o.v = []; },
  pluck(o, e, i, v, at) { const m = this.m(e, i); e.emit('pluck', 'h' + o.id + i, m, v, 'harp', at); o.v[i] = { t: e.now, a: .01 + .014 * v, m }; const u = i / (HN - 1), [X, Y] = e.P(o, HX(i), (HT(u) + HB(u)) / 2); e.fx(X, Y, .035 * e.k(o), tint(m), v * .7, 1); },
  step(o, e) {
    for (const f of e.F) { const [x, y] = e.L(o, f.x, f.y), [px, py] = e.L(o, f.px, f.py); if (f.ptr && f.fresh) { const i = Math.round((x + .4) / .061); if (i >= 0 && i < HN && y > HT(i / 14) && y < HB(i / 14)) this.pluck(o, e, i, .7, 0); continue; }
      for (let i = 0; i < HN; i++) { const X = HX(i); if ((px < X) === (x < X)) continue; const t = (X - px) / (x - px), yy = py + (y - py) * t, u = i / (HN - 1); if (yy > HT(u) && yy < HB(u) && e.now - (o.v[i]?.t || 0) > .1) this.pluck(o, e, i, cl(.3 + Math.abs(f.vx) / o.s * .2, .3, .95), e.at(t)); } }
  },
  live(g, o, e) { for (let i = 0; i < HN; i++) { const u = i / (HN - 1), m = this.m(e, i), r = ((m - e.g.root) % 12 + 12) % 12 === 0; wire(g, HX(i), HT(u), HX(i), HB(u), .0066 - u * .0028, r ? '#ff8a7a' : '#f3f6ff', o.v[i], e.now, tint(m)); } },
  key(o, e, k, d) { const i = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'].indexOf(k); if (d && i >= 0) this.pluck(o, e, i + 2, .75, 0); },
};

/* ---------- терменвокс ---------- */
const AX = .72;
const theremin = {
  name: 'Терменвокс', say: 'Ближе к антенне справа — выше нота. Выше рука — громче. Касаться ничего не нужно', w: 1.84, h: 1.2, s: .92,
  art(g) {
    rr(g, -.62, .33, 1.46, .22, .03, '#2a1207'); rr(g, -.61, .325, 1.44, .2, .026, lg(g, 0, .32, 0, .53, '#c27a38', '#8a4a1b', '#5b2a0e')); for (let i = 0; i < 9; i++) line(g, 'rgba(50,20,4,.16)', .004, [-.6, .35 + i * .02], [.82, .352 + i * .02 + Math.sin(i * 3) * .005]); rr(g, -.2, .365, .5, .12, .012, '#0b1330'); for (let i = 0; i < 4; i++) { el(g, -.12 + i * .113, .425, .034, .034, rg(g, -.13 + i * .113, .41, .045, '#f4f7ff', '#9aa7c6', '#4b587d')); line(g, '#ff6f5e', .008, [-.12 + i * .113, .425], [-.12 + i * .113 + .02, .402]); }
    const ch = x => lg(g, x - .012, 0, x + .012, 0, '#5d6878', '#fff', '#566072'); g.fillStyle = ch(AX); g.fillRect(AX - .011, -.52, .022, .86); el(g, AX, -.53, .024, .024, rg(g, AX - .008, -.54, .03, '#fff', '#9aa5b6', '#566072')); rr(g, AX - .035, .31, .07, .03, .008, '#8b97a8');
    g.lineCap = 'round'; for (const [w, c] of [[.026, '#4f5a6b'], [.018, '#c7d0dc'], [.007, '#fff']]) { g.beginPath(); g.moveTo(-.6, .42); g.lineTo(-.7, .42); g.bezierCurveTo(-.95, .42, -.95, .26, -.76, .26); g.bezierCurveTo(-.58, .26, -.58, .35, -.68, .35); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
  },
  init(o) { },
  step(o, e) {
    const inB = (x, y) => x > -.95 && x < AX + .08 && y > -.6 && y < .34, H = []; for (const f of e.F) if (f.ptr ? e.top(o, f) : f.tip === 8) { const [x, y] = e.L(o, f.x, f.y); if (inB(x, y)) H.push([x, y]); } H.sort((a, b) => b[0] - a[0]);
    const p = H[0]; if (!p) return this.quiet(o, e);
    const u = cl((p[0] + .85) / (AX + .8)), v = cl((.32 - (H[1] || p)[1]) / .75), base = 48 + e.g.root; let m = base + u * 31; if (e.c.mode === 'По нотам') { let b = base, d = 99; for (let i = 0; i < 24; i++) { const q = step(base, e.g.scale, i); const k = Math.abs(q - m) - (q === o.m ? .35 : 0); if (k < d) { d = k; b = q; } } m = b; }
    const vol = v * v * .85; o.pt = [p, H[1]]; if (!o.vol || Math.abs(m - o.m) > .03 || Math.abs(vol - o.vol) > .012) { o.m = m; o.vol = Math.max(.002, vol); e.emit('sing', 'w' + o.id, 'theremin', hz(m), o.vol, { glide: e.c.mode === 'По нотам' ? .045 : .03 }); }
  },
  quiet(o, e) { if (o.vol) e.emit('sing', 'w' + o.id, 'theremin', hz(o.m || 60), 0); o.vol = 0; o.pt = null; },
  live(g, o, e) {
    const on = o.vol > 0, c = on ? tint(Math.round(o.m)) : 'rgba(150,178,255,.5)'; g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 1; i < 9; i++) { const x = AX - i * .19, w = on ? .035 * Math.sin(e.now * (8 + o.m * .25) - i * .9) * (.3 + o.vol) : .006 * Math.sin(e.now * 1.4 - i * .7); g.beginPath(); for (let j = 0; j <= 20; j++) { const y = -.5 + j * .04; g.lineTo(x + w * Math.sin(j * .55 + i) - .05 * Math.cos((y + .1) * 2.4), y); } g.strokeStyle = c; g.globalAlpha = (on ? .75 : .5) * (1 - i / 10.5); g.lineWidth = on ? .008 : .004; g.stroke(); } g.globalAlpha = 1;
    if (o.pt) for (const p of o.pt) if (p) { el(g, p[0], p[1], .05, .05, rg(g, p[0], p[1], .05, c, 'rgba(0,0,0,0)')); line(g, c, .004, p, [AX, p[1]]); } g.restore(); if (on) { rr(g, -.14, -.57, .28, .1, .018, 'rgba(14,32,72,.86)'); txt(g, note(Math.round(o.m)), 0, -.52, .056, '#fff', 700); }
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
