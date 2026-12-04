# Le runtime en C

Depuis la v0.7, chaque programme Paragraph est compilé avec un petit fichier C : `src/runtime/paragraph_runtime.c`. C'est le **runtime** : une bibliothèque de fonctions que l'assembleur généré appelle.

```text
programme.parag ──► compilateur ──► programme.s ─┐
                                                  ├──► clang ──► ./programme
          src/runtime/paragraph_runtime.c ────────┘
```

## Pourquoi du C ?

Les tableaux et les dictionnaires demandent beaucoup de travail en mémoire : réserver de la place, grandir quand on ajoute, décaler les éléments quand on en retire, trier, découper du texte UTF-8… Écrire tout ça directement en assembleur serait long et fragile. Le C est un « assembleur portable » : `clang` le transforme en instructions aussi efficaces, et le code reste lisible.

Le compilateur, lui, reste écrit en JavaScript sans aucune dépendance npm : `clang` sait compiler le C et l'assembleur ensemble.

## Une seule forme pour toutes les valeurs

Toute valeur Paragraph tient en **64 bits** (le type `V` du runtime) :

| Valeur | Les 64 bits contiennent |
|---|---|
| nombre, `bool` | les bits d'un `double` (`true` = 1.0) |
| `text`, `letter` | l'adresse d'une chaîne C (UTF-8, terminée par un octet nul) |
| `array` | l'adresse d'un `PgArray` |
| `map` | l'adresse d'un `PgMap` |

```c
typedef struct {
  int64_t length;     // nombre d'éléments
  int64_t capacity;   // place réservée
  V *items;           // les éléments, 64 bits chacun
} PgArray;
```

Quand on ajoute un élément à un tableau plein, la place est **doublée** (`realloc`). L'adresse du `PgArray` ne change jamais : seule celle de `items` bouge. Une variable qui contient un tableau reste donc valable après un `add`.

## Comment l'assembleur appelle le runtime

Avec la convention C habituelle : les arguments dans `rdi`, `rsi`, `rdx`, `rcx`, `r8`, `r9`, le résultat dans `rax`.

```asm
    # add 60 to tab
    movsd xmm0, qword ptr [rbp - 8]     # tab (une adresse)
    movq rax, xmm0
    …                                    # 60
    mov rdi, …                           # 1er argument : le tableau
    mov rsi, …                           # 2e argument : la valeur
    call _pg_array_push
```

Le générateur a une petite fonction `runtime(nom, arguments)` qui calcule chaque argument, le met de côté sur la pile, puis les range tous dans les bons registres juste avant l'appel.

## Les messages d'erreur

Les fonctions qui peuvent échouer reçoivent un dernier argument, le **contexte** : le début du message (`Error at file.parag, line 3, column 6: `), un octet nul, puis le nom de la valeur concernée (`tab`). Le runtime peut ainsi écrire :

```text
Error at file.parag, line 2, column 9: tab has 2 items, there is no item 9
```

Le texte est préparé par le compilateur, qui connaît la ligne et la colonne. Le runtime y ajoute ce qu'il est seul à savoir : la taille du tableau, la valeur absente…

Un programme écrit en français (v1.9) appelle `pg_french()` au début de `main`. Le runtime écrit alors ses messages en français : `tr()` donne la version française d'un format (`FRENCH_TEXTS`, les mêmes `%s` dans le même ordre ; `%.0s` saute une valeur dont le français n'a pas besoin), `french_where()` réécrit le début (`Erreur dans file.parag, ligne 2, colonne 9 : `), et `french_name()` les noms comme `the array` (`le tableau`). `vrai`, `faux`, `rien`, les mois, les jours et les états des tâches suivent ; un `Document` écrit toujours du JSON.

## `=` copie

Règle d'or n°5 : `=` copie une valeur. Pour un tableau, ça veut dire **copier ses éléments** :

```paragraph
a = [1, 2]
b = a           #pg_array_copy : b a ses propres éléments#
add 3 to b
show a          #[1, 2]#
```

