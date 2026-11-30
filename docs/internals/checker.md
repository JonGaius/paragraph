# 2b. Le vérificateur

Le parser vérifie que les phrases sont **bien formées**. Le vérificateur vérifie qu'elles ont **du sens**.

```paragraph
show y          #bien formé… mais y n'existe pas#
PI = 4          #bien formé… mais PI est une constante#
```

Ces deux lignes passent le parser sans problème. C'est le vérificateur qui les arrête, **avant** que le moindre assembleur soit écrit. On appelle cette étape l'*analyse sémantique*.

## Ce qu'il vérifie

| Règle | Programme | Message |
|---|---|---|
| Une variable existe avant d'être lue | `show y` | `unknown variable "y"` |
| Une variable déclarée a une valeur avant d'être lue | `x is int` puis `show x` | `"x" has no value yet (declared at line 1)` |
| Une constante ne change jamais | `PI is always 3` puis `PI = 4` | `"PI" is a constant ("always", line 1), it cannot change` |
| Un nom n'est déclaré qu'une fois | `a = 1` puis `a is int` | `"a" already exists (a variable, line 1)` |
| Un `int` ne reçoit pas de `decimal` | `a = 2` puis `a = 2.5` | `"a" is int (from its first value, line 1), it cannot receive a decimal` |
| Pas de conversion cachée entre nombres et booléens | `show true + 1` | `"+" needs numbers, found a bool` |
| La condition d'un `if` est vraie ou fausse | `if x do` | `the condition of an "if" must be true or false, found an int` |
| `?` suit une comparaison | `a = 5?` | `"?" asks a question: it must follow a comparison` |
| Pas de conversion cachée entre textes et nombres | `show "Total: " + 3` | `"+" cannot join a text and an int: write the value inside the text, like "Total: {x}"` |
| `repeat` compte en nombres entiers | `repeat 2.5 times` | `"repeat" needs a whole number of times, found a decimal` |
| `end_here` et `skip` sont dans une boucle | `end_here` tout seul | `"end_here" can only be used inside a loop` |
| Le compteur d'un `for_each` ne se modifie pas | `for_each i in 1 to 3: i = 5` | `"i" is the counter of a "for_each" (line 1), it cannot be changed` |
| Les choix d'un `depending_on` ont le bon type | `depending_on 3` avec `is "a"` | `the value looked at is an int, it cannot be compared with a text` |
| Une variable a **sûrement** une valeur | `y` affecté seulement dans un `if` | `"y" may have no value here: it only gets one inside the "if" at line 1` |

## La table des symboles

Le vérificateur parcourt le programme **de haut en bas** et tient une table de tous les noms rencontrés :

| Nom | Sorte | Type | Slot | Déclaré à | A une valeur |
|---|---|---|---|---|---|
| `PI` | constante | decimal | 0 | ligne 1 | oui |
| `radius` | variable | decimal | 1 | ligne 3 | oui |
| `sides` | variable | int | 2 | ligne 4 | oui |

Le **slot** est le numéro de la case mémoire de la variable : le générateur s'en sert pour savoir où la ranger (voir [le générateur](/internals/codegen#les-variables)).

## Les types

Chaque expression reçoit un type, calculé à partir de ses morceaux :

| Expression | Type |
|---|---|
| `2` | `int` (pas de point) |
| `2.5` | `decimal` |
| `a + b`, `a - b`, `a * b`, `a mod b` | `int` si les deux sont `int`, sinon `decimal` |
| `a / b` | toujours `decimal` : `7 / 2` vaut `3.5` |
| `a ^ 2` | `int` si `a` est `int` et l'exposant un entier écrit tel quel |
| `a ^ b` | `decimal` sinon (car `2 ^ -1` vaut `0.5`) |
| `true`, `false` | `bool` |
| `a < b`, `a > b`, `a <= b`, `a >= b`, `a ~ b` | `bool` (sur des nombres) |
| `a == b`, `a != b` | `bool` (deux nombres, ou deux bools) |
| `a and b`, `a or b`, `not a` | `bool` (sur des bools uniquement) |
| `"…"`, `` `…` `` | `text` |
| `'a'` | `letter` |
| `a + b` (deux textes ou lettres) | `text` |
| `a == b`, `a != b` (textes ou lettres) | `bool` |

Une variable prend le type de sa **première valeur** (`c = 2` fait de `c` un `int`), ou celui de sa **déclaration** (`c is decimal`).

