# Avancement

| Version | Contenu | État |
|---|---|---|
| **v0.1** | Nombres, `+ - * /`, `( )`, `-` unaire, `show`, compilé en assembleur x86-64 | ✅ Fait |
| **v0.2** | Variables, `=`, `is` (`int`, `decimal`), `always`, commentaires `#…#`, `;`, `^`, `mod` | ✅ Fait |
| **v0.3** | `bool`, comparaisons, `~`, `if` / `but if` / `else`, `and` / `or` / `not`, `?` | ✅ Fait |
| **v0.4** | `text`, `letter`, interpolation `{ }`, caractères spéciaux, texte sur plusieurs lignes, `+` entre textes | ✅ Fait |
| **v0.5** | `repeat`, `while`, `until`, `end_here`, `skip`, plages, `depending_on`, blocs d'une ligne avec `:` | ✅ Fait |
| **v0.6** | Fonctions, paramètres par défaut, plusieurs valeurs de retour, `paragraph help`, `to_do` / `do_it`, `&` | ✅ Fait |
| **v0.7** | Tableaux, `map`, `for_each` sur une liste, opérations sur les collections, `where`, `top`, `\|`, texte comme suite de lettres | ✅ Fait |
| **v0.8** | Erreurs : `hum`, `oops`, `check`, `try_it` (`if_wrong`, `if_good`, `anyway`), `retry`, `test` | ✅ Fait |
| **v0.9** | Classes, héritage, objet unique, `has`, `my`, `create`, `private`, `readonly`, `choice`, `@`, `… by` | ✅ Fait |
| **v0.10** | Objets intégrés : `List`, `Set`, `Document` (JSON), `Date`, `Time`, `DateTime`, `Duration`, unités, `as` | ✅ Fait |
| **v0.11** | Types numériques, `exact`, `convert`, `%`, `!`, arrondis, texte, hasard, `wait`, `ask`, `as table`, couleurs | ✅ Fait |
| **v0.12** | `bof`, permissions, `$`, fichiers, dossiers, `get`, `launch`, `use`, `public`, `quit` | ✅ Fait |
| **v0.13** | `when … changes`, `every`, `pause` / `resume` / `stop`, `wait until`, `unsafe`, « did you mean » | ✅ Fait |
| **v0.14** | La mémoire : ramasse-miettes, tableaux de tableaux, copies profondes | ✅ Fait |
| **v0.15** | `nothing`, `can be`, `safe`, `is` | ✅ Fait |
| **v0.16** | Capacités et polymorphisme, `is` sur les objets, `&` / `unlink`, `lock` / `unlock` | ✅ Fait |
| **v0.17** | Vrais entiers 64 bits, `launch` sans Node, plusieurs erreurs à la fois, Linux | ✅ Fait |
| **v0.18** | Le shell (`paragraph shell`) et `pause` | ✅ Fait |
| **v1.0** | `can be` dans les tableaux et les champs, `each … becomes`, `65 as letter` / `code of` : Paragraph complet, compilé en natif | ✅ Fait |
| **v1.1** | Les fonctions : actions avec paramètres et résultats, copies des variables autour, fonctions données en valeur | ✅ Fait |
| **v1.2** | Actions mêlées, trier selon une règle, installateur | ✅ Fait |
| **v1.3** | Paragraph en français, bibliothèque standard écrite en Paragraph | ✅ Fait |
| **v1.4** | Des tâches qui avancent à tour de rôle : `in_background`, `wait for` | ✅ Fait |
| **v1.5** | `gives`, `take … from` ; début du bootstrap : le lexer, le parser et le début du vérificateur écrits en Paragraph | ✅ Fait |

## Ce que fait le compilateur aujourd'hui

```text
show 2 + 3 * 4        →  14
show (2 + 3) * 4      →  20
show -7 / 2           →  -3.5
show 0.1 + 0.2        →  0.3
show 4 / 0            →  Error at …, line 1, column 8: cannot divide by zero
```

## Limites connues

