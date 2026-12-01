# Texte

## "…" et `{…}`

**Écriture** : `"Hello"` · `"Hello {name}"` · `"Total: {a + b}"`

Un texte entre guillemets. Une valeur entre accolades est écrite dans le texte, quel que soit son type. Une accolade seule s'écrit <code v-pre>{{</code> ou <code v-pre>}}</code>.

- **Erreurs** : `this text has no closing quote "`, `a "{…}" must stay on one line`.

```paragraph
name = "Ana"
show "Hello {name}, 2 + 3 = {2 + 3}"
show "braces: {{ and }}"
```

```text
Hello Ana, 2 + 3 = 5
braces: { and }
```

## Caractères spéciaux

**Écriture** : `{newline}`, `{tab}`, `{quote}`, `{apostrophe}`, `{return}`

Tous les caractères spéciaux s'écrivent entre accolades, dans un texte ou une lettre.

```paragraph
show "a{tab}b"
show "She said {quote}hi{quote}"
show "line 1{newline}line 2"
```

```text
a	b
She said "hi"
line 1
line 2
```

## Texte sur plusieurs lignes

**Écriture** : `"` puis un retour à la ligne, le texte, puis `"` sur sa ligne

Un texte peut couvrir plusieurs lignes. Le retour à la ligne après le premier `"` est retiré, ainsi que la dernière ligne vide et l'indentation commune à toutes les lignes.

```paragraph
card = "
  Name: Ana
  Age: 30
"
show card
```

```text
Name: Ana
Age: 30
```

## Texte brut `` `…` ``

**Écriture** : `` `texte` ``

Un texte où rien n'est interprété : ni accolades, ni caractères spéciaux.

```paragraph
show `{not a value}`
```

```text
{not a value}
```

## + (joindre)

**Écriture** : `texte + texte`

Joint deux textes (ou un texte et une lettre). Pour un nombre, on l'écrit dans le texte : `"Total: {x}"`.

```paragraph
show "Ana" + " " + "Lopez"
```

```text
Ana Lopez
```

## upper of, lower of, capitalize of, trim of

**Écriture** : `upper of t` · `lower of t` · `capitalize of t` · `trim of t`

En majuscules, en minuscules, avec une majuscule au début, sans les espaces autour.

```paragraph
show upper of "hello"
show capitalize of "hello world"
show trim of "  hi  "
```

```text
HELLO
Hello world
hi
```

## Un texte comme une suite de lettres

**Écriture** : `t[1]`, `t[2 to 4]`, `size of t`, `first of t`, `last 3 of t`, `t contains "x"`, `position of "x" in t`, `for_each l in t`

Un texte se lit comme une liste de lettres : positions (à partir de 1), parties, taille, recherche. Une partie vide, `t[k to k - 1]`, donne `""` (jusqu'à `k = size of t + 1`) : `t[i + 1 to size of t]` est vide quand `i` est la dernière lettre.

```paragraph
word = "Paragraph"
show word[1]
show word[2 to 4]
show size of word
show word contains "graph"
show position of "graph" in word
```

```text
P
ara
9
true
5
```

## code of, as letter

**Écriture** : `code of lettre` · `n as letter`

Le code Unicode d'une lettre, et la lettre d'un code.

```paragraph
show code of 'A'
show 66 as letter
```

```text
65
B
```

## split, join

**Écriture** : `split texte by séparateur` · `join tableau with séparateur`

Coupe un texte en morceaux, et joint les éléments d'une liste en un texte. `split t by ""` donne chaque lettre.

```paragraph
parts = split "a,b,c" by ","
show parts
show join parts with " - "
```

```text
["a", "b", "c"]
a - b - c
```

## is a letter, is a digit

**Écriture** : `c is a letter` · `c is a digit`

Demande si une lettre (ou chaque lettre d'un texte, qui ne doit pas être vide) est une lettre, dans n'importe quelle langue, ou un chiffre de 0 à 9.

- **Donne** : un `bool`.
- **Erreurs** : `"is a letter" works on a letter or a text, found an int`.

```paragraph
show 'é' is a letter
show "中文" is a letter
show '7' is a digit
show "a1" is a letter
```

```text
true
true
true
false
```

## starts_with, ends_with, matches

**Écriture** : `t starts_with "…"` · `t ends_with "…"` · `t matches "AB-###"`

Testent le début, la fin, ou la forme d'un texte. Dans un motif, `#` est un chiffre, `_` une lettre, `*` n'importe quelle suite.

```paragraph
show "Paragraph" starts_with "Para"
show "notes.txt" ends_with ".txt"
show "AB-123" matches "__-###"
```

```text
true
true
true
```
