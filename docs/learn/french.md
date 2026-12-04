# 18. Paragraph en français

Paragraph s'écrit en anglais simple, mais il peut aussi s'écrire **en français**. Il suffit de le dire dans l'en-tête du fichier :

```paragraph
bof
  langue = "fr"
fin

âge = 17
si âge < 18 faire
  montre "mineur"
sinon faire
  montre "majeur"
fin

notes = [12, 7, 15]
pour_chaque n dans notes : montre "- {n}"
montre trié de notes
montre tous de notes où il > 10

définis double avec n : rends n * 2
montre double(21)
montre chaque x de notes devient x * 10
```

```text
mineur
- 12
- 7
- 15
[7, 12, 15]
[12, 15]
42
[120, 70, 150]
```

- `langue = "fr"` (ou `language = "fr"`) dans le `bof` : le fichier est écrit en français. Le `bof` se ferme par `fin` (ou `end`) ;
- les noms peuvent avoir des accents : `âge`, `été`, `répète` ;
- les mots anglais restent valables, même dans un fichier en français ;
- le programme parle français (v1.9) : ses erreurs, ses avertissements et ses tests sont en français, et il écrit `vrai`, `faux` et `rien`.

Une classe et un objet :

```paragraph
bof langue = "fr" fin

ceci est classe Livre avec :
  titre est texte, pages est entier,
fin_classe

dune a nouveau Livre("Dune", 412)
montre "{dune.titre} : {dune.pages} pages"
trouvé = sûr premier de [3, 8] où il > 100
si trouvé == rien : montre "rien trouvé"
```

```text
Dune : 412 pages
rien trouvé
```

Dans un fichier en français, `a` veut dire `has` (« dune a nouveau Livre ») : ce n'est plus un nom de variable possible.

## Un programme qui parle français

Un programme écrit en français affiche ses valeurs et ses erreurs en français :

```paragraph
bof langue = "fr" fin

prêt = vrai
montre "prêt : {prêt}"
montre [vrai, faux]
trouvé = sûr premier de [1, 2] où il > 5
montre trouvé
montre nouveau Date(2026, 12, 4)
notes = [12, 7]
essaie faire
  montre notes[5]
si_erreur avec problème faire
  montre problème
fin
```

```text
prêt : vrai
[vrai, faux]
rien
4 décembre 2026
notes a 2 éléments, il n'y a pas d'élément 5
```

Les erreurs de compilation aussi :

```text
Erreur dans main.parag, ligne 3, colonne 7 : "âge" est entier (d'après sa première valeur, ligne 2), il ne peut pas recevoir un texte
  âge = "x"
        ^
```

- `vrai`, `faux` et `rien` s'écrivent ainsi partout : avec `montre`, dans un texte (`"{prêt}"`), dans un tableau. `"vrai" comme booléen` donne `vrai` ;
- les mois et les jours sont en français (`4 décembre 2026`, `d.weekday` donne `vendredi`) ;
- les durées (`2h 30m`) et les nombres (`3.5`) s'écrivent comme en anglais, et un `Document` écrit toujours du JSON (`true`, `false`) ;
- les tests : `✓ addition`, `1 test réussi, 2 ratés`.

## Tous les mots

### Le cœur du langage

