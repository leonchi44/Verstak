import { Engine } from './audio.js';
import { INS, ORDER, CFG, KIT, SCALES, NOTES, size, tint } from './instruments.js';
import { Hands, loadHands, LINKS } from './hands.js';

const $ = id => document.getElementById(id), cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
await Promise.race([Promise.all(['600 20px Onest', '800 20px Onest'].map(f => document.fonts.load(f, 'Яя12')).concat(document.fonts.load('800 20px Unbounded', 'Airloom'))), new Promise(r => setTimeout(r, 2500))]).catch(() => { });

/* ================= настройки ================= */
const cfg = {}, song = { root: 0, scale: 'Мажор' }, vols = {}, saved = store.get('airloom-cfg', {});
for (const t of ORDER) { cfg[t] = {}; for (const [k, [, opts, d]] of Object.entries(CFG[t])) cfg[t][k] = opts.includes(saved.cfg?.[t]?.[k]) ? saved.cfg[t][k] : d; vols[t] = Number.isFinite(saved.vols?.[t]) ? cl(saved.vols[t]) : .8; }
if (SCALES[saved.song?.scale]) song.scale = saved.song.scale; if (saved.song?.root >= 0 && saved.song.root < 12) song.root = saved.song.root | 0;
const save = () => store.set('airloom-cfg', { cfg, vols, song });

/* ================= звук ================= */
let ac = null, E = null;
function audio() {
  if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); E = new Engine(ac); for (const t of ORDER) E.vol(t, vols[t] / .8); }
  if (ac.state !== 'running') ac.resume(); return E;
}
// Петля хранит не звук, а сами ноты, поэтому слоёв может быть сколько угодно
const loop = { st: 'off', t0: 0, len: 0, layers: [], rec: null, on: new Map() };
const clock = () => ac ? ac.currentTime : 0;
function emit(m, ...a) {
  if (!E) return; E[m](...a);
  if (loop.st === 'arm') { loop.st = 'rec'; loop.t0 = clock(); loop.rec = []; }
  if (loop.rec) {
    const t = loop.st === 'rec' ? clock() - loop.t0 : (clock() - loop.t0) % loop.len, n = { drum: 4, pluck: 4, on: 5, bright: 2, off: 1, sing: 5 }[m]; loop.rec.push({ t, m, a: a.slice(0, n) });
    if (m === 'on') loop.on.set(a[0], ['off', a[0]]); if (m === 'off') loop.on.delete(a[0]); if (m === 'sing') a[3] > 0 ? loop.on.set(a[0], ['sing', a[0], a[1], a[2], 0]) : loop.on.delete(a[0]);
  }
}
function loopBtn() {
  const now = clock();
  if (loop.st === 'off') { loop.st = 'arm'; toast('Играй: запись начнётся с первой ноты'); }
  else if (loop.st === 'arm') loop.st = loop.layers.length ? 'play' : 'off';
  else if (loop.st === 'rec') { loop.len = Math.max(.4, now - loop.t0); loop.t0 = now; closeLayer(loop.len - .01); loop.st = 'play'; toast('Петля играет по кругу. Нажми ещё раз, чтобы добавить слой'); }
  else if (loop.st === 'play') { loop.st = 'dub'; loop.rec = []; loop.on.clear(); }
  else if (loop.st === 'dub') { closeLayer((now - loop.t0) % loop.len); loop.st = 'play'; }
  loopDraw();
}
function closeLayer(t) { for (const [m, ...a] of loop.on.values()) loop.rec.push({ t, m, a }); loop.on.clear(); const r = loop.rec.sort((a, b) => a.t - b.t); loop.rec = null; if (r.length) { loop.layers.push(r); r.next = loop.t0 + (loop.st === 'rec' ? 0 : Math.ceil((clock() - loop.t0) / loop.len) * loop.len); r.i = 0; r.id = 'L' + loop.layers.length + ':'; } }
function loopTick() { // заранее ставит ноты в очередь
  if (!loop.layers.length) return; const now = clock();
  for (const r of loop.layers) for (let k = 0; k < 400; k++) { const e = r[r.i], w = r.next + e.t; if (w > now + .13) break; if (w > now - .25) E[e.m](...(e.m === 'drum' ? e.a : [r.id + e.a[0], ...e.a.slice(1)]), w); if (++r.i >= r.length) { r.i = 0; r.next += loop.len; } }
}
setInterval(loopTick, 30);
function loopPop() { const r = loop.layers.pop(); if (r) for (const id of [...E.v.keys()]) if (id.startsWith(r.id)) { const v = E.v.get(id); E.v.delete(id); v.g.gain.cancelScheduledValues(0); v.g.gain.setTargetAtTime(0, clock(), .03); v.o.forEach(q => q.stop(clock() + .3)); } loop.rec = null; loop.on.clear(); loop.st = loop.layers.length ? 'play' : 'off'; loopDraw(); }
function loopDraw() { const s = loop.st; $('bLoop').setAttribute('aria-pressed', s === 'arm' || s === 'rec' || s === 'dub'); $('loopT').textContent = { off: 'Петля', arm: 'Играй', rec: 'Замкнуть', play: 'Ещё слой', dub: 'Готово' }[s]; $('bClr').hidden = !loop.layers.length; }
$('bLoop').onclick = () => { audio(); loopBtn(); }; $('bClr').onclick = loopPop;

