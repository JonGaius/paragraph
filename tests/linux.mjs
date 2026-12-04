// Runs every tests/fixtures program on a real Linux x86-64, with Docker (npm run test:linux).
// Each program is compiled here with --target linux; the container (image gcc:13) compiles the runtime,
// links each program, runs it (once normally, once collecting at every allocation) and compares its output.
// With --native (npm run test:linux -- --native), the programs are compiled by the compiler written in
// Paragraph instead (bin/paragraph-native build --target linux).

import { readdirSync, readFileSync, writeFileSync, existsSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { compile, RUNTIME_PATH } from '../src/index.js';

const fixtures = join(import.meta.dirname, 'fixtures');
const work = mkdtempSync(join(tmpdir(), 'paragraph-linux-'));
const native = process.argv.includes('--native');
let built = 0;
for (const file of readdirSync(fixtures).filter((f) => f.endsWith('.parag')).sort()) {
  const name = basename(file, '.parag');
  if (!existsSync(join(fixtures, `${name}.out`))) continue;
  if (native) {
    const made = spawnSync(join(import.meta.dirname, '..', 'bin', 'paragraph-native'), ['build', join(fixtures, file), '-o', name, '--target', 'linux'], { cwd: work, encoding: 'utf8' });
    if (made.status !== 0) {
      console.log(`not compiled: ${file}\n${made.stderr}`);
      continue;
    }
  } else {
    writeFileSync(join(work, `${name}.s`), compile(readFileSync(join(fixtures, file), 'utf8'), { file, dir: fixtures, target: 'linux' }));
  }
  copyFileSync(join(fixtures, `${name}.out`), join(work, `${name}.expected`));
  built++;
}
copyFileSync(RUNTIME_PATH, join(work, 'paragraph_runtime.c'));
writeFileSync(join(work, 'run.sh'), `#!/bin/sh
cd /work
gcc -O1 -Wall -c paragraph_runtime.c -o runtime.o || exit 1
ok=0; bad=0
for s in *.s; do
  name=\${s%.s}
  gcc -no-pie "$s" runtime.o -o "bin_$name" -lm || { echo "link failed: $name"; bad=$((bad+1)); continue; }
  for stress in "" 1; do
    t=$(mktemp -d)
    (cd "$t" && PG_GC_STRESS=$stress "/work/bin_$name" < /dev/null > /work/got 2> /dev/null)
    rm -rf "$t"
    if cmp -s got "$name.expected"; then ok=$((ok+1)); else echo "different output: $name\${stress:+ (collecting at every allocation)}"; bad=$((bad+1)); fi
  done
done
echo "$ok runs ok, $bad wrong"
[ "$bad" = 0 ]
`);

console.log(`${built} programs compiled for Linux; running them with Docker…`);
const result = spawnSync('docker', ['run', '--rm', '-v', `${work}:/work`, 'gcc:13', 'sh', '/work/run.sh'], { stdio: 'inherit' });
rmSync(work, { recursive: true, force: true });
if (result.error) {
  console.error(`cannot run docker: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
