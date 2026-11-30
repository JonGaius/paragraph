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

Comme une fonction, une action ne voit que ses propres variables et les constantes.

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
- `to_do` range une action, `do_it` la lance.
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
