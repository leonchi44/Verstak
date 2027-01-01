// Камера и руки: распознавание в фоне, устойчивое слежение, позы кисти.
const BASE = new URL('../vision/', import.meta.url).href;
const OPT = { runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .6, minHandPresenceConfidence: .6, minTrackingConfidence: .6 };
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
    w.postMessage({ init: 1, base: BASE, wasm, model, opt: OPT });
  });
}
async function onMain(wasm, model) { // запасной путь для старых браузеров
  const V = await import(BASE + 'vision_bundle.mjs'); let bin = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })); try { await (await fetch(bin)).body.cancel(); } catch { bin = BASE + 'vision_wasm_internal.wasm'; }
  const files = { wasmLoaderPath: BASE + 'vision_wasm_internal.js', wasmBinaryPath: bin }, make = g => V.HandLandmarker.createFromOptions(files, { ...OPT, baseOptions: { modelAssetBuffer: model, delegate: g } }); let lm; try { lm = await make('GPU'); } catch { lm = await make('CPU'); }
  let last = 0; return async (v, t) => { const s = performance.now(), r = lm.detectForVideo(v, last = Math.max(last + 1, s)); return { t, r, ms: performance.now() - s }; };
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
  f(q, dt, size) { if (!this.p) return this.p = [...q]; const a = alpha(3, dt), P = this.p; this.v = [0, 1].map(i => this.v[i] + a * ((q[i] - P[i]) / dt - this.v[i])); const s = hyp(...this.v) / size, k = alpha(this.c + this.b * Math.max(0, s - .35), dt); return this.p = [P[0] + k * (q[0] - P[0]), P[1] + k * (q[1] - P[1])]; }
}
let uid = 0;

