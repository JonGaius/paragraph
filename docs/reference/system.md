# Le système et les fichiers

Un programme n'a accès à rien par défaut : lire un fichier, aller sur le réseau ou lire une valeur du système demande une permission, écrite dans le programme et vérifiée à nouveau au lancement.

## authorize, unauthorize {#authorize}

**Écriture** : `authorize files, network, system` · `unauthorize files` · dans le `bof` : `authorize files`

Donne une permission : `files` (lire et écrire des fichiers), `network` (`get`), `system` (les valeurs `$`). `unauthorize` la retire pour la suite.

- **Erreurs** : `"read" needs the permission "files": write "authorize files" before (a program has no access to the system by default)`, `unknown permission "disk" (permissions: files, network, system)`.

```paragraph
authorize system
show size of $os > 0
```

```text
true
```

## $args, $today, $now, $os, $NOM

**Écriture** : `$args` · `$today` · `$now` · `$os` · `$HOME`, `$PATH`…

Les valeurs du système : les valeurs données au programme (`array of text`), la date du jour, l'instant présent, le système (`"macos"`, `"linux"`), et une variable d'environnement en majuscules (un texte, vide si elle n'existe pas). Il faut `authorize system`.

- **Erreurs** : `unknown system value "$home" (known: $args, $today, $now, $os, or an environment variable in capitals, like $HOME)`.

```paragraph
authorize system
show $args
show $today is before $today + 1 days
```

```text
[]
true
```

## read, put … in, add … to (un fichier)

**Écriture** : `read f` · `put texte in f` · `add ligne to f`

Lit tout le fichier, remplace son contenu, ajoute une ligne à la fin. Il faut `authorize files`.

```paragraph
authorize files
log has new File("log.txt")
put "start" in log
add "step 1" to log
show read log
```

```text
start
step 1
```

## exists, name of, path of

**Écriture** : `f exists` · `name of f` · `path of f`

Demande si un fichier ou un dossier existe ; donne son nom, son chemin.

```paragraph
authorize files
f has new File("missing.txt")
show f exists
show name of f
```

```text
false
missing.txt
```

## files of, folders of, all files under, folder above

**Écriture** : `files of dossier` · `folders of dossier` · `all files under dossier` · `all folders under dossier` · `folder above f`

Le contenu d'un dossier (un niveau, ou tous les niveaux), et le dossier qui contient un fichier.

```paragraph
authorize files
here has new Folder(".")
show size of files of here
```

```text
0
```

## get

**Écriture** : `page = get "https://…"`

Lit une page web et donne son texte. Il faut `authorize network` ; sans elle, le compilateur refuse le programme :

- **Erreurs** : `"get" needs the permission "network": write "authorize network" before (a program has no access to the system by default)`.

```paragraph
page = get "https://example.com"
```

```text
Error at doc.parag, line 1, column 8: "get" needs the permission "network": write "authorize network" before (a program has no access to the system by default)
```

## use, public

**Écriture** : `use "math.parag"` · `use f, g from "math.parag"` · dans `math.parag` : `public define …`, `public NOM is always …`

Prend ce qu'un autre fichier partage (`public`) : ses fonctions s'appellent `math.f(…)`, ses constantes `math.PI` ; `use f from …` permet d'écrire `f(…)` directement. Les classes et les choix d'un fichier utilisé sont partagés tels quels.

- **Erreurs** : `cannot find "math.parag"`, `"helper" is not public in math.parag: write "public" before it there to share it`, `these files use each other in a loop: a.parag → b.parag → a.parag`.

## launch

**Écriture** : `launch "autre.parag"` · `launch "autre.parag" with a, b`

Lance un autre programme ; `$args` y vaut les valeurs données après `with`.

- **Erreurs** : `cannot find "other.parag" (next to doc.parag)`.

## quit

**Écriture** : `quit` · `quit "message"`

Termine le programme tout de suite, avec un message éventuel.

```paragraph
show "before"
quit
show "never shown"
```

```text
before
```

## ask

**Écriture** : `réponse = ask("Question ?")`

Affiche une question, attend une ligne tapée au clavier, et donne ce texte.

```paragraph
name = ask("Your name? ")
show "Hello {name}"
```

## wait

**Écriture** : `wait 2 seconds` · `wait 500 milliseconds`

Attend une durée. Pendant l'attente, les minuteurs, les réactions et les tâches avancent : voir [Réagir et attendre](/reference/react).

- **Erreurs** : `"wait" needs a duration, like "wait 2 seconds", found an int`.

```paragraph
wait 10 milliseconds
show "after the wait"
```

```text
after the wait
```
