# Paragraph pour les développeurs Python

Python et Paragraph partagent une idée : du code lisible, sans ponctuation inutile. La grande différence : Paragraph est **compilé** et **typé**. Les erreurs de type sont trouvées avant de lancer le programme, et une variable garde le type de sa première valeur.

## Correspondances

| Python | Paragraph |
|---|---|
| `print(x)` | `show x` |
| `# commentaire` | `#commentaire#` (fermé, peut tenir sur plusieurs lignes) |
| `x = 5` | `x = 5` |
| `PI = 3.14` (par convention) | `PI is always 3.14` (une vraie constante) |
| `f"Hello {name}"` | `"Hello {name}"` |
| `True`, `False`, `None` | `true`, `false`, `nothing` |
| `and`, `or`, `not` | `and`, `or`, `not` |
| `x ** 2`, `x % 2` | `x ^ 2`, `x mod 2` |
| `7 // 2` | `floor of (7 / 2)` |
| `if …:` / `elif …:` / `else:` | `if … do` / `but if … do` / `else do` … `end` |
| `for i in range(1, 11):` | `for_each i in 1 to 10 do … end` |
| `for x in items:` | `for_each x in items do … end` |
| `while cond:` | `while cond do … end` |
| `break`, `continue` | `end_here`, `skip` |
| `len(t)` | `size of t` |
| `t[0]`, `t[-1]` | `t[1]`, `last of t` |
| `t.append(x)` | `add x to t` |
| `t.remove(x)` | `remove x from t` |
| `x in t` | `t contains x` |
| `sorted(t)`, `t.sort()` | `sorted of t`, `sort t` |
| `sorted(t, key=len)` | `sorted of t by to_do with w: return size of w` |
| `[x * 2 for x in t]` | `each x of t becomes x * 2` |
| `[x for x in t if x > 2]` | `all of t where it > 2` |
| `", ".join(t)`, `s.split(",")` | `join t with ", "`, `split s by ","` |
| `{"Ana": 30}` | `{"Ana": 30}` (un `map`) |
| `def f(a, b=1):` | `define f with a, b = 1 to_do … end` |
| `return a, b` puis `x, y = f()` | `return a, b` puis `x, y = f()` |
| `lambda x: x * 2` | `to_do with x: return x * 2` |
| `class Book:` | `this is class Book with : … close_class` |
| `def __init__(self, …)` | `define create with …` |
| `self.title` | `my title` |
| `class Novel(Book):` | `this is class Novel from Book with :` |
| `try:` / `except Exception as e:` / `finally:` | `try_it` / `if_wrong with problem` / `anyway` |
| `raise ValueError("…")` | `oops "…"` |
| `assert x > 0` | `check x > 0` |
| `import math` | `use "math.parag"` |

## Le même programme, deux fois

En Python :

```python
def average(numbers):
    return sum(numbers) / len(numbers)

scores = [12, 7, 15]
scores.append(10)
best = [s for s in scores if s >= 10]
print(f"Average: {average(scores)}")
print(f"Good scores: {best}")
```

En Paragraph :

```paragraph
define average with numbers: return sum of numbers / size of numbers

scores = [12, 7, 15]
add 10 to scores
best = all of scores where it >= 10
show "Average: {average(scores)}"
show "Good scores: {best}"
```

```text
Average: 11
Good scores: [12, 15, 10]
```

## Les pièges quand on vient de Python

**Les positions commencent à 1**, et il n'y a pas d'index négatif : le dernier élément est `last of t`.

**`=` copie une liste.** En Python, `b = a` fait de `b` un autre nom pour la même liste. En Paragraph, `b` est une copie : modifier `b` ne change pas `a`. Pour partager, utilisez une `List` (un objet) avec `has`.

**Pas de valeur « vraie » implicite.** `if items:` ou `if count:` n'existent pas : une condition est `true` ou `false`. On écrit `if not (items is empty) do` ou `if count != 0 do`.

**Le type d'une variable est fixé.** Après `x = 5`, `x = "five"` est une erreur. Pour une variable qui peut changer de type, il faut le dire : `x can be int or text`.

**`/` donne toujours un nombre décimal.** `7 / 2` vaut `3.5`, comme en Python 3.

```paragraph
show 7 / 2
show floor of (7 / 2)
show 7 mod 2
```

```text
3.5
3
1
```

**Une fonction ne lit pas les variables du programme.** En Python, une fonction peut lire une variable globale. En Paragraph, elle ne voit que ses paramètres, ses propres variables et les constantes (`is always`).

**Les blocs se ferment.** L'indentation ne délimite rien : un bloc commencé par `do` se termine par `end`.
