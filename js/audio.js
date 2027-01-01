// Весь звук Airloom рождается здесь, без записанных файлов.
import { padBuffer } from './decks.js';
export const hz = m => 440 * 2 ** ((m - 69) / 12);

/* ---------- струна (алгоритм Карплуса — Стронга) ---------- */
export function pluckBuffer(f, sr, { dur = 3.2, bright = .6, decay = 1, pos = .17 } = {}) {
  const n = Math.floor(dur * sr), out = new Float32Array(n);
  const s = (.5 - .32 * bright) * Math.min(1, Math.max(.22, 200 / f));                       // мягкий фильтр в петле, его задержка ≈ s
  const P = sr / f - s, L = Math.floor(P - .2), fr = P - L, C = (1 - fr) / (1 + fr);
  const d = new Float32Array(L); let lp = 0, seed = Math.round(f * 97) | 1;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1;
  for (let i = 0; i < L; i++) { lp += (rnd() - lp) * (.25 + .7 * bright); d[i] = lp; }
  const c = Math.max(1, Math.round(L * pos)), e = d.slice(); for (let i = 0; i < L; i++) d[i] = e[i] - .85 * e[(i - c + L) % L];
  let mean = 0; for (const v of d) mean += v; mean /= L; for (let i = 0; i < L; i++) d[i] -= mean;
  const rho = Math.pow(.001, 1 / (f * 6.5 * decay * Math.pow(110 / f, .35)));
  let pv = 0, ax = 0, ay = 0, pk = 0;
  for (let i = 0, k = 0; i < n; i++) { const v = d[k], a = (1 - s) * v + s * pv; pv = v; const y = C * a + ax - C * ay; ax = a; ay = y; d[k] = y * rho; out[i] = v; if (++k === L) k = 0; if (Math.abs(v) > pk) pk = Math.abs(v); }
  const fade = Math.floor(sr * .08), at = Math.floor(sr * .0012); for (let i = 0; i < n; i++) out[i] *= .9 / pk * Math.min(1, i / at) * Math.min(1, (n - i) / fade);
  return out;
}

/* ---------- барабаны ---------- */
export function drumBuffer(name, kit, sr) {
  const el = kit === 'Электронные', T = { kick: el ? .9 : .5, snare: el ? .35 : .4, hat: el ? .12 : .14, open: .6, tom1: .6, tom2: .75, tom3: .95, crash: 2.6, ride: 1.9 }[name], n = Math.floor(T * sr), o = new Float32Array(n);
  let seed = 7919; const rnd = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1, tau = 2 * Math.PI;
  const hp = (c) => { let x = 0, y = 0; const k = Math.exp(-tau * c / sr); return v => { y = k * (y + v - x); x = v; return y; }; };
  const lp = (c) => { let y = 0; const k = 1 - Math.exp(-tau * c / sr); return v => y += k * (v - y); };
  const sweep = (f0, f1, td, ta, amp) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += tau * (f1 + (f0 - f1) * Math.exp(-t / td)) / sr; o[i] += amp * Math.sin(ph) * Math.exp(-t / ta); } };
  const noise = (fs, ta, amp, t0 = 0) => { for (let i = 0; i < n; i++) { const t = i / sr - t0; let v = rnd(); for (const f of fs) v = f(v); if (t >= 0) o[i] += amp * v * Math.exp(-t / ta); } };
  const metal = (k, f0, f1, ta, amp) => { const P = Array.from({ length: k }, () => [f0 * (f1 / f0) ** ((rnd() + 1) / 2), (rnd() + 1) * 3.14, .5 + (rnd() + 1) / 2]); for (let i = 0; i < n; i++) { const t = i / sr; let v = 0; for (const [f, p, a] of P) v += a * Math.sin(tau * f * t + p) * Math.exp(-t / ta * (.5 + f / f1)); o[i] += amp * v / Math.sqrt(k); } };
  switch (name) {
    case 'kick': el ? (sweep(160, 46, .035, .3, 1), noise([hp(1500)], .004, .25)) : (sweep(190, 54, .028, .15, 1), sweep(420, 90, .01, .03, .35), noise([hp(1800), lp(6000)], .006, .5)); break;
    case 'snare': el ? (sweep(330, 185, .01, .08, .55), noise([hp(1400)], .1, .8)) : (sweep(290, 192, .012, .1, .6), sweep(430, 320, .01, .05, .28), noise([hp(1100), lp(9500)], .095, 1), noise([hp(4200)], .17, .3)); break;
    case 'hat': metal(14, 3800, 12500, .03, .35); noise([hp(7200), hp(7200)], .028, 1.3); break;
    case 'open': metal(16, 3600, 12000, .26, .35); noise([hp(7000), hp(7000)], .2, 1); break;
    case 'tom1': case 'tom2': case 'tom3': { const f = { tom1: 172, tom2: 124, tom3: 84 }[name]; sweep(f * (el ? 2.2 : 1.45), f, .035, T * .28, 1); sweep(f * 2.1, f * 1.58, .03, T * .11, .28); noise([hp(700), lp(4200)], .016, .5); break; }
    case 'crash': metal(46, 420, 10500, .95, .4); noise([hp(4200)], .6, .75); noise([hp(2000)], .03, .8); break;
    case 'ride': metal(28, 520, 9000, .75, .4); metal(4, 3100, 5600, .5, .25); noise([hp(6500)], .3, .22); noise([hp(4000)], .008, .8); break;
  }
  let pk = 0; for (const v of o) pk = Math.max(pk, Math.abs(v)); const sat = name === 'kick' || name === 'snare' ? 1.5 : 1;
  for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] / pk * sat) / Math.tanh(sat) * .95 * Math.min(1, (n - i) / (sr * .02));
  return o;
}

