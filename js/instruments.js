// Инструменты. Струны, барабаны и клавиши человек создаёт сам, растягивая их руками.
// Размеры — в долях сцены: (0, 0) — середина экрана.
import { hz } from './audio.js';
import { PADS, STYLES, REV } from './decks.js';
const T2 = Math.PI * 2, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const SCALES = { 'Мажор': [0, 2, 4, 5, 7, 9, 11], 'Минор': [0, 2, 3, 5, 7, 8, 10], 'Пентатоника': [0, 2, 4, 7, 9], 'Блюз': [0, 3, 5, 6, 7, 10], 'Восточная': [0, 1, 4, 5, 7, 8, 11] };
export const NOTES = ['До', 'До♯', 'Ре', 'Ре♯', 'Ми', 'Фа', 'Фа♯', 'Соль', 'Соль♯', 'Ля', 'Ля♯', 'Си'];
const note = m => NOTES[((m % 12) + 12) % 12];
const step = (root, sc, i) => { const a = SCALES[sc], n = a.length; return root + 12 * Math.floor(i / n) + a[((i % n) + n) % n]; };
export const tint = (m, l = 68, a = 1) => `hsla(${[6, 20, 34, 44, 52, 150, 172, 192, 208, 224, 258, 330][((m % 12) + 12) % 12]},95%,${l}%,${a})`;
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
// Картинка про запас: перерисовывается, только когда изменился ключ. Размеры в долях сцены
function still(g, o, key, w, h, paint) {
  const m = g.getTransform(), k = Math.hypot(m.a, m.b), id = key + '|' + k.toFixed(1); if (!o.pic || o.pic.id !== id) { const c = o.pic?.c || document.createElement('canvas'); c.width = Math.max(2, Math.ceil(w * k)); c.height = Math.max(2, Math.ceil(h * k)); const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, c.width / 2, c.height / 2); paint(x); o.pic = { id, c, w: c.width / k, h: c.height / k }; }
  g.drawImage(o.pic.c, -o.pic.w / 2, -o.pic.h / 2, o.pic.w, o.pic.h);
}
// струна, которая дрожит после щипка
function wire(g, x0, y0, x1, y1, w, base, v, now, col) {
  const age = v ? now - (v.hold ? v.t0 : v.t) : 9, a = v?.hold ? v.a : age < 2.4 ? v.a * Math.exp(-age * 2.6) : 0, L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
  const path = k => { g.beginPath(); g.moveTo(x0, y0); if (a > .0006) { for (let i = 1; i < 24; i++) { const u = i / 24, d = a * k * (Math.sin(Math.PI * u) * Math.sin(age * 95) + .3 * Math.sin(2 * Math.PI * u) * Math.sin(age * 151)); g.lineTo(x0 + (x1 - x0) * u + nx * d, y0 + (y1 - y0) * u + ny * d); } } g.lineTo(x1, y1); };
  path(1); g.strokeStyle = base; g.globalAlpha *= .12; g.lineWidth = w * 3; g.stroke(); g.globalAlpha /= .12; g.lineWidth = w; g.stroke();
  if (a > .0006) { const q = cl(a * 60); g.save(); g.globalCompositeOperation = 'lighter'; for (const [k, lw, al] of [[-1, 1.6, .28], [1, 3.2, .16], [1, 1.5, .95]]) { path(k); g.strokeStyle = col; g.globalAlpha = al * q; g.lineWidth = w * lw; g.stroke(); } g.restore(); }
}