Le compilateur ajoute une copie quand un tableau (ou un dictionnaire) **déjà rangé dans une variable** est donné à une autre variable ou à une fonction. Un tableau tout neuf (`[1, 2]`, `sorted of a`…) n'a pas besoin d'être copié. Avec `&`, la fonction reçoit l'adresse de la variable et modifie l'original.

## Le texte en UTF-8

Une lettre comme `é` ou `✓` prend plusieurs octets en UTF-8. Le runtime compte les **lettres**, pas les octets : `size of "é✓"` vaut 2. Il reconnaît le début d'une lettre au fait que ses deux premiers bits ne sont pas `10` (les octets de continuation commencent par `10`).

## Les objets intégrés (v0.10)

| Objet | Dans le runtime |
|---|---|
| `List`, `Set` | un `PgArray`, comme les tableaux ; `pg_set_add` refuse les doublons |
| `Document` | un arbre de `PgDoc` : chaque nœud est un nombre, un texte, un booléen, une liste ou un objet (clés + nœuds) |
| `Date` | un nombre de jours depuis le 1er janvier 1970 |
| `Time` | un nombre de secondes depuis minuit |
| `DateTime` | un nombre de secondes depuis le 1er janvier 1970 à minuit (sans fuseau horaire) |
| `Duration` | l'adresse de `{ months, seconds }` : les mois à part, parce qu'ils n'ont pas tous la même longueur |

Le calendrier utilise les algorithmes de Howard Hinnant (`days_from_civil` / `civil_from_days`), qui passent d'un nombre de jours à une date et inversement sans boucle. Ajouter des mois change l'année et le mois, puis s'arrête au dernier jour du mois si besoin.

Un petit lecteur JSON (`pg_doc_parse`) transforme un texte en `PgDoc`, et `doc_text` fait l'inverse.

## Les nombres (v0.11)

Tous les nombres restent des `double`. Ce sont les **règles de rangement** qui changent :

| Type | Ce que fait le code généré en rangeant une valeur |
|---|---|
| `tinyint`, `smallint`, `int`, `bigint`, `unsigned …` | `pg_check_whole` vérifie que la valeur est entière et tient dans la plage |
| `float` | arrondi à la précision d'un `float` (`cvtsd2ss` puis `cvtss2sd`) |
| `exact` | la valeur est un nombre de **millionièmes** : `19.99` est rangé `19990000` |

Pour `exact`, une multiplication ou une division est suivie d'un arrondi au millionième (`roundsd`). Le vérificateur convertit les nombres écrits tels quels **depuis leur texte**, sans passer par un nombre à virgule : `19.99` donne exactement `19990000`.

## Le programme et le système (v0.12)

| Ce que fait le programme | Dans le runtime |
|---|---|
| démarrer | `main` appelle d'abord `pg_start(argc, argv)`, gardés pour `$args` |
| `authorize files` / `unauthorize files` | `pg_authorize` met ou retire un bit (`files` 1, `network` 2, `system` 4) |
| lire un fichier, `get`, `$HOME`… | `pg_need` vérifie d'abord que le bit est encore là |
| `File`, `Folder` | l'adresse du chemin, une chaîne C (`pg_path_new`) |
| `put`, `add`, `read` | `pg_file_write` (crée les dossiers manquants), `pg_file_read` |
| `files of`, `all files under` | `pg_folder_list` (`opendir` / `readdir`, trié, sans les fichiers cachés) |
| `get "https://…"` | `pg_get` lance `curl` avec `fork` + `execvp` et lit sa sortie par un tuyau (`pipe`) |
| `launch "x.parag" with …` | `pg_launch` lance `paragraph x.parag …` et attend la fin |
| `quit "…"` | `pg_quit` affiche le message, vide la sortie et termine avec le code 0 |

Le compilateur écrit dans le programme le dossier du fichier source et le chemin de la commande `paragraph`, pour que `launch` les retrouve.

## Minuteurs et réactions (v0.13)

Un minuteur (`every`) ou une réaction (`when`) est un `PgTask` du runtime : son état (`active`, `paused`, `stopped`), l'adresse de la routine qui contient son bloc, et pour une réaction l'adresse de la case surveillée.

