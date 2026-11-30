# Le bootstrap : Paragraph écrit en Paragraph

Le but, à terme : que le compilateur de Paragraph soit écrit en Paragraph. On le réécrit étape par étape, en commençant par le **lexer** (v1.5). Chaque étape réécrite doit donner **exactement** le même résultat que celle du compilateur en JavaScript.

```text
bootstrap/lexer.parag     le lexer, en Paragraph (public define tokenize with source)
bootstrap/tokens.parag    montre les tokens d'un fichier, un par ligne
tests/bootstrap.test.js   compare avec src/lexer.js, pour tous les fichiers .parag du projet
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

## Comment il est écrit

- Une classe `Lexer` garde la source (`split source by ""` : un tableau de lettres), la position (`i`, `line`, `column`) et les tokens déjà lus. Ses fonctions suivent celles de `src/lexer.js` : `advance`, `peek`, `read_text`, `read_braces`, `read_letter`, `read_raw_text`, `run`.
- Les tokens sont des objets `Token` (`kind`, `value`, `line`, `column`, `written`) dans **une seule liste**. Un texte `"Hello {name}!"` donne `TEXT`, `PART "Hello "`, `EXPR`, `WORD name`, `EOF`, `EXPR_END`, `PART "!"`, `TEXT_END` (en JavaScript, les morceaux sont rangés dans le token `TEXT`).
- Une valeur entre accolades est lue par un autre `Lexer`, créé pour elle, qui commence à la bonne ligne et la bonne colonne.
- Les mots réservés, les types, les symboles et les mots français sont des constantes (`KEYWORDS`, `SYMBOLS`, `FRENCH`…).
- Pour un programme en français, les tokens sont lus comme en anglais, puis chaque mot français est remplacé par son mot anglais (le mot écrit est gardé dans `written`).
- Une erreur est un `oops "ligne:colonne: message"`, avec le même message que le compilateur.

## Ce que le bootstrap a appris au langage

Écrire le lexer en Paragraph a montré ce qui manquait. Ce qui a été ajouté au langage (v1.5) :

| Manque | Maintenant |
|---|---|
| Ranger deux lettres ou deux textes | `c >= 'a' and c <= 'z'`, `"apple" < "banana"` |
| Un long tableau sur plusieurs lignes | les retours à la ligne ne comptent pas entre `[ ]` et `{ }` |
| Plusieurs résultats d'une fonction de classe | `special, inner = my read_braces()` |
| Une fonction qui s'appelle elle-même sans rien donner | acceptée : elle ne donne rien |
| `split texte by ""` lent sur un long texte | une seule lecture du texte |

Ce qui reste à voir pour la suite :

- pas de caractère spécial pour le retour chariot : on écrit `13 as letter` ;
- pas de test « est une lettre » pour toutes les langues : `is_letter` reconnaît les lettres latines, grecques, cyrilliques, chinoises, japonaises et coréennes ;
- une liste partagée par plusieurs objets s'écrit encore avec un tableau dans un champ.

## La suite

Le **parser** : il lira la liste des tokens de `tokenize` et construira l'arbre du programme, avec des classes pour chaque sorte de nœud.
