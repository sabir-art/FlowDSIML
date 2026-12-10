# LECT-01 : finitions du lecteur public pour l'apprenant

Source : `docs/ux/audit/audit-lecteur-apprenant-2026-12-10.md` (P2 1 à 3, P3 5 à 10). L'attestation en anglais reste dans ATT-01. Ce lot ne touche que `apps/player`.

## 1. `lang` suit la langue de l'interface (P2-1)

- `<html lang>` vaut la langue des textes de l'interface, partout dans le lecteur : page publique, porte (mot de passe, e-mail, refus, expirée), Centre, page d'une formation, lecteur.
  - `fr` ou `en`, selon la règle de langue déjà en place pour chaque écran (navigateur, `?lang`, langue de la démo).
- Un contenu rédigé dans une autre langue que l'interface porte un `lang` local sur son élément, quand cette langue est connue. Exemple : titre de démo dans la porte, quand la démo a une `locale`. Si elle n'est pas connue, on ne met rien.
- Le Centre n'a pas de langue de contenu déclarée : aucun `lang` local, on garde le comportement actuel.

## 2. Écran de fin : on peut en sortir (P2-2)

Le dialogue « Tutoriel terminé » reste modal, avec le focus sur le premier bouton à l'ouverture.

- **Échap** ferme l'écran de fin. On reste sur la dernière étape, et le focus revient sur « Terminer ».
- **Troisième bouton**, en lien discret sous « Recommencer » : « Revoir la dernière étape » / “Back to the last step”. Il fait la même chose qu'Échap.
- Ordre de tabulation dans le dialogue : appel à l'action (s'il existe), puis « Recommencer », puis « Revoir la dernière étape ». Le focus reste enfermé dans le dialogue, comme aujourd'hui.
- Même règle pour la fin d'un module ouvert depuis le Centre (« Module suivant », « Retour au centre ») : Échap et le lien « Revoir la dernière étape » s'ajoutent.
- La flèche gauche garde son effet actuel.

| Clé | FR | EN |
|---|---|---|
| `player.backToLast` | Revoir la dernière étape | Back to the last step |

## 3. Focus après le bon mot de passe (P2-3)

Quand la porte s'ouvre (mot de passe, lien d'accès par e-mail), le focus va sur le `h1` de la démo (`tabindex="-1"`, sans anneau au clic).
- Le prochain Tab mène au premier contrôle de l'en-tête.
- L'annonce vivante de l'étape 1 reste telle quelle.

## 4. Textes anglais (P3-5)

| Clé | Aujourd'hui | Devient |
|---|---|---|
| `center.sub` | Training center | Training centre |
| `center.cardProgress_*` | 1 of 4 module validated | 1 of 4 modules validated |
| `center.meCount_*` | 1 / 4 module validated | 1 / 4 modules validated |

- **Pluriel en anglais** : il suit le **total**. `count` = `total` pour `cardProgress` et `meCount` en anglais.
- **Pluriel en français** : il reste sur `n` (« 1 module sur 4 validé », « 1 / 4 module validé »). Pas de changement.
- **Alt de la capture** : le séparateur « : » est dans la chaîne de traduction, plus dans le code.
  - `shotAltFull` : « Capture de l’écran, étape {{n}} sur {{total}} : {{title}} » / “Screenshot, step {{n}} of {{total}}: {{title}}”.
  - Sans titre, on garde les clés actuelles, sans séparateur.

## 5. Nom des cartes de formation (P3-6)

- La barre de progression d'une carte passe en `aria-hidden="true"`, puisque la progression est déjà écrite dans la carte.
- `center.progressAria` est supprimée, avec ses « (s) ».
- Le nom du lien devient alors : « Nouvel outil de gestion En cours 1 module sur 4 validé · 4 modules ».
- La barre de « Ma progression » garde son `img` « 25 % de la formation validés » : ce n'est pas un doublon, car le texte n'y dit pas le pourcentage.

## 6. Porte : essais restants (P3-7)

- Après une erreur, « Il vous reste {{count}} essais. » rejoint le message d'erreur dans `aria-describedby` du champ.
- Il est annoncé dans la même alerte, juste après le message.
- Textes inchangés : `remaining_one/_other`, FR et EN.

## 7. Porte en sombre (P3-8)

- En `prefers-color-scheme: dark` (ou style sombre de la démo), la carte de la porte prend les jetons sombres du lecteur (surface, texte, bordure, champ). L'aplat qui remplace la capture prend la couleur du fond sombre du lecteur.
- Contraste vérifié par axe. Aucun changement en clair.

## 8. Page publique : bloc final sans titre (P3-9)

Quand le bloc final n'a pas de titre (`endTitle` vide), le `h2` affiche un titre de repli à la place du libellé du bouton.

| Clé | FR | EN |
|---|---|---|
| `page.endFallback` | Aller plus loin | Take the next step |

Le bouton garde le libellé de l'appel à l'action. Le lien de l'en-tête ne change pas.

## 9. Annonce d'étape dans `main` (P3-10)

Le paragraphe vivant « Étape n sur N… » passe dans `main`. Il reste visuellement masqué (`sr-only`), sans effet visible.

## 10. Check-list de recette

Faux serveur, démo de 3 étapes, en FR et en EN (navigateur en-GB, démo `locale: en`), à 1 440 et 390 px. Le mode sombre est vérifié sur la porte.

- [ ] EN : `lang="en"` sur la page publique, la porte, le Centre, la page d'une formation et le lecteur. FR : `lang="fr"` partout.
- [ ] Écran de fin :
  - Tab parcourt l'appel à l'action, puis « Recommencer », puis « Revoir la dernière étape », et le focus reste dans le dialogue.
  - Échap ferme l'écran, on reste sur l'étape 3 avec le focus sur « Terminer ».
  - Le lien « Revoir la dernière étape » fait de même.
- [ ] Fin d'un module ouvert depuis le Centre : Échap et le lien sont présents.
- [ ] Bon mot de passe : focus sur le `h1` de la démo. Le Tab suivant mène au premier bouton de l'en-tête.
- [ ] EN : « Training centre », « 1 of 4 modules validated », « 1 / 4 modules validated », “Screenshot, step 3 of 3: Export”.
- [ ] FR : « 1 module sur 4 validé », « Capture de l’écran, étape 3 sur 3 : Exporter », sans changement.
- [ ] Carte de formation : le nom du lien n'a plus de « (s) » et ne répète plus la progression.
- [ ] Porte, mauvais mot de passe : le champ est décrit par l'erreur et par « Il vous reste 4 essais. ». L'alerte dit les deux.
- [ ] Porte en sombre : carte et aplat sombres, axe vert.
- [ ] Page publique sans titre de fin : `h2` « Aller plus loin » / “Take the next step”. Avec un titre : le titre saisi.
- [ ] L'annonce d'étape est dans `main`. axe vert sur tous les écrans, sans débordement horizontal à 390 px.