/* ---------- струна: два конца и натяжение ---------- */
const LEN = [.22, 1.5], STR = { 'Гитара': [40, 36], 'Скрипка': [55, 36], 'Бас': [28, 26] };
const guitar = {
  name: 'Струны', kind: c => c.mode === 'Гитара' ? c.snd : c.mode, len: o => Math.hypot(o.bx - o.ax, o.by - o.ay), u: o => cl((guitar.len(o) - LEN[0]) / (LEN[1] - LEN[0])),
  // сильнее натянул — выше и звонче
  tune(o, e) { const u = this.u(o), [lo, span] = STR[e.c.mode]; let m = lo + u * span; if (e.c.tune === 'По нотам') { let d = 99, b = m; for (let i = 0; i < 60; i++) { const q = step(24 + e.g.root, e.g.scale, i), k = Math.abs(q - m) - (q === o.m ? .3 : 0); if (q >= lo && k < d) { d = k; b = q; } } m = b; } return m; },
  init(o, e) { o.m = this.tune(o, e); },
  pluck(o, e, vel, at, side = 1) { o.m = this.tune(o, e); e.emit('pluck', 'g' + o.id, +o.m.toFixed(2), vel, this.kind(e.c), +this.u(o).toFixed(2), at); o.v = { t: e.now, a: (.012 + .024 * vel) * side * (1.25 - .7 * this.u(o)) }; },
  step(o, e) {
    if (o.pull) return; const dx = o.bx - o.ax, dy = o.by - o.ay, L2 = dx * dx + dy * dy, sd = (x, y) => dx * (y - o.ay) - dy * (x - o.ax);
    if (e.c.mode === 'Скрипка') { // палец у струны — смычок: звучит, пока он движется, быстрее — громче
      let to = 0; for (const f of e.F) if (f.tip === 8 && f.ext) { const [x, y] = e.S(f.x, f.y), k = ((x - o.ax) * dx + (y - o.ay) * dy) / L2; if (k > -.03 && k < 1.03 && Math.abs(sd(x, y)) / Math.sqrt(L2) < .17) to = Math.max(to, cl((f.sp - .14) * .75)); }
      o.bow = (o.bow || 0) + (to - (o.bow || 0)) * (1 - Math.exp(-e.dt / (to > (o.bow || 0) ? .05 : .17))); const v = o.bow > .04 ? +cl(.16 + o.bow * .6).toFixed(2) : 0;
      if (v !== o.vol && (!v || !o.vol || Math.abs(v - o.vol) > .03) || (v && o.sm !== o.m)) { e.emit('sing', 'b' + o.id, 'violin', hz(o.m), v, {}); o.vol = v; o.sm = o.m; } if (v) o.v = { t: e.now, hold: 1, a: .004 + .013 * o.bow, t0: o.v?.t0 ?? e.now }; else if (o.v?.hold) o.v = { t: e.now, a: o.v.a }; return;
    }
    for (const f of e.F) if (f.tip === 8) { const [x, y] = e.S(f.x, f.y), [px, py] = e.S(f.px, f.py), a = sd(px, py), b = sd(x, y); if ((a < 0) === (b < 0) || a === b) continue; const t = a / (a - b), k = ((px + (x - px) * t - o.ax) * dx + (py + (y - py) * t - o.ay) * dy) / L2; if (k < .03 || k > .97 || e.now - (o.v?.t || 0) < .07) continue; this.pluck(o, e, cl(.34 + Math.hypot(f.vx, f.vy) * .15, .34, 1), e.at(t), b > a ? 1 : -1); }
  },
  quiet(o, e) { if (o.vol) e.emit('sing', 'b' + o.id, 'violin', 440, 0); o.vol = o.bow = 0; if (o.v?.hold) o.v = null; },
  live(g, o, e) {
    const u = this.u(o), c = tint(Math.round(o.m)), w = (.0095 - u * .004) * (e.c.mode === 'Бас' ? 1.7 : e.c.mode === 'Скрипка' ? .8 : 1), sag = o.pull ? 0 : (1 - u) ** 2 * .05;
    if (o.pull) { const [x, y] = o.pull; neon(g, c, w, L([o.ax, o.ay], [x, y], [o.bx, o.by])); }
    else if (sag > .012 && !(o.v && e.now - o.v.t < 1.4)) neon(g, c, w, q => { q.moveTo(o.ax, o.ay); q.quadraticCurveTo((o.ax + o.bx) / 2, (o.ay + o.by) / 2 + sag * 2, o.bx, o.by); });
    else wire(g, o.ax, o.ay, o.bx, o.by, w, c, o.v, e.now, c);
    for (const [x, y] of [[o.ax, o.ay], [o.bx, o.by]]) neon(g, c, .005, O(x, y, .017), DEEP);
    const r = o.bx >= o.ax ? [o.bx, o.by] : [o.ax, o.ay]; txt(g, note(Math.round(o.m)), r[0] + .065, r[1], .036, c, 700);
  },
};

