# 13. Le programme et le système

Jusqu'ici, un programme Paragraph vivait dans sa bulle : il calculait et affichait, sans rien toucher autour de lui. Ce chapitre lui ouvre des portes vers les fichiers, les dossiers, le web, les autres programmes. Il les ouvre **une par une, et par écrit**.

## L'en-tête `bof`

`bof` veut dire *Beginning Of File* (« début du fichier »), en miroir de *EOF* (*End Of File*). C'est la carte d'identité du programme, tout en haut du fichier :

```paragraph
bof
  name = "Backup"
  author = "Ana"
  version = "0.1"
  description = "Saves my notes every evening."
  authorize files, system
end

show "Hello"
```

- l'en-tête est facultatif, mais s'il est là, c'est **la toute première instruction** ;
- il connaît `name`, `author`, `version` et `description`, écrits comme des textes simples ;
- il peut donner des permissions avec `authorize`, voir plus bas.

La commande `help` affiche l'en-tête :

```sh
node bin/paragraph.js help backup.parag
```

```text
Backup 0.1 by Ana
Saves my notes every evening.
Asks for: files, system
```

## Les permissions

Par défaut, un programme n'a **aucun accès** au système. Il doit le demander :

| Permission | Donne accès à |
|---|---|
| `files` | lire et écrire des fichiers, parcourir des dossiers |
| `network` | `get`, pour lire une page web |
| `system` | les valeurs `$` : `$HOME`, `$args`, `$today`… |

Sans la permission, le programme ne se lance même pas :

```paragraph
notes has new File("notes.txt")
show read notes
```

```text
Error at doc.parag, line 2, column 6: "read" needs the permission "files": write "authorize files" before (a program has no access to the system by default)
```

`authorize` donne une permission, `unauthorize` la rend quand on n'en a plus besoin. Après `unauthorize`, la porte est vraiment refermée :

```paragraph
authorize system
show $args
unauthorize system
show $args
```

```text
[]
Error at doc.parag, line 4, column 6: the permission "system" is not given here: write "authorize system" before
```

::: tip Pourquoi tant de précautions ?
En lisant le `bof` d'un programme, on sait tout de suite ce qu'il a le droit de faire. Un programme qui ne demande rien ne peut ni effacer un fichier, ni envoyer quoi que ce soit sur le réseau.
:::

## Les valeurs du système : `$`

Ce qui vient de l'extérieur du programme commence par `$`. Il faut `authorize system`.

| Valeur | Type | Ce que c'est |
|---|---|---|
| `$args` | `array of text` | les mots donnés après le nom du fichier au lancement |
| `$today` | `Date` | la date du jour |
| `$now` | `DateTime` | la date et l'heure actuelles |
| `$os` | `text` | le système : `"mac"`, `"linux"` ou `"windows"` |
| `$HOME`, `$USER`… | `text` | une variable d'environnement, écrite en **majuscules** (`""` si elle n'existe pas) |

```paragraph
authorize system
show "Hello {$USER}, today is {$today}"
show "Next week: {$today + 7 days}"
```

Avec `launch`, ce qu'on écrit après le nom du fichier arrive dans `$args` :

```sh
node bin/paragraph.js launch greet.parag Ana Tom
```

```paragraph
authorize system
for_each name in $args: show "Hello {name}!"
```

## Les fichiers

Un fichier est un objet `File`, créé avec son chemin et partagé avec `has`. Il faut `authorize files`.

```paragraph
authorize files

notes has new File("notes.txt")
show notes exists
put "Buy bread" in notes
add "Call Tom" to notes
show read notes
show notes exists
show name of notes
```

```text
false
Buy bread
Call Tom
true
notes.txt
```

| Écriture | Ce qu'elle fait |
|---|---|
| `put "…" in notes` | **remplace** tout le contenu (le fichier est créé s'il n'existe pas) |
| `add "…" to notes` | ajoute le texte **sur une nouvelle ligne**, à la fin |
| `read notes` | donne le contenu, en `text` |
| `notes exists` | vrai si le fichier existe |
| `name of notes` | `"notes.txt"`, le nom sans les dossiers |
| `path of notes` | le chemin tel qu'il a été donné |

Un chemin qui ne commence pas par `/` part du dossier où le programme est lancé. Si les dossiers d'un chemin n'existent pas, `put` et `add` les créent : `put "…" in new File("backup/2026/notes.txt")` crée `backup` puis `backup/2026`.

`put` et `add` acceptent n'importe quelle valeur : un nombre, une date ou une liste sont écrits comme `show` les afficherait.

Lire un fichier qui n'existe pas est une erreur, qu'on peut rattraper avec `try_it` :

```paragraph
authorize files
try_it: show read new File("missing.txt")
if_wrong with problem: show problem
```

```text
cannot read "missing.txt": the file does not exist
```

## Les dossiers : `of`, `under`, `above`

Un dossier est un objet `Folder` :

```paragraph
authorize files

put "1" in new File("photos/2025/beach.jpg")
put "2" in new File("photos/2026/snow.jpg")
put "3" in new File("photos/list.txt")

photos has new Folder("photos")
show files of photos
show folders of photos
show all files under photos

for_each photo in all files under photos: show name of photo
show folder above new File("photos/2025/beach.jpg")
```

```text
["photos/list.txt"]
["photos/2025", "photos/2026"]
["photos/2025/beach.jpg", "photos/2026/snow.jpg", "photos/list.txt"]
beach.jpg
snow.jpg
list.txt
photos/2025
```

