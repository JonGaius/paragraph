# Valeurs et types

## int

**Écriture** : `42`, `-7` · `x is int`

Un nombre entier, de −2 147 483 648 à 2 147 483 647. Un nombre écrit sans point est un `int`. Sortir de ces bornes est une erreur (sauf dans [`unsafe`](/reference/react#unsafe)).

- **Erreurs** : `"x" is int (from its first value, line 1), it cannot receive a decimal`.

```paragraph
count = 3
count = count + 1
show count
```

```text
4
```

## decimal

**Écriture** : `3.14`, `0.5` · `x is decimal`

Un nombre à virgule. Un nombre écrit avec un point est un `decimal`. Un `int` peut aller dans un `decimal`, pas l'inverse. Les petites erreurs d'arrondi se comparent avec [`~`](/reference/calculations#tilde).

```paragraph
price is decimal = 2
show price
show 0.1 + 0.2
```

```text
2
0.3
```

## bool

**Écriture** : `true`, `false` · `x is bool`

Vrai ou faux. Les conditions (`if`, `while`…) demandent un `bool` : `0`, `""` ou une liste vide ne sont pas « faux ».

```paragraph
ready = 3 > 2
show ready
show not ready
```

```text
true
false
```

## text

**Écriture** : `"Hello"`, `"Hello {name}"` · `x is text`

Un texte. Voir la page [Texte](/reference/text) pour tout ce qu'on peut en faire.

```paragraph
name = "Ana"
show "Hello {name}"
```

```text
Hello Ana
```

## letter

**Écriture** : `'A'`, `'{apostrophe}'` · `x is letter`

Un seul caractère, entre apostrophes. Une lettre va partout où un texte est attendu.

- **Erreurs** : `a letter cannot be empty`, `a letter is one character: use double quotes for a text, like "ab"`.

```paragraph
initial is letter = 'A'
show initial
show initial == 'A'
```

```text
A
true
```

## Entiers de taille fixe

**Écriture** : `tinyint` (−128 à 127), `smallint` (−32 768 à 32 767), `int`, `bigint` (64 bits) · `unsigned tinyint` (0 à 255), `unsigned smallint`, `unsigned int`, `unsigned bigint`

Des entiers vérifiés quand on les range : une valeur qui ne tient pas est une erreur. Un nombre écrit trop grand pour un `int` est un `bigint`.

- **Erreurs** : `300 does not fit in a tinyint (-128 to 127)`.

```paragraph
level is tinyint = 100
big is bigint = 9000000000
show level
show big * 2
```

```text
100
18000000000
```

## float

**Écriture** : `x is float`

Un nombre à virgule moins précis qu'un `decimal` (32 bits), pour économiser de la place.

```paragraph
ratio is float = 0.5
show ratio * 2
```

```text
1
```

## exact

**Écriture** : `x is exact = 19.99`

Un nombre à virgule **exact**, compté en millionièmes : pour l'argent. Au plus six chiffres après la virgule. Un `exact` ne se mélange pas avec un `decimal` sans conversion (`as exact`, `as decimal`).

- **Erreurs** : `an exact number has at most 6 digits after the dot, found 1.1234567`, `exact and decimal numbers cannot be mixed: convert with "as exact" or "as decimal"`.

```paragraph
price is exact = 0.10
total = price * 3
show total
```

```text
0.3
```

## nothing

**Écriture** : `nothing`

L'absence de valeur. Seule une variable déclarée avec [`can be … or nothing`](#can-be) peut la contenir, et elle doit être vérifiée avant de servir.

- **Erreurs** : `"nothing" alone has no type: declare "x" first, like "x can be int or nothing"`, `"x" can be an int or nothing: check it first, like "if x != nothing do … end"`.

```paragraph
found can be int or nothing
show found
found = 7
if found != nothing: show found + 1
```

```text
nothing
8
```

## can be

**Écriture** : `x can be int or nothing` · `x can be int or text` · `x can be anything` · dans un tableau : `array of (int or nothing)`

Une variable qui peut contenir plusieurs types. Sans valeur, elle commence à `nothing` (si `nothing` est permis). Pour s'en servir, on la vérifie d'abord (`if x != nothing`, `if x is int`) : dans le bloc, elle a le type plus précis.

- **Erreurs** : `"can be" lists several types, like "x can be int or nothing"; for one type, write "x is int"`, `"x" can be an int or a text, not a bool`.

```paragraph
id can be int or text
id = "A-12"
if id is text: show "text id: {id}"
id = 42
if id is int: show id + 1
```

```text
text id: A-12
43
```

## anything

**Écriture** : `x can be anything`

Une variable qui peut tout contenir. Avant de s'en servir, on vérifie ce qu'elle contient avec `is`. Le compilateur le rappelle par un avertissement.

```paragraph
a can be anything
a = 5
if a is int: show a * 2
```

```text
10
```

## as

**Écriture** : `valeur as type` · `n as hex`, `n as binary`

Convertit une valeur : un texte en nombre, un nombre en texte, un texte en date, un code en lettre… Le calcul peut continuer après : `"4" as int + 1`.

- **Donne** : une valeur du type demandé.
- **Erreurs** : `cannot convert a bool into an int` ; au lancement, un texte qui n'est pas un nombre.

```paragraph
show "42" as int + 1
show 3.7 as int
show 255 as hex
show 65 as letter
```

```text
43
3
FF
A
```

## is (un type)

**Écriture** : `x is int` · `x is nothing` · `p is Student`

Demande ce que contient vraiment une variable qui « peut être » plusieurs types, ou ce qu'est vraiment un objet. Dans le bloc d'un `if`, la variable a le type vérifié.

- **Donne** : un `bool`.
- **Erreurs** : `"x" is always an int: "is int" is only for a value that "can be" several types`.

```paragraph
v can be int or text
v = 3
show v is int
show v is text
```

```text
true
false
```