/* ---------- барабан: растянутое полотно, которое можно превратить в тарелку ---------- */
export const WINDOW = 3.5;                       // столько секунд новое полотно ждёт тычка или хлопка
const SKIN = [[.3, 'kick', 'Бочка', .36, 'pk'], [.225, 'tom3', 'Низкий том', .26, 'mi'], [.175, 'tom2', 'Том', .2, 'bl'], [.135, 'tom1', 'Высокий том', .155, 'vi'], [0, 'snare', 'Малый барабан', .12, 'cy']];
const PLATE = [[.22, 'crash', 'Крэш', .27, 'or'], [.155, 'ride', 'Райд', .185, 'ye'], [0, 'hat', 'Хай-хэт', .13, 'ye']];
const drums = {
  name: 'Барабаны', r: o => o.R * o.s, kind: o => (o.cy ? PLATE : SKIN).find(k => drums.r(o) >= k[0]),
  init(o) { o.st = {}; o.out = {}; },
  fresh: (o, e) => o.born !== undefined && !o.cy && e.now - o.born < WINDOW,
  inside(o, x, y, m = 1) { const r = this.r(o) * m; return (x / r) ** 2 + (y / (r * (o.cy ? .38 : .47))) ** 2 < 1; },
  hit(o, e, v, x = 0) { const k = this.kind(o), r = this.r(o); e.emit('drum', k[1], +v.toFixed(2), e.c.kit, +cl((k[3] / r) ** .55, .7, 1.45).toFixed(2), 0); o.hit = { t: e.now, v, d: x < 0 ? -1 : 1 }; e.fx(o.x, o.y, r, C[k[4]], v, o.cy ? .26 : .38); },
  plate(o, e) { o.cy = !o.cy; o.born = undefined; o.turn = e.now; this.hit(o, e, .7); e.save(); },
  step(o, e) {
    if (this.fresh(o, e)) { // хлопок ладонью или тычок пальцем в середину
      if (e.now - o.born > .3) for (const h of e.T) {
        const into = p => { const [x, y] = e.S(...p); return this.inside({ ...o, cy: false }, x - o.x, y - o.y, .72); }, poke = into(h.pts[8]), slap = into(e.palm(h));
        const P = h.id + 'p', Q = h.id + 's'; // палец и ладонь входят в полотно порознь: при тычке ладонь уже может быть над ним
        if (poke && o.out[P] && h.point && !h.down) return this.plate(o, e); if (slap && o.out[Q] && h.open && Math.hypot(...h.vel) / e.U > .75) return this.plate(o, e); if (!poke) o.out[P] = true; if (!slap) o.out[Q] = true;
      }
      return;
    }
    for (const s of e.sticks) { // удар — это движение вниз через поверхность
      const A = e.S(s.px, s.py), B = e.S(s.x, s.y), st = o.st[s.id] ||= { on: true }, vy = s.vy, bx = B[0] + s.vx * .028, by = B[1] + vy * .028;
      if (!st.on && (vy < -.12 || !this.inside(o, B[0] - o.x, B[1] - o.y, 1.25)) && e.now - st.t > .07) st.on = true;
      if (!st.on || vy < .55 || vy < Math.abs(s.vx) * .45) continue;
      for (let i = 0; i <= 8; i++) { const x = A[0] + (bx - A[0]) * i / 8 - o.x, y = A[1] + (by - A[1]) * i / 8 - o.y; if (this.inside(o, x, y)) { if (e.claim(s)) { st.on = false; st.t = e.now; this.hit(o, e, cl(.3 + (vy - .55) * .2, .3, 1), x); } break; } }
    }
  },
  live(g, o, e) {
    const k = this.kind(o), r = this.r(o), K = C[k[4]], t = o.hit ? e.now - o.hit.t : 9, fr = this.fresh(o, e), calm = o.cy || o.born === undefined || e.now - o.born - WINDOW > .4; if (calm && !o.cy) o.born = undefined;
    g.save(); g.translate(o.x, o.y); if (o.cy) { const tw = o.turn ? Math.max(0, 1 - (e.now - o.turn) * 3) : 0; g.rotate((t < 1.6 ? Math.sin(t * 15) * Math.exp(-t * 2.6) * .17 * o.hit.v * o.hit.d : 0) + tw * .5); } else if (t < .4) g.translate(0, .014 * o.hit.v * Math.exp(-t * 22));
    const body = g => { const N = (w, p, f, a) => neon(g, K, w, p, f, a);
    if (o.cy) {
      const q = .24, disc = y => { N(.008, O(0, y, r, r * q), INKY); for (const [m, a] of [[.78, .45], [.56, .35], [.36, .3]]) N(.0035, O(0, y, r * m, r * q * m), 0, a); N(.006, O(0, y - r * .03, r * .17, r * .065), DEEP); };
      if (k[1] === 'hat') disc(r * .3); disc(0); N(.006, L([0, -r * .06], [0, -r * .17]));
    } else {
      const q = .36, gr = fr ? 0 : o.born === undefined ? 1 : 1 - (1 - cl((e.now - o.born - WINDOW) / .35)) ** 3, h = r * (k[1] === 'snare' ? .6 : .92) * gr, arc = y => p => p.ellipse(0, y, r, r * q, 0, 0, Math.PI);
      if (gr > .02) { g.beginPath(); g.moveTo(-r, 0); g.lineTo(-r, h); g.ellipse(0, h, r, r * q, 0, Math.PI, 0, true); g.lineTo(r, 0); g.closePath(); g.fillStyle = INKY; g.fill(); N(.008, arc(h)); N(.007, L([-r, 0], [-r, h])); N(.007, L([r, 0], [r, h])); for (let i = 0; i < 5; i++) { const a = Math.PI * (.12 + i * .19), x = r * Math.cos(a), y = r * q * Math.sin(a); N(.0045, L([x, y + .02 * gr], [x, y + h * .9]), 0, .4); } }
      N(.0095, O(0, 0, r, r * q), 'rgba(12,18,46,.66)'); if (!fr) N(.0045, O(0, 0, r * .9, r * q * .88), 0, .5);
      if (fr) { weave(g, K, r, q, e.now); const left = 1 - (e.now - o.born) / WINDOW; neon(g, C.ye, .007, p => p.ellipse(0, 0, r + .03, (r + .03) * q, 0, -Math.PI / 2, -Math.PI / 2 + T2 * left)); }
    } };
    if (calm) still(g, o, k[1] + r.toFixed(3) + !!o.cy, r * 2 + .08, r * 2.9 + .08, body); else body(g);
    if (t < .35) { g.save(); g.globalAlpha = Math.exp(-t * 12) * o.hit.v * .5; el(g, 0, 0, r * .95, r * (o.cy ? .24 : .34), K); g.restore(); }
    g.restore();
  },
};
// нити полотна
export function weave(g, c, r, q, now, amp = 1) { g.save(); g.beginPath(); g.ellipse(0, 0, r, r * q, 0, 0, T2); g.clip(); g.strokeStyle = c; g.lineWidth = .0028; g.globalAlpha = .5; for (let i = -6; i <= 6; i++) { const k = i / 6.5, a = Math.sqrt(1 - k * k); g.beginPath(); for (let j = 0; j <= 12; j++) { const u = j / 6 - 1; g.lineTo(k * r + .006 * amp * Math.sin(now * 7 + j + i), u * a * r * q); } g.stroke(); g.beginPath(); for (let j = 0; j <= 16; j++) { const u = j / 8 - 1; g.lineTo(u * a * r, k * r * q + .005 * amp * Math.sin(now * 6 + j * .8 + i * 2)); } g.stroke(); } g.restore(); }
export const skinName = R => SKIN.find(k => R >= k[0])[2];

