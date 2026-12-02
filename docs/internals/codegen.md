# 3. Le générateur d'assembleur

C'est la partie « compilateur » au sens propre : elle parcourt l'arbre et écrit, instruction par instruction, le programme en **assembleur x86-64** pour macOS.

## Un peu de vocabulaire

| Terme | Ce que c'est |
|---|---|
| **Registre** | Une toute petite case mémoire *dans* le processeur, ultra rapide. `rax`, `rsp`, `xmm0`… |
| **`xmm0`, `xmm1`** | Registres pour les nombres à virgule |
| **La pile** (*stack*) | Une zone de mémoire où l'on empile et dépile des valeurs. `rsp` pointe sur son sommet |
| **`movsd`** | Copier un nombre à virgule (*move scalar double*) |
| **`addsd` `subsd` `mulsd` `divsd`** | Additionner, soustraire, multiplier, diviser deux nombres à virgule |
| **`call _printf`** | Appeler la fonction `printf` de la bibliothèque C du système |

## La stratégie : une « machine à pile »

Règle simple : **le résultat de toute expression finit dans `xmm0`**.

Pour compiler `a + b` :

1. calculer `a` → il est dans `xmm0` ;
2. le **mettre de côté sur la pile** ;
3. calculer `b` → il est dans `xmm0` ;
4. le déplacer dans `xmm1` ;
5. **reprendre `a`** depuis la pile dans `xmm0` ;
6. `addsd xmm0, xmm1` → le résultat est dans `xmm0`.

Comme `a` et `b` peuvent eux-mêmes être des calculs, la pile garde autant de résultats intermédiaires que nécessaire. Le générateur n'a pas besoin de réfléchir à quel registre utiliser : c'est lent comparé à un vrai compilateur optimisé, mais simple et toujours correct.

## Exemple complet : `show 2 + 3 * 4`

```asm
_main:
    push rbp                       # début du programme
    mov rbp, rsp

    movsd xmm0, [L_const_0]        # xmm0 = 2
    sub rsp, 8
    movsd [rsp], xmm0              # met 2 de côté
    movsd xmm0, [L_const_1]        # xmm0 = 3
    sub rsp, 8
    movsd [rsp], xmm0              # met 3 de côté
    movsd xmm0, [L_const_2]        # xmm0 = 4
    movapd xmm1, xmm0              # xmm1 = 4
    movsd xmm0, [rsp]              # reprend 3
    add rsp, 8
    mulsd xmm0, xmm1               # xmm0 = 3 * 4 = 12
    movapd xmm1, xmm0              # xmm1 = 12
    movsd xmm0, [rsp]              # reprend 2
    add rsp, 8
    addsd xmm0, xmm1               # xmm0 = 2 + 12 = 14

    lea rdi, [L_fmt_number]        # show : printf("%.15g\n", xmm0)
    mov al, 1
    call _printf

    xor eax, eax                   # le programme se termine avec le code 0
    pop rbp
    ret
```

Pour voir le vrai code généré d'un fichier : `paragraph asm fichier.parag`.

## Les variables

Chaque variable reçoit une **case de 8 octets** dans la mémoire de `main`, sur la pile. Le vérificateur leur donne un numéro (le *slot*), le générateur en déduit l'adresse :

| Slot | Adresse | Exemple |
|---|---|---|
| 0 | `[rbp - 8]` | `PI` |
| 1 | `[rbp - 16]` | `radius` |
| 2 | `[rbp - 24]` | `area` |

Au début du programme, on réserve la place d'un coup, arrondie à un multiple de 16 :

```asm
_main:
    push rbp
    mov rbp, rsp
    sub rsp, 32                  # room for 3 variable(s)
```

Ensuite, écrire et lire une variable, c'est juste copier entre `xmm0` et sa case :

```asm
    movsd qword ptr [rbp - 16], xmm0    # radius = …
    movsd xmm0, qword ptr [rbp - 16]    # lire radius
```

Les constantes (`always`) sont rangées exactement comme les variables : c'est le **vérificateur** qui interdit de les modifier, avant même que l'assembleur soit écrit.

## `^` et `mod` : appeler la bibliothèque C

