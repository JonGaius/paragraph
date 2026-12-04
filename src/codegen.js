// Stage 3: the code generator.
// Walks the (checked) AST and writes x86-64 assembly for macOS (Intel syntax).
// The assembly is then turned into a native program by `clang`.
//
// Values: every value is a 64-bit floating point number ("double") in the generated code,
// so that `7 / 2` gives 3.5. The int / decimal / bool distinction is enforced by the checker.
// A bool is 1.0 (true) or 0.0 (false).
// A text (or a letter) is the ADDRESS of its characters in memory, ended by a zero byte
// (a "C string"). The 64 bits of the address travel in xmm0 like a number (movq).
//   - texts written in the program live in the .data section;
//   - texts built while running ("Hello {name}", a + b) are made by asprintf,
//     which reserves the memory itself. That memory is not freed yet.
//
// Conditions (`if`, `and`, `or`) are compiled with labels and jumps:
//   compare xmm0 with zero, then `je` (jump if equal) to skip what must not run.
// Loops jump BACK to their start; `end_here` jumps to the end, `skip` to the next turn.
//
// Functions (v0.6): each version of a Paragraph function becomes an assembly routine.
//   - the caller pushes the arguments on the stack (the first one last, so it is closest),
//     then `call`s the routine;
//   - the routine makes its own frame (push rbp / mov rbp, rsp / sub rsp, …) and copies
//     the arguments, found at [rbp + 16], [rbp + 24]…, into its own cases;
//   - one result comes back in xmm0, several results in xmm0, xmm1, xmm2…;
//   - a parameter written "&n" receives the ADDRESS of the caller's variable.
// Constants of the program live in the .data section, so every function can read them.
//
// Collections (v0.7): an array or a map is the ADDRESS of a structure managed by the runtime
// (src/runtime/paragraph_runtime.c, compiled with the program). The generated code calls its
// functions (pg_array_push, pg_array_get…) with the usual C convention: arguments in
// rdi, rsi, rdx, rcx, r8, r9, result in rax.
//
// Errors (v0.8): every runtime error calls pg_raise(where, message). If a try_it is waiting,
// pg_raise jumps back to it with longjmp; the try_it had marked its place with setjmp, called
// directly from the generated code (setjmp must run in the frame that stays alive).
//
// Objects (v0.9): an object is the address of a block of fields, 8 bytes each (pg_object_new).
// Field number i is at [address + 8 × i]. A method is a routine whose first argument is the object.
// To show or compare any value, the compiler writes a "type description" in the .data section,
// read by the runtime (pg_value_to_text, pg_value_equal). A choice is the number of its value (0, 1, 2…).
//
// Built-in objects (v0.10): a List or a Set is a runtime array (shared with "has"); a Document is a tree
// of PgDoc nodes. A Date is a number of days, a Time and a DateTime numbers of seconds; a Duration is
// the address of { months, seconds }. Calculations on them are done by the runtime (pg_date_add…).
//
// Numbers (v0.11): every number is still a double. A whole type of fixed size is checked when a value is
// stored (pg_check_whole); a float is rounded to float precision; an exact number is a count of
// millionths (19.99 is kept as 19990000), rounded after each multiplication or division.
//
// The program and the system (v0.12): main starts by giving argc / argv to the runtime ($args).
// Every line that touches the system first calls pg_need(permission): "authorize files" may have
// been taken back with "unauthorize". A File or a Folder is the address of its path (a C string).
// "launch" asks the runtime to run the Paragraph command line on another file.
//
// Timers and reactions (v0.13): the body of an "every" or a "when" is a routine that works on the frame of
// main (main keeps its rbp in L_main_rbp), so it sees the variables of the program. The runtime calls it:
//   - a reaction, through pg_notify, right after a watched case of main changes (and after any store
//     through "&", which may point to a watched case);
//   - a timer, while the program waits (wait, wait until) and after the end of main, until no timer runs.
// One thread only: a timer never interrupts a calculation.
//
// Memory (v0.14): the runtime frees what the program cannot reach any more (a garbage collector that
// scans the stack of main). Texts built by the generated code go through pg_asprintf, so they are
// collected too. An array of arrays is copied in depth by "=" (pg_value_copy, guided by the type
// description), and items that are collections are compared through their type description.
//
// nothing (v0.15): the 64 bits 0x7FF4DEAD00000000 (a NaN that no calculation makes, and that no address
// can be). "T or nothing" is a plain T or that value; the other unions are the address of a box
// { type description, value } made by pg_box. "safe" is a small try_it around one expression.
//
// Polymorphism (v0.16): field 0 of an object is the address of its class description (L_class_…), so
// the fields start at [object + 8]. A call on a Person or a Printable that can reach several versions of
// a function asks pg_dispatch for the right one (a table: class → routine), then calls it.
// The lowest bit of field 0 says "locked" (lock x).
//
// Wide numbers (v0.17): a bigint, an unsigned bigint or an exact travels as the 64 bits of an integer
// (an exact: millionths). Their calculations use rax / rcx (add, sub, imul, idiv) and "jo" to catch an
// overflow; a multiplication or a division of two exact numbers is done by the runtime (128 bits).
//
// Tasks (v1.4): a task runs the routine of its action on its own stack. The runtime calls it through a
// small routine with the C convention (L_bg_…: the environment in rdi, pushed for the action), and
// switches from one stack to another when a task waits (pg_task_*).
// Actions (v1.2): an action value is the address of a block: word 0 is its number, then the copies of
// the variables it reads. An action that reads nothing, and a function used as a value, are a block in
// .data (L_callable_N). A call through a value that can hold several kinds asks pg_callable_dispatch.
// Actions (v1.1): an action value is the address of its environment (the copies of the variables it
// reads, taken when it is made), or 0 when it reads none. Calling it calls the routine of its "to_do"
// specialized for the arguments, with the environment as hidden first argument: a captured variable is
// read at [environment + 8 × i]. A function named without parentheses is the value 0.
//
// How a calculation is compiled ("stack machine"):
//   - the result of every expression ends up in register xmm0;
//   - for `a + b`: compute a, save xmm0 on the stack, compute b,
//     move it to xmm1, take a back from the stack into xmm0, then `addsd xmm0, xmm1`.
//
// Variables live in the stack frame of `main`, one 8-byte slot each:
//   slot 0 at [rbp - 8], slot 1 at [rbp - 16], …
//
// Calling convention (System V, used by macOS):
//   - the stack must be aligned on 16 bytes when calling a C function;
//   - doubles are passed in xmm0, xmm1 and returned in xmm0;
//   - for printf, al = number of vector registers used.

import { ParagraphError } from './errors.js';

/** Exact bit pattern of a double, so constants are copied without any rounding. */
function doubleBits(value) {
  const buffer = Buffer.alloc(8);
  buffer.writeDoubleLE(value);
  return '0x' + buffer.readBigUInt64LE().toString(16).padStart(16, '0');
}

/** Writes a JS string as an `.asciz` directive: UTF-8 bytes, special bytes in octal (\\012). */
function asciz(text) {
  let out = '';
  for (const byte of Buffer.from(text, 'utf8')) {
    const c = String.fromCharCode(byte);
    if (byte >= 32 && byte < 127 && c !== '"' && c !== '\\') out += c;
    else out += '\\' + byte.toString(8).padStart(3, '0');
  }
  return `"${out}"`;
}