Elles sont détaillées, avec leur correction, dans la [section 19 de la spécification](/language/spec#_19-limites-actuelles-et-corrections-prevues) :

| Limite | Corrigée en |
|---|---|
| ~~La mémoire n'est jamais libérée~~ | ✅ v0.14 (ramasse-miettes) |
| ~~Pas de tableau de tableaux~~ | ✅ v0.14 |
| ~~Pas de `nothing`~~ | ✅ v0.15 |
| ~~Pas de polymorphisme~~ | ✅ v0.16 |
| ~~`bigint` exact seulement jusqu'à 2^53~~ | ✅ v0.17 |
| ~~`launch` a besoin de Node, le compilateur s'arrête à la première erreur~~ | ✅ v0.17 (sauf un `launch` dont le nom est calculé) |
| Mac Intel et Linux x86-64 (les 61 programmes de test tournent sous Linux : `npm run test:linux`) | Mac ARM après v1.0 |
| Une seule chose à la fois (les minuteurs tournent pendant les attentes) | voulu ; tâches en parallèle après v1.0 |

## Exemple v0.2

```paragraph
PI is always 3.14159

radius is decimal = 2.5
sides is int = 6

area = PI * radius ^ 2
show area                 #19.6349375#
show sides ^ 2            #36#
show 17 mod 5; show 2 ^ 10
```

## Exemple v0.3

```paragraph
temperature is decimal = 23.5
raining is bool = false

warm = temperature > 20?
show warm                     #true#

if temperature >= 30 do
  advice = 2
but if warm and not raining do
  advice = 3
else do
  advice = 4
end
show advice                   #3#
```

## Exemple v0.4

```paragraph
name = "Ana"
initial is letter = 'A'
age is int = 30

show "Hello {name}!"                       #Hello Ana!#
show "Next year:{tab}{age + 1}"
show "She said {quote}welcome{quote}."
show name + " " + "Lopez"                  #Ana Lopez#

card = "
    Name: {name}
    Initial: {initial}
  "
show card
```

## Exemple v0.5

```paragraph
name = "Ana"
repeat 3 times: show "Hello {name}"

for_each i in 1 to 5: show "7 x {i} = {7 * i}"
for_each s in 3 to 1: show "{s}…"

for_each n in 1 to 20 do
  if n mod 2 == 0: skip
  if n > 9: end_here
  show "odd: {n}"
end

depending_on day do
  is "sat", "sun": show "Weekend!"
  otherwise: show "Work day"
end
```

## Exemple v0.6

```paragraph
TAX is always 0.2

define with_tax with price: return price * (1 + TAX)

define fact with n to_do
  "The factorial."
  if n <= 1: return 1
  return n * fact(n - 1)
end

define min_max with a, b to_do
  if a < b: return a, b
  return b, a
end

define add_points with &score, points = 10: score = score + points

show "10! = {fact(10)}"
low, high = min_max(42, 7)
score = 0
add_points(&score)
add_points(&score, points: 5)

celebrate = to_do: show "Well done!"
if score > 10: do_it celebrate
```

## Exemple v0.7

```paragraph
scores = [12, 7, 15, 7, 20]
show "Best: {top of scores}, average: {average of scores}"
show "Sorted, without doubles: {scores | unique | sorted}"

good = all of scores where it >= 12
show "Good scores: {join good with ", "}"

list is array of text = []
add "bread" to list
add "eggs" to list at 1
for_each item in list: show "- {item}"

prices = {"bread": 1.2, "milk": 0.9}
put 2.5 in prices at "eggs"

word = "Paragraph"
show "{word} has {size of word} letters"
```

Reporté à plus tard : `next` / `previous`, `behind` / `ahead of`, `swap`, `shuffle` (avec le hasard), `sort … by` et `top … by` (avec les objets), et `nothing` (en attendant, `position of` donne 0 si l'élément est absent).

## Exemple v0.8

```paragraph
define safe_divide with a, b to_do
  check b != 0, "cannot divide {a} by zero"
  return a / b
end

try_it do
  show safe_divide(1, 0)
if_wrong with problem do
  show "Problem: {problem}"
anyway do
  show "Done"
end

test "safe_divide divides": check safe_divide(9, 3) == 3
```

Reporté : `safe` (il renvoie `nothing`, qui arrivera avec `can be`) et `pause` (il demande un shell interactif).

## Exemple v0.9

```paragraph
this is choice Status between: to_read, reading, finished

this is class Book with :
  title is text, pages is int = 0,
  status is Status = Status.to_read,
  readonly rating is int = 0,
  define rate with stars to_do
    check stars >= 1 and stars <= 5
    my rating = stars
    my status = Status.finished
  end
close_class

this is object shelf with :
  books is array of Book = [],
close_object

add new Book("Dune", 412) to shelf.books
dune has first of shelf.books where title == "Dune"
dune.rate(5)
show (top of shelf.books by pages).title
```

Reporté : les capacités (`ability` / `can`) et le polymorphisme (un `Student` là où on attend une `Person`), `linked` / `unlink`, `lock` / `unlock`.

## Exemple v0.10

```paragraph
start = new Date(2026, 12, 1)
books has new List("Dune", "1984")
day = start
for_each title in books do
  show "{title}: from {day} to {day + 9 days}"
  day = day + 10 days
end

profile has new Document
profile.reading.current = "Dune"
saved has `{"name": "Tom", "pages_left": 45}` as Document
show "{saved.name}: about {saved.pages_left as int * 2 minutes} left"
```

Décision : `Date`, `Time`, `DateTime` et `Duration` se rangent avec `=` (elles ne changent jamais) ; `has` est pour ce qui change (`List`, `Set`, `Document`, les classes). Reporté à la v0.12 : `$today`, `$now`.

## Exemple v0.11

```paragraph
this is class Item with :
  name is text, price is exact = 0, quantity is tinyint = 1,
close_class

basket = [new Item("Bread", 1.20, 2), new Item("Coffee", 7.99, 3)]
show basket as table

total is exact = 0
for_each item in basket: total = total + item.price * item.quantity
show "With the 10% discount: {total - 10%}"

code = "  promo-2026  " | trim | upper
if code matches "PROMO-####": show bold "Code accepted" in green
```

Limite connue : tous les nombres sont des nombres à virgule 64 bits à l'intérieur, donc un `bigint` est exact jusqu'à 2^53.
