import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize } from '../src/lexer.js';
import { parse } from '../src/parser.js';
import { check } from '../src/checker.js';
import { ParagraphError } from '../src/errors.js';

const checkSource = (source) => check(parse(tokenize(source)));

function assertError(source, message, line, column) {
  assert.throws(() => checkSource(source), (error) => {
    assert.ok(error instanceof ParagraphError);
    assert.equal(error.message, message);
    assert.equal(error.line, line);
    assert.equal(error.column, column);
    return true;
  });
}

test('each variable gets its own slot', () => {
  const { slots, symbols } = checkSource('a = 1\nb is decimal\nPI is always 3.14\na = 2');
  assert.equal(slots, 2); // constants are not in the frame: they live in the .data section
  assert.equal(symbols.get('a').slot, 0);
  assert.equal(symbols.get('b').slot, 1);
  assert.equal(symbols.get('PI').kind, 'constant');
  assert.equal(symbols.get('PI').storage.kind, 'global');
});

test('types are inferred from the first value', () => {
  const { symbols } = checkSource('a = 2\nb = 2.5\nc = 7 / 2\nd = a * 3\ne = a ^ 2\nf = a ^ a');
  assert.equal(symbols.get('a').type, 'int');
  assert.equal(symbols.get('b').type, 'decimal');
  assert.equal(symbols.get('c').type, 'decimal');
  assert.equal(symbols.get('d').type, 'int');
  assert.equal(symbols.get('e').type, 'int');
  assert.equal(symbols.get('f').type, 'decimal');
});

test('an int can go into a decimal variable', () => {
  assert.doesNotThrow(() => checkSource('price is decimal = 2\nprice = 3'));
});

test('error: unknown variable', () => {
  assertError('show y', 'unknown variable "y"', 1, 6);
  assertError('x = x + 1', 'unknown variable "x"', 1, 5);
});

test('error: variable without value', () => {
  assertError('x is int\nshow x', '"x" has no value yet (declared at line 1)', 2, 6);
});

test('error: a constant cannot change', () => {
  assertError('PI is always 3\nPI = 4', '"PI" is a constant ("always", line 1), it cannot change', 2, 1);
});

test('error: an int cannot receive a decimal', () => {
  assertError('a = 2\na = 2.5', '"a" is int (from its first value, line 1), it cannot receive a decimal', 2, 5);
  assertError('x is int = 7 / 2', '"x" is int, it cannot receive a decimal', 1, 14);
});

test('error: declared twice', () => {
  assertError('a = 1\na is int', '"a" already exists (a variable, line 1), it cannot be declared again', 2, 1);
  assertError('a is int\nb is int, a is decimal', '"a" already exists (declared, line 1), it cannot be declared again', 2, 11);
  assertError('K is always 1\nK is always 2', '"K" already exists (a constant, line 1), it cannot be declared again', 2, 1);
});

// ---------- v0.3 ----------

test('comparisons and logic give bools', () => {
  const { symbols } = checkSource('a = 1 < 2\nb = a and true\nc = not b\nd = 0.1 ~ 0.2\ne = true == false');
  for (const name of ['a', 'b', 'c', 'd', 'e']) assert.equal(symbols.get(name).type, 'bool');
});

test('an int and a decimal can be compared', () => {
  assert.doesNotThrow(() => checkSource('show 2 == 2.0\nshow 1 < 1.5'));
});

test('error: no hidden conversion between numbers and bools', () => {
  assertError('show true + 1', '"+" needs numbers, found a bool', 1, 11);
  assertError('show 1 == true', 'cannot compare an int with a bool', 1, 8);
  assertError('show 1 and true', '"and" needs true or false on both sides, found an int', 1, 8);
  assertError('show not 3', '"not" needs true or false, found an int', 1, 6);
  assertError('show -true', '"-" needs a number, found a bool', 1, 6);
  assertError('show true < false', '"<" compares numbers, found a bool', 1, 11);
  assertError('ok is bool = 1', '"ok" is bool, it cannot receive an int', 1, 14);
});

test('error: the condition of an if must be a bool', () => {
  assertError('x = 1\nif x do\nend', 'the condition of an "if" must be true or false, found an int (write for example: x != 0)', 2, 4);
});