/* ---------- клавиши: раскатал шире — клавиш больше ---------- */
const BL = { 0: 1, 1: 3, 3: 6, 4: 8, 5: 10 }, WH = [0, 2, 4, 5, 7, 9, 11], KW = .135, KH = .17;
const synth = {
  name: 'Клавиши', n: o => Math.max(3, Math.round(o.w / KW)), W: o => synth.n(o) * KW / 2, box: o => [synth.W(o), KH],
  init(o) { o.on = new Map(); },
  at(o, e, x, y) { const X = this.W(o); if (Math.abs(x) >= X || Math.abs(y) > KH + .02) return null; const n = this.n(o), b = 12 * (+e.c.oct + 1); if (e.c.keys === 'По гамме') return step(b + e.g.root, e.g.scale, Math.floor((x + X) / KW)); if (y < -KH + KH * 1.16) { const j = Math.round((x + X) / KW) - 1; if (j >= 0 && j < n - 1 && BL[j % 7] !== undefined && Math.abs(x + X - (j + 1) * KW) < KW * .31) return b + 12 * Math.floor(j / 7) + BL[j % 7]; } const i = Math.min(n - 1, Math.floor((x + X) / KW)); return b + 12 * Math.floor(i / 7) + WH[i % 7]; },
  step(o, e) {
    const seen = new Set();
    for (const f of e.F) { if (!(f.tip === 8 || (e.c.fing === 'Все пальцы' && f.tip !== 4)) || !f.ext) continue; const [x, y] = e.L(o, f.x, f.y), m = this.at(o, e, x, y); if (m === null) continue; seen.add(f.id); const old = o.on.get(f.id), br = +cl(.5 - y / KH / 2).toFixed(2), id = 's' + o.id + f.id;
      if (old?.m !== m) { o.on.set(f.id, { m, br }); e.emit('on', id, m, .62, e.c.snd, br); const p = [o.x + x * o.s, o.y + y * o.s]; e.fx(p[0], p[1], .045, tint(m), .6, 1); } else if (Math.abs(br - old.br) > .05) { old.br = br; e.emit('bright', id, br); } }
    for (const id of o.on.keys()) if (!seen.has(id)) { o.on.delete(id); e.emit('off', 's' + o.id + id); }
  },
  quiet(o, e) { for (const id of o.on?.keys() || []) e.emit('off', 's' + o.id + id); o.on?.clear(); },
  live(g, o, e) {
    const n = this.n(o), X = this.W(o), on = new Set([...(o.on?.values() || [])].map(q => q.m)), b = 12 * (+e.c.oct + 1), sc = e.c.keys === 'По гамме'; g.save(); g.translate(o.x, o.y); g.scale(o.s, o.s);
    still(g, o, [n, b, sc, e.g.root, e.g.scale, ...on].join(), X * 2 + .06, KH * 2 + .06, g => {
    for (let i = 0; i < n; i++) { const m = sc ? step(b + e.g.root, e.g.scale, i) : b + 12 * Math.floor(i / 7) + WH[i % 7], x = -X + i * KW, p = on.has(m); neon(g, p || sc ? tint(m) : C.cy, p ? .008 : .0055, B(x + .004, -KH, KW - .008, KH * 2, [.008, .008, .016, .016]), p ? tint(m, 62, .55) : INKY, p ? 1 : .8); txt(g, note(m), x + KW / 2, KH - .035, .03, p ? '#fff' : '#a9dcf2', 700); }
    if (!sc) for (let j = 0; j < n - 1; j++) if (BL[j % 7] !== undefined) { const m = b + 12 * Math.floor(j / 7) + BL[j % 7], p = on.has(m); neon(g, p ? tint(m) : C.pk, p ? .008 : .006, B(-X + (j + .71) * KW, -KH, KW * .58, KH * 1.16, [.006, .006, .01, .01]), p ? tint(m, 58, .85) : '#0b0f2c'); }
    }); g.restore();
  },
};

