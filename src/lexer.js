// Stage 1: the lexer.
// Reads the source character by character and groups characters into tokens.
//
//   "show 2 + 3"  →  [KEYWORD show] [NUMBER 2] [PLUS] [NUMBER 3] [EOF]
//
// Texts are the most complex tokens. `"Hello {name}!"` becomes one TEXT token whose
// `parts` are: the literal "Hello ", an expression (the tokens of `name`), the literal "!".

import { ParagraphError } from './errors.js';
import { FRENCH, languageOf } from './french.js';

/** Words reserved by the language (the "core", spec 3.0), as of v1.5. */
export const KEYWORDS = new Set([
  'show', 'is', 'always', 'mod',
  'true', 'false', 'if', 'but', 'else', 'do', 'end', 'and', 'or', 'not',
  'repeat', 'times', 'while', 'until', 'for_each', 'in',
  'end_here', 'skip', 'depending_on', 'otherwise',
  'define', 'with', 'to_do', 'return', 'do_it',
  'add', 'remove', 'all', 'replace', 'clear', 'cut', 'truncate', 'sort',
  'reverse', 'put', 'pick', 'of', 'it', 'contains', 'join', 'split',
  'hum', 'oops', 'try_it', 'if_wrong', 'if_good', 'anyway', 'retry', 'test',
  'this', 'class', 'object', 'choice', 'ability', 'close_class', 'close_object', 'close_choice', 'close_ability',
  'between', 'new', 'has', 'my', 'private', 'readonly', 'public', 'can', 'as',
  'round', 'shuffle', 'wait', 'swap', 'ask', 'convert', 'starts_with', 'ends_with', 'matches',
  'bof', 'authorize', 'unauthorize', 'read', 'get', 'use', 'launch', 'quit', 'exists',
  'when', 'every', 'pause', 'resume', 'unsafe',
  'nothing', 'safe',
  'unlink', 'lock', 'unlock',
  'each', 'in_background',
]);

/**
 * Words that act as keywords only at their place in a sentence (v1.5), and can be names elsewhere:
 * "for_each i in 1 to 10 step 2", "sort t by age descending", "check x > 0", "stop clock"… but also
 * "step = 2", "define f with from, to".
 */
export const CONTEXT_WORDS = new Set(['to', 'step', 'from', 'by', 'where', 'descending', 'check', 'stop', 'at', 'empty']);

/** Units of time, written after a number: 3 days, 1 hour, 90 minutes. Not reserved. */
export const UNITS = {
  millisecond: 0, milliseconds: 0, second: 1, seconds: 1, minute: 2, minutes: 2, hour: 3, hours: 3,
  day: 4, days: 4, week: 5, weeks: 5, month: 6, months: 6, year: 7, years: 7,
};

/**
 * Words of the standard library (spec 3.0): NOT reserved. They act as functions when they are
 * followed by "of" (`size of tab`), and can still be used as variable names.
 */
export const LIBRARY = new Set([
  'first', 'last', 'size', 'sum', 'average', 'top', 'bottom', 'sorted', 'reversed', 'unique',
  'copy', 'keys', 'values', 'position', 'count',
  'rounded', 'floor', 'ceil', 'abs', 'root', 'upper', 'lower', 'capitalize', 'trim', 'random', 'next', 'previous',
  'files', 'folders', 'name', 'path', 'code',
  'max', 'min', 'product',
]);

/** Type names known by the compiler, as of v0.7. They are reserved too. */
export const TYPES = new Set([
  'int', 'decimal', 'bool', 'text', 'letter', 'array', 'map',
  'tinyint', 'smallint', 'bigint', 'unsigned', 'float', 'exact',
]);

/** Types from the spec that are not implemented yet: clear message instead of "unknown type". */
export const FUTURE_TYPES = new Set([]);

