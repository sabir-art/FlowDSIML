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
(`audio:playing`), en ms depuis l'appui sur la flèche. Exemple (clair) :

```
    -6 ms  stopped
     0 ms  flèche droite
    10 ms  moving
    31 ms  audio:playing
    35 ms  speaking
```

Mouvement s'arrête dès que la voix joue ; Parole prend le relais, sans retour à Mouvement (vérifié par l'e2e).
À noter pour l'UX : quand la voix démarre tout de suite, Mouvement ne dure que quelques dizaines de ms, il ne se
voit presque pas. C'est le comportement voulu par 605b2908 (« Mouvement cède à la Parole »).

`orbe-lecteur-voix-parole.png` / `-sombre.png` : le lecteur juste après, en Parole.

## c) Résultat de l'e2e orbe-lecteur

`e2e-orbe-lecteur-light.txt` et `e2e-orbe-lecteur-dark.txt` : 42 vérifications sur 42 dans chaque thème.

Les autres captures (`orbe-lecteur-arret`, `-parole`, `-390`, `-coin`, `-ecart`, `-muet`, `-sans-webgl`, `-sombre`)
sont celles de l'e2e (clair, sauf `-sombre`), gardées pour le contexte.
