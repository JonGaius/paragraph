# 15. Rien, ou quelque chose

Parfois, il n'y a pas de réponse : chercher un livre qui n'est pas dans la bibliothèque, lire la 9ᵉ case d'une liste de 3, transformer `"abc"` en nombre… Jusqu'ici, c'était une erreur. Ce chapitre présente `nothing`, la valeur qui veut dire « rien », et les outils qui vont avec.

## `safe` : rien plutôt qu'une erreur

```paragraph
tab = [10, 20, 30]
x = safe pick 9 of tab
y = safe pick 2 of tab
show x
show y
show safe "abc" as int
```

```text
nothing
20
nothing
```

`safe` devant une valeur veut dire : « si ça se passe mal, donne `nothing` au lieu d'une erreur ». Ça marche avec tout ce qui peut échouer : une position absente, une clé inconnue (`safe ages["Bob"]`), une conversion, `first of … where` sans résultat, une fonction qui déclenche une erreur…

## Vérifier avant d'utiliser

`x` peut valoir un nombre **ou** rien : son type est `int or nothing`. Paragraph refuse de s'en servir comme d'un nombre sans vérifier :

```paragraph
tab = [10, 20, 30]
x = safe pick 2 of tab
show x + 1
```

```text
Error at doc.parag, line 3, column 6: "x" can be an int or nothing: check it first, like "if x != nothing do … end"
```

Une fois vérifié, `x` est un `int` :

```paragraph
tab = [10, 20, 30]
x = safe pick 2 of tab
if x != nothing do
  show x + 1
else do
  show "no item"
end

y = safe pick 7 of tab
if y == nothing: show "no item 7"
```

```text
21
no item 7
```

Paragraph suit le chemin du programme :

- dans `if x != nothing`, `x` a une valeur ; dans le `else`, c'est `nothing` ;
- `x != nothing and x > 3` : à droite du `and`, `x` a déjà été vérifié ;
- après `if x == nothing: return` (ou `quit`), la suite sait que `x` a une valeur ;
- après `x = 5`, `x` est un `int`… jusqu'à ce qu'il change à nouveau.

## Déclarer avec `can be`

`is` dit ce qu'une variable **est**, `can be` ce qu'elle **peut être** :

```paragraph
found can be text or nothing
show found
found = "Dune"
show "{found} has {size of found} letters"
```

```text
nothing
Dune has 4 letters
```

Une variable `… or nothing` déclarée sans valeur commence à `nothing`.

## Une fonction qui peut ne rien trouver

```paragraph
define first_even with numbers to_do
  for_each n in numbers do
    if n mod 2 == 0: return n
  end
  return nothing
end

found = first_even([3, 5, 8, 9])
if found != nothing: show found * 10
show first_even([1, 3])
```

```text
80
nothing
```

Une fonction qui donne parfois un `int` et parfois `nothing` donne un `int or nothing`.

## Plusieurs types : `is`

Une variable peut aussi accepter plusieurs types. `is` teste lequel elle contient :

```paragraph
id can be int or text
id = 42
if id is int and id > 40: show "a big number"
id = "A-42"
if id is text: show "a code of {size of id} letters"
```

```text
a big number
a code of 4 letters
```

`a can be anything` accepte n'importe quelle valeur. Paragraph affiche alors un `hum`, parce qu'il faudra tester son type avec `is` avant de l'utiliser.

## Dans une liste ou un champ

Une liste peut contenir des valeurs qui « peuvent être » plusieurs choses. Le type s'écrit **entre parenthèses** : `array of (int or nothing)` est une liste de nombres où certaines cases sont vides (`array of int or nothing` voudrait dire « une liste, ou rien »).

```paragraph
scores is array of (int or nothing) = [12, nothing, 15]
add nothing to scores
total = 0
for_each s in scores do
  if s != nothing: total = total + s
end
show scores
show total
```

```text
[12, nothing, 15, nothing]
27
```

Un champ d'une classe aussi peut « être » plusieurs choses. Sans valeur, un champ `… or nothing` vaut `nothing` :

```paragraph
this is class Person with :
  name is text,
  boss can be Person or nothing,
close_class

ana has new Person("Ana")
tom has new Person(name: "Tom", boss: ana)
b = tom.boss
if b != nothing: show "{tom.name} works for {b.name}"
show ana.boss
```

```text
Tom works for Ana
nothing
```

Pour utiliser un champ ou une case qui peut valoir `nothing`, on le range d'abord dans une variable (`b = tom.boss`), puis on la vérifie : entre deux lignes, un champ peut changer, une variable vérifiée non.

## Chercher dans une liste d'objets

```paragraph
this is class Book with :
  title is text, pages is int,
close_class

library = [new Book("Dune", 412), new Book("Emma", 474)]
book = safe first of library where title == "Emma"
if book != nothing: show "{book.title}: {book.pages} pages"
missing = safe first of library where title == "Zorro"
show missing
```

```text
Emma: 474 pages
nothing
```

::: tip Pourquoi ne pas toujours donner `nothing` ?
Sans `safe`, `first of … where` et `pick` donnent une **erreur** quand il n'y a rien : la plupart du temps, c'est une erreur dans le programme, et mieux vaut le savoir tout de suite. `safe` dit, par écrit : « ici, rien est une réponse normale ». `position of`, lui, continue de donner `0` quand l'élément est absent (les positions commencent à 1).
:::

::: tip À retenir
- `nothing` : rien. `safe …` : `nothing` au lieu d'une erreur.
- `x can be int or nothing`, `id can be int or text`, `a can be anything`.
- Vérifier avant d'utiliser : `if x != nothing`, `if id is int`.
- Une fonction peut `return nothing`.
- `array of (int or nothing)`, et un champ `boss can be Person or nothing`.
:::

## Essaie

Écris une fonction `price_of` qui cherche un produit dans un dictionnaire `{"bread": 1.2, "milk": 0.9}` et donne `nothing` s'il n'existe pas. Affiche le prix de `"milk"`, puis `unknown` pour `"tea"`.

::: details Solution
```paragraph
define price_of with prices, product: return safe prices[product]

prices = {"bread": 1.2, "milk": 0.9}
p = price_of(prices, "milk")
if p != nothing: show p
q = price_of(prices, "tea")
if q == nothing: show "unknown"
```

```text
0.9
unknown
```
:::
