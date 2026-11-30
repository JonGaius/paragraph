# 10. Classes et objets

Une **classe** décrit une sorte de chose : un livre, une personne, un compte en banque. Elle dit ce que la chose **a** (ses champs) et ce qu'elle **sait faire** (ses fonctions). Un **objet** est un exemplaire de cette chose : *Dune* est un livre, Ana est une personne.

## Définir une classe

```paragraph
this is class Person with :
  name is text, age is int = 0,

  define greet: show "Hello, I am {my name}"
  define birthday: my age = my age + 1
close_class
```

- la classe s'ouvre par `this is class Nom with :` et se ferme par `close_class` ;
- son nom commence par une **majuscule** ;
- chaque **champ** a un nom, un type, et parfois une valeur par défaut (`age is int = 0`) ; les champs sont séparés par des virgules ou des retours à la ligne ;
- les **fonctions** de la classe s'écrivent avec `define`, comme d'habitude ;
- dans ces fonctions, **`my`** désigne l'objet lui-même : `my name` se lit « mon nom ».

## Créer un objet : `new` et `has`

```paragraph
this is class Person with :
  name is text, age is int = 0,
  define greet: show "Hello, I am {my name}"
close_class

ana has new Person(name: "Ana", age: 30)
tom has new Person("Tom")

ana.greet()
show tom.age
show ana
```

```text
Hello, I am Ana
0
Person(name: "Ana", age: 30)
```

- `new Person(…)` crée un objet. Les valeurs vont aux champs **dans l'ordre**, ou par leur **nom** (`age: 30`) ;
- un champ sans valeur par défaut doit recevoir une valeur ;
- on lit un champ avec un point (`ana.age`), et on appelle une fonction de l'objet avec un point et des parenthèses (`ana.greet()`).

On change un champ avec `=` :

```paragraph
this is class Person with :
  name is text, age is int = 0,
close_class

ana has new Person("Ana", 30)
ana.age = 31
show ana.age
```

```text
31
```

## `has` partage, `=` copie

Un objet ne se range pas avec `=`, mais avec **`has`**. Ce n'est pas un détail : `has` veut dire que deux noms désignent **le même** objet.

```paragraph
this is class Point with :
  x is int = 0, y is int = 0,
close_class

a has new Point(1, 2)
b has a            #b and a are the same point#
b.x = 10
show a.x
```

```text
10
```

Pour avoir un **autre** objet avec les mêmes valeurs, on demande une copie :

```paragraph
this is class Point with :
  x is int = 0, y is int = 0,
close_class

a has new Point(1, 2)
c has copy of a
c.x = 99
show a.x
```

```text
1
```

| Écriture | Effet |
|---|---|
| `b has a` | `b` et `a` désignent le **même** objet |
| `b has copy of a` | `b` est un **autre** objet, avec les mêmes valeurs |
| `a == b` | ont-ils les mêmes valeurs ? |
| `@a == @b` | est-ce le même objet ? (`@` donne l'endroit où vit l'objet) |

`=` est refusé pour un objet, et `has` pour une valeur simple. Paragraph te dit lequel utiliser :

```paragraph
this is class Point with :
  x is int = 0,
close_class

p = new Point()
```

```text
Error at objects.parag, line 5, column 5: a Point is an object: share it with "has", like "p has …"
```

Quand on donne un objet à une fonction, elle reçoit **le même** objet : elle peut changer ses champs.

## Prendre plusieurs champs d'un coup : `take`

`take … from` range des champs d'un objet dans des variables du même nom. `as` donne un autre nom :

```paragraph
this is class Person with :
  name is text, age is int = 0
close_class
ana has new Person("Ana", age: 30)

take name, age from ana
show "{name} is {age}"
take name as who from ana
show who
```

```text
Ana is 30
Ana
```

C'est comme écrire `name = ana.name` puis `age = ana.age`. Un champ qui contient un objet est partagé, comme avec `has`. `take` marche aussi sur un dictionnaire dont les clés sont des textes (`take host, port from config` lit `config["host"]` et `config["port"]`) et sur un `Document`.

## `private` et `readonly`

Par défaut, tout le monde peut lire et changer un champ. Deux mots permettent de le protéger :

| Mot | Lire de l'extérieur | Changer de l'extérieur |
|---|---|---|
| (rien) | oui | oui |
| `readonly` | oui | non |
| `private` | non | non |

« De l'extérieur » veut dire : autrement que par `my`, dans les fonctions de la classe.

```paragraph
this is class Account with :
  owner is text,
  private balance is decimal = 0,
  readonly operations is int = 0,

  define deposit with amount to_do
    check amount > 0, "a deposit must be positive"
    my balance = my balance + amount
    my operations = my operations + 1
  end

  define summary: return "{my owner}: {my balance}"
close_class

acc has new Account("Lea")
acc.deposit(50)
acc.deposit(20)
show acc.summary()
show acc.operations
show acc
```

```text
Lea: 70
2
Account(owner: "Lea", operations: 2)
```

Un champ privé n'apparaît pas quand on affiche l'objet. Essayer de le lire, ou de changer un champ `readonly`, est une erreur :

```text
Error at bank.parag, line 18, column 10: "balance" is private: only the functions of Account can use it (through "my")
```

