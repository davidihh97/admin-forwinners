// Motor de ejercicios editables desde el panel admin.
// (Copia idéntica en admin-forwinners/src/lib/engine.js para la vista previa del editor.)
//
// Tipos de ejercicio:
//  • fija      { type: 'fija', q, options: [correcta, incorrecta, …], explain }
//              La PRIMERA opción es la correcta; se mezclan al mostrarse.
//  • plantilla { type: 'plantilla', q, vars: { a: '1..9', b: 'pick(2,3,5)', c: '=a*b' },
//                answer: 'a*b', wrong: ['a+b', …], decimals: 2, unit: 'm', where: 'a != b', explain }
//              Cada vez se eligen valores nuevos: el estudiante puede repetirlo sin límite.
//              answerType: 'texto' → answer y wrong son textos con {…} (ej. 'x = {x}, y = {y}').
//
// Variables: '1..9' (entero al azar), '0.5..3:0.5' (con paso), '2,3,5' (uno de la lista),
//            '=expresión' (se calcula con las anteriores), o funciones: rand(1,9), pick(2,3,5).
// En los textos: {a} valor · {=a*b} cálculo · {+b} o {+=a*b} con signo («+ 3» / «− 3») · {=a/b|1} con 1 decimal.
// Expresiones: + − * / ^ %, paréntesis, comparaciones (== != < > <= >=), && ||, y funciones
// sqrt abs round(x,n) floor ceil min max sin cos tan (en grados) log (base 10) ln exp, constantes pi y e.

const FUNCS = {
  sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, min: Math.min, max: Math.max,
  round: (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n,
  sin: (d) => Math.sin((d * Math.PI) / 180), cos: (d) => Math.cos((d * Math.PI) / 180), tan: (d) => Math.tan((d * Math.PI) / 180),
  log: Math.log10, ln: Math.log, exp: Math.exp,
  rand: (a, b, step = 1) => a + step * Math.floor(Math.random() * (Math.floor((b - a) / step) + 1)),
  pick: (...xs) => xs[Math.floor(Math.random() * xs.length)],
  gcd: (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; },
  fact: (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; },
  comb: (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return Math.round(r); },
};
const CONSTS = { pi: Math.PI, e: Math.E };

function tokenize(s) {
  const out = [];
  const re = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([A-Za-z_]\w*)|(==|!=|<=|>=|&&|\|\||[-+*/^%(),<>!]))/y;
  let m;
  re.lastIndex = 0;
  while (re.lastIndex < s.length) {
    const at = re.lastIndex;
    if (/^\s*$/.test(s.slice(at))) break;
    m = re.exec(s);
    if (!m) throw new Error(`No entiendo «${s.slice(at).trim().slice(0, 12)}»`);
    out.push(m[1] !== undefined ? { n: Number(m[1]) } : m[2] !== undefined ? { id: m[2] } : { op: m[3] });
  }
  return out;
}