test('error: "?" must follow a comparison', () => {
  assertError('a = 5?', '"?" asks a question: it must follow a comparison (true or false), not an int', 1, 5);
});

test('a variable set in every branch, including else, has a value after the if', () => {
  assert.doesNotThrow(() => checkSource('if 1 < 2 do\n  y = 1\nbut if 2 < 3 do\n  y = 2\nelse do\n  y = 3\nend\nshow y'));
});

test('error: a variable set in some branches only may have no value', () => {
  assertError('if 1 < 2 do\n  y = 1\nend\nshow y', '"y" may have no value here: it only gets one inside the "if" at line 1', 4, 6);
  assertError('if 1 < 2 do\n  y = 1\nelse do\n  z = 2\nend\nshow y', '"y" may have no value here: it only gets one inside the "if" at line 1', 6, 6);
});

// ---------- v0.4 ----------

test('texts and letters', () => {
  const { symbols } = checkSource('a = "hi"\nb = \'x\'\nc = a + " there"\nd = "{a}{1 + 1}{true}"\ne = a == "hi"\nf is text = \'y\'');
  assert.equal(symbols.get('a').type, 'text');
  assert.equal(symbols.get('b').type, 'letter');
  assert.equal(symbols.get('c').type, 'text');
  assert.equal(symbols.get('d').type, 'text');
  assert.equal(symbols.get('e').type, 'bool');
  assert.equal(symbols.get('f').type, 'text');
});

test('error: no hidden conversion between texts and numbers', () => {
  assertError('show "Total: " + 3', '"+" cannot join a text and an int: write the value inside the text, like "Total: {x}"', 1, 16);
  assertError('x is int = "3"', '"x" is int, it cannot receive a text', 1, 12);
  assertError('show "a" == 1', 'cannot compare a text with an int', 1, 10);
  assertError('show "a" < 1', '"<" compares numbers, found a text', 1, 10);
  assertError('l is letter = "ab"', '"l" is letter, it cannot receive a text', 1, 15);
});

test('error: unknown variable inside an interpolation, with its real position', () => {
  assertError('show "Hi {who}"', 'unknown variable "who"', 1, 11);
});

// ---------- v0.5 ----------

// after the loop, the counter keeps its case under a hidden name (v1.5): its name is free again
const counterOf = (symbols) => [...symbols.values()].find((s) => s.kind === 'hidden' && s.line === 1 && s.column === 10);

test('loops reserve hidden slots and the for_each counter is a variable', () => {
  const { symbols, slots } = checkSource('for_each i in 1 to 3: show i\nrepeat 2 times: show 1');
  assert.equal(symbols.has('i'), false);
  assert.equal(counterOf(symbols).type, 'int');
  assert.equal(slots, 6); // i + 4 for the for_each + 1 for the repeat
});

test('a for_each counter is decimal when the range has decimals', () => {
  assert.equal(counterOf(checkSource('for_each x in 0 to 1 step 0.5: show x').symbols).type, 'decimal');
});

test('variables live in their block (v1.5)', () => {
  assert.doesNotThrow(() => checkSource('if true do\n  names is array of int = []\nend\nif true do\n  names is array of text = []\nend'));
  assert.doesNotThrow(() => checkSource('if true do\n  s = "a"\nelse do\n  s = "b"\nend\nshow s'));
  assert.doesNotThrow(() => checkSource('repeat 2 times do\n  x = 1\nend\nx = "now a text"\nshow x'));
  assertError('if true do\n  s = "a"\nend\nshow s', '"s" may have no value here: it only gets one inside the "if" at line 1', 4, 6);
});

test('the same counter name can be used by several for_each', () => {
  assert.doesNotThrow(() => checkSource('for_each i in 1 to 3: show i\nfor_each i in 4 to 6: show i'));
});

test('error: loops', () => {
  assertError('repeat 2.5 times: show 1', '"repeat" needs a whole number of times, found a decimal', 1, 8);
  assertError('while 1: show 1', 'the condition of "while" must be true or false, found an int', 1, 7);
  assertError('end_here', '"end_here" can only be used inside a loop (repeat, while, for_each)', 1, 1);
  assertError('skip', '"skip" can only be used inside a loop (repeat, while, for_each)', 1, 1);
  assertError('for_each i in 1 to 3: i = 5', '"i" is the counter of a "for_each" (line 1), it cannot be changed', 1, 23);
  assertError('x = 1\nfor_each x in 1 to 3: show x', '"x" already exists (line 1): choose another name for the counter of the "for_each"', 2, 10);
  assertError('for_each i in 1 to "a": show i', 'a range goes from a number to a number, found a text', 1, 20);
});

