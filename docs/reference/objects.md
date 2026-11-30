# Classes et objets

## this is class

**Écriture** : `this is class Nom with :` · champs et fonctions · `close_class`

Définit une classe : un modèle d'objet, avec des champs (`nom is type = défaut`, séparés par des virgules ou des lignes) et des fonctions (`define`). Un nom de classe commence par une majuscule.

- **Erreurs** : `a class name starts with a capital letter, like "Book"`, `the class "Book" (line 1) has no "close_class"`, `"Book" is already defined`.

```paragraph
this is class Book with :
  title is text,
  pages is int = 0
  define describe: return "{my title} ({my pages} pages)"
close_class
b has new Book("Dune", pages: 412)
show b.describe()
show b
```

```text
Dune (412 pages)
Book(title: "Dune", pages: 412)
```

## Champs : private, readonly, can be

**Écriture** : `private secret is text` · `readonly rating is int = 0` · `boss can be Person or nothing`

`private` : seules les fonctions de la classe lisent le champ (avec `my`). `readonly` : tout le monde le lit, seule la classe le change. `can be` : un champ qui peut contenir plusieurs types, ou `nothing`.

- **Erreurs** : `"secret" is private: only the functions of Account can use it (through "my")`, `"rating" is readonly: it can be read, but only the functions of Book can change it`.

```paragraph
this is class Account with :
  owner is text,
  private balance is decimal = 0
  define deposit with amount: my balance = my balance + amount
  define summary: return "{my owner}: {my balance}"
close_class
a has new Account("Ana")
a.deposit(20)
show a.summary()
```

```text
Ana: 20
```

## new

**Écriture** : `nom has new Classe(valeurs)` · avec des valeurs nommées : `new Book("Dune", pages: 412)`

Crée un objet. Sans `create`, `new` reçoit les champs dans l'ordre, ou par leur nom ; les champs sans valeur par défaut doivent être donnés.

- **Erreurs** : `"new Book" needs a value for "title" (it has no default value)`, `Book has no field "author" (fields: title, pages)`.

```paragraph
this is class Point with :
  x is int, y is int = 0
close_class
p has new Point(3)
q has new Point(1, y: 5)
show p
show q
```

```text
Point(x: 3, y: 0)
Point(x: 1, y: 5)
```

## create

**Écriture** : `define create with …` dans la classe

Prépare l'objet soi-même : `new` donne ses valeurs à `create`, après que chaque champ a reçu sa valeur par défaut.

- **Erreurs** : `"create" prepares the object, it does not give a value`, `"create" runs by itself when the object is made with "new"`.

```paragraph
this is class Temperature with :
  celsius is decimal = 0
  define create with fahrenheit: my celsius = (fahrenheit - 32) * 5 / 9
close_class
t has new Temperature(212)
show t.celsius
```

```text
100
```

## my

**Écriture** : `my champ` · `my fonction()` · `my`

L'objet lui-même, dans les fonctions de sa classe.

- **Erreurs** : `"my" can only be used inside the functions of a class`.

```paragraph
this is class Counter with :
  value is int = 0
  define up: my value = my value + 1
  define twice to_do
    my up()
    my up()
  end
close_class
c has new Counter
c.twice()
show c.value
```

```text
2
```

## from (hériter)

**Écriture** : `this is class Enfant from Parent with :`

Une classe qui reprend les champs et les fonctions d'une autre, et peut en réécrire. Un enfant va partout où son parent est attendu ; la bonne version d'une fonction est choisie au lancement.

- **Erreurs** : `unknown class "Animal"`, `"speak" has 0 parameter(s) in Animal: written again in Dog, it must have the same number`.

```paragraph
this is class Animal with :
  name is text
  define speak: return "..."
close_class
this is class Dog from Animal with :
  define speak: return "Woof"
close_class
pets is array of Animal = []
add new Animal("Generic") to pets
add new Dog("Rex") to pets
for_each p in pets: show "{p.name}: {p.speak()}"
```

```text
Generic: ...
Rex: Woof
```

## this is object

**Écriture** : `this is object nom with :` · `close_object`

Un objet unique, sans `new`, lisible depuis les fonctions (comme une constante dont les champs changent).

- **Erreurs** : `"settings" is a unique object: use it directly, without "new"`.

```paragraph
this is object settings with :
  theme is text = "dark"
  define toggle to_do
    if my theme == "dark" do
      my theme = "light"
    else do
      my theme = "dark"
    end
  end
close_object
settings.toggle()
show settings.theme
```

```text
light
```

## this is choice

**Écriture** : `this is choice Nom between: a, b, c` · `Nom.a` · `for_each x in Nom`

Une liste de possibilités fixes.

- **Erreurs** : `Color has no choice "pink" (red, green, blue)`, `"Color" is a choice: write one of its values, like "Color.red"`.

```paragraph
this is choice Size between: small, medium, large
s = Size.medium
show s
show s == Size.medium
for_each x in Size: show x
```

```text
medium
true
small
medium
large
```

## this is ability, can

**Écriture** : `this is ability Nom with : define f … close_ability` · `this is class C can Nom with :` · `x can Nom`

Une capacité liste des fonctions (sans corps) ; une classe qui `can` cette capacité doit les écrire. Un objet de cette classe va partout où la capacité est attendue.

- **Erreurs** : `Book can Printable but does not define "print"`, `unknown ability "Printable"`.

```paragraph
this is ability Shape with :
  define area
close_ability
this is class Square can Shape with :
  side is decimal = 0
  define area: return my side * my side
close_class
shapes is array of Shape = []
add new Square(3) to shapes
for_each s in shapes: show s.area()
```

```text
9
```

## is (une classe)

**Écriture** : `objet is Classe`

Demande ce qu'est vraiment un objet. Dans le bloc d'un `if`, il a le type vérifié.

```paragraph
this is class Animal with :
  name is text
close_class
this is class Cat from Animal with :
  lives is int = 9
close_class
pet is Animal
pet has new Cat("Tom")
if pet is Cat: show pet.lives
```

```text
9
```
