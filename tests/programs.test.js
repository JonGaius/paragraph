// End-to-end tests: every tests/fixtures/*.parag file is compiled to assembly,
// assembled with clang, run, and its output compared with the matching file:
//   name.out     expected standard output (exit code 0)
//   name.stderr  expected warnings ("hum"), with name.out
//   name.err     expected error output (exit code 1)
//   name.tests   expected output of "paragraph test" (exit code 1 if a test fails)
// Each program runs in a fresh temporary folder (for the files it writes); the files it uses or
// launches are looked for next to it, in tests/fixtures (and tests/fixtures/modules).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { run, compile, ParagraphError, formatError } from '../src/index.js';

const dir = join(import.meta.dirname, 'fixtures');
const files = readdirSync(dir).filter((f) => f.endsWith('.parag')).sort();

for (const file of files) {
  const name = basename(file, '.parag');
  const source = readFileSync(join(dir, file), 'utf8');
  const outPath = join(dir, `${name}.out`);
  const errPath = join(dir, `${name}.err`);
  const stderrPath = join(dir, `${name}.stderr`);
  const testsPath = join(dir, `${name}.tests`);

  test(`fixture ${file}`, (t) => {
    const cwd = mkdtempSync(join(tmpdir(), 'paragraph-fixture-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const options = { file, dir, cwd };
    if (existsSync(testsPath)) {
      const expected = readFileSync(testsPath, 'utf8');
      const result = run(source, { ...options, testMode: true });
      assert.equal(result.stdout, expected);
      assert.equal(result.status, expected.includes('✗') ? 1 : 0);
      return;
    }
    if (existsSync(outPath)) {
      const result = run(source, options);
      assert.equal(result.stderr, existsSync(stderrPath) ? readFileSync(stderrPath, 'utf8') : '');
      assert.equal(result.stdout, readFileSync(outPath, 'utf8'));
      assert.equal(result.status, 0);
      return;
    }
    if (existsSync(errPath)) {
      const expected = readFileSync(errPath, 'utf8');
      let actual;
      try {
        // Compile-time errors come from the compiler, runtime errors from the program.
        compile(source, options);
        const result = run(source, options);
        assert.equal(result.status, 1);
        actual = result.stderr;
      } catch (error) {
        if (!(error instanceof ParagraphError)) throw error;
        actual = formatError(error, source, file) + '\n';
      }
      assert.equal(actual, expected);
      return;
    }
    assert.fail(`${file} has neither ${name}.out nor ${name}.err`);
  });
}

test('ask reads what is typed', () => {
  const result = run('name = ask("Your name?")\nshow "Hello {name}!"', { file: 'ask.parag', input: 'Ana\n' });
  assert.equal(result.stdout, 'Your name? Hello Ana!\n');
});

test('$args gives the arguments of the program', () => {
  const result = run('authorize system\nshow $args\nshow size of $args', { file: 'args.parag', args: ['one', 'two words'] });
  assert.equal(result.stdout, '["one", "two words"]\n2\n');
});

test('get reads an address (here a local file, with file://)', () => {
  const page = join(dir, 'modules', 'hello.parag');
  const result = run(`authorize network\npage = get "file://${page}"\nshow first 3 of page`, { file: 'get.parag' });
  assert.equal(result.stdout, 'bof\n');
});

test('the garbage collector frees what is not used any more', () => {
  const source = readFileSync(join(dir, 'memory.parag'), 'utf8');
  const result = run(source, { file: 'memory.parag', env: { PG_GC_REPORT: '1' } });
  assert.equal(result.stdout, readFileSync(join(dir, 'memory.out'), 'utf8'));
  const [, collections, alive] = result.stderr.match(/gc: (\d+) collections, (\d+) blocks kept/);
  assert.ok(Number(collections) > 0, 'at least one collection');
  assert.ok(Number(alive) < 1000, `few blocks kept (${alive})`);
});

// PG_GC_STRESS=1 collects at every allocation: a block still in use must never be freed.
for (const name of ['v1-7-features', 'classes-basics', 'classes-polymorphism', 'v1-6-features', 'v1-5-features', 'tasks', 'tasks-shared', 'mixed-actions', 'functions-as-values', 'v1-features', 'wide-numbers', 'polymorphism', 'links-and-locks', 'nothing', 'narrowing', 'nested-arrays', 'reactions-objects', 'arrays', 'maps', 'copies', 'classes', 'documents', 'dates', 'files', 'texts', 'text-tools', 'lists-and-sets', 'timers']) {
  if (!existsSync(join(dir, `${name}.parag`))) continue;
  test(`fixture ${name}.parag, collecting at every allocation`, (t) => {
    const cwd = mkdtempSync(join(tmpdir(), 'paragraph-stress-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const result = run(readFileSync(join(dir, `${name}.parag`), 'utf8'), { file: `${name}.parag`, dir, cwd, env: { PG_GC_STRESS: '1' } });
    assert.equal(result.stdout, readFileSync(join(dir, `${name}.out`), 'utf8'));
  });
}

test('pause: look at the variables, then go on', () => {
  const source = [
    'this is class Person with :', '  name is text,', 'close_class',
    'scores = [12, 7, 15]', 'ana has new Person("Ana")', 'ages = {"Tom": 25}',
    'define twice with n to_do', '  r = n * 2', '  pause', '  return r', 'end',
    'pause', 'show twice(21)',
  ].join('\n');
  const input = 'show scores\nscores[2]\nana.name\nages["Tom"]\nnope\n:resume\nr\n:vars\n:resume\n';
  const result = run(source, { file: 'p.parag', input });
  assert.equal(result.stdout, [
    'paused at p.parag, line 12', '> [12, 7, 15]', '> 7', '> Ana', '> 25',
    '> unknown variable "nope" here (:vars lists them; :resume goes on)', '> paused at p.parag, line 9',
    '> 42', '> n = 21', 'r = 42', '> 42', '',
  ].join('\n'));
});

test('pause: :end_it stops the program', () => {
  const result = run('show 1\npause\nshow 2', { file: 'p.parag', input: ':end_it\n' });
  assert.equal(result.stdout, '1\npaused at p.parag, line 2\n> program stopped\n');
  assert.equal(result.status, 1);
});

test('the shell keeps a session, shows values, gives errors with their line', () => {
  const script = [
    'define double_it with n to_do', '  "Twice the number."', '  return n * 2', 'end',
    ':help double_it', 'total = 0', 'for_each n in [1, 2, 3]: total = total + n', 'total',
    'show nope', 'show double_it(total)', ':end_it',
  ].join('\n') + '\n';
  const bin = join(import.meta.dirname, '..', 'bin', 'paragraph.js');
  const result = spawnSync(process.execPath, [bin, 'shell'], { input: script, encoding: 'utf8', cwd: tmpdir() });
  const out = result.stdout.replace(/(> |… )/g, '');
  assert.match(out, /double_it with n — Twice the number\./);
  assert.match(out, /\n6\n/);
  assert.match(out, /Error at shell, line 1, column 6: unknown variable "nope"/);
  assert.match(out, /\n12\n/);
  assert.equal(result.status, 0);
});
