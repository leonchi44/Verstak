import { Engine } from './audio.js';
import { INS, ORDER, CFG, LIM, SCALES, NOTES, WINDOW, tint, weave, skinName, neon, C, O, L } from './instruments.js';
import { Deck, track } from './decks.js';
import { Hands, loadHands, LINKS } from './hands.js';

const $ = id => document.getElementById(id), cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), hyp = Math.hypot;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
await Promise.race([Promise.all(['600 20px Onest', '800 20px Onest'].map(f => document.fonts.load(f, 'Яя12')).concat(document.fonts.load('800 20px Unbounded', 'Airloom'))), new Promise(r => setTimeout(r, 2500))]).catch(() => { });

/* ================= настройки ================= */
const cfg = {}, song = { root: 0, scale: 'Мажор' }, vols = {}, saved = store.get('airloom-cfg', {});
for (const t of ORDER) { cfg[t] = {}; for (const [k, [, opts, d]] of Object.entries(CFG[t])) cfg[t][k] = opts.includes(saved.cfg?.[t]?.[k]) ? saved.cfg[t][k] : d; vols[t] = Number.isFinite(saved.vols?.[t]) ? cl(saved.vols[t]) : .8; }
if (SCALES[saved.song?.scale]) song.scale = saved.song.scale; if (saved.song?.root >= 0 && saved.song.root < 12) song.root = saved.song.root | 0;
const saveCfg = () => store.set('airloom-cfg', { cfg, vols, song });

/* ================= звук и петля ================= */
let ac = null, E = null;
function audio() { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); E = new Engine(ac); for (const t of ORDER) E.vol(t, vols[t] / .8); } if (ac.state !== 'running') ac.resume(); return E; }
const ARG = { drum: 4, pluck: 5, bend: 2, on: 5, bright: 2, off: 1, sing: 5, pad: 2 }, clock = () => ac ? ac.currentTime : 0;
let held = null; const beat = () => held ?? clock(); // пока рука в кулаке, время петли стоит
// Петля хранит не звук, а сами ноты, поэтому слоёв может быть сколько угодно
const loop = { st: 'off', t0: 0, len: 0, layers: [], rec: null, on: new Map() };
function emit(m, ...a) {
  if (!E) return; E[m](...a); if (loop.st === 'arm') { loop.st = 'rec'; loop.t0 = beat(); loop.rec = []; loopDraw(); } if (!loop.rec) return;
  loop.rec.push({ t: loop.st === 'rec' ? beat() - loop.t0 : (beat() - loop.t0) % loop.len, m, a: a.slice(0, ARG[m]) });
  if (m === 'on') loop.on.set(a[0], ['off', a[0]]); if (m === 'off') loop.on.delete(a[0]); if (m === 'sing') a[3] > 0 ? loop.on.set(a[0], ['sing', a[0], a[1], a[2], 0]) : loop.on.delete(a[0]);
}
function loopBtn() {
  const now = beat(), s = loop.st;
  if (s === 'off') loop.st = 'arm'; else if (s === 'arm') loop.st = loop.layers.length ? 'play' : 'off';
  else if (s === 'rec') { loop.len = Math.max(.4, now - loop.t0); loop.t0 = now; closeLayer(loop.len - .01); loop.st = 'play'; }
  else if (s === 'play') { loop.st = 'dub'; loop.rec = []; loop.on.clear(); } else { closeLayer((now - loop.t0) % loop.len); loop.st = 'play'; }
  loopDraw();
}
function closeLayer(t) { for (const [m, ...a] of loop.on.values()) loop.rec.push({ t, m, a }); loop.on.clear(); const r = loop.rec.sort((a, b) => a.t - b.t); loop.rec = null; if (r.length) { loop.layers.push(r); r.next = loop.t0 + (loop.st === 'rec' ? 0 : Math.ceil((beat() - loop.t0) / loop.len) * loop.len); r.i = 0; r.id = 'L' + loop.layers.length + ':'; } }
setInterval(() => { // ставит ноты петли в очередь чуть заранее
  if (held !== null) return; const now = beat(); for (const r of loop.layers) for (let k = 0; k < 400; k++) { const e = r[r.i], w = r.next + e.t; if (w > now + .13) break; if (w > now - .25) E[e.m](...(e.m === 'drum' || e.m === 'pad' ? e.a : [r.id + e.a[0], ...e.a.slice(1)]), w); if (++r.i >= r.length) { r.i = 0; r.next += loop.len; } }
}, 30);
function loopPop() { const r = loop.layers.pop(); if (r) for (const [id, v] of [...E.v]) if (id.startsWith(r.id)) { E.v.delete(id); v.g.gain.cancelScheduledValues(0); v.g.gain.setTargetAtTime(0, clock(), .03); v.o.forEach(q => q.stop(clock() + .3)); } loop.rec = null; loop.on.clear(); loop.st = loop.layers.length ? 'play' : 'off'; loopDraw(); }
function loopDraw() { const s = loop.st, b = $('bLoop'), w = b.parentNode, on = s === 'arm' || s === 'rec' || s === 'dub'; b.setAttribute('aria-pressed', on); w.classList.toggle('on', on); w.querySelector('span').textContent = { off: 'Петля', arm: 'Играй, запись начнётся сама', rec: 'Нажми, чтобы замкнуть', play: 'Добавить слой', dub: 'Нажми, когда слой готов' }[s]; $('bClr').parentNode.hidden = !loop.layers.length; }
$('bLoop').onclick = () => { audio(); loopBtn(); }; $('bClr').onclick = loopPop;

