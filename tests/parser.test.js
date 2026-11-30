import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize } from '../src/lexer.js';
import { parse } from '../src/parser.js';
import { ParagraphError } from '../src/errors.js';

const parseSource = (source) => parse(tokenize(source));

/** Writes a tree in a compact form: (+ 2 (* 3 4)) */
function lisp(node) {
  switch (node.type) {
    case 'Number': return String(node.value);
    case 'Unary': return `(${node.operator} ${lisp(node.operand)})`;
    case 'Join': return `(join ${lisp(node.array)} ${lisp(node.separator)})`;
    case 'Binary': return `(${node.operator} ${lisp(node.left)} ${lisp(node.right)})`;
    case 'Show': return `(show ${lisp(node.expression)})`;
    case 'Variable': return node.name;
    case 'Boolean': return String(node.value);
    case 'Repeat': return `(repeat ${lisp(node.count)} ${node.body.map(lisp).join(' ')})`;
    case 'While': return `(${node.until ? 'until' : 'while'} ${lisp(node.condition)} ${node.body.map(lisp).join(' ')})`;
    case 'ForEach': return `(for_each ${node.name} ${lisp(node.from)} ${lisp(node.to)}${node.step ? ' step ' + lisp(node.step) : ''} ${node.body.map(lisp).join(' ')})`;
    case 'EndHere': return 'end_here';
    case 'Skip': return 'skip';
    case 'DependingOn': return `(depending_on ${lisp(node.subject)} ${node.branches.map((b) => `[${b.choices.map((c) => (c.value ? lisp(c.value) : `${lisp(c.from)}..${lisp(c.to)}`)).join(',')}: ${b.body.map(lisp).join(' ')}]`).join(' ')}${node.otherwiseBody ? ` otherwise [${node.otherwiseBody.map(lisp).join(' ')}]` : ''})`;
    case 'Text': return JSON.stringify(node.parts.map((p) => (typeof p === 'string' ? p : lisp(p))));
    case 'Define': return `(define ${node.name}(${node.params.map((p) => (p.byRef ? '&' : '') + p.name + (p.defaultValue ? '=' + lisp(p.defaultValue) : '')).join(',')}) ${node.body.map(lisp).join(' ')})`;
    case 'Return': return `(return${node.values.map((v) => ' ' + lisp(v)).join('')})`;
    case 'Call': return `${node.name}(${node.args.map((a) => (a.byRef ? '&' : '') + (a.name ? a.name + ':' : '') + lisp(a.value)).join(',')})`;
    case 'CallStatement': return lisp(node.call);
    case 'MultiAssign': return `(= ${node.names.join(',')} ${lisp(node.expression)})`;
    case 'DoIt': return `(do_it ${lisp(node.expression)})`;
    case 'Action': return `(to_do ${node.body.map(lisp).join(' ')})`;
    case 'Description': return `(description ${lisp(node.text)})`;
    case 'ArrayLiteral': return `[${node.items.map(lisp).join(',')}]`;
    case 'MapLiteral': return `{${node.entries.map((e) => `${lisp(e.key)}:${lisp(e.value)}`).join(',')}}`;
    case 'Library': return `(${node.name}${node.count ? ' ' + lisp(node.count) : ''}${node.value ? ' ' + lisp(node.value) : ''} ${lisp(node.arg)}${node.where ? ' where ' + lisp(node.where) : ''})`;
    case 'Index': return `(pick ${lisp(node.from)}${node.to ? '..' + lisp(node.to) : ''} ${lisp(node.collection)})`;
    case 'Add': return `(add ${lisp(node.value)} ${node.target.name}${node.at ? ' at ' + lisp(node.at) : ''})`;
    case 'Remove': return `(remove${node.all ? ' all' : ''} ${lisp(node.value)} ${node.target.name})`;
    case 'ForEachItem': return `(for_each ${node.name} in ${lisp(node.collection)} ${node.body.map(lisp).join(' ')})`;
    case 'TryIt': return `(try ${node.body.map(lisp).join(' ')}${node.wrongBody ? ` wrong${node.problem ? '(' + node.problem.name + ')' : ''} ${node.wrongBody.map(lisp).join(' ')}` : ''}${node.goodBody ? ` good ${node.goodBody.map(lisp).join(' ')}` : ''}${node.anywayBody ? ` anyway ${node.anywayBody.map(lisp).join(' ')}` : ''})`;
    case 'Hum': return `(hum ${lisp(node.message)})`;
    case 'Oops': return `(oops ${lisp(node.message)})`;
    case 'Check': return `(check ${lisp(node.condition)}${node.message ? ' ' + lisp(node.message) : ''})`;
    case 'Retry': return `(retry ${lisp(node.count)})`;
    case 'Test': return `(test ${lisp(node.name)} ${node.body.map(lisp).join(' ')})`;
    case 'ClassDef': return `(${node.kind} ${node.name}${node.parent ? ' from ' + node.parent.name : ''} [${node.fields.map((f) => (f.visibility === 'public' ? '' : f.visibility + ' ') + f.name + ':' + f.varType).join(',')}] ${node.methods.map((m) => m.name).join(',')})`;
    case 'ChoiceDef': return `(choice ${node.name} ${node.values.join(',')})`;
    case 'HasAssign': return `(has ${node.name} ${lisp(node.expression)})`;
    case 'New': return `(new ${node.className}${node.ofType ? ' of ' + node.ofType : ''}${node.args.map((a) => ' ' + (a.name ? a.name + ':' : '') + lisp(a.value)).join('')})`;
    case 'Field': return `${lisp(node.object)}.${node.field}`;
    case 'MethodCall': return `${lisp(node.object)}.${node.name}(${node.args.map((a) => lisp(a.value)).join(',')})`;
    case 'My': return 'my';
    case 'FieldAssign': return `(${node.share ? 'has' : '='} ${lisp(node.target)} ${lisp(node.expression)})`;
    case 'Duration': return `(${lisp(node.amount)} ${node.unitName})`;
    case 'Between': return `(${node.unitName} between ${lisp(node.from)} ${lisp(node.to)})`;
    case 'As': return `(as ${lisp(node.value)} ${node.targetType})`;
    case 'Percent': return `${node.raw}%`;
    case 'Factorial': return `${lisp(node.operand)}!`;
    case 'If': return `(if ${node.branches.map((b) => `[${lisp(b.condition)} ${b.body.map(lisp).join(' ')}]`).join(' ')}${node.elseBody ? ` else [${node.elseBody.map(lisp).join(' ')}]` : ''})`;
    case 'Assign': return `(= ${node.name} ${lisp(node.expression)})`;
    case 'Constant': return `(always ${node.name} ${lisp(node.expression)})`;
    case 'Declare': return `(declare ${node.declarations.map((d) => `${d.name}:${d.varType}${d.expression ? '=' + lisp(d.expression) : ''}`).join(' ')})`;
    default: throw new Error(node.type);
  }
}
const tree = (source) => parseSource(source).body.map(lisp).join(' ');