| Ce que fait le programme | Dans le runtime |
|---|---|
| `when x changes do … end` | `pg_reaction_new(adresse de x, routine, sorte)` |
| `x = …` (si `x` est surveillée, ou à travers `&`) | le code généré range la valeur puis appelle `pg_notify(adresse, ancienne valeur)` ; les réactions de cette adresse tournent si la valeur a vraiment changé |
| `every 1 seconds do … end` | `pg_timer_new` : intervalle, prochaine échéance (horloge monotone) |
| `wait 2 seconds` | `wait_with_timers` : dort jusqu'à la prochaine échéance, lance le minuteur, recommence |
| `wait until c` | le code généré teste `c`, sinon `pg_wait_step` lance le prochain minuteur (erreur s'il n'y en a aucun) |
| fin de `main` | `pg_run_timers` : tant qu'un minuteur est actif |
| `pause` / `resume` / `stop` | `pg_task_pause` (garde le temps restant), `pg_task_resume`, `pg_task_stop` |

Le bloc d'une tâche est une routine qui travaille **dans le cadre de `main`** : `main` range son `rbp` dans `L_main_rbp` au démarrage, et la routine le reprend. Elle voit donc les variables du programme, quel que soit l'endroit d'où le runtime l'appelle.

Un compteur de tâches en cours permet de remettre les choses en ordre quand une erreur sort du bloc d'un minuteur pour rejoindre un `try_it` : chaque `try_it` note combien de tâches tournaient à son début.

En `unsafe`, `pg_wrap_whole` remplace `pg_check_whole` : le nombre est ramené dans sa taille par une conversion C (`(int8_t)`, `(uint16_t)`…).

## La mémoire : le ramasse-miettes (v0.14)

Toutes les réservations du runtime passent par `gc_alloc` (des macros remplacent `malloc`, `calloc`, `realloc` et `asprintf` dans tout le fichier) ; les textes fabriqués par le code généré passent par `pg_asprintf`. Chaque bloc a un petit en-tête de 16 octets (taille, marque, « texte sans adresse dedans »).

