import {evaluate, tryEvaluate, formatNumber, formatExpr, pressKey, closeParens} from '../src/calc';

describe('evaluate', () => {
  test.each([
    ['1+2×3', 7],
    ['(1+2)×3', 9],
    ['12×3.5', 42],
    ['10÷4', 2.5],
    ['2^3^2', 512], // right-associative
    ['−2^2', -4], // the power binds tighter than the sign
    ['(−2)^2', 4],
    ['2^−1', 0.5],
    ['√9', 3],
    ['√(2+7)', 3],
    ['2√9', 6], // implicit ×
    ['2(3+1)', 8],
    ['(1+1)(2+2)', 8],
    ['√16^2', 16], // (√16)^2
    ['100+10%', 110],
    ['100−10%', 90],
    ['200×10%', 20],
    ['50%', 0.5],
    ['3−−2', 5],
    ['1,5+1', 2.5], // a comma is read as the decimal separator
    ['2*3-1/2', 5.5], // ASCII aliases
  ])('%s = %p', (e, v) => {
    expect(evaluate(e)).toBeCloseTo(v, 10);
  });

  test('closes open parentheses', () => {
    expect(closeParens('√(2+7')).toBe('√(2+7)');
    expect(evaluate('(1+2')).toBe(3);
  });

  test.each(['1÷0', '√(0−4)', '', '2+', '×3', '1..2', '()', '10^400'])('rejects %p', e => {
    expect(() => evaluate(e)).toThrow();
    expect(tryEvaluate(e)).toBeNull();
  });
});

describe('formatNumber', () => {
  test('rounds float noise away', () => {
    expect(formatNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatNumber(1 / 3)).toBe('0.333333333333');
  });
  test('decimal comma', () => expect(formatNumber(42.5, ',')).toBe('42,5'));
  test('integers and zero', () => {
    expect(formatNumber(42)).toBe('42');
    expect(formatNumber(-0)).toBe('0');
  });
  test('very large / small use an exponent', () => {
    expect(formatNumber(2 ** 60)).toMatch(/e\+18$/);
    expect(formatNumber(1e-12)).toBe('1e-12');
  });
});

describe('formatExpr', () => {
  test('spaces binary operators, keeps signs attached', () => {
    expect(formatExpr('12×3.5', ',')).toBe('12 × 3,5');
    expect(formatExpr('−2+3×−1')).toBe('−2 + 3 × −1');
    expect(formatExpr('√(2+7)^2')).toBe('√(2 + 7)^2');
  });
});

describe('pressKey', () => {
  const type = (keys, start = '') => keys.reduce((e, k) => pressKey(e, k), start);
  test('digits and decimal point', () => {
    expect(type(['1', '.', '5', '.', '2'])).toBe('1.52'); // a second '.' in one number is ignored
    expect(type(['.', '5'])).toBe('0.5');
  });
  test('an operator replaces the previous one', () => {
    expect(type(['2', '+', '×', '3'])).toBe('2×3');
    expect(type(['2', '×', '−', '+'])).toBe('2+'); // the "×−" pair is replaced as a whole
  });
  test('minus after an operator is a sign', () => expect(type(['2', '×', '−', '3'])).toBe('2×−3'));
  test('no operator at the start', () => expect(type(['×', '^'])).toBe(''));
  test(') only when a ( is open', () => {
    expect(type(['2', ')'])).toBe('2');
    expect(type(['(', '2', ')'])).toBe('(2)');
  });
  test('after =, a digit starts over and an operator continues', () => {
    expect(pressKey('42', '7', true)).toBe('7');
    expect(pressKey('42', '+', true)).toBe('42+');
    expect(pressKey('42', '⌫', true)).toBe('');
  });
  test('C and backspace', () => {
    expect(pressKey('12+3', 'C')).toBe('');
    expect(pressKey('12+3', '⌫')).toBe('12+');
  });
});
