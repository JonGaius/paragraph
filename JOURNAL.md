# Journal

## 2026-12-04 — v1.9 : un programme en français parle français

- **Fait, à l'exécution** : un programme en français appelle `pg_french()` au début de `main` (les deux générateurs). Le runtime écrit alors en français ses quelque 100 messages d'erreur (une table de formats, avec les mêmes `%s` dans le même ordre) et le début des erreurs (`Erreur dans f.parag, ligne 3, colonne 13 : notes a 2 éléments, il n'y a pas d'élément 3`). Il écrit aussi `vrai` / `faux` / `rien` partout (`montre`, dans un texte, dans un tableau), les mois et les jours (`4 décembre 2026`, `vendredi`), les états des tâches, les `hum` et les tests (`1 test réussi, 2 ratés`). `"vrai" comme booléen` est accepté. Un `Document` écrit toujours du JSON.
- **Fait, à la compilation** : `src/french-messages.txt` donne la phrase française de chacun des 520 messages du compilateur, avec `$1`, `$2`… pour les parties qui changent. Une partie est traduite à son tour : c'est une autre phrase du fichier, un type (`an array of int` → `un tableau de entier`) ou des mots du langage. Ensuite, les mots entre guillemets passent en français, comme avant. L'en-tête devient `Erreur dans …, ligne …, colonne … :`, puis `3 erreurs`. Les avertissements sont traduits aussi. Le même fichier est lu par `src/french.js` et par le compilateur en Paragraph (`bootstrap/french.parag`), avec le même algorithme : la commande sans Node donne les mêmes messages. Un message absent du fichier reste en anglais.
- **Tests** : `tests/french.test.js` (le fichier, des exemples, chaque erreur des programmes de test) ; nouveaux programmes `french-runtime`, `french-runtime-error`, `french-tests`. Les 207 messages différents produits par les tests ont tous leur phrase française. Tout passe : `npm test` (1012 tests ; le générateur en Paragraph compile 429 programmes, identiques), le point fixe, et Linux (146 exécutions, avec les deux compilateurs).
- **Prochaine étape** : à choisir dans la feuille de route : pages web (JavaScript, `Page`), vrai parallélisme (L7) ou Mac ARM.

## 2026-12-02 — v1.8 : Paragraph se compile lui-même

