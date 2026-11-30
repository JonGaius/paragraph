# 8. Listes et dictionnaires

## Créer une liste

Une liste (un *tableau*, `array`) garde plusieurs valeurs **dans l'ordre**. Elle s'écrit entre crochets :

```paragraph
scores = [12, 7, 15]
names = ["Ana", "Tom"]
show scores
```

```text
[12, 7, 15]
```

Une longue liste peut s'écrire sur plusieurs lignes : entre `[` et `]`, les retours à la ligne ne comptent pas (entre `{` et `}` non plus, pour un dictionnaire).

```paragraph
colors = [
  "red", "green",
  "blue"
]
show size of colors
```

```text
3
```

Tous les éléments ont le **même type** : `[1, "a"]` est une erreur. Le type d'une liste s'écrit `array of int`, `array of text`…

Une liste vide doit annoncer son type, sinon Paragraph ne saurait pas ce qu'elle contiendra :

```paragraph
list is array of text = []
add "bread" to list
show list
```

```text
["bread"]
```

## Les positions commencent à 1

On compte comme dans la vie : le premier élément est à la position **1**.

| Écriture | Résultat avec `tab = [10, 20, 30, 40, 50]` |
|---|---|
| `tab[1]` ou `pick 1 of tab` | `10` |
| `first of tab`, `last of tab` | `10`, `50` |
| `tab[2 to 4]` ou `pick 2 to 4 of tab` | `[20, 30, 40]` |
| `first 2 of tab`, `last 2 of tab` | `[10, 20]`, `[40, 50]` |
| `size of tab` | `5` |
| `position of 30 in tab` | `3` (`0` si absent) |
| `tab contains 20` | `true` |
| `tab is empty` | `false` |

Une position en dehors de la liste est une erreur claire :

```text
Error at list.parag, line 2, column 9: tab has 5 items, there is no item 9
```

## Modifier une liste

Les **verbes** modifient la liste :

```paragraph
tab = [10, 20, 30]
add 40 to tab              #at the end#
add 5 to tab at 1          #at position 1#
add [50, 60] to tab        #several at once#
remove 30 from tab         #the first 30#
remove pick 1 of tab       #the item at position 1#
tab[1] = 11                #change an item#
replace 40 with 44 in tab
show tab
```

```text
[11, 20, 44, 50, 60]
```

| Verbe | Effet |
|---|---|
| `add x to tab`, `add x to tab at n` | ajoute à la fin, ou à une position |
| `remove x from tab`, `remove all x from tab` | retire la première valeur `x`, ou toutes |
| `remove pick n of tab`, `remove pick a to b of tab` | retire par position |
| `tab[n] = x` | remplace l'élément à la position `n` |
| `replace a with b in tab` (`replace all …`) | remplace une valeur (ou toutes) |
| `x = cut pick n of tab` | retire l'élément **et le donne** |
| `truncate tab to n` | garde les `n` premiers |
| `clear tab` | vide la liste |
| `sort tab`, `sort tab descending` | trie (croissant ou décroissant) |
| `reverse tab` | inverse l'ordre |

`remove x from tab` parle d'une **valeur**, `remove pick n of tab` d'une **position**.

## Calculer sur une liste

Les formes `… of tab` **lisent** sans modifier : elles donnent un résultat, et `tab` ne change pas.

```paragraph
scores = [12, 7, 15, 7, 20]
show sorted of scores
show unique of scores
show sum of scores
show average of scores
show top of scores
show top 2 of scores
show join scores with ", "
```

```text
[7, 7, 12, 15, 20]
[12, 7, 15, 20]
61
12.2
20
[20, 15]
12, 7, 15, 7, 20
```

| Forme | Donne |
|---|---|
| `sorted of tab`, `reversed of tab`, `unique of tab` | une copie triée, inversée, sans doublons |
| `copy of tab` | une copie |
| `sum of tab`, `average of tab` | la somme, la moyenne |
| `top of tab`, `bottom of tab` | le plus grand, le plus petit |
| `top n of tab`, `bottom n of tab` | les `n` plus grands, les `n` plus petits |
| `join tab with ", "` | un texte : `"12, 7, 15"` |
| `split "a,b,c" by ","` | une liste : `["a", "b", "c"]` |
| `tab + other` | les deux listes à la suite |

::: tip Verbe ou `of` ?
`sort tab` **trie** `tab`. `sorted of tab` **donne** une copie triée, sans toucher `tab`. C'est la même règle partout : un verbe modifie, `… of` lit.
:::

## Chercher : `where` et `it`

`where` garde les éléments qui respectent une condition. Dans la condition, `it` désigne l'élément regardé :

```paragraph
scores = [12, 7, 15, 7, 20]
show all of scores where it > 10
show count of scores where it == 7
show first of scores where it < 10
show last of scores where it > 10
```

```text
[12, 15, 20]
2
7
20
```

| Forme | Donne |
|---|---|
| `all of tab where …` | une liste de tous les éléments qui correspondent |
| `count of tab where …` | combien correspondent |
| `first of tab where …`, `last of tab where …` | le premier, le dernier qui correspond (erreur s'il n'y en a pas) |

## Enchaîner : `|`

Quand on combine plusieurs `… of`, on lit de droite à gauche. Avec `|`, on lit **dans l'ordre où les choses se passent** :

```paragraph
scores = [12, 7, 15, 7, 20]
show first 3 of sorted of unique of scores     #from right to left#
show scores | unique | sorted | first 3        #from left to right#
```