Un `int` peut aller dans une variable `decimal` (2 vaut aussi 2.0), et une `letter` dans une variable `text` (`'a'` est aussi le texte `"a"`). L'inverse est une erreur : ce serait perdre de l'information sans le dire, ce qu'interdit la règle « pas de conversion cachée ».

Dans un `{…}`, n'importe quelle valeur est acceptée : `"Total: {x}"`. Là, la conversion en texte est **écrite** dans le programme, donc elle n'est pas cachée.

## Les variables dans un `if`

Après un `if`, une variable n'a **sûrement** une valeur que si **tous les chemins possibles** lui en ont donné une :

```paragraph
if b < d do
  a = 1
but if b == d do
  a = 2
else do
  a = 3
end
show a          #ok : les trois chemins donnent une valeur à a#
```

```paragraph
if b < d do
  y = 1
end
show y          #erreur : si b >= d, y n'a jamais reçu de valeur#
```

Sans `else`, il existe toujours un chemin « rien ne s'est passé ». Le vérificateur suit donc, pour chaque branche, l'ensemble des variables qui ont reçu une valeur, et ne garde à la fin que celles présentes **dans tous**. On appelle ça l'analyse d'*affectation certaine*.

## Les boucles

Une boucle peut tourner **zéro fois** (`repeat 0 times`, `while false`…). Une variable qui reçoit sa première valeur dans une boucle n'est donc pas sûre d'en avoir une après :

```paragraph
for_each i in 1 to 3: y = i
show y        #erreur : "y" may have no value here: it only gets one inside the "for_each" at line 1#
```

C'est le vérificateur qui a arrêté un de mes propres exemples : `savings = 100` fait de `savings` un `int`, qui ne peut pas recevoir `savings * 1.1`. Il fallait écrire `savings is decimal = 100`.

Le compteur d'un `for_each` est une variable spéciale (*counter*) : on peut le lire, pas le modifier. Deux `for_each` peuvent réutiliser le même nom de compteur.

### Les cases cachées

Certaines instructions ont besoin de mémoire que le programme ne voit pas :

| Instruction | Cases cachées |
|---|---|
| `repeat n times` | le nombre de tours restants |
| `for_each i in a to b step s` | le départ, la fin, le pas, le numéro du tour |
| `depending_on x` | la valeur `x`, calculée une seule fois |

Le vérificateur leur réserve des *slots* comme pour les variables, avec des noms qu'aucun programme Paragraph ne peut écrire (`#hidden0`…).

## Les fonctions

### Ce qu'une fonction voit

Chaque fonction a sa **propre portée** : ses paramètres, ses variables, et les constantes du programme. Elle ne voit pas les variables du programme principal.

| Programme | Message |
|---|---|
| `x = 3` puis `define f: show x` | `"f" only sees its parameters, its own variables and the constants: give "x" as a parameter` |
| `define f: x = 4` | `a function cannot change the variables of the program: give "x" with "&"` |

