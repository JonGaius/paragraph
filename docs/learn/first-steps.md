# 1. Premiers pas

## Afficher quelque chose : `show`

`show` affiche une valeur, puis passe à la ligne.

```paragraph
show "Hello!"
show 42
show 2 + 3
```

```text
Hello!
42
5
```

Le texte s'écrit entre guillemets doubles `"…"`. Les nombres et les calculs s'écrivent tels quels.

## Une ligne = une instruction

Chaque ligne fait **une** chose. Pas besoin de `;` à la fin.

```paragraph
show "first"
show "second"
```

Pour mettre plusieurs petites instructions sur une même ligne, sépare-les par `;`. À utiliser avec modération :

```paragraph
show 1; show 2; show 3
```

Les lignes vides sont ignorées : utilise-les pour aérer ton programme.

## Les commentaires : `#…#`

Un commentaire est un texte pour les humains : Paragraph l'ignore. Il commence et finit par `#`.

```paragraph
#this program greets the user#
show "Hello!"

show 2 + 3   #a comment can also follow an instruction#

#
A comment can also
take several lines.
#
```

Pour parler du signe `#` dans un commentaire, mets-le entre guillemets : `# the "#" sign #` reste un seul commentaire (un texte entre guillemets, sur une ligne, est sauté en entier).

::: warning Attention
Un commentaire doit être **fermé** par un second `#`. Si tu oublies le `#` de fin, tout le reste du fichier devient un commentaire, et Paragraph te le signale :

```text
Error at hello.parag, line 3, column 1: unclosed comment, opened at line 3: a comment ends with another "#"
```
:::

## Lire un message d'erreur

Quand quelque chose ne va pas, Paragraph s'arrête et explique :

```paragraph
show 2 +
```

```text
Error at hello.parag, line 1, column 9: expected a value after "+"
  show 2 +
          ^
```

Un message d'erreur a toujours trois parties :

1. **où** : le fichier, la ligne et la colonne ;
2. **quoi** : ce qui ne va pas, ou ce qui était attendu ;
3. **la ligne fautive**, avec un `^` sous l'endroit exact.

### Avant ou pendant l'exécution

Paragraph lit **tout** ton programme avant de le lancer. La plupart des erreurs sont trouvées à ce moment-là : faute de frappe, variable inconnue, texte ajouté à un nombre… Dans ce cas, **rien ne s'exécute**, même pas les lignes correctes du début.

D'autres erreurs ne peuvent être vues qu'**en lançant** le programme, par exemple une division par zéro dont le diviseur est calculé. Les lignes d'avant ont alors déjà été exécutées. Le message a la même forme :

```text
Error at hello.parag, line 4, column 12: cannot divide by zero
```

::: tip À retenir
- `show` affiche une valeur et passe à la ligne.
- Une ligne = une instruction ; `;` en sépare plusieurs sur une ligne.
- `#…#` est un commentaire.
- Un message d'erreur donne toujours la ligne et la colonne.
:::

## Essaie

Écris un programme qui affiche ton prénom, puis le résultat de `7 * 6`, avec un commentaire qui explique ce qu'il fait.

::: details Solution
```paragraph
#shows my name, then a calculation#
show "Ana"
show 7 * 6
```

```text
Ana
42
```
:::
