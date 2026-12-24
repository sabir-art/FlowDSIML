# Recette du lot C d'améliorations r109 (944d585d..798b4a0d), 24/12

**Verdict :** le fond est OK. **Mais la CI de 798b4a0d est rouge**, voir plus bas. Le lot ne s'intègre pas avant qu'elle soit verte.

Tests rejoués en clair et en sombre :

| Test | Résultat |
| --- | --- |
| mot-de-passe | 119 ok |
| extension | 45 ok |
| partager | 110 ok |
| learners | 40 ok |
| contraste-sombre | 107 ok |
| kpi-bande | 13 ok |
| distribute | 107 ok, 1 échec |

- **distribute :** l'échec porte sur l'adresse du lecteur, absente du banc (`VITE_PLAYER_URL`). Ce n'est pas un défaut.
- **a11y :** il n'est pas concluant sur mon banc, car ma limite de temps a coupé le navigateur. Je m'en remets à la CI.

| Point | Constat |
| --- | --- |
| C1 · Mot de passe | Les règles s'affichent au focus, se cochent à la saisie, et il n'y a qu'une annonce. La même liste sert pour « Nouveau mot de passe » et pour le Profil, et c'est bien. |
| C2 · Page Extension | Propriétaire : « Le lien d’installation n’est pas encore disponible pour votre espace. Écrivez-nous pour le recevoir. » avec « Écrire au support ». Éditeur : le texte reste inchangé. |
| C3 · Finitions | Prise en main, Exporter CSV, règle RGAA, titre de Partager sur 2 lignes, Diffuser et contrôle du sombre sont conformes. |
| Squelette de Mes démos à 390 (18a80672) | La bande apparaît dans le squelette, et la page ne saute plus. |

![Page Extension (propriétaire), titre de Partager sur 2 lignes, squelette à 390 px](lot-c.png)
![Page Extension : propriétaire, puis éditeur](c2-extension.png)

## Décisions

1. **Gris « discret » du sombre (`text-subtle`) :** il reprend **#8A95A3** et ne prend plus la valeur de `text-muted`. Ma phrase de C3 était mal dite. La règle voulue est un **contraste d'au moins 4,5:1**, pas « jamais sous `text-muted` ».
   - #8A95A3 donne 5,8:1 sur `surface`, 6,2:1 sur `surface-sunken`, 6,4:1 sur `bg` et 5,3:1 sur #1C2128 : tout est conforme.
   - On garde ainsi l'écart entre « secondaire » (`muted`) et « discret » (`subtle`).
   - Le contrôle `contraste-sombre` mesure le rapport (≥ 4,5:1), au lieu de comparer des jetons.
   - `insp-meta` suit `text-subtle`.
   - Le tableau `docs/ux/a11y/contrastes-dsi.md` reste juste avec ces valeurs.
2. **Assistant du premier lancement :** oui, la règle C2 s'y applique aussi.
3. **Diffuser, état illisible :** « L’état de la démo n’a pas pu être chargé » avec « Réessayer », **validé**.

## CI rouge de 798b4a0d, à corriger avant l'intégration

- **« Accessibilité et e2e (part 4) » :** « Démos · chargement (squelette) (light et dark, 390 px) » échoue. C'est sans doute le nouveau squelette de la bande (18a80672).
- **« E2E extension » :** des contrôles r079 échouent (« Ce clic n’a rien changé », saisie dans un champ), et aussi « page suivante capturée après le clic ». Il faut voir avec le dev extension si cela vient de la fusion de `main`.
