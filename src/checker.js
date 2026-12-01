// Stage 2b: the checker (semantic analysis).
// The parser checks that sentences are well formed; the checker checks that they make sense:
//   - a variable is known before it is used, and surely has a value;
//   - a constant (`always`) never changes;
//   - a name is declared only once;
//   - a variable keeps its type: an int never receives a decimal;
//   - calculations, comparisons and conditions get values of the right type;
//   - functions are called with the right arguments, and give consistent results.
//
// It also decides where each value lives in memory (its "storage"), for the code generator:
//   { kind: 'frame', slot }    a case in the stack frame of the current function (or of main)
//   { kind: 'global', label }  a constant of the program, readable from every function
//   { kind: 'ref', slot }      a parameter written "&n": the case holds the ADDRESS of the variable
//
// Scopes (v0.6): the main program has its variables; each function only sees its parameters,
// its own variables, and the constants of the program. No hidden access to outside variables.
//
// Functions have untyped parameters. Each combination of argument types used in the program
// gives one "specialization": double_it(4) and double_it(2.5) are checked (and compiled) separately.
//
// Types: 'int', 'decimal', 'bool', 'text', 'letter', 'action' (made with to_do),
//   'array of T' and 'map of K to V' (v0.7),
//   the name of a class ('Person') or of a choice ('Color') (v0.9),
//   built-in objects (v0.10): 'List of T' and 'Set of T' (shared arrays), 'Document' (free data, like JSON),
//   and the values 'Date', 'Time', 'DateTime', 'Duration' (they never change: "=" is enough).
//   'File' and 'Folder' (v0.12): a path on the disk, shared with "has".
//
// The program and the system (v0.12): a program has no access to the system by default. Reading a file,
// the network or a "$" value needs "authorize files / network / system" somewhere in the program (checked
// here), and the permission must still be given when the line runs (checked by the runtime).
// Timers and reactions (v0.13): "every 1 seconds do … end" and "when count changes do … end" are checked
// like a block of the main program (they see its variables), which may run zero or many times. They are
// compiled as routines that use the frame of main. "unsafe" lets whole numbers wrap around instead of
// failing, and allows "@" on any variable and calculations on addresses.
// Arrays of arrays (v0.14): an item of an array (or a value of a map) can itself be an array or a map.
// Such items are compared by content (their "kind" is "desc:T", the description of their type), and
// "=" copies them in depth: a collection read from a variable, an item or a field is marked deepCopy.
// nothing and "can be" (v0.15): a union type is written "int or nothing", "int or text or nothing", or
// "anything". "T or nothing" is kept as a plain T, with a special value for nothing (a NaN no calculation
// makes, and no address can be). Other unions are "boxed": the address of { type, value }. A union value
// can be shown, compared with nothing, given, returned; to use it as a T, the program checks it first
// (if x != nothing, if x is int): inside, x has the narrower type ("narrowing", scope.narrow).
// Functions do not give "nothing" any more when they give no value: that is called "void" here.
// Abilities and polymorphism (v0.16): "this is ability Printable" lists functions; a class "can Printable".
// A Student (from Person) can go where a Person is expected, a Book (can Printable) where a Printable is.
// Field 0 of every object is the description of its class, so the program knows, while running, what an
// object really is: a call on a Person or a Printable is "dispatched" to the right version of the function
// (node.dispatch). "b = &a" links b to a; "lock x" freezes a variable or an object for a while.
// Wide numbers (v0.17): bigint, unsigned bigint and exact are true 64-bit integers in the program (an
// exact is a count of millionths). The other numbers are doubles (every int fits exactly in a double).
// Where a wide value meets a double, the checker marks the conversion: node.toWide (a double becomes a
// wide number: an int added to a list of bigint) or node.toDouble (a wide number used as a position, a
// duration…). Calculations between wide numbers are made with integer instructions, which see overflows.
// v1.0: the items of an array (or the values of a map) and the fields of a class can "be" several types.
// Inside a container type, such a union is written between parentheses: "array of (int or nothing)", so
// that "array of int or nothing" keeps meaning "an array, or nothing". "each x of t becomes …" makes a new array.
// Tasks (v1.4): "t has in_background to_do … end" makes a task, typed "Task" or "Task of T" (T: what its
// action gives). Tasks take turns: one runs until it waits (wait, wait until, wait for), then another one.
// "wait for t" waits for the end of t and gives its result.
// Mixed actions (v1.2): a value may hold actions made by different "to_do" (and functions): its type lists
// them, "action#1|action#3|function#triple". Every action value is a block whose word 0 is its number; a
// call through a mixed value finds the right version in a table (pg_callable_dispatch).
// "sorted of people by rule": a rule (an action or a function) gives the key of each item.
// Functions as values (v1.1): each "to_do" has its own type, "action#N", and a function named without
// parentheses has the type "function#name". A function that receives an action is specialized for it, so
// the call inside is a direct call. An action can have parameters and give values; it reads the variables
// around it as COPIES made when the action is made (its "environment": the hidden first argument).
// Files used with "use" are merged into the program before this stage (see modules.js): their functions
// are named "math.double_it", and only the "public" ones can be called from outside.
//
// Classes (v0.9): an object is shared with "has", never copied by "=". Its fields come in the order
// of the class (the fields of the parent class first). A method is checked like a function, with
// "my" as a hidden first parameter. There is no polymorphism yet: a Student is not a Person. An empty [] or {} has the type 'array of ?' / 'map of ? to ?':
//   it can only go where its type is already known (a declared variable, add … to …).
//   - a number written without a dot is an int, with a dot a decimal;
//   - + - * mod: int if both sides are int, otherwise decimal;
//   - / always gives a decimal (7 / 2 = 3.5);
//   - ^ gives an int only for int ^ (positive whole number written as is), like x ^ 2;
//   - < > <= >= ~ compare numbers; == != compare two numbers, two texts or two bools;
//   - and, or, not work on bools only. No hidden conversion: 0 is not false;
//   - text + text gives a text (a letter counts as a text of one character);
//   - inside "{…}", any value can be written: that conversion is explicit.
// An int can go into a decimal variable, a letter into a text; the opposite is an error.

import { ParagraphError } from './errors.js';

// Numbers (v0.11): whole types of fixed size, float (less precise), decimal, exact (millionths, for money).
const WHOLE = ['tinyint', 'smallint', 'int', 'bigint', 'unsigned tinyint', 'unsigned smallint', 'unsigned int', 'unsigned bigint'];
const isWhole = (type) => WHOLE.includes(type);
const isNumber = (type) => isWhole(type) || type === 'float' || type === 'decimal' || type === 'exact';
/** The number the runtime uses for each whole type (pg_check_whole). */
export const wholeCode = (type) => WHOLE.indexOf(type);
const WHOLE_RANGE = {
  tinyint: [-128, 127], smallint: [-32768, 32767], int: [-2147483648, 2147483647], bigint: [-(2 ** 63), 2 ** 63 - 1],
  'unsigned tinyint': [0, 255], 'unsigned smallint': [0, 65535], 'unsigned int': [0, 4294967295], 'unsigned bigint': [0, 2 ** 64 - 1],
};
const EXACT_SCALE = 1000000n;
/** The numbers kept as 64-bit integers (v0.17). */
const WIDE = ['bigint', 'unsigned bigint', 'exact'];
const isWide = (type) => WIDE.includes(type);
const BIG_RANGE = { bigint: [-(2n ** 63n), 2n ** 63n - 1n], 'unsigned bigint': [0n, 2n ** 64n - 1n] };
/** "19.99" → 19990000n (millionths), exactly, as a BigInt (or null with more than 6 digits after the dot). */
function exactBigFromText(raw) {
  const negative = raw.startsWith('-');
  const [whole, frac = ''] = raw.replace('-', '').split('.');
  if (frac.length > 6) return null;
  const value = BigInt(whole) * 1000000n + BigInt((frac + '000000').slice(0, 6));
  return negative ? -value : value;
}

/** "19.99" → 19990000 (millionths), computed exactly from the text of the number. */
function exactFromText(raw) {
  const negative = raw.startsWith('-');
  const [whole, frac = ''] = raw.replace('-', '').split('.');
  if (frac.length > 6) return null;
  const value = BigInt(whole) * EXACT_SCALE + BigInt((frac + '000000').slice(0, 6));
  return Number(negative ? -value : value);
}
/** The type of a calculation between two numbers (without exact, handled apart). */
function numberResult(a, b) {
  if (a === 'decimal' || b === 'decimal') return 'decimal';
  if (a === 'float' || b === 'float') return a === b || isWhole(a) || isWhole(b) ? 'float' : 'decimal';
  if (['bigint', 'unsigned bigint', 'unsigned int'].includes(a) || ['bigint', 'unsigned bigint', 'unsigned int'].includes(b)) return 'bigint';
  return 'int';
}
const isText = (type) => type === 'text' || type === 'letter';
/** An array, a List or a Set: a sequence of items. */
/** A union: "int or nothing", "int or text", "anything" (v0.15). */
/** The " or " that are not between parentheses: "int or nothing" yes, "array of (int or nothing)" no. */
function topLevelParts(type) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < type.length; i++) {
    if (type[i] === '(') depth++;
    else if (type[i] === ')') depth--;
    else if (depth === 0 && type.startsWith(' or ', i)) {
      parts.push(type.slice(start, i));
      start = i + 4;
      i += 3;
    }
  }
  parts.push(type.slice(start));
  return parts;
}
const isUnion = (type) => typeof type === 'string' && (type === 'anything' || topLevelParts(type).length > 1);
const plain = (type) => typeof type === 'string' && !isUnion(type);
const unionMembers = (type) => (type === 'anything' ? [] : topLevelParts(type));
/** "(int or nothing)" → "int or nothing" */
const unwrap = (type) => (type.startsWith('(') && type.endsWith(')') ? type.slice(1, -1) : type);
/** A union inside a container type goes between parentheses. */
const wrap = (type) => (isUnion(type) && type !== 'anything' ? `(${type})` : type);
/** "T or nothing": kept as a plain T (nothing is a special value). */
const isOptional = (type) => isUnion(type) && type !== 'anything' && unionMembers(type).length === 2 && unionMembers(type)[1] === 'nothing';
/** The other unions: the address of a box { type, value }. */
const isBoxed = (type) => isUnion(type) && !isOptional(type);
/** A union in order: the types sorted, "nothing" last; one member alone is not a union. */
function makeUnion(members) {
  const unique = [...new Set(members)];
  const types = unique.filter((m) => m !== 'nothing').sort();
  const all = unique.includes('nothing') ? [...types, 'nothing'] : types;
  return all.length === 1 ? all[0] : all.join(' or ');
}
/** An array, a List or a Set: a sequence of items. */
const isArray = (type) => plain(type) && /^(array|List|Set) of /.test(type);
const isPlainArray = (type) => plain(type) && type.startsWith('array of ');
const isList = (type) => plain(type) && type.startsWith('List of ');
const isSet = (type) => plain(type) && type.startsWith('Set of ');
const isMap = (type) => plain(type) && type.startsWith('map of ');
/** Values copied by "=" (a List, a Set, a Document or an object is shared with "has"). */
const isCollection = (type) => isPlainArray(type) || isMap(type);
const MOMENTS = ['Date', 'Time', 'DateTime'];
const isMoment = (type) => MOMENTS.includes(type);
const BUILT_IN = ['List', 'Set', 'Document', 'Date', 'Time', 'DateTime', 'Duration', 'File', 'Folder'];
const isPath = (type) => type === 'File' || type === 'Folder';
const isTask = (type) => type === 'Timer' || type === 'Reaction';
/** A task made by in_background (v1.4): "Task", or "Task of int". */
const isJob = (type) => typeof type === 'string' && (type === 'Task' || type.startsWith('Task of '));

/** Edit distance between two names, for "did you mean …?". */
function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const saved = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = saved;
    }
  }
  return row[b.length];
}

/** " (did you mean "name"?)" when a known name is close to the one written, else "". */
function didYouMean(name, candidates) {
  let best = null;
  let bestDistance = Infinity;
  for (const c of candidates) {
    if (c.startsWith('#') || c === name) continue;
    const d = distance(name.toLowerCase(), c.toLowerCase());
    if (d < bestDistance) {
      best = c;
      bestDistance = d;
    }
  }
  if (name.length < 3) return ''; // "y" is close to every short name
  return best && bestDistance <= Math.max(1, Math.round(name.length / 3)) ? ` (did you mean "${best}"?)` : '';
}
/** The permissions a program can ask for, and their bit for the runtime. */
export const PERMISSIONS = { files: 1, network: 2, system: 4 };
const containerOf = (type) => type.slice(0, type.indexOf(' of '));
const isSimple = (type) => isNumber(type) || ['bool', 'text', 'letter'].includes(type);
const elementOf = (type) => unwrap(type.slice(type.indexOf(' of ') + 4));
const mapParts = (type) => {
  const rest = type.slice('map of '.length);
  const cut = rest.indexOf(' to '); // the key is a simple type: the first " to " ends it
  return { key: rest.slice(0, cut), value: unwrap(rest.slice(cut + 4)) };
};
const article = (type) => (isUnion(type) && type !== 'anything' ? `${article(unionMembers(type)[0])} or ${unionMembers(type).slice(1).join(' or ')}`
  : type === 'anything' ? 'anything' : type === 'nothing' ? 'nothing' : type === 'int' ? 'an int' : isCallable(type) ? (type.startsWith('function#') ? `the function ${type.slice(9)}` : 'an action') : type === 'address' ? 'an address'
  : isPlainArray(type) ? `an ${type}` : /^[AEIOUaeiou]/.test(type) ? `an ${type}` : `a ${type}`);

/** The code the runtime uses to compare and show items: 0 number, 1 text, 2 letter, 3 bool. */
export const kindOf = (type) => ({ text: 1, letter: 2, bool: 3 })[type] ?? (/^[A-Z]/.test(type) ? 4 : 0);

/** The common type of two values that must go in the same place, or null. */
/** An action (to_do, v1.1) or a function used as a value. */
const isCallable = (type) => typeof type === 'string' && (type === 'action' || type.startsWith('action#') || type.startsWith('function#'));
/** The actions a callable type can hold: "action#1|function#triple" → ["action#1", "function#triple"]. */
const callableMembers = (type) => type.split('|');
/** Several kinds of actions together (a list of actions written separately). */
const mixCallables = (a, b) => [...new Set([...callableMembers(a), ...callableMembers(b)])].sort().join('|');

/** Set by check(): the common type of two classes or abilities (Student and Teacher → Person), or null. */
let commonObjectType = null;

function unify(a, b) {
  if (a === b) return a;
  if (isCallable(a) && isCallable(b)) return mixCallables(a, b);
  if (commonObjectType) {
    const common = commonObjectType(a, b);
    if (common) return common;
  }
  // return 5 / return nothing: "int or nothing"
  if (a === 'nothing' && plain(b) && b !== 'void') return makeUnion([b, 'nothing']);
  if (b === 'nothing' && plain(a) && a !== 'void') return makeUnion([a, 'nothing']);
  if (isOptional(a) && (b === unionMembers(a)[0] || b === 'nothing')) return a;
  if (isOptional(b) && (a === unionMembers(b)[0] || a === 'nothing')) return b;
  if (isUnion(a) || isUnion(b)) return null;
  if (isNumber(a) && isNumber(b)) {
    if (a === 'exact' || b === 'exact') return isWhole(a) || isWhole(b) ? 'exact' : null;
    return numberResult(a, b);
  }
  if (isText(a) && isText(b)) return 'text';
  if (isArray(a) && isArray(b)) {
    if (containerOf(a) !== containerOf(b)) return null;
    if (elementOf(a) === '?') return b;
    if (elementOf(b) === '?') return a;
    const item = unify(elementOf(a), elementOf(b));
    return item ? `${containerOf(a)} of ${wrap(item)}` : null;
  }
  if (isMap(a) && isMap(b)) {
    if (a === 'map of ? to ?') return b;
    if (b === 'map of ? to ?') return a;
  }
  return null;
}

/**
 * @param {{ type: 'Program', body: any[] }} program
 * @returns {{ program, slots: number, symbols: Map, functions: any[], actions: any[], globals: any[], warnings: string[] }}
 */
