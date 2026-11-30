# Apprendre Paragraph

Paragraph est un langage de programmation qui **se lit comme un texte**. Ce guide t'apprend à t'en servir, chapitre par chapitre, du premier `show` jusqu'aux objets, aux fichiers et aux programmes en plusieurs fichiers.

```paragraph
name = "Ana"
scores = [12, 7, 15]

if top of scores >= 15: show "{name} has a great score!"

for_each s in scores: show "- {s}"
```

```text
Ana has a great score!
- 12
- 7
- 15
```

## Les idées de Paragraph

| Idée | Ce que ça veut dire pour toi |
|---|---|
| **Des mots pour la structure** | `if`, `repeat`, `for_each`, `show`… : un programme se lit presque comme des phrases |
| **Des symboles pour calculer** | `+ - * / ^`, `== < >` : comme à l'école |
| **Une seule bonne façon** | peu de mots à apprendre, et pas de variantes pour faire la même chose |
| **Des erreurs qui parlent** | chaque erreur dit où elle est, et ce qui était attendu |
| **Pas de surprise** | pas de conversion cachée : `"2" + 3` est une erreur, pas `"23"` |
| **Protégé par défaut** | ce qui peut casser ou modifier quelque chose est toujours visible |

## Lancer un programme

Écris ton programme dans un fichier qui finit par `.parag`, par exemple `hello.parag` :

```paragraph
show "Hello!"
```

Puis (une fois la commande installée avec `./install.sh`, voir [Démarrer](/guide/getting-started)) :

```sh
paragraph hello.parag
```

```text
Hello!
```

Paragraph **compile** ton programme : il le transforme en un vrai programme pour ton ordinateur, puis le lance. Les autres commandes :

| Commande | Ce qu'elle fait |
|---|---|
| `launch fichier.parag` | compile et lance (les mots écrits après arrivent dans `$args`, chapitre 13) |
| `build fichier.parag` | fabrique un programme que tu peux relancer sans Paragraph (`--target linux` : pour Linux) |
| `test fichier.parag` | lance les tests écrits dans le fichier (chapitre 9) |
| `help fichier.parag` | affiche l'en-tête du fichier et ses fonctions, avec leur description |
| `shell` | ouvre le shell : Paragraph ligne par ligne (chapitre 17) |

## Les chapitres

| | Chapitre | Tu y apprends |
|---|---|---|
| 1 | [Premiers pas](/learn/first-steps) | `show`, les lignes, les commentaires, lire une erreur |
| 2 | [Valeurs et variables](/learn/values) | nombres, texte, vrai/faux, `=`, `is`, `always` |
| 3 | [Calculer et comparer](/learn/calculations) | les opérations, l'ordre des calculs, `and`, `or`, `not` |
| 4 | [Le texte](/learn/text) | `{…}` dans un texte, les caractères spéciaux, les lettres |
| 5 | [Décider](/learn/decisions) | `if`, `but if`, `else`, `depending_on` |
| 6 | [Répéter](/learn/loops) | `repeat`, `while`, `for_each`, `end_here`, `skip` |
| 7 | [Les fonctions](/learn/functions) | `define`, `return`, `&`, les actions |
| 8 | [Listes et dictionnaires](/learn/collections) | `[…]`, `add`, `where`, `\|`, `{…}` |
| 9 | [Erreurs et tests](/learn/errors) | `hum`, `oops`, `check`, `try_it`, `test` |
| 10 | [Classes et objets](/learn/objects) | `this is class`, `new`, `has`, `my`, `private`, les choix |
| 11 | [Listes partagées, dates, documents](/learn/built-ins) | `List`, `Set`, `Date`, `3 days`, `Document`, `as` |
| 12 | [Nombres et outils du quotidien](/learn/numbers-and-tools) | `tinyint`, `exact`, `20%`, arrondis, texte, hasard, `ask`, tableaux |
| 13 | [Le programme et le système](/learn/program-and-system) | `bof`, `authorize`, `$today`, fichiers, dossiers, `get`, `use`, `launch`, `quit` |
| 14 | [Réagir et attendre](/learn/react-and-wait) | `when … changes`, `every`, `pause` / `resume` / `stop`, `wait until`, `unsafe` |
| 15 | [Rien, ou quelque chose](/learn/nothing) | `nothing`, `safe`, `can be`, `is` |
| 16 | [Des objets qui se ressemblent](/learn/abilities) | le polymorphisme, `ability`, `can`, `&` et `unlink`, `lock` |
| 17 | [Explorer et déboguer](/learn/shell) | le shell, `pause` |
| 18 | [Paragraph en français](/learn/french) | `bof langue = "fr" fin`, `si`, `pour_chaque`, `montre`… |
| | [Aide-mémoire](/learn/reference) | tous les mots et symboles sur une page |
| | [Bientôt](/learn/coming-soon) | ce qui est prévu mais pas encore là |

::: tip Comment lire ce guide
Les chapitres se suivent : chacun utilise ce que les précédents ont montré. Chaque exemple est suivi de ce qu'il affiche. À la fin de la plupart des chapitres, un petit exercice « Essaie » te permet de vérifier que tu as compris. Sa solution est cachée juste en dessous.
:::
