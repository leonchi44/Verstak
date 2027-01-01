// Диджейская станция: пластинки с музыкой, которая тоже рождается здесь, скретч и звуки для пэдов.
import { hz, drumBuffer, pluckBuffer } from './audio.js';
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2;
export const STYLES = ['Хаус', 'Хип-хоп', 'Драм-н-бейс'], REV = .5556; // оборотов в секунду, как у пластинки на 33
const BPM = { 'Хаус': 124, 'Хип-хоп': 88, 'Драм-н-бейс': 172 };

// Четыре такта по кругу. side 0 — ритм и бас, side 1 — мелодия: вместе они складываются в одну вещь
export function track(style, side, root, sr) {
  const bpm = BPM[style], s16 = 15 / bpm, n = Math.round(64 * s16 * sr), o = new Float32Array(n), kit = new Map(), R = 45 + (root > 6 ? root - 12 : root), swing = style === 'Хип-хоп' ? .22 : 0;
  const T = (bar, st) => (bar * 16 + st + (st % 2 ? swing : 0)) * s16, put = (buf, t, g) => { let i = Math.round(t * sr) % n; for (let k = 0; k < buf.length; k++) { o[i] += buf[k] * g; if (++i === n) i = 0; } };
  const hit = (name, set, t, g) => { const k = name + set; if (!kit.has(k)) kit.set(k, drumBuffer(name, set, sr)); put(kit.get(k), t, g); };
  // голос: пила или квадрат через плавно закрывающийся фильтр
  const tone = (ms, t, len, g, { cut = 1200, end = 300, tc = .12, sq = 0, det = .004, at = .004, rel = .05, sub = 0 } = {}) => {
    const N = Math.floor((len + rel * 4) * sr), b = new Float32Array(N), ph = ms.flatMap(() => [Math.random(), Math.random()]); let a = 0, c = 0, sp = 0;
    for (let i = 0; i < N; i++) { const u = i / sr; let v = 0; for (let j = 0; j < ms.length; j++) { const f = hz(ms[j]); for (let d = 0; d < 2; d++) { const q = j * 2 + d; ph[q] = (ph[q] + f * (1 + (d ? det : -det)) / sr) % 1; v += sq ? (ph[q] < .5 ? .7 : -.7) : ph[q] * 2 - 1; } } v /= Math.sqrt(ms.length) * 2; if (sub) { sp += TAU * hz(ms[0]) / sr; v += Math.sin(sp) * sub; }
      const k = 1 - Math.exp(-TAU * (end + (cut - end) * Math.exp(-u / tc)) / sr); a += k * (v - a); c += k * (a - c); b[i] = c * Math.min(1, u / at) * (u > len ? Math.exp(-(u - len) / rel) : 1); } put(b, t, g); };
  const pluck = (m, t, g, br = .35) => { const k = 'p' + m; if (!kit.has(k)) kit.set(k, pluckBuffer(hz(m), sr, { dur: 1.4, bright: br, decay: .5, pos: .3 })); put(kit.get(k), t, g); };
  const CH = [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 9]], BS = [0, -4, 3, -2];
  for (let b = 0; b < 4; b++) {
    const r = R + BS[b], ch = CH[b].map(x => R + 12 + x);
    if (style === 'Хаус') {
      if (!side) { for (let q = 0; q < 16; q += 4) { hit('kick', 'Электронные', T(b, q), .95); hit('open', 'Электронные', T(b, q + 2), .2); if (q % 8 === 4) hit('snare', 'Электронные', T(b, q), .42); } for (let q = 0; q < 16; q++) hit('hat', 'Электронные', T(b, q), q % 2 ? .12 : .2); if (b === 3) { hit('snare', 'Электронные', T(b, 14), .28); hit('snare', 'Электронные', T(b, 15), .34); }
        for (const q of [2, 3, 6, 10, 11, 14]) tone([r - 12 + (q === 11 ? 12 : 0)], T(b, q), s16 * .8, .5, { cut: 900, end: 180, tc: .07, sub: .7 }); }
      else { for (const q of [0, 3, 6, 11, 14]) tone(ch, T(b, q), s16 * 1.1, .42, { cut: 3200, end: 500, tc: .09 }); [0, 2, 3, 1, 2, 0, 3, 2].forEach((i, k) => pluck(ch[i] + 12, T(b, k * 2), .2)); }
    } else if (style === 'Хип-хоп') {
      if (!side) { for (const q of b % 2 ? [0, 7, 10] : [0, 3, 10]) hit('kick', 'Акустические', T(b, q), .95); for (const q of [4, 12]) hit('snare', 'Акустические', T(b, q), .62); for (let q = 0; q < 16; q += 2) hit('hat', 'Акустические', T(b, q), q % 4 ? .16 : .24); hit('hat', 'Акустические', T(b, 15), .14); if (b === 3) hit('open', 'Акустические', T(b, 14), .2);
        tone([r - 12], T(b, 0), s16 * 5, .5, { cut: 300, end: 120, tc: .2, sub: 1 }); tone([r - 12], T(b, 7), s16 * 2, .42, { cut: 300, end: 120, sub: 1 }); tone([r - 5], T(b, 10), s16 * 3, .42, { cut: 300, end: 120, sub: 1 }); }
      else { tone(ch, T(b, 0), s16 * 7, .34, { cut: 1500, end: 420, tc: .5, sq: 1, at: .012, rel: .18 }); tone(ch, T(b, 10), s16 * 3, .26, { cut: 1200, end: 380, tc: .3, sq: 1, at: .012, rel: .15 }); [[2, 2], [5, 3], [8, 1], [11, 2], [14, 0]].forEach(([q, i]) => pluck(ch[i] + 12, T(b, q), .3, .25)); }
    } else {
      if (!side) { for (const q of [0, 10]) hit('kick', 'Акустические', T(b, q), .95); for (const q of [4, 12]) hit('snare', 'Акустические', T(b, q), .7); for (const q of [7, 9]) hit('snare', 'Акустические', T(b, q), .16); for (let q = 0; q < 16; q += 2) hit('hat', 'Акустические', T(b, q), .2); if (b === 3) { hit('snare', 'Акустические', T(b, 14), .4); hit('snare', 'Акустические', T(b, 15), .5); }
        tone([r - 12], T(b, 0), s16 * 9, .5, { cut: 700, end: 260, tc: .5, det: .012, sub: .6 }); tone([r], T(b, 10), s16 * 4, .36, { cut: 1100, end: 240, tc: .2, det: .012, sub: .5 }); }
      else { tone(ch, T(b, 0), s16 * 14, .26, { cut: 700, end: 2200, tc: .6, at: .15, rel: .2, det: .006 }); [0, 2, 1, 3, 2, 1, 3, 2, 0, 3, 1, 2, 3, 2, 1, 0].forEach((i, k) => k % 3 !== 2 && pluck(ch[i] + 12, T(b, k), .24, .45)); }
    }
  }
  let pk = 0; for (const v of o) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] / pk * 1.4) / Math.tanh(1.4) * .9; return o;
}

