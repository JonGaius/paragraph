// The examples of the language documentation (docs/learn, docs/from, docs/reference) must stay true:
// every ```paragraph block followed by a ```text block is compiled, run, and its output compared.
// Expected outputs containing "…" are only sketches and are skipped.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, compile, ParagraphError, formatError } from '../src/index.js';

// the guide (docs/learn) and the pages for developers coming from other languages (docs/from)
const folders = ['learn', 'from', 'reference'].map((f) => join(import.meta.dirname, '..', 'docs', f)).filter((d) => existsSync(d));
const pages = folders.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.md')).sort().map((f) => join(d, f)));
const BLOCK = /```paragraph\n((?:(?!```)[\s\S])*?)```\s*\n```text\n((?:(?!```)[\s\S])*?)```/g;

/** The output of a program, as the documentation shows it (first line only for compile errors). */
function outputOf(code, file) {
  try {
    compile(code, { file });
  } catch (error) {
    if (!(error instanceof ParagraphError)) throw error;
    return formatError(error, code, file).split('\n')[0] + '\n';
  }
  // each example runs in a fresh folder, for the files it writes
  const cwd = mkdtempSync(join(tmpdir(), 'paragraph-doc-'));
  try {
    const result = run(code, { file, cwd });
    return result.stdout + result.stderr;
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

for (const page of pages) {
  const text = readFileSync(page, 'utf8');
  const shown = page.slice(page.indexOf('docs/'));
  let index = 0;
  for (const [, code, expected] of text.matchAll(BLOCK)) {
    index++;
    if (expected.includes('…')) continue;
    const file = (expected.match(/Error at ([\w.-]+\.parag)/) || expected.match(/hum \(([\w.-]+\.parag)/) || [])[1] ?? 'doc.parag';
    test(`${shown}, example ${index}`, () => {
      const keep = (s) => s.split('\n').filter((line) => !line.startsWith('  ')).join('\n').trim();
      assert.equal(keep(outputOf(code, file)), keep(expected));
    });
  }
}
