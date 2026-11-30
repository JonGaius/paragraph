# Vous venez d'un autre langage ?

Si vous programmez déjà en Python, en JavaScript, en Java ou en C#, vous lirez Paragraph très vite : on y retrouve des variables, des conditions, des boucles, des fonctions, des classes. Ces pages vont droit aux **différences**, avec pour chaque idée l'écriture que vous connaissez et celle de Paragraph.

| Vous venez de | Page |
|---|---|
| Python | [Paragraph pour les développeurs Python](/from/python) |
| JavaScript, TypeScript | [Paragraph pour les développeurs JavaScript](/from/javascript) |
| Java, C# | [Paragraph pour les développeurs Java et C#](/from/java) |

## Les dix différences à connaître

**1. Des mots pour la structure.** Les blocs s'écrivent `do … end`, ou `:` suivi d'une seule instruction sur la même ligne. Pas d'accolades, et l'indentation n'a pas de sens pour le compilateur (elle reste conseillée).

```paragraph
age = 20
if age >= 18 do
  show "adult"
else do
  show "minor"
end
if age > 100: show "wow"
```

```text
adult
```

**2. Une ligne, une instruction.** Pas de `;` en fin de ligne. Le `;` sert seulement à mettre deux petites instructions sur une ligne.

**3. Les positions commencent à 1.** Le premier élément d'une liste est `t[1]`, la première lettre d'un texte est `s[1]`.

```paragraph
fruits = ["apple", "pear", "kiwi"]
show fruits[1]
show fruits[2 to 3]
```

```text
apple
["pear", "kiwi"]
```

**4. `=` copie, `has` partage.** `=` copie toujours une valeur, y compris une liste : les deux variables restent indépendantes. Un objet (une instance de classe, une `List`, un `Document`…) se partage avec `has`.

```paragraph
a = [1, 2, 3]
b = a
add 4 to b
show a
show b
```

```text
[1, 2, 3]
[1, 2, 3, 4]
```

**5. Des types fixés, sans conversion cachée.** Une variable prend le type de sa première valeur, et le garde. `"2" == 2` n'est pas `false` : c'est une erreur, signalée avant de lancer le programme.

```paragraph
show "2" == 2
```

```text
Error at doc.parag, line 1, column 10: cannot compare a text with an int
```

**6. Des mots plutôt que des méthodes.** Ce qui est `len(t)`, `t.length` ou `t.size()` ailleurs s'écrit `size of t`. De même `sum of`, `sorted of`, `first of`, `upper of`… Les verbes modifient (`add x to t`, `sort t`), les expressions lisent (`sorted of t`).

```paragraph
scores = [12, 7, 15, 9]
show size of scores
show sum of scores
show sorted of scores
show all of scores where it > 10
show each s of scores becomes s * 2
```

```text
4
43
[7, 9, 12, 15]
[12, 15]
[24, 14, 30, 18]
```

**7. Une fonction ne voit que ses paramètres, ses variables et les constantes.** Pas de variable globale cachée : une fonction qui doit changer une variable du programme la reçoit avec `&`. Les paramètres n'ont pas de type écrit : chaque façon d'appeler la fonction est vérifiée à part.

**8. `nothing` se vérifie.** Il n'y a pas de `null` partout : une variable qui peut ne rien contenir le dit (`can be int or nothing`), et le compilateur exige qu'on la vérifie avant de s'en servir.

**9. Rien de dangereux sans l'écrire.** Lire un fichier, aller sur le réseau ou lire `$HOME` demande une permission (`authorize files`, `authorize network`, `authorize system`). Les entiers qui débordent sont une erreur, pas un résultat faux.

**10. Compilé en programme natif.** `paragraph shop.parag` vérifie tout le programme, l'écrit en assembleur x86-64, le compile et le lance. Les erreurs arrivent donc avant l'exécution, toutes à la fois (jusqu'à dix).

La suite, pas à pas, est dans le [guide](/learn/).
