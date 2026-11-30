import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize } from '../src/lexer.js';
import { ParagraphError } from '../src/errors.js';

const types = (source) => tokenize(source).map((t) => t.type);

test('a show instruction', () => {
  assert.deepEqual(types('show 2 + 3'), ['KEYWORD', 'NUMBER', 'PLUS', 'NUMBER', 'EOF']);
});

test('all v0.1 operators and parentheses', () => {
  assert.deepEqual(types('(1-2)*3/4'), ['LPAREN', 'NUMBER', 'MINUS', 'NUMBER', 'RPAREN', 'STAR', 'NUMBER', 'SLASH', 'NUMBER', 'EOF']);
});

test('decimal numbers', () => {
  const [token] = tokenize('3.14');
  assert.equal(token.type, 'NUMBER');
  assert.equal(token.value, '3.14');
});

test('line breaks are tokens', () => {
  assert.deepEqual(types('show 1\nshow 2'), ['KEYWORD', 'NUMBER', 'NEWLINE', 'KEYWORD', 'NUMBER', 'EOF']);
});

test('tokens remember their line and column', () => {
  const tokens = tokenize('show 1\n  show 22');
  const second = tokens[3];
  assert.equal(second.value, 'show');
  assert.equal(second.line, 2);
  assert.equal(second.column, 3);
  assert.equal(tokens[4].column, 8);
});

test('unknown words are WORD tokens', () => {
  assert.deepEqual(types('hello'), ['WORD', 'EOF']);
});

test('an unexpected character is an error with its position', () => {
  assert.throws(() => tokenize('show 3 \\ 2'), (error) => {
    assert.ok(error instanceof ParagraphError);
    assert.equal(error.message, 'unexpected character "\\"');
    assert.equal(error.line, 1);
    assert.equal(error.column, 8);
    return true;
  });
});

// ---------- v0.2 ----------

test('comments produce no token, even on several lines', () => {
  assert.deepEqual(types('show 1 #a comment# + 2'), ['KEYWORD', 'NUMBER', 'PLUS', 'NUMBER', 'EOF']);
  const tokens = tokenize('#line one\nline two#\nshow 1');
  assert.equal(tokens[1].type, 'KEYWORD');
  assert.equal(tokens[1].line, 3);
});

test('an unclosed comment is an error at its start', () => {
  assert.throws(() => tokenize('show 1\n  #never closed'), (error) => {
    assert.equal(error.line, 2);
    assert.equal(error.column, 3);
    assert.match(error.message, /unclosed comment/);
    return true;
  });
});

test('v0.2 symbols, keywords and types', () => {
  assert.deepEqual(types('a = 2 ^ 3; b, c'), ['WORD', 'EQUAL', 'NUMBER', 'CARET', 'NUMBER', 'SEMICOLON', 'WORD', 'COMMA', 'WORD', 'EOF']);
  assert.deepEqual(types('x is always 10 mod 3'), ['WORD', 'KEYWORD', 'KEYWORD', 'NUMBER', 'KEYWORD', 'NUMBER', 'EOF']);
  assert.deepEqual(types('a is int, b is decimal'), ['WORD', 'KEYWORD', 'TYPE', 'COMMA', 'WORD', 'KEYWORD', 'TYPE', 'EOF']);
});

// ---------- v0.3 ----------

test('comparison symbols, with two-character ones first', () => {
  assert.deepEqual(types('a <= b >= c == d != e < f > g ~ h ?'), [
    'WORD', 'LESS_EQUAL', 'WORD', 'GREATER_EQUAL', 'WORD', 'EQUAL_EQUAL', 'WORD', 'NOT_EQUAL',
    'WORD', 'LESS', 'WORD', 'GREATER', 'WORD', 'TILDE', 'WORD', 'QUESTION', 'EOF',
  ]);
});