/* ---------- рояль: струны с чуть расстроенными обертонами и удар молоточка ---------- */
export function pianoBuffer(f, sr) {
  const dur = Math.min(4.6, Math.max(1.5, 4.2 * (200 / f) ** .45)), n = Math.floor(dur * sr), o = new Float32Array(n), B = .00035 * (f / 220) ** 1.2, tau = 2 * Math.PI;
  for (let k = 1; k <= 22; k++) {
    const q = k * f * Math.sqrt(1 + B * k * k); if (q > Math.min(11000, sr * .45)) break; const a = (Math.abs(Math.sin(Math.PI * k * .121)) + .06) * Math.exp(-q / 2900) / k ** .35, T = 1.5 * (220 / f) ** .5 / (1 + .14 * k);
    for (const [d, g] of [[-.00028, .55], [.00031, .45]]) { const w = tau * q * (1 + d) / sr, c = Math.cos(w), s = Math.sin(w); let x = 0, y = 1, e1 = a * g * .72, e2 = a * g * .28; const r1 = Math.exp(-2.1 / (T * sr)), r2 = Math.exp(-.42 / (T * sr)); for (let i = 0; i < n; i++) { o[i] += x * (e1 + e2); const nx = x * c + y * s; y = y * c - x * s; x = nx; e1 *= r1; e2 *= r2; } }
  }
  let sd = 4241, lp = 0; for (let i = 0, m = Math.floor(sr * .03); i < m; i++) { sd = sd * 16807 % 2147483647; lp += .16 * (sd / 1073741823.5 - 1 - lp); o[i] += lp * .5 * Math.exp(-i / sr / .006); }
  let pk = 0; for (const v of o) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) o[i] *= .9 / pk * Math.min(1, i / (sr * .0015)) * Math.min(1, (n - i) / (sr * .15)); return o;
}

export const SYNTH = {
  'Пианино': { buf: 'piano', a: .001, r: .3 },
  'Электропиано': { fm: 1, a: .002, r: .22, trem: 4.6 },
  'Орган': { w: ['organ'], det: [0], g: [.55], a: .012, r: .07, vib: 6 },
  'Клавесин': { buf: 'harpsi', a: .001, r: .1 },
  'Струнные': { w: ['sawtooth', 'sawtooth', 'sawtooth'], det: [-9, 1, 10], g: [.24, .22, .24], a: .16, r: .75, cut: [900, 2300], ct: .28, q: .4, vib: 5.2 },
};
export const BUS = { guitar: .95, drums: .95, synth: .55, trumpet: .5, harp: .85, theremin: .5, dj: .8 };