- **Fait** : le générateur en Paragraph apprend `try_it` / `if_wrong` / `if_good` / `anyway` et `retry`, `nothing`, `safe`, `x is T`, les unions (boîtes notées par le vérificateur : `box`, `unbox`), `as` (et `as hex`), `$args` et les autres valeurs du système, les fichiers, les valeurs par défaut et nommées (`resolved`), les paramètres `&`, plusieurs résultats, `quit`, `is a letter`, les verbes sur un champ (`add t to my tokens`), et une routine par version d'une fonction (le vérificateur revérifie le corps avec les types de chaque version, `recheck`). 271 programmes compilés avec lui, chacun identique (199 avant).
- **Le point fixe** : le compilateur en Paragraph compile ses propres sources ; le programme obtenu les recompile et écrit exactement le même assembleur (210 405 lignes). Le lexer, le parser et le vérificateur qu'il compile donnent les mêmes résultats sur tous les fichiers du projet. Nouveau test : `npm run test:self` (environ 5 minutes). Corrigé dans le test du générateur : chaque programme tourne dans son propre dossier vide.
- **Fait, la vitesse** : le compilateur en Paragraph se compile en 9 s au lieu de 90 (6 s pour celui en JavaScript). Trouvé avec `sample` : `join` quadratique dans le runtime (`strcat`), `for_each` qui copiait la liste même quand le corps ne peut pas la changer (les deux générateurs ne copient plus dans ce cas : tous les programmes en profitent), des textes et des nœuds jetables dans le vérificateur et le générateur en Paragraph. `npm run test:self` prend une minute.
- **Fait, ensuite** : le générateur en Paragraph connaît les actions (`to_do`, `do_it`, `f(3)`, une fonction utilisée comme valeur, une variable qui peut tenir plusieurs sortes d'actions), `each … becomes`, et les tris par champ ou par règle (`sorted of … by`, `top of … by`, `sort … by`). Corrigé dans le vérificateur en Paragraph : les valeurs rangées dans un tableau ou un dictionnaire d'unions (`[1, "two"]`, `add 3 to mixed`) sont mises en boîte, comme dans le compilateur. 294 programmes compilés avec lui, chacun identique.
- **Fait, ensuite** : le générateur en Paragraph connaît les petits morceaux qui lui manquaient : `?`, `show` avec un style (`bold`, `in red`, `as table`), `20%` et `price - 10%`, `~`, `!`, `random … to …`, `random of`, `next of` / `previous of`, `matches`, `add … behind` / `ahead of`, `shuffle`, `round … to`, `swap`, `convert`, `take … from`, les choix (`choice … between`, leurs valeurs, `for_each` sur un choix), les objets uniques, la comparaison d'objets de deux classes, et il saute les `test`. Le vérificateur en Paragraph note `price - 10%` et garde l'objet créé pour un objet unique. 337 programmes compilés avec lui, chacun identique (294 avant) ; le point fixe tient toujours (220 914 lignes d'assembleur).
- **Fait, ensuite** : le générateur en Paragraph connaît les objets intégrés : `List` et `Set`, les dates et les durées (`Date`, `Time`, `DateTime`, `Duration`, leurs champs, leurs calculs et leurs conversions), les documents (`Document`, `doc.a.b = …`, `as Document`, `contains`, `size of`, `keys of`, `all keys under`). Le vérificateur en Paragraph ne note pas sur le nœud ce que fait un calcul de dates : le générateur le retrouve d'après les types. 367 programmes compilés avec lui, chacun identique ; le point fixe tient (226 398 lignes).
- **Fait, ensuite** : le générateur en Paragraph connaît tous les types de nombres : `tinyint`… `unsigned int` et `float` (des doubles, vérifiés ou arrondis quand on les range), `bigint`, `unsigned bigint` et `exact` (des entiers de 64 bits : littéraux, calculs avec dépassement, `-`, `abs of`, comparaisons, conversions, collections et clés de dictionnaire). Le vérificateur en Paragraph note maintenant, comme le compilateur, où un grand nombre rencontre un nombre ordinaire (champ `wide` du nœud : un argument, un élément, une position, un `return`…) et vers quel type ranger. Corrigé en route : `make_literal` perdait le texte d'un nombre négatif rangé dans un `exact`. 382 programmes compilés avec lui, chacun identique ; le point fixe tient (235 067 lignes).
- **Fait, ensuite** : le générateur en Paragraph connaît la concurrence et le système : les minuteries (`every`) et les réactions (`when … changes`), dont le corps devient une routine qui travaille sur le cadre de `main` (écrite à part pendant que `main` s'écrit, pour que le cadre de `main` ait la place de ses variables) ; une variable surveillée prévient le runtime quand elle change (`pg_notify`, et `pg_notify_object` pour un champ ou un élément) ; `stop`, `pause`, `resume` ; les tâches (`in_background`, `wait for`, `is done`, avec une petite entrée à la convention du C par routine) ; `wait`, `wait until`, `ask`, `pause` (la table des variables visibles), `launch "autre.parag"` (l'autre programme est compilé en même temps, ses étiquettes préfixées `C1_`) ; `unsafe` (les entiers et les grands nombres font le tour), `@` et les adresses ; les liens `&` et `unlink`, `lock` / `unlock`. Le vérificateur en Paragraph apprend `ask`. Corrigé en route : une `List` ou un `Set` n'est plus copié quand on le donne à une fonction ou à une action (ils sont partagés, comme dans le compilateur) ; le test du générateur donne la même graine au hasard aux deux programmes (`PG_RANDOM_SEED`). **425 programmes compilés avec lui, chacun identique** : tous ceux que le compilateur accepte (les 43 autres sont des exemples d’erreurs). Le point fixe tient (245 327 lignes).
- **Fait, ensuite** : la commande sans Node, `bin/paragraph-native` : le compilateur écrit en Paragraph fait `launch`, `build` (et `--target linux`), `asm`, `test` et `help`, avec les mêmes messages que la commande en JavaScript (erreurs avec la ligne et le `^`, plusieurs erreurs, en français pour un programme en français, avertissements). La partie en Paragraph est `bootstrap/paragraph.parag` ; un petit script `sh` lance clang puis le programme. Le générateur en Paragraph apprend le mode test, l'assembleur pour Linux et `launch` avec un nom calculé. Le compilateur est fabriqué une fois dans `bootstrap/build/` (par Node la première fois, ensuite par lui-même). Nouveau test : `tests/native.test.js` (chaque programme de `tests/fixtures`, comparé à ses fichiers `.out`, `.err`, `.tests`) ; sous Linux (Docker), `npm run test:linux -- --native` : 144 exécutions identiques. Le point fixe tient (246 516 lignes).
- **Fait, ensuite** : un allocateur plus rapide dans le runtime. Les petits blocs (jusqu'à 512 octets) vivent dans des pages de 256 Ko, une taille de case par page, avec une liste des cases libres. Le ramasse-miettes retrouve la page d'une adresse par un masque, et ne libère plus chaque bloc un par un avec `free`. Les gros blocs passent toujours par `malloc`. Le compilateur en Paragraph se compile en 3 s au lieu de 9, avec exactement le même assembleur. Tous les tests passent, aussi avec `PG_GC_STRESS=1`, et sous Linux (144 exécutions identiques, avec les deux compilateurs). `npm run test:self` prend environ 30 secondes.
- **Prochaine étape** : en français, les phrases des messages d'erreur et l'affichage de `true` / `false` / `nothing` (reste de la v1.3).

## 2026-12-01 — v1.7

- **Fait, dans le langage** : `at` et `empty` ne sont plus réservés (ils ne comptent qu'à leur place : `put 5 in m at "a"`, `t is empty`) ; un texte entre guillemets dans un commentaire est sauté en entier (`# the "#" sign #`) ; un texte seul avant `define` explique où mettre la description d'une fonction.
- **Fait, le bootstrap** : le vérificateur en Paragraph relie la bibliothèque standard (`core.parag`), comme le compilateur (382 programmes identiques), et note ce que le générateur doit faire en rangeant un nombre (vérifier qu'un entier tient). **Première version du générateur en Paragraph** (`bootstrap/codegen.parag`, et `bootstrap/compile.parag` qui écrit l'assembleur d'un programme) : nombres, booléens, textes avec des valeurs dedans, variables et constantes, calculs, comparaisons, `show`, `if`, `while`, `repeat`, `for_each` sur une plage, `depending_on`, fonctions, `hum`, `oops`, `check`, permissions. Le test compile 114 programmes (fichiers du projet et exemples de la doc) avec lui : chacun affiche exactement la même chose qu'avec le compilateur.
- **Fait, ensuite** : le générateur en Paragraph connaît les tableaux et les dictionnaires (littéraux, positions, verbes, `for_each`, `where`, les mots de la bibliothèque, `join`, `split`, les copies faites par `=`) : 172 programmes compilés, chacun identique.
- **Fait, ensuite** : le générateur en Paragraph connaît les classes (`new`, `create`, champs, méthodes et `my`, `has`, héritage, objets dans les tableaux, `copy of`), les capacités et le polymorphisme (une table classe → routine lue pendant que le programme tourne), et les fonctions appelées avec un entier puis un décimal. Corrigé en route : `contains` sur un tableau d'objets dans le vérificateur en Paragraph ; une erreur dans un fichier utilisé avec `use` cite ce fichier. Dans le langage : une partie vide `t[k to k - 1]` (`s[i + 1 to size of s]` après la dernière lettre donne `""`).
- **Prochaine étape** : `try_it`, les actions, `nothing`, les dates.

## 2026-11-30 — v1.6

- **Fait** : la documentation est réorganisée en quatre parties (Guide, Référence, Notes techniques, Contribuer), avec une Référence d'environ 150 fiches (une par mot du langage, chacune avec un exemple vérifié par les tests) et une section pour les développeurs qui viennent de Python, JavaScript, Java ou C#.
- **Fait, dans le langage** : une plage ne compte à rebours qu'avec un pas négatif (`for_each i in 3 to 1 step -1`) : `for_each k in 1 to size of t` ne fait aucun tour quand `t` est vide ; un paramètre peut dire son type (`into is array of text = []`), ce qui permet une valeur par défaut vide ; une fonction d'un fichier utilisé avec `use` peut avoir ses propres variables, même si le programme a les mêmes noms. Aussi : `c is a letter` (une lettre de n'importe quelle langue, d'après la table Unicode, dans le runtime) et `c is a digit` ; le caractère spécial `{return}` ; un calcul devant `of` (`first (size of t) - 1 of t`). Le lexer, le parser et le vérificateur écrits en Paragraph suivent (382 programmes identiques) ; le lexer en Paragraph reconnaît maintenant les lettres exactement comme celui du compilateur.

## 2026-11-30 — v1.5

- **Fait, dans le langage** : `<` `>` `<=` `>=` entre textes et lettres ; tableaux et dictionnaires sur plusieurs lignes ; `gives` (une fonction dit ce qu'elle donne) ; `take name, age from ana` (plusieurs champs d'un coup) ; `oops` termine un chemin ; une constante `TAX is always 20%` marche comme `20%` ; un `if …:` d'une ligne est seul (pas de `else` après lui) ; une variable vit dans son bloc ; `to`, `step`, `from`, `by`, `where`, `descending`, `check`, `stop` ne sont plus réservés. Corrigé : un enfant entre dans un tableau de son parent avec `add`. Nouvel exemple : `examples/bookshop.parag` (tout le langage en un programme).
- **Fait, le bootstrap** : le lexer, le parser et le vérificateur de Paragraph sont réécrits en Paragraph (`bootstrap/lexer.parag`, `parser.parag`, `checker.parag`, avec le lien des fichiers `use`). `tests/bootstrap.test.js` vérifie qu'ils donnent exactement les mêmes tokens, les mêmes arbres, et les mêmes erreurs, types et avertissements que le compilateur, pour les 380 programmes de test.
- **Prochaine étape** : le générateur d'assembleur en Paragraph ; puis le compilateur pourra se compiler lui-même.

## 2026-11-30 — v1.4

- **Fait** : les tâches. `t has in_background to_do … end` lance une tâche, `r = wait for t` attend sa fin et donne son résultat, `t is done`, `pause` / `resume` / `stop t`. Les tâches avancent à tour de rôle avec le programme et les minuteurs : chacune travaille jusqu'à ce qu'elle attende. Les variables cibles d'un verbe (`add x to results`) sont maintenant copiées par une action, et une action peut changer le contenu d'une `List` ou d'un objet qu'elle a reçu. 446 tests, aussi sous Linux.
- **Où on en est** : chaque tâche a sa propre pile (512 Ko) ; `switch_stack` (quelques lignes d'assembleur dans le runtime) garde les registres et passe d'une pile à l'autre. L'ordonnanceur tourne pendant `wait`, `wait until`, `wait for` et après la fin du programme. Le ramasse-miettes parcourt la pile de chaque tâche en attente.
- **Limite** : pas de vrai parallélisme (plusieurs processeurs) : il demanderait un ramasse-miettes et un runtime sûrs entre fils d'exécution.

## 2026-11-30 — v1.3, deuxième partie : la bibliothèque en Paragraph

- **Fait** : `src/library/core.parag`, une bibliothèque standard écrite en Paragraph et rattachée à chaque programme (comme un `use` invisible) : `max of`, `min of`, `product of`, `clamp(x, a, b)`, `gcd(a, b)`, et `reversed of` / `capitalize of`, qui étaient en C. Une fonction du programme du même nom passe avant ; une erreur de type dans la bibliothèque est montrée à l'endroit de l'appel.

## 2026-11-30 — v1.3, première partie : Paragraph en français

- **Fait** : `bof langue = "fr" fin`, puis le programme s'écrit en français (`si`, `sinon`, `pour_chaque`, `définis`, `montre`, `ceci est classe`, `chaque … devient`…). Le lexer remplace chaque mot français par le mot anglais (`src/french.js`, 187 mots), les mots anglais restent valables, les noms acceptent les accents. Les messages d'erreur citent les mots en français. La coloration (doc et VS Code) connaît les mots français. Chapitre 18 du guide, avec la table complète générée depuis le compilateur.
- **Reste à faire** : les phrases des messages d'erreur, et l'affichage de `true` / `false` / `nothing`, en français.

## 2026-11-30 — v1.2

- **Fait** : la fin des fonctions. Des actions écrites séparément (et des fonctions) peuvent aller dans une même liste ou une même variable (`ops = [add_one, triple]`, `greet = …` deux fois) ; `sorted of`, `sort`, `top of`, `bottom of` acceptent une règle après `by` (`by to_do with w: return size of w`, `by last_letter`). L'installateur : `./install.sh` met la commande `paragraph` dans le `PATH` ; `paragraph shop.parag` compile et lance, `paragraph` seul ouvre le shell. 432 tests.
- **Où on en est** : chaque action est maintenant un bloc dont le mot 0 est son numéro (dans `.data` pour une action sans copies et pour une fonction donnée en valeur) ; un appel à travers une valeur qui peut tenir plusieurs sortes demande à `pg_callable_dispatch` la bonne version. Le tri par règle calcule d'abord les clés (`each x of … becomes rule(x)`), puis trie par elles (tri stable).

## 2026-11-30 — v1.1

- **Fait** : les fonctions. `to_do with a, b: return …` (une action prend des valeurs et donne des résultats, appelée `f(3)`), les actions qui lisent les variables autour d'elles (des copies faites à leur création), les fonctions données en valeur (`apply_twice(triple, 2)`, le nom sans parenthèses), les fonctions qui fabriquent des actions (`make_adder(5)`). Le dépôt est sur GitHub. 426 tests, et tout passe aussi sous Linux.
- **Où on en est** : chaque `to_do` a son type (`action#N`) ; une fonction qui reçoit une action est spécialisée pour elle, donc l'appel est direct. Une action est l'adresse de son environnement (les copies), passé en premier argument caché ; une variable copiée se lit à `[environnement + 8 × i]`.
- **Prochaine étape** : à choisir (mots-clés en français, unités, cœur / bibliothèque, tâches en parallèle, *bootstrap*).

## 2026-11-30 — Linux, pour de vrai

- **Fait** : les programmes de test lancés sur un vrai Linux x86-64 (Docker, image `gcc:13`). Un seul problème : `mergesort` n'existe que sur macOS ; le runtime a maintenant son propre tri stable (`stable_sort`). Ensuite, les 61 programmes donnent exactement la même sortie que sur Mac, aussi en collectant à chaque réservation, et le runtime compile sans aucun avertissement (`gcc -Wall`). Nouvelle commande : `npm run test:linux`.
- **Prochaine étape** : à choisir (Mac ARM, JavaScript et `Page`, cœur / bibliothèque, *bootstrap*).

## 2026-11-30 — v1.0

- **Fait** : Paragraph 1.0. `can be` dans les champs (`boss can be Person or nothing`, qui vaut `nothing` sans valeur) et dans les listes, avec des parenthèses (`array of (int or nothing)`, `map of text to (int or text)`) ; `add`, `remove`, `contains`, `position of` les acceptent. `each x of tab becomes x * 2` : une nouvelle liste transformée (aussi sur un texte). `65 as letter` et `code of 'A'`. Un vieux défaut corrigé au passage : les dictionnaires de dictionnaires (`map of text to map of text to int`) lisaient mal le type de leurs valeurs. 416 tests (dont 146 exemples de la doc).
- **Où on en est** : dans un nom de type, une union entre parenthèses n'est pas une union du type entier ; le vérificateur et le générateur découpent les « or » au premier niveau seulement. Un élément qui va dans une liste de types mélangés passe dans une boîte (`boxAs`).
- **Après** : essayer sous Linux, viser le Mac ARM et JavaScript, séparer le cœur et la bibliothèque, puis réécrire le compilateur en Paragraph.

## 2026-11-30 — v0.18

- **Fait** : le shell et `pause`. `paragraph shell` : on tape Paragraph ligne par ligne (blocs sur plusieurs lignes, valeur seule affichée), avec `:help`, `:help nom`, `:test`, `:launch`, `:session`, `:reset`, `:end_it`. `pause` seul devient un point d'arrêt : on lit `total`, `p.name`, `tab[2]`, `ages["Tom"]`, `:vars`, puis `:resume` ou `:end_it`. Décision : on garde `class` (plutôt que `concept`). Chapitre 17 du guide. 407 tests.
- **Où on en est** : à chaque `pause`, le compilateur écrit une table des variables visibles (nom, description du type, place dans le cadre) ; `pg_pause` lit les commandes et suit les champs et les positions grâce aux descriptions de types. Le shell recompile et rejoue la session à chaque ligne, avec `PG_RANDOM_SEED` et les réponses à `ask` déjà données, et n'affiche que la nouvelle sortie.
- **Prochaine étape** : vers la v1.0 (à décider : `can be` pour les champs et les tableaux, `each … becomes`, essai réel sous Linux…).

## 2026-11-30 — v0.17

- **Fait** : quatre limites corrigées. L3 : `bigint`, `unsigned bigint` et `exact` deviennent de vrais entiers 64 bits (exacts jusqu'au bout, dépassement détecté par `jo`, multiplication et division des `exact` sur 128 bits dans le runtime ; listes, sommes, dictionnaires, conversions exactes depuis un texte). L9 : jusqu'à 10 erreurs à la fois, sans erreurs « en cascade ». L8 : `launch "x.parag"` compile l'autre programme avec le premier et le lance par `fork`, sans Node. L4 : `build --target linux` (les 58 programmes de test s'assemblent en ELF ; pas encore lancés sur un vrai Linux). 401 tests.
- **Où on en est** : le vérificateur marque les endroits où un grand nombre rencontre un nombre ordinaire (`toWide`, `toDouble`, `wideTo`) ; le générateur ne fait que suivre ces marques. Les autres entiers restent des `double`, où ils tiennent exactement.
- **Prochaine étape** : v0.18, le shell (`pause`, `:resume`, `:end_it`, `:test`, `:help`).

## 2026-11-30 — v0.16

- **Fait** : le polymorphisme. Un `Student` va là où on attend une `Person`, et chaque appel choisit la version de la vraie classe (même `my speak()` dans une fonction du parent). Les capacités : `this is ability Printable with : define print close_ability`, `this is class Book can Printable`, vérifiées (fonctions présentes, même nombre de paramètres) ; `array of Printable` ; `t can Printable`. `if p is Student` (avec rétrécissement : `p.school` dans le bloc). `b = &a`, `unlink b`, `b is linked to a`. `lock` / `unlock` sur les variables et les objets. Limite L6 corrigée. Chapitre 16 du guide. 398 tests (dont 141 exemples de la doc).
- **Où on en est** : la case 0 de chaque objet est l'adresse de la description de sa classe (avec le parent et les capacités), les champs commencent à 1 ; le bit le plus bas sert au verrou. Un appel qui peut atteindre plusieurs versions passe par une table *classe → routine* et `pg_dispatch`. Un lien `&` est une variable « ref » (comme un paramètre `&`) qui garde aussi sa propre case pour `unlink`.
- **Prochaine étape** : v0.17, les vrais entiers 64 bits, `launch` sans Node, plusieurs erreurs à la fois, Linux.

## 2026-11-30 — v0.15

- **Fait** : `nothing`, `can be`, `safe`. `x can be int or nothing`, `id can be int or text`, `a can be anything` (avec un `hum`), `safe …` (un petit `try_it` autour d'une expression : `safe pick 9 of tab`, `safe "abc" as int`, `safe first of … where`), `return nothing` (une fonction donne alors `T or nothing`), `x is int` / `x is nothing`. Le compilateur suit le chemin du programme : dans `if x != nothing`, après `and`, dans `else`, après `if x == nothing: return`, après `x = 5` ; une boucle oublie ce qu'elle modifie. L'exemple `library.parag` utilise enfin `safe` et `nothing`. Chapitre 15 du guide. 382 tests (dont 134 exemples de la doc).
- **Où on en est** : `nothing` est la valeur 0x7FF4DEAD00000000 (un NaN qu'aucun calcul ne produit, et qu'aucune adresse ne peut être). `T or nothing` reste un `T` ordinaire ; les autres mélanges sont une boîte `{ type, valeur }` (`pg_box`). Le type « pas de valeur » d'une fonction s'appelle maintenant `void` dans le vérificateur.
- **Décision** : `can be anything` ne désactive pas la vérification : il faut tester avec `is`. `position of` garde `0` pour « absent ».
- **Prochaine étape** : v0.16, les capacités (`ability`, `can`) et le polymorphisme, `linked` / `unlink`, `lock` / `unlock`.

## 2026-11-30 — v0.14

- **Fait** : la mémoire. Un ramasse-miettes conservatif (*mark and sweep*) dans le runtime : toutes les réservations passent par `gc_alloc`, les textes du code généré par `pg_asprintf` ; racines = pile depuis `main`, registres (setjmp), segment `__DATA`. Tableaux de tableaux et dictionnaires de tableaux (`grid[2][1] = 5`, `add 7 to grid[2]`), copies profondes par `=`, comparaison par contenu (la « sorte » peut être une description de type). Les champs et les cases modifiés réveillent `when` (L10). Limites L1, L2, L10 corrigées. 364 tests (dont 127 exemples de la doc), et 13 programmes relancés avec une collecte à chaque réservation.
- **Où on en est** : 3 millions de textes fabriqués : 29 Mo au lieu de 1,2 Go, environ 20 % de temps en plus. Une première version qui triait tous les blocs à chaque collecte était trop lente : les adresses « au milieu d'un bloc » ne sont plus cherchées que dans la pile.
- **Prochaine étape** : v0.15, `nothing`, `can be`, `safe`.

## 2026-11-30 — v0.13

- **Fait** : réagir et attendre. `when x changes do … end` (après chaque vrai changement : `=`, `&`, verbes des collections ; pas de réveil sur soi-même), `every 1 seconds do … end`, `pause` / `resume` / `stop` (minuteurs et réactions), `wait until`, `unsafe` (entiers qui font le tour, `@` sur les variables, `@x + 8`), « did you mean "total" ? » dans les erreurs, `hum` pour un minuteur sans nom. Spec : réponses aux questions Q1–Q3, nouvelle section 19 (limites et corrections : ramasse-miettes, tableaux de tableaux, entiers 64 bits, Linux / ARM, `launch` sans Node, plusieurs erreurs), feuille de route revue jusqu'à la v0.18. Chapitre 14 du guide. 340 tests (dont 124 exemples de la doc).
- **Où on en est** : une seule chose à la fois. Les blocs de `when` et `every` sont des routines qui reprennent le cadre de `main` (`L_main_rbp`) ; les réactions tournent via `pg_notify` juste après le rangement, les minuteurs pendant `wait` / `wait until` et après la fin de `main`.
- **Prochaine étape** : v0.14, la mémoire (ramasse-miettes conservatif, tableaux de tableaux, copies profondes).

## 2026-11-30 — v0.12

- **Fait** : le programme et le système. En-tête `bof … end` (`name`, `author`, `version`, `description`, `authorize`), affiché par `paragraph help`. Permissions `authorize` / `unauthorize` (`files`, `network`, `system`), vérifiées à la compilation (demandées quelque part ?) et à l'exécution (encore données ?). `$args`, `$today`, `$now`, `$os`, `$HOME` et les variables d'environnement. `File` et `Folder` : `put … in`, `add … to` (une ligne), `read`, `exists`, `name of`, `path of`, `files of`, `folders of`, `all files under`, `folder above`. `all keys under` pour les documents, et les dates rangées en `"2026-11-30"` dans un document. `get` (avec curl). `use "math.parag"` / `use f from "…"` avec `public`, `launch "x.parag" with …`, `quit`. L'exemple `library.parag` marche enfin en entier. Chapitre 13 du guide. 321 tests (dont 116 exemples de la doc).
- **Où on en est** : une nouvelle étape, `src/modules.js`, fusionne les fichiers utilisés avant le vérificateur (fonctions renommées `math.double_it`, chaque nœud garde son fichier pour les messages d'erreur). `main` donne `argc` / `argv` au runtime. `launch` relance la commande `paragraph` sur l'autre fichier.
- **Reporté** : `:end_it`, qui viendra avec le shell interactif.
- **Prochaine étape** : v0.13, `unsafe`, `when … changes`, `every`, `wait until`, `pause` / `resume` / `stop`.

## 2026-11-30 — v0.11

- **Fait** : tous les types de nombres (`tinyint` … `unsigned bigint`, vérifiés au rangement : `130 does not fit in a tinyint`), `float`, `exact` (millionièmes exacts : `0.1 + 0.2 == 0.3`), `20%` (`price - 10%`), `5!`, `as hex` / `as binary`, `convert … in …`, arrondis (`rounded of`, `floor`, `ceil`, `abs`, `root`, `round … to`), outils du texte (`upper`, `trim`, `starts_with`, `matches` avec `*` `_` `#`), hasard (`random`, `shuffle`), `wait`, `ask` (et `launch` qui laisse le programme lire le clavier), `swap`, `next` / `previous`, `add … behind` / `ahead of`, `show … as table`, `show bold … in red`. Chapitre 12 du guide. 289 tests (dont 108 exemples de la doc).
- **Où on en est** : les nombres restent des doubles ; chaque rangement applique un « plan » décidé par le vérificateur (vérifier la plage, arrondir en float, compter en millionièmes).
- **Prochaine étape** : v0.12, le programme et le système (`bof`, `authorize`, `$`, fichiers, réseau, `use`, `public`, `quit`).

## 2026-11-30 — v0.10

- **Fait** : les objets intégrés. `List` (tableau partagé, `new List of T`), `Set` (sans doublons, sans positions), `Document` (niveaux créés seuls, JSON en sortie, `texte as Document` en entrée), `Date` / `Time` / `DateTime` (calendrier, mois qui s'arrêtent au dernier jour, champs, minuit), `Duration` et les unités (`3 days`, `1 hour`), `… between`, `is before` / `is after`, et `as` (avancé de la v0.11 : nombres, textes, booléens, lettres, dates, documents). Chapitre 11 du guide. 265 tests (dont 99 exemples de la doc).
- **Décision** : `Date`, `Time`, `DateTime`, `Duration` se rangent avec `=` (elles ne changent jamais) ; `has` est pour ce qui change. La spec est mise à jour.
- **Prochaine étape** : v0.11, les nombres de taille fixe, `exact`, `convert`, `%`, `!`, le hasard, `wait`, les outils du texte.

## 2026-11-30 — v0.9

- **Fait** : les classes et les objets. `this is class … with : … close_class` (champs typés avec défaut, fonctions, `my`), `from`, `new` (par position ou par nom), `create`, `has` (et `=` refusé pour un objet), `copy of`, `private` (caché aussi à l'affichage), `readonly`, `public`, `this is object` (objet unique, visible des fonctions), `this is choice … between` (une ligne, ou plusieurs avec `close_choice`), `@`, `==` par contenu, `sort` / `sorted` / `top` `… by`, `where` qui comprend les champs, `add … to shelf.books`. Chapitre 10 du guide. 255 tests (dont 87 exemples de la doc).
- **Où on en est** : un objet est l'adresse d'un bloc de champs (`pg_object_new`) ; une méthode est une fonction avec l'objet en premier argument. Le compilateur écrit des descriptions de types dans `.data` pour que le runtime affiche et compare tout (`pg_value_to_text`, `pg_value_equal`). Un choix est un numéro.
- **Prochaine étape** : v0.10, les objets intégrés (`List`, `Set`, `Document`, `Date`, `Time`, `Duration`). Reportés : capacités et polymorphisme, `linked` / `unlink`, `lock` / `unlock`.

## 2026-11-30 — v0.8

- **Fait** : les erreurs. `hum` (avertissement, en jaune), `oops`, `check` (avec ou sans message), `try_it` / `if_wrong` (`with problem`) / `if_good` / `anyway`, `retry … times`, blocs `test` et la commande `paragraph test`. `add` étant réservé depuis la v0.7, les exemples de la spec utilisent `plus`. 158 tests.
- **Où on en est** : toutes les erreurs (code généré, runtime, `oops`, `check`) passent par `pg_raise`. `try_it` pose un point de retour avec `setjmp`, appelé directement par l'assembleur ; `pg_raise` y saute avec `longjmp`. `return` / `end_here` / `skip` retirent les points de retour qu'ils quittent.
- **Puis** : la documentation du langage, « Apprendre Paragraph » (`docs/learn/`) : 9 chapitres progressifs (premiers pas, valeurs, calculs, texte, décisions, boucles, fonctions, collections, erreurs et tests) avec exemples, encadrés et exercices corrigés, un aide-mémoire et une page « Bientôt ». Les 75 exemples sont vérifiés à chaque `npm test` (`tests/docs.test.js`) : 233 tests.
- **Prochaine étape** : v0.9, les classes et les objets (`this is class`, `new`, `has`, `my`, `private`, `readonly`, `choice … between`).

## 2026-11-30 — v0.7

- **Fait** : les collections. Tableaux `[…]` et `array of T`, positions à partir de 1, `pick`, `first`/`last` (avec nombre), parties `a to b`, `size`, `position`, `contains`, `is empty`, `add` (`at`, plusieurs), `remove` (`all`, `pick`), `replace`, `cut`, `truncate`, `clear`, `sort`, `reverse`, `sorted`, `reversed`, `unique`, `copy`, `sum`, `average`, `top`/`bottom`, `join`, `split`, `+`, `==`, `where`/`it`/`all`/`count`, `|`, `for_each` sur une liste ou un texte, dictionnaires `{…}` avec `put`, `keys`, `values`. Texte manipulé comme une suite de lettres (UTF-8). Textes autorisés dans `{…}`. `tab`, `newline`… ne sont plus réservés. 146 tests.
- **Où on en est** : nouveau runtime en C (`src/runtime/paragraph_runtime.c`), compilé avec chaque programme ; une valeur = 64 bits (double ou adresse). `=` copie les collections. Les mots de la bibliothèque (`first`, `size`…) ne sont pas réservés : le parser revient en arrière s'ils ne sont pas suivis de `of`.
- **Prochaine étape** : v0.8, les erreurs (`hum`, `oops`, `check`, `try_it` / `if_wrong` / `if_good` / `anyway`, `safe`, `retry`, `test` et `:test`, `pause`). Côté assembleur : sauter hors d'un calcul en cours quand une erreur est rattrapée (setjmp / longjmp).

## 2026-11-30 — v0.6

- **Fait** : spec : `this is choice … between`, `if_good` / `anyway` pour `try_it`. Puis la v0.6, les fonctions : `define … with … to_do … end` ou `:`, `return` (zéro, une ou plusieurs valeurs), paramètres par défaut, arguments nommés, `&`, récursion, description en première ligne + `paragraph help`, actions `to_do` / `do_it`, premier avertissement (`hum:` fonction jamais utilisée). 130 tests.
- **Où on en est** : une fonction ne voit que ses paramètres, ses variables et les constantes (rangées dans `.data`). Une version (spécialisation) par combinaison de types d'arguments, chacune compilée en routine avec `call` / `ret` et son propre cadre de pile. `&` passe une adresse.
- **Prochaine étape** : v0.7, les collections (tableaux `[…]`, `map`, `for_each` sur une liste, `add`, `remove`, `pick`, `where`, `top`, `|`). Côté assembleur : des blocs de mémoire de taille variable (malloc / realloc).

## 2026-11-30 — v0.5

- **Fait** : règle des blocs `do … end` ou `:` (une instruction sur la même ligne), ajoutée à la spec pour tous les blocs (y compris `define` et `to_do`). Puis la v0.5 : `repeat … times`, `while`, `repeat until`, `for_each … in a to b step s`, `end_here`, `skip`, `depending_on` (valeurs, plages, texte, `otherwise`), `if` sur une ligne avec `:`. 110 tests.
- **Où on en est** : les boucles sautent en arrière ; une pile des boucles sert à `end_here` / `skip`. Le compteur de `for_each` est recalculé (départ + k × pas) pour éviter la dérive des décimaux. Le vérificateur réserve des cases cachées et sait qu'une boucle peut tourner zéro fois.
- **Prochaine étape** : v0.6, les fonctions (`define … with … to_do`, `:` sur une ligne, `return`, paramètres par défaut, plusieurs valeurs de retour, `&`). Côté assembleur : de vraies fonctions avec `call` / `ret`, leur propre cadre de pile, et les portées (scopes).

## 2026-11-30 — v0.4

- **Fait** : le texte. Types `text` et `letter`, interpolation `{…}` (n'importe quelle valeur), `{newline}` `{tab}` `{quote}` `{apostrophe}` `{{` `}}`, textes sur plusieurs lignes nettoyés, texte brut entre backticks, `+` entre textes, `==` / `!=` sur les textes, accents et symboles (UTF-8). 90 tests.
- **Où on en est** : un texte est l'adresse d'une chaîne terminée par un octet nul ; les textes du programme sont dans `.data`, ceux construits à l'exécution sont faits par `asprintf` (mémoire pas encore libérée). Le lexer découpe chaque texte en morceaux et se rappelle lui-même sur chaque `{…}`.
- **Prochaine étape** : v0.5, les boucles (`repeat … times`, `while`, `until`, `end_here`, `skip`), les plages `1 to 10 step 2` et `depending_on`. Côté assembleur : des sauts vers l'arrière.

## 2026-11-30 — `can be` + v0.3

- **Fait** : `can be` dans la spec (remplace `any` et `T or nothing`, avec un `hum` pour `can be anything`), `not` placé après les comparaisons. Puis la v0.3 : `bool`, `true` / `false`, `== != < > <= >= ~`, `and` / `or` / `not` (avec court-circuit), `?`, `if` / `but if` / `else`. 75 tests.
- **Où on en est** : les booléens valent 1.0 / 0.0 dans le programme généré ; `if` devient des étiquettes et des sauts (`je`, `jmp`). Le vérificateur refuse toute conversion cachée (0 n'est pas false) et détecte une variable qui n'a de valeur que dans certaines branches d'un `if`.
- **Prochaine étape** : v0.4, le texte (`text`, `letter`), l'interpolation `{ }`, les caractères spéciaux `{newline}`… Côté assembleur : chaînes dans la section `.data`, et premières allocations de mémoire pour construire du texte.

## 2026-11-30 — coloration + v0.2

- **Fait** : coloration du code (palette riche) pour la doc et pour VS Code, à partir d'une seule grammaire TextMate (`editors/`). Puis la v0.2 : variables, `is` (`int`, `decimal`), `always`, commentaires `#…#`, `;`, `^`, `mod`, et une nouvelle étape, le vérificateur (`src/checker.js`). 51 tests.
- **Où on en est** : les variables vivent sur la pile du programme généré ; `^` et `mod` appellent `pow` et `fmod` de la bibliothèque C, avec alignement de la pile. Les erreurs de sens (variable inconnue, constante modifiée, int qui reçoit un decimal) sont détectées avant de générer l'assembleur.
- **Prochaine étape** : v0.3, les booléens, les comparaisons et `if` / `but if` / `else`. Côté assembleur : premières étiquettes et sauts conditionnels (`jne`, `jmp`).

## 2026-11-29 — v0.1

- **Fait** : conception complète du langage (SPEC.md v0.10), puis le compilateur v0.1 : lexer, parser, générateur d'assembleur x86-64, commande `paragraph` (launch / build / asm), 26 tests, documentation VitePress.
- **Où on en est** : `show` avec des nombres, `+ - * /`, parenthèses et `-` unaire, compilés en programme natif. Division par zéro et erreurs de syntaxe avec ligne, colonne et `^`.
- **Prochaine étape** : v0.2, les variables (`=`, `is`, `always`) et les commentaires `#…#`. Il faudra réserver de la place pour les variables sur la pile du programme généré.