test('v0.3 keywords and the bool type', () => {
  assert.deepEqual(types('if true and not false do else end but or'), Array(10).fill('KEYWORD').concat('EOF'));
  assert.deepEqual(types('ok is bool'), ['WORD', 'KEYWORD', 'TYPE', 'EOF']);
});

test('"!" is the factorial, "%" a percentage', () => {
  assert.deepEqual(types('5! 20%'), ['NUMBER', 'BANG', 'PERCENT', 'EOF']);
});

// ---------- v0.4 ----------

const textOf = (source) => tokenize(source)[0];

test('a text with interpolation is split into parts', () => {
  const token = textOf('"Hello {name}!"');
  assert.equal(token.type, 'TEXT');
  assert.equal(token.parts.length, 3);
  assert.deepEqual(token.parts[0], { kind: 'text', value: 'Hello ' });
  assert.equal(token.parts[1].kind, 'expression');
  assert.deepEqual(token.parts[1].tokens.map((t) => t.value), ['name', '']);
  assert.equal(token.parts[1].tokens[0].column, 9);
  assert.deepEqual(token.parts[2], { kind: 'text', value: '!' });
});

test('special characters and doubled braces', () => {
  assert.deepEqual(textOf('"a{newline}b{tab}c{quote}d{apostrophe}e {{x}}"').parts, [{ kind: 'text', value: 'a\nb\tc"d\'e {x}' }]);
});

test('backslash is a normal character', () => {
  assert.deepEqual(textOf('"C:\\Users"').parts, [{ kind: 'text', value: 'C:\\Users' }]);
});

test('raw text keeps everything', () => {
  assert.deepEqual(textOf('`{name} {{`').parts, [{ kind: 'text', value: '{name} {{' }]);
});

test('a text starting with a line break is cleaned', () => {
  const token = textOf('"\n    Dear {name},\n      thanks\n  "');
  assert.equal(token.parts[0].value, 'Dear ');
  assert.equal(token.parts[2].value, ',\n  thanks');
});

test('a text not starting with a line break is kept as is', () => {
  assert.equal(textOf('"Line 1\n  Line 2"').parts[0].value, 'Line 1\n  Line 2');
});

test('letters', () => {
  assert.deepEqual(tokenize("'a' '{apostrophe}' 'é'").filter((t) => t.type === 'LETTER').map((t) => t.value), ['a', "'", 'é']);
});

function assertLexError(source, pattern, line, column) {
  assert.throws(() => tokenize(source), (error) => {
    assert.match(error.message, pattern);
    assert.equal(error.line, line);
    assert.equal(error.column, column);
    return true;
  });
}

test('text errors', () => {
  assertLexError('show "hello', /no closing quote/, 1, 6);
  assertLexError('show "a } b"', /lone "}"/, 1, 9);
  assertLexError('show "a {b', /never closed/, 1, 9);
  assertLexError('show "{}"', /empty "\{\}"/, 1, 7);
  assertLexError("x = ''", /cannot be empty/, 1, 5);
  assertLexError("x = 'ab'", /one character/, 1, 5);
  assertLexError("x = '{name}'", /cannot contain/, 1, 5);
});

test('a text inside braces', () => {
  const token = textOf('"Good: {join t with ", "}!"');
  assert.deepEqual(token.parts[1].tokens.map((t) => t.type), ['KEYWORD', 'WORD', 'KEYWORD', 'TEXT', 'EOF']);
});

test('French words (v1.3): with bof language = "fr", they become the English words', () => {
  const tokens = tokenize('bof langue = "fr" fin\nsi âge < 18 : montre "mineur"');
  const words = tokens.filter((t) => t.type === 'KEYWORD' || t.type === 'WORD').map((t) => `${t.type}:${t.value}`);
  assert.deepEqual(words, ['KEYWORD:bof', 'WORD:langue', 'KEYWORD:end', 'KEYWORD:if', 'WORD:âge', 'KEYWORD:show']);
  // without the header, French words are ordinary names
  assert.equal(tokenize('si = 3')[0].type, 'WORD');
});