test('* and / bind stronger than + and -', () => {
  assert.equal(tree('show 2 + 3 * 4'), '(show (+ 2 (* 3 4)))');
});

test('parentheses change the order', () => {
  assert.equal(tree('show (2 + 3) * 4'), '(show (* (+ 2 3) 4))');
});

test('operators of the same level go from left to right', () => {
  assert.equal(tree('show 10 - 3 - 2'), '(show (- (- 10 3) 2))');
  assert.equal(tree('show 8 / 4 / 2'), '(show (/ (/ 8 4) 2))');
});

test('unary minus', () => {
  assert.equal(tree('show -7 / 2'), '(show (/ (- 7) 2))');
  assert.equal(tree('show --1'), '(show (- (- 1)))');
});

test('several lines, with empty lines ignored', () => {
  assert.equal(tree('\nshow 1\n\n\nshow 2\n'), '(show 1) (show 2)');
});

test('an empty program', () => {
  assert.deepEqual(parseSource('\n\n').body, []);
});

function assertError(source, message, line, column) {
  assert.throws(() => parseSource(source), (error) => {
    assert.ok(error instanceof ParagraphError);
    assert.equal(error.message, message);
    assert.equal(error.line, line);
    assert.equal(error.column, column);
    return true;
  });
}

test('error: missing number after an operator', () => {
  assertError('show 2 +', 'expected a value after "+"', 1, 9);
});

