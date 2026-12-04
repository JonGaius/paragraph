# Les tests

Les tests utilisent `node:test`, intégré à Node : aucune dépendance.

```sh
npm test
```

## Les fichiers de tests

| Fichier | Ce qu'il vérifie |
|---|---|
| `tests/lexer.test.js` | Les tokens produits, leurs positions, les caractères inconnus |
| `tests/parser.test.js` | La forme des arbres (priorités, parenthèses, `^`, `;`) et tous les messages d'erreur |
| `tests/checker.test.js` | Variables, constantes, types déduits, et les erreurs de sens |
| `tests/programs.test.js` | Des programmes complets, compilés en natif et lancés pour de vrai |
| `tests/docs.test.js` | Chaque exemple du guide « Apprendre » : il doit afficher exactement ce que la doc annonce |
| `tests/french.test.js` | Les messages en français : chaque phrase de `src/french-messages.txt`, chaque erreur des programmes de test, un programme en français |
| `tests/native.test.js` | Les mêmes programmes complets, avec la commande faite par le compilateur en Paragraph (`bin/paragraph-native`) |

## Vérifier la forme d'un arbre

Les tests du parser écrivent l'arbre sous une forme compacte, plus facile à lire :

```
show 2 + 3 * 4     →   (show (+ 2 (* 3 4)))
show (2 + 3) * 4   →   (show (* (+ 2 3) 4))
show 10 - 3 - 2    →   (show (- (- 10 3) 2))
```

## Les fixtures : des programmes et leur résultat attendu

Chaque fichier `tests/fixtures/nom.parag` est accompagné de :

- `nom.out` : ce que le programme doit afficher (et `nom.stderr` pour ses avertissements `hum`) ;
- ou `nom.err` : l'erreur qu'il doit produire ;
- ou `nom.tests` : ce que doit afficher `paragraph test`.

Le test compile le programme en assembleur, le transforme en exécutable avec `clang`, le lance, et compare. **Pour ajouter un test, il suffit d'ajouter deux fichiers.**

| Fixture | Ce qu'elle vérifie |
|---|---|
| `priorities` | `2 + 3 * 4`, parenthèses, gauche à droite |
| `decimals` | `-7 / 2`, `0.1 + 0.2`, `1 / 3`, double moins |
| `empty-lines` | Les lignes vides sont ignorées |
| `divide-by-zero` | L'erreur d'exécution, avec sa position |
| `missing-number` | Erreur de syntaxe, avec le `^` |
| `bad-character` | Caractère inconnu |
| `variables` | Déclarations et calculs avec des variables |
| `constants-and-power` | `always`, `^` de droite à gauche, `-2 ^ 2`, `mod` |
| `mod-zero` | `mod` avec zéro, à l'exécution |
| `constant-change` | Modifier une constante |
| `unclosed-comment` | Commentaire jamais fermé |
| `conditions` | `if` / `but if` / `else`, `if` sur une ligne, `?` |
| `comparisons` | Toutes les comparaisons, `~`, `not`, `and`, `or` |
| `short-circuit` | `and` / `or` évitent une division par zéro |
| `maybe-no-value` | Variable qui n'a de valeur que dans un `if` |
| `texts` | Interpolation, caractères spéciaux, `\`, texte brut, accents |
| `text-operations` | `+` entre textes, lettres, comparaisons |
| `multiline` | Nettoyage des textes sur plusieurs lignes |
| `text-plus-number` | Texte + nombre refusé |
| `loops` | `repeat`, `while`, `repeat until`, somme de 1 à 100 |
| `ranges` | Plages montantes, descendantes, avec pas entier et décimal |
| `skip-and-end-here` | `skip`, `end_here`, boucles imbriquées |
| `one-liners` | `if` / `but if` / `else` avec `:` |
| `depending-on` | Valeurs, plages, texte, `otherwise`, aucun choix |
| `step-zero` | Pas de zéro, à l'exécution |
| `functions` | Spécialisation, constantes, valeurs par défaut, arguments nommés, appel dans un texte |
| `recursion` | Factorielle, Fibonacci |
| `references-and-results` | `&`, `&` transmis d'une fonction à l'autre, plusieurs résultats |
| `actions` | `to_do`, `do_it` |
| `division-in-function` | Erreur d'exécution à l'intérieur d'une fonction |
| `arrays` | Positions, parties, `add`, `remove`, `replace`, `cut`, `truncate`, `for_each` |
| `array-functions` | `sorted`, `unique`, `sum`, `average`, `top`, `join`, `split`, `\|`, `where` |
| `text-as-array` | Lettres, parties, `contains`, `position`, accents |
| `maps` | `put`, lecture, `contains`, `remove`, `keys`, `values` |
| `copies` | `=` copie, paramètre copié, `&` modifie l'original |
| `out-of-range` | Position trop grande, à l'exécution |
| `try-it` | `if_wrong with problem`, `if_good`, `anyway`, erreurs du runtime et de `check` rattrapées |
| `retry` | `retry`, `skip` à l'intérieur d'un `try_it` |
| `retry-gives-up` | Après les essais, l'erreur continue |
| `hum` | Avertissement sur la sortie d'erreur, le programme continue |
| `oops` | Erreur non rattrapée |
| `testing` | `paragraph test` : tests réussis, `check` faux, erreur d'exécution |
| `classes` | Champs, méthodes, `my`, `private` caché à l'affichage, `readonly` |
| `inheritance-and-create` | `from`, méthode remplacée, `create` |
| `sharing` | `has`, `copy of`, `@`, `==`, objet modifié par une fonction |
| `choices-and-objects` | Choix sur une ou plusieurs lignes, `for_each`, `depending_on`, objet unique |
| `objects-in-lists` | `where` sur les champs, `top … by`, `sort … by`, `sorted … by` |
| `lists-and-sets` | `List` partagée, `Set` sans doublons |
| `dates` | Calendrier, mois, `days between`, `is before`, champs, `as Date` |
| `times-and-durations` | `Time`, `DateTime`, durées, minuit |
| `documents` | Niveaux créés seuls, JSON dans les deux sens, `as` |
| `conversions` | `as int`, `as decimal`, `as text`, `as bool`, `as letter` |
| `bad-date` | Date impossible |
| `number-types` | Tailles fixes, `float`, `!`, `as hex`, dépassement rattrapé |
| `exact` | `exact` sans erreur d'arrondi, pourcentages, conversions |
| `percent-and-rounding` | `%`, `rounded of`, `floor`, `ceil`, `abs`, `root`, `round … to` |
| `text-tools` | `upper`, `trim`, `starts_with`, `matches` |
| `list-tools` | `behind`, `ahead of`, `next`, `previous`, `swap`, `random`, `shuffle`, `convert` |
| `table` | `show … as table`, `show bold` (texte simple hors terminal) |
| `int-overflow` | Dépassement d'un `int` |

## Sous Linux

```sh
npm run test:linux
```

`tests/linux.mjs` compile chaque programme de `tests/fixtures` avec `--target linux`, puis lance un conteneur Docker (image `gcc:13`) qui compile le runtime, assemble chaque programme et le lance deux fois : normalement, puis en collectant à chaque réservation (`PG_GC_STRESS=1`). La sortie doit être exactement celle attendue sur Mac. Il faut que Docker tourne. Avec `npm run test:linux -- --native`, les programmes sont compilés par le compilateur écrit en Paragraph.
