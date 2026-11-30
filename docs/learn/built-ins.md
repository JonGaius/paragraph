# 11. Listes partagées, dates et documents

Paragraph fournit des **objets intégrés**, prêts à l'emploi : des listes partagées (`List`), des ensembles sans doublons (`Set`), des données libres façon JSON (`Document`), des dates, des heures et des durées.

## `List` : une liste partagée

Une `List` se manipule exactement comme un tableau (`add`, `remove`, `sort`, `where`…), mais c'est un **objet** : elle se range avec `has`, et deux noms peuvent désigner la même liste.

```paragraph
library has new List(3, 1)
other has library          #the same list#
add 5 to other
show library
show sorted of library
```

```text
List(3, 1, 5)
List(1, 3, 5)
```

Une liste vide annonce le type de ses éléments avec `of` :

```paragraph
names has new List of text
add "Ana" to names
show names[1]
```

```text
Ana
```

| | Un tableau `[…]` | Une `List` |
|---|---|---|
| se range avec | `=` (copie) | `has` (partage) |
| donnée à une fonction | la fonction reçoit une copie | la fonction reçoit **la même** liste |
| opérations | toutes | toutes |

## `Set` : un ensemble sans doublons

Un `Set` ne garde chaque valeur **qu'une fois**. Il n'a pas de positions : on y ajoute, on retire, on demande s'il contient une valeur, on le parcourt.

```paragraph
tags has new Set("sci-fi", "classic")
add "sci-fi" to tags          #already there: nothing changes#
add ["short", "classic"] to tags
show tags
show tags contains "short"
show size of tags
```

```text
Set("sci-fi", "classic", "short")
true
3
```

`tags[1]`, `sort tags` ou `add x to tags at 1` sont des erreurs : un `Set` n'a ni positions ni ordre choisi. Pour une version triée, `sorted of tags` donne une copie triée.

## Les dates : `Date`

```paragraph
d = new Date(2026, 11, 29)
show d
show d + 3 days
show d - 1 weeks
show d.weekday
```

```text
November 29, 2026
December 2, 2026
November 22, 2026
Sunday
```

- une date se crée avec `new Date(année, mois, jour)` ou `new Date("2026-11-29")` ;
- elle s'affiche en anglais : `November 29, 2026` ;
- une date ne change jamais : `d + 3 days` donne une **nouvelle** date. C'est pourquoi on la range avec `=`, comme un nombre ;
- une date impossible est une erreur : `new Date(2026, 2, 30)` donne `February 2026 has 28 days, there is no day 30`.

### Ajouter des mois

Les mois n'ont pas tous la même longueur. Ajouter un mois suit le **calendrier**, et s'arrête au dernier jour du mois si besoin :

```paragraph
show new Date("2026-01-31") + 1 months
show new Date("2024-01-31") + 1 months
```

```text
February 28, 2026
February 29, 2024
```

### Comparer et mesurer

```paragraph
start = new Date(2026, 11, 29)
end_date = start + 40 days
show days between start and end_date
show months between start and end_date
show start is before end_date
show end_date - start
```

```text
40
1
true
40d
```

| Écriture | Donne |
|---|---|
| `a < b`, `a == b`… | comparer deux dates |
| `a is before b`, `a is after b` | la même chose, en mots |
| `days between a and b` | le nombre de jours de `a` à `b` (aussi `weeks`, `months`, `years`) |
| `b - a` | la durée entre les deux |
| `d.year`, `d.month`, `d.day`, `d.weekday` | les parties de la date |

## Les heures : `Time` et `DateTime`

```paragraph
t = new Time(14, 30)
show t + 45 minutes
show t + 10 hours           #goes past midnight#

dt = new DateTime("2026-11-29 14:30")
show dt + 1 days + 2 hours
show dt.date
show dt.hour
```

```text
15:15
00:30
November 30, 2026 16:30
November 29, 2026
14
```

| Objet | Contient | Création |
|---|---|---|
| `Time` | une heure de la journée | `new Time(14, 30)`, `new Time("14:30:15")` |
| `DateTime` | un jour et une heure | `new DateTime("2026-11-29 14:30")`, `new DateTime(une_date, une_heure)` |