test('error: unclosed parenthesis', () => {
  assertError('show (1 + 2', 'expected ")" to close the "(" opened at column 6, found the end of the file', 1, 12);
});

test('error: empty parentheses', () => {
  assertError('show ()', 'expected a calculation between "(" and ")"', 1, 7);
});

test('error: show without anything', () => {
  assertError('show', 'expected something to show after "show"', 1, 5);
});

test('error: a name alone is not an instruction', () => {
  assertError('hello 3', 'expected "=" or "is" after "hello", found the number 3', 1, 7);
});

test('error: two instructions on one line', () => {
  assertError('show 1 show 2', 'expected the end of the line, found "show"', 1, 8);
});

test('error: a line starting with a number', () => {
  assertError('3 + 4', 'a line must start with an instruction like "show", "if", "repeat" or a name, found the number 3', 1, 1);
});

// ---------- v0.2 ----------

test('assignment, constant and declarations', () => {
  assert.equal(tree('a = 2 + 3'), '(= a (+ 2 3))');
  assert.equal(tree('PI is always 3.14'), '(always PI 3.14)');
  assert.equal(tree('a is int, b is decimal = 2.5'), '(declare a:int b:decimal=2.5)');
});

test('variables in calculations', () => {
  assert.equal(tree('show a * (b + 1)'), '(show (* a (+ b 1)))');
});

test('^ is stronger than * and than the unary minus, and goes from right to left', () => {
  assert.equal(tree('show 2 * 3 ^ 2'), '(show (* 2 (^ 3 2)))');
  assert.equal(tree('show -2 ^ 2'), '(show (- (^ 2 2)))');
  assert.equal(tree('show 2 ^ 3 ^ 2'), '(show (^ 2 (^ 3 2)))');
  assert.equal(tree('show 2 ^ -1'), '(show (^ 2 (- 1)))');
});

test('mod is at the level of * and /', () => {
  assert.equal(tree('show 1 + 10 mod 3'), '(show (+ 1 (mod 10 3)))');
});

test('; separates instructions on one line', () => {
  assert.equal(tree('x = 0; y = 1; show x'), '(= x 0) (= y 1) (show x)');
});

test('error: reserved word used as a name', () => {
  assertError('show = 3', '"show" is a reserved word, it cannot be a variable name', 1, 1);
  assertError('int is decimal', '"int" is a reserved word, it cannot be a variable name', 1, 1);
});

test('error: unknown and future types', () => {
  assertError('a is banana', 'unknown type "banana", expected int, decimal, bool, text, letter, array, map or the name of a class', 1, 6);
});

test('error: missing value', () => {
  assertError('a =', 'expected a value after "a ="', 1, 4);
  assertError('PI is always', 'expected a value after "PI is always"', 1, 13);
  assertError('a is int =', 'expected a value after "a is int ="', 1, 11);
});

test('error: incomplete declaration list', () => {
  assertError('a is int, b', 'expected "is" after "b", found the end of the file', 1, 12);
});

// ---------- v0.3 ----------

test('comparisons are weaker than calculations', () => {
  assert.equal(tree('show a + 1 > b * 2'), '(show (> (+ a 1) (* b 2)))');
  assert.equal(tree('show a == b'), '(show (== a b))');
  assert.equal(tree('show 0.1 + 0.2 ~ 0.3'), '(show (~ (+ 0.1 0.2) 0.3))');
});

test('not applies to the whole comparison, and binds stronger than and / or', () => {
  assert.equal(tree('show not a > 2'), '(show (not (> a 2)))');
  assert.equal(tree('show a or b and c'), '(show (or a (and b c)))');
  assert.equal(tree('show not a and b'), '(show (and (not a) b))');
});

test('true and false', () => {
  assert.equal(tree('ok = true'), '(= ok true)');
});

test('the question mark after a value', () => {
  const [node] = parseSource('big = b > 5?').body;
  assert.equal(node.question, true);
  assert.equal(parseSource('big = b > 5').body[0].question, false);
});