| Écriture | Donne |
|---|---|
| `files of d`, `folders of d` | ce que le dossier contient **directement** (un seul niveau) |
| `all files under d`, `all folders under d` | tout, **sous-dossiers compris** |
| `folder above x` | le dossier qui contient `x` |
| `d exists` | vrai si le dossier existe |

Les listes sont triées par nom. Les fichiers cachés (qui commencent par un point, comme `.DS_Store`) sont ignorés.

## Enregistrer des données : Document et JSON

Un `Document` (chapitre 11) s'écrit dans un fichier au format JSON, et se relit avec `as Document` :

```paragraph
authorize files

user has new Document
user.name = "Ana"
user.address.city = "Paris"
user.born = new Date(1990, 5, 17)
put user in new File("user.json")

show read new File("user.json")

back has read new File("user.json") as Document
show back.address.city
show back.born as Date
show all keys under back
```

```text
{"name": "Ana", "address": {"city": "Paris"}, "born": "1990-05-17"}
Paris
May 17, 1990
["name", "address", "address.city", "born"]
```

- une date rangée dans un document s'écrit `"1990-05-17"`, et se relit avec `as Date` ;
- `keys of doc` donne le premier niveau, `all keys under doc` tous les niveaux.

## Le web : `get`

`get` lit une adresse web et donne son contenu en `text`. Il faut `authorize network`.

```paragraph
authorize network

page = get "https://example.com"
show first 15 of page

weather has get "https://api.example.com/weather" as Document
show weather.today.temperature
```

Le réseau peut être capricieux : une adresse qui ne répond pas est une erreur, et `try_it` avec `retry` permet de réessayer.

## Partager du code entre fichiers : `use`

Quand un programme grandit, on range ses fonctions dans plusieurs fichiers. `use` importe ce qu'un autre fichier **partage**, c'est-à-dire ce qui est marqué `public`.

Fichier `math.parag` :

```paragraph
public PI is always 3.14159

public define circle_area with r to_do
  "The area of a circle."
  return PI * square(r)
end

define square with x: return x * x     #pas public : reste dans math.parag#
```

Fichier `main.parag`, dans le même dossier :

```paragraph
use "math.parag"
show math.circle_area(2)
show math.PI

use circle_area from "math.parag"
show circle_area(1)
```

Résultat :

```text
12.56636
3.14159
3.14159
```

- avec `use "math.parag"`, le nom du fichier sert de préfixe : `math.circle_area(…)`, `math.PI` ;
- avec `use circle_area from "math.parag"`, le nom s'utilise directement, sans préfixe ;
- ce qui n'est pas `public` reste invisible : `math.square(3)` donne l'erreur `"square" is not public in math.parag` ;
- les classes et les choix d'un fichier utilisé sont partagés tels quels ;
- les autres instructions de `math.parag` (un `show`, par exemple) **ne s'exécutent pas** : `use` prend ce qu'un fichier partage, il ne le lance pas.

Le chemin est relatif au dossier du fichier qui écrit `use`. Le nom du fichier doit pouvoir servir de nom : `math.parag` ou `my_tools.parag`, pas `my-tools.parag`.

## Lancer un autre programme : `launch`

`launch` **exécute** un autre fichier Paragraph, comme si on l'avait lancé soi-même, puis continue :

```paragraph
show "Let's greet everyone."
launch "greet.parag" with "Ana", "Tom"
show "Done."
```

- ce qui suit `with` arrive dans `$args` du programme lancé (écrit comme un texte) ;
- le programme lancé a **ses propres permissions** : il doit les demander dans son propre `bof` ;
- s'il s'arrête sur une erreur, `launch` donne l'erreur `"greet.parag" stopped with an error`, qu'on peut rattraper avec `try_it` ;
- quand le nom du fichier est écrit tel quel (`launch "greet.parag"`), l'autre programme est **compilé en même temps** et rangé dans le premier : le programme fabriqué par `build` n'a besoin de rien d'autre. Si le nom est calculé (`launch name_of_file`), le lancement passe par la commande `paragraph`, et il faut Node.

## S'arrêter : `quit`

`quit` termine le programme tout de suite, proprement, avec un message facultatif. Il marche partout, même au fond d'une fonction :

```paragraph
define check_age with age to_do
  if age < 0: quit "an age cannot be negative"
  return age
end
show check_age(20)
show check_age(-3)
show "never shown"
```

```text
20
an age cannot be negative
```

::: tip À retenir
- `bof … end` en tête de fichier : `name`, `author`, `version`, `description`, `authorize`.
- Rien n'est permis par défaut : `authorize files`, `network`, `system` ; `unauthorize` pour rendre.
- `$args`, `$today`, `$now`, `$os`, `$HOME`.
- `new File(…)`, `put … in`, `add … to`, `read`, `exists`, `name of`.
- `new Folder(…)`, `files of`, `all files under`, `folder above`.
- `use "math.parag"` et `public` ; `launch "x.parag" with …` ; `quit`.
:::

## Essaie

Écris un programme qui enregistre trois courses dans `shopping.txt` (une par ligne), puis relit le fichier et affiche le nombre de lignes.

::: details Solution
```paragraph
authorize files

list has new File("shopping.txt")
put "bread" in list
add "milk" to list
add "apples" to list

lines = split read list by "{newline}"
show "{size of lines} things to buy"
```

```text
3 things to buy
```
:::
