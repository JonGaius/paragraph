# 4. Le texte

## Écrire un texte

Un texte s'écrit entre guillemets doubles. Il peut contenir des accents, des symboles, des émojis :

```paragraph
show "Hello, world!"
show "Ünïcödé ✓ 🎉"
show ""                 #an empty text#
```

## Mettre une valeur dans un texte : `{…}`

Entre accolades, dans un texte, on peut écrire **n'importe quelle valeur** : une variable, un calcul, un appel de fonction. Elle est remplacée par son contenu :

```paragraph
name = "Ana"
age = 30
show "Hello {name}, you are {age}."
show "Next year: {age + 1}"
show "Adult: {age >= 18}"
```

```text
Hello Ana, you are 30.
Next year: 31
Adult: true
```

C'est **la** façon de mélanger texte et nombres. En dehors des accolades, il n'y a pas de conversion cachée :

```paragraph
show "Total: " + 3
```

```text
Error at text.parag, line 1, column 16: "+" cannot join a text and an int: write the value inside the text, like "Total: {x}"
```

## Les caractères spéciaux

Certains caractères ne peuvent pas s'écrire directement dans un texte. On les écrit avec un mot entre accolades :

| Écriture | Donne |
|---|---|
| `{newline}` | un retour à la ligne |
| `{tab}` | une tabulation |
| `{quote}` | un guillemet double `"` |
| `{apostrophe}` | une apostrophe `'` |
| `{return}` | un retour chariot (le caractère 13, qu'on trouve à la fin des lignes de certains fichiers) |
| <code v-pre>{{</code> et <code v-pre>}}</code> | une accolade `{` ou `}` |

```paragraph
show "Line 1{newline}Line 2"
show "Name:{tab}Ana"
show "She said {quote}hi{quote}, it{apostrophe}s nice."
show "Use {{name}} to insert a value"
```

```text
Line 1
Line 2
Name:	Ana
She said "hi", it's nice.
Use {name} to insert a value
```

Le `\` est un caractère comme un autre : `"C:\Users\Ana"` s'écrit tel quel.

## Un texte sur plusieurs lignes

Un texte peut tout simplement continuer sur la ligne suivante. S'il **commence** par un retour à la ligne, Paragraph le nettoie : il retire ce premier retour, la dernière ligne si elle est vide, et l'indentation commune à toutes les lignes. Le texte peut ainsi rester bien aligné avec ton code :

```paragraph
name = "Ana"
message = "
    Dear {name},
      Thank you for your order.
    See you soon.
  "
show message
```

```text
Dear Ana,
  Thank you for your order.
See you soon.
```

## Le texte brut : `` `…` ``

Entre backticks, **rien** n'est interprété, pas même les accolades. C'est pratique pour du code ou des modèles :

```paragraph
show `Hello {name}, nothing changes here`
```

```text
Hello {name}, nothing changes here
```

## Joindre des textes : `+`

Deux textes se joignent avec `+` :

```paragraph
first = "Ana"
last = "Lopez"
show first + " " + last
```

```text
Ana Lopez
```

`==` et `!=` comparent deux textes. `<`, `>`, `<=` et `>=` les rangent dans l'ordre des codes des lettres (voir plus bas) : les majuscules viennent avant les minuscules.

```paragraph
show "apple" < "banana"
show "Zoe" < "ana"
c = 'm'
show c >= 'a' and c <= 'z'
```

```text
true
true
true
```

## Les lettres

Une `letter` est un seul caractère, entre apostrophes :

```paragraph
initial is letter = 'A'
show "Initial: {initial}"
show initial == 'A'
```

`''` (vide) et `'ab'` (deux caractères) sont des erreurs. Pour une apostrophe, écris `'{apostrophe}'`.

## Une lettre et son code

Chaque lettre a un numéro, son **code** (le code Unicode) : `'A'` est 65, `'é'` est 233.

```paragraph
show 65 as letter
show code of 'A'
show code of "é"
show (code of 'A' + 1) as letter
```

```text
A
65
233
B
```

- `n as letter` donne la lettre du code `n` ;
- `code of x` donne le code de la première lettre de `x`.

## Une lettre, un chiffre : `is a letter`, `is a digit`

`is a letter` demande si une lettre (ou chaque lettre d'un texte) est une lettre, dans n'importe quelle langue ; `is a digit` demande si c'est un chiffre de 0 à 9.

```paragraph
for_each c in "aÉ7 ж": show "{c}: {c is a letter} {c is a digit}"
show "2026" is a digit
```

```text
a: true false
É: true false
7: false true
 : false false
ж: true false
true
```

## Un texte est une suite de lettres

Beaucoup d'outils des [listes](/learn/collections) marchent aussi sur le texte. Les positions commencent à **1** :

| Écriture | Résultat avec `name = "Paragraph"` |
|---|---|
| `size of name` | `9` (le nombre de lettres) |
| `first of name`, `last of name` | `'P'`, `'h'` |
| `first 4 of name`, `last 5 of name` | `"Para"`, `"graph"` |
| `name[3]` | `'r'` |
| `name[1 to 4]` | `"Para"` |
| `name contains "graph"` | `true` |
| `position of "graph" in name` | `5` |
| `name is empty` | `false` |

```paragraph
name = "Paragraph"
add "!" to name           #the text becomes longer#
show name
truncate name to 4        #keeps the first 4 letters#
show name
for_each l in "abc": show l
```

```text
Paragraph!
Para
a
b
c
```

Les accents comptent pour **une** lettre : `size of "é✓"` vaut `2`.

::: tip À retenir
- `{valeur}` dans un texte : la seule façon de mélanger texte et nombres.
- `{newline}`, `{tab}`, `{quote}`, `{apostrophe}`, <code v-pre>{{</code>, <code v-pre>}}</code>.
- Un texte qui commence par un retour à la ligne est nettoyé.
- `` `…` `` : texte brut.
- `+` joint deux textes ; un texte est une suite de lettres.
:::

## Essaie

Avec `city = "Lisbon"`, affiche : `Lisbon has 6 letters and starts with L.`

::: details Solution
```paragraph
city = "Lisbon"
show "{city} has {size of city} letters and starts with {first of city}."
```
:::