test('if, but if, else', () => {
  assert.equal(
    tree('if a < 13 do\n  show 1\nbut if a < 18 do\n  show 2\nelse do\n  show 3\nend'),
    '(if [(< a 13) (show 1)] [(< a 18) (show 2)] else [(show 3)])',
  );
});

test('if on one line, and nested ifs', () => {
  assert.equal(tree('if ok do show 1 end'), '(if [ok (show 1)])');
  assert.equal(tree('if a do\n  if b do\n    show 1\n  end\nend'), '(if [a (if [b (show 1)])])');
});

test('error: chained comparisons', () => {
  assertError('show 1 < x < 5', 'compare two values at a time: write "a < b and b < c" instead of "a < b < c"', 1, 12);
});

test('error: if without do or end', () => {
  assertError('if a > 1\n  show 1\nend', 'expected "do" or ":" after the condition of the "if", found the end of the line', 1, 9);
  assertError('if a > 1 do\n  show 1', 'the "if" opened at line 1 has no "end"', 2, 9);
});

test('error: question mark in an if', () => {
  assertError('if a > 1? do\nend', 'no "?" in an "if": write "if … do", as you would write it in a sentence', 1, 9);
});

test('error: else, but and end out of place', () => {
  assertError('else do', '"else" without an "if" to go with it', 1, 1);
  assertError('end', '"end" without a block to go with it', 1, 1);
  assertError('if a do\nelse do\nbut if b do\nend', '"but if" cannot come after "else": "else" is always the last case', 3, 1);
  assertError('if a do\nbut b do\nend', 'expected "if" after "but", found "b"', 2, 5);
});

// ---------- v0.5 ----------

test('":" for one instruction, "do … end" for several', () => {
  assert.equal(tree('repeat 3 times: show 1'), '(repeat 3 (show 1))');
  assert.equal(tree('repeat n times do\n  show 1\n  show 2\nend'), '(repeat n (show 1) (show 2))');
});

test('a one-line if has no end, and stands alone: an else after it belongs to the block around it', () => {
  assert.equal(tree('if a: show 1\nshow 2'), '(if [a (show 1)]) (show 2)');
  assert.equal(
    tree('if a do\n  if b: show 1\nelse do\n  show 2\nend'),
    '(if [a (if [b (show 1)])] else [(show 2)])',
  );
});

test('while, repeat until, for_each', () => {
  assert.equal(tree('while x < 3: x = x + 1'), '(while (< x 3) (= x (+ x 1)))');
  assert.equal(tree('repeat until x == 0: x = x - 1'), '(until (== x 0) (= x (- x 1)))');
  assert.equal(tree('for_each i in 1 to 10 step 2: show i'), '(for_each i 1 10 step 2 (show i))');
  assert.equal(tree('for_each i in 3 to 1 do\n  skip\n  end_here\nend'), '(for_each i 3 1 skip end_here)');
});

test('depending_on, with one-line and multi-line branches', () => {
  assert.equal(
    tree('depending_on age do\n  is 0 to 12: show 1\n  is 13, 14:\n    show 2\n    show 3\n  otherwise: show 4\nend'),
    '(depending_on age [0..12: (show 1)] [13,14: (show 2) (show 3)] otherwise [(show 4)])',
  );
});

test('error: ":" needs the instruction on the same line', () => {
  assertError('repeat 3 times:\n  show 1', 'after ":", write the instruction on the same line, or use "do … end" for several lines', 1, 15);
});

test('error: a one-line if has no else, and the cases of an if all use "do"', () => {
  assertError('if a: show 1\nelse do\n  show 2\nend', 'a one-line "if …:" cannot have an "else": write the "if" with "do … end"', 2, 1);
  assertError('if a: show 1\nbut if b: show 2', 'a one-line "if …:" cannot have a "but if": write the "if" with "do … end"', 2, 1);
  assertError('if a do\n  show 1\nelse: show 2', 'this "if" uses "do … end": write "else do" here too', 3, 5);
});

