import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PARTS, DEF, CATS, GEARS, defaults, build, dispose, volts, mat } from './parts.js';
import { Sim } from './sim.js';
import { Sketch, SKETCHES } from './sketch.js';
import { EXAMPLES } from './examples.js';
import { Hands, loadHands } from './ar.js';

const $ = id => document.getElementById(id), root = document.documentElement;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
await Promise.race([Promise.all(['600 20px Onest', '800 20px Onest'].map(f => document.fonts.load(f, 'Яя12'))), new Promise(r => setTimeout(r, 2500))]).catch(() => { });

/* ================= сцена ================= */
const canvas = $('view');
const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
R.toneMapping = THREE.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 5, 700);
const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
const sun = new THREE.DirectionalLight('#fff4e4', 2.1); sun.position.set(-24, 52, 22); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 4;
Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 34, bottom: -34, near: 10, far: 120 });
const hemi = new THREE.HemisphereLight('#fff', '#8fa6b5', .5); scene.add(sun, hemi);

const MX = 32, MZ = 21;                      // половины коврика
const table = new THREE.Group(); scene.add(table);
{
  const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const wood = cv(1024, 1024, g => { g.fillStyle = '#d8b88c'; g.fillRect(0, 0, 1024, 1024); let s = 7; const rn = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 420; i++) { const y = rn() * 1024, a = rn() * 6; g.strokeStyle = `rgba(${rn() > .5 ? '120,78,38' : '255,236,205'},${.04 + rn() * .09})`; g.lineWidth = .6 + rn() * 3; g.beginPath(); for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + Math.sin(x / 1024 * 6.2832 + a) * 5); g.stroke(); } });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(4, 4);
  const t = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshStandardMaterial({ map: wood, roughness: .75 })); t.rotation.x = -Math.PI / 2; t.position.y = -.42; t.receiveShadow = true;
  const mt = cv(2048, 1344, g => { const u = 32; g.fillStyle = '#2a6f9e'; g.fillRect(0, 0, 2048, 1344); for (let i = 0; i <= 64; i++) { g.fillStyle = i % 8 ? '#3a7eac' : '#5e9cc4'; g.fillRect(i * u - 1, 0, i % 8 ? 1.5 : 3, 1344); } for (let i = 0; i <= 42; i++) { g.fillStyle = (i + 3) % 8 ? '#3a7eac' : '#5e9cc4'; g.fillRect(0, i * u - 1, 2048, (i + 3) % 8 ? 1.5 : 3); } });
  const m = new THREE.Mesh(new THREE.BoxGeometry(MX * 2, .4, MZ * 2), [0, 0, 1, 0, 0, 0].map(k => k ? new THREE.MeshStandardMaterial({ map: mt, roughness: .85 }) : mat('#1c5075', .8))); m.position.y = -.2; m.receiveShadow = m.castShadow = true;
  table.add(t, m);
}
scene.fog = new THREE.Fog('#d8b88c', 130, 230); const BG = new THREE.Color('#d3b186');
const glass = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: .28 })); glass.rotation.x = -Math.PI / 2; glass.receiveShadow = true; glass.visible = false; scene.add(glass);

const world = new THREE.Group(); scene.add(world);
const accent = new THREE.MeshBasicMaterial({ color: '#ff5a1f' });
const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(.62, .13, 8, 28), accent); m.rotation.x = Math.PI / 2; m.visible = false; scene.add(m); return m; });
const frame = new THREE.Group(); frame.visible = false; scene.add(frame);
for (let i = 0; i < 4; i++) frame.add(new THREE.Mesh(new THREE.BoxGeometry(1, .08, 1), accent));

