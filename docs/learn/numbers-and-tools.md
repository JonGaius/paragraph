# 12. Nombres et outils du quotidien

## Tous les types de nombres

Jusqu'ici, on a utilisé `int` et `decimal`. Paragraph en connaît d'autres, pour choisir la taille ou la précision :

| Type | Ce que c'est | Plage |
|---|---|---|
| `tinyint` | entier, 8 bits | -128 à 127 |
| `smallint` | entier, 16 bits | -32 768 à 32 767 |
| `int` | entier, 32 bits | environ ±2,1 milliards |
| `bigint` | entier, 64 bits | environ ±9,2 milliards de milliards |
| `unsigned tinyint`, `unsigned smallint`, `unsigned int`, `unsigned bigint` | entier sans signe | de 0 à 255, 65 535, 4,3 milliards… |
| `float` | nombre à virgule, peu précis (7 chiffres) | |
| `decimal` | nombre à virgule (15 chiffres) | |
| `exact` | nombre exact, au millionième près, **pour l'argent** | jusqu'à environ 9 223 milliards |

### Sortir de la plage est une erreur

Un nombre qui ne tient pas dans son type n'est jamais coupé ou faussé en silence : c'est une erreur claire.

```paragraph
stock is tinyint = 120
stock = stock + 7
show stock
try_it: stock = stock + 10
if_wrong with problem: show problem
```

```text
127
137 does not fit in a tinyint (-128 to 127)
```

Un nombre écrit tel quel est vérifié avant même de lancer le programme : `small is tinyint = 300` est refusé tout de suite.

Les calculs entre entiers donnent un `int`. Le résultat est vérifié quand on le range dans une variable plus petite.

::: tip bigint, unsigned bigint, exact
Ces trois types sont rangés comme de vrais entiers de 64 bits : un `bigint` est exact jusqu'au bout de sa plage (9 223 372 036 854 775 807), et un calcul qui dépasse est une erreur claire, au moment même :

```paragraph
big is bigint = 9007199254740993
show big + 2
max is bigint = 9223372036854775807
try_it: show max + 1
if_wrong with problem: show problem
```

```text
9007199254740995
the result is too big for a bigint (beyond 9223372036854775807)
```

Les autres nombres (`int`, `decimal`…) sont des nombres à virgule de 64 bits : un `int` y tient toujours exactement.
:::

### `exact` : compter l'argent juste

Les nombres à virgule ordinaires font de minuscules erreurs d'arrondi : `0.1 + 0.2` ne vaut pas exactement `0.3`. Un `exact` compte en millionièmes, sans erreur :

```paragraph
a is exact = 0.1
b is exact = 0.2
show a + b == 0.3
show 0.1 + 0.2 == 0.3

price is exact = 19.99
show price * 3
```

```text
true
false
59.97
```

Un `exact` se calcule avec d'autres `exact`, avec des entiers, et avec des nombres écrits tels quels. Le mélanger avec une variable `decimal` demande une conversion : `d as exact` ou `price as decimal`.

### `float`

Un `float` prend moins de place mais ne garde que 7 chiffres environ. Il s'affiche avec 7 chiffres :

```paragraph
f is float = 0.1
show f
```

```text
0.1
```

## Pourcentages et factorielle

`20%` vaut `0.2`. Après un `+` ou un `-`, il s'applique au nombre de gauche :

```paragraph
price = 80
show price * 20%
show price - 10%
show price + 10%
show 5!
```

```text
16
72
88
120
```

Une constante faite d'un pourcentage marche de la même façon :

```paragraph
TAX is always 20%
price is exact = 12.50
show price + TAX
```

```text
15
```

`5!` est la factorielle : 5 × 4 × 3 × 2 × 1.

## Arrondir

