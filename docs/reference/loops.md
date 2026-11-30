# Répéter

## repeat … times

**Écriture** : `repeat n times: …` · `repeat n times do … end`

Répète un bloc un nombre de fois entier.

- **Erreurs** : `"repeat" needs a whole number of times, found a decimal`, `expected "times" after the number of repetitions, found ":"`.

```paragraph
repeat 3 times: show "hi"
```

```text
hi
hi
hi
```

## while

**Écriture** : `while condition: …` · `while condition do … end`

Répète tant que la condition est vraie (elle est testée avant chaque tour).

- **Erreurs** : `the condition of "while" must be true or false, found an int`.

```paragraph
n = 1
while n < 20: n = n * 2
show n
```

```text
32
```

## repeat until

**Écriture** : `repeat until condition: …` · `repeat until condition do … end`

Répète jusqu'à ce que la condition devienne vraie.

```paragraph
n = 10
repeat until n < 3: n = n - 4
show n
```

```text
2
```

## for_each … in (une plage)

**Écriture** : `for_each i in a to b` · `for_each i in a to b step s`

Parcourt les nombres de `a` à `b`, bornes comprises, en avançant de `s` (1 par défaut). Pour compter à rebours, le pas est négatif : `3 to 1 step -1`. Si la fin est déjà dépassée (`1 to 0`), la boucle ne fait aucun tour. Le compteur se lit, mais ne se change pas, et n'existe que dans la boucle.

- **Erreurs** : `"i" is the counter of a "for_each" (line 1), it cannot be changed`, `a range goes from a number to a number, found a text`.

```paragraph
for_each i in 1 to 9 step 4: show i
for_each i in 3 to 1 step -1: show i
for_each i in 1 to 0: show "never"
```

```text
1
5
9
3
2
1
```

## for_each … in (une liste, un texte, un choix)

**Écriture** : `for_each x in tableau` · `for_each lettre in texte` · `for_each c in Choix`

Parcourt les éléments d'une liste, les lettres d'un texte, ou les valeurs d'un [choix](/reference/objects#this-is-choice).

- **Erreurs** : `"for_each" goes through an array, a text or a range, found an int`, `… found a map of text to int (use "keys of")`.

```paragraph
for_each fruit in ["apple", "kiwi"]: show "- {fruit}"
for_each l in "abc": show l
```

```text
- apple
- kiwi
a
b
c
```

## end_here, skip

**Écriture** : `end_here` · `skip`

`end_here` sort de la boucle ; `skip` passe au tour suivant.

- **Erreurs** : `"skip" can only be used inside a loop (repeat, while, for_each)`.

```paragraph
for_each i in 1 to 10 do
  if i mod 2 == 0: skip
  if i > 5: end_here
  show i
end
```

```text
1
3
5
```

## each … becomes

**Écriture** : `each x of tableau becomes expression`

Fabrique une nouvelle liste : chaque élément transformé.

- **Donne** : un tableau.

```paragraph
prices = [10, 20, 30]
show each p of prices becomes p * 2
show each w of ["a", "bb"] becomes size of w
```

```text
[20, 40, 60]
[1, 2]
```
