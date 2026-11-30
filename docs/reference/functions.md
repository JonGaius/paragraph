# Fonctions et actions

## define

**Écriture** : `define nom with a, b: instruction` · `define nom with a, b to_do` … `end`

Définit une fonction. Les paramètres n'ont pas de type écrit : chaque façon d'appeler la fonction est vérifiée à part. Une fonction peut être appelée avant l'endroit où elle est écrite. Elle ne voit que ses paramètres, ses variables et les constantes. Une fonction jamais appelée donne un avertissement.

- **Erreurs** : `the function "f" is already defined (line 1)`, `"f" needs a value for "n"`, `"f" takes 1 value, but it receives more`, `"f" only sees its parameters, its own variables and the constants: give "x" as a parameter`.

```paragraph
define greet with name: show "Hello {name}"
define double with n: return n * 2
greet("Ana")
show double(4)
show double(2.5)
```

```text
Hello Ana
8
5
```

## return

**Écriture** : `return` · `return valeur` · `return a, b`

Termine la fonction et donne zéro, un ou plusieurs résultats. Toutes les fins d'une fonction qui donne un résultat doivent avoir un `return` (ou un `oops`).

- **Erreurs** : `"f" does not always give a value: some paths end without "return"`, `"f" gives a text here, but an int at line 2`.

```paragraph
define sign with n to_do
  if n < 0: return "negative"
  return "positive"
end
show sign(-3)
```

```text
negative
```

## gives

**Écriture** : `define nom with … gives type to_do` · `gives int, text` · `gives int or nothing`

Dit ce qu'une fonction donne. C'est facultatif, mais nécessaire quand des fonctions s'appellent les unes les autres avant tout `return`. Chaque `return` est vérifié.

- **Erreurs** : `"f" says it gives an int, but its "return" gives a text (line 1)`.

```paragraph
define is_even with n gives bool to_do
  if n == 0: return true
  return is_odd(n - 1)
end
define is_odd with n gives bool to_do
  if n == 0: return false
  return is_even(n - 1)
end
show is_even(10)
```

```text
true
```

## Valeurs par défaut, valeurs nommées

**Écriture** : `define f with a, b = 1` · appel : `f(5)`, `f(5, b: 2)`

Un paramètre peut avoir une valeur par défaut (les paramètres avec défaut viennent après les autres). À l'appel, une valeur peut être donnée par son nom, après les valeurs sans nom.

- **Erreurs** : `"f" has no parameter "c" (parameters: a, b)`, `a value without a name cannot come after a named value: put the named values last`.

```paragraph
define price with amount, tax = 20: return amount + amount * tax / 100
show price(100)
show price(100, tax: 5)
```

```text
120
105
```

## Paramètres typés

**Écriture** : `define f with n is decimal` · `define f with names is array of text = []`

Un paramètre peut dire son type, comme une déclaration. La valeur donnée doit lui convenir, et la fonction voit ce type. C'est ce qui permet une valeur par défaut vide (`[]`, `{}`).

- **Erreurs** : `"n" is int, it cannot receive a text`.

```paragraph
define collect with items, into is array of text = [] to_do
  for_each x in items: add x to into
  return into
end
show collect(["a", "b"])
define half with n is decimal: return n / 2
show half(3)
```

```text
["a", "b"]
1.5
```

## Paramètres avec & {#parametres-avec}

**Écriture** : `define f with &x` · appel : `f(&variable)`

Avec `&`, la fonction reçoit la variable elle-même et peut la changer. L'appel le montre aussi.

- **Erreurs** : `the parameter "x" of "f" is written "&x": give a variable with "&", like "f(&x)"`, `"f" does not change "x": remove the "&"`.

```paragraph
define add_points with &score, points: score = score + points
total = 10
add_points(&total, 5)
show total
```

```text
15
```

## Description d'une fonction

**Écriture** : un texte seul en première ligne du corps

Décrit la fonction. `paragraph help fichier.parag` l'affiche.

```paragraph
define area with r to_do
  "The area of a circle."
  return 3.14 * r * r
end
show area(1)
```

```text
3.14
```

## to_do (une action)

**Écriture** : `to_do: instruction` · `to_do … end` · `to_do with x: return …`

Une action : un morceau de programme rangé dans une variable, lancé plus tard. Elle peut prendre des valeurs et donner un résultat, et garde une **copie** des variables qu'elle lit au moment où elle est créée.

- **Erreurs** : `an action cannot be shown: run it with "do_it"`, `"x" comes from outside the action: it was copied when the action was made, it can be read but not changed`.

```paragraph
bonus = 5
add_bonus = to_do with n: return n + bonus
bonus = 100
show add_bonus(10)
```

```text
15
```

## do_it

**Écriture** : `do_it action`

Lance une action qui ne prend pas de valeur.

```paragraph
hello = to_do: show "hello"
do_it hello
do_it hello
```

```text
hello
hello
```

## Une fonction donnée en valeur

**Écriture** : le nom de la fonction sans parenthèses : `apply(triple, 2)`

Une fonction peut être donnée à une autre fonction, rangée dans une variable ou une liste, comme une action.

```paragraph
define triple with n: return n * 3
define apply_twice with f, x: return f(f(x))
show apply_twice(triple, 2)
ops = [triple, to_do with n: return n + 1]
for_each op in ops: show op(10)
```

```text
18
30
11
```
