# Le bootstrap : Paragraph écrit en Paragraph

Le but, à terme : que le compilateur de Paragraph soit écrit en Paragraph. On le réécrit étape par étape : le **lexer**, puis le **parser** (v1.5). Chaque étape réécrite doit donner **exactement** le même résultat que celle du compilateur en JavaScript.

```text
bootstrap/lexer.parag     le lexer, en Paragraph (public define tokenize with source)
bootstrap/parser.parag    le parser, en Paragraph (public define parse with source, dump)
bootstrap/tokens.parag    montre les tokens d'un fichier, un par ligne
bootstrap/tree.parag      montre l'arbre d'un fichier, une instruction par ligne
tests/bootstrap.test.js   compare avec src/lexer.js et src/parser.js : tous les fichiers .parag du projet,
                          et les 245 petits programmes (souvent faux) des tests unitaires
```

```sh
paragraph bootstrap/tokens.parag examples/greetings.parag
```

```text
5:1 WORD name
5:6 EQUAL =
5:8 TEXT a text
part "Ana"
5:13 NEWLINE \n
```

## Le lexer

- Une classe `Lexer` garde la source (`split source by ""` : un tableau de lettres), la position (`i`, `line`, `column`) et les tokens déjà lus. Ses fonctions suivent celles de `src/lexer.js` : `advance`, `peek`, `read_text`, `read_braces`, `read_letter`, `read_raw_text`, `run`.
- Les tokens sont des objets `Token` (`kind`, `value`, `line`, `column`, `written`) dans **une seule liste**. Un texte `"Hello {name}!"` donne `TEXT`, `PART "Hello "`, `EXPR`, `WORD name`, `EOF`, `EXPR_END`, `PART "!"`, `TEXT_END` (en JavaScript, les morceaux sont rangés dans le token `TEXT`).
- Une valeur entre accolades est lue par un autre `Lexer`, créé pour elle, qui commence à la bonne ligne et la bonne colonne.
- Les mots réservés, les types, les symboles et les mots français sont des constantes (`KEYWORDS`, `SYMBOLS`, `FRENCH`…).
- Pour un programme en français, les tokens sont lus comme en anglais, puis chaque mot français est remplacé par son mot anglais (le mot écrit est gardé dans `written`).
- Une erreur est un `oops "ligne:colonne: message"`, avec le même message que le compilateur.

## Le parser

```sh
paragraph bootstrap/tree.parag examples/greetings.parag
```

```text
Program
(Assign@5:1 expression=(Text@5:8 parts=["Ana"]) name="name" question=false)
(Show@10:1 bold=false color=null expression=(Text@10:6 parts=["Hello " (Variable@10:14 name="name") "!"]) question=false table=false)
```

- Une classe `Parser` lit la liste des tokens ; ses fonctions suivent celles de `src/parser.js`, une par règle de la grammaire (`statement`, `expression`, `parse_or`, `comparison`, `postfix`, `primary`…). Chacune dit ce qu'elle donne (`gives Node`) : elles s'appellent les unes les autres, dans tous les sens.
- Chaque nœud est un objet `Node` : sa sorte (`Show`, `Binary`…), sa place, et ses champs, qui sont eux aussi des `Node` rangés avec leur rôle (`left`, `right`…). Un texte, un nombre, `true` / `false` ou `null` est une petite feuille ; une liste de nœuds est un nœud `#list`. `dump(node)` écrit l'arbre sur une ligne, les champs dans l'ordre de leur nom : le test écrit l'arbre de `src/parser.js` de la même façon.
- Une valeur entre accolades dans un texte (`EXPR … EOF EXPR_END`) est lue par le même parser, limité à ses tokens : pour lui, l'`EOF` est alors le dernier token.
- Une erreur est `return my fail("…")` : `fail` finit par `oops`, et dit quand même ce qu'elle donnerait (`gives Node`).
- Les deux parsers donnent le même arbre pour les 124 fichiers du projet (le parser en Paragraph compris), et la même erreur, au même endroit, pour les programmes faux. Le parser en Paragraph lit ses 2 500 lignes en 0,8 s (0,2 s pour celui en JavaScript, avec le démarrage de Node).

## Ce que le bootstrap a appris au langage

Écrire le lexer en Paragraph a montré ce qui manquait. Ce qui a été ajouté au langage (v1.5) :

| Manque | Maintenant |
|---|---|
| Ranger deux lettres ou deux textes | `c >= 'a' and c <= 'z'`, `"apple" < "banana"` |
| Un long tableau sur plusieurs lignes | les retours à la ligne ne comptent pas entre `[ ]` et `{ }` |
| Plusieurs résultats d'une fonction de classe | `special, inner = my read_braces()` |
| Une fonction qui s'appelle elle-même sans rien donner | acceptée : elle ne donne rien |
| `split texte by ""` lent sur un long texte | une seule lecture du texte |
| Des fonctions qui s'appellent les unes les autres avant tout `return` | `define statement gives Node` : la fonction dit ce qu'elle donne |
| Une fonction qui finit par une erreur | `oops` (et `quit`) terminent un chemin : `define fail with m gives Node: oops m` |
| Un objet parmi plusieurs résultats | `node, question = my parse_value()` le partage, comme `has` |
| Le compilateur tournait en rond sur une fonction récursive appelée dans une boucle | corrigé |

Ce qui reste à voir pour la suite :

- pas de caractère spécial pour le retour chariot : on écrit `13 as letter` ;
- pas de test « est une lettre » pour toutes les langues : `is_letter` reconnaît les lettres latines, grecques, cyrilliques, chinoises, japonaises et coréennes ;
- une liste partagée par plusieurs objets s'écrit encore avec un tableau dans un champ ;
- un `if …: …` sur une ligne prend le `else` de la ligne suivante, même quand ce `else` appartient à un bloc plus haut : écrire alors le `if` avec `do … end` ;
- les variables d'une fonction valent pour toute la fonction : deux blocs ne peuvent pas déclarer chacun leur `names is array of …` ;
- des mots réservés courants gênent comme noms : `where`, `check`, `stop`, `descending`, `from`, `to`, `step`, `by`.

## La suite

Le **vérificateur** (`src/checker.js`, le plus gros morceau) : il lira l'arbre, vérifiera les types et préparera ce que le générateur d'assembleur écrira.