/** Special characters written between braces in a text or a letter. */
export const SPECIAL_CHARACTERS = {
  newline: '\n',
  tab: '\t',
  quote: '"',
  apostrophe: "'",
  return: '\r', // the carriage return (v1.6)
};

const SINGLE_CHAR_TOKENS = {
  '+': 'PLUS',
  '-': 'MINUS',
  '*': 'STAR',
  '/': 'SLASH',
  '^': 'CARET',
  '(': 'LPAREN',
  ')': 'RPAREN',
  '=': 'EQUAL',
  ',': 'COMMA',
  ';': 'SEMICOLON',
  '<': 'LESS',
  '>': 'GREATER',
  '~': 'TILDE',
  '?': 'QUESTION',
  ':': 'COLON',
  '&': 'AMP',
  '[': 'LBRACKET',
  ']': 'RBRACKET',
  '{': 'LBRACE',
  '}': 'RBRACE',
  '|': 'PIPE',
  '.': 'DOT',
  '@': 'AT',
};

/** Two-character symbols, checked before the single ones (so "<=" is not "<" then "="). */
const DOUBLE_CHAR_TOKENS = {
  '==': 'EQUAL_EQUAL',
  '!=': 'NOT_EQUAL',
  '<=': 'LESS_EQUAL',
  '>=': 'GREATER_EQUAL',
};

// Placeholders used while cleaning a multi-line text (they never appear in real source code).
const SPECIAL_MARK = '\u0001';
const EXPRESSION_MARK = '\u0002';

/**
 * @typedef {{ kind: 'text', value: string } | { kind: 'expression', tokens: Token[] }} TextPart
 * @typedef {{ type: string, value: string, line: number, column: number, parts?: TextPart[] }} Token
 */

/**
 * @param {string} source
 * @param {{ line: number, column: number }} [start]  position of the first character (for interpolations)
 * @returns {Token[]}
 */