/* свечение */
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.25, 'rgba(255,255,255,.42)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const halos = [], halo = i => halos[i] ||= (() => { const o = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: glowTex, fog: false }; const s = new THREE.Sprite(new THREE.SpriteMaterial(o)), f = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ ...o, polygonOffset: true, polygonOffsetFactor: -2 })); f.rotation.x = -Math.PI / 2; scene.add(s, f); return { s, f }; })();
/* дым */
const puffs = [];
function smoke(o, y = 2) { for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#6a6f73', transparent: true, depthWrite: false, opacity: 0 })); s.position.copy(o.position).add(new THREE.Vector3((Math.random() - .5), y, (Math.random() - .5))); scene.add(s); puffs.push({ s, t: -i * .12, v: 2.5 + Math.random() * 2 }); } }

/* движущиеся точки тока */
const DOTS = 700, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(.27, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe14d' }), DOTS); dots.frustumCulled = false; dots.count = 0; scene.add(dots);

/* ================= модель проекта ================= */
const parts = new Map(); let wires = [], nid = 1, sel = null, room = true, flow = true, sound = true, mode = 'table';
const sim = new Sim(), V3 = THREE.Vector3, tmp = new V3(), tm = new THREE.Matrix4();
sim.toneAt = i => { const n = sim.netOf(i); if (n < 0) return 0; for (const p of parts.values()) if (p.t === 'mcu' && p.s.on) for (const k in p.s.tone) if (p.s.tone[k] && sim.netOf(p.n[k]) === n) return p.s.tone[k]; return 0; };
const topo = () => sim.topo(parts, wires);

const boxes = new Map();
function addPart(t, x, z, r = 0, props = {}, id) {
  const def = DEF[t], ob = build(def), p = { id: id ?? nid, t, def, x, z, r, p: { ...defaults(def), ...props }, s: {}, ob, u: ob.userData.u, y: 0 };
  nid = Math.max(nid, p.id + 1);
  if (!boxes.has(t)) { const b = new THREE.Box3().setFromObject(ob); boxes.set(t, { c: b.getCenter(new V3()), s: b.getSize(new V3()) }); }
  const b = boxes.get(t), hit = new THREE.Mesh(new THREE.BoxGeometry(b.s.x, b.s.y, b.s.z), hitMat); hit.position.copy(b.c); hit.userData.part = p; ob.add(hit); p.hit = hit;
  world.add(ob); parts.set(p.id, p); def.init?.(p.p, p.s); place(p); return p;
}
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
function place(p) { p.ob.position.set(p.x, p.y, p.z); p.ob.rotation.y = p.r * Math.PI / 180; p.ob.updateMatrixWorld(true); }
function dropPart(p) { for (const w of wires.filter(w => w.a[0] === p.id || w.b[0] === p.id)) dropWire(w); world.remove(p.ob); p.hit.geometry.dispose(); dispose(p.ob); parts.delete(p.id); hush(p.id); if (sel === p) select(null); }

const pinDef = (p, n) => p.def.pinMap ? p.def.pinMap.get(n) : (p.def.pinMap = new Map(p.def.pins.map(q => [q.n, q]))).get(n);
const pinPos = (p, n, out = new V3()) => { const q = pinDef(p, n); return out.set(q.x, (q.y ?? .3) + .5, q.z).applyMatrix4(p.ob.matrixWorld); };
const COL = ['#ffb31a', '#2fae5a', '#8b56d8', '#f07f2c', '#e6e6e6', '#00a6b8'];
function autoCol(a, b) {
  const n = a[1] + '|' + b[1];
  if (/−|GND/.test(n)) return '#1d2329'; if (/\+|5V|VCC|VIN|VM/.test(n)) return '#dd2f23';
  return COL[wires.length % COL.length];
}
function curve(A, B) { const h = 1.5 + A.distanceTo(B) * .17; return new THREE.CubicBezierCurve3(A, new V3(A.x + (B.x - A.x) * .12, A.y + h, A.z + (B.z - A.z) * .12), new V3(B.x + (A.x - B.x) * .12, B.y + h, B.z + (A.z - B.z) * .12), B); }
function wireMesh(w) {
  const A = pinPos(parts.get(w.a[0]), w.a[1]), B = w.to || pinPos(parts.get(w.b[0]), w.b[1]);
  w.cv = curve(A, B); w.len = A.distanceTo(B) * 1.15 + 1.6;
  const g = new THREE.TubeGeometry(w.cv, 22, .17, 7);
  if (!w.ob) { w.ob = new THREE.Mesh(g, mat(w.c, .45)); w.ob.castShadow = true; w.pl = [0, 1].map(() => { const m = new THREE.Mesh(plug, mat('#20262c', .5)); m.castShadow = true; w.ob.add(m); return m; }); world.add(w.ob); }
  else { w.ob.geometry.dispose(); w.ob.geometry = g; w.ob.material = mat(w.c, .45); }
  w.pl[0].position.copy(A).y += .25; w.pl[1].position.copy(B).y += .25;
  w.pts = w.cv.getPoints(14);
}
const plug = new THREE.CylinderGeometry(.27, .27, .9, 10);
function addWire(a, b, c) {
  if (a[0] === b[0] && a[1] === b[1]) return null;
  if (wires.some(w => (w.a + '' === a + '' && w.b + '' === b + '') || (w.a + '' === b + '' && w.b + '' === a + ''))) return null;
  const w = { a, b, c: c || autoCol(a, b), ph: 0, i: 0 }; wires.push(w); wireMesh(w); topo(); return w;
}
function dropWire(w) { world.remove(w.ob); w.ob.geometry.dispose(); wires = wires.filter(q => q !== w); if (sel === w) select(null); }
const wiresOf = p => wires.filter(w => w.a[0] === p.id || w.b[0] === p.id);

/* ---------- шестерни и винты ---------- */
const axis = m => { const [x, z] = m.def.axis, a = m.r * Math.PI / 180; return [m.x + x * Math.cos(a) + z * Math.sin(a), m.z - x * Math.sin(a) + z * Math.cos(a)]; };
const spinners = () => [...parts.values()].filter(p => p.def.gear || p.def.prop);
let motors = [];
function mech() {
  const ms = motors = [...parts.values()].filter(p => p.def.axis), sp = spinners();
  for (const m of ms) m.kids = [];
  for (const g of sp) {
    g.s.on = null; g.s.link = null; g.s.w = 0;
    for (const m of ms) { const [x, z] = axis(m); if (!m.kids.length && Math.hypot(g.x - x, g.z - z) < .3) { g.s.on = m; g.x = x; g.z = z; m.kids.push(g); place(g); break; } }
  }
  const gs = sp.filter(g => g.def.gear);
  for (const m of ms) {
    m.s.load = 0; const q = [];
    for (const k of m.kids) { k.s.link = [m, 1, 0]; m.s.load += k.def.prop ? 1.6 : .15; if (k.def.gear) q.push(k); }
    while (q.length) {
      const a = q.shift(), A = GEARS[a.t], pa = m.s.ang * a.s.link[1] + a.s.link[2] || a.s.link[2];
      for (const b of gs) {
        if (b.s.link || b.s.on) continue; const B = GEARS[b.t], dx = b.x - a.x, dz = b.z - a.z;
        if (Math.abs(Math.hypot(dx, dz) - A.r - B.r) > .12) continue;
        const th = Math.atan2(-dz, dx), P = 6.283185307 / A.z, f = (((th - pa) / P) % 1 + 1) % 1, ab = th + Math.PI + (f + .5) * 6.283185307 / B.z;
        const k = -a.s.link[1] * A.z / B.z; b.s.link = [m, k, ab - (m.s.ang || 0) * k]; m.s.load += .12; q.push(b);
      }
    }
  }
}
function snapGear(g) {                         // притянуть к валу или к зубьям соседа
  for (const m of motors) { const [x, z] = axis(m); if (Math.hypot(g.x - x, g.z - z) < 2.4 && !m.kids.some(k => k !== g)) { g.x = x; g.z = z; return; } }
  if (!g.def.gear) return; const A = GEARS[g.t]; let best = null, bd = 1.6;
  for (const b of spinners()) if (b !== g && b.def.gear) { const d = Math.hypot(g.x - b.x, g.z - b.z), e = Math.abs(d - A.r - GEARS[b.t].r); if (e < bd && d > .1) { bd = e; best = [b, d]; } }
  if (best) { const [b, d] = best, k = (A.r + GEARS[b.t].r) / d; g.x = b.x + (g.x - b.x) * k; g.z = b.z + (g.z - b.z) * k; }
}

/* ---------- сохранение, отмена ---------- */
const dump = () => JSON.stringify({ parts: [...parts.values()].map(p => [p.id, p.t, +p.x.toFixed(3), +p.z.toFixed(3), p.r, p.p]), wires: wires.map(w => [w.a[0], w.a[1], w.b[0], w.b[1], w.c]) });
let undo = [], redo = [], last = '';
function load(d) {
  select(null); for (const p of [...parts.values()]) dropPart(p);
  for (const a of d.parts) if (DEF[a[1]]) addPart(a[1], a[2], a[3], a[4], a[5], a[0]);
  topo(); for (const [a, ap, b, bp, c] of d.wires) if (parts.has(a) && parts.has(b) && pinDef(parts.get(a), ap) && pinDef(parts.get(b), bp)) addWire([a, ap], [b, bp], c);
  mech(); topo();
}
function commit() { const d = dump(); if (d === last) return; undo.push(last); if (undo.length > 80) undo.shift(); redo = []; last = d; save(); }
function save() { store.set('verstak-now', JSON.parse(last)); $('tUndo').disabled = !undo.length; $('tRedo').disabled = !redo.length; }
function step(from, to) { if (!from.length) return; to.push(last); last = from.pop(); load(JSON.parse(last)); save(); }
function open(d, keep) { if (keep && last) { undo.push(last); redo = []; } nid = 1; load(d); last = dump(); save(); home(); }

/* ================= камера ================= */
const small = () => innerWidth <= 700, panelW = () => $('box').classList.contains('shut') || small() ? 0 : 272;
const orbit = { on: true };
canvas.addEventListener('pointerdown', onDown); // раньше OrbitControls: решаем, что под пальцем
const ctl = new OrbitControls(cam, canvas); Object.assign(ctl, { enableDamping: true, dampingFactor: .12, maxPolarAngle: 1.42, minDistance: 16, maxDistance: 220, screenSpacePanning: false, zoomToCursor: true });
ctl.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
function resize() {
  const W = innerWidth, H = innerHeight, pw = panelW();
  R.setPixelRatio(Math.min(devicePixelRatio, 2) * scale); R.setSize(W, H, false); cam.aspect = W / H;
  cam.setViewOffset(W, H, -pw / 2, -30, W, H); cam.updateProjectionMatrix();
}
function home() {
  // вписать в кадр всё, что стоит на столе
  const a = (innerWidth - panelW() - 40) / (innerHeight - 60), ar = mode === 'ar', bx = new THREE.Box3();
  for (const p of parts.values()) bx.expandByPoint(tmp.set(p.x, 0, p.z)); if (bx.isEmpty()) bx.set(new V3(-20, 0, -12), new V3(20, 0, 12));
  const c = bx.getCenter(new V3()), hx = bx.max.x - c.x + 11, hz = bx.max.z - c.z + 9, d = Math.min(210, Math.max(ar ? 62 : 66, 74 * hx / 32 * 1.5 / a, 74 * hz / 20));
  if (d < 74 && !ar && a > 1.2) c.set(0, 0, 0);
  ctl.target.copy(c); cam.position.copy(new V3(0, ar ? 1 : .98, ar ? .5 : .72).normalize().multiplyScalar(d)).add(c); ctl.update();
}
let scale = 1; addEventListener('resize', () => { resize(); });

/* ================= указатель: мышь, палец, рука ================= */
const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), ground = new THREE.Plane(new V3(0, 1, 0), 0);
const setRay = (x, y) => { nd.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(nd, cam); };
const onGround = (x, y, h = 0) => { setRay(x, y); ground.constant = -h; return ray.ray.intersectPlane(ground, new V3()) || new V3(); };
const toScreen = v => { tmp.copy(v).project(cam); return [(tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight, tmp.z]; };
const RAD = { mouse: 15, pen: 18, touch: 26, hand: 34 };
function pinAt(x, y, kind, skip) {
  let best = null, bd = RAD[kind] || 15; const v = new V3();
  // для руки зона контакта зависит от масштаба, чтобы мелкую деталь можно было взять за середину
  if (kind === 'hand') { const u = innerHeight / (2 * cam.position.distanceTo(ctl.target) * Math.tan(.2967)); bd = Math.min(32, Math.max(15, u * 1.45)); if (skip) bd *= 1.5; }
  for (const p of parts.values()) {
    if (!p.def.pins.length) continue;
    const c = toScreen(p.ob.position); if (Math.hypot(c[0] - x, c[1] - y) > innerWidth * .8) continue;
    for (const q of p.def.pins) { if (skip && skip[0] === p.id && skip[1] === q.n) continue; const s = toScreen(pinPos(p, q.n, v)), d = Math.hypot(s[0] - x, s[1] - y); if (s[2] < 1 && d < bd) { bd = d; best = [p.id, q.n]; } }
  } return best;
}
function partAt(x, y) { setRay(x, y); const h = ray.intersectObjects([...parts.values()].map(p => p.hit), false); return h[0]?.object.userData.part || null; }
function wireAt(x, y, kind) {
  let best = null, bd = (RAD[kind] || 15) * .75;
  for (const w of wires) { let a = null; for (const q of w.pts) { const s = toScreen(q); if (a) { const dx = s[0] - a[0], dy = s[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y); if (d < bd) { bd = d; best = w; } } a = s; } }
  return best;
}
const ptrs = new Map(); let pend = null;        // pend — провод, начатый щелчком
const bound = (v, m) => Math.min(m, Math.max(-m, v));

function draftTo(w, x, y, kind) { const q = pinAt(x, y, kind, w.a); w.snap = q; w.to = q ? pinPos(parts.get(q[0]), q[1]) : onGround(x, y, 1.5); wireMesh(w); }
function killDraft(w) { world.remove(w.ob); w.ob.geometry.dispose(); }
function finish(w, pin) { killDraft(w); if (pin && addWire(w.a, pin)) { click(900); commit(); } }

function down(P) {
  const { x, y, kind } = P; P.x0 = x; P.y0 = y; P.moved = 0;
  const pin = pinAt(x, y, kind);
  if (pend) { const w = pend; pend = null; finish(w, pin && pin + '' !== w.a + '' ? pin : null); P.mode = 'done'; return true; }
  if (pin) { P.mode = 'wire'; P.w = { a: pin, b: null, c: '#ff5a1f', to: pinPos(parts.get(pin[0]), pin[1]).add(new V3(.01, .5, 0)) }; wireMesh(P.w); return true; }
  const p = partAt(x, y);
  if (p && ![...ptrs.values()].some(q => q !== P && q.p === p)) { grab(P, p); return true; }
  P.mode = 'none'; P.w = wireAt(x, y, kind); return false;
}
function grab(P, p) {
  const g = onGround(P.x, P.y); P.mode = 'part'; P.p = p; P.dx = p.x - g.x; P.dz = p.z - g.z; P.r0 = p.r; P.a0 = P.a;
  P.kids = p.kids?.slice() || []; if (p.def.hold) { p.s.press = 1; click(500); }
}
function move(P) {
  if (!P.moved && Math.hypot(P.x - P.x0, P.y - P.y0) > (P.kind === 'mouse' ? 4 : P.kind === 'hand' ? 14 : 8)) P.moved = 1;
  if (P.mode === 'wire' && P.moved) draftTo(P.w, P.x, P.y, P.kind);
  if (P.mode === 'part' && (P.moved || P.fresh)) {
    const p = P.p, g = onGround(P.x, P.y); p.x = bound(g.x + P.dx, MX - 2); p.z = bound(g.z + P.dz, MZ - 2); p.lift = 1; P.did = 1;
    if (P.a !== undefined && P.a0 !== undefined) { const d = (P.a - P.a0) * 180 / Math.PI, k = Math.abs(d) < 14 ? 0 : d - Math.sign(d) * 14; p.r = P.r0 - k; }
    place(p); follow(p, P.kids);
    $('bin').classList.toggle('on', overBin(P));
  }
}
const overBin = P => !$('box').classList.contains('shut') && P.x < 272 && P.y > 60 && (!small() || !P.fresh);
function follow(p, kids) { if (p.def.axis) { const [x, z] = axis(p); for (const k of kids || p.kids || []) { k.x = x; k.z = z; place(k); for (const w of wiresOf(k)) wireMesh(w); } } for (const w of wiresOf(p)) wireMesh(w); }
function tap(p) { if (p.def.act) { p.p[p.def.act] = !p.p[p.def.act]; click(620); commit(); } select(p); }
function up(P) {
  $('bin').classList.remove('on');
  if (P.mode === 'wire') {
    if (P.moved) finish(P.w, P.w.snap); else if (P.kind === 'hand') { killDraft(P.w); tap(partAt(P.x0, P.y0) || parts.get(P.w.a[0])); } else { pend = P.w; hint('Теперь нажми на второй контакт'); }
  } else if (P.mode === 'part') {
    const p = P.p; p.lift = 0; if (p.def.hold) p.s.press = 0;
    if (P.did) {
      if (overBin(P)) { dropPart(p); topo(); mech(); click(200); }
      else { p.r = Math.round(((p.r % 360) + 360) % 360 / 15) * 15 % 360; if (p.def.gear || p.def.prop) snapGear(p); mech(); place(p); follow(p); if (P.fresh) select(p); click(330); }
      commit();
    } else if (!P.moved || P.kind === 'hand') tap(p);
  } else if (P.mode === 'none' && !P.moved) select(P.w || null);
}
function onDown(e) {
  unlock(); if (e.button) return; if (ptrs.size && [...ptrs.values()].some(q => q.kind !== 'hand')) { return; }
  const P = { id: e.pointerId, kind: e.pointerType || 'mouse', x: e.clientX, y: e.clientY }; ptrs.set(P.id, P);
  ctl.enabled = !down(P); tip(null);
}
addEventListener('pointermove', e => {
  const P = ptrs.get(e.pointerId);
  if (P) { P.x = e.clientX; P.y = e.clientY; move(P); return; }
  if (e.pointerType === 'mouse' && e.target === canvas) { if (pend) draftTo(pend, e.clientX, e.clientY, 'mouse'); hover(e.clientX, e.clientY); } else if (!hv.hand) tip(null);
});
const end = e => { const P = ptrs.get(e.pointerId); if (!P) return; ptrs.delete(e.pointerId); up(P); ctl.enabled = true; };
addEventListener('pointerup', end); addEventListener('pointercancel', end);
let hv = {};
function hover(x, y) { const q = pinAt(x, y, 'mouse'); tip(q, x, y); canvas.style.cursor = q ? 'crosshair' : partAt(x, y) ? 'grab' : 'default'; }
function tip(q) {
  hv.pin = q; const t = $('pinTip'); t.hidden = !q || mode === 'ar'; if (t.hidden) return;
  const p = parts.get(q[0]), i = sim.keys.get(q[0] + ':' + (p.def.group ? p.def.group(q[1]) : q[1])), s = toScreen(pinPos(p, q[1]));
  let ref = null; for (const b of parts.values()) for (const g of ['−', 'GND']) if (ref === null && b.n?.[g] >= 0 && i !== undefined) ref = b.n[g];
  t.textContent = q[1].replace('GND2', 'GND') + (i !== undefined && ref !== null ? ' · ' + volts(sim.x[i] - sim.x[ref]) : ''); t.style.left = s[0] + 'px'; t.style.top = s[1] + 'px';
}

/* ================= панель деталей ================= */
const list = $('list');
{
  const s = new THREE.Scene(); s.environment = scene.environment; const l = new THREE.DirectionalLight('#fff', 2.2); l.position.set(-3, 6, 4); s.add(l);
  const c = new THREE.PerspectiveCamera(24, 4 / 3, .1, 300); R.setPixelRatio(1); R.setSize(240, 180, false); R.shadowMap.enabled = false;
  CATS.forEach((cat, k) => {
    const h = document.createElement('h2'), g = document.createElement('div'); h.textContent = cat; g.className = 'grid'; list.append(h, g);
    for (const d of PARTS.filter(d => d.cat === k)) {
      const b = document.createElement('button'), cv = document.createElement('canvas'); b.className = 'card'; b.dataset.t = d.id; b.title = d.desc; cv.width = 240; cv.height = 180; b.append(cv, d.name); g.append(b);
      const o = build(d), p = { p: defaults(d), s: {}, def: d }; if (d.id === 'gearL' || d.id === 'gearS') o.userData.u.stand.visible = true; d.draw?.(p.p, p.s, o.userData.u, 9);
      s.add(o); const bx = new THREE.Box3().setFromObject(o), q = bx.getBoundingSphere(new THREE.Sphere()); c.position.copy(q.center).add(new V3(-.35, .95, 1).normalize().multiplyScalar(q.radius * 4.35)); c.lookAt(q.center);
      R.setClearColor(0, 0); R.render(s, c); cv.getContext('2d').drawImage(canvas, 0, 0, 240, 180); s.remove(o); dispose(o);
    }
  });
  const n = document.createElement('p'); n.id = 'none'; n.hidden = true; n.textContent = 'Такой детали пока нет.'; list.append(n); R.shadowMap.enabled = true;
}
$('find').oninput = e => {
  const q = e.target.value.trim().toLowerCase(); let any = 0;
  for (const g of list.querySelectorAll('.grid')) { let k = 0; for (const b of g.children) { const d = DEF[b.dataset.t]; b.hidden = !(d.name + ' ' + d.desc + ' ' + CATS[d.cat]).toLowerCase().includes(q); k += !b.hidden; } g.hidden = g.previousElementSibling.hidden = !k; any += k; }
  $('none').hidden = !!any;
};
function freeSpot(def) {
  const [w, d] = def.size, c = ctl.target;
  for (let r = 0; r < 34; r += 2) for (let k = 0; k < 16; k++) {
    const x = bound(Math.round(c.x + r * Math.cos(k * .3927)), MX - w / 2), z = bound(Math.round(c.z + r * .7 * Math.sin(k * .3927)), MZ - d / 2);
    if (![...parts.values()].some(p => { const s = p.r % 180 ? [p.def.size[1], p.def.size[0]] : p.def.size; return Math.abs(p.x - x) < (w + s[0]) / 2 + .6 && Math.abs(p.z - z) < (d + s[1]) / 2 + .6; })) return [x, z];
  } return [c.x, c.z];
}
function spawn(P, t) {
  const g = onGround(P.x, P.y), p = addPart(t, g.x, g.z); topo(); Object.assign(P, { mode: 'part', p, dx: 0, dz: 0, fresh: 1, moved: 1, did: 1, kids: [], r0: 0, a0: P.a });
  p.y = 6; if (small()) panel(false); return p;
}
let cardP = null, justDrag = false;
list.addEventListener('pointerdown', e => { const b = e.target.closest('.card'); if (!b || e.button) return; unlock(); justDrag = false; cardP = { id: e.pointerId, kind: e.pointerType, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: b.dataset.t }; if (e.pointerType !== 'mouse') b.releasePointerCapture?.(e.pointerId); });
addEventListener('pointermove', e => {
  if (!cardP || e.pointerId !== cardP.id) return; const dx = e.clientX - cardP.x0, dy = e.clientY - cardP.y0;
  if (cardP.kind === 'mouse' ? Math.hypot(dx, dy) > 8 : dx > 12 && dx > Math.abs(dy)) { const P = cardP; cardP = null; justDrag = true; P.x = e.clientX; P.y = e.clientY; ptrs.set(P.id, P); spawn(P, P.t); ctl.enabled = false; }
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { cardP = null; });
list.addEventListener('click', e => { const b = e.target.closest('.card'); if (!b) return; if (justDrag) { justDrag = false; return; } const d = DEF[b.dataset.t], [x, z] = freeSpot(d), p = addPart(d.id, x, z); p.y = 8; topo(); mech(); commit(); select(p); click(330); if (small()) panel(false); });
list.addEventListener('dragstart', e => e.preventDefault());
function panel(on) { $('box').classList.toggle('shut', !on); $('bToggle').setAttribute('aria-expanded', on); resize(); store.set('verstak-panel', on); }
$('bToggle').onclick = () => panel($('box').classList.contains('shut'));

/* ================= настройки детали ================= */
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), ru = s => String(s).replace(/(\d)\.(\d)/g, '$1,$2');
const X = '<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>', WC = ['#dd2f23', '#1d2329', ...COL];
let setOpen = false;                             // в AR окно настроек открывает только кнопка
function select(o) { if (o !== sel) setOpen = false; if (sel && !sel.def && sel.ob) sel.ob.material = mat(sel.c, .45); sel = o; draw(); }
function draw() {
  const el = $('insp'), o = sel, ar = mode === 'ar'; el.hidden = !o || (ar && !setOpen); $('tSet').hidden = !ar || !o; $('tSet').setAttribute('aria-pressed', ar && setOpen); frame.visible = false; if (!o) return;
  if (!o.def) {
    el.innerHTML = `<button class="x" data-a="close" aria-label="Закрыть">${X}</button><h2>Провод</h2><dl class="live"></dl><div class="f"><b>Цвет</b><div class="chips">${WC.map(c => `<button data-c="${c}" aria-label="Цвет ${c}" aria-pressed="${c === o.c}" style="width:40px;padding:0;background:${c};${c === o.c ? 'box-shadow:inset 0 0 0 4px var(--hot),inset 0 0 0 7px var(--bg)' : ''}"></button>`).join('')}</div></div><div class="acts"><button data-a="del">Убрать</button></div>`; live(); return;
  }
  const d = o.def; let h = `<button class="x" data-a="close" aria-label="Закрыть">${X}</button><h2>${esc(d.name)}</h2><p>${esc(d.desc)}</p><dl class="live"></dl>`;
  if (o.s.burnt) h += `<div class="acts"><button class="main" data-a="fix">Починить</button></div>`;
  for (const [k, f] of Object.entries(d.props)) {
    const v = o.p[k];
    if (f.t === 'range') h += `<div class="f"><label for="f-${k}">${f.label}<output>${ru(v)} ${f.unit}</output></label><input type="range" id="f-${k}" data-k="${k}" min="${f.min}" max="${f.max}" step="${f.step}" value="${+v}"></div>`;
    if (f.t === 'pick') h += `<div class="f"><b>${f.label}</b><div class="chips">${f.opts.map(x => `<button data-k="${k}" data-v="${x}" aria-pressed="${x === v}">${ru(x)}</button>`).join('')}</div></div>`;
    if (f.t === 'bool') h += `<div class="f"><div class="chips"><button data-k="${k}" data-v="!" aria-pressed="${!!v}">${f.label}: ${v ? 'да' : 'нет'}</button></div></div>`;
    if (f.t === 'code') h += `<div class="acts"><button class="main" data-a="code">Открыть программу</button></div><pre id="log" style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;max-height:110px;overflow:auto;margin:8px 0 0"></pre>`;
  }
  el.innerHTML = h + `<div class="acts"><button data-a="rot">Повернуть</button><button data-a="dup">Копия</button><button data-a="del">Убрать</button></div>`; live();
}
function live() {
  const o = sel, el = $('insp').querySelector('.live'); if (!o || !el) return;
  const r = o.def ? o.def.info?.(o, o.s, sim) || [] : [['Ток', ru(Math.abs(o.i) < 1e-5 ? '0 А' : Math.abs(o.i) < 1 ? +(Math.abs(o.i) * 1000).toFixed(1) + ' мА' : Math.abs(o.i).toFixed(2) + ' А')]];
  const h = r.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join(''); if (el.innerHTML !== h && el._h !== h) { el._h = h; el.innerHTML = h; }
  const l = $('log'); if (l && l.textContent !== o.s.log) { l.textContent = o.s.log; l.scrollTop = 1e6; }
}
$('insp').addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; sel.p[k] = +e.target.value; e.target.parentNode.querySelector('output').textContent = ru(e.target.value) + ' ' + sel.def.props[k].unit; });
$('insp').addEventListener('change', () => commit());
$('insp').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !sel) return; const { a, k, v, c } = b.dataset;
  if (k) { sel.p[k] = v === '!' ? !sel.p[k] : v; commit(); draw(); }
  if (c) { sel.c = c; wireMesh(sel); commit(); draw(); }
  if (a) act(a);
});
function act(a) {
  const o = sel; if (a === 'close') { if (mode === 'ar') { setOpen = false; return draw(); } return select(null); } if (!o) return;
  if (a === 'del') { if (o.def) dropPart(o); else dropWire(o); select(null); topo(); mech(); commit(); click(200); return; }
  if (!o.def) return;
  if (a === 'rot') { o.r = (o.r + 45) % 360; place(o); follow(o); mech(); commit(); click(330); }
  if (a === 'dup') { const [x, z] = freeSpot(o.def), p = addPart(o.t, x, z, o.r, { ...o.p }); p.y = 6; topo(); mech(); commit(); select(p); }
  if (a === 'fix') { o.s.burnt = 0; o.s.heat = 0; o.s.T = 0; o.s.k = null; draw(); }
  if (a === 'code') openCode(o);
}
addEventListener('keydown', e => {
  if (e.key === 'Escape' && mode === 'ar' && dlgs.some(d => d.open)) return $('veil').onclick();
  if (/INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range' || document.querySelector('dialog[open]')) return;
  const c = e.ctrlKey || e.metaKey;
  if (c && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); } else if (c && e.code === 'KeyY') { e.preventDefault(); step(redo, undo); }
  else if (c && e.code === 'KeyD') { e.preventDefault(); act('dup'); } else if (c) return;
  else if (e.key === 'Delete' || e.key === 'Backspace') act('del'); else if (e.code === 'KeyR') act('rot');
  else if (e.key === 'Escape') { if (pend) { killDraft(pend); pend = null; } select(null); }
});