/* ================= сцена ================= */
const st = $('st'), g = st.getContext('2d'), hc = $('hands'), hg = hc.getContext('2d'), MAKE = ['guitar', 'drums', 'synth', 'harp'];
let hd = 1, W = 1, H = 1, U = 1, CX = 0, CY = 0, dpr = 1, q = 1, objs = [], nid = 1, mode = 'guitar', dt = .016, fx = [];
function resize() { W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio, 1.6, 2100 / Math.max(W, H)) * q; hd = Math.min(devicePixelRatio, 1.25); st.width = Math.round(W * dpr); st.height = Math.round(H * dpr); hc.width = Math.round(W * hd); hc.height = Math.round(H * hd); U = Math.min(W * .5, H * .82); CX = W / 2; CY = H * .5; }
addEventListener('resize', () => { resize(); heroSize(); });
const S = (x, y) => [(x - CX) / U, (y - CY) / U], claims = new Map(), palm = h => [0, 5, 9, 17].reduce((a, i) => [a[0] + h.pts[i][0] / 4, a[1] + h.pts[i][1] / 4], [0, 0]);
const env = { get U() { return U; }, dt: .016, flow: 1, decks: null, F: [], T: [], sticks: [], g: song, now: 0, S, palm: h => palm(h), L: (o, x, y) => { const p = S(x, y); return [(p[0] - o.x) / o.s, (p[1] - o.y) / o.s]; }, P: (o, x, y) => [o.x + x * o.s, o.y + y * o.s], at: t => clock() + t * Math.min(.03, dt), emit, fx: (x, y, r, c, v, a) => fx.push({ x, y, r, c, v, a, t: env.now }), claim: s => { if (env.now - (claims.get(s.id) ?? -1) < .055) return false; claims.set(s.id, env.now); return true; }, save: () => save() };
function add(t, d) { const o = { id: nid++, t, s: 1, ...d }; env.c = cfg[t]; INS[t].init(o, env); objs.push(o); save(); warm(t); return o; }
// заранее посчитать звуки, чтобы первая нота не задерживалась
let warmT = 0, job = 0, tw; const waits = new Map();
function render(a) { // музыка пластинки — в отдельном потоке, а если нельзя, то прямо здесь
  if (tw === undefined) try { tw = new Worker(new URL('./track-worker.js', import.meta.url), { type: 'module' }); tw.onmessage = e => { waits.get(e.data.id)?.[0](e.data.d); waits.delete(e.data.id); }; tw.onerror = () => { tw = null; for (const [r, a] of waits.values()) r(track(...a)); waits.clear(); }; } catch { tw = null; }
  return tw ? new Promise(r => { waits.set(++job, [r, a]); tw.postMessage({ id: job, a }); }) : new Promise(r => setTimeout(() => r(track(...a)), 30));
}
function warm() {
  clearTimeout(warmT); if (!E) return; const q = [], k = { 'Пианино': 'piano', 'Клавесин': 'harpsi' }[cfg.synth.snd];
  if (k && objs.some(o => o.t === 'synth')) { const lo = 12 * (+cfg.synth.oct + 1); for (let m = lo; m < lo + 25; m += k === 'piano' ? 3 : 1) q.push(() => E.key(k, k === 'piano' ? Math.round(m / 3) * 3 : m)); }
  const o = objs.find(o => o.t === 'dj'); if (o) { env.decks ||= [new Deck(E), new Deck(E)]; INS.dj.mix(o, env); env.decks.forEach((d, i) => { const a = [cfg.dj.music, i, song.root, ac.sampleRate], key = a.join(); d.need = key; if (d.key !== key) render(a).then(b => d.need === key && d.load(b, key)); }); o.f.forEach((v, i) => env.decks[i].filter(v)); }
  const go = () => { q.shift()?.(); if (q.length) warmT = setTimeout(go, 12); }; if (q.length) warmT = setTimeout(go, 60);
}
function drop(o) { env.c = cfg[o.t]; INS[o.t].quiet?.(o, env); objs = objs.filter(x => x !== o); save(); }
const r3 = v => +v.toFixed(3), KEEP = { guitar: ['ax', 'ay', 'bx', 'by'], drums: ['x', 'y', 's', 'R', 'cy'], synth: ['x', 'y', 's', 'w'], harp: ['x', 'y', 's', 'w'] };
function save() { store.set('airloom-items', objs.filter(o => KEEP[o.t]).map(o => [o.t, ...KEEP[o.t].map(k => typeof o[k] === 'number' ? r3(o[k]) : o[k] ?? false)])); }
function restore() { for (const [t, ...v] of store.get('airloom-items', []).slice(0, 40)) if (KEEP[t] && v.every(x => Number.isFinite(x) || typeof x === 'boolean')) add(t, Object.fromEntries(KEEP[t].map((k, i) => [k, v[i]]))); }
const calm = () => { for (const o of objs) { env.c = cfg[o.t]; INS[o.t].quiet?.(o, env); } };

/* ---------- выбор инструмента ---------- */
const SAY = {
  guitar: ['Сведи пальцы на обеих руках и растяни между ними струну. Сильнее натянешь — выше звук', 'Щипни струну пальцем. Возьми её за конец, чтобы перетянуть'],
  drums: ['Сложи раскрытые ладони рядом и растяни полотно', 'Вытяни указательный палец, остальные сожми, и появится палочка. Бей резко вниз'],
  synth: ['Сведи пальцы на обеих руках и раскатай клавиши. Шире — больше клавиш', 'Поднеси указательный палец к клавише'],
  harp: ['Сведи пальцы на обеих руках и растяни занавес из струн', 'Проводи по струнам всеми пальцами'],
  trumpet: ['', 'Сведи большой и указательный пальцы, чтобы дуть. Выше рука — выше нота'], theremin: ['', 'Ближе к антенне — выше нота. Выше рука — громче'],
  dj: ['', 'Щипком — «Пуск», пластинки и ручки. Указательным — верхние кнопки'],
};
let tipT = 0, rt = 0; function tip(t, s = 5) { $('tip').hidden = !t; if (t) $('tip').textContent = t; tipT = rt + s; }
function setMode(m) {
  mode = m; store.set('airloom-mode', m);  for (const b of $('dl').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.m === m);
  for (const o of objs.filter(o => !KEEP[o.t] && o.t !== m)) drop(o); E?.sweep(); if (!KEEP[m] && !objs.some(o => o.t === m)) add(m, { x: 0, y: m === 'dj' && !tall() ? -.035 : 0, s: Math.min(INS[m].s, (W - (tall() ? 20 : 150)) / U / 1.92) });
  str = pal = null; guide(); if (!$('set').hidden) drawSet();
}
const say = i => mode === 'guitar' && i && cfg.guitar.mode === 'Скрипка' ? 'Води указательным пальцем поперёк струны, как смычком. Быстрее — громче' : SAY[mode][i];
const has = () => objs.some(o => o.t === mode), guide = () => tip(say(has() ? 1 : 0), has() ? 6 : 1e9);
$('dl').onclick = e => { const m = e.target.closest('button')?.dataset.m; if (!m) return; audio(); const k = { guitar: 'mode', synth: 'snd', dj: 'music' }[m]; if (m !== mode || !k) return setMode(m); const o = CFG[m][k][1]; choose(m, k, o[(o.indexOf(cfg[m][k]) + 1) % o.length]); tip(cfg[m][k], 2); }; // ещё одно нажатие листает режимы
$('bHelp').onclick = () => tip([say(0), say(1), 'Кулак — пауза'].filter(Boolean).join('. '), 10);
$('bDel').onclick = () => { const o = [...objs].reverse().find(o => KEEP[o.t]); if (o) { drop(o); blip(200); guide(); } };
let gone = null; // убранное можно вернуть вторым нажатием
$('bAll').onclick = () => {
  const now = rt, mine = objs.filter(o => KEEP[o.t]); if (gone && now < gone.t && !mine.length) { store.set('airloom-items', gone.v); gone = null; restore(); tip('Вернул всё обратно', 3); return; }
  if (!mine.length) return guide(); gone = { v: store.get('airloom-items', []), t: now + 8 }; grabs.clear(); str = pal = null; for (const o of mine) drop(o); blip(200); tip('Всё убрано. Нажми ещё раз, чтобы вернуть', 8); setTimeout(() => { if (gone && rt >= gone.t) { gone = null; if (camOn && !has()) guide(); } }, 8200);
};
const blip = f => { if (E) E.pluck('ui', 69 + 12 * Math.log2(f / 440), .25, 'Нейлон', 0); };

