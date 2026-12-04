// The compiler written in Paragraph compiles itself (npm run test:self, about 30 seconds, macOS only).
//
//   stage 0: the compiler in JavaScript compiles bootstrap/compile.parag
//   stage 1: that program compiles bootstrap/compile.parag again → stage1.s
//   stage 2: the program made from stage1.s compiles bootstrap/compile.parag → stage2.s
//
// stage1.s and stage2.s must be the same, byte for byte: the compiler in Paragraph, compiled by itself,
// writes exactly what it writes when the compiler in JavaScript compiled it. The other programs of the
// bootstrap (tokens, tree, types) must also get the same assembly from stage 0 and from stage 1.

import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compile, assemble } from '../src/index.js';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'bootstrap');
const prelude = join(root, 'src', 'library', 'core.parag');
const work = mkdtempSync(join(tmpdir(), 'paragraph-self-'));

function step(text) {
  process.stdout.write(`${text}… `);
  return Date.now();
}
function done(start) {
  console.log(`${((Date.now() - start) / 1000).toFixed(0)} s`);
}

/** Compiles a program of the bootstrap with a compiler made from Paragraph; returns its assembly. */
function compileWith(exe, name) {
  const output = join(work, `${name}-${Date.now()}.s`);
  const result = spawnSync(exe, [`${name}.parag`, output, prelude], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (result.status !== 0 || result.stdout.trim() !== '') {
    throw new Error(`${exe} could not compile ${name}.parag:\n${result.stdout}${result.stderr}`);
  }
  return readFileSync(output, 'utf8');
}

let failed = false;
try {
  let t = step('stage 0: the compiler in JavaScript compiles compile.parag');
  const stage0 = join(work, 'stage0');
  assemble(compile(readFileSync(join(dir, 'compile.parag'), 'utf8'), { file: 'compile.parag', dir }), stage0);
  done(t);

  t = step('stage 1: compile.parag compiles itself');
  const stage1Asm = compileWith(stage0, 'compile');
  const stage1 = join(work, 'stage1');
  assemble(stage1Asm, stage1);
  done(t);

  t = step('stage 2: the compiler made by stage 1 compiles compile.parag');
  const stage2Asm = compileWith(stage1, 'compile');
  done(t);

  if (stage1Asm === stage2Asm) {
    console.log(`ok: stage 1 and stage 2 are the same (${stage1Asm.split('\n').length} lines of assembly)`);
  } else {
    failed = true;
    writeFileSync(join(root, 'stage1.s'), stage1Asm);
    writeFileSync(join(root, 'stage2.s'), stage2Asm);
    console.log('FAILED: stage 1 and stage 2 differ (written to stage1.s and stage2.s)');
  }

  for (const name of ['tokens', 'tree', 'types']) {
    t = step(`${name}.parag, compiled by stage 0 and by stage 1`);
    const same = compileWith(stage0, name) === compileWith(stage1, name);
    done(t);
    if (!same) {
      failed = true;
      console.log(`FAILED: ${name}.parag gets two different assemblies`);
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
if (failed) process.exit(1);
console.log('ok: the compiler in Paragraph compiles itself');