Les constantes, elles, sont rangées à part (section `.data` de l'assembleur) pour que toutes les fonctions puissent les lire.

### Une version par combinaison de types

Les paramètres n'ont pas de type écrit. À chaque appel, le vérificateur regarde le type des arguments et vérifie le corps de la fonction **pour ces types-là**. C'est la *spécialisation* :

```paragraph
define double_it with n: return n * 2
show double_it(4)       #version double_it(int)     → donne un int#
show double_it(2.5)     #version double_it(decimal) → donne un decimal#
```

Chaque version a sa propre copie de l'arbre (`structuredClone`), parce que les annotations (types, cases mémoire) diffèrent d'une version à l'autre. Le générateur écrit ensuite une routine assembleur par version.

### Les fonctions qui s'appellent elles-mêmes

Pour vérifier `fact(n - 1)` dans `fact`, il faudrait connaître ce que `fact` donne… avant d'avoir fini de la vérifier. Le vérificateur utilise le type des `return` **déjà rencontrés** : c'est pour ça que le cas simple doit venir d'abord.

```paragraph
define fact with n to_do
  if n <= 1: return 1          #ici, on apprend que fact donne un int#
  return n * fact(n - 1)       #donc fact(n - 1) est un int#
end
```

Si ce premier essai se révèle faux (un `return` plus loin donne un `decimal`), la vérification recommence avec la bonne hypothèse.

### Les autres règles

| Règle | Message |
|---|---|
| Tous les chemins d'une fonction qui donne une valeur finissent par `return` | `"f" does not always give a value` |
| Tous les `return` donnent le même genre de valeur | `"f" gives a text here, but an int at line 2` |
| Les arguments correspondent aux paramètres | `"f" needs a value for "n"`, `"f" has no parameter "m"`… |
| `&` des deux côtés | `the parameter "n" of "f" is written "&n": give a variable with "&"` |
| Une fonction qui ne donne rien n'est pas une valeur | `"f" gives no value` |
| Plusieurs résultats se reçoivent avec `a, b = …` | `"f" gives 2 values: receive them with "a, b = f(…)"` |
| Une fonction jamais utilisée | `hum:` un avertissement, la fonction n'est pas compilée |

## Les collections

Les types composés s'écrivent comme dans le programme : `array of int`, `map of text to decimal`.

| Expression | Type |
|---|---|
| `[1, 2]`, `[1, 2.5]`, `["a"]` | `array of int`, `array of decimal`, `array of text` |
| `{"Ana": 30}` | `map of text to int` |
| `tab[1]`, `first of tab` | le type des éléments |
| `tab[2 to 4]`, `first 3 of tab`, `sorted of tab`, `all of tab where …` | `array of …` |
| `size of …`, `count of … where …`, `position of … in …` | `int` |
| `name[1]`, `first of name` | `letter` |
| `keys of ages` | `array of text` |

Un `[]` vide a le type `array of ?` : il ne peut aller que là où le type est déjà connu.

```paragraph
list = []                         #erreur : an empty array needs its type#
list is array of text = []        #ok#
```

Dans une condition `where`, `it` est une variable temporaire qui a le type des éléments. Elle n'existe que dans la condition.

## Les erreurs

| Règle | Message |
|---|---|
| `hum` et `oops` reçoivent un texte | `"hum" needs a text, found an int` |
| `check` reçoit une condition | `"check" needs a condition (true or false)` |
| `retry` est dans un `if_wrong` | `"retry" can only be used inside "if_wrong"` |
| `test` est au niveau principal | `a test is written at the top level of the program` |

Un `try_it` peut s'arrêter **n'importe où** : une variable qui reçoit sa valeur dans le `try_it` n'est sûre d'en avoir une après que si le `if_wrong` lui en donne une aussi.

## Les classes

Les classes et les choix sont enregistrés **avant tout le reste**, pour pouvoir être utilisés partout. Pour chaque classe, le vérificateur calcule la liste complète des champs (ceux de la classe parente d'abord) et des fonctions (celles de la classe parente, sauf si elles sont remplacées).

| Règle | Message |
|---|---|
| Un objet se partage avec `has` | `a Point is an object: share it with "has"` |
| `has` est réservé aux objets | `"has" shares an object; for an int, write "x = …"` |
| Un champ privé ne se lit que par `my` | `"secret" is private: only the functions of Person can use it` |
| Un champ `readonly` ne se change que par `my` | `"rating" is readonly: it can be read, but only the functions of Person can change it` |
| `new` donne une valeur à chaque champ sans défaut | `"new Person" needs a value for "name"` |
| Pas encore de polymorphisme | `"p" is a P, it cannot receive a Q` |

Une méthode est vérifiée comme une fonction, avec `my` en paramètre caché, et une version par classe : une fonction héritée est vérifiée à nouveau pour la classe enfant.

Dans `where` sur une liste d'objets, un nom inconnu qui est un champ de l'élément est compris comme `it.champ` : `first of library where title == "Dune"`.

## Les permissions et les fichiers utilisés (v0.12)

Chaque nœud qui touche le système (`read`, `put … in` un fichier, `get`, `$HOME`…) est noté avec la permission qu'il demande, et reçoit son bit (`node.permission`) pour le générateur. À la fin, le vérificateur refuse le programme si une permission demandée n'apparaît dans **aucun** `authorize` (ni dans le `bof`) :

```text
Error at notes.parag, line 2, column 6: "read" needs the permission "files": write "authorize files" before (a program has no access to the system by default)
```

Le reste se vérifie pendant l'exécution, avec `pg_need` : une permission rendue avec `unauthorize` ne se voit qu'en suivant le chemin du programme.

Les fichiers utilisés avec `use` ont déjà été fusionnés par `src/modules.js` : leurs fonctions s'appellent `math.double_it`. Le vérificateur transforme `math.double_it(4)` (qui ressemble à une méthode) en appel de `math.double_it`, et `math.PI` en constante, après avoir vérifié qu'ils sont `public`. `use double_it from "math.parag"` ajoute un alias : `double_it` veut dire `math.double_it`.

## Le code

<<< @/../src/checker.js
