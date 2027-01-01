// Камера и руки: распознавание в фоне, устойчивое слежение, позы кисти.
import { Eyes, OPT } from './eyes.js';
const BASE = new URL('../vision/', import.meta.url).href;
let det = null, loading = null;        // det(bitmap | video, время) -> обещание с результатом

async function bytes(url, onP) {
  const r = await fetch(url); if (!r.ok) throw new Error('Не загрузился файл ' + url.split('/').pop());
  const out = [], rd = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; onP(n); }
  const u = new Uint8Array(n); let o = 0; for (const c of out) { u.set(c, o); o += c.length; } return u;
}
// Модель хранится текстом (base64 кусками), чтобы её отдавал любой хостинг
function unpack(u) { const s = atob(JSON.parse(new TextDecoder().decode(u)).join('')), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; }

function inWorker(wasm, model) {
  return new Promise((ok, no) => {
    const w = new Worker(new URL('./hands-worker.js', import.meta.url)); let wait = null; const bad = x => { clearTimeout(tm); w.terminate(); no(new Error(x)); }, tm = setTimeout(() => bad('долго'), 45000);
    w.onerror = e => bad(e.message || 'worker'); w.onmessage = e => { const d = e.data; if (d.ready) { clearTimeout(tm); w.onerror = null; const f = (bmp, t) => new Promise(r => { wait = r; w.postMessage({ bmp, t }, [bmp]); }); f.worker = true; ok(f); } else if (d.fail) bad(d.fail); else if (d.err) console.warn(d.err); else { const r = wait; wait = null; r?.(d); } };
    w.postMessage({ init: 1, base: BASE, wasm, model });
  });
}
async function onMain(wasm, model) { // запасной путь для старых браузеров
  const V = await import(BASE + 'vision_bundle.mjs'); let bin = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })); try { await (await fetch(bin)).body.cancel(); } catch { bin = BASE + 'vision_wasm_internal.wasm'; }
  const files = { wasmLoaderPath: BASE + 'vision_wasm_internal.js', wasmBinaryPath: bin }, make = g => V.HandLandmarker.createFromOptions(files, { ...OPT, baseOptions: { modelAssetBuffer: model.slice(), delegate: g } }); let eyes; try { eyes = await Eyes.open(() => make('GPU')); } catch { eyes = await Eyes.open(() => make('CPU')); }
  return async (v, t) => { const s = performance.now(), r = eyes.look(v, v.videoWidth, v.videoHeight); return { t, r, ms: performance.now() - s }; };
}
export function loadHands(onProgress) {
  return loading ||= (async () => {
    const got = [0, 0], tell = () => onProgress?.((got[0] + got[1]) / 1048576, 19.1);
    const [wasm, model] = await Promise.all([bytes(BASE + 'vision_wasm_internal.wasm', n => { got[0] = n; tell(); }), bytes(BASE + 'hand_landmarker.json', n => { got[1] = n; tell(); }).then(unpack)]);
    try { if (!self.Worker || !self.OffscreenCanvas || !self.createImageBitmap) throw new Error('нет'); det = await inWorker(wasm, model); } catch (e) { console.warn('Распознавание в основном потоке:', e.message); det = await onMain(wasm, model); }
  })().catch(e => { loading = null; throw e; });
}

export const LINKS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 13, 17], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20]];
const PALM = [0, 5, 9, 13, 17], TIPS = [8, 12, 16, 20], hyp = Math.hypot, cl = (v, a, b) => Math.min(b, Math.max(a, v));
const alpha = (cut, dt) => 1 / (1 + 1 / (2 * Math.PI * cut * dt));
// Фильтр для точки: стоит — сглаживает сильно, движется быстро — почти не тормозит. Скорость — в размерах кисти за секунду
class Soft {
  constructor(c, b) { this.c = c; this.b = b; this.p = null; this.v = [0, 0]; }
  f(q, dt, size) { if (!this.p) return this.p = [...q]; const a = alpha(5, dt), P = this.p; this.v = [0, 1].map(i => this.v[i] + a * ((q[i] - P[i]) / dt - this.v[i])); const s = hyp(...this.v) / size, k = alpha(this.c + this.b * Math.max(0, s - .35), dt); return this.p = [P[0] + k * (q[0] - P[0]), P[1] + k * (q[1] - P[1])]; }
}
let uid = 0;

