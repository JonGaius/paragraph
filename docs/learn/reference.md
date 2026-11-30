# Aide-mémoire

Tout ce que Paragraph sait faire aujourd'hui (version 1.5), sur une page.

## Les types

| Type | Exemples |
|---|---|
| `int` | `42`, `-7` |
| `tinyint`, `smallint`, `bigint`, `unsigned …` | des entiers de taille fixe, vérifiés |
| `float` | un nombre à virgule peu précis |
| `exact` | `price is exact = 19.99` (pour l'argent) |
| `decimal` | `3.14`, `0.5` |
| `text` | `"Hello {name}"`, `` `brut` `` |
| `letter` | `'A'`, `'{apostrophe}'` |
| `bool` | `true`, `false` |
| `array of T` | `[1, 2, 3]`, `[]` (avec un type annoncé), sur plusieurs lignes si besoin |
| `map of K to V` | `{"Ana": 30}`, `{}` (avec un type annoncé) |
| `array of array of T` | `[[1, 2], [3, 4]]` : `grid[2][1]`, `grid[2][1] = 5`, `add 7 to grid[2]` |
| une classe | `Person` : `ana has new Person("Ana")` |
| un choix | `Color` : `Color.red` |
| `List of T`, `Set of T` | `l has new List(1, 2)`, `s has new Set of text` |
| `Document` | `doc has new Document`, `` doc has `{…json…}` as Document `` |
| `Date`, `Time`, `DateTime` | `new Date(2026, 11, 29)`, `new Time(14, 30)`, `new DateTime("2026-11-29 14:30")` |
| `Duration` | `2 hours + 30 minutes`, `new Duration("2h 30m")` |
| `File`, `Folder` | `notes has new File("notes.txt")`, `docs has new Folder("docs")` |

## Variables

| Écriture | Effet |
|---|---|
| `x = 5` | range une valeur ; la première fixe le type |
| `x is int`, `x is decimal = 2` | annonce le type (avec ou sans valeur) |
| `a is int, b is text = "hi"` | plusieurs annonces |
| `PI is always 3.14` | constante |
| `low, high = min_max(t)` | plusieurs résultats d'une fonction |

## Opérations, de la plus forte à la plus faible

| Ordre | Opérations |
|---|---|
| 1 | `( )`, `t[…]`, `p.champ`, appel de fonction `f(…)`, `p.f(…)` |
| 2 | `^` (de droite à gauche) |
| 3 | `-` devant (l'opposé), `@` |
| 4 | `*` `/` `mod` |
| 5 | `+` `-` |
| 5b | `as` (le calcul peut continuer après : `"4" as int + 1`) |
| 6 | `<` `>` `<=` `>=` `contains` `is empty` `is before` `is after` |
| 7 | `==` `!=` `~` |
| 8 | `not` |
| 9 | `and` |
| 10 | `or` |
| 11 | `\|` |

## Afficher et écrire

| Écriture | Effet |
|---|---|
| `show valeur` | affiche, puis passe à la ligne |
| `#…#` | commentaire, sur une ou plusieurs lignes |
| `a; b` | deux instructions sur une ligne |
| `"… {valeur} …"` | met une valeur dans un texte |
| `{newline}` `{tab}` `{quote}` `{apostrophe}` <code v-pre>{{</code> <code v-pre>}}</code> | caractères spéciaux |

## Blocs

Chaque bloc s'écrit `: une instruction` (sur la même ligne) ou `do … end` (`to_do … end` pour les fonctions). Un `if …:` d'une ligne est seul (pas de `else`). Une variable créée dans un bloc n'existe que dans ce bloc, sauf si elle reçoit une valeur dans tous les cas d'un `if … else`.

| Bloc | Exemple |
|---|---|
| `if` / `but if` / `else` | `if a > 2: show a`, ou `if … do … but if … do … else do … end` |
| `depending_on` | `depending_on day do` · `is "sat", "sun": …` · `is 1 to 5: …` · `otherwise: …` · `end` |
| `repeat … times` | `repeat 3 times: show "hi"` |
| `while`, `repeat until` | `while x < 10: x = x + 1` |
| `for_each` | `for_each i in 1 to 10 step 2: …`, `for_each x in tab: …` |
| `end_here`, `skip` | sortir de la boucle, passer au tour suivant |

## Fonctions et actions

| Écriture | Effet |
|---|---|
| `define f with a, b = 1: return a + b` | une fonction d'une ligne, avec une valeur par défaut |
| `define f with a to_do … end` | une fonction de plusieurs lignes |
| `define f with &x: x = x + 1` | modifie la variable donnée : `f(&score)` |
| `define f with n gives int to_do … end` | annonce ce que la fonction donne (elle peut alors s'appeler n'importe où) |
| `return a`, `return a, b`, `return` | donne zéro, un ou plusieurs résultats |
| `f(1, b: 2)` | appel, avec une valeur nommée |
| `"Description."` en première ligne | lue par la commande `help` |
| `g = to_do: …` puis `do_it g` | une action, lancée plus tard |
| `f = to_do with x: return x * 2` puis `f(3)` | une action qui prend des valeurs et donne un résultat |
| `apply_twice(triple, 2)` | une fonction donnée à une fonction (son nom, sans parenthèses) |
| `ops = [add_one, triple]` | des actions et des fonctions mêlées |
| `sorted of words by to_do with w: return size of w` | trier selon une règle (aussi `sort … by`, `top of … by`) |

## Listes

| Lire (ne modifie pas) | Modifier |
|---|---|
| `t[1]`, `pick 1 of t`, `t[2 to 4]` | `t[1] = x` |
| `first of t`, `last 3 of t` | `add x to t`, `add x to t at 1`, `add [x, y] to t` |
| `size of t`, `position of x in t` | `remove x from t`, `remove all x from t` |
| `t contains x`, `t is empty` | `remove pick 2 of t`, `x = cut pick 1 of t` |
| `sorted of t`, `reversed of t`, `unique of t`, `copy of t` | `replace a with b in t` |
| `sum of t`, `average of t`, `top of t`, `bottom 2 of t` | `sort t`, `sort t descending`, `reverse t` |
| `join t with ", "`, `split texte by ","` | `truncate t to 3`, `clear t` |
| `all of t where it > 2`, `count of t where …`, `first of t where …` | |
| `t \| unique \| sorted \| first 3` | |

## Dictionnaires

| Écriture | Effet |
|---|---|
| `m[k]`, `pick k of m` | lire une valeur |
| `put v in m at k`, `m[k] = v` | ajouter ou changer |
| `remove k from m` | retirer une clé |
| `m contains k`, `size of m`, `keys of m`, `values of m` | interroger |

## Classes et objets

| Écriture | Effet |
|---|---|
| `this is class P with :` … `close_class` | une classe : des champs `name is text = …` et des fonctions `define` |
| `this is class S from P with :` | une classe qui reprend tout de `P` |
| `private x is …`, `readonly x is …` | caché / lisible mais pas modifiable de l'extérieur |
| `define create with …` | prépare l'objet, reçoit les valeurs de `new` |
| `p has new P("a", age: 3)` | crée un objet et le range |
| `b has a`, `b has copy of a` | partage le même objet, ou en fait une copie |
| `p.age`, `p.age = 4`, `p.greet()` | lire, changer un champ, appeler une fonction |
| `take name, age from p`, `take name as who from p` | plusieurs champs (ou clés d'un dictionnaire) dans des variables |
| `my age`, `my greet()` | l'objet lui-même, dans les fonctions de la classe |
| `a == b`, `@a == @b` | mêmes valeurs ? même objet ? |
| `this is object o with :` … `close_object` | un objet unique, sans `new` |
| `this is choice C between: a, b, c` | un choix ; `C.a`, `for_each x in C` |
| `sort t by champ`, `sorted of t by champ`, `top 3 of t by champ` | trier ou choisir selon un champ |

## Objets intégrés

| Écriture | Effet |
|---|---|
| `each x of tab becomes x * 2` | une nouvelle liste, chaque élément transformé |
| `l has new List(…)`, `new List of T` | une liste partagée : toutes les opérations des tableaux |
| `s has new Set(…)`, `new Set of T` | un ensemble sans doublons ni positions |
| `d + 3 days`, `d - 2 weeks`, `d + 1 months` | calculer avec des dates (`Date`, `Time`, `DateTime`) |
| `days between a and b` | mesurer (`weeks`, `months`, `years`, `hours`… aussi) |
| `a is before b`, `a is after b` | comparer, en mots |
| `d.year`, `d.month`, `d.day`, `d.weekday`, `t.hour`, `dt.date` | les parties d'une date ou d'une heure |
| `break_time.minutes` | une durée, en minutes (ou autre unité) |
| `doc.a.b = valeur` | écrire dans un document (les niveaux se créent seuls) |
| `doc.a.b as int`, `keys of doc`, `doc contains "a"` | lire un document |
| `valeur as type` | convertir : `"42" as int`, `x as text`, `"2026-12-25" as Date`, `texte as Document` |

## Nombres et outils

| Écriture | Effet |
|---|---|
| `20%`, `price - 10%` | un pourcentage ; après `+` / `-`, il s'applique à la valeur de gauche |
| `5!` | la factorielle |
| `rounded of x to 2`, `floor of x`, `ceil of x`, `abs of x`, `root of x` | arrondis et calculs |
| `round x to 2` | arrondit la variable `x` |
| `255 as hex`, `255 as binary`, `x as exact` | conversions |
| `convert n in int` | change le type de la variable `n` |
| `upper of`, `lower of`, `capitalize of`, `trim of` | transformer un texte |
| `65 as letter`, `code of 'A'` | une lettre et son code |
| `a starts_with b`, `a ends_with b`, `a matches "AB-###"` | tester un texte (motifs `*`, `_`, `#`) |
| `"apple" < "banana"`, `c >= 'a'` | ranger des textes et des lettres (ordre des codes) |
| `max of tab`, `min of tab`, `product of tab`, `clamp(x, a, b)`, `gcd(a, b)` | la bibliothèque standard, écrite en Paragraph |
| `random 1 to 6`, `random decimal`, `random of tab`, `shuffle tab` | le hasard |
| `wait 2 seconds`, `x = ask("Question?")` | attendre, demander |
| `add x behind y in tab`, `add x ahead of y in tab` | insérer à côté d'un élément |
| `next of x in tab`, `previous of x in tab` | les voisins |
| `swap a and b`, `swap t[1] and t[3]` | échanger |
| `show tab as table`, `show bold "…"`, `show "…" in red` | afficher joliment |

## Le programme et le système

| Écriture | Effet |
|---|---|
| `bof` … `end` | l'en-tête du fichier : `name`, `author`, `version`, `description`, `authorize` |
| `authorize files, network, system` | donner une permission (rien n'est permis par défaut) |
| `unauthorize files` | rendre une permission |
| `$args`, `$today`, `$now`, `$os`, `$HOME` | les valeurs du système (`authorize system`) |
| `put x in f`, `add x to f`, `read f` | remplacer, ajouter une ligne, lire (`authorize files`) |
| `f exists`, `name of f`, `path of f` | un fichier ou un dossier |
| `files of d`, `folders of d` | le contenu d'un dossier, un niveau |
| `all files under d`, `all folders under d` | le contenu d'un dossier, tous les niveaux |
| `folder above f` | le dossier qui contient `f` |
| `all keys under doc` | toutes les clés d'un document, à tous les niveaux |
| `get "https://…"` | lire une page web (`authorize network`) |
| `use "math.parag"`, `use f from "math.parag"` | importer ce qu'un fichier marque `public` |
| `public define …`, `public X is always …` | partager une fonction ou une constante |
| `launch "x.parag" with a, b` | lancer un autre programme (`$args` vaut `[a, b]`) |
| `quit`, `quit "message"` | terminer le programme |

## Capacités, liens, verrous

| Écriture | Effet |
|---|---|
| `this is ability Printable with : define print close_ability` | une capacité : des fonctions sans corps |
| `this is class Book can Printable with :` | une classe qui sait faire ce que dit la capacité |
| `pet is Animal` puis `pet has new Cat(…)` | un enfant va là où on attend son parent |
| `if pet is Cat`, `x can Printable` | ce qu'est vraiment un objet |
| `b = &a`, `unlink b`, `b is linked to a` | lier deux variables |
| `lock x`, `unlock x` | geler pour un temps |

## Explorer et déboguer

| Écriture | Effet |
|---|---|
| `pause` | un point d'arrêt : lire `x`, `p.name`, `tab[2]`, `:vars`, puis `:resume` ou `:end_it` |
| `paragraph shell` | taper Paragraph ligne par ligne ; `:help`, `:test`, `:launch`, `:session`, `:reset`, `:end_it` |

## Rien, ou quelque chose

| Écriture | Effet |
|---|---|
| `nothing` | rien |
| `x = safe pick 9 of tab` | `nothing` au lieu d'une erreur |
| `x can be int or nothing`, `id can be int or text`, `a can be anything` | une variable qui peut être plusieurs choses |
| `if x != nothing`, `if x == nothing`, `if id is int` | vérifier avant d'utiliser |
| `return nothing` | une fonction qui ne trouve rien |
| `array of (int or nothing)`, `boss can be Person or nothing` (un champ) | des cases et des champs qui peuvent être plusieurs choses |

## Réagir et attendre

| Écriture | Effet |
|---|---|
| `when x changes do … end` | réagir à chaque changement de `x` |
| `clock has every 1 seconds do … end` | un minuteur |
| `pause clock`, `resume clock`, `stop clock` | suspendre, reprendre, arrêter (minuteur ou réaction) |
| `wait until condition` | attendre, en laissant tourner les minuteurs |
| `t has in_background to_do … end`, `r = wait for t`, `t is done` | une tâche, qui avance à tour de rôle avec le programme |
| `unsafe do … end` | les entiers font le tour, `@` sur les variables, `@x + 8` |

## Erreurs et tests

| Écriture | Effet |
|---|---|
| `hum "…"` | avertissement, le programme continue |
| `oops "…"` | erreur |
| `check condition`, `check condition, "…"` | erreur si la condition est fausse |
| `try_it` · `if_wrong with problem` · `if_good` · `anyway` | rattraper une erreur |
| `retry 3 times` | dans `if_wrong` : réessayer |
| `test "nom" do … end` | un test, lancé par la commande `test` |

## Les mots réservés

Ces mots ne peuvent pas servir de nom de variable ou de fonction :

`ability` `add` `all` `always` `and` `anyway` `as` `ask` `at` `authorize` `between` `bof` `but` `can` `choice` `class` `clear` `close_ability` `close_choice` `close_class` `close_object` `contains` `convert` `cut` `define` `depending_on` `do` `do_it` `each` `else` `empty` `end` `end_here` `ends_with` `every` `exists` `false` `for_each` `get` `has` `hum` `if` `if_good` `if_wrong` `in` `is` `it` `join` `launch` `lock` `matches` `mod` `my` `new` `not` `nothing` `object` `of` `oops` `or` `otherwise` `pause` `pick` `private` `public` `put` `quit` `read` `readonly` `remove` `repeat` `replace` `resume` `retry` `return` `reverse` `round` `safe` `show` `shuffle` `skip` `sort` `split` `starts_with` `swap` `test` `this` `times` `to_do` `true` `truncate` `try_it` `unauthorize` `unlink` `unlock` `unsafe` `until` `use` `wait` `when` `while` `with`

`to`, `step`, `from`, `by`, `where`, `descending`, `check` et `stop` ne sont pas réservés : ils ne comptent qu'à leur place dans la phrase (`for_each i in 1 to 9 step 2`, `check x > 0`), et peuvent servir de noms ailleurs (`step = 2`).

Et les types : `int` `tinyint` `smallint` `bigint` `unsigned` `float` `decimal` `exact` `bool` `text` `letter` `array` `map`.

Les mots de la **bibliothèque** ne sont **pas** réservés : `first`, `last`, `size`, `sum`, `average`, `top`, `bottom`, `sorted`, `reversed`, `unique`, `copy`, `keys`, `values`, `position`, `count`, `rounded`, `floor`, `ceil`, `abs`, `root`, `upper`, `lower`, `capitalize`, `trim`, `random`, `next`, `previous`, `files`, `folders`, `name`, `path`. Ce sont des fonctions quand ils sont suivis de `of`, et des noms ordinaires sinon.

## Les commandes

| Commande | Effet |
|---|---|
| `paragraph f.parag a b` | compile et lance (`$args` vaut `["a", "b"]`) |
| `paragraph build f.parag` | fabrique un programme (et garde l'assembleur dans `f.s`) |
| `paragraph build f.parag --target linux` | écrit `f.s` et le runtime, à assembler sur Linux |
| `paragraph asm f.parag` | affiche l'assembleur généré |
| `paragraph test f.parag` | lance les tests |
| `paragraph shell` | le shell : Paragraph ligne par ligne (`:help` dedans) |
| `paragraph help f.parag` | affiche l'en-tête `bof`, les fonctions et leur description |
