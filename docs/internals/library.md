# La bibliothèque standard en Paragraph

Depuis la v1.3, une partie de la bibliothèque est écrite en Paragraph, dans `src/library/core.parag`.

```text
src/library/core.parag ──► modules.js (comme "use", préfixe core.) ──► vérificateur ──► seulement ce qui sert
```

- `index.js` donne le chemin du fichier à `linkModules` (option `prelude`) ;
- `modules.js` le charge comme un fichier utilisé avec `use` : ses fonctions deviennent `core.max`, `core.gcd`… Chaque nom public reçoit un alias (`max` → `core.max`), sauf si le programme a déjà le sien ;
- le vérificateur transforme `max of scores` (un mot de la bibliothèque) en appel de `core.max` ; un appel `gcd(84, 36)` passe par l'alias. Une fonction du programme du même nom passe avant ;
- comme toute fonction, une fonction de la bibliothèque n'est vérifiée et compilée que si elle est appelée, une fois par combinaison de types ;
- si une fonction de la bibliothèque ne peut pas travailler avec les valeurs reçues, l'erreur est reportée à l'endroit de l'appel.

Ajouter une fonction : l'écrire dans `core.parag` avec `public define`, avec une description en première ligne ; si elle doit s'écrire `nom of x`, ajouter le mot à `LIBRARY` (lexer) et à `CORE_WORDS` (vérificateur).
