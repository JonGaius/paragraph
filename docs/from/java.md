# Paragraph pour les développeurs Java et C#

Comme Java et C#, Paragraph est **typé et compilé** : les erreurs de type sont trouvées avant que le programme tourne. La différence : on écrit rarement les types. Une variable prend le type de sa première valeur, et les paramètres des fonctions n'ont pas de type écrit : chaque façon d'appeler une fonction est vérifiée à part, comme un générique.

## Correspondances

| Java / C# | Paragraph |
|---|---|
| `System.out.println(x)` / `Console.WriteLine(x)` | `show x` |
| `int x = 5;` / `var x = 5;` | `x is int = 5` / `x = 5` |
| `final double PI = 3.14;` / `const double PI = 3.14;` | `PI is always 3.14` |
| `long`, `BigInteger` (64 bits) | `bigint` |
| `byte`, `short` | `tinyint`, `smallint` (et `unsigned …`) |
| `BigDecimal` / `decimal` (argent) | `exact` |
| `String`, `char`, `boolean` | `text`, `letter`, `bool` |
| `int[]`, `List<Integer>` | `array of int`, `List of int` |
| `Map<String, Integer>` | `map of text to int` |
| `Set<String>` | `Set of text` |
| `null` | `nothing` (seulement si le type le permet : `can be Person or nothing`) |
| `if … else if … else` | `if … do … but if … do … else do … end` |
| `switch` | `depending_on … do is …: … otherwise: … end` |
| `for (int i = 1; i <= 10; i++)` | `for_each i in 1 to 10 do … end` |
| `for (var x : items)` / `foreach (var x in items)` | `for_each x in items do … end` |
| `static int f(int a, int b)` | `define f with a, b to_do … end` |
| une méthode qui donne deux valeurs | `return a, b` puis `x, y = f()` |
| `ref` / `out` (C#) | `define f with &x` puis `f(&score)` |
| `class Book { … }` | `this is class Book with : … close_class` |
| un constructeur | `define create with …` |
| `this.title` | `my title` |
| `private`, `final` / `readonly` | `private`, `readonly` |
| `class Novel extends Book` / `: Book` | `this is class Novel from Book with :` |
| `interface Printable` | `this is ability Printable with : define print close_ability` |
| `class Book implements Printable` | `this is class Book can Printable with :` |
| `x instanceof Novel` / `x is Novel` | `x is Novel` |
| `enum Color { RED, GREEN }` | `this is choice Color between: red, green` |
| `try / catch / finally` | `try_it / if_wrong with problem / anyway` |
| `throw new …("…")` | `oops "…"` |
| un objet unique (singleton) | `this is object settings with : … close_object` |
| `import` / `using` | `use "math.parag"` |

## Le même programme, deux fois

En Java :

```java
interface Shape { double area(); }

class Square implements Shape {
    double side;
    Square(double side) { this.side = side; }
    public double area() { return side * side; }
}

class Circle implements Shape {
    double radius;
    Circle(double radius) { this.radius = radius; }
    public double area() { return 3.14 * radius * radius; }
}

List<Shape> shapes = List.of(new Square(2), new Circle(1));
for (Shape s : shapes) System.out.println(s.area());
```

En Paragraph :

```paragraph
this is ability Shape with :
  define area
close_ability

this is class Square can Shape with :
  side is decimal = 0,
  define area: return my side * my side
close_class

this is class Circle can Shape with :
  radius is decimal = 0,
  define area: return 3.14 * my radius * my radius
close_class

shapes is array of Shape = []
add new Square(2) to shapes
add new Circle(1) to shapes
for_each s in shapes: show s.area()
```

```text
4
3.14
```

## Les pièges quand on vient de Java ou de C#

**Les positions commencent à 1.** `t[1]` est le premier élément.

**`=` copie un tableau.** En Java, `int[] b = a;` partage le même tableau. En Paragraph, `b = a` fait une copie. Les objets se partagent avec `has` (`b has a`), jamais avec `=`.

**`==` compare le contenu.** Deux objets dont les champs sont égaux sont `==`. Pour savoir si c'est **le même** objet, on compare leurs adresses : `@a == @b`.

**Les entiers ne débordent pas en silence.** `int` va de −2 147 483 648 à 2 147 483 647, et sortir de ces bornes est une erreur. Le comportement de Java (le nombre « fait le tour ») existe, mais seulement dans un bloc `unsafe do … end`.

**Pas de surcharge.** Une fonction a un seul nom et une seule liste de paramètres ; c'est le compilateur qui en fait une version par sorte d'arguments.

**Pas de membre statique ni de variable globale.** Une fonction voit ses paramètres, ses variables et les constantes (`is always`) ; pour une donnée partagée, utilisez un objet unique (`this is object`) ou passez-la en paramètre.