export class Engine {
  constructor(ctx) {
    this.c = ctx; this.cache = new Map(); this.v = new Map(); this.ring = new Map();
    const c = ctx, m = this.master = c.createGain(), lim = c.createDynamicsCompressor();
    Object.entries({ threshold: -12, knee: 10, ratio: 5, attack: .003, release: .18 }).forEach(([k, v]) => lim[k].value = v);
    m.gain.value = .9; m.connect(lim).connect(c.destination);
    const rv = this.rv = c.createConvolver(), n = Math.floor(c.sampleRate * 2.1), ir = c.createBuffer(2, n, c.sampleRate);
    for (let h = 0; h < 2; h++) { const d = ir.getChannelData(h); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += (Math.random() * 2 - 1 - y) * (.75 - .6 * t); d[i] = y * Math.pow(1 - t, 3.2) * Math.min(1, i / 300); } }
    rv.buffer = ir; const wet = c.createGain(); wet.gain.value = .5; rv.connect(wet).connect(m);
    this.bus = {}; const send = { guitar: .22, drums: .1, synth: .25, trumpet: .32, harp: .5, theremin: .45, dj: .05 };
    for (const k in BUS) { const g = this.bus[k] = c.createGain(), s = c.createGain(); g.gain.value = BUS[k]; s.gain.value = send[k]; g.connect(m); g.connect(s).connect(rv); }
    // корпус гитары и «перегруз»
    const peak = (f, q, g) => { const b = c.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = f; b.Q.value = q; b.gain.value = g; return b; };
    const b1 = peak(112, 1.6, 6), b2 = peak(215, 1.8, 4), b3 = peak(2600, .9, 2); this.body = b1; b1.connect(b2).connect(b3).connect(this.bus.guitar);
    const pre = this.amp = c.createGain(), ws = c.createWaveShaper(), cab = c.createBiquadFilter(), hp = c.createBiquadFilter(), post = c.createGain(); pre.gain.value = 5; post.gain.value = .3; cab.type = 'lowpass'; cab.frequency.value = 3600; cab.Q.value = .9; hp.type = 'highpass'; hp.frequency.value = 95;
    ws.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * 2.6)); ws.oversample = '2x'; pre.connect(hp).connect(ws).connect(cab).connect(post).connect(this.bus.guitar);
    const wave = a => c.createPeriodicWave(new Float32Array(a.length), Float32Array.from(a));
    this.organ = wave([0, 1, .8, .55, .5, 0, .3, 0, .32, 0, 0, 0, .1, 0, 0, 0, .12]);
    this.brass = wave([0, .8, 1, .95, .8, .66, .52, .4, .3, .22, .16, .12, .09, .07, .05, .04, .03]);
    const nb = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }
  vol(k, v) { this.bus[k].gain.setTargetAtTime(BUS[k] * v, this.c.currentTime, .02); }
  buf(key, make) { let b = this.cache.get(key); if (!b) { const d = make(this.c.sampleRate); b = this.c.createBuffer(1, d.length, this.c.sampleRate); b.copyToChannel(d, 0); this.cache.set(key, b); } return b; }
  play(b, out, g, when, rate = 1) { const s = this.c.createBufferSource(), v = this.c.createGain(); s.buffer = b; s.playbackRate.value = rate; v.gain.value = g; s.connect(v).connect(out); s.start(when); s.onended = () => v.disconnect(); return { s, v }; }
  t(w) { return Math.max(this.c.currentTime, w || 0); }

  // slot — одна струна: новый щипок глушит старый. br — натяжение 0..1: туже струна — звонче звук
  pluck(slot, midi, vel, kind, br = .5, when) {
    const w = this.t(when), K = { 'Акустика': { bright: .5, pos: .2 }, 'Нейлон': { bright: .16, pos: .3 }, 'Электро': { bright: .4, pos: .13, decay: 2 }, 'Скрипка': { bright: .22, pos: .16, decay: .22, dur: 1.1 }, 'Бас': { bright: .1, pos: .26, decay: 1.5, dur: 3.6 }, harp: { bright: .36, pos: .46, decay: 1.5, dur: 3.4 } }[kind];
    const old = this.ring.get(slot); if (old) old.v.gain.setTargetAtTime(0, w, .006);
    const el = kind === 'Электро', out = kind === 'harp' ? this.bus.harp : el ? this.amp : this.body, b = Math.round(midi), q = Math.round(br * 3) / 3;
    const n = this.play(this.buf(kind + b + '/' + q, sr => pluckBuffer(hz(b), sr, { ...K, bright: K.bright + .3 * q })), out, vel * (el ? .5 : kind === 'Бас' ? 1 : .62), w, 2 ** ((midi - b) / 12)); n.b = b; this.ring.set(slot, n);
  }
  // подтянуть звучащую струну
  bend(slot, midi, when) { const n = this.ring.get(slot); if (n) n.s.playbackRate.setTargetAtTime(Math.min(4, 2 ** ((midi - n.b) / 12)), this.t(when), .018); }
  drum(name, vel, kit, rate = 1, when) {
    const w = this.t(when); if (name === 'hat' && this.op) { this.op.v.gain.setTargetAtTime(0, w, .012); this.op = null; }
    const lv = { kick: 1, snare: .8, hat: .42, open: .4, tom1: .8, tom2: .85, tom3: .9, crash: .5, ride: .42 }[name];
    const p = this.play(this.buf(kit + name, sr => drumBuffer(name, kit, sr)), this.bus.drums, lv * vel, w, rate * (1 + (Math.random() - .5) * .025)); if (name === 'open') this.op = p;
  }
  key(kind, m) { return this.buf(kind + m, sr => kind === 'piano' ? pianoBuffer(hz(m), sr) : pluckBuffer(hz(m), sr, { dur: 2.6, bright: .95, pos: .09, decay: .8 })); }
  pad(name, vel, when) { const o = this.pd; if (o) o.v.gain.setTargetAtTime(0, this.t(when), .02); this.pd = this.play(this.buf('pad' + name, sr => padBuffer(name, sr)), this.bus.dj, vel, this.t(when)); }
  on(id, midi, vel, preset, bright, when) {
    this.off(id, when); const c = this.c, w = this.t(when), p = SYNTH[preset], f = hz(midi), g = c.createGain(), o = []; g.gain.setValueAtTime(0, w); g.gain.linearRampToValueAtTime(vel, w + p.a);
    const osc = (type, fr, det = 0) => { const q = c.createOscillator(); type === 'organ' ? q.setPeriodicWave(this.organ) : type === 'brass' ? q.setPeriodicWave(this.brass) : q.type = type; q.frequency.value = fr; q.detune.value = det; q.start(w); o.push(q); return q; };
    const amp = v => { const q = c.createGain(); q.gain.value = v; return q; }; let flt = null;
    if (p.buf) { // готовая запись ноты: одна на три полутона
      const pn = p.buf === 'piano', b = pn ? Math.round(midi / 3) * 3 : midi, s = c.createBufferSource(); s.buffer = this.key(p.buf, b); s.playbackRate.value = 2 ** ((midi - b) / 12); flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = .3; flt.frequency.value = pn ? 1800 + bright * 9000 : 14000; const q = amp(pn ? 1.5 : 1.7); s.connect(flt).connect(q).connect(g); flt = null; s.start(w); o.push(s);
      if (!pn) { const s2 = c.createBufferSource(), q2 = amp(.6); s2.buffer = this.key(p.buf, midi + 12); s2.connect(q2).connect(g); s2.start(w); o.push(s2); }
    } else if (p.fm) {
      const mo = osc('sine', f), mi = amp(0), ca = osc('sine', f), cg = amp(.5); mi.gain.setValueAtTime(f * (1 + bright * 2.4) * vel, w); mi.gain.setTargetAtTime(f * .25, w, .32); mo.connect(mi).connect(ca.frequency); cg.gain.setTargetAtTime(0, w, .9); ca.connect(cg).connect(g);
      const t = osc('sine', Math.min(9000, f * 14)), tg = amp(.07 * vel); tg.gain.setTargetAtTime(0, w, .05); t.connect(tg).connect(g); const l = osc('sine', p.trem), lg = amp(.1); l.connect(lg).connect(cg.gain);
    } else {
      let to = g; if (p.cut) { flt = c.createBiquadFilter(); flt.Q.value = p.q; const k = .45 + bright * 1.5, tr = Math.min(1.6, Math.max(.7, f / 330)); flt.frequency.setValueAtTime(Math.min(15000, p.cut[0] * k * tr), w); flt.frequency.setTargetAtTime(Math.min(15000, p.cut[1] * k * tr), w, p.ct); flt.connect(g); to = flt; }
      p.w.forEach((t, i) => { const q = amp(p.g[i]); osc(t, f, p.det[i]).connect(q); q.connect(to); });
      if (p.vib) { const l = osc('sine', p.vib), lg = amp(5); const src = o.slice(0, -1); l.connect(lg); src.forEach(q => lg.connect(q.detune)); }
    }
    g.connect(this.bus.synth); this.v.set(id, { g, o, flt, p, f });
  }
  bright(id, b, when) { const v = this.v.get(id); if (v?.flt) v.flt.frequency.setTargetAtTime(Math.min(15000, v.p.cut[1] * (.45 + b * 1.5) * Math.min(1.6, Math.max(.7, v.f / 330))), this.t(when), .04); }
  off(id, when) { const v = this.v.get(id); if (!v) return; this.v.delete(id); const w = this.t(when); v.g.gain.cancelAndHoldAtTime ? v.g.gain.cancelAndHoldAtTime(w) : v.g.gain.cancelScheduledValues(w); v.g.gain.setTargetAtTime(0, w, v.p.r / 3.5); v.o.forEach(q => q.stop(w + v.p.r * 2 + .1)); v.o[0].onended = () => v.g.disconnect(); }

  // непрерывный голос: труба и терменвокс. vol = 0 — тишина
  sing(id, kind, freq, vol, opt = {}, when) {
    const c = this.c, w = this.t(when); let v = this.v.get(id);
    if (!v) {
      if (!vol) return; const g = c.createGain(), o = [], br = kind === 'trumpet', vi = kind === 'violin'; g.gain.value = 0; v = { g, o, p: { r: .1 }, vol: 0 };
      const a = c.createOscillator(); br ? a.setPeriodicWave(this.brass) : a.type = vi ? 'sawtooth' : 'sine'; a.frequency.value = freq; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = br ? 5.3 : vi ? 5.6 : 5.8; lg.gain.value = 0; l.connect(lg).connect(a.detune); v.a = a; v.lg = lg;
      if (br) { const f = c.createBiquadFilter(), pk = c.createBiquadFilter(), hp = c.createBiquadFilter(); f.Q.value = .8; f.frequency.value = 400; pk.type = 'peaking'; pk.frequency.value = 1250; pk.Q.value = 1.1; pk.gain.value = 6; hp.type = 'highpass'; hp.frequency.value = 160; a.connect(f).connect(pk).connect(hp).connect(g); v.f = f; v.pk = pk;
        const n = c.createBufferSource(), ng = c.createGain(), nf = c.createBiquadFilter(); n.buffer = this.noise; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 2400; ng.gain.value = .012; n.connect(nf).connect(ng).connect(g); n.start(w); o.push(n); }
      else if (vi) { // смычок: пила через корпус скрипки и немного шороха
        const f = c.createBiquadFilter(), bq = (t, fr, q, gn) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = fr; b.Q.value = q; b.gain.value = gn; return b; }; f.frequency.value = 2200; f.Q.value = .3; a.connect(f).connect(bq('highpass', 190, .7, 0)).connect(bq('peaking', 290, 2, 5)).connect(bq('peaking', 520, 2.2, 5)).connect(bq('peaking', 1300, 1.2, -5)).connect(bq('peaking', 2700, 1.3, 6)).connect(g); v.f = f;
        const n = c.createBufferSource(), ng = c.createGain(), nf = bq('bandpass', 3200, .7, 0); n.buffer = this.noise; n.loop = true; ng.gain.value = .02; n.connect(nf).connect(ng).connect(g); n.start(w); o.push(n); }
      else { const ws = c.createWaveShaper(); ws.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return Math.tanh(1.5 * x + .25 * x * x) * .9; }); const pr = c.createGain(); pr.gain.value = .8; a.connect(pr).connect(ws).connect(g); }
      a.start(w); l.start(w); o.push(a, l); g.connect(this.bus[vi ? 'guitar' : kind]); this.v.set(id, v);
    }
    const br = kind === 'trumpet', st = vol > 0 && !v.vol;
    if (st && br) { v.a.frequency.setValueAtTime(freq * .972, w); v.a.frequency.setTargetAtTime(freq, w, .018); v.lg.gain.cancelScheduledValues(w); v.lg.gain.setValueAtTime(0, w); v.lg.gain.setTargetAtTime(13, w + .3, .25); } else if (vol > 0) v.a.frequency.setTargetAtTime(freq, w, br ? .012 : opt.glide ?? .035);
    if (kind === 'violin') { if (st) { v.a.frequency.setValueAtTime(freq, w); v.lg.gain.cancelScheduledValues(w); v.lg.gain.setValueAtTime(0, w); v.lg.gain.setTargetAtTime(15, w + .25, .2); } v.f.frequency.setTargetAtTime(1200 + 5200 * vol, w, .04); }
    else if (!br) v.lg.gain.setTargetAtTime(vol > 0 ? 10 : 0, w, .2);
    if (br) { const mu = opt.mute; v.pk.frequency.setTargetAtTime(mu ? 1900 : 1250, w, .02); v.pk.gain.setTargetAtTime(mu ? 15 : 6, w, .02); const cut = Math.min(9000, freq * (1.6 + 5.5 * vol)) * (mu ? .7 : 1); if (st) { v.f.frequency.setValueAtTime(freq * 1.2, w); v.f.frequency.setTargetAtTime(cut * 1.35, w, .022); v.f.frequency.setTargetAtTime(cut, w + .09, .06); } else v.f.frequency.setTargetAtTime(vol ? cut : freq, w, .04); }
    v.g.gain.setTargetAtTime(vol * (br && opt.mute ? .42 : kind === 'violin' ? .4 : 1), w, vol ? (st ? (kind === 'violin' ? .045 : .014) : .03) : br ? .035 : .06); v.vol = vol; v.freq = freq;
  }
  // убрать отзвучавшие непрерывные голоса
  sweep() { for (const [id, v] of this.v) if (v.a && !id.startsWith('L')) { this.v.delete(id); v.g.gain.setTargetAtTime(0, this.c.currentTime, .03); v.o.forEach(q => q.stop(this.c.currentTime + .4)); } }
  hush() { for (const [id, v] of this.v) { v.g.gain.cancelScheduledValues(0); v.g.gain.setTargetAtTime(0, this.c.currentTime, .03); v.o.forEach(q => { try { q.stop(this.c.currentTime + .3); } catch { } }); } this.v.clear(); }
  // кулак: всё быстро глохнет; разжал — громкость возвращается
  hold(on) { const g = this.master.gain, t = this.c.currentTime; g.cancelAndHoldAtTime ? g.cancelAndHoldAtTime(t) : g.cancelScheduledValues(t); g.setTargetAtTime(on ? 0 : .9, t, on ? .055 : .06); clearTimeout(this.ht); if (on) this.ht = setTimeout(() => { this.hush(); for (const n of this.ring.values()) n.v.gain.setTargetAtTime(0, this.c.currentTime, .02); this.ring.clear(); }, 380); }
}
