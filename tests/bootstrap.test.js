// The bootstrap (v1.5): the lexer and the parser of Paragraph, written in Paragraph (bootstrap/lexer.parag,
// bootstrap/parser.parag), must give the same tokens and the same tree as the compiler (src/lexer.js,
// src/parser.js), for every .parag file of the project.
// bootstrap/tokens.parag shows the tokens of a file, one per line, and bootstrap/tree.parag its tree, one
// instruction per line; tokenDump() and treeDump() below write those of the compiler the same way.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { compile, assemble, ParagraphError } from '../src/index.js';
import { tokenize } from '../src/lexer.js';
import { parse } from '../src/parser.js';

const root = join(import.meta.dirname, '..');
const escape = (value) => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/\r/g, '\\r');

/** The tokens of src/lexer.js, written as bootstrap/tokens.parag writes them. */
export function tokenDump(source) {
  const lines = [];
  const write = (tokens, depth) => {
    const pad = '  '.repeat(depth);
    for (const t of tokens) {
      lines.push(`${pad}${t.line}:${t.column} ${t.type} ${escape(t.value)}${t.written ? ` (${t.written})` : ''}`);
      for (const part of t.parts ?? []) {
        if (part.kind === 'text') {
          lines.push(`${pad}part "${escape(part.value)}"`);
        } else {
          lines.push(`${pad}expr`);
          write(part.tokens, depth + 1);
          lines.push(`${pad}end`);
        }
      }
    }
  };
  try {
    write(tokenize(source), 0);
  } catch (error) {
    if (!(error instanceof ParagraphError)) throw error;
    lines.push(`error ${error.line}:${error.column}: ${error.message}`);
  }
  return lines.join('\n') + '\n';
}

/**
 * A tree on one line, as bootstrap/parser.parag writes it: (Kind@line:column key=value …), the keys in order.
 * The "value" of a Number or a Percent is left out: it is computed from "raw".
 */
function nodeDump(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return `[${value.map(nodeDump).join(' ')}]`;
  if (typeof value !== 'object') return JSON.stringify(value);
  const fields = Object.keys(value)
    .filter((k) => !['type', 'line', 'column'].includes(k) && value[k] !== undefined)
    .filter((k) => !(k === 'value' && (value.type === 'Number' || value.type === 'Percent')))
    .map((k) => `${k}=${nodeDump(value[k])}`)
    .sort();
  const place = value.line !== undefined ? `@${value.line}:${value.column}` : '';
  return `(${value.type ?? ''}${place}${fields.map((f) => ` ${f}`).join('')})`;
}

/** The tree of src/parser.js, written as bootstrap/tree.parag writes it. */
export function treeDump(source) {
  try {
    const program = parse(tokenize(source));
    return ['Program', ...program.body.map(nodeDump)].join('\n') + '\n';
  } catch (error) {
    if (!(error instanceof ParagraphError)) throw error;
    return `error ${error.line}:${error.column}: ${error.message}\n`;
  }
}

const folders = ['tests/fixtures', 'tests/fixtures/modules', 'examples', 'src/library', 'bootstrap'];
const files = folders.flatMap((folder) => readdirSync(join(root, folder)).filter((f) => f.endsWith('.parag')).map((f) => join(root, folder, f)));

const work = mkdtempSync(join(tmpdir(), 'paragraph-bootstrap-'));
const dir = join(root, 'bootstrap');
const build = (name) => {
  const exe = join(work, name);
  assemble(compile(readFileSync(join(dir, `${name}.parag`), 'utf8'), { file: `${name}.parag`, dir }), exe);
  return exe;
};
const exe = build('tokens');
const treeExe = build('tree');
test.after(() => rmSync(work, { recursive: true, force: true }));

for (const file of files) {
  test(`bootstrap lexer: ${relative(root, file)}`, () => {
    const result = spawnSync(exe, [file], { encoding: 'utf8' });
    assert.equal(result.stderr, '');
    assert.equal(result.stdout, tokenDump(readFileSync(file, 'utf8')));
  });
}

for (const file of files) {
  test(`bootstrap parser: ${relative(root, file)}`, () => {
    const result = spawnSync(treeExe, [file], { encoding: 'utf8' });
    assert.equal(result.stderr, '');
    assert.equal(result.stdout, treeDump(readFileSync(file, 'utf8')));
  });
}

// The short programs of the unit tests (most of them with a mistake): the same tree, or the same error.
const snippets = new Set();
for (const name of ['lexer', 'parser', 'checker']) {
  const text = readFileSync(join(root, 'tests', `${name}.test.js`), 'utf8');
  for (const m of text.matchAll(/(?:assertError|parseSource|checkSource|tokenize|lisp\(first)\(\s*('(?:[^'\\\n]|\\.)*')/g)) {
    snippets.add(Function(`return ${m[1]}`)());
  }
}
test(`bootstrap parser: the ${snippets.size} programs of the unit tests`, () => {
  let k = 0;
  for (const source of snippets) {
    const file = join(work, `snippet${k++}.parag`);
    writeFileSync(file, source);
    const result = spawnSync(treeExe, [file], { encoding: 'utf8' });
    assert.equal(result.stdout, treeDump(source), `for the program: ${JSON.stringify(source)}`);
  }
});
