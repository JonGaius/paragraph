# Contribuer à Paragraph

Merci de vouloir aider ! Paragraph est un langage qui se lit comme un texte. Toutes les contributions sont bienvenues : un bug signalé, une idée, une page de documentation plus claire, un exemple, une nouvelle fonction du langage.

*English speakers are welcome too: issues and pull requests can be written in English or in French.*

## Avant de commencer

- **Une petite correction** (une faute, un message d'erreur plus clair, un exemple) : ouvrez directement une pull request.
- **Une nouvelle fonction du langage** : ouvrez d'abord un ticket (*issue*, modèle « Idée pour le langage »), pour en discuter. Le langage a une philosophie (voir `SPEC.md`, section 1) : lisible comme un texte, une seule bonne façon, des erreurs qui parlent, pas de surprise, protégé par défaut.

## Installer le projet

Il faut **Node 22** ou plus, et **clang** (sur Mac : `xcode-select --install`). Aucune dépendance npm.

```sh
git clone https://github.com/JonGaius/paragraph.git
cd paragraph
./install.sh            # la commande "paragraph"
npm test                # tous les tests (Mac Intel)
npm run test:linux      # les mêmes sous Linux, avec Docker
```

La documentation (VitePress) : `cd docs && npm install && npm run dev`.

## Comment le code est organisé

| Où | Quoi |
|---|---|
| `src/lexer.js`, `src/parser.js` | le texte → les mots → l'arbre |
| `src/modules.js` | les fichiers importés avec `use` |
| `src/checker.js` | le vérificateur : types, variables, erreurs de sens |
| `src/codegen.js` | l'arbre → l'assembleur x86-64 |
| `src/runtime/paragraph_runtime.c` | le runtime en C (listes, texte, ramasse-miettes…) |
| `tests/` | tests de chaque étape, et programmes avec leur sortie attendue (`tests/fixtures`) |
| `docs/learn/` | le guide « Apprendre Paragraph » : ses exemples sont vérifiés par les tests |
| `SPEC.md`, `JOURNAL.md` | la spécification, le journal des versions |

Les pages « Comment marche le compilateur » de la documentation (`docs/internals/`) expliquent chaque étape.

## Ce qu'on attend d'une pull request

- **Les tests passent** (`npm test`). Une nouvelle fonction vient avec des tests : un test du parser ou du vérificateur, et une *fixture* (`tests/fixtures/nom.parag` avec `nom.out` ou `nom.err`).
- **Les messages d'erreur sont clairs** : ils disent où, et quoi faire (« write "authorize files" before »).
- **La documentation suit** : la spec (`SPEC.md`) pour une décision de langage, le guide (`docs/learn/`) avec des exemples qui marchent, et une ligne dans `JOURNAL.md`.
- **Pas de dépendance npm** pour le compilateur.
- **Le code reste lisible** : des commentaires qui expliquent le *pourquoi*, en anglais dans le code.

## Le style du langage

Avant de proposer un mot ou une syntaxe, demandez-vous si une phrase en anglais simple la lirait bien : `for_each book in library`, `add 5 to scores`, `if found != nothing`. Les mots de la bibliothèque (`first of`, `size of`…) ne sont pas réservés ; les mots du cœur le sont.

## Signaler un bug

Utilisez le modèle « Bug » : le programme le plus court qui montre le problème, ce que vous attendiez, et ce qui s'est passé (avec le message d'erreur complet).

## Code de conduite

Ce projet suit le [code de conduite](https://github.com/JonGaius/paragraph/blob/main/CODE_OF_CONDUCT.md). Soyez bienveillants.
