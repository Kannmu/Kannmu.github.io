// Small numeric grammar for user-authored curves. No JS evaluation, names or property access.
const functions = Object.fromEntries(
  'sin cos tan asin acos atan atan2 log exp sqrt abs sign pow floor ceil round min max hypot'
    .split(' ')
    .map((k) => [k, Math[k]]),
);
const ops = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
  '%': (a, b) => a % b,
  '^': (a, b) => a ** b,
};
export function compileScalar(text, names) {
  const tokens = text.match(/(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|[a-z_]\w*|\S/gi) ?? [];
  if (tokens.length > 256) throw SyntaxError('> 256');
  let i = 0;
  const take = (t) => tokens[i] === t && ++i;
  function group() {
    const value = expression(1);
    if (!take(')')) throw SyntaxError(')');
    return value;
  }
  function primary() {
    if (take('(')) return group();
    if (take('-')) {
      const right = expression(3);
      return (v) => -right(v);
    }
    if (take('+')) return expression(3);
    const t = tokens[i++];
    if (t === 'pi') return () => Math.PI;
    if (t === 'e') return () => Math.E;
    if (Number.isFinite(Number(t))) return () => Number(t);
    if (names.includes(t)) return (v) => v[t];
    if (!Object.hasOwn(functions, t) || !take('(')) throw SyntaxError(t ?? '?');
    const args = [expression(1)];
    while (take(',')) args.push(expression(1));
    if (!take(')')) throw SyntaxError(')');
    return (v) => functions[t](...args.map((f) => f(v)));
  }
  function expression(min) {
    let fn = primary();
    for (;;) {
      const op = tokens[i],
        precedence = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3 }[op];
      if (!(precedence >= min)) return fn;
      i++;
      const left = fn,
        right = expression(precedence + (op === '^' ? 0 : 1));
      fn = (v) => ops[op](left(v), right(v));
    }
  }
  const fn = expression(1);
  if (i !== tokens.length) throw SyntaxError(tokens[i]);
  return (v) => {
    const y = fn(v);
    if (!Number.isFinite(y)) throw RangeError(text);
    return y;
  };
}