// Слежение. Кисть целиком и пальцы относительно кисти сглаживаются отдельно, невозможные положения отбрасываются
export class Tracker {
  constructor(cb) { this.cb = cb; this.tracks = []; this.t = 0; this.iv = 120; }
  // list: [{ p: 21 точка экрана, w: 21 точка в метрах, side, score }]
  feed(list, time, W, H) {
    const dt = cl((time - this.t) / 1000, .008, .12); if (this.t) this.iv += (cl(time - this.t, 10, 900) - this.iv) * .2; this.t = time; const now = performance.now(); // iv — как часто приходят данные
    let L = list.filter(d => d.p.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1]))).map(d => { const c = PALM.reduce((a, i) => [a[0] + d.p[i][0] / 5, a[1] + d.p[i][1] / 5], [0, 0]); return { ...d, c, s: Math.max(hyp(d.p[0][0] - d.p[9][0], d.p[0][1] - d.p[9][1]), 1.25 * hyp(d.p[5][0] - d.p[17][0], d.p[5][1] - d.p[17][1]), 12) }; });
    if (L.length === 2) { const [a, b] = L, d = hyp(a.c[0] - b.c[0], a.c[1] - b.c[1]) / Math.max(a.s, b.s); if (d < (a.side === b.side ? .4 : .16)) L = [a.score >= b.score ? a : b]; } // одна рука, увиденная дважды
    // какая рука какая: ближе к ожидаемому месту, с той же стороны тела
    const T = this.tracks, cost = (t, d) => { const k = Math.min(.25, (now - t.seen) / 1000), e = hyp(t.c[0] + t.vel[0] * k - d.c[0], t.c[1] + t.vel[1] * k - d.c[1]) / Math.max(t.s, d.s); return e > .75 + 10 * k ? 1e6 : e + (d.side !== t.side ? .7 : 0); };
    let best = [], bc = 1e9; const go = (i, used, acc, pairs) => { if (i === L.length) { if (acc < bc) { bc = acc; best = pairs; } return; } T.forEach((t, j) => { const c = cost(t, L[i]); if (!used.has(j) && c < 1e5) go(i + 1, new Set([...used, j]), acc + c, [...pairs, [i, j]]); }); go(i + 1, used, acc + 50, pairs); }; go(0, new Set(), 0, []);
    const hit = new Map(best.map(([i, j]) => [L[i], T[j]]));
    for (const d of L) {
      let t = hit.get(d);
      if (!t) { if (this.tracks.length >= 4) continue; t = { id: 'h' + ++uid, n: 0, bad: 0, side: d.side, sv: 0, s: d.s, vel: [0, 0], c: d.c, C: new Soft(1.1, 1.5), R: Array.from({ length: 21 }, (_, i) => PALM.includes(i) ? new Soft(.9, .9) : new Soft(1.5, 1.5)), len: null, st: {}, ext: { 4: true }, down: false, dn: 0, up: 0, pv: 0, pose: 0, seen: now }; this.tracks.push(t); }
      const sr = d.s / t.s; if (t.n > 3 && (sr > 1.75 || sr < .5) && t.bad < 3) { t.bad++; continue; } t.bad = 0; // кисть не может мгновенно вырасти вдвое
      t.sv = cl(t.sv + (d.side === t.side ? 1 : -1), -4, 12); if (t.sv <= -4) { t.side = d.side; t.sv = 0; }
      t.s += (d.s - t.s) * (t.n ? .25 : 1); this.update(t, d, dt, now, W, H);
    }
    this.sweep(now);
  }
  sweep(now) { for (const t of [...this.tracks]) if (now - t.seen > (t.n < 3 ? Math.max(90, this.iv * 2.2) : Math.max(260, this.iv * 2.6))) { this.tracks.splice(this.tracks.indexOf(t), 1); if (t.down) { t.down = false; this.cb.up?.(t); } this.cb.gone?.(t); } }

  update(t, d, dt, now, W, H) {
    const w = d.w, D = (a, b) => hyp(w[a].x - w[b].x, w[a].y - w[b].y, w[a].z - w[b].z), c0 = t.c, p = d.p.map(q => [...q]);
    // длина костей: на экране палец не может стать длиннее, чем он есть
    const ppm = Math.max(...[[0, 5], [0, 17], [5, 17], [0, 9]].map(([a, b]) => hyp(p[a][0] - p[b][0], p[a][1] - p[b][1]) / Math.max(.01, D(a, b)))); t.ppm = t.ppm ? t.ppm + (ppm - t.ppm) * .2 : ppm;
    for (const f of [1, 5, 9, 13, 17]) for (let j = f + 1; j < f + 4; j++) { const m = Math.max(t.ppm, ppm) * D(j, j - 1) * 1.22 + 3, l = hyp(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]); if (l > m) for (let k = f + 3; k >= j; k--) { p[k][0] += (p[j - 1][0] - p[j][0]) * (1 - m / l); p[k][1] += (p[j - 1][1] - p[j][1]) * (1 - m / l); } }
    // точка, прыгнувшая за один кадр на полкисти, сначала должна подтвердиться
    t.raw ||= []; const rel = p.map((q, i) => { const n = [q[0] - d.c[0], q[1] - d.c[1]], o = t.raw[i]; if (o && !o.held && hyp(n[0] - o[0], n[1] - o[1]) > .42 * t.s) { o.held = true; return o; } t.raw[i] = n; return n; });
    const C = t.C.f(d.c, dt, t.s), pts = rel.map((q, i) => { const r = t.R[i].f(q, dt, t.s); return [C[0] + r[0], C[1] + r[1]]; });
    t.prev = t.pts || pts; t.pts = pts; t.c = [...C]; t.vel = t.n ? t.C.v : [0, 0]; t.dt = dt; t.time = this.t; t.seen = now; t.n++;
    // прямой палец или согнутый: длина от основания до кончика против длины по костям
    for (const q of TIPS) { const s = D(q - 3, q) / (D(q - 3, q - 2) + D(q - 2, q - 1) + D(q - 1, q)), v = t.st[q] = t.st[q] === undefined ? s : t.st[q] + (s - t.st[q]) * .55; t.ext[q] = t.ext[q] ? v > .8 : v > .87; }
    const bent = q => t.st[q] < (t.point ? .86 : .8); // палочка: вытянут только указательный
    const pose = t.ext[8] && [12, 16, 20].filter(bent).length === 3; t.pose = pose ? Math.min(6, t.pose < 0 ? 1 : t.pose + 1) : Math.max(-5, t.pose > 0 ? -1 : t.pose - 1); if (t.pose >= 2) t.point = true; if (t.pose <= -4) t.point = false;
    t.open = TIPS.every(q => t.ext[q]);
    // щипок: сошлись только большой и указательный. Кулак и щепоть всеми пальцами не считаются
    const hs = D(0, 5) + D(0, 17) + D(5, 17), g = D(4, 8) / hs, only = D(4, 12) / hs > g + .07 && D(4, 12) / hs > .15, fist = D(8, 0) < D(5, 0) * 1.05;
    t.gap = cl((g - .11) / .22, 0, 1); t.rx = (pts[4][0] + pts[8][0]) / 2; t.ry = (pts[4][1] + pts[8][1]) / 2;
    // к краям курсор уходит дальше руки: так до любой кнопки можно дотянуться, не выходя из кадра
    const far = (v, S) => { const u = v / S * 2 - 1; return cl((u * (1 + .55 * u * u) + 1) / 2 * S, 3, S - 3); }; t.x = far(t.rx, W); t.y = far(t.ry, H);
    if (t.n < 3) return; // новая рука: сначала убедиться, что она настоящая
    if (!t.down) { t.dn = g < .13 && only && !fist ? t.dn + (g < .1 ? 2 : 1) : 0; if (t.dn >= 2) { t.down = true; t.dn = t.up = 0; this.cb.down?.(t); } else this.cb.move?.(t); }
    else { t.up = g > .21 || fist ? t.up + 1 : 0; if (t.up >= 2) { t.down = false; t.up = 0; this.cb.up?.(t); } else this.cb.move?.(t); }
  }
  // положение для рисунка: плавно идёт к последним данным и чуть опережает их, чтобы скелет не отставал от видео
  glide(t, dt) {
    const sp = hyp(...t.vel) / t.s, k = .034 * cl((sp - 1) / 4, 0, 1), m = .22 * t.s, lx = cl(t.vel[0] * k, -m, m), ly = cl(t.vel[1] * k, -m, m), a = 1 - Math.exp(-dt * 38), fresh = performance.now() - t.seen < Math.max(90, this.iv * 1.9);
    if (!t.dp) t.dp = t.pts.map(q => [...q]); else t.dp.forEach((q, i) => { q[0] += (t.pts[i][0] + lx - q[0]) * a; q[1] += (t.pts[i][1] + ly - q[1]) * a; }); t.vis = cl((t.vis || 0) + (fresh && t.n >= 3 ? dt * 9 : -dt * 7), 0, 1); return t.dp;
  }
}