/* ================= сцена ================= */
const st = $('st'), g = st.getContext('2d'), hc = $('hands'), hg = hc.getContext('2d');
let W = 1, H = 1, U = 1, CX = 0, CY0 = 0, dpr = 1, q = 1, objs = [], nid = 1;
const small = () => W < 620, land = () => W > H;
function resize() { W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio, 2) * q; for (const c of [st, hc]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } U = Math.min(W * .5, H * .82); CX = W / 2; CY0 = H * .54; }
addEventListener('resize', () => { resize(); heroSize(); });
const types = () => ORDER.filter(t => objs.some(o => o.t === t));
function slots(n) { // места: один по центру, несколько — рядом
  const hx = W / 2 / U, hy = (H - 70) / 2 / U; if (n === 1) return [[0, 0, 1]];
  if (land()) return n === 2 ? [[-hx * .5, 0, hx * .5], [hx * .5, 0, hx * .5]] : [[-hx * .5, -hy * .46, .52 * hx], [hx * .5, -hy * .46, .52 * hx], n === 3 ? [0, hy * .5, .52 * hx] : [-hx * .5, hy * .5, .52 * hx], [hx * .5, hy * .5, .52 * hx]].map(([x, y, s]) => [x, y, Math.min(s, hy * .92)]);
  return Array.from({ length: n }, (_, i) => [0, -hy + (i + .5) * 2 * hy / n, Math.min(1, 1.7 * hy / n)]);
}
const Z = ['kick', 'tom1', 'tom2', 'tom3', 'snare', 'hat', 'crash', 'ride'];
function make(t, [x, y, s]) { if (t === 'drums') return Z.map(k => ({ id: nid++, t, k, x: x + KIT[k][0] * s, y: y + KIT[k][1] * s, s })); return [{ id: nid++, t, x, y, s: s * INS[t].s * (s < 1 && INS[t].h > 1.1 ? .9 : 1) }]; }
function stage(ts) { calm(); E?.sweep(); const S = slots(ts.length); if (ts.length === 1 && land()) S[0] = { drums: [0, .08, .88], guitar: [0, .13, 1], synth: [0, .17, 1] }[ts[0]] || S[0]; // лицо остаётся открытым
  objs = ts.flatMap((t, i) => make(t, S[i])); objs.forEach(o => INS[o.t].init(o)); pick(null); warm(ts); store.set('airloom-stage', ts); drawCards(); if (!$('set').hidden) drawSet(); }
function warm(ts) { // заранее готовит ноты, чтобы первая не опоздала
  if (!E) return; const jobs = []; if (ts.includes('drums')) for (const k of Object.keys(KIT)) jobs.push(() => E.drum(k, 0, cfg.drums.kit)); if (ts.includes('guitar')) { const o = objs.find(o => o.t === 'guitar'), c = o.ch; for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) jobs.push(() => { const k = o.ch; o.ch = j; const f = INS.guitar.shape(o, cfg.guitar)[i]; o.ch = k; if (f !== 'x') E.pluck('w' + i, [40, 45, 50, 55, 59, 64][i] + +f, 0, cfg.guitar.snd); }); } if (ts.includes('harp')) for (let i = 0; i < 15; i++) jobs.push(() => E.pluck('wh' + i, INS.harp.m({ g: song }, i), 0, 'harp'));
  (function run() { const t = performance.now(); while (jobs.length && performance.now() - t < 7) jobs.shift()(); if (jobs.length) setTimeout(run, 12); })();
}
const env = { F: [], T: [], sticks: [], valves: [false, false, false], g: song, now: 0, k: o => U * o.s, L: (o, x, y) => [(x - CX - o.x * U) / (U * o.s), (y - CY0 - o.y * U) / (U * o.s)], P: (o, x, y) => [CX + (o.x + x * o.s) * U, CY0 + (o.y + y * o.s) * U], at: t => clock() + t * Math.min(.03, env.dt), emit, fx: (x, y, r, c, v, a) => fx.push({ x, y, r, c, v, a, t: env.now }), top: (o, f) => at(f.x, f.y) === o, claim: (s, o) => { const m = claims.get(s.id); if (m && env.now - m < .055) return false; claims.set(s.id, env.now); return true; } };
const claims = new Map(); let fx = [], dt = .016;
Object.defineProperties(env, { U: { get: () => U }, dt: { get: () => dt }, small: { get: small } });
function hitObj(o, x, y) { const [a, b] = env.L(o, x, y), d = INS[o.t]; if (d.inside) return d.inside(o, a, b, 1.1); const [w, h] = size(o); return Math.abs(a) < w / 2 && Math.abs(b) < h / 2 + .03; }
function at(x, y) { for (let i = objs.length; i--;) if (hitObj(objs[i], x, y)) return objs[i]; return null; }
function calm() { for (const o of objs) { env.c = cfg[o.t]; INS[o.t].quiet?.(o, env); } }

