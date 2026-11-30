# 3. Calculer et comparer

## Les opérations

| Symbole | Opération | Exemple | Résultat |
|---|---|---|---|
| `+` | addition | `7 + 2` | `9` |
| `-` | soustraction | `7 - 2` | `5` |
| `*` | multiplication | `7 * 2` | `14` |
| `/` | division | `7 / 2` | `3.5` |
| `^` | puissance | `2 ^ 3` | `8` |
| `mod` | reste de la division | `7 mod 2` | `1` |
| `-` devant | l'opposé | `-7` | `-7` |

`/` donne **toujours** un `decimal`, même entre deux `int` : `7 / 2` vaut `3.5`, et `6 / 2` vaut `3` (affiché sans virgule, mais c'est un `decimal`).

`mod` est un mot plutôt qu'un symbole : `10 mod 3` vaut `1` (10 = 3 × 3 + **1**). Il sert par exemple à savoir si un nombre est pair : `n mod 2 == 0`.

## L'ordre des calculs

Comme à l'école, certaines opérations passent avant les autres :

| Ordre | Opérations |
|---|---|
| 1 | `( )` |
| 2 | `^` |
| 3 | `-` devant (l'opposé) |
| 4 | `*` `/` `mod` |
| 5 | `+` `-` |

```paragraph
show 2 + 3 * 4        #3 * 4 first#
show (2 + 3) * 4      #the parentheses first#
show -2 ^ 2           #the power first, then the minus: -(2 ^ 2)#
show 2 ^ 3 ^ 2        #from right to left: 2 ^ 9#
```

```text
14
20
-4
512
```

::: tip Dans le doute, mets des parenthèses
Elles ne coûtent rien et rendent le calcul évident pour celui qui lit.
:::

## Les nombres à virgule

Les ordinateurs rangent les nombres à virgule en binaire, ce qui crée de minuscules erreurs d'arrondi : `0.1 + 0.2` ne vaut pas exactement `0.3`. Paragraph affiche 15 chiffres au plus, ce qui cache ces erreurs à l'affichage :

```paragraph
show 0.1 + 0.2
show 1 / 3
```

```text
0.3
0.333333333333333
```

Mais une comparaison avec `==` les voit (voir `~` plus bas).

## Comparer

Une comparaison donne `true` ou `false`.

| Symbole | Signification | Exemple | Résultat |
|---|---|---|---|
| `==` | égal | `3 == 3` | `true` |
| `!=` | différent | `3 != 3` | `false` |
| `<` | plus petit | `2 < 3` | `true` |
| `>` | plus grand | `2 > 3` | `false` |
| `<=` | plus petit ou égal | `3 <= 3` | `true` |
| `>=` | plus grand ou égal | `2 >= 3` | `false` |
| `~` | presque égal | `0.1 + 0.2 ~ 0.3` | `true` |

`=` **range** une valeur, `==` **compare**. Ce sont deux choses différentes.

`~` compare deux nombres avec une petite tolérance (un millionième de leur taille) : c'est la bonne façon de comparer des nombres à virgule.

```paragraph
show 0.1 + 0.2 == 0.3
show 0.1 + 0.2 ~ 0.3
```

```text
false
true
```

On compare **deux** valeurs à la fois. Pour vérifier qu'un nombre est entre deux autres, utilise `and` :

```paragraph
x = 3
show 1 < x and x < 5
```

```text
true
```

```paragraph
x = 3
show 1 < x < 5
```

```text
Error at calc.parag, line 2, column 12: compare two values at a time: write "a < b and b < c" instead of "a < b < c"
```

## Combiner des conditions : `and`, `or`, `not`

| Mot | Vrai quand | Exemple |
|---|---|---|
| `a and b` | les deux sont vrais | `age >= 18 and has_ticket` |
| `a or b` | au moins un est vrai | `day == "sat" or day == "sun"` |
| `not a` | `a` est faux | `not raining` |

`not` s'applique à toute la comparaison qui suit : `not age > 18` veut dire `not (age > 18)`. `and` passe avant `or` : `a or b and c` veut dire `a or (b and c)`.

`and` et `or` s'arrêtent **dès que la réponse est connue**. Ça permet de se protéger :

```paragraph
x = 0
show x != 0 and 10 / x > 1     #x != 0 is false: the division is not even done#
```

```text
false
```

## Poser une question : `?`

Pour ranger la réponse à une question dans une variable, termine-la par `?`. Il est facultatif, mais se lit bien :

```paragraph
age = 20
adult = age >= 18?
show adult
```

```text
true
```

Le `?` ne se met que derrière une comparaison (une valeur vraie ou fausse), et pas dans un `if` : on écrit `if age >= 18 do`, comme dans une phrase.

## Pas de conversion cachée

Un nombre n'est jamais vrai ou faux, et un texte n'est jamais un nombre :

```paragraph
show true + 1
```

```text
Error at calc.parag, line 1, column 11: "+" needs numbers, found a bool
```

::: tip À retenir
- `+ - * / ^ mod`, avec l'ordre des calculs de l'école ; `/` donne toujours un `decimal`.
- `==` compare, `=` range.
- `~` compare les nombres à virgule.
- `and`, `or`, `not` combinent des conditions et s'arrêtent dès que la réponse est connue.
- `?` termine une question : `adult = age >= 18?`.
:::

## Essaie

Un nombre `n = 2026`. Affiche s'il est pair, et s'il est entre 2000 et 2100.

::: details Solution
```paragraph
n = 2026
even = n mod 2 == 0?
show even
show n >= 2000 and n <= 2100
```

```text
true
true
```
:::
