// Connects the stages, and turns the assembly into a native program.
//
//   source ──► tokenize ──► parse ──► link "use" ──► check ──► generate ──► assembly ──► clang ──► executable

import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { tokenize } from './lexer.js';
import { parse } from './parser.js';
import { linkModules } from './modules.js';
import { check, describeFunctions } from './checker.js';
import { generate } from './codegen.js';
import { ParagraphError } from './errors.js';
import { languageOf, frenchMessage } from './french.js';

export { ParagraphError, formatError } from './errors.js';

/** The command line of the compiler, used by "launch" inside a program to run another file. */
const CLI = fileURLToPath(new URL('../bin/paragraph.js', import.meta.url));
/** The standard library, written in Paragraph (v1.3). */
const PRELUDE = fileURLToPath(new URL('./library/core.parag', import.meta.url));

/**
 * Paragraph source → x86-64 assembly text.
 * @param {string} source
 * @param {{ file?: string, dir?: string, warnings?: string[], testMode?: boolean }} [options]
 *   dir: the folder of the file (for "use" and "launch"), the current folder by default
 */
export function compile(source, options = {}) {
  const dir = resolve(options.dir ?? process.cwd());
  const sources = new Map(); // text of the used files, for their error messages
  try {
    const ast = parse(tokenize(source));
    linkModules(ast, { dir, sources, prelude: PRELUDE });
    const exists = (path) => existsSync(resolve(dir, path));
    const { program, slots, functions, actions, globals, warnings, tests, classes, choices, tasks, watchedSlots, abilities } = check(ast, { file: options.file, exists });
    options.warnings?.push(...(languageOf(source) === 'fr' ? warnings.map(frenchMessage) : warnings));
    const children = [];
    const chain = options.chain ?? (options.file ? [resolve(dir, options.file)] : []);
    // launch "hello.parag": hello.parag is compiled now, and its assembly added to this one (v0.17)
    const compileChild = (path, node) => {
      const full = resolve(dir, path);
      if (chain.includes(full)) {
        throw new ParagraphError(`these programs launch each other in a loop: ${[...chain.slice(chain.indexOf(full)), full].map((p) => basename(p)).join(' → ')}`, node);
      }
      const prefix = `${options.prefix ?? ''}C${children.length + 1}_`;
      const childSource = readFileSync(full, 'utf8');
      try {
        children.push(compile(childSource, { file: basename(full), dir: dirname(full), prefix, chain: [...chain, full], warnings: options.warnings }));
      } catch (error) {
        if (error instanceof ParagraphError) {
          for (const e of [error, ...(error.others ?? [])]) {
            if (!e.file) {
              e.file = basename(full);
              e.source = childSource;
            }
          }
        }
        throw error;
      }
      return `_pg_${prefix}main`;
    };
    let assembly = generate(program, { ...options, french: languageOf(source) === 'fr', dir, nodePath: process.execPath, cliPath: CLI, compileChild, slots, functions, actions, globals, tests, classes, choices, tasks, watchedSlots, abilities });
    if (options.prefix) assembly = withPrefix(assembly, options.prefix);
    const all = [assembly, ...children].join('\n');
    return options.target === 'linux' && !options.prefix ? forLinux(all) : all;
  } catch (error) {
    if (error instanceof ParagraphError) {
      const french = languageOf(source) === 'fr';
      for (const e of [error, ...(error.others ?? [])]) {
        if (french && !e.french) {
          e.message = frenchMessage(e.message); // a French program: the words of Paragraph in French
          e.french = true;
        }
        if (e.file && e.source === undefined && sources.has(e.file)) e.source = sources.get(e.file);
      }
    }
    throw error;
  }
}

/**
 * The same assembly for Linux x86-64 (v0.17): the C functions have no "_" in front of their name and are
 * called through the PLT, main is "main", and the stack is marked as not executable.
 * Assembled with: cc -no-pie program.s paragraph_runtime.c -o program -lm
 */