export function check(program, options = {}) {
  const fail = (message, node) => {
    throw new ParagraphError(message, { line: node.line, column: node.column, file: node.file });
  };

  const warnings = [];
  const globals = [];             // constants of the main program: { name, label }
  const globalByName = new Map(); // name → symbol
  const specializations = [];     // every function version to compile
  const actions = [];             // every to_do to compile
  const functions = new Map();    // name → { node, specs: Map<key, spec>, used }
  const tests = [];               // the "test" blocks, compiled only by "paragraph test"
  const classes = new Map();      // name → { node, parent, fields: [{ name, type, defaultValue, visibility, index, owner }], methods: Map }
  const choices = new Map();      // name → { node, values }

  const isClass = (type) => classes.has(type);
  const abilities = new Map();    // name → { node, methods: Map<name, { name, params }> }
  const isAbility = (type) => abilities.has(type);
  /** An object type: a class or an ability. */
  const isObjectType = (type) => isClass(type) || isAbility(type);
  /** The class and its parents: Student, Person. */
  const ancestors = (name) => {
    const out = [];
    for (let c = name; c && classes.has(c); c = classes.get(c).parent) out.push(c);
    return out;
  };
  /** What a class can do, with what its parents can do. */
  const abilitiesOf = (name) => ancestors(name).flatMap((c) => (classes.get(c).node.abilities ?? []).map((a) => a.name));
  /** Can a value of type `sub` go where `sup` is expected? */
  const subtype = (sub, sup) => sub === sup || (isClass(sub) && (isClass(sup) ? ancestors(sub).includes(sup) : isAbility(sup) && abilitiesOf(sub).includes(sup)));
  /** The classes whose objects can be found in a value of type `type`. */
  const concreteSubtypes = (type) => [...classes.keys()].filter((c) => subtype(c, type));
  commonObjectType = (a, b) => {
    if (!isObjectType(a) || !isObjectType(b)) return null;
    if (subtype(a, b)) return b;
    if (subtype(b, a)) return a;
    if (isClass(a) && isClass(b)) {
      const common = ancestors(a).find((c) => ancestors(b).includes(c));
      if (common) return common;
    }
    for (const ability of abilities.keys()) if (subtype(a, ability) && subtype(b, ability)) return ability;
    return null;
  };
  const isChoice = (type) => choices.has(type);
  /** What can go in an array or as the value of a map. */
  const isItem = (type) => isCallable(type) || (isUnion(type) && (type === 'anything' || unionMembers(type).every((m) => m === 'nothing' || isItem(m)))) || isSimple(type) || isObjectType(type) || isChoice(type) || isMoment(type) || type === 'Duration' || type === 'Document' || isPath(type) || isPlainArray(type) || isMap(type);
  /** Shared with "has": objects of classes, Lists, Sets, Documents, Files and Folders. */
  const isShared = (type) => isJob(type) || isObjectType(type) || isList(type) || isSet(type) || type === 'Document' || isPath(type) || isTask(type);
  /** The runtime "kind" used to compare items: choices are numbers, objects are compared by identity, paths as texts. */
  const kindFor = (type) => (isUnion(type) || isArray(type) || isMap(type) ? `desc:${type}` : isCallable(type) || isJob(type) ? 4 : type === 'bigint' ? 5 : type === 'unsigned bigint' ? 6 : type === 'exact' ? 7 : isObjectType(type) ? 4 : isPath(type) ? 1 : isChoice(type) || isMoment(type) ? 0 : kindOf(type));
  /** A collection read from somewhere (a variable, an item, a field): "=" must copy it. */
  const readsCollection = (node) => isCollection(node.valueType ?? '') && ['Variable', 'Index', 'Field'].includes(node.type);
  /** Marks a value that goes into a collection, so that it is copied ([a, b], add a to t, t[1] = a). */
  const copyInto = (node) => {
    if (readsCollection(node)) node.deepCopy = true;
  };

  // ---------- the system (v0.12) ----------
  const granted = new Set();      // permissions given somewhere in the program (authorize, bof)
  const needed = [];              // { permission, node, what }: every place that needs one
  const modules = new Set(program.modules ?? []);   // prefixes of the files used with "use"
  const aliases = new Map(program.aliases ?? []);   // use double_it from "math.parag": double_it → math.double_it
  const moduleConstants = new Map();                // math.pi → { exported, file }
  let header = null;                                // what the "bof" says

  // ---------- wide numbers (v0.17) ----------

  /** A wide number used where an ordinary number is expected (a position, a duration…). */
  function plainNumber(node) {
    if (isWide(node.valueType)) node.toDouble = true;
  }

  /** The value of `node` goes where `target` is expected: a double may become wide, or the opposite. */
  function coerce(node, target) {
    if (node && typeof node === 'object' && isBoxed(target) && !isUnion(node.valueType ?? '') && node.valueType !== 'nothing') {
      const member = target === 'anything' ? node.valueType : unionMembers(target).find((m) => m === node.valueType || unify(m, node.valueType) === m);
      if (member) {
        if (isNumber(member)) coerce(node, member);
        node.boxAs = member; // the value goes into a box that remembers its type
      }
      return;
    }
    if (!node || typeof node !== 'object' || !isNumber(target) || !isNumber(node.valueType) || node.valueType === target) {
      if (node && isArray(target) && node.type === 'ArrayLiteral') node.items.forEach((item) => coerce(item, elementOf(target)));
      if (node && isMap(target) && node.type === 'MapLiteral') {
        for (const e of node.entries) {
          coerce(e.key, mapParts(target).key);
          coerce(e.value, mapParts(target).value);
        }
      }
      return;
    }
    if (target === 'exact' && node.type === 'Number' && node.isDecimal) {
      const scaled = exactBigFromText(node.raw);
      if (scaled === null) fail(`an exact number has at most 6 digits after the dot, found ${node.raw}`, node);
      Object.assign(node, { value: Number(scaled), isDecimal: false, exactScaled: true, valueType: 'exact', wideValue: scaled.toString() });
      return;
    }
    if (isWide(target) && !isWide(node.valueType)) {
      if (!isWhole(node.valueType)) fail(`${article(node.valueType)} cannot go where ${article(target)} is expected: convert it with "as ${target}"`, node);
      node.toWide = target;
    } else if (!isWide(target) && isWide(node.valueType)) {
      node.toDouble = true;
    } else if (isWide(target) && isWide(node.valueType)) {
      node.wideTo = target; // bigint ↔ unsigned bigint ↔ exact
    }
  }

  // ---------- nothing and unions (v0.15) ----------
  const neverNarrowed = new Set(); // variables changed by a "when" or an "every": they can change at any time

  /** The names given a value somewhere inside a piece of program (to forget what we knew about them). */
  function assignedNames(tree) {
    const names = new Set();
    const seen = new WeakSet(); // a checked tree can loop (a call inside the function it calls): visit each node once
    const visit = (node) => {
      if (!node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) return node.forEach(visit);
      if (['Assign', 'HasAssign', 'Constant'].includes(node.type)) names.add(node.name);
      if (node.type === 'MultiAssign') node.names.forEach((n) => names.add(n));
      if (node.type === 'Take') node.names.forEach((n) => names.add(n.name));
      if (node.type === 'Declare') node.declarations.forEach((d) => names.add(d.name));
      if (['Round', 'Convert', 'Shuffle'].includes(node.type) && node.target) names.add(node.target.name);
      if (node.type === 'Swap') [node.a, node.b].forEach((x) => x.type === 'Variable' && names.add(x.name));
      if (node.args) node.args.forEach((a) => a.byRef && a.value?.name && names.add(a.value.name));
      for (const key of Object.keys(node)) if (key !== 'type' && node[key] && typeof node[key] === 'object') visit(node[key]);
    };
    visit(tree);
    return names;
  }

  /** What a condition tells about union variables: { yes, no } (maps name → narrower type). */
  function factsOf(cond) {
    const none = { yes: new Map(), no: new Map() };
    if (!cond || typeof cond !== 'object') return none;
    const unionOf = (node) => {
      if (node?.type !== 'Variable') return null;
      const symbol = lookup(node.name);
      return symbol && isUnion(symbol.type) && !neverNarrowed.has(node.name) ? symbol.type : null;
    };
    // p is Student, t can Printable: an object narrowed to what it really is
    if ((cond.type === 'TypeTest' || cond.type === 'AbilityTest') && cond.operand?.type === 'Variable') {
      const symbol = lookup(cond.operand.name);
      const to = cond.type === 'TypeTest' ? cond.testType : cond.ability;
      if (symbol && isObjectType(symbol.type) && isObjectType(to) && subtype(to, symbol.type) === true && !neverNarrowed.has(cond.operand.name)) {
        return { yes: new Map([[cond.operand.name, to]]), no: new Map() };
      }
      if (symbol && isObjectType(symbol.type) && isAbility(to) && !neverNarrowed.has(cond.operand.name)) {
        return { yes: new Map([[cond.operand.name, to]]), no: new Map() };
      }
    }
    const fact = (name, type, yesType, noType) => {
      const out = { yes: new Map(), no: new Map() };
      const fits = (t) => t && (!isBoxed(type) || !isUnion(t)); // a boxed variable narrows to one type only
      if (fits(yesType)) out.yes.set(name, yesType);
      if (fits(noType)) out.no.set(name, noType);
      return out;
    };
    if (cond.type === 'Binary' && (cond.operator === '==' || cond.operator === '!=')) {
      const [v, other] = cond.left.type === 'Nothing' ? [cond.right, cond.left] : [cond.left, cond.right];
      const type = unionOf(v);
      if (!type || other.type !== 'Nothing') return none;
      const rest = type === 'anything' ? null : makeUnion(unionMembers(type).filter((m) => m !== 'nothing'));
      const f = fact(v.name, type, rest, 'nothing'); // facts of "!= nothing"
      return cond.operator === '!=' ? f : { yes: f.no, no: f.yes };
    }
    if (cond.type === 'TypeTest') {
      const type = unionOf(cond.operand);
      if (!type) return none;
      if (cond.testType === 'nothing') {
        const rest = type === 'anything' ? null : makeUnion(unionMembers(type).filter((m) => m !== 'nothing'));
        return fact(cond.operand.name, type, 'nothing', rest);
      }
      const rest = type === 'anything' ? null : makeUnion(unionMembers(type).filter((m) => m !== cond.testType));
      return fact(cond.operand.name, type, cond.testType, rest);
    }
    if (cond.type === 'Unary' && cond.operator === 'not') {
      const f = factsOf(cond.operand);
      return { yes: f.no, no: f.yes };
    }
    if (cond.type === 'Binary' && cond.operator === 'and') {
      const a = factsOf(cond.left);
      const b = factsOf(cond.right);
      return { yes: new Map([...a.yes, ...b.yes]), no: new Map() };
    }
    if (cond.type === 'Binary' && cond.operator === 'or') {
      const a = factsOf(cond.left);
      const b = factsOf(cond.right);
      return { yes: new Map(), no: new Map([...a.no, ...b.no]) };
    }
    return none;
  }

  /** Runs `check` knowing `facts`; afterwards, what was known before stays, except for what `tree` changes. */
  function narrowed(facts, tree, check) {
    const saved = new Map(scope.narrow);
    for (const [name, type] of facts) scope.narrow.set(name, type);
    try {
      check();
    } finally {
      scope.narrow = saved;
      for (const name of assignedNames(tree)) scope.narrow.delete(name);
    }
  }

  /** Does this block always leave (return, quit, oops, end_here, skip)? */
  const alwaysLeaves = (body) => ['Return', 'Quit', 'Oops', 'EndHere', 'Skip'].includes(body.at(-1)?.type);

  /** The union type as written by "can be": checked and put in order. */
  function checkUnionType(type, node) {
    if (type === 'anything') return type;
    const members = unionMembers(type);
    for (const m of members) if (m !== 'nothing') checkDeclaredType(m, node);
    if (new Set(members).size !== members.length) fail(`"${type}" lists the same type twice`, node);
    if (members.filter(isNumber).length > 1) fail(`a "can be" has one type of number at most (int or decimal: write decimal)`, node);
    return makeUnion(members);
  }

  // ---------- timers and reactions (v0.13) ----------
  const tasks = [];               // every "when" and "every", compiled as routines on the frame of main
  const watchedSlots = new Set(); // the cases of main watched by a "when … changes"

  /** when count changes do … end / every 1 seconds do … end */
  function backgroundTask(node) {
    const word = node.type === 'When' ? 'when' : 'every';
    if (scope !== mainScope) fail(`"${word}" is written in the main program, not inside a function or an action`, node);
    if (scope.inBackground) fail(`"${word}" cannot be written inside another "when" or "every"`, node);
    if (node.type === 'When') {
      const name = node.target.name;
      const symbol = mainScope.symbols.get(name);
      if (!symbol) fail(`unknown variable "${name}"${didYouMean(name, [...mainScope.symbols.keys()])}: give it a value before watching it`, node.target);
      if (symbol.kind === 'constant') fail(`"${name}" is a constant: it never changes`, node.target);
      if (symbol.kind !== 'variable') fail(`"${name}" cannot be watched`, node.target);
      if (!scope.assigned.has(name)) fail(`"${name}" has no value yet: give it one before watching it`, node.target);
      node.slot = symbol.slot;
      node.watchKind = isText(symbol.type) ? 1 : isNumber(symbol.type) || ['bool'].includes(symbol.type) || isChoice(symbol.type) || isMoment(symbol.type) ? 0 : 2;
      watchedSlots.add(symbol.slot);
    } else {
      const type = value(node.interval);
      if (type !== 'Duration') fail(`"every" needs a duration, like "every 1 seconds", found ${article(type)}`, node.interval);
    }
    // The body runs later, zero or many times: like a loop, but "end_here", "skip" and "retry" do not reach outside.
    const known = new Set(scope.symbols.keys());
    const before = new Set(scope.assigned);
    const saved = { loopDepth: scope.loopDepth, wrongStack: scope.wrongStack };
    scope.loopDepth = 0;
    scope.wrongStack = [];
    scope.blockDepth++;
    scope.inBackground = true;
    const savedNarrow = scope.narrow;
    for (const name of assignedNames(node.body)) neverNarrowed.add(name); // they can change at any time
    scope.narrow = new Map();
    try {
      node.body.forEach(statement);
    } finally {
      scope.narrow = savedNarrow;
      for (const name of neverNarrowed) scope.narrow.delete(name);
      scope.inBackground = false;
      scope.blockDepth--;
      Object.assign(scope, saved);
    }
    const where = `the "${word}" at line ${node.line}`;
    for (const name of scope.assigned) {
      if (!before.has(name) && !scope.onlyInside.has(name)) scope.onlyInside.set(name, where);
    }
    scope.assigned = before;
    forgetCreated(known);
    node.label = `L_task_${tasks.length}`;
    tasks.push(node);
    node.valueType = node.type === 'When' ? 'Reaction' : 'Timer';
    return node.valueType;
  }

  /** This node touches the system: remember it (compile time), and mark it for the runtime check. */
  function needs(permission, node, what) {
    needed.push({ permission, node, what });
    node.permission = PERMISSIONS[permission];
  }

  /** A name used from another file: math.double_it must be "public". */
  function checkExported(entry, name, node) {
    if (!entry.exported) {
      const [mod, member] = name.split('.');
      fail(`"${member}" is not public in ${mod}.parag: write "public" before it there to share it`, node);
    }
  }

  function createScope(kind, name) {
    return {
      kind,                     // 'main' | 'function' | 'action'
      name,
      symbols: new Map(),
      assigned: new Set(),      // names that surely have a value here
      onlyInside: new Map(),    // name → where it got a value only conditionally
      loopDepth: 0,
      wrongStack: [],           // the try_it whose if_wrong we are in (for retry)
      blockDepth: 0,            // inside how many if / loops / try_it (convert is only allowed at 0)
      slotCount: 0,
      hiddenCount: 0,
      returnTypes: null,        // function: types given by "return" so far
      self: null,               // inside a method: { type, storage } of "my"
      itClass: null,            // inside a "where" on objects: the class of "it"
      narrow: new Map(),        // union variables known to have a narrower type here (v0.15)
      inBackground: false,      // inside the body of a "when" or an "every"
      unsafe: 0,                // inside how many "unsafe" blocks
      returnLine: 0,
      spec: null,
    };
  }

  // the names written after "lock": their stores are checked while the program runs (v0.16)
  const lockNames = new Set();
  (function findLocks(node) {
    if (Array.isArray(node)) return node.forEach(findLocks);
    if (!node || typeof node !== 'object') return;
    if ((node.type === 'Lock' || node.type === 'Unlock') && node.target) lockNames.add(node.target.name);
    for (const key of Object.keys(node)) if (node[key] && typeof node[key] === 'object') findLocks(node[key]);
  })(program.body);
  program.hasLocks = lockNames.size > 0;

  const mainScope = createScope('main', 'the program');
  let scope = mainScope;

  // ---------- names ----------

  /** A percentage: 20%, or a constant made of one (TAX is always 20%). */
  function isPercent(node) {
    return node.type === 'Percent' || (node.type === 'Variable' && lookup(node.name)?.percent === true);
  }

  /**
   * Is this name a variable of the main program, seen from a function of the same file? (A function of a
   * file used with "use" does not know the variables of the program: it can have its own with the same names.)
   */
  function seesProgram(name) {
    return scope !== mainScope && !scope.otherFile && mainScope.symbols.has(name);
  }

  function lookup(name) {
    return scope.symbols.get(name) ?? globalByName.get(name);
  }

  function define(name, kind, type, node, { inferred, storage }) {
    const existing = lookup(name);
    if (existing) {
      const how = existing.kind === 'constant' ? 'a constant'
        : existing.kind === 'parameter' ? 'a parameter'
        : existing.inferred ? 'a variable' : 'declared';
      fail(`"${name}" already exists (${how}, line ${existing.line}), it cannot be declared again`, node);
    }
    if (functions.has(name)) fail(`"${name}" is already the name of a function (line ${functions.get(name).node.line})`, node);
    let place = storage;
    if (!place) {
      if (kind === 'constant' && scope === mainScope) {
        const label = `L_global_${globals.length}`;
        globals.push({ name, label });
        place = { kind: 'global', label };
      } else {
        place = { kind: 'frame', slot: scope.slotCount++ };
      }
    }
    if (lockNames.has(name) && place.kind !== 'ref') place.lockable = true; // "lock name" somewhere: check its stores
    const symbol = { kind, type, storage: place, slot: place.slot, line: node.line, column: node.column, inferred };
    if (place.kind === 'global') globalByName.set(name, symbol);
    else scope.symbols.set(name, symbol);
    return symbol;
  }

  /**
   * After a for_each (v1.5): its counter is free again, the name can be used for something else.
   * Its case stays reserved, under a hidden name.
   */
  function releaseCounter(name) {
    const symbol = scope.symbols.get(name);
    if (symbol?.kind !== 'counter') return;
    scope.symbols.delete(name);
    scope.symbols.set(`#hidden${scope.hiddenCount++}`, { ...symbol, kind: 'hidden' });
    scope.assigned.delete(name);
  }

  /**
   * Variables live in their block (v1.5): at the end of a block, the variables created inside it are
   * forgotten, except those that surely have a value after it (given one in every case of an if … else).
   * Their cases stay reserved, under hidden names.
   */
  function forgetCreated(known, keep = scope.assigned) {
    for (const name of [...scope.symbols.keys()]) {
      if (known.has(name) || name.startsWith('#') || keep.has(name)) continue;
      const symbol = scope.symbols.get(name);
      scope.symbols.delete(name);
      scope.symbols.set(`#hidden${scope.hiddenCount++}`, { ...symbol, kind: 'hidden' });
    }
  }

  /** Reserves a case that no Paragraph name can reach (loop counters, limits…). */
  function hiddenSlot() {
    const slot = scope.slotCount++;
    scope.symbols.set(`#hidden${scope.hiddenCount++}`, {
      kind: 'hidden', type: 'decimal', storage: { kind: 'frame', slot }, slot, line: 0, column: 0,
    });
    return slot;
  }

  /**
   * Can a value of `valueType` go into `symbol`? For numbers, it also prepares what the generated code
   * must do when storing (node.store): check that a whole number fits, round to a float, count in millionths.
   */
  function checkFits(name, symbol, valueType, node) {
    const target = symbol.type;
    if (isUnion(target)) {
      if (valueType === target || valueType === 'nothing') {
        if (valueType === 'nothing' && target !== 'anything' && !unionMembers(target).includes('nothing')) fail(`"${name}" can be ${article(target)}, not nothing`, node);
        return;
      }
      if (isUnion(valueType)) fail(`"${name}" can be ${article(target)}: it cannot receive a value that can be ${article(valueType)}`, node);
      if (isCallable(valueType) || valueType === 'void') fail(`"${name}" cannot receive ${article(valueType)}`, node);
      if (target === 'anything') {
        if (node && typeof node === 'object') node.store = { box: valueType };
        return;
      }
      const member = unionMembers(target).find((m) => m === valueType
        || (m === 'decimal' && isNumber(valueType) && valueType !== 'exact')
        || (m === 'text' && valueType === 'letter')
        || (isWhole(m) && isWhole(valueType) && unify(m, valueType) === m)
        || (m === 'exact' && isWhole(valueType))
        || ((isArray(m) || isMap(m)) && unify(m, valueType) === m));
      if (!member) fail(`"${name}" can be ${article(target)}, not ${article(valueType)}`, node);
      if (node && typeof node === 'object') coerce(node, member); // an int into "bigint or nothing"
      if (isBoxed(target) && node && typeof node === 'object') node.store = { box: member };
      return;
    }
    if (isUnion(valueType) || valueType === 'nothing') {
      const origin = symbol.inferred ? ` (from its first value, line ${symbol.line})` : '';
      if (valueType === 'nothing') fail(`"${name}" is ${target}${origin}, it cannot be nothing: declare it with "can be", like "${name} can be ${target} or nothing"`, node);
      fail(`"${name}" is ${target}${origin}, but this value can be ${article(valueType)}: check it first`, node);
    }
    if (isNumber(target) && isNumber(valueType) && node && typeof node === 'object') {
      const literal = node.type === 'Number' || (node.type === 'Unary' && node.operator === '-' && node.operand.type === 'Number');
      const raw = node.type === 'Number' ? node.raw : literal ? `-${node.operand.raw}` : null;
      if (target === 'exact') {
        if (valueType === 'exact') return;
        if (literal) {
          const scaled = exactBigFromText(raw);
          if (scaled === null) fail(`an exact number has at most 6 digits after the dot, found ${raw}`, node);
          Object.assign(node, { type: 'Number', value: Number(scaled), isDecimal: false, exactScaled: true, valueType: 'exact', wideValue: scaled.toString() });
          delete node.operator;
          delete node.operand;
          return;
        }
        if (isWhole(valueType)) {
          node.store = isWide(valueType) ? { wideTo: 'exact' } : { toWide: 'exact' };
          return;
        }
        fail(`"${name}" is exact: a ${valueType} must be converted first, with "as exact"`, node);
      }
      if (valueType === 'exact') fail(`"${name}" is ${target}: an exact number must be converted first, with "as ${target}"`, node);
      if (isWhole(target)) {
        if (!isWhole(valueType)) {
          const origin = symbol.inferred ? ` (from its first value, line ${symbol.line})` : '';
          fail(`"${name}" is ${target}${origin}, it cannot receive ${article(valueType)}`, node);
        }
        if (literal) {
          const big = BigInt(raw);
          const [lo, hi] = isWide(target) ? BIG_RANGE[target] : WHOLE_RANGE[target].map(BigInt);
          if (big < lo || big > hi) {
            if (!scope.unsafe || isWide(target)) fail(`${raw} does not fit in ${article(target)} (${lo} to ${hi})`, node);
            node.store = { check: wholeCode(target), wrap: true }; // unsafe: it wraps around
            return;
          }
          if (isWide(target)) {
            // written as is: kept exactly
            Object.assign(node, { type: 'Number', value: Number(big), raw, isDecimal: false, valueType: target, wideValue: big.toString() });
            delete node.operator;
            delete node.operand;
          }
          return;
        }
        if (isWide(target)) {
          if (valueType === target) return;
          node.store = isWide(valueType) ? { wideTo: target } : { toWide: target };
          return;
        }
        if (isWide(valueType)) {
          node.store = { fromWide: valueType, check: wholeCode(target), wrap: scope.unsafe > 0 };
          return;
        }
        if (valueType === target && node.type === 'Variable') return;
        if (target === 'int' && valueType === 'int' && !['Binary', 'Unary', 'Factorial', 'Call', 'MethodCall'].includes(node.type)) return;
        node.store = { check: wholeCode(target), wrap: scope.unsafe > 0 };
        return;
      }
      if (target === 'float') {
        if (valueType !== 'float') node.store = { toFloat: true, fromWide: isWide(valueType) ? valueType : undefined };
        return;
      }
      if (target === 'decimal') {
        if (isWide(valueType)) node.store = { fromWide: valueType };
        return; // every whole number and float is also a decimal
      }
    }
    if (symbol.type === valueType) return;
    if (isCallable(symbol.type) && isCallable(valueType)) {
      if (callableMembers(valueType).every((m) => callableMembers(symbol.type).includes(m))) return;
      fail(`"${name}" holds other actions (line ${symbol.line}): it cannot receive this one here`, node);
    }
    if (isObjectType(symbol.type) && isObjectType(valueType) && subtype(valueType, symbol.type)) return; // a Student is a Person
    if (symbol.type === 'decimal' && valueType === 'int') return; // 2 is also 2.0
    if (symbol.type === 'text' && valueType === 'letter') return; // 'a' is also "a"
    // [1.5, 2] into an array of exact, {9007199254740993: "x"} into a map of bigint: each item takes the type
    if (node && typeof node === 'object' && ((node.type === 'ArrayLiteral' && isArray(symbol.type)) || (node.type === 'MapLiteral' && isMap(symbol.type)))) {
      const fits = (t, n) => unify(t, n.valueType) === t || (t === 'exact' && n.type === 'Number' && n.isDecimal) || (isWide(t) && isWhole(n.valueType) && unify(t, n.valueType) === t);
      const pairs = node.type === 'ArrayLiteral' ? node.items.map((n) => [elementOf(symbol.type), n])
        : node.entries.flatMap((e) => [[mapParts(symbol.type).key, e.key], [mapParts(symbol.type).value, e.value]]);
      if (pairs.every(([t, n]) => fits(t, n) || (isCollection(t) && unify(t, n.valueType) === t))) {
        coerce(node, symbol.type);
        node.valueType = symbol.type;
        return;
      }
    }
    if ((isArray(symbol.type) || isMap(symbol.type)) && unify(symbol.type, valueType) === symbol.type) {
      // [] or [1, 2] into an array of decimal; a list of int cannot become a list of bigint as it is
      const inner = (t) => (isArray(t) ? elementOf(t) : isMap(t) ? mapParts(t).value : t);
      if (node && typeof node === 'object' && (node.type === 'ArrayLiteral' || node.type === 'MapLiteral')) coerce(node, symbol.type);
      else if (isWide(inner(symbol.type)) !== isWide(inner(valueType)) && !valueType.includes('?')) {
        fail(`"${name}" is ${symbol.type}: ${article(valueType)} cannot go in it as it is`, node);
      }
      return;
    }
    if (isObjectType(symbol.type) && isObjectType(valueType)) {
      const why = isAbility(symbol.type) ? `${valueType} cannot ${symbol.type}` : `${valueType} does not come from ${symbol.type}`;
      fail(`"${name}" is ${article(symbol.type)}, it cannot receive ${article(valueType)} (${why})`, node);
    }
    const origin = symbol.inferred ? ` (from its first value, line ${symbol.line})` : '';
    fail(`"${name}" is ${symbol.type}${origin}, it cannot receive ${article(valueType)}`, node);
  }

  function checkQuestion(question, valueType, node) {
    if (question && valueType !== 'bool') {
      fail(`"?" asks a question: it must follow a comparison (true or false), not ${article(valueType)}`, node);
    }
  }

  /** Gives a value of `valueType` to `name`, creating the variable if needed. */
  function assign(name, valueType, node, valueNode, { share = false } = {}) {
    if (isShared(valueType) && !share) {
      fail(`${article(valueType)} is an object: share it with "has", like "${name} has …"`, valueNode);
    }
    if (share && !isShared(valueType)) {
      fail(`"has" shares an object; for ${article(valueType)}, write "${name} = …"`, valueNode);
    }
    let symbol = lookup(name);
    if (symbol && symbol.kind === 'object') fail(`"${name}" is a unique object (line ${symbol.line}), it cannot be replaced`, node);
    if (!symbol && valueType === 'nothing') {
      fail(`"nothing" alone has no type: declare "${name}" first, like "${name} can be int or nothing"`, valueNode);
    }
    if (!symbol && valueType.includes('?')) {
      if (isList(valueType) || isSet(valueType)) {
        const c = containerOf(valueType);
        fail(`an empty ${c} needs the type of its items: write "${name} has new ${c} of int"`, valueNode);
      }
      fail(`an empty ${isMap(valueType) ? 'map' : 'array'} needs its type: write "${name} is ${isMap(valueType) ? 'map of text to int = {}' : 'array of int = []'}"`, valueNode);
    }
    if (!symbol) {
      if (seesProgram(name)) {
        fail(`a function cannot change the variables of the program: give "${name}" with "&" (like "&${name}") to change it`, node);
      }
      // f = to_do …, and later f = another to_do: f holds both kinds from the start
      const kinds = isCallable(valueType) ? callableAssignments.get(name) : null;
      symbol = define(name, 'variable', kinds && kinds.size > 1 ? [...kinds].sort().join('|') : valueType, node, { inferred: true });
    } else {
      if (symbol.kind === 'constant') fail(`"${name}" is a constant ("always", line ${symbol.line}), it cannot change`, node);
      if (symbol.kind === 'counter') fail(`"${name}" is the counter of a "for_each" (line ${symbol.line}), it cannot be changed`, node);
      if (symbol.kind === 'captured') fail(`"${name}" comes from outside the action: it was copied when the action was made, it can be read but not changed`, node);
      checkFits(name, symbol, valueType, valueNode);
    }
    scope.assigned.add(name);
    // after "x = 5", x is surely an int (until it changes again)
    scope.narrow.delete(name);
    if (isUnion(symbol.type) && !isUnion(valueType) && !neverNarrowed.has(name)) {
      const member = valueType === 'nothing' ? 'nothing' : valueNode?.store?.box ?? unionMembers(symbol.type).find((m) => m === valueType || unify(m, valueType) === m);
      if (member && (!isBoxed(symbol.type) || member !== undefined)) scope.narrow.set(name, member);
    }
    return symbol;
  }

  // ---------- expressions ----------

  /** An expression used as a value: it must give exactly one value. */
  function value(node, { allowEmpty = false, allowUnion = false } = {}) {
    const type = expression(node);
    if (isUnion(type) && !allowUnion) {
      const name = node.type === 'Variable' ? `"${node.name}"` : 'this value';
      if (node.type !== 'Variable') {
        fail(`this value can be ${article(type)}: give it to a variable, then check it (like "if x != nothing")`, node);
      }
      const hint = type.endsWith(' or nothing') ? `if ${node.name} != nothing do … end` : `if ${node.name} is ${unionMembers(type)[0] ?? 'int'} do … end`;
      fail(`${name} can be ${article(type)}: check it first, like "${hint}"`, node);
    }
    if (!allowEmpty && type.includes('?')) {
      fail(`an empty ${isMap(type) ? 'map' : 'array'} needs its type: declare it first, like "x is ${isMap(type) ? 'map of text to int = {}' : 'array of int = []'}"`, node);
    }
    if (type === 'void') {
      if (node.type === 'WaitFor') fail(`this task gives no value: write "wait for ${node.task.name ?? '…'}" alone, on its own line`, node);
      fail(`"${node.name}" gives no value: it cannot be used as a value`, node);
    }
    if (type === 'tuple') {
      fail(`"${node.name}" gives ${node.valueTypes.length} values: receive them with "a, b = ${node.name}(…)"`, node);
    }
    return type;
  }

  /** The type of an expression; it is kept in node.checkedType (the bootstrap compares it, tests/bootstrap.test.js). */
  function expression(node) {
    const type = expressionType(node);
    node.checkedType = type;
    return type;
  }

  function expressionType(node) {
    switch (node.type) {
      case 'Number':
        if (node.exactScaled) return 'exact';
        if (node.isDecimal || !Number.isInteger(node.value)) node.valueType = 'decimal';
        else node.valueType = Math.abs(node.value) > 2147483647 ? 'bigint' : 'int';
        if (node.valueType === 'bigint') {
          // written as is: kept exactly, even beyond 2^53
          const big = BigInt(node.raw);
          if (big > BIG_RANGE['unsigned bigint'][1]) fail(`${node.raw} is too big, even for an unsigned bigint`, node);
          if (big > BIG_RANGE.bigint[1]) node.valueType = 'unsigned bigint';
          node.wideValue = big.toString();
        }
        return node.valueType;

      case 'Percent':
        node.valueType = 'decimal';
        return 'decimal';

      case 'Factorial': {
        const type = value(node.operand);
        if (!isWhole(type)) fail(`the factorial "!" needs a whole number, found ${article(type)}`, node.operand);
        plainNumber(node.operand);
        node.valueType = 'int';
        return 'int';
      }

      case 'RandomBetween':
        for (const end of [node.from, node.to]) {
          const type = value(end);
          if (!isWhole(type)) fail(`"random a to b" needs whole numbers, found ${article(type)}`, end);
          plainNumber(end);
        }
        node.valueType = 'int';
        return 'int';

      case 'RandomDecimal':
        node.valueType = 'decimal';
        return 'decimal';

      case 'Ask': {
        const type = value(node.prompt);
        if (!isText(type)) fail(`the question of "ask" is a text, found ${article(type)}`, node.prompt);
        node.valueType = 'text';
        return 'text';
      }

      case 'Boolean':
        node.valueType = 'bool';
        return node.valueType;

      case 'Text':
        for (const part of node.parts) {
          if (typeof part === 'string') continue;
          if (isCallable(value(part, { allowUnion: true }))) fail('an action cannot be written in a text', part);
        }
        node.valueType = 'text';
        return node.valueType;

      case 'Letter':
        node.valueType = 'letter';
        return node.valueType;

      case 'Variable': {
        if (!lookup(node.name) && aliases.has(node.name) && moduleConstants.has(aliases.get(node.name))) node.name = aliases.get(node.name);
        const symbol = lookup(node.name);
        if (!symbol && scope.itClass && findField(scope.itClass, node.name)) {
          // inside "where" on objects: "title" means "it.title"
          const name = node.name;
          delete node.name;
          Object.assign(node, { type: 'Field', object: { type: 'Variable', name: 'it', line: node.line, column: node.column }, field: name });
          return expression(node);
        }
        if (!symbol && isChoice(node.name)) fail(`"${node.name}" is a choice: write one of its values, like "${node.name}.${choices.get(node.name).values[0]}"`, node);
        if (!symbol && isClass(node.name)) fail(`"${node.name}" is a class: create an object with "new ${node.name}(…)"`, node);
        if (!symbol) {
          if (seesProgram(node.name)) {
            const who = scope.kind === 'action' ? 'an action' : `"${scope.name}"`;
            fail(`${who} only sees its parameters, its own variables and the constants: give "${node.name}" as a parameter`, node);
          }
          if (functions.has(node.name) || aliases.has(node.name)) {
            // double_it without "(…)": the function itself, as a value (v1.1)
            const name = functions.has(node.name) ? node.name : aliases.get(node.name);
            node.functionRef = name;
            node.callableId = fnAsValue(name).id;
            node.valueType = `function#${name}`;
            return node.valueType;
          }
          if (node.name === 'it') fail('"it" only exists inside a "where" condition, where it is the item looked at', node);
          const inside = scope.onlyInside.get(node.name);
          if (inside) fail(`"${node.name}" may have no value here: it only gets one inside ${inside}`, node);
          fail(`unknown variable "${node.name}"${didYouMean(node.name, [...scope.symbols.keys(), ...globalByName.keys()])}`, node);
        }
        if (symbol.storage.kind !== 'global' && !scope.assigned.has(node.name)) {
          const inside = scope.onlyInside.get(node.name);
          if (inside) fail(`"${node.name}" may have no value here: it only gets one inside ${inside}`, node);
          fail(`"${node.name}" has no value yet (declared at line ${symbol.line})`, node);
        }
        node.storage = symbol.storage;
        node.slot = symbol.slot;
        node.valueType = symbol.type;
        const narrower = isUnion(symbol.type) || isObjectType(symbol.type) ? scope.narrow.get(node.name) : undefined;
        if (narrower) {
          node.valueType = narrower;
          if (isBoxed(symbol.type) && narrower !== 'nothing') node.unbox = true; // read the value inside the box
        }
        return node.valueType;
      }

      case 'Unary': {
        const type = value(node.operand);
        if (node.operator === '-' && !isNumber(type)) fail(`"-" needs a number, found ${article(type)}`, node);
        if (node.operator === 'not' && type !== 'bool') fail(`"not" needs true or false, found ${article(type)}`, node);
        if (node.operator === '@') {
          if (!isClass(type) && scope.unsafe && node.operand.type === 'Variable' && node.operand.storage.kind !== 'global') {
            node.variableAddress = true; // unsafe: where the variable itself lives
            node.valueType = 'address';
            return 'address';
          }
          if (!isClass(type)) fail(`"@" gives where an object lives, but this is ${article(type)}${node.operand.type === 'Variable' ? ' (inside "unsafe", "@" also gives where a variable lives)' : ''}`, node);
          node.valueType = 'address';
          return 'address';
        }
        if (node.operator === 'empty') {
          if (!isArray(type) && !isMap(type) && !isText(type) && type !== 'Document') fail(`"is empty" works on an array, a map or a text, found ${article(type)}`, node);
          node.operandType = type;
          node.valueType = 'bool';
          return 'bool';
        }
        node.valueType = type;
        return type;
      }

      case 'Binary':
        node.valueType = binary(node);
        return node.valueType;

      case 'Call':
        return call(node);

      case 'Action':
        return makeAction(node);

      case 'CallValue':
        return callValue(node, node.callee);

      case 'Task': {
        // in_background to_do … end: the action runs as a task, taking turns with the program
        const type = value(node.action);
        if (!isCallable(type)) fail(`"in_background" runs an action (made with to_do), found ${article(type)}`, node.action);
        const members = callableMembers(type);
        if (members.length > 1) fail('"in_background" runs one action: give it a variable that holds a single kind of action', node.action);
        const entry = members[0].startsWith('action#') ? { ...actionsById.get(Number(members[0].slice(7))), id: Number(members[0].slice(7)) } : fnAsValue(members[0].slice(9));
        if (entry.fn.node.params.length) fail('the action of a task takes no value: write "in_background to_do … end"', node.action);
        entry.fn.used = true;
        const spec = specialize(entry.fn, [], [], node);
        const results = spec.checking ? spec.assumed : spec.returnTypes;
        if (results.length > 1) fail('the action of a task gives one value at most', node.action);
        node.spec = spec;
        node.valueType = results.length ? `Task of ${wrap(results[0])}` : 'Task';
        return node.valueType;
      }

      case 'WaitFor': {
        const type = value(node.task);
        if (!isJob(type)) fail(`"wait for" waits for a task (made with in_background), found ${article(type)}`, node.task);
        node.valueType = type === 'Task' ? 'void' : unwrap(type.slice('Task of '.length));
        return node.valueType;
      }

      case 'TaskDone': {
        const type = value(node.operand);
        if (!isJob(type)) fail(`"is done" asks if a task is over, found ${article(type)}`, node.operand);
        node.valueType = 'bool';
        return 'bool';
      }

      case 'ArrayLiteral':
        return arrayLiteral(node);

      case 'New':
        return BUILT_IN.includes(node.className) ? newBuiltIn(node) : newObject(node);

      case 'When':
      case 'Every':
        return backgroundTask(node);

      case 'Nothing':
        node.valueType = 'nothing';
        return 'nothing';

      case 'Each': {
        const type = value(node.collection);
        if (!isArray(type) && !isText(type)) fail(`"each" goes through an array, a List, a Set or a text, found ${article(type)}`, node.collection);
        const item = isText(type) ? 'letter' : elementOf(type);
        const position = { line: node.nameLine, column: node.nameColumn };
        let symbol = scope.symbols.get(node.name);
        if (!symbol) symbol = define(node.name, 'counter', item, position, { inferred: true });
        else if (symbol.kind !== 'counter' || symbol.type !== item) fail(`"${node.name}" already exists (line ${symbol.line}): choose another name for each item`, position);
        node.storage = symbol.storage;
        node.collectionType = type;
        node.collectionSlot = hiddenSlot();
        node.resultSlot = hiddenSlot();
        node.indexSlot = hiddenSlot();
        node.sizeSlot = hiddenSlot();
        const before = new Set(scope.assigned);
        scope.assigned.add(node.name);
        scope.narrow.delete(node.name);
        let result;
        try {
          result = value(node.body, { allowUnion: true });
        } finally {
          scope.assigned = before;
        }
        releaseCounter(node.name);
        if (!isItem(result)) fail(`"each … becomes" makes an array of simple values, objects or arrays, not ${article(result)}`, node.body);
        copyInto(node.body);
        node.valueType = `array of ${wrap(result)}`;
        return node.valueType;
      }

      case 'TextTest': {
        // c is a letter (of any language), c is a digit (0 to 9) (v1.6)
        const type = value(node.operand);
        if (!isText(type)) fail(`"is a ${node.test}" works on a letter or a text, found ${article(type)}`, node.operand);
        node.valueType = 'bool';
        return 'bool';
      }

      case 'AbilityTest': {
        const type = value(node.operand);
        if (!isAbility(node.ability)) fail(`unknown ability "${node.ability}"`, node);
        if (!isObjectType(type)) fail(`"can ${node.ability}" works on an object, found ${article(type)}`, node.operand);
        node.valueType = 'bool';
        return 'bool';
      }

      case 'LinkTest': {
        const symbol = node.operand.type === 'Variable' ? lookup(node.operand.name) : null;
        if (!symbol) fail('"is linked" works on a variable', node.operand);
        value(node.operand, { allowUnion: true });
        if (node.to) value(node.to, { allowUnion: true });
        node.symbolStorage = symbol.storage;
        if (symbol.linkSlot !== undefined) {
          node.mode = 'link';
          node.ownSlot = symbol.linkSlot;
          if (node.to) {
            const target = lookup(node.to.name);
            if (!target || target.kind === 'constant') fail(`"${node.to.name}" is not a variable`, node.to);
            node.targetStorage = target.storage;
          }
        } else if (isShared(symbol.type) && node.to) {
          if (lookup(node.to.name)?.type !== symbol.type && !commonObjectType(symbol.type, node.to.valueType)) fail(`"${node.operand.name}" and "${node.to.name}" cannot hold the same object`, node);
          node.mode = 'same_object';
        } else {
          node.mode = 'never'; // made with "=": it has its own value
        }
        node.valueType = 'bool';
        return 'bool';
      }

      case 'Safe': {
        const type = value(node.expression, { allowUnion: true });
        if (isCallable(type)) fail('"safe" gives a value or nothing, not an action', node.expression);
        node.slot = hiddenSlot();
        node.valueType = isUnion(type) ? (type === 'anything' || type.endsWith('nothing') ? type : null) : makeUnion([type, 'nothing']);
        if (!node.valueType) fail(`"safe" cannot add nothing to ${article(type)}`, node);
        return node.valueType;
      }

      case 'TypeTest': {
        // "x is int" looks at the declared type of x, even where x is already known to be an int
        let type;
        const declared = node.operand.type === 'Variable' ? lookup(node.operand.name) : null;
        if (declared && isUnion(declared.type)) {
          const known = scope.narrow.get(node.operand.name);
          scope.narrow.delete(node.operand.name);
          try {
            type = value(node.operand, { allowUnion: true });
          } finally {
            if (known) scope.narrow.set(node.operand.name, known);
          }
        } else type = value(node.operand, { allowUnion: true });
        if (node.testType !== 'nothing') checkDeclaredType(node.testType, node);
        if (!isUnion(type) && isObjectType(type) && isObjectType(node.testType)) {
          // p is Student: what the object really is, while the program runs
          if (!subtype(node.testType, type)) fail(`${node.operand.type === 'Variable' ? `"${node.operand.name}"` : 'this value'} is ${article(type)}: it is never ${article(node.testType)}`, node);
          node.objectTest = node.testType;
          node.valueType = 'bool';
          return 'bool';
        }
        if (!isUnion(type)) fail(`${node.operand.type === 'Variable' ? `"${node.operand.name}"` : 'this value'} is always ${article(type)}: "is ${node.testType}" is only for a value that "can be" several types`, node);
        if (type !== 'anything' && !unionMembers(type).includes(node.testType)) fail(`${node.operand.type === 'Variable' ? `"${node.operand.name}"` : 'this value'} can be ${article(type)}, never ${article(node.testType)}`, node);
        node.operandType = type;
        node.valueType = 'bool';
        return 'bool';
      }

      case 'Read': {
        const type = value(node.file);
        if (type !== 'File') fail(`"read" reads a File, found ${article(type)}${isText(type) ? ': write read new File("…")' : ''}`, node.file);
        needs('files', node, '"read"');
        node.valueType = 'text';
        return 'text';
      }

      case 'Get':
        textValue(node.url, '"get"');
        needs('network', node, '"get"');
        node.valueType = 'text';
        return 'text';

      case 'System': {
        const known = { args: 'array of text', today: 'Date', now: 'DateTime', os: 'text' };
        let type = known[node.name];
        if (!type) {
          if (!/^[A-Z][A-Z0-9_]*$/.test(node.name)) {
            fail(`unknown system value "$${node.name}" (known: $args, $today, $now, $os, or an environment variable in capitals, like $HOME)`, node);
          }
          type = 'text';
          node.env = true;
        }
        needs('system', node, `"$${node.name}"`);
        node.valueType = type;
        return type;
      }

      case 'Exists': {
        const type = value(node.operand);
        if (!isPath(type)) fail(`"exists" works on a File or a Folder, found ${article(type)}`, node.operand);
        needs('files', node, '"exists"');
        node.valueType = 'bool';
        return 'bool';
      }

      case 'Under': {
        const type = value(node.arg);
        if (node.what === 'keys') {
          if (type !== 'Document') fail(`"all keys under" goes through a Document, found ${article(type)}`, node.arg);
          node.valueType = 'array of text';
          return node.valueType;
        }
        if (type !== 'Folder') fail(`"all ${node.what} under" goes through a Folder, found ${article(type)}`, node.arg);
        needs('files', node, `"all ${node.what} under"`);
        node.valueType = `array of ${node.what === 'files' ? 'File' : 'Folder'}`;
        return node.valueType;
      }

      case 'Above': {
        const type = value(node.arg);
        if (!isPath(type)) fail(`"folder above" works on a File or a Folder, found ${article(type)}`, node.arg);
        node.valueType = 'Folder';
        return 'Folder';
      }

      case 'Duration': {
        const type = value(node.amount);
        if (!isNumber(type)) fail(`"${node.unitName}" comes after a number, found ${article(type)}`, node.amount);
        plainNumber(node.amount);
        node.valueType = 'Duration';
        return 'Duration';
      }

      case 'Between': {
        const a = value(node.from);
        const b = value(node.to);
        if (!isMoment(a) || a !== b) fail(`"${node.unitName} between" compares two Dates, two Times or two DateTimes, found ${article(a)} and ${article(b)}`, node);
        if (a === 'Time' && node.unit >= 4) fail(`a Time has no ${node.unitName}: use a Date or a DateTime`, node);
        node.isDate = a === 'Date';
        if (node.isDate && node.unit < 4) fail(`a Date counts whole days: "${node.unitName} between" needs DateTimes`, node);
        node.valueType = node.isDate || node.unit >= 6 ? 'int' : 'decimal';
        return node.valueType;
      }

      case 'As':
        return conversion(node);

      case 'Field':
        return fieldAccess(node);

      case 'MethodCall':
        return methodCall(node);

      case 'My':
        if (!scope.self) fail('"my" can only be used inside the functions of a class', node);
        node.storage = scope.self.storage;
        node.valueType = scope.self.type;
        return node.valueType;

      case 'MapLiteral':
        return mapLiteral(node);

      case 'Library':
        node.valueType = library(node);
        return node.valueType;

      case 'Index':
        node.valueType = index(node);
        return node.valueType;

      case 'Cut': {
        const symbol = mutableTarget(node.target, 'cut');
        if (!isArray(symbol.type)) fail(`"cut" works on an array, but "${node.target.name}" is ${article(symbol.type)}`, node.target);
        node.targetStorage = symbol.storage;
        for (const part of [node.from, node.to].filter(Boolean)) wholeNumber(part, 'a position');
        node.valueType = node.to ? symbol.type : elementOf(symbol.type);
        return node.valueType;
      }

      case 'Join': {
        const type = value(node.array);
        if (!isArray(type)) fail(`"join" needs an array, found ${article(type)}`, node.array);
        if (isClass(elementOf(type))) fail('"join" writes simple values; for objects, go through them with "for_each"', node.array);
        textValue(node.separator, 'the separator of "join"');
        node.kind = kindFor(elementOf(type));
        node.valueType = 'text';
        return 'text';
      }

      case 'Split':
        textValue(node.text, '"split"');
        textValue(node.separator, 'the separator of "split"');
        node.valueType = 'array of text';
        return node.valueType;

      default:
        fail(`cannot check "${node.type}" yet`, node);
    }
  }

  function binary(node) {
    const op = node.operator;
    if (['starts_with', 'ends_with', 'matches'].includes(op)) {
      const a = value(node.left);
      const b = value(node.right);
      if (!isText(a) || !isText(b)) fail(`"${op}" works on texts, found ${article(isText(a) ? b : a)}`, isText(a) ? node.right : node.left);
      return 'bool';
    }
    // and / or: the right side knows what the left side tells (x != nothing and x > 3)
    if (op === 'and' || op === 'or') {
      const l = value(node.left);
      const f = factsOf(node.left);
      let r;
      narrowed(op === 'and' ? f.yes : f.no, null, () => {
        r = value(node.right);
      });
      if (l !== 'bool' || r !== 'bool') fail(`"${op}" needs true or false on both sides, found ${article(l !== 'bool' ? l : r)}`, node);
      return 'bool';
    }
    const comparing = op === '==' || op === '!=';
    node.wrap = scope.unsafe > 0; // wide numbers: wrap around instead of failing
    // x == nothing: look at x as declared, even where it is already known to have a value
    const withNothing = comparing && (node.left.type === 'Nothing' || node.right.type === 'Nothing');
    const read = (side) => {
      const declared = withNothing && side.type === 'Variable' ? lookup(side.name) : null;
      if (!declared || !isUnion(declared.type)) return value(side, { allowUnion: comparing });
      const known = scope.narrow.get(side.name);
      scope.narrow.delete(side.name);
      try {
        return value(side, { allowUnion: true });
      } finally {
        if (known) scope.narrow.set(side.name, known);
      }
    };
    const left = read(node.left);
    const right = read(node.right);

    // scores contains nothing (an array of (int or nothing))
    if (op === 'contains' && right === 'nothing' && isArray(left) && isUnion(elementOf(left))) {
      node.collection = 'array';
      node.kind = kindFor(elementOf(left));
      return 'bool';
    }
    // x == nothing, x != nothing
    if (left === 'nothing' || right === 'nothing') {
      if (!comparing) fail(`"${op}" cannot be used with nothing`, node);
      const other = left === 'nothing' ? right : left;
      const side = left === 'nothing' ? node.right : node.left;
      if (other !== 'nothing' && !(isUnion(other) && (other === 'anything' || unionMembers(other).includes('nothing')))) {
        fail(`${side.type === 'Variable' ? `"${side.name}"` : 'this value'} is ${article(other)}: it is never nothing`, node);
      }
      node.nothingTest = true;
      return 'bool';
    }
    if (isUnion(left) || isUnion(right)) {
      if (comparing && left === right) {
        node.descType = left; // compared by content, following the type description
        return 'bool';
      }
      const side = isUnion(left) ? node.left : node.right;
      const type = isUnion(left) ? left : right;
      fail(`${side.type === 'Variable' ? `"${side.name}"` : 'this value'} can be ${article(type)}: check it first, like "if ${side.name ?? 'x'} != nothing do … end"`, side);
    }

    // @x + 8: calculations on addresses, only inside "unsafe"
    if ((left === 'address' || right === 'address') && (op === '+' || op === '-')) {
      if (!scope.unsafe) fail('calculations on addresses are only allowed inside "unsafe"', node);
      if (left !== 'address' || !isWhole(right)) fail(`an address moves by a whole number of bytes: write "@x ${op} 8"`, node);
      node.addressMath = true;
      node.valueType = 'address';
      return 'address';
    }

    // price - 10%: a percentage of the left side (also with a constant: TAX is always 20%, price + TAX)
    if (isPercent(node.right) && (op === '+' || op === '-')) {
      if (!isNumber(left)) fail(`"${op} …%" needs a number on the left, found ${article(left)}`, node.left);
      node.percentOf = true;
      return left === 'exact' ? 'exact' : isWhole(left) ? 'decimal' : left;
    }

    // exact numbers: with other exact numbers, whole numbers, or numbers written as is
    if ((left === 'exact' || right === 'exact') && isNumber(left) && isNumber(right)) {
      for (const [side, type] of [[node.left, left], [node.right, right]]) {
        if (type === 'exact' || isWhole(type) || isPercent(side)) continue;
        if (side.type === 'Number' && side.isDecimal) {
          const scaled = exactFromText(side.raw);
          if (scaled === null) fail(`an exact number has at most 6 digits after the dot, found ${side.raw}`, side);
          Object.assign(side, { value: scaled, isDecimal: false, exactScaled: true, valueType: 'exact', wideValue: exactBigFromText(side.raw).toString() });
          continue;
        }
        fail(`exact and ${type} numbers cannot be mixed: convert with "as exact" or "as ${type}"`, side);
      }
      if (op === 'mod' || op === '^' || op === '~') fail(`"${op}" is not available for exact numbers`, node);
      node.exact = {
        scaleLeft: isWhole(value(node.left)) && node.left.valueType !== 'exact',
        scaleRight: isWhole(value(node.right)) && node.right.valueType !== 'exact' && !isPercent(node.right),
      };
      if (op === '*' || op === '/') {
        if (node.exact.scaleLeft && op === '*') node.exact.scaleLeft = false; // int × exact: no rescale needed
        if (node.exact.scaleRight && op === '*') node.exact.scaleRight = false;
        node.exact.rescale = !(isWhole(left) || isWhole(right)) || op === '/';
      }
      if (['<', '>', '<=', '>=', '==', '!='].includes(op)) return 'bool';
      return 'exact';
    }

    const timeType = timeArithmetic(node, left, right);
    if (timeType) return timeType;
    if (left === 'Document' || right === 'Document') {
      if (op === 'contains' && left === 'Document') {
        if (!isText(right)) fail(`a document contains fields, written as texts, not ${article(right)}`, node.right);
        node.collection = 'document';
        return 'bool';
      }
      if ((op === '==' || op === '!=') && left === right) {
        node.descType = 'Document';
        return 'bool';
      }
      fail(`"${op}" cannot be used with a Document: convert it first, like "… as int" or "… as text"`, node);
    }

    if (op === 'contains') {
      if (isArray(left)) {
        if (!unify(elementOf(left), right) && !(isUnion(elementOf(left)) && fitsUnion(elementOf(left), right))) fail(`${article(left)} cannot contain ${article(right)}`, node);
        coerce(node.right, elementOf(left));
        node.collection = 'array';
        node.kind = kindFor(elementOf(left));
      } else if (isMap(left)) {
        if (!unify(mapParts(left).key, right)) fail(`the keys of ${article(left)} are not ${article(right)}s`, node);
        coerce(node.right, mapParts(left).key);
        node.collection = 'map';
        node.kind = kindFor(mapParts(left).key);
      } else if (isText(left)) {
        if (!isText(right)) fail(`a text contains a text or a letter, not ${article(right)}`, node);
        node.collection = 'text';
      } else {
        fail(`"contains" works on an array, a map or a text, found ${article(left)}`, node);
      }
      return 'bool';
    }
    if (isObjectType(left) || isObjectType(right) || left === 'address' || right === 'address') {
      const common = left === right ? left : commonObjectType(left, right);
      if ((op === '==' || op === '!=') && common) {
        node.descType = common; // compared by content (objects) or by place (addresses)
        return 'bool';
      }
      fail(`"${op}" cannot be used with ${article(isObjectType(left) || left === 'address' ? left : right)}`, node);
    }
    if (isChoice(left) || isChoice(right)) {
      if ((op === '==' || op === '!=') && left === right) return 'bool';
      fail(`"${op}" cannot be used with ${article(isChoice(left) ? left : right)}`, node);
    }
    if (isCollection(left) || isCollection(right)) {
      if ((op === '==' || op === '!=') && isArray(left) && unify(left, right)) {
        node.kind = kindFor(elementOf(left));
        node.descType = unify(left, right);
        return 'bool';
      }
      if (op === '+' && isArray(left) && unify(left, right)) return unify(left, right);
      fail(`"${op}" cannot be used with ${article(isCollection(left) ? left : right)}`, node);
    }

    switch (op) {
      case 'and':
      case 'or':
        if (left !== 'bool' || right !== 'bool') {
          fail(`"${op}" needs true or false on both sides, found ${article(left !== 'bool' ? left : right)}`, node);
        }
        return 'bool';

      case '==':
      case '!=':
        if (isCallable(left) || isCallable(right)) fail('actions cannot be compared', node);
        if (unify(left, right)) return 'bool';
        fail(`cannot compare ${article(left)} with ${article(right)}`, node);
        break;

      case '+':
        if (isText(left) && isText(right)) return 'text';
        if (isText(left) || isText(right)) {
          fail(`"+" cannot join a text and ${article(isText(left) ? right : left)}: write the value inside the text, like "Total: {x}"`, node);
        }
        break;

      case '<':
      case '>':
      case '<=':
      case '>=':
      case '~':
        // letters and texts (v1.5): in the order of their codes, 'a' < 'b', "apple" < "banana"
        if (op !== '~' && isText(left) && isText(right)) return 'bool';
        if (!isNumber(left) || !isNumber(right)) fail(`"${op}" compares numbers, found ${article(isNumber(left) ? right : left)}`, node);
        return 'bool';
    }

    // + (between numbers) - * / mod ^
    if (!isNumber(left) || !isNumber(right)) fail(`"${op}" needs numbers, found ${article(isNumber(left) ? right : left)}`, node);
    if (op === '/') return 'decimal';
    if (op === '^') return isWhole(left) && node.right.type === 'Number' && node.right.valueType === 'int' ? numberResult(left, 'int') : 'decimal';
    return numberResult(left, right);
  }

  // ---------- collections ----------

  /** A declared type, with every union in order ("array of (nothing or int)" → "array of (int or nothing)"). */
  function normalizeType(type) {
    if (type === 'anything') return type;
    if (isUnion(type)) return makeUnion(unionMembers(type).map(normalizeType));
    if (isArray(type)) return `${containerOf(type)} of ${wrap(normalizeType(elementOf(type)))}`;
    if (isMap(type)) return `map of ${mapParts(type).key} to ${wrap(normalizeType(mapParts(type).value))}`;
    return type;
  }

  function checkDeclaredType(type, node) {
    const inner = isArray(type) ? elementOf(type) : isMap(type) ? mapParts(type).value : null;
    if (inner && isUnion(inner)) {
      if (inner !== 'anything') for (const m of unionMembers(inner)) if (m !== 'nothing') checkDeclaredType(m, node);
      if (isMap(type)) checkDeclaredType(`map of ${mapParts(type).key} to int`, node);
      return;
    }
    const base = isArray(type) ? elementOf(type) : isMap(type) ? mapParts(type).value : type;
    if (base === 'List' || base === 'Set') fail(`a ${base} needs the type of its items, like "${base} of int"`, node);
    if (/^[A-Z]/.test(base) && !isClass(base) && !isChoice(base) && !isAbility(base) && !BUILT_IN.includes(base)) fail(`unknown type "${base}": no class, ability or choice has this name`, node);
    if (/^[a-z]/.test(base) && !isSimple(base) && classes.has(base)) fail(`"${base}" is a unique object, not a type`, node);
    if (isArray(type) && !isItem(elementOf(type))) fail(`an array cannot contain ${article(elementOf(type))}`, node);
    if ((isList(type) || isSet(type)) && isCollection(elementOf(type))) fail(`a ${containerOf(type)} contains simple values or objects; for arrays of arrays, write "array of ${elementOf(type)}"`, node);
    if (isMap(type)) {
      const { key, value: v } = mapParts(type);
      if (!isWhole(key) && !['text', 'letter'].includes(key)) fail('the keys of a map are whole numbers, text or letter', node);
      if (!isItem(v)) fail('the values of a map are simple values, choices or objects for now', node);
    }
  }

  function wholeNumber(node, what) {
    const type = value(node);
    if (!isWhole(type)) fail(`${what} must be a whole number, found ${article(type)}`, node);
    plainNumber(node);
  }

  function textValue(node, what) {
    const type = value(node);
    if (!isText(type)) fail(`${what} needs a text, found ${article(type)}`, node);
  }

  /** The variable changed by add, remove, sort…: it must exist, have a value, and be changeable. */
  function mutableTarget(target, verb) {
    if (target.path) {
      // a field of an object (shelf.books) or an item (grid[2]): its array (or map) is changed in place
      const type = expression(target.path);
      if (target.path.type === 'Field') {
        const f = findField(target.path.object.valueType, target.path.field);
        checkVisibility(f, target.path.object, target.path, true);
      }
      if (!isArray(type) && !isMap(type)) fail(`"${verb}" on a field works for arrays and maps for now; "${target.name}" is ${article(type)}`, target);
      return { kind: 'field', type, storage: null };
    }
    const symbol = lookup(target.name);
    if (!symbol) {
      if (seesProgram(target.name)) {
        fail(`a function cannot change the variables of the program: give "${target.name}" with "&" to change it`, target);
      }
      const inside = scope.onlyInside.get(target.name);
      if (inside) fail(`"${target.name}" may have no value here: it only gets one inside ${inside}`, target);
      fail(`unknown variable "${target.name}"${didYouMean(target.name, [...scope.symbols.keys(), ...globalByName.keys()])}`, target);
    }
    if (symbol.kind === 'constant') fail(`"${target.name}" is a constant ("always", line ${symbol.line}), "${verb}" cannot change it`, target);
    if (symbol.kind === 'counter' || symbol.kind === 'it') fail(`"${target.name}" cannot be changed here`, target);
    // a List, a Set or an object comes from outside the action shared: what it holds can change
    if (symbol.kind === 'captured' && !isShared(symbol.type)) fail(`"${target.name}" comes from outside the action: it was copied when the action was made, it can be read but not changed`, target);
    if (symbol.storage.kind !== 'global' && !scope.assigned.has(target.name)) {
      fail(`"${target.name}" has no value yet (declared at line ${symbol.line})`, target);
    }
    return symbol;
  }

  /** Can a value of type `type` go where `target` (a union) is expected? */
  const fitsUnion = (target, type) => target === 'anything' ? !isCallable(type)
    : unionMembers(target).some((m) => m === type || (isNumber(m) && isNumber(type) && unify(m, type) === m) || (m === 'text' && type === 'letter'));

  function arrayLiteral(node) {
    // [1, "two"] where an array of (int or text) is expected: each item is checked against the union
    if (node.expected && isArray(node.expected) && isUnion(elementOf(node.expected))) {
      const target = elementOf(node.expected);
      for (const element of node.items) {
        const type = value(element, { allowEmpty: true, allowUnion: true });
        if (type !== target && !fitsUnion(target, type)) fail(`an ${node.expected} cannot contain ${article(type)}`, element);
        copyInto(element);
        coerce(element, target);
      }
      node.tempSlot = hiddenSlot();
      node.valueType = node.expected;
      return node.valueType;
    }
    let item = '?';
    for (const element of node.items) {
      const type = value(element, { allowEmpty: true });
      if (!isItem(type) && type !== 'nothing') fail(`an array cannot contain ${article(type)}`, element);
      copyInto(element);
      const merged = item === '?' ? type : unify(item, type);
      if (!merged) fail(`all the items of an array have the same type: found ${article(item)} and ${article(type)}`, element);
      item = merged;
    }
    node.tempSlot = hiddenSlot();
    node.valueType = `array of ${wrap(item)}`;
    for (const element of node.items) coerce(element, item); // [1, 10000000000]: 1 becomes a bigint too
    return node.valueType;
  }

  function mapLiteral(node) {
    let key = '?';
    let val = '?';
    for (const entry of node.entries) {
      const k = value(entry.key);
      const v = value(entry.value, { allowEmpty: true });
      copyInto(entry.value);
      if (!isWhole(k) && !['text', 'letter'].includes(k)) fail(`the keys of a map are whole numbers, text or letter, found ${article(k)}`, entry.key);
      if (node.expected && isMap(node.expected) && isUnion(mapParts(node.expected).value)) {
        const target = mapParts(node.expected).value;
        if (v !== target && v !== 'nothing' && !fitsUnion(target, v)) fail(`the values of ${article(node.expected)} are not ${article(v)}s`, entry.value);
        if (v === 'nothing' && target !== 'anything' && !unionMembers(target).includes('nothing')) fail(`the values of ${article(node.expected)} cannot be nothing`, entry.value);
        continue;
      }
      if (!isItem(v) && v !== 'nothing') fail('the values of a map are simple values, choices or objects for now', entry.value);
      const mk = key === '?' ? k : unify(key, k);
      const mv = val === '?' ? v : unify(val, v);
      if (!mk) fail(`all the keys of a map have the same type: found ${article(key)} and ${article(k)}`, entry.key);
      if (!mv) fail(`all the values of a map have the same type: found ${article(val)} and ${article(v)}`, entry.value);
      key = mk;
      val = mv;
    }
    if (node.expected && isMap(node.expected) && isUnion(mapParts(node.expected).value)) {
      for (const entry of node.entries) {
        coerce(entry.key, mapParts(node.expected).key);
        coerce(entry.value, mapParts(node.expected).value);
      }
      node.tempSlot = hiddenSlot();
      node.keyKind = kindFor(mapParts(node.expected).key);
      node.valueType = node.expected;
      return node.valueType;
    }
    for (const entry of node.entries) {
      coerce(entry.key, key);
      coerce(entry.value, val);
    }
    node.tempSlot = hiddenSlot();
    node.keyKind = kindFor(key);
    node.valueType = `map of ${key} to ${wrap(val)}`;
    return node.valueType;
  }

  /** Checks a "where" condition with "it" standing for each item. */
  function withIt(itemType, node, check) {
    const previous = scope.symbols.get('it');
    const wasAssigned = scope.assigned.has('it');
    node.itSlot = hiddenSlot();
    scope.symbols.set('it', { kind: 'it', type: itemType, storage: { kind: 'frame', slot: node.itSlot }, slot: node.itSlot, line: node.line, column: node.column });
    scope.assigned.add('it');
    const previousClass = scope.itClass;
    scope.itClass = isClass(itemType) ? itemType : null;
    try {
      check();
    } finally {
      scope.itClass = previousClass;
      if (previous) scope.symbols.set('it', previous);
      else scope.symbols.delete('it');
      if (!wasAssigned) scope.assigned.delete('it');
    }
  }

  /** Library words written in Paragraph, in src/library/core.parag (v1.3). */
  const CORE_WORDS = new Set(['max', 'min', 'product', 'reversed', 'capitalize']);

  function library(node) {
    const name = node.name;
    // max of scores: a call to the function max of the standard library (unless the program has its own)
    if (CORE_WORDS.has(name) && !node.count && !node.where && !node.by && (functions.has(name) || functions.has(`core.${name}`))) {
      const fnName = functions.has(name) ? name : `core.${name}`;
      Object.assign(node, { type: 'Call', name: fnName, args: [{ name: null, byRef: false, value: node.arg, line: node.line, column: node.column }] });
      return call(node);
    }
    if (name === 'next' || name === 'previous') {
      const where = value(node.arg);
      const what = value(node.value);
      if (!isArray(where) || isSet(where)) fail(`"${name} of … in" works on an array or a List, found ${article(where)}`, node.arg);
      if (!unify(elementOf(where), what)) fail(`${article(where)} cannot contain ${article(what)}`, node.value);
      coerce(node.value, elementOf(where));
      node.kind = kindFor(elementOf(where));
      return elementOf(where);
    }
    if (name === 'position') {
      const where = value(node.arg);
      const what = value(node.value);
      if (isArray(where)) {
        if (!unify(elementOf(where), what) && !(isUnion(elementOf(where)) && (what === 'nothing' || fitsUnion(elementOf(where), what)))) fail(`${article(where)} cannot contain ${article(what)}`, node.value);
        coerce(node.value, elementOf(where));
        node.collection = 'array';
        node.kind = kindFor(elementOf(where));
      } else if (isText(where)) {
        if (!isText(what)) fail(`a position in a text is looked for with a text or a letter, not ${article(what)}`, node.value);
        node.collection = 'text';
      } else {
        fail(`"position of … in" works on an array or a text, found ${article(where)}`, node.arg);
      }
      return 'int';
    }

    const type = value(node.arg);
    node.argType = type;
    if (node.count) wholeNumber(node.count, `the number of items of "${name}"`);

    if (node.where) {
      if (!isArray(type)) fail(`"where" goes through an array, found ${article(type)}`, node.arg);
      const item = elementOf(type);
      withIt(item, node, () => {
        const condition = value(node.where);
        if (condition !== 'bool') fail(`the condition of "where" must be true or false, found ${article(condition)}`, node.where);
      });
      node.indexSlot = hiddenSlot();
      node.resultSlot = hiddenSlot();
      node.snapSlot = hiddenSlot();
      node.sizeSlot = hiddenSlot();
      node.kind = kindFor(item);
      if (name === 'all') return type;
      if (name === 'count') return 'int';
      return item; // first, last
    }
    if (name === 'all') fail('"all of" needs "where", like "all of tab where it > 10"', node);
    if (name === 'count') fail('"count of" needs "where", like "count of tab where it > 10" (to count every item, use "size of")', node);

    const needArray = () => {
      if (!isArray(type)) fail(`"${name} of" works on an array, found ${article(type)}`, node.arg);
      return elementOf(type);
    };

    switch (name) {
      case 'files':
      case 'folders':
        if (type !== 'Folder') fail(`"${name} of" lists what a Folder contains, found ${article(type)}`, node.arg);
        needs('files', node, `"${name} of"`);
        return `array of ${name === 'files' ? 'File' : 'Folder'}`;
      case 'name':
      case 'path':
        if (!isPath(type)) fail(`"${name} of" works on a File or a Folder, found ${article(type)}`, node.arg);
        return 'text';
      case 'rounded':
        if (!isNumber(type) || type === 'exact') fail(`"rounded of" needs a whole or decimal number, found ${article(type)}`, node.arg);
        plainNumber(node.arg);
        if (node.digits) wholeNumber(node.digits, 'the number of digits of "rounded of"');
        return node.digits ? 'decimal' : 'int';
      case 'floor':
      case 'ceil':
        if (!isNumber(type) || type === 'exact') fail(`"${name} of" needs a whole or decimal number, found ${article(type)}`, node.arg);
        plainNumber(node.arg);
        return 'int';
      case 'abs':
        if (!isNumber(type)) fail(`"abs of" needs a number, found ${article(type)}`, node.arg);
        return type;
      case 'root':
        if (!isNumber(type) || type === 'exact') fail(`"root of" needs a whole or decimal number, found ${article(type)}`, node.arg);
        plainNumber(node.arg);
        return 'decimal';
      case 'code':
        if (!isText(type)) fail(`"code of" gives the code of a letter, found ${article(type)}`, node.arg);
        return 'int';
      case 'upper':
      case 'lower':
      case 'capitalize':
      case 'trim':
        if (!isText(type)) fail(`"${name} of" works on a text, found ${article(type)}`, node.arg);
        return 'text';
      case 'random':
        if (!isArray(type)) fail(`"random of" picks an item of an array, a List or a Set, found ${article(type)}`, node.arg);
        return elementOf(type);
      case 'size':
        if (!isArray(type) && !isMap(type) && !isText(type) && type !== 'Document') fail(`"size of" works on an array, a map or a text, found ${article(type)}`, node.arg);
        return 'int';
      case 'first':
      case 'last':
        if (isText(type)) return node.count ? 'text' : 'letter';
        return node.count ? type : needArray();
      case 'top':
      case 'bottom': {
        const item = needArray();
        if (node.by) {
          if (byRule(node, node.by, item, node.arg)) return node.count ? type : item;
          const f = byField(item, node.by);
          node.kind = kindFor(f.type);
          return node.count ? type : item;
        }
        if (!isNumber(item) && !isText(item)) fail(`"${name} of" compares numbers or texts, found ${article(type)}`, node.arg);
        node.kind = kindFor(item);
        return node.count ? type : item;
      }
      case 'sum':
      case 'average': {
        const item = needArray();
        if (!isNumber(item)) fail(`"${name} of" needs an array of numbers, found ${article(type)}`, node.arg);
        node.kind = kindFor(item);
        return name === 'average' ? 'decimal' : item;
      }
      case 'sorted': {
        const item = needArray();
        if (node.by) {
          if (byRule(node, node.by, item, node.arg)) return type;
          node.kind = kindFor(byField(item, node.by).type);
          return type;
        }
        if (item === 'bool') fail('true and false cannot be sorted', node.arg);
        if (isCollection(item)) fail('arrays of arrays cannot be sorted: there is no natural order between two arrays', node.arg);
        node.kind = kindFor(item);
        return type;
      }
      case 'reversed':
        needArray();
        return type;
      case 'unique':
        node.kind = kindFor(needArray());
        return type;
      case 'copy':
        if (type === 'Document') fail('"copy of" a Document is not available yet', node.arg);
        if (isClass(type)) {
          node.fieldCount = allFields(type).length;
          return type;
        }
        if (!isArray(type) && !isMap(type)) fail(`"copy of" works on an array, a map or an object, found ${article(type)}`, node.arg);
        return type;
      case 'keys':
      case 'values':
        if (name === 'keys' && type === 'Document') return 'array of text';
        if (!isMap(type)) fail(`"${name} of" works on a map, found ${article(type)}`, node.arg);
        return `array of ${wrap(mapParts(type)[name === 'keys' ? 'key' : 'value'])}`;
      default:
        fail(`"${name} of" is not available yet`, node);
    }
  }

  function index(node) {
    const type = value(node.collection);
    node.collectionType = type;
    if (isMap(type)) {
      if (node.to) fail('a map is read one key at a time: write ages["Ana"]', node.to);
      const { key, value: v } = mapParts(type);
      const k = value(node.from);
      if (!unify(key, k)) fail(`the keys of ${article(type)} are not ${article(k)}s`, node.from);
      node.kind = kindFor(key);
      return v;
    }
    if (!isArray(type) && !isText(type)) fail(`"[…]" and "pick" work on an array, a map or a text, found ${article(type)}`, node.collection);
    if (isSet(type)) fail('a Set has no positions: use "contains", or go through it with "for_each"', node);
    for (const part of [node.from, node.to].filter(Boolean)) wholeNumber(part, 'a position');
    if (isText(type)) return node.to ? 'text' : 'letter';
    return node.to ? type : elementOf(type);
  }

  /** for_each x in tab / for_each l in "text" */
  function forEachItem(node) {
    if (node.collection.type === 'Variable' && isChoice(node.collection.name) && !lookup(node.collection.name)) {
      return forEachChoice(node);
    }
    const type = value(node.collection);
    if (!isArray(type) && !isText(type)) {
      fail(`"for_each" goes through an array, a text or a range, found ${article(type)}${isMap(type) ? ' (use "keys of")' : ''}`, node.collection);
    }
    node.collectionType = type;
    const itemType = isText(type) ? 'letter' : elementOf(type);
    const position = { line: node.nameLine, column: node.nameColumn };
    let symbol = scope.symbols.get(node.name);
    if (!symbol) {
      if (globalByName.has(node.name)) fail(`"${node.name}" already exists (a constant): choose another name for the counter of the "for_each"`, position);
      symbol = define(node.name, 'counter', itemType, position, { inferred: true });
    } else if (symbol.kind !== 'counter' || symbol.type !== itemType) {
      fail(`"${node.name}" already exists (line ${symbol.line}): choose another name for the item of the "for_each"`, position);
    }
    node.storage = symbol.storage;
    node.snapSlot = hiddenSlot();
    node.sizeSlot = hiddenSlot();
    node.indexSlot = hiddenSlot();
    loop(`the "for_each" at line ${node.line}`, () => {
      scope.assigned.add(node.name);
      node.body.forEach(statement);
    });
  }

  /** add, remove, replace, put, [ ] =, clear, reverse, sort, truncate */
  function collectionStatement(node) {
    const verbs = { Add: 'add', Remove: 'remove', RemovePick: 'remove', Replace: 'replace', Put: 'put', IndexAssign: 'change', Clear: 'clear', Reverse: 'reverse', Sort: 'sort', Truncate: 'truncate' };
    const verb = verbs[node.type];
    const symbol = mutableTarget(node.target, verb);
    const type = symbol.type;
    if (isSet(type) && ['RemovePick', 'Replace', 'IndexAssign', 'Sort', 'Reverse', 'Truncate'].includes(node.type)) {
      fail(`a Set has no positions and no order: "${verb}" does not work on it`, node.target);
    }
    if (isSet(type) && node.type === 'Add' && node.at) fail('a Set has no positions: write "add x to the_set"', node.at);
    node.targetStorage = symbol.storage;
    node.targetPath = node.target.path ?? null;
    node.targetType = type;
    const notFor = () => fail(`"${verb}" does not work on ${article(type)}${isText(type) ? ' for now' : ''}`, node.target);

    switch (node.type) {
      case 'Add': {
        if (node.near) {
          if (!isArray(type) || isSet(type)) fail(`"add … ${node.near === 'ahead' ? 'ahead of' : 'behind'}" works on an array or a List, found ${article(type)}`, node.target);
          const v = value(node.value);
          const r = value(node.reference);
          if (unify(elementOf(type), v) !== elementOf(type)) fail(`"${node.target.name}" is ${article(type)}, it cannot receive ${article(v)}`, node.value);
          if (!unify(elementOf(type), r)) fail(`${article(type)} cannot contain ${article(r)}`, node.reference);
          coerce(node.value, elementOf(type));
          coerce(node.reference, elementOf(type));
          node.mode = 'near';
          node.kind = kindFor(elementOf(type));
          return;
        }
        if (type === 'File') {
          const v = value(node.value);
          if (isCallable(v)) fail('an action cannot be written in a file', node.value);
          node.mode = 'file';
          node.valueType = v;
          needs('files', node, '"add … to" a file');
          return;
        }
        const v = value(node.value, { allowEmpty: true, allowUnion: true });
        if (isArray(type) && isUnion(elementOf(type))) {
          // add nothing / add 7 / add "x" to an array of (int or text or nothing)
          const item = elementOf(type);
          const nothingOk = v === 'nothing' && (item === 'anything' || unionMembers(item).includes('nothing'));
          if (v !== item && !nothingOk && !fitsUnion(item, v)) fail(`"${node.target.name}" is ${article(type)}, it cannot receive ${article(v)}`, node.value);
          if (node.at) wholeNumber(node.at, 'the position of "add … at"');
          coerce(node.value, item);
          node.mode = isSet(type) ? 'set' : 'item';
          node.kind = kindFor(item);
          return;
        }
        if (isText(type)) {
          if (type === 'letter') fail('a letter is one character: add to a text instead', node.target);
          if (!isText(v)) fail(`add a text or a letter to a text, not ${article(v)} (write it inside a text: "{x}")`, node.value);
          if (node.at) fail('"at" is not available for texts yet', node.at);
          node.mode = 'text';
          return;
        }
        if (!isArray(type)) notFor();
        const item = elementOf(type);
        if (isArray(v) && !(isCollection(item) && unify(item, v) === item)) {
          const items = elementOf(v) === '?' ? item : unify(item, elementOf(v));
          if (items !== item) fail(`cannot add ${article(v)} to ${article(type)}`, node.value);
          if (node.at) fail('"at" adds one item at a time', node.at);
          node.mode = isSet(type) ? 'set_extend' : 'extend';
          node.kind = kindFor(item);
          return;
        }
        const exactLiteral = item === 'exact' && node.value.type === 'Number' && node.value.isDecimal;
        if (!exactLiteral && (item === 'decimal' ? !isNumber(v) || v === 'exact' : item === 'text' ? !isText(v) : isCollection(item) ? unify(item, v) !== item : isNumber(item) ? unify(item, v) !== item : v !== item) && !subtype(v, item)) {
          // a child goes where its parent is expected: add a RareBook to an array of Book
          fail(`"${node.target.name}" is ${article(type)}, it cannot receive ${article(v)}`, node.value);
        }
        coerce(node.value, item);
        copyInto(node.value);
        if (node.at) wholeNumber(node.at, 'the position of "add … at"');
        node.mode = isSet(type) ? 'set' : 'item';
        node.kind = kindFor(item);
        return;
      }
      case 'Remove': {
        if (isMap(type)) {
          if (node.all) fail('a map has each key once: write "remove key from map"', node);
          const k = value(node.value);
          if (!unify(mapParts(type).key, k)) fail(`the keys of ${article(type)} are not ${article(k)}s`, node.value);
          coerce(node.value, mapParts(type).key);
          node.mode = 'map';
          node.kind = kindFor(mapParts(type).key);
          return;
        }
        if (!isArray(type)) notFor();
        const v = value(node.value, { allowUnion: true });
        const unionItem = isUnion(elementOf(type)) && (v === 'nothing' || fitsUnion(elementOf(type), v));
        if (!unify(elementOf(type), v) && !unionItem) fail(`${article(type)} cannot contain ${article(v)}`, node.value);
        coerce(node.value, elementOf(type));
        node.mode = 'array';
        node.kind = kindFor(elementOf(type));
        return;
      }
      case 'RemovePick':
        if (!isArray(type)) notFor();
        for (const part of [node.from, node.to].filter(Boolean)) wholeNumber(part, 'a position');
        return;
      case 'Replace': {
        if (!isArray(type)) notFor();
        const item = elementOf(type);
        const a = value(node.from);
        const b = value(node.to);
        if (!unify(item, a)) fail(`${article(type)} cannot contain ${article(a)}`, node.from);
        if (unify(item, b) !== item) fail(`"${node.target.name}" is ${article(type)}, it cannot receive ${article(b)}`, node.to);
        coerce(node.from, item);
        coerce(node.to, item);
        node.kind = kindFor(item);
        return;
      }
      case 'Put': {
        if (!isMap(type)) fail(`"put … in … at" works on a map${isArray(type) ? ': for an array, write tab[2] = value' : ''}, found ${article(type)}`, node.target);
        const { key, value: v } = mapParts(type);
        const k = value(node.key);
        const val = value(node.value);
        if (!unify(key, k)) fail(`the keys of ${article(type)} are not ${article(k)}s`, node.key);
        if (unify(v, val) !== v) fail(`the values of ${article(type)} are not ${article(val)}s`, node.value);
        coerce(node.key, key);
        coerce(node.value, v);
        copyInto(node.value);
        node.kind = kindFor(key);
        return;
      }
      case 'IndexAssign': {
        if (isMap(type)) {
          const { key, value: v } = mapParts(type);
          const k = value(node.index);
          const val = value(node.value);
          if (!unify(key, k)) fail(`the keys of ${article(type)} are not ${article(k)}s`, node.index);
          if (unify(v, val) !== v) fail(`the values of ${article(type)} are not ${article(val)}s`, node.value);
          coerce(node.index, key);
          coerce(node.value, v);
          copyInto(node.value);
          node.mode = 'map';
          node.kind = kindFor(key);
          return;
        }
        if (!isArray(type)) notFor();
        wholeNumber(node.index, 'a position');
        const val = value(node.value);
        if (unify(elementOf(type), val) !== elementOf(type)) fail(`"${node.target.name}" is ${article(type)}, it cannot receive ${article(val)}`, node.value);
        coerce(node.value, elementOf(type));
        copyInto(node.value);
        node.mode = 'array';
        return;
      }
      case 'Clear':
        if (!isArray(type)) notFor();
        return;
      case 'Reverse':
        if (!isArray(type)) notFor();
        return;
      case 'Sort': {
        if (!isArray(type)) notFor();
        const item = elementOf(type);
        if (node.by) {
          if (byRule(node, node.by, item, node.target.path ?? { type: 'Variable', name: node.target.name, line: node.target.line, column: node.target.column })) return;
          node.kind = kindFor(byField(item, node.by).type);
          return;
        }
        if (isClass(item)) fail(`objects are sorted by one of their fields: write "sort ${node.target.name} by …"`, node.target);
        if (item === 'bool') fail('true and false cannot be sorted', node.target);
        if (isCollection(item)) fail('arrays of arrays cannot be sorted: there is no natural order between two arrays', node.target);
        node.kind = kindFor(item);
        return;
      }
      case 'Truncate':
        wholeNumber(node.count, 'the number of items to keep');
        if (isText(type) && type === 'text') {
          node.mode = 'text';
          return;
        }
        if (!isArray(type)) notFor();
        node.mode = 'array';
        return;
    }
  }

  // ---------- classes and choices ----------

  /** Every field of a class, the fields of its parent first. */
  function allFields(name) {
    return classes.get(name).fields;
  }

  function findField(className, fieldName) {
    return allFields(className).find((f) => f.name === fieldName);
  }

  function findMethod(className, methodName) {
    for (let c = classes.get(className); c; c = c.parent ? classes.get(c.parent) : null) {
      const m = c.methods.get(methodName);
      if (m) return m;
    }
    return null;
  }

  /**
   * "by rule": a rule (an action or a function) gives the key of each item. The keys are made by
   * "each item of the collection becomes rule(item)" (node.keys); the runtime sorts by them.
   * Returns the type of the keys, or null if "by" names a field.
   */
  function byRule(node, by, itemType, collection) {
    const isField = by.name && isClass(itemType) && findField(itemType, by.name);
    if (isField) return null;
    const named = by.name && (functions.has(by.name) || (lookup(by.name) && isCallable(lookup(by.name).type)));
    if (!by.rule && !named) return null;
    const item = `#item${node.line}_${node.column}`;
    const callee = by.rule ?? { type: 'Variable', name: by.name, line: by.line, column: by.column };
    node.keys = {
      type: 'Each', name: item, nameLine: by.line, nameColumn: by.column, collection: structuredClone(collection),
      body: { type: 'CallValue', callee, name: by.name ?? 'the rule', args: [{ name: null, byRef: false, value: { type: 'Variable', name: item, line: by.line, column: by.column } }], line: by.line, column: by.column },
      line: by.line, column: by.column,
    };
    const keys = value(node.keys);
    const key = elementOf(keys);
    if (!isNumber(key) && !isText(key)) fail(`a rule for "by" gives a number or a text for each item, not ${article(key)}`, by);
    node.kind = kindFor(key);
    return key;
  }

  function byField(itemType, by) {
    if (!isClass(itemType)) fail(`"by" sorts objects by one of their fields, but the items are ${article(itemType)}s`, by);
    const f = findField(itemType, by.name);
    if (!f) fail(`${article(itemType)} has no field "${by.name}" (fields: ${allFields(itemType).map((x) => x.name).join(', ')})`, by);
    if (!isNumber(f.type) && !isText(f.type)) fail(`objects are sorted by a number or a text, but "${by.name}" is ${article(f.type)}`, by);
    by.index = f.index;
    return f;
  }

  /** Is this member visible from here? (private: only through "my") */
  function checkVisibility(member, object, node, writing) {
    const throughMy = object.type === 'My';
    if (member.visibility === 'private' && !throughMy) {
      fail(`"${member.name}" is private: only the functions of ${member.owner} can use it (through "my")`, node);
    }
    if (writing && member.visibility === 'readonly' && !throughMy) {
      fail(`"${member.name}" is readonly: it can be read, but only the functions of ${member.owner} can change it`, node);
    }
  }

  /** Registers the classes, objects and choices of the program, before anything else. */
  function collectTypes(body) {
    for (const node of body) {
      if (node.type === 'AbilityDef') {
        if (classes.has(node.name) || choices.has(node.name) || abilities.has(node.name) || BUILT_IN.includes(node.name)) fail(`"${node.name}" is already defined`, node);
        const methods = new Map();
        for (const m of node.methods) {
          if (methods.has(m.name)) fail(`"${m.name}" is listed twice in ${node.name}`, m);
          methods.set(m.name, m);
        }
        abilities.set(node.name, { node, methods });
      }
    }
    for (const node of body) {
      if (node.type === 'ChoiceDef') {
        if (classes.has(node.name) || choices.has(node.name)) fail(`"${node.name}" is already defined`, node);
        choices.set(node.name, { node, values: node.values });
      }
      if (node.type === 'ClassDef') {
        if (BUILT_IN.includes(node.name)) fail(`"${node.name}" is a built-in object of Paragraph, choose another name`, node);
        if (classes.has(node.name) || choices.has(node.name)) fail(`"${node.name}" is already defined`, node);
        classes.set(node.name, { node, parent: node.parent?.name ?? null, fields: [], methods: new Map(), ready: false });
      }
    }
    for (const name of classes.keys()) prepareClass(name, []);
  }

  function prepareClass(name, chain) {
    const cls = classes.get(name);
    if (cls.ready) return;
    if (chain.includes(name)) fail(`the class "${name}" comes from itself (${[...chain, name].join(' → ')})`, cls.node);
    const node = cls.node;
    let fields = [];
    if (cls.parent) {
      if (!classes.has(cls.parent)) fail(`unknown class "${cls.parent}"`, node.parent);
      if (classes.get(cls.parent).node.kind === 'object') fail(`"${cls.parent}" is a unique object, a class cannot come from it`, node.parent);
      prepareClass(cls.parent, [...chain, name]);
      fields = classes.get(cls.parent).fields.map((f) => ({ ...f }));
    }
    for (const f of node.fields) {
      if (fields.some((x) => x.name === f.name)) fail(`the field "${f.name}" is already in ${name}${cls.parent ? ` (or in ${cls.parent})` : ''}`, f);
      f.varType = normalizeType(f.varType);
      if (isUnion(f.varType)) checkUnionType(f.varType, f);
      else checkDeclaredType(f.varType, f);
      fields.push({ name: f.name, type: f.varType, defaultValue: f.defaultValue, visibility: f.visibility, index: fields.length + 1, owner: name, line: f.line, column: f.column }); // field 0: the class
    }
    cls.fields = fields;
    for (const m of node.methods) {
      if (cls.methods.has(m.name)) fail(`the function "${m.name}" is already defined in ${name}`, m);
      if (fields.some((f) => f.name === m.name)) fail(`"${m.name}" is already a field of ${name}`, m);
      cls.methods.set(m.name, { node: m, specs: new Map(), used: true, owner: name, visibility: m.visibility, name: m.name });
    }
    // a function written again in a child class keeps the same parameters (so any version can be called)
    if (cls.parent) {
      for (const m of node.methods) {
        const inherited = findMethod(cls.parent, m.name);
        if (inherited && inherited.node.params.length !== m.params.length && m.name !== 'create') {
          fail(`"${m.name}" has ${inherited.node.params.length} parameter(s) in ${inherited.owner}: written again in ${name}, it must have the same number`, m);
        }
      }
    }
    // "can Printable": every function of the ability is defined, with the same number of parameters
    for (const a of node.abilities ?? []) {
      const ability = abilities.get(a.name);
      if (!ability) fail(`unknown ability "${a.name}"${isClass(a.name) ? ` (${a.name} is a class: write "from ${a.name}")` : ''}`, a);
      for (const sig of ability.methods.values()) {
        const m = findMethod(name, sig.name);
        if (!m) fail(`${name} can ${a.name} but does not define "${sig.name}"`, a);
        if (m.node.params.length !== sig.params.length) fail(`"${sig.name}" has ${sig.params.length} parameter(s) in ${a.name}, but ${m.node.params.length} in ${name}`, m.node);
      }
    }
    cls.ready = true;
    // default values: constants and literals only
    for (const f of fields) {
      if (!f.defaultValue || f.owner !== name) continue;
      const saved = scope;
      scope = createScope('function', name);
      try {
        const type = value(structuredClone(f.defaultValue), { allowEmpty: true });
        checkFits(f.name, { type: f.type, inferred: false, line: f.line }, type, f.defaultValue);
      } finally {
        scope = saved;
      }
    }
  }

  /** The value a field gets when nothing is said: 0, "", false, an empty array… */
  function zeroValue(type) {
    return { zero: type };
  }

  function newObject(node) {
    const cls = classes.get(node.className);
    if (!cls) {
      if (isChoice(node.className)) fail(`"${node.className}" is a choice, not a class: write "${node.className}.${choices.get(node.className).values[0]}"`, node);
      fail(`unknown class "${node.className}"`, node);
    }
    if (cls.node.kind === 'object' && !node.internal) fail(`"${node.className}" is a unique object: use it directly, without "new"`, node);
    const fields = cls.fields;
    node.fieldCount = fields.length;
    node.tempSlot = hiddenSlot();
    const create = findMethod(node.className, 'create');
    const inits = new Array(fields.length).fill(null);

    if (create) {
      // every field gets its default (or zero) value, then "create" receives the values given to new
      fields.forEach((f, i) => {
        inits[i] = f.defaultValue ? { value: structuredClone(f.defaultValue) } : zeroValue(f.type);
      });
      const fake = { type: 'Call', name: 'create', args: node.args, line: node.line, column: node.column };
      const resolved = methodArguments(create, fake, node.className);
      node.create = resolved;
    } else {
      const given = new Array(fields.length).fill(null);
      let positional = 0;
      let namedSeen = false;
      for (const arg of node.args) {
        if (arg.byRef) fail('"&" is not used with "new"', arg);
        let index;
        if (arg.name) {
          namedSeen = true;
          index = fields.findIndex((f) => f.name === arg.name);
          if (index < 0) fail(`${node.className} has no field "${arg.name}" (fields: ${fields.map((f) => f.name).join(', ')})`, arg);
        } else {
          if (namedSeen) fail('a value without a name cannot come after a named value: put the named values last', arg);
          index = positional++;
          if (index >= fields.length) fail(`${node.className} has ${fields.length} field${fields.length === 1 ? '' : 's'}, but "new" receives more values`, arg);
        }
        if (given[index]) fail(`the field "${fields[index].name}" is given twice`, arg);
        given[index] = arg;
      }
      fields.forEach((f, i) => {
        if (given[i]) inits[i] = { value: given[i].value, given: true };
        else if (f.defaultValue) inits[i] = { value: structuredClone(f.defaultValue) };
        else if (isClass(f.type)) fail(`"new ${node.className}" needs a value for "${f.name}"`, node);
        else if (!node.internal && !isCollection(f.type) && !(isUnion(f.type) && (f.type === 'anything' || unionMembers(f.type).includes('nothing')))) fail(`"new ${node.className}" needs a value for "${f.name}" (it has no default value)`, node);
        else inits[i] = zeroValue(f.type);
      });
    }
    inits.forEach((init, i) => {
      if (!init.value) return;
      const type = value(init.value, { allowEmpty: true });
      checkFits(fields[i].name, { type: fields[i].type, inferred: false, line: fields[i].line }, type, init.value);
      init.copy = readsCollection(init.value);
    });
    node.inits = inits;
    node.valueType = node.className;
    return node.valueType;
  }

  function memberOf(node) {
    const type = value(node.object);
    if (!isObjectType(type)) fail(`"." reads a field of an object, but this is ${article(type)}`, node.object);
    return type;
  }

  // Fields of the built-in values: d.year, t.hour, dt.date, break_time.minutes…
  const MOMENT_FIELDS = {
    Date: { year: [0, 'int'], month: [1, 'int'], day: [2, 'int'], weekday: [3, 'text'] },
    Time: { hour: [4, 'int'], minute: [5, 'int'], second: [6, 'decimal'] },
    DateTime: { year: [0, 'int'], month: [1, 'int'], day: [2, 'int'], weekday: [3, 'text'], hour: [4, 'int'], minute: [5, 'int'], second: [6, 'decimal'], date: [7, 'Date'], time: [8, 'Time'] },
  };
  const DURATION_FIELDS = { milliseconds: 0, seconds: 1, minutes: 2, hours: 3, days: 4, weeks: 5, months: 6, years: 7 };

  function builtInField(node, type) {
    if (type === 'Document') {
      node.docField = true;
      node.valueType = 'Document';
      return 'Document';
    }
    if (isMoment(type)) {
      const f = MOMENT_FIELDS[type][node.field];
      if (!f) fail(`${article(type)} has no field "${node.field}" (fields: ${Object.keys(MOMENT_FIELDS[type]).join(', ')})`, node);
      node.momentField = { code: f[0], kind: MOMENTS.indexOf(type) };
      node.valueType = f[1];
      return f[1];
    }
    if (type === 'Duration') {
      if (!(node.field in DURATION_FIELDS)) fail(`a Duration has no field "${node.field}" (fields: ${Object.keys(DURATION_FIELDS).join(', ')})`, node);
      node.durationField = DURATION_FIELDS[node.field];
      node.valueType = 'decimal';
      return 'decimal';
    }
    return null;
  }

  function fieldAccess(node) {
    // math.pi: a constant of a file used with "use"
    if (node.object.type === 'Variable' && modules.has(node.object.name) && !lookup(node.object.name)) {
      const name = `${node.object.name}.${node.field}`;
      const entry = moduleConstants.get(name);
      if (!entry) {
        if (functions.has(name)) fail(`"${node.field}" is a function of ${node.object.name}.parag: write "${name}(…)"`, node);
        fail(`${node.object.name}.parag has no constant "${node.field}"`, node);
      }
      checkExported(entry, name, node);
      delete node.object;
      delete node.field;
      Object.assign(node, { type: 'Variable', name });
      return expression(node);
    }
    // Color.red: a value of a choice
    if (node.object.type === 'Variable' && isChoice(node.object.name) && !lookup(node.object.name)) {
      const choice = choices.get(node.object.name);
      const index = choice.values.indexOf(node.field);
      if (index < 0) fail(`${node.object.name} has no choice "${node.field}" (${choice.values.join(', ')})`, node);
      Object.assign(node, { type: 'ChoiceValue', choice: node.object.name, index });
      node.valueType = node.choice;
      return node.valueType;
    }
    const objectType = value(node.object);
    const builtIn = builtInField(node, objectType);
    if (builtIn) return builtIn;
    const type = memberOf(node);
    if (isAbility(type)) fail(`${type} is an ability: it has functions, not fields (check first, like "if x is Book")`, node);
    const f = findField(type, node.field);
    if (!f) {
      if (findMethod(type, node.field)) fail(`"${node.field}" is a function of ${type}: write "${node.field}()" to use it`, node);
      fail(`${article(type)} has no field "${node.field}" (fields: ${allFields(type).map((x) => x.name).join(', ') || 'none'})`, node);
    }
    checkVisibility(f, node.object, node, false);
    node.fieldIndex = f.index;
    node.valueType = f.type;
    return f.type;
  }

  /** Matches the values given to a method; "my" is the hidden first parameter. */
  function methodArguments(method, node, className) {
    const args = resolveArguments(method, node);
    const types = [];
    const refs = [];
    args.forEach((arg, i) => {
      const param = method.node.params[i];
      if (param.byRef !== Boolean(arg.byRef)) {
        fail(param.byRef ? `the parameter "${param.name}" is written "&${param.name}": give a variable with "&"` : `"${method.name}" does not change "${param.name}": remove the "&"`, arg);
      }
      if (arg.byRef) expression(arg.value);
      else {
        value(arg.value, { allowUnion: true });
        arg.copy = readsCollection(arg.value);
      }
      types.push(arg.value.valueType);
      refs.push(Boolean(arg.byRef));
    });
    const spec = specialize(method, types, refs, node, className);
    return { spec, args };
  }

  function methodCall(node) {
    // math.double_it(4): a function of a file used with "use"
    if (node.object.type === 'Variable' && modules.has(node.object.name) && !lookup(node.object.name)) {
      const name = `${node.object.name}.${node.name}`;
      const fn = functions.get(name);
      if (!fn) fail(`${node.object.name}.parag has no function "${node.name}"`, node);
      checkExported(fn.node, name, node);
      delete node.object;
      Object.assign(node, { type: 'Call', name });
      return call(node);
    }
    const type = memberOf(node);
    if (isAbility(type)) return dispatchedCall(node, type);
    const method = findMethod(type, node.name);
    if (method && concreteSubtypes(type).some((c) => findMethod(c, node.name) !== method)) return dispatchedCall(node, type);
    if (!method) {
      if (findField(type, node.name)) fail(`"${node.name}" is a field of ${type}, not a function: write "….${node.name}" without "()"`, node);
      fail(`${article(type)} has no function "${node.name}"`, node);
    }
    if (node.name === 'create') fail('"create" runs by itself when the object is made with "new"', node);
    checkVisibility(method, node.object, node, false);
    const { spec, args } = methodArguments(method, node, type);
    node.spec = spec;
    node.resolvedArgs = [{ name: 'my', byRef: false, value: node.object }, ...args];
    const results = spec.checking ? spec.assumed : spec.returnTypes;
    if (results.length === 0) node.valueType = 'void';
    else if (results.length === 1) node.valueType = results[0];
    else {
      node.valueType = 'tuple';
      node.valueTypes = results;
    }
    return node.valueType;
  }

  /**
   * t.print() where t is a Printable (or a Person whose children write print again): one version of the
   * function per class that can be found there; the right one is chosen while the program runs.
   */
  function dispatchedCall(node, type) {
    const targets = concreteSubtypes(type).map((c) => ({ className: c, method: findMethod(c, node.name) }));
    const ability = isAbility(type) ? abilities.get(type) : null;
    if (ability && !ability.methods.has(node.name)) {
      fail(`${type} has no function "${node.name}" (functions: ${[...ability.methods.keys()].join(', ')})`, node);
    }
    if (targets.length === 0) fail(`no class can ${type} yet: "${node.name}" can never run`, node);
    if (node.name === 'create') fail('"create" runs by itself when the object is made with "new"', node);
    const first = targets[0].method;
    for (const t of targets) checkVisibility(t.method, node.object, node, false);
    if (node.args.some((a) => a.name)) fail(`"${node.name}" may be written differently in each class: give its values without names`, node);
    const args = resolveArguments(first, node);
    const types = [];
    const refs = [];
    args.forEach((arg) => {
      if (arg.byRef) expression(arg.value);
      else {
        value(arg.value, { allowUnion: true });
        arg.copy = readsCollection(arg.value);
      }
      types.push(arg.value.valueType);
      refs.push(Boolean(arg.byRef));
    });
    let results = null;
    node.dispatch = targets.map((t) => {
      const spec = specialize(t.method, types, refs, node, t.className);
      const r = spec.checking ? spec.assumed : spec.returnTypes;
      if (results === null) results = r;
      else {
        if (r.length !== results.length) fail(`"${node.name}" gives ${r.length} value(s) in ${t.className}, but ${results.length} in ${targets[0].className}`, node);
        results = results.map((x, i) => {
          const u = unify(x, r[i]);
          if (!u) fail(`"${node.name}" gives ${article(r[i])} in ${t.className}, but ${article(x)} in ${targets[0].className}`, node);
          return u;
        });
      }
      return { className: t.className, spec };
    });
    node.objectSlot = hiddenSlot();
    node.functionSlot = hiddenSlot();
    node.resolvedArgs = [{ name: 'my', byRef: false, value: { type: 'Slot', slot: node.objectSlot } }, ...args];
    node.spec = { label: null, returnTypes: results };
    if (results.length === 0) node.valueType = 'void';
    else if (results.length === 1) node.valueType = results[0];
    else {
      node.valueType = 'tuple';
      node.valueTypes = results;
    }
    return node.valueType;
  }

  function forEachChoice(node) {
    const choice = choices.get(node.collection.name);
    node.choiceCount = choice.values.length;
    const position = { line: node.nameLine, column: node.nameColumn };
    let symbol = scope.symbols.get(node.name);
    if (!symbol) symbol = define(node.name, 'counter', node.collection.name, position, { inferred: true });
    else if (symbol.kind !== 'counter' || symbol.type !== node.collection.name) {
      fail(`"${node.name}" already exists (line ${symbol.line}): choose another name for the item of the "for_each"`, position);
    }
    node.storage = symbol.storage;
    node.indexSlot = hiddenSlot();
    loop(`the "for_each" at line ${node.line}`, () => {
      scope.assigned.add(node.name);
      node.body.forEach(statement);
    });
  }

  // ---------- built-in objects (v0.10) ----------

  function newBuiltIn(node) {
    const name = node.className;
    const args = node.args;
    for (const arg of args) if (arg.name || arg.byRef) fail(`"new ${name}" takes plain values, without names or "&"`, arg);
    const types = () => args.map((a) => value(a.value));

    if (name === 'List' || name === 'Set') {
      if (node.ofType) checkDeclaredType(`array of ${node.ofType}`, node);
      let item = node.ofType ?? '?';
      for (const t of types()) {
        const merged = item === '?' ? t : unify(item, t);
        if (!merged || (node.ofType && merged !== node.ofType)) fail(`all the items of a ${name} have the same type: found ${article(item)} and ${article(t)}`, node);
        item = merged;
      }
      if (item !== '?' && !isItem(item)) fail(`a ${name} contains simple values, choices, dates or objects`, node);
      for (const a of args) coerce(a.value, item);
      if (isCollection(item)) fail(`a ${name} contains simple values or objects; for arrays of arrays, write "array of ${item}"`, node);
      node.tempSlot = hiddenSlot();
      node.kind = kindFor(item);
      node.valueType = `${name} of ${wrap(item)}`;
      return node.valueType;
    }
    if (isPath(name)) {
      if (node.ofType) fail(`"of" is only for List and Set`, node);
      const t = types();
      if (t.length !== 1 || !isText(t[0])) fail(`"new ${name}" takes the path of the ${name.toLowerCase()}, like new ${name}("${name === 'File' ? 'notes.txt' : 'docs'}")`, node);
      node.valueType = name;
      return name;
    }
    if (args.length && (name === 'Document')) fail('"new Document" takes no value: add the fields afterwards, like "doc.name = …"', node);
    if (name === 'Document') {
      node.valueType = 'Document';
      return 'Document';
    }
    if (args.length && (node.ofType)) fail(`"of" is only for List and Set`, node);
    const t = types();
    args.forEach((a) => plainNumber(a.value));
    const is = (...expected) => t.length === expected.length && expected.every((e, i) => (e === 'number' ? isNumber(t[i]) : e === 'text' ? isText(t[i]) : t[i] === e));
    const forms = {
      Date: [['text', 'parse'], ['number', 'number', 'number', 'parts']],
      Time: [['text', 'parse'], ['number', 'number', 'parts2'], ['number', 'number', 'number', 'parts']],
      DateTime: [['text', 'parse'], ['Date', 'Time', 'parts']],
      Duration: [['text', 'parse']],
    };
    const help = {
      Date: 'new Date(2026, 11, 29) or new Date("2026-11-29")',
      Time: 'new Time(14, 30) or new Time("14:30")',
      DateTime: 'new DateTime("2026-11-29 14:30") or new DateTime(a_date, a_time)',
      Duration: 'new Duration("2h 30m"), or simply 2 hours + 30 minutes',
    };
    const form = forms[name].find((f) => is(...f.slice(0, -1)));
    if (!form) fail(`"new ${name}" is written ${help[name]}`, node);
    node.form = form.at(-1);
    node.valueType = name;
    return name;
  }

  /** Dates and durations in calculations. Returns the type, or null if this is not about time. */
  function timeArithmetic(node, left, right) {
    const op = node.operator;
    const timeLike = (t) => isMoment(t) || t === 'Duration';
    if (!timeLike(left) && !timeLike(right)) return null;
    if (['<', '>', '<=', '>=', '==', '!='].includes(op)) {
      if (left !== right) fail(`cannot compare ${article(left)} with ${article(right)}`, node);
      if (left === 'Duration') node.durationCompare = true;
      return 'bool';
    }
    if (op === '+' && isMoment(left) && right === 'Duration') node.time = { kind: 'add', moment: left };
    else if (op === '+' && left === 'Duration' && isMoment(right)) node.time = { kind: 'add', moment: right, swap: true };
    else if (op === '-' && isMoment(left) && right === 'Duration') node.time = { kind: 'sub', moment: left };
    else if (op === '-' && isMoment(left) && left === right) node.time = { kind: 'diff', moment: left };
    else if ((op === '+' || op === '-') && left === 'Duration' && right === 'Duration') node.time = { kind: op === '+' ? 'dur_add' : 'dur_sub' };
    else if (op === '*' && left === 'Duration' && isNumber(right)) node.time = { kind: 'scale' };
    else if (op === '*' && isNumber(left) && right === 'Duration') node.time = { kind: 'scale', swap: true };
    else fail(`"${op}" cannot be used between ${article(left)} and ${article(right)}`, node);
    if (node.time.kind === 'diff' || node.time.kind.startsWith('dur') || node.time.kind === 'scale') return 'Duration';
    return node.time.moment;
  }

  /** value as type */
  function conversion(node) {
    const from = value(node.value);
    const to = node.targetType;
    checkDeclaredType(to, node);
    if (to === 'hex' || to === 'binary') {
      if (!isWhole(from)) fail(`"as ${to}" writes a whole number, found ${article(from)}`, node.value);
      node.mode = to;
      node.fromType = from;
      node.valueType = 'text';
      return 'text';
    }
    if (isWhole(to) && to !== 'int' || to === 'float' || to === 'exact' || (to === 'int' && (from === 'exact' || (isWhole(from) && from !== 'int')))) {
      node.fromType = from;
      node.valueType = to;
      if (isText(from)) node.mode = to === 'exact' ? 'parse_exact' : to === 'float' ? 'parse_float' : 'parse_check';
      else if (from === 'exact') node.mode = isWhole(to) ? 'exact_whole' : to === 'float' ? 'exact_float' : 'same';
      else if (isNumber(from)) node.mode = to === 'exact' ? 'to_exact' : to === 'float' ? 'to_float' : 'check';
      else fail(`cannot convert ${article(from)} into ${article(to)}`, node);
      if (from === to) node.mode = 'same';
      node.code = isWhole(to) ? wholeCode(to) : null;
      node.wrap = scope.unsafe > 0;
      return to;
    }
    if (to === 'decimal' && from === 'exact') {
      node.mode = 'exact_decimal';
      node.fromType = from;
      node.valueType = to;
      return to;
    }
    const modes = {
      text: () => (isCallable(from) ? null : 'text'),
      int: () => (isNumber(from) ? 'whole' : isText(from) ? 'parse_whole' : from === 'Document' ? 'doc_whole' : null),
      decimal: () => (isNumber(from) ? 'same' : isText(from) ? 'parse_number' : from === 'Document' ? 'doc_number' : null),
      bool: () => (isText(from) ? 'parse_bool' : from === 'Document' ? 'doc_bool' : null),
      letter: () => (isText(from) ? 'parse_letter' : isWhole(from) ? 'code_letter' : null),
      Document: () => (isText(from) ? 'parse_json' : null),
      Date: () => (isText(from) ? 'parse_date' : from === 'DateTime' ? 'datetime_date' : from === 'Document' ? 'doc_date' : null),
      Time: () => (isText(from) ? 'parse_time' : from === 'DateTime' ? 'datetime_time' : from === 'Document' ? 'doc_time' : null),
      DateTime: () => (isText(from) ? 'parse_datetime' : from === 'Document' ? 'doc_datetime' : null),
      Duration: () => (isText(from) ? 'parse_duration' : from === 'Document' ? 'doc_duration' : null),
    };
    let mode = from === to ? 'same' : modes[to]?.() ?? null;
    if (to === 'text' && from === 'text') mode = 'same';
    if (!mode) fail(`cannot convert ${article(from)} into ${article(to)}`, node);
    node.mode = mode;
    node.fromType = from;
    node.valueType = to;
    return to;
  }

  /** doc.a.b = value: missing levels are created, the value becomes a document leaf. */
  function documentAssign(node) {
    const target = node.target;
    for (let part = target.object; part.type === 'Field' && part.docField; part = part.object) part.autoCreate = true;
    const type = value(node.expression);
    if (node.share && type !== 'Document') fail(`"has" shares an object; for ${article(type)}, write "….${target.field} = …"`, node.expression);
    const kinds = { int: 0, decimal: 0, text: 1, letter: 2, bool: 3, Document: 5 };
    if (type in kinds) node.docKind = kinds[type];
    else if (isNumber(type)) {
      node.docKind = 0;
      plainNumber(node.expression); // exact and bigint become ordinary numbers
      node.docNumber = type;
    } else if (isMoment(type) || type === 'Duration' || isPath(type) || isChoice(type)) {
      node.docKind = 1;
      node.docText = type; // written as a text: "2026-11-30"
    }
    else if (isArray(type) && isSimple(elementOf(type))) {
      node.docKind = 6;
      node.docAux = kindFor(elementOf(type));
    } else fail(`a document holds numbers, texts, true or false, lists of them, and other documents, not ${article(type)}`, node.expression);
    node.document = true;
  }

  // ---------- functions ----------

  /** Matches the arguments of a call with the parameters of the function. */
  function resolveArguments(fn, node) {
    const params = fn.node.params;
    const given = new Array(params.length).fill(null);
    let positional = 0;
    let namedSeen = false;
    for (const arg of node.args) {
      let index;
      if (arg.name) {
        namedSeen = true;
        index = params.findIndex((p) => p.name === arg.name);
        if (index < 0) {
          fail(`"${node.name}" has no parameter "${arg.name}" (parameters: ${params.map((p) => p.name).join(', ') || 'none'})`, arg);
        }
      } else {
        if (namedSeen) fail('a value without a name cannot come after a named value: put the named values last', arg);
        index = positional++;
        if (index >= params.length) {
          fail(`"${node.name}" takes ${params.length} value${params.length === 1 ? '' : 's'}, but it receives more`, arg);
        }
      }
      if (given[index]) fail(`the parameter "${params[index].name}" of "${node.name}" is given twice`, arg);
      given[index] = arg;
    }
    return params.map((param, i) => {
      if (given[i]) return given[i];
      if (param.defaultValue) {
        return { name: param.name, byRef: false, value: structuredClone(param.defaultValue), isDefault: true, line: node.line, column: node.column };
      }
      fail(`"${node.name}" needs a value for "${param.name}"`, node);
    });
  }

  function call(node) {
    if (!functions.has(node.name) && aliases.has(node.name)) node.name = aliases.get(node.name);
    const fn = functions.get(node.name);
    if (!fn && lookup(node.name) && isCallable(lookup(node.name).type)) {
      return callValue(node, { type: 'Variable', name: node.name, line: node.line, column: node.column });
    }
    if (!fn) {
      if (lookup(node.name)) fail(`"${node.name}" is a variable, not a function`, node);
      fail(`unknown function "${node.name}"${didYouMean(node.name, [...functions.keys()].filter((f) => !f.includes('.')))}`, node);
    }
    fn.used = true;
    const args = resolveArguments(fn, node);
    const types = [];
    const refs = [];
    args.forEach((arg, i) => {
      const param = fn.node.params[i];
      if (param.byRef && !arg.byRef) {
        fail(`the parameter "${param.name}" of "${node.name}" is written "&${param.name}": give a variable with "&", like "${node.name}(&x)"`, arg);
      }
      if (!param.byRef && arg.byRef) fail(`"${node.name}" does not change "${param.name}": remove the "&"`, arg);
      if (arg.byRef) {
        const symbol = lookup(arg.value.name);
        if (!symbol) fail(`unknown variable "${arg.value.name}"`, arg.value);
        if (symbol.kind === 'constant' || symbol.kind === 'counter' || symbol.kind === 'captured') {
          fail(`"${arg.value.name}" cannot be changed, so it cannot be given with "&"`, arg.value);
        }
        if (symbol.storage.lockable) fail(`"${arg.value.name}" can be locked: it cannot be given with "&"`, arg.value);
        expression(arg.value); // checks that it has a value, and finds where it lives
      } else if (arg.isDefault) {
        // A default value is computed where the function is called, with constants and literals only.
        const saved = scope;
        scope = createScope('function', node.name);
        try {
          if (param.varType && ['ArrayLiteral', 'MapLiteral'].includes(arg.value.type)) arg.value.expected = param.varType;
          value(arg.value, { allowEmpty: Boolean(param.varType) });
        } finally {
          scope = saved;
        }
      } else {
        value(arg.value, { allowUnion: true });
        arg.copy = readsCollection(arg.value);
      }
      let type = arg.value.valueType;
      if (param.varType) {
        // a parameter with its type: the value given must fit it, and the function sees that type
        checkFits(param.name, { type: param.varType, inferred: false, line: param.line }, type, arg.value);
        type = param.varType;
      }
      types.push(type);
      refs.push(arg.byRef);
    });
    const spec = specialize(fn, types, refs, node);
    node.spec = spec;
    node.resolvedArgs = args;
    const results = spec.checking ? spec.assumed : spec.returnTypes;
    if (results.length === 0) node.valueType = 'void';
    else if (results.length === 1) node.valueType = results[0];
    else {
      node.valueType = 'tuple';
      node.valueTypes = results;
    }
    return node.valueType;
  }

  /** Does this list of instructions always end with a return, whatever path is taken? */
  function alwaysReturns(body) {
    const last = body.at(-1);
    if (!last) return false;
    // oops and quit end the path too: nothing comes after them (v1.5)
    if (last.type === 'Return' || last.type === 'Oops' || last.type === 'Quit') return true;
    if (last.type === 'If') {
      return last.elseBody !== null && last.branches.every((b) => alwaysReturns(b.body)) && alwaysReturns(last.elseBody);
    }
    if (last.type === 'DependingOn') {
      return last.otherwiseBody !== null && last.branches.every((b) => alwaysReturns(b.body)) && alwaysReturns(last.otherwiseBody);
    }
    return false;
  }

  /** The types a function says it gives ("define f gives int, text"), checked once; null if it says nothing. */
  function declaredGives(fn) {
    if (!fn.node.gives) return null;
    if (!fn.declaredGives) {
      fn.declaredGives = fn.node.gives.map((type) => {
        const t = normalizeType(type);
        if (isUnion(t)) return checkUnionType(t, fn.node);
        checkDeclaredType(t, fn.node);
        return t;
      });
    }
    return fn.declaredGives;
  }

  /** Has this body a "return" with a value (not counting the actions and functions written inside it)? */
  function givesValues(nodes) {
    let found = false;
    (function visit(n) {
      if (found || !n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(visit);
      if (n.type === 'Action' || n.type === 'Define' || n.type === 'ClassDef') return;
      if (n.type === 'Return' && n.values.length > 0) found = true;
      for (const key of Object.keys(n)) if (n[key] && typeof n[key] === 'object') visit(n[key]);
    })(nodes);
    return found;
  }

  const sameTypes = (a, b) => a.length === b.length && a.every((t, i) => t === b[i]);

  /** Checks (once per combination of types) the body of a function. */
  function specialize(fn, types, refs, callNode, selfType = null) {
    try {
      return specializeOnce(fn, types, refs, callNode, selfType);
    } catch (error) {
      throw libraryError(error, fn, types, callNode);
    }
  }

  function specializeOnce(fn, types, refs, callNode, selfType = null) {
    const key = (selfType ? `${selfType}|` : '') + types.map((t, i) => (refs[i] ? '&' : '') + t).join(',');
    let spec = fn.specs.get(key);
    if (spec) {
      if (spec.checking) {
        // The function calls itself: use what its earlier "return"s give.
        // a function that never gives a value (no "return x" in its body) gives nothing when it calls itself
        const known = spec.guess ?? spec.partial ?? (givesValues(fn.node.body) ? null : []);
        if (!known) {
          fail(`"${fn.node.name}" calls itself before giving a simple result: put the simple case first, like "if n <= 1: return 1"`, callNode);
        }
        spec.assumed = known;
        spec.usedGuess = known;
      }
      return spec;
    }

    spec = {
      id: specializations.length,
      name: fn.node.name,
      label: (fn.actionId ? `L_action_${fn.actionId}_${specializations.length}` : selfType ? `L_method_${specializations.length}_${selfType}_${fn.node.name}` : `L_fn_${specializations.length}_${fn.node.name}`).replace(/\W/g, '_'),
      name: fn.actionId ? `to_do (line ${fn.node.line})` : selfType ? `${selfType}.${fn.node.name}` : fn.node.name,
      paramTypes: fn.actionId ? ['environment', ...types] : selfType ? [selfType, ...types] : types,
      refs,
      checking: true,
      guess: null,
      partial: null,
      assumed: null,
      usedGuess: null,
    };
    fn.specs.set(key, spec);
    specializations.push(spec);
    // "define f gives Node": the function says what it gives, so it can call itself anywhere (v1.5)
    const declared = declaredGives(fn);
    if (declared) spec.guess = declared;

    for (let attempt = 0; attempt < 5; attempt++) {
      spec.partial = null;
      spec.usedGuess = null;
      const body = structuredClone(fn.node.body);
      const saved = scope;
      scope = createScope('function', fn.node.name);
      scope.spec = spec;
      // a function (or a method) written in a file used with "use" (v1.6)
      scope.otherFile = Boolean(fn.node.module || (selfType && fn.owner && classes.get(fn.owner)?.node.module));
      try {
        if (selfType) scope.self = { type: selfType, storage: { kind: 'frame', slot: scope.slotCount++ } };
        if (fn.actionId) {
          // the hidden first argument: the copies taken when the action was made
          const envSlot = scope.slotCount++;
          actionsById.get(fn.actionId).captures.forEach((c, i) => {
            const storage = { kind: 'env', slot: envSlot, index: i + 1 }; // word 0: the number of the action
            if (c.name === '#my') {
              scope.self = { type: c.type, storage };
              return;
            }
            define(c.name, 'captured', c.type, c.node, { inferred: false, storage });
            scope.assigned.add(c.name);
          });
        }
        fn.node.params.forEach((param, i) => {
          const storage = { kind: refs[i] ? 'ref' : 'frame', slot: scope.slotCount++ };
          define(param.name, 'parameter', types[i], param, { inferred: false, storage });
          scope.assigned.add(param.name);
        });
        body.forEach((node, index) => {
          if (node.type === 'Description') {
            if (index !== 0) {
              fail('a text alone does nothing: write show "…" to display it (a description is only allowed as the first line of a function)', node);
            }
            return;
          }
          statement(node);
        });
        let results = scope.returnTypes ?? [];
        if (declared) {
          const shown = declared.map(article).join(', ');
          // a function that always ends with "oops" gives nothing, but says what it would give: return my fail(…)
          if (results.length === 0 && alwaysReturns(body)) results = declared;
          if (results.length !== declared.length) {
            fail(`"${fn.node.name}" says it gives ${shown}, but ${results.length ? `gives ${results.length} value(s)` : 'never gives a value with "return"'}`, fn.node);
          }
          results.forEach((t, i) => {
            const want = declared[i];
            const fits = t === want || subtype(t, want) || (isUnion(want) ? t === 'nothing' && unionMembers(want).includes('nothing') || fitsUnion(want, t) : unify(want, t) === want);
            if (!fits) fail(`"${fn.node.name}" says it gives ${article(want)}, but its "return" gives ${article(t)} (line ${scope.returnLine})`, fn.node);
          });
          results = declared;
        }
        if (selfType && fn.node.name === 'create' && results.length > 0) fail('"create" prepares the object, it does not give a value', fn.node);
        if (results.length > 0 && !alwaysReturns(body)) {
          fail(`"${fn.node.name}" does not always give a value: some paths end without "return"`, fn.node);
        }
        spec.body = body;
        spec.slots = scope.slotCount;
        if (spec.usedGuess && !sameTypes(spec.usedGuess, results)) {
          spec.guess = results; // the function calls itself: check again with the better guess
          continue;
        }
        spec.returnTypes = results;
        spec.checking = false;
        // return 1 here, return a bigint there: every "return" gives the same kind of number
        (function coerceReturns(nodes) {
          for (const n of nodes) {
            if (!n || typeof n !== 'object') continue;
            if (n.type === 'Return') n.values.forEach((v, i) => coerce(v, results[i]));
            if (n.type === 'Define' || n.type === 'Action') continue;
            for (const key of ['body', 'elseBody', 'wrongBody', 'goodBody', 'anywayBody', 'otherwiseBody']) if (Array.isArray(n[key])) coerceReturns(n[key]);
            if (Array.isArray(n.branches)) n.branches.forEach((b) => coerceReturns(b.body));
          }
        })(body);
        return spec;
      } finally {
        scope = saved;
      }
    }
    fail(`cannot work out what "${fn.node.name}" gives: make every "return" give the same kind of value`, fn.node);
  }

  /** A function of the standard library that cannot work with these values: say it where it is called. */
  function libraryError(error, fn, types, callNode) {
    if (!(error instanceof ParagraphError) || fn.node.file !== 'core.parag' || !callNode || callNode.file === 'core.parag') return error;
    const name = fn.node.name.replace(/^core\./, '');
    const given = types.map((t) => article(t)).join(', ');
    return new ParagraphError(`"${name}" cannot work with ${given || 'no value'}: ${error.message}`, { line: callNode.line, column: callNode.column, file: callNode.file });
  }

  // ---------- actions and functions as values (v1.1) ----------
  const actionsById = new Map(); // id → { fn, captures }
  const functionValues = new Map(); // a function used as a value → { id, fn, captures: [] }
  let nextActionId = 1;
  const callableAssignments = new Map(); // name → the kinds of actions given to it (found before checking)

  /** A function used as a value: compiled like an action that takes nothing from around it. */
  function fnAsValue(name) {
    functions.get(name).used = true; // used as a value: not a "never used" function
    if (!functionValues.has(name)) {
      const id = 100000 + functionValues.size;
      const fn = { node: functions.get(name).node, specs: new Map(), used: true, actionId: id };
      functionValues.set(name, { id, fn, captures: [] });
      actionsById.set(id, functionValues.get(name));
    }
    return functionValues.get(name);
  }

  /** Before checking: numbers every "to_do", and finds the variables that receive several kinds of actions. */
  function prepareActions(tree) {
    (function walk(node) {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!node || typeof node !== 'object') return;
      if (node.type === 'Action' && node.actionId === undefined) node.actionId = nextActionId++;
      for (const key of Object.keys(node)) if (node[key] && typeof node[key] === 'object') walk(node[key]);
      if (node.type === 'Assign' && node.expression) {
        const e = node.expression;
        const kind = e.type === 'Action' ? `action#${e.actionId}` : e.type === 'Variable' && functions.has(e.name) ? `function#${e.name}` : null;
        if (kind) {
          if (!callableAssignments.has(node.name)) callableAssignments.set(node.name, new Set());
          callableAssignments.get(node.name).add(kind);
        }
      }
    })(tree);
  }

  /** The names read in a piece of program (to find what an action takes from around it). */
  function namesRead(tree, out = new Set()) {
    if (Array.isArray(tree)) {
      tree.forEach((t) => namesRead(t, out));
      return out;
    }
    if (!tree || typeof tree !== 'object') return out;
    if (tree.type === 'Variable') out.add(tree.name);
    if (tree.type === 'My') out.add('#my');
    if (tree.type === 'Call') out.add(tree.name);
    if (tree.target && typeof tree.target.name === 'string' && !tree.target.path) out.add(tree.target.name); // add x to results
    for (const key of Object.keys(tree)) if (tree[key] && typeof tree[key] === 'object') namesRead(tree[key], out);
    return out;
  }

  /** to_do [with a, b] … end: an action value. Its body is checked when it is called. */
  function makeAction(node) {
    const id = node.actionId ?? nextActionId++;
    const params = new Set(node.params.map((p) => p.name));
    const captures = [];
    // the names read, and the outside names it tries to change (to say clearly that it cannot)
    for (const name of new Set([...namesRead(node.body), ...assignedNames(node.body)])) {
      if (params.has(name)) continue;
      if (name === '#my') {
        if (scope.self) {
          const me = { type: 'My', line: node.line, column: node.column };
          captures.push({ name, type: value(me), node: me });
        }
        continue;
      }
      const symbol = scope.symbols.get(name);
      if (!symbol || symbol.storage.kind === 'global' || name.startsWith('#')) continue; // constants are seen anyway
      if (!scope.assigned.has(name) && symbol.kind !== 'captured') continue; // created inside the action, or not ready
      const read = { type: 'Variable', name, line: node.line, column: node.column };
      const type = value(read, { allowUnion: true, allowEmpty: true });
      read.copy = readsCollection(read); // "=" copies: the action keeps its own copy of a list
      captures.push({ name, type, node: read });
    }
    const fn = { node: { name: 'to_do', params: node.params, body: node.body, line: node.line, column: node.column }, specs: new Map(), used: true, actionId: id };
    actionsById.set(id, { fn, captures });
    node.actionId = id;
    node.captures = captures;
    if (captures.length) node.envSlot = hiddenSlot();
    node.valueType = `action#${id}`;
    return node.valueType;
  }

  /** f(3), do_it f: a call through a value that is an action or a function. */
  function callValue(node, callee) {
    const type = value(callee);
    if (!isCallable(type)) fail(`"${callee.name ?? 'this'}" is ${article(type)}, not an action or a function`, callee);
    const entries = callableMembers(type).map((m) => (m.startsWith('action#') ? { ...actionsById.get(Number(m.slice(7))), id: Number(m.slice(7)) } : fnAsValue(m.slice(9))));
    const fn = entries[0].fn;
    for (const e of entries) {
      e.fn.used = true;
      if (e.fn.node.params.length !== fn.node.params.length) fail(`"${callee.name ?? 'these actions'}" can hold actions that take ${fn.node.params.length} and ${e.fn.node.params.length} values: they must take the same number`, node);
    }
    const shown = { ...node, name: callee.name ?? node.name };
    const args = resolveArguments(fn, shown);
    const types = [];
    const refs = [];
    args.forEach((arg, i) => {
      const param = fn.node.params[i];
      if (param.byRef !== Boolean(arg.byRef)) fail(param.byRef ? `the parameter "${param.name}" is written "&${param.name}": give a variable with "&"` : `"${shown.name}" does not change "${param.name}": remove the "&"`, arg);
      if (arg.byRef) expression(arg.value);
      else {
        value(arg.value, { allowUnion: true });
        arg.copy = readsCollection(arg.value);
      }
      types.push(arg.value.valueType);
      refs.push(Boolean(arg.byRef));
    });
    let results = null;
    const specs = entries.map((e) => {
      const spec = specialize(e.fn, types, refs, node);
      const r = spec.checking ? spec.assumed : spec.returnTypes;
      if (results === null) results = r;
      else {
        if (r.length !== results.length) fail(`the actions held by "${callee.name ?? 'this value'}" do not give the same number of values`, node);
        results = results.map((x, i) => {
          const u = unify(x, r[i]);
          if (!u) fail(`the actions held by "${callee.name ?? 'this value'}" give ${article(x)} and ${article(r[i])}`, node);
          return u;
        });
      }
      return spec;
    });
    if (entries.length === 1) {
      node.spec = specs[0];
      node.resolvedArgs = [{ name: 'environment', byRef: false, value: callee }, ...args];
    } else {
      // several kinds of actions: the right one is chosen while the program runs
      node.callee = callee;
      node.calleeSlot = hiddenSlot();
      node.functionSlot = hiddenSlot();
      node.valueDispatch = entries.map((e, i) => ({ id: e.id, spec: specs[i] }));
      node.resolvedArgs = [{ name: 'environment', byRef: false, value: { type: 'Slot', slot: node.calleeSlot } }, ...args];
      node.spec = { label: null, returnTypes: results };
    }
    if (results.length === 0) node.valueType = 'void';
    else if (results.length === 1) node.valueType = results[0];
    else {
      node.valueType = 'tuple';
      node.valueTypes = results;
    }
    return node.valueType;
  }

  // ---------- statements ----------

  function statement(node) {
    // a loop may change a variable at the end of a turn: forget what we knew about it before the loop
    if (['Repeat', 'While', 'ForEach', 'ForEachItem'].includes(node.type)) {
      for (const name of assignedNames(node.body)) scope.narrow.delete(name);
    }
    switch (node.type) {
      case 'Show': {
        const type = value(node.expression, { allowUnion: true });
        if (type.startsWith('function#')) fail(`"${type.slice(9)}" is a function: write "${type.slice(9)}(…)" to use it`, node.expression);
        if (isCallable(type)) fail('an action cannot be shown: run it with "do_it"', node.expression);
        checkQuestion(node.question, type, node.expression);
        if (node.table && !(isArray(type) && isItem(elementOf(type)))) fail(`"as table" shows an array (or a List) as a table, found ${article(type)}`, node.expression);
        if (node.color) {
          const colors = ['red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white', 'gray'];
          node.colorCode = colors.indexOf(node.color.name) + 1;
          if (node.colorCode === 0) fail(`unknown color "${node.color.name}" (colors: ${colors.join(', ')})`, node.color);
        }
        return;
      }

      case 'Round': {
        const symbol = mutableTarget(node.target, 'round');
        if (!isNumber(symbol.type) || symbol.type === 'exact') fail(`"round" works on a whole or decimal number, but "${node.target.name}" is ${article(symbol.type)}`, node.target);
        if (node.digits) {
          wholeNumber(node.digits, 'the number of digits of "round"');
          if (isWhole(symbol.type)) fail(`"${node.target.name}" is ${symbol.type}: it has no digits after the dot to round`, node.digits);
        }
        node.targetStorage = symbol.storage;
        node.targetType = symbol.type;
        return;
      }

      case 'Shuffle': {
        const symbol = mutableTarget(node.target, 'shuffle');
        if (!isArray(symbol.type) || isSet(symbol.type)) fail(`"shuffle" works on an array or a List, found ${article(symbol.type)}`, node.target);
        node.targetStorage = symbol.storage;
        node.targetPath = node.target.path ?? null;
        return;
      }

      case 'Wait': {
        const type = value(node.duration);
        if (type !== 'Duration') fail(`"wait" needs a duration, like "wait 2 seconds", found ${article(type)}`, node.duration);
        return;
      }

      case 'Swap': {
        const sides = [node.a, node.b].map((side) => {
          if (side.type === 'Variable') {
            const symbol = mutableTarget({ name: side.name, line: side.line, column: side.column }, 'swap');
            side.storage = symbol.storage;
            return symbol.type;
          }
          if (side.type === 'Index') {
            const t = value(side);
            if (!isArray(side.collectionType) || side.to) fail('"swap" works on variables or on single positions of an array, like tab[1]', side);
            return t;
          }
          fail('"swap" works on two variables, or two positions of an array', side);
        });
        if (sides[0] !== sides[1]) fail(`"swap" needs two values of the same type, found ${article(sides[0])} and ${article(sides[1])}`, node);
        node.valueType = sides[0];
        return;
      }

      case 'Convert': {
        if (scope.blockDepth > 0) fail('"convert" changes the type of a variable: it cannot be used inside an if, a loop or a try_it (use a new variable with "as")', node);
        const symbol = mutableTarget(node.target, 'convert');
        if (symbol.kind !== 'variable' && symbol.kind !== 'parameter') fail(`"${node.target.name}" cannot be converted`, node.target);
        if (node.target.path) fail('"convert" works on a variable', node.target);
        node.as = { type: 'As', value: { type: 'Variable', name: node.target.name, line: node.line, column: node.column }, targetType: node.targetType, line: node.line, column: node.column };
        conversion(node.as);
        symbol.type = node.targetType;
        symbol.inferred = false;
        symbol.line = node.line;
        node.storage = symbol.storage;
        return;
      }

      case 'Assign': {
        if (['ArrayLiteral', 'MapLiteral'].includes(node.expression.type) && lookup(node.name)) node.expression.expected = lookup(node.name).type;
        const valueType = value(node.expression, { allowEmpty: true, allowUnion: true });
        node.copy = readsCollection(node.expression);
        checkQuestion(node.question, valueType, node.expression);
        const symbol = assign(node.name, valueType, node, node.expression);
        node.storage = symbol.storage;
        node.slot = symbol.slot;
        return;
      }

      case 'Pause': {
        // the variables that can be looked at here, with what we know of them
        const seen = new Set();
        node.inspect = [];
        for (const [name, symbol] of [...scope.symbols, ...globalByName]) {
          if (name.startsWith('#') || seen.has(name)) continue;
          if (symbol.storage.kind !== 'global' && !scope.assigned.has(name)) continue;
          if (isCallable(symbol.type)) continue;
          seen.add(name);
          node.inspect.push({ name, type: symbol.type, storage: symbol.storage });
        }
        warnings.push(`"pause" (line ${node.line}) stops the program and waits for commands: remove it when the program is ready`);
        return;
      }

      case 'Link': {
        const target = lookup(node.target.name);
        if (!target) fail(`unknown variable "${node.target.name}"`, node.target);
        if (target.kind === 'constant' || target.kind === 'counter') fail(`"${node.target.name}" cannot change, so nothing can be linked to it`, node.target);
        const type = value(node.target, { allowUnion: true });
        if (isShared(type)) fail(`"${node.target.name}" holds an object: share it with "${node.name} has ${node.target.name}" (no "&")`, node);
        if (isCollection(type)) fail('"&" links a simple value (a number, a text…); a list is shared by giving it to a function with "&"', node);
        if (node.target.storage.lockable) fail(`"${node.target.name}" can be locked: nothing can be linked to it`, node.target);
        let symbol = lookup(node.name);
        if (!symbol) {
          if (seesProgram(node.name)) fail(`a function cannot change the variables of the program`, node);
          const slot = scope.slotCount++;
          symbol = define(node.name, 'variable', type, node, { inferred: true, storage: { kind: 'ref', slot } });
          symbol.linkSlot = hiddenSlot(); // its own case, used after "unlink"
        } else if (symbol.linkSlot === undefined) {
          fail(`"${node.name}" already exists (line ${symbol.line}): a link is made when the variable is created, like "b = &a"`, node);
        } else if (symbol.type !== type) {
          fail(`"${node.name}" is ${article(symbol.type)}, it cannot be linked to ${article(type)}`, node);
        }
        node.storage = symbol.storage;
        scope.assigned.add(node.name);
        scope.narrow.delete(node.name);
        return;
      }

      case 'Unlink': {
        const symbol = lookup(node.target.name);
        if (!symbol) fail(`unknown variable "${node.target.name}"`, node.target);
        node.storage = symbol.storage;
        if (symbol.linkSlot !== undefined) {
          node.mode = 'link';
          node.ownSlot = symbol.linkSlot;
        } else if (isClass(symbol.type) || isAbility(symbol.type)) {
          if (!scope.assigned.has(node.target.name)) fail(`"${node.target.name}" has no value yet`, node.target);
          node.mode = 'object'; // b gets its own copy of the object
        } else {
          fail(`"${node.target.name}" is not linked: it was made with "=" (a link is made with "${node.target.name} = &other")`, node.target);
        }
        return;
      }

      case 'Lock':
      case 'Unlock': {
        const symbol = lookup(node.target.name);
        if (!symbol) fail(`unknown variable "${node.target.name}"`, node.target);
        if (symbol.kind === 'constant') fail(`"${node.target.name}" is a constant: it never changes anyway`, node.target);
        const type = value(node.target, { allowUnion: true });
        node.mode = isObjectType(type) ? 'object' : 'variable';
        node.storage = symbol.storage;
        return;
      }

      case 'BackgroundStatement':
        value(node.task);
        if (node.task.type === 'Every') {
          warnings.push(`the timer at line ${node.line} has no name, so nothing can stop it: the program will never end (keep it with "clock has every …", then "stop clock")`);
        }
        return;

      case 'Control': {
        const type = value(node.target);
        if (!isTask(type) && !isJob(type)) fail(`"${node.action}" works on a timer ("every"), a reaction ("when") or a task ("in_background"), found ${article(type)}`, node.target);
        node.job = isJob(type);
        return;
      }

      case 'WaitForStatement': {
        const type = value(node.wait.task);
        if (!isJob(type)) fail(`"wait for" waits for a task (made with in_background), found ${article(type)}`, node.wait.task);
        node.wait.valueType = 'void';
        return;
      }

      case 'WaitUntil': {
        const type = value(node.condition);
        if (type !== 'bool') fail(`"wait until" needs a condition (true or false), found ${article(type)}`, node.condition);
        return;
      }

      case 'Unsafe': {
        const known = new Set(scope.symbols.keys());
        scope.unsafe++;
        try {
          node.body.forEach(statement);
        } finally {
          scope.unsafe--;
        }
        forgetCreated(known, new Set()); // a variable created inside "unsafe" lives there only
        return;
      }

      case 'Bof': {
        if (scope !== mainScope) fail('"bof" is the header of the file', node);
        const allowed = ['name', 'author', 'version', 'description', 'language', 'langue'];
        header = { permissions: node.permissions.map((p) => p.name) };
        for (const field of node.fields) {
          if (!allowed.includes(field.name)) fail(`"bof" knows ${allowed.join(', ')} and "authorize", not "${field.name}"`, field);
          const v = field.value;
          if (v.type !== 'Text' || v.parts.some((part) => typeof part !== 'string')) fail(`"${field.name}" is written as a plain text, like ${field.name} = "…"`, v);
          header[field.name] = v.parts.join('');
        }
        statement({ type: 'Authorize', grant: true, permissions: node.permissions, line: node.line, column: node.column });
        node.authorize = node.permissions.length ? PERMISSIONS_BITS(node.permissions) : 0;
        return;
      }

      case 'Authorize':
        node.bits = PERMISSIONS_BITS(node.permissions);
        if (node.grant) for (const p of node.permissions) granted.add(p.name);
        return;

      case 'Use':
        fail('"use" is written at the top level of the file, outside any block', node);
        return;

      case 'Launch': {
        textValue(node.path, '"launch"');
        for (const arg of node.args) {
          const t = value(arg);
          if (isCallable(t)) fail('an action cannot be given to a program', arg);
        }
        node.argsSlot = hiddenSlot();
        if (node.path.type === 'Text' && node.path.parts.every((part) => typeof part === 'string') && options.exists) {
          const path = node.path.parts.join('');
          if (!options.exists(path)) fail(`cannot find "${path}" (next to ${options.file ?? 'this file'})`, node.path);
        }
        return;
      }

      case 'Quit':
        if (node.message) {
          const t = value(node.message);
          if (isCallable(t)) fail('an action cannot be shown', node.message);
        }
        return;

      case 'FilePut': {
        const fileType = value(node.file);
        if (fileType !== 'File') {
          fail(`"put … in" writes in a File${isMap(fileType) ? ', or in a map with "at": put value in ages at key' : ''}, found ${article(fileType)}`, node.file);
        }
        const v = value(node.value);
        if (isCallable(v)) fail('an action cannot be written in a file', node.value);
        node.valueType = v;
        needs('files', node, '"put … in" a file');
        return;
      }

      case 'Take': {
        // take name, age from ana  →  name = ana.name, age = ana.age  (a map: config["host"]) (v1.5)
        const source = node.source;
        if (!['Variable', 'Field', 'My'].includes(source.type)) fail('"take … from" reads a variable or a field: put the value in a variable first', source);
        const type = value(structuredClone(source));
        if (!isObjectType(type) && !isMap(type) && type !== 'Document') {
          fail(`"take … from" reads the fields of an object, the keys of a map or a document, found ${article(type)}`, source);
        }
        if (isMap(type) && !isText(mapParts(type).key)) fail(`"take … from" reads a map whose keys are texts, found ${article(type)}`, source);
        node.assigns = node.names.map((n) => {
          const where = { line: n.line, column: n.column };
          const expression = isMap(type)
            ? { type: 'Index', collection: structuredClone(source), from: { type: 'Text', parts: [n.field], ...where }, to: null, ...where }
            : { type: 'Field', object: structuredClone(source), field: n.field, ...where };
          const fieldType = value(structuredClone(expression), { allowUnion: true });
          const assign = isShared(fieldType)
            ? { type: 'HasAssign', name: n.name, expression, ...where }
            : { type: 'Assign', name: n.name, expression, question: false, ...where };
          statement(assign);
          return assign;
        });
        return;
      }

      case 'HasAssign': {
        if ((node.expression.type === 'When' || node.expression.type === 'Every') && !lookup(node.name)) {
          // "clock has every … do … stop clock end": the body can name the timer it belongs to
          const symbol = define(node.name, 'variable', node.expression.type === 'When' ? 'Reaction' : 'Timer', node, { inferred: true });
          scope.assigned.add(node.name);
          value(node.expression);
          node.storage = symbol.storage;
          return;
        }
        const valueType = value(node.expression, { allowEmpty: true });
        const symbol = assign(node.name, valueType, node, node.expression, { share: true });
        node.storage = symbol.storage;
        return;
      }

      case 'FieldAssign': {
        const target = node.target;
        if (value(target.object) === 'Document') {
          documentAssign(node);
          return;
        }
        const objectType = memberOf(target);
        const f = findField(objectType, target.field);
        if (!f) fail(`${article(objectType)} has no field "${target.field}" (fields: ${allFields(objectType).map((x) => x.name).join(', ')})`, target);
        checkVisibility(f, target.object, target, true);
        const valueType = value(node.expression, { allowEmpty: true });
        if (isShared(f.type) && !node.share) fail(`"${target.field}" holds an object: share it with "has", like "….${target.field} has …"`, node.expression);
        if (!isShared(f.type) && node.share) fail(`"has" shares an object; for ${article(f.type)}, write "….${target.field} = …"`, node.expression);
        checkFits(target.field, { type: f.type, inferred: false, line: f.line }, valueType, node.expression);
        target.fieldIndex = f.index;
        node.copy = readsCollection(node.expression);
        return;
      }

      case 'ClassDef':
        if (scope !== mainScope || node.nested) fail(`a ${node.kind} is defined at the top level of the program`, node);
        if (node.kind === 'object') {
          // a unique object: made once, here, and readable from every function (like a constant)
          node.newNode = { type: 'New', className: node.name, args: [], internal: true, line: node.line, column: node.column };
          expression(node.newNode);
          const label = `L_global_${globals.length}`;
          globals.push({ name: node.name, label });
          const symbol = { kind: 'object', type: node.name, storage: { kind: 'global', label }, line: node.line, column: node.column };
          globalByName.set(node.name, symbol);
          node.storage = symbol.storage;
        }
        return;

      case 'AbilityDef':
        if (scope !== mainScope) fail('an ability is defined at the top level of the program', node);
        return;

      case 'ChoiceDef':
        if (scope !== mainScope) fail('a choice is defined at the top level of the program', node);
        return;

      case 'MultiAssign': {
        const type = expression(node.expression);
        if (!['Call', 'MethodCall', 'CallValue'].includes(node.expression.type) || type !== 'tuple') {
          fail(`"${node.names.join(', ')} = …" needs a function that gives ${node.names.length} values`, node.expression);
        }
        if (node.expression.valueTypes.length !== node.names.length) {
          fail(`"${node.expression.name ?? node.expression.method ?? 'this action'}" gives ${node.expression.valueTypes.length} values, but ${node.names.length} names receive them`, node);
        }
        // an object among the results is shared, as with "has": node, ok = my parse_value() (v1.5)
        node.storages = node.names.map((name, i) => {
          const type = node.expression.valueTypes[i];
          return assign(name, type, node, node.expression, { share: isShared(type) }).storage;
        });
        return;
      }

      case 'Constant': {
        const valueType = value(node.expression);
        node.copy = readsCollection(node.expression);
        node.readsVariables = readsVariables(node.expression);
        checkQuestion(node.question, valueType, node.expression);
        const symbol = define(node.name, 'constant', valueType, node, { inferred: true });
        if (node.expression.type === 'Percent') symbol.percent = true; // TAX is always 20%: price + TAX works like price + 20%
        node.storage = symbol.storage;
        node.slot = symbol.slot;
        scope.assigned.add(node.name);
        if (node.module) moduleConstants.set(node.name, { exported: Boolean(node.exported) });
        return;
      }

      case 'Declare':
        for (const declaration of node.declarations) {
          declaration.varType = normalizeType(declaration.varType);
      if (isUnion(declaration.varType)) {
            declaration.varType = checkUnionType(declaration.varType, declaration);
            if (declaration.varType === 'anything') warnings.push(`"${declaration.name}" can be anything (line ${declaration.line}): check its type with "is" before using it`);
            if (!declaration.expression && (declaration.varType === 'anything' || declaration.varType.endsWith(' or nothing'))) {
              declaration.expression = { type: 'Nothing', line: declaration.line, column: declaration.column }; // it starts as nothing
            }
          } else checkDeclaredType(declaration.varType, declaration);
          if (isShared(declaration.varType) && declaration.expression) {
            fail(`"${declaration.name}" holds an object: declare it alone ("${declaration.name} is ${declaration.varType}"), then share an object with "has"`, declaration.expression);
          }
          if (declaration.expression && ['ArrayLiteral', 'MapLiteral'].includes(declaration.expression.type)) declaration.expression.expected = declaration.varType;
          const valueType = declaration.expression ? value(declaration.expression, { allowEmpty: true, allowUnion: true }) : null;
          declaration.copy = Boolean(valueType && readsCollection(declaration.expression));
          if (valueType) checkQuestion(declaration.question, valueType, declaration.expression);
          const symbol = define(declaration.name, 'variable', declaration.varType, declaration, { inferred: false });
          if (valueType) {
            checkFits(declaration.name, symbol, valueType, declaration.expression);
            scope.assigned.add(declaration.name);
            if (isUnion(declaration.varType) && !isUnion(valueType)) {
              const member = valueType === 'nothing' ? 'nothing' : declaration.expression.store?.box ?? unionMembers(declaration.varType).find((m) => m === valueType || unify(m, valueType) === m);
              if (member) scope.narrow.set(declaration.name, member);
            }
          }
          declaration.storage = symbol.storage;
          declaration.slot = symbol.slot;
        }
        return;

      case 'If':
        for (const branch of node.branches) {
          const type = value(branch.condition);
          if (type !== 'bool') {
            const hint = isNumber(type) ? 'x != 0' : isText(type) ? 'answer == "yes"' : 'a comparison';
            fail(`the condition of an "if" must be true or false, found ${article(type)} (write for example: ${hint})`, branch.condition);
          }
        }
        {
          // each branch knows what its condition tells, and what the conditions before it denied
          const facts = [];
          let denied = new Map();
          for (const branch of node.branches) {
            const f = factsOf(branch.condition);
            facts.push(new Map([...denied, ...f.yes]));
            denied = new Map([...denied, ...f.no]);
          }
          facts.push(denied);
          branchesOutcome(node.branches.map((b) => b.body), node.elseBody, `the "if" at line ${node.line}`, facts);
          // if x == nothing: return  →  after it, x is not nothing
          if (node.branches.length === 1 && !node.elseBody && alwaysLeaves(node.branches[0].body)) {
            for (const [name, type] of factsOf(node.branches[0].condition).no) if (!assignedNames(node.branches[0].body).has(name)) scope.narrow.set(name, type);
          }
        }
        return;

      case 'Repeat': {
        const type = value(node.count);
        if (!isWhole(type)) fail(`"repeat" needs a whole number of times, found ${article(type)}`, node.count);
        node.counterSlot = hiddenSlot();
        loop(`the "repeat" at line ${node.line}`, () => node.body.forEach(statement));
        return;
      }

      case 'While': {
        const word = node.until ? 'repeat until' : 'while';
        const type = value(node.condition);
        if (type !== 'bool') fail(`the condition of "${word}" must be true or false, found ${article(type)}`, node.condition);
        {
          const f = factsOf(node.condition);
          for (const name of assignedNames(node.body)) scope.narrow.delete(name);
          loop(`the "${word}" at line ${node.line}`, () => narrowed(node.until ? f.no : f.yes, node.body, () => node.body.forEach(statement)));
        }
        return;
      }

      case 'ForEach':
        forEach(node);
        releaseCounter(node.name);
        return;

      case 'EndHere':
      case 'Skip':
        if (scope.loopDepth === 0) {
          fail(`"${node.type === 'Skip' ? 'skip' : 'end_here'}" can only be used inside a loop (repeat, while, for_each)`, node);
        }
        return;

      case 'DependingOn':
        dependingOn(node);
        return;

      case 'Define':
        fail('a function is defined at the top level of the program, not inside a block or another function', node);
        return;

      case 'Return': {
        if (scope.kind === 'main') fail('"return" can only be used inside a function', node);
        if (scope.kind === 'action' && node.values.length > 0) fail('a "to_do" action does not give a value: write "return" alone', node);
        const types = node.values.map((v) => {
          const t = value(v, { allowUnion: true });
          return t;
        });
        if (scope.kind === 'action') return;
        if (scope.returnTypes === null) {
          scope.returnTypes = types;
          scope.returnLine = node.line;
        } else {
          const previous = scope.returnTypes;
          if (previous.length !== types.length) {
            fail(`"${scope.name}" gives ${types.length} value(s) here, but ${previous.length} at line ${scope.returnLine}`, node);
          }
          scope.returnTypes = previous.map((t, i) => {
            const merged = unify(t, types[i]);
            if (!merged) fail(`"${scope.name}" gives ${article(types[i])} here, but ${article(t)} at line ${scope.returnLine}`, node.values[i]);
            return merged;
          });
        }
        scope.spec.partial = scope.returnTypes;
        return;
      }

      case 'CallStatement':
        expression(node.call);
        return;

      case 'ForEachItem':
        forEachItem(node);
        releaseCounter(node.name);
        return;

      case 'Add':
      case 'Remove':
      case 'RemovePick':
      case 'Replace':
      case 'Put':
      case 'IndexAssign':
      case 'Clear':
      case 'Reverse':
      case 'Sort':
      case 'Truncate':
        collectionStatement(node);
        return;

      case 'DoIt': {
        const type = value(node.expression);
        if (!isCallable(type)) fail(`"do_it" needs an action made with "to_do", found ${article(type)}`, node.expression);
        node.call = { type: 'Call', name: node.expression.name ?? 'the action', args: node.args ?? [], line: node.line, column: node.column };
        callValue(node.call, node.expression);
        return;
      }

      case 'Description':
        fail('a text alone does nothing: write show "…" to display it (to describe a function, put the text on the first line inside it)', node);
        return;

      case 'Hum':
      case 'Oops': {
        const type = value(node.message);
        if (!isText(type)) {
          fail(`"${node.type.toLowerCase()}" needs a text, found ${article(type)} (write the value inside a text: "… {x}")`, node.message);
        }
        return;
      }

      case 'Check': {
        const type = value(node.condition);
        if (type !== 'bool') fail(`"check" needs a condition (true or false), found ${article(type)}`, node.condition);
        if (node.message && !isText(value(node.message))) fail('the message of "check" must be a text', node.message);
        return;
      }

      case 'TryIt':
        tryIt(node);
        return;

      case 'Retry': {
        const tryNode = scope.wrongStack.at(-1);
        if (!tryNode) fail('"retry" can only be used inside "if_wrong"', node);
        const type = value(node.count);
        if (!isWhole(type)) fail(`"retry" needs a whole number of times, found ${article(type)}`, node.count);
        if (tryNode.retrySlot === undefined) tryNode.retrySlot = hiddenSlot();
        node.tryNode = tryNode;
        return;
      }

      case 'Test':
        fail('a test is written at the top level of the program, not inside a block', node);
        return;

      default:
        fail(`cannot check "${node.type}" yet`, node);
    }
  }

  // try_it: the body may stop anywhere, so nothing it assigns is sure afterwards on the error path.
  //   no error:  body, then if_good          error: if_wrong (or the error continues)
  //   anyway: always, at the end.
  function tryIt(node) {
    scope.blockDepth++;
    try {
      tryParts(node);
    } finally {
      scope.blockDepth--;
    }
  }

  function tryParts(node) {
    const known = new Set(scope.symbols.keys());
    const before = new Set(scope.assigned);
    node.body.forEach(statement);
    if (node.goodBody) node.goodBody.forEach(statement);
    const success = scope.assigned;

    let sure = success;
    if (node.wrongBody) {
      scope.assigned = new Set(before);
      if (node.problem) {
        let symbol = lookup(node.problem.name);
        if (!symbol) symbol = define(node.problem.name, 'variable', 'text', node.problem, { inferred: true });
        else if (symbol.type !== 'text' || symbol.kind !== 'variable') {
          fail(`"${node.problem.name}" already exists and is not a text variable: choose another name for the problem`, node.problem);
        }
        node.problem.storage = symbol.storage;
        scope.assigned.add(node.problem.name);
      }
      scope.wrongStack.push(node);
      node.wrongBody.forEach(statement);
      scope.wrongStack.pop();
      const failure = scope.assigned;
      sure = new Set([...success].filter((name) => failure.has(name)));
      for (const name of [...success, ...failure]) {
        if (!sure.has(name) && !scope.onlyInside.has(name)) scope.onlyInside.set(name, `the "try_it" at line ${node.line}`);
      }
    }
    for (const name of success) {
      if (!before.has(name) && !sure.has(name) && !scope.onlyInside.has(name)) scope.onlyInside.set(name, `the "try_it" at line ${node.line}`);
    }
    scope.assigned = sure;
    // try_it, if_good and anyway are one block: what they surely create lives on (if_wrong has its own)
    forgetCreated(known);
    if (node.anywayBody) {
      const beforeAnyway = new Set(scope.symbols.keys());
      node.anywayBody.forEach(statement);
      forgetCreated(beforeAnyway, new Set());
    }
  }

  function checkTest(node) {
    if (node.name.parts.some((p) => typeof p !== 'string')) fail('the name of a test is a plain text, without "{…}"', node.name);
    node.title = node.name.parts.join('');
    const saved = scope;
    scope = createScope('action', `the test "${node.title}"`);
    try {
      node.body.forEach(statement);
      node.slots = scope.slotCount;
    } finally {
      scope = saved;
    }
    node.label = `L_test_${tests.length}`;
    tests.push(node);
  }

  /** Does an expression read a variable of the main program? (constants needed by tests must not) */
  function readsVariables(expr) {
    if (!expr || typeof expr !== 'object') return false;
    if (expr.type === 'Variable' && expr.storage && expr.storage.kind !== 'global') return true;
    return Object.values(expr).some((v) => (Array.isArray(v) ? v.some(readsVariables) : typeof v === 'object' && readsVariables(v)));
  }

  /** A loop body may run zero times. */
  function loop(where, checkBody) {
    const known = new Set(scope.symbols.keys());
    const before = new Set(scope.assigned);
    const savedNarrow = new Map(scope.narrow);
    scope.loopDepth++;
    scope.blockDepth++;
    checkBody();
    scope.blockDepth--;
    scope.loopDepth--;
    for (const name of scope.assigned) {
      if (!before.has(name) && !scope.onlyInside.has(name)) scope.onlyInside.set(name, where);
    }
    scope.assigned = before;
    scope.narrow = savedNarrow;
    forgetCreated(known);
  }

  function forEach(node) {
    const parts = [node.from, node.to, node.step].filter(Boolean);
    const types = parts.map((part) => {
      const t = value(part);
      if (!isNumber(t)) fail(`a range goes from a number to a number, found ${article(t)}`, part);
      return t;
    });
    if (types.includes('exact')) fail('a range goes through whole or decimal numbers, not exact ones', node);
    parts.forEach(plainNumber); // the counter of a range is an ordinary number
    const type = types.every(isWhole) ? 'int' : 'decimal';
    const position = { line: node.nameLine, column: node.nameColumn };

    let symbol = scope.symbols.get(node.name);
    if (!symbol) {
      if (globalByName.has(node.name)) {
        fail(`"${node.name}" already exists (a constant): choose another name for the counter of the "for_each"`, position);
      }
      symbol = define(node.name, 'counter', type, position, { inferred: true });
    } else if (symbol.kind !== 'counter' || symbol.type !== type) {
      fail(`"${node.name}" already exists (line ${symbol.line}): choose another name for the counter of the "for_each"`, position);
    }
    node.storage = symbol.storage;
    node.slot = symbol.slot;
    node.startSlot = hiddenSlot();
    node.endSlot = hiddenSlot();
    node.stepSlot = hiddenSlot();
    node.indexSlot = hiddenSlot();

    loop(`the "for_each" at line ${node.line}`, () => {
      scope.assigned.add(node.name);
      node.body.forEach(statement);
    });
  }

  function dependingOn(node) {
    const subject = value(node.subject);
    plainNumber(node.subject);
    node.subjectType = isWide(subject) ? 'decimal' : subject;
    node.subjectSlot = hiddenSlot();
    for (const branch of node.branches) {
      for (const choice of branch.choices) {
        if (choice.value) {
          const type = value(choice.value);
          if (!unify(subject, type)) fail(`the value looked at is ${article(subject)}, it cannot be compared with ${article(type)}`, choice.value);
          plainNumber(choice.value);
        } else {
          if (!isNumber(subject)) {
            fail(`a range "a to b" only works with numbers, but the value looked at is ${article(subject)}`, choice.from);
          }
          for (const end of [choice.from, choice.to]) {
            const type = value(end);
            if (!isNumber(type)) fail(`a range goes from a number to a number, found ${article(type)}`, end);
            plainNumber(end);
          }
        }
      }
    }
    branchesOutcome(node.branches.map((b) => b.body), node.otherwiseBody, `the "depending_on" at line ${node.line}`);
  }

  /**
   * Several alternative bodies (only one runs): a name surely has a value afterwards
   * only if every path gave it one. Without a last body, "nothing ran" is a path too.
   */
  function branchesOutcome(bodies, lastBody, where, facts = null) {
    scope.blockDepth++;
    try {
      branches(bodies, lastBody, where, facts);
    } finally {
      scope.blockDepth--;
    }
  }

  function branches(bodies, lastBody, where, facts = null) {
    const known = new Set(scope.symbols.keys());
    const before = new Set(scope.assigned);
    const outcomes = [];
    const all = [...bodies, lastBody ?? []];
    bodies.forEach((body, i) => {
      scope.assigned = new Set(before);
      narrowed(facts?.[i] ?? new Map(), all, () => body.forEach(statement));
      outcomes.push(scope.assigned);
    });
    scope.assigned = new Set(before);
    if (lastBody) narrowed(facts?.[bodies.length] ?? new Map(), all, () => lastBody.forEach(statement));
    outcomes.push(scope.assigned);
    for (const name of assignedNames(all)) scope.narrow.delete(name);

    const sure = new Set([...outcomes[0]].filter((name) => outcomes.every((o) => o.has(name))));
    for (const outcome of outcomes) {
      for (const name of outcome) {
        if (!sure.has(name) && !scope.onlyInside.has(name)) scope.onlyInside.set(name, where);
      }
    }
    scope.assigned = sure;
    forgetCreated(known);
  }

  // ---------- the program ----------

  // Classes and choices can be used anywhere: collect them first.
  collectTypes(program.body);

  // Functions can be called before their definition: collect them first.
  for (const node of program.body) {
    if (node.type !== 'Define') continue;
    if (functions.has(node.name)) {
      fail(`the function "${node.name}" is already defined (line ${functions.get(node.name).node.line})`, node);
    }
    const seen = new Set();
    for (const param of node.params) {
      if (param.varType) {
        param.varType = normalizeType(param.varType);
        if (isUnion(param.varType)) param.varType = checkUnionType(param.varType, param);
        else checkDeclaredType(param.varType, param);
      }
      if (seen.has(param.name)) fail(`the parameter "${param.name}" appears twice`, param);
      seen.add(param.name);
      if (param.byRef && param.defaultValue) fail(`"&${param.name}" cannot have a default value: it must receive a variable`, param);
    }
    const firstDefault = node.params.findIndex((p) => p.defaultValue);
    if (firstDefault >= 0 && node.params.slice(firstDefault).some((p) => !p.defaultValue)) {
      fail('parameters with a default value come after the others', node.params[firstDefault]);
    }
    functions.set(node.name, { node, specs: new Map(), used: false });
  }

  prepareActions(program.body);

  // Several errors at once (v0.17): each instruction of the program is checked on its own. After an error,
  // the names it should have created are "poisoned": the errors that only come from them are not shown.
  const errors = [];
  const poisoned = new Set();
  const MAX_ERRORS = 10;
  function guarded(node, check) {
    const saved = { loopDepth: mainScope.loopDepth, blockDepth: mainScope.blockDepth, inBackground: mainScope.inBackground, unsafe: mainScope.unsafe, wrongStack: [...mainScope.wrongStack], narrow: new Map(mainScope.narrow) };
    try {
      check();
    } catch (error) {
      if (!(error instanceof ParagraphError)) throw error;
      scope = mainScope;
      Object.assign(mainScope, saved);
      // versions of functions left half checked are forgotten: they are checked again if called again
      for (const fn of [...functions.values(), ...[...classes.values()].flatMap((c) => [...c.methods.values()])]) {
        for (const [key, spec] of fn.specs) if (spec.checking) fn.specs.delete(key);
      }
      const cascade = [...poisoned].some((name) => error.message.includes(`"${name}"`));
      const twice = errors.some((e) => e.line === error.line && e.column === error.column && e.message === error.message && e.file === error.file);
      if (!cascade && !twice) errors.push(error);
      for (const name of assignedNames(node)) poisoned.add(name);
      if (node.type === 'Define') poisoned.add(node.name);
      if (errors.length >= MAX_ERRORS) throw finish();
    }
  }
  /** The first error, carrying the others. */
  function finish() {
    const [first, ...others] = errors;
    first.others = others;
    return first;
  }

  for (const node of program.body) {
    if (node.type === 'Define') continue;
    if (node.type === 'Test') {
      guarded(node, () => checkTest(node));
      continue;
    }
    guarded(node, () => statement(node));
  }

  for (const { permission, node, what } of needed) {
    if (!granted.has(permission)) {
      guarded(node, () => fail(`${what} needs the permission "${permission}": write "authorize ${permission}" before (a program has no access to the system by default)`, node));
    }
  }

  if (errors.length) throw finish();

  for (const [name, fn] of functions) {
    if (fn.node.module) continue; // a function of another file may be unused here
    if (!fn.used) warnings.push(`the function "${name}" (line ${fn.node.line}) is never used, so it is not checked nor compiled`);
  }

  return {
    program,
    slots: mainScope.slotCount,
    symbols: new Map([...mainScope.symbols, ...globalByName]),
    functions: specializations,
    actions,
    globals,
    warnings,
    tests,
    classes,
    choices,
    header,
    tasks,
    watchedSlots,
    abilities,
  };
}

/** The bits of a list of permissions (authorize files, network): unknown names are errors. */
function PERMISSIONS_BITS(permissions) {
  let bits = 0;
  for (const p of permissions) {
    if (!(p.name in PERMISSIONS)) {
      throw new ParagraphError(`unknown permission "${p.name}" (permissions: ${Object.keys(PERMISSIONS).join(', ')})`, p);
    }
    bits |= PERMISSIONS[p.name];
  }
  return bits;
}

/** Descriptions of the functions of a program (for "paragraph help"). */
export function describeFunctions(program) {
  return program.body
    .filter((node) => node.type === 'Define')
    .map((node) => {
      const first = node.body[0];
      const description = first?.type === 'Description'
        ? first.text.parts.filter((p) => typeof p === 'string').join('')
        : '';
      const params = node.params.map((p) => (p.byRef ? '&' : '') + p.name + (p.defaultValue ? ' = …' : ''));
      return { name: node.name, signature: params.length ? `${node.name} with ${params.join(', ')}` : node.name, description };
    });
}
