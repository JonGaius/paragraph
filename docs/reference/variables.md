# Variables

## = (ranger une valeur)

**Écriture** : `nom = valeur`

Range une valeur dans une variable. La première valeur fixe le type de la variable. `=` **copie** : après `b = a`, changer `b` ne change pas `a`, même pour une liste. Une variable créée dans un bloc n'existe que dans ce bloc, sauf si tous les cas d'un `if … else` lui donnent une valeur.

- **Erreurs** : `"x" is int (from its first value, line 1), it cannot receive a text`, `a Book is an object: share it with "has", like "b has …"`.

```paragraph
a = [1, 2]
b = a
add 3 to b
show a
show b
```

```text
[1, 2]
[1, 2, 3]
```

## is (déclarer)

**Écriture** : `nom is type` · `nom is type = valeur` · `a is int, b is text = "hi"`

Annonce le type d'une variable, avec ou sans valeur. Utile pour une liste vide (`names is array of text = []`) ou pour un type plus large que la première valeur.

- **Erreurs** : `"x" has no value yet (declared at line 1)`, `unknown type "Car": no class, ability or choice has this name`.

```paragraph
total is decimal = 0
names is array of text = []
add "Ana" to names
show total
show names
```

```text
0
["Ana"]
```

## is always

**Écriture** : `NOM is always valeur`

Une constante : sa valeur ne change jamais. Les constantes se lisent depuis les fonctions. Une constante faite d'un pourcentage s'utilise comme lui (`price + TAX`).

- **Erreurs** : `"PI" is a constant ("always", line 1), it cannot change`.

```paragraph
PI is always 3.14159
TAX is always 20%
define area with r: return PI * r ^ 2
show area(2)
show 50 + TAX
```

```text
12.56636
60
```

## has

**Écriture** : `nom has objet`

Partage un objet (une instance de classe, une `List`, un `Set`, un `Document`, un `File`…) : les deux noms désignent le **même** objet. Pour une copie : `has copy of`.

- **Erreurs** : `"has" shares an object; for an int, write "x = …"`.

```paragraph
this is class Box with :
  size is int = 0
close_class
a has new Box(1)
b has a
b.size = 5
show a.size
```

```text
5
```

## Plusieurs résultats : `a, b =`

**Écriture** : `a, b = fonction(…)`

Reçoit les résultats d'une fonction qui en donne plusieurs (`return a, b`), dans l'ordre.

- **Erreurs** : `"low, high = …" needs a function that gives 2 values`, `"f" gives 3 values, but 2 names receive them`.

```paragraph
define min_max with t: return bottom of t, top of t
low, high = min_max([4, 9, 1])
show "{low} {high}"
```

```text
1 9
```

## take … from

**Écriture** : `take champ, champ from objet` · `take champ as nom from objet`

Range des champs d'un objet (ou des clés d'un dictionnaire à clés texte, ou d'un `Document`) dans des variables du même nom, d'un coup. `as` donne un autre nom.

- **Erreurs** : `"take … from" reads the fields of an object, the keys of a map or a document, found an int`.

```paragraph
this is class Person with :
  name is text, age is int = 0
close_class
ana has new Person("Ana", age: 30)
take name, age from ana
show "{name} is {age}"
```

```text
Ana is 30
```

## & (lier deux variables)

**Écriture** : `b = &a` · `b is linked to a` · `unlink b`

Lie `b` à `a` : lire ou changer `b`, c'est lire ou changer `a`. `unlink b` rend à `b` sa propre valeur. (Dans un appel de fonction, `&x` donne la variable elle-même : voir [Fonctions](/reference/functions#parametres-avec).)

- **Erreurs** : `"b" already exists (line 1): a link is made when the variable is created, like "b = &a"`.

```paragraph
a = 1
b = &a
b = 5
show a
show b is linked to a
unlink b
b = 9
show a
```

```text
5
true
5
```

## lock, unlock

**Écriture** : `lock x` · `unlock x`

Gèle une variable (ou un objet) pour un temps : la changer est alors une erreur, au lancement. `unlock` la rend modifiable.

```paragraph
score = 3
lock score
unlock score
score = 4
show score
```

```text
4
```

## @ (l'adresse)

**Écriture** : `@objet` · dans `unsafe` : `@variable`, `@x + 8`

Donne où vit un objet en mémoire. `@a == @b` demande si `a` et `b` sont **le même** objet (alors que `a == b` compare leur contenu).

- **Erreurs** : `"@" gives where an object lives, but this is an int (inside "unsafe", "@" also gives where a variable lives)`.

```paragraph
this is class P with :
  x is int = 0
close_class
a has new P(1)
b has copy of a
show a == b
show @a == @b
```

```text
true
false
```