/* ---------- инструменты ---------- */
$('tUndo').onclick = () => step(undo, redo); $('tRedo').onclick = () => step(redo, undo); $('tHome').onclick = home; $('tSet').onclick = () => { setOpen = !setOpen; draw(); }; $('tHelp').onclick = () => show($('gest'));
const tog = (id, f) => $(id).onclick = () => { const on = $(id).getAttribute('aria-pressed') !== 'true'; $(id).setAttribute('aria-pressed', on); f(on); };
tog('tLight', on => { room = on; document.body.classList.toggle('night', !on); hint(on ? 'Свет включён' : 'Свет выключен'); }); tog('tFlow', on => { flow = on; hint(on ? 'Ток виден' : 'Ток скрыт'); }); tog('tSound', on => { sound = on; hint(on ? 'Звук включён' : 'Звук выключен'); });
const told = new Map();
function hint(t, bad) { const n = performance.now(); if (n - (told.get(t) || -9e9) < 2500) return; told.set(t, n); const d = document.createElement('div'); d.textContent = t; if (bad) d.className = 'bad'; const T = $('toast'); T.append(d); while (T.children.length > 2) T.firstChild.remove(); setTimeout(() => d.remove(), bad ? 5500 : 2600); }

/* ---------- окна ---------- */
const dlgs = [...document.querySelectorAll('dialog')];
function show(d) { for (const q of dlgs) if (q.open) q.close(); if (mode === 'ar') { d.show(); document.activeElement?.blur(); $('veil').hidden = false; } else d.showModal(); d.scrollTop = 0; }
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
$('veil').onclick = () => dlgs.forEach(d => d.open && d.close());
for (const d of dlgs) { d.addEventListener('close', () => { $('veil').hidden = mode !== 'ar' || !dlgs.some(q => q.open); keysOff(); }); d.addEventListener('click', e => { const r = d.getBoundingClientRect(); if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) && e.detail) d.close(); }); }

