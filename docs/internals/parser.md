# 2. Le parser

Le parser vérifie que les tokens forment des **phrases valides** et construit un **arbre** qui montre la structure du programme : l'AST (*Abstract Syntax Tree*).

## Pourquoi un arbre ?

Dans `2 + 3 * 4`, il faut calculer `3 * 4` **avant** l'addition. L'arbre rend cet ordre évident : on calcule toujours le bas avant le haut.

```text
        +
       / \
      2   *
         / \
        3   4
```

Avec des parenthèses, `(2 + 3) * 4`, l'arbre change de forme :

```text
        *
       / \
      +   4
     / \
    2   3
```

## La grammaire (v0.8)

```text
program     = block                                une instruction par ligne (ou séparées par ;)
statement   = "show" expression [ "?" ]
            | NAME "=" expression [ "?" ]          big = b > 5?
            | NAME "is" "always" expression        PI is always 3.14
            | declaration { "," declaration }      a is int, b is decimal = 2.5
            | if | repeat | while | until | for_each | depending_on
            | "end_here" | "skip"
            | define | "return" [ expression { "," expression } ] | "do_it" expression
            | NAME { "," NAME } "=" expression     low, high = min_max(t)
            | call                                 greet("Ana")
            | TEXT                                 la description, en première ligne d'une fonction
declaration = NAME "is" TYPE [ "=" expression ]
define      = "define" NAME [ "with" param { "," param } ] ( "to_do" block "end" | ":" statement )
param       = [ "&" ] NAME [ "=" expression ]
call        = NAME "(" [ argument { "," argument } ] ")"
argument    = "&" NAME | NAME ":" expression | expression

body        = ":" statement                        une instruction, sur la même ligne
            | "do" block "end"                     plusieurs instructions
if          = "if" expression body { "but" "if" expression body } [ "else" body ]
repeat      = "repeat" expression "times" body
until       = "repeat" "until" expression body
while       = "while" expression body
for_each    = "for_each" NAME "in" expression "to" expression [ "step" expression ] body
depending_on = "depending_on" expression "do"
                 { "is" choice { "," choice } ":" ( statement | NEWLINE block ) }
                 [ "otherwise" ":" ( statement | NEWLINE block ) ]
               "end"
choice      = expression [ "to" expression ]

expression  = or                                   le plus faible
or          = and { "or" and }
and         = not { "and" not }
not         = "not" not | equality                 not a > 2 = not (a > 2)
equality    = comparison [ ( "==" | "!=" | "~" ) comparison ]
comparison  = additive [ ( "<" | ">" | "<=" | ">=" ) additive ]
additive    = term  { ( "+" | "-" ) term }
term        = unary { ( "*" | "/" | "mod" ) unary }
unary       = "-" unary | power
power       = primary [ "^" unary ]               2 ^ 3 ^ 2 = 2 ^ 9
primary     = NUMBER | TEXT | LETTER | true | false | call | NAME | "(" expression ")"
            | "to_do" ( ":" statement | block "end" )      le plus fort
```

`^` est placé **au-dessus** du moins unaire : `-2 ^ 2` vaut `-(2 ^ 2)` = -4, comme en maths. Et comme `power` rappelle `unary` à droite, `2 ^ 3 ^ 2` se calcule de droite à gauche.

Une comparaison ne compare que **deux** valeurs : `1 < x < 5` est refusé, avec une suggestion (`1 < x and x < 5`).

## Les collections