export const PADS = ['Горн', 'Сирена', 'Хлопок', 'Лазер', 'Взлёт', 'Удар'];
export function padBuffer(name, sr) {
  const D = { 'Горн': 1.1, 'Сирена': 1.5, 'Хлопок': .4, 'Лазер': .45, 'Взлёт': 1.6, 'Удар': 1.5 }[name], n = Math.floor(D * sr), o = new Float32Array(n); let ph = [0, 0, 0, 0], lp = 0, sm = 0; const noise = () => Math.random() * 2 - 1;
  for (let i = 0; i < n; i++) {
    const t = i / sr, u = t / D; let v = 0;
    if (name === 'Горн') { const b = 1 - .06 * Math.exp(-t / .03) - .05 * Math.max(0, u - .75); [466, 587, 698, 471].forEach((f, j) => { ph[j] = (ph[j] + f * b / sr) % 1; v += ph[j] * 2 - 1; }); lp += .32 * (Math.tanh(v * .9) - lp); v = lp * Math.min(1, t / .008) * (u > .8 ? (1 - u) / .2 : 1) * (t > .16 && t < .2 ? .1 : 1); }
    else if (name === 'Сирена') { ph[0] = (ph[0] + (760 + 340 * Math.sin(TAU * 2.1 * t - 1.2)) / sr) % 1; lp += .25 * ((ph[0] < .5 ? 1 : -1) - lp); v = lp * Math.min(1, t / .02) * (1 - u) ** .5; }
    else if (name === 'Хлопок') { const e = [0, .012, .024].reduce((a, q) => a + (t >= q ? Math.exp(-(t - q) / .006) : 0), 0) + (t > .03 ? .75 * Math.exp(-(t - .03) / .075) : 0); const x = noise(); lp += .35 * (x - lp); sm += .09 * (x - sm); v = (lp - sm) * e; }
    else if (name === 'Лазер') { ph[0] = (ph[0] + (160 + 2600 * Math.exp(-t / .07)) / sr) % 1; v = Math.sin(TAU * ph[0]) * Math.exp(-t / .16); }
    else if (name === 'Взлёт') { const x = noise(), k = .02 + .5 * u * u; lp += k * (x - lp); sm += k * .3 * (lp - sm); ph[0] = (ph[0] + (180 + 900 * u * u) / sr) % 1; v = ((lp - sm) * 1.6 + (ph[0] * 2 - 1) * .18) * u ** 1.4 * Math.min(1, (1 - u) / .02); }
    else { ph[0] += (34 + 90 * Math.exp(-t / .05)) / sr; const x = noise(); lp += .06 * (x - lp); v = Math.sin(TAU * ph[0]) * Math.exp(-t / .5) + lp * 1.6 * Math.exp(-t / .25); }
    o[i] = v;
  }
  let pk = 0; for (const v of o) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) o[i] *= .85 / pk * Math.min(1, (n - i) / (sr * .01)); return o;
}

