// The paragraph command without Node (bin/paragraph-native: the compiler written in Paragraph, then
// clang): every tests/fixtures program gives what its .out, .stderr, .err or .tests file says, like the
// command made with the compiler in JavaScript. macOS only (clang -arch x86_64).
// The first run makes the compiler in Paragraph (bootstrap/build/paragraph) with the compiler in JavaScript.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';

const root = join(import.meta.dirname, '..');
const command = join(root, 'bin', 'paragraph-native');
const dir = join(import.meta.dirname, 'fixtures');
const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null);

/** Runs bin/paragraph-native in a fresh folder; the program is given by its full path. */
function native(args, input = '') {
  const cwd = mkdtempSync(join(tmpdir(), 'paragraph-native-'));
  try {
    const result = spawnSync(command, args, { cwd, encoding: 'utf8', input, env: { ...process.env, PG_RANDOM_SEED: '7' } });
    return { stdout: result.stdout, stderr: result.stderr, status: result.status };
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test('paragraph-native: the compiler in Paragraph is made', { skip: process.platform !== 'darwin' }, () => {
  const result = native(['--version']);
  assert.equal(result.stdout, 'Paragraph 1.7\n');
  // the first program compiled makes the compiler, if it is not made yet
  const made = native([join(root, 'examples', 'greetings.parag')]);
  assert.equal(made.status, 0, made.stderr);
});

for (const file of readdirSync(dir).filter((f) => f.endsWith('.parag')).sort()) {
  const name = basename(file, '.parag');
  const path = join(dir, file);
  const out = read(join(dir, `${name}.out`));
  const err = read(join(dir, `${name}.err`));
  const tests = read(join(dir, `${name}.tests`));
  if (out === null && err === null && tests === null) continue;
  test(`paragraph-native ${file}`, { skip: process.platform !== 'darwin' }, () => {
    if (tests !== null) {
      const result = native(['test', path]);
      assert.equal(result.stdout, tests);
      assert.equal(result.status, tests.includes('✗') ? 1 : 0);
      return;
    }
    const result = native(['launch', path]);
    if (out !== null) {
      // the warnings of the compiler ("hum: …") are shown first, like bin/paragraph.js does; the .stderr
      // file holds what the program itself writes ("hum (file, line …)")
      const written = result.stderr.split('\n').filter((line) => !line.startsWith('hum: ')).join('\n');
      assert.equal(written, read(join(dir, `${name}.stderr`)) ?? '');
      assert.equal(result.stdout, out);
      assert.equal(result.status, 0);
      return;
    }
    assert.equal(result.stderr, err);
    assert.equal(result.status, 1);
  });
}

test('paragraph-native: help, asm and build', { skip: process.platform !== 'darwin' }, () => {
  const help = native(['help', join(root, 'examples', 'functions.parag')]);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /with/);
  const asm = native(['asm', join(root, 'examples', 'greetings.parag')]);
  assert.match(asm.stdout, /^\.intel_syntax noprefix/);
  const missing = native(['launch', join(dir, 'does-not-exist.parag')]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Cannot read/);
});
