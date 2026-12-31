// Маленький интерпретатор языка в стиле Arduino (подмножество C++).
const TYPES = new Set(['void', 'int', 'long', 'float', 'double', 'bool', 'boolean', 'byte', 'char', 'const', 'static', 'unsigned', 'String', 'short', 'uint8_t']);
const FL = new Set(['float', 'double']);
const OPS = ['<<=', '>>=', '==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%=', '<<', '>>'];
const BIN = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };
const ASG = new Set(['=', '+=', '-=', '*=', '/=', '%=', '<<=', '>>=']);
export class SketchError extends Error { constructor(m, line) { super(`Строка ${line}: ${m}`); this.line = line; } }

function lex(src) {
  const out = [], defs = new Map(); let i = 0, line = 1;
  const push = (t, v) => out.push({ t, v, line });
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i); const s = src.slice(i, e < 0 ? undefined : e + 2); line += s.split('\n').length - 1; i += s.length; continue; }
    if (c === '#') {
      let e = src.indexOf('\n', i); if (e < 0) e = src.length;
      const m = /^#define\s+(\w+)\s+(.+?)\s*(\/\/.*)?$/.exec(src.slice(i, e));
      if (m) defs.set(m[1], lex(m[2]).slice(0, -1));
      i = e; continue;
    }
    let m = /^(0x[\da-f]+|\d+\.?\d*(e-?\d+)?f?|\.\d+)[ul]*/i.exec(src.slice(i, i + 40));
    if (m) { const s = m[1], hex = /^0x/i.test(s); out.push({ t: 'num', v: hex ? parseInt(s, 16) : parseFloat(s), fl: !hex && /[.e]/i.test(s), line }); i += m[0].length; continue; }
    m = /^[A-Za-z_]\w*/.exec(src.slice(i, i + 80));
    if (m) { const d = defs.get(m[0]); if (d) d.forEach(k => out.push({ ...k, line })); else push('id', m[0]); i += m[0].length; continue; }
    if (c === '"' || c === "'") {
      let s = '', j = i + 1;
      while (j < src.length && src[j] !== c) { if (src[j] === '\n') throw new SketchError('не закрыта кавычка', line); if (src[j] === '\\') { j++; s += src[j] === 'n' ? '\n' : src[j]; } else s += src[j]; j++; }
      push('str', s); i = j + 1; continue;
    }
    const op = OPS.find(o => src.startsWith(o, i)) || (/[-+*/%=<>!&|^~?:;,.(){}[\]]/.test(c) ? c : null);
    if (!op) throw new SketchError(`непонятный символ «${c}»`, line);
    push('op', op); i += op.length;
  }
  out.push({ t: 'eof', v: 'конец', line });
  return out;
}

