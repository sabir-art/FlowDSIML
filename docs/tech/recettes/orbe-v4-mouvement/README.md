# Recette : orbe v4, Mouvement qui cède à la Parole (605b2908)

Lecteur publié, lecteur audio « Orbe », données fictives. Captures produites par l'e2e :
`SHOTS_DIR=… [THEME=dark] node apps/web/e2e/orbe-lecteur.e2e.cjs` (serveurs lancés, `apps/web/e2e/README.md`).

## a) Pastille d'icône

| Fichier (clair / sombre) | Moment | Icône attendue |
| --- | --- | --- |
| `orbe-lecteur-ecran-icone.png` / `-sombre.png` | Changement d'étape (flèche droite) | `arrow-right-left` (neutre) |
| `orbe-lecteur-glisse-icone.png` / `-sombre.png` | Le visiteur glisse l'orbe | `move` (réservé au glissement) |

## b) Journal des états vers une étape à voix automatique

`orbe-lecteur-journal-voix.txt` / `-sombre.txt` : états de l'orbe (`data-state`) et lecture réelle de la voix
(`audio:playing`), en ms depuis l'appui sur la flèche.

Règle UX du 07/12 (3073e0f4) : Mouvement ne s'affiche qu'après 150 ms sans voix ; si la voix démarre avant, l'orbe passe
directement en Parole ; une fois affiché, Mouvement dure 0,6 s au moins, sauf si la voix démarre. Journal après cette
règle (clair) :

```
    -9 ms  stopped
     0 ms  flèche droite
    32 ms  audio:playing
    35 ms  speaking
```

Avant la règle (605b2908 seul), Mouvement s'affichait de 10 à 31 ms, soit quelques dizaines de ms, presque invisible.
Sans voix, l'e2e mesure Mouvement après 164 ms, pendant 901 ms, puis l'état d'avant ; en mouvement réduit, après
165 ms, pendant 900 ms (seuil vérifié entre 150 et 250 ms dans les deux modes, globe chargé).

`orbe-lecteur-voix-parole.png` / `-sombre.png` : le lecteur juste après, en Parole.

## c) Résultat de l'e2e orbe-lecteur

`e2e-orbe-lecteur-light.txt` et `e2e-orbe-lecteur-dark.txt` : 42 vérifications sur 42 dans chaque thème.

Les autres captures (`orbe-lecteur-arret`, `-parole`, `-390`, `-coin`, `-ecart`, `-muet`, `-sans-webgl`, `-sombre`)
sont celles de l'e2e (clair, sauf `-sombre`), gardées pour le contexte.
