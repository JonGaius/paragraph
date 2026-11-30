# Calculer et comparer

## + - * /

**Écriture** : `a + b`, `a - b`, `a * b`, `a / b` · `-a`

Les quatre opérations. `/` donne toujours un `decimal` (`7 / 2` vaut `3.5`). Entre deux `int`, `+ - *` donnent un `int`. `+` joint aussi deux textes. Diviser par zéro est une erreur.

- **Erreurs** : `"+" needs numbers, found a bool`, `"+" cannot join a text and an int: write the value inside the text, like "Total: {x}"`, `cannot divide by zero`.

```paragraph
show 2 + 3 * 4
show (2 + 3) * 4
show 7 / 2
show -7 + 1
```

```text
14
20
3.5
-6
```

## mod

**Écriture** : `a mod b`

Le reste de la division entière.

```paragraph
show 17 mod 5
show 10 mod 2 == 0
```

```text
2
true
```

## ^

**Écriture** : `a ^ b`

La puissance. Elle se calcule de droite à gauche : `2 ^ 3 ^ 2` vaut `2 ^ 9`. Un `int` à une puissance entière écrite telle quelle donne un `int`.

```paragraph
show 2 ^ 10
show 2 ^ 3 ^ 2
show 9 ^ 0.5
```

```text
1024
512
3
```

## % (pourcentage)

**Écriture** : `20%` · `prix - 10%` · `prix + 10%`

`20%` vaut `0.2`. Après un `+` ou un `-`, le pourcentage s'applique au nombre de gauche.

```paragraph
price = 80
show price * 20%
show price - 10%
show price + 10%
```

```text
16
72
88
```

## ! (factorielle)

**Écriture** : `n!`

La factorielle d'un entier : `5!` vaut `1 × 2 × 3 × 4 × 5`.

- **Erreurs** : `the factorial "!" needs a whole number, found a decimal`.

```paragraph
show 5!
```

```text
120
```

## ~ (presque égal) {#tilde}

**Écriture** : `a ~ b`

Compare deux nombres à une petite erreur d'arrondi près (relative, environ un millionième).

```paragraph
show 0.1 + 0.2 == 0.3
show 0.1 + 0.2 ~ 0.3
```

```text
false
true
```

## Comparaisons

**Écriture** : `a == b`, `a != b`, `a < b`, `a > b`, `a <= b`, `a >= b`

Comparent deux valeurs et donnent un `bool`. `==` et `!=` comparent deux valeurs du même type (deux nombres, deux textes, deux listes, deux objets par leur contenu). `<` et les autres rangent des nombres, ou des textes et des lettres dans l'ordre des codes. Une comparaison compare **deux** valeurs : `1 < x < 5` s'écrit `1 < x and x < 5`.

- **Erreurs** : `cannot compare a text with an int`, `compare two values at a time: write "a < b and b < c" instead of "a < b < c"`.

```paragraph
show 3 == 3
show "apple" < "banana"
show [1, 2] == [1, 2]
show 'a' < 'b'
```

```text
true
true
true
true
```

## and, or, not

**Écriture** : `a and b`, `a or b`, `not a`

Combinent des `bool`. `and` et `or` ne calculent le côté droit que si c'est nécessaire. `not a > 2` veut dire `not (a > 2)`.

- **Erreurs** : `"and" needs true or false on both sides, found an int`.

```paragraph
age = 20
show age >= 18 and age < 65
show not age > 30
```

```text
true
true
```

## ? (une question)

**Écriture** : `nom = comparaison?`

Le `?` marque une question rangée dans une variable. Il est facultatif et sert à la lecture.

- **Erreurs** : `"?" asks a question: it must follow a comparison (true or false), not an int`.

```paragraph
adult = 20 >= 18?
show adult
```

```text
true
```

## rounded of, floor of, ceil of

**Écriture** : `rounded of x` · `rounded of x to 2` · `floor of x` · `ceil of x`

Arrondit au plus proche (ou à 2 chiffres après la virgule), vers le bas, vers le haut.

```paragraph
show rounded of 2.567
show rounded of 2.567 to 2
show floor of 2.9
show ceil of 2.1
```

```text
3
2.57
2
3
```

## abs of, root of

**Écriture** : `abs of x` · `root of x`

La valeur absolue et la racine carrée.

```paragraph
show abs of -4
show root of 16
```

```text
4
4
```

## round

**Écriture** : `round x` · `round x to 2`

Arrondit la **variable** `x` elle-même (un verbe : il modifie).

- **Erreurs** : `"n" is int: it has no digits after the dot to round`.

```paragraph
price = 2.567
round price to 2
show price
```

```text
2.57
```

## random

**Écriture** : `random 1 to 6` · `random decimal` · `random of tableau`

Un entier au hasard entre deux bornes (comprises), un décimal entre 0 et 1, ou un élément au hasard d'une liste.

- **Erreurs** : `"random a to b" needs whole numbers, found a decimal`.

```paragraph
dice = random 1 to 6
show dice >= 1 and dice <= 6
```

```text
true
```