function parse(src) {
  const T = lex(src); let i = 0;
  const pk = v => T[i].t !== 'str' && T[i].v === v, line = () => T[i].line;
  const eat = v => pk(v) ? (i++, true) : false;
  const need = v => { if (!eat(v)) { const l = i && v === ';' ? T[i - 1].line : line(); throw new SketchError(`здесь нужно «${v}», а стоит «${T[i].v}»`, l); } };
  const name = () => { if (T[i].t !== 'id') throw new SketchError(`нужно имя, а стоит «${T[i].v}»`, line()); return T[i++].v; };
  const isType = () => T[i].t === 'id' && TYPES.has(T[i].v);
  const type = () => { let f = 'int'; while (isType()) { const v = T[i++].v; if (!['const', 'static', 'unsigned'].includes(v)) f = v; } return f; };

  const prim = () => {
    const t = T[i], l = t.line;
    if (t.t === 'num') { i++; return { k: 'num', v: t.v, f: t.fl, l }; }
    if (t.t === 'str') { i++; return { k: 'num', v: t.v, l }; }
    if (eat('(')) {
      if (isType()) { const ty = type(); need(')'); return { k: 'cast', ty, a: unary(), l }; }
      const e = expr(); need(')'); return e;
    }
    if (t.t === 'id') {
      if (isType()) { const ty = type(); need('('); const a = expr(); need(')'); return { k: 'cast', ty, a, l }; }
      let n = name(); if (eat('.')) n += '.' + name();
      if (eat('(')) { const a = []; if (!eat(')')) { do a.push(asg()); while (eat(',')); need(')'); } return { k: 'call', n, a, l }; }
      if (eat('[')) { const ix = expr(); need(']'); return { k: 'idx', n, ix, l }; }
      return { k: 'var', n, l };
    }
    throw new SketchError(`не понимаю «${t.v}»`, l);
  };
  const post = () => { const a = prim(); for (const o of ['++', '--']) if (eat(o)) return { k: 'inc', d: o === '++' ? 1 : -1, post: 1, a, l: a.l }; return a; };
  const unary = () => {
    const l = line();
    for (const o of ['!', '-', '+', '~']) if (eat(o)) return { k: 'un', o, a: unary(), l };
    for (const o of ['++', '--']) if (eat(o)) return { k: 'inc', d: o === '++' ? 1 : -1, a: unary(), l };
    return post();
  };
  const bin = p => { let a = unary(); while (T[i].t === 'op' && BIN[T[i].v] >= p) { const o = T[i].v, l = line(); i++; a = { k: 'bin', o, a, b: bin(BIN[o] + 1), l }; } return a; };
  const asg = () => {
    const a = bin(1), l = line();
    if (eat('?')) { const b = asg(); need(':'); return { k: 'tern', a, b, c: asg(), l }; }
    if (T[i].t === 'op' && ASG.has(T[i].v)) {
      if (a.k !== 'var' && a.k !== 'idx') throw new SketchError('слева от «=» должна быть переменная', l);
      const o = T[i++].v; return { k: 'asg', o, a, b: asg(), l };
    }
    return a;
  };
  const expr = asg;
  const decl = (ty, n) => {
    const l = line(), d = [];
    for (;;) {
      if (eat('[')) {
        const size = pk(']') ? null : expr(); need(']'); let init = null;
        if (eat('=')) { need('{'); init = []; while (!eat('}')) { init.push(asg()); if (!eat(',') && !pk('}')) need('}'); } }
        d.push({ n, arr: 1, size, init });
      } else d.push({ n, init: eat('=') ? asg() : null });
      if (!eat(',')) break;
      n = name();
    }
    need(';'); return { k: 'decl', ty, d, l };
  };
  const block = () => { const b = [], l = line(); need('{'); while (!eat('}')) { if (T[i].t === 'eof') throw new SketchError('не хватает закрывающей «}»', line()); b.push(stmt()); } return { k: 'block', b, l }; };
  const stmt = () => {
    const l = line();
    if (pk('{')) return block();
    if (eat(';')) return { k: 'block', b: [], l };
    if (isType()) { const ty = type(); return decl(ty, name()); }
    if (T[i].t === 'id') switch (T[i].v) {
      case 'if': { i++; need('('); const c = expr(); need(')'); const a = stmt(); return { k: 'if', c, a, b: eat('else') ? stmt() : null, l }; }
      case 'while': { i++; need('('); const c = expr(); need(')'); return { k: 'for', c, a: stmt(), l }; }
      case 'for': {
        i++; need('('); const s = pk(';') ? (i++, null) : isType() ? decl(type(), name()) : { k: 'ex', e: expr(), l };
        if (s && s.k === 'ex') need(';');
        const c = pk(';') ? null : expr(); need(';'); const u = pk(')') ? null : expr(); need(')');
        return { k: 'for', s, c, u, a: stmt(), l };
      }
      case 'return': { i++; const e = pk(';') ? null : expr(); need(';'); return { k: 'ret', e, l }; }
      case 'break': case 'continue': { const k = T[i++].v; need(';'); return { k, l }; }
    }
    const e = expr(); need(';'); return { k: 'ex', e, l };
  };
  const fns = new Map(), globals = [];
  while (T[i].t !== 'eof') {
    if (!isType()) throw new SketchError(`не понимаю «${T[i].v}» вне функции`, line());
    const ty = type(), n = name();
    if (eat('(')) {
      const ps = []; if (!eat(')')) { do { const pt = type(); if (pk(')')) break; ps.push({ ty: pt, n: name() }); } while (eat(',')); need(')'); }
      fns.set(n, { n, ty, ps, body: block() });
    } else globals.push(decl(ty, n));
  }
  for (const n of ['setup', 'loop']) if (!fns.has(n)) throw new SketchError(`нет функции void ${n}()`, 1);
  return { fns, globals };
}

const BRK = {}, CNT = {};
class Ret { constructor(v) { this.v = v; } }
const CONST = { HIGH: 1, LOW: 0, true: 1, false: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, A0: 14, A1: 15, A2: 16, LED_BUILTIN: 13 };
const conv = (ty, v) => typeof v === 'string' || ty === 'String' ? v : FL.has(ty) ? +v : ty === 'bool' || ty === 'boolean' ? (v ? 1 : 0) : Math.trunc(+v) || 0;

