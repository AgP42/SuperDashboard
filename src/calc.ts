/**
 * Calculator engine for the Calculator block: a small recursive-descent parser
 * (never eval). Pure, no React, so it is unit-tested in __tests__/calc.test.js.
 *
 * The expression is kept as the characters shown on the keypad:
 *   digits and '.'   + − × ÷ ^ % √ ( )
 * ('-', '*', '/' are accepted as ASCII aliases). The decimal separator is always
 * '.' internally; the view swaps it for ',' when the block uses a comma.
 *
 * Grammar (lowest to highest precedence):
 *   expr    := term (('+' | '−') term)*
 *   term    := unary (('×' | '÷') unary | <implicit ×> unary)*
 *   unary   := ('−' | '+') unary | power
 *   power   := postfix ('^' unary)?            right-associative: 2^3^2 = 2^9
 *   postfix := primary '%'*
 *   primary := number | '(' expr ')' | '√' postfix
 * So −2^2 = −4 (as on scientific calculators), 2√9 = 2 × √9, 2(3) = 6.
 *
 * Percent, pocket-calculator style: `a + b%` = a + a×b/100 and `a − b%` = a − a×b/100;
 * anywhere else `b%` = b/100 (so `200 × 10%` = 20).
 */

export class CalcError extends Error {}

type Tok = {t: 'num'; v: number} | {t: 'op'; v: string};

const ALIAS: Record<string, string> = {'-': '−', '*': '×', '/': '÷', x: '×', X: '×', ':': '÷'};

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === ' ') {
      i++;
      continue;
    }
    if ((c >= '0' && c <= '9') || c === '.' || c === ',') {
      let j = i;
      let s = '';
      while (j < src.length && ((src[j] >= '0' && src[j] <= '9') || src[j] === '.' || src[j] === ',')) {
        s += src[j] === ',' ? '.' : src[j];
        j++;
      }
      if (s === '.' || (s.match(/\./g) || []).length > 1) throw new CalcError('bad number');
      out.push({t: 'num', v: parseFloat(s)});
      i = j;
      continue;
    }
    const op = ALIAS[c] ?? c;
    if ('+−×÷^%√()'.includes(op)) {
      out.push({t: 'op', v: op});
      i++;
      continue;
    }
    throw new CalcError(`unexpected "${c}"`);
  }
  return out;
}

/** A parsed value, plus whether it was a bare percentage (`b%`): needed for the
 *  `a + b%` rule, which only applies when the right-hand term is just `b%`. */
type Val = {v: number; pct: boolean};

class Parser {
  private i = 0;
  constructor(private toks: Tok[]) {}

  parse(): number {
    if (!this.toks.length) throw new CalcError('empty');
    const r = this.expr();
    if (this.i < this.toks.length) throw new CalcError('unexpected token');
    return r.v;
  }

  private peekOp(): string | undefined {
    const t = this.toks[this.i];
    return t && t.t === 'op' ? t.v : undefined;
  }

  private expr(): Val {
    let acc = this.term();
    for (;;) {
      const op = this.peekOp();
      if (op !== '+' && op !== '−') return acc;
      this.i++;
      const rhs = this.term();
      const d = rhs.pct ? acc.v * rhs.v : rhs.v; // rhs.v is already b/100
      acc = {v: op === '+' ? acc.v + d : acc.v - d, pct: false};
    }
  }

  /** True when the next token can start a factor: an implicit multiplication. */
  private startsFactor(): boolean {
    const t = this.toks[this.i];
    if (!t) return false;
    return t.t === 'num' || t.v === '(' || t.v === '√';
  }

  private term(): Val {
    let acc = this.unary();
    for (;;) {
      const op = this.peekOp();
      if (op === '×' || op === '÷') {
        this.i++;
        const r = this.unary();
        if (op === '÷' && r.v === 0) throw new CalcError('division by zero');
        acc = {v: op === '×' ? acc.v * r.v : acc.v / r.v, pct: false};
      } else if (this.startsFactor()) {
        acc = {v: acc.v * this.unary().v, pct: false};
      } else return acc;
    }
  }

  private unary(): Val {
    const op = this.peekOp();
    if (op === '−' || op === '+') {
      this.i++;
      const r = this.unary();
      return {v: op === '−' ? -r.v : r.v, pct: false};
    }
    return this.power();
  }

  private power(): Val {
    const base = this.postfix();
    if (this.peekOp() !== '^') return base;
    this.i++;
    const exp = this.unary(); // right-associative, and allows 2^−1
    const v = Math.pow(base.v, exp.v);
    if (!Number.isFinite(v)) throw new CalcError('out of range');
    return {v, pct: false};
  }

  private postfix(): Val {
    let r = this.primary();
    while (this.peekOp() === '%') {
      this.i++;
      r = {v: r.v / 100, pct: true};
    }
    return r;
  }

