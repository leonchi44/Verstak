// AR: камера, распознавание рук (MediaPipe) и жест «щипок».
const BASE = new URL('../vision/', import.meta.url).href;
let lm = null, loading = null;

async function bytes(url, onP) {
  const r = await fetch(url); if (!r.ok) throw new Error('Не загрузился файл ' + url.split('/').pop());
  const out = [], rd = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; onP(n); }
  const u = new Uint8Array(n); let o = 0; for (const c of out) { u.set(c, o); o += c.length; } return u;
}
// Модель хранится текстом (base64 кусками), чтобы её отдавал любой хостинг
function unpack(u) { const s = atob(JSON.parse(new TextDecoder().decode(u)).join('')), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; }
export function loadHands(onProgress) {
  return loading ||= (async () => {
    const got = [0, 0], tell = () => onProgress?.((got[0] + got[1]) / 1048576, 19.1);
    const [V, wasm, model] = await Promise.all([
      import(BASE + 'vision_bundle.mjs'),
      bytes(BASE + 'vision_wasm_internal.wasm', n => { got[0] = n; tell(); }),
      bytes(BASE + 'hand_landmarker.json', n => { got[1] = n; tell(); }).then(unpack)]);
    // уже скачанный файл отдаём как blob; если страница не разрешает blob — по обычному адресу
    let bin = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
    try { await (await fetch(bin)).body.cancel(); } catch { bin = BASE + 'vision_wasm_internal.wasm'; }
    const files = { wasmLoaderPath: BASE + 'vision_wasm_internal.js', wasmBinaryPath: bin };
    const opt = d => ({ baseOptions: { modelAssetBuffer: model, delegate: d }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5 });
    try { lm = await V.HandLandmarker.createFromOptions(files, opt('GPU')); }
    catch { lm = await V.HandLandmarker.createFromOptions(files, opt('CPU')); }
    return lm;
  })().catch(e => { loading = null; throw e; });
}

// Фильтр «один евро»: гасит дрожь, но не тормозит быстрые движения
class Euro {
  constructor() { this.x = null; this.d = 0; }
  f(v, dt) {
    if (this.x === null) return this.x = v;
    const al = c => 1 / (1 + 1 / (2 * Math.PI * c * dt));
    this.d += al(1) * ((v - this.x) / dt - this.d);
    return this.x += al(1.3 + .008 * Math.abs(this.d)) * (v - this.x);
  }
}
const LINKS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 13, 17], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20]];
let uid = 0;

export class Hands {
  constructor(video, cb) { this.v = video; this.cb = cb; this.tracks = []; this.last = -1; this.t = 0; this.mirror = true; }
  async start(facing = 'user') {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('нет камеры'), { name: 'NotFoundError' });
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 30 } } });
    this.mirror = facing === 'user'; this.v.style.transform = this.mirror ? 'scaleX(-1)' : '';
    this.v.srcObject = this.stream; await this.v.play();
  }
  stop() { this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.v.srcObject = null; for (const t of this.tracks) if (t.down) this.cb.up(t); this.tracks = []; }

  frame(now) {
    if (!lm || !this.stream || this.v.readyState < 2 || this.v.currentTime === this.last) return;
    this.last = this.v.currentTime;
    this.feed(lm.detectForVideo(this.v, now), now);
  }
  // Вынесено отдельно: сюда же приходят данные в тестах
  feed(r, now) {
    const W = innerWidth, H = innerHeight, vw = this.v.videoWidth || 960, vh = this.v.videoHeight || 540, k = Math.max(W / vw, H / vh);
    const X = x => { const q = (x * vw - vw / 2) * k; return W / 2 + (this.mirror ? -q : q); }, Y = y => (y * vh - vh / 2) * k + H / 2;
    const dt = Math.min(.2, Math.max(.008, (now - this.t) / 1000)); this.t = now;
    const free = new Set(this.tracks);
    for (let i = 0; i < r.landmarks.length; i++) {
      const pts = r.landmarks[i].map(p => [X(p.x), Y(p.y)]), w = r.worldLandmarks[i];
      let best = null, bd = W * .22;
      for (const t of free) { const d = Math.hypot(t.pts[9][0] - pts[9][0], t.pts[9][1] - pts[9][1]); if (d < bd) { bd = d; best = t; } }
      const t = best || { id: 'h' + ++uid, fx: new Euro(), fy: new Euro(), fa: new Euro(), down: false, a: 0 };
      if (best) free.delete(best); else this.tracks.push(t);
      t.pts = pts; t.seen = now; t.mx = pts[9][0]; t.my = pts[9][1];
      t.rx = (pts[4][0] + pts[8][0]) / 2; t.ry = (pts[4][1] + pts[8][1]) / 2;
      // К краям курсор уходит дальше руки: так до любой кнопки можно дотянуться, не выходя из кадра
      const far = (v, S) => { const u = v / S * 2 - 1; return Math.min(S - 3, Math.max(3, (u * (1 + .55 * u * u) + 1) / 2 * S)); };
      t.x = t.fx.f(far(t.rx, W), dt); t.y = t.fy.f(far(t.ry, H), dt);
      let a = Math.atan2(pts[9][1] - pts[0][1], pts[9][0] - pts[0][0]); while (a - t.a > Math.PI) a -= 6.28318; while (a - t.a < -Math.PI) a += 6.28318; t.a = t.fa.f(a, dt);
      const g = Math.hypot(w[4].x - w[8].x, w[4].y - w[8].y, w[4].z - w[8].z);
      t.gap = Math.min(1, Math.max(0, (g - .024) / .05));
      if (!t.down && g < .03) { t.down = true; this.cb.down(t); }
      else if (t.down && g > .046) { t.off = (t.off || 0) + 1; if (t.off > 1) { t.down = false; t.off = 0; this.cb.up(t); } else this.cb.move(t); }
      else { t.off = 0; this.cb.move(t); }
    }
    for (const t of free) if (now - t.seen > 280) { this.tracks.splice(this.tracks.indexOf(t), 1); if (t.down) { t.down = false; this.cb.up(t); } this.cb.gone?.(t); }
  }
  draw(c) {
    const g = c.getContext('2d'), r = Math.min(devicePixelRatio, 2), W = innerWidth, H = innerHeight;
    if (c.width !== Math.round(W * r) || c.height !== Math.round(H * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); }
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
    for (const t of this.tracks) {
      for (const [w, col] of [[7, 'rgba(23,33,43,.28)'], [3, 'rgba(255,255,255,.8)']]) { g.lineWidth = w; g.strokeStyle = col; for (const l of LINKS) { g.beginPath(); for (const i of l) g.lineTo(...t.pts[i]); g.stroke(); } }
      if (Math.hypot(t.x - t.rx, t.y - t.ry) > 26) { g.beginPath(); g.moveTo(t.rx, t.ry); g.lineTo(t.x, t.y); g.setLineDash([2, 8]); g.lineWidth = 3; g.strokeStyle = '#ff5a1f'; g.stroke(); g.setLineDash([]); }
      const R = t.down ? 9 : 11 + t.gap * 16;
      g.beginPath(); g.arc(t.x, t.y, R, 0, 7); g.lineWidth = 3.5; g.strokeStyle = '#ff5a1f'; if (t.down) { g.fillStyle = '#ff5a1f'; g.fill(); g.strokeStyle = '#fff'; } g.stroke();
    }
  }
}