Le processeur n'a pas d'instruction « puissance » ni « reste » pour les nombres à virgule. On appelle donc les fonctions C `pow` et `fmod`, qui prennent leurs deux nombres dans `xmm0` et `xmm1` (exactement là où ils sont déjà !) et rendent le résultat dans `xmm0`.

Le piège : un appel de fonction C exige une pile **alignée sur 16 octets**. Or, au milieu d'un calcul, des résultats intermédiaires de 8 octets sont posés sur la pile. Le générateur les compte (`depth`) et, si leur nombre est impair, décale la pile de 8 octets le temps de l'appel :

```asm
    sub rsp, 8                  # align the stack for the call
    call _pow
    add rsp, 8
```

Comme pour la division, `mod` vérifie avant l'appel que le diviseur n'est pas zéro.

## Les booléens et les comparaisons

Un `bool` est rangé comme un nombre : **1.0 pour `true`, 0.0 pour `false`**. Ça permet de tout garder dans `xmm0`, comme les nombres.

Pour comparer, on utilise `ucomisd` (comparer deux nombres à virgule), puis une instruction `set…` qui met 1 ou 0 dans `al` selon le résultat :

| Paragraph | Instruction | Sens |
|---|---|---|
| `a < b` | `setb` | *below* |
| `a > b` | `seta` | *above* |
| `a <= b` | `setbe` | *below or equal* |
| `a >= b` | `setae` | *above or equal* |
| `a == b` | `sete` | *equal* |
| `a != b` | `setne` | *not equal* |

```asm
    ucomisd xmm0, xmm1           # compare a et b
    setb al                      # al = 1 si a < b, sinon 0
    movzx eax, al
    cvtsi2sd xmm0, eax           # xmm0 = 1.0 ou 0.0
```

`not x` se calcule simplement `1 - x`. `a ~ b` vérifie `|a - b| <= 0.000001 × max(|a|, |b|, 1)` : la valeur absolue s'obtient en effaçant le bit de signe (`andnpd` avec le masque de `-0.0`).

## `if` : étiquettes et sauts

Le processeur exécute les instructions dans l'ordre, sauf quand on lui dit de **sauter** à une étiquette. Un `if` devient :

```asm
    # if b < d
    …calcul de la condition dans xmm0…
    xorpd xmm1, xmm1
    ucomisd xmm0, xmm1           # la condition vaut-elle 0 (false) ?
    je L_next_1                  # oui : saute ce bloc
    …bloc du if…
    jmp L_end_if_0               # fini : saute les autres cas
L_next_1:
    # but if b == d
    …même schéma…
L_next_2:
    …bloc du else…
L_end_if_0:
```

| Instruction | Sens |
|---|---|
| `je L` | *jump if equal* : saute si la comparaison précédente a trouvé l'égalité |
| `jne L` | *jump if not equal* |
| `jmp L` | saute toujours |

## `and` et `or` : le court-circuit

`and` et `or` s'arrêtent **dès que la réponse est connue** :

- `a and b` : si `a` est faux, la réponse est fausse, `b` n'est même pas calculé ;
- `a or b` : si `a` est vrai, la réponse est vraie.

C'est utile pour se protéger : dans `x != 0 and 10 / x > 1`, la division n'est jamais faite quand `x` vaut 0, donc pas d'erreur.

```asm
    …calcul de a dans xmm0…
    ucomisd xmm0, xmm1           # (xmm1 = 0)
    je L_and_3                   # a est faux : xmm0 vaut déjà 0, c'est la réponse
    …calcul de b dans xmm0…      # sinon, la réponse est b
L_and_3:
```

## Les boucles : sauter en arrière

Un `if` saute **vers l'avant** pour éviter du code. Une boucle saute **vers l'arrière** pour le refaire :

```asm
L_while_0:                       # le début de la boucle
    …condition dans xmm0…
    ucomisd xmm0, xmm1           # (xmm1 = 0)
    je L_end_loop_1              # condition fausse : on sort
    …corps de la boucle…
    jmp L_while_0                # on remonte au début
L_end_loop_1:
```