  private primary(): Val {
    const t = this.toks[this.i];
    if (!t) throw new CalcError('incomplete');
    if (t.t === 'num') {
      this.i++;
      return {v: t.v, pct: false};
    }
    if (t.v === '(') {
      this.i++;
      const r = this.expr();
      if (this.peekOp() !== ')') throw new CalcError('missing )');
      this.i++;
      return {v: r.v, pct: false};
    }
    if (t.v === '√') {
      this.i++;
      const r = this.postfix();
      if (r.v < 0) throw new CalcError('square root of a negative number');
      return {v: Math.sqrt(r.v), pct: false};
    }
    throw new CalcError('incomplete');
  }
}

/** Append the ')' still open, so "√(2+7" evaluates like "√(2+7)". */
export function closeParens(expr: string): string {
  let open = 0;
  for (const c of expr) {
    if (c === '(') open++;
    else if (c === ')' && open > 0) open--;
  }
  return expr + ')'.repeat(open);
}

/** Evaluate; throws CalcError on a malformed expression, a division by zero, etc. */
export function evaluate(expr: string): number {
  const v = new Parser(tokenize(closeParens(expr))).parse();
  if (!Number.isFinite(v)) throw new CalcError('out of range');
  return v;
}

/** Evaluate, or null when the expression is incomplete or invalid (live preview). */
export function tryEvaluate(expr: string): number | null {
  try {
    return evaluate(expr);
  } catch {
    return null;
  }
}

/** A result for display/paste: 12 significant digits (so 0.1+0.2 shows 0.3),
 *  exponent notation only for very large/small magnitudes, and the chosen decimal
 *  separator. */
export function formatNumber(v: number, decimal: '.' | ',' = '.'): string {
  if (Object.is(v, -0) || v === 0) return '0';
  const a = Math.abs(v);
  let s: string;
  if (a >= 1e15 || a < 1e-9) {
    s = v.toExponential(10).replace(/\.?0+e/, 'e');
  } else {
    s = String(Number(v.toPrecision(12)));
    if (/e/.test(s)) s = Number(v.toPrecision(12)).toFixed(12).replace(/\.?0+$/, '');
  }
  return decimal === ',' ? s.replace('.', ',') : s;
}

/** The expression as shown/pasted: the decimal separator swapped, operators
 *  spaced ("12 × 3,5"). Unary minus and √ stay attached to their operand. */
export function formatExpr(expr: string, decimal: '.' | ',' = '.'): string {
  let out = '';
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    const prev = i > 0 ? expr[i - 1] : '';
    const binary = '+−×÷'.includes(c) && i > 0 && !'(+−×÷^√'.includes(prev);
    if (binary) out += ` ${c} `;
    else out += c === '.' && decimal === ',' ? ',' : c;
  }
  return out;
}

// ---- keypad editing ------------------------------------------------------------

const BINARY = '+−×÷^';

/** The keypad's edit rules, applied to the raw expression. Returns the new
 *  expression. `fresh` = the expression is a just-computed result: a digit then
 *  starts a new calculation, an operator continues from the result. */
export function pressKey(expr: string, key: string, fresh = false): string {
  const isDigit = key >= '0' && key <= '9';
  if (key === 'C') return '';
  if (key === '⌫') return fresh ? '' : expr.slice(0, -1);
  if (fresh && (isDigit || key === '.' || key === '√' || key === '(')) expr = '';
  const end = expr.slice(-1);
  if (isDigit) return expr + key;
  if (key === '.') {
    const num = expr.match(/[0-9.]*$/)![0];
    if (num.includes('.')) return expr;
    return expr + (num === '' ? '0.' : '.');
  }
  if (key === '−') {
    // a minus is fine anywhere except right after another minus/plus (replace it)
    if (end === '−' || end === '+') return expr.slice(0, -1) + '−';
    return expr + '−';
  }
  if (BINARY.includes(key)) {
    if (expr === '' || end === '(' || end === '√') return expr; // nothing to apply it to
    if (BINARY.includes(end)) {
      // replace the previous operator; "×−" (a sign after an operator) goes as a whole
      const base = expr.slice(0, -1);
      return BINARY.includes(base.slice(-1)) ? base.slice(0, -1) + key : base + key;
    }
    return expr + key;
  }
  if (key === '%') {
    if (expr === '' || BINARY.includes(end) || end === '(' || end === '√') return expr;
    return expr + '%';
  }
  if (key === '√' || key === '(') return expr + key;
  if (key === ')') {
    let open = 0;
    for (const c of expr) open += c === '(' ? 1 : c === ')' ? -1 : 0;
    if (open <= 0 || BINARY.includes(end) || end === '(' || end === '√') return expr;
    return expr + ')';
  }
  return expr;
}
