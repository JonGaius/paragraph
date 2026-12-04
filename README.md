<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/public/logo-wordmark-dark.svg">
    <img src="docs/public/logo-wordmark.svg" width="420" alt="Paragraph">
  </picture>
</p>

# Paragraph

[![tests](https://github.com/JonGaius/paragraph/actions/workflows/tests.yml/badge.svg)](https://github.com/JonGaius/paragraph/actions/workflows/tests.yml)

**Paragraph** est un langage de programmation qui se lit comme un texte. Son compilateur, écrit en JavaScript (Node 22, sans aucune dépendance), produit de l'assembleur x86-64 pour macOS et Linux, assemblé par `clang` avec un petit runtime en C. Il existe aussi un compilateur écrit en Paragraph (`bootstrap/`), qui **se compile lui-même** : compilé par lui-même, il écrit exactement le même assembleur.

```paragraph
this is class Book with :
  title is text, pages is int,
close_class

library = [new Book("Dune", 412), new Book("The Little Prince", 96)]
for_each book in library: show "{book.title}: {book.pages} pages"
show sum of (each b of library becomes b.pages)
```

## Installer

```sh
git clone https://github.com/JonGaius/paragraph.git
cd paragraph
./install.sh          # la commande "paragraph" (Node 22 et clang nécessaires)
```

## Essayer

```sh
paragraph examples/shop.parag                # compiler et lancer
paragraph                                    # le shell : Paragraph ligne par ligne
paragraph build f.parag --target linux       # pour Linux x86-64
npm test                                     # les tests (macOS Intel)
npm run test:linux                           # les mêmes, sous Linux (Docker)
bin/paragraph-native examples/shop.parag     # le compilateur écrit en Paragraph, sans Node
```

## Documentation

- `SPEC.md` : la spécification du langage ;
- `JOURNAL.md` : le journal, version par version ;
- `docs/` : le guide « Apprendre Paragraph » (17 chapitres) et les pages internes du compilateur, avec VitePress (`cd docs && npm install && npm run dev`).

## Contribuer

Les contributions sont bienvenues : voir [CONTRIBUTING.md](CONTRIBUTING.md). Paragraph est sous licence [MIT](LICENSE).