Une fonction de la classe peut aussi être `private` : elle ne sert alors qu'aux autres fonctions de la classe.

## `create` : préparer l'objet soi-même

Si la classe a une fonction `create`, c'est elle qui reçoit les valeurs données à `new`. Les champs ont d'abord leur valeur par défaut (ou 0, `""`, `false`, une liste vide), puis `create` s'exécute :

```paragraph
this is class Account with :
  owner is text,
  private balance is decimal = 0,
  define create with owner, start = 0 to_do
    my owner = owner
    my balance = start
  end
  define summary: return "{my owner}: {my balance}"
close_class

acc has new Account("Lea", start: 10)
show acc.summary()
```

```text
Lea: 10
```

## L'héritage : `from`

Une classe peut **venir d'une autre** : elle reprend tous ses champs et toutes ses fonctions, et peut en ajouter ou en remplacer.

```paragraph
this is class Person with :
  name is text, age is int = 0,
  define describe: return "{my name} ({my age})"
  define greet: show "Hello from {my name}"
close_class

this is class Student from Person with :
  school is text = "none"
  define describe: return "{my name} studies at {my school}"
close_class

bob has new Student("Bob", school: "MIT")
bob.greet()
show bob.describe()
```

```text
Hello from Bob
Bob studies at MIT
```

`Student` a les champs de `Person` (en premier) puis les siens. `greet` vient de `Person`, et `describe` est remplacée par celle de `Student`.

::: warning Pas encore
Un `Student` peut aller dans une variable `Person`, ou dans une liste de `Person` : c'est le polymorphisme, au [chapitre 16](/learn/abilities).
:::

## L'objet unique : `this is object`

Quand il n'y a besoin que d'**un seul** objet (la configuration, l'étagère de la maison…), on l'écrit directement, sans classe et sans `new` :

```paragraph
this is object settings with :
  theme is text = "dark",
  define toggle to_do
    if my theme == "dark" do
      my theme = "light"
    else do
      my theme = "dark"
    end
  end
close_object

show settings.theme
settings.toggle()
show settings.theme
```

```text
dark
light
```

Son nom s'écrit en minuscules. Comme une constante, il est visible depuis toutes les fonctions.

## Les choix : `this is choice`

Un **choix** est une valeur qui ne peut être qu'une des possibilités données :

```paragraph
this is choice Color between: red, green, blue

c = Color.red
show c
show c == Color.red
for_each col in Color: show col
```

```text
red
true
red
green
blue
```

Une longue liste s'écrit sur plusieurs lignes, et se ferme par `close_choice` :

```paragraph
this is choice Day between :
  monday, tuesday, wednesday,
  thursday, friday, saturday, sunday
close_choice

today = Day.saturday
depending_on today do
  is Day.saturday, Day.sunday: show "weekend"
  otherwise: show "work day"
end
```

```text
weekend
```

Une valeur qui n'existe pas est une erreur : `Color.pink` donne `Color has no choice "pink" (red, green, blue)`. Un champ peut être un choix : `status is Status = Status.to_read`.

## Des objets dans des listes

Une liste peut contenir des objets. `where` comprend alors directement les **noms des champs**, et `by` permet de trier ou de choisir selon un champ :

```paragraph
this is class Book with :
  title is text, pages is int,
close_class

library is array of Book = []
add new Book("Dune", 412) to library
add new Book("The Little Prince", 96) to library
add new Book("1984", 328) to library

show (first of library where title == "Dune").pages
show (top of library by pages).title
sort library by pages
for_each b in library: show "{b.title}: {b.pages}"
```

```text
412
Dune
The Little Prince: 96
1984: 328
Dune: 412
```

| Écriture | Effet |
|---|---|
| `first of library where title == "Dune"` | `title` veut dire « le titre de l'élément » |
| `sort library by pages`, `sort library by pages descending` | trie selon un champ |
| `sorted of library by title` | une copie triée |
| `top 3 of library by pages` | les 3 plus grands selon un champ |

`add`, `remove`, `sort`… marchent aussi sur une liste rangée dans un champ : `add book to shelf.books`.

::: tip À retenir
- `this is class Nom with : … close_class`, des champs (`name is text`) et des fonctions (`define`).
- `p has new Nom(…)` crée un objet ; `p.champ`, `p.fonction()` ; `my` dans les fonctions de la classe.
- `has` partage, `has copy of` copie, `=` est réservé aux valeurs simples.
- `private` cache, `readonly` empêche de changer de l'extérieur.
- `create` prépare l'objet ; `from` hérite d'une autre classe.
- `take name, age from ana` : plusieurs champs dans des variables, d'un coup.
- `this is object` pour un objet unique, `this is choice … between` pour une liste de possibilités.
:::

## Essaie

Écris une classe `Counter` avec un champ `readonly count` qui commence à 0, une fonction `increment` qui ajoute 1, et une fonction `reset` qui remet à 0. Crée un compteur, incrémente-le trois fois, puis affiche-le.

::: details Solution
```paragraph
this is class Counter with :
  readonly count is int = 0,
  define increment: my count = my count + 1
  define reset: my count = 0
close_class

c has new Counter()
repeat 3 times: c.increment()
show c.count
show c
```

```text
3
Counter(count: 3)
```
:::