// Слежение. Кисть целиком и пальцы относительно кисти сглаживаются отдельно, невозможные положения отбрасываются
export class Tracker {
  constructor(cb) { this.cb = cb; this.tracks = []; this.t = 0; this.iv = 120; }
  // list: [{ p: 21 точка экрана, w: 21 точка в метрах, side, score }]
  feed(list, time, W, H) {
    const dt = cl((time - this.t) / 1000, .008, .12); if (this.t) this.iv += (cl(time - this.t, 10, 900) - this.iv) * .2; this.t = time; const now = performance.now(); // iv — как часто приходят данные
    let L = list.filter(d => d.p.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1]))).map(d => { const c = PALM.reduce((a, i) => [a[0] + d.p[i][0] / 5, a[1] + d.p[i][1] / 5], [0, 0]); return { ...d, c, s: Math.max(hyp(d.p[0][0] - d.p[9][0], d.p[0][1] - d.p[9][1]), 1.25 * hyp(d.p[5][0] - d.p[17][0], d.p[5][1] - d.p[17][1]), 12) }; });
    // одна рука, увиденная дважды: рамки почти совпадают. Остаётся та, что ближе к уже известной руке
    const box = d => { const X = d.p.map(q => q[0]), Y = d.p.map(q => q[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }, near = d => Math.min(9, ...this.tracks.map(t => hyp(t.c[0] - d.c[0], t.c[1] - d.c[1]) / t.s)) - d.score * .3;
    L.sort((a, b) => near(a) - near(b)); const ok = []; for (const d of L) { d.b = box(d); const A = b => Math.max(1, (b[2] - b[0]) * (b[3] - b[1])); if (ok.every(o => { const w = Math.min(o.b[2], d.b[2]) - Math.max(o.b[0], d.b[0]), h = Math.min(o.b[3], d.b[3]) - Math.max(o.b[1], d.b[1]); return w <= 0 || h <= 0 || w * h / Math.min(A(o.b), A(d.b)) < .55; })) ok.push(d); } L = ok.slice(0, 2);
    // какая рука какая: ближе к ожидаемому месту, с той же стороны тела
    const T = this.tracks, cost = (t, d) => { const k = Math.min(.25, (now - t.seen) / 1000), e = hyp(t.c[0] + t.vel[0] * k - d.c[0], t.c[1] + t.vel[1] * k - d.c[1]) / Math.max(t.s, d.s); return e > .75 + 10 * k ? 1e6 : e + (d.side !== t.side ? .7 : 0); };
    let best = [], bc = 1e9; const go = (i, used, acc, pairs) => { if (i === L.length) { if (acc < bc) { bc = acc; best = pairs; } return; } T.forEach((t, j) => { const c = cost(t, L[i]); if (!used.has(j) && c < 1e5) go(i + 1, new Set([...used, j]), acc + c, [...pairs, [i, j]]); }); go(i + 1, used, acc + 50, pairs); }; go(0, new Set(), 0, []);
    const hit = new Map(best.map(([i, j]) => [L[i], T[j]]));
    for (const d of L) {
      let t = hit.get(d);
      if (!t) { if (this.tracks.length >= 4) continue; t = { id: 'h' + ++uid, n: 0, bad: 0, side: d.side, sv: 0, s: d.s, vel: [0, 0], c: d.c, C: new Soft(1.1, 3), R: Array.from({ length: 21 }, (_, i) => PALM.includes(i) ? new Soft(.9, 1.4) : new Soft(1.4, 2.8)), len: null, st: {}, ext: { 4: true }, down: false, dn: 0, up: 0, pv: 0, pose: 0, seen: now }; this.tracks.push(t); }
      const sr = d.s / t.s; if (t.n > 3 && (sr > 1.75 || sr < .5) && t.bad < 3) { t.bad++; continue; } t.bad = 0; // кисть не может мгновенно вырасти вдвое
      t.sv = cl(t.sv + (d.side === t.side ? 1 : -1), -4, 12); if (t.sv <= -4) { t.side = d.side; t.sv = 0; }
      t.s += (d.s - t.s) * (t.n ? .25 : 1); this.update(t, d, dt, now, W, H);
    }
    this.sweep(now);
  }
  sweep(now) { for (const t of [...this.tracks]) if (now - t.seen > (t.n < 3 ? Math.max(90, this.iv * 2.2) : Math.max(260, this.iv * 2.6))) { this.tracks.splice(this.tracks.indexOf(t), 1); if (t.down) { t.down = false; this.cb.up?.(t); } this.cb.gone?.(t); } }

  update(t, d, dt, now, W, H) {
    const w = d.w, D = (a, b) => hyp(w[a].x - w[b].x, w[a].y - w[b].y, w[a].z - w[b].z), c0 = t.c, p = d.p.map(q => [...q]);
    // длина костей: на экране палец не может стать в разы длиннее (глубину модель знает неточно, поэтому с запасом)
    const ppm = Math.max(...[[0, 5], [0, 17], [5, 17], [0, 9]].map(([a, b]) => hyp(p[a][0] - p[b][0], p[a][1] - p[b][1]) / Math.max(.01, D(a, b)))); t.ppm = t.ppm ? t.ppm + (ppm - t.ppm) * .2 : ppm;
    for (const f of [1, 5, 9, 13, 17]) for (let j = f + 1; j < f + 4; j++) { const m = Math.max(t.ppm, ppm) * D(j, j - 1) * 2.7 + 6, l = hyp(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]); if (l > m) for (let k = f + 3; k >= j; k--) { p[k][0] += (p[j - 1][0] - p[j][0]) * (1 - m / l); p[k][1] += (p[j - 1][1] - p[j][1]) * (1 - m / l); } }
    // точка, прыгнувшая за один кадр на полкисти, сначала должна подтвердиться
    t.raw ||= []; const rel = p.map((q, i) => { const n = [q[0] - d.c[0], q[1] - d.c[1]], o = t.raw[i]; if (o && !o.held && hyp(n[0] - o[0], n[1] - o[1]) > .42 * t.s) { o.held = true; return o; } t.raw[i] = n; return n; });
    const C = t.C.f(d.c, dt, t.s), pts = rel.map((q, i) => { const r = t.R[i].f(q, dt, t.s); return [C[0] + r[0], C[1] + r[1]]; });
    t.prev = t.pts || pts; t.pts = pts; t.c = [...C]; t.vel = t.n ? t.C.v : [0, 0]; t.dt = dt; t.time = this.t; t.seen = now; t.n++;
    // Позы. Пороги измерены на фотографиях настоящих рук. Прямой палец: кончик далеко от запястья и палец не сложен
    const far1 = q => D(q, 0) / D(q - 3, 0), line = q => D(q - 3, q) / (D(q - 3, q - 2) + D(q - 2, q - 1) + D(q - 1, q)), S2 = (a, b) => hyp(d.p[a][0] - d.p[b][0], d.p[a][1] - d.p[b][1]);
    for (const q of TIPS) { const s = far1(q), v = t.st[q] = t.st[q] === undefined ? s : t.st[q] + (s - t.st[q]) * .6; t.ext[q] = v > (t.ext[q] ? 1.28 : 1.4) && line(q) > .66; }
    const pose = t.ext[8] && [12, 16, 20].every(q => t.st[q] < (t.point ? 1.45 : 1.3)); // палочка: вытянут только указательный
    t.pose = pose ? Math.min(6, t.pose < 0 ? 1 : t.pose + 1) : Math.max(-5, t.pose > 0 ? -1 : t.pose - 1); if (t.pose >= 2) t.point = true; if (t.pose <= -4) t.point = false; t.open = TIPS.every(q => t.ext[q]);
    // Щипок: расстояние между большим и указательным. В глубину модель ошибается, поэтому главное — то, что видно на экране
    const hs = D(0, 5) + D(0, 17) + D(5, 17), g = .7 * S2(4, 8) / Math.max(ppm, t.ppm * .8) / hs + .3 * D(4, 8) / hs, mid = S2(4, 12) / ppm / hs;
    const hook = line(8) > (t.down ? .58 : .7) && D(8, 5) / hs > (t.down ? .13 : .17), other = mid < .08 && mid < .5 * S2(4, 8) / ppm / hs; // не кулак и не щепоть с другим пальцем
    const lay = D(4, 8) > 1.3 * D(4, 6); // расслабленная кисть: большой палец лежит вдоль указательного, а не встречается с его кончиком
    t.g = g; t.gap = cl((g - .12) / .2, 0, 1); t.rx = (pts[4][0] + pts[8][0]) / 2; t.ry = (pts[4][1] + pts[8][1]) / 2;
    // Кулак: все четыре пальца сложены, большой прижат. Поднятый большой палец кулаком не считается
    const top = Math.max(...TIPS.map(q => t.st[q])), fi = !t.down && top < (t.fist ? 1.3 : 1.13) && g < (t.fist ? .27 : .2); t.fi = fi ? Math.min(6, t.fi < 0 ? 1 : (t.fi || 0) + 1) : Math.max(-4, t.fi > 0 ? -1 : (t.fi || 0) - 1); if (t.fi >= 4) t.fist = true; if (t.fi <= -2) t.fist = false;
    if (t.n < 3) return; // новая рука: сначала убедиться, что она настоящая
    if (!t.down) { t.dn = g < .165 && hook && !other && !pose && !t.fist && !lay ? t.dn + (g < .1 ? 2 : 1) : 0; if (t.dn >= 2) { t.down = true; t.dn = t.up = 0; this.cb.down?.(t); } else this.cb.move?.(t); }
    else { t.up = g > .235 ? t.up + 1 : !hook ? t.up + .5 : 0; if (t.up >= 2) { t.down = false; t.up = 0; this.cb.up?.(t); } else this.cb.move?.(t); }
  }
  // положение для рисунка: плавно идёт к последним данным и чуть опережает их, чтобы скелет не отставал от видео
  glide(t, dt) {
    const sp = hyp(...t.vel) / t.s, k = .045 * cl((sp - .8) / 3, 0, 1), m = .3 * t.s, lx = cl(t.vel[0] * k, -m, m), ly = cl(t.vel[1] * k, -m, m), a = 1 - Math.exp(-dt * 70), fresh = performance.now() - t.seen < Math.max(90, this.iv * 1.9);
    if (!t.dp) t.dp = t.pts.map(q => [...q]); else t.dp.forEach((q, i) => { q[0] += (t.pts[i][0] + lx - q[0]) * a; q[1] += (t.pts[i][1] + ly - q[1]) * a; }); t.vis = cl((t.vis || 0) + (fresh && t.n >= 3 ? dt * 9 : -dt * 7), 0, 1); return t.dp;
  }
}

