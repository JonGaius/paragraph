# 14. Réagir et attendre

Jusqu'ici, un programme se lisait de haut en bas, une ligne après l'autre. Ce chapitre ajoute deux façons de faire les choses **plus tard** :

- **réagir** : lancer une action chaque fois qu'une valeur change (`when … changes`) ;
- **répéter dans le temps** : lancer une action toutes les secondes, par exemple (`every`).

Il montre aussi `unsafe`, pour retirer certaines protections quand on sait ce qu'on fait.

## Réagir à un changement : `when … changes`

```paragraph
score = 0
best = 0

when score changes do
  show "score: {score}"
  if score > best: best = score
end

score = 10
score = 10
score = 25
show "best: {best}"
```

```text
score: 10
score: 25
best: 25
```

Le bloc de `when` est rangé, puis lancé **juste après** chaque changement de `score`. Ranger la même valeur (`score = 10` deux fois) ne compte pas comme un changement.

Une variable change quand :

- elle reçoit une nouvelle valeur (`=`, `round`, `swap`, `convert`…) ;
- une fonction la modifie avec `&` ;
- pour une liste ou un dictionnaire, quand on le modifie (`add`, `remove`, `sort`…, ou `grid[2][1] = 5`) ;
- pour un objet, quand un de ses champs change (`ana.score = 5`, ou `my score = …` dans une de ses fonctions), même à travers une autre variable qui le partage.

```paragraph
this is class Player with :
  name is text, score is int = 0,
  define win: my score = my score + 1
close_class

ana has new Player("Ana")
when ana changes: show "{ana.name} now has {ana.score}"
ana.score = 5
ana.win()
```

```text
Ana now has 5
Ana now has 6
```

```paragraph
cart is array of text = []
when cart changes: show "cart has {size of cart} item(s)"
add "apple" to cart
add "pear" to cart
remove "apple" from cart
```

```text
cart has 1 item(s)
cart has 2 item(s)
cart has 1 item(s)
```

Quelques règles :

- `when` s'écrit dans le programme principal, pas dans une fonction, et la variable doit déjà avoir une valeur ;
- le bloc voit les variables du programme, comme un bloc `if` ;
- une réaction ne se réveille pas elle-même : si elle change sa propre variable, elle n'est pas relancée.

## Répéter dans le temps : `every`

```paragraph
seconds_left = 3

clock has every 1 seconds do
  seconds_left = seconds_left - 1
  show seconds_left
  if seconds_left == 0: stop clock
end

show "Countdown!"
```

```text
Countdown!
2
1
0
```

`every` crée un **minuteur**, gardé avec `has` pour pouvoir l'arrêter. Remarque l'ordre : `Countdown!` s'affiche **d'abord**.

::: tip Quand un minuteur tourne-t-il ?
Paragraph fait une seule chose à la fois : un minuteur n'interrompt jamais une ligne en cours. Il tourne quand le programme **attend** (`wait`, `wait until`) et, une fois la dernière ligne passée, le programme continue de faire tourner ses minuteurs jusqu'à ce qu'ils soient tous arrêtés.
:::

Un minuteur sans nom ne peut pas être arrêté : le programme ne finirait jamais. Le compilateur prévient :

```text
hum: the timer at line 1 has no name, so nothing can stop it: the program will never end (keep it with "clock has every …", then "stop clock")
```

## `pause`, `resume`, `stop`

Ces trois mots marchent sur un minuteur et sur une réaction (gardée avec `has`) :

| Écriture | Effet |
|---|---|
| `pause clock` | suspend, sans rien perdre |
| `resume clock` | reprend là où ça en était |
| `stop clock` | arrête pour toujours |

```paragraph
count = 0
watcher has when count changes: show "count is now {count}"
count = 1
pause watcher
count = 2
resume watcher
count = 3
show watcher
```

```text
count is now 1
count is now 3
Reaction(active)
```

## Attendre une condition : `wait until`

`wait until` attend qu'une condition devienne vraie, en laissant tourner les minuteurs :

```paragraph
downloaded = 0
download has every 100 milliseconds do
  downloaded = downloaded + 25
  show "{downloaded}%"
  if downloaded == 100: stop download
end

show "Downloading…"
wait until downloaded == 100
show "Done!"
```

```text
Downloading…
25%
50%
75%
100%
Done!
```

Si aucun minuteur ne tourne, rien ne pourra rendre la condition vraie : c'est une erreur, plutôt qu'un programme bloqué pour toujours.

