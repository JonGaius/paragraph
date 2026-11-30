# Avancement

| Version | Contenu | État |
|---|---|---|
| **v0.1** | Nombres, `+ - * /`, `( )`, `-` unaire, `show`, compilé en assembleur x86-64 | ✅ Fait |
| **v0.2** | Variables, `=`, `is` (`int`, `decimal`), `always`, commentaires `#…#`, `;`, `^`, `mod` | ✅ Fait |
| **v0.3** | `bool`, comparaisons, `~`, `if` / `but if` / `else`, `and` / `or` / `not`, `?` | ✅ Fait |
| **v0.4** | `text`, `letter`, interpolation `{ }`, caractères spéciaux, texte sur plusieurs lignes, `+` entre textes | ✅ Fait |
| **v0.5** | `repeat`, `while`, `until`, `end_here`, `skip`, plages, `depending_on`, blocs d'une ligne avec `:` | ✅ Fait |
| **v0.6** | Fonctions, paramètres par défaut, plusieurs valeurs de retour, `paragraph help`, `to_do` / `do_it`, `&` | ✅ Fait |
| **v0.7** | Tableaux, `map`, `for_each` sur une liste, opérations sur les collections, `where`, `top`, `\|`, texte comme suite de lettres | ✅ Fait |
| **v0.8** | Erreurs : `hum`, `oops`, `check`, `try_it` (`if_wrong`, `if_good`, `anyway`), `retry`, `test` | ✅ Fait |
| **v0.9** | Classes, héritage, objet unique, `has`, `my`, `create`, `private`, `readonly`, `choice`, `@`, `… by` | ✅ Fait |
| **v0.10** | Objets intégrés : `List`, `Set`, `Document` (JSON), `Date`, `Time`, `DateTime`, `Duration`, unités, `as` | ✅ Fait |
| **v0.11** | Types numériques, `exact`, `convert`, `%`, `!`, arrondis, texte, hasard, `wait`, `ask`, `as table`, couleurs | ✅ Fait |
| **v0.12** | `bof`, permissions, `$`, fichiers, dossiers, `get`, `launch`, `use`, `public`, `quit` | ✅ Fait |
| **v0.13** | `when … changes`, `every`, `pause` / `resume` / `stop`, `wait until`, `unsafe`, « did you mean » | ✅ Fait |
| **v0.14** | La mémoire : ramasse-miettes, tableaux de tableaux, copies profondes | ✅ Fait |
| **v0.15** | `nothing`, `can be`, `safe`, `is` | ✅ Fait |
| **v0.16** | Capacités et polymorphisme, `is` sur les objets, `&` / `unlink`, `lock` / `unlock` | ✅ Fait |
| **v0.17** | Vrais entiers 64 bits, `launch` sans Node, plusieurs erreurs à la fois, Linux | ✅ Fait |
| **v0.18** | Le shell (`paragraph shell`) et `pause` | ✅ Fait |
| **v1.0** | `can be` dans les tableaux et les champs, `each … becomes`, `65 as letter` / `code of` : Paragraph complet, compilé en natif | ✅ Fait |
| **v1.1** | Les fonctions : actions avec paramètres et résultats, copies des variables autour, fonctions données en valeur | ✅ Fait |
| **v1.2** | Actions mêlées, trier selon une règle, installateur | ✅ Fait |
| **v1.3** | Paragraph en français, bibliothèque standard écrite en Paragraph | ✅ Fait |
| **v1.4** | Des tâches qui avancent à tour de rôle : `in_background`, `wait for` | ✅ Fait |
| **v1.5** | `gives`, `take … from` ; début du bootstrap : le lexer, le parser et le vérificateur écrits en Paragraph | ✅ Fait |

## Limites connues

Elles sont détaillées, avec leur correction, dans la [section 19 de la spécification](/language/spec#_19-limites-actuelles-et-corrections-prevues) :

| Limite | Corrigée en |
|---|---|
| ~~La mémoire n'est jamais libérée~~ | ✅ v0.14 (ramasse-miettes) |
| ~~Pas de tableau de tableaux~~ | ✅ v0.14 |
| ~~Pas de `nothing`~~ | ✅ v0.15 |
| ~~Pas de polymorphisme~~ | ✅ v0.16 |
| ~~`bigint` exact seulement jusqu'à 2^53~~ | ✅ v0.17 |
| ~~`launch` a besoin de Node, le compilateur s'arrête à la première erreur~~ | ✅ v0.17 (sauf un `launch` dont le nom est calculé) |
| Mac Intel et Linux x86-64 seulement (les programmes de test tournent aussi sous Linux : `npm run test:linux`) | plus tard |
| Les tâches avancent à tour de rôle, pas sur plusieurs processeurs à la fois | voulu pour l'instant (v1.4) |

Pour voir le langage à l'œuvre, le plus simple est le [guide](/learn/), dont chaque exemple est vérifié par les tests, ou `examples/bookshop.parag`, qui utilise tout le langage dans un seul programme.
