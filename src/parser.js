// Stage 2: the parser.
// Checks that tokens form valid sentences and builds a tree (the AST).
//
// Grammar of v1.4 (one function per rule below, "recursive descent"):
//
//   program     = block(until EOF)
//   block       = { separator } { statement ( separator { separator } | <end of block> ) }
//   separator   = NEWLINE | ";"
//   statement   = "show" expression [ "?" ]
//               | NAME "=" expression [ "?" ]                 assignment
//               | NAME "is" "always" expression [ "?" ]       constant
//               | declaration { "," declaration }             declarations
//               | if | repeat | while | until | for_each | depending_on
//               | "end_here" | "skip"
//               | define | "return" [ expression { "," expression } ]
//               | "do_it" expression
//               | NAME { "," NAME } "=" expression       several values: low, high = min_max(t)
//               | call                                   a function used as an instruction
//               | TEXT                                   only as the first line of a function: its description
//               | "add" expression "to" NAME [ "at" expression ]
//               | "remove" [ "all" ] expression "from" NAME
//               | "remove" "pick" expression [ "to" expression ] "of" NAME
//               | "replace" [ "all" ] expression "with" expression "in" NAME
//               | "put" expression "in" NAME "at" expression
//               | "clear" NAME | "reverse" NAME | "sort" NAME [ "descending" ] | "truncate" NAME "to" expression
//               | NAME "[" expression "]" "=" expression
//               | "hum" expression | "oops" expression | "check" expression [ "," expression ]
//               | try_it | "retry" expression "times"
//               | "test" TEXT body                       (top level only)
//               | "this" "is" "class" NAME [ "from" NAME ] "with" ":" members "close_class"
//               | "bof" { NAME "=" expression | authorize } "end"      (first instruction only)
//               | ( "authorize" | "unauthorize" ) NAME { "," NAME }    files, network, system
//               | "use" TEXT | "use" NAME { "," NAME } "from" TEXT      (top level only)
//               | "launch" expression [ "with" expression { "," expression } ]
//               | "quit" [ expression ]
//               | background                            (also after "has": clock has every 1 seconds do … end)
//               | ( "pause" | "resume" | "stop" ) NAME | "wait" "until" expression
//               | "unsafe" body
//               | NAME "can" "be" ( "anything" | member { "or" member } ) [ "=" expression ]
//   member      = type | "nothing"
//               | "this" "is" "ability" NAME "with" ":" { "define" NAME [ "with" NAME { "," NAME } ] } "close_ability"
//               | NAME "=" "&" NAME                       b is linked to a
//               | "unlink" NAME | "lock" NAME | "unlock" NAME
//               | "pause"                                  a breakpoint: look at the variables, then :resume
//               | "take" NAME [ "as" NAME ] { "," … } "from" expression   take name, age from ana (v1.5)
//   items that can be several types: "array of (int or nothing)", "map of text to (int or text)"
//   a field that can be several types: "boss can be Person or nothing [= value]"
//   each        = "each" NAME "of" unary "becomes" or      a new array: each x of tab becomes x * 2
//   action      = "to_do" [ "with" NAME { "," NAME } ] ( ":" statement | block "end" )     (v1.1: parameters)
//   task        = "in_background" unary         a task: t has in_background to_do … end      (v1.4)
//               | "wait" "for" unary            waits for a task, gives its result; "t is done"
//   class header: "this" "is" "class" NAME [ "from" NAME ] [ "can" NAME { "," NAME } ] "with" ":"
//   background  = "when" NAME "changes" body | "every" expression body
//               | "public" ( define | NAME "is" "always" expression )
//               | "put" expression "in" ( NAME | "new" ... )           a file: replaces its content
//               | "this" "is" "object" NAME "with" ":" members "close_object"
//               | "this" "is" "choice" NAME "between" ":" NAME { "," NAME } [ "close_choice" ]
//               | NAME "has" expression                  share an object
//               | postfix "=" expression | postfix "has" expression     p.age = 31, my age = 31
//   members     = { [ "private" | "readonly" | "public" ] ( NAME "is" type [ "=" expression ] | define ) }
//   try_it      = "try_it" body [ "if_wrong" [ "with" NAME ] body ] [ "if_good" body ] [ "anyway" body ]
//                 (with ":", no "end"; all the parts use the same form)
//   define      = "define" NAME [ "with" param { "," param } ] [ "gives" type { "," type } ] ( "to_do" block "end" | ":" statement )
//   param       = [ "&" ] NAME [ "is" type ] [ "=" expression ]       names is array of text = [] (v1.6)
//   call        = NAME "(" [ argument { "," argument } ] ")"
//   argument    = "&" NAME | NAME ":" expression | expression
//   declaration = NAME "is" type [ "=" expression [ "?" ] ]
//   type        = TYPE | "array" "of" type | "map" "of" type "to" type
//
//   body        = ":" statement                 one instruction, on the same line
//               | "do" block "end"              several instructions
//   if          = "if" expression ":" statement                    one line, no "but if" / "else" (v1.5)
//               | "if" expression "do" block { "but" "if" expression "do" block } [ "else" "do" block ] "end"
//   repeat      = "repeat" expression "times" body
//   until       = "repeat" "until" expression body
//   while       = "while" expression body
//   for_each    = "for_each" NAME "in" expression [ "to" expression [ "step" expression ] ] body
//   depending_on = "depending_on" expression "do"
//                    { "is" choice { "," choice } ":" ( statement | NEWLINE block ) }
//                    [ "otherwise" ":" ( statement | NEWLINE block ) ]
//                  "end"
//   choice      = expression [ "to" expression ]
//
//   expression  = or { "|" step }                           scores | unique | sorted | first 3
//   step        = LIBRARY [ unary ] [ "where" or ] | "all" "where" or | NAME     (a function)
//   or          = and { "or" and }
//   and         = not { "and" not }
//   not         = "not" not | equality                        not a > 2  =  not (a > 2)
//   equality    = comparison [ ( "==" | "!=" | "~" ) comparison ]
//   comparison  = conversion [ ( "<" | ">" | "<=" | ">=" | "contains" ) conversion | "is" "empty"
//                 | "is" ( "before" | "after" ) conversion ]
//   conversion  = additive { "as" type }                       "42" as int, user.age as int
//   additive    = term  { ( "+" | "-" ) term }
//   term        = unary { ( "*" | "/" | "mod" ) unary }
//   unary       = "-" unary | power
//   power       = postfix [ "^" unary ]                       2 ^ 3 ^ 2 = 2 ^ 9
//   postfix     = primary { "[" expression [ "to" expression ] "]" | "." NAME [ "(" arguments ")" ] }
//                 tab[1], tab[2 to 4], p.age, p.greet(), Color.red
//   primary     = NUMBER | TEXT | LETTER | "true" | "false" | call | NAME | "(" expression ")"
//               | "to_do" ( ":" statement | block "end" )            an action, kept for later
//               | "[" [ expression { "," expression } ] "]"        an array
//               | "{" [ expression ":" expression { "," ... } ] "}"  a map
//               | LIBRARY [ additive ] "of" unary [ "where" or ]    size of tab, first 3 of tab, first n - 1 of tab
//               | "all" "of" unary "where" or | "position" "of" or "in" unary
//               | "pick" expression [ "to" expression ] "of" unary
//               | "cut" "pick" expression [ "to" expression ] "of" NAME
//               | "join" expression "with" expression | "split" expression "by" expression
//               | "new" NAME [ "of" type ] [ "(" arguments ")" ] | "my" [ NAME ] | "@" unary
//               | UNIT "between" additive "and" additive               days between d1 and d2
//   postfix     += [ UNIT ]                                            3 days, n hours
//
// A TEXT token carries its parts; each "{…}" part is parsed here as an expression.
//
// The lower a rule is in this list, the stronger its operators bind.
// A comparison compares two values only: `1 < x < 5` is an error.

import { ParagraphError } from './errors.js';
import { FUTURE_TYPES, LIBRARY, UNITS, CONTEXT_WORDS } from './lexer.js';

/** Library words that can take a number before "of": first 3 of tab. */
const COUNTABLE = new Set(['first', 'last', 'top', 'bottom']);
/** Library words that accept "where": first of library where title == "Dune". */
const WITH_WHERE = new Set(['first', 'last', 'count']);