/* ---------- картинки инструментов ---------- */
function sprite(o) {
  const d = INS[o.t], k = U * o.s * dpr, key = o.t + (o.k || '') + (cfg[o.t].snd || cfg[o.t].kit || ''); if (o.sp && o.sp.key === key && (o.sp.k === k || held(o))) return o.sp;
  const [w, h] = size(o), pad = .14, c = document.createElement('canvas'); c.width = Math.max(2, Math.ceil((w + pad * 2) * k)); c.height = Math.max(2, Math.ceil((h + pad * 2) * k)); const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, c.width / 2, c.height / 2); d.art(x, o, cfg[o.t]); return o.sp = { key, k, c, w: c.width / k, h: c.height / k };
}
function paint(x, o, e) {
  const d = INS[o.t], p = sprite(o); x.save(); x.translate(CX + o.x * U, CY0 + o.y * U); x.scale(U * o.s, U * o.s); const [r, dy] = d.sway ? d.sway(o, e) : [0, 0]; if (r) x.rotate(r); if (dy) x.translate(0, dy);
  x.globalAlpha = camOn ? .88 : 1; x.drawImage(p.c, -p.w / 2, -p.h / 2, p.w, p.h); d.live(x, o, e); x.restore();
}

/* ================= указатели: мышь и пальцы на экране ================= */
const ptrs = new Map(); let arr = false, pickd = null;
st.addEventListener('pointerdown', e => { audio(); if (e.button) return; try { st.setPointerCapture(e.pointerId); } catch { } const P = { id: 'p' + e.pointerId, ptr: true, tip: 8, ext: true, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, fresh: true, lt: performance.now() }; if (arr) grab(P); ptrs.set(e.pointerId, P); });
addEventListener('pointermove', e => { const P = ptrs.get(e.pointerId); if (!P) return; P.x = e.clientX; P.y = e.clientY; if (arr) drag(P); });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { const P = ptrs.get(e.pointerId); if (!P) return; P.dead = true; if (arr || !P.fresh) ptrs.delete(e.pointerId); drop(P); });
const grabs = new Map(), held = o => [...grabs.values()].some(G => G.o === o);
function grab(P) { const o = at(P.x, P.y); pick(o); if (!o) return false; grabs.set(P.id, { o, P, dx: o.x - P.x / U, dy: o.y - P.y / U }); pair(o); return true; }
function pair(o) { const G = [...grabs.values()].filter(q => q.o === o); for (const q of G) { q.dx = o.x - q.P.x / U; q.dy = o.y - q.P.y / U; } if (G.length === 2) { const [a, b] = G; a.two = b.two = { d: Math.hypot(a.P.x - b.P.x, a.P.y - b.P.y), s: o.s, x: o.x - (a.P.x + b.P.x) / 2 / U, y: o.y - (a.P.y + b.P.y) / 2 / U, a, b }; } else for (const q of G) q.two = null; }
function drag(P) { const G = grabs.get(P.id); if (!G) return; const o = G.o, hx = W / 2 / U, hy = H / 2 / U; if (G.two) { const { a, b, d, s, x, y } = G.two; o.s = cl(s * Math.hypot(a.P.x - b.P.x, a.P.y - b.P.y) / Math.max(40, d), .2, 2.4); o.x = (a.P.x + b.P.x) / 2 / U + x; o.y = (a.P.y + b.P.y) / 2 / U + y; } else { o.x = P.x / U + G.dx; o.y = P.y / U + G.dy; } o.x = cl(o.x, -hx, hx); o.y = cl(o.y, -hy * .9, hy * .9); tools(); }
function drop(P) { const G = grabs.get(P.id); if (!G) return; grabs.delete(P.id); pair(G.o); }
st.addEventListener('wheel', e => { if (!arr) return; const o = at(e.clientX, e.clientY); if (o) { pick(o); zoom(o, e.deltaY < 0 ? 1.06 : 1 / 1.06); } }, { passive: true });
const zoom = (o, k) => { o.s = cl(o.s * k, .2, 2.4); tools(); };
function pick(o) { pickd = o; tools(); }
function tools() { const t = $('ot'), o = pickd; t.hidden = !arr; if (!arr) return; for (const b of t.querySelectorAll('[data-z]:not([data-z=r])')) b.hidden = !o; const y = o ? CY0 + (o.y + size(o)[1] / 2 * o.s) * U + 12 : H - 90; t.style.left = cl(o ? CX + o.x * U : W / 2, Math.min(190, W / 2), Math.max(W - 190, W / 2)) + 'px'; t.style.top = Math.min(H - 84, y) + 'px'; }
$('ot').onclick = e => { const z = e.target.closest('button')?.dataset.z; if (!z) return; if (z === 'r') return stage(types()); if (!pickd) return; if (z === 'x') { objs = objs.filter(o => o !== pickd); pick(null); drawCards(); store.set('airloom-stage', types()); } else zoom(pickd, z === '1' ? 1.12 : 1 / 1.12); };
function setArr(on) { arr = on; document.body.classList.toggle('arr', on); calm(); grabs.clear(); ptrs.clear(); $('bArr').setAttribute('aria-pressed', on); pick(null); if (on) { if (!$('set').hidden) showSet(false); toast('Возьми инструмент и поставь куда удобно'); } }
$('bArr').onclick = () => setArr(!arr);