export function tokenize(source, start = { line: 1, column: 1 }, language = languageOf(source)) {
  const tokens = [];
  let i = 0;
  let line = start.line;
  let column = start.column;

  const isDigit = (c) => c >= '0' && c <= '9';
  // letters with accents too (v1.3): répète, âge, été
  const isLetter = (c) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || (c > '\u007f' && /\p{L}/u.test(c));

  function advance() {
    const c = source[i++];
    if (c === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
    return c;
  }

  function push(type, value, startLine, startColumn, extra = {}) {
    tokens.push({ type, value, line: startLine, column: startColumn, ...extra });
  }

  const fail = (message, l = line, c = column) => {
    throw new ParagraphError(message, { line: l, column: c });
  };

  /**
   * Reads what is between braces, starting on the "{".
   * Returns { word } for a special character, or { source, line, column } for an expression.
   */
  function readBraces(where) {
    const openLine = line;
    const openColumn = column;
    advance(); // {
    const innerLine = line;
    const innerColumn = column;
    let inner = '';
    while (true) {
      if (i >= source.length) fail('the "{" opened here is never closed with "}"', openLine, openColumn);
      const c = source[i];
      if (c === '\n') fail('a "{…}" must stay on one line', openLine, openColumn);
      if (c === '}') break;
      if (c === '"' || c === "'") {
        // a text or a letter inside the braces: "{join tab with ", "}"
        const quoteLine = line;
        const quoteColumn = column;
        inner += advance();
        while (i < source.length && source[i] !== c) {
          if (source[i] === '\n') break;
          inner += advance();
        }
        if (source[i] !== c) fail('this text inside "{…}" has no closing quote', quoteLine, quoteColumn);
        inner += advance();
        continue;
      }
      inner += advance();
    }
    advance(); // }
    const word = inner.trim();
    if (word === '') fail('empty "{}": put a value inside, or write "{{" and "}}" to show braces', openLine, openColumn);
    if (word in SPECIAL_CHARACTERS) return { word };
    return { source: inner, line: innerLine, column: innerColumn };
  }

  // "…" : text with interpolation and special characters, possibly on several lines.
  function readText() {
    const startLine = line;
    const startColumn = column;
    advance(); // opening "
    let marked = ''; // the text, with placeholders for specials and expressions
    const specials = [];
    const expressions = [];

    while (true) {
      if (i >= source.length) fail('this text has no closing quote "', startLine, startColumn);
      const c = source[i];
      if (c === '"') {
        advance();
        break;
      }
      if ((c === '{' && source[i + 1] === '{') || (c === '}' && source[i + 1] === '}')) {
        advance();
        advance();
        specials.push(c);
        marked += SPECIAL_MARK;
        continue;
      }
      if (c === '}') fail('a lone "}" in a text: write "}}" to show it');
      if (c === '{') {
        const braces = readBraces('a text');
        if (braces.word) {
          specials.push(SPECIAL_CHARACTERS[braces.word]);
          marked += SPECIAL_MARK;
        } else {
          expressions.push(tokenize(braces.source, { line: braces.line, column: braces.column }, language));
          marked += EXPRESSION_MARK;
        }
        continue;
      }
      marked += advance();
    }

    marked = cleanMultiline(marked);

    // Split the cleaned text back into literal parts and expressions.
    const parts = [];
    let literal = '';
    let s = 0;
    let e = 0;
    for (const ch of marked) {
      if (ch === SPECIAL_MARK) {
        literal += specials[s++];
      } else if (ch === EXPRESSION_MARK) {
        if (literal) parts.push({ kind: 'text', value: literal });
        literal = '';
        parts.push({ kind: 'expression', tokens: expressions[e++] });
      } else {
        literal += ch;
      }
    }
    if (literal || parts.length === 0) parts.push({ kind: 'text', value: literal });
    push('TEXT', 'a text', startLine, startColumn, { parts });
  }

  // `…` : raw text, nothing is interpreted.
  function readRawText() {
    const startLine = line;
    const startColumn = column;
    advance(); // opening `
    let value = '';
    while (true) {
      if (i >= source.length) fail('this raw text has no closing backtick `', startLine, startColumn);
      if (source[i] === '`') {
        advance();
        break;
      }
      value += advance();
    }
    push('TEXT', 'a text', startLine, startColumn, { parts: [{ kind: 'text', value }] });
  }

  // '…' : exactly one character, or a special character like '{apostrophe}'.
  function readLetter() {
    const startLine = line;
    const startColumn = column;
    advance(); // opening '
    let value = '';
    while (true) {
      if (i >= source.length || source[i] === '\n') fail("this letter has no closing apostrophe '", startLine, startColumn);
      const c = source[i];
      if (c === "'") {
        advance();
        break;
      }
      if (c === '{') {
        const braces = readBraces('a letter');
        if (!braces.word) {
          fail('a letter cannot contain a "{…}" value, only one character or {newline}, {tab}, {quote}, {apostrophe}, {return}', startLine, startColumn);
        }
        value += SPECIAL_CHARACTERS[braces.word];
        continue;
      }
      value += advance();
    }
    const characters = [...value];
    if (characters.length === 0) fail('a letter cannot be empty', startLine, startColumn);
    if (characters.length > 1) fail(`a letter is one character: use double quotes for a text, like "${value}"`, startLine, startColumn);
    push('LETTER', value, startLine, startColumn);
  }

  while (i < source.length) {
    const c = source[i];
    const startLine = line;
    const startColumn = column;

    // Spaces and tabs separate tokens but mean nothing.
    if (c === ' ' || c === '\t' || c === '\r') {
      advance();
      continue;
    }

    // One line = one instruction, so line breaks are tokens.
    if (c === '\n') {
      advance();
      push('NEWLINE', '\n', startLine, startColumn);
      continue;
    }

    // Comments: #like this#, possibly on several lines. They produce nothing.
    // A text in quotes inside a comment is skipped whole, so # the "#" sign # is one comment (v1.6).
    if (c === '#') {
      advance();
      while (i < source.length && source[i] !== '#') {
        if (source[i] === '"') {
          let j = i + 1;
          while (j < source.length && source[j] !== '"' && source[j] !== '\n') j++;
          if (j < source.length && source[j] === '"') { while (i <= j) advance(); continue; }
        }
        advance();
      }
      if (i >= source.length) {
        fail(`unclosed comment, opened at line ${startLine}: a comment ends with another "#"`, startLine, startColumn);
      }
      advance(); // the closing #
      continue;
    }

    if (c === '"') {
      readText();
      continue;
    }
    if (c === '`') {
      readRawText();
      continue;
    }
    if (c === "'") {
      readLetter();
      continue;
    }

    // Numbers: 42, 3.14
    if (isDigit(c)) {
      let text = '';
      while (i < source.length && isDigit(source[i])) text += advance();
      if (source[i] === '.' && isDigit(source[i + 1] ?? '')) {
        text += advance();
        while (i < source.length && isDigit(source[i])) text += advance();
      }
      if (source[i] === '%') {
        advance();
        push('PERCENT', text, startLine, startColumn); // 20% (= 0.2)
        continue;
      }
      push('NUMBER', text, startLine, startColumn);
      continue;
    }

    // Words: keywords, type names, variable names.
    if (isLetter(c)) {
      let text = '';
      while (i < source.length && (isLetter(source[i]) || isDigit(source[i]))) text += advance();
      const written = text;
      if (language === 'fr' && Object.hasOwn(FRENCH, text)) text = FRENCH[text]; // a French word: its English word
      const type = KEYWORDS.has(text) ? 'KEYWORD' : TYPES.has(text) ? 'TYPE' : 'WORD';
      push(type, text, startLine, startColumn, written !== text ? { written } : {});
      continue;
    }

    // $HOME, $today, $args: a value that comes from the system
    if (c === '$') {
      advance();
      if (!isLetter(source[i] ?? '')) fail('expected a name after "$", like $HOME or $today', startLine, startColumn);
      let text = '';
      while (i < source.length && (isLetter(source[i]) || isDigit(source[i]))) text += advance();
      push('DOLLAR', text, startLine, startColumn);
      continue;
    }

    const two = source.slice(i, i + 2);
    if (two in DOUBLE_CHAR_TOKENS) {
      advance();
      advance();
      push(DOUBLE_CHAR_TOKENS[two], two, startLine, startColumn);
      continue;
    }

    if (c in SINGLE_CHAR_TOKENS) {
      advance();
      push(SINGLE_CHAR_TOKENS[c], c, startLine, startColumn);
      continue;
    }

    if (c === '!') {
      advance();
      push('BANG', '!', startLine, startColumn); // 5! (the factorial)
      continue;
    }
    fail(`unexpected character "${c}"`);
  }

  push('EOF', '', line, column);
  return tokens;
}

/**
 * Cleans a text that starts with a line break (spec 2.7):
 *   - the line break right after the opening quote is removed;
 *   - the last line, if it only has spaces before the closing quote, is removed;
 *   - the indentation shared by all lines is removed.
 * A text that does not start with a line break is kept as it is.
 * @param {string} text
 */
export function cleanMultiline(text) {
  const firstBreak = text.startsWith('\r\n') ? 2 : text.startsWith('\n') ? 1 : 0;
  if (firstBreak === 0) return text;
  let lines = text.slice(firstBreak).replace(/\r\n/g, '\n').split('\n');
  if (lines.length > 1 && /^[ \t]*$/.test(lines[lines.length - 1])) lines = lines.slice(0, -1);
  const indentOf = (l) => l.match(/^[ \t]*/)[0].length;
  const indents = lines.filter((l) => l.trim() !== '').map(indentOf);
  const common = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(Math.min(common, indentOf(l)))).join('\n');
}