export class Hands {
  constructor(video, cb) { this.v = video; this.cb = cb; this.tk = new Tracker(cb); this.last = -1; this.busy = false; this.mirror = true; this.ms = 0; this.hz = 0; }
  get tracks() { return this.tk.tracks; }
  async start() {
    this.stop(); if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('нет камеры'), { name: 'NotFoundError' });
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 60 } } });
    this.v.style.transform = 'scaleX(-1)'; this.v.srcObject = this.stream; await this.v.play();
  }
  stop() { this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.v.srcObject = null; for (const t of this.tk.tracks) if (t.down) { t.down = false; this.cb.up(t); } this.tk.tracks = []; }
  async frame() {
    this.tk.sweep(performance.now()); const v = this.v; if (!det || this.busy || !this.stream || v.readyState < 2 || v.currentTime === this.last) return; this.busy = true; this.last = v.currentTime; const t = performance.now();
    try {
      const big = Math.max(v.videoWidth, v.videoHeight) / 960, opt = big > 1.05 ? { resizeWidth: Math.round(v.videoWidth / big), resizeHeight: Math.round(v.videoHeight / big), resizeQuality: 'low' } : undefined;
      const d = await det(det.worker ? await createImageBitmap(v, opt) : v, t); this.ms += (d.ms - this.ms) * .1;
      const n = performance.now(); this.hz += (1000 / Math.max(8, n - (this.pn || n - 33)) - this.hz) * .08; this.pn = n; if (d.r && this.stream) this.feed(d.r, t);
    } catch (e) { console.warn(e); } this.busy = false;
  }
  feed(r, t) {
    const W = innerWidth, H = innerHeight, vw = this.v.videoWidth || 960, vh = this.v.videoHeight || 540, k = Math.max(W / vw, H / vh);
    this.tk.feed(r.landmarks.map((l, i) => ({ p: l.map(q => [W / 2 - (q.x - .5) * vw * k, (q.y - .5) * vh * k + H / 2]), w: r.worldLandmarks[i], side: r.handedness?.[i]?.[0]?.categoryName || '?', score: r.handedness?.[i]?.[0]?.score || 0 })), t, W, H);
  }
}
