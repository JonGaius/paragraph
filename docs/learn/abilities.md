# 16. Des objets qui se ressemblent

Au chapitre 10, une classe pouvait venir d'une autre (`from`), mais un `Student` n'était pas accepté là où on attendait une `Person`. Ce chapitre lève cette limite (le **polymorphisme**), présente les **capacités** (`ability`), puis deux outils pour les variables : les liens (`&`, `unlink`) et les verrous (`lock`).

## Un enfant peut prendre la place de son parent

```paragraph
this is class Animal with :
  name is text,
  define speak: return "..."
  define introduce: return "{my name} says {my speak()}"
close_class

this is class Dog from Animal with :
  define speak: return "Woof"
close_class

this is class Cat from Animal with :
  lives is int = 9,
  define speak: return "Meow"
close_class

pets = [new Dog("Rex"), new Cat("Tom"), new Animal("Nemo")]
for_each pet in pets: show pet.introduce()
show pets
```

```text
Rex says Woof
Tom says Meow
Nemo says ...
[Dog(name: "Rex"), Cat(name: "Tom", lives: 9), Animal(name: "Nemo")]
```

- `pets` est une liste d'`Animal` : un `Dog` et un `Cat` y ont leur place, puisqu'ils viennent d'`Animal` ;
- chaque objet sait ce qu'il est **vraiment** : `pet.introduce()` appelle la version de `speak` du chien, du chat ou de l'animal. C'est vrai même dans une fonction d'`Animal` (`my speak()`) ;
- une fonction écrite à nouveau dans une classe enfant garde le même nombre de paramètres.

## Vérifier ce qu'est un objet : `is`

Une variable `Animal` ne connaît que les champs d'`Animal`. Pour lire `lives`, on vérifie d'abord que c'est un chat :

```paragraph
this is class Animal with :
  name is text,
close_class

this is class Cat from Animal with :
  lives is int = 9,
close_class

pet is Animal
pet has new Cat("Tom")
if pet is Cat: show "{pet.name} has {pet.lives} lives"
```

```text
Tom has 9 lives
```

Comme avec `nothing` (chapitre 15), Paragraph suit le chemin du programme : dans le `if`, `pet` est un `Cat`.

## Les capacités : ce qu'une classe sait faire

Une **capacité** (`ability`) liste des fonctions sans dire comment elles marchent. Une classe qui l'annonce avec `can` doit les écrire :

```paragraph
this is ability Printable with :
  define print
  define label with prefix
close_ability

this is class Book can Printable with :
  title is text,
  define print: show "Book: {my title}"
  define label with prefix: return "{prefix} {my title}"
close_class

this is class Invoice can Printable with :
  total is exact,
  define print: show "Invoice: {my total}"
  define label with prefix: return "{prefix} invoice of {my total}"
close_class

things = [new Book("Dune"), new Invoice(42)]
for_each t in things do
  t.print()
  show t.label("->")
end
show things[1] can Printable
```

```text
Book: Dune
-> Dune
Invoice: 42
-> invoice of 42
true
```

- `Book` et `Invoice` n'ont rien en commun, sauf qu'ils savent tous les deux `print` : ils vont ensemble dans une liste de `Printable` ;
- `Printable` s'utilise comme un type : `p is Printable`, `array of Printable` ;
- une capacité n'a pas de champs : pour lire `title`, il faut d'abord vérifier `if t is Book` ;
- plusieurs capacités : `can Printable, Comparable` ; avec l'héritage : `this is class Novel from Book can Printable with :` ;
- `x can Printable` répond vrai ou faux.

Oublier une fonction est une erreur claire :

```paragraph
this is ability Printable with :
  define print
close_ability

this is class Book can Printable with :
  title is text,
close_class
```

```text
Error at doc.parag, line 5, column 24: Book can Printable but does not define "print"
```

## Lier deux variables : `&` et `unlink`

`b = &a` **lie** `b` à `a` : changer l'un change l'autre, jusqu'à `unlink`.

```paragraph
a = 5
b = &a
b = 10
show a
show b is linked to a
unlink b
b = 20
show a
show b is linked
```

```text
10
true
10
false
```

- `unlink b` : `b` garde sa valeur actuelle, mais devient indépendant ;
- `&` lie des valeurs simples (nombres, textes…). Les objets se partagent déjà avec `has` ; pour eux, `unlink b` donne à `b` sa propre copie de l'objet, et `b is linked to a` dit s'ils désignent le même objet.

## Geler pour un temps : `lock`

`always` fige une valeur pour toujours ; `lock` la gèle **pour un temps** :

```paragraph
this is class Settings with :
  theme is text,
close_class

settings has new Settings("dark")
lock settings
try_it: settings.theme = "light"
if_wrong with problem: show problem
unlock settings
settings.theme = "light"
show settings.theme
```

```text
"settings" is locked: write "unlock settings" first
light
```

- sur un **objet**, le verrou suit l'objet : personne ne peut changer ses champs, même ses propres fonctions, ni une autre variable qui le partage ;
- sur une **variable**, `lock limit` empêche de lui donner une nouvelle valeur (et de la modifier avec `add`, `sort`…). Une variable qui peut être verrouillée ne se donne pas avec `&`.

::: tip À retenir
- Un objet d'une classe enfant va partout où on attend la classe parent ; la bonne version d'une fonction est choisie pendant l'exécution.
- `if pet is Cat` pour accéder à ce qui est propre à l'enfant.
- `this is ability … close_ability`, puis `this is class … can …` ; `x can Printable`.
- `b = &a`, `unlink b`, `b is linked to a`.
- `lock x`, `unlock x`.
:::

## Essaie

Écris une capacité `Shape` avec une fonction `area`, puis deux classes `Square` (côté) et `Rectangle` (largeur, hauteur). Affiche la somme des aires de `[new Square(3), new Rectangle(2, 5)]`.

::: details Solution
```paragraph
this is ability Shape with :
  define area
close_ability

this is class Square can Shape with :
  side is int,
  define area: return my side * my side
close_class

this is class Rectangle can Shape with :
  width is int, height is int,
  define area: return my width * my height
close_class

shapes = [new Square(3), new Rectangle(2, 5)]
total = 0
for_each s in shapes: total = total + s.area()
show total
```

```text
19
```
:::