export class Hands {
  constructor(video, cb) { this.v = video; this.cb = cb; this.tk = new Tracker(cb); this.last = -1; this.busy = false; this.mirror = true; this.w = 640; this.ms = 0; this.hz = 0; }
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
      const d = await det(det.worker ? await createImageBitmap(v, { resizeWidth: this.w, resizeHeight: Math.round(this.w * v.videoHeight / v.videoWidth), resizeQuality: 'low' }) : v, t);
      this.ms += (d.ms - this.ms) * .1; if (this.ms > 48 && this.w > 400) { this.w -= 120; this.ms = 30; } // слабое устройство: смотреть на кадр поменьше
      const n = performance.now(); this.hz += (1000 / Math.max(8, n - (this.pn || n - 33)) - this.hz) * .08; this.pn = n; if (d.r && this.stream) this.feed(d.r, t);
    } catch (e) { console.warn(e); } this.busy = false;
  }
  feed(r, t) {
    const W = innerWidth, H = innerHeight, vw = this.v.videoWidth || 960, vh = this.v.videoHeight || 540, k = Math.max(W / vw, H / vh);
    this.tk.feed(r.landmarks.map((l, i) => ({ p: l.map(q => [W / 2 - (q.x - .5) * vw * k, (q.y - .5) * vh * k + H / 2]), w: r.worldLandmarks[i], side: r.handedness?.[i]?.[0]?.categoryName || '?', score: r.handedness?.[i]?.[0]?.score || 0 })), t, W, H);
  }
}
