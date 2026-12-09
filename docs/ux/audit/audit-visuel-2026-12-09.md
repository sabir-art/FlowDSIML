# Audit visuel de l'app réelle, 09/12/2026

App de `claude/dev-mvp` (2fa2aa8c), faux Supabase, données fictives (acme, example.com). Écrans : la liste de `apps/web/e2e/a11y.e2e.cjs` (108 écrans), en clair et en sombre, à 1 440 et 390 px, soit 432 vues. 390 vues auditées : les 42 restantes sont des scénarios d'outils de l'éditeur et de Diffuser à 390 px, où l'éditeur affiche « L'éditeur s'utilise sur ordinateur » (comportement attendu, rien à auditer).

Planche : `audit-visuel-2026-12-09.png`.

## Méthode

Pour chaque vue, des contrôles automatiques dans la page, puis une revue à l'œil de toutes les vues à 390 px en sombre et des écarts relevés :

| Règle | Contrôle |
| --- | --- |
| COMP-01 | Contrôle natif visible (`select`, case, radio, date, heure, couleur, curseur, fichier) |
| RADIUS-01 | Contrôle de 24 à 48 px en pilule ; rayon hors des familles (4, 6, 8, 10, 12, 16 px, rond) |
| FIELD-01 | Champ d'une ligne hors de 32, 36, 40 ou 48 px |
| EMPTY-01 | Bouton d'un état vide qui répète une action de l'en-tête |
| MOTION-01 | Durée de transition ou d'animation hors des jetons |
| Mobile | Défilement horizontal de la page à 390 px |

Non couvert : les états de focus au clavier (FIELD-01 §11.4) et le déroulé des animations, seulement leurs durées.

## Conforme

- **COMP-01** : aucun contrôle natif visible sur les 390 vues.
- **EMPTY-01** : aucun état vide ne répète l'action de l'en-tête.
- **Mobile** : aucun défilement horizontal à 390 px.

## Écarts, classés (impact, puis taille)

Aucun ne demande de décision du client : toutes les règles concernées sont validées.

| # | Écart | Règle | Où (écrans) | Fichier probable | Taille |
| --- | --- | --- | --- | --- | --- |
| 1 | **Pilules sur des contrôles.** Onglets Édition · Aperçu · Analytics · Leads · Visiteurs de l'en-tête de l'éditeur (30 px, rayon 999) ; « Ajouter une étape » (36 px, rayon 999) ; boutons ↑ ↓ de la liste d'étapes ; sélecteur « Étape » de l'éditeur étroit ; filtres de Paramètres › Intégrations (Toutes, Connectées…) ; « + Étiquette » de la liste des démos (24 px) ; « Terminer » du Présentateur ; poignées « Replier les étapes » et « Replier les dossiers ». Attendu : 8 px (petit contrôle) ou 10 px (contrôle). | RADIUS-01 §1 « Pas de pilule pour un contrôle » | Éditeur (toutes les vues), Intégrations, Démos (liste), Présentateur, colonnes repliables | `pages/editor/shell-etapes.css` (`.ed-tabs`), `pages/editor/shell-cadre.css` (l. 122, 215, 422, 445, 466), `styles/app/etiquettes-suite.css` (`.tg-line`), `pages/demos/liste.css:279`, `pages/present/*.css` (barre, minuteur, notes, presentateur), `styles/app/medias-suite.css:276` | Moyenne |
| 2 | **RADIUS-01 n'est appliqué qu'à `packages/ui`.** Dans `apps/web/src`, 611 rayons sont écrits en dur, contre 190 jetons ; 84 sont des pilules (`999px`, `99px`). La garde CI du §3 (`rayons-regles.e2e.cjs`) n'existe pas. L'écart 1 en découle, et il reviendra sans garde. | RADIUS-01 §3 | Toute l'app | `apps/web/src/**/*.css` ; nouvelle garde `apps/web/e2e/rayons-regles.e2e.cjs` | Grande, mais mécanique |
| 3 | **Rayons hors famille.** Cartes KPI à 20 px (surface : 12) ; panneau Commentaires de l'éditeur étroit à 24 px (feuille : 16 px en haut) ; centre de formation, quiz, présence, aperçus à 14 px (17 occurrences). | RADIUS-01 §1 | Analytics (espace et démo), Commentaires à 390, Centre de formation, Quiz | `components/kpi/kpi.css` (l. 5, 253, 262), `pages/editor/comments/fil.css:326`, `pages/center/center-*.css`, `pages/editor/quiz/quiz.css:43` | Petite |
| 4 | **Hauteurs de champ.** Recherche à 34 px au lieu de 36 (Démos, Glossaire) ; champs à 38 px au lieu de 40 : mot de passe (connexion, nouveau mot de passe, centre de formation), adresse de la page publique, Général, recherche de membres, date et heure des règles de partage. | FIELD-01, COMP-01 (champ 40 px, recherche 36 px) | Démos, Glossaire, Connexion, Page publique, Général, Équipe, Partager › règles de l'espace | `pages/demos/dossiers.css` (l. 123, 217), `styles/parametres.css:56`, `pages/settings/brand/public-page.css:73`, champ mot de passe et date de `packages/ui` | Petite |
| 5 | **Télécommande.** « Se connecter » reprend la classe `.rmp-next` et donc le vert de « Suivante » : le vert est réservé au geste « diapo suivante ». Attendu : bouton principal. Champ et bouton à 14 px. | Composants §17 (une action principale à la couleur de marque), RADIUS-01 | Télécommande du présentateur (mobile) | `pages/present/telephone.css:180` | Très petite |
| 6 | **Durées hors jetons.** Orbe de l'assistant : 220 ms (canvas) et 300 ms (repli). Attendu : 200 ms (`base`) ou 320 ms (`slow`). | MOTION-01 §1 | Éditeur › Assistant | `assistant/*.css` (orbe) | Très petite |

## Proposition de lot

Un seul lot « RADIUS-01, étape 2 » couvre les écarts 1 à 3 : remplacer les rayons en dur par les jetons de famille, retirer les pilules des contrôles, puis ajouter la garde CI. Les écarts 4 à 6 se font dans le même passage. Contrôle de fin : relancer cet audit (aucune pilule, aucun rayon hors famille) et `styles-instantane` pour vérifier que seuls les rayons et les hauteurs ont changé.
