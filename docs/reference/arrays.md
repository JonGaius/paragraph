# Tableaux

Un tableau (`array of T`) garde des valeurs du même type, dans l'ordre. Les positions commencent à 1. `=` copie un tableau ; pour une liste partagée, voir [`List`](/reference/built-ins#list).

## Écrire un tableau : `[…]`

**Écriture** : `[1, 2, 3]` · `[]` (avec un type annoncé) · sur plusieurs lignes · `array of array of int`

Un tableau écrit tel quel. Tous les éléments ont le même type. Un tableau vide doit annoncer son type.

- **Erreurs** : `all the items of an array have the same type: found an int and a text`, `an empty array needs its type: write "x is array of int = []"`.

```paragraph
scores = [12, 7, 15]
names is array of text = []
grid = [[1, 2], [3, 4]]
show scores
show names
show grid[2][1]
```

```text
[12, 7, 15]
[]
3
```

## t[i], t[a to b], pick

**Écriture** : `t[2]` · `t[2 to 4]` · `pick 2 of t` · `t[2] = valeur` · `safe pick 9 of t`

Lit un élément, ou une partie. `t[i] = v` change un élément. Une position hors du tableau est une erreur ; `safe pick` donne `nothing` à la place. Une partie vide s'écrit `t[k to k - 1]`, jusqu'à `k = size of t + 1` : `t[i + 1 to size of t]` (« ce qui vient après la position i ») donne `[]` quand `i` est la dernière position.

- **Erreurs** : `a position must be a whole number, found a decimal` ; au lancement : `t has 3 items, there is no item 9`.

```paragraph
t = [10, 20, 30, 40]
show t[2]
show t[2 to 3]
t[1] = 99
show t
```

```text
20
[20, 30]
[99, 20, 30, 40]
```

## add

**Écriture** : `add x to t` · `add x to t at 1` · `add [x, y] to t` · `add x behind y in t` · `add x ahead of y in t`

Ajoute un élément à la fin, à une position, plusieurs éléments, ou à côté d'un élément.

- **Erreurs** : `"t" is an array of int, it cannot receive a text`.

```paragraph
t = [1, 2]
add 3 to t
add 0 to t at 1
add [4, 5] to t
show t
```

```text
[0, 1, 2, 3, 4, 5]
```

## remove, remove pick, cut pick

**Écriture** : `remove x from t` · `remove all x from t` · `remove pick 2 of t` · `x = cut pick 1 of t`

Retire la première valeur égale (ou toutes), ou l'élément à une position. `cut pick` retire et donne l'élément.

```paragraph
t = [1, 2, 1, 3]
remove all 1 from t
show t
first_one = cut pick 1 of t
show first_one
show t
```

```text
[2, 3]
2
[3]
```

## replace

**Écriture** : `replace a with b in t` · `replace all a with b in t`

Remplace la première valeur égale (ou toutes).

```paragraph
t = ["a", "b", "a"]
replace all "a" with "z" in t
show t
```

```text
["z", "b", "z"]
```

## sort, sorted of

**Écriture** : `sort t` · `sort t descending` · `sorted of t` · `sorted of t by champ` · `sorted of t by to_do with x: …`

`sort` range le tableau lui-même ; `sorted of` donne une copie rangée. `by` range des objets selon un champ, ou selon une règle (une action ou une fonction qui donne un nombre ou un texte).

- **Erreurs** : `true and false cannot be sorted`, `objects are sorted by one of their fields: write "sort t by …"`.

```paragraph
t = [3, 1, 2]
show sorted of t
sort t descending
show t
words = ["kiwi", "fig", "banana"]
show sorted of words by to_do with w: return size of w
```

```text
[1, 2, 3]
[3, 2, 1]
["fig", "kiwi", "banana"]
```

## reverse, reversed of

**Écriture** : `reverse t` · `reversed of t`

Renverse le tableau lui-même, ou en donne une copie renversée.

```paragraph
t = [1, 2, 3]
show reversed of t
reverse t
show t
```

```text
[3, 2, 1]
[3, 2, 1]
```

## truncate, clear, shuffle, swap

**Écriture** : `truncate t to 2` · `clear t` · `shuffle t` · `swap a and b` · `swap t[1] and t[2]`

Garde les premiers éléments, vide le tableau, mélange, échange deux valeurs.

```paragraph
t = [1, 2, 3, 4]
truncate t to 3
swap t[1] and t[3]
show t
clear t
show t
```

```text
[3, 2, 1]
[]
```

## size of, first of, last of

**Écriture** : `size of t` · `first of t` · `last of t` · `first 2 of t` · `last 2 of t` · `first (size of t) - 1 of t`

Le nombre d'éléments, le premier, le dernier, ou les premiers / derniers. Le nombre devant `of` peut être un calcul.

```paragraph
t = [5, 6, 7, 8]
show size of t
show first of t
show last 2 of t
```

```text
4
5
[7, 8]
```

## sum of, average of, top of, bottom of

**Écriture** : `sum of t` · `average of t` · `top of t` · `bottom 2 of t` · `top of t by champ`

La somme, la moyenne, le plus grand, les plus petits.

```paragraph
t = [4, 9, 1, 6]
show sum of t
show average of t
show top of t
show bottom 2 of t
```

```text
20
5
9
[1, 4]
```

## unique of, copy of

**Écriture** : `unique of t` · `copy of t`

Sans les doublons (dans l'ordre), ou une copie.

```paragraph
show unique of [1, 2, 1, 3, 2]
```

```text
[1, 2, 3]
```

## all of … where, count of … where, first of … where

**Écriture** : `all of t where condition` · `count of t where condition` · `first of t where condition`

Garde les éléments qui vérifient une condition, les compte, ou donne le premier. Dans la condition, `it` est l'élément regardé ; pour des objets, on peut écrire directement le nom d'un champ.

- **Erreurs** : `the condition of "where" must be true or false, found an int`, `"it" only exists inside a "where" condition, where it is the item looked at`.

```paragraph
t = [3, 8, 12, 5]
show all of t where it > 4
show count of t where it > 4
show first of t where it > 4
```

```text
[8, 12, 5]
3
8
```

## position of, next of, previous of

**Écriture** : `position of x in t` · `next of x in t` · `previous of x in t`

La position d'une valeur (0 si elle n'y est pas), l'élément après, l'élément avant.

```paragraph
t = ["a", "b", "c"]
show position of "b" in t
show position of "z" in t
show next of "a" in t
```

```text
2
0
b
```

## random of

**Écriture** : `random of t`

Un élément au hasard.

```paragraph
t = [7, 7, 7]
show random of t
```

```text
7
```

## | (enchaîner)

**Écriture** : `t | unique | sorted | first 3` · `t | all where it > 2` · `t | une_fonction`

Enchaîne des étapes : `x | étape` veut dire `étape of x`.

```paragraph
t = [5, 1, 5, 3, 9]
show t | unique | sorted | first 3
```

```text
[1, 3, 5]
```

## contains, is empty

**Écriture** : `t contains x` · `t is empty`

Demande si le tableau contient une valeur, ou s'il est vide.

```paragraph
t = [1, 2]
show t contains 2
show t is empty
```

```text
true
false
```