const isTextType = (type) => type === 'text' || type === 'letter';
/** A union: an " or " outside parentheses ("array of (int or nothing)" is an array). */
const isJobType = (type) => typeof type === 'string' && (type === 'Task' || type.startsWith('Task of '));
const isUnionType = (type) => {
  if (typeof type !== 'string') return false;
  if (type === 'anything' || type === 'nothing') return true;
  let depth = 0;
  for (let i = 0; i < type.length; i++) {
    if (type[i] === '(') depth++;
    else if (type[i] === ')') depth--;
    else if (depth === 0 && type.startsWith(' or ', i)) return true;
  }
  return false;
};
/** The members of a union: "int or nothing" → ["int", "nothing"] (not inside parentheses). */
function unionParts(type) {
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
const unwrapType = (type) => (type.startsWith('(') && type.endsWith(')') ? type.slice(1, -1) : type);
const isArrayType = (type) => typeof type === 'string' && !isUnionType(type) && /^(array|List|Set) of /.test(type);
const NOTHING = '0x7FF4DEAD00000000';

/** The instructions and values that may change an array (see canChangeArrays). */
const CHANGING_NODES = new Set(['Call', 'MethodCall', 'CallValue', 'CallStatement', 'DoIt', 'New', 'Cut', 'Add', 'Remove', 'RemovePick',
  'Replace', 'Put', 'IndexAssign', 'Clear', 'Reverse', 'Sort', 'Truncate', 'Shuffle', 'Swap', 'Round', 'MultiAssign', 'Wait',
  'WaitUntil', 'WaitFor', 'Task', 'BackgroundStatement', 'Launch', 'Pause', 'Unsafe', 'Link', 'Test']);
/** Annotations of the checker that lead out of the body (into a function, a class…). */
const NOT_WALKED = new Set(['spec', 'keys', 'storage', 'resolvedArgs', 'inits', 'create', 'newNode', 'dispatch', 'captures', 'callee', 'valueDispatch', 'tryNode', 'symbolStorage', 'targetStorage']);
/** The numbers kept as 64-bit integers, and the "kind" the runtime knows them by. */
const WIDE_KIND = { bigint: 5, 'unsigned bigint': 6, exact: 7 };
const isWide = (type) => type in WIDE_KIND;
const isWholeType = (type) => ['tinyint', 'smallint', 'int', 'bigint', 'unsigned tinyint', 'unsigned smallint', 'unsigned int', 'unsigned bigint'].includes(type);
const OVERFLOW = 'the result is too big for a bigint (beyond 9223372036854775807)';
/** The 64 bits of a BigInt written in hexadecimal (two's complement for a negative number). */
const bits64 = (big) => '0x' + BigInt.asUintN(64, BigInt(big)).toString(16);
const isMapType = (type) => typeof type === 'string' && !isUnionType(type) && type.startsWith('map of ');
const elementType = (type) => unwrapType(type.slice(type.indexOf(' of ') + 4));
const MOMENTS = ['Date', 'Time', 'DateTime'];
const BUILT_IN_DESC = { Document: 10, Date: 11, Time: 12, DateTime: 13, Duration: 14, exact: 15, float: 16, File: 17, Folder: 18, Timer: 19, Reaction: 20 };
const WHOLE = ['tinyint', 'smallint', 'int', 'bigint', 'unsigned tinyint', 'unsigned smallint', 'unsigned int', 'unsigned bigint'];
const EXACT_SCALE = 1000000;
const mapTypes = (type) => {
  const rest = type.slice('map of '.length);
  const cut = rest.indexOf(' to ');
  return { key: rest.slice(0, cut), value: unwrapType(rest.slice(cut + 4)) };
};
/** How the runtime compares and shows items: 0 number, 1 text, 2 letter, 3 bool. */
const kindOf = (type) => ({ text: 1, letter: 2, bool: 3 })[type] ?? 0;
const ARG_REGISTERS = ['rdi', 'rsi', 'rdx', 'rcx', 'r8', 'r9'];

/** setcc instruction for each comparison, after `ucomisd left, right`. */
const SET_FOR = {
  '<': 'setb',    // below
  '>': 'seta',    // above
  '<=': 'setbe',  // below or equal
  '>=': 'setae',  // above or equal
  '==': 'sete',   // equal
  '!=': 'setne',  // not equal
};

/** Relative tolerance of `~`: a ~ b when |a - b| <= 0.000001 × max(|a|, |b|, 1). */
const TILDE_TOLERANCE = 1e-6;

/**
 * @param {{ type: 'Program', body: any[] }} program  checked program (see checker.js)
 * @param {{ file?: string, slots?: number, functions?: any[], actions?: any[], globals?: any[] }} [options]
 * @returns {string} assembly source
 */
export function generate(program, options = {}) {
  const file = options.file ?? 'program';
  const functions = options.functions ?? [];
  const tests = options.tests ?? [];
  const classes = options.classes ?? new Map();
  const choices = options.choices ?? new Map();
  const abilities = options.abilities ?? new Map();
  /** A class or an ability: the value is the address of an object. */
  const isClassType = (type) => classes.has(type) || abilities.has(type);
  let current = { line: 0, column: 0 }; // the instruction being written (for the messages of locks)
  let dispatchCount = 0;
  const backgroundEntries = new Map(); // routine of an action → its C-convention entry for tasks
  const callableBlocks = new Set(); // the actions and functions that need a block in .data
  /** The block of an action that reads nothing around it (or of a function used as a value). */
  const callableBlock = (id) => {
    callableBlocks.add(id);
    return `L_callable_${id}`;
  };
  const isChoiceType = (type) => choices.has(type);
  const testMode = Boolean(options.testMode);
  const actions = options.actions ?? [];
  const globals = options.globals ?? [];
  const text = [];        // instructions (__TEXT section)
  const constants = [];   // number constants
  const messages = [];    // runtime error messages
  const runtimeErrors = [];
  const constantLabels = new Map();
  const descriptors = [];   // type descriptions, for the runtime
  const descriptorLabels = new Map();
  const strings = [];       // texts written in the program
  const stringLabels = new Map();
  let labelCount = 0;
  // State of the routine being written (main, a function or an action).
  let depth = 0;          // number of 8-byte values currently saved on the stack by expressions
  let loops = [];         // innermost last: { endLabel, nextLabel } for end_here / skip
  let scratch = '';       // a case where asprintf writes the address of the text it built
  let scratchLea = '';
  let returnLabel = '';   // where "return" jumps: the end of the routine
  let tryDepth = 0;       // how many try_it are waiting, in this routine, at this point
  let mainFrame = false;  // is rbp the frame of main? (main, timers, reactions)
  const tasks = options.tasks ?? [];
  const watchedSlots = options.watchedSlots ?? new Set();
  const hasReactions = tasks.some((t) => t.type === 'When');
  const hasTimers = tasks.some((t) => t.type === 'Every');

  const emit = (line) => text.push('    ' + line);
  const label = (name) => text.push(name + ':');
  // A comment starting with "# line" would be read as a directive by the assembler.
  const comment = (line) => text.push('    # Paragraph, ' + line);

  const slotAddress = (slot) => `qword ptr [rbp - ${8 * (slot + 1)}]`;
  const newLabel = (name) => `L_${name}_${labelCount++}`;

  /** Sets the CPU flags by comparing xmm0 with zero (false). */
  function testXmm0() {
    emit('xorpd xmm1, xmm1');
    emit('ucomisd xmm0, xmm1');
  }

  function constant(value) {
    const bits = doubleBits(value);
    if (!constantLabels.has(bits)) {
      const name = `L_const_${constantLabels.size}`;
      constantLabels.set(bits, name);
      constants.push(`${name}:`, `    .quad ${bits}    # ${value}`);
    }
    return constantLabels.get(bits);
  }

  /** The label of the description of a type (written once in the .data section). */
  function typeDesc(type) {
    if (descriptorLabels.has(type)) return descriptorLabels.get(type);
    const name = `L_type_${descriptorLabels.size}`;
    descriptorLabels.set(type, name); // before the parts: a class can contain itself
    const simple = { int: 0, decimal: 0, text: 1, letter: 2, bool: 3, ...Object.fromEntries(WHOLE.map((w) => [w, 0])), bigint: 24, 'unsigned bigint': 25 };
    let line;
    if (isUnionType(type)) {
      const members = type === 'anything' ? [] : unionParts(type);
      if (type === 'nothing') line = '    .quad 23, 0, 0';
      else if (members.length === 2 && members[1] === 'nothing') line = `    .quad 22, ${typeDesc(members[0])}, 0`; // T or nothing
      else line = '    .quad 21, 0, 0'; // a box: it knows its own type
    } else if (type in simple) {
      line = `    .quad ${simple[type]}, 0, 0`;
    } else if (isChoiceType(type)) {
      const values = choices.get(type).values;
      const table = `L_choice_${type}`;
      descriptors.push(`${table}:`, `    .quad ${values.map((v) => stringLabel(v)).join(', ')}`);
      line = `    .quad 4, ${table}, ${values.length}`;
    } else if (type in BUILT_IN_DESC) {
      line = `    .quad ${BUILT_IN_DESC[type]}, 0, 0`;
    } else if (isArrayType(type)) {
      const kind = type.startsWith('List') ? 8 : type.startsWith('Set') ? 9 : 5;
      line = `    .quad ${kind}, ${typeDesc(elementType(type))}, 0`;
    } else if (isMapType(type)) {
      const { key, value } = mapTypes(type);
      line = `    .quad 6, ${typeDesc(key)}, ${typeDesc(value)}`;
    } else if (typeof type === 'string' && (type === 'Task' || type.startsWith('Task of '))) {
      line = '    .quad 27, 0, 0'; // a task: shown as Task(running), Task(done)…
    } else if (typeof type === 'string' && (type.startsWith('action#') || type.startsWith('function#'))) {
      line = '    .quad 26, 0, 0'; // an action: shown as "an action"
    } else if (abilities.has(type)) {
      line = '    .quad 7, 0, 0'; // an object: its own class says what it is
    } else if (isClassType(type)) {
      line = `    .quad 7, ${classDesc(type)}, 0`;
    } else {
      line = '    .quad 0, 0, 0';
    }
    descriptors.push(`${name}:`, line);
    return name;
  }

  /** The description of a class: name, fields (names, types), parent, abilities. Field 0 of each object points here. */
  function classDesc(name) {
    const cls = `L_class_${name}`;
    if (descriptorLabels.has(`class:${name}`)) return cls;
    descriptorLabels.set(`class:${name}`, cls);
    const info = classes.get(name);
    const fields = info.fields;
    const names = `L_class_${name}_names`;
    const types = `L_class_${name}_types`;
    const can = (info.node.abilities ?? []).map((a) => a.name);
    const canTable = `L_class_${name}_can`;
    descriptors.push(
      `${cls}:`, `    .quad ${stringLabel(name)}, ${fields.length}, ${names}, ${types}, ${info.parent ? classDesc(info.parent) : 0}, ${can.length}, ${canTable}`,
      `${names}:`, `    .quad ${fields.length ? fields.map((f) => (f.visibility === 'private' ? 0 : stringLabel(f.name))).join(', ') : 0}`,
      `${types}:`, `    .quad ${fields.length ? fields.map((f) => typeDesc(f.type)).join(', ') : 0}`,
      `${canTable}:`, `    .quad ${can.length ? can.map((a) => stringLabel(a)).join(', ') : 0}`,
    );
    return cls;
  }

  function stringLabel(content) {
    if (!stringLabels.has(content)) {
      const name = `L_str_${stringLabels.size}`;
      stringLabels.set(content, name);
      strings.push(`${name}:`, `    .asciz ${asciz(content)}`);
    }
    return stringLabels.get(content);
  }

  function message(content) {
    const name = `L_msg_${messages.length / 2}`;
    messages.push(`${name}:`, `    .asciz ${asciz(content)}`);
    return name;
  }

  /** "Error at file, line L, column C: " for a node. */
  const whereOf = (node) => message(`Error at ${node.file ?? file}, line ${node.line}, column ${node.column}: `);

  /** Jumps to a runtime error if xmm1 is zero. */
  function failIfZero(node, what) {
    const errorLabel = `L_error_${labelCount++}`;
    runtimeErrors.push({ label: errorLabel, where: whereOf(node), message: message(what) });
    emit('xorpd xmm2, xmm2');
    emit('ucomisd xmm1, xmm2');
    emit(`je ${errorLabel}`);
  }

  /** Calls a C function, keeping the stack aligned on 16 bytes whatever `depth` is. */
  function callC(name) {
    const misaligned = depth % 2 === 1;
    if (misaligned) emit('sub rsp, 8                  # align the stack for the call');
    emit(`call ${name}`);
    if (misaligned) emit('add rsp, 8');
  }

  // ---------- expressions: result in xmm0 ----------

  function expression(node) {
    expressionValue(node);
    if (node.toWide) {
      // a double becomes a wide number (an int added to a list of bigint)
      runtime('pg_double_to_wide', [() => emit('movq rax, xmm0'), raw(WIDE_KIND[node.toWide]), ctx(node, 'the value')]);
      toXmm0();
    }
    if (node.wideTo) {
      runtime('pg_wide_convert', [() => emit('movq rax, xmm0'), raw(WIDE_KIND[node.valueType]), raw(WIDE_KIND[node.wideTo]), ctx(node, 'the value')]);
      toXmm0();
    }
    if (node.toDouble) wideToDouble(node.valueType);
    if (node.deepCopy) copyIfNeeded(true, node.valueType);
    if (node.boxAs) {
      runtime('pg_box', [() => emit('movq rax, xmm0'), () => emit(`lea rax, [rip + ${typeDesc(node.boxAs)}]`)]);
      toXmm0();
    }
  }

  /** xmm0 holds a wide number: make it an ordinary number (an exact: its real value). */
  function wideToDouble(type) {
    if (type === 'unsigned bigint') {
      emit('movq rdi, xmm0');
      callC('_pg_u64_to_double');
      toXmm0();
      return;
    }
    emit('movq rax, xmm0');
    emit('cvtsi2sd xmm0, rax');
    if (type === 'exact') emit(`divsd xmm0, qword ptr [rip + ${constant(EXACT_SCALE)}]    # millionths → the value`);
  }

  /** A conditional jump to a runtime error (overflow…). */
  function jumpError(condition, node, text) {
    const errorLabel = `L_error_${labelCount++}`;
    runtimeErrors.push({ label: errorLabel, where: whereOf(node), message: message(text) });
    emit(`${condition} ${errorLabel}`);
  }

  /** The wide value of one side of a calculation, in `register` (scaled to millionths if `scale`). */
  function wideOperand(xmm, type, register, scale, node) {
    if (isWide(type)) {
      emit(`movq ${register}, ${xmm}`);
      if (type === 'unsigned bigint') {
        emit(`test ${register}, ${register}`);
        jumpError('js', node, 'this unsigned bigint is too big for a calculation (beyond 9223372036854775807)');
      }
    } else {
      emit(`cvttsd2si ${register}, ${xmm}`);
    }
    if (scale && type !== 'exact') {
      emit(`imul ${register}, ${register}, 1000000    # in millionths`);
      if (!node.wrap) jumpError('jo', node, OVERFLOW);
    }
  }

  /** A calculation with a wide number, made with integer instructions. Left in xmm0, right in xmm1. */
  function wideBinary(node, lt, rt) {
    const op = node.operator;
    const exact = lt === 'exact' || rt === 'exact';
    const compare = { '<': 'setl', '>': 'setg', '<=': 'setle', '>=': 'setge', '==': 'sete', '!=': 'setne' };
    if (op in compare) {
      wideOperand('xmm0', lt, 'rax', exact, node);
      wideOperand('xmm1', rt, 'rcx', exact, node);
      emit('cmp rax, rcx');
      emit(`${compare[op]} al`);
      emit('movzx eax, al');
      emit('cvtsi2sd xmm0, eax');
      return;
    }
    if (op === '*' && lt === 'exact' && rt === 'exact') {
      emit('movq rdi, xmm0');
      emit('movq rsi, xmm1');
      ctx(node, 'the value')();
      emit('mov rdx, rax');
      callC('_pg_exact_mul');
      toXmm0();
      return;
    }
    if (op === '/') {
      // the result is exact (a bigint divided by a bigint gives a decimal: not here)
      wideOperand('xmm0', lt, 'rdi', lt !== 'exact', node);
      wideOperand('xmm1', rt, 'rsi', false, node);
      ctx(node, 'the value')();
      emit('mov rdx, rax');
      callC(rt === 'exact' ? '_pg_exact_div' : '_pg_exact_div_whole');
      toXmm0();
      return;
    }
    if (op === '^') {
      wideOperand('xmm0', lt, 'rdi', false, node);
      wideOperand('xmm1', rt, 'rsi', false, node);
      ctx(node, 'the value')();
      emit('mov rdx, rax');
      callC('_pg_wide_pow');
      toXmm0();
      return;
    }
    const scale = exact && op !== '*';
    wideOperand('xmm0', lt, 'rax', scale, node);
    wideOperand('xmm1', rt, 'rcx', scale, node);
    if (op === '+') emit('add rax, rcx');
    else if (op === '-') emit('sub rax, rcx');
    else if (op === '*') emit('imul rax, rcx');
    else if (op === 'mod') {
      emit('test rcx, rcx');
      jumpError('je', node, 'cannot use "mod" with zero');
      emit('cqo');
      emit('idiv rcx');
      emit('mov rax, rdx                  # the remainder');
    }
    if (op !== 'mod' && !node.wrap) jumpError('jo', node, OVERFLOW);
    emit('movq xmm0, rax');
  }

  /** One side of a calculation (xmm0 or xmm1) holds a wide number: make it an ordinary number. */
  function sideToDouble(xmm, type) {
    if (xmm === 'xmm0') {
      emit('sub rsp, 16');
      emit('movsd qword ptr [rsp], xmm1');
      depth += 2;
      wideToDouble(type);
      emit('movsd xmm1, qword ptr [rsp]');
      emit('add rsp, 16');
      depth -= 2;
      return;
    }
    emit('sub rsp, 16');
    emit('movsd qword ptr [rsp], xmm0');
    depth += 2;
    emit('movapd xmm0, xmm1');
    wideToDouble(type);
    emit('movapd xmm1, xmm0');
    emit('movsd xmm0, qword ptr [rsp]');
    emit('add rsp, 16');
    depth -= 2;
  }

  function expressionValue(node) {
    switch (node.type) {
      case 'Number':
        if (node.wideValue !== undefined || node.exactScaled) {
          const big = node.wideValue ?? BigInt(Math.round(node.value)).toString();
          emit(`movabs rax, ${bits64(big)}    # ${node.raw ?? big} (a 64-bit integer)`);
          emit('movq xmm0, rax');
          return;
        }
        emit(`movsd xmm0, qword ptr [rip + ${constant(node.value)}]`);
        return;

      case 'Boolean':
        emit(`movsd xmm0, qword ptr [rip + ${constant(node.value ? 1 : 0)}]    # ${node.value}`);
        return;

      case 'Variable':
        if (node.functionRef) {
          emit(`lea rax, [rip + ${callableBlock(node.callableId)}]    # the function ${node.functionRef}, as a value`);
          emit('movq xmm0, rax');
          return;
        }
        load(node.storage, node.name);
        if (node.unbox) {
          emit('movq rax, xmm0');
          emit(`movsd xmm0, qword ptr [rax + 8]    # ${node.name} is ${node.valueType} here: the value in its box`);
        }
        return;

      case 'Call':
        callFunction(node);
        return;

      case 'Action':
        if (!node.captures.length) {
          emit(`lea rax, [rip + ${callableBlock(node.actionId)}]    # an action that reads nothing around it`);
          emit('movq xmm0, rax');
          return;
        }
        // the environment: the number of the action, then a copy of each variable it reads
        runtime('pg_env_new', [raw(node.captures.length + 1)]);
        emit(`mov ${slotAddress(node.envSlot)}, rax`);
        emit(`mov qword ptr [rax], ${node.actionId}    # the number of the action`);
        node.captures.forEach((c, i) => {
          expression(c.node);
          copyIfNeeded(c.node.copy, c.node.valueType);
          emit(`mov rax, ${slotAddress(node.envSlot)}`);
          emit(`movsd qword ptr [rax + ${8 * (i + 1)}], xmm0    # ${c.name === '#my' ? 'my' : c.name}`);
        });
        emit(`movsd xmm0, ${slotAddress(node.envSlot)}`);
        return;

      case 'ArrayLiteral':
        arrayLiteral(node);
        return;

      case 'Slot':
        emit(`movsd xmm0, ${slotAddress(node.slot)}`);
        return;

      case 'My':
        load(node.storage, 'my');
        return;

      case 'New':
        if (node.form !== undefined || ['Document', 'File', 'Folder'].includes(node.valueType) || /^(List|Set) of /.test(node.valueType)) newBuiltIn(node);
        else newObject(node);
        return;

      case 'Duration':
        runtime('pg_duration_unit', [val(node.amount), raw(node.unit)]);
        toXmm0();
        return;

      case 'Percent':
        emit(`movsd xmm0, qword ptr [rip + ${constant(node.value)}]    # ${node.raw}%`);
        return;

      case 'Factorial':
        runtime('pg_factorial', [val(node.operand), ctx(node, 'the value')]);
        toXmm0();
        return;

      case 'RandomBetween':
        runtime('pg_random_between', [val(node.from), val(node.to), ctx(node, 'random')]);
        toXmm0();
        return;

      case 'RandomDecimal':
        runtime('pg_random_decimal');
        toXmm0();
        return;

      case 'Ask':
        runtime('pg_ask', [val(node.prompt)]);
        toXmm0();
        return;

      case 'Between':
        runtime('pg_between', [val(node.from), val(node.to), raw(node.unit), raw(node.isDate ? 1 : 0)]);
        toXmm0();
        return;

      case 'As':
        conversion(node);
        return;

      case 'Field':
        if (node.docField) {
          runtime('pg_doc_child', [val(node.object), () => emit(`lea rax, [rip + ${stringLabel(node.field)}]`), raw(node.autoCreate ? 1 : 0), ctx(node, node.field)]);
          toXmm0();
          return;
        }
        if (node.momentField) {
          runtime('pg_moment_field', [val(node.object), raw(node.momentField.code), raw(node.momentField.kind)]);
          toXmm0();
          return;
        }
        if (node.durationField !== undefined) {
          runtime('pg_duration_field', [val(node.object), raw(node.durationField)]);
          toXmm0();
          return;
        }
        expression(node.object);
        emit('movq rax, xmm0                # the object');
        emit(`movsd xmm0, qword ptr [rax + ${8 * node.fieldIndex}]    # .${node.field}`);
        return;

      case 'MethodCall':
      case 'CallValue':
        callFunction(node);
        return;

      case 'Task': {
        if (!backgroundEntries.has(node.spec.label)) backgroundEntries.set(node.spec.label, `L_bg_${backgroundEntries.size}`);
        runtime('pg_task_new', [() => emit(`lea rax, [rip + ${backgroundEntries.get(node.spec.label)}]`), val(node.action)]);
        toXmm0();
        return;
      }

      case 'WaitFor':
        runtime('pg_task_wait', [val(node.task), ctx(node, node.task.name ?? 'the task')]);
        toXmm0();
        return;

      case 'TextTest':
        runtime(node.test === 'letter' ? 'pg_text_is_letter' : 'pg_text_is_digit', [val(node.operand)]);
        toXmm0();
        return;

      case 'TaskDone':
        runtime('pg_task_done', [val(node.operand)]);
        toXmm0();
        return;

      case 'ChoiceValue':
        emit(`movsd xmm0, qword ptr [rip + ${constant(node.index)}]    # ${node.choice}.${choices.get(node.choice).values[node.index]}`);
        return;

      case 'MapLiteral':
        mapLiteral(node);
        return;

      case 'Index':
        index(node);
        return;

      case 'Library':
        library(node);
        return;

      case 'Each': {
        // each x of t becomes …: a new array, one item per item of t
        const text = isTextType(node.collectionType);
        const top = newLabel('each');
        const done = newLabel('each_done');
        expression(node.collection);
        emit(`movsd ${slotAddress(node.collectionSlot)}, xmm0`);
        runtime('pg_array_new');
        emit(`mov ${slotAddress(node.resultSlot)}, rax`);
        runtime(text ? 'pg_text_size' : 'pg_array_size', [slotValue(node.collectionSlot)]);
        emit(`mov ${slotAddress(node.sizeSlot)}, rax`);
        emit(`movsd xmm0, qword ptr [rip + ${constant(1)}]`);
        emit(`movsd ${slotAddress(node.indexSlot)}, xmm0`);
        label(top);
        emit(`movsd xmm0, ${slotAddress(node.indexSlot)}`);
        emit(`ucomisd xmm0, ${slotAddress(node.sizeSlot)}`);
        emit(`ja ${done}`);
        runtime(text ? 'pg_text_letter_at' : 'pg_array_item', [slotValue(node.collectionSlot), slotValue(node.indexSlot)]);
        toXmm0();
        store(node.storage, node.name);
        runtime('pg_array_push', [slotValue(node.resultSlot), val(node.body)]);
        emit(`movsd xmm0, ${slotAddress(node.indexSlot)}`);
        emit(`addsd xmm0, qword ptr [rip + ${constant(1)}]`);
        emit(`movsd ${slotAddress(node.indexSlot)}, xmm0`);
        emit(`jmp ${top}`);
        label(done);
        emit(`movsd xmm0, ${slotAddress(node.resultSlot)}`);
        return;
      }

      case 'Nothing':
        emit(`movabs rax, ${NOTHING}    # nothing`);
        emit('movq xmm0, rax');
        return;

      case 'Safe': {
        // a small try_it: if anything goes wrong, the value is nothing
        const failed = newLabel('safe_failed');
        const done = newLabel('safe_done');
        callC('_pg_try_enter');
        emit('mov rdi, rax');
        callC('_setjmp');
        emit('test eax, eax');
        emit(`jne ${failed}`);
        expression(node.expression);
        emit(`movsd ${slotAddress(node.slot)}, xmm0`);
        callC('_pg_try_leave');
        emit(`movsd xmm0, ${slotAddress(node.slot)}`);
        emit(`jmp ${done}`);
        label(failed);
        emit(`movabs rax, ${NOTHING}    # safe: something went wrong`);
        emit('movq xmm0, rax');
        label(done);
        return;
      }

      case 'AbilityTest':
        runtime('pg_object_can', [val(node.operand), () => emit(`lea rax, [rip + ${stringLabel(node.ability)}]`)]);
        toXmm0();
        return;

      case 'LinkTest': {
        if (node.mode === 'never') {
          emit('xorpd xmm0, xmm0              # made with "=": never linked');
          return;
        }
        if (node.mode === 'same_object') {
          expression(node.operand);
          emit('movq rdx, xmm0');
          emit('push rdx');
          depth++;
          expression(node.to);
          emit('pop rdx');
          depth--;
          emit('movq rax, xmm0');
          emit('cmp rax, rdx                  # the same object?');
        } else {
          emit(`mov rax, ${slotAddress(node.symbolStorage.slot)}    # where ${node.operand.name} points`);
          if (node.to) addressOfInto(node.targetStorage, 'rdx');
          else emit(`lea rdx, [rbp - ${8 * (node.ownSlot + 1)}]    # its own case`);
          emit('cmp rax, rdx');
        }
        emit(`${node.mode === 'link' && !node.to ? 'setne' : 'sete'} al`);
        emit('movzx eax, al');
        emit('cvtsi2sd xmm0, eax');
        return;
      }

      case 'TypeTest': {
        if (node.objectTest) {
          if (abilities.has(node.objectTest)) runtime('pg_object_can', [val(node.operand), () => emit(`lea rax, [rip + ${stringLabel(node.objectTest)}]`)]);
          else runtime('pg_object_is', [val(node.operand), () => emit(`lea rax, [rip + ${classDesc(node.objectTest)}]`)]);
          toXmm0();
          return;
        }
        const t = node.operandType;
        const members = t === 'anything' ? [] : unionParts(t);
        const boxed = !(members.length === 2 && members[1] === 'nothing');
        if (node.testType === 'nothing' || !boxed) {
          // T or nothing: "is T" means "is not nothing"
          expression(node.operand);
          emit('movq rax, xmm0');
          emit(`movabs rcx, ${NOTHING}`);
          emit('cmp rax, rcx');
          emit(`${node.testType === 'nothing' ? 'sete' : 'setne'} al`);
          emit('movzx eax, al');
          emit('cvtsi2sd xmm0, eax');
          return;
        }
        runtime('pg_box_is', [val(node.operand), () => emit(`lea rax, [rip + ${typeDesc(node.testType)}]`)]);
        toXmm0();
        return;
      }

      case 'When':
        runtime('pg_reaction_new', [
          () => emit(`lea rax, [rbp - ${8 * (node.slot + 1)}]    # the watched case of main`),
          () => emit(`lea rax, [rip + ${node.label}]`),
          raw(node.watchKind),
        ]);
        toXmm0();
        return;

      case 'Every':
        runtime('pg_timer_new', [val(node.interval), () => emit(`lea rax, [rip + ${node.label}]`), ctx(node.interval, 'every')]);
        toXmm0();
        return;

      case 'Read':
        need(node, 'the file');
        runtime('pg_file_read', [val(node.file), ctx(node.file, 'the file')]);
        toXmm0();
        return;

      case 'Get':
        need(node, 'the address');
        runtime('pg_get', [val(node.url), ctx(node.url, 'the address')]);
        toXmm0();
        return;

      case 'System':
        need(node, `$${node.name}`);
        if (node.env) runtime('pg_system_env', [() => emit(`lea rax, [rip + ${stringLabel(node.name)}]`)]);
        else runtime(`pg_system_${node.name}`);
        toXmm0();
        return;

      case 'Exists':
        need(node, 'the file');
        runtime('pg_path_exists', [val(node.operand), raw(node.operand.valueType === 'Folder' ? 1 : 0)]);
        toXmm0();
        return;

      case 'Under':
        if (node.what === 'keys') runtime('pg_doc_all_keys', [val(node.arg)]);
        else {
          need(node, 'the folder');
          runtime('pg_folder_list', [val(node.arg), raw(node.what === 'files' ? 0 : 1), raw(1), ctx(node.arg, 'the folder')]);
        }
        toXmm0();
        return;

      case 'Above':
        runtime('pg_path_parent', [val(node.arg)]);
        toXmm0();
        return;

      case 'Cut': {
        const name = node.target.name;
        const target = stored(node.targetStorage, name);
        if (node.to) runtime('pg_array_cut', [target, val(node.from), val(node.to), ctx(node, name)]);
        else runtime('pg_array_cut_one', [target, val(node.from), ctx(node, name)]);
        toXmm0();
        return;
      }

      case 'Join':
        runtime('pg_array_join', [val(node.array), val(node.separator), kindArg(node.kind)]);
        toXmm0();
        return;

      case 'Split':
        runtime('pg_text_split', [val(node.text), val(node.separator)]);
        toXmm0();
        return;

      case 'Letter':
        emit(`lea rax, [rip + ${stringLabel(node.value)}]`);
        emit('movq xmm0, rax');
        return;

      case 'Text':
        text_(node);
        return;

      case 'Unary':
        if (node.operator === '-' && isWide(node.valueType)) {
          expression(node.operand);
          emit('movq rax, xmm0');
          emit('neg rax');
          jumpError('jo', node, OVERFLOW);
          emit('movq xmm0, rax');
          return;
        }
        if (node.variableAddress) {
          addressOf(node.operand.storage);
          emit('movq xmm0, rax                # where the variable lives (unsafe)');
          return;
        }
        expression(node.operand);
        if (node.operator === '@') return; // the address is already the value of the object
        if (node.operator === 'empty') {
          const t = node.operandType;
          emit('movq rdi, xmm0');
          if (t === 'Document') {
            callC('_pg_doc_size');
            emit('movq xmm0, rax');
            emit('xorpd xmm1, xmm1');
            emit('ucomisd xmm0, xmm1');
            emit('sete al');
            emit('movzx eax, al');
            emit('cvtsi2sd xmm0, eax');
            return;
          }
          callC(isMapType(t) ? '_pg_map_is_empty' : isTextType(t) ? '_pg_text_is_empty' : '_pg_array_is_empty');
          toXmm0();
          return;
        }
        if (node.operator === 'not') {
          emit('movapd xmm1, xmm0');
          emit(`movsd xmm0, qword ptr [rip + ${constant(1)}]`);
          emit('subsd xmm0, xmm1          # not x = 1 - x');
          return;
        }
        emit('movapd xmm1, xmm0');
        emit('xorpd xmm0, xmm0');
        emit('subsd xmm0, xmm1          # 0 - x');
        return;

      case 'Binary': {
        if (node.operator === 'and' || node.operator === 'or') {
          logical(node);
          return;
        }
        expression(node.left);
        emit('sub rsp, 8');
        emit('movsd qword ptr [rsp], xmm0   # save the left side');
        depth++;
        expression(node.right);
        emit('movapd xmm1, xmm0');
        emit('movsd xmm0, qword ptr [rsp]   # take the left side back');
        emit('add rsp, 8');
        depth--;
        if (node.time) {
          timeArithmetic(node);
          return;
        }
        {
          const lt = node.left.valueType;
          const rt = node.right.valueType;
          const numbers = (t) => isWholeType(t) || t === 'exact' || t === 'decimal' || t === 'float';
          if (numbers(lt) && numbers(rt) && (isWide(lt) || isWide(rt))) {
            const op = node.operator;
            const integers = (isWholeType(lt) || lt === 'exact') && (isWholeType(rt) || rt === 'exact');
            if (node.percentOf && lt === 'exact') {
              // price - 10%: the runtime keeps the millionths exact
              emit('movq rdi, xmm0');
              emit('movq rsi, xmm1');
              emit(`mov rdx, ${op === '+' ? 1 : 0}`);
              callC('_pg_exact_percent');
              toXmm0();
              return;
            }
            const wideResult = isWide(node.valueType) || ['<', '>', '<=', '>=', '==', '!='].includes(op);
            if (integers && wideResult && !node.percentOf && op !== '~') {
              wideBinary(node, lt, rt);
              return;
            }
            if (isWide(lt)) sideToDouble('xmm0', lt);
            if (isWide(rt) && rt !== undefined && node.right.type !== 'Percent') sideToDouble('xmm1', rt);
          }
        }
        if (node.nothingTest) {
          emit('movq rax, xmm0');
          emit('movq rdx, xmm1');
          emit(`movabs rcx, ${NOTHING}`);
          emit('cmp rax, rcx');
          emit('sete al');
          emit('cmp rdx, rcx');
          emit('sete dl');
          emit('cmp al, dl                   # both nothing, or both something');
          emit(`${node.operator === '==' ? 'sete' : 'setne'} al`);
          emit('movzx eax, al');
          emit('cvtsi2sd xmm0, eax');
          return;
        }
        if (node.addressMath) {
          emit('movq rax, xmm0');
          emit('cvttsd2si rcx, xmm1');
          emit(`${node.operator === '+' ? 'add' : 'sub'} rax, rcx           # move the address (unsafe)`);
          emit('movq xmm0, rax');
          return;
        }
        if (['starts_with', 'ends_with', 'matches'].includes(node.operator)) {
          emit('movq rdi, xmm0');
          emit('movq rsi, xmm1');
          callC(`_pg_text_${node.operator}`);
          toXmm0();
          return;
        }
        if (node.percentOf) {
          // price - 10%  →  price × (1 - 0.10)
          emit(`movsd xmm2, qword ptr [rip + ${constant(1)}]`);
          emit(`${node.operator === '+' ? 'addsd' : 'subsd'} xmm2, xmm1`);
          emit('mulsd xmm0, xmm2');
          if (node.valueType === 'exact') emit('roundsd xmm0, xmm0, 0       # whole millionths');
          return;
        }
        if (node.exact) {
          const scale = `qword ptr [rip + ${constant(EXACT_SCALE)}]`;
          if (node.exact.scaleLeft) emit(`mulsd xmm0, ${scale}    # a whole number, in millionths`);
          if (node.exact.scaleRight) emit(`mulsd xmm1, ${scale}`);
          if (node.operator === '*') {
            emit('mulsd xmm0, xmm1');
            if (node.exact.rescale) {
              emit(`divsd xmm0, ${scale}`);
              emit('roundsd xmm0, xmm0, 0       # whole millionths');
            }
            return;
          }
          if (node.operator === '/') {
            failIfZero(node, 'cannot divide by zero');
            if (node.exact.rescale) emit(`mulsd xmm0, ${scale}`);
            emit('divsd xmm0, xmm1');
            emit('roundsd xmm0, xmm0, 0       # whole millionths');
            return;
          }
        }
        if (node.durationCompare) {
          emit('movq rdi, xmm0');
          emit('movq rsi, xmm1');
          callC('_pg_duration_compare');
          emit('movq xmm0, rax                # -1, 0 or 1');
          emit('xorpd xmm1, xmm1');
          emit('ucomisd xmm0, xmm1');
          emit(`${SET_FOR[node.operator]} al`);
          emit('movzx eax, al');
          emit('cvtsi2sd xmm0, eax');
          return;
        }
        if (node.operator === 'contains') {
          emit('movq rdi, xmm0');
          emit('movq rsi, xmm1');
          if (node.collection !== 'text' && node.collection !== 'document') {
            if (typeof node.kind === 'string') emit(`lea rdx, [rip + ${typeDesc(node.kind.slice(5))}]`);
            else emit(`mov rdx, ${node.kind}`);
          }
          callC({ array: '_pg_array_contains', map: '_pg_map_contains', text: '_pg_text_contains', document: '_pg_doc_contains' }[node.collection]);
          toXmm0();
          return;
        }
        if (node.descType === 'address') {
          emit('movq rax, xmm0');
          emit('movq rcx, xmm1');
          emit('cmp rax, rcx');
          emit(`${node.operator === '==' ? 'sete' : 'setne'} al`);
          emit('movzx eax, al');
          emit('cvtsi2sd xmm0, eax');
          return;
        }
        if (isClassType(node.left.valueType) || isArrayType(node.left.valueType) || node.descType === 'Document' || isUnionType(node.descType)) {
          emit('movq rdi, xmm0');
          emit('movq rsi, xmm1');
          if (node.operator === '+') {
            callC('_pg_array_concat');
            toXmm0();
            return;
          }
          emit(`lea rdx, [rip + ${typeDesc(node.descType ?? node.left.valueType)}]`);
          callC('_pg_value_equal');
          toXmm0();
          if (node.operator === '!=') {
            emit('movapd xmm1, xmm0');
            emit(`movsd xmm0, qword ptr [rip + ${constant(1)}]`);
            emit('subsd xmm0, xmm1');
          }
          return;
        }
        if (isTextType(node.left.valueType)) {
          textOperator(node);
          return;
        }
        switch (node.operator) {
          case '+': emit('addsd xmm0, xmm1'); break;
          case '-': emit('subsd xmm0, xmm1'); break;
          case '*': emit('mulsd xmm0, xmm1'); break;
          case '/':
            failIfZero(node, 'cannot divide by zero');
            emit('divsd xmm0, xmm1');
            break;
          case 'mod':
            failIfZero(node, 'cannot use "mod" with zero');
            callC('_fmod');
            break;
          case '^':
            callC('_pow');
            break;
          case '<':
          case '>':
          case '<=':
          case '>=':
          case '==':
          case '!=':
            emit('ucomisd xmm0, xmm1');
            emit(`${SET_FOR[node.operator]} al`);
            emit('movzx eax, al');
            emit('cvtsi2sd xmm0, eax        # 1.0 if true, 0.0 if false');
            break;
          case '~':
            tilde();
            break;
          default:
            throw new ParagraphError(`unknown operator "${node.operator}"`, node);
        }
        return;
      }

      default:
        throw new ParagraphError(`cannot compile "${node.type}" yet`, node);
    }
  }

  // ---------- calling the runtime ----------

  /**
   * Calls a runtime function. Each operand is a small function that leaves a value in rax;
   * they are computed in order and kept on the stack, then moved into rdi, rsi, rdx…
   * The result comes back in rax.
   */
  function runtime(name, operands = []) {
    for (const operand of operands) {
      operand();
      emit('sub rsp, 8');
      emit('mov qword ptr [rsp], rax');
      depth++;
    }
    for (let i = operands.length - 1; i >= 0; i--) {
      emit(`mov ${ARG_REGISTERS[i]}, qword ptr [rsp]`);
      emit('add rsp, 8');
      depth--;
    }
    callC(`_${name}`);
  }

  const val = (expr) => () => {
    expression(expr);
    emit('movq rax, xmm0');
  };
  const raw = (n) => () => emit(`mov rax, ${n}`);
  /** How the runtime compares items: a number (0 number, 1 text…), or "desc:T", the description of type T. */
  const kindArg = (kind) => (typeof kind === 'string' && kind.startsWith('desc:')
    ? () => emit(`lea rax, [rip + ${typeDesc(kind.slice(5))}]`)
    : raw(kind));
  const numberValue = (x) => () => emit(`mov rax, qword ptr [rip + ${constant(x)}]`);
  const slotValue = (slot) => () => emit(`mov rax, ${slotAddress(slot)}`);
  const stored = (storage, name) => () => {
    load(storage, name);
    emit('movq rax, xmm0');
  };

  /** "Error at file, line L, column C: " + a zero byte + the name of the value, for the runtime messages. */
  function ctx(node, name) {
    const label = message(`Error at ${node.file ?? file}, line ${node.line}, column ${node.column}: \u0000${name}`);
    return () => emit(`lea rax, [rip + ${label}]`);
  }

  /** How a collection is named in messages: its variable name, or "the array". */
  function nameOf(expr, type) {
    if (expr && expr.type === 'Variable') return expr.name;
    return isMapType(type) ? 'the map' : isTextType(type) ? 'the text' : 'the array';
  }

  /** Jumps to a runtime error with a message known at compile time. */
  function failNow(node, what) {
    const errorLabel = `L_error_${labelCount++}`;
    runtimeErrors.push({ label: errorLabel, where: whereOf(node), message: message(what) });
    emit(`jmp ${errorLabel}`);
  }

  /** Tells the runtime that `count` try_it no longer wait (before return, end_here, skip). */
  function leaveTries(count) {
    for (let i = 0; i < count; i++) callC('_pg_try_leave');
  }

  const toXmm0 = () => emit('movq xmm0, rax');

  /** After computing a collection from a variable, makes a copy: "=" copies (spec 5.7). */
  function copyIfNeeded(copy, type) {
    if (!copy) return;
    emit('movq rdi, xmm0');
    if (isNested(type)) {
      emit(`lea rsi, [rip + ${typeDesc(type)}]`);
      callC('_pg_value_copy');
      emit('movq xmm0, rax                # "=" copies a collection, and the collections inside');
      return;
    }
    callC(isMapType(type) ? '_pg_map_copy' : '_pg_array_copy');
    emit('movq xmm0, rax                # "=" copies a collection');
  }

  /** An array or a map that contains arrays or maps. */
  function isNested(type) {
    const inner = isArrayType(type) ? elementType(type) : isMapType(type) ? mapTypes(type).value : null;
    return Boolean(inner && (isArrayType(inner) || isMapType(inner)));
  }

  // ---------- collections: expressions ----------

  function arrayLiteral(node) {
    runtime('pg_array_new');
    emit(`mov ${slotAddress(node.tempSlot)}, rax`);
    for (const item of node.items) runtime('pg_array_push', [slotValue(node.tempSlot), val(item)]);
    emit(`movsd xmm0, ${slotAddress(node.tempSlot)}`);
  }

  function mapLiteral(node) {
    runtime('pg_map_new');
    emit(`mov ${slotAddress(node.tempSlot)}, rax`);
    for (const entry of node.entries) {
      runtime('pg_map_put', [slotValue(node.tempSlot), val(entry.key), val(entry.value), kindArg(node.keyKind)]);
    }
    emit(`movsd xmm0, ${slotAddress(node.tempSlot)}`);
  }

  function index(node) {
    const type = node.collectionType;
    const name = nameOf(node.collection, type);
    if (isMapType(type)) {
      runtime('pg_map_get', [val(node.collection), val(node.from), kindArg(node.kind), ctx(node, name)]);
    } else if (isTextType(type)) {
      if (node.to) runtime('pg_text_slice', [val(node.collection), val(node.from), val(node.to), ctx(node, name)]);
      else runtime('pg_text_pick', [val(node.collection), val(node.from), ctx(node, name)]);
    } else if (node.to) {
      runtime('pg_array_slice', [val(node.collection), val(node.from), val(node.to), ctx(node, name)]);
    } else {
      runtime('pg_array_get', [val(node.collection), val(node.from), ctx(node, name)]);
    }
    toXmm0();
  }

  function library(node) {
    const type = node.argType;
    const name = nameOf(node.arg, type);
    const array = val(node.arg);
    if (node.where) {
      whereLoop(node, name);
      return;
    }
    switch (node.name) {
      case 'position':
        if (node.collection === 'text') runtime('pg_text_position', [val(node.arg), val(node.value)]);
        else runtime('pg_array_position', [val(node.arg), val(node.value), kindArg(node.kind)]);
        break;
      case 'rounded':
        runtime('pg_round_to', [array, node.digits ? val(node.digits) : numberValue(0), ctx(node, 'the value')]);
        break;
      case 'floor':
      case 'ceil':
        expression(node.arg);
        emit(`roundsd xmm0, xmm0, ${node.name === 'floor' ? 1 : 2}       # ${node.name}`);
        return;
      case 'abs':
        expression(node.arg);
        if (isWide(node.argType)) {
          const positive = newLabel('abs_positive');
          emit('movq rax, xmm0');
          emit('test rax, rax');
          emit(`jns ${positive}`);
          emit('neg rax');
          jumpError('jo', node, OVERFLOW);
          label(positive);
          emit('movq xmm0, rax');
          return;
        }
        emit(`movsd xmm1, qword ptr [rip + ${constant(-0)}]`);
        emit('andnpd xmm1, xmm0');
        emit('movapd xmm0, xmm1           # |x|');
        return;
      case 'root':
        runtime('pg_root', [array, ctx(node, 'the value')]);
        break;
      case 'files':
      case 'folders':
        need(node, name);
        runtime('pg_folder_list', [array, raw(node.name === 'files' ? 0 : 1), raw(0), ctx(node.arg, name)]);
        break;
      case 'name':
        runtime('pg_path_name', [array]);
        break;
      case 'path':
        expression(node.arg);
        return;
      case 'code':
        runtime('pg_letter_code', [array, ctx(node, name)]);
        break;
      case 'upper':
      case 'lower':
      case 'capitalize':
      case 'trim':
        runtime(`pg_text_${node.name}`, [array]);
        break;
      case 'random':
        runtime('pg_random_item', [array, ctx(node, name)]);
        break;
      case 'next':
      case 'previous':
        runtime('pg_array_neighbour', [val(node.arg), val(node.value), kindArg(node.kind), raw(node.name === 'next' ? 1 : 0), ctx(node, name)]);
        break;
      case 'size':
        runtime(type === 'Document' ? 'pg_doc_size' : isMapType(type) ? 'pg_map_size' : isTextType(type) ? 'pg_text_size' : 'pg_array_size', [array]);
        break;
      case 'first':
      case 'last': {
        const prefix = isTextType(type) ? 'pg_text' : 'pg_array';
        if (node.count) runtime(`${prefix}_first_n`, [array, val(node.count), raw(node.name === 'last' ? 1 : 0), ctx(node, name)]);
        else runtime(`${prefix}_${node.name}`, [array, ctx(node, name)]);
        break;
      }
      case 'top':
      case 'bottom':
        if (node.keys) {
          runtime('pg_array_top_by_keys', [array, val(node.keys), node.count ? val(node.count) : numberValue(-1), raw(node.name === 'top' ? 1 : 0), kindArg(node.kind), ctx(node, name)]);
          break;
        }
        if (node.by) {
          runtime('pg_array_top_by', [array, node.count ? val(node.count) : numberValue(-1), raw(node.name === 'top' ? 1 : 0), raw(node.by.index), kindArg(node.kind), ctx(node, name)]);
          break;
        }
        runtime('pg_array_top', [array, node.count ? val(node.count) : numberValue(-1), raw(node.name === 'top' ? 1 : 0), kindArg(node.kind), ctx(node, name)]);
        break;
      case 'sum':
        runtime('pg_array_sum', [array, kindArg(node.kind ?? 0), ctx(node, name)]);
        break;
      case 'average':
        runtime('pg_array_average', [array, kindArg(node.kind ?? 0), ctx(node, name)]);
        break;
      case 'sorted':
        if (node.keys) runtime('pg_array_sorted_by_keys', [array, val(node.keys), kindArg(node.kind), raw(0)]);
        else if (node.by) runtime('pg_array_sorted_by', [array, raw(node.by.index), kindArg(node.kind), raw(0)]);
        else runtime('pg_array_sorted', [array, kindArg(node.kind), raw(0)]);
        break;
      case 'reversed':
        runtime('pg_array_reversed', [array]);
        break;
      case 'unique':
        runtime('pg_array_unique', [array, kindArg(node.kind)]);
        break;
      case 'copy':
        if (isClassType(type)) runtime('pg_object_copy', [array]);
        else runtime(isMapType(type) ? 'pg_map_copy' : 'pg_array_copy', [array]);
        break;
      case 'keys':
      case 'values':
        runtime(type === 'Document' ? 'pg_doc_keys' : `pg_map_${node.name}`, [array]);
        break;
      default:
        throw new ParagraphError(`cannot compile "${node.name} of" yet`, node);
    }
    toXmm0();
  }

  // first / last / all / count … where: a small loop over the array, with "it" = each item.
  // "last" goes through the array from the end, so it stops at the first match too.
  function whereLoop(node, name) {
    const top = newLabel('where');
    const next = newLabel('where_next');
    const done = newLabel('where_end');
    const found = newLabel('where_found');
    const backwards = node.name === 'last';
    const snap = slotAddress(node.snapSlot);
    const size = slotAddress(node.sizeSlot);
    const idx = slotAddress(node.indexSlot);
    const result = slotAddress(node.resultSlot);

    expression(node.arg);
    emit(`movsd ${snap}, xmm0`);
    runtime('pg_array_size', [slotValue(node.snapSlot)]);
    emit(`mov ${size}, rax`);
    if (backwards) emit(`mov rax, ${size}`);
    else emit(`mov rax, qword ptr [rip + ${constant(1)}]`);
    emit(`mov ${idx}, rax`);
    if (node.name === 'all') {
      runtime('pg_array_new');
      emit(`mov ${result}, rax`);
    }
    if (node.name === 'count') {
      emit('xorpd xmm0, xmm0');
      emit(`movsd ${result}, xmm0`);
    }

    label(top);
    emit(`movsd xmm0, ${idx}`);
    if (backwards) {
      emit(`ucomisd xmm0, qword ptr [rip + ${constant(1)}]`);
      emit(`jb ${done}`);
    } else {
      emit(`ucomisd xmm0, ${size}`);
      emit(`ja ${done}`);
    }
    runtime('pg_array_item', [slotValue(node.snapSlot), slotValue(node.indexSlot)]);
    emit(`mov ${slotAddress(node.itSlot)}, rax          # it = the item`);
    expression(node.where);
    testXmm0();
    emit(`je ${next}`);
    switch (node.name) {
      case 'all':
        runtime('pg_array_push', [slotValue(node.resultSlot), slotValue(node.itSlot)]);
        break;
      case 'count':
        emit(`movsd xmm0, ${result}`);
        emit(`addsd xmm0, qword ptr [rip + ${constant(1)}]`);
        emit(`movsd ${result}, xmm0`);
        break;
      default: // first, last
        emit(`movsd xmm0, ${slotAddress(node.itSlot)}`);
        emit(`jmp ${found}`);
    }
    label(next);
    emit(`movsd xmm0, ${idx}`);
    emit(`${backwards ? 'subsd' : 'addsd'} xmm0, qword ptr [rip + ${constant(1)}]`);
    emit(`movsd ${idx}, xmm0`);
    emit(`jmp ${top}`);
    label(done);
    if (node.name === 'first' || node.name === 'last') {
      failNow(node, `no item of ${name} matches the condition of "where"`);
      label(found);
    } else {
      emit(`movsd xmm0, ${result}`);
    }
  }

  // ---------- texts ----------

  /** Converts the value in xmm0 (of the given type) into the address of a text, in rax. */
  function toText(valueType) {
    switch (valueType) {
      case 'text':
      case 'letter':
        emit('movq rax, xmm0');
        return;
      case 'bool':
        testXmm0();
        emit('lea rax, [rip + L_text_false]');
        emit('lea rcx, [rip + L_text_true]');
        emit('cmovne rax, rcx');
        return;
      default:
        if (valueType === 'address') {
          emit('movq rdi, xmm0');
          callC('_pg_address_text');
          return;
        }
        if (valueType === 'float') {
          emit('movq rdi, xmm0');
          callC('_pg_float_text');
          return;
        }
        if (isWide(valueType)) {
          emit('movq rdi, xmm0');
          emit(`mov rsi, ${WIDE_KIND[valueType]}`);
          callC('_pg_wide_text');
          return;
        }
        if (isJobType(valueType) || isUnionType(valueType) || isArrayType(valueType) || isMapType(valueType) || isClassType(valueType) || isChoiceType(valueType) || valueType in BUILT_IN_DESC) {
          emit('movq rdi, xmm0');
          emit(`lea rsi, [rip + ${typeDesc(valueType)}]`);
          callC('_pg_value_to_text');
          return;
        }
        // int, decimal: asprintf(&scratch, "%.15g", xmm0)
        emit(`lea rdi, ${scratchLea}`);
        emit('lea rsi, [rip + L_fmt_g]');
        emit('mov al, 1');
        callC('_pg_asprintf');
        emit(`mov rax, ${scratch}`);
    }
  }

  /** asprintf(&scratch, "%s%s", rdx, rcx) → address of the joined text in rax. */
  function joinRdxRcx() {
    emit(`lea rdi, ${scratchLea}`);
    emit('lea rsi, [rip + L_fmt_join]');
    emit('xor eax, eax');
    callC('_pg_asprintf');
    emit(`mov rax, ${scratch}`);
  }

  // "Hello {name}!" : start with the first part, then join each next part to it.
  // The text built so far waits on the stack while the next part is computed.
  function text_(node) {
    const parts = node.parts.filter((part) => part !== '');
    if (parts.length === 0) parts.push('');
    if (parts.length === 1 && typeof parts[0] === 'string') {
      emit(`lea rax, [rip + ${stringLabel(parts[0])}]`);
      emit('movq xmm0, rax');
      return;
    }
    const partToRax = (part) => {
      if (typeof part === 'string') {
        emit(`lea rax, [rip + ${stringLabel(part)}]`);
      } else {
        expression(part);
        toText(part.valueType);
      }
    };
    partToRax(parts[0]);
    emit('sub rsp, 8');
    emit('mov qword ptr [rsp], rax      # the text so far');
    depth++;
    for (const part of parts.slice(1)) {
      partToRax(part);
      emit('mov rcx, rax');
      emit('mov rdx, qword ptr [rsp]');
      joinRdxRcx();
      emit('mov qword ptr [rsp], rax');
    }
    emit('mov rax, qword ptr [rsp]');
    emit('add rsp, 8');
    depth--;
    emit('movq xmm0, rax');
  }

  // text + text, text == text, text != text      (left in xmm0, right in xmm1)
  function textOperator(node) {
    if (node.operator === '+') {
      emit('movq rdx, xmm0');
      emit('movq rcx, xmm1');
      joinRdxRcx();
      emit('movq xmm0, rax');
      return;
    }
    // == != < > <= >= : strcmp gives 0 when both texts are equal, < 0 when the left one comes first
    emit('movq rdi, xmm0');
    emit('movq rsi, xmm1');
    callC('_strcmp');
    emit('test eax, eax');
    emit(`${{ '==': 'sete', '!=': 'setne', '<': 'setl', '>': 'setg', '<=': 'setle', '>=': 'setge' }[node.operator]} al`);
    emit('movzx eax, al');
    emit('cvtsi2sd xmm0, eax');
  }

  // a ~ b  ⟺  |a - b| <= tolerance × max(|a|, |b|, 1)        (a in xmm0, b in xmm1)
  function tilde() {
    emit(`movsd xmm3, qword ptr [rip + ${constant(-0)}]    # sign bit mask`);
    emit('movapd xmm2, xmm0');
    emit('subsd xmm2, xmm1');
    emit('andnpd xmm3, xmm2          # xmm3 = |a - b|');
    emit(`movsd xmm4, qword ptr [rip + ${constant(-0)}]`);
    emit('andnpd xmm4, xmm0          # xmm4 = |a|');
    emit(`movsd xmm5, qword ptr [rip + ${constant(-0)}]`);
    emit('andnpd xmm5, xmm1          # xmm5 = |b|');
    emit('maxsd xmm4, xmm5');
    emit(`maxsd xmm4, qword ptr [rip + ${constant(1)}]`);
    emit(`mulsd xmm4, qword ptr [rip + ${constant(TILDE_TOLERANCE)}]`);
    emit('ucomisd xmm3, xmm4');
    emit('setbe al                   # |a - b| <= limit');
    emit('movzx eax, al');
    emit('cvtsi2sd xmm0, eax');
  }

  // `and` / `or` stop as soon as the answer is known ("short-circuit"):
  // in `x != 0 and 10 / x > 1`, the division is not done when x is 0.
  function logical(node) {
    const done = newLabel(node.operator);
    expression(node.left);
    testXmm0();
    // and: if the left side is false, the answer is false (already in xmm0)
    // or:  if the left side is true, the answer is true (already in xmm0)
    emit(`${node.operator === 'and' ? 'je' : 'jne'} ${done}`);
    expression(node.right);
    label(done);
  }

  // ---------- statements ----------

  /** Reads a value into xmm0, wherever it lives. */
  function load(storage, name) {
    switch (storage.kind) {
      case 'env':
        emit(`mov rax, ${slotAddress(storage.slot)}    # the environment of the action`);
        emit(`movsd xmm0, qword ptr [rax + ${8 * storage.index}]    # ${name} (copied when the action was made)`);
        return;
      case 'global':
        emit(`movsd xmm0, qword ptr [rip + ${storage.label}]    # ${name}`);
        return;
      case 'ref':
        emit(`mov rax, ${slotAddress(storage.slot)}    # address of ${name}`);
        emit('movsd xmm0, qword ptr [rax]');
        return;
      default:
        emit(`movsd xmm0, ${slotAddress(storage.slot)}    # ${name}`);
    }
  }

  /** Writes a register (xmm0 by default) where a value lives. */
  function store(storage, name, register = 'xmm0') {
    if (storage.lockable) {
      if (register !== 'xmm0') emit(`movapd xmm0, ${register}`);
      checkUnlocked(storage, name);
      register = 'xmm0';
    }
    const watched = hasReactions && (storage.kind === 'ref' || (storage.kind === 'frame' && mainFrame && watchedSlots.has(storage.slot)));
    if (watched) {
      // a "when … changes" may watch it: store, then tell the runtime (with the old value)
      addressOf(storage);
      emit('mov rdx, qword ptr [rax]      # the old value');
      emit(`movsd qword ptr [rax], ${register}    # ${name} = …`);
      notify();
      return;
    }
    switch (storage.kind) {
      case 'global':
        emit(`movsd qword ptr [rip + ${storage.label}], ${register}    # ${name} = …`);
        return;
      case 'ref':
        emit(`mov rax, ${slotAddress(storage.slot)}    # address of ${name}`);
        emit(`movsd qword ptr [rax], ${register}    # ${name} = … (the caller's variable)`);
        return;
      default:
        emit(`movsd ${slotAddress(storage.slot)}, ${register}    # ${name} = …`);
    }
  }

  /** The address of a variable, in a given register. */
  function addressOfInto(storage, register) {
    emit('push rax');
    depth++;
    addressOf(storage);
    emit(`mov ${register}, rax`);
    emit('pop rax');
    depth--;
  }

  /** "lock x" somewhere: before changing x, the runtime checks that it is not locked. */
  function checkUnlocked(storage, name) {
    emit('sub rsp, 8');
    emit('movsd qword ptr [rsp], xmm0');
    depth++;
    runtime('pg_check_unlocked', [() => addressOf(storage), ctx(current, name)]);
    emit('movsd xmm0, qword ptr [rsp]');
    emit('add rsp, 8');
    depth--;
  }

  /** pg_notify(address in rax, old value in rdx), keeping xmm0. */
  function notify() {
    emit('mov rdi, rax');
    emit('mov rsi, rdx');
    emit('sub rsp, 8');
    emit('movsd qword ptr [rsp], xmm0');
    depth++;
    callC('_pg_notify');
    emit('movsd xmm0, qword ptr [rsp]');
    emit('add rsp, 8');
    depth--;
  }

  /** Puts in rax the address of a variable (for "&x"). */
  function addressOf(storage) {
    switch (storage.kind) {
      case 'env':
        emit(`mov rax, ${slotAddress(storage.slot)}`);
        emit(`lea rax, [rax + ${8 * storage.index}]`);
        return;
      case 'global':
        emit(`lea rax, [rip + ${storage.label}]`);
        return;
      case 'ref':
        emit(`mov rax, ${slotAddress(storage.slot)}       # already an address`);
        return;
      default:
        emit(`lea rax, [rbp - ${8 * (storage.slot + 1)}]`);
    }
  }

  // f(a, b): push b then a (8 bytes each, aligned on 16 bytes), call, then remove them.
  function callFunction(node) {
    if (node.valueDispatch) {
      // an action among several kinds: its number says which version to call
      const table = `L_dispatch_${dispatchCount++}`;
      descriptors.push(`${table}:`, `    .quad ${node.valueDispatch.map((d) => `${d.id}, ${d.spec.label}`).join(', ')}`);
      expression(node.callee);
      emit(`movsd ${slotAddress(node.calleeSlot)}, xmm0    # the action`);
      runtime('pg_callable_dispatch', [slotValue(node.calleeSlot), () => emit(`lea rax, [rip + ${table}]`), raw(node.valueDispatch.length), ctx(node, node.name ?? 'the action')]);
      emit(`mov ${slotAddress(node.functionSlot)}, rax`);
      node.spec = { ...node.spec, label: slotAddress(node.functionSlot) };
    }
    if (node.dispatch) {
      // the object decides which version runs: pg_dispatch finds it in a table (class → routine)
      const table = `L_dispatch_${dispatchCount++}`;
      descriptors.push(`${table}:`, `    .quad ${node.dispatch.map((d) => `${classDesc(d.className)}, ${d.spec.label}`).join(', ')}`);
      expression(node.object);
      emit(`movsd ${slotAddress(node.objectSlot)}, xmm0    # the object`);
      runtime('pg_dispatch', [slotValue(node.objectSlot), () => emit(`lea rax, [rip + ${table}]`), raw(node.dispatch.length), ctx(node, node.name)]);
      emit(`mov ${slotAddress(node.functionSlot)}, rax    # the version of ${node.name} for this object`);
      node.spec = { ...node.spec, label: slotAddress(node.functionSlot) };
    }
    const args = node.resolvedArgs;
    const pad = (depth + args.length) % 2 === 1;
    if (pad) {
      emit('sub rsp, 8                  # keep the stack aligned for the call');
      depth++;
    }
    for (const arg of [...args].reverse()) {
      if (arg.byRef) {
        addressOf(arg.value.storage);
      } else {
        expression(arg.value);
        copyIfNeeded(arg.copy, arg.value.valueType);
        emit('movq rax, xmm0');
      }
      emit('sub rsp, 8');
      emit(`mov qword ptr [rsp], rax      # argument ${arg.byRef ? '&' : ''}${arg.name ?? ''}`.trimEnd());
      depth++;
    }
    emit(`call ${node.spec.label}`);
    const removed = args.length + (pad ? 1 : 0);
    if (removed > 0) emit(`add rsp, ${8 * removed}`);
    depth -= removed;
  }

  function statement(node) {
    current = node;
    switch (node.type) {
      case 'Pause': {
        // a table of the variables: name, type, where (0 frame + offset, 1 global address, 2 "&" + offset)
        comment(`line ${node.line}: pause`);
        const table = `L_pause_${labelCount++}`;
        const rows = node.inspect.map((v) => {
          const where = v.storage.kind === 'global' ? `1, ${v.storage.label}`
            : `${v.storage.kind === 'ref' ? 2 : 0}, ${-8 * (v.storage.slot + 1)}`;
          return `    .quad ${stringLabel(v.name)}, ${typeDesc(v.type)}, ${where}`;
        });
        descriptors.push(`${table}:`, ...(rows.length ? rows : ['    .quad 0']));
        runtime('pg_pause', [
          () => emit(`lea rax, [rip + ${table}]`),
          raw(node.inspect.length),
          () => emit('mov rax, rbp                  # the frame where the variables live'),
          () => emit(`lea rax, [rip + ${stringLabel(`paused at ${node.file ?? file}, line ${node.line}`)}]`),
        ]);
        return;
      }

      case 'Link':
        comment(`line ${node.line}: ${node.name} = &${node.target.name}`);
        addressOf(node.target.storage);
        emit(`mov ${slotAddress(node.storage.slot)}, rax    # ${node.name} is linked to ${node.target.name}`);
        return;

      case 'Unlink':
        comment(`line ${node.line}: unlink ${node.target.name}`);
        if (node.mode === 'link') {
          // keep the value, in its own case, and point there
          load(node.storage, node.target.name);
          emit(`movsd ${slotAddress(node.ownSlot)}, xmm0`);
          emit(`lea rax, [rbp - ${8 * (node.ownSlot + 1)}]`);
          emit(`mov ${slotAddress(node.storage.slot)}, rax    # ${node.target.name} has its own value now`);
        } else {
          runtime('pg_object_copy', [stored(node.storage, node.target.name)]);
          toXmm0();
          store(node.storage, node.target.name);
        }
        return;

      case 'Lock':
      case 'Unlock': {
        const on = node.type === 'Lock' ? 1 : 0;
        comment(`line ${node.line}: ${node.type.toLowerCase()} ${node.target.name}`);
        if (node.mode === 'object') runtime('pg_object_lock', [val(node.target), raw(on)]);
        else runtime('pg_lock_address', [() => addressOf(node.storage), raw(on)]);
        return;
      }

      case 'Show':
        comment(`line ${node.line}: show`);
        if (node.table || node.bold || node.colorCode) {
          const t = node.expression.valueType;
          if (node.table) {
            runtime('pg_table_text', [val(node.expression), () => emit(`lea rax, [rip + ${typeDesc(t)}]`)]);
          } else {
            expression(node.expression);
            if (isTextType(t)) emit('movq rax, xmm0');
            else toText(t);
          }
          emit('mov rdi, rax');
          emit(`mov rsi, ${node.bold ? 1 : 0}`);
          emit(`mov rdx, ${node.colorCode ?? 0}`);
          callC('_pg_show_styled');
          return;
        }
        expression(node.expression);
        if (node.expression.valueType === 'float' || isWide(node.expression.valueType)) {
          toText(node.expression.valueType);
          emit('mov rdi, rax');
          callC('_puts');
          return;
        }
        if (isTextType(node.expression.valueType)) {
          emit('movq rdi, xmm0');
          callC('_puts');
          return;
        }
        const t = node.expression.valueType;
        if (isJobType(t) || isUnionType(t) || isArrayType(t) || isMapType(t) || isClassType(t) || isChoiceType(t) || t === 'address' || t in BUILT_IN_DESC) {
          toText(node.expression.valueType);
          emit('mov rdi, rax');
          callC('_puts');
          return;
        }
        if (node.expression.valueType === 'bool') {
          testXmm0();
          emit('lea rdi, [rip + L_text_false]');
          emit('lea rax, [rip + L_text_true]');
          emit('cmovne rdi, rax            # "true" if xmm0 is not 0');
          callC('_puts');
          return;
        }
        emit('lea rdi, [rip + L_fmt_number]');
        emit('mov al, 1');
        callC('_printf');
        return;

      case 'Repeat':
        repeat(node);
        return;

      case 'While':
        whileLoop(node);
        return;

      case 'ForEach':
        forEach(node);
        return;

      case 'EndHere':
        leaveTries(tryDepth - loops.at(-1).tryDepth);
        emit(`jmp ${loops.at(-1).endLabel}           # end_here`);
        return;

      case 'Skip':
        leaveTries(tryDepth - loops.at(-1).tryDepth);
        emit(`jmp ${loops.at(-1).nextLabel}           # skip`);
        return;

      case 'Hum':
        comment(`line ${node.line}: hum`);
        expression(node.message);
        emit('movq rsi, xmm0');
        emit(`lea rdi, [rip + ${message(`${file}, line ${node.line}`)}]`);
        callC('_pg_hum');
        return;

      case 'Oops':
        comment(`line ${node.line}: oops`);
        expression(node.message);
        emit('movq rsi, xmm0');
        emit(`lea rdi, [rip + ${whereOf(node)}]`);
        callC('_pg_raise');
        return;

      case 'Check': {
        comment(`line ${node.line}: check`);
        const ok = newLabel('check_ok');
        expression(node.condition);
        testXmm0();
        emit(`jne ${ok}`);
        if (node.message) {
          expression(node.message);
          emit('movq rsi, xmm0');
        } else {
          emit(`lea rsi, [rip + ${message(`check failed: ${node.text}`)}]`);
        }
        emit(`lea rdi, [rip + ${whereOf(node)}]`);
        callC('_pg_raise');
        label(ok);
        return;
      }

      case 'TryIt':
        tryIt(node);
        return;

      case 'Retry': {
        const tryNode = node.tryNode;
        const giveUp = newLabel('retry_give_up');
        const retry = slotAddress(tryNode.retrySlot);
        comment(`line ${node.line}: retry`);
        expression(node.count);
        emit('cvttsd2si rcx, xmm0');
        emit(`mov rax, ${retry}`);
        emit('cmp rax, rcx');
        emit(`jge ${giveUp}              # no try left`);
        emit('inc rax');
        emit(`mov ${retry}, rax`);
        emit(`jmp ${tryNode.tryLabel}           # try again`);
        label(giveUp);
        if (tryNode.anywayBody) tryNode.anywayBody.forEach(statement);
        callC('_pg_reraise');
        return;
      }

      case 'Test':
        return; // compiled only by "paragraph test"

      case 'RunTests':
        runTests();
        return;

      case 'DependingOn':
        dependingOn(node);
        return;

      case 'If': {
        comment(`line ${node.line}: if`);
        const end = newLabel('end_if');
        for (const branch of node.branches) {
          const next = newLabel('next');
          expression(branch.condition);
          testXmm0();
          emit(`je ${next}                 # condition false: skip this block`);
          branch.body.forEach(statement);
          emit(`jmp ${end}`);
          label(next);
        }
        if (node.elseBody) node.elseBody.forEach(statement);
        label(end);
        return;
      }

      case 'Assign':
      case 'Constant':
        comment(`line ${node.line}: ${node.name} ${node.type === 'Constant' ? 'is always' : '='} …`);
        expression(node.expression);
        applyStore(node.expression);
        copyIfNeeded(node.copy, node.expression.valueType);
        store(node.storage, node.name);
        return;

      case 'Declare':
        for (const declaration of node.declarations) {
          if (!declaration.expression) continue; // a declaration without value reserves the slot only
          comment(`line ${declaration.line}: ${declaration.name} is ${declaration.varType} = …`);
          expression(declaration.expression);
          applyStore(declaration.expression);
          copyIfNeeded(declaration.copy, declaration.expression.valueType);
          store(declaration.storage, declaration.name);
        }
        return;

      case 'Round':
        comment(`line ${node.line}: round ${node.target.name}`);
        runtime('pg_round_to', [stored(node.targetStorage, node.target.name), node.digits ? val(node.digits) : numberValue(0), ctx(node, node.target.name)]);
        toXmm0();
        if (node.targetType === 'float') {
          emit('cvtsd2ss xmm0, xmm0');
          emit('cvtss2sd xmm0, xmm0');
        }
        store(node.targetStorage, node.target.name);
        return;

      case 'Shuffle':
        runtime('pg_shuffle', [node.targetPath ? val(node.targetPath) : stored(node.targetStorage, node.target.name)]);
        return;

      case 'Wait':
        runtime('pg_wait', [val(node.duration)]);
        return;

      case 'Swap': {
        comment(`line ${node.line}: swap`);
        expression(node.a);
        emit('sub rsp, 8');
        emit('movsd qword ptr [rsp], xmm0   # the first value, aside');
        depth++;
        expression(node.b);
        storeInto(node.a);
        emit('movsd xmm0, qword ptr [rsp]');
        emit('add rsp, 8');
        depth--;
        storeInto(node.b);
        return;
      }

      case 'Convert':
        comment(`line ${node.line}: convert ${node.target.name} in ${node.targetType}`);
        conversion(node.as);
        store(node.storage, node.target.name);
        return;

      case 'BackgroundStatement':
        comment(`line ${node.line}: ${node.task.type === 'When' ? 'when' : 'every'}`);
        expression(node.task);
        return;

      case 'Control':
        comment(`line ${node.line}: ${node.action} ${node.target.name}`);
        runtime(node.job ? `pg_job_${node.action}` : `pg_task_${node.action}`, [val(node.target)]);
        return;

      case 'WaitForStatement':
        comment(`line ${node.line}: wait for …`);
        expression(node.wait);
        return;

      case 'WaitUntil': {
        comment(`line ${node.line}: wait until …`);
        const top = newLabel('wait_until');
        const done = newLabel('wait_done');
        label(top);
        expression(node.condition);
        testXmm0();
        emit(`jne ${done}`);
        runtime('pg_wait_step', [ctx(node, 'wait until')]);
        emit(`jmp ${top}`);
        label(done);
        return;
      }

      case 'Unsafe':
        comment(`line ${node.line}: unsafe`);
        node.body.forEach(statement);
        return;

      case 'Bof':
        comment(`line ${node.line}: bof`);
        if (node.authorize) runtime('pg_authorize', [raw(node.authorize), raw(1)]);
        return;

      case 'Authorize':
        comment(`line ${node.line}: ${node.grant ? 'authorize' : 'unauthorize'} ${node.permissions.map((p) => p.name).join(', ')}`);
        runtime('pg_authorize', [raw(node.bits), raw(node.grant ? 1 : 0)]);
        return;

      case 'Quit':
        comment(`line ${node.line}: quit`);
        runtime('pg_quit', [node.message ? textOf(node.message) : raw(0)]);
        return;

      case 'FilePut':
        comment(`line ${node.line}: put … in a file`);
        need(node, 'the file');
        runtime('pg_file_write', [val(node.file), textOf(node.value), raw(0), ctx(node.file, 'the file')]);
        return;

      case 'Launch': {
        comment(`line ${node.line}: launch`);
        runtime('pg_array_new');
        emit(`mov ${slotAddress(node.argsSlot)}, rax    # the arguments ($args of the launched program)`);
        for (const arg of node.args) runtime('pg_array_push', [slotValue(node.argsSlot), textOf(arg)]);
        const literal = node.path.type === 'Text' && node.path.parts.every((part) => typeof part === 'string');
        if (literal && options.compileChild) {
          // v0.17: the launched program was compiled with this one; it runs in a copy of this process (fork)
          const path = node.path.parts.join('');
          const entry = options.compileChild(path, node.path);
          runtime('pg_launch_embedded', [
            () => emit(`lea rax, [rip + ${entry}]`),
            slotValue(node.argsSlot),
            () => emit(`lea rax, [rip + ${stringLabel(path)}]`),
            ctx(node.path, 'the program'),
          ]);
          return;
        }
        runtime('pg_launch', [
          val(node.path),
          slotValue(node.argsSlot),
          () => emit(`lea rax, [rip + ${stringLabel(options.dir ?? '.')}]`),
          () => emit(`lea rax, [rip + ${stringLabel(options.nodePath ?? 'node')}]`),
          () => emit(`lea rax, [rip + ${stringLabel(options.cliPath ?? 'paragraph')}]`),
          ctx(node.path, 'the program'),
        ]);
        return;
      }

      case 'HasAssign':
        comment(`line ${node.line}: ${node.name} has …`);
        expression(node.expression);
        store(node.storage, node.name);
        return;

      case 'FieldAssign': {
        const target = node.target;
        if (node.document) {
          comment(`line ${node.line}: ….${target.field} = … (a document)`);
          const leaf = node.docText === 'Date' || node.docText === 'DateTime'
            ? () => runtime('pg_moment_iso', [val(node.expression), raw(node.docText === 'DateTime' ? 1 : 0)])
            : node.docText ? textOf(node.expression)
            : val(node.expression);
          runtime('pg_doc_set', [
            val(target.object),
            () => emit(`lea rax, [rip + ${stringLabel(target.field)}]`),
            leaf,
            raw(node.docKind),
            raw(node.docAux ?? 0),
            ctx(target, target.field),
          ]);
          return;
        }
        comment(`line ${node.line}: ….${target.field} ${node.share ? 'has' : '='} …`);
        if (program.hasLocks) runtime('pg_object_check', [val(target.object), ctx(target, target.object.type === 'Variable' ? target.object.name : 'the object')]);
        expression(node.expression);
        applyStore(node.expression);
        copyIfNeeded(node.copy, node.expression.valueType);
        emit('sub rsp, 8');
        emit('movsd qword ptr [rsp], xmm0   # the new value, aside');
        depth++;
        expression(target.object);
        emit('movq rax, xmm0                # the object');
        emit('movsd xmm0, qword ptr [rsp]');
        emit('add rsp, 8');
        depth--;
        emit(`movsd qword ptr [rax + ${8 * target.fieldIndex}], xmm0    # .${target.field} = …`);
        if (hasReactions) runtime('pg_notify_object', [val(target.object)]);
        return;
      }

      case 'ClassDef':
        if (node.kind === 'object') {
          comment(`line ${node.line}: the unique object ${node.name}`);
          expression(node.newNode);
          store(node.storage, node.name);
        }
        return;

      case 'ChoiceDef':
      case 'AbilityDef':
        return;

      case 'Take':
        comment(`line ${node.line}: take … from …`);
        node.assigns.forEach(statement);
        return;

      case 'MultiAssign':
        comment(`line ${node.line}: ${node.names.join(', ')} = …`);
        callFunction(node.expression);
        node.names.forEach((name, i) => store(node.storages[i], name, `xmm${i}`));
        return;

      case 'CallStatement':
        comment(`line ${node.line}: ${node.call.name}(…)`);
        callFunction(node.call);
        return;

      case 'ForEachItem':
        forEachItem(node);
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
        comment(`line ${node.line}: ${node.type.toLowerCase()} … ${node.target.name}`);
        collectionStatement(node);
        if (hasReactions && node.targetPath) {
          // add … to shelf.books, grid[2][1] = 5: the object or the array that holds it has changed
          const owner = node.targetPath.type === 'Field' ? node.targetPath.object : node.targetPath.collection;
          runtime('pg_notify_object', [val(owner)]);
        }
        if (hasReactions && !node.targetPath && node.targetStorage && (node.targetStorage.kind === 'ref' || (node.targetStorage.kind === 'frame' && mainFrame && watchedSlots.has(node.targetStorage.slot)))) {
          addressOf(node.targetStorage);
          emit('mov rdx, qword ptr [rax]      # same array, changed inside');
          notify();
        }
        return;

      case 'Return': {
        comment(`line ${node.line}: return`);
        const count = node.values.length;
        if (count === 1) {
          expression(node.values[0]);
        } else if (count > 1) {
          // Several results: compute them all on the stack, then take them back into xmm0, xmm1…
          for (const value of node.values) {
            expression(value);
            emit('sub rsp, 8');
            emit('movsd qword ptr [rsp], xmm0');
            depth++;
          }
          for (let i = count - 1; i >= 0; i--) {
            emit(`movsd xmm${i}, qword ptr [rsp]`);
            emit('add rsp, 8');
            depth--;
          }
        }
        leaveTries(tryDepth);
        emit(`jmp ${returnLabel}`);
        return;
      }

      case 'DoIt':
        comment(`line ${node.line}: do_it`);
        callFunction(node.call);
        return;

      default:
        throw new ParagraphError(`cannot compile "${node.type}" yet`, node);
    }
  }

  // ---------- the system (v0.12) ----------

  /** The runtime refuses if the permission of this node is not given (any more). */
  function need(node, name) {
    if (node.permission) runtime('pg_need', [raw(node.permission), ctx(node, name)]);
  }

  /** An operand for runtime(): any value, written as a text (a Document as JSON). */
  function textOf(valueNode) {
    return () => {
      expression(valueNode);
      const t = valueNode.valueType;
      if (isTextType(t)) emit('movq rax, xmm0');
      else toText(t);
    };
  }

  // ---------- numbers (v0.11) ----------

  /** What to do with a number before storing it (see checkFits in the checker). The value is in xmm0. */
  function applyStore(valueNode) {
    const plan = valueNode.store;
    if (!plan) return;
    if (plan.box) {
      // a union of several types: the value goes into a box that remembers its type
      runtime('pg_box', [() => emit('movq rax, xmm0'), () => emit(`lea rax, [rip + ${typeDesc(plan.box)}]`)]);
      toXmm0();
      return;
    }
    if (plan.toWide) {
      runtime('pg_double_to_wide', [() => emit('movq rax, xmm0'), raw(WIDE_KIND[plan.toWide]), ctx(valueNode, 'the value')]);
      toXmm0();
      return;
    }
    if (plan.wideTo) {
      runtime('pg_wide_convert', [() => emit('movq rax, xmm0'), raw(WIDE_KIND[valueNode.valueType]), raw(WIDE_KIND[plan.wideTo]), ctx(valueNode, 'the value')]);
      toXmm0();
      return;
    }
    if (plan.fromWide) wideToDouble(plan.fromWide);
    if (plan.check !== undefined) {
      runtime(plan.wrap ? 'pg_wrap_whole' : 'pg_check_whole', [() => emit('movq rax, xmm0'), raw(plan.check), ctx(valueNode, 'the value')]);
      toXmm0();
    }
    if (plan.toFloat) {
      emit('cvtsd2ss xmm0, xmm0           # rounded to float precision');
      emit('cvtss2sd xmm0, xmm0');
    }
    if (plan.scaleExact) emit(`mulsd xmm0, qword ptr [rip + ${constant(EXACT_SCALE)}]    # in millionths`);
  }

  /** Stores xmm0 into a variable or a position of an array (for swap). */
  function storeInto(target) {
    if (target.type === 'Variable') {
      store(target.storage, target.name);
      return;
    }
    // tab[i] = xmm0
    emit('sub rsp, 8');
    emit('movsd qword ptr [rsp], xmm0');
    depth++;
    runtime('pg_array_set', [val(target.collection), val(target.from), () => emit(`mov rax, qword ptr [rsp + ${8 * 2}]`), ctx(target, nameOf(target.collection, target.collectionType))]);
    emit('add rsp, 8');
    depth--;
  }

  // ---------- built-in objects (v0.10) ----------

  function newBuiltIn(node) {
    const type = node.valueType;
    if (/^(List|Set) of /.test(type)) {
      runtime('pg_array_new');
      emit(`mov ${slotAddress(node.tempSlot)}, rax`);
      const set = type.startsWith('Set');
      for (const arg of node.args) {
        if (set) runtime('pg_set_add', [slotValue(node.tempSlot), val(arg.value), kindArg(node.kind)]);
        else runtime('pg_array_push', [slotValue(node.tempSlot), val(arg.value)]);
      }
      emit(`movsd xmm0, ${slotAddress(node.tempSlot)}`);
      return;
    }
    if (type === 'Document') {
      runtime('pg_doc_new');
      toXmm0();
      return;
    }
    if (type === 'File' || type === 'Folder') {
      runtime('pg_path_new', [val(node.args[0].value)]);
      toXmm0();
      return;
    }
    const args = node.args.map((a) => val(a.value));
    const where = ctx(node, type);
    const calls = {
      Date: { parse: ['pg_date_parse', [args[0], where]], parts: ['pg_date_new', [...args, where]] },
      Time: {
        parse: ['pg_time_parse', [args[0], where]],
        parts2: ['pg_time_new', [args[0], args[1], numberValue(0), where]],
        parts: ['pg_time_new', [...args, where]],
      },
      DateTime: { parse: ['pg_datetime_parse', [args[0], where]], parts: ['pg_datetime_new', args] },
      Duration: { parse: ['pg_duration_parse', [args[0], where]] },
    };
    const [fn, operands] = calls[type][node.form];
    runtime(fn, operands);
    toXmm0();
  }

  // dates and durations: the two sides are already in xmm0 and xmm1
  function timeArithmetic(node) {
    const t = node.time;
    emit('movq rdi, xmm0');
    emit('movq rsi, xmm1');
    if (t.swap) emit('xchg rdi, rsi');
    switch (t.kind) {
      case 'add':
      case 'sub': {
        emit(`mov rdx, ${t.kind === 'sub' ? 1 : 0}`);
        if (t.moment === 'Date') {
          emit(`lea rcx, [rip + ${message(`Error at ${node.file ?? file}, line ${node.line}, column ${node.column}: \u0000date`)}]`);
          callC('_pg_date_add');
        } else {
          callC(t.moment === 'Time' ? '_pg_time_add' : '_pg_datetime_add');
        }
        break;
      }
      case 'diff':
        emit(`mov rdx, ${t.moment === 'Date' ? 1 : 0}`);
        callC('_pg_moment_diff');
        break;
      case 'dur_add':
      case 'dur_sub':
        emit(`mov rdx, ${t.kind === 'dur_sub' ? 1 : 0}`);
        callC('_pg_duration_add');
        break;
      case 'scale':
        callC('_pg_duration_scale');
        break;
    }
    toXmm0();
  }

  // value as type
  function conversion(node) {
    const where = ctx(node, 'the value');
    const v = val(node.value);
    const from = node.fromType;
    const to = node.valueType;
    if ((isWide(from) || isWide(to)) && from !== to && to !== 'text' && from !== 'Document') {
      if (to === 'hex' || to === 'binary' || node.mode === 'hex' || node.mode === 'binary') {
        expression(node.value);
        wideToDouble(from);
        runtime('pg_base_text', [() => emit('movq rax, xmm0'), raw(node.mode === 'hex' ? 16 : 2), where]);
        toXmm0();
        return;
      }
      if (isWide(to)) {
        if (isTextType(from)) runtime('pg_text_to_wide', [v, raw(WIDE_KIND[to]), where]);
        else if (isWide(from)) runtime('pg_wide_convert', [v, raw(WIDE_KIND[from]), raw(WIDE_KIND[to]), where]);
        else runtime('pg_double_to_wide', [v, raw(WIDE_KIND[to]), where]);
        toXmm0();
        return;
      }
      // from a wide number to an ordinary one
      expression(node.value);
      if (from === 'exact' && isWholeType(to)) {
        runtime('pg_wide_convert', [() => emit('movq rax, xmm0'), raw(7), raw(5), where]); // keep the whole part
        toXmm0();
        wideToDouble('bigint');
      } else {
        wideToDouble(from);
      }
      if (to === 'float') {
        emit('cvtsd2ss xmm0, xmm0');
        emit('cvtss2sd xmm0, xmm0');
      }
      if (isWholeType(to) && node.code !== null && node.code !== undefined) {
        runtime(node.wrap ? 'pg_wrap_whole' : 'pg_check_whole', [() => emit('movq rax, xmm0'), raw(node.code), where]);
        toXmm0();
      }
      return;
    }
    switch (node.mode) {
      case 'same':
        expression(node.value);
        return;
      case 'text':
        expression(node.value);
        toText(node.fromType);
        toXmm0();
        return;
      case 'whole':
        expression(node.value);
        emit('cvttsd2si rax, xmm0           # keep the whole part');
        emit('cvtsi2sd xmm0, rax');
        return;
      case 'parse_whole':
      case 'parse_number':
        runtime('pg_text_as_number', [v, raw(node.mode === 'parse_whole' ? 1 : 0), where]);
        break;
      case 'parse_bool':
        runtime('pg_text_as_bool', [v, where]);
        break;
      case 'parse_letter':
        runtime('pg_text_as_letter', [v, where]);
        break;
      case 'code_letter':
        runtime('pg_letter_from_code', [v, where]); // 65 as letter: 'A'
        break;
      case 'doc_whole':
      case 'doc_number':
      case 'doc_bool':
        runtime('pg_doc_as', [v, raw({ doc_whole: 4, doc_number: 0, doc_bool: 3 }[node.mode]), where]);
        break;
      case 'parse_json':
        runtime('pg_doc_parse', [v, where]);
        break;
      case 'doc_date':
      case 'doc_time':
      case 'doc_datetime':
      case 'doc_duration': {
        // the document holds a text, like "2026-11-30": read it like a text
        const asText = () => runtime('pg_doc_as', [v, raw(1), where]);
        runtime(`pg_${node.mode.slice(4)}_parse`, [asText, where]);
        break;
      }
      case 'parse_date':
        runtime('pg_date_parse', [v, where]);
        break;
      case 'parse_time':
        runtime('pg_time_parse', [v, where]);
        break;
      case 'parse_datetime':
        runtime('pg_datetime_parse', [v, where]);
        break;
      case 'parse_duration':
        runtime('pg_duration_parse', [v, where]);
        break;
      case 'hex':
      case 'binary':
        runtime('pg_base_text', [v, raw(node.mode === 'hex' ? 16 : 2), where]);
        break;
      case 'check':
        expression(node.value);
        if (!WHOLE.includes(node.fromType)) emit('roundsd xmm0, xmm0, 3       # keep the whole part');
        runtime(node.wrap ? 'pg_wrap_whole' : 'pg_check_whole', [() => emit('movq rax, xmm0'), raw(node.code), where]);
        break;
      case 'parse_check':
        runtime('pg_text_as_number', [v, raw(1), where]);
        toXmm0();
        runtime(node.wrap ? 'pg_wrap_whole' : 'pg_check_whole', [() => emit('movq rax, xmm0'), raw(node.code), where]);
        break;
      case 'to_float':
      case 'parse_float':
        if (node.mode === 'parse_float') {
          runtime('pg_text_as_number', [v, raw(0), where]);
          toXmm0();
        } else {
          expression(node.value);
        }
        emit('cvtsd2ss xmm0, xmm0');
        emit('cvtss2sd xmm0, xmm0');
        return;
      case 'to_exact':
      case 'parse_exact':
        if (node.mode === 'parse_exact') {
          runtime('pg_text_as_number', [v, raw(0), where]);
          toXmm0();
        } else {
          expression(node.value);
        }
        emit(`mulsd xmm0, qword ptr [rip + ${constant(EXACT_SCALE)}]`);
        emit('roundsd xmm0, xmm0, 0       # whole millionths');
        return;
      case 'exact_decimal':
      case 'exact_float':
      case 'exact_whole':
        expression(node.value);
        emit(`divsd xmm0, qword ptr [rip + ${constant(EXACT_SCALE)}]`);
        if (node.mode === 'exact_float') {
          emit('cvtsd2ss xmm0, xmm0');
          emit('cvtss2sd xmm0, xmm0');
        }
        if (node.mode === 'exact_whole') {
          emit('roundsd xmm0, xmm0, 3       # keep the whole part');
          runtime(node.wrap ? 'pg_wrap_whole' : 'pg_check_whole', [() => emit('movq rax, xmm0'), raw(node.code), where]);
          break;
        }
        return;
      case 'datetime_date':
      case 'datetime_time':
        runtime('pg_moment_field', [v, raw(node.mode === 'datetime_date' ? 7 : 8), raw(2)]);
        break;
      default:
        throw new ParagraphError(`cannot compile the conversion "${node.mode}" yet`, node);
    }
    toXmm0();
  }

  // ---------- objects ----------

  /** The value of a field that was given nothing: 0, "", false, an empty array, an empty map. */
  function zeroValue(type) {
    if (isTextType(type)) {
      emit(`lea rax, [rip + ${stringLabel('')}]`);
      toXmm0();
    } else if (isArrayType(type)) {
      runtime('pg_array_new');
      toXmm0();
    } else if (isMapType(type)) {
      runtime('pg_map_new');
      toXmm0();
    } else if (isUnionType(type)) {
      emit(`movabs rax, ${NOTHING}    # a field that can be nothing starts as nothing`);
      emit('movq xmm0, rax');
    } else {
      emit('xorpd xmm0, xmm0');
    }
  }

  // new Person(…): reserve the fields, give each one its value, then run "create" if there is one.
  function newObject(node) {
    comment(`new ${node.className}`);
    runtime('pg_object_new', [raw(node.fieldCount), () => emit(`lea rax, [rip + ${classDesc(node.className)}]`)]);
    emit(`mov ${slotAddress(node.tempSlot)}, rax       # the new object`);
    node.inits.forEach((init, i) => {
      if (init.value) {
        expression(init.value);
        applyStore(init.value);
        copyIfNeeded(init.copy, init.value.valueType);
      } else {
        zeroValue(init.zero);
      }
      emit(`mov rax, ${slotAddress(node.tempSlot)}`);
      emit(`movsd qword ptr [rax + ${8 * (i + 1)}], xmm0    # field ${classes.get(node.className).fields[i].name}`);
    });
    if (node.create) {
      callFunction({
        spec: node.create.spec,
        resolvedArgs: [{ name: 'my', byRef: false, value: { type: 'Slot', slot: node.tempSlot } }, ...node.create.args],
      });
    }
    emit(`movsd xmm0, ${slotAddress(node.tempSlot)}`);
  }

  // for_each col in Color: the numbers of the choices, from 0
  function forEachChoice(node) {
    comment(`line ${node.line}: for_each ${node.name} in ${node.collection.name}`);
    const top = newLabel('for_choice');
    const next = newLabel('for_choice_next');
    const done = newLabel('end_for_choice');
    const idx = slotAddress(node.indexSlot);
    emit('xorpd xmm0, xmm0');
    emit(`movsd ${idx}, xmm0`);
    label(top);
    emit(`movsd xmm0, ${idx}`);
    emit(`ucomisd xmm0, qword ptr [rip + ${constant(node.choiceCount - 1)}]`);
    emit(`ja ${done}`);
    store(node.storage, node.name);
    loopBody(node.body, done, next);
    label(next);
    emit(`movsd xmm0, ${idx}`);
    emit(`addsd xmm0, qword ptr [rip + ${constant(1)}]`);
    emit(`movsd ${idx}, xmm0`);
    emit(`jmp ${top}`);
    label(done);
  }

  // ---------- collections: instructions ----------

  function collectionStatement(node) {
    const name = node.target.name;
    if (!node.targetPath && node.targetStorage?.lockable) checkUnlocked(node.targetStorage, name);
    if (program.hasLocks && node.targetPath?.type === 'Field') {
      const owner = node.targetPath.object;
      runtime('pg_object_check', [val(owner), ctx(node, owner.type === 'Variable' ? owner.name : 'the object')]);
    }
    const target = node.targetPath ? val(node.targetPath) : stored(node.targetStorage, name);
    switch (node.type) {
      case 'Add':
        if (node.mode === 'file') {
          need(node, name);
          runtime('pg_file_write', [target, textOf(node.value), raw(1), ctx(node.target, name)]);
          return;
        }
        if (node.mode === 'text') {
          // texts do not change: build the longer text and give it to the variable
          load(node.targetStorage, name);
          emit('movq rax, xmm0');
          emit('sub rsp, 8');
          emit('mov qword ptr [rsp], rax');
          depth++;
          expression(node.value);
          emit('movq rcx, xmm0');
          emit('mov rdx, qword ptr [rsp]');
          emit('add rsp, 8');
          depth--;
          joinRdxRcx();
          toXmm0();
          store(node.targetStorage, name);
        } else if (node.mode === 'near') {
          runtime('pg_array_insert_near', [target, val(node.value), val(node.reference), kindArg(node.kind), raw(node.near === 'behind' ? 1 : 0), ctx(node.reference, name)]);
        } else if (node.mode === 'set') {
          runtime('pg_set_add', [target, val(node.value), kindArg(node.kind)]);
        } else if (node.mode === 'set_extend') {
          // add each item of the array, skipping those already in the set
          const items = slotAddress(node.target.tempSlot ?? 0);
          void items;
          runtime('pg_set_extend', [target, val(node.value), kindArg(node.kind)]);
        } else if (node.mode === 'extend') {
          runtime('pg_array_extend', [target, val(node.value)]);
        } else if (node.at) {
          runtime('pg_array_insert', [target, val(node.value), val(node.at), ctx(node.at, name)]);
        } else {
          runtime('pg_array_push', [target, val(node.value)]);
        }
        return;
      case 'Remove':
        if (node.mode === 'map') runtime('pg_map_remove', [target, val(node.value), kindArg(node.kind), ctx(node.value, name)]);
        else runtime('pg_array_remove_value', [target, val(node.value), kindArg(node.kind), raw(node.all ? 1 : 0), ctx(node.value, name)]);
        return;
      case 'RemovePick':
        runtime('pg_array_cut', [target, val(node.from), val(node.to ?? node.from), ctx(node.from, name)]);
        return;
      case 'Replace':
        runtime('pg_array_replace', [target, val(node.from), val(node.to), kindArg(node.kind), raw(node.all ? 1 : 0), ctx(node.from, name)]);
        return;
      case 'Put':
        runtime('pg_map_put', [target, val(node.key), val(node.value), kindArg(node.kind)]);
        return;
      case 'IndexAssign':
        if (node.mode === 'map') runtime('pg_map_put', [target, val(node.index), val(node.value), kindArg(node.kind)]);
        else runtime('pg_array_set', [target, val(node.index), val(node.value), ctx(node.index, name)]);
        return;
      case 'Clear':
        runtime('pg_array_clear', [target]);
        return;
      case 'Reverse':
        runtime('pg_array_reverse', [target]);
        return;
      case 'Sort':
        if (node.keys) runtime('pg_array_sort_by_keys', [target, val(node.keys), kindArg(node.kind), raw(node.descending ? 1 : 0)]);
        else if (node.by) runtime('pg_array_sort_by', [target, raw(node.by.index), kindArg(node.kind), raw(node.descending ? 1 : 0)]);
        else runtime('pg_array_sort', [target, kindArg(node.kind), raw(node.descending ? 1 : 0)]);
        return;
      case 'Truncate':
        if (node.mode === 'text') {
          runtime('pg_text_first_n', [target, val(node.count), raw(0), ctx(node.count, name)]);
          toXmm0();
          store(node.targetStorage, name);
        } else {
          runtime('pg_array_truncate', [target, val(node.count), ctx(node.count, name)]);
        }
    }
  }

  // for_each x in tab: goes through a copy of the array (so changing tab inside the loop is safe),
  // or through the letters of a text.
  /**
   * Can the body of a for_each change an array while it runs? Only through a verb, t[i] = …, cut, a call
   * (a function, a method, create), a wait (timers and tasks run then), or a reaction (any store may run one).
   * When it cannot, the loop goes through the array itself instead of a copy (v1.8).
   */
  function canChangeArrays(body) {
    if (hasReactions) return true;
    const seen = new WeakSet();
    const walk = (n) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return false;
      seen.add(n);
      if (Array.isArray(n)) return n.some(walk);
      if (n.type && CHANGING_NODES.has(n.type)) return true;
      if (n.spec) return true;
      return Object.keys(n).some((k) => !NOT_WALKED.has(k) && walk(n[k]));
    };
    return walk(body);
  }

  function forEachItem(node) {
    if (node.choiceCount !== undefined) {
      forEachChoice(node);
      return;
    }
    comment(`line ${node.line}: for_each ${node.name} in …`);
    const isText = isTextType(node.collectionType);
    const top = newLabel('for_item');
    const next = newLabel('for_item_next');
    const done = newLabel('end_for_item');
    const snap = slotAddress(node.snapSlot);
    const size = slotAddress(node.sizeSlot);
    const idx = slotAddress(node.indexSlot);

    expression(node.collection);
    if (!isText && canChangeArrays(node.body)) {
      emit('movq rdi, xmm0');
      callC('_pg_array_copy');
      emit(`mov ${snap}, rax`);
    } else {
      emit(`movsd ${snap}, xmm0`);
    }
    runtime(isText ? 'pg_text_size' : 'pg_array_size', [slotValue(node.snapSlot)]);
    emit(`mov ${size}, rax`);
    emit(`mov rax, qword ptr [rip + ${constant(1)}]`);
    emit(`mov ${idx}, rax`);

    label(top);
    emit(`movsd xmm0, ${idx}`);
    emit(`ucomisd xmm0, ${size}`);
    emit(`ja ${done}`);
    runtime(isText ? 'pg_text_letter_at' : 'pg_array_item', [slotValue(node.snapSlot), slotValue(node.indexSlot)]);
    toXmm0();
    store(node.storage, node.name);
    loopBody(node.body, done, next);
    label(next);
    emit(`movsd xmm0, ${idx}`);
    emit(`addsd xmm0, qword ptr [rip + ${constant(1)}]`);
    emit(`movsd ${idx}, xmm0`);
    emit(`jmp ${top}`);
    label(done);
  }

  // ---------- errors ----------

  // try_it
  //   [retry = 0]
  // L_try:   jmp_buf = pg_try_enter(); if (setjmp(jmp_buf) != 0) goto L_wrong
  //          body; pg_try_leave(); if_good; goto L_anyway
  // L_wrong: [problem = pg_problem()]; if_wrong        (no if_wrong: anyway, then the error continues)
  // L_anyway: anyway
  function tryIt(node) {
    comment(`line ${node.line}: try_it`);
    const wrong = newLabel('if_wrong');
    const anyway = newLabel('anyway');
    node.tryLabel = newLabel('try_it');
    if (node.retrySlot !== undefined) emit(`mov qword ptr ${slotAddress(node.retrySlot).replace('qword ptr ', '')}, 0`);
    label(node.tryLabel);
    callC('_pg_try_enter');
    emit('mov rdi, rax                 # the place to come back to');
    callC('_setjmp');
    emit('test eax, eax');
    emit(`jne ${wrong}                 # we came back: an error happened`);
    tryDepth++;
    node.body.forEach(statement);
    tryDepth--;
    callC('_pg_try_leave');
    if (node.goodBody) node.goodBody.forEach(statement);
    emit(`jmp ${anyway}`);

    label(wrong);
    if (node.wrongBody) {
      if (node.problem) {
        callC('_pg_problem');
        emit('movq xmm0, rax');
        store(node.problem.storage, node.problem.name);
      }
      node.wrongBody.forEach(statement);
    } else {
      if (node.anywayBody) node.anywayBody.forEach(statement);
      callC('_pg_reraise');
    }
    label(anyway);
    if (node.anywayBody) node.anywayBody.forEach(statement);
  }

  // paragraph test: each test runs inside its own try_it, and is reported as passed or failed.
  function runTests() {
    for (const test of tests) {
      const failed = newLabel('test_failed');
      const next = newLabel('test_next');
      const name = message(test.title);
      callC('_pg_try_enter');
      emit('mov rdi, rax');
      callC('_setjmp');
      emit('test eax, eax');
      emit(`jne ${failed}`);
      callC(test.label);
      callC('_pg_try_leave');
      emit(`lea rdi, [rip + ${name}]`);
      callC('_pg_test_passed');
      emit(`jmp ${next}`);
      label(failed);
      emit(`lea rdi, [rip + ${name}]`);
      callC('_pg_test_failed');
      label(next);
    }
    callC('_pg_test_summary');
  }

  // ---------- loops ----------

  /** Runs the body with end_here / skip pointing to the right labels. */
  function loopBody(body, endLabel, nextLabel) {
    loops.push({ endLabel, nextLabel, tryDepth });
    body.forEach(statement);
    loops.pop();
  }

  // repeat n times: the number of turns left is kept as a whole number in a hidden slot.
  function repeat(node) {
    comment(`line ${node.line}: repeat … times`);
    const top = newLabel('repeat');
    const end = newLabel('end_repeat');
    const counter = slotAddress(node.counterSlot);
    expression(node.count);
    emit('cvttsd2si rax, xmm0         # number of turns, as a whole number');
    emit(`mov ${counter}, rax`);
    label(top);
    emit(`mov rax, ${counter}`);
    emit('test rax, rax');
    emit(`jle ${end}                  # no turn left: stop`);
    emit('dec rax');
    emit(`mov ${counter}, rax`);
    loopBody(node.body, end, top);
    emit(`jmp ${top}                  # back to the start`);
    label(end);
  }

  // while cond: test first, stop when false.   repeat until cond: test first, stop when true.
  function whileLoop(node) {
    comment(`line ${node.line}: ${node.until ? 'repeat until' : 'while'}`);
    const top = newLabel(node.until ? 'until' : 'while');
    const end = newLabel('end_loop');
    label(top);
    expression(node.condition);
    testXmm0();
    emit(`${node.until ? 'jne' : 'je'} ${end}`);
    loopBody(node.body, end, top);
    emit(`jmp ${top}                  # back to the start`);
    label(end);
  }

  // for_each i in from to to step s
  //   i = start + k × step  (k = 0, 1, 2…), computed each turn so decimals do not drift.
  //   The step goes down automatically when from > to. A tiny margin keeps "0 to 1 step 0.1" up to 1.
  function forEach(node) {
    comment(`line ${node.line}: for_each ${node.name}`);
    const start = slotAddress(node.startSlot);
    const end = slotAddress(node.endSlot);
    const step = slotAddress(node.stepSlot);
    const index = slotAddress(node.indexSlot);
    const counter = slotAddress(node.slot);
    const top = newLabel('for_each');
    const down = newLabel('for_down');
    const body = newLabel('for_body');
    const next = newLabel('for_next');
    const done = newLabel('end_for');

    expression(node.from);
    emit(`movsd ${start}, xmm0`);
    expression(node.to);
    emit(`movsd ${end}, xmm0`);
    // the step goes up (1 by default); a range counts down only with a negative step: 3 to 1 step -1 (v1.6)
    if (node.step) expression(node.step);
    else emit(`movsd xmm0, qword ptr [rip + ${constant(1)}]`);
    emit('movapd xmm1, xmm0');
    failIfZero(node.step ?? node, 'the step of a range cannot be zero');
    emit(`movsd ${step}, xmm1`);
    // end += step × 0.000000001 (the margin, in the direction of the step)
    emit(`movsd xmm0, ${step}`);
    emit(`mulsd xmm0, qword ptr [rip + ${constant(1e-9)}]`);
    emit(`addsd xmm0, ${end}`);
    emit(`movsd ${end}, xmm0`);
    emit('xorpd xmm0, xmm0');
    emit(`movsd ${index}, xmm0             # k = 0`);

    label(top);
    emit(`movsd xmm0, ${index}`);
    emit(`mulsd xmm0, ${step}`);
    emit(`addsd xmm0, ${start}`);
    emit(`movsd ${counter}, xmm0    # ${node.name} = start + k × step`);
    emit(`movsd xmm1, ${end}`);
    emit(`movsd xmm2, ${step}`);
    emit('xorpd xmm3, xmm3');
    emit('ucomisd xmm2, xmm3');
    emit(`jb ${down}`);
    emit('ucomisd xmm0, xmm1');
    emit(`ja ${done}                 # going up, past the end`);
    emit(`jmp ${body}`);
    label(down);
    emit('ucomisd xmm0, xmm1');
    emit(`jb ${done}                 # going down, past the end`);
    label(body);
    loopBody(node.body, done, next);
    label(next);
    emit(`movsd xmm0, ${index}`);
    emit(`addsd xmm0, qword ptr [rip + ${constant(1)}]`);
    emit(`movsd ${index}, xmm0             # k = k + 1`);
    emit(`jmp ${top}`);
    label(done);
  }

  // depending_on x: x is computed once, then compared with each choice in order.
  function dependingOn(node) {
    comment(`line ${node.line}: depending_on`);
    const subject = slotAddress(node.subjectSlot);
    const end = newLabel('end_depending');
    const textual = isTextType(node.subjectType);
    expression(node.subject);
    emit(`movsd ${subject}, xmm0`);

    for (const branch of node.branches) {
      const run = newLabel('is');
      const nextBranch = newLabel('next_is');
      for (const choice of branch.choices) {
        if (choice.value) {
          expression(choice.value);
          emit('movapd xmm1, xmm0');
          emit(`movsd xmm0, ${subject}`);
          if (textual) {
            emit('movq rdi, xmm0');
            emit('movq rsi, xmm1');
            callC('_strcmp');
            emit('test eax, eax');
          } else {
            emit('ucomisd xmm0, xmm1');
          }
          emit(`je ${run}`);
        } else {
          const nextChoice = newLabel('next_choice');
          expression(choice.from);
          emit('movapd xmm1, xmm0');
          emit(`movsd xmm0, ${subject}`);
          emit('ucomisd xmm0, xmm1');
          emit(`jb ${nextChoice}               # below the range`);
          expression(choice.to);
          emit('movapd xmm1, xmm0');
          emit(`movsd xmm0, ${subject}`);
          emit('ucomisd xmm0, xmm1');
          emit(`jbe ${run}                     # inside the range`);
          label(nextChoice);
        }
      }
      emit(`jmp ${nextBranch}`);
      label(run);
      branch.body.forEach(statement);
      emit(`jmp ${end}`);
      label(nextBranch);
    }
    if (node.otherwiseBody) node.otherwiseBody.forEach(statement);
    label(end);
  }

  /**
   * Writes one routine: main, a function, or an action.
   * @param {string} name  label of the routine
   * @param {any[]} body  checked instructions
   * @param {number} slots  number of cases (parameters, variables, hidden cases)
   * @param {number} params  number of parameters to copy from the caller's stack
   * @param {boolean} isMain
   */
  function routine(name, body, slots, params, isMain, title) {
    depth = 0;
    loops = [];
    tryDepth = 0;
    scratch = `qword ptr [rbp - ${8 * (slots + 1)}]`;
    scratchLea = `[rbp - ${8 * (slots + 1)}]`;
    returnLabel = newLabel('return');
    const frameSize = Math.ceil(((slots + 1) * 8) / 16) * 16; // cases + scratch, aligned on 16 bytes

    text.push('', `# ---------- ${title} ----------`);
    label(name);
    emit('push rbp');
    emit('mov rbp, rsp');
    if (isMain) {
      emit('mov rdx, rbp                  # the top of the stack, for the garbage collector');
      emit('call _pg_start                # argc and argv (rdi, rsi) for $args');
      if (options.french) emit('call _pg_french               # a program written in French: messages, vrai, faux, rien');
      emit('mov qword ptr [rip + L_main_rbp], rbp    # timers and reactions use the frame of main');
    }
    mainFrame = isMain;
    emit(`sub rsp, ${frameSize}                # room for ${slots} case(s) and a scratch case`);
    for (let i = 0; i < params; i++) {
      emit(`mov rax, qword ptr [rbp + ${16 + 8 * i}]    # argument ${i + 1}`);
      emit(`mov ${slotAddress(i)}, rax`);
    }
    for (const node of body) {
      if (node.type === 'Define' || node.type === 'Description') continue;
      statement(node);
    }
    if (isMain && !testMode) callC('_pg_run_timers    # the timers and the tasks still running');
    label(returnLabel);
    if (isMain && !testMode) emit('xor eax, eax                # exit code 0');
    emit('mov rsp, rbp');
    emit('pop rbp');
    emit('ret');
  }

  /** The body of a "when" or an "every": a routine called by the runtime, working on the frame of main. */
  function taskRoutine(node) {
    depth = 0;
    loops = [];
    tryDepth = 0;
    mainFrame = true;
    const slots = options.slots ?? 0;
    scratch = `qword ptr [rbp - ${8 * (slots + 1)}]`;
    scratchLea = `[rbp - ${8 * (slots + 1)}]`;
    returnLabel = newLabel('return');
    text.push('', `# ---------- ${node.type === 'When' ? `when ${node.target.name} changes` : 'every …'} (line ${node.line}) ----------`);
    label(node.label);
    emit('push rbp');
    emit('push r12');
    emit('mov r12, rsp                  # to find our way back');
    emit('sub rsp, 8                    # aligned on 16 bytes');
    emit('mov rbp, qword ptr [rip + L_main_rbp]    # the frame of main: its variables');
    node.body.forEach(statement);
    label(returnLabel);
    emit('mov rsp, r12');
    emit('pop r12');
    emit('pop rbp');
    emit('ret');
  }

  if (testMode) {
    // Only the constants of the program are available to the tests (and the functions).
    const constants = program.body.filter((node) => node.type === 'Constant');
    const header = program.body.filter((node) => node.type === 'Bof'); // its permissions count for the tests too
    for (const constant of constants) {
      if (constant.readsVariables) {
        throw new ParagraphError(`the constant "${constant.name}" uses variables of the program, so the tests cannot use it`, constant);
      }
    }
    routine('_main', [...header, ...constants, { type: 'RunTests' }], options.slots ?? 0, 0, true, 'tests');
  } else {
    routine('_main', program.body, options.slots ?? 0, 0, true, 'main program');
  }
  for (const fn of functions) {
    routine(fn.label, fn.body, fn.slots, fn.paramTypes.length, false, `function ${fn.name}(${fn.paramTypes.map((t, i) => (fn.refs[i] ? '&' : '') + t).join(', ')})`);
  }
  if (testMode) for (const test of tests) routine(test.label, test.body, test.slots, 0, false, `test "${test.title}"`);
  // Actions are written after, because writing a function may discover new actions.
  for (const task of tasks) if (!testMode) taskRoutine(task);
  for (let i = 0; i < actions.length; i++) {
    routine(actions[i].label, actions[i].body, actions[i].slots, 0, false, 'action (to_do)');
  }

  // The entries of the tasks, with the C convention: the environment in rdi, given to the action.
  for (const [labelName, entry] of backgroundEntries) {
    text.push('', `# ---------- task entry for ${labelName} ----------`);
    label(entry);
    emit('push rbp');
    emit('mov rbp, rsp');
    emit('sub rsp, 8');
    emit('push rdi                      # the environment: the first argument of the action');
    emit(`call ${labelName}`);
    emit('add rsp, 16');
    emit('movq rax, xmm0                # what the action gives');
    emit('pop rbp');
    emit('ret');
  }

  // Runtime errors found by the generated code: pg_raise(where, message).
  for (const { label: name, where, message: msg } of runtimeErrors) {
    label(name);
    emit(`lea rdi, [rip + ${where}]`);
    emit(`lea rsi, [rip + ${msg}]`);
    emit('jmp L_raise');
  }
  if (runtimeErrors.length > 0) {
    label('L_raise');
    emit('and rsp, -16                # realign the stack before calling C');
    emit('call _pg_raise              # never comes back');
  }

  return [
    `# Generated by the Paragraph compiler from ${file}`,
    '.intel_syntax noprefix',
    '.globl _main',
    '',
    '.text',
    ...text,
    '',
    '.data',
    '.p2align 3',
    ...constants,
    ...globals.flatMap((g) => [`${g.label}:`, `    .quad 0    # constant ${g.name}`]),
    'L_main_rbp:',
    '    .quad 0',
    ...[...callableBlocks].flatMap((id) => [`L_callable_${id}:`, `    .quad ${id}`]),
    ...descriptors,
    'L_fmt_number:',
    `    .asciz ${asciz('%.15g\n')}`,
    'L_fmt_g:',
    `    .asciz ${asciz('%.15g')}`,
    'L_fmt_join:',
    `    .asciz ${asciz('%s%s')}`,
    ...strings,
    'L_text_true:',
    `    .asciz ${asciz(options.french ? 'vrai' : 'true')}`,
    'L_text_false:',
    `    .asciz ${asciz(options.french ? 'faux' : 'false')}`,
    ...messages,
    '',
  ].join('\n');
}