/* ---------- экранная клавиатура для рук ---------- */
const LAY = { ru: ['йцукенгшщзхъ', 'фывапролджэё', 'ячсмитьбю.,'], en: ['qwertyuiop', 'asdfghjkl;', 'zxcvbnm,.='], n: ['1234567890', '(){}[]<>;:"\'', '=+-*/%!&|_#,.?'] };
let kEl = null, kL = 'ru', kUp = false;
function keysOn(el) { kEl = el; kL = el.id === 'cSrc' ? 'en' : 'ru'; kUp = false; el.inputMode = 'none'; el.focus(); keysDraw(); $('keys').hidden = false; document.documentElement.style.setProperty('--kh', $('keys').offsetHeight + 'px'); document.body.classList.add('kb'); el.scrollIntoView({ block: 'nearest' }); }
function keysOff() { if (!kEl) return; kEl.removeAttribute('inputmode'); kEl.blur(); kEl = null; $('keys').hidden = true; document.body.classList.remove('kb'); }
function keysDraw() {
  const k = (t, a, c = '') => `<button data-key="${esc(a ?? t)}" class="${c}">${esc(t)}</button>`, code = kEl.tagName === 'TEXTAREA';
  $('keys').innerHTML = LAY[kL].map((row, i) => `<div>${i === 2 && kL !== 'n' ? k('Aa', 'up', 'w') : ''}${[...row].map(c => k(kUp ? c.toUpperCase() : c)).join('')}${i === 2 ? k('Стереть', 'del', 'w') : ''}</div>`).join('') +
    `<div>${k(kL === 'ru' ? 'ABC' : 'АБВ', kL === 'ru' ? 'en' : 'ru', 'w')}${k(kL === 'n' ? 'ABC' : '123', kL === 'n' ? 'en' : 'n', 'w')}${k('Пробел', ' ', 'sp1 w')}${code ? k('↑', 'u') + k('↓', 'd') : ''}${k('←', 'l')}${k('→', 'r')}${code ? k('Ввод', '\n', 'w') : ''}${k('Готово', 'ok', 'w main')}</div>`;
}
$('keys').onpointerdown = e => e.preventDefault();
$('keys').onclick = e => {
  const b = e.target.closest('button'), a = b?.dataset.key; if (!a || !kEl) return; const t = kEl, i = t.selectionStart, j = t.selectionEnd, v = t.value, go = p => t.setSelectionRange(p, p); click(520);
  if (a === 'ok') return keysOff(); if (a === 'up') { kUp = !kUp; return keysDraw(); } if (LAY[a]) { kL = a; kUp = false; return keysDraw(); }
  if (a === 'l') go(Math.max(0, i - 1)); else if (a === 'r') go(j + 1);
  else if (a === 'u' || a === 'd') { const s = v.lastIndexOf('\n', i - 1) + 1, c = i - s, n = a === 'u' ? (s ? v.lastIndexOf('\n', s - 2) + 1 : 0) : (v.indexOf('\n', i) < 0 ? s : v.indexOf('\n', i) + 1), en = v.indexOf('\n', n); go(Math.min(n + c, en < 0 ? v.length : en)); }
  else { if (a === 'del') { if (i !== j) t.setRangeText('', i, j, 'end'); else if (i) t.setRangeText('', i - 1, i, 'end'); } else if (t.maxLength < 0 || v.length < t.maxLength) { t.setRangeText(a, i, j, 'end'); if (kUp) { kUp = false; keysDraw(); } } t.dispatchEvent(new Event('input', { bubbles: true })); }
  t.focus(); if (t.tagName === 'TEXTAREA') { const y = (t.value.slice(0, t.selectionStart).split('\n').length - 1) * 22.5; if (y < t.scrollTop) t.scrollTop = y; else if (y > t.scrollTop + t.clientHeight - 60) t.scrollTop = y - t.clientHeight + 60; }
};
$('exs').innerHTML = EXAMPLES.map((x, i) => `<button data-i="${i}">${x.name}<small>${x.d}</small></button>`).join('');
$('exs').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('proj').close(); open(EXAMPLES[b.dataset.i], 1); };
const mine = () => store.get('verstak-mine', []);
function drawMine() { const m = mine(); $('mine').innerHTML = m.length ? m.map((x, i) => `<div class="mine"><button data-i="${i}">${esc(x.name)}<small>${x.d.parts.length} дет.</small></button><button data-x="${i}" aria-label="Удалить ${esc(x.name)}">${X}</button></div>`).join('') : '<p style="color:var(--mut)">Здесь появятся сохранённые схемы. Они хранятся в этом браузере.</p>'; }
$('mine').onclick = e => { const b = e.target.closest('button'); if (!b) return; const m = mine(); if (b.dataset.x) { m.splice(b.dataset.x, 1); store.set('verstak-mine', m); drawMine(); } else { $('proj').close(); $('pName').value = m[b.dataset.i].name; open(m[b.dataset.i].d, 1); } };
$('bProj').onclick = () => { drawMine(); show($('proj')); };
$('pSave').onclick = () => { const n = $('pName').value.trim() || 'Без названия', m = mine().filter(x => x.name !== n); m.unshift({ name: n, d: JSON.parse(dump()) }); hint(store.set('verstak-mine', m) ? `Сохранено: ${n}` : 'Браузер не дал сохранить', 0); drawMine(); };
$('pNew').onclick = () => { $('proj').close(); $('pName').value = ''; open({ parts: [], wires: [] }, 1); hint('Чистый стол. Старая схема вернётся кнопкой «Отменить»'); };
let codeP = null;
function openCode(p) { codeP = p; $('cSrc').value = p.p.code; $('cErr').textContent = p.s.err || ''; show($('code')); }
$('cEx').innerHTML = Object.keys(SKETCHES).map(k => `<button data-s="${k}">${k}</button>`).join('');
$('cEx').onclick = e => { const k = e.target.dataset?.s; if (k) { $('cSrc').value = SKETCHES[k]; $('cErr').textContent = ''; } };
$('cSrc').onkeydown = e => { if (e.key === 'Tab') { e.preventDefault(); e.target.setRangeText('  ', e.target.selectionStart, e.target.selectionEnd, 'end'); } };
$('cRun').onclick = () => { try { new Sketch($('cSrc').value, {}); } catch (e) { $('cErr').textContent = e.message; return; } if (!parts.has(codeP.id)) return $('code').close(); codeP.p.code = $('cSrc').value; codeP.def.init(codeP.p, codeP.s); commit(); $('code').close(); hint('Программа запущена'); draw(); };

