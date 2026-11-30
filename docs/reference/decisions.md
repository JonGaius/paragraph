# Décider

## if

**Écriture** : `if condition: instruction` · `if condition do` … `end`

Fait quelque chose si la condition est vraie. La condition est un `bool`. Un `if` d'une ligne (`:`) est seul : pour d'autres cas (`but if`, `else`), on l'écrit avec `do … end`.

- **Erreurs** : `the condition of an "if" must be true or false, found an int (write for example: x != 0)`, `a one-line "if …:" cannot have an "else": write the "if" with "do … end"`, `the "if" opened at line 1 has no "end"`.

```paragraph
temperature = 25
if temperature > 20: show "warm"
if temperature > 30 do
  show "hot"
end
```

```text
warm
```

## but if, else

**Écriture** : `if … do` · `but if … do` · `else do` · `end`

`but if` ajoute un cas, autant qu'on veut ; `else` est le dernier cas. Un seul cas s'exécute : le premier qui est vrai. Un seul `end` ferme le tout.

- **Erreurs** : `"but if" cannot come after "else": "else" is always the last case`, `an "if" can only have one "else"`.

```paragraph
age = 15
if age < 13 do
  show "child"
but if age < 18 do
  show "teenager"
else do
  show "adult"
end
```

```text
teenager
```

## depending_on

**Écriture** : `depending_on valeur do` · `is a, b: …` · `is 1 to 5: …` · `otherwise: …` · `end`

Compare une même valeur à plusieurs possibilités : des valeurs séparées par des virgules, ou une plage de nombres. `otherwise` est le cas par défaut. Une branche de plusieurs lignes met `:` en fin de ligne et continue jusqu'à la branche suivante.

- **Erreurs** : `the value looked at is an int, it cannot be compared with a text`, `a "depending_on" needs at least one "is" branch`.

```paragraph
day = "sat"
depending_on day do
  is "sat", "sun": show "weekend"
  is "fri": show "almost"
  otherwise: show "work"
end
grade = 14
depending_on grade do
  is 16 to 20: show "excellent"
  is 10 to 15:
    show "good"
    show "keep going"
  otherwise: show "not yet"
end
```

```text
weekend
good
keep going
```
