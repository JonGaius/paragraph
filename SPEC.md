# Paragraph — Spécification du langage

> Statut : v1.0 — document de référence pour le compilateur.
> Implémentation : compilateur écrit en JavaScript (Node), qui produit de l'assembleur x86-64 pour macOS. Version du compilateur : 1.8.
> Extension de fichier : `.parag`

---

## 1. Philosophie

Paragraph se lit **comme un texte**. Quelqu'un qui n'a jamais programmé doit comprendre un programme simple en le lisant une fois.

Règles d'or :

1. **Les mots pour la structure**, les symboles pour calculer et comparer.
2. **Une seule façon correcte** d'écrire chaque chose. Ça ressemble à du texte, mais le vocabulaire est petit et fixe.
3. **Des erreurs qui parlent** : chaque erreur donne la ligne, la colonne, et ce qui était attendu.
4. **Pas de conversion cachée** : `"2" == 2` vaut `false`.
5. **`=` copie une valeur, `has` partage un objet** (section 5).
6. **Un verbe modifie, une expression lit** : `sort tab` trie `tab`, `sorted of tab` renvoie une copie triée.
7. **Protégé par défaut** : erreurs claires, aucun accès au système sans `authorize`. Ce qui est dangereux reste possible, mais toujours écrit (`unsafe`).

---

## 2. Bases lexicales

### 2.1 Instructions
- Une ligne = une instruction.
- `;` permet, à titre exceptionnel, de regrouper de petites instructions liées sur une ligne : `x = 0; y = 0; z = 0`.
- Entre `[ ]` et `{ }`, les retours à la ligne ne comptent pas : un long tableau ou un long dictionnaire s'écrit sur plusieurs lignes (v1.5).

### 2.2 Commentaires
Délimités par `#` des deux côtés. Ils peuvent tenir au milieu d'une ligne ou sur plusieurs lignes. Un texte entre guillemets, fermé sur la même ligne, est sauté en entier : `# the "#" sign #` est un seul commentaire (v1.7).

```
#this is a comment#

a = 2 #inline comment# + 3

#
a comment
on several lines
#
```

Un commentaire non fermé est une erreur : `Unclosed comment, opened at line 3`.

### 2.3 Identifiants
- Lettres, chiffres et `_`, sans commencer par un chiffre.
- Sensibles à la casse : `age` et `Age` sont deux noms différents.
- Conventions :
  - types simples en minuscules (`int`, `text`) ;
  - classes et objets intégrés avec une majuscule (`Date`, `Person`) ;
  - objets uniques en minuscules (`settings`) ;
  - constantes en majuscules (`PI`).
- Les mots-clés composés s'écrivent avec `_` : `to_do`, `for_each`, `close_class`.
- Les mots-clés (section 3) sont réservés, sauf les **mots de contexte** (v1.5) : `to`, `step`, `from`, `by`, `where`, `descending`, `check`, `stop`, et `at`, `empty` (v1.7). Ils ne comptent qu'à leur place dans la phrase (`for_each i in 1 to 9 step 2`, `sort t by age`, `check x > 0`, `stop clock`) et peuvent servir de noms ailleurs (`step = 2`, `define f with from, to`). De même pour `take`, `gives`, `becomes`, `done`…

### 2.4 Littéraux