export function evaluate(expr, vars = {}) {
  const t = tokenize(String(expr).replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/'));
  let i = 0;
  const peek = () => t[i];
  const isOp = (o) => t[i] && t[i].op === o;
  const eat = (o) => {
    if (!isOp(o)) throw new Error(`Falta «${o}»`);
    i++;
  };
  const bin = (next, ops, fn) => () => {
    let a = next();
    while (t[i] && ops.includes(t[i].op)) {
      const o = t[i++].op;
      a = fn(o, a, next());
    }
    return a;
  };
  const primary = () => {
    const k = peek();
    if (!k) throw new Error('Expresión incompleta');
    if (k.n !== undefined) return i++, k.n;
    if (k.op === '(') {
      i++;
      const v = or();
      eat(')');
      return v;
    }
    if (k.id !== undefined) {
      i++;
      if (isOp('(')) {
        i++;
        const f = Object.hasOwn(FUNCS, k.id) ? FUNCS[k.id] : null;
        if (!f) throw new Error(`Función desconocida: ${k.id}`);
        const args = [];
        if (!isOp(')')) {
          args.push(or());
          while (isOp(',')) i++, args.push(or());
        }
        eat(')');
        return f(...args);
      }
      if (Object.hasOwn(vars, k.id)) return vars[k.id];
      if (Object.hasOwn(CONSTS, k.id)) return CONSTS[k.id];
      throw new Error(`Variable desconocida: ${k.id}`);
    }
    throw new Error(`Sobra «${k.op}»`);
  };
  const power = () => {
    const b = primary();
    if (isOp('^')) {
      i++;
      return b ** unary();
    }
    return b;
  };
  const unary = () => {
    if (isOp('-')) return i++, -unary();
    if (isOp('+')) return i++, unary();
    if (isOp('!')) return i++, !unary();
    return power();
  };
  const mul = bin(unary, ['*', '/', '%'], (o, a, b) => (o === '*' ? a * b : o === '/' ? a / b : a % b));
  const add = bin(mul, ['+', '-'], (o, a, b) => (o === '+' ? a + b : a - b));
  const cmp = bin(add, ['<', '>', '<=', '>=', '==', '!='], (o, a, b) =>
    o === '<' ? a < b : o === '>' ? a > b : o === '<=' ? a <= b : o === '>=' ? a >= b : o === '==' ? Math.abs(a - b) < 1e-9 : Math.abs(a - b) >= 1e-9);
  const and = bin(cmp, ['&&'], (_, a, b) => a && b);
  const or = bin(and, ['||'], (_, a, b) => a || b);
  const v = or();
  if (i < t.length) throw new Error(`Sobra «${t[i].op ?? t[i].id ?? t[i].n}»`);
  return v;
}

// Número con coma decimal, sin ceros de más.
export function fmt(n, decimals = 2) {
  if (typeof n === 'boolean') return n ? 'sí' : 'no';
  if (!Number.isFinite(n)) return String(n);
  const r = Math.round(n * 10 ** decimals) / 10 ** decimals;
  return (Object.is(r, -0) ? 0 : r).toString().replace('.', ',');
}

function varValue(spec, vars) {
  const s = String(spec).trim();
  let m;
  if (s.startsWith('=')) return evaluate(s.slice(1), vars);
  if ((m = /^(-?[\d.]+)\s*\.\.\s*(-?[\d.]+)(?:\s*:\s*([\d.]+))?$/.exec(s))) return FUNCS.rand(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : 1);
  if (/^-?[\d.]+(\s*,\s*-?[\d.]+)+$/.test(s)) return FUNCS.pick(...s.split(',').map(Number));
  return evaluate(s, vars);
}

export function interpolate(text, vars, decimals = 2) {
  // Prefijos: + con signo («+ 3»/«− 3») · * coeficiente (oculta el 1: «x», «−x») · ( paréntesis si es negativo.
  return String(text || '').replace(/\{(\+\*|\+|\*|\(|=)?([^{}|]+?)(?:\|(\d))?\}/g, (all, mode = '', body, d) => {
    const dec = d !== undefined ? Number(d) : decimals;
    const b = (mode === '(' ? body.trim().replace(/\)$/, '') : body.trim()).replace(/^=/, '');
    const v = Object.hasOwn(vars, b) ? vars[b] : evaluate(b, vars);
    const coef = (x) => (Math.abs(x) === 1 ? '' : fmt(x, dec));
    if (mode === '+') return (v < 0 ? '− ' : '+ ') + fmt(Math.abs(v), dec);
    if (mode === '+*') return (v < 0 ? '− ' : '+ ') + coef(Math.abs(v));
    if (mode === '*') return v === -1 ? '−' : coef(v);
    if (mode === '(') return v < 0 ? `(${fmt(v, dec)})` : fmt(v, dec);
    return fmt(v, dec);
  });
}

const shuffle = (a) => {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// Devuelve { q, options, answer, explain } listo para mostrar.
export function makeQuestion(ex) {
  if (!ex || !ex.type) throw new Error('Ejercicio vacío');
  if (ex.type === 'fija') {
    const opts = (ex.options || []).map((o) => String(o).trim()).filter(Boolean);
    if (opts.length < 2) throw new Error('La pregunta necesita al menos 2 opciones');
    return { q: ex.q, options: shuffle([...new Set(opts)]), answer: opts[0], explain: ex.explain || '' };
  }
  if (ex.type !== 'plantilla') throw new Error(`Tipo desconocido: ${ex.type}`);
  const dec = ex.decimals ?? 2;
  const unit = ex.unit ? (ex.unit === '°' ? '°' : ' ' + ex.unit) : '';
  let lastErr;
  for (let tries = 0; tries < 60; tries++) {
    try {
      const vars = {};
      for (const [k, spec] of Object.entries(ex.vars || {})) vars[k] = varValue(spec, vars);
      if (ex.where && !evaluate(ex.where, vars)) continue;
      let answer, wrong;
      if (ex.answerType === 'texto') {
        answer = interpolate(ex.answer, vars, dec);
        wrong = (ex.wrong || []).map((w) => interpolate(w, vars, dec));
      } else {
        const a = evaluate(ex.answer, vars);
        if (!Number.isFinite(a)) continue;
        answer = fmt(a, dec) + unit;
        wrong = (ex.wrong || []).map((w) => evaluate(w, vars)).filter(Number.isFinite).map((w) => fmt(w, dec) + unit);
        // Distractores automáticos si faltan o se repiten.
        wrong.push(...[a + 1, a - 1, a * 2, -a, a + 2, a - 2, a * 10, a + 10].filter(Number.isFinite).map((w) => fmt(w, dec) + unit));
      }
      const want = ex.optionsCount || 4;
      const options = [answer, ...wrong].filter((v, i, s) => v !== '' && s.indexOf(v) === i).slice(0, want);
      if (ex.answerType === 'texto' && options.length < Math.min(want, 1 + (ex.wrong || []).length)) continue;
      if (options.length < 2) continue;
      return { q: interpolate(ex.q, vars, dec), options: shuffle(options), answer, explain: interpolate(ex.explain || '', vars, dec) };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('No se encontraron valores que cumplan la condición');
}

// Para el editor: prueba el ejercicio varias veces y devuelve el error, si hay.
export function checkExercise(ex) {
  try {
    for (let i = 0; i < 8; i++) makeQuestion(ex);
    return null;
  } catch (e) {
    return e.message;
  }
}
