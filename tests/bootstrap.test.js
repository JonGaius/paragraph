// The bootstrap (v1.5): the lexer and the parser of Paragraph, written in Paragraph (bootstrap/lexer.parag,
// bootstrap/parser.parag), must give the same tokens and the same tree as the compiler (src/lexer.js,
// src/parser.js), for every .parag file of the project.
// bootstrap/tokens.parag shows the tokens of a file, one per line, and bootstrap/tree.parag its tree, one
// instruction per line; tokenDump() and treeDump() below write those of the compiler the same way.
// The checker (bootstrap/checker.parag, through types.parag) must find the same errors and types, and the
// generator (bootstrap/codegen.parag, through compile.parag) must make programs that print the same thing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, relative, dirname, basename } from 'node:path';
import { compile, assemble, run, ParagraphError } from '../src/index.js';
import { tokenize } from '../src/lexer.js';
import { parse } from '../src/parser.js';
import { linkModules } from '../src/modules.js';
import { check } from '../src/checker.js';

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

/**
 * What the checker of the compiler says about a program, written as bootstrap/types.parag writes it: the
 * errors, or the type of each expression ("line:column Kind type", sorted) and the warnings, with the
 * standard library linked as for a real program.
 */
export const PRELUDE = join(root, 'src', 'library', 'core.parag');
export function typesDump(source, dir = root) {
  let program;
  try {
    program = parse(tokenize(source));
    linkModules(program, { dir, sources: new Map(), prelude: PRELUDE });
  } catch (error) {
    if (!(error instanceof ParagraphError)) throw error;
    return `error ${error.line}:${error.column}: ${error.message}\n`;
  }
  try {
    const { warnings } = check(program, { exists: () => true });
    const types = [];
    const seen = new WeakSet();
    (function walk(n) {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (Array.isArray(n)) return n.forEach(walk);
      if (n.type === 'Define') return;
      if (n.checkedType !== undefined && n.line !== undefined) types.push(`${n.line}:${n.column} ${n.type} ${n.checkedType}`);
      for (const k of Object.keys(n)) if (!['spec', 'keys', 'storage', 'resolvedArgs', 'inits', 'create', 'newNode', 'dispatch', 'captures', 'callee', 'valueDispatch'].includes(k)) walk(n[k]);
    })(program.body);
    return [...types.sort(), ...warnings.map((w) => `warning: ${w}`)].map((l) => `${l}\n`).join('');
  } catch (error) {
    if (!(error instanceof ParagraphError)) throw error;
    return [error, ...(error.others ?? [])].map((e) => `error ${e.line}:${e.column}: ${e.message}\n`).join('');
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
const typesExe = build('types');
const compileExe = build('compile');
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

// The checker in Paragraph covers a part of the language for now: it skips ("skip NOT YET: …") the
// programs that use more. Every program it does not skip must get the same errors, types and warnings.
test('bootstrap checker: the programs it covers', () => {
  let covered = 0;
  const wrong = [];
  const sources = [...files.map((f) => readFileSync(f, 'utf8')), ...snippets];
  sources.forEach((source, k) => {
    // a file of the project is read where it is (its "use" find their files); a short program is written apart
    let file = files[k];
    if (k >= files.length) {
      file = join(work, `checked${k}.parag`);
      writeFileSync(file, source);
    }
    const result = spawnSync(typesExe, [file, PRELUDE], { encoding: 'utf8' });
    if (result.stdout.startsWith('skip ')) return;
    covered++;
    const expected = typesDump(source, dirname(file));
    if (result.stdout !== expected) {
      const a = result.stdout.split('\n');
      const b = expected.split('\n');
      const i = a.findIndex((line, j) => line !== b[j]);
      wrong.push(`${k < files.length ? relative(root, files[k]) : JSON.stringify(source)}\n    got:      ${a[i]}\n    expected: ${b[i]}`);
    }
  });
  console.log(`# the checker in Paragraph covers ${covered} of ${sources.length} programs`);
  assert.equal(wrong.length, 0, `${wrong.length} programs differ:\n${wrong.slice(0, 25).join('\n')}`);
  assert.ok(covered >= 380, `only ${covered} programs covered`);
});

// The generator in Paragraph (first version) knows a part of the language: it skips ("skip NOT YET: …") the
// programs that use more. Every program it compiles must print the same thing as the one of the compiler:
// the files of the project and the examples of the documentation.
test('bootstrap generator: the programs it compiles', () => {
  const programs = files.filter((f) => !f.includes('/bootstrap/') && !f.includes('/src/library/')).map((file) => ({ file, source: readFileSync(file, 'utf8') }));
  const BLOCK = /```paragraph\n((?:(?!```)[\s\S])*?)```/g;
  for (const folder of ['learn', 'from', 'reference']) {
    for (const page of readdirSync(join(root, 'docs', folder)).filter((f) => f.endsWith('.md')).sort()) {
      let k = 0;
      for (const [, source] of readFileSync(join(root, 'docs', folder, page), 'utf8').matchAll(BLOCK)) {
        const file = join(work, `${folder}_${page.replace('.md', '')}_${++k}.parag`);
        writeFileSync(file, source);
        programs.push({ file, source });
      }
    }
  }
  const output = join(work, 'generated.s');
  const exe = join(work, 'generated');
  let compiled = 0;
  const wrong = [];
  for (const { file, source } of programs) {
    rmSync(output, { force: true });
    spawnSync(compileExe, [file, output, PRELUDE], { encoding: 'utf8' });
    if (!existsSync(output)) continue;
    compiled++;
    // each program runs in its own empty folder (a program may write files), with the same random seed
    const expected = run(source, { file: basename(file), dir: dirname(file), cwd: mkdtempSync(join(work, 'run-')), env: { PG_RANDOM_SEED: '7' } });
    assemble(readFileSync(output, 'utf8'), exe);
    const got = spawnSync(exe, [], { encoding: 'utf8', cwd: mkdtempSync(join(work, 'run-')), env: { ...process.env, PG_RANDOM_SEED: '7' } });
    if (got.stdout + got.stderr !== expected.stdout + expected.stderr || got.status !== expected.status) {
      wrong.push(`${relative(root, file)}\n    got:      ${JSON.stringify(got.stdout + got.stderr).slice(0, 200)}\n    expected: ${JSON.stringify(expected.stdout + expected.stderr).slice(0, 200)}`);
    }
  }
  console.log(`# the generator in Paragraph compiles ${compiled} of ${programs.length} programs`);
  assert.equal(wrong.length, 0, `${wrong.length} programs differ:\n${wrong.slice(0, 25).join('\n')}`);
  assert.ok(compiled >= 420, `only ${compiled} programs compiled`);
});
