# Réagir et attendre

Paragraph fait une seule chose à la fois : les minuteurs, les réactions et les tâches avancent **à tour de rôle**, quand le programme attend (`wait`, `wait until`, `wait for`, ou à la fin du programme).

## when … changes

**Écriture** : `when x changes do` … `end` · `r has when x changes do … end`

Une réaction : son bloc s'exécute après chaque vrai changement de la variable (ou d'un champ, d'un élément). Elle s'écrit dans le programme principal.

- **Erreurs** : `unknown variable "y": give it a value before watching it`, `"when" is written in the main program, not inside a function or an action`.

```paragraph
count = 0
when count changes do
  show "count is now {count}"
end
count = 1
count = 2
```

```text
count is now 1
count is now 2
```

## every

**Écriture** : `clock has every 1 seconds do` … `end`

Un minuteur : son bloc s'exécute à intervalle régulier, pendant que le programme attend. Un minuteur sans nom ne peut pas être arrêté (un avertissement le rappelle).

- **Erreurs** : `"every" needs a duration, like "every 1 seconds", found an int`.

```paragraph
ticks = 0
clock has every 10 milliseconds do
  ticks = ticks + 1
end
wait until ticks >= 3
stop clock
show ticks
```

```text
3
```

## pause, resume, stop

**Écriture** : `pause x` · `resume x` · `stop x`

Suspend, reprend ou arrête un minuteur, une réaction ou une tâche.

- **Erreurs** : `"stop" works on a timer ("every"), a reaction ("when") or a task ("in_background"), found an int`.

```paragraph
n = 0
watch has when n changes do
  show "seen {n}"
end
n = 1
pause watch
n = 2
resume watch
n = 3
```

```text
seen 1
seen 3
```

## wait until

**Écriture** : `wait until condition`

Attend que la condition devienne vraie, en laissant avancer les minuteurs et les tâches.

```paragraph
done_count = 0
worker has every 5 milliseconds do
  done_count = done_count + 1
end
wait until done_count == 2
stop worker
show "done"
```

```text
done
```

## in_background

**Écriture** : `t has in_background to_do` … `end`

Lance une tâche : elle avance à tour de rôle avec le programme, chaque fois que l'un d'eux attend. Elle garde une copie des variables qu'elle lit ; une `List` ou un objet est partagé.

- **Erreurs** : `"in_background" runs an action (made with to_do), found an int`, `the action of a task takes no value: write "in_background to_do … end"`.

```paragraph
slow has in_background to_do
  wait 30 milliseconds
  return 42
end
show "main goes on"
show wait for slow
```

```text
main goes on
42
```

## wait for, is done

**Écriture** : `r = wait for t` · `wait for t` · `t is done`

`wait for` attend la fin d'une tâche et donne ce que son action rend ; `is done` dit si elle est finie.

- **Erreurs** : `this task gives no value: write "wait for t" alone, on its own line`.

```paragraph
job has in_background to_do
  wait 10 milliseconds
end
show job is done
wait for job
show job is done
```

```text
false
true
```

## unsafe {#unsafe}

**Écriture** : `unsafe do` … `end`

Retire des protections dans un bloc : les entiers font le tour au lieu d'être une erreur, et `@` donne aussi l'adresse d'une variable. Une variable créée dans `unsafe` n'existe que dans ce bloc.

```paragraph
small is tinyint = 127
unsafe do
  small = small + 1
end
show small
```

```text
-128
```