test('error: a variable set only inside a loop may have no value after it', () => {
  assertError('for_each i in 1 to 3: y = i\nshow y', '"y" may have no value here: it only gets one inside the "for_each" at line 1', 2, 6);
  assertError('while true do\n  z = 1\n  end_here\nend\nshow z', '"z" may have no value here: it only gets one inside the "while" at line 1', 5, 6);
});

test('error: depending_on values must match the value looked at', () => {
  assertError('depending_on 3 do\n  is "a": show 1\nend', 'the value looked at is an int, it cannot be compared with a text', 2, 6);
  assertError('depending_on "a" do\n  is 1 to 3: show 1\nend', 'a range "a to b" only works with numbers, but the value looked at is a text', 2, 6);
});

// ---------- v0.6 ----------

test('one version of a function per combination of argument types', () => {
  const { functions } = checkSource('define double_it with n: return n * 2\nshow double_it(4)\nshow double_it(2.5)\nshow double_it(5)');
  assert.equal(functions.length, 2);
  assert.deepEqual(functions.map((f) => f.paramTypes[0]), ['int', 'decimal']);
  assert.deepEqual(functions.map((f) => f.returnTypes[0]), ['int', 'decimal']);
});

test('a function that calls itself gets its result type from the simple case', () => {
  const { functions } = checkSource('define fact with n to_do\n  if n <= 1: return 1\n  return n * fact(n - 1)\nend\nshow fact(5)');
  assert.deepEqual(functions[0].returnTypes, ['int']);
});

test('several results, default values, named values, &', () => {
  assert.doesNotThrow(() => checkSource([
    'define min_max with a, b: return a, b',
    'low, high = min_max(1, 2)',
    'define greet with name = "friend", n = 1: show "{name} {n}"',
    'greet()', 'greet("Ana", n: 2)',
    'define increment with &x: x = x + 1',
    'score = 1', 'increment(&score)',
  ].join('\n')));
});

test('a function never used gives a warning', () => {
  const { warnings } = checkSource('define unused: show 1');
  assert.match(warnings[0], /never used/);
});

test('error: calls with wrong arguments', () => {
  assertError('define f with n: return n\nshow f()', '"f" needs a value for "n"', 2, 6);
  assertError('define f with n: return n\nshow f(1, 2)', '"f" takes 1 value, but it receives more', 2, 11);
  assertError('define f with n: return n\nshow f(m: 1)', '"f" has no parameter "m" (parameters: n)', 2, 8);
  assertError('define f gives int: return "x"\nshow f()', '"f" says it gives an int, but its "return" gives a text (line 1)', 1, 1);
  assertError('define f gives int: show 1\nf()', '"f" says it gives an int, but never gives a value with "return"', 1, 1);
  assertError('define f with &n: n = 1\nx = 1\nf(x)', 'the parameter "n" of "f" is written "&n": give a variable with "&", like "f(&x)"', 3, 3);
  assertError('define f with n: n = 1\nx = 1\nf(&x)', '"f" does not change "n": remove the "&"', 3, 3);
  assertError('show g(1)', 'unknown function "g"', 1, 6);
});

test('error: results used the wrong way', () => {
  assertError('define f with n: show n\nx = f(1)', '"f" gives no value: it cannot be used as a value', 2, 5);
  assertError('define f with a, b: return a, b\nshow f(1, 2)', '"f" gives 2 values: receive them with "a, b = f(…)"', 2, 6);
  assertError('define f with n: return n\nshow f', '"f" is a function: write "f(…)" to use it', 2, 6);
});

test('error: a function only sees its parameters, its variables and the constants', () => {
  assertError('x = 3\ndefine f: show x\nf()', '"f" only sees its parameters, its own variables and the constants: give "x" as a parameter', 2, 16);
  assertError('x = 3\ndefine f: x = 4\nf()', 'a function cannot change the variables of the program: give "x" with "&" (like "&x") to change it', 2, 11);
  assert.doesNotThrow(() => checkSource('PI is always 3.14\ndefine f: show PI\nf()'));
});