Depuis la v1.8, les **petits blocs** (jusqu'à 512 octets) vivent dans des **pages** de 256 Ko, alignées sur 256 Ko : une page n'a qu'une taille de place (32, 48, 64… 528 octets, en-tête compris). Réserver un bloc, c'est prendre la tête de la liste des places libres de sa taille, ou la prochaine place jamais utilisée de la page ouverte pour cette taille. Pour savoir si un mot est l'adresse d'un bloc, on efface ses bits bas (l'adresse de sa page), on cherche la page dans une petite table, et la place se calcule par une division. Les **gros blocs** sont réservés un par un (`malloc`) et rangés dans une table de hachage, comme avant. `realloc` garde le même bloc quand la nouvelle taille tient dans sa place.

Avant, chaque bloc passait par `malloc` et `free`, et la pile était comparée à tous les blocs : le compilateur en Paragraph passait les trois quarts de son temps dans la mémoire. Avec les pages, il se compile environ trois fois plus vite.

Quand assez de mémoire a été réservée depuis la dernière fois (8 Mo, ou deux fois ce qui a survécu), `gc_collect` :

1. **marque** ce qui est atteignable :
   - la **pile**, de la fonction en cours jusqu'au cadre de `main` (donné à `pg_start`), avec les registres que `setjmp` y a recopiés. Un mot qui pointe au début, à l'intérieur ou juste après un bloc compte ;
   - le segment **`__DATA`** du programme : les constantes Paragraph et les variables du runtime (`try_it` en attente, minuteurs, dernier message d'erreur) ;
   - le **contenu** de chaque bloc marqué (sauf les textes), mot par mot : là, seule l'adresse de début compte ;
2. **libère** les blocs non marqués : une place de page retourne dans la liste de sa taille, un gros bloc est rendu par `free`.

C'est un ramasse-miettes **conservatif** : il ne sait pas si un mot est un nombre ou une adresse. Un nombre qui ressemble par hasard à une adresse garde un bloc pour rien, mais un bloc utilisé n'est jamais libéré.

Pour le tester : `PG_GC_STRESS=1` collecte à chaque réservation (les tests relancent 13 programmes ainsi), et `PG_GC_REPORT=1` affiche un bilan à la fin du programme.

## Tableaux de tableaux (v0.14)

Une « sorte » (le dernier argument de `pg_array_position`, `pg_array_remove_value`…) peut maintenant être l'adresse d'une description de type : les éléments sont alors comparés par contenu (`equal`) et affichés par `describe`. `pg_value_copy` copie un tableau en profondeur en suivant sa description. `pg_notify_object` réveille les réactions dont la variable contient l'objet ou le tableau qui vient de changer.

## Objets et polymorphisme (v0.16)

La case 0 de chaque objet contient l'adresse de la **description de sa classe** (`L_class_…` : nom, champs, parent, capacités) ; les champs commencent à la case 1. Le bit le plus bas de la case 0 dit si l'objet est verrouillé (`lock`).

| Ce que fait le programme | Dans le runtime |
|---|---|
| `new Student(…)` | `pg_object_new(nombre de champs, classe)` |
| `show p` | `describe` lit la vraie classe de l'objet (un `Student` rangé dans une `Person` s'affiche en entier) |
| `pet.speak()`, si plusieurs versions existent | le code généré écrit une table *classe → routine* et demande la bonne à `pg_dispatch` |
| `pet is Cat`, `t can Printable` | `pg_object_is` remonte les parents, `pg_object_can` lit les capacités |
| `lock settings` (un objet) | `pg_object_lock` met le bit ; `pg_object_check` le teste avant chaque changement de champ |
| `lock limit` (une variable) | `pg_lock_address` range son adresse ; `pg_check_unlocked` est appelé avant chaque rangement |

## Les grands nombres (v0.17)

`bigint`, `unsigned bigint` et `exact` sont rangés comme des **entiers de 64 bits** (un `exact` : des millionièmes). Le code généré les calcule avec `add`, `sub`, `imul`, `idiv`, et saute vers une erreur sur `jo` (dépassement). Une multiplication ou une division de deux `exact` passe par le runtime, qui calcule sur 128 bits (`__int128`) puis arrondit au millionième (au plus proche, les moitiés vers le chiffre pair).

Les « sortes » 5, 6 et 7 (`KIND_INT64`, `KIND_UINT64`, `KIND_EXACT`) permettent aux listes de les comparer, les trier, les afficher et les additionner exactement (`pg_array_sum`). Les conversions passent par `pg_double_to_wide`, `pg_wide_convert` et `pg_text_to_wide` (qui lit `"19.99"` sans passer par un nombre à virgule).

## `launch` sans Node (v0.17)

Quand le nom du fichier est écrit tel quel, le compilateur compile aussi l'autre programme, renomme ses étiquettes (`L_x` devient `L_C1_x`, `_main` devient `_pg_C1_main`) et ajoute son assembleur au premier. `pg_launch_embedded` fait un `fork` : la copie du processus remet à zéro les permissions, les minuteurs et les `try_it`, puis appelle le `main` de l'autre programme.

## Linux (v0.17)

Avec `--target linux`, les fonctions C sont appelées sans `_` et par la PLT (`call puts@PLT`), `main` s'appelle `main`. Le ramasse-miettes lit les données entre `__data_start` et `_end` au lieu du segment `__DATA` de macOS.

## `pause` (v0.18)

À chaque `pause`, le compilateur écrit une table : pour chaque variable visible, son nom, la description de son type, et sa place (une case du cadre, une constante, ou une case qui contient une adresse pour un lien `&`). `pg_pause` reçoit cette table et le `rbp` du moment, puis lit des commandes : un nom suivi de `.champ` ou `[position]` (suivis grâce aux descriptions de types et à la classe de chaque objet), `:vars`, `:resume`, `:end_it`.

## Limites actuelles

- `nothing` n'existe pas encore : `first of … where` sans résultat est une erreur, et `position of` donne 0 quand l'élément est absent.

## Le code

<<< @/../src/runtime/paragraph_runtime.c