| Écriture | Résultat |
|---|---|
| `rounded of 3.14159 to 2` | `3.14` |
| `rounded of 2.5` | `3` (à l'entier le plus proche) |
| `floor of 3.7`, `ceil of 3.2` | `3`, `4` (vers le bas, vers le haut) |
| `abs of -5` | `5` |
| `root of 16` | `4` (la racine carrée) |
| `round x to 2` | arrondit la **variable** `x` elle-même |

Même règle que pour les listes : `round x` est un verbe et modifie `x`, `rounded of x` donne un résultat sans toucher `x`.

## Convertir

En plus des conversions du [chapitre 11](/learn/built-ins#convertir-as) :

| Écriture | Donne |
|---|---|
| `3.99 as tinyint` | `3` (la partie entière, vérifiée) |
| `price as decimal`, `x as exact` | passer de `exact` à `decimal` et inversement |
| `255 as hex`, `255 as binary` | `"FF"`, `"11111111"` |
| `convert n in int` | change le **type de la variable** `n` |

```paragraph
n = "42"
convert n in int
show n + 1
```

```text
43
```

`convert` change le type d'une variable pour toute la suite du programme. Il est interdit dans un `if`, une boucle ou un `try_it` : la variable aurait un type différent selon le chemin suivi.

## Le texte

| Écriture | Résultat |
|---|---|
| `upper of "hello"`, `lower of "HeLLo"` | `"HELLO"`, `"hello"` |
| `capitalize of "paragraph"` | `"Paragraph"` |
| `trim of "  hi  "` | `"hi"` (sans les espaces autour) |
| `name starts_with "A"`, `file ends_with ".parag"` | vrai ou faux |
| `code matches "AB-###"` | vrai ou faux, selon un motif |

Un motif est un texte où trois caractères sont spéciaux :

| Dans le motif | Remplace |
|---|---|
| `*` | n'importe quel texte, même vide |
| `_` | exactement une lettre |
| `#` | exactement un chiffre |

```paragraph
show "AB-123" matches "AB-###"
show "notes.parag" matches "*.parag"
show "  promo  " | trim | upper
```

```text
true
true
PROMO
```

## Plus grand, plus petit, et quelques outils

```paragraph
scores = [12, 7, 15]
show max of scores
show min of scores
show product of scores
show max of ["pear", "fig"]
show clamp(25, 0, 20)
show gcd(84, 36)
```

```text
15
7
1260
pear
20
12
```

| Écriture | Donne |
|---|---|
| `max of tab`, `min of tab` | le plus grand, le plus petit élément (nombres ou textes) |
| `product of tab` | tous les nombres multipliés |
| `clamp(x, low, high)` | `x`, gardé entre `low` et `high` |
| `gcd(a, b)` | le plus grand diviseur commun |

Ces fonctions sont écrites **en Paragraph**, dans la bibliothèque standard (`src/library/core.parag`) : chaque programme peut s'en servir sans `use`. Une fonction du programme qui porte le même nom passe avant.

## Le hasard

| Écriture | Donne |
|---|---|
| `random 1 to 6` | un entier entre 1 et 6 |
| `random decimal` | un nombre entre 0 et 1 |
| `random of tab` | un élément au hasard |
| `shuffle tab` | mélange la liste |

## Attendre, demander

```paragraph
wait 2 seconds
name = ask("Your name?")
show "Hello {name}!"
```

- `wait` met le programme en pause pendant une durée ;
- `ask` affiche une question, attend que l'utilisateur tape une ligne, et donne ce texte.

## Les listes : voisins et échanges

```paragraph
queue = ["Ana", "Tom", "Lea"]
add "Max" behind "Tom" in queue
add "Zoe" ahead of "Ana" in queue
show queue
show next of "Tom" in queue
show previous of "Tom" in queue
swap queue[1] and queue[5]
show queue
```

```text
["Zoe", "Ana", "Tom", "Max", "Lea"]
Max
Ana
["Lea", "Ana", "Tom", "Max", "Zoe"]
```

`swap a and b` échange deux variables, ou deux éléments d'une liste.

## Afficher joliment

```paragraph
this is class Book with :
  title is text, pages is int,
close_class

library = [new Book("Dune", 412), new Book("The Little Prince", 96)]
show library as table
```

```text
title              pages
Dune               412
The Little Prince  96
```

| Écriture | Effet |
|---|---|
| `show liste as table` | une liste d'objets en colonnes |
| `show bold "Title"` | en gras |
| `show "Error" in red` | en couleur : `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray` |

Le gras et les couleurs n'apparaissent que dans un vrai terminal : si la sortie est enregistrée dans un fichier, le texte reste simple.

::: tip À retenir
- Des entiers de toutes les tailles, vérifiés quand on les range ; `exact` pour l'argent.
- `20%`, `5!`, `rounded of`, `floor of`, `ceil of`, `abs of`, `root of`, `round x to 2`.
- `upper of`, `trim of`, `starts_with`, `matches` avec `*`, `_` et `#`.
- `random 1 to 6`, `random of tab`, `shuffle tab`, `wait 2 seconds`, `ask("…")`.
- `add … behind`, `next of`, `swap`, `show … as table`, `show … in red`.
:::

## Essaie

Un article coûte `24.90` (en `exact`). Affiche son prix pour 3 articles, puis avec une remise de 15 %, arrondi au centime.

::: details Solution
```paragraph
price is exact = 24.90
total = price * 3
show total
discounted = (total - 15%) as decimal
show rounded of discounted to 2
```

```text
74.7
63.5
```
:::
