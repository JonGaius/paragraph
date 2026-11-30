# Les erreurs

Règle d'or n°3 : **chaque erreur donne la ligne, la colonne, et ce qui était attendu.**

## Le format

```text
Error at calcul.parag, line 2, column 9: expected a number after "+"
  show 2 +
          ^
```

- la position exacte (fichier, ligne, colonne) ;
- un message en anglais simple, qui dit ce qui était attendu ;
- la ligne fautive, avec un `^` sous le problème.

## D'où viennent les erreurs

| Étape | Exemple | Quand |
|---|---|---|
| Lexer | `unexpected character "$"` | À la compilation |
| Parser | `expected a number after "+"` | À la compilation |
| Programme généré | `cannot divide by zero` | À l'exécution |

Les trois étapes lancent la même classe, `ParagraphError`, qui transporte le message, la ligne et la colonne. `formatError()` la transforme en texte affichable.

Les erreurs d'exécution ne passent pas par JavaScript : le message est **écrit dans le programme natif** au moment de la compilation, puis affiché par le programme lui-même s'il rencontre le problème.

Depuis la v0.12, une erreur peut venir d'un **autre fichier**, utilisé avec `use`. Chaque nœud de ce fichier garde son nom (`node.file`). Les erreurs du vérificateur emportent ce nom (`error.file`) et le texte de ce fichier, et le générateur écrit `Error at math.parag, line …` dans les messages des erreurs d'exécution.

## Rattraper une erreur : `setjmp` et `longjmp`

Depuis la v0.8, une erreur peut être **rattrapée** par un `try_it`, même si elle arrive au fond de plusieurs appels de fonctions. Il faut alors abandonner tous les calculs en cours et revenir d'un coup au `try_it`.

Le C propose exactement ça :

- `setjmp(place)` **marque** un point de retour (il enregistre `rsp`, `rbp` et les autres registres à conserver) ;
- `longjmp(place, 1)` **saute** à ce point, depuis n'importe où, comme si `setjmp` revenait une seconde fois.

```text
try_it                          ← pg_try_enter() puis setjmp : on marque l'endroit
  show risky(-1)
      └─ risky
           └─ check n >= 0      ← faux : pg_raise("n must be positive")
                                     └─ longjmp : retour direct au try_it
if_wrong with problem           ← setjmp « revient » avec 1 : on va ici
  show problem
```

`setjmp` doit être appelé **dans la routine qui contient le `try_it`**, et non dans une fonction du runtime : un point de retour n'est valable que tant que la routine qui l'a posé est toujours en cours. Le générateur l'appelle donc lui-même :

```asm
    call _pg_try_enter           # le runtime empile un point de retour (jmp_buf)
    mov rdi, rax
    call _setjmp                 # renvoie 0 la première fois
    test eax, eax
    jne L_if_wrong_4             # renvoie 1 quand on revient après une erreur
```

### Toutes les erreurs passent par `pg_raise`

| Origine | Exemple |
|---|---|
| Le code généré | division par zéro, pas de zéro dans une plage |
| Le runtime C | position hors du tableau, clé absente |
| Le programme | `oops "…"`, `check` faux |

`pg_raise(où, message)` regarde s'il y a un `try_it` en attente. Si oui, il y saute ; sinon, il affiche l'erreur et arrête le programme (code 1).

### Quitter un `try_it` par un raccourci

Un `return`, un `end_here` ou un `skip` dans un `try_it` le quitte sans passer par sa fin. Le générateur ajoute alors `pg_try_leave()` pour retirer le point de retour : sinon, une erreur plus tard sauterait dans un `try_it` déjà terminé.

### Les tests

`paragraph test` compile un `main` différent. Il prépare les constantes, puis lance chaque `test` dans son propre `try_it` et affiche ✓ ou ✗. Le code de sortie vaut 1 si un test a échoué.

## Le code

<<< @/../src/errors.js