| Type | Exemple |
|---|---|
| entiers | `42`, `-7` |
| nombres à virgule | `3.14`, `0.5` |
| pourcentage | `20%` (vaut `0.2`, voir 4.5) |
| `letter` | `'a'` (guillemets simples) |
| `text` | `"hello"` (guillemets doubles) |
| texte brut | `` `Hello {name}` `` (backticks, rien n'est interprété, voir 2.8) |
| `bool` | `true`, `false` |
| absence de valeur | `nothing` |
| `array` | `[1, 2, 4, 3]` |
| `map` | `{"Ana": 30, "Tom": 25}` |

### 2.5 Interpolation dans le texte
Une expression entre `{ }` dans un `text` est remplacée par sa valeur.

```
show "Done, a equals {a}"
show "Total: {price * 2}"
```

L'interpolation n'existe qu'**à l'intérieur** des guillemets doubles : pas de conflit avec les `map`.

Dans `{ }`, on peut écrire n'importe quelle valeur (nombre, booléen, texte) : la conversion en texte est **voulue et visible**. En dehors, il n'y a pas de conversion cachée : deux textes se joignent avec `+`, mais un texte et un nombre ne se joignent pas.

```
full = first + " " + last        #ok#
show "Total: " + 3               #erreur : écrire "Total: {3}"#
```

### 2.6 Caractères spéciaux : tout passe par `{ }`
Paragraph n'a **pas de `
` ni d'échappement avec `\`**. Tout ce qui est spécial dans un texte s'écrit avec un mot entre accolades.

| Écriture | Résultat |
|---|---|
| `{newline}` | un retour à la ligne |
| `{tab}` | une tabulation |
| `{quote}` | un guillemet double `"` |
| `{apostrophe}` | un guillemet simple `'` |
| `{return}` | un retour chariot (v1.6) |
| `{{` | une accolade ouvrante `{`, sans interpolation |
| `}}` | une accolade fermante `}` |

```
show "Line 1{newline}Line 2"
show "Name:{tab}Ana"
show "He said {quote}hi{quote}"     #He said "hi"#
show "Use {{a}} to insert"          #Use {a} to insert#
initial = '{apostrophe}'            #ces mots marchent aussi dans une letter#
```

`newline`, `tab`, `quote` et `apostrophe` ne sont spéciaux **qu'entre accolades dans un texte** : ailleurs, ce sont des noms ordinaires (on peut appeler un tableau `tab`). Pour afficher une variable qui porte un de ces noms, on l'entoure de parenthèses : `"{(tab)}"`.

**Conséquence : `\` est un caractère comme un autre.**

```
path = "C:\Users\Ana"     #fonctionne directement, sans rien doubler#
```

### 2.7 Texte sur plusieurs lignes
Un vrai retour à la ligne dans le texte est gardé tel quel.

```
show "Line 1
Line 2"
```

Pour garder le code propre, Paragraph nettoie un texte qui commence par un retour à la ligne :
- le retour à la ligne juste après le `"` d'ouverture est ignoré ;
- la dernière ligne, si elle ne contient que des espaces avant le `"` de fermeture, est ignorée ;
- l'indentation commune à toutes les lignes est retirée.

```
message = "
  Dear {name},
  Thank you for your order.
"
```

`message` vaut exactement :

```
Dear Ana,
Thank you for your order.
```

### 2.7b Lettres et codes

Décision (v1.0) : `65 as letter` donne `'A'` (le code Unicode d'une lettre), et `code of 'A'` donne `65` (le code de la première lettre d'un texte).

### 2.8 Texte brut avec `` ` ``
Entre backticks, **rien n'est interprété**, pas même les `{ }`. Les retours à la ligne sont gardés.

```
template = `Hello {name}, use {{ and }} freely`     #exactement ce qui est écrit#
```

À utiliser quand un texte contient beaucoup d'accolades : du code, du JSON, des modèles.

---

## 3. Dictionnaire

### 3.0 Deux couches : le cœur et la bibliothèque
Pour garder un vocabulaire petit, Paragraph sépare ses mots en deux couches.

| Couche | Contenu | Réservé ? |
|---|---|---|
| **Le cœur** | La grammaire : déclarations, conditions, boucles, fonctions, classes, erreurs, verbes des collections (`add … to`, `remove … from`…), programme | **Oui** : interdit comme nom de variable |
| **La bibliothèque standard** | Les fonctions intégrées utilisées avec `of` : `first`, `last`, `size`, `sum`, `average`, `top`, `bottom`, `sorted`, `reversed`, `unique`, `copy`, `keys`, `files`, `folders`, `next`, `previous`, `position`, `upper`, `lower`, `capitalize`, `trim`, `rounded`, `floor`, `ceil`, `abs`, `root`, `random`, les unités de temps, `bold`, `table` | **Non** |

Un mot de la bibliothèque peut servir de nom de variable. Il masque alors la fonction intégrée, et Paragraph prévient :

```
top = 5        #hum : "top" now hides the built-in "top"#
```

Pour l'interpréteur, le lexer ne connaît que le cœur. La bibliothèque s'écrit à part, petit à petit, et un jour peut-être en Paragraph lui-même.

Décisions (v1.3) : une partie de la bibliothèque est écrite **en Paragraph**, dans `src/library/core.parag` : `max`, `min`, `product`, `reversed`, `capitalize`, `clamp`, `gcd`. Ce fichier est rattaché à chaque programme comme un `use` invisible : ses fonctions publiques s'appellent directement (`clamp(x, 0, 10)`) ou avec `of` pour les mots de la bibliothèque (`max of scores`). Seul ce qui est utilisé est compilé. Une fonction du programme du même nom passe avant. Une fonction de la bibliothèque qui ne peut pas travailler avec les valeurs reçues le dit à l'endroit de l'appel : `"product" cannot work with an array of text: …`.


### 3.1 Types simples (valeurs, copiées avec `=`)

**Entiers**

| Type | Taille | Plage |
|---|---|---|
| `tinyint` | 8 bits | -128 à 127 |
| `smallint` | 16 bits | -32 768 à 32 767 |
| `int` | 32 bits | environ ±2,1 milliards |
| `bigint` | 64 bits | environ ±9,2 × 10¹⁸ (exact jusqu'à 2^53 dans le compilateur actuel) |
| `unsigned tinyint` | 8 bits | 0 à 255 |
| `unsigned smallint` | 16 bits | 0 à 65 535 |
| `unsigned int` | 32 bits | 0 à environ 4,3 milliards |
| `unsigned bigint` | 64 bits | 0 à environ 1,8 × 10¹⁹ |

**Nombres à virgule**

| Type | Rôle | Exemple |
|---|---|---|
| `float` | Virgule flottante, 32 bits | `ratio is float` |
| `decimal` | Virgule flottante, 64 bits (le type à virgule par défaut) | `price is decimal` |
| `exact` | Sans erreur d'arrondi (pour l'argent), au millionième près | `total is exact` |

`0.1 + 0.2` vaut `0.30000000000000004` en `decimal`, mais exactement `0.3` en `exact`.

**Texte et logique**

| Type | Rôle | Exemple |
|---|---|---|
| `letter` | Un caractère | `initial is letter = 'J'` |
| `text` | Une chaîne de caractères | `name is text` |
| `bool` | Vrai ou faux | `ready is bool` |

**Collections simples**

| Type | Rôle | Exemple |
|---|---|---|
| `array of T` | Tableau | `scores is array of int = [12, 15, 9]` |
| `map of K to V` | Dictionnaire clé → valeur, un seul type de valeur | `ages is map of text to int = {"Ana": 30}` |

**Spécial**

Une variable qui accepte **plusieurs types** se déclare avec `can be` au lieu de `is` (section 5.5) :

| Écriture | Rôle |
|---|---|
| `x can be int or nothing` | Un `int`, ou rien |
| `id can be int or text` | L'un ou l'autre |
| `a can be anything` | N'importe quel type : la vérification est désactivée, Paragraph affiche un `hum` |

### 3.2 Objets intégrés

Les objets qui **changent** se partagent avec `has` :

| Objet | Rôle | Création |
|---|---|---|
| `List` | Liste partagée | `new List(2, 2, 3, 4)`, `new List of Book` |
| `Set` | Ensemble sans doublon | `new Set("red", "blue")` |
| `Document` | Données libres, imbriquées, façon JSON (section 7) | `new Document` |
| `File` | Un fichier | `new File("notes.txt")` |
| `Folder` | Un dossier | `new Folder("docs")` |

Les dates, les heures et les durées **ne changent jamais** (`d + 3 days` donne une nouvelle date) : elles se rangent avec `=`, comme les nombres.

| Valeur | Rôle | Création |
|---|---|---|
| `Date` | Un jour | `new Date(2026, 11, 29)` ou `new Date("2026-11-29")` |
| `Time` | Une heure | `new Time(14, 30)` |
| `DateTime` | Un jour et une heure | `new DateTime("2026-11-29 14:30")` |
| `Duration` | Une durée | `new Duration("2h 30m")`, `2 hours + 30 minutes` |

Les dates utilisent par défaut le **format anglais** : saisie `"2026-11-29"`, affichage `November 29, 2026`.

### 3.3 Mots-clés

**Variables et types**

| Mot | Rôle | Exemple |
|---|---|---|
| `is` | Donne un type | `a is int` |
| `always` | Constante | `PI is always 3.14` |
| `can be` … `or` / `anything` | Accepter plusieurs types | `x can be int or nothing` |
| `has` | Pointe vers un objet | `d has new Date(2026, 11, 29)` |
| `new` | Crée un exemplaire d'une classe | `new Person("Ana", 30)` |
| `as` | Renvoie une copie convertie | `b = a as letter` |
| `convert` … `in` | Convertit la variable elle-même | `convert a in letter` |
| `linked` / `unlink` | Tester / casser un lien | `b is linked to a?`, `unlink b` |
| `lock` / `unlock` | Geler / dégeler | `lock settings` |
| `swap` … `and` | Échanger deux valeurs | `swap a and b` |
| `true` / `false` / `nothing` | Valeurs spéciales | |

**Conditions et boucles**

| Mot | Rôle | Exemple |
|---|---|---|
| `if` / `but if` / `else` | Conditions | `if a > 2 do … but if a > 0 do … else do … end` |
| `and` / `or` / `not` | Logique | `if a > 2 and not ready do` |
| `do` … `end` | Bloc exécuté tout de suite | |
| `repeat` … `times` | Répéter n fois | `repeat 3 times do … end` |
| `while` | Tant que | `while a < 10 do … end` |
| `for_each` … `in` | Parcourir | `for_each x in scores do … end` |
| `to` / `step` | Plage de nombres | `for_each i in 1 to 10 step 2 do` |
| `depending_on` … `is` … `otherwise` | Choix multiples | `depending_on day do is "sat" : … end` |
| `until` | Jusqu'à ce que | `repeat until done do … end` |
| `end_here` | Sortir de la boucle tout de suite | `end_here` |
| `skip` | Passer à l'élément suivant | `skip` |

**Fonctions et actions**

| Mot | Rôle | Exemple |
|---|---|---|
| `define` … `with` … `to_do` | Définir une fonction | `define greet with name to_do … end` |
| `to_do` … `end` | Ranger une action pour plus tard | `greeting = to_do … end` |
| `:` | Bloc d'une seule instruction, sur la même ligne | `repeat 3 times: show "hi"` |
| `do_it` | Exécuter une action rangée | `do_it greeting` |
| `return` | Renvoyer une valeur | `return a * 2` |

**Classes et objets**

| Mot | Rôle | Exemple |
|---|---|---|
| `this is class` … `with :` / `close_class` | Définir une classe (un modèle) | `this is class Person with :` |
| `this is object` … `with :` / `close_object` | Définir un objet unique | `this is object settings with :` |
| `this is choice` … `between :` / `close_choice` | Liste de choix fixes | `this is choice Color between: red, green, blue` |
| `this is ability` … `with :` / `close_ability` | Définir une capacité | `this is ability Printable with :` |
| `can` | Une classe possède une capacité | `this is class Book can Printable with :` |
| `from` | Hériter d'une classe | `this is class Student from Person with :` |
| `my` | Désigne l'objet courant | `my name` |
| `private` / `public` | Visibilité | `private balance is exact` |
| `readonly` | Lisible partout, modifiable seulement par la classe | `readonly rating is tinyint` |

`this` n'existe que dans les formules d'ouverture de classe et d'objet.

**Tableaux, listes et texte** (section 6)

| Mot | Rôle | Exemple |
|---|---|---|
| `pick` … `of` | Élément à une position | `pick 1 of tab` |
| `first` / `last` | Premier / dernier | `first of tab`, `last 3 of tab` |
| `to` | Une plage de positions | `tab[2 to 4]` |
| `size` / `position` / `contains` / `empty` | Interroger | `size of tab`, `tab contains 5?` |
| `add` … `to` (`at`) | Ajouter | `add 5 to tab at 1` |
| `put` … `in` … `at` | Ranger à une clé, remplacer un fichier | `put 25 in ages at "Tom"` |
| `remove` … `from` / `all` | Retirer | `remove all 3 from tab` |
| `replace` … `with` … `in` | Remplacer | `replace 3 with 4 in tab` |
| `copy` / `cut` / `truncate` / `clear` | Copier, couper, tronquer, vider | `x = cut pick 1 of tab` |
| `sort` / `descending` / `reverse` / `sorted` / `reversed` / `unique` | Ordonner | `sort tab descending` |
| `sum` / `average` | Calculer | `sum of tab` |
| `join` … `with` / `split` … `by` | Texte ↔ tableau | `join tab with ", "` |
| `where` / `it` / `all` / `count` | Chercher selon une condition | `first of library where title == "Dune"` |
| `top` / `bottom` / `by` | Les plus grands / plus petits, selon un champ | `top 3 of library by pages` |
| `behind` / `ahead of` | Insérer après / avant un élément | `add "Max" behind "Tom" in queue` |
| `next` / `previous` | Voisins dans une liste | `next of "Tom" in queue` |

**Outils du quotidien** (section 14)

| Mot | Rôle | Exemple |
|---|---|---|
| `random` / `shuffle` | Hasard | `random 1 to 6`, `random of players`, `shuffle players` |
| `wait` / `wait until` | Attendre une durée / une condition | `wait 2 seconds`, `wait until ready` |
| `seconds` / `minutes` / `hours` / `days` / `weeks` / `months` / `years` / `milliseconds` | Durées | `d + 3 days` |
| `between` / `before` / `after` | Comparer des dates | `days between d1 and d2` |
| `upper` / `lower` / `capitalize` / `trim` | Transformer du texte | `upper of name` |
| `starts_with` / `ends_with` | Tester du texte | `name starts_with "A"?` |
| `matches` | Comparer à un motif simple | `file.name matches "*.parag"?` |
| `as table` / `in <couleur>` / `bold` | Afficher joliment | `show library as table`, `show "Error" in red` |
| `round` / `rounded` / `floor` / `ceil` / `abs` / `root` | Arrondir et calculer | `round price to 2`, `root of 16` |

**Erreurs et protection** (section 11)

| Mot | Rôle | Exemple |
|---|---|---|
| `hum` | Avertissement : le programme continue | `hum "age looks strange"` |
| `oops` | Déclencher une erreur | `oops "age cannot be negative"` |
| `check` | Vérifier une condition, sinon erreur | `check age >= 0` |
| `try_it` … `if_wrong` | Essayer et rattraper une erreur | `try_it do … if_wrong do … end` |
| `if_good` / `anyway` | Si tout s'est bien passé / dans tous les cas | `if_good: show "ok"` |
| `retry` | Réessayer le bloc `try_it` | `retry 3 times` |
| `test` | Test intégré | `test "addition works" do … end` |
| `pause` (seul) | Point d'arrêt : ouvre le shell pour inspecter | `pause` |
| `safe` | `nothing` au lieu d'une erreur | `x = safe pick 9 of tab` |
| `unsafe` | Retirer les protections dans un bloc | `unsafe do … end` |

**Programme, système et fichiers** (sections 12 et 13)

| Mot | Rôle | Exemple |
|---|---|---|
| `bof` … `end` | En-tête du fichier (Beginning Of File) | `bof name = "Calculator" end` |
| `authorize` / `unauthorize` | Donner / retirer une permission | `authorize files` |
| `show` | Afficher | `show a` |
| `ask` | Demander une saisie | `name = ask("Your name?")` |
| `read` | Lire un fichier | `content = read notes` |
| `get` | Récupérer une page ou des données sur le web | `get "https://…" as Document` |
| `use` | Importer un autre fichier | `use "math.parag"` |
| `launch` | Exécuter un fichier | `launch "hello.parag"` |
| `when` … `is` / `changes` | Réagir à un événement | `watcher has when count changes do … end` |
| `every` | Répéter une action dans le temps | `clock has every 1 seconds do … end` |
| `pause` / `resume` / `stop` | Suspendre / reprendre / arrêter un minuteur ou une réaction | `pause clock` |
| `under` / `above` | Descendre / remonter une hiérarchie (dossiers, Documents) | `all files under docs` |
| `quit` | Terminer le programme proprement | `quit "file not found"` |
| `:end_it` | Arrêt forcé depuis le shell | `:end_it` |
| `:test` | Lancer les tests d'un fichier depuis le shell | `:test "math.parag"` |
| `:resume` | Reprendre après un `pause` | `:resume` |
| `:help` | Afficher la description d'une fonction | `:help double_it` |

### 3.4 Symboles

| Symbole | Se lit | Rôle | Section |
|---|---|---|---|
| `=` | « vaut » | Affectation d'une valeur | 5 |
| `+` `-` `*` `/` | | Calcul | 4 |
| `^` | « puissance » | `2 ^ 3` → 8 | 4 |
| `!` | « factorielle » | `5!` → 120 | 4 |
| `%` | « pour cent » | `price * 20%` | 4.5 |
| `mod` | « modulo » | `10 mod 3` → 1 (c'est un mot) | 4 |
| `==` `!=` `<` `>` `<=` `>=` | | Comparaison | 4 |
| `~` | « presque égal » | `0.1 + 0.2 ~ 0.3?` | 4.6 |
| `?` | « est-ce que » | Pose une question | 4.3 |
| `\|` | « puis » | Enchaîner des étapes | 4.4 |
| `&` | « lié à » | Référence vers une valeur simple | 5.8 |
| `@` | « à l'adresse de » | Identité d'un objet | 5.10 |
| `$` | « du système » | Valeur de l'environnement | 12.3 |
| `.` | « de » | Accès à un champ : `p.age` | 10 |
| `[ ]` | | Position : `tab[1]` | 6 |
| `( )` | | Groupement, appel de fonction | 4, 9 |
| `,` | | Séparateur | |
| `;` | | Plusieurs instructions sur une ligne | 2.1 |
| `#…#` | | Commentaire | 2.2 |
| `{newline}` `{tab}` `{quote}` `{apostrophe}` `{{` `}}` | | Caractères spéciaux dans le texte | 2.6 |
| `` ` `` | | Texte brut | 2.8 |
| `:` | | Arguments nommés `name: "Ana"`, `with :`, branches de `depending_on`, commandes du shell (`:end_it`) | 8, 10, 12 |

---

## 4. Opérateurs

### 4.1 Calcul et comparaison

```
show 2 + 3 * 4         #14#
show (2 + 3) * 4       #20#
show 2 ^ 3             #8#
show 5!                #120 (5 × 4 × 3 × 2 × 1)#
show 10 mod 3          #1#
show 7 / 2             #3.5#
```

Il n'y a **qu'une seule égalité** (`==`) : pas de `===` ni de `!==`.

### 4.2 Priorités (de la plus forte à la plus faible)

| Priorité | Opérateurs |
|---|---|
| 1 | `( )`, `.`, `[ ]`, appel de fonction |
| 2 | `!` (factorielle), `%` (derrière un nombre) |
| 3 | `^` (de droite à gauche : `2 ^ 3 ^ 2` = `2 ^ 9`) |
| 4 | `-` unaire, `&`, `@` |
| 5 | `*` `/` `mod` |
| 6 | `+` `-` |
| 7 | `as` |
| 8 | `<` `>` `<=` `>=` |
| 9 | `==` `!=` `~` |
| 10 | `not` |
| 11 | `and` |
| 12 | `or` |
| 13 | `\|` |

Exemples :
- `a + b as text` convertit le résultat de `a + b`.
- `not a > 2` veut dire `not (a > 2)` : `not` s'applique à toute la comparaison, comme on le lit.
- Une comparaison compare **deux** valeurs : `1 < x < 5` est une erreur, on écrit `1 < x and x < 5`.
- Une constante faite d'un pourcentage (`TAX is always 20%`) s'utilise comme lui : `price + TAX` (v1.5).
- `<` `>` `<=` `>=` comparent deux nombres, ou deux textes / lettres dans l'ordre des codes (`'a' < 'b'`, `"Zoe" < "ana"`) (v1.5).

### 4.3 Le point d'interrogation `?`
Le `?` marque une **question** dont la réponse (`true` ou `false`) est rangée dans une variable. Il est facultatif et sert à la lisibilité.

```
c = d > 3?              #c vaut true si d est plus grand que 3#
ok = a is int?          #est-ce que a est un entier ?#
found = tab contains 5?
```

On n'écrit pas de `?` dans un `if` : on écrit `if d > 3 do`, comme on écrirait « si » dans une phrase.

### 4.4 Enchaîner avec `|`
`|` passe le résultat de gauche à l'étape de droite. On lit dans l'ordre où les choses se passent.

```
top = first 3 of sorted of unique of scores        #se lit de droite à gauche#
top = scores | unique | sorted | first 3           #se lit de gauche à droite#
```

`x | étape` est exactement `étape of x`. Ça marche aussi avec les fonctions : `4 | double_it` vaut `double_it(4)`.

### 4.5 Le pourcentage `%`
`20%` vaut `0.2`. À droite d'un `+` ou d'un `-`, il s'applique à la valeur de gauche :

```
price = 80
show price * 20%        #16#
show price + 10%        #88 : ajoute 10 % du prix#
show price - 10%        #72 : retire 10 % du prix#
```

### 4.6 Presque égal `~`
Les nombres à virgule ont de petites erreurs d'arrondi. `~` compare avec une petite tolérance.

```
show 0.1 + 0.2 == 0.3?   #false#
show 0.1 + 0.2 ~ 0.3?    #true#
```

---

## 5. Variables, valeurs et références

### 5.1 Déclaration (facultative)
Avec `is`. Plusieurs déclarations sur une ligne sont séparées par des virgules.

```
a is int, b is letter, c is decimal, d is Date
```

### 5.2 Déclaration et initialisation

```
a is int = 2
```

### 5.3 Inférence
Une variable affectée sans déclaration prend le type de sa première valeur.

```
c = 2          #c est un int#
```

### 5.4 Vérification
Une fois le type fixé, il ne change plus, sauf avec `convert` (5.11).

```
a is int
a = "hello"    #erreur : a is int, cannot receive a text#
```

### 5.5 `is` est certain, `can be` est possible

| Mot | Sens | Exemple |
|---|---|---|
| `is` | Un seul type, fixé | `age is int` |
| `can be` | Plusieurs types acceptés | `answer can be int or nothing` |

```
id can be int or text
id = 42          #ok#
id = "A-42"      #ok#
id = 3.5         #erreur : id can be int or text, not a decimal#

found can be Book or nothing
found = safe first of library where title == "Dune"
```

`can be anything` accepte tout. C'est possible, mais visible : le compilateur affiche un avertissement.

```
a can be anything      #hum : "a" can be anything (line 1): check its type with "is" before using it#
```

Décisions (v0.15) :
- une valeur qui « peut être » plusieurs types s'affiche, se compare à `nothing`, se donne à une fonction, se renvoie ; pour s'en servir comme d'un `int`, on la **vérifie** d'abord : `if x != nothing`, `if id is int`. Dans le bloc, `x` a le type plus précis (le compilateur suit le chemin du programme : `and`, `else`, `if x == nothing: return`, `x = 5`). Une boucle oublie ce qu'on savait d'une variable qu'elle modifie ; une variable modifiée par un `when` ou un `every` n'est jamais considérée comme vérifiée ;
- `can be anything` ne désactive pas la vérification (contrairement à la première idée) : il faut tester avec `is`. Plus sûr, et presque aussi simple ;
- une variable `… or nothing` déclarée sans valeur vaut `nothing` ;
- une valeur qui peut être `nothing` se range avec `=`, même si c'est un objet (`found = safe first of …`) ;
- une fonction qui donne parfois `T`, parfois `nothing`, donne un `T or nothing` ;
- un `can be` a au plus un type de nombre (`int or decimal` : écrire `decimal`) ;
- décision (v1.0) : un champ peut « être » plusieurs types (`boss can be Person or nothing`, sans valeur : `nothing`), et une liste aussi, avec des parenthèses : `array of (int or nothing)`, `map of text to (int or text)` (`array of int or nothing` veut dire « une liste, ou rien »). Pour vérifier un champ ou une case, on le range d'abord dans une variable : entre deux lignes, un champ peut changer ;
- dans le programme compilé, `T or nothing` est un `T` ordinaire ou une valeur spéciale pour `nothing` ; les autres mélanges sont une « boîte » qui retient son type.

`can be` ne se confond pas avec les capacités (`this is class Book can Printable`) : il est toujours suivi de `be`, et les capacités n'apparaissent que dans l'en-tête d'une classe.

### 5.6 Constantes avec `always`

```
PI is always 3.14
PI = 3         #erreur : PI is always 3.14#
```

### 5.7 `=` copie, `has` partage
C'est la règle centrale de Paragraph. Elle reprend l'idée des pointeurs du C, sans leurs dangers.

**Avec `=`, chaque variable a sa propre copie :**

```
a = [1, 2, 4, 3]
b = a
b[1] = 9
show a         #[1, 2, 4, 3] : a n'a pas changé#
```

**Avec `has`, deux variables pointent vers le même objet :**

```
a has new List(2, 2, 3, 4)
b has a
add 5 to b
show a         #[2, 2, 3, 4, 5] : a voit le changement#
```

Règles :
- Les types simples s'utilisent avec `=`.
- Les objets (objets intégrés, exemplaires de classes, objets uniques) s'utilisent avec `has`.
- Mélanger est une erreur : `d = new Date(…)` donne `Date is an object, use "has"`.
- Décision (v0.14) : `=` copie un tableau ou un dictionnaire **en profondeur** : les tableaux qu'il contient sont copiés aussi. Une liste lue dans une case (`row = grid[1]`) ou dans un champ (`b = shelf.books`) est copiée de la même façon. Les objets qu'il contient restent partagés.

### 5.8 `&` : lier une valeur simple
`&` crée un lien vers une variable simple.

```
a = 5
b = &a          #b est lié à a#
b = 10
show a          #10#
```

Son usage principal : une fonction qui modifie la variable qu'on lui donne (section 9.5).

Règle : `has` pour les objets, `&` pour les valeurs simples.

### 5.9 `linked` et `unlink`

```
show b is linked?          #true#
show b is linked to a?     #true#

unlink b                   #b garde sa valeur actuelle mais devient indépendant#
b = 20
show a                     #10 : a ne bouge plus#
```

Avec un objet, `unlink b` donne à `b` sa propre copie : c'est `b has copy of a`, mais après coup.

Décisions (v0.16) : `b = &a` crée `b` (on ne lie pas une variable qui existe déjà, mais on peut relier `b` à une autre). `&` lie des valeurs simples ; pour un objet, `b is linked to a` dit si les deux variables désignent le même objet. `b is linked` sur une variable faite avec `=` vaut `false`.

### 5.10 `@` : l'identité d'un objet
`==` compare le **contenu**, `@` compare **l'objet lui-même** (son adresse).

```
a has new List(1, 2)
b has a
c has copy of a

show a == c?            #true : même contenu#
show @a == @b?          #true : même objet#
show @a == @c?          #false : c est une copie#

show @a                 #@1f3a : l'adresse, utile pour déboguer#
```

### 5.11 `as` et `convert … in …`

| | Modifie la variable ? | Exemple |
|---|---|---|
| `a as letter` | Non, renvoie une copie convertie | `b = a as letter` |
| `convert a in letter` | Oui, `a` change de type | `convert a in letter` |

```
a is int = 2
b = a as letter         #b vaut '2', a reste l'int 2#
convert a in letter     #a devient la letter '2'#

n = "42" as int         #42#
t = 3.7 as int          #3 : on garde la partie entière#

show 255 as hex         #"FF"#
show 255 as binary      #"11111111"#
show d as "dd/mm/yyyy"  #"29/11/2026"#
show tab as text        #"[1, 2, 3]"#
```

`convert` est **la seule façon** de changer le type d'une variable.

Ce qui n'est pas convertible donne une erreur claire : `12 as letter` donne `12 has two digits, it cannot be one letter, use "as text"`.

### 5.12 `lock` et `unlock`
`always` fige pour toujours. `lock` gèle une variable ou un objet **pour un temps**.

```
lock settings
settings.theme = "light"   #erreur : settings is locked#
unlock settings
settings.theme = "light"   #ok#
```

Décisions (v0.16) : sur un **objet**, le verrou suit l'objet (toutes les variables qui le partagent, et même ses propres fonctions, sont refusées). Sur une **variable**, il empêche de lui donner une nouvelle valeur et de la modifier (`add`, `sort`…) ; une variable qui peut être verrouillée ne se donne pas avec `&`. Le message : `"settings" is locked: write "unlock settings" first`.

### 5.13 Dépassement de capacité
Sortir de la plage d'un type est une **erreur**, jamais un résultat silencieusement faux.

```
small is tinyint = 120
small = small + 10     #erreur : 130 does not fit in a tinyint (-128 to 127)#
big = small as bigint  #changer de type volontairement#
```

### 5.14 Échanger deux valeurs avec `swap`

```
a = 1
b = 2
swap a and b
show a         #2#
show b         #1#
```

Marche aussi avec deux positions d'un tableau : `swap tab[1] and tab[3]`.

---

## 6. Tableaux, listes et texte

### 6.1 Les positions commencent à 1
On compte comme dans la vie : le premier élément est à la position 1.

```
tab = [10, 20, 30, 40, 50]

show tab[1]            #10#
show pick 1 of tab     #10, même chose en mots#
show first of tab      #10#
show last of tab       #50#
```

Erreurs claires :
- `tab[0]` : `positions start at 1`
- `tab[9]` : `tab has 5 items, there is no item 9`

Décision (v0.14) : un tableau peut contenir des tableaux ou des dictionnaires (`array of array of int`, `map of text to array of int`, sur autant de niveaux qu'on veut). On lit `grid[2][3]`, on change `grid[2][3] = 5`, on modifie une ligne avec `add 7 to grid[2]`. Deux tableaux se comparent par contenu (`contains`, `position of`, `remove`, `unique`, `==`), mais ne se trient pas. Une `List` ou un `Set` contient des valeurs simples ou des objets, pas de tableaux.

### 6.2 Lire

| Forme | Résultat | Exemple avec `tab = [10, 20, 30, 40, 50]` |
|---|---|---|
| `tab[n]` / `pick n of tab` | L'élément à la position n | `pick 2 of tab` → `20` |
| `first of tab` / `last of tab` | Le premier / le dernier | `last of tab` → `50` |
| `tab[a to b]` / `pick a to b of tab` | Une partie (vide quand `b = a - 1`, avec `a` jusqu'à `size of tab + 1`, v1.7) | `tab[2 to 4]` → `[20, 30, 40]` |
| `first n of tab` / `last n of tab` | Les n premiers / derniers | `first 2 of tab` → `[10, 20]` |
| `size of tab` | Le nombre d'éléments | `5` |
| `position of x in tab` | La position de x (`nothing` si absent) | `position of 30 in tab` → `3` |
| `next of x in tab` / `previous of x in tab` | L'élément juste après / avant x (`nothing` au bout) | `next of 20 in tab` → `30` |
| `tab contains x?` | Est-ce que x est dedans ? | `tab contains 20?` → `true` |
| `tab is empty?` | Est-ce vide ? | `false` |

`contains` et non `has` : `has` est réservé aux références.

### 6.3 Ajouter

```
add 60 to tab                  #à la fin#
add 5 to tab at 1              #à la position 1#
add [70, 80] to tab            #plusieurs d'un coup#
```

Insérer **par rapport à un élément** plutôt qu'à une position :

```
queue = ["Ana", "Tom", "Lea"]
add "Max" behind "Tom" in queue       #["Ana", "Tom", "Max", "Lea"]#
add "Zoe" ahead of "Ana" in queue     #["Zoe", "Ana", "Tom", "Max", "Lea"]#
```

`behind` = juste après, `ahead of` = juste avant. Si l'élément de référence n'existe pas : `"Bob" is not in queue`.

### 6.4 Retirer

```
remove 30 from tab             #retire la première valeur 30#
remove all 30 from tab         #retire toutes les valeurs 30#
remove pick 2 of tab           #retire l'élément à la position 2#
remove pick 2 to 4 of tab      #retire les positions 2 à 4#
clear tab                      #vide tout#
```

`remove 30 from tab` parle d'une **valeur**, `remove pick 2 of tab` d'une **position**.

### 6.5 Remplacer

```
tab[2] = 99
replace 30 with 33 in tab
replace all 30 with 33 in tab
```

### 6.6 Copier, couper, tronquer

| Forme | Effet | Exemple avec `tab = [10, 20, 30, 40, 50]` |
|---|---|---|
| `copy of tab` | Une copie indépendante | `b has copy of my_list` |
| `cut pick n of tab` | Retire l'élément **et le renvoie** | `x = cut pick 1 of tab` → `x` vaut `10` |
| `cut pick a to b of tab` | Retire une partie et la renvoie | `part = cut pick 2 to 3 of tab` |
| `truncate tab to n` | Garde seulement les n premiers | `truncate tab to 2` → `[10, 20]` |

### 6.7 Ordonner

```
sort tab                       #ordre croissant#
sort tab descending            #ordre décroissant#
sort library by pages          #des objets, triés selon un champ#
reverse tab                    #inverse l'ordre#

s = sorted of tab              #copie triée#
r = reversed of tab            #copie inversée#
u = unique of tab              #copie sans doublons#
```

### 6.8 Combiner et calculer

| Forme | Résultat |
|---|---|
| `tab + other` | Les deux à la suite |
| `sum of tab` / `average of tab` | La somme / la moyenne |
| `top of tab` / `bottom of tab` | Le plus grand / le plus petit (section 6.11) |
| `join tab with ", "` | Un `text` : `"10, 20, 30"` |
| `split "a,b,c" by ","` | Un tableau : `["a", "b", "c"]` |

### 6.9 Le texte se manipule comme un tableau

```
name = "Paragraph"

show first of name             #'P'#
show first 4 of name           #"Para"#
show size of name              #9#
show name contains "graph"?    #true#
add "!" to name                #"Paragraph!"#
truncate name to 4             #"Para"#
```

### 6.9b Rien trouvé

Décision (v0.15) : sans `safe`, `first of … where`, `last of … where`, `pick`, `next of` et `previous of` donnent une **erreur** quand il n'y a rien (c'est le plus souvent une erreur du programme) ; avec `safe`, ils donnent `nothing`. `position of` continue de donner `0` quand l'élément est absent : les positions commencent à 1, et `0` se teste sans vérification.

### 6.9c Transformer chaque élément : `each … becomes`

```
prices = [10, 20, 30]
with_tax = each p of prices becomes p * 1.2     #[12, 24, 36] : une nouvelle liste#
letters = each l of "abc" becomes upper of l    #["A", "B", "C"]#
```

Décision (v1.0) : `each … becomes` donne toujours une **nouvelle** liste ; la liste de départ ne change pas. Il marche sur un `array`, une `List`, un `Set` ou un texte (lettre par lettre).

### 6.10 Chercher avec `where`
`where` garde seulement les éléments qui respectent une condition.

```
scores = [12, 7, 15, 7, 20]

dune has first of library where title == "Dune"
newest has last of library where status == Status.finished
long_ones = all of library where pages > 300
n = count of library where status == Status.to_read

big = all of scores where it > 10           #[12, 15, 20]#
first_small = first of scores where it < 10 #7#
```

| Forme | Résultat |
|---|---|
| `first of tab where …` | Le premier élément qui correspond, ou `nothing` |
| `last of tab where …` | Le dernier élément qui correspond, ou `nothing` |
| `all of tab where …` | Un tableau de tous les éléments qui correspondent |
| `count of tab where …` | Combien d'éléments correspondent |

Dans la condition :
- pour des objets, on écrit directement le nom du champ : `title == "Dune"` veut dire « le titre de l'élément vaut Dune » ;
- pour des valeurs simples, `it` désigne l'élément : `it > 10`.

Ça se combine avec `|` : `scores | all where it > 10 | sorted`.

### 6.11 Les plus grands et les plus petits : `top` et `bottom`
`first` et `last` parlent de **position**, `top` et `bottom` de **valeur**.

```
scores = [12, 7, 15, 7, 20]

show first 2 of scores          #[12, 7] : les 2 premiers dans l'ordre#
show top 2 of scores            #[20, 15] : les 2 plus grands#
show bottom 2 of scores         #[7, 7] : les 2 plus petits#
show top of scores              #20 : le plus grand#
show bottom of scores           #7 : le plus petit#

longest = top 3 of library by pages
```

Pour des objets, `by` indique le champ à comparer.

---

## 7. Dictionnaires et documents

### 7.1 `map` : un dictionnaire simple
Un seul type de clé, un seul type de valeur.

```
ages = {"Ana": 30}
put 25 in ages at "Tom"        #{"Ana": 30, "Tom": 25}#
show pick "Tom" of ages        #25#
show ages contains "Ana"?      #true#
remove "Ana" from ages
```

### 7.2 `Document` : des données libres
Pas de forme imposée, des types mélangés, de l'imbrication sur plusieurs niveaux, et la lecture / l'écriture JSON intégrées.

```
user has new Document
user.name = "Ana"
user.address.city = "Paris"          #le niveau "address" se crée tout seul#
user.tags = ["admin", "dev"]

put user in new File("user.json")    #sauvegardé en JSON#

other has read new File("user.json") as Document
show other.address.city              #Paris#

show keys of user                    #["name", "address", "tags"] : le premier niveau#
show all keys under user             #["name", "address", "address.city", "tags"] : tous les niveaux#
```

| | Classe | Objet unique | `map` | `Document` |
|---|---|---|---|---|
| Forme fixée à l'avance | Oui | Oui | Non | Non |
| Fonctions (`define`) | Oui | Oui | Non | Non |
| Types de valeurs | Déclarés | Déclarés | Un seul | Mélangés |
| Imbrication | Via d'autres objets | Via d'autres objets | Non | Directe |
| JSON | À programmer | À programmer | Non | Natif |

---

## 8. Structures de contrôle

### 8.0 Deux façons d'écrire un bloc : `do … end` ou `:`

| Forme | Quand | Exemple |
|---|---|---|
| `do` … `end` | Plusieurs instructions | `repeat 3 times do` … `end` |
| `:` + une instruction **sur la même ligne** | Une seule instruction | `repeat 3 times: show "hi"` |

La règle est la même partout : `if`, `but if`, `else`, `repeat`, `while`, `for_each`, `define`, `to_do`, les branches de `depending_on`.

```
repeat n times: show "Hello {name}"
if age >= 18: show "adult"
while count < 10: count = count + 1
for_each i in 1 to 3: show i
define double_it with n: return n * 2
```

Avec `do … end`, pour les gros blocs :

```
repeat n times do
  show "Hello {name}"
  count = count + 1
end
```

Un `:` en **fin de ligne** ouvre au contraire un bloc qui a sa propre fin : l'en-tête d'une classe (`with :` … `close_class`) ou une branche de `depending_on` (jusqu'à la branche suivante).

Un `if` écrit avec `:` tient sur **une** ligne et reste seul : il n'a ni `but if` ni `else` (décision v1.5). Pour plusieurs cas, on écrit le `if` avec `do … end`. Ainsi, un `else` appartient toujours au `if … do` qui l'entoure : pas de « else qui pend ».

```
if age < 13: show "child"
else: show "adult"            #erreur : a one-line "if …:" cannot have an "else"#
```

### 8.1 Condition

```
if age < 13 do
  show "child"
but if age < 18 do
  show "teenager"
else do
  show "adult"
end
```

Les `but if` et le `else` sont facultatifs. Tous les cas s'écrivent avec `do`, et un seul `end` ferme le tout.

### 8.1b Une variable vit dans son bloc

Décision (v1.5) : une variable créée dans un bloc (`if`, une boucle, `try_it`, `unsafe`, `when`, `every`) n'existe que dans ce bloc. Deux blocs peuvent donc avoir chacun leur variable du même nom, même de types différents. Une variable qui reçoit une valeur dans **tous** les cas d'un `if … else` (ou d'un `depending_on … otherwise`), avec le même type, existe après :

```
if member do
  status = "member"
else do
  status = "guest"
end
show status              #status existe : elle a une valeur dans tous les cas#
```

Dans un `try_it`, ce que crée `try_it` se lit dans `if_good` ; `if_wrong` a son propre bloc (avec `problem`).

### 8.2 Boucles
`while` répète **tant que** la condition est vraie, `repeat until` **jusqu'à ce qu'elle** le devienne.

```
repeat 3 times do
  show "hello"
end

while a < 10 do
  a = a + 1
end

repeat until a == 10 do
  a = a + 1
end

for_each x in scores do
  show x
end
```

Le compteur d'un `for_each` (ici `x`) se lit mais ne se change pas, et n'existe que dans la boucle : après elle, le nom est libre (v1.5).

### 8.3 Plages de nombres
`a to b` crée la suite des nombres de a à b, bornes comprises.

```
for_each i in 1 to 5 do
  show i               #1, 2, 3, 4, 5#
end

for_each i in 0 to 100 step 25 do
  show i               #0, 25, 50, 75, 100#
end

for_each i in 3 to 1 step -1 do
  show i               #3, 2, 1 : à rebours avec un pas négatif#
end

for_each i in 1 to 0 do
  show i               #rien : la fin est déjà dépassée#
end
```

Décision (v1.6) : une plage avance de son pas (1 par défaut) ; elle ne compte à rebours que si le pas est négatif. Ainsi `for_each k in 1 to size of t` ne fait aucun tour quand `t` est vide. Un pas de zéro est une erreur.

### 8.4 Choix multiples avec `depending_on`
Plus lisible qu'une longue suite de `but if` quand on compare **une seule valeur** à plusieurs possibilités.

```
depending_on day do
  is "sat", "sun" :
    show "weekend"
  is "mon" :
    show "back to work"
  otherwise :
    show "weekday"
end

depending_on age do
  is 0 to 12 :
    show "child"
  is 13 to 17 :
    show "teenager"
  otherwise :
    show "adult"
end
```

Une branche d'une seule instruction tient sur une ligne :

```
depending_on day do
  is "sat", "sun": show "weekend"
  is "mon": show "back to work"
  otherwise: show "weekday"
end
```

- Chaque branche commence par `is` suivi d'une ou plusieurs valeurs, ou d'une plage.
- Une seule branche s'exécute : la première qui correspond.
- `otherwise` est facultatif.
- Les valeurs doivent être du même genre que la valeur comparée : `depending_on age` (un nombre) n'accepte pas `is "sat"`.

### 8.5 Sortir ou sauter dans une boucle

```
for_each x in scores do
  if x == 0 do
    skip               #passe à l'élément suivant#
  end
  if x < 0 do
    end_here           #sort de la boucle#
  end
  show x
end
```

---

## 9. Fonctions et actions

### 9.1 Fonctions
Définition avec `define … with … to_do`, appel avec des parenthèses, comme `f(x)` en maths.

```
define double_it with n to_do
  return n * 2
end

define plus with a, b to_do
  return a + b
end

show double_it(4)              #8#
show plus(double_it(2), 1)      #5#
```

Une fonction sans paramètre s'écrit sans `with` : `define hello to_do … end`, appelée avec `hello()`.

Une fonction d'une seule instruction tient sur une ligne, avec `:` à la place de `to_do … end` :

```
define double_it with n: return n * 2
define min_max with tab: return bottom of tab, top of tab
define hello: show "Hello!"
```

Les parenthèses restent obligatoires, même vides : elles montrent qu'on **exécute** une fonction. `book.title` est une donnée, `book.describe()` est une action.

### 9.1b Ce qu'une fonction voit

Une fonction ne voit que **ses paramètres, ses propres variables et les constantes** (`always`) du programme. Elle ne voit pas les variables du programme principal : pour qu'elle en modifie une, on la lui donne avec `&` (section 9.5).

```
PI is always 3.14
radius = 2

define area with r: return PI * r ^ 2     #ok : PI est une constante, r un paramètre#
define wrong: return PI * radius ^ 2      #erreur : radius est une variable du programme#
```

Les paramètres n'ont pas besoin de type : le compilateur fabrique une version de la fonction pour chaque combinaison de types utilisée (`double_it(4)` et `double_it(2.5)` sont deux versions). Une fonction peut s'appeler elle-même, à condition que le cas simple vienne d'abord (`if n <= 1: return 1`). Les fonctions se définissent au niveau principal du fichier, et peuvent être appelées avant leur définition. Une fonction jamais appelée donne un `hum`.

### 9.2 Paramètres par défaut
Un paramètre peut avoir une valeur par défaut, utilisée quand on ne la donne pas.

```
define greet with name = "friend", n = 1 to_do
  repeat n times do
    show "Hello {name}"
  end
end

greet()                        #Hello friend#
greet("Ana")                   #Hello Ana#
greet("Ana", n: 3)         #arguments nommés, comme pour new#
```

Les paramètres avec une valeur par défaut se placent après les autres.

Décision (v1.6) : un paramètre peut dire son type, comme une déclaration : `define collect with items, into is array of text = []`. La valeur donnée doit lui convenir (sinon : `"into" is array of text, it cannot receive …`), et la fonction voit ce type ; c'est ce qui permet une valeur par défaut vide. Sans type écrit, un paramètre prend le type de la valeur reçue, et chaque façon d'appeler la fonction est vérifiée à part.

Décision (v1.6) : une fonction écrite dans le fichier principal ne peut pas donner une valeur à un nom qui est aussi une variable du programme (pour ne pas croire la changer) ; une fonction d'un fichier utilisé avec `use` ne connaît pas les variables du programme, et peut avoir les siennes, du même nom.

### 9.3 Renvoyer plusieurs valeurs

```
define min_max with tab to_do
  return bottom of tab, top of tab
end

low, high = min_max([12, 7, 20])
show low       #7#
show high      #20#
```

Les valeurs sont séparées par des virgules, au retour comme à la réception. (`and` est réservé à la logique : `return a and b` voudrait dire « a et b sont vrais ».)

### 9.3b Dire ce qu'une fonction donne : `gives`

```
define parse_expression with tokens gives Node to_do … end
define bounds with t gives int, int: return bottom of t, top of t
define find with t, x gives int or nothing to_do … end
```

Décision (v1.5) : `oops` et `quit` terminent un chemin, comme `return` : une fonction qui finit toujours par `oops` peut annoncer ce qu'elle donnerait (`define fail with m gives Node: oops m`, puis `return fail("…")`). Un objet parmi plusieurs résultats est partagé, comme avec `has` : `node, ok = parse_value()`. `gives` est facultatif. Sans lui, Paragraph devine le résultat d'après les `return` (une fonction qui s'appelle elle-même met alors son cas simple en premier). Avec lui, la fonction peut s'appeler n'importe où, ou s'appeler avec une autre (`is_even` / `is_odd`), et chaque `return` est vérifié. `gives` n'est pas un mot réservé. En français : `donne`.

### 9.4 Décrire une fonction pour `:help`
Si la première ligne d'une fonction est un texte seul, il sert de description.

```
define double_it with n to_do
  "Doubles a number."
  return n * 2
end
```

Dans le shell :

```
> :help double_it
double_it with n — Doubles a number.
```

Ça marche aussi pour les classes et les capacités : le premier texte après `with :` les décrit.

### 9.5 Paramètres modifiables avec `&`
Par défaut, une fonction reçoit une copie. Avec `&`, elle reçoit un lien et peut modifier la variable d'origine.

```
define increment with &n to_do
  n = n + 1
end

score = 7
increment(&score)
show score      #8#
```

Le `&` est écrit dans la définition **et** dans l'appel : en lisant `increment(&score)`, on sait que `score` peut changer.

### 9.6 `to_do` range, `do_it` exécute
`to_do` range du code pour plus tard. `do` l'exécute tout de suite (`if`, `while`, `repeat`).

```
greeting = to_do
  show "Hello!"
end

greeting = to_do: show "Hello!"      #la même chose, sur une ligne#

do_it greeting          #Hello!#

button.on_click = to_do
  show "clicked"
end
```

### 9.7 Des actions qui prennent des valeurs, et des fonctions données en valeur

```
double = to_do with n: return n * 2
show double(21)                          #42#

limit = 10
big_enough = to_do with x: return x > limit
limit = 100
show big_enough(12)                      #true : l'action a gardé limit = 10#

define make_adder with n to_do
  return to_do with x: return x + n
end
add5 = make_adder(5)
show add5(3)                             #8#

define apply_twice with f, x to_do
  return f(f(x))
end
define triple with n: return n * 3
show apply_twice(triple, 2)              #18 : une fonction, écrite sans parenthèses#
```

Décisions (v1.1) :
- `to_do with a, b` donne des paramètres à une action ; elle peut `return` des valeurs ; on l'appelle `f(3)` (ou `do_it f` si elle ne prend rien) ;
- une action lit les variables qui l'entourent sous forme de **copies**, faites quand elle est créée (règle d'or « `=` copie ») ; elle peut les lire, pas les changer. Un objet est partagé : ses champs peuvent changer. Les constantes sont toujours visibles ;
- le nom d'une fonction écrit sans parenthèses est une valeur : on peut la ranger ou la donner à une fonction ;
- chaque `to_do` a son propre type ; une fonction qui reçoit une action est compilée pour cette action : l'appel à l'intérieur est direct ;
- décision (v1.2) : une liste ou une variable peut mêler des actions écrites séparément et des fonctions (`ops = [add_one, triple]`, ou `f = …` deux fois) ; elles prennent le même nombre de valeurs et donnent le même genre de résultat. Pendant l'exécution, chaque action porte son numéro, et l'appel choisit la bonne version dans une table ;
- décision (v1.2) : après `by`, `sorted of`, `sort`, `top of` et `bottom of` acceptent une règle (une action, une fonction, ou `to_do with x: …` écrit sur place) qui donne un nombre ou un texte pour chaque élément ; `by age` reste un champ quand il existe.

---

## 10. Classes et objets

### 10.1 Définir une classe (un modèle)

```
this is class Person with :
  name is text, age is int = 0,

  define greet to_do
    show "Hello, I am {my name}, {my age} years old"
  end

  define birthday to_do
    my age = my age + 1
  end
close_class
```

- La définition s'ouvre par `this is class <Nom> with :` et se ferme par `close_class`.
- Les champs se déclarent avec `is`, séparés par des virgules ou des retours à la ligne.
- `my` désigne l'objet courant : `my name` se lit « mon nom ».

### 10.2 Créer des exemplaires avec `new`

```
ana has new Person(name: "Ana", age: 30)
tom has new Person(name: "Tom")

ana.greet()            #Hello, I am Ana, 30 years old#
ana.birthday()
show ana.age           #31#
```

### 10.3 Personnaliser la création
Une fonction spéciale `create` s'exécute à la création de l'exemplaire.

```
this is class Account with :
  owner is text, balance is exact = 0,

  define create with owner to_do
    my owner = owner
  end
close_class

acc has new Account("Ana")
```

### 10.3b Prendre plusieurs champs : `take`

```
take name, age from ana            #name = ana.name, age = ana.age#
take name as who from ana          #un autre nom#
take host, port from config        #un dictionnaire à clés texte : config["host"]…#
```

Décision (v1.5) : la déstructuration, en mots. `take … from` lit une variable ou un champ (un objet, un dictionnaire à clés texte, un `Document`) ; un champ qui contient un objet est partagé, comme avec `has`. Les champs privés restent privés. `take` n'est pas un mot réservé : il ne compte qu'au début d'une ligne, suivi d'un nom puis de `,`, `as` ou `from`. En français : `extrais`.

### 10.4 `private` et `public`
Tout est public par défaut. `private` cache un champ ou une fonction à l'extérieur de la classe.

```
this is class Account with :
  owner is text,
  private balance is exact = 0,

  define deposit with amount to_do
    check amount > 0
    my balance = my balance + amount
  end
close_class

acc has new Account(owner: "Ana")
acc.deposit(50)            #ok#
acc.balance = 1000000      #erreur : balance is private#
```

Entre fichiers, c'est l'inverse : seul ce qui est marqué `public` est visible depuis un autre fichier (section 12.5).

### 10.5 `readonly` : lisible partout, modifiable seulement par la classe
Entre `public` et `private` : tout le monde peut **lire** le champ, mais seules les fonctions de la classe peuvent le **modifier**.

```
this is class Book with :
  title is text,
  readonly rating is tinyint = 0,

  define rate with stars to_do
    my rating = stars          #ok : on est dans la classe#
  end
close_class

b has new Book(title: "Dune")
b.rate(4)
show b.rating                  #4 : on peut lire#
b.rating = 5                   #erreur : rating is readonly#
```

| | Lire de l'extérieur | Modifier de l'extérieur |
|---|---|---|
| (par défaut) | Oui | Oui |
| `readonly` | Oui | Non |
| `private` | Non | Non |

### 10.6 Définir un objet unique
Un seul exemplaire, pas de `new`.

```
this is object settings with :
  theme is text = "dark",
  lang is text = "en",
close_object

show settings.theme    #dark#
```

### 10.7 Listes de choix fixes avec `choice`
Pour une valeur qui ne peut prendre que quelques possibilités connues à l'avance.

```
this is choice Color between :
  red, green, blue
close_choice

c = Color.red

if c == Color.red do
  show "stop"
end

for_each col in Color do
  show col             #red, green, blue#
end

depending_on c do
  is Color.red :
    show "stop"
  is Color.green :
    show "go"
  otherwise :
    show "wait"
end
```

`c = Color.pink` donne une erreur : `Color has no choice "pink" (red, green, blue)`.

On écrit `between` (« un choix entre rouge, vert et bleu ») plutôt que `with`, réservé aux classes qui *ont* des champs. Une liste courte tient sur une ligne, sans `close_choice`, comme pour tout bloc écrit avec `:` :

```
this is choice Size between: small, medium, large
```

### 10.8 Héritage

```
this is class Student from Person with :
  school is text
close_class
```

`Student` récupère tout ce que `Person` contient, et ajoute `school`.

Décisions (v0.16) : un `Student` va partout où on attend une `Person` (variable, liste, paramètre). Chaque objet connaît sa vraie classe : `p.hello()` appelle la version de `Student` si elle existe, même depuis une fonction de `Person` (`my hello()`). Une fonction écrite à nouveau dans une classe enfant garde le même nombre de paramètres. `if p is Student` vérifie la vraie classe ; dans le bloc, `p` est un `Student`. `==` compare deux objets de classes parentes par leur contenu (et leur vraie classe).

### 10.9 Capacités avec `ability` et `can`
Une capacité dit ce qu'une classe **sait faire**, sans dire comment. Elle liste des fonctions sans corps.

```
this is ability Printable with :
  define print
close_ability

this is class Book can Printable with :
  title is text,
  define print to_do
    show "Book: {my title}"
  end
close_class

this is class Invoice can Printable with :
  total is exact,
  define print to_do
    show "Invoice: {my total}"
  end
close_class
```

Des objets différents qui savent tous `print` peuvent alors être traités ensemble :

```
things = [new Book(title: "Dune"), new Invoice(total: 42)]
for_each t in things do
  t.print()
end

show things[1] can Printable?  #true#
```

- Une classe qui annonce `can Printable` sans définir `print` donne une erreur : `Book can Printable but does not define "print"`.
- Plusieurs capacités : `can Printable, Comparable`.
- Avec l'héritage : `this is class Novel from Book can Printable with :`.

Décisions (v0.16) : une capacité s'utilise comme un type (`p is Printable`, `array of Printable`) ; elle n'a pas de champs (il faut vérifier `if t is Book` avant de lire `t.title`). Une liste de deux classes qui partagent une capacité est une liste de cette capacité. Une fonction d'une capacité s'appelle avec des valeurs sans nom (chaque classe peut nommer ses paramètres autrement). Dans le programme compilé, une table *classe → routine* choisit la bonne version pendant l'exécution.

---

## 11. Erreurs et protection

### 11.1 `hum` : un avertissement
Le programme signale quelque chose de douteux, puis **continue**. Les `hum` s'affichent à part, en jaune.

```
if age > 120 do
  hum "age looks strange: {age}"
end
```

### 11.2 `oops` : une erreur
Le programme s'arrête, sauf si l'erreur est rattrapée (11.4).

```
if age < 0 do
  oops "age cannot be negative"
end
```

### 11.3 `check` : vérifier une condition

```
check age >= 0
check age >= 0, "age cannot be negative"
```

### 11.4 `try_it` … `if_wrong` : rattraper une erreur

```
try_it do
  content = read notes
if_wrong with problem do
  hum "could not read notes: {problem}"
  content = ""
end
```

`retry` relance le bloc `try_it`, avec un nombre d'essais maximum :

```
try_it do
  page = download("https://example.com")
if_wrong do
  wait 2 seconds
  retry 3 times                #après 3 échecs, l'erreur continue son chemin#
end
```

`if_good` s'exécute **seulement si rien n'a échoué**, et `anyway` s'exécute **dans tous les cas**, erreur ou pas. Les deux sont facultatifs, dans cet ordre : `try_it`, `if_wrong`, `if_good`, `anyway`.

```
try_it do
  page = download("https://example.com")
if_wrong do
  wait 2 seconds
  retry 3 times
if_good do
  show "downloaded!"
anyway do
  show "finished trying"
end
```

Avec `:` pour les cas d'une seule instruction :

```
try_it: content = read notes
if_wrong: content = ""
if_good: show "notes loaded"
```

| Bloc | Quand il s'exécute |
|---|---|
| `try_it` | Toujours, en premier |
| `if_wrong` | Si `try_it` a échoué |
| `if_good` | Si `try_it` a réussi |
| `anyway` | À la fin, dans tous les cas (pour fermer un fichier, rendre une ressource…) |

### 11.5 `safe` : ne jamais planter
En cas de problème, l'expression vaut `nothing` au lieu de déclencher une erreur.

```
x = safe pick 9 of tab     #nothing#
n = safe "abc" as int      #nothing#
```

Le résultat peut valoir `nothing` : `x can be int or nothing`.

Décision (v0.15) : `safe` rattrape **toute** erreur de l'expression (y compris dans une fonction qu'elle appelle, ou un `oops`), comme un petit `try_it`.

### 11.6 `unsafe` : retirer les protections
Pour qui sait ce qu'il fait. Ce qui est dangereux reste visible dans le code.

```
unsafe do
  small is tinyint = 127
  small = small + 1        #pas d'erreur : repart à -128#
  show @small + 1          #calcul sur les adresses, comme en C#
end
```

Décision (v0.13) : dans `unsafe`, (1) un entier de taille fixe qui dépasse « fait le tour » au lieu de donner une erreur (aussi pour `as tinyint` et les nombres écrits tels quels) ; (2) `@` marche sur n'importe quelle variable et donne l'adresse où elle vit ; (3) une adresse se déplace d'un nombre entier d'octets (`@x + 8`, `@x - 8`). Les adresses se comparent avec `==` et `!=` seulement. Rien d'autre n'est retiré : les positions de tableau restent vérifiées (les retirer abîmerait la mémoire sans prévenir).

### 11.7 Tests intégrés avec `test`
Un test vérifie qu'une partie du programme fait ce qu'on attend. Les tests s'écrivent dans le même fichier que le code et ne s'exécutent **que** quand on les demande.

```
define plus with a, b to_do
  return a + b
end

test "addition works" do
  check plus(2, 3) == 5
  check plus(-1, 1) == 0
end

test "decimals are close enough" do
  check plus(0.1, 0.2) ~ 0.3
end
```

Depuis le shell :

```
:test "math.parag"
```

Sortie :

```
✓ addition works
✓ decimals are close enough
2 tests passed
```

Un `launch` normal ignore les blocs `test`.

### 11.8 Déboguer avec `pause`
`pause` seul, sans rien derrière, est un **point d'arrêt** : le programme s'arrête et le shell s'ouvre. On peut inspecter les variables, puis reprendre.

```
total = sum of scores
pause
show "done"
```

Dans le shell :

```
paused at line 2
> show total
54
> :resume
done
```

Décisions (v0.18) : à chaque `pause`, le compilateur écrit la liste des variables visibles (avec leur type) ; le programme lit alors des commandes : un nom (`total`, `show total`, `p.name`, `tab[2]`, `ages["Tom"]`), `:vars`, `:resume`, `:end_it` (arrête le programme, code 1). Ce ne sont pas des calculs : seulement des lectures. Sans clavier (entrée terminée), le programme reprend tout seul. Le compilateur affiche un `hum` pour chaque `pause` restant.

---

## 12. Le programme

### 12.1 L'en-tête `bof`
*Beginning Of File*, en miroir de EOF (*End Of File*). Facultatif, tout en haut du fichier. On y écrit avec `=`.

```
bof
  name = "Backup"
  author = "Ana"
  version = "0.1"
  authorize files, system
end
```

### 12.1b Écrire en français

```
bof
  langue = "fr"
fin

âge = 17
si âge < 18 faire
  montre "mineur"
sinon faire
  montre "majeur"
fin
pour_chaque n dans [1, 2] : montre n
```

Décisions (v1.3) : `langue = "fr"` (ou `language = "fr"`) dans le `bof` fait lire le fichier en français ; chaque mot français est remplacé par le mot anglais qu'il représente, avant tout le reste (la table est dans `src/french.js` et dans le chapitre 18 du guide). Les mots anglais restent valables. Les noms peuvent avoir des accents (dans toutes les langues). En français, `a` veut dire `has` (« dune a nouveau Livre »).

Décisions (v1.9) : un programme en français **parle français**. Ses erreurs sont en français, à la compilation (`Erreur dans f.parag, ligne 2, colonne 6 : variable "totl" inconnue (voulais-tu dire "total" ?)`, `3 erreurs`) comme pendant l'exécution (`notes a 2 éléments, il n'y a pas d'élément 5`), ainsi que ses avertissements (`hum`) et ses tests (`1 test réussi, 2 ratés`). Les phrases sont dans `src/french-messages.txt` (un message qui n'y est pas reste en anglais, avec ses mots du langage en français). Un booléen s'écrit `vrai` / `faux` et `nothing` s'écrit `rien`, partout : avec `montre`, dans un texte (`"{prêt}"` donne `"vrai"`), dans un tableau ; `"vrai" comme booléen` est accepté. Les mois et les jours aussi : `4 décembre 2026`, `vendredi`. Les durées (`2h 30m`) et les nombres (`3.5`) ne changent pas. Un `Document` écrit toujours du JSON (`true`, `false`).

### 12.2 Permissions : `authorize` et `unauthorize`
Par défaut, un programme n'a **aucun accès** au système. Il doit le demander.

| Permission | Donne accès à |
|---|---|
| `files` | `File`, `Folder`, `read`, `put` et `add` sur les fichiers |
| `network` | Le réseau |
| `system` | Les valeurs `$` (12.3) |

```
authorize files
#…#
unauthorize files          #plus besoin, on rend l'accès#
```

En lisant le `bof`, on sait ce qu'un programme a le droit de faire.

Décision (v0.12) : la vérification se fait deux fois. Avant de lancer le programme, le compilateur refuse une lecture de fichier, un `get` ou un `$` si la permission n'est demandée **nulle part** dans le programme. Pendant l'exécution, chaque accès vérifie que la permission est **encore** donnée (elle a pu être rendue avec `unauthorize`). Le `bof` ne connaît que `name`, `author`, `version`, `description` et `authorize` ; ses valeurs sont des textes simples, affichés par `paragraph help`.

### 12.3 `$` : le système
Ce qui vient de l'extérieur du programme. Nécessite `authorize system`.

```
show $HOME              #le dossier de l'utilisateur#
show $args              #les arguments passés à launch#
show $now               #la date et l'heure actuelles#
show $today             #la date du jour#
show $os                #"mac", "linux", "windows"…#
```

Une variable d'environnement s'écrit en majuscules (`$HOME`, `$USER`, `$PATH`) et donne `""` si elle n'existe pas. Les noms en minuscules sont réservés aux valeurs du langage (`$args`, `$today`, `$now`, `$os`).

### 12.4 Lancer un fichier

```
launch "hello.parag"
launch "greet.parag" with "Ana"     #$args vaut ["Ana"]#
```

Décision (v0.17) : quand le chemin est écrit tel quel, le fichier lancé est compilé avec le programme et lancé dans une copie du processus (sans Node, sans compilateur) ; deux programmes qui se lancent l'un l'autre sont une erreur.

Décision (v0.12) : le chemin est relatif au dossier du fichier qui écrit `launch`. Le programme lancé a ses propres permissions (son `bof`), reçoit les valeurs de `with` écrites comme des textes, et s'il s'arrête sur une erreur, `launch` donne l'erreur `"greet.parag" stopped with an error`.

### 12.5 Importer un fichier avec `use`
`launch` **exécute** un fichier, `use` **importe** ce qu'il partage. Seul ce qui est marqué `public` est visible depuis un autre fichier.

Fichier `math.parag` :

```
public define double_it with n to_do
  return n * 2
end

define secret_helper to_do      #pas public : invisible ailleurs#
  …
end
```

Fichier `main.parag` :

```
use "math.parag"
show math.double_it(4)          #8 : le nom du fichier sert de préfixe#

use double_it from "math.parag"
show double_it(4)               #8 : importé directement, sans préfixe#
```

Décisions (v0.12) :
- `public` partage une fonction (`public define`) ou une constante (`public PI is always 3.14`) ;
- les classes et les choix d'un fichier utilisé sont partagés tels quels, avec leur nom ;
- les autres instructions du fichier utilisé ne s'exécutent pas : `use` prend, `launch` exécute ;
- le chemin est relatif au fichier qui écrit `use`, et le nom du fichier doit pouvoir servir de nom (`my_tools.parag`, pas `my-tools.parag`) ;
- deux fichiers qui s'utilisent l'un l'autre sont une erreur ;
- une erreur dans un fichier utilisé est signalée dans ce fichier : `Error at math.parag, line 3…`.

### 12.6 Réagir aux événements avec `when`
`when` range une action qui s'exécutera chaque fois que quelque chose se produit.

```
count = 0

when count changes do
  show "count is now {count}"
end

count = 1              #affiche "count is now 1"#
count = 2              #affiche "count is now 2"#
```

Pour les objets qui émettent des événements (boutons, fichiers, minuteurs) :

```
when button is clicked do
  count = count + 1
end
```

Une réaction est un objet : on peut la garder avec `has` pour la suspendre ou l'arrêter.

```
watcher has when count changes do
  show "count is now {count}"
end

pause watcher          #count peut changer sans rien déclencher#
resume watcher
stop watcher           #arrêt définitif#
```

`when … changes` est la base d'une interface qui se met à jour toute seule : c'est le principe des *signals* des frameworks modernes, directement dans le langage.

Décisions (v0.13) :
- une variable « change » quand elle reçoit une **autre** valeur (`=`, `round`, `swap`, `convert`, ou une fonction avec `&`), ou quand une liste ou un dictionnaire est modifié (`add`, `remove`, `sort`…). Ranger la même valeur ne compte pas. Modifier un champ d'un objet (`p.age = 3`) ne compte pas encore ;
- la réaction tourne **juste après** le changement, et ne se relance pas elle-même ;
- `when` s'écrit dans le programme principal, sur une variable qui a déjà une valeur ; son bloc voit les variables du programme ;
- `when button is clicked` viendra avec `Page` (section 16) ;
- `pause` / `resume` / `stop` marchent sur une réaction gardée avec `has`.
- Décision (v0.14) : un objet ou un tableau « change » aussi quand on modifie son contenu (`ana.score = 5`, `my score = …`, `grid[2][1] = 5`, `add x to shelf.books`), même à travers une autre variable qui le partage.

### 12.7 Arrêter

| Mot | Où | Effet |
|---|---|---|
| `quit` | Dans le code | Termine proprement, avec un message facultatif : `quit "notes.txt not found"` |
| `:end_it` | Dans le shell Paragraph | Arrêt forcé du programme en cours, ou sortie du shell |

Les commandes du shell commencent toutes par `:` (`:end_it`, `:test`, `:resume`).


Décision (v0.18) : le shell (`paragraph shell`) garde les lignes acceptées et, pour chaque nouvelle ligne, recompile et relance toute la session en n'affichant que ce qui est nouveau (hasard repartant du même point, réponses à `ask` redonnées). Une ligne qui ne compile pas, ou qui s'arrête sur une erreur, n'est pas gardée ; ses erreurs donnent le numéro de ligne dans ce qui vient d'être tapé. Une valeur seule (`total`) est affichée. Commandes : `:help`, `:help nom`, `:test "f.parag"`, `:launch "f.parag"`, `:session`, `:reset`, `:end_it`.
### 12.8 Le réseau avec `get`
Nécessite `authorize network`.

```
authorize network

page = get "https://example.com"                         #le contenu, en text#
weather has get "https://api.example.com/weather" as Document
show weather.today.temperature
```

Avec `try_it` et `retry`, on gère facilement un réseau capricieux.

---

## 13. Fichiers
Nécessite `authorize files`.

```
notes has new File("notes.txt")

put "hello" in notes           #remplace tout le contenu#
add "a new line" to notes      #ajoute à la fin#
content = read notes           #lit le contenu#

if notes exists do
  show "found"
end
```

`put` remplace, `add` ajoute à la fin, sur une nouvelle ligne. N'importe quelle valeur peut être écrite (comme `show` l'afficherait, un `Document` en JSON). Les dossiers manquants d'un chemin sont créés. Un chemin relatif part du dossier où le programme est lancé. `name of notes` donne `"notes.txt"`, `path of notes` le chemin donné.

**Naviguer dans les dossiers avec `under` et `above` :**

```
docs has new Folder("docs")

show files of docs                    #les fichiers directement dans docs#
all_notes = all files under docs      #tous les fichiers, sous-dossiers compris#
subfolders = all folders under docs

parent has folder above notes         #le dossier qui contient notes#
```

`of` regarde un seul niveau, `under` descend dans tous les niveaux. Les listes sont triées par nom, sans les fichiers cachés (`.DS_Store`). `folders of docs` donne les sous-dossiers directs.

Dans un `Document`, une date est écrite `"2026-11-30"` (et une `DateTime` `"2026-11-30 14:30"`) ; `doc.born as Date` la relit.

---

## 14. Outils du quotidien

### 14.1 Hasard

```
dice = random 1 to 6               #un entier entre 1 et 6#
x = random decimal                 #un decimal entre 0 et 1#
winner = random of players         #un élément au hasard#
shuffle players                    #mélange le tableau (verbe : modifie)#
```

### 14.2 Durées et attente
Un nombre suivi d'une unité donne une `Duration`.

```
wait 2 seconds
wait 500 milliseconds

break_time = 1 hours + 30 minutes
show break_time                    #1h 30m#

wait until download_done           #attend qu'une condition devienne vraie#
```

Décision (v0.13) : pendant `wait` et `wait until`, les minuteurs tournent. Si la condition de `wait until` est fausse et qu'aucun minuteur ne tourne, c'est une erreur (`it can never become true`) plutôt qu'un programme bloqué pour toujours.

Unités : `milliseconds`, `seconds`, `minutes`, `hours`, `days`, `weeks`, `months`, `years`.

### 14.3 Calcul sur les dates
`$today` et `$now` viennent du système (section 12.3).

```
d has new Date("2026-11-29")

later has d + 3 days               #December 2, 2026#
earlier has d - 2 weeks

show days between d and later      #3#
show d is before later?            #true#
show d is after later?             #false#
show $today                        #la date du jour#
```

### 14.4 Texte

| Forme | Résultat avec `name = "  paragraph  "` |
|---|---|
| `trim of name` | `"paragraph"` |
| `upper of name` | `"  PARAGRAPH  "` |
| `lower of name` | `"  paragraph  "` |
| `capitalize of trim of name` | `"Paragraph"` |
| `name starts_with "  p"?` | `true` |
| `name ends_with ".parag"?` | `false` |

Avec `|` : `name | trim | capitalize` → `"Paragraph"`.

**Motifs simples avec `matches`**, sans expressions régulières :

| Symbole dans le motif | Remplace |
|---|---|
| `*` | n'importe quel texte, même vide |
| `_` | exactement un caractère |
| `#` | exactement un chiffre |

```
show "notes.parag" matches "*.parag"?      #true#
show "AB-123" matches "AB-###"?            #true#
show "cat" matches "c_t"?                  #true#
```

Les motifs étant entre guillemets, `#` n'y ouvre pas de commentaire.

### 14.5 Arrondir et calculer

| Forme | Résultat |
|---|---|
| `round price to 2` | Arrondit `price` à 2 décimales (verbe : modifie) |
| `rounded of 3.14159 to 2` | `3.14` (expression : renvoie une copie) |
| `rounded of 2.5` | `3` (arrondi à l'entier) |
| `floor of 3.7` | `3` (vers le bas) |
| `ceil of 3.2` | `4` (vers le haut) |
| `abs of -5` | `5` (valeur absolue) |
| `root of 16` | `4` (racine carrée) |

---

### 14.6 Minuteurs avec `every`
`every` répète une action à intervalle régulier. Comme `when`, c'est un objet qu'on garde avec `has`.

```
seconds_left = 10

clock has every 1 seconds do
  seconds_left = seconds_left - 1
  show seconds_left
  if seconds_left == 0 do
    stop clock
  end
end

pause clock            #suspend le décompte#
resume clock           #le reprend là où il en était#
```

| Mot | Effet |
|---|---|
| `pause x` | Suspend, sans rien perdre |
| `resume x` | Reprend là où ça en était |
| `stop x` | Arrête définitivement |

Ces trois mots marchent sur tout ce qui tourne en continu : minuteurs (`every`), réactions (`when`), et plus tard les tâches en parallèle.

Décisions (v0.13) : Paragraph fait **une seule chose à la fois**. Un minuteur n'interrompt jamais une ligne en cours : il tourne quand le programme attend (`wait`, `wait until`) et, après la dernière ligne, le programme continue tant qu'un minuteur est actif. Un minuteur sans nom ne peut pas être arrêté : le compilateur affiche un `hum`. Une erreur dans un minuteur arrive là où le programme attendait (un `try_it` autour de `wait` la rattrape). `pause` seul (sans nom) reste le point d'arrêt du shell, qui viendra plus tard.

### 14.6b Des tâches : `in_background`

```
download has in_background to_do
  return get "https://example.com"
end
show "the program goes on"
page = wait for download          #attend la fin de la tâche, et donne son résultat#
show download is done             #true#
```

Décisions (v1.4) : les tâches avancent **à tour de rôle** (une seule chose à la fois, comme les minuteurs) : une tâche travaille jusqu'à ce qu'elle attende (`wait`, `wait until`, `wait for`), puis le programme ou une autre tâche continue. Elles démarrent dès que le programme attend ; le programme ne se termine pas tant qu'il en reste une (sauf en pause). `wait for t` donne ce que l'action rend ; `t is done` dit si elle est finie ; `pause`, `resume` et `stop` marchent sur une tâche. Une tâche garde une copie des variables qu'elle lit (comme toute action) ; une `List` ou un objet est partagé. Comme deux tâches ne s'interrompent jamais au milieu d'une ligne, aucun verrou n'est nécessaire. Une erreur non rattrapée dans une tâche arrête le programme ; un `try_it` dans l'action la rattrape. Dans le programme compilé, chaque tâche a sa propre pile (512 Ko), et le runtime passe d'une pile à l'autre.

### 14.7 Afficher joliment

**Un tableau d'objets, en colonnes :**

```
show library as table
```

```
title              author                    pages
Dune               Frank Herbert             412
The Little Prince  Antoine de Saint-Exupery  96
1984               George Orwell             328
```

**Couleurs et gras :**

```
show "Error" in red
show "Saved" in green
show bold "Title"
show bold "Warning" in yellow
```

Couleurs : `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`.

---

## 15. Exemple complet

```
bof
  name = "Demo"
  version = "0.1"
end

PI is always 3.14

#declaration#
a is int, b is int, c is int, d is int

c = 2
d = 4
b = c + d
big = b > 5?

if b < d do
  a = b - 2
but if b == d do
  a = 0
else do
  a = b * 2
end

show a
show "Done, a equals {a}"
show "Circle area: {PI * 2 ^ 2}"

scores = [12, 7, 15, 7, 20]
show scores | unique | sorted | last 2

this is class Person with :
  name is text,
  define greet to_do
    show "Hello, I am {my name}"
  end
close_class

p has new Person(name: "Ana")
p.greet()

check a > 0, "a should be positive"
```

Sortie :

```
12
Done, a equals 12
Circle area: 12.56
[15, 20]
Hello, I am Ana
```

---

## 16. Plus tard

| Idée | Exemple |
|---|---|
| Priorité des tâches, vrai parallélisme | `prioritize download` ; des tâches sur plusieurs processeurs à la fois |
| `lock` entre tâches | Empêcher deux tâches de modifier la même chose en même temps |
| Unités | `convert 20 celsius in fahrenheit`, `5 km as miles` |
| Pages web | Compiler vers JavaScript, avec `Page` et `when button is clicked` |
| `Url` | Une adresse web en objet : `u has new Url("https://example.com/a?b=1")`, `u.host`, `u.path`, `get u` (pas d'`Image` : `File` suffit) |

---

## 17. Questions ouvertes

| # | Question | Proposition actuelle |
|---|---|---|
| Q1 | Format des dates par défaut | ✅ Décidé : anglais (`"2026-11-29"`, affichage `November 29, 2026`) |
| Q2 | Trop de types numériques pour un langage « simple » ? | ✅ Fermée : on garde tous les types |
| Q3 | D'autres objets intégrés (`Url`, `Image`) ? | ✅ Décidé : `Url` plus tard (section 16) ; pas d'`Image`, `File` suffit |
| Q4 | Tolérance exacte de `~` | Relative, environ un millionième |
| Q5 | `months` et `years` n'ont pas une longueur fixe (28 à 31 jours, 365 ou 366) : comment les additionner ? | Comme un calendrier : 31 janvier + 1 month → 28 ou 29 février |

---

## 18. Feuille de route

| Version | Contenu |
|---|---|
| v0.1 ✅ | Nombres, `+ - * /`, `( )`, `-` unaire, `show` — une calculatrice compilée en assembleur |
| v0.2 ✅ | Variables, `=`, `is` (`int`, `decimal`), `always`, commentaires `#…#`, `;`, `^`, `mod` |
| v0.3 ✅ | `bool`, comparaisons, `~`, `if` / `but if` / `else`, `and` / `or` / `not`, `?` |
| v0.4 ✅ | `text`, `letter`, interpolation `{ }`, caractères spéciaux `{newline}`…, texte sur plusieurs lignes, texte brut `` ` ``, `+` entre textes |
| v0.5 ✅ | `repeat`, `while`, `until`, `end_here`, `skip`, plages `to` / `step`, `depending_on`, blocs d'une ligne avec `:` |
| v0.6 ✅ | `define`, `return`, portées (scopes), paramètres par défaut, plusieurs valeurs de retour, description et `paragraph help`, `to_do` / `do_it`, `&` |
| v0.7 ✅ | `array`, `map`, `for_each` sur une liste, opérations sur les collections, `where` / `it`, `top` / `bottom`, `\|`, texte comme suite de lettres (reportés : `by`, `behind` / `ahead of`, `next` / `previous`, `swap`, `shuffle`) |
| v0.8 ✅ | Erreurs : `hum`, `oops`, `check`, `try_it` / `if_wrong` / `if_good` / `anyway`, `retry`, `test` (lancés avec `paragraph test`) — reportés : `safe` (avec `nothing`), `pause` et `:resume` (avec le shell) |
| v0.9 ✅ | Classes et objets : `this is class` (avec `from`), `this is object`, `new`, `create`, `has`, `my`, `private`, `readonly`, `public`, `choice … between`, `@`, `sort` / `top` `… by`, `where` sur les champs — reportés : `ability` / `can` et le polymorphisme, `linked` / `unlink`, `lock` / `unlock` |
| v0.10 ✅ | Objets intégrés : `List`, `Set`, `Document` (et JSON), `Date`, `Time`, `DateTime`, `Duration`, unités (`3 days`), `… between`, `is before` / `is after`, et `as` (avancé de la v0.11) |
| v0.11 ✅ | Tous les types numériques (vérifiés au rangement), `exact`, `float`, `convert`, `%`, `!`, `as hex` / `as binary`, arrondis, hasard, `wait`, `ask`, outils du texte (`matches`…), `swap`, `next` / `previous`, `behind` / `ahead of`, `as table`, couleurs — reporté : `wait until` (avec les tâches) |
| v0.12 ✅ | `bof`, `authorize` / `unauthorize`, `$args` `$today` `$now` `$os` `$HOME`, `File`, `Folder`, `read`, `put`, `add`, `exists`, `files of`, `under` / `above`, `get`, `use` (avec `public`), `launch … with`, `quit` — reporté : `:end_it` (avec le shell) |
| v0.13 ✅ | `when … changes`, `every`, `pause` / `resume` / `stop`, `wait until`, `unsafe` (entiers qui font le tour, `@` sur les variables), « did you mean … ? » dans les erreurs — reportés : `pause` seul et le shell, `when … is clicked` (avec `Page`) |
| v0.14 ✅ | **La mémoire** (L1, L2, L10 de la section 19) : ramasse-miettes conservatif, tableaux de tableaux, copies profondes, champs et cases qui réveillent `when` |
| v0.15 ✅ | `nothing`, `can be` (avec `anything`), `safe`, `is` pour tester un type, vérification suivant le chemin du programme (L5) |
| v0.16 ✅ | Capacités (`ability`, `can`) et polymorphisme, `is` sur les objets, `&` / `unlink` / `is linked`, `lock` / `unlock` (L6) |
| v0.17 ✅ | `bigint`, `unsigned bigint` et `exact` en vrais entiers 64 bits (L3), `launch` sans Node (L8), jusqu'à 10 erreurs à la fois (L9), `build --target linux` (L4) |
| v0.18 ✅ | Le shell (`paragraph shell` : session, valeur seule affichée, `:help`, `:test`, `:launch`, `:session`, `:reset`, `:end_it`) et `pause` (point d'arrêt : lire les variables, `:vars`, `:resume`, `:end_it`) |
| — | En parallèle de toutes les versions : séparer le cœur (dans le lexer) et la bibliothèque standard (fonctions intégrées) |
| v1.0 ✅ | `can be` dans les tableaux et les champs, `each x of tab becomes …`, `65 as letter` / `code of` — Paragraph complet, compilé en natif (x86-64, Mac et Linux) |
| v1.1 ✅ | Les fonctions : `to_do with …` (paramètres et `return`), actions qui gardent une copie des variables qu'elles lisent, fonctions données en valeur (`apply_twice(triple, 2)`), fonctions qui fabriquent des actions |
| v1.2 ✅ | Fin des fonctions : actions écrites séparément mêlées dans une liste ou une variable, trier selon une règle (`sorted of words by to_do with w: …`) ; installateur (`paragraph shop.parag`) |
| v1.3 ✅ | Paragraph en français (`bof langue = "fr" fin`), noms avec accents ; bibliothèque standard en Paragraph (`src/library/core.parag` : `max`, `min`, `product`, `clamp`, `gcd`, `reversed`, `capitalize`) |
| v1.4 ✅ | Des tâches : `in_background`, `wait for`, `is done`, `pause` / `resume` / `stop` (à tour de rôle, chacune sur sa pile) |
| v1.5 ✅ | `gives` (dire ce qu'une fonction donne), `take … from` (plusieurs champs d'un coup). Début du *bootstrap* : le lexer et le parser écrits en Paragraph (`bootstrap/lexer.parag`, `bootstrap/parser.parag`), qui donnent les mêmes tokens et le même arbre que `src/lexer.js` et `src/parser.js`. Ce qu'il a demandé au langage : comparer des textes et des lettres, tableaux sur plusieurs lignes, plusieurs résultats d'une méthode, récursion sans résultat |
| v1.6 ✅ | `c is a letter` (toutes les langues), `c is a digit` ; `{return}` ; un calcul devant `of` (`first n - 1 of t`) ; une plage ne compte à rebours qu'avec un pas négatif (`3 to 1 step -1`) ; paramètres typés (`names is array of text = []`) ; une fonction d'un autre fichier a ses propres variables, même si le programme a les mêmes noms |
| v1.7 ✅ | `at` et `empty` ne sont plus réservés ; `"#"` dans un commentaire ; une partie vide `t[k to k - 1]` ; le vérificateur en Paragraph relie la bibliothèque standard ; **première version du générateur en Paragraph** (`bootstrap/codegen.parag`) : nombres, textes, variables, calculs, conditions, boucles, fonctions, tableaux et dictionnaires, classes, capacités et polymorphisme ; ses programmes affichent la même chose que ceux du compilateur |
| v1.8 ✅ | **Le compilateur en Paragraph se compile lui-même** (point fixe : compilé par lui-même, il écrit exactement le même assembleur ; `npm run test:self`). Le générateur en Paragraph apprend `try_it` et `retry`, `nothing`, `safe`, `is`, les unions, `as`, `$args`, les fichiers, les valeurs par défaut et nommées, `&`, plusieurs résultats, `quit`, une routine par version d'une fonction. Plus rapide : il se compile en 9 s (90 s au départ) ; `for_each` ne copie plus le tableau quand le corps ne peut pas le changer |
| v1.9 ✅ | Le générateur en Paragraph connaît **tout le langage** (425 programmes, identiques à ceux du compilateur) ; `paragraph-native`, la commande sans Node (le compilateur en Paragraph puis clang) ; un allocateur par pages (le compilateur en Paragraph se compile en 3 s) ; **un programme en français parle français** : erreurs, avertissements, tests, `vrai` / `faux` / `rien`, dates |
| après | Pages web (JavaScript, `Page`), vrai parallélisme (L7), Mac ARM |

---

## 19. Limites actuelles et corrections prévues

Ce que le compilateur ne fait pas encore bien, pourquoi, et comment le corriger. Chaque correction a sa version dans la feuille de route (section 18).

| # | Limite | Pourquoi | Correction proposée | Version |
|---|---|---|---|---|
| L1 | La mémoire n'est jamais libérée | Chaque texte construit, chaque tableau est réservé avec `malloc`, sans `free` | Un **ramasse-miettes** dans le runtime (détails ci-dessous) | ✅ v0.14 |
| L2 | Pas de tableau de tableaux, ni de dictionnaire de tableaux | `=` copie un tableau, mais pas encore ce qu'il contient ; `contains` compare des valeurs simples | `array of array of int`, `map of text to array of int` ; `=` copie **en profondeur**, guidé par la description du type (déjà écrite par le compilateur) ; comparaisons par contenu avec `pg_value_equal` | ✅ v0.14 |
| L3 | Tous les nombres sont des `double` : un `bigint` n'est exact que jusqu'à 2^53, un `exact` jusqu'à environ 9 milliards | Une seule forme de valeur dans le code généré, plus simple | Le vérificateur connaît le type de chaque calcul : les entiers seront calculés **en entiers 64 bits** (`add`, `imul`, et `jo` pour détecter le dépassement au moment même), et `exact` en millionièmes entiers (jusqu'à 9 223 milliards). Conversion en `double` seulement quand on mélange avec un `decimal`. Bonus : des calculs plus rapides | ✅ v0.17 (pour `bigint`, `unsigned bigint`, `exact` : les autres entiers tiennent déjà exactement dans un `double`) |
| L4 | Le programme ne tourne que sur Mac Intel | L'assembleur généré suit les règles de macOS x86-64 | **Linux x86-64** : même assembleur, quelques différences (pas de `_` devant les noms, `@PLT`, sections) derrière une option `--target linux`. **Mac ARM** : un nouveau générateur (registres `x0`…, `d0`…), le reste du compilateur ne change pas | ✅ v0.17 pour Linux, essayé sur un vrai Linux après la v1.0 (les 61 programmes de test, aussi en collectant à chaque réservation : `npm run test:linux`) ; Mac ARM plus tard |
| L5 | Pas de `nothing` : `position of` donne 0, `first of … where` sans résultat est une erreur | `nothing` demande des variables à plusieurs types possibles | `nothing`, `can be int or nothing`, `safe` ; le vérificateur oblige à tester `nothing` avant d'utiliser la valeur | ✅ v0.15 |
| L6 | Pas de polymorphisme : un `Student` n'est pas une `Person` | Chaque fonction est compilée pour des types exacts | Capacités (`ability`) et héritage reconnu : une table *classe → routine* pour chaque appel qui peut atteindre plusieurs versions | ✅ v0.16 |
| L7 | Une seule chose à la fois : un minuteur ne tourne que pendant une attente | Pas de fils d'exécution (*threads*) dans le runtime | Garder ce modèle : ✅ v1.4, `in_background` lance des tâches qui avancent **à tour de rôle** (chacune sur sa pile) ; le vrai parallélisme (plusieurs processeurs) demanderait un ramasse-miettes et un runtime sûrs entre fils d'exécution | plus tard |
| L8 | `launch` a besoin de Node et du compilateur ; `get` a besoin de `curl` | `launch` relance la commande `paragraph` | Quand le fichier lancé est écrit tel quel, le compiler **en même temps** et l'embarquer dans le programme. `curl` est présent sur Mac et presque tous les Linux : on le garde | ✅ v0.17 (un `launch` dont le nom est calculé passe encore par Node) |
| L9 | Le compilateur s'arrête à la première erreur | Plus simple à écrire | Le vérificateur continue après une erreur et en montre jusqu'à 10, sans erreurs « en cascade » | ✅ v0.17 (les erreurs de sens ; les fautes d'écriture restent une à la fois) |
| L10 | Changer un champ d'un objet ne réveille pas `when … changes` | Les champs sont écrits directement dans le bloc de l'objet | Après chaque changement de champ ou de case, le runtime réveille les réactions dont la variable contient cet objet (`pg_notify_object`) | ✅ v0.14 |

### Le ramasse-miettes (L1)

- Toutes les réservations passent par une seule fonction du runtime, `pg_alloc`, qui ajoute un petit en-tête (taille, marque).
- Quand la mémoire réservée dépasse un seuil (qui double à chaque fois), le runtime **marque** tout ce qui est encore atteignable, puis **libère** le reste (*mark and sweep*).
- Le point de départ, ce sont les cases de la pile (de la case de `main`, `L_main_rbp`, jusqu'à la pile actuelle), les constantes du programme et les registres. Tout mot de 64 bits qui ressemble à l'adresse d'un bloc est traité comme une adresse : c'est un ramasse-miettes **conservatif**. Un nombre qui ressemble par hasard à une adresse garde un bloc de trop, sans danger.
- Décision (v0.14, après mesure) : dans la pile, une adresse qui pointe **à l'intérieur** d'un bloc compte aussi (une boucle C peut ne garder qu'un pointeur qui avance dans un texte) ; dans les blocs et les données, seule l'adresse de début compte, ce qui garde les collectes rapides. Un programme qui fabrique 3 millions de textes reste à 29 Mo (1,2 Go sans ramasse-miettes), pour environ 20 % de temps en plus.
- `PG_GC_STRESS=1` lance une collecte à chaque réservation (pour tester), `PG_GC_REPORT=1` affiche un bilan à la fin.
- Écarté : le comptage de références. Il rend le code généré plus lourd (chaque `=` doit compter) et ne sait pas libérer deux objets qui se désignent l'un l'autre.
