// The bootstrap (v1.5): the lexer of Paragraph, written in Paragraph (bootstrap/lexer.parag), must give
// the same tokens as the lexer of the compiler (src/lexer.js), for every .parag file of the project.
// bootstrap/tokens.parag shows the tokens of a file, one per line; tokenDump() below writes the tokens of
// src/lexer.js the same way.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { compile, assemble, ParagraphError } from '../src/index.js';
import { tokenize } from '../src/lexer.js';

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

const folders = ['tests/fixtures', 'tests/fixtures/modules', 'examples', 'src/library', 'bootstrap'];
const files = folders.flatMap((folder) => readdirSync(join(root, folder)).filter((f) => f.endsWith('.parag')).map((f) => join(root, folder, f)));

const work = mkdtempSync(join(tmpdir(), 'paragraph-bootstrap-'));
const exe = join(work, 'tokens');
const dir = join(root, 'bootstrap');
assemble(compile(readFileSync(join(dir, 'tokens.parag'), 'utf8'), { file: 'tokens.parag', dir }), exe);
test.after(() => rmSync(work, { recursive: true, force: true }));

for (const file of files) {
  test(`bootstrap lexer: ${relative(root, file)}`, () => {
    const result = spawnSync(exe, [file], { encoding: 'utf8' });
    assert.equal(result.stderr, '');
    assert.equal(result.stdout, tokenDump(readFileSync(file, 'utf8')));
  });
}
