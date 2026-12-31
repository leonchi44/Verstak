// Расчёт электрической схемы: метод узловых потенциалов.
// Все источники записаны как «ток + проводимость», поэтому неизвестные — только напряжения узлов.
export const softplus = u => u > 30 ? u : u < -30 ? 0 : Math.log1p(Math.exp(u));
const sig = u => u > 30 ? 1 : u < -30 ? 0 : 1 / (1 + Math.exp(-u));
const VS = .045;                        // мягкость колена диода, В
export const diodeI = (v, vf, rd) => VS * softplus((v - vf) / VS) / rd;
export const WIRE_R = .02;

export class Sim {
  constructor() { this.n = 0; this.x = new Float64Array(0); this.nl = []; this.t = 0; }

  // Пересобрать узлы после любого изменения деталей или проводов
  topo(parts, wires) {
    const old = new Map();
    if (this.keys) this.keys.forEach((i, k) => old.set(k, this.x[i]));
    this.parts = parts; this.wires = wires;
    this.keys = new Map();
    const node = (p, pin) => {
      const k = p.id + ':' + (p.def.group ? p.def.group(pin) : pin);
      if (!this.keys.has(k)) this.keys.set(k, this.keys.size);
      return this.keys.get(k);
    };
    for (const w of wires) {
      w.na = node(parts.get(w.a[0]), w.a[1]);
      w.nb = node(parts.get(w.b[0]), w.b[1]);
    }
    const N = this.n = this.keys.size;
    for (const p of parts.values()) {
      p.n = {};
      if (p.def.group) continue;
      for (const q of p.def.pins) {
        const i = this.keys.get(p.id + ':' + q.n);
        p.n[q.n] = i === undefined ? -1 : i;
      }
    }
    // Сети: что соединено проводами напрямую
    const up = this.net = Array.from({ length: N }, (_, i) => i);
    const f = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (const w of wires) up[f(w.na)] = f(w.nb);
    for (let i = 0; i < N; i++) up[i] = f(i);
    this.x = new Float64Array(N); this.keys.forEach((i, k) => { this.x[i] = old.get(k) || 0; });
    this.A0 = new Float64Array(N * N); this.A = new Float64Array(N * N);
    this.b0 = new Float64Array(N); this.b = new Float64Array(N);
  }
  netOf(i) { return i < 0 ? -1 : this.net[i]; }

  v(a) { return a < 0 ? 0 : this.x[a]; }
  d(a, b) { return a < 0 || b < 0 ? 0 : this.x[a] - this.x[b]; }

  G(a, b, g) { const n = this.n, A = this.A0; A[a * n + a] += g; A[b * n + b] += g; A[a * n + b] -= g; A[b * n + a] -= g; }
  R(a, b, r) { if (a >= 0 && b >= 0 && a !== b) this.G(a, b, 1 / r); }
  V(a, b, v, r) { if (a < 0 || b < 0 || a === b) return; this.G(a, b, 1 / r); this.b0[a] += v / r; this.b0[b] -= v / r; }
  I(a, b, i) { if (a < 0 || b < 0) return; this.b0[a] -= i; this.b0[b] += i; }
  D(a, b, vf, rd) { if (a >= 0 && b >= 0 && a !== b) this.nl.push([0, a, b, vf, rd]); }
  Q(b, c, e, beta) {
    if (b < 0 || e < 0) return;
    this.nl.push([0, b, e, .65, 4]);
    if (c >= 0) this.nl.push([1, b, c, e, beta]);
  }

  step(dt) {
    this.dt = dt; this.t += dt;
    const n = this.n;
    this.nl.length = 0;
    if (n) { this.A0.fill(0); this.b0.fill(0); for (let i = 0; i < n; i++) this.A0[i * n + i] = 1e-9; }
    for (const p of this.parts.values()) if (p.def.stamp) p.def.stamp(this, p.n, p.p, p.s);
    for (const w of this.wires) this.R(w.na, w.nb, WIRE_R);
    if (n) this.newton();
    for (const w of this.wires) w.i = (this.x[w.na] - this.x[w.nb]) / WIRE_R;
    for (const p of this.parts.values()) if (p.def.tick) p.def.tick(this, p.n, p.p, p.s, dt, p);
  }

  newton() {
    const { n, A, b, A0, b0, nl } = this;
    let x = this.x;
    const max = nl.length ? 40 : 1;
    for (let it = 0; it < max; it++) {
      A.set(A0); b.set(b0);
      for (const e of nl) {
        if (e[0] === 0) {
          const [, a, c, vf, rd] = e, v = x[a] - x[c], u = (v - vf) / VS;
          const g = sig(u) / rd + 1e-9, i = VS * softplus(u) / rd, k = i - g * v;
          A[a * n + a] += g; A[c * n + c] += g; A[a * n + c] -= g; A[c * n + a] -= g;
          b[a] -= k; b[c] += k;
        } else {
          const [, B, C, E, beta] = e, vb = x[B] - x[E], vc = x[C] - x[E], u = (vb - .65) / VS;
          const ib = VS * softplus(u) / 4, gb = sig(u) / 4;
          const S = vc > 0 ? 1 - Math.exp(-vc / .1) : vc / .1, dS = vc > 0 ? Math.exp(-vc / .1) / .1 : 10;
          const gm = beta * gb * S, go = beta * ib * dS + 1e-9, i = beta * ib * S, k = i - gm * vb - go * vc;
          A[C * n + B] += gm; A[C * n + C] += go; A[C * n + E] -= gm + go;
          A[E * n + B] -= gm; A[E * n + C] -= go; A[E * n + E] += gm + go;
          b[C] -= k; b[E] += k;
        }
      }
      this.solve(A, b, n);
      let dmax = 0;
      const damp = it > 14 ? .5 : 1;
      for (let i = 0; i < n; i++) {
        const nx = Number.isFinite(b[i]) ? b[i] : 0, d = nx - x[i];
        if (Math.abs(d) > dmax) dmax = Math.abs(d);
        x[i] += d * damp;
      }
      if (dmax < 1e-4) break;
    }
  }

  solve(A, b, n) {                      // исключение Гаусса, нули пропускаются
    for (let k = 0; k < n; k++) {
      const pk = A[k * n + k] || 1e-12;
      for (let i = k + 1; i < n; i++) {
        const f = A[i * n + k]; if (f === 0) continue;
        const m = f / pk;
        for (let j = k + 1; j < n; j++) { const q = A[k * n + j]; if (q !== 0) A[i * n + j] -= m * q; }
        b[i] -= m * b[k];
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let j = i + 1; j < n; j++) { const q = A[i * n + j]; if (q !== 0) s -= q * b[j]; }
      b[i] = s / (A[i * n + i] || 1e-12);
    }
  }
}
