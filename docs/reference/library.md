# La bibliothèque standard

Ces fonctions sont écrites en Paragraph (dans `src/library/core.parag`) et rattachées à chaque programme. Une fonction du programme qui porte le même nom passe avant. Si une fonction de la bibliothèque ne peut pas travailler avec les valeurs reçues, l'erreur est montrée à l'endroit de l'appel.

## max of, min of

**Écriture** : `max of tableau` · `min of tableau`

Le plus grand et le plus petit élément d'un tableau de nombres ou de textes.

- **Erreurs** : au lancement, `max of an empty array: there is no biggest item`.

```paragraph
show max of [4, 9, 2]
show min of ["pear", "apple"]
```

```text
9
apple
```

## product of

**Écriture** : `product of tableau`

Le produit des éléments.

```paragraph
show product of [2, 3, 4]
```

```text
24
```

## clamp

**Écriture** : `clamp(x, bas, haut)`

Ramène `x` entre deux bornes.

```paragraph
show clamp(15, 0, 10)
show clamp(-3, 0, 10)
show clamp(5, 0, 10)
```

```text
10
0
5
```

## gcd

**Écriture** : `gcd(a, b)`

Le plus grand diviseur commun de deux entiers.

```paragraph
show gcd(84, 36)
```

```text
12
```