test('error: results of a function', () => {
  assertError('define f with n to_do\n  if n > 1: return 1\nend\nshow f(2)', '"f" does not always give a value: some paths end without "return"', 1, 1);
  assertError('define f with n to_do\n  return f(n - 1)\nend\nshow f(2)', '"f" calls itself before giving a simple result: put the simple case first, like "if n <= 1: return 1"', 2, 10);
  assertError('define f with n to_do\n  if n > 1: return 1\n  return "a"\nend\nshow f(2)', '"f" gives a text here, but an int at line 2', 3, 10);
  assertError('return 3', '"return" can only be used inside a function', 1, 1);
});

test('error: where functions are defined', () => {
  assertError('define f: show 1\ndefine f: show 2', 'the function "f" is already defined (line 1)', 2, 1);
  assertError('if true do\n  define f: show 1\nend', 'a function is defined at the top level of the program, not inside a block or another function', 2, 3);
  assertError('define f with a = 1, b: show a', 'parameters with a default value come after the others', 1, 15);
});

test('actions', () => {
  assert.doesNotThrow(() => checkSource('hello = to_do: show "hi"\ndo_it hello'));
  assert.doesNotThrow(() => checkSource('g = to_do: return 3\nshow g()'));
  assertError('do_it 3', '"do_it" needs an action made with "to_do", found an int', 1, 7);
  assertError('h = to_do: show 1\nshow h', 'an action cannot be shown: run it with "do_it"', 2, 6);
});

// ---------- v0.7 ----------

test('collection types', () => {
  const { symbols } = checkSource([
    'a = [1, 2]', 'b = [1, 2.5]', 'c = ["x"]', 'm = {"Ana": 30}',
    'd = first of a', 'e = first 2 of a', 'f = size of c', 'g = sum of b', 'h = average of a',
    'i = keys of m', 'j = all of a where it > 1', 'k = first of "hello"', 'l = split "a,b" by ","',
    'n = a[1]', 'o = a[1 to 2]', 'p = m["Ana"]',
  ].join('\n'));
  const expect = { a: 'array of int', b: 'array of decimal', c: 'array of text', m: 'map of text to int', d: 'int', e: 'array of int',
    f: 'int', g: 'decimal', h: 'decimal', i: 'array of text', j: 'array of int', k: 'letter', l: 'array of text', n: 'int', o: 'array of int', p: 'int' };
  for (const [name, type] of Object.entries(expect)) assert.equal(symbols.get(name).type, type, name);
});

test('an empty array gets its type from the declaration', () => {
  assert.doesNotThrow(() => checkSource('t is array of text = []\nadd "x" to t'));
});

test('error: collections', () => {
  assertError('x = []', 'an empty array needs its type: write "x is array of int = []"', 1, 5);
  assertError('x = [1, "a"]', 'all the items of an array have the same type: found an int and a text', 1, 9);
  assertError('t = [1]\nadd "a" to t', '"t" is an array of int, it cannot receive a text', 2, 5);
  assertError('t = [1]\nshow count of t', '"count of" needs "where", like "count of tab where it > 10" (to count every item, use "size of")', 2, 6);
  assertError('show it', '"it" only exists inside a "where" condition, where it is the item looked at', 1, 6);
  assertError('m = {"a": 1}\nfor_each k in m: show k', '"for_each" goes through an array, a text or a range, found a map of text to int (use "keys of")', 2, 15);
  assertError('T is always [1]\nadd 2 to T', '"T" is a constant ("always", line 1), "add" cannot change it', 2, 10);
  assertError('t = [[1], ["a"]]', 'all the items of an array have the same type: found an array of int and an array of text', 1, 11);
  assertError('show size of 3', '"size of" works on an array, a map or a text, found an int', 1, 14);
  assertError('t = [1]\nshow t[1.5]', 'a position must be a whole number, found a decimal', 2, 8);
});

// ---------- v0.8 ----------

