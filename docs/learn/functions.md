# 7. Les fonctions

Une fonction est un morceau de programme qui porte un **nom** : on l'écrit une fois, on l'utilise autant qu'on veut.

## Définir et appeler une fonction

```paragraph
define greet with name: show "Hello {name}!"

greet("Ana")
greet("Tom")
```

```text
Hello Ana!
Hello Tom!
```

- `define` donne le nom de la fonction ;
- `with` annonce ses **paramètres** : les valeurs qu'elle reçoit ;
- on l'appelle avec son nom et des parenthèses : `greet("Ana")`.

Comme pour tous les blocs, une fonction d'une instruction s'écrit avec `:`. Pour plusieurs instructions, on écrit `to_do … end` (« à faire ») :

```paragraph
define greet with name to_do
  show "Hello {name}!"
  show "Nice to see you."
end
```

Sans paramètre, on n'écrit pas `with`, mais les parenthèses de l'appel restent : elles montrent qu'on **lance** la fonction.

```paragraph
define hello: show "Hello!"
hello()
```

## Donner un résultat : `return`

```paragraph
define double_it with n: return n * 2

show double_it(4)
show double_it(2.5) + 1
```

```text
8
6
```

`return` donne le résultat et **termine** la fonction. Une fonction qui donne un résultat doit en donner un dans **tous** les cas :

```paragraph
define sign with n to_do
  if n > 0: return 1
  if n < 0: return -1
  return 0
end
show sign(-5)
```

```text
-1
```

Les paramètres n'ont pas besoin de type : `double_it(4)` donne un `int`, `double_it(2.5)` un `decimal`. Paragraph vérifie la fonction pour chaque sorte de valeur utilisée.

## Plusieurs paramètres, valeurs par défaut, noms

```paragraph
define greet with name = "friend", count = 1 to_do
  repeat count times: show "Hello {name}!"
end

greet()                       #every default value#
greet("Ana")                  #count stays 1#
greet("Tom", count: 2)        #count given by its name#
```

```text
Hello friend!
Hello Ana!
Hello Tom!
Hello Tom!
```

- un paramètre peut avoir une **valeur par défaut** (`name = "friend"`) ; ces paramètres viennent après les autres ;
- à l'appel, une valeur peut être donnée **par son nom** (`count: 2`) ; les valeurs nommées viennent en dernier.

## Plusieurs résultats

```paragraph
define min_max with a, b to_do
  if a < b: return a, b
  return b, a
end

low, high = min_max(42, 7)
show "From {low} to {high}"
```

```text
From 7 to 42
```

## Ce qu'une fonction voit

Une fonction ne voit que **ses paramètres, ses propres variables et les constantes** du programme :

```paragraph
TAX is always 0.2
define with_tax with price: return price * (1 + TAX)    #ok: TAX is a constant#
show with_tax(100)
```

```text
120
```

```paragraph
discount = 10
define reduce with price: return price - discount       #error#
show reduce(100)
```

```text
Error at fn.parag, line 2, column 42: "reduce" only sees its parameters, its own variables and the constants: give "discount" as a parameter
```

C'est voulu : en lisant une fonction, on sait tout ce qu'elle utilise. Il suffit de donner `discount` en paramètre.

## Modifier une variable : `&`

Une fonction reçoit une **copie** de chaque valeur. Pour qu'elle modifie la variable elle-même, on écrit `&` devant le paramètre **et** devant la variable à l'appel :

```paragraph
define add_points with &score, points = 10: score = score + points

score = 0
add_points(&score)
add_points(&score, points: 5)
show score
```

```text
15
```

En lisant `add_points(&score)`, on voit tout de suite que `score` peut changer.

## Une fonction qui s'appelle elle-même

Une fonction peut s'appeler elle-même. C'est pratique pour les calculs qui se définissent à partir d'un cas plus simple :

```paragraph
define fact with n to_do
  if n <= 1: return 1          #the simple case, first#
  return n * fact(n - 1)
end
show fact(10)
```

```text
3628800
```

Le cas simple doit venir **en premier** : c'est lui qui apprend à Paragraph ce que la fonction donne.

## Décrire une fonction

Un texte seul en **première ligne** d'une fonction la décrit. La commande `help` liste les fonctions d'un fichier avec leur description :

```paragraph
define fact with n to_do
  "The factorial: 5! = 5 × 4 × 3 × 2 × 1."
  if n <= 1: return 1
  return n * fact(n - 1)
end
```

