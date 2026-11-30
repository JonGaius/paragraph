# Démarrer

## Ce qu'il faut

- **Node 22** ou plus récent.
- **clang**, fourni avec les outils en ligne de commande de Xcode (`xcode-select --install`).
- Un Mac **Intel** (x86-64) ou **Linux x86-64**. Les Mac à puce Apple demanderont un autre générateur, plus tard.

Aucune dépendance npm n'est nécessaire pour le compilateur.

## Installer la commande `paragraph`

```sh
git clone https://github.com/JonGaius/paragraph.git
cd paragraph
./install.sh
```

L'installateur vérifie Node et clang, puis place la commande `paragraph` dans `/usr/local/bin` (ou `~/.local/bin`, en disant quoi ajouter au `PATH`). Ensuite, depuis n'importe quel dossier :

```sh
paragraph hello.parag          # compiler et lancer
paragraph                      # le shell
paragraph --version
```

Pour l'enlever : `./install.sh --uninstall`. Autre possibilité, avec npm : `npm install -g .` dans le dossier.

## Écrire un premier programme

Fichier `hello.parag` :

```
show 2 + 3 * 4
show (2 + 3) * 4
show -7 / 2
```

## Les commandes

Depuis le dossier `paragraph/` :

```sh
# compiler et lancer
paragraph hello.parag

# fabriquer un programme natif ./hello (et garder l'assembleur dans hello.s)
paragraph build hello.parag

# afficher l'assembleur généré
paragraph asm hello.parag

# lister les fonctions d'un fichier, avec leur description
paragraph help hello.parag

# lancer les blocs "test" d'un fichier
paragraph test hello.parag
```

Les avertissements du compilateur (par exemple une fonction jamais utilisée) s'affichent en jaune, précédés de `hum:`.

Sortie de `launch` :

```text
14
20
-3.5
```

## Lancer les tests

```sh
npm test
```

## Lancer cette documentation

```sh
cd docs
npm install     # la première fois seulement
npm run dev
```