/* ---------- взять, перенести, перетянуть ---------- */
const grabs = new Map();
function find(x, y, tol) { // что под щипком: сначала концы струн, потом остальное
  const [a, b] = S(x, y), k = tol / U; let best = null, bd = k * 1.25;
  for (const o of objs) if (o.t === 'guitar') for (const [p, X, Y] of [['a', o.ax, o.ay], ['b', o.bx, o.by]]) { const d = hyp(X - a, Y - b); if (d < bd) { bd = d; best = { o, part: p }; } } if (best) return best; bd = k;
  for (const o of objs) if (o.t === 'guitar') { const dx = o.bx - o.ax, dy = o.by - o.ay, t = cl(((a - o.ax) * dx + (b - o.ay) * dy) / (dx * dx + dy * dy)), d = hyp(o.ax + dx * t - a, o.ay + dy * t - b); if (d < bd) { bd = d; best = { o, part: 'mid' }; } } if (best) return best;
  for (const o of [...objs].reverse()) { const d = INS[o.t]; if (o.t === 'drums' ? d.inside(o, a - o.x, b - o.y, 1.15) || (!o.cy && Math.abs(a - o.x) < d.r(o) && b > o.y && b < o.y + d.r(o) * 1.2) : d.box && Math.abs(a - o.x) < d.box(o)[0] * o.s + .03 && Math.abs(b - o.y) < d.box(o)[1] * o.s + .03) return { o, part: 'all' }; } return null;
}
function take(P, f) { const [x, y] = S(P.x, P.y), o = f.o; grabs.set(P.id, { ...f, P, dx: (o.x || 0) - x, dy: (o.y || 0) - y, x0: P.x, y0: P.y, m: o.m, l: o.t === 'guitar' ? INS.guitar.len(o) : 0 }); pair(o); }
function pair(o) { if (o.t === 'guitar') return; const G = [...grabs.values()].filter(q => q.o === o); for (const q of G) { const [x, y] = S(q.P.x, q.P.y); q.dx = o.x - x; q.dy = o.y - y; q.two = null; } if (G.length === 2) { const [a, b] = G, A = S(a.P.x, a.P.y), B = S(b.P.x, b.P.y); a.two = b.two = { a, b, d: hyp(A[0] - B[0], A[1] - B[1]), s: o.s, w: o.w, x: o.x - (A[0] + B[0]) / 2, y: o.y - (A[1] + B[1]) / 2 }; } }
const tall = () => W <= 560 && H > W, inBin = P => (tall() ? P.y > H - 74 : P.x < 72) || P.x > W - 4 || P.y > H - 4 || P.y < 4;
function haul(P) {
  const G = grabs.get(P.id); if (!G) return; const o = G.o, [x, y] = S(P.x, P.y); env.c = cfg[o.t]; if (hyp(P.x - G.x0, P.y - G.y0) > 6) G.moved = true; if (!G.moved) return;
  if (G.part === 'mid') { o.pull = [x, y]; const k = hyp(x - o.ax, y - o.ay) + hyp(x - o.bx, y - o.by); emit('bend', 'g' + o.id, +(o.m + cl((k / G.l - 1) * 14, 0, 7)).toFixed(2)); }
  else if (o.t === 'guitar') { const [fx0, fy0] = G.part === 'a' ? [o.bx, o.by] : [o.ax, o.ay], d = hyp(x - fx0, y - fy0), k = Math.min(1, 1.9 / d); o[G.part + 'x'] = fx0 + (x - fx0) * k; o[G.part + 'y'] = fy0 + (y - fy0) * k; const m = INS.guitar.tune(o, env); if (m !== o.m) { o.m = m; if (env.now - (o.v?.t || 0) < 2) emit('bend', 'g' + o.id, +m.toFixed(2)); else if (env.now - (G.pk || 0) > .09) { G.pk = env.now; E?.pluck('g' + o.id, m, .2, INS.guitar.kind(env.c), INS.guitar.u(o)); } } }
  else if (G.two) { const { a, b, d, s, w, x: X, y: Y } = G.two, A = S(a.P.x, a.P.y), B = S(b.P.x, b.P.y), k = hyp(A[0] - B[0], A[1] - B[1]) / Math.max(.05, d); if (o.w) o.w = cl(w * k, ...LIM[o.t]); else o.s = cl(s * k, .3, 3); o.x = (A[0] + B[0]) / 2 + X; o.y = (A[1] + B[1]) / 2 + Y; }
  else { o.x = x + G.dx; o.y = y + G.dy; } $('dl').classList.toggle('bin', inBin(P) && G.part !== 'mid');
}
function letGo(P) {
  const G = grabs.get(P.id); if (!G) return; grabs.delete(P.id); const o = G.o; $('dl').classList.remove('bin'); env.c = cfg[o.t];
  if (G.part === 'mid') { const p = o.pull; o.pull = null; if (p) { const d = hyp(p[0] - (o.ax + o.bx) / 2, p[1] - (o.ay + o.by) / 2); INS.guitar.pluck(o, env, cl(.45 + d * 1.2, .45, 1), 0, p[1] > (o.ay + o.by) / 2 ? 1 : -1); } return; }
  if (G.moved && inBin(P)) { drop(o); blip(160); return guide(); }
  if (o.t === 'guitar') { if (INS.guitar.len(o) < LIM.guitar[0]) { drop(o); blip(900); return guide(); } if (G.moved) INS.guitar.pluck(o, env, .5, 0); }
  else if (!G.moved && o.t === 'drums' && P.ptr) INS.drums.plate(o, env); pair(o); save();
}