| Paragraph | Saute vers |
|---|---|
| fin du corps | le début de la boucle |
| `end_here` | la fin de la boucle |
| `skip` | le tour suivant (le début pour `while` et `repeat`, l'avance du compteur pour `for_each`) |

Le générateur garde une **pile des boucles** en cours : `end_here` et `skip` utilisent toujours la boucle la plus intérieure.

### `repeat n times`

Le nombre de tours est converti en **entier** (`cvttsd2si`) et rangé dans une case cachée. À chaque tour : s'il reste 0 tour, on sort, sinon on enlève 1 et on fait le corps.

### `for_each i in a to b step s`

Pour éviter que les décimaux dérivent (0.1 + 0.1 + 0.1… n'arrive jamais pile sur 1), le compteur n'est pas additionné à chaque tour. Il est **recalculé** :

```text
i = départ + k × pas        (k = 0, 1, 2, …)
```

- Si `a > b`, le pas devient négatif : on compte à rebours.
- Un pas de zéro est une erreur à l'exécution (`the step of a range cannot be zero`).
- Une toute petite marge sur la fin permet à `0 to 1 step 0.1` d'aller jusqu'à 1 malgré les arrondis.

### `depending_on`

La valeur regardée est calculée **une fois** et rangée dans une case cachée. Chaque choix la compare : égalité (`ucomisd`, ou `strcmp` pour du texte) ou plage (`>=` le début et `<=` la fin). Au premier choix qui correspond, on fait le bloc puis on saute à la fin.

## Les fonctions : `call` et `ret`

Chaque version d'une fonction devient une **routine** : un morceau d'assembleur avec une étiquette, qu'on lance avec `call` et qui revient avec `ret`.

### L'appel

L'appelant pose les arguments sur la pile, **le dernier d'abord**, puis appelle :

```asm
    # double_it(4)
    movsd xmm0, qword ptr [rip + L_const_0]   # 4
    movq rax, xmm0
    sub rsp, 8
    mov qword ptr [rsp], rax       # l'argument, sur la pile
    call L_fn_0_double_it          # saute dans la routine, en retenant où revenir
    add rsp, 8                     # enlève l'argument
                                   # le résultat est dans xmm0
```

Si le nombre de choses sur la pile est impair, une case vide est ajoutée avant : la pile doit être alignée sur 16 octets au moment de `call`, comme pour les fonctions C.

### La routine

```asm
L_fn_0_double_it:
    push rbp                       # garde le cadre de l'appelant
    mov rbp, rsp                   # le cadre de cette fonction commence ici
    sub rsp, 16                    # ses cases (paramètres, variables)
    mov rax, qword ptr [rbp + 16]  # argument 1, posé par l'appelant
    mov qword ptr [rbp - 8], rax   # → la case de n
    …corps…
L_return_3:                        # "return" saute ici
    mov rsp, rbp
    pop rbp                        # rend le cadre de l'appelant
    ret                            # revient juste après le call
```

`[rbp + 16]` : au-dessus de `rbp`, il y a l'ancien `rbp` (8 octets) et l'adresse de retour posée par `call` (8 octets), puis les arguments.

Comme chaque appel a son propre cadre, une fonction peut s'appeler elle-même : chaque `fact(n)` a son propre `n`.

### Les résultats

| `return` | Où va le résultat |
|---|---|
| `return x` | `xmm0` |
| `return a, b, c` | `xmm0`, `xmm1`, `xmm2` (calculés sur la pile, puis repris dans l'ordre) |
| `return` | rien |

`low, high = min_max(t)` range ensuite `xmm0` dans `low` et `xmm1` dans `high`.

### `&` : donner une adresse

Pour `increment(&score)`, l'appelant ne pose pas la **valeur** de `score` mais son **adresse** (`lea rax, [rbp - 8]`). Dans la routine, lire ou écrire `x` passe par cette adresse :

```asm
    mov rax, qword ptr [rbp - 8]   # l'adresse de score, chez l'appelant
    movsd qword ptr [rax], xmm0    # écrit directement dans score
```

### Les actions (`to_do`)

Une action est une petite routine sans paramètre. Sa **valeur** est son adresse (`lea rax, [rip + L_action_0]`), qu'on peut ranger dans une variable. `do_it g` charge cette adresse et fait `call rax`.

## Les collections

Un tableau ou un dictionnaire est une **adresse**, comme un texte. Toutes les opérations passent par le [runtime en C](/internals/runtime) :

| Paragraph | Fonction du runtime |
|---|---|
| `[1, 2, 3]` | `pg_array_new` puis `pg_array_push` × 3 |
| `tab[2]` | `pg_array_get` (vérifie la position) |
| `add 5 to tab` | `pg_array_push` |
| `sort tab descending` | `pg_array_sort` |
| `show tab` | `pg_array_to_text` puis `puts` |
| `ages["Ana"]` | `pg_map_get` |

### `where` : une petite boucle

`all of tab where it > 10` est compilé comme une boucle cachée : pour chaque élément, `it` reçoit l'élément, la condition est calculée, et l'élément est ajouté au résultat si elle est vraie. `last of … where` parcourt le tableau **depuis la fin**, pour s'arrêter au premier élément qui correspond.

### `for_each x in tab`

La boucle parcourt une **copie** du tableau : modifier `tab` pendant la boucle ne la dérange pas. Pour un texte, elle passe d'une lettre à la suivante.

Depuis la v1.8, la copie n'est faite que si le corps de la boucle **peut** changer un tableau : un verbe (`add`, `remove`…), `t[i] = …`, `cut`, un appel de fonction ou de méthode, `new` (qui lance `create`), une attente (`wait` : les minuteurs et les tâches tournent alors), `unsafe`, ou n'importe quel rangement si le programme a une réaction `when` (elle peut se lancer à chaque rangement). Sinon, la boucle parcourt le tableau lui-même : le résultat est le même, sans copie (`canChangeArrays` dans `src/codegen.js`, `can_change_arrays` dans le générateur en Paragraph). Une recherche comme `for_each c in my classes: if c.name == name: return c` ne copie donc plus la liste à chaque appel.

## Les objets

Un objet est l'**adresse** d'un bloc de champs, 8 octets chacun, réservé par `pg_object_new`. Le champ numéro `i` est à `[adresse + 8 × i]` :

```asm
    # ana.age  (age est le champ n° 1)
    movsd xmm0, qword ptr [rbp - 8]     # ana : une adresse
    movq rax, xmm0
    movsd xmm0, qword ptr [rax + 8]     # le champ n° 1
```

Une classe qui vient d'une autre (`from`) met les champs de la classe parente **en premier** : un champ hérité a donc la même place dans les deux classes.

Une **méthode** est compilée comme une fonction dont le premier argument caché est l'objet : `ana.birthday()` devient l'appel de `L_method_3_Person_birthday` avec `ana` comme premier argument, et `my` lit ce premier argument.

`new Person(…)` réserve le bloc, donne à chaque champ sa valeur (donnée, par défaut, ou 0 / `""` / liste vide), puis appelle `create` s'il existe.

### Les descriptions de types

Pour **afficher** ou **comparer** n'importe quelle valeur (un objet qui contient une liste d'objets…), le compilateur écrit dans la section `.data` une description de chaque type utilisé, que le runtime lit :

```asm
L_type_4:                         # Person
    .quad 7, L_class_Person, 0
L_class_Person:
    .quad L_str_6, 2, L_class_Person_names, L_class_Person_types
L_class_Person_names:
    .quad L_str_7, L_str_8        # "name", "age" (0 pour un champ privé : il n'est pas affiché)
L_class_Person_types:
    .quad L_type_1, L_type_0      # text, int
```

`show ana` appelle `pg_value_to_text(ana, L_type_4)`, qui écrit `Person(name: "Ana", age: 30)`.

### Les choix

Une valeur de choix est simplement son **numéro** (`Color.red` = 0, `Color.green` = 1…). Sa description contient la table des noms, pour l'affichage.

## Afficher `true` ou `false`

Le vérificateur connaît le type de chaque expression. Pour un `bool`, `show` n'utilise pas `printf` mais `puts`, avec le texte `"true"` ou `"false"` choisi sans saut grâce à `cmovne` (*conditional move*) :

```asm
    lea rdi, [rip + L_text_false]
    lea rax, [rip + L_text_true]
    cmovne rdi, rax              # si xmm0 n'est pas 0, prend "true"
    call _puts
```

## Le texte : des adresses en mémoire

Jusqu'à la v0.3, toutes les valeurs étaient des nombres. Un texte, lui, peut être long : il ne tient pas dans un registre. On range donc ses caractères **en mémoire**, et on manipule son **adresse** (un *pointeur*).

```text
         adresse 0x1000
              │
              ▼
   mémoire : H  e  l  l  o  \0
```

Comme en C, un texte se termine par un octet nul (`\0`). Les 64 bits de l'adresse voyagent dans `xmm0` exactement comme un nombre (avec `movq`), donc les variables, la pile et les `if` fonctionnent sans changement.

### Les textes écrits dans le programme

Ils sont rangés dans la section `.data`, en UTF-8. Les octets spéciaux (accents, retours à la ligne, guillemets) sont écrits en octal pour que l'assembleur ne se trompe pas :

```asm
L_str_0:
    .asciz "Hello \303\251"       # "Hello é" : é = deux octets en UTF-8
```

Les utiliser, c'est juste charger leur adresse :

```asm
    lea rax, [rip + L_str_0]
    movq xmm0, rax
```

### Construire un texte pendant l'exécution

Pour `"Hello {name}!"`, le texte final n'existe pas avant que le programme tourne. On le construit **morceau par morceau** avec `asprintf`, une fonction C qui écrit un texte formaté dans une mémoire qu'elle réserve elle-même :

1. le premier morceau (`"Hello "`) est mis de côté sur la pile ;
2. on calcule le morceau suivant (`name`), converti en texte si besoin ;
3. `asprintf(&resultat, "%s%s", texte_jusqu_ici, morceau)` les colle ;
4. on recommence avec le morceau suivant (`"!"`).

La conversion en texte dépend du type, connu grâce au vérificateur :

| Type | Conversion |
|---|---|
| `text`, `letter` | rien à faire, c'est déjà une adresse |
| `int`, `decimal` | `asprintf(&s, "%.15g", x)` |
| `bool` | l'adresse de `"true"` ou de `"false"` |

`asprintf` écrit l'adresse du texte créé dans une **case de travail** (*scratch slot*), réservée juste après les variables.

::: warning Mémoire non libérée
La mémoire réservée par `asprintf` n'est jamais rendue pour l'instant. C'est sans conséquence pour des programmes courts : tout est libéré quand le programme se termine. La gestion de la mémoire viendra plus tard.
:::

### Comparer et joindre des textes

| Paragraph | Fonction C | Remarque |
|---|---|---|
| `a + b` | `asprintf(&r, "%s%s", a, b)` | un nouveau texte |
| `a == b`, `a != b` | `strcmp(a, b)` | renvoie 0 quand les textes sont identiques |
| `show a` | `puts(a)` | affiche et passe à la ligne |

## Les constantes numériques

Les nombres du programme sont rangés dans la section `.data`, sous forme de leurs **64 bits exacts** :

```asm
L_const_0:
    .quad 0x4000000000000000    # 2
```

Écrire les bits plutôt que `2.0` garantit qu'aucun arrondi ne se glisse entre Paragraph et le programme final.

## Pourquoi des nombres à virgule partout ?

En v0.1, tous les nombres sont des `double` (64 bits à virgule), pour que `7 / 2` donne `3.5` comme dans la spécification. Les vrais types entiers (`int`, `tinyint`…) viendront avec le système de types, et utiliseront les registres entiers (`rax`…).

## La division par zéro

Avant chaque `divsd`, le programme généré compare le diviseur à zéro. Si c'est zéro, il saute vers un petit bloc qui affiche l'erreur sur la sortie d'erreur et quitte avec le code 1 :

```text
Error at calcul.parag, line 2, column 8: cannot divide by zero
```

La ligne et la colonne sont connues **au moment de la compilation** et écrites dans le message.

## Les conventions d'appel

Pour appeler une fonction C comme `printf`, il faut respecter les règles de macOS (convention *System V*) :

- le premier argument « normal » va dans `rdi` (ici, l'adresse du format `"%.15g\n"`) ;
- le premier nombre à virgule va dans `xmm0` ;
- `al` indique combien de registres `xmm` sont utilisés ;
- la pile doit être alignée sur 16 octets au moment du `call`.

Les noms de fonctions C prennent un `_` devant sur macOS : `printf` devient `_printf`.

## Le code

<<< @/../src/codegen.js