Un `Time` a les champs `hour`, `minute`, `second`. Un `DateTime` a tout ceux d'une date et d'une heure, plus `date` et `time`.

Une `Date` compte des jours entiers : `d + 3 hours` est une erreur, qui propose d'utiliser un `DateTime`.

## Les durées : `Duration`

Un nombre suivi d'une **unité** donne une durée :

```paragraph
break_time = 1 hours + 30 minutes
show break_time
show break_time.minutes
show break_time * 2
show 2 hours > 90 minutes
```

```text
1h 30m
90
3h
true
```

| Unités | `milliseconds`, `seconds`, `minutes`, `hours`, `days`, `weeks`, `months`, `years` (au singulier aussi : `1 hour`) |
|---|---|
| Calculs | `+` et `-` entre durées, `*` par un nombre, et avec une date ou une heure |
| Champs | `break_time.minutes`, `break_time.hours`… : la durée totale dans cette unité |
| Écrite | `new Duration("2h 30m")` (unités `y`, `mo`, `w`, `d`, `h`, `m`, `s`, `ms`) |

## `Document` : des données libres

Un `Document` range des données **sans forme imposée**, sur plusieurs niveaux, comme du JSON. Pas besoin de classe :

```paragraph
user has new Document
user.name = "Ana"
user.age = 30
user.address.city = "Paris"      #the "address" level is created by itself#
user.tags = ["admin", "dev"]
show user
show user.address.city
```

```text
{"name": "Ana", "age": 30, "address": {"city": "Paris"}, "tags": ["admin", "dev"]}
Paris
```

Un `Document` peut contenir des nombres, des textes, `true` / `false`, des listes de ces valeurs, et d'autres documents.

### Lire une valeur : `as`

Paragraph ne sait pas à l'avance ce que contient un champ d'un document. Pour s'en servir dans un calcul, on dit ce qu'on attend avec **`as`** :

```paragraph
user has new Document
user.age = 30
show user.age as int + 1
```

```text
31
```

Si le champ ne contient pas ce qu'on attend, c'est une erreur claire : `this part of the document is a text, not a number`. Un champ qui n'existe pas aussi : `the document has no field "missing"`.

### Lire du JSON

Un texte JSON devient un document avec `as Document`. Le JSON contient beaucoup de guillemets : le texte brut entre backticks est fait pour ça.

```paragraph
book has `{"title": "Dune", "pages": 412, "tags": ["sci-fi"]}` as Document
show book.title
show book.pages as int
show keys of book
```

```text
Dune
412
["title", "pages", "tags"]
```

`keys of doc`, `size of doc` et `doc contains "name"` interrogent un document.

## Convertir : `as`

`as` convertit une valeur dans un autre type, quand c'est possible :

| Écriture | Donne |
|---|---|
| `"42" as int`, `"3.5" as decimal` | un nombre (erreur si le texte n'en est pas un) |
| `3.7 as int` | `3` (la partie entière) |
| `n as text` | le texte de n'importe quelle valeur |
| `"true" as bool`, `"x" as letter` | un booléen, une lettre |
| `"2026-12-25" as Date` | une date (aussi `Time`, `DateTime`, `Duration`) |
| `texte as Document` | lit du JSON |
| `doc.age as int` | une valeur d'un document |

Le calcul peut continuer après une conversion : `"42" as int + 1` vaut `43`. Et `1 + 2 as text` convertit le résultat de l'addition.

::: tip À retenir
- `List` et `Set` se rangent avec `has` : `new List of text`, `new Set(…)`. Un `Set` n'a ni doublons ni positions.
- `Date`, `Time`, `DateTime`, `Duration` se rangent avec `=` : elles ne changent jamais.
- `3 days`, `1 hours + 30 minutes`, `d + 2 months`, `days between a and b`, `a is before b`.
- `Document` pour des données libres ; `as` pour en lire les valeurs, ou pour lire du JSON.
:::

## Essaie

Calcule la date de fin d'un abonnement de 3 mois qui commence le 15 janvier 2026, le jour de la semaine où il se termine, et le nombre de jours qu'il dure.

::: details Solution
```paragraph
start = new Date(2026, 1, 15)
finish = start + 3 months
show finish
show finish.weekday
show days between start and finish
```

```text
April 15, 2026
Wednesday
90
```
:::
