# 6. Répéter

## `repeat … times` : un nombre de fois

```paragraph
repeat 3 times: show "Hello"
```

```text
Hello
Hello
Hello
```

Le nombre de fois doit être un **entier** (`int`). Il peut venir d'une variable ou d'un calcul : `repeat n times`, `repeat n * 2 times`. Avec 0 (ou un nombre négatif), le bloc ne s'exécute pas.

## `while` : tant que…

```paragraph
count = 0
while count < 3 do
  count = count + 1
  show count
end
```

```text
1
2
3
```

La condition est vérifiée **avant** chaque tour. Si elle est fausse dès le départ, le bloc ne s'exécute jamais.

## `repeat until` : jusqu'à ce que…

C'est l'inverse de `while` : on répète **jusqu'à ce que** la condition devienne vraie.

```paragraph
savings is decimal = 100
years = 0
repeat until savings >= 200 do
  savings = savings * 1.1
  years = years + 1
end
show "Doubled after {years} years"
```

```text
Doubled after 8 years
```

::: warning Attention
Si la condition ne change jamais, la boucle ne s'arrête jamais. Vérifie que le bloc fait avancer quelque chose (ici, `savings` grandit à chaque tour).
:::

## `for_each … in a to b` : parcourir des nombres

```paragraph
for_each i in 1 to 5: show i
```

```text
1
2
3
4
5
```

| Écriture | Donne |
|---|---|
| `1 to 5` | 1, 2, 3, 4, 5 (bornes comprises) |
| `0 to 100 step 25` | 0, 25, 50, 75, 100 |
| `3 to 1 step -1` | 3, 2, 1 (à rebours : un pas négatif) |
| `10 to 0 step -5` | 10, 5, 0 |
| `1 to 0` | rien : la fin est déjà dépassée |
| `0 to 1 step 0.25` | 0, 0.25, 0.5, 0.75, 1 |

Le nom après `for_each` est le **compteur**. On peut le lire, pas le modifier :

```paragraph
for_each i in 1 to 3: i = 5
```

```text
Error at loop.parag, line 1, column 23: "i" is the counter of a "for_each" (line 1), it cannot be changed
```

Le compteur n'existe que dans la boucle : après elle, son nom est libre.

```paragraph
for_each shelf in 1 to 2: show "shelf {shelf}"
shelf = "the big one"
show shelf
```

```text
shelf 1
shelf 2
the big one
```

## `for_each … in` : parcourir une liste ou un texte

`for_each` parcourt aussi les éléments d'une [liste](/learn/collections), ou les lettres d'un texte :

```paragraph
for_each fruit in ["apple", "pear", "kiwi"]: show "- {fruit}"
for_each l in "abc": show l
```

```text
- apple
- pear
- kiwi
a
b
c
```

## `end_here` et `skip`

| Mot | Effet |
|---|---|
| `end_here` | sort de la boucle tout de suite |
| `skip` | passe directement au tour suivant |

```paragraph
for_each n in 1 to 20 do
  if n mod 2 == 0: skip       #even numbers: next turn#
  if n > 9: end_here          #too big: stop#
  show n
end
```

```text
1
3
5
7
9
```

Ils agissent sur la boucle **la plus proche** : dans deux boucles l'une dans l'autre, `end_here` ne sort que de celle de l'intérieur.

## Une boucle peut ne jamais tourner

Une variable qui reçoit sa première valeur **dans** une boucle n'est pas sûre d'en avoir une après, car la boucle a pu tourner zéro fois :

```paragraph
for_each i in 1 to 3: last_seen = i
show last_seen
```

```text
Error at loop.parag, line 2, column 6: "last_seen" may have no value here: it only gets one inside the "for_each" at line 1
```

Donne-lui une valeur avant la boucle : `last_seen = 0`.

::: tip À retenir
- `repeat n times`, `while condition`, `repeat until condition`.
- `for_each i in a to b [step s]` pour des nombres, `for_each x in liste` pour une liste ou un texte.
- `end_here` sort de la boucle, `skip` passe au tour suivant.
- `:` pour une instruction, `do … end` pour plusieurs.
:::

## Essaie

Affiche la table de 7, de `7 x 1 = 7` à `7 x 10 = 70`, puis la somme des nombres de 1 à 100.

::: details Solution
```paragraph
for_each i in 1 to 10: show "7 x {i} = {7 * i}"

total = 0
for_each k in 1 to 100: total = total + k
show total
```

```text
…
7 x 10 = 70
5050
```
:::