/**
 * AST node shapes:
 *   { type: 'Program', body: Statement[] }
 *   { type: 'Show', expression, question }
 *   { type: 'Assign', name, expression, question }
 *   { type: 'Constant', name, expression, question }
 *   { type: 'Declare', declarations: { name, varType, expression | null, question, line, column }[] }
 *   { type: 'If', branches: { condition, body: Statement[], line, column }[], elseBody: Statement[] | null }
 *   { type: 'Repeat', count, body }
 *   { type: 'While', condition, body, until: boolean }     until: repeat until …
 *   { type: 'ForEach', name, from, to, step | null, body }      a range
 *   { type: 'ForEachItem', name, collection, body }             the items of an array, the letters of a text
 *   { type: 'EndHere' }  { type: 'Skip' }
 *   { type: 'Define', name, params: { name, byRef, defaultValue | null, line, column }[], body, gives? }   gives: what it says it gives (v1.5)
 *   { type: 'Return', values: Expression[] }
 *   { type: 'DoIt', expression }
 *   { type: 'MultiAssign', names: string[], expression }
 *   { type: 'CallStatement', call }
 *   { type: 'Description', text }
 *   { type: 'Call', name, args: { name | null, byRef, value }[] }
 *   { type: 'Action', body }
 *   { type: 'ArrayLiteral', items }   { type: 'MapLiteral', entries: { key, value }[] }
 *   { type: 'Library', name, arg, count | null, where | null, value? }    size of tab, position of x in tab
 *   { type: 'Index', collection, from, to | null }                       tab[1], pick 2 to 4 of tab
 *   { type: 'Cut', target, from, to | null }   { type: 'Join', array, separator }   { type: 'Split', text, separator }
 *   { type: 'Add', value, target, at | null }   { type: 'Remove', value, all, target }
 *   { type: 'RemovePick', from, to | null, target }   { type: 'Replace', from, to, all, target }
 *   { type: 'Put', value, target, key }   { type: 'IndexAssign', target, index, value }
 *   { type: 'Clear' | 'Reverse' | 'Sort' | 'Truncate', target, descending?, count? }
 * A `target` is { name, line, column }: the variable that is changed.
 *   { type: 'Hum' | 'Oops', message }   { type: 'Check', condition, message | null, text }
 *   { type: 'TryIt', body, problem | null, wrongBody | null, goodBody | null, anywayBody | null }
 *   { type: 'Retry', count }   { type: 'Test', name, body }
 *   { type: 'ClassDef', kind: 'class' | 'object', name, parent | null, fields, methods }
 *       fields: { name, varType, defaultValue | null, visibility, line, column }[]   methods: Define nodes + visibility
 *   { type: 'ChoiceDef', name, values: string[] }
 *   { type: 'HasAssign', name, expression }   { type: 'FieldAssign', target: Field, expression, share: boolean }
 *   { type: 'New', className, args }   { type: 'Field', object, field }   { type: 'MethodCall', object, name, args }
 *   { type: 'My' }   { type: 'Unary', operator: '@', operand }
 *   { type: 'Duration', amount, unit }   { type: 'Between', unit, from, to }   { type: 'As', value, targetType }
 *   { type: 'Percent', value }   { type: 'Factorial', operand }   { type: 'RandomBetween', from, to }   { type: 'RandomDecimal' }
 *   { type: 'Ask', prompt }   { type: 'Round', target, digits }   { type: 'Shuffle', target }   { type: 'Wait', duration }
 *   { type: 'Swap', a, b }   { type: 'Convert', target, targetType }
 *   Show also has: bold, table, color.   Add also has: near ('behind' | 'ahead'), reference.
 *   { type: 'Bof', fields: { name, value }[], permissions }   { type: 'Authorize', grant, permissions: { name }[] }
 *   { type: 'Use', path, names: { name }[] }   { type: 'Launch', path, args }   { type: 'Quit', message | null }
 *   { type: 'FilePut', value, file }   { type: 'Read', file }   { type: 'Get', url }   { type: 'System', name }
 *   { type: 'Exists', operand }   { type: 'Under', what: 'files' | 'folders' | 'keys', arg }   { type: 'Above', arg }
 *   Define and Constant also have: exported (written with "public").
 *   { type: 'When', target, body }   { type: 'Every', interval, body }   { type: 'BackgroundStatement', task }
 *   { type: 'Control', action: 'pause' | 'resume' | 'stop', target }   { type: 'WaitUntil', condition }
 *   { type: 'Unsafe', body }
 *   { type: 'Nothing' }   { type: 'Safe', expression }   { type: 'TypeTest', operand, testType }   (x is int, x is nothing)
 *   A "can be" declaration is a Declare whose varType is "int or nothing", "anything"…
 *   { type: 'AbilityDef', name, methods: { name, params }[] }   ClassDef also has: abilities: { name }[]
 *   { type: 'Link', name, target }   { type: 'Unlink' | 'Lock' | 'Unlock', target }
 *   { type: 'LinkTest', operand, to | null }   { type: 'AbilityTest', operand, ability }
 *   { type: 'Pause' }   { type: 'Each', name, collection, body }
 *   { type: 'Take', names: { field, name, line, column }[], source }   (v1.5)
 *   { type: 'TextTest', operand, test: 'letter' | 'digit' }   c is a letter, c is a digit (v1.6)
 *   { type: 'Task', action }   { type: 'WaitFor', task }   { type: 'TaskDone', operand }   (v1.4)
 *   { type: 'DependingOn', subject, branches: { choices: ({ value } | { from, to })[], body, line, column }[],
 *     otherwiseBody: Statement[] | null }
 *   { type: 'Number', value: number, isDecimal: boolean }
 *   { type: 'Boolean', value: boolean }
 *   { type: 'Text', parts: (string | Expression)[] }      "Hello {name}" → ['Hello ', Variable name]
 *   { type: 'Letter', value: string }
 *   { type: 'Variable', name }
 *   { type: 'Binary', operator, left, right }   + - * / mod ^ < > <= >= == != ~ and or
 *   { type: 'Unary', operator: '-' | 'not', operand }
 * Every node also has `line` and `column`.
 * `question` is true when the value ends with "?" (it must then be true or false).
 */

/** How a token is named in error messages. */
function describe(token) {
  switch (token.type) {
    case 'EOF': return 'the end of the file';
    case 'NEWLINE': return 'the end of the line';
    case 'NUMBER': return `the number ${token.value}`;
    case 'TEXT': return 'a text';
    case 'LETTER': return `the letter '${token.value}'`;
    case 'DOLLAR': return `"$${token.value}"`;
    default: return `"${token.value}"`;
  }
}

const COMPARISONS = { LESS: '<', GREATER: '>', LESS_EQUAL: '<=', GREATER_EQUAL: '>=' };
const EQUALITIES = { EQUAL_EQUAL: '==', NOT_EQUAL: '!=', TILDE: '~' };

/**
 * @param {import('./lexer.js').Token[]} tokens
 */
export function parse(tokens) {
  return createParser(tokens).program();
}

/**
 * @param {import('./lexer.js').Token[]} tokens
 */
