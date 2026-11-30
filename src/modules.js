// Stage 2a (v0.12): files used with "use".
// Before the checker runs, every `use "math.parag"` is replaced by the definitions of that file:
//
//   math.parag                              main.parag, as the checker sees it
//   public define double_it with n …        define math.double_it with n …     (public)
//   define helper …                         define math.helper …               (not public)
//   public pi is always 3.14                math.pi is always 3.14             (public)
//
// Inside math.parag, the calls and constants are renamed too (helper() becomes math.helper()), so
// two files can use the same names. From main.parag, `math.double_it(4)` is a call to math.double_it,
// and the checker refuses math.helper because it is not public. `use double_it from "math.parag"`
// adds an alias: double_it(4) means math.double_it(4).
//
// Classes and choices of a used file are shared as they are, with their own names.
// The other instructions of a used file do not run: "use" takes what a file shares, "launch" runs it.
// Every node of a used file remembers its file (node.file), for the error messages.

import { readFileSync } from 'node:fs';
import { resolve, dirname, basename, relative, isAbsolute } from 'node:path';

import { tokenize, KEYWORDS, TYPES } from './lexer.js';
import { parse } from './parser.js';
import { ParagraphError } from './errors.js';

/** Calls `visit` on every node (object with a line) of a tree. */
function walk(node, visit) {
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit);
    return;
  }
  if (!node || typeof node !== 'object') return;
  if (typeof node.line === 'number') visit(node);
  for (const key of Object.keys(node)) {
    const child = node[key];
    if (child && typeof child === 'object') walk(child, visit);
  }
}

/**
 * Replaces the "use" of a program by the definitions of the used files.
 * @param {{ type: 'Program', body: any[] }} ast  the parsed main file (changed in place)
 * @param {{ dir: string, sources: Map<string, string> }} options
 *   dir: the folder of the main file; sources: filled with the text of each used file (for errors)
 */
export function linkModules(ast, options) {
  const loaded = new Map(); // absolute path → { prefix, defs, names: Map<name, { kind, exported }> }
  const modules = new Set();
  const aliases = new Map();
  const mainDir = options.dir;

  /** Reads, parses and links one used file (once), and gives what it shares. */
  function load(useNode, fromDir, chain) {
    const path = isAbsolute(useNode.path) ? useNode.path : resolve(fromDir, useNode.path);
    const where = { line: useNode.pathLine, column: useNode.pathColumn, file: useNode.file };
    if (chain.includes(path)) {
      const loop = [...chain.slice(chain.indexOf(path)), path].map((p) => basename(p)).join(' → ');
      throw new ParagraphError(`these files use each other in a loop: ${loop}`, where);
    }
    if (loaded.has(path)) return loaded.get(path);

    const prefix = basename(path).replace(/\.parag$/, '');
    if (!/^[a-z_][a-zA-Z0-9_]*$/.test(prefix) || KEYWORDS.has(prefix) || TYPES.has(prefix)) {
      throw new ParagraphError(`the name of a used file must be usable as a name, like "math.parag" (it becomes "math."), not "${basename(path)}"`, where);
    }
    let source;
    try {
      source = readFileSync(path, 'utf8');
    } catch {
      throw new ParagraphError(`cannot find "${useNode.path}"`, where);
    }
    const display = useNode.display ?? (relative(mainDir, path) || basename(path));
    options.sources.set(display, source);

    let tree;
    try {
      tree = parse(tokenize(source));
    } catch (error) {
      if (error instanceof ParagraphError && !error.file) {
        error.file = display;
        error.source = source;
      }
      throw error;
    }
    walk(tree, (node) => {
      if (!node.file) node.file = display;
    });

    // Its own "use" first (they may use other files).
    const own = link(tree, dirname(path), [...chain, path]);

    const functions = new Set();
    const constants = new Set();
    for (const node of tree.body) {
      if (node.type === 'Define' && !node.module) functions.add(node.name);
      if (node.type === 'Constant' && !node.module) constants.add(node.name);
    }
    const defs = tree.body.filter((node) => node.module || ['Define', 'Constant', 'ClassDef', 'ChoiceDef'].includes(node.type));
    // Rename the names of this file inside its own definitions; resolve its own aliases.
    for (const def of defs) {
      if (def.module) continue;
      walk(def, (node) => {
        if (node.type === 'Call') {
          if (functions.has(node.name)) node.name = `${prefix}.${node.name}`;
          else if (own.has(node.name)) node.name = own.get(node.name);
        } else if (node.type === 'Variable') {
          if (constants.has(node.name)) node.name = `${prefix}.${node.name}`;
          else if (own.has(node.name)) node.name = own.get(node.name);
        }
      });
    }
    const names = new Map();
    for (const def of defs) {
      if (def.module) continue;
      if (def.type === 'Define' || def.type === 'Constant') {
        names.set(def.name, { kind: def.type === 'Define' ? 'function' : 'constant', exported: Boolean(def.exported) });
        def.name = `${prefix}.${def.name}`;
      }
      def.module = prefix;
    }
    const result = { prefix, defs, names, merged: false };
    loaded.set(path, result);
    return result;
  }

  /** Links the "use" of one file; returns its aliases (use x from …). */
  function link(tree, dir, chain) {
    const own = new Map();
    const body = [];
    for (const node of tree.body) {
      if (node.type !== 'Use') {
        body.push(node);
        continue;
      }
      const used = load(node, dir, chain);
      modules.add(used.prefix);
      if (!used.merged) {
        used.merged = true;
        body.push(...used.defs);
      }
      for (const n of node.names) {
        const entry = used.names.get(n.name);
        if (!entry) throw new ParagraphError(`${used.prefix}.parag has no function or constant "${n.name}"`, n);
        if (!entry.exported) throw new ParagraphError(`"${n.name}" is not public in ${used.prefix}.parag: write "public" before it there to share it`, n);
        own.set(n.name, `${used.prefix}.${n.name}`);
      }
    }
    tree.body = body;
    return own;
  }

  const own = link(ast, mainDir, []);
  for (const [name, target] of own) aliases.set(name, target);

  // the standard library (v1.3): src/library/core.parag, used by every program, every public name aliased
  if (options.prelude) {
    const core = load({ path: options.prelude, names: [], pathLine: 1, pathColumn: 1, display: 'core.parag' }, mainDir, []);
    modules.add(core.prefix);
    if (!core.merged) {
      core.merged = true;
      ast.body = [...core.defs, ...ast.body];
    }
    for (const [name, entry] of core.names) {
      if (entry.exported && !aliases.has(name)) aliases.set(name, `${core.prefix}.${name}`);
    }
  }
  ast.modules = [...modules];
  ast.aliases = [...aliases];
  return ast;
}
