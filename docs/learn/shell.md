# 17. Explorer et déboguer : le shell et `pause`

Deux outils pour essayer et comprendre : le **shell**, où l'on tape Paragraph ligne par ligne, et **`pause`**, un point d'arrêt pour regarder un programme de l'intérieur.

## Le shell

```sh
node bin/paragraph.js shell
```

On tape une instruction, Paragraph répond tout de suite. Une valeur seule est affichée :

```text
Paragraph 1.0 shell. Type Paragraph, or :help.
> total = 0
> for_each n in [1, 2, 3]: total = total + n
> total
6
> show total * 2
12
```

Un bloc (`do … end`, `to_do … end`, `with : … close_class`) peut prendre plusieurs lignes : tant qu'il n'est pas fermé, le shell attend la suite (`…`).

```text
> define double_it with n to_do
…   "Twice the number."
…   return n * 2
… end
> double_it(21)
42
> :help double_it
double_it with n — Twice the number.
```

Une erreur est montrée, et la ligne n'est pas gardée :

```text
> show nope
Error at shell, line 1, column 6: unknown variable "nope"
  show nope
       ^
```

| Commande | Effet |
|---|---|
| `:help` | la liste des commandes |
| `:help double_it` | ce que fait une fonction de la session (sa description) |
| `:test "math.parag"` | lance les tests d'un fichier |
| `:launch "shop.parag"` | lance un fichier |
| `:session` | les lignes gardées jusqu'ici |
| `:reset` | tout oublier |
| `:end_it` | quitter le shell (Ctrl+D aussi) |

::: tip Comment ça marche ?
Paragraph est compilé : le shell garde les lignes acceptées et, à chaque nouvelle ligne, recompile et relance tout, en n'affichant que ce qui est nouveau. Pour que les résultats restent les mêmes, le hasard repart toujours du même point, et les réponses déjà données à `ask` sont redonnées. Un programme qui écrit des fichiers les réécrit donc à chaque ligne.
:::

## `pause` : arrêter un programme pour regarder

`pause`, seul sur sa ligne, arrête le programme et ouvre une invite. On y tape le nom d'une variable pour voir sa valeur :

```paragraph
this is class Person with :
  name is text,
close_class

scores = [12, 7, 15]
total = sum of scores
ana has new Person("Ana")
pause
show "done"
```

Pendant l'exécution :

```text
paused at shop.parag, line 8
> total
34
> scores[2]
7
> ana.name
Ana
> :vars
scores = [12, 7, 15]
total = 34
ana = Person(name: "Ana")
> :resume
done
```

| À l'invite | Effet |
|---|---|
| `total`, `show total` | la valeur d'une variable |
| `p.name`, `tab[2]`, `ages["Tom"]` | un champ, un élément, une clé |
| `:vars` | toutes les variables visibles ici |
| `:resume` | reprendre le programme |
| `:end_it` | arrêter le programme |

- dans une fonction, `pause` montre ses paramètres, ses variables et les constantes du programme ;
- si personne ne répond (le programme ne lit pas un clavier), il reprend tout seul ;
- le compilateur rappelle, avec un `hum`, qu'un `pause` est encore là : on l'enlève quand le programme est prêt.

`pause clock` (avec un nom) reste ce qu'il était au chapitre 14 : suspendre un minuteur ou une réaction.

::: tip À retenir
- `paragraph shell` : essayer Paragraph ligne par ligne ; une valeur seule est affichée.
- `:help`, `:help nom`, `:test "f.parag"`, `:launch "f.parag"`, `:session`, `:reset`, `:end_it`.
- `pause` : un point d'arrêt ; on lit `x`, `p.name`, `tab[2]`, `:vars`, puis `:resume`.
:::
