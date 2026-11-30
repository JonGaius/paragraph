# Objets intégrés

## List

**Écriture** : `l has new List(1, 2)` · `l has new List of text`

Une liste **partagée** (avec `has`) : toutes les opérations des [tableaux](/reference/arrays) marchent. Deux noms qui partagent une `List` voient les mêmes changements.

- **Erreurs** : `an empty List needs the type of its items: write "l has new List of int"`, `a List of int is an object: share it with "has", like "l has …"`.

```paragraph
a has new List(1, 2)
b has a
add 3 to b
show a
show size of a
```

```text
List(1, 2, 3)
3
```

## Set

**Écriture** : `s has new Set("a", "b")` · `s has new Set of int`

Un ensemble partagé, sans doublons et sans positions.

- **Erreurs** : `a Set has no positions: use "contains", or go through it with "for_each"`.

```paragraph
tags has new Set("red", "blue", "red")
add "green" to tags
show size of tags
show tags contains "blue"
```

```text
3
true
```

## Document

**Écriture** : `doc has new Document` · `` doc has `{"a": 1}` as Document `` · `doc.a.b = valeur` · `doc.a as int`

Des données libres, comme du JSON : des niveaux qui se créent seuls, des nombres, des textes, des listes. Une valeur lue se convertit avec `as`.

- **Erreurs** : `"+" cannot be used with a Document: convert it first, like "… as int" or "… as text"`.

```paragraph
doc has `{"name": "Ana", "skills": ["go", "sql"]}` as Document
doc.city = "Lyon"
show doc.name as text
show keys of doc
show doc contains "city"
```

```text
Ana
["name", "skills", "city"]
true
```

## Date, Time, DateTime

**Écriture** : `new Date(2026, 12, 24)` · `new Date("2026-12-24")` · `new Time(14, 30)` · `new DateTime("2026-12-24 14:30")` · `d.year`, `d.month`, `d.day`, `d.weekday`, `t.hour`, `dt.date`

Des dates et des heures, avec leurs parties, et des calculs avec les durées.

- **Erreurs** : `"new Date" is written new Date(2026, 11, 29) or new Date("2026-11-29")`, `a Date has no field "hour" (fields: year, month, day, weekday)`.

```paragraph
d = new Date(2026, 12, 24)
show d
show d.weekday
show d + 3 days
t = new Time(14, 30)
show t.hour
```

```text
December 24, 2026
Thursday
December 27, 2026
14
```

## Duration et les unités

**Écriture** : `3 days`, `2 hours + 30 minutes`, `90 seconds` · `new Duration("2h 30m")` · `durée.minutes`

Une durée : `milliseconds`, `seconds`, `minutes`, `hours`, `days`, `weeks`, `months`, `years` (au singulier aussi).

```paragraph
break_time = 2 hours + 30 minutes
show break_time.minutes
show break_time > 1 hours
```

```text
150
true
```

## between, is before, is after

**Écriture** : `days between a and b` · `a is before b` · `a is after b`

Mesure l'écart entre deux dates (en `days`, `weeks`, `months`, `years`, ou `hours`… entre deux `DateTime`), et compare en mots.

- **Erreurs** : `a Date counts whole days: "hours between" needs DateTimes`.

```paragraph
a = new Date(2026, 1, 1)
b = new Date(2026, 3, 1)
show days between a and b
show a is before b
```

```text
59
true
```

## File, Folder

**Écriture** : `f has new File("notes.txt")` · `d has new Folder("docs")`

Un fichier ou un dossier sur le disque. Lire et écrire demandent la permission `files` : voir [Le système et les fichiers](/reference/system).

- **Erreurs** : `"new File" takes the path of the file, like new File("notes.txt")`.

```paragraph
bof
  authorize files
end
notes has new File("notes.txt")
put "first line" in notes
add "second line" to notes
show read notes
show name of notes
```

```text
first line
second line
notes.txt
```