function forLinux(assembly) {
  return assembly
    .split('\n')
    .map((line) => {
      if (line.trimStart().startsWith('.asciz')) return line;
      if (line === '.globl _main') return '.globl main';
      if (line === '_main:') return 'main:';
      return line.replace(/\bcall _(?!pg_C\d)(\w+)/, (_, name) => (name === 'setjmp' ? 'call _setjmp@PLT' : `call ${name}@PLT`));
    })
    .join('\n') + '\n.section .note.GNU-stack,"",@progbits\n';
}

/** The C runtime compiled with every program (also copied next to a Linux build). */
export const RUNTIME_PATH = fileURLToPath(new URL('./runtime/paragraph_runtime.c', import.meta.url));

/**
 * The assembly of a launched program, made distinct: its labels get a prefix (L_x → L_C1_x), and its
 * main becomes _pg_C1_main. The texts (.asciz) are left as they are.
 */
function withPrefix(assembly, prefix) {
  return assembly
    .split('\n')
    .map((line) => {
      if (line.trimStart().startsWith('.asciz')) return line;
      if (line === '.globl _main') return '';
      return line.replace(/\bL_/g, `L_${prefix}`).replace(/^_main:/, `_pg_${prefix}main:`);
    })
    .join('\n');
}

/**
 * The header ("bof") and the functions of a program, with their descriptions (for "paragraph help").
 * @param {string} source
 */
export function describe(source) {
  const ast = parse(tokenize(source));
  const bof = ast.body.find((node) => node.type === 'Bof');
  const header = {};
  for (const field of bof?.fields ?? []) {
    if (field.value.type === 'Text') header[field.name] = field.value.parts.filter((p) => typeof p === 'string').join('');
  }
  if (bof?.permissions.length) header.permissions = bof.permissions.map((p) => p.name);
  return { header: bof ? header : null, functions: describeFunctions(ast) };
}

/**
 * Assembly text → native executable, using clang.
 * @param {string} assembly
 * @param {string} outputPath
 */
export function assemble(assembly, outputPath) {
  const dir = mkdtempSync(join(tmpdir(), 'paragraph-'));
  try {
    const asmPath = join(dir, 'program.s');
    writeFileSync(asmPath, assembly);
    // The runtime (collections…) is written in C and compiled with every program.
    const runtimePath = fileURLToPath(new URL('./runtime/paragraph_runtime.c', import.meta.url));
    const result = spawnSync('clang', ['-arch', 'x86_64', '-O1', asmPath, runtimePath, '-o', outputPath], { encoding: 'utf8' });
    if (result.error) {
      throw new Error(`could not run clang: ${result.error.message}`);
    }
    if (result.status !== 0) {
      throw new Error(`clang failed:\n${result.stderr}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Compiles and runs a program in the terminal: it can read the keyboard ("ask") and show colors.
 * @param {{ file?: string, dir?: string, args?: string[] }} [options]  args: what the program finds in $args
 * @returns {number} the exit code of the program
 */
export function launch(source, options = {}) {
  const assembly = compile(source, options);
  const dir = mkdtempSync(join(tmpdir(), 'paragraph-run-'));
  try {
    const exe = join(dir, 'program');
    assemble(assembly, exe);
    return spawnSync(exe, options.args ?? [], { stdio: 'inherit' }).status ?? 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Compiles and runs a program, returning what it printed.
 * @param {string} source
 * @param {{ file?: string, dir?: string, args?: string[], input?: string, cwd?: string, env?: object }} [options]
 * @returns {{ stdout: string, stderr: string, status: number }}
 */
export function run(source, options = {}) {
  const assembly = compile(source, options);
  const dir = mkdtempSync(join(tmpdir(), 'paragraph-run-'));
  try {
    const exe = join(dir, 'program');
    assemble(assembly, exe);
    const result = spawnSync(exe, options.args ?? [], { encoding: 'utf8', input: options.input ?? '', cwd: options.cwd, env: options.env ? { ...process.env, ...options.env } : undefined });
    return { stdout: result.stdout, stderr: result.stderr, status: result.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