| Français | English |
|---|---|
| `montre` | `show` |
| `est` | `is` |
| `toujours` | `always` |
| `vrai` | `true` |
| `faux` | `false` |
| `si` | `if` |
| `mais` | `but` |
| `sinon` | `else` |
| `faire` | `do` |
| `fin` | `end` |
| `et` | `and` |
| `ou` | `or` |
| `non` | `not` |
| `répète` | `repeat` |
| `fois` | `times` |
| `tant_que` | `while` |
| `jusqu_à` | `until` |
| `pour_chaque` | `for_each` |
| `dans` | `in` |
| `à` | `to` |
| `pas` | `step` |
| `arrête_ici` | `end_here` |
| `passe` | `skip` |
| `selon` | `depending_on` |
| `autrement` | `otherwise` |
| `définis` | `define` |
| `avec` | `with` |
| `à_faire` | `to_do` |
| `rends` | `return` |
| `fais` | `do_it` |
| `ajoute` | `add` |
| `retire` | `remove` |
| `tous` | `all` |
| `depuis` | `from` |
| `remplace` | `replace` |
| `efface` | `clear` |
| `coupe` | `cut` |
| `tronque` | `truncate` |
| `trie` | `sort` |
| `décroissant` | `descending` |
| `inverse` | `reverse` |
| `mets` | `put` |
| `prends` | `pick` |
| `de` | `of` |
| `en` | `at` |
| `par` | `by` |
| `où` | `where` |
| `il` | `it` |
| `contient` | `contains` |
| `vide` | `empty` |
| `joins` | `join` |
| `sépare` | `split` |
| `oups` | `oops` |
| `vérifie` | `check` |
| `essaie` | `try_it` |
| `si_erreur` | `if_wrong` |
| `si_ok` | `if_good` |
| `quand_même` | `anyway` |
| `réessaie` | `retry` |
| `ceci` | `this` |
| `classe` | `class` |
| `objet` | `object` |
| `choix` | `choice` |
| `capacité` | `ability` |
| `fin_classe` | `close_class` |
| `fin_objet` | `close_object` |
| `fin_choix` | `close_choice` |
| `fin_capacité` | `close_ability` |
| `entre` | `between` |
| `nouveau`, `nouvelle` | `new` |
| `a` | `has` |
| `mon`, `ma`, `mes` | `my` |
| `privé` | `private` |
| `lecture_seule` | `readonly` |
| `peut` | `can` |
| `comme` | `as` |
| `arrondis` | `round` |
| `mélange` | `shuffle` |
| `attends` | `wait` |
| `échange` | `swap` |
| `demande` | `ask` |
| `convertis` | `convert` |
| `commence_par` | `starts_with` |
| `finit_par` | `ends_with` |
| `ressemble_à` | `matches` |
| `autorise` | `authorize` |
| `interdis` | `unauthorize` |
| `lis` | `read` |
| `récupère` | `get` |
| `utilise` | `use` |
| `lance` | `launch` |
| `quitte` | `quit` |
| `existe` | `exists` |
| `quand` | `when` |
| `tous_les` | `every` |
| `reprends` | `resume` |
| `arrête` | `stop` |
| `sans_protection` | `unsafe` |
| `rien` | `nothing` |
| `sûr` | `safe` |
| `délie` | `unlink` |
| `verrouille` | `lock` |
| `déverrouille` | `unlock` |
| `chaque` | `each` |

### Les types et les objets intégrés

| Français | English |
|---|---|
| `entier` | `int` |
| `décimal` | `decimal` |
| `booléen` | `bool` |
| `texte` | `text` |
| `lettre` | `letter` |
| `tableau` | `array` |
| `dico` | `map` |
| `flottant` | `float` |
| `non_signé` | `unsigned` |
| `Liste` | `List` |
| `Ensemble` | `Set` |
| `Heure` | `Time` |
| `DateHeure` | `DateTime` |
| `Durée` | `Duration` |
| `Fichier` | `File` |
| `Dossier` | `Folder` |

### La bibliothèque et les mots non réservés

| Français | English |
|---|---|
| `change` | `changes` |
| `être` | `be` |
| `lié` | `linked` |
| `avant` | `before` |
| `après` | `after` |
| `derrière` | `behind` |
| `devant` | `ahead` |
| `devient` | `becomes` |
| `une`, `un` | `a` (dans `est une lettre`, `est un chiffre`) |
| `chiffre` | `digit` |
| `n_importe_quoi` | `anything` |
| `grille` | `table` |
| `gras` | `bold` |
| `hexa` | `hex` |
| `binaire` | `binary` |
| `fichiers` | `files` |
| `dossiers` | `folders` |
| `dossier` | `folder` |
| `sous` | `under` |
| `au_dessus` | `above` |
| `premier` | `first` |
| `dernier` | `last` |
| `taille` | `size` |
| `somme` | `sum` |
| `moyenne` | `average` |
| `haut` | `top` |
| `bas` | `bottom` |
| `trié` | `sorted` |
| `inversé` | `reversed` |
| `copie` | `copy` |
| `clés` | `keys` |
| `valeurs` | `values` |
| `nombre` | `count` |
| `arrondi` | `rounded` |
| `plancher` | `floor` |
| `plafond` | `ceil` |
| `racine` | `root` |
| `majuscules` | `upper` |
| `minuscules` | `lower` |
| `capitalise` | `capitalize` |
| `nettoie` | `trim` |
| `hasard` | `random` |
| `suivant` | `next` |
| `précédent` | `previous` |
| `nom` | `name` |
| `chemin` | `path` |

### Les unités et les couleurs

| Français | English |
|---|---|
| `milliseconde` | `millisecond` |
| `millisecondes` | `milliseconds` |
| `seconde` | `second` |
| `secondes` | `seconds` |
| `heure` | `hour` |
| `heures` | `hours` |
| `jour` | `day` |
| `jours` | `days` |
| `semaine` | `week` |
| `semaines` | `weeks` |
| `an`, `année` | `year` |
| `ans`, `années` | `years` |
| `rouge` | `red` |
| `vert` | `green` |
| `jaune` | `yellow` |
| `bleu` | `blue` |
| `blanc` | `white` |
| `gris` | `gray` |

::: tip À retenir
- `bof langue = "fr" fin` en tête du fichier, puis Paragraph en français : `si`, `sinon`, `pour_chaque`, `définis`, `montre`…
- Les mots anglais restent valables ; les noms peuvent avoir des accents.
:::
