# Inventaire : specs validées ↔ app (main f11e3a63), 17/12

Mise à jour de `inventaire-livraison-2026-12-01.md`. Méthode :
- vérification dans le code de `main` (textes de `fr.json`, composants) ;
- les recettes UX du 13 au 17/12 (`audit/recette-*`) ;
- la matrice des fonctionnalités de la page de suivi, mise à jour le même jour.

Les lignes livrées depuis le 01/12 sont listées une fois en bas (§4) ; on ne détaille que ce qui reste.

## 1. INSPECTOR-01 v1.1 et voix : livrés

Le 01/12, tout le bloc était « Pas livré » ou « Partiel ». C'est maintenant livré et recetté :
- le socle `components/inspector/*` ;
- les panneaux Étape, Hotspot et Points d'intérêt ;
- Bouton d'action, avec l'état vide P1-4 (LOT3-01) ;
- Suite du parcours, Zoom, Projecteur, Recadrage et Design ;
- **Flou** en panneau d'outil, pour les captures et les étapes HTML (r087, recette du 17/12) ;
- **Réglages de la démo** en 10 rubriques (r089) ;
- **Bulle** avec aperçu non modifiable (r090) ;
- **Voix off** : « Retirer la voix » dans la carte (r092), transcription avec puces (r091).

L62 Voix off et la vue du mode de l'extension (0.3.3, puis 0.3.8 et 0.3.9) sont aussi livrés.

## 2. Specs du 01/12 (§3) : état au 17/12

| Spec | 01/12 | 17/12 | Ce qui reste |
| --- | --- | --- | --- |
| Éditeur P1 (21/11) | Partiel | **Livré** | « Depuis une autre démo… », « Améliorer avec l'IA » et « Télécharger la capture » sont là, ainsi que l'état vide commun P1-4. |
| L63 Assistant | Partiel | **Livré** | Remplacé par AGENT-01 (§3). « Tout appliquer » est là. |
| INVITE-01 | Pas livré | **Livré** | Page Invitation avec les cas expirée et annulée, et « Demander une nouvelle invitation ». |
| A2 Éditeur avancé | Partiel | Partiel | §1, surcharge par étape (« Pour cette étape ») : pas livrée. « Appliquer à… » et « n choix » sont là. Pas prioritaire pour la DSIML. |
| A1 et F1 Partage | Partiel | Livré pour l'essentiel | « Rendre publique » avec confirmation RGPD. Le bouton pop-up a son texte et sa position (« Dans le texte de la page », « Flottant ») dans Diffuser › Intranet. Seul manque le format « Lien texte » : « Dans le texte de la page » couvre le besoin, donc ce n'est pas un lot. |
| L65 Partager | Partiel | Non revérifié | La pastille d'accès dans l'en-tête des onglets est à revoir lors d'une prochaine recette de Partager. |
| L11 Partage sécurisé | Partiel | **Livré** | Champ « Message (facultatif) ». Le lien personnel reste valable 1 h : c'est accepté, et l'e-mail d'accès l'annonce (recette EN-01, 17/12). |
| L46 Variables | Partiel | **Livré** | Plus aucun `{{…}}` visible : puces dans Bulle et Transcription (r090, r091). |
| L12 Gains éditeur | Partiel | **Livré** | Rail « Flou ou masque », « Appliquer à » en choix dans le Flou HTML. |
| L19 Analytics | Partiel | **Partiel** | Les filtres du haut ne s'appliquent pas aux onglets « Sondages et tests » et « Segments » : `SurveysTab` et `SegmentsTab` ne lisent pas la barre de filtres. → **Lot 3.** |
| F3 Suivi des apprenants | Partiel | **Partiel** | L'onglet « Pilotage par structure » (KPI, carte de chaleur structure × module, courbe, exports) n'existe pas. → **Lot 1.** |
| F4 Centre de formation | Partiel | **Partiel** | Le guide en 3 étapes est livré (r093). Les sections « Collection » et « Automatique » n'existent pas : seuls les parcours sont possibles. → **Lot 2.** |
| RADIUS-01 | Partiel | **Livré** | Étape B recettée (4a71907f..234e604a). |
| EMPTY-01 | Partiel | **Livré** | Audit des états vides et recettes ERR-01. |
| MOTION-01, L48-B, L18, L48-G | Livré | Livré | — |
| Deltas T5 et T9 | Partiel | Non revérifié | À voir lors de l'audit visuel suivant. |
| Retours 24/11 (§3) | Partiel | **Livré** | « Choisir dans la médiathèque » est là ; « Exporter (PDF, GIF) » n'est plus dans le menu ⋯. |

