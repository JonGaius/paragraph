# Le bootstrap : Paragraph écrit en Paragraph

Le but, à terme : que le compilateur de Paragraph soit écrit en Paragraph. On le réécrit étape par étape : le **lexer**, puis le **parser** (v1.5). Chaque étape réécrite doit donner **exactement** le même résultat que celle du compilateur en JavaScript.

```text
bootstrap/lexer.parag     le lexer, en Paragraph (public define tokenize with source)
bootstrap/parser.parag    le parser, en Paragraph (public define parse with source, dump)
bootstrap/tokens.parag    montre les tokens d'un fichier, un par ligne
bootstrap/checker.parag   le vérificateur, en Paragraph (première partie : public define check_source)
bootstrap/tree.parag      montre l'arbre d'un fichier, une instruction par ligne
bootstrap/types.parag     montre les erreurs d'un fichier, ou le type de chaque expression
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

## Le vérificateur

```sh
paragraph bootstrap/types.parag tests/fixtures/several-errors.parag
```

```text
error 2:6: unknown variable "y"
error 3:9: "+" cannot join a text and an int: write the value inside the text, like "Total: {x}"
error 5:8: "+" needs numbers, found a bool
```

- `bootstrap/checker.parag` (4 500 lignes) fait ce que fait `src/checker.js` : une classe `Linker` relie d'abord les fichiers utilisés avec `use` (ce que fait `src/modules.js` : noms renommés en `math.double_it`, `public`, boucles entre fichiers), puis une classe `Checker` parcourt l'arbre. Pour chaque expression, elle range son type dans le nœud (`vtype`) ; `src/checker.js` range le sien dans `node.checkedType`.
- Tout le langage y est : valeurs, variables et leurs blocs, constantes, nombres de toutes les tailles, textes, conditions, boucles, tableaux, dictionnaires, fonctions et leurs spécialisations, `gives`, classes, héritage, capacités et polymorphisme, `nothing` et les types « peut être » (avec ce qu'on sait d'une variable après un `if`), actions et leurs copies, minuteurs, réactions, tâches, `List`, `Set`, `Document`, dates, durées, fichiers, permissions, `unsafe`, liens et verrous, tests.
- Le test compare, pour chaque programme, les erreurs (jusqu'à 10 à la fois, avec les mêmes règles pour taire les erreurs en cascade), ou le type de chaque expression et les avertissements : **les 380 programmes** (les fichiers du projet, dont le vérificateur lui-même, et les petits programmes des tests unitaires) donnent exactement le même résultat.
- Pas encore : la bibliothèque standard (`src/library/core.parag`) n'est pas reliée (le test la laisse de côté des deux côtés), et le vérificateur ne prépare pas encore ce dont le générateur aura besoin (la place de chaque variable, les cases cachées…).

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
- `first (size of t) - 1 of t` ne se lit pas : le nombre devant `of` ne peut pas être un calcul (écrire `t[1 to size of t - 1]`, ou passer par une variable) ;
- une fonction (même dans un autre fichier) ne peut pas donner une valeur à un nom qui est aussi une variable du programme principal : `types.parag` a dû appeler les siennes `given_file`, `given_folder` ;
- une valeur par défaut ne peut pas être un tableau vide (`facts = []`), faute de pouvoir écrire son type ;
- `for_each k in 1 to size of t` sur un tableau vide fait deux tours (1, puis 0) : une plage va à rebours toute seule, même avec `step 1` ;
- un tableau donné à une fonction est copié : pour qu'elle le remplisse, il faut `&` (`define collect with n, &out`) ;
- ✅ réglé : un `if …:` d'une ligne n'a plus de `else` (le `else` qui suit appartient au bloc autour) ; une variable vit dans son bloc ; `where`, `check`, `stop`, `descending`, `from`, `to`, `step`, `by` ne sont plus réservés.

## La suite

Le **générateur d'assembleur** (`src/codegen.js`) : il lira l'arbre vérifié et écrira l'assembleur x86-64. Avant lui, le vérificateur en Paragraph devra noter ce dont il a besoin (la place de chaque variable, les cases cachées des boucles…). Quand il sera fait, le compilateur en Paragraph pourra se compiler lui-même.