test('try_it, retry and tests are checked', () => {
  const result = checkSource([
    'try_it do', '  x = 1 / 0', 'if_wrong with problem do', '  show problem', '  retry 2 times', 'end',
    'test "works": check 1 == 1',
  ].join('\n'));
  // "problem" lives in its "if_wrong" (v1.5): after it, its case stays, under a hidden name
  assert.equal(result.symbols.has('problem'), false);
  assert.ok([...result.symbols.values()].some((s) => s.kind === 'hidden' && s.type === 'text' && s.line === 3));
  assert.equal(result.tests.length, 1);
  assert.equal(result.tests[0].title, 'works');
});

test('error: errors and tests', () => {
  assertError('retry 2 times', '"retry" can only be used inside "if_wrong"', 1, 1);
  assertError('hum 3', '"hum" needs a text, found an int (write the value inside a text: "… {x}")', 1, 5);
  assertError('check 3', '"check" needs a condition (true or false), found an int', 1, 7);
  assertError('if true do\n  test "x": check true\nend', 'a test is written at the top level of the program, not inside a block', 2, 3);
  assertError('try_it do\n  y = 1\nif_wrong do\n  show 2\nend\nshow y', '"y" may have no value here: it only gets one inside the "try_it" at line 1', 6, 6);
  assertError('test "a {1}": check true', 'the name of a test is a plain text, without "{…}"', 1, 6);
});

// ---------- v0.9 ----------

const PERSON = 'this is class Person with :\n  name is text, age is int = 0,\n  private secret is text = "x"\n  readonly rating is int = 0,\n  define rate with s: my rating = s\nclose_class\n';

test('objects, inheritance, choices', () => {
  const { symbols, functions } = checkSource(PERSON + [
    'this is class Student from Person with :', '  school is text = ""', 'close_class',
    'this is choice Color between: red, green',
    'ana has new Person(name: "Ana")', 'bob has new Student("Bob", school: "MIT")', 'ana.rate(3)',
    'c = Color.green', 'n = ana.rating',
  ].join('\n'));
  assert.equal(symbols.get('ana').type, 'Person');
  assert.equal(symbols.get('bob').type, 'Student');
  assert.equal(symbols.get('c').type, 'Color');
  assert.equal(symbols.get('n').type, 'int');
  assert.equal(functions[0].name, 'Person.rate');
});

test('error: objects and sharing', () => {
  assertError(PERSON + 'p = new Person("a")', 'a Person is an object: share it with "has", like "p has …"', 7, 5);
  assertError('x has 3', '"has" shares an object; for an int, write "x = …"', 1, 7);
  assertError(PERSON + 'p has new Person()', '"new Person" needs a value for "name" (it has no default value)', 7, 7);
  assertError(PERSON + 'p has new Person("a")\nshow p.secret', '"secret" is private: only the functions of Person can use it (through "my")', 8, 8);
  assertError(PERSON + 'p has new Person("a")\np.rating = 3', '"rating" is readonly: it can be read, but only the functions of Person can change it', 8, 3);
  assertError('show my', '"my" can only be used inside the functions of a class', 1, 6);
  assertError('this is choice Color between: red\nc = Color.pink', 'Color has no choice "pink" (red)', 2, 11);
  assertError('this is class P from Nope with :\nclose_class', 'unknown class "Nope"', 1, 22);
});

// ---------- v0.10 ----------

test('built-in objects and their types', () => {
  const { symbols } = checkSource([
    'l has new List(1, 2)', 's has new Set of text', 'doc has new Document', 'doc.a.b = 3',
    'd = new Date(2026, 11, 29)', 'e = d + 3 days', 'p = 2 hours', 'n = days between d and e',
    'w = d.weekday', 'x = doc.a.b as int', 'j has `{}` as Document',
  ].join('\n'));
  const expect = { l: 'List of int', s: 'Set of text', doc: 'Document', d: 'Date', e: 'Date', p: 'Duration', n: 'int', w: 'text', x: 'int' };
  for (const [name, type] of Object.entries(expect)) assert.equal(symbols.get(name).type, type, name);
});

