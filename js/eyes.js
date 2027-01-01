// Поиск рук. На полном кадре кисть слишком мелкая, и модель не замечает вытянутый палец или щипок.
// Поэтому у каждой руки своё квадратное окно: пока руки нет, оно осматривает кадр, потом едет за ней.
const PALM = [0, 5, 9, 13, 17], BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 13, 17, 0], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]], cl = (v, a, b) => Math.min(b, Math.max(a, v));
export const OPT = { runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .3, minHandPresenceConfidence: .4, minTrackingConfidence: .4 };
export class Eyes {
  // make: () => обещание с распознавателем на одну руку
  static async open(make) { const a = await make(); let b = null; try { b = await make(); } catch { } return new Eyes(b ? [a, b] : [a]); }
  constructor(lms) { this.S = lms.map(lm => ({ lm, hand: null, x: null, k: 0, c: self.OffscreenCanvas ? new OffscreenCanvas(8, 8) : document.createElement('canvas') })); this.t = 0; this.n = 0; }
  look(src, W, H) {
    const z = Math.min(W, H), wide = W >= H, room = Math.max(W, H) - z, q = Math.min(z, 480); this.n++;
    for (const s of this.S) s.now = null;
    const see = (s, at, hide) => { // одно окно: нарисовать, при нужде закрасить уже найденную руку, распознать
      const X = wide ? at : 0, Y = wide ? 0 : at, c = s.c; if (c.width !== q) c.width = c.height = q; const g = s.g ||= c.getContext('2d'); g.drawImage(src, X, Y, z, z, 0, 0, q, q);
      if (hide) { const p = hide.l.map(a => [(a.x * W - X) * q / z, (a.y * H - Y) * q / z]); g.strokeStyle = '#777'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = hide.s * q / z * .55; g.beginPath(); for (const b of BONES) b.forEach((i, j) => j ? g.lineTo(...p[i]) : g.moveTo(...p[i])); const w = p[0], m = p[9]; g.moveTo(...w); g.lineTo(w[0] + (w[0] - m[0]) * .8, w[1] + (w[1] - m[1]) * .8); g.stroke(); }
      this.t = Math.max(this.t + 1, performance.now()); const r = s.lm.detectForVideo(c, this.t), l = r.landmarks[0]; if (!l || [l[9], l[0]].every(a => a.x < 0 || a.x > 1 || a.y < 0 || a.y > 1)) return null;
      const f = l.map(a => ({ x: (a.x * z + X) / W, y: (a.y * z + Y) / H, z: a.z })), d = (a, b) => Math.hypot((f[a].x - f[b].x) * W, (f[a].y - f[b].y) * H);
      const S = Math.max(d(0, 9), 1.25 * d(5, 17), 8); if (f.some((_, i) => d(i, 9) > S * 3.2)) return null; // такой кисти не бывает
      return { l: f, w: r.worldLandmarks[0], h: r.handedness[0], s: S, m: PALM.reduce((a, i) => [a[0] + f[i].x * W / 5, a[1] + f[i].y * H / 5], [0, 0]) };
    };
    const box = a => { const X = a.l.map(q => q.x * W), Y = a.l.map(q => q.y * H); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }, over = (a, b) => { if (!a || !b) return 0; const p = box(a), q = box(b), w = Math.min(p[2], q[2]) - Math.max(p[0], q[0]), h = Math.min(p[3], q[3]) - Math.max(p[1], q[1]); return w > 0 && h > 0 ? w * h / Math.max(1, (p[2] - p[0]) * (p[3] - p[1])) : 0; }; // какая часть a лежит внутри b
    const same = (a, b) => a && b && Math.hypot(a.m[0] - b.m[0], a.m[1] - b.m[1]) < .4 * Math.max(a.s, b.s), other = s => this.S.find(o => o !== s);
    for (const s of this.S) if (s.hand) { // рука известна: окно стоит на месте, пока она не подошла к его краю
      const m = s.hand.m[wide ? 0 : 1], e = Math.min(z * .3, s.hand.s * 1.5); let at = s.x, moved = false; if ((m - at < e && at > 0) || (at + z - m < e && at < room)) { at = cl(m - z / 2, 0, room); moved = Math.abs(at - s.x) > 1; s.x = at; }
      let r = see(s, at); if (!r) r = see(s, at, other(s)?.hand); s.now = r; if (!r) { s.lost = cl(m - z / 2, 0, room); s.k = 0; }
    }
    const [a, b] = this.S; if (b && same(a.now, b.now)) { b.now = null; b.lost = null; }
    let busy = false; for (const s of this.S) if (!s.hand && !busy) { // руки нет: сначала там, где потерялась, потом по всему кадру
      const o = other(s)?.now; if (o && this.S.length > 1 && s.lost == null && this.n % 2) break; busy = true;
      const spots = room < z * .15 ? [room / 2] : [0, room, room / 2], at = s.lost ?? spots[s.k++ % spots.length]; s.tries = s.lost != null ? (s.tries || 0) + 1 : 0; if (s.tries > 2) s.lost = null;
      const r = see(s, at, o); if (r && !same(r, o) && over(r, o) < .4) { s.now = r; s.x = at; s.lost = null; }
    }
    for (const s of this.S) s.hand = s.now; const R = this.S.filter(s => s.hand).map(s => s.hand); return { landmarks: R.map(r => r.l), worldLandmarks: R.map(r => r.w), handedness: R.map(r => r.h) };
  }
}
