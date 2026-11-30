# La commande paragraph

Installée par `./install.sh` (voir [Installer et lancer](/guide/getting-started)).

## paragraph fichier.parag

**Écriture** : `paragraph fichier.parag` · `paragraph fichier.parag a b`

Vérifie le programme, le compile en programme natif et le lance. Les valeurs après le nom du fichier arrivent dans `$args`. Les erreurs trouvées avant le lancement sont toutes montrées (jusqu'à dix), avec la ligne, la colonne et un `^` sous le problème.

```sh
paragraph shop.parag
```

## paragraph build

**Écriture** : `paragraph build fichier.parag` · `paragraph build fichier.parag --target linux`

Fabrique un programme natif à côté du fichier (et garde l'assembleur dans `fichier.s`). Avec `--target linux`, écrit l'assembleur et le runtime, à assembler sur une machine Linux x86-64.

## paragraph asm

**Écriture** : `paragraph asm fichier.parag`

Affiche l'assembleur x86-64 généré, commenté ligne par ligne.

## paragraph test

**Écriture** : `paragraph test fichier.parag`

Lance les blocs [`test`](/reference/errors#test) du fichier et affiche ceux qui passent (✓) et ceux qui échouent (✗).

## paragraph help

**Écriture** : `paragraph help fichier.parag`

Affiche l'en-tête `bof` du fichier, ses fonctions et leur description.

## paragraph shell

**Écriture** : `paragraph` · `paragraph shell`

Le shell : on tape du Paragraph ligne par ligne, et chaque ligne s'exécute aussitôt ; une valeur seule est affichée. Commandes : `:help`, `:test`, `:launch`, `:session`, `:reset`, `:end_it`.

## pause (un point d'arrêt)

**Écriture** : `pause` (seul, dans le programme)

Arrête le programme à cet endroit et attend des commandes : taper un nom (`x`, `p.name`, `tab[2]`) affiche sa valeur, `:vars` liste les variables, `:resume` continue, `:end_it` termine. Le compilateur rappelle de le retirer quand le programme est prêt.

## paragraph --version

**Écriture** : `paragraph --version`

Affiche la version : `Paragraph 1.6`.