/* ---------- арфа: занавес из струн ---------- */
const HD = .062, HH = .36;
const harp = {
  name: 'Арфа', n: o => Math.max(4, Math.round(o.w / HD)), X: (o, i) => (i - (harp.n(o) - 1) / 2) * HD, H: (o, i) => HH * (1 - .42 * i / harp.n(o)), box: o => [harp.n(o) * HD / 2, HH], m: (e, i) => step(48 + e.g.root, e.g.scale, i),
  init(o) { o.v = []; },
  step(o, e) { const n = this.n(o); for (const f of e.F) { const [x, y] = e.L(o, f.x, f.y), [px, py] = e.L(o, f.px, f.py); for (let i = 0; i < n; i++) { const X = this.X(o, i); if ((px < X) === (x < X)) continue; const t = (X - px) / (x - px), yy = py + (y - py) * t; if (yy < -HH || yy > -HH + 2 * this.H(o, i) || e.now - (o.v[i]?.t || 0) < .1) continue; const m = this.m(e, i), v = cl(.3 + Math.abs(f.vx) * .2, .3, .95); e.emit('pluck', 'h' + o.id + '.' + i, m, +v.toFixed(2), 'harp', 0, e.at(t)); o.v[i] = { t: e.now, a: .01 + .014 * v }; } } },
  live(g, o, e) { const n = this.n(o); g.save(); g.translate(o.x, o.y); g.scale(o.s, o.s); for (let i = 0; i < n; i++) { const X = this.X(o, i), m = this.m(e, i), y = -HH + 2 * this.H(o, i); wire(g, X, -HH, X, y, .0062, tint(m, 72), o.v?.[i], e.now, tint(m)); neon(g, tint(m), .004, O(X, y, .009), DEEP); } neon(g, C.vi, .009, L([this.X(o, 0) - .03, -HH], [this.X(o, n - 1) + .03, -HH])); g.restore(); },
};