```text
[7, 12, 15]
[7, 12, 15]
```

« Prends `scores`, retire les doublons, trie, garde les 3 premiers. » `|` marche aussi avec tes fonctions : `4 | double_it` vaut `double_it(4)`.

## Parcourir une liste

```paragraph
list = ["bread", "milk"]
for_each item in list: show "- {item}"
```

```text
- bread
- milk
```

La boucle parcourt une copie de la liste : modifier `list` pendant la boucle ne la dérange pas.

## Transformer chaque élément : `each … becomes`

`each x of tab becomes …` fabrique une **nouvelle** liste, où chaque élément `x` est remplacé par ce qu'il devient :

```paragraph
prices = [10, 20, 30]
with_tax = each p of prices becomes p * 1.2
show with_tax
show each word of split "a bb ccc" by " " becomes size of word
show each l of "abc" becomes upper of l
show prices
```

```text
[12, 24, 36]
[1, 2, 3]
["A", "B", "C"]
[10, 20, 30]
```

La liste de départ ne change pas. Ça marche avec une liste, une `List`, un `Set` ou un texte (lettre par lettre).

## `=` copie

Donner une liste à une autre variable en fait une **copie** :

```paragraph
a = [1, 2]
b = a
add 3 to b
show a
show b
```

```text
[1, 2]
[1, 2, 3]
```

C'est pareil pour une fonction : elle reçoit une copie. Pour qu'elle modifie la liste elle-même, utilise `&` (voir [les fonctions](/learn/functions#modifier-une-variable)).

## Les dictionnaires

Un dictionnaire (`map`) associe des **clés** à des **valeurs** : un prénom à un âge, un produit à un prix…

```paragraph
ages = {"Ana": 30, "Tom": 25}
put 41 in ages at "Lea"        #add or change a key#
ages["Ana"] = 31               #the same, with brackets#
show ages["Ana"]
show ages contains "Tom"
remove "Tom" from ages
show ages
show keys of ages
```

```text
31
true
{"Ana": 31, "Lea": 41}
["Ana", "Lea"]
```

| Écriture | Effet |
|---|---|
| `{"Ana": 30}` | un dictionnaire ; le type est `map of text to int` |
| `m[k]` ou `pick k of m` | la valeur de la clé `k` (erreur si elle n'existe pas) |
| `put v in m at k`, `m[k] = v` | ajoute ou change une clé |
| `remove k from m` | retire une clé |
| `m contains k` | la clé existe-t-elle ? |
| `size of m`, `keys of m`, `values of m` | le nombre de clés, la liste des clés, des valeurs |

Les clés sont des `int`, des `text` ou des `letter`. Un dictionnaire vide s'annonce comme une liste vide : `prices is map of text to decimal = {}`.

Pour parcourir un dictionnaire, on parcourt ses clés :

```paragraph
prices = {"bread": 1.2, "milk": 0.9}
for_each product in keys of prices: show "{product}: {prices[product]}"
```

```text
bread: 1.2
milk: 0.9
```

## Des listes dans des listes

Une liste peut contenir d'autres listes : un tableau à deux dimensions, comme une grille ou un tableur.

```paragraph
grid = [[1, 2, 3], [4, 5, 6]]
show grid[2]
show grid[2][3]
grid[1][1] = 10
add 7 to grid[2]
show grid
for_each row in grid: show "{size of row} items: {row}"
```

```text
[4, 5, 6]
6
[[10, 2, 3], [4, 5, 6, 7]]
3 items: [10, 2, 3]
4 items: [4, 5, 6, 7]
```

- `grid[2]` est la deuxième ligne, `grid[2][3]` son troisième élément ;
- le type s'écrit `array of array of int` ; une liste vide s'annonce avec son type : `rows is array of array of text = []` ;
- un dictionnaire peut aussi contenir des listes : `map of text to array of int`.

`=` copie **tout**, y compris les listes qui sont dedans :

```paragraph
grid = [[1, 2], [3, 4]]
copy_of_grid = grid
row = grid[1]
grid[1][1] = 100
show copy_of_grid
show row
```

```text
[[1, 2], [3, 4]]
[1, 2]
```

Deux listes de listes se comparent par leur contenu : `grid contains [3, 4]` est vrai. En revanche, elles ne se trient pas (il n'y a pas d'ordre naturel entre deux listes).

::: tip À retenir
- `[…]` pour une liste, `{clé: valeur}` pour un dictionnaire ; une collection vide annonce son type.
- Les positions commencent à 1.
- Un verbe modifie (`add`, `remove`, `sort`…), `… of` lit (`sorted of`, `size of`…).
- `where` avec `it` pour chercher, `|` pour enchaîner.
- `=` copie une liste, et les listes qu'elle contient.
- `grid[2][3]` : une liste de listes.
- `each x of tab becomes x * 2` : une nouvelle liste transformée.
:::

## Essaie

Avec `temperatures = [18, 22, 25, 19, 30, 27]`, affiche la plus haute, la moyenne, les jours au-dessus de 24 degrés, et les 3 plus chaudes triées de la plus chaude à la moins chaude.

::: details Solution
```paragraph
temperatures = [18, 22, 25, 19, 30, 27]
show top of temperatures
show average of temperatures
show all of temperatures where it > 24
show top 3 of temperatures
```

```text
30
23.5
[25, 30, 27]
[30, 27, 25]
```
:::
