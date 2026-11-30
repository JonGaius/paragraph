# Paragraph pour les développeurs JavaScript

Si vous venez de JavaScript ou de TypeScript, deux choses vont surtout changer : Paragraph est **typé et vérifié avant de tourner** (comme TypeScript, mais sans écrire les types la plupart du temps), et il n'y a **aucune conversion cachée** (pas de `==` qui transforme `"2"` en `2`).

## Correspondances

| JavaScript | Paragraph |
|---|---|
| `console.log(x)` | `show x` |
| `// commentaire`, `/* … */` | `#commentaire#` |
| `let x = 5` | `x = 5` |
| `const PI = 3.14` | `PI is always 3.14` |
| `` `Hello ${name}` `` | `"Hello {name}"` |
| `===`, `!==` | `==`, `!=` (il n'y a pas de `==` approximatif) |
| `&&`, `\|\|`, `!` | `and`, `or`, `not` |
| `x ** 2`, `x % 2` | `x ^ 2`, `x mod 2` |
| `null`, `undefined` | `nothing` |
| `if (…) {…} else if (…) {…} else {…}` | `if … do … but if … do … else do … end` |
| `for (let i = 1; i <= 10; i++)` | `for_each i in 1 to 10 do … end` |
| `for (const x of items)` | `for_each x in items do … end` |
| `break`, `continue` | `end_here`, `skip` |
| `switch (day) { case …: }` | `depending_on day do is …: … end` |
| `arr.length` | `size of arr` |
| `arr[0]`, `arr.at(-1)` | `arr[1]`, `last of arr` |
| `arr.push(x)` | `add x to arr` |
| `arr.includes(x)` | `arr contains x` |
| `arr.map(x => x * 2)` | `each x of arr becomes x * 2` |
| `arr.filter(x => x > 2)` | `all of arr where it > 2` |
| `arr.find(x => x > 2)` | `first of arr where it > 2` |
| `arr.reduce((a, b) => a + b, 0)` | `sum of arr` |
| `[...arr].sort((a, b) => a - b)` | `sorted of arr` |
| `arr.join(", ")`, `s.split(",")` | `join arr with ", "`, `split s by ","` |
| `function f(a, b = 1) {…}` | `define f with a, b = 1 to_do … end` |
| `(x) => x * 2` | `to_do with x: return x * 2` |
| `class Book { constructor(…) {…} }` | `this is class Book with : define create with … close_class` |
| `this.title` | `my title` |
| `class Novel extends Book` | `this is class Novel from Book with :` |
| `try {…} catch (e) {…} finally {…}` | `try_it … if_wrong with problem … anyway … end` |
| `throw new Error("…")` | `oops "…"` |
| `JSON.parse(text)` | `text as Document` |
| `setInterval(fn, 1000)` | `clock has every 1 seconds do … end` |
| `await promise` | `wait for task` (avec `in_background`) |
| `import { f } from "./math.js"` | `use f from "math.parag"` |

## Le même programme, deux fois

En JavaScript :

```js
const prices = [12.5, 8, 30];
const total = prices.reduce((a, b) => a + b, 0);
const cheap = prices.filter((p) => p < 20);
console.log(`Total: ${total}`);
console.log(`Cheap: ${cheap.length}`);
```

En Paragraph :

```paragraph
prices = [12.5, 8, 30]
total = sum of prices
cheap = all of prices where it < 20
show "Total: {total}"
show "Cheap: {size of cheap}"
```

```text
Total: 50.5
Cheap: 2
```

## Les pièges quand on vient de JavaScript

**Pas de conversion cachée.** `"2" + 2` et `"2" == 2` sont des erreurs : pour mettre un nombre dans un texte, on l'écrit dedans (`"Total: {x}"`), et pour lire un nombre dans un texte, on le convertit (`"42" as int`).

```paragraph
show "42" as int + 1
```

```text
43
```

**Les positions commencent à 1**, et `arr[10]` sur une liste de 3 éléments est une erreur, pas `undefined`. Pour obtenir `nothing` au lieu d'une erreur : `safe pick 10 of arr`.

**`=` copie, `has` partage.** En JavaScript, `b = a` partage le même tableau. En Paragraph, `b = a` fait une copie. Les objets (les instances de classe, `List`, `Document`) se partagent avec `has` : `b has a`.

**`nothing` doit être vérifié.** Une variable qui peut ne rien contenir se déclare avec `can be … or nothing`. Avant de s'en servir, on la vérifie (`if x != nothing do`), et le compilateur le contrôle.

**Pas de `this` perdu.** Dans une fonction de classe, `my` désigne toujours l'objet. Une action (`to_do`) garde une **copie** des variables qu'elle lit au moment où elle est créée.

**Une seule chose à la fois, à tour de rôle.** Les minuteurs (`every`), les réactions (`when x changes`) et les tâches (`in_background`) avancent quand le programme attend (`wait`, `wait until`, `wait for`), un peu comme la boucle d'événements de JavaScript.