/* ---------- растянуть новое ---------- */
let str = null, pal = null; // str — щипком или мышкой, pal — ладонями
const openHand = h => !h.down && h.open;
function build(a, b, done) { // a и b — точки сцены
  const w = Math.abs(a[0] - b[0]), d = hyp(a[0] - b[0], a[1] - b[1]), x = (a[0] + b[0]) / 2, yy = (a[1] + b[1]) / 2, lim = Math.max(0, H / 2 / U - ({ synth: .19, harp: .38 }[mode] || 0)), y = cl(yy, -lim, lim), [lo, hi] = LIM[mode]; env.c = cfg[mode];
  const k = Math.min(1, hi / (mode === 'guitar' ? d : w || 1)), v = { guitar: { ax: a[0], ay: a[1], bx: b[0], by: b[1] }, drums: { x, y, R: Math.min(hi, d) / 2 }, synth: { x, y, w: w * k }, harp: { x, y, w: w * k } }[mode];
  const ok = (mode === 'guitar' || mode === 'drums' ? d : w) >= lo; if (!done) return { o: { id: 'new', t: mode, s: 1, ...v }, ok }; if (!ok) return null;
  const o = add(mode, v); if (mode === 'drums') { o.born = env.now; blip(330); tip('Ткни полотно пальцем или хлопни ладонью, и оно станет тарелкой', WINDOW); setTimeout(() => { if (mode === 'drums' && o.born !== undefined) tip(SAY.drums[1], 4); }, WINDOW * 1000); } else { if (mode === 'guitar') INS.guitar.pluck(o, env, .6, 0); else blip(520); tip(say(1), 5); } return o;
}
function preview(a, b) {
  const { o, ok } = build(a, b), d = INS[mode]; g.save(); g.globalAlpha = ok ? 1 : .4; env.c = cfg[mode];
  if (mode === 'guitar') { o.m = d.tune({ ...o, m: str?.m }, env); if (str && ok && o.m !== str.m && env.now - (str.pk || 0) > .07) { str.m = o.m; str.pk = env.now; E?.pluck('new', o.m, .2, d.kind(env.c), d.u(o)); } d.live(g, o, env); }
  else if (mode === 'drums') cloth(o.x, o.y, o.R, ok); else { if (mode === 'synth') o.on = new Map(); d.live(g, o, env); const n = d.n(o); if (str && ok && n !== str.n) { str.n = n; blip(420 + n * 26); } } g.restore();
}
function cloth(x, y, R, ok) { g.save(); g.translate(x, y); neon(g, C.pk, .008, O(0, 0, R, R * .36), 'rgba(12,18,46,.5)'); weave(g, C.pk, R, .36, env.now, 1.6); g.restore(); if (ok) label(skinName(R), x, y + R * .36 + .07); }
function label(t, x, y, s = .042) { g.save(); g.translate(x, y); g.scale(s / 20, s / 20); g.font = '700 20px Onest,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(t, 0, 0); g.restore(); }
function palms(T) { // две раскрытые ладони рядом, потом врозь
  if (mode !== 'drums' || grabs.size || str) { pal = null; return; } const now = env.now, hs = h => hyp(h.pts[0][0] - h.pts[9][0], h.pts[0][1] - h.pts[9][1]) / U;
  if (!pal || !pal.a) { const A = T.filter(h => h.n > 3 && !h.busy && openHand(h)); if (A.length === 2) { const p = A.map(h => S(...palm(h))), d = hyp(p[0][0] - p[1][0], p[0][1] - p[1][1]), near = Math.max(.27, (hs(A[0]) + hs(A[1])) * .85), calmH = A.every(h => hyp(h.pts[9][0] - h.prev[9][0], h.pts[9][1] - h.prev[9][1]) / U / h.dt < .7); if (d < near && calmH) { pal ||= { t: now }; if (now - pal.t > .22) pal = { a: A[0].id, b: A[1].id, near, st: 'ready', still: now, ref: [d, ...p[0]] }; return; } } pal = null; return; }
  const A = T.find(h => h.id === pal.a), B = T.find(h => h.id === pal.b), ok = A && B && openHand(A) && openHand(B);
  if (!ok) { pal.lost ||= now; if (now - pal.lost > .16) { if (pal.st === 'pull' && pal.p) build(...pal.p, true); pal = null; } return; } pal.lost = 0;
  const p = [S(...palm(A)), S(...palm(B))], d = hyp(p[0][0] - p[1][0], p[0][1] - p[1][1]), m = Math.min(.09, (hs(A) + hs(B)) * .22), ux = (p[1][0] - p[0][0]) / (d || 1), uy = (p[1][1] - p[0][1]) / (d || 1);
  pal.p = [[p[0][0] + ux * m, p[0][1] + uy * m], [p[1][0] - ux * m, p[1][1] - uy * m]]; if (pal.st === 'ready' && d > pal.near + .07) pal.st = 'pull';
  if (Math.abs(d - pal.ref[0]) > .035 || hyp(p[0][0] - pal.ref[1], p[0][1] - pal.ref[2]) > .05) { pal.ref = [d, ...p[0]]; pal.still = now; }
  if (pal.st === 'pull') { pal.k = cl((now - pal.still - .15) / .55); if (pal.k >= 1 && d - 2 * m > LIM.drums[0]) { build(...pal.p, true); pal = null; } else tip('Замри на мгновение, чтобы закрепить', .4); } else if (now - pal.still > 6) pal = null;
}

/* ---------- мышь и касания: только создавать и двигать ---------- */
const ptrs = new Map();
st.addEventListener('pointerdown', e => {
  audio(); if (!camOn || ptrs.size) return; if (!$('set').hidden) showSet(false); const P = { id: 'p' + e.pointerId, ptr: true, x: e.clientX, y: e.clientY }, f = find(P.x, P.y, e.pointerType === 'mouse' ? 12 : 26); try { st.setPointerCapture(e.pointerId); } catch { }
  if (e.button === 2) { if (f) { drop(f.o); blip(160); guide(); } return; } if (e.button) return; ptrs.set(e.pointerId, P); if (deckDown(P)) return; if (f) take(P, f); else if (MAKE.includes(mode) && !str) str = { a: { x: P.x, y: P.y }, b: P, ptr: true };
});
st.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('pointermove', e => { const P = ptrs.get(e.pointerId); if (P) { P.x = e.clientX; P.y = e.clientY; P.ctl ? deckMove(P) : haul(P); } else if (e.pointerType === 'mouse' && e.target === st) st.style.cursor = camOn && find(e.clientX, e.clientY, 12) ? 'grab' : 'crosshair'; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { const P = ptrs.get(e.pointerId); if (!P) return; ptrs.delete(e.pointerId); if (P.ctl) return deckUp(P); letGo(P); if (str?.b === P) finish(); });
function finish() { const s = str; str = null; if (!s) return; build(S(s.a.x, s.a.y), S(s.b.x, s.b.y), true) || guide(); }
st.addEventListener('wheel', e => { const o = find(e.clientX, e.clientY, 12)?.o; if (!o || o.t === 'guitar') return; const k = e.deltaY < 0 ? 1.06 : 1 / 1.06; if (o.w) o.w = cl(o.w * k, ...LIM[o.t]); else o.s = cl(o.s * k, .3, 3); save(); }, { passive: true });
addEventListener('keydown', e => { if (e.key === 'Escape') showSet(false); });

/* ================= звук: маленькая панель ================= */
const chips = (t, k, l, opts, v, f = x => x) => `<div class="f"><b>${l}</b><div class="chips">${opts.map((o, i) => `<button data-t="${t}" data-k="${k}" data-i="${i}" aria-pressed="${o === v}">${f(o)}</button>`).join('')}</div></div>`;
function drawSet() { const t = mode, y = $('set').scrollTop; $('set').innerHTML = Object.entries(CFG[t]).filter(([k]) => !(t === 'guitar' && k === 'snd' && cfg.guitar.mode !== 'Гитара')).map(([k, [l, o]]) => chips(t, k, l, o, cfg[t][k], x => x === true ? 'Есть' : x === false ? 'Нет' : x)).join('') + (t !== 'drums' ? (t === 'dj' ? '' : chips('song', 'scale', 'Лад', Object.keys(SCALES), song.scale)) + chips('song', 'root', 'От ноты', NOTES.map((_, i) => i), song.root, i => NOTES[i]) : '') + `<div class="f"><label for="v">Громкость</label><input type="range" id="v" min="0" max="1" step=".02" value="${vols[t]}"></div>`; $('set').scrollTop = y; }
function showSet(on) { $('set').hidden = !on; $('bSet').setAttribute('aria-pressed', on); if (on) { drawSet(); $('set').scrollTop = 0; } }
$('bSet').onclick = () => showSet($('set').hidden);
$('set').onclick = e => { const { t, k, i } = e.target.closest('button')?.dataset || {}; if (!k) return; if (t === 'song') choose(t, k, k === 'scale' ? Object.keys(SCALES)[i] : +i); else choose(t, k, CFG[t][k][1][i]); };
function choose(t, k, v) { if (t !== 'dj' && !(t === 'song' && mode === 'dj')) calm(); (t === 'song' ? song : cfg[t])[k] = v; for (const o of objs) if (o.t === 'guitar') { env.c = cfg.guitar; o.m = INS.guitar.tune(o, env); } saveCfg(); warm(); if (!$('set').hidden) drawSet(); }
$('set').oninput = e => { vols[mode] = +e.target.value; audio().vol(mode, vols[mode] / .8); saveCfg(); };

/* ================= камера ================= */
let hands = null, camOn = false;
function screen(on, text) { $('start').hidden = !on; $('dl').hidden = $('dr').hidden = on; $('cam').hidden = on; camOn = !on; $('go').disabled = false; if (text) $('sT').textContent = text; if (on) { showSet(false); tip(''); calm(); heroSize(); } }
$('go').onclick = async () => {
  audio(); $('go').disabled = true; $('sT').textContent = 'Разреши камеру. Видео никуда не отправляется'; hands ||= new Hands($('cam'), { down: hDown, move: hMove, up: hUp, gone: t => hPt.delete(t.id) });
  try { await hands.start('user'); } catch (e) { $('go').disabled = false; $('go').textContent = 'Попробовать ещё раз'; $('sT').textContent = { NotFoundError: 'Камера не найдена. Подключи её и попробуй ещё раз', NotReadableError: 'Камера занята другой программой. Закрой её и попробуй ещё раз' }[e.name] || 'Без камеры Airloom не работает. Разреши доступ. Если окно не появляется, открой сайт в Chrome, Edge или Safari'; return; }
  screen(false); setMode(mode); hands.stream.getVideoTracks()[0]?.addEventListener('ended', () => { hands.stop(); screen(true, 'Камера отключилась. Включи её ещё раз'); });
  const bar = $('load'); try { await loadHands((a, b) => { bar.style.transform = `scaleX(${a / b})`; if (a < b * .99) tip(`Загружаю распознавание рук, это один раз: ${a.toFixed(0)} из ${b.toFixed(0)} МБ`, 3); }); bar.style.transform = ''; bar.style.opacity = 0; if (camOn) guide(); }
  catch (e) { console.error(e); bar.style.transform = ''; hands.stop(); screen(true, 'Не получилось загрузить распознавание рук. Проверь интернет и попробуй ещё раз'); }
};

/* ---------- щипок рукой: взять, растянуть, крутить. Кнопки нажимаются мышкой или касанием ---------- */
const hPt = new Map(), local = (o, P) => env.L(o, P.x, P.y);
function deckDown(P) { const o = mode === 'dj' && objs.find(o => o.t === 'dj'); if (!o) return false; const [x, y] = local(o, P), c = INS.dj.pick(o, x, y); if (!c || [...hPt.values(), ...ptrs.values()].some(q => q !== P && q.ctl && q.ctl.t === c.t && q.ctl.k === c.k)) return false; P.ctl = c; P.o = o; INS.dj.grab(o, env, c, x, y); return true; }
function deckMove(P) { INS.dj.drag(P.o, env, P.ctl, ...local(P.o, P)); }
function deckUp(P) { INS.dj.drop(P.o, env, P.ctl); P.ctl = null; }
function hDown(t) {
  const P = { id: t.id, x: t.rx, y: t.ry, t0: rt }; hPt.set(t.id, P); if (deckDown(P)) { t.busy = true; return; }
  const f = MAKE.includes(mode) && find(P.x, P.y, 40); if (f) { t.busy = true; P.mode = 'obj'; return take(P, f); } P.mode = 'air'; if (!MAKE.includes(mode) || mode === 'drums' || str) return; t.busy = true;
  const o = [...hPt.values()].find(q => q !== P && q.mode === 'air'); if (o) { str = { a: o, b: P }; o.mode = P.mode = 'str'; }
}
function hMove(t) { const P = t.down && hPt.get(t.id); if (!P) return; P.x = t.rx; P.y = t.ry;
  if (P.mode === 'air' && rt - P.t0 < .3) { if (deckDown(P)) { t.busy = true; P.mode = ''; return; } const f = MAKE.includes(mode) && find(P.x, P.y, 30); if (f) { t.busy = true; P.mode = 'obj'; return take(P, f); } } // свёл пальцы чуть мимо
  if (P.ctl) deckMove(P); else if (P.mode === 'obj') haul(P); }
function hUp(t) { const P = hPt.get(t.id); t.busy = false; if (!P) return; hPt.delete(t.id); t.free = env.now + .25; if (P.ctl) return deckUp(P); if (P.mode === 'obj') return letGo(P); if (P.mode === 'str' && str) { const o = str.a === P ? str.b : str.a; finish(); o.mode = 'done'; } }

/* ================= кадр ================= */
function collect() { // пальцы и палочки обеих рук
  const F = env.F = [], T = env.T = hands ? hands.tracks.filter(h => h.n >= 3) : [], wood = cfg.drums.stick === 'Палочки', r = $('set').hidden ? null : $('set').getBoundingClientRect(); env.sticks = [];
  for (const h of T) {
    const old = h.cp, nw = h.n !== h.cn, d = nw && h.ct ? Math.max(.008, (h.time - h.ct) / 1000) : .033; if (nw) { h.cp = h.pts; h.cn = h.n; h.ct = h.time; } const was = nw && old ? old : h.pts; if (nw) h.sp8 = old ? (h.sp8 || 0) * .45 + hyp(h.pts[8][0] - old[8][0], h.pts[8][1] - old[8][1]) / d / U * .55 : 0;
    if (h.down || h.fist || pal?.a || env.now < (h.free || 0)) { h.sp = null; continue; } // щипок и растягивание — не игра
    for (const k of [8, 12, 16, 20, 4]) { const [x, y] = h.pts[k], [px, py] = was[k]; if (r && x > r.left && x < r.right && y > r.top && y < r.bottom) continue; F.push({ id: h.id + ':' + k, tip: k, x, y, px, py, vx: (x - px) / d / U, vy: (y - py) / d / U, sp: h.sp8 || 0, ext: h.ext[k] }); }
    if (mode === 'drums' && wood && !h.point) { h.sp = null; continue; } // палочка есть только при вытянутом указательном
    const p = mode === 'drums' && wood ? rod(h, h.pts)[1] : h.pts[8], q0 = nw && h.sp ? h.sp : p; h.sp = p; if (nw) env.sticks.push({ id: h.id, x: p[0], y: p[1], px: q0[0], py: q0[1], vx: (p[0] - q0[0]) / d / U, vy: (p[1] - q0[1]) / d / U });
  }
}
function rod(h, k) { // палочка продолжает указательный палец; длина зависит от кисти, а не от ракурса, поэтому не мигает
  const a = [k[8][0] - k[5][0], k[8][1] - k[5][1]], b = [k[5][0] - k[0][0], k[5][1] - k[0][1]], x = a[0] * .75 + b[0] * .25, y = a[1] * .75 + b[1] * .25, l = hyp(x, y) || 1, n = h.s * 1.15; return [k[6], [k[8][0] + x / l * n, k[8][1] + y / l * n]];
}
const ease = t => t * t * (3 - 2 * t);
function ghost(now) { // пока пусто, сцена сама показывает движение
  if (!KEEP[mode] || has() || str || pal?.a) return; const t = (now % 4) / 4, k = ease(cl((t - .12) / .42)), a = cl(t / .08) * cl((1 - t) / .12) * .55, w = { guitar: .95, drums: .62, synth: 1, harp: .8 }[mode] * Math.min(1, W / U / 2.1), x = (.05 + (w / 2 - .05) * k), y = -.04; g.save(); g.globalAlpha = a; env.c = cfg[mode];
  if (k > .1) { const { o } = build([-x, y], [x, y]); if (mode === 'guitar') { o.m = INS.guitar.tune(o, env); if (t > .66) o.v = { t: now - (t - .66) * 4, a: .03 }; INS.guitar.live(g, o, env); } else if (mode === 'drums') { g.translate(o.x, o.y); neon(g, C.pk, .008, O(0, 0, o.R, o.R * .36), 0); weave(g, C.pk, o.R, .36, now, 1.6); g.translate(-o.x, -o.y); } else INS[mode].live(g, { ...o, on: null }, env); }
  for (const s of [-1, 1]) { g.save(); g.translate(s * (x + (mode === 'drums' ? .045 : 0)), y); g.scale(s, 1); // рисунок руки: щипок или раскрытая ладонь
    if (mode === 'drums') neon(g, '#fff', .006, p => { p.moveTo(0, .1); p.lineTo(-.005, -.13); p.moveTo(.03, .1); p.lineTo(.035, -.16); p.moveTo(.06, .1); p.lineTo(.075, -.145); p.moveTo(.09, .1); p.lineTo(.115, -.1); p.moveTo(0, .1); p.quadraticCurveTo(.045, .2, .09, .1); p.moveTo(0, .08); p.lineTo(-.045, -.01); });
    else neon(g, '#fff', .006, p => { p.moveTo(0, 0); p.quadraticCurveTo(.02, -.09, .1, -.07); p.moveTo(0, 0); p.quadraticCurveTo(.05, .05, .11, .03); p.moveTo(.1, -.07); p.lineTo(.05, -.15); p.moveTo(.13, -.06); p.lineTo(.1, -.17); p.moveTo(.16, -.04); p.lineTo(.155, -.16); p.moveTo(.1, -.07); p.quadraticCurveTo(.2, -.05, .2, .1); p.moveTo(.11, .03); p.lineTo(.13, .12); }); g.restore(); } g.restore();
}
// Кулак: звук глохнет сразу, движение и столкновения замирают постепенно. Разжал — всё идёт дальше с того же места
let fist = false, run = 1;
function halt() {
  const blow = mode === 'trumpet' && objs.some(o => o.b), on = !blow && hands.tracks.some(h => h.n > 3 && h.fist);
  if (on !== fist) { fist = on; E?.hold(on); if (on) { held = clock(); tip('Пауза. Разожми кулак, и всё продолжится', 1e9); } else { const d = clock() - held; held = null; loop.t0 += d; for (const r of loop.layers) r.next += d; tip(''); if (!has()) guide(); } }
  const was = env.flow; run = cl(run + (on ? -dt / .85 : dt / .4)); env.flow = run * run * (3 - 2 * run); if (env.flow <= .55 && was > .55) for (const o of objs) if (o.t !== 'dj') { env.c = cfg[o.t]; INS[o.t].quiet?.(o, env); }
  if (on) { const k = Math.exp(-dt * 4); for (const o of objs) for (const v of [o.v, o.hit].flat()) if (v) { if (v.a) v.a *= k; if (v.v) v.v *= k; } for (const f of fx) f.v *= k; }
}
let last = 0, fT = 0, fN = 0;
function frame(t) {
  requestAnimationFrame(frame); dt = Math.min(.1, (t - last) / 1000 || .016); last = t; rt = t / 1000; if (!camOn) env.flow = 1; env.now += dt * env.flow; env.dt = dt; const now = env.now;
  if (!camOn) return heroDraw(now); fN++; if (rt - fT > 2) { const f = fN / (rt - fT); if (fT && !document.hidden && f < 36 && q > .5) { q -= .14; resize(); } fT = rt; fN = 0; }
  if (rt > tipT && !$('tip').hidden) tip(''); hands.frame(); halt(); palms(hands.tracks.filter(h => h.n >= 3)); collect(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.translate(CX, CY); g.scale(U, U);
  if (env.decks) for (const d of env.decks) d.tick(dt, env.flow); ghost(now); if (env.flow > .55) for (const o of objs) { env.c = cfg[o.t]; if (![...grabs.values()].some(G => G.o === o)) INS[o.t].step(o, env); }
  for (const o of objs) { env.c = cfg[o.t]; if (INS[o.t].art) { g.save(); g.translate(o.x, o.y); g.scale(o.s, o.s); INS[o.t].art(g); INS[o.t].live(g, o, env); g.restore(); } else if (o.t === 'trumpet') { g.save(); g.translate(o.x, o.y); g.scale(o.s, o.s); INS.trumpet.live(g, o, env); g.restore(); } else INS[o.t].live(g, o, env); }
  if (str) preview(S(str.a.x, str.a.y), S(str.b.x, str.b.y)); if (pal?.p) { preview(...pal.p); if (pal.k > 0) { const { o } = build(...pal.p); neon(g, C.ye, .008, p => p.ellipse(o.x, o.y, o.R + .03, (o.R + .03) * .36, 0, -Math.PI / 2, -Math.PI / 2 + 6.283 * pal.k)); } }
  fx = fx.filter(f => now - f.t < .5); for (const f of fx) { const u = (now - f.t) / .5; g.beginPath(); g.ellipse(f.x, f.y, f.r * (1 + u * .9), f.r * (1 + u * .9) * f.a, 0, 0, 7); g.strokeStyle = f.c; g.globalAlpha = (1 - u) ** 2 * f.v; g.lineWidth = (1.5 + 2.5 * (1 - u) * f.v) / U; g.stroke(); } g.globalAlpha = 1;
  if (loop.len) $('loopP').style.transform = `scaleX(${loop.layers.length ? ((beat() - loop.t0) % loop.len) / loop.len : 0})`; drawHands();
}
function bow([x, y]) { // смычок ложится поперёк ближайшей струны
  const [a, b] = S(x, y); let best = null, bd = .24; for (const o of objs) if (o.t === 'guitar') { const dx = o.bx - o.ax, dy = o.by - o.ay, L = hyp(dx, dy), u = cl(((a - o.ax) * dx + (b - o.ay) * dy) / (L * L)), d = hyp(o.ax + dx * u - a, o.ay + dy * u - b); if (d < bd) { bd = d; best = [-dy / L, dx / L]; } } if (!best) return;
  const [nx, ny] = best, l = U * .3, q = U * .016; hg.lineWidth = 2; hg.strokeStyle = '#f1f5ff'; hg.beginPath(); hg.moveTo(x - nx * l, y - ny * l); hg.lineTo(x + nx * l, y + ny * l); hg.stroke(); hg.lineWidth = 4; hg.strokeStyle = '#ff9d52'; hg.beginPath(); hg.moveTo(x - nx * l, y - ny * l); hg.quadraticCurveTo(x - ny * q * 3, y + nx * q * 3, x + nx * l * 1.05, y + ny * l * 1.05); hg.stroke();
}
let dirty = false;
function drawHands() {
  const A = hands.tracks; if (!A.length && !dirty) return; dirty = A.length > 0; hg.setTransform(hd, 0, 0, hd, 0, 0); hg.clearRect(0, 0, W, H); hg.lineCap = hg.lineJoin = 'round';
  const many = mode === 'harp' || (mode === 'synth' && cfg.synth.fing === 'Все пальцы'), dot = (x, y, r, c) => { hg.beginPath(); hg.arc(x, y, r, 0, 7); hg.fillStyle = c; hg.fill(); };
  for (const t of A) {
    const k = hands.tk.glide(t, dt); if (t.vis < .02) continue; hg.globalAlpha = t.vis; const p = new Path2D(); for (const l of LINKS) l.forEach((i, j) => j ? p.lineTo(...k[i]) : p.moveTo(...k[i]));
    hg.lineWidth = 5; hg.strokeStyle = 'rgba(6,9,26,.32)'; hg.stroke(p); hg.lineWidth = 1.6; hg.strokeStyle = 'rgba(63,227,255,.7)'; hg.stroke(p); for (const i of [0, 5, 9, 13, 17]) dot(...k[i], 2.4, '#3fe3ff');
    if (mode === 'drums' && t.point && !t.down && cfg.drums.stick === 'Палочки') { const [a, b] = rod(t, k); for (const [w, c] of [[11, '#ffe15a'], [7.5, '#0a0f2a']]) { hg.beginPath(); hg.moveTo(...a); hg.lineTo(...b); hg.lineWidth = w; hg.strokeStyle = c; hg.stroke(); } dot(...b, 8, '#ffe15a'); dot(...b, 5.5, '#0a0f2a'); }
    else if (t.down) { dot((k[4][0] + k[8][0]) / 2, (k[4][1] + k[8][1]) / 2, 10, '#ff4fa3'); dot((k[4][0] + k[8][0]) / 2, (k[4][1] + k[8][1]) / 2, 5, '#fff'); } else for (const i of many ? [8, 12, 16, 20] : [8]) if (t.ext[i]) dot(...k[i], 5.5, '#ff4fa3');
    if (t.fist) { const c = [0, 5, 9, 13, 17].reduce((a, i) => [a[0] + k[i][0] / 5, a[1] + k[i][1] / 5], [0, 0]); hg.lineWidth = 3; hg.strokeStyle = '#ff4fa3'; hg.beginPath(); hg.arc(...c, t.s * .95, -1.57, -1.57 + 6.283 * (1 - run * .999)); hg.stroke(); }
    else if (mode === 'guitar' && cfg.guitar.mode === 'Скрипка' && t.ext[8] && !t.down) bow(k[8]);
  } hg.globalAlpha = 1;
}

/* ---------- название, сотканное из нитей ---------- */
const hero = $('hero'), hx = hero.getContext('2d'); let hm = null, hw = 0, hh = 0, hk = 1, th = [], hl = null, hy0 = null;
function heroSize() {
  const r = hero.getBoundingClientRect(); if (!r.width) return; hw = r.width; hh = r.height; hk = Math.min(devicePixelRatio, 2); hero.width = hw * hk; hero.height = hh * hk; const m = document.createElement('canvas'); m.width = hero.width; m.height = hero.height; const c = m.getContext('2d'); let f = Math.min(hw * .2, hh * .5); c.scale(hk, hk); c.font = `800 ${f}px Unbounded,Onest,sans-serif`; f *= Math.min(1, hw * .86 / c.measureText('Airloom').width); c.font = `800 ${f}px Unbounded,Onest,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Airloom', hw / 2, hh * .56); hm = m;
  const gap = Math.max(5, f / 21), n = Math.ceil(hh / gap); th = Array.from({ length: n }, (_, i) => ({ y: (i + .5) * gap, a: 0, t: 0, x: .5, c: `hsl(${186 + 146 * cl(((i + .5) * gap - hh * .56 + f * .42) / (f * .8))},100%,${68 + 5 * Math.sin(i * 1.9)}%)` })); th.gap = gap; hl = null;
}
function heroDraw(now) {
  if (!hm) return; hl ||= Object.assign(document.createElement('canvas'), { width: hero.width, height: hero.height }); const l = hl.getContext('2d'); l.setTransform(hk, 0, 0, hk, 0, 0); l.clearRect(0, 0, hw, hh); hx.setTransform(hk, 0, 0, hk, 0, 0); hx.clearRect(0, 0, hw, hh); const idle = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : .9;
  for (const s of th) { const age = now - s.t, a = s.a * Math.exp(-age * 2.1), p = new Path2D(); for (let x = 0; x <= hw + 10; x += 10) { const u = x / hw; p.lineTo(x, s.y + idle * Math.sin(u * 7 + now * .8 + s.y * .05) + a * Math.exp(-(((u - s.x) * 3.2) ** 2)) * Math.sin(age * 46)); } hx.strokeStyle = a > .3 ? 'rgba(120,225,255,.55)' : 'rgba(96,140,235,.24)'; hx.lineWidth = 1; hx.stroke(p); l.strokeStyle = s.c; l.lineWidth = th.gap * .44; l.stroke(p); }
  l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'destination-in'; l.drawImage(hm, 0, 0); l.globalCompositeOperation = 'source-over'; hx.setTransform(1, 0, 0, 1, 0, 0); hx.drawImage(hl, 0, 0);
}
hero.addEventListener('pointerdown', () => audio()); hero.addEventListener('pointerleave', () => hy0 = null);
hero.addEventListener('pointermove', e => { const r = hero.getBoundingClientRect(), y = e.clientY - r.top, x = e.clientX - r.left; if (hy0 !== null) { let k = 0; th.forEach((s, i) => { if ((hy0 < s.y) !== (y < s.y)) { s.a = Math.min(14, 3 + Math.abs(y - hy0) * .5); s.t = env.now; s.x = x / hw; if (E && ac.state === 'running' && k++ < 3) E.pluck('hero' + i, 84 - 12 * Math.floor(i / 6) + [9, 7, 4, 2, 0][i % 5] - 12, .2, 'harp', 0, clock() + k * .02); } }); } hy0 = y; });
document.addEventListener('visibilitychange', () => { if (document.hidden) calm(); });

resize(); const m0 = store.get('airloom-mode', 'guitar'); if (INS[m0]) mode = m0; restore(); heroSize(); loopDraw();
window.__ok = 1; window.airloom = { get objs() { return objs; }, get E() { return E; }, get ac() { return ac; }, env, cfg, song, loop, audio, setMode, add, drop, screen, hcb: { down: hDown, move: hMove, up: hUp }, set hands(h) { hands = h; }, get hands() { return hands; }, get U() { return U; }, get str() { return str; }, get pal() { return pal; }, px: (x, y) => [CX + x * U, CY + y * U], clear() { for (const o of [...objs]) drop(o); } };
requestAnimationFrame(frame);
