# 9. Erreurs et tests

Paragraph distingue trois choses :

| | Que se passe-t-il ? | Exemple |
|---|---|---|
| **Avertissement** (`hum`) | un message, et le programme **continue** | une valeur étrange |
| **Erreur** | le programme **s'arrête**, sauf si un `try_it` la rattrape | une division par zéro |
| **Test** | une vérification que tu écris, lancée à part | `check plus(2, 3) == 5` |

## Plusieurs erreurs à la fois

Avant de lancer un programme, Paragraph le vérifie en entier et montre **toutes** ses erreurs de sens (jusqu'à 10), pas seulement la première :

```text
Error at shop.parag, line 2, column 6: unknown variable "y"
  show y
       ^
Error at shop.parag, line 5, column 8: "+" needs numbers, found a bool
  show x + true
         ^
2 errors
```

Une erreur qui n'est que la conséquence d'une autre (une variable qui n'a pas pu être créée, par exemple) n'est pas répétée. Les fautes d'écriture (une parenthèse oubliée…) sont montrées une à la fois.

## `hum` : prévenir sans s'arrêter

```paragraph
age = 130
if age > 120: hum "age looks strange: {age}"
show "the program continues"
```

```text
the program continues
hum (warn.parag, line 2): age looks strange: 130
```

Le `hum` s'affiche à part, sur la sortie des erreurs, en jaune dans un terminal.

## `oops` : déclencher une erreur

```paragraph
quantity = -3
if quantity < 0: oops "a quantity cannot be negative"
show "not reached"
```

```text
Error at stock.parag, line 2, column 18: a quantity cannot be negative
```

## `check` : vérifier une condition

`check` est un raccourci : si la condition est fausse, c'est une erreur.

```paragraph
define safe_divide with a, b to_do
  check b != 0, "cannot divide {a} by zero"
  return a / b
end
show safe_divide(10, 4)
show safe_divide(1, 0)
```

```text
2.5
Error at maths.parag, line 2, column 3: cannot divide 1 by zero
```

Sans message, `check` écrit lui-même la condition qui a échoué :

```paragraph
check 1 == 2
```

```text
Error at check.parag, line 1, column 1: check failed: 1 == 2
```

## `try_it` : rattraper une erreur

`try_it` **essaie** un bloc. Si une erreur arrive, n'importe où dedans (même au fond d'une fonction), le programme ne s'arrête pas : il va dans `if_wrong`.

```paragraph
try_it do
  show 10 / 0
if_wrong with problem do
  show "Problem: {problem}"
end
show "the program continues"
```

```text
Problem: cannot divide by zero
the program continues
```

`with problem` range le message de l'erreur dans une variable (tu choisis le nom).

### Les quatre parties

| Partie | Quand elle s'exécute |
|---|---|
| `try_it` | toujours, en premier |
| `if_wrong` | si une erreur est arrivée |
| `if_good` | si tout s'est bien passé |
| `anyway` | à la fin, dans tous les cas |

Elles viennent dans cet ordre, et seul `try_it` est obligatoire.

```paragraph
try_it do
  result = 10 / 4
if_wrong with problem do
  show "Problem: {problem}"
if_good do
  show "Result: {result}"
anyway do
  show "Done"
end
```

```text
Result: 2.5
Done
```

Comme `if`, chaque partie peut tenir sur une ligne avec `:` (et alors pas de `end`) :

```paragraph
try_it: value = 10 / 0
if_wrong: value = 0
show value
```

```text
0
```

::: warning Une erreur sans `if_wrong`
Sans `if_wrong`, l'erreur n'est pas rattrapée : `anyway` s'exécute, puis l'erreur continue son chemin et arrête le programme.
:::

### Toutes les erreurs se rattrapent

Les erreurs que tu déclenches (`oops`, `check`) comme celles que Paragraph trouve en route (division par zéro, position hors d'une liste, clé absente d'un dictionnaire…) :

```paragraph
tab = [1, 2]
try_it: show tab[9]
if_wrong with problem: show problem
```

```text
tab has 2 items, there is no item 9
```

### `retry` : réessayer

Dans `if_wrong`, `retry n times` relance le bloc `try_it`, au plus `n` fois. Après le dernier essai, l'erreur continue son chemin.

```paragraph
attempts = 0
try_it do
  attempts = attempts + 1
  if attempts < 3: oops "not ready yet"
  show "Ready after {attempts} attempts"
if_wrong do
  retry 5 times
end
```

```text
Ready after 3 attempts
```

## Les tests

Un **test** vérifie qu'une partie de ton programme fait ce que tu attends. Les tests s'écrivent dans le même fichier que le code, avec `test`, et contiennent des `check` :

```paragraph
define plus with a, b: return a + b

show plus(2, 3)

test "addition works" do
  check plus(2, 3) == 5
  check plus(-1, 1) == 0
end

test "decimals are close enough": check plus(0.1, 0.2) ~ 0.3
```

Un `launch` normal **ignore** les tests. Pour les lancer :

```sh
node bin/paragraph.js test maths.parag
```

```text
✓ addition works
✓ decimals are close enough
2 tests passed
```

Quand un test échoue, son nom et la raison sont affichés :

```text
✓ addition works
✗ tax: with_tax(100) should be 120
1 test passed, 1 failed
```

- Les tests voient les fonctions et les constantes du programme, mais pas ses variables, et le programme lui-même ne s'exécute pas.
- Chaque test est indépendant : une erreur dans un test le fait échouer, sans arrêter les autres.
- Le nom d'un test est un texte simple, sans `{…}`.

::: tip À retenir
- `hum "…"` prévient, `oops "…"` arrête, `check condition, "…"` vérifie.
- `try_it` / `if_wrong with problem` / `if_good` / `anyway` rattrapent une erreur.
- `retry n times` réessaie.
- `test "nom" do … end`, lancés avec la commande `test`.
:::

## Essaie

Écris une fonction `percent with part, total` qui vérifie que `total` n'est pas zéro, puis un test qui vérifie que `percent(1, 4)` vaut 25 et un autre qui vérifie qu'un total de zéro est bien refusé.

::: details Solution
```paragraph
define percent with part, total to_do
  check total != 0, "the total cannot be zero"
  return part / total * 100
end

test "a quarter is 25 percent": check percent(1, 4) == 25

test "a total of zero is refused" do
  refused = false
  try_it: x = percent(1, 0)
  if_wrong: refused = true
  check refused
end
```
:::