test('error: built-in objects', () => {
  assertError('l = new List(1, 2)', 'a List of int is an object: share it with "has", like "l has …"', 1, 5);
  assertError('l has new List()', 'an empty List needs the type of its items: write "l has new List of int"', 1, 7);
  assertError('s has new Set(1)\nshow s[1]', 'a Set has no positions: use "contains", or go through it with "for_each"', 2, 7);
  assertError('show 3 as Date', 'cannot convert an int into a Date', 1, 8);
  assertError('show new Date(1, 1, 1) + new Date(1, 1, 2)', '"+" cannot be used between a Date and a Date', 1, 24);
  assertError('show 2 days > 3', 'cannot compare a Duration with an int', 1, 13);
  assertError('this is class List with :\nclose_class', '"List" is a built-in object of Paragraph, choose another name', 1, 1);
});

// ---------- v0.11 ----------

test('number types', () => {
  const { symbols } = checkSource('s is tinyint = 1\nt = s + 1\np is exact = 19.99\nq = p * 2\nf is float = 1.5\nh = 255 as hex\nn = "3"\nconvert n in int');
  const expect = { s: 'tinyint', t: 'int', p: 'exact', q: 'exact', f: 'float', h: 'text', n: 'int' };
  for (const [name, type] of Object.entries(expect)) assert.equal(symbols.get(name).type, type, name);
});

test('error: numbers', () => {
  assertError('s is tinyint = 300', '300 does not fit in a tinyint (-128 to 127)', 1, 16);
  assertError('p is exact = 1\nd = 0.5\nshow p + d', 'exact and decimal numbers cannot be mixed: convert with "as exact" or "as decimal"', 3, 10);
  assertError('if true do\n  n = 1\n  convert n in decimal\nend', '"convert" changes the type of a variable: it cannot be used inside an if, a loop or a try_it (use a new variable with "as")', 3, 3);
  assertError('show "x" in purple', 'unknown color "purple" (colors: red, green, yellow, blue, magenta, cyan, white, gray)', 1, 13);
});

// ---------- v0.12 ----------

test('files, folders and the system', () => {
  const { symbols } = checkSource([
    'authorize files, system, network',
    'f has new File("a.txt")', 'd has new Folder("docs")', 't = read f', 'e = f exists', 'n = name of f',
    'l = files of d', 'all_f = all files under d', 'up has folder above f', 'h = $HOME', 'today = $today', 'a = $args',
    'page = get "https://example.com"',
  ].join('\n'));
  const expect = { f: 'File', d: 'Folder', t: 'text', e: 'bool', n: 'text', l: 'array of File', all_f: 'array of File', up: 'Folder', h: 'text', today: 'Date', a: 'array of text', page: 'text' };
  for (const [name, type] of Object.entries(expect)) assert.equal(symbols.get(name).type, type, name);
});

test('error: the system', () => {
  assertError('f has new File("a.txt")\nshow read f', '"read" needs the permission "files": write "authorize files" before (a program has no access to the system by default)', 2, 6);
  assertError('show get "https://x"', '"get" needs the permission "network": write "authorize network" before (a program has no access to the system by default)', 1, 6);
  assertError('authorize system\nshow $home', 'unknown system value "$home" (known: $args, $today, $now, $os, or an environment variable in capitals, like $HOME)', 2, 6);
  assertError('authorize disk', 'unknown permission "disk" (permissions: files, network, system)', 1, 11);
  assertError('authorize files\nshow read "a.txt"', '"read" reads a File, found a text: write read new File("…")', 2, 11);
  assertError('f has new File(3)', '"new File" takes the path of the file, like new File("notes.txt")', 1, 7);
  assertError('if true do\n  use "m.parag"\nend', '"use" is written at the top level of the file, outside any block', 2, 3);
});

// ---------- v0.13 ----------

test('timers and reactions', () => {
  const { symbols, warnings, tasks } = checkSource('n = 0\nw has when n changes: show n\nclock has every 1 seconds: stop clock\nevery 2 seconds: show 1');
  assert.equal(symbols.get('w').type, 'Reaction');
  assert.equal(symbols.get('clock').type, 'Timer');
  assert.equal(tasks.length, 3);
  assert.match(warnings[0], /has no name, so nothing can stop it/);
});