test('to, step, from, by, where, descending, check and stop can be names (v1.5)', () => {
  assert.doesNotThrow(() => parseSource('step = 2\nfor_each i in 1 to 9 step step: show i'));
  assert.doesNotThrow(() => parseSource('define f with from, to, by: return from + to + by\ncheck = 3\nstop = check\ncheck stop > 0'));
  assert.doesNotThrow(() => parseSource('where = 1\nshow all of [1, 2] where it > where'));
});

test('error: loops', () => {
  assertError('repeat 3: show 1', 'expected "times" after the number of repetitions, found ":"', 1, 9);
  assertError('repeat 3 times do\n  show 1', 'the "repeat" opened at line 1 has no "end"', 2, 9);
  assertError('x = 1 to 5', 'a range "a to b" can only be used with for_each or depending_on for now', 1, 7);
});

test('error: depending_on', () => {
  assertError('depending_on 3 do\n  otherwise: show 1\n  is 3: show 2\nend', '"is" cannot come after "otherwise": "otherwise" is always the last case', 3, 3);
  assertError('depending_on 3 do\n  is 3: show 1', 'the "depending_on" opened at line 1 has no "end"', 2, 15);
  assertError('otherwise: show 1', '"otherwise" without a "depending_on" to go with it', 1, 1);
});

// ---------- v0.6 ----------

test('define, on one line or with to_do … end', () => {
  assert.equal(tree('define double_it with n: return n * 2'), '(define double_it(n) (return (* n 2)))');
  assert.equal(
    tree('define greet with name = "friend", &n to_do\n  "Says hello."\n  show name\nend'),
    '(define greet(name=["friend"],&n) (description ["Says hello."]) (show name))',
  );
  assert.equal(tree('define hello: show 1'), '(define hello() (show 1))');
});

test('calls: positional, named, &, as a value or as an instruction', () => {
  assert.equal(tree('show f(1, b: 2)'), '(show f(1,b:2))');
  assert.equal(tree('increment(&score)'), 'increment(&score)');
  assert.equal(tree('low, high = min_max(t)'), '(= low,high min_max(t))');
});

test('return with zero, one or several values', () => {
  assert.equal(tree('define f: return'), '(define f() (return))');
  assert.equal(tree('define f: return 1, 2'), '(define f() (return 1 2))');
});

test('actions: to_do and do_it', () => {
  assert.equal(tree('g = to_do: show 1\ndo_it g'), '(= g (to_do (show 1))) (do_it g)');
  assert.equal(tree('g = to_do\n  show 1\n  show 2\nend'), '(= g (to_do (show 1) (show 2)))');
});

test('error: define', () => {
  assertError('define f with n do\nend', 'a function is written with "to_do": define … to_do … end (or ":" for one line)', 1, 17);
  assertError('define show: show 1', '"show" is a reserved word, it cannot be a function name', 1, 8);
  assertError('show f(1', 'expected ")" to close the call of "f" opened at column 7, found the end of the file', 1, 9);
});

// ---------- v0.7 ----------

test('array and map literals', () => {
  assert.equal(tree('t = [1, 2, 3]'), '(= t [1,2,3])');
  assert.equal(tree('m = {"a": 1, "b": 2}'), '(= m {["a"]:1,["b"]:2})');
  assert.equal(tree('t is array of int = []'), '(declare t:array of int=[])');
  assert.equal(tree('m is map of text to int = {}'), '(declare m:map of text to int={})');
});

test('positions, parts and library words', () => {
  assert.equal(tree('show t[1]'), '(show (pick 1 t))');
  assert.equal(tree('show pick 2 to 4 of t'), '(show (pick 2..4 t))');
  assert.equal(tree('show first 3 of sorted of t'), '(show (first 3 (sorted t)))');
  assert.equal(tree('show size of t + 1'), '(show (+ (size t) 1))');
  assert.equal(tree('show position of 3 in t'), '(show (position 3 t))');
});

test('a library word is still a variable name when not followed by "of"', () => {
  assert.equal(tree('first = 3\nshow first + 1'), '(= first 3) (show (+ first 1))');
});

test('where, it, contains, is empty', () => {
  assert.equal(tree('big = all of t where it > 10'), '(= big (all t where (> it 10)))');
  assert.equal(tree('show t contains 3'), '(show (contains t 3))');
  assert.equal(tree('show t is empty'), '(show (empty t))');
});