## 3. Lots du 01/12 (§4) : livrés

| Lot | État au 17/12 |
| --- | --- |
| Centre de formation, guide v2 | Livré (guide en 3 étapes, « À faire maintenant ») |
| Vidéo et zoom (VIDEO-ZOOM-01) | Livré (lot L70) |
| Agent AGENT-01 | Livré : actions avec aperçu et annulation, « + » avec les étapes mentionnées et le Mode Plan, commandes `/`, fichier joint (PDF et texte ; les images sont refusées tant qu'on ne sait pas y masquer les données) |
| Extension | 0.3.9 recettée (`audit/recette-ext-039-2026-12-16`) |

En plus, livrés et recettés du 13 au 17/12 :
- la recette agent03 ;
- l'adresse retirée (§1 ter) ;
- L27, journal des téléchargements ;
- r076, copie fixe et sa bande ;
- r080 à r084, l'extension ;
- r085 à r093, l'éditeur ;
- le bandeau de republication des recadrages ;
- les e-mails anglais (EN-01).

## 4. Reste hors code

- **Reportés volontairement** : PDF « mode d'emploi » complet (L15) et domaine personnalisé (vague B, qui demande un compte externe). Le SCORM léger (L16) est livré.
- **Dépendances externes** (matrice, statut « clé ») : SSO, CRM, enrichissement. Hors du champ de l'UX.
- **Images jointes à l'Assistant** : refusées pour la première mise en ligne (décision du chef du 17/12). À rouvrir quand on saura lire le texte d'une image pour en masquer les données (`specs/agent-01-fichier-joint.md` §1).

## 5. Les 3 prochains lots visibles par le client, par priorité

Le détail de chaque lot est dans `lots-2026-12-17.md`.

1. **Pilotage par structure** (F3 §2) : l'onglet des chefs de projet. C'est la promesse principale du suivi pour la DSIML : voir où chaque structure en est, module par module.
2. **Centre de formation : sections Collection et Automatique** (F4 §3) : organiser le centre autrement qu'en parcours (« Accueil d'un nouvel agent », « Nouveautés »).
3. **Analytics : filtres appliqués aux onglets Sondages et Segments** (L19 §1) : aujourd'hui, ces deux onglets ignorent la démo, la source et la période choisies.

Demandes concernées : mise à jour de l'inventaire et de la matrice, et 3 prochains lots (chef, 17/12).

## 5. Revérification du 18/12 (demande du chef)

Code : `claude/dev-mvp` à 48921b1a. Captures dans `audit/reverif-l65-t5-t9-2026-12-18/`.

| Point | Verdict | Détail |
| --- | --- | --- |
| L65, pastille d'accès | **Livré** | La pastille a quitté l'en-tête. Le bandeau d'accès (« Toute personne avec le lien », « Changer l’accès ») est la première ligne de Lien. Les boutons d'envoi sont en icônes seules avec infobulle : c'est la décision plus récente de la planche client 2, qui remplace les « trois boutons libellés » de L65 §3. |
| T5, sélection dans « Nouvelle démo » | **Écart P3** | La carte de type choisie a un fond rose (`primary-soft`) et une coche. T5 demande un contour de 2 px `text`, sans aplat rose. La coche garde un repère qui n'est pas que de la couleur : ce n'est pas bloquant. Correction : contour de 2 px `text`, fond `surface`, coche gardée. |
| T9, boutons des barres de filtres | **Retiré** | T9 (20/11) demandait des boutons `surface` sans bordure. Depuis, les barres de filtres à bordure de 40 px ont été validées dans toutes les recettes (Démos, Analytics, Lot 3 du 17/12). T9 est remplacé par cet usage, et l'écart est clos sans travail. |

## 6. Conclusion au 18/12 : périmètre spécifié livré

Avec les lots 1, 2 et 3 du 17/12 (recettés OK), les outils « plus tard » de l'agent (recettés OK le 18/12) et le §5 ci-dessus, **le périmètre spécifié et visible par le client est livré**. Il ne reste aucun lot.

Ce qui reste n'en est pas un :
- **T5** dans « Nouvelle démo » : une retouche P3, à faire au fil de l'eau.
- **A2 §1**, surcharge par étape (« Pour cette étape ») : pas livrée et pas demandée par la DSIML. Je ne la propose pas comme lot tant qu'un client ne la demande pas.
- **Hors périmètre, par décision du chef :** `translate_demo` (coût d'IA réel, décision du propriétaire attendue) et les outils Leads de l'agent (pas de pipeline).
- **Reportés par décision écrite (01/12) :** PDF « mode d'emploi » (L15), SCORM léger (L16) et domaine personnalisé.
