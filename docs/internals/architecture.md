# Vue d'ensemble

Le compilateur transforme un fichier `.parag` en **programme natif** en quatre étapes, puis laisse `clang` finir le travail. Depuis la v0.12, une petite étape entre le parser et le vérificateur fusionne les fichiers importés avec `use`.

```text
calcul.parag
    │   "show 2 + 3"
    ▼
┌──────────┐
│ 1. LEXER │  src/lexer.js     découpe le texte en tokens
└────┬─────┘
     │   [show] [2] [+] [3] [EOF]
     ▼
┌───────────┐
│ 2. PARSER │ src/parser.js    construit un arbre (l'AST)
└────┬──────┘
     │        show
     │         │
     │         +
     │        / \
     │       2   3
     ▼
┌────────────────┐
│ 2a. MODULES    │ src/modules.js   remplace chaque `use "math.parag"` par ce que ce fichier partage
└────┬───────────┘
     ▼
┌────────────────┐
│ 2b. CHECKER    │ src/checker.js   vérifie le sens : variables, constantes, types
└────┬───────────┘
     │   l'arbre, annoté : chaque variable a sa place en mémoire
     ▼
┌──────────────┐
│ 3. CODEGEN   │ src/codegen.js   traduit l'arbre en assembleur x86-64
└────┬─────────┘
     │   movsd xmm0, … / addsd xmm0, xmm1 / call _printf
     ▼
┌──────────┐
│  clang   │  assemble, compile le runtime C, relie avec la bibliothèque C du système
└────┬─────┘
     ▼
  ./calcul   un vrai programme, qui affiche 5
```

## Les fichiers

| Fichier | Rôle |
|---|---|
| `src/errors.js` | La classe `ParagraphError` (message + ligne + colonne) et l'affichage avec `^` |
| `src/lexer.js` | Étape 1 : texte → tokens |
| `src/parser.js` | Étape 2 : tokens → arbre |
| `src/modules.js` | Étape 2a : les fichiers utilisés avec `use` (fonctions renommées `math.double_it`, `public`) |
| `src/checker.js` | Étape 2b : vérifie que l'arbre a du sens, range les variables, vérifie les permissions |
| `src/codegen.js` | Étape 3 : arbre → assembleur |
| `src/runtime/paragraph_runtime.c` | Le runtime : tableaux, dictionnaires, texte en UTF-8, compilé avec chaque programme |
| `src/index.js` | Relie les étapes : `compile()`, `assemble()`, `run()` |
| `src/shell.js` | Le shell (v0.18) : garde la session, la recompile et la relance à chaque ligne |
| `bin/paragraph.js` | La commande `paragraph launch / build / asm` |
| `tests/` | Tests de chaque étape, et programmes complets avec leur sortie attendue |

## Pourquoi des étapes séparées ?

Chaque étape a **une seule responsabilité**, ce qui permet de les tester séparément et de les faire évoluer indépendamment :

- Ajouter un symbole (par exemple `^` en v0.2) touche surtout le lexer et le parser.
- Viser une autre machine (Mac ARM, Linux, JavaScript) ne demandera qu'**un nouveau générateur**. Le lexer et le parser resteront les mêmes.

## Ce qui se passe quand on tape `launch`

1. `bin/paragraph.js` lit le fichier.
2. `compile()` enchaîne lexer → parser → modules → vérificateur → générateur et obtient le texte assembleur.
3. `assemble()` l'écrit dans un fichier temporaire `program.s` et appelle `clang`.
4. `run()` lance le programme obtenu (avec les arguments, pour `$args`) et récupère ce qu'il affiche.
5. Les fichiers temporaires sont supprimés.

Avec `build`, le programme et le fichier `.s` sont gardés à côté du fichier source, pour qu'on puisse les regarder.