/* ================= звук ================= */
let ac = null; const beeps = new Map();
function unlock() { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { } }
function click(f) { if (!ac || !sound || ac.state !== 'running') return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .5, t + .05); g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .06); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .07); }
function beep(p) { if (!ac) return; let b = beeps.get(p.id); if (!b) { if (!p.s.f) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; g.gain.value = 0; o.connect(g).connect(ac.destination); o.start(); beeps.set(p.id, b = { o, g }); } const t = ac.currentTime; if (p.s.f) b.o.frequency.setTargetAtTime(p.s.f, t, .002); b.g.gain.setTargetAtTime(p.s.f && sound ? .035 : 0, t, .004); }
function hush(id) { const b = beeps.get(id); if (b) { b.o.stop(); beeps.delete(id); } }
document.addEventListener('visibilitychange', () => { if (document.hidden) for (const b of beeps.values()) b.g.gain.value = 0; });

/* ================= AR ================= */
let hands = null, facing = 'user';
const arMsg = (t, p, bar, btn) => { $('arBox').hidden = !t; $('arT').textContent = t || ''; $('arP').textContent = p || ''; $('arBar').hidden = bar === undefined; $('arBar').value = bar || 0; $('arBtn').textContent = btn || 'Вернуться к столу'; };
function setMode(m) {
  mode = m; const ar = m === 'ar'; for (const d of dlgs) if (d.open) d.close(); keysOff(); setOpen = false; document.body.classList.toggle('ar', ar); $('tHelp').hidden = !ar; draw(); $('mAr').setAttribute('aria-pressed', ar); $('mTable').setAttribute('aria-pressed', !ar);
  table.visible = !ar; glass.visible = ar; $('cam').hidden = $('hands').hidden = !ar; scene.fog.near = ar ? 9e3 : 130; scene.fog.far = ar ? 1e4 : 230;
  if (!ar) { hands?.stop(); arMsg(null); $('tFlip').hidden = true; ptrs.clear(); two = null; hPt.clear(); document.querySelectorAll('.hot').forEach(e => e.classList.remove('hot')); for (const p of parts.values()) { delete p.s.cm; delete p.s.cover; } tip(null); hv.hand = 0; ctl.enabled = true; } home();
}
$('mTable').onclick = $('arBtn').onclick = () => setMode('table');
$('mAr').onclick = async () => {
  if (mode === 'ar') return; unlock(); select(null); setMode('ar');
  hands ||= new Hands($('cam'), { down: hDown, move: hMove, up: hUp, gone: t => { hPt.delete(t.id); heat(t, null); } });
  arMsg('Включаю камеру', 'Браузер спросит разрешение. Видео никуда не отправляется, руки распознаются прямо на этом устройстве.');
  try { await hands.start(facing); } catch (e) {
    if (mode !== 'ar') return;
    const no = e.name === 'NotFoundError'; arMsg(no ? 'Камера не найдена' : 'Камера не открылась', no ? 'Подключи камеру и нажми AR ещё раз.' : 'Разреши доступ к камере и нажми AR ещё раз. Если окно с разрешением не появляется, включи камеру для этого сайта в настройках браузера.'); return;
  }
  if (mode !== 'ar') return hands.stop();
  try { arMsg('Учусь видеть руки', 'Загружается один раз.', .02); await loadHands((a, b) => { if (mode === 'ar') { $('arBar').value = a / b; $('arP').textContent = `Загружено ${a.toFixed(1).replace('.', ',')} из ${b.toFixed(1).replace('.', ',')} МБ`; } }); }
  catch (e) { console.error(e); if (mode === 'ar') { arMsg(null); hint('Руки распознать не получилось. Детали можно двигать мышкой или пальцем', 1); } return; }
  if (mode !== 'ar') return; arMsg(null); hint('Сведи большой и указательный пальцы, чтобы взять деталь'); if (!store.get('verstak-gest', 0)) { store.set('verstak-gest', 1); show($('gest')); }
  navigator.mediaDevices.enumerateDevices().then(d => { $('tFlip').hidden = mode !== 'ar' || d.filter(x => x.kind === 'videoinput').length < 2 || !matchMedia('(pointer:coarse)').matches; }).catch(() => { });
};
$('tFlip').onclick = async () => { facing = facing === 'user' ? 'environment' : 'user'; try { await hands.start(facing); } catch { hint('Вторая камера не открылась', 1); } };