// Одна вертушка. Скорость может быть любой, в том числе обратной: для хода назад есть перевёрнутая копия записи
export class Deck {
  constructor(E) {
    const c = this.c = E.c; this.E = E; this.pos = 0; this.rate = 0; this.play = false; this.want = null; this.src = null; this.t = c.currentTime; this.flt = 0;
    this.gate = c.createGain(); this.lp = c.createBiquadFilter(); this.hp = c.createBiquadFilter(); this.mix = c.createGain(); this.gate.gain.value = 0; this.lp.type = 'lowpass'; this.hp.type = 'highpass'; this.lp.frequency.value = 20000; this.hp.frequency.value = 10; this.lp.Q.value = this.hp.Q.value = 1.1; this.mix.gain.value = .7; this.gate.connect(this.lp).connect(this.hp).connect(this.mix).connect(E.bus.dj);
  }
  load(data, key) { if (this.key === key) return; const u = this.len ? this.pos / this.len : 0, c = this.c; this.cut(); this.key = key; this.len = data.length / c.sampleRate; this.pos = u * this.len; const mk = d => { const b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); return b; }; this.fw = mk(data); this.bw = mk(data.slice().reverse());
    const K = 128; this.peaks = Array.from({ length: K }, (_, i) => { let p = 0; for (let j = Math.floor(i * data.length / K), e = Math.floor((i + 1) * data.length / K); j < e; j += 7) p = Math.max(p, Math.abs(data[j])); return p; }); }
  get level() { return this.peaks ? this.peaks[Math.floor(this.pos / this.len * 128) % 128] * cl(Math.abs(this.rate)) : 0; }
  cut() { if (!this.src) return; const s = this.src; this.src = null; s.g.gain.setTargetAtTime(0, this.c.currentTime, .004); s.s.stop(this.c.currentTime + .05); s.s.onended = () => s.g.disconnect(); }
  spin(dir) { this.cut(); const c = this.c, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime; s.buffer = dir > 0 ? this.fw : this.bw; s.loop = true; s.playbackRate.value = Math.max(.01, Math.abs(this.rate)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .006); s.connect(g).connect(this.gate); s.start(t, dir > 0 ? this.pos : (this.len - this.pos) % this.len); this.src = { s, g, dir }; }
  // flow: 1 — время идёт, 0 — замерло
  tick(dt, flow = 1) {
    const t = this.c.currentTime, d = cl(t - this.t, 0, .25); this.t = t; if (!this.fw) return; const go = this.rate * d; this.pos = ((this.pos + go) % this.len + this.len) % this.len; if (this.want !== null) this.want -= go;
    const to = this.want !== null ? cl(this.want / .055, -7, 7) * flow : (this.play ? 1 : 0) * flow, k = this.want !== null ? 1 - Math.exp(-dt / .018) : 1 - Math.exp(-dt / (this.play ? .12 : .2)); this.rate += (to - this.rate) * k; if (Math.abs(this.rate) < .004 && !to) this.rate = 0;
    const dir = this.rate < 0 ? -1 : 1, v = Math.abs(this.rate); if (v < .01) this.cut(); else if (!this.src || this.src.dir !== dir) this.spin(dir); if (this.src) this.src.s.playbackRate.setTargetAtTime(v, t, .012); this.gate.gain.setTargetAtTime(cl(v * 5), t, .012);
  }
  filter(v) { this.flt = v; const t = this.c.currentTime; this.lp.frequency.setTargetAtTime(v < 0 ? 20000 * .01 ** -v : 20000, t, .03); this.hp.frequency.setTargetAtTime(v > 0 ? 10 * 500 ** v : 10, t, .03); }
  vol(v) { this.mix.gain.setTargetAtTime(v, this.c.currentTime, .015); }
  stop() { this.play = false; this.want = null; this.rate = 0; this.cut(); }
}