```text
"add" expression "to" NAME [ "at" expression ]          add 5 to tab at 1
"remove" [ "all" ] expression "from" NAME               remove all 3 from tab
"remove" "pick" expression [ "to" expression ] "of" NAME
"replace" [ "all" ] expression "with" expression "in" NAME
"put" expression "in" NAME "at" expression              put 25 in ages at "Tom"
"clear" NAME | "reverse" NAME | "sort" NAME [ "descending" ] | "truncate" NAME "to" expression
NAME "[" expression "]" "=" expression                  tab[2] = 99

primary  += "[" … "]" | "{" key ":" value, … "}"
          | LIBRARY [ nombre ] "of" … [ "where" condition ]       size of tab, first 3 of tab
          | "pick" expression [ "to" expression ] "of" …
          | "join" … "with" … | "split" … "by" …
postfix   = primary { "[" expression [ "to" expression ] "]" }  tab[1], tab[2 to 4]
expression = or { "|" étape }                                   scores | unique | sorted | first 3
```

### Les mots de la bibliothèque

`first`, `size`, `sum`… ne sont **pas** réservés (spec 3.0). Le parser essaie de lire `first 3 of …` ; s'il ne trouve pas de `of`, il revient en arrière (*backtracking*) et traite `first` comme un nom de variable :

```paragraph
show first of tab        #la fonction#
first = 3                #une variable#
show first + 1           #4#
```

### Le pipeline `|`

`x | étape` est une autre façon d'écrire `étape of x`. Le parser le transforme directement :

```text
scores | unique | sorted | first 3   →   first 3 of sorted of unique of scores
4 | double_it                        →   double_it(4)
```

## Les erreurs

```text
"hum" expression | "oops" expression | "check" expression [ "," expression ]
try_it  = "try_it" body [ "if_wrong" [ "with" NAME ] body ] [ "if_good" body ] [ "anyway" body ]
"retry" expression "times"
"test" TEXT body                                   au niveau principal uniquement
```

`try_it` suit la même règle que `if` : soit `:` partout (sans `end`), soit `do … end`. Ses parties viennent dans l'ordre `if_wrong`, `if_good`, `anyway`. Pour `check`, le parser garde aussi le **texte** de la condition (`age >= 0`), qui sert au message `check failed: age >= 0`.

## Les textes

Le lexer a déjà découpé chaque texte en morceaux. Pour chaque morceau « expression », le parser crée un **petit parser** sur ses tokens et lit une expression complète :

```text
"Hello {name}!"  →  { type: 'Text', parts: ['Hello ', Variable(name), '!'] }
```

Un `{…}` contient **une seule valeur** : `"{1 2}"` est refusé (`a "{…}" holds one value, but the number 2 comes after it`).

## Les blocs : `do … end` ou `:`

Chaque bloc peut s'écrire de deux façons :

```paragraph
repeat 3 times: show "hi"          #une instruction : ":" et tout sur la ligne#

repeat 3 times do                  #plusieurs instructions : "do … end"#
  show "hi"
  count = count + 1
end
```

Après `:`, l'instruction **doit** être sur la même ligne (sinon : `after ":", write the instruction on the same line, or use "do … end"`).

Un `if` écrit avec `:` tient sur une ligne et n'a pas de `end`. Il est **seul** : il n'a ni `but if` ni `else` (v1.5). Un `else` sur la ligne suivante appartient donc au `if … do` qui l'entoure ; s'il n'y en a pas, le parser le dit clairement. Un `if` avec plusieurs cas s'écrit avec `do`, et un seul `end` ferme le tout.

Dans `depending_on`, une branche `is … :` suivie d'un retour à la ligne ouvre un bloc qui s'arrête à la branche suivante (`is`, `otherwise`) ou au `end`.