export class Sketch {
  constructor(src, io) { this.prog = parse(src); this.io = io; this.reset(); }
  reset() { this.ms = 0; this.wake = 0; this.err = null; this.g = new Map(); this.gen = this.main(); }

  // Продвинуть программу на dt миллисекунд
  run(dt) {
    this.ms += dt;
    if (this.err || this.ms < this.wake) return;
    try {
      for (let k = 0; k < 250; k++) {
        const r = this.gen.next();
        if (r.done) return;
        if (r.value > 0) { this.wake = Math.max(this.wake + r.value, this.ms - 50 + r.value); if (this.ms < this.wake) return; }
      }
      this.wake = this.ms;
    } catch (e) { this.err = e instanceof SketchError ? e.message : 'Ошибка: ' + e.message; }
  }
  *main() {
    const sc = [this.g];
    for (const d of this.prog.globals) yield* this.st(d, sc);
    const { fns } = this.prog;
    yield* this.fn(fns.get('setup'), [], 1);
    for (;;) { yield* this.fn(fns.get('loop'), [], 1); yield 0; }
  }
  *fn(f, args, l) {
    if ((this.depth = (this.depth || 0) + 1) > 60) throw new SketchError('слишком глубокая рекурсия', l);
    const m = new Map(); f.ps.forEach((p, i) => m.set(p.n, { ty: p.ty, v: conv(p.ty, args[i] ?? 0) }));
    const r = yield* this.st(f.body, [this.g, m]); this.depth--;
    return r instanceof Ret ? conv(f.ty, r.v) : 0;
  }
  *st(s, sc) {
    switch (s.k) {
      case 'block': { const c = [...sc, new Map()]; for (const q of s.b) { const r = yield* this.st(q, c); if (r) return r; } return; }
      case 'ex': yield* this.ev(s.e, sc); return;
      case 'decl': for (const d of s.d) {
        const m = sc[sc.length - 1];
        if (d.arr) {
          const n = d.size ? yield* this.ev(d.size, sc) : d.init.length, a = Array(Math.min(n, 5000)).fill(0);
          if (d.init) for (let i = 0; i < d.init.length; i++) a[i] = conv(s.ty, yield* this.ev(d.init[i], sc));
          m.set(d.n, { ty: s.ty, a });
        } else m.set(d.n, { ty: s.ty, v: d.init ? conv(s.ty, yield* this.ev(d.init, sc)) : s.ty === 'String' ? '' : 0 });
      } return;
      case 'if': if (yield* this.ev(s.c, sc)) return yield* this.st(s.a, sc); if (s.b) return yield* this.st(s.b, sc); return;
      case 'for': {
        const c = [...sc, new Map()]; if (s.s) yield* this.st(s.s, c);
        while (!s.c || (yield* this.ev(s.c, c))) {
          const r = yield* this.st(s.a, c); if (r === BRK) break; if (r instanceof Ret) return r;
          if (s.u) yield* this.ev(s.u, c); yield 0;
        } return;
      }
      case 'ret': return new Ret(s.e ? yield* this.ev(s.e, sc) : 0);
      case 'break': return BRK;
      case 'continue': return CNT;
    }
  }
  find(n, sc, l) { for (let i = sc.length - 1; i >= 0; i--) { const v = sc[i].get(n); if (v) return v; } throw new SketchError(`переменная «${n}» не объявлена`, l); }
  isF(e, sc) {
    switch (e.k) {
      case 'num': return !!e.f; case 'cast': return FL.has(e.ty);
      case 'var': return !(e.n in CONST) && FL.has(this.find(e.n, sc, e.l).ty);
      case 'idx': return FL.has(this.find(e.n, sc, e.l).ty);
      case 'un': return this.isF(e.a, sc); case 'bin': return this.isF(e.a, sc) || this.isF(e.b, sc);
      case 'tern': return this.isF(e.b, sc) || this.isF(e.c, sc);
      case 'call': { const f = this.prog.fns.get(e.n); return f ? FL.has(f.ty) : ['sin', 'cos', 'sqrt', 'pow'].includes(e.n); }
    } return false;
  }
  bin(o, a, b, f, l) {
    switch (o) {
      case '+': return a + b; case '-': return a - b; case '*': return a * b;
      case '/': if (b === 0) throw new SketchError('деление на ноль', l); return f ? a / b : Math.trunc(a / b);
      case '%': if (b === 0) throw new SketchError('деление на ноль', l); return a % b;
      case '<': return +(a < b); case '>': return +(a > b); case '<=': return +(a <= b); case '>=': return +(a >= b);
      case '==': return +(a === b); case '!=': return +(a !== b);
      case '&': return a & b; case '|': return a | b; case '^': return a ^ b; case '<<': return a << b; case '>>': return a >> b;
    }
  }
  *slot(e, sc) {
    const v = this.find(e.n, sc, e.l);
    if (e.k === 'var') { if (v.a) throw new SketchError(`«${e.n}» — массив, нужен индекс`, e.l); return { ty: v.ty, get: () => v.v, set: x => v.v = conv(v.ty, x) }; }
    if (!v.a) throw new SketchError(`«${e.n}» — не массив`, e.l);
    const i = yield* this.ev(e.ix, sc); if (!(i >= 0 && i < v.a.length)) throw new SketchError(`в массиве «${e.n}» нет элемента ${i}`, e.l);
    return { ty: v.ty, get: () => v.a[i], set: x => v.a[i] = conv(v.ty, x) };
  }
  *ev(e, sc) {
    switch (e.k) {
      case 'num': return e.v;
      case 'var': if (e.n in CONST) return CONST[e.n]; return (yield* this.slot(e, sc)).get();
      case 'idx': return (yield* this.slot(e, sc)).get();
      case 'cast': return conv(e.ty, yield* this.ev(e.a, sc));
      case 'un': { const a = yield* this.ev(e.a, sc); return e.o === '!' ? +!a : e.o === '-' ? -a : e.o === '~' ? ~a : a; }
      case 'inc': { if (e.a.k !== 'var' && e.a.k !== 'idx') throw new SketchError('++ и -- работают только с переменной', e.l); const s = yield* this.slot(e.a, sc), o = s.get(); s.set(o + e.d); return e.post ? o : s.get(); }
      case 'tern': return (yield* this.ev(e.a, sc)) ? yield* this.ev(e.b, sc) : yield* this.ev(e.c, sc);
      case 'asg': {
        const b = yield* this.ev(e.b, sc), s = yield* this.slot(e.a, sc);
        s.set(e.o === '=' ? b : this.bin(e.o.slice(0, -1), s.get(), b, FL.has(s.ty) || this.isF(e.b, sc), e.l)); return s.get();
      }
      case 'bin': {
        const a = yield* this.ev(e.a, sc);
        if (e.o === '&&') return a ? +!!(yield* this.ev(e.b, sc)) : 0;
        if (e.o === '||') return a ? 1 : +!!(yield* this.ev(e.b, sc));
        const b = yield* this.ev(e.b, sc);
        return this.bin(e.o, a, b, e.o === '/' && this.isF(e, sc), e.l);
      }
      case 'call': {
        const a = []; for (const q of e.a) a.push(yield* this.ev(q, sc));
        const f = this.prog.fns.get(e.n); if (f) return yield* this.fn(f, a, e.l);
        const io = this.io;
        switch (e.n) {
          case 'delay': yield Math.max(0, a[0]) || 0; return 0;
          case 'millis': return Math.floor(this.ms); case 'micros': return Math.floor(this.ms * 1000);
          case 'pinMode': io.mode(a[0], a[1]); return 0;
          case 'digitalWrite': io.write(a[0], a[1] ? 1 : 0); return 0;
          case 'digitalRead': return io.read(a[0]);
          case 'analogRead': return io.analog(a[0]);
          case 'analogWrite': io.write(a[0], Math.min(255, Math.max(0, a[1])) / 255); return 0;
          case 'servoWrite': io.write(a[0], Math.min(180, Math.max(0, a[1])) / 180); return 0;
          case 'tone': io.tone(a[0], a[1]); if (a[2]) { yield a[2]; io.tone(a[0], 0); } return 0;
          case 'noTone': io.tone(a[0], 0); return 0;
          case 'map': return Math.trunc((a[0] - a[1]) * (a[4] - a[3]) / ((a[2] - a[1]) || 1) + a[3]);
          case 'constrain': return Math.min(a[2], Math.max(a[1], a[0]));
          case 'random': return a.length > 1 ? a[0] + Math.floor(Math.random() * (a[1] - a[0])) : Math.floor(Math.random() * a[0]);
          case 'abs': return Math.abs(a[0]); case 'min': return Math.min(a[0], a[1]); case 'max': return Math.max(a[0], a[1]);
          case 'sin': return Math.sin(a[0]); case 'cos': return Math.cos(a[0]); case 'sqrt': return Math.sqrt(a[0]); case 'pow': return Math.pow(a[0], a[1]);
          case 'Serial.begin': return 0;
          case 'Serial.print': io.print(String(a[0] ?? '')); return 0;
          case 'Serial.println': io.print(String(a[0] ?? '') + '\n'); return 0;
        }
        throw new SketchError(`нет такой функции: ${e.n}()`, e.l);
      }
    }
  }
}