test('the pipeline "|" reads from left to right', () => {
  assert.equal(tree('show t | unique | sorted | first 3'), '(show (first 3 (sorted (unique t))))');
  assert.equal(tree('show 4 | double_it'), '(show double_it(4))');
});

test('collection instructions', () => {
  assert.equal(tree('add 5 to t at 1'), '(add 5 t at 1)');
  assert.equal(tree('remove all 3 from t'), '(remove all 3 t)');
  assert.equal(tree('for_each x in t: show x'), '(for_each x in t (show x))');
  assert.equal(tree('show join t with ", "'), '(show (join t [", "]))');
});

// ---------- v0.8 ----------

test('hum, oops, check', () => {
  assert.equal(tree('hum "careful"'), '(hum ["careful"])');
  assert.equal(tree('oops "broken"'), '(oops ["broken"])');
  assert.equal(tree('check x >= 0, "positive"'), '(check (>= x 0) ["positive"])');
  assert.equal(parseSource('check age >= 0').body[0].text, 'age >= 0');
});

test('try_it with every part, in block form and in one-line form', () => {
  assert.equal(
    tree('try_it do\n  show 1\nif_wrong with problem do\n  retry 3 times\nif_good do\n  show 2\nanyway do\n  show 3\nend'),
    '(try (show 1) wrong(problem) (retry 3) good (show 2) anyway (show 3))',
  );
  assert.equal(tree('try_it: show 1\nif_wrong: show 2\nshow 3'), '(try (show 1) wrong (show 2)) (show 3)');
});

test('test blocks', () => {
  assert.equal(tree('test "works": check true'), '(test ["works"] (check true))');
});

test('error: try_it', () => {
  assertError('try_it do\n  show 1\nif_good do\n  show 2\nif_wrong do\n  show 3\nend', '"if_wrong" comes before "if_good": the order is try_it, if_wrong, if_good, anyway', 5, 1);
  assertError('try_it: show 1\nif_wrong do\n  show 2\nend', 'this "try_it" uses ":": write "if_wrong:" here too, or use "do … end" everywhere', 2, 10);
  assertError('try_it do\n  show 1', 'the "try_it" opened at line 1 has no "end"', 2, 9);
  assertError('if_good: show 1', '"if_good" without a "try_it" to go with it', 1, 1);
});

// ---------- v0.9 ----------

test('class, object and choice definitions', () => {
  assert.equal(
    tree('this is class Person with :\n  name is text, age is int = 0,\n  private secret is text\n  define greet: show my name\nclose_class'),
    '(class Person [name:text,age:int,private secret:text] greet)',
  );
  assert.equal(tree('this is class Student from Person with :\n  school is text\nclose_class'), '(class Student from Person [school:text] )');
  assert.equal(tree('this is object settings with :\n  theme is text = "dark",\nclose_object'), '(object settings [theme:text] )');
  assert.equal(tree('this is choice Size between: small, medium, large'), '(choice Size small,medium,large)');
  assert.equal(tree('this is choice Color between :\n  red, green,\n  blue\nclose_choice'), '(choice Color red,green,blue)');
});

test('new, has, fields, methods, my', () => {
  assert.equal(tree('p has new Person("Ana", age: 30)'), '(has p (new Person ["Ana"] age:30))');
  assert.equal(tree('show p.name'), '(show p.name)');
  assert.equal(tree('p.greet()'), 'p.greet()');
  assert.equal(tree('p.age = 31'), '(= p.age 31)');
  assert.equal(tree('my age = my age + 1'), '(= my.age (+ my.age 1))');
  assert.equal(tree('show people[1].name'), '(show (pick 1 people).name)');
  assert.equal(tree('c = Color.red'), '(= c Color.red)');
});

test('error: classes', () => {
  assertError('this is class person with :\nclose_class', 'a class name starts with a capital letter, like "Person"', 1, 15);
  assertError('this is ability X with :\n  define f to_do\nclose_ability', 'in an ability, "f" has no body: each class that "can X" writes its own', 2, 12);
  assertError('this is class P with :\n  n is int', 'the class "P" (line 1) has no "close_class"', 2, 11);
});

