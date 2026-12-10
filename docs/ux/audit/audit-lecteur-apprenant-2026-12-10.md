# Audit du parcours de l'apprenant dans le lecteur public, 10/12/2026

**Périmètre** : `apps/player` sur `claude/dev-mvp` d11cbed3. Le parcours couvre la page publique (`#/p/<id>`), la porte d'accès par mot de passe, la lecture d'une démo jusqu'à l'écran de fin, le Centre (`#/c/<adresse>`), la page d'une formation terminée et le bouton d'attestation.

**Conditions** :
- 1 440 et 390 px ; clavier seul.
- Noms accessibles lus dans l'arbre d'accessibilité (Playwright `ariaSnapshot`) et axe (WCAG 2.2 AA).
- Français et anglais (navigateur en-GB, démo `locale: en`).
- Clair et sombre (`prefers-color-scheme`).

Les données sont toutes fictives : Acme, Mission Locale Exemple, example.com. Les réponses serveur sont simulées, avec les jeux des e2e existants.

Captures : `captures-lecteur-2026-12-10/`.

## Synthèse

**Aucun P1** : un apprenant au clavier ou au lecteur d'écran va de la page publique jusqu'à l'attestation sans être bloqué.

**axe est vert sur les 42 passages** (7 écrans × 2 largeurs × 3 passes : FR clair, EN clair, FR sombre). Rien ne déborde horizontalement à 390 px.

**Ce qui fonctionne bien** :
- **Page publique** : « Lancer la démo » met le focus dans le cadre de la démo, et l'iframe est nommée.
- **Porte** : le focus est sur le champ à l'ouverture. Une erreur s'annonce (`role=alert`), le champ passe en `aria-invalid`, l'erreur lui est liée par `aria-describedby`, et le focus reste dans le champ.
- **Lecture** :
  - Les flèches gauche et droite font avancer et reculer.
  - Chaque bulle cliquable est un bouton nommé par son titre.
  - La progression est un `progressbar` nommé « 3 sur 3 ».
  - Chaque étape est annoncée (« Étape 2 sur 3. … ») dans une zone vivante.
  - L'image a un `alt` : « Capture de l'écran, étape 3 sur 3 : Exporter ».
- **Centre** :
  - Les points de repère sont en place (`header`, `main`, `aside « Ma progression »`, `footer`), avec un `search` nommé et un groupe « Filtrer par étiquette » dont les boutons sont `pressed`.
  - Chaque carte de formation est un seul lien.
  - Sur une formation, le focus va au `h1` à l'ouverture. Le bouton « Télécharger mon attestation (PDF) » est le premier arrêt.

## P2 : gênant, à corriger dans un prochain lot

1. **`lang` reste `fr` quand l'interface est en anglais.**
   - Pages touchées : la page publique, la porte, le Centre et la page d'une formation, alors que les textes de l'interface sont en anglais (navigateur en-GB).
   - Seul le lecteur passe bien à `lang="en"`.
   - Effet : un lecteur d'écran prononce l'anglais avec une voix française (WCAG 3.1.1).
   - Règle : `lang` suit la langue de l'interface. Les contenus rédigés dans une autre langue (titres de formation en français dans un Centre affiché en anglais) prennent un `lang` local.
2. **L'écran de fin « Tutoriel terminé » enferme le focus.**
   - C'est un dialogue `aria-modal`. Tab tourne entre « Prendre rendez-vous » et « Recommencer », Échap ne fait rien, et il n'y a pas de bouton de fermeture.
   - Pour un apprenant au lecteur d'écran, la navigation (« Étape précédente ») est inaccessible tant que le dialogue est ouvert. Seule la flèche gauche le ferme, et rien ne l'indique.
   - À faire :
     - Échap ferme l'écran de fin et rend le focus à « Terminer » sur la dernière étape.
     - Ajouter un 3e bouton discret « Revoir la dernière étape » / “Back to the last step”.
   - Capture : `ecran-fin-1440.png`.
3. **Focus perdu après le bon mot de passe.**
   - La démo s'ouvre, mais le focus retombe sur `body`, à 1 440 comme à 390 px. La zone vivante annonce bien l'étape 1, mais le prochain Tab repart du début de la page.
   - À faire : mettre le focus sur le `h1` de la démo (`tabindex=-1`), comme pour la page d'une formation.
4. **Attestation en anglais** : le PDF est toujours en français. C'est déjà suivi par ATT-01, en attente de la décision du propriétaire. Je le rappelle ici parce que c'est la dernière marche du parcours d'un apprenant anglophone.

## P3 : finitions

5. **Textes anglais** (règle EN-01, anglais britannique) :
   - « Training center » doit devenir « Training centre » (en-tête du Centre).
   - « 1 / 4 module validated » et « 1 of 4 module validated » : le pluriel suit le total (« 1 of 4 modules validated »). Les clés passent par `_one` et `_other`.
   - « Screenshot, step 3 of 3 : Export » : supprimer l'espace avant les deux-points.
6. **Nom des cartes de formation trop long et doublé.**
   - Le lien lit « Nouvel outil de gestion En cours 1 module sur 4 validé · 4 modules 1 module(s) validé(s) sur 4 ».
   - L'image de la barre répète la progression, et ses « (s) » se lisent mal.
   - À faire : barre en `aria-hidden` (la progression est déjà dans le texte), ou un alt au bon pluriel.
7. **Porte : « Il vous reste 4 essais. »** s'affiche sous le bouton, mais n'est relié ni au champ ni à l'alerte. À ajouter à `aria-describedby` après une erreur.
8. **Porte en sombre** : la carte reste blanche, sur un aplat gris clair qui remplace la capture. C'est lisible, mais ce n'est pas aux couleurs du mode sombre comme le reste du lecteur (`planche-sombre-1440.png`, en haut à droite).
9. **Page publique : « Prendre rendez-vous » trois fois** quand la fin n'a pas de titre : le lien de l'en-tête, puis le `h2` du bloc final, puis son bouton.
   - Un `h2` identique à son bouton n'apporte rien à la liste des titres.
   - Titre de repli proposé : « Aller plus loin » / “Take the next step”.
10. **Annonce d'étape hors des points de repère** : le paragraphe vivant « Étape n sur N… » est placé avant le `banner`. Le mettre dans `main`. Sans effet visuel.

## Limites

- **Pas de vrai lecteur d'écran** (NVDA, VoiceOver) : les noms et rôles viennent de l'arbre d'accessibilité de Chromium. Une passe NVDA sur P2-2 et P2-3 est conseillée après correction.
- **Non couverts ici** : quiz, formulaire de contact, porte par e-mail (invitation, domaine), étapes vidéo et HTML. Le contenu balisé du PDF est vérifié par `center.e2e` (structure, H1, PDF/UA), pas par moi.
- **Mode sombre** : vérifié par `prefers-color-scheme`. Le style forcé « sombre » de la page publique n'est vu que sur cette page.