export const SKETCHES = {
  'Мигалка': `// Мигает светодиодом на D9
int led = 9;

void setup() {
  pinMode(led, OUTPUT);
}

void loop() {
  digitalWrite(led, HIGH);
  delay(500);
  digitalWrite(led, LOW);
  delay(500);
}`,
  'Светофор': `// Красный D9, жёлтый D8, зелёный D7
int red = 9, yellow = 8, green = 7;

void setup() {
  pinMode(red, OUTPUT);
  pinMode(yellow, OUTPUT);
  pinMode(green, OUTPUT);
}

void loop() {
  digitalWrite(red, HIGH);
  delay(2500);
  digitalWrite(yellow, HIGH);
  delay(800);
  digitalWrite(red, LOW);
  digitalWrite(yellow, LOW);
  digitalWrite(green, HIGH);
  delay(2500);
  for (int i = 0; i < 3; i++) {
    digitalWrite(green, LOW);
    delay(250);
    digitalWrite(green, HIGH);
    delay(250);
  }
  digitalWrite(green, LOW);
  digitalWrite(yellow, HIGH);
  delay(1000);
  digitalWrite(yellow, LOW);
}`,
  'Ночник': `// Датчик света на A0, светодиод на D9.
// Чем темнее, тем ярче горит.
void setup() {
  pinMode(9, OUTPUT);
}

void loop() {
  int light = analogRead(A0);          // 0..1023
  int power = map(light, 300, 800, 255, 0);
  analogWrite(9, constrain(power, 0, 255));
  delay(30);
}`,
  'Парктроник': `// Датчик расстояния на A0, пищалка на D9, светодиод на D8.
// Чем ближе предмет, тем чаще сигнал.
void setup() {
  pinMode(9, OUTPUT);
  pinMode(8, OUTPUT);
}

void loop() {
  int cm = map(analogRead(A0), 0, 1023, 0, 200);
  if (cm < 120) {
    tone(9, 1400);
    digitalWrite(8, HIGH);
    delay(70);
    noTone(9);
    digitalWrite(8, LOW);
    delay(cm * 6);
  } else {
    delay(50);
  }
}`,
  'Счётчик': `// Семисегментный индикатор: a..g на D2..D8
int digits[] = {63, 6, 91, 79, 102, 109, 125, 7, 127, 111};
int n = 0;

void setup() {
  for (int i = 2; i <= 8; i++) pinMode(i, OUTPUT);
}

void show(int d) {
  for (int i = 0; i < 7; i++) {
    digitalWrite(2 + i, (digits[d] >> i) & 1);
  }
}

void loop() {
  show(n);
  n = (n + 1) % 10;
  delay(700);
}`,
  'Кнопка': `// Кнопка между 5V и D2. Нажатие включает и выключает D9
bool on = false;
bool was = false;

void setup() {
  pinMode(2, INPUT);
  pinMode(9, OUTPUT);
}

void loop() {
  bool now = digitalRead(2);
  if (now && !was) on = !on;
  was = now;
  digitalWrite(9, on);
  delay(20);
}`,
  'Серво': `// Серво на D9 качается туда и обратно
void setup() {
  pinMode(9, OUTPUT);
}

void loop() {
  for (int a = 0; a <= 180; a += 3) {
    servoWrite(9, a);
    delay(20);
  }
  for (int a = 180; a >= 0; a -= 3) {
    servoWrite(9, a);
    delay(20);
  }
}`,
  'Мелодия': `// Пищалка на D9
int notes[] = {262, 294, 330, 349, 392, 440, 494, 523};

void setup() {
}

void loop() {
  for (int i = 0; i < 8; i++) {
    tone(9, notes[i], 220);
    delay(40);
  }
  delay(800);
}`
};
