# 2. Valeurs et variables

## Les sortes de valeurs

Chaque valeur a un **type** : ce qu'elle est.

| Type | Ce que c'est | Exemples |
|---|---|---|
| `int` | un nombre entier | `42`, `-7`, `0` |
| `decimal` | un nombre à virgule | `3.14`, `0.5`, `-2.25` |
| `text` | un texte | `"Hello"`, `""` (texte vide) |
| `letter` | un seul caractère | `'A'`, `'é'`, `'7'` |
| `bool` | vrai ou faux | `true`, `false` |

Un nombre écrit **avec un point** est un `decimal`, sans point un `int`. Le texte s'écrit entre guillemets doubles, une lettre entre apostrophes.

Les listes (`array`) et les dictionnaires (`map`) ont leur propre [chapitre](/learn/collections). D'autres types de nombres (`tinyint`, `exact` pour l'argent…) sont présentés au [chapitre 12](/learn/numbers-and-tools).

## Ranger une valeur : `=`

Une **variable** est un nom qui garde une valeur. On lui donne une valeur avec `=` :

```paragraph
age = 30
name = "Ana"
ready = true

show name
show age + 1
```

```text
Ana
31
```

On peut lui donner une nouvelle valeur plus tard :

```paragraph
score = 10
score = score + 5
show score
```

```text
15
```

`score = score + 5` se lit : « score reçoit l'ancien score plus 5 ».

## Une variable garde son type

La **première valeur** d'une variable fixe son type, pour toujours. Paragraph le devine tout seul :

```paragraph
age = 30        #age is an int#
age = 31        #ok: still an int#
age = "old"     #error#
```

```text
Error at values.parag, line 3, column 7: "age" is int (from its first value, line 1), it cannot receive a text
```

Deux exceptions, parce qu'elles ne perdent aucune information :

- un `int` peut aller dans une variable `decimal` (2 vaut aussi 2.0) ;
- une `letter` peut aller dans une variable `text` (`'a'` est aussi le texte `"a"`).

L'inverse est une erreur : un `decimal` dans un `int` perdrait la partie après la virgule.

## Annoncer le type : `is`

Tu peux annoncer le type d'une variable avec `is`. C'est utile quand la première valeur ne dit pas tout :

```paragraph
price is decimal = 20       #20 is an int, but price will hold decimals#
price = price * 1.2         #ok#
show price
```

```text
24
```

Sans `is decimal`, `price = 20` ferait de `price` un `int`, qui ne pourrait pas recevoir `price * 1.2`.

On peut annoncer plusieurs variables d'un coup, avec ou sans valeur :

```paragraph
a is int, b is int, total is decimal = 0
a = 4
b = 6
total = a / b
show total
```

```text
0.666666666666667
```

::: warning Attention
Une variable annoncée **sans valeur** ne peut pas être lue avant d'en recevoir une :

```paragraph
x is int
show x
```

```text
Error at values.parag, line 2, column 6: "x" has no value yet (declared at line 1)
```
:::

## Les constantes : `always`

Une constante est une variable qui ne change **jamais**. On l'écrit en majuscules, par habitude :

```paragraph
PI is always 3.14159
TAX is always 0.2

show PI * 2
```

```text
6.28318
```

Essayer de la modifier est une erreur, trouvée avant même de lancer le programme :

```paragraph
PI is always 3.14159
PI = 3
```

```text
Error at values.parag, line 2, column 1: "PI" is a constant ("always", line 1), it cannot change
```

Les constantes ont un autre avantage : les [fonctions](/learn/functions) peuvent les lire.

## Les noms

- Un nom contient des lettres, des chiffres et `_`, et ne commence pas par un chiffre : `age`, `total_price`, `player2`.
- Majuscules et minuscules comptent : `age` et `Age` sont deux noms différents.
- Les **mots du langage** (`show`, `if`, `is`, `repeat`, `int`…) ne peuvent pas servir de nom. La liste complète est en bas de ce chapitre.

```paragraph
show = 3
```

```text
Error at values.parag, line 1, column 1: "show" is a reserved word, it cannot be a variable name
```

::: tip À retenir
- Les types : `int`, `decimal`, `text`, `letter`, `bool`.
- `=` range une valeur ; la première valeur fixe le type.
- `is` annonce un type : `price is decimal = 20`.
- `always` crée une constante : `PI is always 3.14`.
- Pas de conversion cachée : un texte ne devient jamais un nombre tout seul.
:::

## Les mots réservés

Ces mots ne peuvent pas servir de nom de variable ou de fonction :

`ability` `add` `all` `always` `and` `anyway` `as` `ask` `authorize` `between` `bof` `but` `can` `choice` `class` `clear` `close_ability` `close_choice` `close_class` `close_object` `contains` `convert` `cut` `define` `depending_on` `do` `do_it` `each` `else` `end` `end_here` `ends_with` `every` `exists` `false` `for_each` `get` `has` `hum` `if` `if_good` `if_wrong` `in` `is` `it` `join` `launch` `lock` `matches` `mod` `my` `new` `not` `nothing` `object` `of` `oops` `or` `otherwise` `pause` `pick` `private` `public` `put` `quit` `read` `readonly` `remove` `repeat` `replace` `resume` `retry` `return` `reverse` `round` `safe` `show` `shuffle` `skip` `sort` `split` `starts_with` `swap` `test` `this` `times` `to_do` `true` `truncate` `try_it` `unauthorize` `unlink` `unlock` `unsafe` `until` `use` `wait` `when` `while` `with`

`to`, `step`, `from`, `by`, `where`, `descending`, `check`, `stop`, `at` et `empty` ne sont pas réservés : ils ne comptent qu'à leur place dans la phrase (`for_each i in 1 to 9 step 2`, `check x > 0`, `put 5 in m at "a"`, `t is empty`), et peuvent servir de noms ailleurs (`step = 2`, `empty = []`).

Et les types : `int` `tinyint` `smallint` `bigint` `unsigned` `float` `decimal` `exact` `bool` `text` `letter` `array` `map`.

Les mots de la **bibliothèque** ne sont **pas** réservés : `first`, `last`, `size`, `sum`, `average`, `top`, `bottom`, `sorted`, `reversed`, `unique`, `copy`, `keys`, `values`, `position`, `count`, `rounded`, `floor`, `ceil`, `abs`, `root`, `upper`, `lower`, `capitalize`, `trim`, `random`, `next`, `previous`, `files`, `folders`, `name`, `path`. Ce sont des fonctions quand ils sont suivis de `of`, et des noms ordinaires sinon.

## Essaie

Range ton âge dans une variable, une taille en mètres (`1.75`) dans une autre, et une constante `YEAR` qui vaut `2026`. Affiche ton année de naissance.

::: details Solution
```paragraph
YEAR is always 2026
age = 30
height = 1.75
show YEAR - age
```

```text
1996
```
:::