test('error: timers, reactions, unsafe, did you mean', () => {
  assertError('define f: return 1\nn = 0\nwhen n changes do\n  return 1\nend', '"return" can only be used inside a function', 4, 3);
  assertError('show 1\nwhen nothing_here changes: show 1', 'unknown variable "nothing_here": give it a value before watching it', 2, 6);
  assertError('total = 1\nshow totla', 'unknown variable "totla" (did you mean "total"?)', 2, 6);
  assertError('x = 1\nstop x', '"stop" works on a timer ("every"), a reaction ("when") or a task ("in_background"), found an int', 2, 6);
  assertError('wait until 3', '"wait until" needs a condition (true or false), found an int', 1, 12);
  assertError('o is Document\nx = 1\nshow @x - 1', '"@" gives where an object lives, but this is an int (inside "unsafe", "@" also gives where a variable lives)', 3, 6);
});

// ---------- v0.14 ----------

test('arrays of arrays, maps of arrays', () => {
  const { symbols } = checkSource('g = [[1, 2], [3]]\nr = g[1]\nm is map of text to array of int = {"a": [1]}\nx = m["a"][1]\nadd [4] to g\ne is array of array of text = [[], ["a"]]');
  const expect = { g: 'array of array of int', r: 'array of int', m: 'map of text to array of int', x: 'int', e: 'array of array of text' };
  for (const [name, type] of Object.entries(expect)) assert.equal(symbols.get(name).type, type, name);
});

test('error: arrays of arrays', () => {
  assertError('g = [[2], [1]]\nsort g', 'arrays of arrays cannot be sorted: there is no natural order between two arrays', 2, 6);
  assertError('g = [[1]]\nadd "a" to g', '"g" is an array of array of int, it cannot receive a text', 2, 5);
  assertError('l has new List of array of int', 'a List contains simple values or objects; for arrays of arrays, write "array of array of int"', 1, 7);
});

// ---------- v0.15 ----------

test('unions and narrowing', () => {
  const { symbols } = checkSource('t = [1, 2]\nx = safe pick 9 of t\nid can be text or int\nn can be nothing or Document\na can be anything\ndefine f with v to_do\n  if v > 1: return v\n  return nothing\nend\nr = f(3)');
  const expect = { x: 'int or nothing', id: 'int or text', n: 'Document or nothing', a: 'anything', r: 'int or nothing' };
  for (const [name, type] of Object.entries(expect)) assert.equal(symbols.get(name).type, type, name);
  checkSource('x can be int or nothing = 4\nif x != nothing: show x + 1\nif x == nothing: quit\nshow x * 2');
});

test('error: nothing and unions', () => {
  assertError('x = safe pick 2 of [1]\nshow x + 1', '"x" can be an int or nothing: check it first, like "if x != nothing do … end"', 2, 6);
  assertError('x = nothing', '"nothing" alone has no type: declare "x" first, like "x can be int or nothing"', 1, 5);
  assertError('n = 1\nshow n == nothing', '"n" is an int: it is never nothing', 2, 8);
  assertError('x can be int or text\nx = true', '"x" can be an int or text, not a bool', 2, 5);
  assertError('x can be int or nothing\nif x is text: show 1', '"x" can be an int or nothing, never a text', 2, 6);
});

// ---------- v0.16 ----------

const SHAPES = `this is ability Shape with :
  define area
close_ability
this is class Square can Shape with :
  side is int,
  define area: return my side * my side
close_class
this is class Circle can Shape with :
  r is decimal,
  define area: return 3.14 * my r * my r
close_class
this is class Person with :
  name is text,
close_class
this is class Student from Person with :
  school is text,
close_class
`;

test('abilities and polymorphism', () => {
  const { symbols } = checkSource(`${SHAPES}shapes = [new Square(2), new Circle(1.5)]\na = shapes[1].area()\np is Person\np has new Student("Tom", "MIT")\npeople = [new Person("Ana"), new Student("Tom", "MIT")]\nif p is Student: show p.school`);
  assert.equal(symbols.get('shapes').type, 'array of Shape');
  assert.equal(symbols.get('a').type, 'decimal');
  assert.equal(symbols.get('people').type, 'array of Person');
});

