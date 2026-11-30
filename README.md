<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/public/logo-wordmark-dark.svg">
    <img src="docs/public/logo-wordmark.svg" width="420" alt="Paragraph">
  </picture>
</p>

# Paragraph

**Paragraph** est un langage de programmation qui se lit comme un texte. Son compilateur, écrit en JavaScript (Node 22, sans aucune dépendance), produit de l'assembleur x86-64 pour macOS et Linux, assemblé par `clang` avec un petit runtime en C.

```paragraph
this is class Book with :
  title is text, pages is int,
close_class

library = [new Book("Dune", 412), new Book("The Little Prince", 96)]
for_each book in library: show "{book.title}: {book.pages} pages"
show sum of (each b of library becomes b.pages)
```

## Essayer

```sh
node bin/paragraph.js launch examples/shop.parag     # compiler et lancer
node bin/paragraph.js shell                          # taper Paragraph ligne par ligne
node bin/paragraph.js build f.parag --target linux   # pour Linux x86-64
npm test                                             # les tests (macOS Intel)
npm run test:linux                                   # les mêmes, sous Linux (Docker)
```

## Documentation

- `SPEC.md` : la spécification du langage ;
- `JOURNAL.md` : le journal, version par version ;
- `docs/` : le guide « Apprendre Paragraph » (17 chapitres) et les pages internes du compilateur, avec VitePress (`cd docs && npm install && npm run dev`).
