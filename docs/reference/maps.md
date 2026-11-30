# Dictionnaires

Un dictionnaire (`map of K to V`) associe des clés (des nombres entiers, des textes ou des lettres) à des valeurs. Comme un tableau, il est copié par `=`.

## Écrire un dictionnaire : `{…}`

**Écriture** : `{"Ana": 30, "Tom": 25}` · `{}` (avec un type annoncé) · sur plusieurs lignes

Un dictionnaire écrit tel quel.

- **Erreurs** : `the keys of a map are whole numbers, text or letter, found a bool`, `all the values of a map have the same type: found an int and a text`.

```paragraph
ages = {"Ana": 30, "Tom": 25}
stock is map of text to int = {}
show ages
show stock
```

```text
{"Ana": 30, "Tom": 25}
{}
```

## m[k]

**Écriture** : `m["Ana"]` · `m["Ana"] = 31` · `pick "Ana" of m`

Lit ou change la valeur d'une clé. Une clé absente est une erreur au lancement.

- **Erreurs** : `the keys of a map of text to int are not ints`.

```paragraph
ages = {"Ana": 30}
ages["Ana"] = 31
ages["Leo"] = 8
show ages["Ana"]
show ages
```

```text
31
{"Ana": 31, "Leo": 8}
```

## put … in … at

**Écriture** : `put valeur in m at clé`

Ajoute ou change une valeur.

```paragraph
stock = {"apple": 3}
put 10 in stock at "pear"
show stock
```

```text
{"apple": 3, "pear": 10}
```

## remove … from

**Écriture** : `remove clé from m`

Retire une clé et sa valeur.

```paragraph
stock = {"apple": 3, "pear": 10}
remove "apple" from stock
show stock
```

```text
{"pear": 10}
```

## keys of, values of, size of, contains

**Écriture** : `keys of m` · `values of m` · `size of m` · `m contains clé`

Les clés, les valeurs, le nombre de clés, la présence d'une clé.

```paragraph
ages = {"Ana": 30, "Tom": 25}
show keys of ages
show values of ages
show size of ages
show ages contains "Tom"
```

```text
["Ana", "Tom"]
[30, 25]
2
true
```