// ---------- v0.10 ----------

test('List of, Set of, new … of', () => {
  assert.equal(tree('l is List of Book'), '(declare l:List of Book)');
  assert.equal(tree('s has new Set of text'), '(has s (new Set of text))');
});

test('units, between, before, as', () => {
  assert.equal(tree('p = 1 hours + 30 minutes'), '(= p (+ (1 hours) (30 minutes)))');
  assert.equal(tree('show days between a and b'), '(show (days between a b))');
  assert.equal(tree('show a is before b'), '(show (< a b))');
  assert.equal(tree('show "42" as int + 1'), '(show (+ (as ["42"] int) 1))');
  assert.equal(tree('show a + b as text'), '(show (as (+ a b) text))');
});

// ---------- v0.11 ----------

test('number types, percentages, factorial', () => {
  assert.equal(tree('u is unsigned tinyint = 3'), '(declare u:unsigned tinyint=3)');
  assert.equal(tree('show 80 - 10%'), '(show (- 80 10%))');
  assert.equal(tree('show 5!'), '(show 5!)');
});

test('everyday tools', () => {
  assert.equal(parseSource('dice = random 1 to 6').body[0].expression.type, 'RandomBetween');
  assert.equal(parseSource('round x to 2').body[0].type, 'Round');
  assert.equal(parseSource('swap a and b').body[0].type, 'Swap');
  assert.equal(parseSource('convert n in int').body[0].type, 'Convert');
  const show = parseSource('show bold "T" in red').body[0];
  assert.equal(show.bold, true);
  assert.equal(show.color.name, 'red');
  assert.equal(parseSource('show t as table').body[0].table, true);
});

// ---------- v0.12 ----------

test('the program and the system', () => {
  const bof = parseSource('bof\n  name = "App"\n  authorize files, system\nend\nshow 1').body[0];
  assert.equal(bof.type, 'Bof');
  assert.deepEqual(bof.fields.map((f) => f.name), ['name']);
  assert.deepEqual(bof.permissions.map((p) => p.name), ['files', 'system']);
  const use = parseSource('use double_it, pi from "math.parag"').body[0];
  assert.equal(use.path, 'math.parag');
  assert.deepEqual(use.names.map((n) => n.name), ['double_it', 'pi']);
  assert.equal(parseSource('launch "a.parag" with "Ana", 3').body[0].args.length, 2);
  assert.equal(parseSource('quit').body[0].message, null);
  assert.equal(parseSource('public define f: return 1').body[0].exported, true);
  assert.equal(parseSource('public PI is always 3').body[0].exported, true);
  assert.equal(parseSource('show $HOME').body[0].expression.type, 'System');
  assert.equal(parseSource('put "x" in notes').body[0].type, 'FilePut');
  assert.equal(parseSource('put "x" in new File("a.txt")').body[0].type, 'FilePut');
  assert.equal(parseSource('put 1 in ages at "Tom"').body[0].type, 'Put');
  assert.equal(parseSource('show notes exists').body[0].expression.type, 'Exists');
  assert.equal(parseSource('t = read notes as Document').body[0].expression.type, 'As');
  assert.equal(parseSource('show all files under docs').body[0].expression.what, 'files');
  assert.equal(parseSource('show folder above notes').body[0].expression.type, 'Above');
  assert.equal(parseSource('show files of docs').body[0].expression.name, 'files');
});

test('error: bof comes first', () => {
  assert.throws(() => parseSource('show 1\nbof\nend'), /must be its very first instruction/);
  assert.throws(() => parseSource('bof\n  colour = "red"\n  show 1\nend'), /inside "bof", write NAME = /);
});

// ---------- v0.13 ----------

test('timers, reactions, unsafe', () => {
  const when = parseSource('when count changes do\n  show count\nend').body[0];
  assert.equal(when.type, 'BackgroundStatement');
  assert.equal(when.task.type, 'When');
  assert.equal(when.task.target.name, 'count');
  const clock = parseSource('clock has every 1 seconds: show 1').body[0];
  assert.equal(clock.type, 'HasAssign');
  assert.equal(clock.expression.type, 'Every');
  assert.equal(parseSource('pause clock').body[0].action, 'pause');
  assert.equal(parseSource('stop clock').body[0].type, 'Control');
  assert.equal(parseSource('wait until done').body[0].type, 'WaitUntil');
  assert.equal(parseSource('unsafe: show 1').body[0].type, 'Unsafe');
});

