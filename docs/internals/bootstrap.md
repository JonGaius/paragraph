# Le bootstrap : Paragraph écrit en Paragraph

Le compilateur de Paragraph est réécrit en Paragraph, étape par étape : le **lexer**, le **parser** et le **vérificateur** (v1.5), puis le **générateur** (v1.7). Chaque étape réécrite doit donner **exactement** le même résultat que celle du compilateur en JavaScript.

**Depuis la v1.8, le compilateur en Paragraph se compile lui-même** : compilé par le compilateur en JavaScript, il compile ses propres sources ; le programme obtenu les compile à son tour et écrit exactement le même assembleur (210 000 lignes, identiques à l'octet près). Voir [Le point fixe](#le-point-fixe-v1-8).

```text
bootstrap/lexer.parag     le lexer, en Paragraph (public define tokenize with source)
bootstrap/parser.parag    le parser, en Paragraph (public define parse with source, dump)
bootstrap/tokens.parag    montre les tokens d'un fichier, un par ligne
bootstrap/checker.parag   le vérificateur, en Paragraph (public define check_source)
bootstrap/codegen.parag   le générateur, en Paragraph (public define generate_source)
bootstrap/tree.parag      montre l'arbre d'un fichier, une instruction par ligne
bootstrap/types.parag     montre les erreurs d'un fichier, ou le type de chaque expression
bootstrap/compile.parag   compile un programme avec tout le compilateur en Paragraph : écrit son assembleur
bootstrap/paragraph.parag la commande paragraph en Paragraph (asm, test, linux, help), que lance
                          bin/paragraph-native avant clang : voir « La commande sans Node »
bootstrap/french.parag    les messages en français (src/french-messages.txt), comme src/french.js
tests/bootstrap.test.js   compare avec le compilateur : tous les fichiers .parag du projet, les petits
                          programmes (souvent faux) des tests unitaires, et les exemples de la doc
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
- La bibliothèque standard (`src/library/core.parag`) est reliée comme pour un vrai programme : `max of t` devient un appel de `core.max`, et une erreur dans la bibliothèque est montrée à l'endroit de l'appel (v1.7).
- Le vérificateur note aussi, sur la valeur, ce que le générateur doit faire en la rangeant (`store` : vérifier qu'un entier tient dans son type, arrondir un `float`).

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

- une liste partagée par plusieurs objets s'écrit encore avec un tableau dans un champ ;
- un tableau donné à une fonction est copié : pour qu'elle le remplisse, il faut `&` (`define collect with n, &out`) ;
- ✅ réglé : un `if …:` d'une ligne n'a plus de `else` (le `else` qui suit appartient au bloc autour) ; une variable vit dans son bloc ; `where`, `check`, `stop`, `descending`, `from`, `to`, `step`, `by` ne sont plus réservés (v1.5) ; une plage ne compte à rebours qu'avec un pas négatif, un paramètre peut dire son type (et avoir une liste vide par défaut), une fonction d'un autre fichier a ses propres variables, `{return}`, `c is a letter`, un calcul devant `of` (v1.6) ; `at`, `empty` ne sont plus réservés, `"#"` dans un commentaire (v1.7).

## Le générateur (première version, v1.7)

```sh
paragraph bootstrap/compile.parag examples/hello.parag hello.s src/library/core.parag
```

- `bootstrap/codegen.parag` lit l'arbre vérifié (le type de chaque nœud, noté par le vérificateur) et écrit l'assembleur x86-64, comme `src/codegen.js` : chaque valeur passe par `xmm0`, un calcul garde son côté gauche sur la pile, un texte est l'adresse de ses lettres, les erreurs sautent vers `pg_raise` avec le même message. Le programme est ensuite assemblé avec le même runtime.
- Une fonction a une routine par version, comme dans le compilateur, mais deux versions qui donnent le même code n'en font qu'une (un `int` et un `decimal` sont tous deux des nombres en `xmm0`, et une méthode héritée trouve les champs du parent aux mêmes places dans l'objet de l'enfant). Comme l'arbre ne garde que les types de la dernière version vérifiée, le générateur demande au vérificateur de revérifier le corps de la fonction avec les types d'une version (`recheck`) juste avant de l'écrire. À chaque appel, il retrouve la version utilisée d'après le type des valeurs données (et de `my`).
- Une classe `Generator` garde les lignes de la routine en cours, les nombres et les textes de la section `.data`, et la place et le type de chaque variable (une case de la pile par nom ; la case 0 sert à `asprintf`). Chaque fonction appelée devient une routine `L_fn_…`, écrite après `main`.
- Un tableau ou un dictionnaire est l'adresse d'une structure du runtime : le générateur appelle ses fonctions (`pg_array_push`, `pg_map_get`…) avec la convention du C (`give_value`, `give_kind`… rangent chaque opérande sur la pile, puis `call_runtime` les met dans `rdi`, `rsi`, `rdx`…). Pour montrer, comparer ou copier une valeur, il écrit la description de son type dans `.data` (`L_type_…`), comme le compilateur. `=` et l'appel d'une fonction copient un tableau lu dans une variable ; un tableau de tableaux est copié en profondeur.
- Cette version connaît : nombres, booléens, lettres, textes avec des valeurs dedans, variables, constantes, calculs (`+ - * / mod ^`), comparaisons, `and` / `or` / `not`, `show`, `if`, `while`, `repeat`, `for_each` sur une plage, `end_here`, `skip`, `depending_on`, fonctions (une version chacune) et `return`, `hum`, `oops`, `check`, `bof` et les permissions ; les tableaux et les dictionnaires : `[…]`, `{…}`, `t[i]`, `t[a to b]`, `m[k]`, `add`, `remove`, `remove pick`, `cut pick`, `replace`, `put … at`, `t[i] = …`, `clear`, `reverse`, `sort`, `truncate`, `for_each x in t` (et les lettres d'un texte), `contains`, `is empty`, `==` entre tableaux, `+`, `join`, `split`, et les mots de la bibliothèque (`size`, `first`, `last`, `top`, `bottom`, `sum`, `average`, `sorted`, `reversed`, `unique`, `copy`, `keys`, `values`, `position`, `upper`, `lower`, `rounded`, `abs`…), avec `where` (`count of t where it > 3`) ; les classes : `new` (et `create`), les champs, les méthodes et `my`, `has`, l'héritage, les capacités et le polymorphisme (une table classe → routine, lue par `pg_dispatch` pendant que le programme tourne), la description de chaque classe dans `.data` (`L_class_…`) pour montrer et comparer les objets. Depuis la v1.8 : `try_it` / `if_wrong` / `if_good` / `anyway` et `retry` (avec `setjmp`, comme le compilateur ; `return`, `end_here` et `skip` préviennent le runtime des `try_it` qu'ils quittent) ; `nothing`, `safe`, `x is T`, `x is nothing`, `== nothing` et les types « peut être » (`int or nothing` est un nombre ou la valeur spéciale de `nothing` ; les autres unions sont des boîtes qui gardent leur type, `pg_box` : le vérificateur note sur le nœud la boîte à faire, `box`, ou à ouvrir, `unbox`) ; `as` ; `$args`, `$os`, `$HOME`… ; les fichiers (`new File(…)`, `read`, `put … in`, `add … to`, `exists`, `files of`, `all files under`, `above`, `get`) ; les valeurs par défaut et les valeurs nommées (le vérificateur garde sur l'appel la valeur de chaque paramètre, `resolved`) ; les paramètres `&` (la case garde l'adresse de la variable de l'appelant) ; plusieurs résultats (`a, b = f()`) ; `quit` ; `is a letter`, `is a digit` ; les verbes sur un champ ou un élément (`add t to my tokens`) ; les actions (`to_do`, `do_it`, `f(3)`, une fonction utilisée comme valeur : un bloc qui garde son numéro et une copie des variables lues autour, passé à la routine comme premier argument caché ; `pg_callable_dispatch` choisit la routine quand une variable peut tenir plusieurs sortes d'actions), `each … becomes`, les tris par champ ou par règle (`sorted of … by`, `sort … by` : les clés sont faites par un `each` que le vérificateur garde sur le nœud) ; `?`, `show` avec un style (`bold`, `in red`, `as table`), `20%` et `price - 10%` (le vérificateur marque le calcul, `percent_of`), `~`, `!`, `random`, `next of` / `previous of`, `matches`, `add … behind` / `ahead of`, `shuffle`, `round … to`, `swap`, `convert`, `take … from`, les choix (le numéro de leur valeur, et une table de leurs noms dans `.data`), les objets uniques (une constante globale, faite à sa ligne), la comparaison d'objets de deux classes ; les `test` sont sautés ; `List` et `Set` (des tableaux du runtime, décrits `8` et `9` ; `add` sur un `Set` saute les doublons, `pg_set_add`) ; les dates et les durées (`new Date(…)`, `$today`, `2 hours`, `days between`, `d.year`, `+`, `-`, `*` et les comparaisons, `as Date`… : le générateur retrouve d'après les types ce que le compilateur note sur le nœud) ; les documents (`new Document`, `doc.a.b` qui crée les niveaux manquants quand on y écrit, `pg_doc_set`, `as Document`, `as int`, `contains`, `size of`, `keys of`, `all keys under`) ; tous les types de nombres : `tinyint`… `unsigned int` et `float` restent des doubles, vérifiés ou arrondis quand on les range ; `bigint`, `unsigned bigint` et `exact` sont des entiers de 64 bits, calculés avec les instructions des entiers (`add`, `imul`, `jo` pour le dépassement) ou par le runtime (`pg_exact_mul`…). Comme dans le compilateur, le vérificateur note sur chaque valeur où un grand nombre rencontre un nombre ordinaire (`wide` : `to:bigint`, `wide:exact`, `double`) et, sur un rangement, vers quel type ranger (`store` : `wide:…`). ; et la concurrence et le système : les minuteries et les réactions (le corps d'un `every` ou d'un `when` est une routine `L_task_…` qui reprend le cadre de `main`, gardé dans `L_main_rbp` ; une variable surveillée appelle `pg_notify` quand elle change), les tâches (`in_background` : une entrée `L_bg_…` à la convention du C appelle la routine de l'action), `wait`, `wait until`, `ask`, `pause`, `launch` (l'autre programme est compilé en même temps et ses étiquettes préfixées `C1_`), `unsafe`, `@`, les liens et les verrous. Pour ce qu'elle ne connaîtrait pas, elle répond `skip NOT YET: …` et n'écrit rien.
- Le test compile avec elle chaque fichier du projet et chaque exemple de la doc ; pour les **425 programmes** qu'elle compile (199 en v1.7, 294 au point fixe), c'est-à-dire tous ceux que le compilateur accepte, le programme obtenu affiche exactement la même chose (sortie, erreurs, code de sortie) que celui du compilateur. Les deux programmes reçoivent la même graine pour le hasard (`PG_RANDOM_SEED`), pour que `random of` donne la même chose.

## La commande sans Node

`bin/paragraph-native` est la commande `paragraph` faite avec le compilateur en Paragraph : `launch`, `build` (et `--target linux`), `asm`, `test`, `help`, `--version`. Un petit script `sh` fait ce que Paragraph ne sait pas faire : lancer clang, puis le programme. Tout le reste est écrit en Paragraph, dans `bootstrap/paragraph.parag` :

- il lit le programme, le compile avec `compile_source` (de `codegen.parag`), et écrit l'assembleur seulement s'il n'y a pas d'erreur (le script le voit à ce fichier) ;
- il montre les erreurs comme le compilateur (`Error at f.parag, line 2, column 6: …`, la ligne, le `^`, puis « 3 errors »), en français pour un programme en français (`french_text`, dans `french.parag`, qui lit `src/french-messages.txt` comme `src/french.js`), et les avertissements (`hum: …`, en jaune dans un terminal) ;
- `test` : `main` ne garde que l'en-tête et les constantes, puis lance chaque bloc `test` dans un `try_it` ; le runtime compte ceux qui passent et donne le code de sortie ;
- `--target linux` : les fonctions du C sans `_` et appelées par la PLT, `main` au lieu de `_main` (`for_linux`) ;
- `launch nom` (un nom calculé pendant que le programme tourne) relance `bin/paragraph-native` par `/bin/sh` ; `launch "autre.parag"` compile l'autre programme en même temps.

Le compilateur est fabriqué une fois dans `bootstrap/build/` : la première fois par le compilateur en JavaScript, ensuite par lui-même quand un fichier de `bootstrap/` change. `tests/native.test.js` lance chaque programme de `tests/fixtures` avec cette commande et compare avec ses fichiers `.out`, `.err` et `.tests` ; `npm run test:linux -- --native` fait tourner sous Linux (Docker) l'assembleur qu'elle écrit.

## Le point fixe (v1.8)

Le compilateur en Paragraph met environ **3 secondes** à se compiler (6 secondes pour le compilateur en JavaScript). Il en mettait 90 au début de la v1.8 ; ce qui l'a accéléré, trouvé avec `sample` (le profileur de macOS) :

| Cause | Correction |
|---|---|
| `join` (et l'affichage des tableaux, des dictionnaires, des objets) collait chaque morceau avec `strcat`, qui reparcourt tout le texte déjà écrit : quadratique sur les 210 000 lignes de l'assembleur | le runtime avance un curseur au bout du texte (`put_text`) |
| `for_each x in my liste` copiait la liste à chaque tour de recherche (`find_class`, `find`…) | pas de copie quand le corps ne peut pas changer de tableau (voir [le générateur](./codegen#for-each-x-in-tab)) |
| le générateur recalculait le nom de chaque version de fonction, pour chaque appel | calculé une fois, et les versions gardées en mémoire |
| le vérificateur créait un nœud « rien trouvé » à chaque recherche ratée, et une liste des ancêtres à chaque test de sous-type | un seul nœud partagé ; les parents parcourus un par un |
| le ramasse-miettes et `malloc` prenaient les trois quarts du temps : un `malloc` et un `free` par bloc, et la pile comparée à chaque bloc à chaque collecte | les petits blocs vivent dans des pages, une taille de place par page, avec des listes de places libres (voir [le runtime](./runtime#la-memoire-le-ramasse-miettes-v0-14)) : de 9 à 3 secondes |

```sh
npm run test:self     # environ 30 secondes, sous macOS
```

```text
stage 0: the compiler in JavaScript compiles compile.parag… 6 s
stage 1: compile.parag compiles itself… 4 s
stage 2: the compiler made by stage 1 compiles compile.parag… 3 s
ok: stage 1 and stage 2 are the same (246516 lines of assembly)
tokens.parag, compiled by stage 0 and by stage 1… 0 s
tree.parag, compiled by stage 0 and by stage 1… 1 s
types.parag, compiled by stage 0 and by stage 1… 4 s
ok: the compiler in Paragraph compiles itself
```

- **Stage 0** : le compilateur en JavaScript compile `bootstrap/compile.parag` (le compilateur en Paragraph : lexer, parser, vérificateur, générateur).
- **Stage 1** : ce programme compile `compile.parag` ; on assemble ce qu'il écrit.
- **Stage 2** : le programme obtenu compile encore `compile.parag`. Son assembleur est **identique** à celui du stage 1 : le compilateur en Paragraph, compilé par lui-même, fait exactement ce qu'il fait quand le compilateur en JavaScript l'a compilé.
- Le lexer, le parser et le vérificateur compilés par le stage 1 donnent aussi les mêmes tokens, les mêmes arbres et les mêmes types que ceux compilés par le compilateur en JavaScript, pour tous les fichiers du projet.

Ce qui reste :

- **le reste du langage** dans le générateur en Paragraph : les dates, les `List` et `Set`, les `Document`, les nombres larges, les tâches, les minuteurs… (il ne les utilise pas lui-même ; il répond `skip NOT YET` pour les programmes qui s'en servent).