/* ---------- труба ---------- */
const PART = [60, 67, 72, 76, 79, 84], RY = (i, n) => .4 - i * .8 / (n - 1);
const trumpet = {
  name: 'Труба', say: 'Сведи большой и указательный пальцы, чтобы дуть. Выше рука — выше нота', w: 1.9, h: 1, s: .95,
  notes(e) { return e.c.mode === 'Настоящая' ? PART : Array.from({ length: 8 }, (_, i) => step(60 + e.g.root, e.g.scale, i)); },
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
    if (b ? m !== o.m || !o.vol || Math.abs(vol - o.vol) > .05 || e.c.mute !== o.mt : o.vol) { e.emit('sing', 't' + o.id, 'trumpet', hz(m), vol, { mute: e.c.mute }); if (b && m !== o.m) { const [X, Y] = e.P(o, .55, RY(o.idx, n) - .07); e.fx(X, Y, .1 * o.s, tint(m), .7, 1); } o.m = m; o.vol = vol; o.mt = e.c.mute; }
  },
  quiet(o, e) { if (o.vol) e.emit('sing', 't' + o.id, 'trumpet', 440, 0); o.vol = 0; o.b = null; },
  live(g, o, e) {
    const N = this.notes(e), n = N.length; for (let i = 0; i < n; i++) { const y = RY(i, n), on = o.b && o.idx === i; g.save(); g.setLineDash(on ? [] : [.012, .018]); line(g, tint(N[i], 70, on ? 1 : .5), on ? .01 : .0045, [-.78, y], [.92, y]); g.restore(); const h = Math.min(.1, .66 / n); neon(g, tint(N[i]), .006, B(-.95, y - h * .44, .165, h * .88, .014), on ? tint(N[i], 62, .55) : 'rgba(8,12,34,.8)', on ? 1 : .7); txt(g, note(N[i]), -.8675, y, h * .56, '#fff', 700); }
    const ty = o.b ? cl(o.b.y, -.42, .42) : 0; o.y0 += (ty - o.y0) * .35; const tx = o.b ? cl(o.b.x, -.35, .3) : .05; o.x0 = (o.x0 ?? .05) + (tx - (o.x0 ?? .05)) * .35; const pu = o.vol ? 1 + Math.sin(e.now * 30) * .004 : 1;
    g.save(); g.translate(o.x0, o.y0); g.rotate(-.05 - (o.vol ? .05 : 0)); g.scale(pu, pu); this.horn(g, o.val); if (e.c.mute) neon(g, C.pk, .007, q => { L([.57, -.15], [.68, -.12], [.68, -.02], [.57, .01])(q); q.closePath(); }, DEEP);
    if (o.vol) { for (let i = 0; i < 4; i++) { const u = (e.now * 2.2 + i / 4) % 1; g.beginPath(); g.arc(.5, -.07, .14 + u * .3, -.55, .55); g.strokeStyle = tint(o.m || 60, 68, (1 - u) * .8); g.lineWidth = .008 * (1 - u) + .003; g.stroke(); } } g.restore();
  },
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