test('error: when … is, every without a duration', () => {
  assert.throws(() => parseSource('when button is clicked: show 1'), /comes with pages/);
  assert.throws(() => parseSource('every do\nend'), /expected how often after "every"/);
});

// ---------- v0.14 ----------

test('arrays of arrays', () => {
  assert.equal(tree('show grid[2][1]'), '(show (pick 1 (pick 2 grid)))');
  const assign = parseSource('grid[2][1] = 5').body[0];
  assert.equal(assign.type, 'IndexAssign');
  assert.equal(assign.target.path.type, 'Index');
  assert.equal(parseSource('add 5 to grid[1]').body[0].target.path.type, 'Index');
  assert.equal(tree('t is array of array of int'), '(declare t:array of array of int)');
});

// ---------- v0.15 ----------

test('nothing, can be, safe, is', () => {
  assert.equal(tree('x can be int or nothing'), '(declare x:int or nothing)');
  assert.equal(tree('a can be anything = 3'), '(declare a:anything=3)');
  assert.equal(parseSource('x = safe pick 9 of t').body[0].expression.type, 'Safe');
  assert.equal(parseSource('show x == nothing').body[0].expression.right.type, 'Nothing');
  const test = parseSource('if id is text: show 1').body[0].branches[0].condition;
  assert.equal(test.type, 'TypeTest');
  assert.equal(test.testType, 'text');
  assert.throws(() => parseSource('x can be int'), /"can be" lists several types/);
});

// ---------- v0.16 ----------

test('abilities, links, locks', () => {
  const ability = parseSource('this is ability Printable with :\n  define print\n  define label with prefix\nclose_ability').body[0];
  assert.equal(ability.type, 'AbilityDef');
  assert.deepEqual(ability.methods.map((m) => `${m.name}/${m.params.length}`), ['print/0', 'label/1']);
  const cls = parseSource('this is class Book from Thing can Printable, Sortable with :\nclose_class').body[0];
  assert.deepEqual(cls.abilities.map((a) => a.name), ['Printable', 'Sortable']);
  assert.equal(parseSource('b = &a').body[0].type, 'Link');
  assert.equal(parseSource('unlink b').body[0].type, 'Unlink');
  assert.equal(parseSource('lock s').body[0].type, 'Lock');
  assert.equal(parseSource('show b is linked to a').body[0].expression.type, 'LinkTest');
  assert.equal(parseSource('show t can Printable').body[0].expression.type, 'AbilityTest');
});

// ---------- v0.18 ----------

test('pause alone is a breakpoint', () => {
  assert.equal(parseSource('pause').body[0].type, 'Pause');
  assert.equal(parseSource('pause clock').body[0].type, 'Control');
});

// ---------- v1.0 ----------

test('unions in containers and fields, each … becomes', () => {
  assert.equal(tree('t is array of (int or nothing)'), '(declare t:array of (int or nothing))');
  assert.equal(tree('m is map of text to (int or text)'), '(declare m:map of text to (int or text))');
  const cls = parseSource('this is class P with :\n  boss can be P or nothing,\nclose_class').body[0];
  assert.equal(cls.fields[0].varType, 'P or nothing');
  const each = parseSource('d = each x of tab becomes x * 2').body[0].expression;
  assert.equal(each.type, 'Each');
  assert.equal(each.name, 'x');
  assert.throws(() => parseSource('d = each x of tab'), /expected "becomes"/);
});

// ---------- v1.1 ----------

test('actions with parameters', () => {
  const action = parseSource('f = to_do with a, b: return a + b').body[0].expression;
  assert.equal(action.type, 'Action');
  assert.deepEqual(action.params.map((p) => p.name), ['a', 'b']);
  assert.equal(parseSource('g = to_do\n  show 1\nend').body[0].expression.params.length, 0);
});
