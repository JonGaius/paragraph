#!/usr/bin/env node
// The `paragraph` command.
//
//   paragraph launch hello.parag [args…]    compile and run ($args gives the args)
//   paragraph build hello.parag [-o hello]  compile to a native program
//   paragraph asm hello.parag               print the generated assembly
//   paragraph help hello.parag [name]       describe the functions of a program
//   paragraph test hello.parag              run the "test" blocks of a program
//   paragraph shell                         type Paragraph line by line

import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { basename, extname, dirname, resolve } from 'node:path';
import { compile, assemble, run, launch, describe, ParagraphError, formatError, RUNTIME_PATH } from '../src/index.js';

const HELP = `Paragraph 1.3

Usage:
  paragraph <file.parag> [args…]            compile and run (like "launch")
  paragraph                                 the shell
  paragraph launch <file.parag> [args…]     compile and run (the program finds args in $args)
  paragraph build <file.parag> [-o name]    compile to a native program (also writes name.s)
  paragraph build <file.parag> --target linux   write name.s and the runtime, to build on Linux
  paragraph asm <file.parag>                print the generated assembly
  paragraph help <file.parag> [function]    describe the functions of a program
  paragraph test <file.parag>               run the "test" blocks of a program
  paragraph shell                           type Paragraph line by line (:help inside)
`;

/** Prints the warnings of the compiler ("hum"), in yellow when the terminal allows it. */
function showWarnings(warnings) {
  const yellow = process.stderr.isTTY ? (t) => `\x1b[33m${t}\x1b[0m` : (t) => t;
  for (const warning of warnings) process.stderr.write(yellow(`hum: ${warning}`) + '\n');
}

let [command, file, ...rest] = process.argv.slice(2);

// paragraph shop.parag [args]: the same as "paragraph launch shop.parag [args]"
if (command && command.endsWith('.parag')) {
  rest = file === undefined ? [] : [file, ...rest];
  file = command;
  command = 'launch';
}

if (command === '--version' || command === '-v') {
  process.stdout.write('Paragraph 1.3\n');
  process.exit(0);
}

// paragraph alone, or paragraph shell: the shell
if (!command || command === 'shell') {
  const { startShell } = await import('../src/shell.js');
  await startShell({ version: '1.3' });
  process.exit(0);
}

if ((command === 'help' || command === '--help') && !file) {
  process.stdout.write(HELP);
  process.exit(0);
}

if (!file) {
  process.stderr.write(`Missing file name.\n\n${HELP}`);
  process.exit(1);
}

let source;
try {
  source = readFileSync(file, 'utf8');
} catch {
  process.stderr.write(`Cannot read "${file}".\n`);
  process.exit(1);
}

const name = basename(file);
const dir = dirname(resolve(file)); // "use" and "launch" look for files next to this one

try {
  switch (command) {
    case 'launch': {
      const warnings = [];
      compile(source, { file: name, dir, warnings });
      showWarnings(warnings);
      process.exit(launch(source, { file: name, dir, args: rest }));
    }
    case 'test': {
      const warnings = [];
      const result = run(source, { file: name, dir, warnings, testMode: true });
      process.stdout.write(result.stdout);
      process.stderr.write(result.stderr);
      process.exit(result.status ?? 1);
    }
    case 'build': {
      const outIndex = rest.indexOf('-o');
      const output = outIndex >= 0 ? rest[outIndex + 1] : basename(file, extname(file));
      const targetIndex = rest.indexOf('--target');
      const target = targetIndex >= 0 ? rest[targetIndex + 1] : 'mac';
      if (!['mac', 'linux'].includes(target)) throw new Error(`unknown target "${target}" (targets: mac, linux)`);
      const warnings = [];
      if (target === 'linux') {
        // the assembly and the runtime: they are put together on the Linux machine
        const assembly = compile(source, { file: name, dir, warnings, target: 'linux' });
        showWarnings(warnings);
        writeFileSync(`${output}.s`, assembly);
        copyFileSync(RUNTIME_PATH, 'paragraph_runtime.c');
        process.stdout.write(`Wrote ${output}.s and paragraph_runtime.c for Linux x86-64. On Linux, build with:\n  cc -no-pie ${output}.s paragraph_runtime.c -o ${output} -lm\n`);
        break;
      }
      const assembly = compile(source, { file: name, dir, warnings });
      showWarnings(warnings);
      writeFileSync(`${output}.s`, assembly);
      assemble(assembly, output);
      process.stdout.write(`Built ./${output} (assembly in ${output}.s)\n`);
      break;
    }
    case 'asm':
      process.stdout.write(compile(source, { file: name, dir }));
      break;
    case 'help': {
      const wanted = rest[0];
      const { header, functions } = describe(source);
      if (header && !wanted) {
        const title = [header.name ?? name, header.version].filter(Boolean).join(' ');
        process.stdout.write(`${title}${header.author ? ` by ${header.author}` : ''}\n`);
        if (header.description) process.stdout.write(`${header.description}\n`);
        if (header.permissions) process.stdout.write(`Asks for: ${header.permissions.join(', ')}\n`);
        process.stdout.write('\n');
      }
      const list = functions.filter((f) => !wanted || f.name === wanted);
      if (list.length === 0) {
        process.stdout.write(wanted ? `No function "${wanted}" in ${name}.\n` : `No function in ${name}.\n`);
        break;
      }
      for (const f of list) process.stdout.write(`${f.signature}${f.description ? ` — ${f.description}` : ''}\n`);
      break;
    }
    default:
      process.stderr.write(`Unknown command "${command}".\n\n${HELP}`);
      process.exit(1);
  }
} catch (error) {
  if (error instanceof ParagraphError) {
    process.stderr.write(formatError(error, source, name) + '\n');
    process.exit(1);
  }
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