```paragraph
done = false
wait until done
```

```text
Error at doc.parag, line 2, column 1: the condition is false and no timer or task is running: it can never become true
```

Une erreur dans un minuteur arrive à l'endroit où le programme attendait : un `try_it` autour du `wait` la rattrape.

## Des tâches qui avancent ensemble : `in_background`

`in_background` lance une action comme une **tâche** : elle avance en même temps que le programme. `wait for` attend qu'elle soit finie et donne son résultat.

```paragraph
slow has in_background to_do
  show "slow: start"
  wait 120 milliseconds
  show "slow: end"
  return 42
end
fast has in_background to_do
  show "fast: start"
  wait 20 milliseconds
  show "fast: end"
  return "ok"
end

show "main: tasks made"
r = wait for fast
show "fast gave {r}"
show slow is done
n = wait for slow
show "slow gave {n}"
```

```text
main: tasks made
slow: start
fast: start
fast: end
fast gave ok
false
slow: end
slow gave 42
```

Les tâches **avancent à tour de rôle** : une tâche travaille jusqu'à ce qu'elle attende (`wait`, `wait until`, `wait for`), puis une autre continue. Elles démarrent dès que le programme attend, et le programme ne se termine pas tant qu'il en reste une.

| Écriture | Effet |
|---|---|
| `t has in_background to_do … end` | lance une tâche |
| `r = wait for t` | attend la fin de `t` et donne ce que son action rend (`wait for t` seul, si elle ne rend rien) |
| `t is done` | vrai si `t` est finie |
| `pause t`, `resume t`, `stop t` | suspendre, reprendre, arrêter |

Une fonction peut lancer des tâches. Comme toute action, une tâche garde une **copie** des variables qu'elle lit ; une `List` ou un objet est partagé : plusieurs tâches peuvent y ajouter des choses.

```paragraph
define fetch with n, results to_do
  return in_background to_do
    wait 5 milliseconds
    add n * 10 to results
    return n * 10
  end
end

results has new List of int
t1 has fetch(1, results)
t2 has fetch(2, results)
show (wait for t1) + (wait for t2)
show sorted of results
```

```text
30
List(10, 20)
```

::: tip Pourquoi « à tour de rôle » ?
Comme une tâche ne s'arrête que là où elle attend, deux tâches ne changent jamais la même chose au même instant : pas besoin de verrou. Une tâche qui calcule longtemps sans jamais attendre fait attendre les autres.
:::

## Retirer les protections : `unsafe`

Paragraph protège par défaut : un nombre qui ne tient pas dans son type est une erreur. Dans un bloc `unsafe`, quelques protections sont retirées, **par écrit** :

```paragraph
unsafe do
  small is tinyint = 127
  small = small + 1
  show small
  byte is unsigned tinyint = 255
  byte = byte + 2
  show byte
end
```

```text
-128
1
```

| Dans `unsafe` | Effet |
|---|---|
| un entier qui dépasse sa taille | il « fait le tour » au lieu de donner une erreur, comme en C |
| `@x` sur n'importe quelle variable | l'adresse où vit la variable |
| `@x + 8`, `@x - 8` | calculer sur les adresses |

Hors de `unsafe`, rien ne change : les mêmes lignes donneraient une erreur claire.

## Des erreurs qui aident

Quand un nom est presque juste, Paragraph propose le bon :

```paragraph
total = 10
show totl + 1
```

```text
Error at doc.parag, line 2, column 6: unknown variable "totl" (did you mean "total"?)
```

::: tip À retenir
- `when x changes do … end` : réagir à chaque changement de `x`.
- `clock has every 1 seconds do … end` : un minuteur, avec `pause`, `resume`, `stop`.
- Les minuteurs tournent pendant `wait` et `wait until`, et après la dernière ligne.
- `unsafe do … end` : les entiers font le tour, `@` marche sur toutes les variables.
- `t has in_background to_do … end`, `wait for t`, `t is done` : des tâches qui avancent à tour de rôle.
:::

## Essaie

Écris un minuteur qui affiche `tick 1`, `tick 2`, `tick 3` toutes les 50 millisecondes, puis s'arrête. Après lui, le programme affiche `finished`.

::: details Solution
```paragraph
ticks = 0
clock has every 50 milliseconds do
  ticks = ticks + 1
  show "tick {ticks}"
  if ticks == 3: stop clock
end
wait until ticks == 3
show "finished"
```

```text
tick 1
tick 2
tick 3
finished
```
:::
