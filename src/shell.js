// The Paragraph shell (v0.18): type Paragraph, line by line.
//
//   > total = 0
//   > for_each n in [1, 2, 3]: total = total + n
//   > total
//   6
//
// Paragraph is compiled, so the shell keeps the lines accepted so far (the "session"). For each new piece,
// it compiles the whole session again, runs it, and shows only what is new. To give the same results each
// time, the random numbers start from the same seed, and the answers already given to "ask" are given again.
// A piece that does not compile, or stops on an error, is not kept.
//
// Commands start with ":": :help, :help name, :test "file.parag", :launch "file.parag", :session, :reset, :end_it.

import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, basename, dirname } from 'node:path';

import { tokenize } from './lexer.js';
import { parse } from './parser.js';
import { compile, assemble, run, launch, describe, ParagraphError, formatError } from './index.js';

const HELP = `Type Paragraph: an instruction, or a value to show it (total, p.name…).
A block (do … end, to_do … end, with : … close_class) can take several lines.
  :help name             what the function "name" does
  :test "file.parag"     run the tests of a file
  :launch "file.parag"   run a file
  :session               the lines kept so far
  :reset                 forget them
  :end_it                leave the shell (Ctrl+D too)`;

/** Does this text stop in the middle of a block (it needs more lines)? */
function unfinished(source) {
  try {
    parse(tokenize(source));
    return false;
  } catch (error) {
    if (!(error instanceof ParagraphError)) throw error;
    return /has no "(end|close_\w+)"|unclosed/.test(error.message);
  }
}

/** Does this text read as Paragraph instructions? */
function parses(source) {
  try {
    parse(tokenize(source));
    return true;
  } catch {
    return false;
  }
}

/**
 * Starts the shell. Resolves when it is left.
 * @param {{ input?: NodeJS.ReadableStream, output?: NodeJS.WritableStream, dir?: string, version?: string }} [options]
 */
export function startShell(options = {}) {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const dir = resolve(options.dir ?? process.cwd());
  const work = mkdtempSync(join(tmpdir(), 'paragraph-shell-'));
  const exe = join(work, 'session');
  const seed = String(1 + Math.floor(Math.random() * 1e9));
  const write = (text) => output.write(text);

  let session = [];        // the pieces kept so far
  let answers = [];        // what was typed for "ask" (and pause), given again on each run
  let shownOut = 0;        // bytes of output already shown
  let shownErr = 0;
  let pending = '';        // a block being typed
  let child = null;        // the program running now

  const rl = readline.createInterface({ input, output, terminal: Boolean(input.isTTY), prompt: '> ' });
  write(`Paragraph ${options.version ?? ''} shell. Type Paragraph, or :help.\n`.replace('  ', ' '));
  rl.prompt();

  /** Runs the session with one more piece; keeps it if all goes well. */
  function tryPiece(piece) {
    const source = [...session, piece].join('\n');
    // the errors give the line in the piece just typed, not in the whole session
    const offset = session.length ? session.join('\n').split('\n').length : 0;
    const local = (text) => text.replace(/Error at shell, line (\d+)/g, (_, n) => `Error at shell, line ${Math.max(1, Number(n) - offset)}`);
    let assembly;
    try {
      assembly = compile(source, { file: 'shell', dir });
    } catch (error) {
      if (!(error instanceof ParagraphError)) throw error;
      write(local(formatError(error, source, 'shell')) + '\n');
      return Promise.resolve();
    }
    assemble(assembly, exe);
    return new Promise((done) => {
      const before = answers.length;
      const out = [];
      const err = [];
      let outLength = 0;
      let errLength = 0;
      child = spawn(exe, [], { cwd: dir, env: { ...process.env, PG_RANDOM_SEED: seed } });
      for (const answer of answers) child.stdin.write(`${answer}\n`);
      // only what this piece adds is shown
      child.stdout.on('data', (data) => {
        out.push(data);
        const all = Buffer.concat(out);
        if (all.length > Math.max(shownOut, outLength)) output.write(all.subarray(Math.max(shownOut, outLength)));
        outLength = all.length;
      });
      child.stderr.on('data', (data) => {
        err.push(data);
        const all = Buffer.concat(err);
        if (all.length > Math.max(shownErr, errLength)) output.write(local(all.subarray(Math.max(shownErr, errLength)).toString()));
        errLength = all.length;
      });
      child.on('close', (code) => {
        child = null;
        if (code === 0) {
          session.push(piece);
          shownOut = Buffer.concat(out).length;
          shownErr = Buffer.concat(err).length;
        } else {
          answers = answers.slice(0, before); // this piece is forgotten, with what was typed for it
        }
        done();
      });
    });
  }

  function command(line) {
    const [name, ...rest] = line.trim().split(/\s+/);
    const arg = rest.join(' ').replace(/^"(.*)"$/, '$1');
    switch (name) {
      case ':help': {
        if (!arg) return write(`${HELP}\n`);
        const file = arg.endsWith('.parag') ? resolve(dir, arg) : null;
        const source = file ? readFileSync(file, 'utf8') : session.join('\n');
        const list = describe(source).functions.filter((f) => file || f.name === arg);
        if (list.length === 0) return write(`no function "${arg}" in the session\n`);
        for (const f of list) write(`${f.signature}${f.description ? ` — ${f.description}` : ''}\n`);
        return;
      }
      case ':test':
      case ':launch': {
        if (!arg) return write(`write the file after ${name}, like ${name} "math.parag"\n`);
        const file = resolve(dir, arg);
        let source;
        try {
          source = readFileSync(file, 'utf8');
        } catch {
          return write(`cannot read "${arg}"\n`);
        }
        try {
          if (name === ':test') {
            const result = run(source, { file: basename(file), dir: dirname(file), testMode: true, cwd: dir });
            write(result.stdout + result.stderr);
          } else {
            rl.pause();
            launch(source, { file: basename(file), dir: dirname(file) });
            rl.resume();
          }
        } catch (error) {
          if (!(error instanceof ParagraphError)) throw error;
          write(formatError(error, source, basename(file)) + '\n');
        }
        return;
      }
      case ':session':
        return write(session.length ? `${session.join('\n')}\n` : 'the session is empty\n');
      case ':reset':
        session = [];
        answers = [];
        shownOut = 0;
        shownErr = 0;
        return write('the session is empty\n');
      case ':resume':
        return write('nothing is paused\n');
      case ':end_it':
        rl.close();
        return;
      default:
        write(`unknown command "${name}" (:help lists them)\n`);
    }
  }

  let busy = Promise.resolve();
  rl.on('line', (line) => {
    // while a program runs, what is typed goes to it ("ask", "pause")
    if (child) {
      answers.push(line);
      child.stdin.write(`${line}\n`);
      return;
    }
    busy = busy.then(async () => {
      if (!pending && line.trim().startsWith(':')) {
        command(line);
      } else if (pending || line.trim()) {
        pending = pending ? `${pending}\n${line}` : line;
        const source = [...session, pending].join('\n');
        if (unfinished(source)) {
          rl.setPrompt('… ');
          rl.prompt();
          return;
        }
        let piece = pending;
        pending = '';
        // a value alone is shown: "total" means "show total"
        if (!piece.includes('\n') && !parses(piece) && parses(`show ${piece}`)) piece = `show ${piece}`;
        await tryPiece(piece);
      }
      rl.setPrompt('> ');
      if (!rl.closed) rl.prompt();
    });
  });

  return new Promise((done) => {
    rl.on('close', () => {
      busy.then(() => {
        if (child) child.kill();
        rmSync(work, { recursive: true, force: true });
        write('\n');
        done();
      });
    });
  });
}
