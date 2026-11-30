# 5. Décider

## `if` : faire quelque chose seulement si…

```paragraph
age = 20
if age >= 18: show "adult"
```

```text
adult
```

La condition doit être **vraie ou fausse** : une comparaison, un `bool`, ou une combinaison avec `and`, `or`, `not`.

## Deux façons d'écrire un bloc : `:` ou `do … end`

C'est une règle qui vaut pour **tous** les blocs de Paragraph (`if`, `repeat`, `while`, `for_each`, `define`…) :

| Forme | Quand | Exemple |
|---|---|---|
| `:` puis une instruction **sur la même ligne** | une seule instruction | `if ok: show "yes"` |
| `do` … `end` | plusieurs instructions | voir ci-dessous |

```paragraph
age = 20
if age >= 18 do
  show "adult"
  show "can vote"
end
```

L'indentation (les espaces au début des lignes) n'est pas obligatoire, mais elle rend le bloc lisible.

::: warning Attention
Après `:`, l'instruction doit être sur la **même** ligne. Pour plusieurs lignes, utilise `do … end` :

```text
Error at decide.parag, line 1, column 15: after ":", write the instruction on the same line, or use "do … end" for several lines
```
:::

## `else` et `but if` : les autres cas

```paragraph
age = 15
if age < 13 do
  show "child"
but if age < 18 do
  show "teenager"
else do
  show "adult"
end
```

```text
teenager
```

- `but if` ajoute un cas (autant que tu veux) ;
- `else` est le dernier cas, quand aucun autre ne marche ;
- **un seul** cas s'exécute : le premier qui est vrai ;
- tous les cas s'écrivent avec `do`, et un seul `end` ferme le tout.

Un `if` d'une ligne (`if …: …`) est **seul** : il n'a ni `but if` ni `else`. Pour d'autres cas, écris le `if` avec `do … end` :

```paragraph
if age < 13: show "child"
else: show "not a child"
```

```text
Error at decide.parag, line 2, column 1: a one-line "if …:" cannot have an "else": write the "if" with "do … end"
```

Ainsi, un `else` appartient toujours au `if … do` qui l'entoure, sans hésitation possible.

## Un `if` dans un `if`

```paragraph
age = 20
has_ticket = true
if age >= 18 do
  if has_ticket do
    show "welcome"
  else do
    show "buy a ticket first"
  end
end
```

```text
welcome
```

## `depending_on` : comparer une valeur à plusieurs possibilités

Quand on compare **une même valeur** à beaucoup de possibilités, `depending_on` est plus lisible qu'une longue suite de `but if` :

```paragraph
day = "sat"
depending_on day do
  is "sat", "sun": show "weekend"
  is "fri": show "almost there"
  otherwise: show "work day"
end
```

```text
weekend
```

- chaque branche commence par `is`, suivi d'une ou plusieurs valeurs séparées par des virgules ;
- pour les nombres, une branche peut être une **plage** `a to b` (bornes comprises) ;
- `otherwise` (facultatif) est le cas par défaut ;
- seule la première branche qui correspond s'exécute.

Une branche de plusieurs lignes s'écrit avec `:` en fin de ligne. Elle continue jusqu'à la branche suivante :

```paragraph
age = 15
depending_on age do
  is 0 to 12: show "child"
  is 13 to 17:
    show "teenager"
    show "almost an adult"
  otherwise: show "adult"
end
```

```text
teenager
almost an adult
```

## Une variable qui n'a de valeur que dans certains cas

Si une variable reçoit sa première valeur dans un seul cas d'un `if`, elle peut ne pas en avoir après :

```paragraph
age = 15
if age >= 18: status = "adult"
show status
```

```text
Error at decide.parag, line 3, column 6: "status" may have no value here: it only gets one inside the "if" at line 2
```

Une variable créée dans un bloc n'existe que dans ce bloc. Donne-lui une valeur dans **tous** les cas (avec un `else`), ou avant le `if` :

```paragraph
age = 15
if age >= 18 do
  status = "adult"
else do
  status = "minor"
end
show status
```

Comme une variable vit dans son bloc, deux blocs peuvent avoir chacun la leur, du même nom :

```paragraph
if true do
  label = "first"
  show label
end
if true do
  label = 2
  show label
end
```

```text
first
2
```

::: tip À retenir
- `if condition: instruction` (seul), ou `if condition do … end`.
- `but if` pour d'autres cas, `else` pour le dernier, avec `do`.
- La règle `:` / `do … end` vaut pour tous les blocs.
- `depending_on valeur do`, avec des branches `is …:` et `otherwise:`.
- La condition est toujours vraie ou fausse : `if x do` est refusé si `x` est un nombre.
:::

## Essaie

Avec une note `grade = 14` sur 20, affiche `excellent` à partir de 16, `good` à partir de 12, `ok` à partir de 10, sinon `not yet`. Fais-le une fois avec `if`, une fois avec `depending_on`.

::: details Solution
```paragraph
grade = 14
if grade >= 16 do
  show "excellent"
but if grade >= 12 do
  show "good"
but if grade >= 10 do
  show "ok"
else do
  show "not yet"
end

depending_on grade do
  is 16 to 20: show "excellent"
  is 12 to 15: show "good"
  is 10 to 11: show "ok"
  otherwise: show "not yet"
end
```
:::
