---
layout: home

hero:
  name: Paragraph
  text: Un langage qui se lit comme un livre
  tagline: "Compilé en programme natif x86-64. Des erreurs qui parlent. Rien de caché. Version 1.7."
  image:
    light: /logo.svg
    dark: /logo-dark.svg
    alt: Paragraph
  actions:
    - theme: brand
      text: Démarrer
      link: /guide/getting-started
    - theme: alt
      text: Apprendre pas à pas
      link: /learn/
    - theme: alt
      text: Vous venez d'un autre langage ?
      link: /from/

features:
  - title: Guide
    details: "Installer Paragraph, écrire un premier programme, puis apprendre le langage en 18 chapitres, chaque exemple vérifié."
    link: /learn/
    linkText: Lire le guide
  - title: Référence
    details: "Une fiche par mot du langage et de la bibliothèque : écriture, ce que ça fait, ce que ça donne, erreurs, exemple."
    link: /reference/
    linkText: Ouvrir la référence
  - title: Notes techniques
    details: "Comment marche le compilateur : lexer, parser, vérificateur, générateur d'assembleur, runtime, bootstrap."
    link: /internals/architecture
    linkText: Voir les notes
  - title: Contribuer
    details: "Signaler un problème, proposer une idée, corriger une page. Le journal des versions et le logo."
    link: /contribute/
    linkText: Participer
---

```paragraph
this is class Book with :
  title is text,
  pages is int = 0
close_class

library = [new Book("Dune", pages: 412), new Book("Emma", pages: 474)]
for_each b in sorted of library by pages: show "{b.title}: {b.pages} pages"
```