function createParser(tokens) {
  let current = 0;
  const oneLineIfs = new WeakSet(); // the "if …: …" written on one line, which have no "else"

  const peek = (offset = 0) => tokens[Math.min(current + offset, tokens.length - 1)];
  const previous = () => tokens[current - 1];
  const check = (type) => peek().type === type;
  // a context word (to, step, from, by, where, descending, check, stop) is a WORD, a keyword at its place
  const isKeyword = (token, word) => token.value === word && (token.type === 'KEYWORD' || (token.type === 'WORD' && CONTEXT_WORDS.has(word)));
  const checkKeyword = (word) => isKeyword(peek(), word);
  const advance = () => tokens[current++];

  function match(...types) {
    if (types.includes(peek().type)) {
      advance();
      return true;
    }
    return false;
  }

  function fail(message, token = peek()) {
    throw new ParagraphError(message, { line: token.line, column: token.column });
  }

  const at = (token) => ({ line: token.line, column: token.column });

  /** End of an instruction: a separator, the end of the file, or a word that closes a block. */
  const isInstructionEnd = (token) =>
    ['NEWLINE', 'SEMICOLON', 'EOF'].includes(token.type) ||
    (token.type === 'KEYWORD' && CLOSING_WORDS.includes(token.value));

  /** The words that close a block, and that cannot start an instruction. */
  const CLOSING_WORDS = ['end', 'else', 'but', 'otherwise', 'if_wrong', 'if_good', 'anyway'];

  function skipSeparators() {
    while (match('NEWLINE', 'SEMICOLON'));
  }

  /**
   * Parses instructions until one of the `closers` keywords (or the end of the file).
   * @param {string[]} closers  keywords that end the block, e.g. ['end', 'else', 'but']
   * @param {import('./lexer.js').Token | null} opener  the token that opened the block (for errors)
   */
  function block(closers, opener) {
    const body = [];
    skipSeparators();
    while (true) {
      const token = peek();
      if (token.type === 'EOF') {
        if (opener) fail(`the "${opener.value}" opened at line ${opener.line} has no "end"`, token);
        return body;
      }
      if (token.type === 'KEYWORD' && closers.includes(token.value)) return body;
      if (token.type === 'KEYWORD' && CLOSING_WORDS.includes(token.value)) {
        if ((token.value === 'else' || token.value === 'but') && oneLineIfs.has(body.at(-1))) {
          fail(`a one-line "if …:" cannot have ${token.value === 'else' ? 'an "else"' : 'a "but if"'}: write the "if" with "do … end"`, token);
        }
        const owner = token.value === 'otherwise' ? 'a "depending_on"'
          : token.value === 'end' ? 'a block'
          : ['if_wrong', 'if_good', 'anyway'].includes(token.value) ? 'a "try_it"' : 'an "if"';
        fail(`"${token.value}" without ${owner} to go with it`, token);
      }
      body.push(statement());
      const next = peek();
      if (next.type === 'EOF' || (next.type === 'KEYWORD' && closers.includes(next.value))) continue;
      if (!match('NEWLINE', 'SEMICOLON')) {
        fail(`expected the end of the line, found ${describe(next)}`);
      }
      skipSeparators();
    }
  }

  function program() {
    return { type: 'Program', body: block([], null) };
  }

  /** expression [ "?" ] */
  function value() {
    const expr = expression();
    const question = match('QUESTION');
    if (checkKeyword('to')) fail('a range "a to b" can only be used with for_each or depending_on for now');
    return { expression: expr, question };
  }

  /** After ":", the single instruction must be on the same line. */
  function colonStatement() {
    const colon = advance(); // :
    if (['NEWLINE', 'SEMICOLON', 'EOF'].includes(peek().type)) {
      fail('after ":", write the instruction on the same line, or use "do … end" for several lines', colon);
    }
    return statement();
  }

  /**
   * body = ":" statement | "do" block "end"      (for loops)
   * @param {import('./lexer.js').Token} opener  the keyword that started the loop
   * @param {string} what  how to name the place in errors
   */
  function loopBody(opener, what) {
    if (check('COLON')) return [colonStatement()];
    if (!checkKeyword('do')) fail(`expected "do" or ":" after ${what}, found ${describe(peek())}`);
    advance();
    const body = block(['end'], opener);
    advance(); // end
    return body;
  }

  function statement() {
    const token = peek();
    const next = peek(1);

    // A reserved word used as a name: `show = 3`, `int is decimal`…
    if ((token.type === 'KEYWORD' || token.type === 'TYPE') && !isKeyword(token, 'this') && (next.type === 'EQUAL' || isKeyword(next, 'is'))) {
      fail(`"${token.value}" is a reserved word, it cannot be a variable name`, token);
    }

    // take name, age from ana / take name as who from ana: a variable for each field (or key) (v1.5)
    if (token.type === 'WORD' && token.value === 'take' && next.type === 'WORD'
        && (peek(2).type === 'COMMA' || isKeyword(peek(2), 'from') || isKeyword(peek(2), 'as'))) {
      advance();
      const names = [];
      do {
        if (!check('WORD')) fail(`expected the name of a field after "take", found ${describe(peek())}`);
        const field = advance();
        let name = field;
        if (checkKeyword('as')) {
          advance();
          if (!check('WORD')) fail(`expected the name of the variable after "as", found ${describe(peek())}`);
          name = advance();
        }
        names.push({ field: field.value, name: name.value, line: name.line, column: name.column });
      } while (match('COMMA'));
      if (!checkKeyword('from')) fail(`expected "from" after the names, like "take name, age from ana", found ${describe(peek())}`);
      advance();
      if (isInstructionEnd(peek())) fail('expected an object, a map or a document after "from"');
      return { type: 'Take', names, source: expression(), ...at(token) };
    }

    if (isKeyword(token, 'show')) {
      advance();
      let bold = false;
      if (check('WORD') && peek().value === 'bold' && !isInstructionEnd(peek(1)) && peek(1).type !== 'EQUAL') {
        advance();
        bold = true;
      }
      if (isInstructionEnd(peek())) fail('expected something to show after "show"');
      const shown = value();
      let table = false;
      if (checkKeyword('as') && peek(1).type === 'WORD' && peek(1).value === 'table') {
        advance();
        advance();
        table = true;
      }
      let color = null;
      if (checkKeyword('in')) {
        advance();
        if (!check('WORD')) fail(`expected a color after "in", like "in red", found ${describe(peek())}`);
        const c = advance();
        color = { name: c.value, line: c.line, column: c.column };
      }
      return { type: 'Show', ...shown, bold, table, color, ...at(token) };
    }

    if (isKeyword(token, 'if')) return ifStatement();
    if (isKeyword(token, 'repeat')) return repeatStatement();
    if (isKeyword(token, 'while')) return whileStatement();
    if (isKeyword(token, 'for_each')) return forEachStatement();
    if (isKeyword(token, 'depending_on')) return dependingOnStatement();
    if (isKeyword(token, 'define')) return defineStatement();
    if (isKeyword(token, 'return')) {
      advance();
      const values = [];
      if (!isInstructionEnd(peek())) {
        do values.push(expression()); while (match('COMMA'));
      }
      return { type: 'Return', values, ...at(token) };
    }
    if (isKeyword(token, 'do_it')) {
      advance();
      if (isInstructionEnd(peek())) fail('expected an action after "do_it", like "do_it greeting"');
      return { type: 'DoIt', expression: expression(), ...at(token) };
    }
    if (token.type === 'TEXT') {
      return { type: 'Description', text: primary(), ...at(token) };
    }
    if (isKeyword(token, 'this')) return thisStatement();

    if (isKeyword(token, 'bof')) return bofStatement();
    if (isKeyword(token, 'authorize') || isKeyword(token, 'unauthorize')) return authorizeStatement();
    if (isKeyword(token, 'use')) {
      advance();
      const names = [];
      if (check('WORD')) {
        do {
          if (!check('WORD')) fail(`expected the name of a function after ",", found ${describe(peek())}`);
          const n = advance();
          names.push({ name: n.value, ...at(n) });
        } while (match('COMMA'));
        expectKeyword('from', `"use ${names.map((n) => n.name).join(', ')}"`);
      }
      if (!check('TEXT')) fail(`expected the name of a file after "use", like use "math.parag", found ${describe(peek())}`);
      const file = advance();
      if (file.parts.some((part) => part.kind !== 'text')) fail('the file of "use" is written as it is, without "{…}"', file);
      return { type: 'Use', path: file.parts.map((part) => part.value).join(''), names, pathLine: file.line, pathColumn: file.column, ...at(token) };
    }
    if (isKeyword(token, 'launch')) {
      advance();
      if (isInstructionEnd(peek())) fail('expected the file to launch, like launch "hello.parag"');
      const path = expression();
      const args = [];
      if (checkKeyword('with')) {
        advance();
        do args.push(expression()); while (match('COMMA'));
      }
      return { type: 'Launch', path, args, ...at(token) };
    }
    if (isKeyword(token, 'quit')) {
      advance();
      return { type: 'Quit', message: isInstructionEnd(peek()) ? null : expression(), ...at(token) };
    }
    if (isKeyword(token, 'public')) {
      advance();
      if (checkKeyword('define')) return { ...defineStatement(), exported: true };
      if (check('WORD') && isKeyword(peek(1), 'is') && isKeyword(peek(2), 'always')) return { ...statement(), exported: true };
      fail('"public" shares a function ("public define …") or a constant ("public NAME is always …") with the files that use this one');
    }

    if (isKeyword(token, 'round')) {
      advance();
      const where = target();
      let digits = null;
      if (checkKeyword('to')) {
        advance();
        digits = expression();
      }
      return { type: 'Round', target: where, digits, ...at(token) };
    }
    if (isKeyword(token, 'shuffle')) {
      advance();
      return { type: 'Shuffle', target: target(), ...at(token) };
    }
    if (isKeyword(token, 'when') || isKeyword(token, 'every')) return { type: 'BackgroundStatement', task: background(), ...at(token) };
    // "check" and "stop" start an instruction, unless they are used as names: check = 3, stop.x = 1
    const asName = token.type === 'WORD' && (['EQUAL', 'COMMA', 'DOT', 'LBRACKET'].includes(next.type) || ['is', 'has', 'can'].some((w) => isKeyword(next, w)));
    if (!asName && (isKeyword(token, 'pause') || isKeyword(token, 'resume') || isKeyword(token, 'stop'))) {
      advance();
      if (isInstructionEnd(peek())) {
        if (token.value === 'pause') return { type: 'Pause', ...at(token) };
        fail(`expected what to ${token.value}, like "${token.value} clock"`);
      }
      if (!check('WORD')) fail(`expected the name of a timer or a reaction after "${token.value}", found ${describe(peek())}`);
      const name = advance();
      return { type: 'Control', action: token.value, target: { type: 'Variable', name: name.value, ...at(name) }, ...at(token) };
    }
    if (isKeyword(token, 'unlink') || isKeyword(token, 'lock') || isKeyword(token, 'unlock')) {
      advance();
      if (!check('WORD')) fail(`expected the name of a variable after "${token.value}", found ${describe(peek())}`);
      const t = advance();
      const kindName = token.value === 'unlink' ? 'Unlink' : token.value === 'lock' ? 'Lock' : 'Unlock';
      return { type: kindName, target: { type: 'Variable', name: t.value, ...at(t) }, ...at(token) };
    }
    if (isKeyword(token, 'unsafe')) {
      advance();
      return { type: 'Unsafe', body: loopBody(token, '"unsafe"'), ...at(token) };
    }
    if (isKeyword(token, 'wait') && peek(1).type === 'WORD' && peek(1).value === 'for') {
      return { type: 'WaitForStatement', wait: primary(), ...at(token) };
    }
    if (isKeyword(token, 'wait')) {
      advance();
      if (checkKeyword('until')) {
        advance();
        if (isInstructionEnd(peek())) fail('expected a condition after "wait until"');
        return { type: 'WaitUntil', condition: expression(), ...at(token) };
      }
      if (isInstructionEnd(peek())) fail('expected how long to wait, like "wait 2 seconds"');
      return { type: 'Wait', duration: expression(), ...at(token) };
    }
    if (isKeyword(token, 'swap')) {
      advance();
      const a = postfix();
      expectKeyword('and', 'the first value to swap');
      return { type: 'Swap', a, b: postfix(), ...at(token) };
    }
    if (isKeyword(token, 'convert')) {
      advance();
      const where = target();
      expectKeyword('in', `"convert ${where.name}"`);
      if (!isTypeStart(peek())) fail(`expected a type after "in", like "convert ${where.name} in int"`);
      return { type: 'Convert', target: where, targetType: typeName(), ...at(token) };
    }

    // my age = …, my greet()
    if (isKeyword(token, 'my')) return fieldStatement(token);

    if (isKeyword(token, 'hum') || isKeyword(token, 'oops')) {
      advance();
      if (isInstructionEnd(peek())) fail(`expected a message after "${token.value}", like ${token.value} "something is wrong"`);
      return { type: token.value === 'hum' ? 'Hum' : 'Oops', message: expression(), ...at(token) };
    }
    if (!asName && isKeyword(token, 'check')) {
      advance();
      if (isInstructionEnd(peek())) fail('expected a condition after "check", like "check age >= 0"');
      const start = current;
      const condition = expression();
      const text = tokens.slice(start, current).map((t) => (t.type === 'TEXT' ? '"…"' : t.value)).join(' ');
      let message = null;
      if (match('COMMA')) message = expression();
      return { type: 'Check', condition, message, text, ...at(token) };
    }
    if (isKeyword(token, 'try_it')) return tryStatement();
    if (isKeyword(token, 'retry')) {
      advance();
      if (isInstructionEnd(peek())) fail('expected how many times after "retry", like "retry 3 times"');
      const count = expression();
      if (!checkKeyword('times')) fail(`expected "times" after the number of tries, found ${describe(peek())}`);
      advance();
      return { type: 'Retry', count, ...at(token) };
    }
    if (isKeyword(token, 'test')) {
      advance();
      if (!check('TEXT')) fail('expected the name of the test, in quotes: test "addition works" do … end');
      const name = primary();
      let body;
      if (check('COLON')) {
        body = [colonStatement()];
      } else {
        if (!checkKeyword('do')) fail(`expected "do" or ":" after the name of the test, found ${describe(peek())}`);
        advance();
        body = block(['end'], token);
        advance(); // end
      }
      return { type: 'Test', name, body, ...at(token) };
    }

    const collectionStatement = collectionStatements();
    if (collectionStatement) return collectionStatement;
    if (isKeyword(token, 'end_here') || isKeyword(token, 'skip')) {
      advance();
      return { type: token.value === 'skip' ? 'Skip' : 'EndHere', ...at(token) };
    }

    if (token.type === 'WORD') {
      // f(…) used as an instruction
      if (next.type === 'LPAREN') {
        const call = primary();
        if (!isInstructionEnd(peek())) fail(`expected the end of the line after the call, found ${describe(peek())}`);
        return { type: 'CallStatement', call, ...at(token) };
      }

      // p has new Person(…)
      if (isKeyword(next, 'has')) {
        advance();
        advance();
        if (isInstructionEnd(peek())) fail(`expected an object after "${token.value} has"`);
        return { type: 'HasAssign', name: token.value, expression: expression(), ...at(token) };
      }

      // p.age = 31, p.greet()
      if (next.type === 'DOT') return fieldStatement(token);

      // tab[2] = 99, ages["Tom"] = 25, grid[2][1] = 5
      if (next.type === 'LBRACKET') {
        advance(); // name
        const indices = [];
        while (check('LBRACKET')) {
          const open = advance();
          indices.push({ index: expression(), open });
          if (!match('RBRACKET')) fail(`expected "]" after the position, found ${describe(peek())}`);
        }
        if (!match('EQUAL')) fail(`expected "=" after "${token.value}[…]", to change an item`);
        if (isInstructionEnd(peek())) fail(`expected a value after "${token.value}[…] ="`);
        let where = target(token);
        if (indices.length > 1) {
          // grid[2][1] = 5: change item 1 of the array grid[2]
          let path = { type: 'Variable', name: token.value, ...at(token) };
          for (const { index, open } of indices.slice(0, -1)) path = { type: 'Index', collection: path, from: index, to: null, ...at(open) };
          where = { ...where, path };
        }
        return { type: 'IndexAssign', target: where, index: indices.at(-1).index, value: expression(), ...at(token) };
      }

      // low, high = min_max(t)
      if (next.type === 'COMMA' && peek(2).type === 'WORD') {
        const names = [advance().value];
        while (match('COMMA')) {
          if (!check('WORD')) fail(`expected a name after ",", found ${describe(peek())}`);
          names.push(advance().value);
        }
        if (!match('EQUAL')) fail(`expected "=" after "${names.join(', ')}", found ${describe(peek())}`);
        if (isInstructionEnd(peek())) fail(`expected a value after "${names.join(', ')} ="`);
        return { type: 'MultiAssign', names, expression: expression(), ...at(token) };
      }

      // b = &a: b is linked to a
      if (next.type === 'EQUAL' && peek(2).type === 'AMP') {
        advance();
        advance();
        advance(); // &
        if (!check('WORD')) fail(`expected the name of a variable after "&", found ${describe(peek())}`);
        const t = advance();
        return { type: 'Link', name: token.value, target: { type: 'Variable', name: t.value, ...at(t) }, ...at(token) };
      }

      // name = expression
      if (next.type === 'EQUAL') {
        advance();
        advance();
        if (isInstructionEnd(peek())) fail(`expected a value after "${token.value} ="`);
        return { type: 'Assign', name: token.value, ...value(), ...at(token) };
      }

      // id can be int or text [= value]
      if (isKeyword(next, 'can') && peek(2).type === 'WORD' && peek(2).value === 'be') {
        advance();
        advance();
        advance();
        const varType = unionType(token.value);
        let expr = null;
        let question = false;
        if (match('EQUAL')) {
          if (isInstructionEnd(peek())) fail(`expected a value after "${token.value} can be … ="`);
          ({ expression: expr, question } = value());
        }
        return { type: 'Declare', declarations: [{ name: token.value, varType, expression: expr, question, ...at(token) }], ...at(token) };
      }

      // NAME is always expression
      if (isKeyword(next, 'is') && isKeyword(peek(2), 'always')) {
        advance();
        advance();
        advance();
        if (isInstructionEnd(peek())) fail(`expected a value after "${token.value} is always"`);
        return { type: 'Constant', name: token.value, ...value(), ...at(token) };
      }

      // a is int [= value], b is decimal …
      if (isKeyword(next, 'is')) {
        const declarations = [declaration()];
        while (match('COMMA')) {
          if (!check('WORD')) fail(`expected a name to declare after ",", found ${describe(peek())}`);
          declarations.push(declaration());
        }
        return { type: 'Declare', declarations, ...at(token) };
      }

      fail(`expected "=" or "is" after "${token.value}", found ${describe(next)}`, next);
    }

    fail(`a line must start with an instruction like "show", "if", "repeat" or a name, found ${describe(token)}`, token);
  }

  // declaration = NAME "is" type [ "=" expression ]
  function declaration() {
    const name = advance();
    if (!checkKeyword('is')) fail(`expected "is" after "${name.value}", found ${describe(peek())}`);
    advance();
    const typeToken = peek();
    if (!isTypeStart(typeToken)) {
      if (typeToken.type === 'WORD' && FUTURE_TYPES.has(typeToken.value)) {
        fail(`the type "${typeToken.value}" is not available yet, use int, decimal, bool, text, letter, array or map for now`, typeToken);
      }
      if (isKeyword(typeToken, 'always')) {
        fail('"is always" declares a constant on its own line, it cannot be mixed with other declarations', typeToken);
      }
      fail(`unknown type ${describe(typeToken)}, expected int, decimal, bool, text, letter, array, map or the name of a class`, typeToken);
    }
    const varType = typeName();
    let expr = null;
    let question = false;
    if (match('EQUAL')) {
      if (isInstructionEnd(peek()) || check('COMMA')) fail(`expected a value after "${name.value} is ${varType} ="`);
      ({ expression: expr, question } = value());
    }
    return { name: name.value, varType, expression: expr, question, ...at(name) };
  }

  // type = TYPE | NAME (a class or a choice) | "array" "of" type | "map" "of" type "to" type
  const isTypeStart = (token) => token.type === 'TYPE' || (token.type === 'WORD' && /^[A-Z]/.test(token.value));

  function typeName() {
    const token = advance();
    if (token.type === 'TYPE' && token.value === 'unsigned') {
      if (!(peek().type === 'TYPE' && ['tinyint', 'smallint', 'int', 'bigint'].includes(peek().value))) {
        fail(`expected tinyint, smallint, int or bigint after "unsigned", found ${describe(peek())}`);
      }
      return `unsigned ${advance().value}`;
    }
    if (token.type === 'WORD' && (token.value === 'List' || token.value === 'Set') && checkKeyword('of')) {
      advance();
      if (!isTypeStart(peek())) fail(`expected the type of the items after "${token.value} of", found ${describe(peek())}`);
      return `${token.value} of ${typeName()}`;
    }
    if (token.type === 'WORD') return token.value; // a class, a choice or a built-in object, checked later
    if (token.value === 'array') {
      if (!checkKeyword('of')) fail('expected "of" after "array", like "array of int"');
      advance();
      if (check('LPAREN')) return `array of ${unionInParentheses('the items')}`;
      if (!isTypeStart(peek())) fail(`expected the type of the items after "array of", found ${describe(peek())}`);
      return `array of ${typeName()}`;
    }
    if (token.value === 'map') {
      if (!checkKeyword('of')) fail('expected "of" after "map", like "map of text to int"');
      advance();
      if (!isTypeStart(peek())) fail(`expected the type of the keys after "map of", found ${describe(peek())}`);
      const key = typeName();
      if (!checkKeyword('to')) fail(`expected "to" after "map of ${key}", like "map of text to int"`);
      advance();
      if (check('LPAREN')) return `map of ${key} to ${unionInParentheses('the values')}`;
      if (!isTypeStart(peek())) fail(`expected the type of the values after "to", found ${describe(peek())}`);
      return `map of ${key} to ${typeName()}`;
    }
    return token.value;
  }

  /** The variable changed by add, remove, sort…: a name, or a field of an object (shelf.books, my books). */
  function target(token = null) {
    const name = token ?? peek();
    if (token) return { name: name.value, line: name.line, column: name.column };
    if (isKeyword(name, 'my') || (name.type === 'WORD' && (peek(1).type === 'DOT' || peek(1).type === 'LBRACKET'))) {
      const path = postfix();
      if (path.type !== 'Field' && path.type !== 'Index') fail('expected a variable, a field or an item to change, like "shelf.books" or "grid[2]"', name);
      return { name: path.field, line: name.line, column: name.column, path };
    }
    if (name.type !== 'WORD') fail(`expected the name of a variable to change, found ${describe(name)}`, name);
    advance();
    return { name: name.value, line: name.line, column: name.column };
  }

  function expectKeyword(word, after) {
    if (!checkKeyword(word)) fail(`expected "${word}" after ${after}, found ${describe(peek())}`);
    advance();
  }

  // add, remove, replace, put, clear, reverse, sort, truncate
  function collectionStatements() {
    const token = peek();
    if (token.type !== 'KEYWORD') return null;
    switch (token.value) {
      case 'add': {
        advance();
        const value = expression();
        if (check('WORD') && (peek().value === 'behind' || (peek().value === 'ahead' && isKeyword(peek(1), 'of')))) {
          const near = advance().value;
          if (near === 'ahead') advance(); // of
          const reference = expression();
          expectKeyword('in', `"add … ${near === 'ahead' ? 'ahead of' : 'behind'} …"`);
          return { type: 'Add', value, near, reference, target: target(), at: null, ...at(token) };
        }
        expectKeyword('to', 'the value to add');
        const where = target();
        let position = null;
        if (checkKeyword('at')) {
          advance();
          position = expression();
        }
        return { type: 'Add', value, target: where, at: position, ...at(token) };
      }
      case 'remove': {
        advance();
        if (checkKeyword('pick')) {
          advance();
          const from = expression();
          let to = null;
          if (checkKeyword('to')) {
            advance();
            to = expression();
          }
          expectKeyword('of', 'the position');
          return { type: 'RemovePick', from, to, target: target(), ...at(token) };
        }
        const all = checkKeyword('all');
        if (all) advance();
        const value = expression();
        expectKeyword('from', 'the value to remove');
        return { type: 'Remove', value, all, target: target(), ...at(token) };
      }
      case 'replace': {
        advance();
        const all = checkKeyword('all');
        if (all) advance();
        const from = expression();
        expectKeyword('with', 'the value to replace');
        const to = expression();
        expectKeyword('in', 'the new value');
        return { type: 'Replace', from, to, all, target: target(), ...at(token) };
      }
      case 'put': {
        advance();
        const value = expression();
        expectKeyword('in', 'the value to put');
        if (checkKeyword('new')) return { type: 'FilePut', value, file: expression(), ...at(token) };
        const where = target();
        if (!checkKeyword('at')) {
          const file = where.path ?? { type: 'Variable', name: where.name, line: where.line, column: where.column };
          return { type: 'FilePut', value, file, ...at(token) };
        }
        expectKeyword('at', `"put … in ${where.name}"`);
        return { type: 'Put', value, target: where, key: expression(), ...at(token) };
      }
      case 'clear':
      case 'reverse':
        advance();
        return { type: token.value === 'clear' ? 'Clear' : 'Reverse', target: target(), ...at(token) };
      case 'sort': {
        advance();
        const where = target();
        let by = null;
        if (checkKeyword('by')) {
          advance();
          by = byPart();
        }
        const descending = checkKeyword('descending');
        if (descending) advance();
        return { type: 'Sort', target: where, by, descending, ...at(token) };
      }
      case 'truncate': {
        advance();
        const where = target();
        expectKeyword('to', `"truncate ${where.name}"`);
        return { type: 'Truncate', target: where, count: expression(), ...at(token) };
      }
      default:
        return null;
    }
  }

  // p.age = 31 / my age = 31 / p.owner has q / p.greet()
  function fieldStatement(token) {
    const target = postfix();
    if (check('EQUAL') || checkKeyword('has')) {
      const share = checkKeyword('has');
      advance();
      if (target.type !== 'Field') fail('only a field can be changed this way, like "p.age = 31"', token);
      if (isInstructionEnd(peek())) fail('expected a value after the field');
      return { type: 'FieldAssign', target, expression: expression(), share, ...at(token) };
    }
    if (target.type === 'MethodCall') {
      if (!isInstructionEnd(peek())) fail(`expected the end of the line after the call, found ${describe(peek())}`);
      return { type: 'CallStatement', call: target, ...at(token) };
    }
    fail(`expected "=" to change the field, or "(…)" to call a function, found ${describe(peek())}`);
  }

  /** (int or nothing): the items of an array (or the values of a map) that can be several types. */
  function unionInParentheses(what) {
    const open = advance(); // (
    const union = unionType(what);
    if (!match('RPAREN')) fail(`expected ")" to close the "(" opened at column ${open.column}, found ${describe(peek())}`);
    return union === 'anything' ? 'anything' : `(${union})`;
  }

  // "can be" anything | int or text or nothing (the members are kept as written; the checker puts them in order)
  function unionType(name) {
    if (check('WORD') && peek().value === 'anything') {
      advance();
      return 'anything';
    }
    const members = [];
    do {
      if (checkKeyword('nothing')) {
        advance();
        members.push('nothing');
      } else if (isTypeStart(peek())) {
        members.push(typeName());
      } else {
        fail(`expected a type or "nothing" after "${name} can be", like "${name} can be int or nothing", found ${describe(peek())}`);
      }
    } while (checkKeyword('or') && advance());
    if (members.length < 2) fail(`"can be" lists several types, like "${name} can be ${members[0]} or nothing"; for one type, write "${name} is ${members[0]}"`);
    return members.join(' or ');
  }

  /** After "by": a field (by age), a function or an action (by rule), or an action written here (by to_do with p: …). */
  function byPart() {
    if (checkKeyword('to_do')) {
      const token = peek();
      return { rule: primary(), line: token.line, column: token.column };
    }
    if (!check('WORD')) fail(`expected a field, a function or "to_do" after "by", found ${describe(peek())}`);
    const field = advance();
    return { name: field.value, line: field.line, column: field.column };
  }

  // when count changes do … end / every 1 seconds do … end
  function background() {
    const token = advance();
    if (token.value === 'when') {
      if (!check('WORD')) fail(`expected the name of a variable after "when", like "when count changes", found ${describe(peek())}`);
      const name = advance();
      if (checkKeyword('is')) fail(`"when ${name.value} is …" (events like clicks) comes with pages; for now, write "when ${name.value} changes"`);
      if (!(check('WORD') && peek().value === 'changes')) fail(`expected "changes" after "when ${name.value}", found ${describe(peek())}`);
      advance();
      const target = { type: 'Variable', name: name.value, ...at(name) };
      return { type: 'When', target, body: loopBody(token, `"when ${name.value} changes"`), ...at(token) };
    }
    if (isInstructionEnd(peek()) || checkKeyword('do')) fail('expected how often after "every", like "every 1 seconds"');
    const interval = expression();
    return { type: 'Every', interval, body: loopBody(token, '"every …"'), ...at(token) };
  }

  // bof … end: the header of the file
  function bofStatement() {
    const token = advance();
    if (current - 1 !== firstStatement()) fail('"bof" is the header of the file: it must be its very first instruction', token);
    const fields = [];
    const permissions = [];
    skipSeparators();
    while (!checkKeyword('end')) {
      if (check('EOF')) fail(`the "bof" opened at line ${token.line} has no "end"`);
      if (checkKeyword('authorize')) {
        permissions.push(...authorizeStatement().permissions);
      } else {
        if (!check('WORD') || peek(1).type !== 'EQUAL') fail(`inside "bof", write NAME = "…" (name, author, version, description) or "authorize …", found ${describe(peek())}`);
        const name = advance();
        advance(); // =
        if (isInstructionEnd(peek())) fail(`expected a value after "${name.value} ="`);
        fields.push({ name: name.value, value: expression(), ...at(name) });
      }
      if (!checkKeyword('end') && !match('NEWLINE', 'SEMICOLON')) fail(`expected the end of the line, found ${describe(peek())}`);
      skipSeparators();
    }
    advance(); // end
    return { type: 'Bof', fields, permissions, ...at(token) };
  }

  /** The position of the first token that is not a separator (where "bof" must be). */
  function firstStatement() {
    let i = 0;
    while (['NEWLINE', 'SEMICOLON'].includes(tokens[i].type)) i++;
    return i;
  }

  // authorize files, network / unauthorize files
  function authorizeStatement() {
    const token = advance();
    const permissions = [];
    do {
      if (!check('WORD')) fail(`expected what to ${token.value}: files, network or system, found ${describe(peek())}`);
      const p = advance();
      permissions.push({ name: p.value, ...at(p) });
    } while (match('COMMA'));
    return { type: 'Authorize', grant: token.value === 'authorize', permissions, ...at(token) };
  }

  // this is class / this is object / this is choice
  function thisStatement() {
    const token = advance(); // this
    if (!checkKeyword('is')) fail('expected "is" after "this", like "this is class Person with :"');
    advance();
    const kind = peek();
    if (isKeyword(kind, 'choice')) return choiceDefinition(token);
    if (isKeyword(kind, 'ability')) return abilityDefinition(token);
    if (!isKeyword(kind, 'class') && !isKeyword(kind, 'object')) {
      fail(`expected "class", "object" or "choice" after "this is", found ${describe(kind)}`, kind);
    }
    advance();
    if (!check('WORD')) fail(`expected the name of the ${kind.value}, found ${describe(peek())}`);
    const name = advance();
    if (kind.value === 'class' && !/^[A-Z]/.test(name.value)) fail(`a class name starts with a capital letter, like "${name.value[0].toUpperCase()}${name.value.slice(1)}"`, name);
    let parent = null;
    if (checkKeyword('from')) {
      if (kind.value === 'object') fail('a unique object cannot come from a class yet');
      advance();
      if (!check('WORD')) fail(`expected the name of a class after "from", found ${describe(peek())}`);
      const p = advance();
      parent = { name: p.value, line: p.line, column: p.column };
    }
    const abilities = [];
    if (checkKeyword('can')) {
      advance();
      do {
        if (!check('WORD')) fail(`expected the name of an ability after "can", found ${describe(peek())}`);
        const a = advance();
        abilities.push({ name: a.value, line: a.line, column: a.column });
      } while (match('COMMA'));
    }
    expectKeyword('with', `"this is ${kind.value} ${name.value}"`);
    if (!match('COLON')) fail(`expected ":" after "with", found ${describe(peek())}`);
    const closer = kind.value === 'class' ? 'close_class' : 'close_object';

    const fields = [];
    const methods = [];
    while (true) {
      while (match('NEWLINE', 'SEMICOLON', 'COMMA'));
      if (checkKeyword(closer)) {
        advance();
        break;
      }
      if (check('EOF')) fail(`the ${kind.value} "${name.value}" (line ${token.line}) has no "${closer}"`);
      let visibility = 'public';
      if (checkKeyword('private') || checkKeyword('readonly') || checkKeyword('public')) visibility = advance().value;
      if (checkKeyword('define')) {
        const method = defineStatement();
        if (visibility === 'readonly') fail('"readonly" is for fields; a function can be "private"', method);
        method.visibility = visibility;
        methods.push(method);
        continue;
      }
      if (!check('WORD')) fail(`expected a field ("name is text") or a function ("define …") in the ${kind.value}, found ${describe(peek())}`);
      const fieldName = advance();
      let varType;
      if (checkKeyword('can') && peek(1).type === 'WORD' && peek(1).value === 'be') {
        // boss can be Person or nothing
        advance();
        advance();
        varType = unionType(fieldName.value);
      } else {
        if (!checkKeyword('is')) fail(`expected "is" and a type after "${fieldName.value}", like "${fieldName.value} is text"`);
        advance();
        if (!isTypeStart(peek())) fail(`expected the type of "${fieldName.value}", found ${describe(peek())}`);
        varType = typeName();
      }
      let defaultValue = null;
      if (match('EQUAL')) defaultValue = expression();
      fields.push({ name: fieldName.value, varType, defaultValue, visibility, line: fieldName.line, column: fieldName.column });
      if (!check('COMMA') && !check('NEWLINE') && !check('SEMICOLON') && !check('EOF') && !checkKeyword(closer)) {
        fail(`expected "," or a new line after the field "${fieldName.value}", found ${describe(peek())}`);
      }
    }
    return { type: 'ClassDef', kind: kind.value, name: name.value, parent, abilities, fields, methods, ...at(token) };
  }

  // this is ability Printable with : define print … close_ability
  function abilityDefinition(token) {
    advance(); // ability
    if (!check('WORD') || !/^[A-Z]/.test(peek().value)) fail(`expected the name of the ability, with a capital letter, found ${describe(peek())}`);
    const name = advance();
    expectKeyword('with', `"this is ability ${name.value}"`);
    if (!match('COLON')) fail(`expected ":" after "with", found ${describe(peek())}`);
    const methods = [];
    while (true) {
      while (match('NEWLINE', 'SEMICOLON', 'COMMA'));
      if (checkKeyword('close_ability')) {
        advance();
        break;
      }
      if (check('EOF')) fail(`the ability "${name.value}" (line ${token.line}) has no "close_ability"`);
      if (!checkKeyword('define')) fail(`an ability lists functions without their body, like "define print", found ${describe(peek())}`);
      const define = advance();
      if (!check('WORD')) fail(`expected the name of a function after "define", found ${describe(peek())}`);
      const m = advance();
      const params = [];
      if (checkKeyword('with')) {
        advance();
        do {
          if (!check('WORD')) fail(`expected the name of a parameter, found ${describe(peek())}`);
          params.push(advance().value);
        } while (match('COMMA'));
      }
      if (checkKeyword('to_do') || check('COLON')) fail(`in an ability, "${m.value}" has no body: each class that "can ${name.value}" writes its own`);
      methods.push({ name: m.value, params, line: define.line, column: define.column });
    }
    return { type: 'AbilityDef', name: name.value, methods, ...at(token) };
  }

  // this is choice Size between: small, medium, large   (or a list on several lines, then close_choice)
  function choiceDefinition(token) {
    advance(); // choice
    if (!check('WORD')) fail(`expected the name of the choice, found ${describe(peek())}`);
    const name = advance();
    if (!/^[A-Z]/.test(name.value)) fail(`a choice name starts with a capital letter, like "${name.value[0].toUpperCase()}${name.value.slice(1)}"`, name);
    expectKeyword('between', `"this is choice ${name.value}"`);
    if (!match('COLON')) fail(`expected ":" after "between", found ${describe(peek())}`);
    const values = [];
    const multiline = check('NEWLINE');
    while (true) {
      if (multiline) while (match('NEWLINE', 'COMMA'));
      if (multiline && checkKeyword('close_choice')) {
        advance();
        break;
      }
      if (!check('WORD')) fail(`expected the name of a choice, found ${describe(peek())}`);
      const value = advance();
      if (values.includes(value.value)) fail(`"${value.value}" appears twice in the choice "${name.value}"`, value);
      values.push(value.value);
      if (match('COMMA')) continue;
      if (!multiline) break;
      if (!check('NEWLINE') && !checkKeyword('close_choice')) fail(`expected "," between two choices, found ${describe(peek())}`);
    }
    return { type: 'ChoiceDef', name: name.value, values, ...at(token) };
  }

  // if = "if" expression ":" statement  |  "if" expression "do" block { "but" "if" … } [ "else" "do" block ] "end"
  // A one-line "if …:" stands alone (v1.5): it has no "but if" or "else", so an "else" on the next line
  // belongs to the block around it.
  function ifStatement() {
    const ifToken = advance();
    const branches = [];
    let elseBody = null;

    function body(label) {
      if (check('COLON')) fail(`this "if" uses "do … end": write "${label === 'else' ? 'else do' : `${label} … do`}" here too`);
      if (!checkKeyword('do')) fail(`expected "do" after the condition of the "${label}", found ${describe(peek())}`);
      advance();
      return block(['end', 'else', 'but'], ifToken);
    }

    function condition(keywordToken, label) {
      if (isInstructionEnd(peek()) || checkKeyword('do') || check('COLON')) fail(`expected a condition after "${label}"`);
      const expr = expression();
      if (check('QUESTION')) {
        fail(`no "?" in an "${label}": write "${label} … do", as you would write it in a sentence`);
      }
      return expr;
    }

    const first = condition(ifToken, 'if');
    if (check('COLON')) {
      branches.push({ condition: first, body: [colonStatement()], ...at(ifToken) });
      const node = { type: 'If', branches, elseBody, ...at(ifToken) };
      oneLineIfs.add(node);
      return node;
    }
    if (!checkKeyword('do')) fail(`expected "do" or ":" after the condition of the "if", found ${describe(peek())}`);
    branches.push({ condition: first, body: body('if'), ...at(ifToken) });

    while (checkKeyword('but')) {
      const butToken = advance();
      if (elseBody) fail('"but if" cannot come after "else": "else" is always the last case', butToken);
      if (!checkKeyword('if')) fail(`expected "if" after "but", found ${describe(peek())}`);
      advance();
      const expr = condition(butToken, 'but if');
      branches.push({ condition: expr, body: body('but if'), ...at(butToken) });
    }

    if (checkKeyword('else')) {
      advance();
      elseBody = body('else');
      if (checkKeyword('else')) fail('an "if" can only have one "else"');
      if (checkKeyword('but')) fail('"but if" cannot come after "else": "else" is always the last case');
    }

    if (!checkKeyword('end')) fail(`the "if" opened at line ${ifToken.line} has no "end"`);
    advance();
    return { type: 'If', branches, elseBody, ...at(ifToken) };
  }

  // try_it = "try_it" body [ "if_wrong" [ "with" NAME ] body ] [ "if_good" body ] [ "anyway" body ]
  function tryStatement() {
    const tryToken = advance();
    const parts = ['if_wrong', 'if_good', 'anyway'];
    let form = null;

    function body(label) {
      if (check('COLON')) {
        if (form === 'block') fail(`this "try_it" uses "do … end": write "${label} do" here too, or use ":" everywhere`);
        form = 'colon';
        return [colonStatement()];
      }
      if (checkKeyword('do')) {
        if (form === 'colon') fail(`this "try_it" uses ":": write "${label}:" here too, or use "do … end" everywhere`);
        form = 'block';
        advance();
        return block(['end', ...parts], tryToken);
      }
      fail(`expected "do" or ":" after "${label}", found ${describe(peek())}`);
    }

    function nextPartOnNextLine() {
      if (form !== 'colon') return;
      let k = 0;
      while (peek(k).type === 'NEWLINE') k++;
      if (peek(k).type === 'KEYWORD' && parts.includes(peek(k).value)) for (; k > 0; k--) advance();
    }

    const node = { type: 'TryIt', body: body('try_it'), problem: null, wrongBody: null, goodBody: null, anywayBody: null, ...at(tryToken) };
    nextPartOnNextLine();
    let reached = 0; // parts must come in order: if_wrong, if_good, anyway
    while (peek().type === 'KEYWORD' && parts.includes(peek().value)) {
      const partToken = advance();
      const position = parts.indexOf(partToken.value);
      if (position < reached) {
        fail(`"${partToken.value}" comes before "${parts[reached - 1]}": the order is try_it, if_wrong, if_good, anyway`, partToken);
      }
      reached = position + 1;
      if (partToken.value === 'if_wrong') {
        if (checkKeyword('with')) {
          advance();
          if (!check('WORD')) fail(`expected a name after "if_wrong with", like "if_wrong with problem", found ${describe(peek())}`);
          const name = advance();
          node.problem = { name: name.value, line: name.line, column: name.column };
        }
        node.wrongBody = body('if_wrong');
      } else if (partToken.value === 'if_good') {
        node.goodBody = body('if_good');
      } else {
        node.anywayBody = body('anyway');
      }
      nextPartOnNextLine();
    }
    if (form === 'block') {
      if (!checkKeyword('end')) fail(`the "try_it" opened at line ${tryToken.line} has no "end"`);
      advance();
    }
    return node;
  }

  // repeat = "repeat" expression "times" body  |  "repeat" "until" expression body
  function repeatStatement() {
    const token = advance();
    if (checkKeyword('until')) {
      advance();
      if (isInstructionEnd(peek()) || checkKeyword('do') || check('COLON')) fail('expected a condition after "repeat until"');
      const condition = expression();
      return { type: 'While', until: true, condition, body: loopBody(token, 'the condition of "repeat until"'), ...at(token) };
    }
    if (isInstructionEnd(peek()) || checkKeyword('times')) fail('expected how many times after "repeat", like "repeat 3 times"');
    const count = expression();
    if (!checkKeyword('times')) fail(`expected "times" after the number of repetitions, found ${describe(peek())}`);
    advance();
    return { type: 'Repeat', count, body: loopBody(token, '"times"'), ...at(token) };
  }

  // while = "while" expression body
  function whileStatement() {
    const token = advance();
    if (isInstructionEnd(peek()) || checkKeyword('do') || check('COLON')) fail('expected a condition after "while"');
    const condition = expression();
    return { type: 'While', until: false, condition, body: loopBody(token, 'the condition of the "while"'), ...at(token) };
  }

  // for_each = "for_each" NAME "in" expression "to" expression [ "step" expression ] body
  function forEachStatement() {
    const token = advance();
    if (!check('WORD')) fail(`expected a name after "for_each", like "for_each i in 1 to 10", found ${describe(peek())}`);
    const name = advance();
    if (!checkKeyword('in')) fail(`expected "in" after "for_each ${name.value}", found ${describe(peek())}`);
    advance();
    const from = expression();
    if (!checkKeyword('to')) {
      // for_each x in tab: go through the items of an array (or the letters of a text)
      return { type: 'ForEachItem', name: name.value, nameLine: name.line, nameColumn: name.column, collection: from,
        body: loopBody(token, 'the list of the "for_each"'), ...at(token) };
    }
    advance();
    const to = expression();
    let step = null;
    if (checkKeyword('step')) {
      advance();
      step = expression();
    }
    return { type: 'ForEach', name: name.value, nameLine: name.line, nameColumn: name.column, from, to, step,
      body: loopBody(token, 'the range of the "for_each"'), ...at(token) };
  }

  // define = "define" NAME [ "with" param { "," param } ] ( "to_do" block "end" | ":" statement )
  function defineStatement() {
    const token = advance();
    if (!check('WORD')) {
      if (peek().type === 'KEYWORD' || peek().type === 'TYPE') fail(`"${peek().value}" is a reserved word, it cannot be a function name`);
      fail(`expected the name of the function after "define", found ${describe(peek())}`);
    }
    const name = advance();
    const params = [];
    if (checkKeyword('with')) {
      advance();
      do {
        const byRef = match('AMP');
        if (!check('WORD')) fail(`expected the name of a parameter, found ${describe(peek())}`);
        const param = advance();
        // a parameter can say its type, like a declaration: names is array of text = [] (v1.6)
        let varType = null;
        if (checkKeyword('is')) {
          advance();
          if (!isTypeStart(peek())) fail(`expected the type of "${param.value}" after "is", found ${describe(peek())}`);
          varType = typeName();
        }
        let defaultValue = null;
        if (match('EQUAL')) {
          if (check('COMMA') || checkKeyword('to_do') || check('COLON')) fail(`expected a default value after "${param.value} ="`);
          defaultValue = expression();
        }
        params.push({ name: param.value, byRef, defaultValue, ...at(param), ...(varType ? { varType } : {}) });
      } while (match('COMMA'));
    }
    // what the function gives (v1.5): define parse gives Node to_do …, define bounds gives int, int: …
    let gives = null;
    if (check('WORD') && peek().value === 'gives') {
      advance();
      gives = [];
      do {
        if (!isTypeStart(peek()) && !checkKeyword('nothing')) fail(`expected a type after "gives", like "gives int", found ${describe(peek())}`);
        let type = checkKeyword('nothing') ? advance().value : typeName();
        while (checkKeyword('or')) {
          advance();
          if (!isTypeStart(peek()) && !checkKeyword('nothing')) fail(`expected a type after "or", found ${describe(peek())}`);
          type += ` or ${checkKeyword('nothing') ? advance().value : typeName()}`;
        }
        gives.push(type);
      } while (match('COMMA'));
    }
    let body;
    if (check('COLON')) {
      body = [colonStatement()];
    } else if (checkKeyword('to_do')) {
      advance();
      body = block(['end'], token);
      advance(); // end
    } else if (checkKeyword('do')) {
      fail('a function is written with "to_do": define … to_do … end (or ":" for one line)');
    } else {
      fail(`expected "with", "to_do" or ":" after "define ${name.value}", found ${describe(peek())}`);
    }
    return { type: 'Define', name: name.value, params, body, ...at(token), nameLine: name.line, nameColumn: name.column, ...(gives ? { gives } : {}) };
  }

  // call = NAME "(" [ argument { "," argument } ] ")"
  function call() {
    const name = advance();
    return { type: 'Call', name: name.value, args: argumentList(name), ...at(name) };
  }

  /** "(" [ argument { "," argument } ] ")" */
  function argumentList(name) {
    const open = advance(); // (
    const args = [];
    if (!check('RPAREN')) {
      do {
        if (check('AMP')) {
          const amp = advance();
          if (!check('WORD')) fail('"&" goes before the name of a variable, like "&score"');
          const variable = advance();
          args.push({ name: null, byRef: true, value: { type: 'Variable', name: variable.value, ...at(variable) }, ...at(amp) });
        } else if (check('WORD') && peek(1).type === 'COLON') {
          const argName = advance();
          advance(); // :
          args.push({ name: argName.value, byRef: false, value: expression(), ...at(argName) });
        } else {
          const start = peek();
          args.push({ name: null, byRef: false, value: expression(), ...at(start) });
        }
      } while (match('COMMA'));
    }
    if (!match('RPAREN')) fail(`expected ")" to close the call of "${name.value}" opened at column ${open.column}, found ${describe(peek())}`);
    return args;
  }

  // depending_on = "depending_on" expression "do" { branch } [ otherwise ] "end"
  function dependingOnStatement() {
    const token = advance();
    if (isInstructionEnd(peek()) || checkKeyword('do')) fail('expected a value to look at after "depending_on"');
    const subject = expression();
    if (!checkKeyword('do')) fail(`expected "do" after "depending_on …", found ${describe(peek())}`);
    advance();

    // After the ":" of a branch: one instruction on the same line, or a block on the next lines.
    function branchBody() {
      if (!check('COLON')) fail(`expected ":" after the values of the branch, found ${describe(peek())}`);
      advance();
      if (check('NEWLINE')) return block(['is', 'otherwise', 'end'], token);
      if (check('EOF')) fail(`the "depending_on" opened at line ${token.line} has no "end"`);
      const single = statement();
      return [single];
    }

    const branches = [];
    let otherwiseBody = null;
    while (true) {
      skipSeparators();
      if (checkKeyword('end')) break;
      if (check('EOF')) fail(`the "depending_on" opened at line ${token.line} has no "end"`);
      if (checkKeyword('is')) {
        const isToken = advance();
        if (otherwiseBody) fail('"is" cannot come after "otherwise": "otherwise" is always the last case', isToken);
        const choices = [];
        do {
          if (check('COLON')) fail('expected a value after "is"');
          const value = expression();
          if (checkKeyword('to')) {
            advance();
            choices.push({ from: value, to: expression() });
          } else {
            choices.push({ value });
          }
        } while (match('COMMA'));
        branches.push({ choices, body: branchBody(), ...at(isToken) });
        continue;
      }
      if (checkKeyword('otherwise')) {
        const otherwiseToken = advance();
        if (otherwiseBody) fail('a "depending_on" can only have one "otherwise"', otherwiseToken);
        otherwiseBody = branchBody();
        continue;
      }
      fail(`expected "is", "otherwise" or "end" in the "depending_on", found ${describe(peek())}`);
    }
    advance(); // end
    if (branches.length === 0) fail('a "depending_on" needs at least one "is" branch', token);
    return { type: 'DependingOn', subject, branches, otherwiseBody, ...at(token) };
  }

  // ---------- expressions ----------

  // expression = or { "|" step }: "x | step" is "step of x".
  function expression() {
    let left = or();
    while (check('PIPE')) {
      const pipe = advance();
      const step = peek();
      if (checkKeyword('all')) {
        advance();
        if (!checkKeyword('where')) fail('expected "where" after "| all", like "| all where it > 10"');
        advance();
        left = { type: 'Library', name: 'all', arg: left, count: null, where: or(), ...at(step) };
        continue;
      }
      if (step.type === 'WORD' && LIBRARY.has(step.value)) {
        advance();
        let count = null;
        if (COUNTABLE.has(step.value) && !isInstructionEnd(peek()) && !check('PIPE') && !checkKeyword('where') && !checkKeyword('by')
          && !check('RPAREN') && !checkKeyword('do') && !check('COLON') && !check('RBRACKET')) {
          count = additive(); // a calculation: first n - 1 (v1.6)
        }
        let where = null;
        if (checkKeyword('where')) {
          if (!WITH_WHERE.has(step.value) || count) fail(`"${step.value}" cannot be followed by "where" here`);
          advance();
          where = or();
        }
        let by = null;
        if (checkKeyword('by') && ['sorted', 'top', 'bottom'].includes(step.value)) {
          advance();
          by = byPart();
        }
        left = { type: 'Library', name: step.value, arg: left, count, where, by, ...at(step) };
        continue;
      }
      if (step.type === 'WORD') {
        advance();
        left = { type: 'Call', name: step.value, args: [{ name: null, byRef: false, value: left, ...at(step) }], ...at(step) };
        continue;
      }
      fail(`expected a step after "|", like "sorted", "first 3" or a function name, found ${describe(step)}`, pipe);
    }
    return left;
  }

  function or() {
    let left = and();
    while (checkKeyword('or')) {
      const op = advance();
      const right = operandAfter(op, and);
      left = { type: 'Binary', operator: 'or', left, right, ...at(op) };
    }
    return left;
  }

  function and() {
    let left = not();
    while (checkKeyword('and')) {
      const op = advance();
      const right = operandAfter(op, not);
      left = { type: 'Binary', operator: 'and', left, right, ...at(op) };
    }
    return left;
  }

  function not() {
    if (checkKeyword('not')) {
      const op = advance();
      const operand = operandAfter(op, not);
      return { type: 'Unary', operator: 'not', operand, ...at(op) };
    }
    return equality();
  }

  function equality() {
    const left = comparison();
    if (peek().type in EQUALITIES) {
      const op = advance();
      const right = operandAfter(op, comparison);
      if (peek().type in EQUALITIES) {
        fail(`compare two values at a time: use "and" to chain comparisons`);
      }
      return { type: 'Binary', operator: EQUALITIES[op.type], left, right, ...at(op) };
    }
    return left;
  }

  // conversion = additive { "as" type }
  // After a conversion, the calculation can go on: "x as int + 1" is "(x as int) + 1".
  function conversion() {
    let node = additive();
    while (checkKeyword('as')) {
      if (peek(1).type === 'WORD' && peek(1).value === 'table') break; // show … as table
      const op = advance();
      if (check('WORD') && (peek().value === 'hex' || peek().value === 'binary')) {
        node = { type: 'As', value: node, targetType: advance().value, ...at(op) };
        continue;
      }
      if (!isTypeStart(peek())) fail(`expected a type after "as", like "as int" or "as text", found ${describe(peek())}`);
      node = { type: 'As', value: node, targetType: typeName(), ...at(op) };
      while (check('STAR') || check('SLASH') || checkKeyword('mod')) {
        const operator = advance();
        node = { type: 'Binary', operator: operator.value, left: node, right: operandAfter(operator, unary), ...at(operator) };
      }
      while (match('PLUS', 'MINUS')) {
        const operator = previous();
        node = { type: 'Binary', operator: operator.value, left: node, right: operandAfter(operator, term), ...at(operator) };
      }
    }
    return node;
  }

  function comparison() {
    const left = conversion();
    if (checkKeyword('is') && peek(1).type === 'WORD' && (peek(1).value === 'before' || peek(1).value === 'after')) {
      const op = advance();
      const word = advance().value;
      const right = operandAfter(op, conversion);
      return { type: 'Binary', operator: word === 'before' ? '<' : '>', left, right, ...at(op) };
    }
    if (checkKeyword('contains') || checkKeyword('starts_with') || checkKeyword('ends_with') || checkKeyword('matches')) {
      const op = advance();
      const right = operandAfter(op, conversion);
      return { type: 'Binary', operator: op.value, left, right, ...at(op) };
    }
    if (checkKeyword('is') && isKeyword(peek(1), 'empty')) {
      const op = advance();
      advance(); // empty
      return { type: 'Unary', operator: 'empty', operand: left, ...at(op) };
    }
    // c is a letter, c is a digit (v1.6)
    if (checkKeyword('is') && peek(1).type === 'WORD' && (peek(1).value === 'a' || peek(1).value === 'an')
      && ((peek(2).type === 'TYPE' && peek(2).value === 'letter') || (peek(2).type === 'WORD' && peek(2).value === 'digit'))) {
      const op = advance();
      advance(); // a
      const test = advance().value;
      return { type: 'TextTest', operand: left, test, ...at(op) };
    }
    if (checkKeyword('is') && (peek(1).type === 'TYPE' || isKeyword(peek(1), 'nothing') || (peek(1).type === 'WORD' && /^[A-Z]/.test(peek(1).value)))) {
      const op = advance();
      const testType = checkKeyword('nothing') ? (advance(), 'nothing') : typeName();
      return { type: 'TypeTest', operand: left, testType, ...at(op) };
    }
    if (checkKeyword('is') && peek(1).type === 'WORD' && peek(1).value === 'linked') {
      const op = advance();
      advance(); // linked
      let to = null;
      if (checkKeyword('to')) {
        advance();
        if (!check('WORD')) fail(`expected the name of a variable after "linked to", found ${describe(peek())}`);
        const t = advance();
        to = { type: 'Variable', name: t.value, ...at(t) };
      }
      return { type: 'LinkTest', operand: left, to, ...at(op) };
    }
    if (checkKeyword('can') && peek(1).type === 'WORD' && /^[A-Z]/.test(peek(1).value)) {
      const op = advance();
      const a = advance();
      return { type: 'AbilityTest', operand: left, ability: a.value, ...at(op) };
    }
    if (checkKeyword('is') && peek(1).type === 'WORD' && peek(1).value === 'done') {
      const op = advance();
      advance(); // done
      return { type: 'TaskDone', operand: left, ...at(op) };
    }
    if (checkKeyword('exists')) {
      const op = advance();
      return { type: 'Exists', operand: left, ...at(op) };
    }
    if (peek().type in COMPARISONS) {
      const op = advance();
      const right = operandAfter(op, conversion);
      if (peek().type in COMPARISONS) {
        fail(`compare two values at a time: write "a < b and b < c" instead of "a < b < c"`);
      }
      return { type: 'Binary', operator: COMPARISONS[op.type], left, right, ...at(op) };
    }
    return left;
  }

  function additive() {
    let left = term();
    while (match('PLUS', 'MINUS')) {
      const op = previous();
      const right = operandAfter(op, term);
      left = { type: 'Binary', operator: op.value, left, right, ...at(op) };
    }
    return left;
  }

  function term() {
    let left = unary();
    while (check('STAR') || check('SLASH') || checkKeyword('mod')) {
      const op = advance();
      const right = operandAfter(op, unary);
      left = { type: 'Binary', operator: op.value, left, right, ...at(op) };
    }
    return left;
  }

  function unary() {
    if (match('AT')) {
      const op = previous();
      return { type: 'Unary', operator: '@', operand: operandAfter(op, unary), ...at(op) };
    }
    if (match('MINUS')) {
      const op = previous();
      const operand = operandAfter(op, unary);
      return { type: 'Unary', operator: '-', operand, ...at(op) };
    }
    return power();
  }

  function power() {
    const base = postfix();
    if (match('CARET')) {
      const op = previous();
      const exponent = operandAfter(op, unary);
      return { type: 'Binary', operator: '^', left: base, right: exponent, ...at(op) };
    }
    return base;
  }

  // postfix = primary { "[" expression [ "to" expression ] "]" }
  function postfix() {
    let node = primary();
    while (check('LBRACKET')) {
      const open = advance();
      if (check('RBRACKET')) fail('expected a position between "[" and "]"');
      const from = expression();
      let to = null;
      if (checkKeyword('to')) {
        advance();
        to = expression();
      }
      if (!match('RBRACKET')) fail(`expected "]" to close the "[" opened at column ${open.column}, found ${describe(peek())}`);
      node = { type: 'Index', collection: node, from, to, ...at(open) };
    }
    while (check('DOT') || check('LBRACKET')) {
      if (check('LBRACKET')) {
        const open = advance();
        const from = expression();
        let to = null;
        if (checkKeyword('to')) {
          advance();
          to = expression();
        }
        if (!match('RBRACKET')) fail(`expected "]" to close the "[" opened at column ${open.column}, found ${describe(peek())}`);
        node = { type: 'Index', collection: node, from, to, ...at(open) };
        continue;
      }
      advance(); // .
      if (!check('WORD') && !check('KEYWORD') && !check('TYPE')) fail(`expected the name of a field or a function after ".", found ${describe(peek())}`);
      const name = advance();
      if (check('LPAREN')) {
        node = { type: 'MethodCall', object: node, name: name.value, args: argumentList(name), ...at(name) };
      } else {
        node = { type: 'Field', object: node, field: name.value, ...at(name) };
      }
    }
    // 5! : the factorial
    while (check('BANG')) {
      const bang = advance();
      node = { type: 'Factorial', operand: node, ...at(bang) };
    }
    // 3 days, n hours: a duration
    if (check('WORD') && peek().value in UNITS && peek(1).type !== 'LPAREN') {
      const unit = advance();
      node = { type: 'Duration', amount: node, unit: UNITS[unit.value], unitName: unit.value, ...at(unit) };
    }
    return node;
  }

  /** LIBRARY [ count ] "of" ... : tries to read "first 3 of", and gives up (returns null) if it is not that. */
  function library() {
    const token = peek();
    if (token.type !== 'WORD' || !LIBRARY.has(token.value)) return null;
    const start = current;
    advance();
    let count = null;
    if (!checkKeyword('of')) {
      if (!COUNTABLE.has(token.value) || isInstructionEnd(peek())) {
        current = start;
        return null;
      }
      try {
        count = additive(); // the number can be a calculation: first (size of t) - 1 of t (v1.6)
      } catch {
        current = start;
        return null;
      }
      if (!checkKeyword('of')) {
        current = start;
        return null;
      }
    }
    advance(); // of
    if (token.value === 'position' || token.value === 'next' || token.value === 'previous') {
      const value = or();
      expectKeyword('in', `"${token.value} of …"`);
      return { type: 'Library', name: token.value, value, arg: unary(), count: null, where: null, ...at(token) };
    }
    if (token.value === 'rounded') {
      const arg = unary();
      let digits = null;
      if (checkKeyword('to')) {
        advance();
        digits = unary();
      }
      return { type: 'Library', name: 'rounded', arg, digits, count: null, where: null, ...at(token) };
    }
    const arg = unary();
    let where = null;
    if (checkKeyword('where')) {
      if (!WITH_WHERE.has(token.value) || count) fail(`"${count ? `${token.value} …` : token.value} of" cannot be followed by "where"`);
      advance();
      where = or();
    }
    let by = null;
    if (checkKeyword('by') && ['sorted', 'top', 'bottom'].includes(token.value)) {
      advance();
      by = byPart();
    }
    return { type: 'Library', name: token.value, arg, count, where, by, ...at(token) };
  }

  function primary() {
    const lib = library();
    if (lib) return lib;

    if (check('WORD') && peek().value === 'random' && !isInstructionEnd(peek(1)) && peek(1).type !== 'EQUAL' && !isKeyword(peek(1), 'of')) {
      const token = advance();
      if (peek().type === 'TYPE' && peek().value === 'decimal') {
        advance();
        return { type: 'RandomDecimal', ...at(token) };
      }
      const from = additive();
      expectKeyword('to', '"random …", like "random 1 to 6"');
      return { type: 'RandomBetween', from, to: additive(), ...at(token) };
    }
    if (checkKeyword('ask')) {
      const token = advance();
      let prompt;
      if (match('LPAREN')) {
        prompt = check('RPAREN') ? { type: 'Text', parts: [''], ...at(token) } : expression();
        if (!match('RPAREN')) fail(`expected ")" after the question of "ask", found ${describe(peek())}`);
      } else {
        prompt = unary();
      }
      return { type: 'Ask', prompt, ...at(token) };
    }

    if (check('LBRACKET')) {
      const open = advance();
      const items = [];
      // an array can go on several lines (v1.5): the line breaks inside [ ] mean nothing
      const lines = () => { while (check('NEWLINE')) advance(); };
      lines();
      if (!check('RBRACKET')) {
        do { lines(); items.push(expression()); lines(); } while (match('COMMA'));
      }
      if (!match('RBRACKET')) fail(`expected "]" to close the array opened at column ${open.column}, found ${describe(peek())}`);
      return { type: 'ArrayLiteral', items, ...at(open) };
    }
    if (check('LBRACE')) {
      const open = advance();
      const entries = [];
      const lines = () => { while (check('NEWLINE')) advance(); };
      lines();
      if (!check('RBRACE')) {
        do {
          lines();
          const key = expression();
          if (!match('COLON')) fail(`expected ":" between a key and its value, found ${describe(peek())}`);
          entries.push({ key, value: expression() });
          lines();
        } while (match('COMMA'));
      }
      if (!match('RBRACE')) fail(`expected "}" to close the map opened at column ${open.column}, found ${describe(peek())}`);
      return { type: 'MapLiteral', entries, ...at(open) };
    }
    if (checkKeyword('when') || checkKeyword('every')) return background();
    if (checkKeyword('nothing')) {
      const token = advance();
      return { type: 'Nothing', ...at(token) };
    }
    if (checkKeyword('in_background')) {
      const token = advance();
      if (isInstructionEnd(peek())) fail('expected an action after "in_background", like "in_background to_do … end"');
      return { type: 'Task', action: unary(), ...at(token) };
    }
    if (checkKeyword('wait') && peek(1).type === 'WORD' && peek(1).value === 'for') {
      const token = advance();
      advance(); // for
      if (isInstructionEnd(peek())) fail('expected a task after "wait for"');
      return { type: 'WaitFor', task: unary(), ...at(token) };
    }
    if (checkKeyword('each')) {
      const token = advance();
      if (!check('WORD')) fail(`expected a name for each item after "each", like "each x of tab becomes x * 2", found ${describe(peek())}`);
      const name = advance();
      expectKeyword('of', `"each ${name.value}"`);
      const collection = unary();
      if (!(check('WORD') && peek().value === 'becomes')) fail(`expected "becomes" after "each ${name.value} of …", like "each x of tab becomes x * 2", found ${describe(peek())}`);
      advance();
      if (isInstructionEnd(peek())) fail(`expected what each item becomes, after "becomes"`);
      return { type: 'Each', name: name.value, nameLine: name.line, nameColumn: name.column, collection, body: or(), ...at(token) };
    }
    if (checkKeyword('safe')) {
      const token = advance();
      if (isInstructionEnd(peek())) fail('expected a value after "safe", like "safe pick 9 of tab"');
      return { type: 'Safe', expression: conversion(), ...at(token) };
    }
    if (checkKeyword('read') || checkKeyword('get')) {
      const token = advance();
      if (isInstructionEnd(peek())) fail(token.value === 'read' ? 'expected a file after "read", like "read notes"' : 'expected an address after "get", like get "https://example.com"');
      const arg = unary();
      return token.value === 'read' ? { type: 'Read', file: arg, ...at(token) } : { type: 'Get', url: arg, ...at(token) };
    }
    if (match('DOLLAR')) {
      const token = previous();
      return { type: 'System', name: token.value, ...at(token) };
    }
    if (checkKeyword('all') && peek(1).type === 'WORD' && ['files', 'folders', 'keys'].includes(peek(1).value) && peek(2).type === 'WORD' && peek(2).value === 'under') {
      const token = advance();
      const what = advance().value;
      advance(); // under
      return { type: 'Under', what, arg: unary(), ...at(token) };
    }
    if (check('WORD') && peek().value === 'folder' && peek(1).type === 'WORD' && peek(1).value === 'above') {
      const token = advance();
      advance(); // above
      return { type: 'Above', arg: unary(), ...at(token) };
    }
    if (checkKeyword('all')) {
      const token = advance();
      expectKeyword('of', '"all"');
      const arg = unary();
      expectKeyword('where', '"all of …" (like "all of tab where it > 10")');
      return { type: 'Library', name: 'all', arg, count: null, where: or(), ...at(token) };
    }
    if (checkKeyword('pick')) {
      const token = advance();
      const from = expression();
      let to = null;
      if (checkKeyword('to')) {
        advance();
        to = expression();
      }
      expectKeyword('of', 'the position');
      return { type: 'Index', collection: unary(), from, to, ...at(token) };
    }
    if (checkKeyword('cut')) {
      const token = advance();
      expectKeyword('pick', '"cut"');
      const from = expression();
      let to = null;
      if (checkKeyword('to')) {
        advance();
        to = expression();
      }
      expectKeyword('of', 'the position');
      return { type: 'Cut', target: target(), from, to, ...at(token) };
    }
    if (checkKeyword('join')) {
      const token = advance();
      const array = unary();
      expectKeyword('with', 'the array to join');
      return { type: 'Join', array, separator: unary(), ...at(token) };
    }
    if (checkKeyword('split')) {
      const token = advance();
      const text = unary();
      expectKeyword('by', 'the text to split');
      return { type: 'Split', text, separator: unary(), ...at(token) };
    }

    if (match('NUMBER')) {
      const token = previous();
      return { type: 'Number', value: Number(token.value), isDecimal: token.value.includes('.'), raw: token.value, ...at(token) };
    }
    if (match('PERCENT')) {
      const token = previous();
      return { type: 'Percent', value: Number(token.value) / 100, raw: token.value, ...at(token) };
    }
    if (match('TEXT')) {
      const token = previous();
      const parts = token.parts.map((part) =>
        part.kind === 'text' ? part.value : createParser(part.tokens).interpolation(),
      );
      return { type: 'Text', parts, ...at(token) };
    }
    if (match('LETTER')) {
      const token = previous();
      return { type: 'Letter', value: token.value, ...at(token) };
    }
    if (checkKeyword('true') || checkKeyword('false')) {
      const token = advance();
      return { type: 'Boolean', value: token.value === 'true', ...at(token) };
    }
    if (checkKeyword('new')) {
      const token = advance();
      if (!check('WORD')) fail(`expected the name of a class after "new", found ${describe(peek())}`);
      const name = advance();
      let ofType = null;
      if (checkKeyword('of')) {
        advance();
        if (!isTypeStart(peek())) fail(`expected the type of the items after "of", found ${describe(peek())}`);
        ofType = typeName();
      }
      const args = check('LPAREN') ? argumentList(name) : [];
      return { type: 'New', className: name.value, ofType, args, ...at(token) };
    }
    if (checkKeyword('my')) {
      const token = advance();
      if (check('WORD')) {
        const name = advance();
        const self = { type: 'My', ...at(token) };
        if (check('LPAREN')) return { type: 'MethodCall', object: self, name: name.value, args: argumentList(name), ...at(name) };
        return { type: 'Field', object: self, field: name.value, ...at(name) };
      }
      return { type: 'My', ...at(token) };
    }
    if (check('WORD') && peek().value in UNITS && isKeyword(peek(1), 'between')) {
      const unit = advance();
      advance(); // between
      const from = additive();
      expectKeyword('and', `"${unit.value} between …"`);
      return { type: 'Between', unit: UNITS[unit.value], unitName: unit.value, from, to: additive(), ...at(unit) };
    }
    if (checkKeyword('it')) {
      const token = advance();
      return { type: 'Variable', name: 'it', ...at(token) }; // the item looked at by "where"
    }
    if (check('WORD') && peek(1).type === 'LPAREN') return call();
    if (match('WORD')) {
      const token = previous();
      return { type: 'Variable', name: token.value, ...at(token) };
    }
    if (checkKeyword('to_do')) {
      const token = advance();
      const params = [];
      if (checkKeyword('with')) {
        advance();
        do {
          if (!check('WORD')) fail(`expected the name of a parameter, found ${describe(peek())}`);
          const p = advance();
          params.push({ name: p.value, byRef: false, defaultValue: null, ...at(p) });
        } while (match('COMMA'));
      }
      let body;
      if (check('COLON')) {
        body = [colonStatement()];
      } else {
        body = block(['end'], token);
        advance(); // end
      }
      return { type: 'Action', params, body, ...at(token) };
    }
    if (match('LPAREN')) {
      const open = previous();
      if (check('RPAREN')) fail('expected a calculation between "(" and ")"');
      const inner = expression();
      if (!match('RPAREN')) {
        fail(`expected ")" to close the "(" opened at column ${open.column}, found ${describe(peek())}`);
      }
      return inner;
    }
    fail(`expected a value (a number, a text, true, false, a name or "("), found ${describe(peek())}`);
  }

  // Parses the right side of an operator, with a clear message when it is missing.
  function operandAfter(op, rule) {
    if (isInstructionEnd(peek()) || check('RPAREN') || check('COMMA') || checkKeyword('do') || check('QUESTION')) {
      fail(`expected a value after "${op.value}"`);
    }
    return rule();
  }

  // The expression written between the braces of a text: "Hello {name}".
  function interpolation() {
    const expr = expression();
    if (!check('EOF')) fail(`a "{…}" holds one value, but ${describe(peek())} comes after it`);
    return expr;
  }

  return { program, interpolation };
}
