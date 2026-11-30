# Écrire un programme

## show

**Écriture** : `show valeur` · `show bold valeur` · `show valeur in couleur` · `show tableau as table`

Affiche une valeur, puis passe à la ligne. `bold` l'écrit en gras, `in red` (ou `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`) en couleur ; le gras et les couleurs n'apparaissent que dans un vrai terminal. `as table` affiche une liste d'objets en colonnes.

- **Reçoit** : n'importe quelle valeur, sauf une action.
- **Donne** : rien (c'est une instruction).
- **Erreurs** : `an action cannot be shown: run it with "do_it"`, `unknown color "pink"`.

```paragraph
show 2 + 3
show "Hello"
show [1, 2, 3]
show bold "Title"
```

```text
5
Hello
[1, 2, 3]
Title
```

## Commentaires `#…#`

**Écriture** : `#un commentaire#`

Un commentaire commence et finit par `#`. Il peut tenir au milieu d'une ligne ou couvrir plusieurs lignes. Il ne fait rien.

- **Erreurs** : `unclosed comment, opened at line 1: a comment ends with another "#"`.

```paragraph
#the price, before tax#
price = 10   #in euros#
show price
```

```text
10
```

## Instructions et `;`

**Écriture** : une instruction par ligne · `a; b` pour deux petites instructions sur une ligne

Chaque ligne est une instruction : pas de `;` en fin de ligne. Le `;` sert seulement à regrouper de petites instructions liées.

```paragraph
x = 1; y = 2
show x + y
```

```text
3
```

## Blocs : `do … end` et `:`

**Écriture** : `mot … do` · instructions · `end` — ou `mot …: une instruction`

Un bloc (le corps d'un `if`, d'une boucle, d'un `try_it`…) s'écrit soit `do`, plusieurs lignes, `end` ; soit `:` suivi d'**une** instruction sur la même ligne, sans `end`. Les fonctions utilisent `to_do … end` au lieu de `do … end`. L'indentation est conseillée, mais n'a pas de sens pour le compilateur.

- **Erreurs** : `after ":", write the instruction on the same line, or use "do … end" for several lines`.

```paragraph
repeat 2 times: show "hi"
repeat 2 times do
  show "a"
  show "b"
end
```

```text
hi
hi
a
b
a
b
```

## bof

**Écriture** : `bof` · `name = "…"`, `author = "…"`, `version = "…"`, `description = "…"`, `langue = "fr"`, `authorize …` · `end`

L'en-tête du fichier, en première instruction : son nom, son auteur, sa version, sa description, les permissions qu'il demande (voir [`authorize`](/reference/system#authorize)), et `langue = "fr"` pour écrire le programme en français. `paragraph help fichier.parag` affiche cet en-tête.

- **Erreurs** : `"bof" is the header of the file: it must be its very first instruction`, `"bof" knows name, author, version, description, language, langue and "authorize", not "title"`.

```paragraph
bof
  name = "Greetings"
  author = "Ana"
end
show "Hello"
```

```text
Hello
```