test('error: abilities and polymorphism', () => {
  assertError(`${SHAPES}s is Shape\ns has new Square(1)\nshow s.side`, 'Shape is an ability: it has functions, not fields (check first, like "if x is Book")', 20, 8);
  assertError(`${SHAPES}p is Person\np has new Square(1)`, '"p" is a Person, it cannot receive a Square (Square does not come from Person)', 19, 7);
  assertError(`${SHAPES}p has new Person("a")\nshow p.school`, 'a Person has no field "school" (fields: name)', 19, 8);
  assertError('x = 1\nunlink x', '"x" is not linked: it was made with "=" (a link is made with "x = &other")', 2, 8);
});

// ---------- v1.0 ----------

test('unions in containers and fields, each, letters', () => {
  const { symbols } = checkSource([
    'this is class P with :', '  boss can be P or nothing,', 'close_class',
    'p has new P()', 'b = p.boss', 's is array of (nothing or int) = [1, nothing]', 'x = s[2]',
    'd = each n of [1, 2] becomes n * 2.5', 'l = 65 as letter', 'c = code of "A"', 'e = each v of s becomes v',
  ].join('\n'));
  const expect = { b: 'P or nothing', s: 'array of (int or nothing)', x: 'int or nothing', d: 'array of decimal', l: 'letter', c: 'int', e: 'array of (int or nothing)' };
  for (const [name, type] of Object.entries(expect)) assert.equal(symbols.get(name).type, type, name);
});

test('error: unions in containers and fields', () => {
  assertError('s is array of (int or nothing) = [1]\nshow s[1] + 1', 'this value can be an int or nothing: give it to a variable, then check it (like "if x != nothing")', 2, 7);
  assertError('s is array of (int or text) = [1]\nadd true to s', '"s" is an array of (int or text), it cannot receive a bool', 2, 5);
  assertError('this is class P with :\n  n can be int or text,\nclose_class\np has new P()', '"new P" needs a value for "n" (it has no default value)', 4, 7);
});

// ---------- v1.1 ----------

test('actions with parameters, closures, functions as values', () => {
  const { symbols } = checkSource([
    'double = to_do with n: return n * 2', 'a = double(4)', 'b = double(1.5)',
    'define make_adder with n: return to_do with x: return x + n', 'add5 = make_adder(5)', 'c = add5(1)',
    'define twice with f, x: return f(f(x))', 'define inc with n: return n + 1', 'd = twice(inc, 1)', 'g = inc',
  ].join('\n'));
  const expect = { a: 'int', b: 'decimal', c: 'int', d: 'int', g: 'function#inc' };
  for (const [name, type] of Object.entries(expect)) assert.equal(symbols.get(name).type, type, name);
});

test('error: actions', () => {
  assertError('x = 1\nf = to_do: x = 2\ndo_it f', '"x" comes from outside the action: it was copied when the action was made, it can be read but not changed', 2, 12);
  assertError('f = to_do with n: return n\nshow f()', '"f" needs a value for "n"', 2, 6);
  assertError('f = to_do: show 1\nf = 3', '"f" is action#1 (from its first value, line 1), it cannot receive an int', 2, 5);
  assertError('n = 3\nshow n(2)', '"n" is a variable, not a function', 2, 6);
});

// ---------- v1.2 ----------

test('mixed actions, sorting by a rule', () => {
  const { symbols } = checkSource([
    'define triple with n: return n * 3', 'inc = to_do with n: return n + 1',
    'ops = [inc, triple]', 'f = to_do: show 1', 'f = to_do: show 2',
    'words = ["pear", "fig"]', 's = sorted of words by to_do with w: return size of w',
  ].join('\n'));
  assert.match(symbols.get('ops').type, /^array of action#\d+\|function#triple$/);
  assert.match(symbols.get('f').type, /^action#\d+\|action#\d+$/);
  assert.equal(symbols.get('s').type, 'array of text');
});

test('error: mixed actions, rules', () => {
  assertError('a = to_do with x: return x\nb = to_do: return 1\nl = [a, b]\nshow l[1](2)', 'expected the end of the line, found "("', 4, 10);
  assertError('a = to_do with x: return x\nb = to_do: return 1\nops = [a, b]\nfor_each o in ops: show o(1)', '"o" can hold actions that take 1 and 0 values: they must take the same number', 4, 25);
  assertError('w = ["a"]\nshow sorted of w by to_do with x: return [x]', 'a rule for "by" gives a number or a text for each item, not an array of text', 2, 21);
});
