# Coloration du code

Le code Paragraph est coloré **selon le rôle de chaque mot**, dans cette doc comme dans VS Code. Bascule entre thème clair et sombre (en haut à droite) pour voir les deux versions de la palette.

```paragraph
bof
  name = "Colors"
  authorize files
end

#a comment, discreet#
MAX is always 100

this is class Book can Printable with :
  title is text,
  readonly rating is tinyint = 0,

  define describe to_do
    "A short description."
    return "{my title} ({my rating}/5){newline}"
  end
close_class

books has new List()
add new Book(title: "Dune") to books

for_each b in books do
  if b.rating > 3 do
    show b.describe()
  but if b.rating == 0 do
    hum "not rated yet: {b.title}"
  else do
    oops "rating too low"
  end
end

best = top 3 of books by rating
show size of best
safe_value = safe pick 9 of books
show $HOME
increment(&score)
same = @a == @b?

unsafe do
  show 2 ^ 10
end
```

## La légende

| Rôle | Exemples | Couleur |
|---|---|---|
| Structure | `if`, `do`, `end`, `for_each`, `while`, `of`, `and` | Violet |
| Définitions | `define`, `to_do`, `return`, `this is class`, `close_class`, `bof` | Violet gras |
| Types et liens | `is`, `has`, `always`, `new`, `int`, `text`, `readonly` | Bleu |
| Actions | `show`, `add`, `remove`, `sort`, `launch`, `wait` | Orange |
| Bibliothèque | `first`, `top`, `size`, `upper`, `random` | Cyan |
| Noms de classes | `Book`, `List`, `Printable` | Jaune |
| Texte | `"hello"` | Vert |
| Interpolation et caractères spéciaux | `{my title}`, `{newline}` | Turquoise |
| Nombres et valeurs | `42`, `20%`, `true`, `nothing`, `MAX` | Rose |
| Commentaires | `#…#` | Gris italique |
| Avertissement | `hum` | Jaune gras |
| Erreurs | `oops`, `check`, `try_it`, `safe` | Rouge |
| Danger | `unsafe`, `authorize` | Rouge gras souligné |
| Système et références | `$HOME`, `&score`, `@a` | Magenta |
| Objet courant | `my` | Bleu italique |

## Comment c'est fait

Une seule source pour tout :

| Fichier | Rôle |
|---|---|
| `editors/paragraph.tmLanguage.json` | La **grammaire** : quelle expression régulière reconnaît quel rôle |
| `editors/colors.json` | La **palette** : une couleur claire et une sombre par rôle |
| `editors/themes.mjs` | Ajoute la palette à un thème existant |
| `editors/build-vscode.mjs` | Génère l'extension VS Code à partir des deux fichiers |

Le format de grammaire est celui de **TextMate**, compris par VS Code, par Shiki (le moteur de coloration de VitePress) et par la plupart des éditeurs.

## Dans VS Code

L'extension se trouve dans `editors/vscode/`. Elle apporte :

- la coloration des fichiers `.parag`, avec n'importe quel thème ;
- deux thèmes complets, **Paragraph Dark** et **Paragraph Light** ;
- la fermeture automatique des parenthèses et des guillemets ;
- `Cmd + /` pour commenter avec `#…#` ;
- le pliage des blocs `do … end` et `with : … close_class`.

Après une modification de la grammaire ou de la palette :

```sh
cd docs
npm run vscode
```

puis, dans VS Code : **Developer: Reload Window**.
