# Introduction

Paragraph est un langage de programmation pensé pour **se lire comme un texte**. Quelqu'un qui n'a jamais programmé doit comprendre un programme simple en le lisant une fois.

```
bof
  name = "My Library"
end

this is class Book with :
  title is text,
  readonly rating is tinyint = 0,
close_class

dune has new Book(title: "Dune")
show "I am reading {dune.title}"
```

## Les règles d'or

1. **Les mots pour la structure**, les symboles pour calculer et comparer.
2. **Une seule façon correcte** d'écrire chaque chose.
3. **Des erreurs qui parlent** : ligne, colonne, et ce qui était attendu.
4. **Pas de conversion cachée** : `"2" == 2` vaut `false`.
5. **`=` copie une valeur, `has` partage un objet.**
6. **Un verbe modifie, une expression lit** : `sort tab` contre `sorted of tab`.
7. **Protégé par défaut** : rien de dangereux sans l'écrire.

## Le projet

Le projet a trois parties :

| Partie | Rôle | Où |
|---|---|---|
| La spécification | Ce que le langage doit être, à terme | [`SPEC.md`](/language/spec) |
| Le compilateur | Transforme un fichier `.parag` en programme natif | `src/`, `bin/` |
| Cette documentation | Explique comment tout ça fonctionne | `docs/` |

Le compilateur avance version par version : la spécification décrit le langage complet, et chaque version en implémente un morceau de plus. Voir l'[avancement](/guide/roadmap).
