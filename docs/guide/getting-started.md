# Démarrer

## Ce qu'il faut

- **Node 22** ou plus récent.
- **clang**, fourni avec les outils en ligne de commande de Xcode (`xcode-select --install`).
- Un Mac **Intel** (x86-64). Les Mac à puce Apple et Linux demanderont un autre générateur, plus tard.

Aucune dépendance npm n'est nécessaire pour le compilateur.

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
node bin/paragraph.js launch hello.parag

# fabriquer un programme natif ./hello (et garder l'assembleur dans hello.s)
node bin/paragraph.js build hello.parag

# afficher l'assembleur généré
node bin/paragraph.js asm hello.parag

# lister les fonctions d'un fichier, avec leur description
node bin/paragraph.js help hello.parag

# lancer les blocs "test" d'un fichier
node bin/paragraph.js test hello.parag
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