/* ================= клавиатура ================= */
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('veil').hidden) return help(false); if (!$('set').hidden) return showSet(false); if (arr) return setArr(false); if (!$('menu').hidden && objs.length) return menu(false); }
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !$('menu').hidden || !$('veil').hidden || e.target.tagName === 'INPUT') return; if (e.code === 'Space' && objs.length) { e.preventDefault(); document.activeElement?.blur?.(); } audio(); keyAll(e.code, true);
});
addEventListener('keyup', e => keyAll(e.code, false));
function keyAll(c, d) { const t0 = objs[0]?.t; if (d) for (const o of objs) if (o.t === t0) { env.c = cfg[o.t]; INS[o.t].key?.(o, env, c, true); } if (!d) for (const o of objs) { env.c = cfg[o.t]; INS[o.t].key?.(o, env, c, false); } }

/* ================= меню ================= */
const cards = $('cards');
for (const t of ORDER) {
  const b = document.createElement('div'); b.className = 'card'; b.dataset.t = t; b.innerHTML = `<button data-go="${t}"><canvas width="360" height="330"></canvas><strong>${INS[t].name}</strong><small>${{ synth: 'Клавиши под пальцами', guitar: 'Аккорды и бой по струнам', drums: 'Палочки уже в руках', trumpet: 'Щипок вместо дыхания', harp: 'Все десять пальцев', theremin: 'Звук без прикосновений' }[t]}</small></button><button class="add" data-add="${t}" hidden></button>`; cards.append(b);
}
function thumbs() {
  for (const t of ORDER) {
    const c = cards.querySelector(`[data-t=${t}] canvas`), x = c.getContext('2d'), sv = [W, H, U, CX, CY0, dpr]; x.clearRect(0, 0, 360, 330); W = 1200; H = 900; dpr = 1; CX = 180; CY0 = 165; U = { synth: 168, guitar: 158, drums: 178, trumpet: 250, harp: 232, theremin: 172 }[t];
    if (t === 'trumpet') { x.save(); x.translate(180, 172); x.scale(U, U); x.rotate(-.14); INS.trumpet.horn(x); x.restore(); } else { if (t === 'synth' || t === 'guitar') { x.translate(180, 165); x.rotate(-.1); x.translate(-180, -165); } const os = make(t, [0, t === 'drums' ? .02 : 0, 1]); for (const o of os) { INS[t].init(o); if (INS[t].size === undefined) o.s = 1; env.c = cfg[t]; paint(x, o, env); } x.setTransform(1, 0, 0, 1, 0, 0); }
    [W, H, U, CX, CY0, dpr] = sv;
  }
}
function drawCards() { const on = types(); for (const c of cards.children) { const t = c.dataset.t, a = c.querySelector('.add'), is = on.includes(t); c.classList.toggle('on', is); a.hidden = !on.length || (is && on.length === 1); a.textContent = is ? 'Убрать' : 'Добавить'; } $('mBack').hidden = !on.length; }
cards.onclick = e => {
  const b = e.target.closest('button'); if (!b) return; audio(); const { go, add } = b.dataset;
  if (go) { stage([go]); menu(false); if (!tried) camera(true); toast(INS[go].say, 0, 6000); }
  if (add) { const on = types(); if (on.includes(add)) stage(on.filter(t => t !== add)); else if (on.length >= 4) toast('На сцене помещается четыре инструмента. Убери один, чтобы добавить новый'); else { stage([...on, add]); toast(`${INS[add].name}: добавлено на сцену`); } }
};
function menu(on) { if (on) { calm(); setArr(false); showSet(false); } $('menu').hidden = !on; $('bar').hidden = on; drawCards(); if (on) heroSize(); }
$('bMenu').onclick = () => menu(true); $('mBack').onclick = () => menu(false); $('mHelp').onclick = $('bHelp').onclick = () => help(true);
$('mNoCam').onclick = () => { audio(); tried = true; camera(false); if (!objs.length) stage(['synth']); menu(false); toast('Играй мышкой, пальцами на экране или на клавиатуре'); };
function help(on) { on ? $('help').show() : $('help').close(); $('veil').hidden = !on; if (on) $('help').scrollTop = 0; }
$('hX').onclick = $('veil').onclick = () => help(false);