// Рука ведёт себя как указатель: щипок — нажатие. Двумя руками по пустому месту — масштаб и поворот.
const hPt = new Map(); let two = null;
// Что под курсором руки. Небольшой промах прощается: ищем кнопку и рядом
const UI = 'button:not(:disabled),input,textarea', OFF = [[0, 0], ...[16, 30].flatMap(q => [[q, 0], [-q, 0], [0, q], [0, -q]])];
function uiAt(x, y) {
  let base = null;
  for (const [i, [dx, dy]] of OFF.entries()) { const e = document.elementFromPoint(x + dx, y + dy); if (!i) base = e; const h = e?.closest?.(UI); if (h && (i < 5 || base !== canvas)) return { el: e, hot: h }; }
  return { el: base, hot: null };
}
function heat(t, h) { if (t.hot === h) return; t.hot?.classList.remove('hot'); t.hot = h; h?.classList.add('hot'); }
function hDown(t) {
  // пальцы при щипке чуть уводят курсор, поэтому верим тому, что было подсвечено мгновение назад
  const now = performance.now(), u = t.keep && now - t.keepT < 180 && t.keep.isConnected ? { el: t.keep, hot: t.keep } : uiAt(t.x, t.y), el = u.hot || u.el;
  const P = { id: t.id, kind: 'hand', x: t.x, y: t.y, x0: t.x, y0: t.y, a: t.a, el }; hPt.set(t.id, P); heat(t, u.hot);
  if (el && el !== canvas && el !== document.body) {
    P.mode = 'ui'; P.card = el.closest('.card'); P.sc = el.closest('textarea,#list,#insp,dialog'); P.rg = el.closest('input[type=range]');
    if (el.closest('#keys')) { P.mode = 'key'; u.hot?.click(); } return;
  }
  if (down(P)) ptrs.set(t.id, P); else P.mode = 'air';
  const air = [...hPt.values()].filter(q => q.mode === 'air'); if (air.length === 2) two = { a: air[0], b: air[1], d: Math.hypot(air[0].x - air[1].x, air[0].y - air[1].y), g: Math.atan2(air[1].y - air[0].y, air[1].x - air[0].x), mx: (air[0].x + air[1].x) / 2, my: (air[0].y + air[1].y) / 2 };
}
function slide(x0, y0, x1, y1) { const sh = onGround(x0, y0).sub(onGround(x1, y1)).clampLength(0, 6), o = cam.position.clone().sub(ctl.target); ctl.target.add(sh); ctl.target.x = bound(ctl.target.x, MX); ctl.target.z = bound(ctl.target.z, MZ); cam.position.copy(ctl.target).add(o); }
function hMove(t) {
  if (!t.down) { const h = uiAt(t.x, t.y).hot; heat(t, h); if (h || performance.now() - (t.keepT || 0) > 180) { t.keep = h; t.keepT = performance.now(); } return; }
  const P = hPt.get(t.id); if (!P) return; const px = P.x, py = P.y; P.x = t.x; P.y = t.y; P.a = t.a;
  if (P.mode === 'key') return;
  if (P.mode === 'ui') {
    if (P.rg) { const q = P.rg.getBoundingClientRect(), k = Math.min(1, Math.max(0, (P.x - q.left - 8) / (q.width - 16))); P.rg.value = +P.rg.min + k * (P.rg.max - P.rg.min); P.rg.dispatchEvent(new Event('input', { bubbles: true })); return; }
    if (P.card && P.x > 272 && P.x - P.x0 > 20) { heat(t, null); ptrs.set(P.id, P); spawn(P, P.card.dataset.t); return; }
    if (!P.moved && (Math.abs(P.y - P.y0) > (P.sc ? 30 : 60) || Math.abs(P.x - P.x0) > 60)) { P.moved = 1; heat(t, null); }
    if (P.sc && P.moved) P.sc.scrollTop -= (P.y - py) * 1.4; return;
  }
  if (P.mode === 'air') {
    if (!two) { if (!P.moved && Math.hypot(P.x - P.x0, P.y - P.y0) > 20) P.moved = 1; if (P.moved) { slide(px, py, P.x, P.y); ctl.update(); } return; }
    if (two.a !== P && two.b !== P) return; const { a, b } = two, d = Math.hypot(a.x - b.x, a.y - b.y), g = Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const o = cam.position.clone().sub(ctl.target), dist = Math.min(150, Math.max(20, o.length() * Math.min(1.2, Math.max(.8, two.d / Math.max(30, d))))); let dg = g - two.g; if (Math.abs(dg) > 1) dg = 0;
    o.setLength(dist).applyAxisAngle(new V3(0, 1, 0), dg); slide(two.mx, two.my, mx, my); cam.position.copy(ctl.target).add(o); ctl.update(); a.moved = b.moved = 1; Object.assign(two, { d, g, mx, my }); return;
  }
  move(P);
}
function hUp(t) {
  const P = hPt.get(t.id); if (!P) return; hPt.delete(t.id); ptrs.delete(t.id); t.keep = null; t.keepT = 0; heat(t, null); if (two && (two.a === P || two.b === P)) { two = null; return; }
  if (P.mode === 'key') return;
  if (P.mode === 'ui') {
    if (P.rg) return commit(); if (P.moved) return; const f = P.el.closest('textarea,input'); if (f) return keysOn(f);
    const b = P.el.closest('button'); if (b) { justDrag = false; if (kEl && !b.closest('dialog,#box')) keysOff(); b.click(); } else if (P.el.id === 'veil') P.el.onclick(); return;
  }
  if (P.mode === 'air') { P.mode = 'none'; if (P.moved) return; P.moved = 0; }
  up(P);
}
function handSense() {
  const T = hands?.tracks || []; let k = 0; hv.hand = 0;
  for (const t of T) if (!t.down && !t.hot && k < 2) { const q = pinAt(t.x, t.y, 'hand'); if (q) { ring(k++, q); hv.hand = 1; } }
  if (T.length) hv.pin = null;
  for (const p of parts.values()) {
    if (p.t !== 'ldr' && p.t !== 'solar' && p.t !== 'dist') continue; const s = toScreen(p.ob.position), m = Math.min(innerWidth, innerHeight); let d = 1e9; for (const t of T) d = Math.min(d, Math.hypot(t.mx - s[0], t.my - s[1]));
    if (p.t === 'dist') { if (T.length) p.s.cm = Math.min(200, Math.max(2, d / m * 260 - 20)); else delete p.s.cm; } else p.s.cover = (p.s.cover || 0) + ((d < m * .15 ? .97 : 0) - (p.s.cover || 0)) * .2;
  } return k;
}
const ring = (i, q) => { const p = parts.get(q[0]); if (!p) return; const m = rings[i]; pinPos(p, q[1], m.position); m.position.y -= .1; m.visible = true; const k = p.def.flat ? .62 : 1; m.scale.set(k, k, k); };