/* ---------- диджейская станция ---------- */
const DX = .56, DY = .03, DR = .31, FY = .47, FW = .34, PW = .29, PLAY = [.85, .46], KN = [[-.1, -.12], [.1, -.12]];
const dj = {
  name: 'Диджей', w: 1.9, h: 1.12, s: .9, xf: o => o.xf ?? .5,
  init(o) { o.xf = .5; o.f = [0, 0]; o.pads = new Map(); o.lit = {}; },
  // что под щипком: ручка, ползунок, «Пуск» или пластинка
  pick(o, x, y) {
    for (const k of [0, 1]) { if (Math.hypot(x - KN[k][0], y - KN[k][1]) < .095) return { t: 'knob', k }; if (Math.hypot(x - (k ? 1 : -1) * PLAY[0], y - PLAY[1]) < .1) return { t: 'play', k }; }
    if (Math.abs(x) < FW + .08 && Math.abs(y - FY) < .085) return { t: 'fade' }; for (const k of [0, 1]) if (Math.hypot(x - (k ? DX : -DX), y - DY) < DR + .05) return { t: 'disc', k }; const p = this.pad(x, y); return p >= 0 ? { t: 'pad', k: p } : null;
  },
  pad(x, y) { if (y < -.5 || y > -.335) return -1; const i = Math.floor((x + 3 * PW + .06) / (PW + .02)); return i >= 0 && i < 6 && Math.abs(x - this.px(i)) < PW / 2 ? i : -1; },
  px: i => (i - 2.5) * (PW + .02),
  beat(o, e, i) { o.lit[i] = e.now; e.emit('pad', PADS[i], .8); },
  grab(o, e, c, x, y) {
    const d = e.decks?.[c.k]; if (c.t === 'play') { if (d) d.play = !d.play; } else if (c.t === 'pad') this.beat(o, e, c.k); else if (c.t === 'knob') { c.y = y; c.v = o.f[c.k]; } else if (c.t === 'fade') this.drag(o, e, c, x, y); else if (c.t === 'disc' && d) { c.a = this.ang(c, x, y); d.want = 0; }
  },
  ang: (c, x, y) => Math.atan2(y - DY, x - (c.k ? DX : -DX)),
  drag(o, e, c, x, y) {
    const d = e.decks?.[c.k]; if (c.t === 'fade') { o.xf = cl((x / FW + 1) / 2); this.mix(o, e); } else if (c.t === 'knob') { const v = cl(c.v + (c.y - y) / .22, -1, 1); o.f[c.k] = Math.abs(v) < .1 ? 0 : v; d?.filter(o.f[c.k]); }
    else if (c.t === 'disc' && d && d.want !== null) { const a = this.ang(c, x, y); if (Math.hypot(x - (c.k ? DX : -DX), y - DY) > .035) { let q = a - c.a; if (q > Math.PI) q -= T2; if (q < -Math.PI) q += T2; d.want += q / T2 / REV; } c.a = a; }
  },
  drop(o, e, c) { const d = e.decks?.[c.k]; if (c.t === 'disc' && d) { d.want = null; } },
  mix(o, e) { e.decks?.[0].vol(Math.cos(o.xf * Math.PI / 2)); e.decks?.[1].vol(Math.sin(o.xf * Math.PI / 2)); },
  step(o, e) { const seen = new Set(); for (const f of e.F) if (f.tip === 8 && f.ext) { const [x, y] = e.L(o, f.x, f.y), i = this.pad(x, y); if (i < 0) continue; seen.add(f.id); if (o.pads.get(f.id) !== i) { o.pads.set(f.id, i); this.beat(o, e, i); } } for (const k of o.pads.keys()) if (!seen.has(k)) o.pads.delete(k); },
  quiet(o, e) { for (const d of e.decks || []) d.stop(); },
  art(g) {
    neon(g, C.vi, .009, B(-.97, -.545, 1.94, 1.12, .05), INKY); neon(g, C.vi, .004, L([-.95, -.3], [.95, -.3]), 0, .4);
    for (const k of [-1, 1]) { const c = k < 0 ? C.cy : C.pk; neon(g, c, .005, O(k * DX, DY, DR + .028), DEEP, .7); }
  },
  live(g, o, e) {
    for (const k of [0, 1]) {
      const x = k ? DX : -DX, c = k ? C.pk : C.cy, d = e.decks?.[k], lv = d?.level || 0, a = d ? d.pos * REV * T2 : 0, held = d && d.want !== null; g.save(); g.translate(x, DY);
      if (d?.peaks) { g.save(); g.beginPath(); for (let i = 0; i < 128; i++) { const q = i / 128 * T2 - Math.PI / 2 - d.pos / d.len * T2, p = .006 + d.peaks[i] * .05; g.moveTo(Math.cos(q) * (DR - .045 - p), Math.sin(q) * (DR - .045 - p)); g.lineTo(Math.cos(q) * (DR - .045 + p * .6), Math.sin(q) * (DR - .045 + p * .6)); } g.strokeStyle = c; g.globalAlpha = .75; g.lineWidth = .006; g.stroke(); g.restore(); neon(g, '#fff', .006, L([0, -DR - .024], [0, -DR + .012])); }
      neon(g, c, held ? .012 : .008, O(0, 0, DR)); for (const r of [.19, .165]) neon(g, c, .003, O(0, 0, r), 0, .4); g.rotate(a); neon(g, c, .006, L([0, -.11], [0, -.2])); neon(g, c, .007, O(0, 0, .095 + lv * .014), 'rgba(20,28,70,.9)'); for (let i = 0; i < 3; i++) { g.rotate(T2 / 3); neon(g, c, .004, L([.03, 0], [.07, 0]), 0, .7); } g.restore(); neon(g, '#fff', .004, O(x, DY, .012), DEEP);
      const on = d?.play, [X, Y] = [(k ? 1 : -1) * PLAY[0], PLAY[1]]; neon(g, on ? C.mi : c, .007, O(X, Y, .062), on ? 'rgba(70,245,176,.28)' : DEEP); neon(g, on ? C.mi : '#fff', .007, on ? q => { q.moveTo(X - .014, Y - .022); q.lineTo(X - .014, Y + .022); q.moveTo(X + .014, Y - .022); q.lineTo(X + .014, Y + .022); } : q => { q.moveTo(X - .015, Y - .025); q.lineTo(X + .026, Y); q.lineTo(X - .015, Y + .025); q.closePath(); });
      const [kx, ky] = KN[k], f = o.f[k], A = f * 2.3 - Math.PI / 2; neon(g, c, .006, O(kx, ky, .058), DEEP); g.save(); g.beginPath(); g.arc(kx, ky, .078, Math.min(A, -Math.PI / 2), Math.max(A, -Math.PI / 2) + .001); g.strokeStyle = f ? C.ye : c; g.lineWidth = .01; g.lineCap = 'round'; g.stroke(); g.restore(); neon(g, '#fff', .007, L([kx + Math.cos(A) * .02, ky + Math.sin(A) * .02], [kx + Math.cos(A) * .047, ky + Math.sin(A) * .047])); txt(g, 'Фильтр', kx, ky + .095, .028, '#c6d2f5', 600);
      for (let i = 0; i < 7; i++) { const s = lv * (k ? Math.sin(o.xf * Math.PI / 2) : Math.cos(o.xf * Math.PI / 2)) * 7.5 > i; rr(g, kx - .035, .3 - i * .034, .07, .02, .005, s ? (i > 5 ? C.re : i > 4 ? C.ye : C.mi) : 'rgba(120,140,210,.2)'); }
    }
    line(g, 'rgba(200,214,255,.5)', .006, [-FW, FY], [FW, FY]); for (let i = 0; i < 5; i++) line(g, 'rgba(200,214,255,.35)', .004, [(i / 2 - 1) * FW, FY - .03], [(i / 2 - 1) * FW, FY + .03]); const X = (o.xf * 2 - 1) * FW; neon(g, '#fff', .007, B(X - .026, FY - .05, .052, .1, .012), '#1b2250'); neon(g, C.vi, .006, L([X, FY - .03], [X, FY + .03]));
    for (let i = 0; i < 6; i++) { const u = cl(1 - (e.now - (o.lit[i] ?? -9)) / .3), x = this.px(i), c = [C.or, C.re, C.ye, C.cy, C.mi, C.vi][i]; neon(g, c, .006, B(x - PW / 2, -.5, PW, .165, .02), DEEP); if (u > 0) { g.save(); g.globalAlpha = u * .7; rr(g, x - PW / 2, -.5, PW, .165, .02, c); g.restore(); } txt(g, PADS[i], x, -.4175, .046, '#fff', 700); }
  },
};