Un bloc est une suite d'instructions qui s'arrête sur un mot qui ferme : `end`, `else` ou `but`. La même fonction `block()` lit le programme entier (qui s'arrête à la fin du fichier) et l'intérieur de chaque `if`. Un `if` peut aussi tenir sur une ligne : `if ok do show 1 end`.

Chaque règle devient **une fonction** du même nom dans `parser.js`. Chaque fonction appelle celle du niveau en dessous, qui « attrape » ses opérateurs en premier. C'est pour ça que `*` passe avant `+` : `term()` s'exécute à l'intérieur de `expression()`. Cette technique s'appelle la **descente récursive**.

## Les nœuds de l'arbre

| Nœud | Champs | Exemple |
|---|---|---|
| `Program` | `body` : la liste des instructions | le fichier entier |
| `Show` | `expression` | `show 2 + 3` |
| `Assign` | `name`, `expression` | `a = 2` |
| `Constant` | `name`, `expression` | `PI is always 3.14` |
| `Declare` | `declarations` : nom, type, valeur facultative | `a is int, b is decimal` |
| `Number` | `value`, `isDecimal` | `2`, `2.5` |
| `Variable` | `name` | `radius` |
| `Boolean` | `value` | `true` |
| `Text` | `parts` : textes fixes et expressions | `"Hello {name}"` |
| `Letter` | `value` | `'A'` |
| `If` | `branches` (condition + bloc), `elseBody` | `if … but if … else … end` |
| `Repeat` | `count`, `body` | `repeat 3 times: …` |
| `While` | `condition`, `body`, `until` | `while x < 3: …`, `repeat until x == 0: …` |
| `ForEach` | `name`, `from`, `to`, `step`, `body` | `for_each i in 1 to 10 step 2: …` |
| `EndHere`, `Skip` | | `end_here`, `skip` |
| `DependingOn` | `subject`, `branches` (choix + bloc), `otherwiseBody` | `depending_on day do … end` |
| `Define` | `name`, `params` (nom, `&`, valeur par défaut), `body` | `define f with n: …` |
| `Return` | `values` | `return a, b` |
| `Call` | `name`, `args` (nom facultatif, `&`, valeur) | `f(1, b: 2)` |
| `CallStatement` | `call` | `greet("Ana")` sur une ligne |
| `MultiAssign` | `names`, `expression` | `low, high = min_max(t)` |
| `Action`, `DoIt` | `body` / `expression` | `to_do: …`, `do_it g` |
| `Description` | `text` | `"Says hello."` en tête d'une fonction |
| `Binary` | `operator` (`+ - * / mod ^ < > <= >= == != ~ and or`), `left`, `right` | `2 + 3`, `a < b` |
| `Unary` | `operator` (`-` ou `not`), `operand` | `-7`, `not ready` |

Chaque nœud garde aussi `line` et `column`, pour les erreurs, y compris celles qui arrivent pendant l'exécution (division par zéro).

## Les erreurs du parser

| Programme | Message |
|---|---|
| `show 2 +` | `expected a value after "+"` |
| `show (1 + 2` | `expected ")" to close the "(" opened at column 6` |
| `show ()` | `expected a calculation between "(" and ")"` |
| `show` | `expected something to show after "show"` |
| `hello 3` | `expected "=" or "is" after "hello"` |
| `show = 3` | `"show" is a reserved word, it cannot be a variable name` |
| `a is banana` | `unknown type "banana", expected int, decimal, bool, text, letter, array, map or the name of a class` |
| `show 1 show 2` | `expected the end of the line, found "show"` |
| `3 + 4` | `a line must start with an instruction like "show", "if" or a name` |
| `show 1 < x < 5` | `compare two values at a time` |
| `if a > 1` (sans `do`) | `expected "do" or ":" after the condition of the "if"` |
| `if` sans `end` | `the "if" opened at line 1 has no "end"` |
| `if a > 1? do` | `no "?" in an "if"` |
| `else` tout seul | `"else" without an "if" to go with it` |
| `repeat 3 times:` puis retour à la ligne | `after ":", write the instruction on the same line` |
| `if …:` puis `else` | `a one-line "if …:" cannot have an "else": write the "if" with "do … end"` |
| `if … do` puis `else:` | `this "if" uses "do … end": write "else do" here too` |
| `repeat 3: …` | `expected "times" after the number of repetitions` |
| `for_each i in 5` | (vérificateur) `"for_each" goes through an array, a text or a range, found an int` |

## Le code

<<< @/../src/parser.js