/* ================= кадр ================= */
let pt = 0, acc = 0, lt = 0, slow = 0, frames = 0, fT = 0, dim = 1, H = 1 / 120;
function events() {
  for (const p of parts.values()) {
    const s = p.s; if (s.event) { const e = s.event; s.event = null; if (e === 'click') click(700); else { smoke(p.ob); click(120); hint({ led: 'Светодиод сгорел: ток слишком большой. Поставь перед ним резистор', lamp: 'Лампочка перегорела: напряжение слишком большое', fuse: 'Предохранитель сработал: ток был слишком большой' }[e], 1); if (sel === p) draw(); } }
    if (s.hot >= 1) { s.hot = .3; if (p.t !== 'psu') { smoke(p.ob); hint('Короткое замыкание! Ток идёт мимо деталей', 1); } }
    if (p.t === 'buzz') beep(p);
  }
}
function frameFn(t) {
  requestAnimationFrame(frameFn); const now = t / 1000, dt = Math.min(.1, now - pt || .016); pt = now;
  // подстройка чёткости под слабые устройства
  frames++; if (now - fT > 2) { const f = frames / (now - fT); if (fT && !document.hidden) { if (f < 34 && scale > .55) { scale -= .15; resize(); } else if (f < 28 && sun.castShadow && scale <= .6) { sun.castShadow = false; } } fT = now; frames = 0; }
  if (mode === 'ar') hands?.frame(t);
  for (const m of rings) m.visible = false; let rk = mode === 'ar' ? handSense() : 0;
  if (hv.pin && !hv.hand && parts.has(hv.pin[0])) ring(rk++, hv.pin); for (const P of ptrs.values()) if (P.mode === 'wire' && P.w.snap && rk < 3) ring(rk++, P.w.snap); if (pend?.snap && rk < 3) ring(rk++, pend.snap);
  // электричество
  sim.light = room ? 1 : .04; acc = Math.min(acc + dt, .1); const s0 = performance.now(); let n = 0;
  while (acc >= H && n < 12) { sim.step(H); acc -= H; n++; if (performance.now() - s0 > 14) { acc = 0; H = Math.min(1 / 50, H * 1.3); break; } }
  events();
  for (const m of motors) for (const g of parts.values()) if (g.s.link?.[0] === m) { g.s.ang = (m.s.ang || 0) * g.s.link[1] + g.s.link[2]; g.s.w = m.s.w * g.s.link[1]; }
  let h = 0;
  for (const p of parts.values()) {
    const y = p.lift ? .9 : 0; if (Math.abs(p.y - y) > .01) { p.y += (y - p.y) * Math.min(1, dt * 14); if (Math.abs(p.y - y) < .012) p.y = y; place(p); for (const w of wiresOf(p)) wireMesh(w); }
    p.def.draw?.(p.p, p.s, p.u, now);
    if (p.def.light) for (const [x, ly, z, c, l] of p.def.light(p.p, p.s)) if (l > .03 && h < 60) {
      const o = halo(h++), k = (room ? .55 : 1.15) * Math.min(1.5, l); o.s.visible = o.f.visible = true; o.s.position.set(x, ly, z).applyMatrix4(p.ob.matrixWorld); o.f.position.set(o.s.position.x, .06, o.s.position.z);
      o.s.material.color.set(c); o.f.material.color.set(c); o.s.material.opacity = Math.min(1, k * .7); o.f.material.opacity = Math.min(1, k * .6); o.s.scale.setScalar(5 + 3 * k); o.f.scale.setScalar(room ? 12 : 26);
    }
  }
  for (; h < halos.length; h++) halos[h].s.visible = halos[h].f.visible = false;
  // точки тока
  let c = 0;
  if (flow) for (const w of wires) { const a = Math.abs(w.i); if (a < 5e-5) continue; const v = Math.min(16, 2.5 + 3.2 * Math.max(0, Math.log10(a / 2e-4))) * Math.sign(w.i); w.ph = ((w.ph + v * dt) % 2.4 + 2.4) % 2.4; for (let d = w.ph; d < w.len && c < DOTS; d += 2.4) { w.cv.getPoint(d / w.len, tmp); dots.setMatrixAt(c++, tm.makeTranslation(tmp.x, tmp.y, tmp.z)); } }
  dots.count = c; dots.instanceMatrix.needsUpdate = true;
  for (let i = puffs.length; i--;) { const q = puffs[i]; q.t += dt; const k = q.t / 1.6; if (k > 1) { scene.remove(q.s); q.s.material.dispose(); puffs.splice(i, 1); } else if (k > 0) { q.s.position.y += q.v * dt; q.s.scale.setScalar(1.5 + k * 4); q.s.material.opacity = .55 * Math.sin(Math.PI * k); } }
  // выделение
  if (sel?.def) { const b = boxes.get(sel.t), w = b.s.x + .9, d = b.s.z + .9, e = .18; frame.visible = true; frame.position.set(sel.x, .06, sel.z); frame.rotation.y = sel.r * Math.PI / 180;[[0, -d / 2, w, e], [0, d / 2, w, e], [-w / 2, 0, e, d], [w / 2, 0, e, d]].forEach(([x, z, sx, sz], i) => { const m = frame.children[i]; m.position.set(b.c.x + x, 0, b.c.z + z); m.scale.set(sx, 1, sz); }); }
  if (sel && !sel.def && sel.ob) sel.ob.material = accent;
  if (now - lt > .15) { lt = now; live(); if (hv.pin && mode !== 'ar') tip(hv.pin); }
  // свет
  dim += ((room ? 1 : .1) - dim) * Math.min(1, dt * 7); const ar = mode === 'ar', dk = ar ? Math.max(dim, .3) : dim; sun.intensity = 1.75 * dk; hemi.intensity = .3 * dk; scene.environmentIntensity = .42 * Math.max(dk, .14);
  if (ar) scene.background = null; else { scene.background = BG; BG.set('#d3b186').multiplyScalar(dim); scene.fog.color.copy(BG); const q = cam.position.distanceTo(ctl.target); scene.fog.near = q + 60; scene.fog.far = q + 170; }
  ctl.update(); R.setClearColor(0, 0); R.render(scene, cam);
  if (ar && hands) hands.draw($('hands'));
}
panel(innerWidth < 760 ? false : store.get('verstak-panel', true)); resize();
const savedNow = store.get('verstak-now', null);
try { open(savedNow?.parts ? savedNow : EXAMPLES[0]); } catch (e) { console.error(e); open(EXAMPLES[0]); }
undo = []; save();
if (!savedNow) hint('Это пример. Тяни детали слева и соединяй контакты проводами');
window.__ok = 1; window.verstak = { parts, sim, get wires() { return wires; }, open, EXAMPLES, addPart, addWire, topo, mech, toScreen, pinPos, setMode, get hands() { return hands; }, set hands(h) { hands = h; }, hcb: { down: hDown, move: hMove, up: hUp }, hPt, get sel() { return sel; }, get H() { return H; }, get scale() { return scale; }, dump };
requestAnimationFrame(frameFn);