export const INS = { guitar, drums, synth, harp, trumpet, theremin, dj };
export const ORDER = ['guitar', 'drums', 'synth', 'harp', 'trumpet', 'theremin', 'dj'];
export const CFG = {
  guitar: { mode: ['Режим', ['Гитара', 'Скрипка', 'Бас'], 'Гитара'], snd: ['Звук гитары', ['Акустика', 'Нейлон', 'Электро'], 'Акустика'], tune: ['Натяжение', ['По нотам', 'Плавно'], 'По нотам'] },
  drums: { kit: ['Звук', ['Акустические', 'Электронные'], 'Акустические'], stick: ['Чем бить', ['Палочки', 'Пальцы'], 'Палочки'] },
  synth: { snd: ['Режим', ['Пианино', 'Электропиано', 'Орган', 'Клавесин', 'Струнные'], 'Пианино'], keys: ['Клавиши', ['Пианино', 'По гамме'], 'Пианино'], oct: ['Октава', ['2', '3', '4', '5'], '4'], fing: ['Чем играть', ['Указательный', 'Все пальцы'], 'Указательный'] },
  harp: {},
  trumpet: { mode: ['Как играть', ['Простая', 'Настоящая'], 'Простая'], mute: ['Сурдина', [false, true], false] },
  theremin: { mode: ['Высота', ['По нотам', 'Плавно'], 'По нотам'] },
  dj: { music: ['Музыка', STYLES, 'Хаус'] },
};
export const LIM = { guitar: [.16, 9], drums: [.22, .9], synth: [.34, 1.95], harp: [.24, 1.6] }; // от и до какой ширины можно растянуть
export { neon, C, O, L };