```sh
node bin/paragraph.js help maths.parag
```

```text
fact with n — The factorial: 5! = 5 × 4 × 3 × 2 × 1.
```

## Les actions : `to_do` et `do_it`

Une **action** est un petit bloc d'instructions rangé dans une variable, pour être lancé plus tard avec `do_it` :

```paragraph
celebrate = to_do: show "🎉 Well done!"

score = 15
if score > 10: do_it celebrate
```

```text
🎉 Well done!
```

## Une action qui prend des valeurs

Une action peut avoir des paramètres (`with`) et donner un résultat (`return`), comme une fonction. Elle s'appelle alors avec des parenthèses :

```paragraph
double = to_do with n: return n * 2
show double(21)
show each v of [1, 2, 3] becomes double(v)
```

```text
42
[2, 4, 6]
```

## Une action se souvient de ce qui l'entoure

Une action peut lire les variables qui l'entourent. Elle en garde une **copie**, faite au moment où elle est créée :

```paragraph
limit = 10
big_enough = to_do with x: return x > limit
show big_enough(12)
limit = 100
show big_enough(12)
```

```text
true
true
```

`big_enough` a gardé `limit = 10`. C'est la règle de Paragraph : `=` copie. Une action peut lire ces copies, mais pas les changer. Un objet, lui, est partagé (avec `has`) : une action peut changer ses champs.

Grâce à ces copies, une fonction peut **fabriquer** des actions :

```paragraph
define make_adder with n to_do
  return to_do with x: return x + n
end

add5 = make_adder(5)
add10 = make_adder(10)
show add5(3)
show add10(3)
```

```text
8
13
```

## Donner une fonction à une fonction

Une action, ou le nom d'une fonction écrit **sans parenthèses**, peut être donné à une autre fonction :

```paragraph
define apply_twice with f, x to_do
  return f(f(x))
end

define triple with n: return n * 3
add_one = to_do with n: return n + 1

show apply_twice(triple, 2)
show apply_twice(add_one, 0)
```

```text
18
2
```

Une fonction qui choisit les éléments d'une liste selon une règle donnée :

```paragraph
define keep with items, rule to_do
  out is array of int = []
  for_each item in items do
    if rule(item): add item to out
  end
  return out
end

show keep([3, 8, 12, 1], to_do with v: return v > 5)
show keep([3, 8, 12, 1], to_do with v: return v mod 2 == 0)
```

```text
[8, 12]
[8, 12]
```

Écrite directement dans un appel, une action d'une ligne se met **en dernier** : dans `to_do with v: return v > 5`, tout ce qui suit `return` (virgules comprises) fait partie de ce qu'elle donne.

::: tip Une variable, une action
Une variable garde toujours la même action (ou des copies faites par le même `to_do`, comme `add5` et `add10`). Une liste peut contenir de telles copies : `adders = [add5, add10]`.
:::

## Où écrire les fonctions

- Les fonctions se définissent au **niveau principal** du fichier, pas dans un `if` ni dans une autre fonction.
- On peut appeler une fonction avant l'endroit où elle est écrite.
- Une fonction jamais appelée donne un avertissement `hum` : elle n'est pas compilée.

::: tip À retenir
- `define nom with a, b: …` ou `define nom with a, b to_do … end`.
- `return` donne un ou plusieurs résultats : `low, high = min_max(…)`.
- Valeurs par défaut (`n = 1`) et valeurs nommées (`count: 2`).
- Une fonction voit ses paramètres, ses variables et les constantes.
- `&` pour modifier une variable : `add_points(&score)`.
- `to_do` range une action, `do_it` la lance ; `to_do with x: return …` en fait une petite fonction, `f(3)`.
- Une action garde une copie des variables qu'elle lit ; une fonction s'écrit sans parenthèses pour être donnée : `apply_twice(triple, 2)`.
:::

## Essaie

Écris une fonction `area` qui calcule l'aire d'un rectangle (`width` et `height`, avec une hauteur par défaut de 1), puis une fonction `swap_values` qui échange deux variables avec `&`.

::: details Solution
```paragraph
define area with width, height = 1: return width * height
show area(4, height: 3)
show area(5)

define swap_values with &a, &b to_do
  saved = a
  a = b
  b = saved
end
x = 1
y = 2
swap_values(&x, &y)
show "{x} {y}"
```

```text
12
5
2 1
```
:::