/* ---------- название, сотканное из нитей ---------- */
const hero = $('hero'), hx = hero.getContext('2d'); let hm = null, hw = 0, hh = 0, hk = 1, th = [];
function heroSize() {
  const r = hero.getBoundingClientRect(); if (!r.width) return; hw = r.width; hh = r.height; hk = Math.min(devicePixelRatio, 2); hero.width = hw * hk; hero.height = hh * hk;
  const m = document.createElement('canvas'); m.width = hero.width; m.height = hero.height; const c = m.getContext('2d'); let f = Math.min(hw * .19, hh * .62); c.scale(hk, hk); c.font = `800 ${f}px Unbounded,Onest,sans-serif`; f *= Math.min(1, hw * .86 / c.measureText('Airloom').width); c.font = `800 ${f}px Unbounded,Onest,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Airloom', hw / 2, hh * .54); hm = m;
  const gap = Math.max(5, f / 21), n = Math.ceil(hh / gap); th = Array.from({ length: n }, (_, i) => ({ y: (i + .5) * gap, a: 0, t: 0, x: .5, c: `hsl(${(322 + 96 * i / n) % 360},100%,${70 + 9 * Math.sin(i * 1.9)}%)` })); th.gap = gap; hl = null;
}
let hl = null;
function heroDraw(now) {
  if (!hm) return; hl ||= document.createElement('canvas'); if (hl.width !== hero.width) { hl.width = hero.width; hl.height = hero.height; } const l = hl.getContext('2d'); l.setTransform(hk, 0, 0, hk, 0, 0); l.clearRect(0, 0, hw, hh); hx.setTransform(hk, 0, 0, hk, 0, 0); hx.clearRect(0, 0, hw, hh); const calmM = matchMedia('(prefers-reduced-motion:reduce)').matches;
  for (const s of th) {
    const age = now - s.t, a = s.a * Math.exp(-age * 2.1), idle = calmM ? 0 : .9, p = new Path2D(); for (let x = 0; x <= hw + 10; x += 10) { const u = x / hw, e = Math.exp(-(((u - s.x) * 3.2) ** 2)); p.lineTo(x, s.y + idle * Math.sin(u * 7 + now * .8 + s.y * .05) + a * e * Math.sin(age * 46)); }
    hx.strokeStyle = a > .3 ? 'rgba(160,190,255,.5)' : 'rgba(120,152,225,.26)'; hx.lineWidth = 1; hx.stroke(p); l.strokeStyle = s.c; l.lineWidth = th.gap * .62; l.stroke(p);
  }
  l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'destination-in'; l.drawImage(hm, 0, 0); l.globalCompositeOperation = 'source-over'; hx.setTransform(1, 0, 0, 1, 0, 0); hx.drawImage(hl, 0, 0);
}
let hy0 = null; hero.addEventListener('pointerleave', () => hy0 = null);
hero.addEventListener('pointermove', e => { const r = hero.getBoundingClientRect(), y = e.clientY - r.top, x = e.clientX - r.left; if (hy0 !== null) { const P = [0, 2, 4, 7, 9]; let k = 0; th.forEach((s, i) => { if ((hy0 < s.y) !== (y < s.y)) { s.a = Math.min(14, 3 + Math.abs(y - hy0) * .5); s.t = env.now; s.x = x / hw; if (E && ac.state === 'running' && k++ < 3) E.pluck('hero' + i, 84 - 12 * Math.floor(i / 5 * .8) + P[4 - i % 5] - 12, .22, 'harp', clock() + k * .02); } }); } hy0 = y; });

/* ================= панель звука ================= */
const XI = '<button class="x" data-x aria-label="Закрыть"><svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
const chips = (t, k, l, opts, v, f = x => x) => `<div class="f"><b>${l}</b><div class="chips">${opts.map((o, i) => `<button data-t="${t}" data-k="${k}" data-i="${i}" aria-pressed="${o === v}">${f(o)}</button>`).join('')}</div></div>`;
function drawSet() {
  const on = types(), y = $('set').scrollTop, tonal = on.some(t => t !== 'drums' && t !== 'guitar');
  $('set').innerHTML = XI + on.map(t => `<h2>${INS[t].name}</h2>` + Object.entries(CFG[t]).map(([k, [l, o]]) => chips(t, k, l, o, cfg[t][k], x => x === true ? 'Есть' : x === false ? 'Нет' : x)).join('') + `<div class="f"><label for="v-${t}">Громкость</label><input type="range" id="v-${t}" data-v="${t}" min="0" max="1" step=".02" value="${vols[t]}"></div>`).join('') + (tonal ? '<h2>Ноты</h2>' + chips('song', 'scale', 'Лад', Object.keys(SCALES), song.scale) + chips('song', 'root', 'Начинается с', NOTES.map((_, i) => i), song.root, i => NOTES[i]) : ''); $('set').scrollTop = y;
}
function showSet(on) { $('set').hidden = !on; $('bSet').setAttribute('aria-pressed', on); if (on) { if (arr) setArr(false); drawSet(); $('set').scrollTop = 0; } }
$('bSet').onclick = () => showSet($('set').hidden);
$('set').onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) return showSet(false); const { t, k, i } = b.dataset; if (!k) return; calm(); if (t === 'song') song[k] = k === 'scale' ? Object.keys(SCALES)[i] : +i; else cfg[t][k] = CFG[t][k][1][i]; for (const o of objs) if (o.t === t && o.on) o.on.clear(); save(); warm(types()); drawSet(); };
$('set').oninput = e => { const t = e.target.dataset.v; if (t) { vols[t] = +e.target.value; audio().vol(t, vols[t] / .8); save(); } };

function toast(t, bad, ms) { const d = document.createElement('div'), T = $('toast'); d.textContent = t; if (bad) d.className = 'bad'; for (const c of [...T.children]) if (c.id !== 'load') c.remove(); T.append(d); setTimeout(() => d.remove(), ms || (bad ? 7000 : 3800)); }

/* ================= камера ================= */
let hands = null, camOn = false, tried = false;
function camUI() { $('bCam').setAttribute('aria-pressed', camOn); $('cam').hidden = hc.hidden = !camOn; document.body.classList.toggle('ar', camOn); }
async function camera(on) {
  if (!on) { hands?.stop(); camOn = false; hPt.clear(); document.querySelectorAll('.hot').forEach(x => x.classList.remove('hot')); $('load')?.remove(); return camUI(); }
  tried = true; hands ||= new Hands($('cam'), { down: hDown, move: hMove, up: hUp, gone: t => { hPt.delete(t.id); heat(t, null); } });
  try { await hands.start('user'); } catch (e) { toast(e.name === 'NotFoundError' ? 'Камера не найдена. Пока можно играть мышкой, пальцами на экране или клавиатурой' : 'Камера не открылась. Разреши к ней доступ и нажми кнопку с камерой. Пока можно играть мышкой или клавиатурой', 1); return; }
  camOn = true; camUI(); const d = document.createElement('div'); d.id = 'load'; d.innerHTML = '<span>Учусь видеть руки</span><progress max="1" value="0"></progress>'; if (!$('load')) $('toast').prepend(d);
  try { await loadHands((a, b) => { d.querySelector('progress').value = a / b; d.querySelector('span').textContent = a < b * .99 ? `Учусь видеть руки: ${a.toFixed(0)} из ${b.toFixed(0)} МБ, один раз` : 'Почти готово'; }); d.remove(); if (camOn) toast('Вижу. Подними руки и играй', 0, 3000); }
  catch (e) { console.error(e); d.remove(); toast('Руки распознать не получилось. Можно играть мышкой, пальцами на экране или клавиатурой', 1); }
}
$('bCam').onclick = () => { audio(); camera(!camOn); };

/* ---------- руки и кнопки ---------- */
const hPt = new Map(), BTN = 'button:not(:disabled),input', OFF = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]];
function uiAt(x, y) { let base = null; for (const [i, [a, b]] of OFF.entries()) { const e = document.elementFromPoint(x + a, y + b); if (!i) base = e; const h = e?.closest?.(BTN); if (h) return { el: e, hot: h }; } return { el: base, hot: null }; }
function heat(t, h) { if (t.hot === h) return; t.hot?.classList.remove('hot'); t.hot = h; h?.classList.add('hot'); }
const bare = el => !el || el === st || el === document.body || el === document.documentElement;
function hDown(t) {
  const now = performance.now(), u = t.keep && now - t.keepT < 180 && t.keep.isConnected ? { el: t.keep, hot: t.keep } : uiAt(t.x, t.y), el = u.hot || u.el, P = { id: t.id, el, x: t.x, y: t.y, x0: t.x, y0: t.y }; hPt.set(t.id, P); heat(t, u.hot);
  if (!bare(el)) { t.busy = true; P.mode = 'ui'; P.rg = el.closest('input[type=range]'); P.sc = el.closest('#set,#menu,dialog'); return; }
  P.mode = 'air'; if (arr) { P.x = t.rx; P.y = t.ry; t.busy = true; grab(P); P.mode = 'obj'; }
}
function hMove(t) {
  if (!t.down) { const free = arr || !$('menu').hidden || !$('veil').hidden || !$('set').hidden || t.y < 110, h = free ? uiAt(t.x, t.y).hot : null; heat(t, h); t.cur = free; if (h || performance.now() - (t.keepT || 0) > 180) { t.keep = h; t.keepT = performance.now(); } return; }
  const P = hPt.get(t.id); if (!P) return; const py = P.y; if (P.mode === 'obj') { P.x = t.rx; P.y = t.ry; return drag(P); } P.x = t.x; P.y = t.y; if (P.mode !== 'ui') return;
  if (P.rg) { const r = P.rg.getBoundingClientRect(); P.rg.value = +P.rg.min + cl((P.x - r.left - 8) / (r.width - 16)) * (P.rg.max - P.rg.min); P.rg.dispatchEvent(new Event('input', { bubbles: true })); return; }
  if (!P.moved && (Math.abs(P.y - P.y0) > (P.sc ? 30 : 60) || Math.abs(P.x - P.x0) > 60)) { P.moved = 1; heat(t, null); } if (P.sc && P.moved) P.sc.scrollTop -= (P.y - py) * 1.5;
}
function hUp(t) { const P = hPt.get(t.id); t.busy = false; if (!P) return; hPt.delete(t.id); t.keep = null; t.keepT = 0; heat(t, null); if (P.mode === 'obj') return drop(P); if (P.mode === 'ui' && !P.moved && !P.rg) { const b = P.el.closest('button'); if (b) b.click(); else if (P.el.id === 'veil') help(false); } }

/* ================= кадр ================= */
const over = (x, y) => { if (y < 58) return true; if ($('set').hidden) return false; const r = $('set').getBoundingClientRect(); return x > r.left && x < r.right && y > r.top && y < r.bottom; };
function collect(t) { // пальцы обеих рук и указатели в одном списке
  const F = env.F = [], T = env.T = camOn ? hands?.tracks || [] : []; env.sticks = []; const pal = cfg.drums.stick === 'Пальцы';
  for (const h of T) {
    const nw = h.n !== h.seenN, d = Math.max(.008, h.dt || .03); h.seenN = h.n; if (h.n < 3) continue;
    for (const k of [8, 12, 16, 20, 4]) { const [x, y] = h.pts[k], [px, py] = nw ? h.prev[k] : h.pts[k]; if (over(x, y) || h.hot || (h.down && h.busy)) continue; F.push({ id: h.id + ':' + k, tip: k, x, y, px, py, vx: (x - px) / d / U, vy: (y - py) / d / U, ext: h.ext[k], h }); }
    const s = h.pts, j = k => { const L = pal ? .55 : 1.25; return [k[9][0] + (k[9][0] - k[0][0]) * L, k[9][1] + (k[9][1] - k[0][1]) * L]; }, [x, y] = j(s), [px, py] = j(h.prev); h.stick = [s[0], [x, y]]; if (nw && !h.busy) env.sticks.push({ id: h.id, x, y, px, py, vx: (x - px) / d / U, vy: (y - py) / d / U });
  }
  for (const [id, P] of ptrs) { const d = Math.max(.008, (t - P.lt) / 1000); F.push({ id: P.id, ptr: true, tip: 8, ext: true, fresh: P.fresh, x: P.x, y: P.y, px: P.px, py: P.py, vx: (P.x - P.px) / d / U, vy: (P.y - P.py) / d / U }); P.px = P.x; P.py = P.y; P.lt = t; P.fresh = false; if (P.dead) ptrs.delete(id); }
}
let last = 0, fT = 0, fN = 0;
function frame(t) {
  requestAnimationFrame(frame); dt = Math.min(.1, (t - last) / 1000 || .016); last = t; env.now = t / 1000;
  fN++; if (env.now - fT > 2) { const f = fN / (env.now - fT); if (fT && !document.hidden && f < 36 && q > .5) { q -= .14; resize(); } fT = env.now; fN = 0; }
  if (camOn) hands.frame(t); const open = !$('menu').hidden;
  if (open) { heroDraw(env.now); if (!camOn) return; } const play = !open && !arr && $('veil').hidden; collect(t);
  if (!play) { env.F = []; env.sticks = []; env.T = []; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  for (const o of objs) { env.c = cfg[o.t]; if (play) INS[o.t].step(o, env); else INS[o.t].quiet?.(o, env); }
  if (!open) for (const o of objs) { env.c = cfg[o.t]; paint(g, o, env); }
  if (arr && !open) for (const o of objs) { const [w, h] = size(o), s = U * o.s, x = CX + o.x * U, y = CY0 + o.y * U; g.setLineDash(o === pickd ? [] : [6, 8]); g.strokeStyle = o === pickd ? '#ff6f5e' : 'rgba(255,255,255,.6)'; g.lineWidth = o === pickd ? 4 : 2; g.strokeRect(x - w * s / 2 - 5, y - h * s / 2 - 5, w * s + 10, h * s + 10); g.setLineDash([]); }
  g.save(); g.globalCompositeOperation = 'lighter'; fx = fx.filter(f => env.now - f.t < .5); for (const f of fx) { const u = (env.now - f.t) / .5; g.beginPath(); g.ellipse(f.x, f.y, f.r * (1 + u * 1.3), f.r * (1 + u * 1.3) * f.a, 0, 0, 7); g.strokeStyle = f.c; g.globalAlpha = (1 - u) ** 2 * f.v; g.lineWidth = 2 + 7 * (1 - u) * f.v; g.stroke(); } g.restore();
  if (loop.len) $('loopP').style.transform = `scaleX(${loop.layers.length ? ((clock() - loop.t0) % loop.len) / loop.len : 0})`;
  if (camOn) drawHands(open);
}
function drawHands(open) {
  hg.setTransform(dpr, 0, 0, dpr, 0, 0); hg.clearRect(0, 0, W, H); hg.lineCap = hg.lineJoin = 'round'; const on = types(), dr = on.includes('drums') && !open && !arr, tips = on.includes('harp') || cfg.synth.fing === 'Все пальцы' && on.includes('synth') ? [8, 12, 16, 20] : [8];
  for (const t of hands.tracks) {
    for (const [w, c] of [[6, 'rgba(8,21,49,.35)'], [2, 'rgba(238,243,255,.75)']]) { hg.lineWidth = w; hg.strokeStyle = c; for (const l of LINKS) { hg.beginPath(); for (const i of l) hg.lineTo(...t.pts[i]); hg.stroke(); } }
    if (dr && t.stick && cfg.drums.stick === 'Палочки') { const [a, b] = t.stick, m = [a[0] + (b[0] - a[0]) * .22, a[1] + (b[1] - a[1]) * .22]; for (const [w, c] of [[13, '#4d230b'], [9, '#e0a25a'], [3, '#ffe2b0']]) { hg.beginPath(); hg.moveTo(...m); hg.lineTo(...b); hg.lineWidth = w; hg.strokeStyle = c; hg.stroke(); } hg.beginPath(); hg.arc(...b, 9, 0, 7); hg.fillStyle = '#ffe2b0'; hg.fill(); hg.lineWidth = 2; hg.strokeStyle = '#4d230b'; hg.stroke(); }
    if (!open && !arr) for (const k of tips) { hg.beginPath(); hg.arc(...t.pts[k], t.ext?.[k] ? 7 : 4, 0, 7); hg.fillStyle = '#ff6f5e'; hg.globalAlpha = t.ext?.[k] ? 1 : .5; hg.fill(); hg.globalAlpha = 1; hg.lineWidth = 2; hg.strokeStyle = '#fff'; hg.stroke(); }
    const P = hPt.get(t.id); if (t.cur || P?.mode === 'ui' || arr) { const x = arr && !t.hot && P?.mode !== 'ui' ? t.rx : t.x, y = arr && !t.hot && P?.mode !== 'ui' ? t.ry : t.y; if (Math.hypot(x - t.rx, y - t.ry) > 26) { hg.beginPath(); hg.moveTo(t.rx, t.ry); hg.lineTo(x, y); hg.setLineDash([2, 8]); hg.lineWidth = 3; hg.strokeStyle = '#ff6f5e'; hg.stroke(); hg.setLineDash([]); } hg.beginPath(); hg.arc(x, y, t.down ? 9 : 11 + t.gap * 16, 0, 7); hg.lineWidth = 3.5; hg.strokeStyle = '#ff6f5e'; if (t.down) { hg.fillStyle = '#ff6f5e'; hg.fill(); hg.strokeStyle = '#fff'; } hg.stroke(); }
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { calm(); ptrs.clear(); } });

resize(); thumbs(); drawCards(); heroSize(); loopDraw();
window.__ok = 1; window.airloom = { get objs() { return objs; }, get E() { return E; }, get ac() { return ac; }, env, cfg, song, loop, stage, menu, audio, hcb: { down: hDown, move: hMove, up: hUp }, set hands(h) { hands = h; camOn = true; camUI(); }, get hands() { return hands; }, get U() { return U; }, setArr, get q() { return q; } };
requestAnimationFrame(frame);
