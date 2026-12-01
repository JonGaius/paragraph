# 1. Le lexer

Le lexer lit le texte **caractère par caractère** et regroupe les caractères en **tokens** : les « mots » du langage.

```
show 2 + 3.5
```

devient :

| Type | Valeur | Ligne | Colonne |
|---|---|---|---|
| `KEYWORD` | `show` | 1 | 1 |
| `NUMBER` | `2` | 1 | 6 |
| `PLUS` | `+` | 1 | 8 |
| `NUMBER` | `3.5` | 1 | 10 |
| `EOF` | | 1 | 13 |

## Les tokens (v0.7)

| Type | Exemple | Remarque |
|---|---|---|
| `NUMBER` | `42`, `3.14` | Le point n'est pris que s'il est suivi d'un chiffre |
| `KEYWORD` | `show`, `is`, `always`, `mod`, `true`, `false`, `if`, `but`, `else`, `do`, `end`, `and`, `or`, `not`, `newline`, `tab`, `quote`, `apostrophe`, `repeat`, `times`, `while`, `until`, `for_each`, `in`, `end_here`, `skip`, `depending_on`, `otherwise`, `define`, `with`, `to_do`, `return`, `do_it`, `add`, `remove`, `all`, `replace`, `clear`, `cut`, `truncate`, `sort`, `reverse`, `put`, `pick`, `of`, `it`, `contains`, `join`, `split`… | Les mots réservés (le **cœur**), listés dans `KEYWORDS` |
| `WORD` (contexte) | `to`, `step`, `from`, `by`, `where`, `descending`, `check`, `stop`, `at`, `empty` | **Pas** réservés (`CONTEXT_WORDS`) : le parser les reconnaît à leur place dans la phrase |
| `WORD` (bibliothèque) | `first`, `last`, `size`, `sum`, `average`, `top`, `bottom`, `sorted`, `reversed`, `unique`, `copy`, `keys`, `values`, `position`, `count` | **Pas** réservés (spec 3.0) : ce sont des fonctions quand ils sont suivis de `of`, sinon des noms ordinaires |
| `TYPE` | `int`, `decimal`, `bool`, `text`, `letter`, `array`, `map` | Les types disponibles, réservés eux aussi |
| `TEXT` | `"Hello {name}"`, `` `brut` `` | Porte ses **morceaux** (`parts`) : texte fixe et expressions |
| `LETTER` | `'a'`, `'{apostrophe}'` | Exactement un caractère |
| `WORD` | `radius` | Les noms de variables |
| `PLUS` `MINUS` `STAR` `SLASH` `CARET` | `+ - * / ^` | |
| `EQUAL` `COMMA` `SEMICOLON` | `= , ;` | `;` sépare deux instructions sur une ligne |
| `EQUAL_EQUAL` `NOT_EQUAL` `LESS_EQUAL` `GREATER_EQUAL` | `== != <= >=` | Symboles de deux caractères, reconnus **avant** ceux d'un seul |
| `LESS` `GREATER` `TILDE` `QUESTION` `COLON` `AMP` | `< > ~ ? : &` | `:` ouvre un bloc d'une seule instruction, `&` donne une variable à modifier |
| `LBRACKET` `RBRACKET` `LBRACE` `RBRACE` `PIPE` | `[ ] { } \|` | tableaux, dictionnaires, enchaînement |
| `LPAREN` `RPAREN` | `( )` | |
| `NEWLINE` | retour à la ligne | Une ligne = une instruction, donc c'est un token |
| `EOF` | | *End Of File* : toujours le dernier token |

Les espaces, les tabulations et les **commentaires** `#…#` ne produisent rien. Un commentaire peut couvrir plusieurs lignes ; s'il n'est jamais fermé, le lexer signale où il a été ouvert :

```text
Error at notes.parag, line 2, column 1: unclosed comment, opened at line 2: a comment ends with another "#"
```

## Lire un texte

Un texte est le token le plus riche. Pour

```paragraph
"Hello {name}, you are {age + 1}{newline}"
```

le lexer produit **un seul** token `TEXT`, dont les morceaux sont :

| Morceau | Contenu |
|---|---|
| texte fixe | `Hello ` |
| expression | les tokens de `name` |
| texte fixe | `, you are ` |
| expression | les tokens de `age + 1` |
| texte fixe | un retour à la ligne (`{newline}`) |

Pour chaque `{…}` :

- `{newline}`, `{tab}`, `{quote}`, `{apostrophe}` deviennent le caractère correspondant ;
- <code v-pre>{{</code> et <code v-pre>}}</code> deviennent `{` et `}` ;
- tout le reste est une **expression** : le lexer se rappelle lui-même sur ce petit morceau de code, en lui donnant sa vraie ligne et sa vraie colonne. Une erreur dans `{…}` pointe donc au bon endroit.

### Les textes sur plusieurs lignes

Si un texte commence par un retour à la ligne, la fonction `cleanMultiline()` le nettoie : elle retire ce premier retour, la dernière ligne si elle est vide, et l'indentation commune.

```paragraph
message = "
    Dear {name},
      Thank you.
  "
```

donne `Dear Ana,` puis `  Thank you.`. Pour que les `{newline}` et les expressions ne gênent pas ce calcul, le lexer les remplace d'abord par des caractères de repère invisibles, nettoie, puis les remet.

### Le texte brut et les lettres

- Entre backticks `` `…` ``, rien n'est interprété : pas de `{…}`, pas de nettoyage.
- Entre apostrophes `'…'`, il faut **exactement un caractère** (ou un caractère spécial comme `{apostrophe}`). `''` et `'ab'` sont des erreurs.

## Comment il fonctionne

Une boucle regarde le caractère courant et décide :

1. espace ou tabulation → on l'ignore ;
2. retour à la ligne → token `NEWLINE` ;
3. chiffre → on lit tous les chiffres (et un éventuel `.` suivi de chiffres) → `NUMBER` ;
4. `#` → on saute tout jusqu'au `#` suivant ;
5. lettre → on lit le mot entier → `KEYWORD` ou `TYPE` s'il est réservé, sinon `WORD` ;
5b. `"`, `` ` `` ou `'` → un texte ou une lettre (voir plus haut) ;
6. `== != <= >=` → le token de deux caractères (sinon `<=` serait lu `<` puis `=`) ;
7. `+ - * / ^ ( ) = , ; < > ~ ?` → le token correspondant ;
8. autre chose → **erreur** avec la position. Certains caractères ont un message sur mesure : un `!` seul (« écris `!=` ou `not` »), une accolade hors d'un texte.

Une petite fonction `advance()` avance d'un caractère et met à jour la ligne et la colonne. C'est grâce à elle que chaque token sait où il se trouve.

## Le code

<<< @/../src/lexer.js
