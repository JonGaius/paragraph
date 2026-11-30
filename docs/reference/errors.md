# Erreurs et tests

## hum

**Écriture** : `hum "message"`

Un avertissement : le message s'affiche (en jaune dans un terminal), et le programme continue.

- **Erreurs** : `"hum" needs a text, found an int (write the value inside a text: "… {x}")`.

```paragraph
hum "low battery"
show "still running"
```

```text
still running
hum (doc.parag, line 1): low battery
```

## oops

**Écriture** : `oops "message"`

Une erreur : le programme s'arrête (sauf dans un `try_it`). `oops` termine un chemin : une fonction qui finit par `oops` n'a pas besoin de `return` à cet endroit.

```paragraph
define divide with a, b to_do
  if b == 0: oops "cannot divide {a} by zero"
  return a / b
end
show divide(10, 4)
```

```text
2.5
```

## check

**Écriture** : `check condition` · `check condition, "message"`

Une erreur si la condition est fausse.

- **Erreurs** : `"check" needs a condition (true or false), found an int`.

```paragraph
age = 20
check age >= 0, "an age is never negative"
show "ok"
```

```text
ok
```

## try_it, if_wrong, if_good, anyway

**Écriture** : `try_it do` … `if_wrong with problem do` … `if_good do` … `anyway do` … `end`

Essaie un bloc ; si une erreur arrive (même au fond d'une fonction), le programme va dans `if_wrong` au lieu de s'arrêter, avec le message dans la variable nommée après `with`. `if_good` s'exécute s'il n'y a pas eu d'erreur, `anyway` dans tous les cas. Les parties viennent dans cet ordre ; seul `try_it` est obligatoire.

- **Erreurs** : `"anyway" comes before "if_good": the order is try_it, if_wrong, if_good, anyway`.

```paragraph
try_it do
  show 10 / 0
if_wrong with problem do
  show "Problem: {problem}"
anyway do
  show "done"
end
```

```text
Problem: cannot divide by zero
done
```

## retry

**Écriture** : `retry n times` (dans `if_wrong`)

Recommence le `try_it`, au plus `n` fois.

- **Erreurs** : `"retry" can only be used inside "if_wrong"`.

```paragraph
attempts = 0
try_it do
  attempts = attempts + 1
  check attempts >= 3, "not yet"
  show "worked after {attempts} tries"
if_wrong with problem do
  retry 5 times
end
```

```text
worked after 3 tries
```

## safe

**Écriture** : `x = safe expression`

Donne `nothing` au lieu d'une erreur. Le résultat « peut être » `nothing` : il se vérifie avant de servir.

- **Erreurs** : `"safe" cannot add nothing to an int or a text`.

```paragraph
t = [1, 2, 3]
x = safe pick 9 of t
show x
n = safe "abc" as int
show n == nothing
```

```text
nothing
true
```

## test

**Écriture** : `test "nom" do` … `end` (au niveau du programme)

Un test, lancé par `paragraph test fichier.parag` (et ignoré par un lancement normal). Les `check` y vérifient les résultats.

- **Erreurs** : `a test is written at the top level of the program, not inside a block`.

```paragraph
define double with n: return n * 2
test "double works" do
  check double(2) == 4
end
show double(5)
```

```text
10
```
