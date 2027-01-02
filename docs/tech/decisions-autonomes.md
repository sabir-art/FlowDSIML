# Décisions prises en autonomie (développeur)

Consigne du client (01/12) : le développeur décide seul, en suivant les specs de l'UX, les lois de l'UX, la sécurité et
la règle des composants partagés, et note ici chaque décision : contexte, choix, raison. Les plus récentes en bas.

## 01/12 · Vidéo gravée : graphe audio qui ne démarre pas (diagnostic 2d, 67baa375)

- **Contexte** : sans geste de la personne, l'AudioContext de la gravure des masques démarre « suspendu ». La vidéo
  branchée dessus ne joue pas : la préparation ne finissait jamais (constat du banc, pas seulement une piste muette).
- **Choix** : démarrer le graphe avant d'y brancher la vidéo ; s'il ne démarre pas en 1 s, graver sans son.
- **Raison** : une vidéo sans son vaut mieux qu'une préparation bloquée ; la personne garde la main (contrôle et
  liberté). Le cas normal (graphe démarré) garde le son, mesuré par l'e2e `burn-audio`.

## 01/12 · Agent A0 : plafonds par plan (c01b0d35)

- **Contexte** : la v4 crée `ai_agent_effort_max` et `ai_agent_runs_monthly` sans valeurs.
- **Choix** : Rapide pour free, Équilibré pour pro, Approfondi pour business et enterprise ; 20, 400, 2 000 et 10 000
  demandes pondérées par mois.
- **Raison** : progression régulière par plan, coût maîtrisé au plus bas ; valeurs modifiables par une migration, sans
  code.

## 01/12 · Agent A0 : la Console ne peut que baisser une zone (3e1c5b93, 2e412611)

- **Contexte** : la v4 permet à la Console de régler la matrice, « sans lever un X du code ».
- **Choix** : le plafond de chaque zone est son niveau par défaut ; la Console peut le baisser, jamais le monter
  (`ABOVE_CODE_MAX`).
- **Raison** : sécurité ; monter une zone au-delà du défaut validé par l'UX n'a pas de cas d'usage aujourd'hui.

## 01/12 · Agent A0 : emplacements des chemins d'interface (3e1c5b93)

- **Contexte** : `UI_PATHS` cite des libellés i18n et un emplacement (`where`).
- **Choix** : `where` est un identifiant fermé (en-tête, rail, menu Plus…), traduit au lot A1 avec le rendu des étapes.
- **Raison** : pas de clés i18n sans usage ; les libellés, eux, sont déjà contrôlés en FR et en EN (garde 6).

## 01/12 · Base d'aide : visites guidées exclues (9fe1fee9)

- **Contexte** : parité FR/EN exigée, liste d'exceptions vide ; les 14 visites guidées n'existent qu'en français.
- **Choix** : la base prend les 23 articles (43 fiches par langue) ; les visites entreront avec leur version anglaise.
- **Raison** : une fiche sans équivalent anglais casserait la parité ; les articles couvrent les mêmes sujets.

## 01/12 · Suppression douce des étapes : live_steps() plutôt qu'une vue

- **Contexte** : option A du chef (steps.deleted_at, RLS restrictive, filtre dans les fonctions security definer).
- **Choix** :
  - une fonction SQL `public.live_steps()` qui rend `setof public.steps` (non supprimées) ;
  - les fonctions qui montrent ou copient du contenu la lisent : `publish_demo`, `editor_load` (et les bulles des étapes
    supprimées), `duplicate_demo`, `save_demo_as_template`, `demo_step_counts`, `dashboard_home`, `demo_text`,
    `enforce_step_limit`, `remote_payload` ;
  - les autres lectures sont des exceptions motivées dans `scripts/check-live-steps.mjs` (médias encore utilisés par une
    étape restaurable, historiques d'analytics et de commentaires, déclencheurs, instantanés publiés) ;
  - garde CI dans `pnpm lint` : la dernière définition de toute fonction qui lit `public.steps` passe par
    `live_steps()` ou figure dans la liste.
- **Raison** : une vue figerait `*` à sa création et perdrait les colonnes futures ; le type d'une fonction `setof`
  suit la table. Les médias d'une étape restaurable ne doivent pas être dits libres avant la purge.
- **Suite** : l'éditeur appellera `soft_delete_steps` au lot A2 (avec la corbeille et Ctrl + Z) ; d'ici là, la
  suppression manuelle reste définitive. Les types (`packages/supabase-types`) suivront avec ces appels.

## 01/12 · Centre de formation : aides des étapes du guide en anglais (5b2ff411)

- **Contexte** : la proposition donne les titres anglais des 3 étapes, pas leurs aides.
- **Choix** : traduction en anglais britannique, au plus près du français et du vocabulaire unique (course, module).
- **Raison** : sans elles, le guide anglais serait incomplet ; la garde de l'anglais britannique les contrôle.

## 01/12 · Agent A0 : plafond d'effort de l'espace

- **Contexte** : `ai_reserve_run` lit `workspaces.settings.ai.agentEffortMax`, protégé (écriture par RPC seulement).
- **Choix** : son réglage (`set_ai_settings`) arrive avec l'écran des réglages, au lot A1.
- **Raison** : pas de RPC sans interface ni appelant ; la lecture est déjà testée (le plafond de l'espace ne peut que
  baisser celui du plan).

## 01/12 · INSPECTOR-01 v1.1 : écarts assumés avec les planches

- **Contexte** : conversion des 13 panneaux de droite au langage v1.1 (jetons, composants, audit automatique).
- **Choix** :
  - aperçu de la bulle en tête d'Étape et du Hotspot reporté : il demande un éditeur de bulle sur place, hors du
    périmètre « grammaire » de la v1.1 ; le reste des deux panneaux est livré ;
  - libellé « Titre de l'étape » gardé dans Étape (4 e2e et la recherche y renvoient), drapeaux de langue non
    affichés (pas de jeu de drapeaux dans le dépôt ; un drapeau ne dit pas une langue) ;
  - Voix off : le titre en double de la section est masqué en CSS plutôt que retiré (VoiceFields sert aussi sous la
    bulle du Hotspot, où il reste utile) ;
  - Projecteur : la vignette montre l'étape en cours, halo au repos sur son premier hotspot, comme le canevas ;
  - Format des écrans : l'aperçu Avant / Après est gardé (absent de la planche) : c'est le seul moyen de voir l'effet
    avant « Appliquer à toutes les étapes », action lourde ; le bouton passe à contour, sans confirmation retirée ;
  - Réglages de la démo : Formulaire de lead, Chapitres et Checklist (absents de la planche) sont repliés comme les
    5 sections nommées, avec leur résumé (Miller : 2 sections ouvertes) ;
  - Recadrage : « Lier » largeur et hauteur est désactivé par défaut (la saisie libre reste le cas courant).
- **Raison** : specs et lois de l'UX d'abord ; on ne retire pas une fonction livrée sans décision écrite.
- **Contrôle** : `apps/web/e2e/inspecteur.e2e.cjs` (277 contrôles, clair et sombre, Flou compris), ajouté à la CI.

## 01/12 · EMPTY-01 : démo d'exemple et pages de liste

- **Contexte** : « Voir un exemple » était grisé (« Bientôt »), faute de démo d'exemple ; la règle L48-B mettait
  « Nouvelle démo » au centre de l'état vide et la retirait de l'en-tête.
- **Choix** :
  - démo d'exemple = produit fictif maison « Acme CRM » (`apps/web/scripts/example-demo/crm.html`), capturé en
    démo statique embarquée (`public/help/example-crm[-en]/`) par `scripts/example-capture.cjs`, et jouée par le
    lecteur réel en aperçu dans la fenêtre des visites (aucune statistique, aucune donnée créée dans l'espace) ;
  - EMPTY-01 prime sur L48-B : l'action de création reste dans l'en-tête, même liste vide ; l'état vide n'a que
    des actions qui font autre chose (« Voir un exemple », « Ajouter un formulaire » qui mène à l'éditeur) ;
  - Apprenants et Centre : le bouton « Créer une formation » de l'état vide ouvrait le même panneau que « Gérer
    les formations » de l'en-tête : retiré ; « Gérer les formations » est affiché même sans formation ;
  - Commentaires d'une étape : variante compacte (une ligne), sans aperçu ;
  - aperçus faits de briques sans dégradé (le socle et le masque restent la seule exception de la spec).
- **Raison** : spec EMPTY-01 §1 et §3 ; une démo d'exemple ne doit ni montrer un produit tiers ni créer de données.
- **Contrôle** : `e2e/etats-vides.e2e.cjs` couvre 11 pages (clair, sombre, 1 440 et 390 px) ; `l48b-vides` ouvre
  la démo d'exemple dans le lecteur.

## 01/12 · INSPECTOR-01 v1.1 : correctifs de la CI a11y de main

- **Contexte** : la CI a11y (job 142772205007) refusait les nouveaux panneaux (FIELD-01, §18.6, 2.4.11,
  débordement, MOTION-01).
- **Choix** :
  - 8 px entre deux lignes empilées (au lieu des 4 px de la Proximité v1.1) : la règle §18.6 contrôlée par la CI
    prime ; l'écart reste plus petit que les 25 px entre sections, donc les groupes se lisent toujours ;
  - champs à préfixe (X / Y / L / H, couleurs) : le vrai champ couvre la case et porte seul le focus FIELD-01 ;
    la lettre, la pastille et l'unité sont posées dessus ;
  - filets de la carte A/B et des sections de la fenêtre du Flou dessinés en ombre, pour qu'aucun ancêtre ne soit
    pris pour le porteur du focus ;
  - pied collé du panneau : `scroll-padding-bottom` sur le corps, le contrôle focalisé n'est jamais dessous.
- **Raison** : demande du chef ; les contrôles CI sont la référence de mise en ligne.

## 01/12 · INSPECTOR-01 v1.1 : Voix off fidèle à la planche

- **Contexte** : le client exige la reprise à l'identique des planches v1.1 ; premier panneau du plan de recette.
- **Choix** : structure, ordre, libellés et composants de `v1-1-planche-voix-off.png` repris tels quels (carte
  « Voix en place · Antoine » sans orbe, durée seule au repos, Texte lu rempli avec « 53 car. · ≈ 5 s », région
  « Synthèse » avec la liste Langue à drapeau et la voix compacte, carte « Nouvelle voix » à contour de marque avec
  Régénérer en bouton icône de 28 px et « Garder l'actuelle » à contour, « Lecture auto », « Sous-titres », pied
  « Retirer la voix » collé en bas). La mention de la synthèse vocale passe dans l'aide « ? » de Texte lu, la
  planche n'en ayant pas sur Voix.
- **Écarts restants** :
  - 8 px entre Langue et Voix (au lieu de 4) : règle §18.6 de la CI, voir l'entrée des correctifs a11y ;
  - pastille de variable « Nom de l'entreprise » en couleur de marque (catalogue des variables L46) au lieu de
    « Entreprise » en bleu sur la planche : le libellé vient de la donnée, le style est celui du catalogue partagé ;
  - voix par défaut « Camille » au lieu d'« Antoine » : donnée fictive du seed, pas un écart d'interface ;
  - boutons de la région à 32 px (au lieu de 40 px auparavant) : taille des contrôles de la planche (C4).
- **Contrôle** : `voix-off`, `voix-sous-titres-ia`, `interrupteur-lecture`, `inspecteur` (PANELS=voice),
  `champs-focus`, `espacements` et `defilement-horizontal` filtrés sur l'éditeur ; captures dans
  `docs/tech/recette-inspector/`.

## 01/12 · INSPECTOR-01 v1.1 : Étape fidèle à la planche

- **Contexte** : deuxième panneau du plan de recette (planche « Contenu de l'étape », colonne Après).
- **Choix** :
  - en-tête « Étape 1 » (numéro de l'étape) ;
  - section « Bulle » en tête : aperçu de la bulle sur la couleur du canevas, titre et texte modifiables sur place
    (variables en pastille, Ctrl + B et Ctrl + I gardés), « 1 / 5 » et le bouton ; dessous « Généré par IA, à
    vérifier » et « Modifier dans l'aperçu » (place le curseur dans le titre) ; Position en 5 icônes
    (Automatique, Au-dessus, En dessous, À gauche, À droite) ; Bouton (Suivant, Aller à une étape, Ouvrir un lien,
    Aucun), avec sa ligne Vers ou Lien ;
  - section « Étape » : Nom (« { } » en icône), Animation (Aucune, Saisie, Défil. ; nom complet lu par le lecteur
    d'écran), Chapitre, Lead « ? », Page avec ↗ ;
  - Accessibilité : Texte alt. sur une ligne (le compteur disparaît, 250 caractères au plus) ;
  - Test A/B : libellé « ? » et « Créer une variante B » à contour sur une ligne ;
  - « Notes de l'étape » avec « Privées », l'aide reste lue par le lecteur d'écran ;
  - la bulle garde les couleurs du lecteur en thème sombre.
- **Écarts restants** :
  - menu ⋯ de l'en-tête : branché avec le lot Hotspot (mêmes actions que le menu de l'étape de la liste) ;
  - 8 px entre deux lignes (au lieu de 4) : §18.6 ;
  - pastille de variable au style du catalogue L46 ;
  - titre et texte de la bulle serrés à 2 px : `data-gap-exempt` sur la carte, comme dans le lecteur.
- **Contrôle** : `inspecteur` (PANELS=step), `texte-alternatif`, `capture-animations`, `ab-editor`, `present`,
  `presentateur-complet` (corrigé : « Notes de la démo » est repliée), `champs-focus`, `espacements`,
  `defilement-horizontal` filtrés sur l'éditeur ; capture `docs/tech/recette-inspector/02-etape.png`.

## 01/12 · INSPECTOR-01 v1.1 : Hotspot fidèle à la planche

- **Contexte** : troisième panneau du plan de recette (planche « Contenu de l'étape », Hotspot sélectionné, Après).
- **Choix** :
  - en tête, ce que montre la planche : retour ‹ « Hotspot 1 », « Bulle » (aperçu modifiable sur place, partagé
    avec Étape), « Guidage ? » (Hotspot, Zone, Libre · Bientôt, icônes de la planche) et Pulsation en interrupteur,
    « Position et taille ? » en 2 × 2 écrit à la française (« 24,3 % », virgule ou point acceptés, flèches ± 1,
    Maj ± 0,1) ; pied « Supprimer le hotspot » collé en bas ;
  - la spec (§ « La règle vaut pour tous les panneaux ») interdit de retirer une fonction validée : les réglages
    absents de la planche sont repliés sous ces trois sections, avec leur résumé, comme les Réglages de la démo
    (Pareto) : « Position et boutons » (Position en 5 icônes, Bouton, libellés Précédent et Suivant, Afficher
    « Précédent », appliquer à toutes les étapes, copier ce style), « Bouton d'appel à l'action », « Rédaction
    assistée » (Assistance IA), « Voix off » (L38-10) ;
  - pendant la saisie dans l'aperçu, la barre B, I, lien et « { } » apparaît : la mise en forme et l'insertion
    de variables restent possibles sur place ; le repère « IA » (L30-02) est sous l'aperçu ;
  - Étape : menu ⋯ dans l'en-tête, « Menu de l'étape », mêmes actions et raccourcis que la liste des étapes.
- **Écarts restants** : sections repliées en plus de la planche (ci-dessus) ; pastille de variable au style du
  catalogue L46.
- **Contrôle** : `inspecteur` (PANELS=step,hotspots), `editor`, `variables`, `assistance-ia`, `arrivee-capture`,
  `bulle-precedent`, `l12`, `l48e-editeur`, `vague-b`, `etapes-menu`, `capture-etapes` ; `champs-focus`,
  `espacements`, `defilement-horizontal` filtrés (éditeur, Assistance IA) ; la route a11y « Assistance IA
  (proposition) » et `a11y-clavier` (valeurs à la française) mises à jour pour la CI.

## 01/12 · INSPECTOR-01 v1.1 : Points d'intérêt, Bouton d'action, Suite du parcours fidèles à la planche

- **Points d'intérêt** : 8 px du titre à la liste, 12 px de la liste à « Ajouter un hotspot » ; pastille à la couleur
  du point du canevas (#d60b52, 5:1 avec le blanc dans les deux thèmes) ; chevron à la couleur du texte.
- **Bouton d'action** : ligne de l'interrupteur à 32 px ; aperçu sur la couleur du canevas, 16 px de marge ; filet
  entre l'aperçu et la section « Bouton » ; champs Libellé et Lien à 32 px avec « { } » en icône seule (règle
  étendue à tous les champs d'une ligne de l'inspecteur).
- **Suite du parcours** : règle sur la surface du panneau encadrée (rayon 12, 8 px) ; « Si {{company}} ▾ » et
  « est ▾ » sur une ligne, Valeur dessous ; la source s'écrit « {{company}} » (sans « Variable ») ; erreur courte
  avec icône (« Choisissez une destination »), le champ garde son fond gris et prend un trait rouge.
- **Écarts restants** : 8 px entre deux lignes (§18.6).
- **Contrôle** : `inspecteur` (PANELS=hotspots,cta,next), `editeur-donnees`, `branch`, `mouvement-regles`,
  `parcours`, `regles-partage`, `l48e-editeur`, `editor` ; `champs-focus`, `espacements`, `defilement-horizontal`
  filtrés sur l'éditeur.

## 01/12 · INSPECTOR-01 v1.1 : planche Écran (Flou, Zoom, Projecteur, Recadrage, Image)

- **Communs** : l'aide « ? » suit toujours le titre de section (portée et compte à droite) ; options des segmentés
  à texte centrées ; aperçus (Zoom, Projecteur, Recadrage, Image) posés sur la surface du canevas avec 14 px
  autour, poignées aux coins du cadre du Recadrage.
- **Flou (fenêtre)** : en-tête « Zones floutées » de 48 px ; « Sur cette capture » en lignes de 36 px (icône, « Zone
  N », taille en pixels, corbeille de 28 px), « Tracez un rectangle sur la capture » sous la liste (déplacé de sous
  le canevas) ; la zone choisie : Effet (Flou, Pixels, Masque) et Intensité en lignes, l'information sur
  l'incrustation derrière « ? » ; Forme, Teinte, Position et taille et « Appliquer à toutes les étapes » repliés
  dans « Forme, teinte et position » (aucune fonction retirée). « Flou N » devient « Zone N », « Aplat » devient
  « Masque » (libellés de la planche).
- **Zoom** : H et V écrits « 50 % » (même champ que Position et taille) ; icône de « Centrer sur le hotspot ».
- **Projecteur** : « Fixe si moins d'animations » dans sa propre section ; valeurs des curseurs en 600.
- **Image** : icônes « Remplacer la capture » et « Ajouter une image » de la planche.
- **Écarts restants** : poignée des curseurs à 20 px (COMP-01 §6, que la spec INSPECTOR ne change pas) au lieu de
  14 px ; Intensité affichée en pixels (« 12 px ») au lieu d'un mot (« Forte ») : la valeur exacte reste lisible ;
  section repliée du Flou en plus de la planche ; proportions des vignettes : celles de la capture fictive.
- **Contrôle** : `inspecteur` (PANELS=zoom,spotlight,crop,image,blur), `flou-style`, `l12`, `l48e-editeur`,
  `capture-recadrage`, `image-calques`, `projecteur` ; `champs-focus`, `espacements`, `defilement-horizontal`
  filtrés sur l'éditeur ; `conformite` (Masque) mis à jour pour la CI.

## 01/12 · INSPECTOR-01 v1.1 : planche Apparence et démo (Design, Assistant, Réglages)

- **Design** : tuiles de style compactes sur 2 colonnes (vignette avec mini-bulle, nom, coche ; « Par défaut »
  lu par le lecteur d'écran) ; codes de couleur sans « # » (acceptés avec ou sans) ; Forme : Coins (Droits,
  Arrondis, Ronds), Cadre (Adresse, Aucun), Police, en lignes.
- **Assistant** : contexte en pastille « Étape n » (la démo reste lue par le lecteur d'écran) ; messages en bulles,
  auteur lu par le lecteur d'écran ; proposition « Étape n · texte de la bulle » ; saisie d'une ligne
  « Demandez une modification… » avec « Auto » et Envoyer ; « La conversation est effacée à la fermeture » sous la
  saisie, sans point.
- **Réglages** : drapeau devant la langue.
- **Écarts imposés par la CI** : bordure visible au repos sur la saisie de l'Assistant (FIELD-01, champ à bordure) ;
  8 px entre Ignorer et Appliquer (§18.6).
- **Écarts à trancher par l'UX** (fonctions validées absentes de la planche, gardées sous ce qu'elle montre) :
  Design : détails du cadre du navigateur, fond et dégradé, mode lecture, marque (logo, mention), bouton de la page ;
  Assistant : orbe de l'en-tête (Orbe v4) et modèle dans la mention (« Généré par IA (Auto) », L41) ; Réglages :
  aperçu Avant / Après du format, sections repliées Formulaire de lead, Chapitres et Checklist, aide « ? » des
  Étiquettes.
- **Contrôle** : `inspecteur` (PANELS=design,assistant,settings), `assistant`, `editor`, `composeur`, `theme`,
  `styles`, `marque`, `captures-a2`, `l49-reglage`, `capture-cadre`, `sandbox-vivant-reglages` ; `champs-focus`,
  `espacements`, `defilement-horizontal` filtrés.

## 01/12 · INSPECTOR-01 v1.1 : passage de correction unique (recettes des lots 1 à 5)

- **Contexte** : recettes UX des lots 1 à 4 (messages du chef de 20 h 20 à 22 h 27) et source HTML/CSS de l'UX
  (origin/claude/ux-design-system, c5ce2924, `docs/ux/propositions/inspector-01/source/`).
- **Communs** :
  - aperçu de la bulle aux mesures de `.bub` (titre 13 px, texte 12,5 px, interligne 1,45, 10 × 12 px, rayon 12),
    pastille de variable bleue dans l'aperçu (`.bub .var`), couleurs du lecteur ; « Généré par IA, à vérifier »
    (icône) et « Modifier dans l'aperçu » sur une ligne ;
  - « ? » à 4 px du libellé partout (le bouton garde sa cible : son retrait intérieur fait l'écart) ;
  - apostrophe typographique ’ dans tous les textes de l'éditeur et de l'Assistant (`editor.*`, `ai.*`) ;
  - texte indicatif des champs à variables : il ne s'affichait nulle part (`attr()` lu sur le paragraphe au lieu
    de la zone) ; corrigé.
- **Voix off** : 8 px du compteur à « Synthèse », 12 px de « Synthèse » à « Régénérer la voix » (deux états) ;
  Lecteur : lignes de 32 px au pas de 40 ; onde jusqu'à 12 px de la durée.
- **Étape** : « Aucun » gris dans Chapitre et Lead (et « Aucun » au lieu de « Aucun formulaire ») ; texte alt.
  indicatif sans point ; section repliée « Boutons de la bulle » entre Bulle et Étape, fermée, résumé
  « Précédent · Suivant » (libellés, Afficher « Précédent », appliquer à toutes, copier ce style).
- **Hotspot** : les 4 sections repliées sont retirées ; le panneau s'arrête à Position et taille. Position et
  Bouton : Bulle d'Étape ; bouton d'appel à l'action : panneau Bouton d'action ; voix : Voix off ; rédaction
  assistée (Rédiger, Raccourcir, Corriger, L30-02) : panneau Assistant, sous les suggestions de l'état vide.
- **Points d'intérêt** : « Ajouter un hotspot » à 32 px ; le dernier point ouvert reste surligné au retour à la
  liste (capture : 2 points, le n° 1 sélectionné).
- **Bouton d'action** : Lien vide avec « https:// » en texte indicatif gris ; pas de contour au repos sur Libellé
  (le contour de la capture précédente était le focus laissé par la saisie du script de capture).
- **e2e de la CI** : `bulle-precedent` (section « Boutons de la bulle »), `presentateur-complet` (section repliée
  des Réglages, déjà corrigé), `onboarding-import` (« Remplacer la capture », libellé de la planche) ; `l12`
  vérifie l'outil hotspot par le mode du canevas.
- **Écarts restants** :
  - 8 px entre deux lignes et du titre au contenu (§18.6) : du titre du Lecteur à la ligne Style, 32 px au lieu de
    26 ;
  - état « écoute » de la voix : non capturé (l'audio fictif ne se lit pas dans le navigateur de capture) ; le
    code (icône pause, onde lue en couleur de marque, « 0:02 / 0:04 ») est couvert par `voix-off` ;
  - un hotspot autre que le premier n'a plus de Position ni de Bouton dans l'inspecteur (Bulle d'Étape = premier
    hotspot) ; un bouton d'appel à l'action posé sur un hotspot ne se règle plus que par Bouton d'action (étape) :
    à confirmer par l'UX.

## 01/12 · INSPECTOR-01 v1.1 : recettes des lots 5 et 6

- **Flou** : un seul filet sous « Zones floutées » ; un seul « ? », sur « Zone N » (l'aide de l'effet y est
  ajoutée) ; section repliée « Forme et position ».
- **Interrupteurs** : éteints, piste gris clair (`--fd-insp-fill-hover`) et bouton blanc, en clair et en sombre,
  dans tout l'inspecteur ; allumés et désactivés : piste grise inchangée (L41 étape 5).
- **Design** : « + » de Style centré sur le titre ; sections repliées fermées, dans l'ordre « Cadre du navigateur »
  (résumé « Clair · barre d'adresse », masquée si Cadre = Aucun ; en démo mobile : « Cadre du téléphone »), « Fond »
  (Uni ou Dégradé), « Logo et mention », « Bouton d'action de la page » ; segmenté Style du cadre sous son
  libellé, sans débordement. Le mode lecture part dans Réglages (section Lecture, ajouté à son résumé).
- **Assistant** : orbe de 24 px avant le titre ; « Généré par IA · Auto, à vérifier » ou « · <modèle choisi> »
  (jamais le modèle résolu en Auto) ; texte indicatif de la saisie coupé par « … ».
- **Réglages** : pas de « ? » sur Étiquettes (les limites restent lues par le lecteur d'écran) ; aperçu Avant /
  Après seulement si le format ou la sortie diffère de l'origine ; « Appliquer à toutes les étapes » 12 px sous le
  dernier élément visible.
- **Contrôle** : `inspecteur` (tous les panneaux), `captures-a2`, `editor`, `capture-cadre`, `theme`, `styles`,
  `marque`, `assistant`, `assistant-modele`, `flou-style`, `l48e-editeur`, `interrupteur-lecture`, `parcours` ;
  `champs-focus`, `espacements`, `defilement-horizontal` filtrés (Éditeur, Assistant, zone de flou).

## 01/12 · INSPECTOR-01 v1.1 : 4 derniers points avant la mise en ligne

- **Points d'intérêt** : « Ajouter un hotspot » mesure 32 px (mesuré sur le bouton) ; la capture précédente datait
  d'avant le correctif.
- **Bouton d'action, Libellé** : aucun contour au repos ; le contour vu sur la capture était le focus laissé par la
  saisie du script de capture. Le bouton est désormais posé dans les données fictives, sans saisie.
- **Hotspot** : Position (5 icônes) et Bouton sous l'aperçu de la bulle, pour chaque hotspot (mêmes lignes
  qu'Étape).
- **Bouton d'action d'un hotspot** : ouvert depuis un hotspot sélectionné, le panneau règle le bouton de ce hotspot
  et l'indique par la ligne « Sur : Hotspot N » sous l'interrupteur ; ouvert autrement, il règle celui de l'étape.
- **Contrôle** : `variables` (« Sur : Hotspot 1 »), `editor`, `l48e-editeur`, `l12`, `bulle-precedent`,
  `assistance-ia`, `vague-b`, `arrivee-capture`, `inspecteur` ; `champs-focus`, `espacements`,
  `defilement-horizontal` filtrés sur l'éditeur.
- **Contre-recette des lots 5 et 6** : orbe de 24 px de l'en-tête de l'Assistant coupé à son cercle (plus de
  trait hors du disque) ; résumé de Lecture limité à 2 éléments (« auto désactivée · glossaire »), jamais coupé.
  `orbe-assistant-voix` aligné : 24 px dans l'en-tête, icône de la source (pas d'orbe) dans la carte « Voix en
  place » (planche v1.1).
- **« Ajouter un hotspot » à 32 px** : la boîte mesurait 32 px, mais une bordure transparente de 1 px faisait
  tracer le contour (ombre intérieure) 1 px en retrait : 30 px visibles. Les actions à contour de l'inspecteur
  n'ont plus de bordure ; mesuré sur la capture : contour de la ligne 184 à 215, 32 px.

## 02/12 · main rouge après la refonte INSPECTOR (7 étapes)

- **« Étape suivante » de la voix off (L38-10)** : le bouton n'était affiché que depuis la vue Hotspot, d'où la
  voix off a été retirée (décision UX). Il est rendu au panneau Voix off. Il ouvre maintenant toujours le panneau
  Voix off de l'étape suivante, même si cette étape a une bulle, pour enchaîner les enregistrements.
- **formation-outils n° 10** : le test vérifie l'absence de la voix off dans la vue Hotspot, puis la carte de voix
  du panneau Voix off (L62 §6). La durée est lue dans le lecteur de la carte (`.vo-time`).
- **Zone de flou** : le nom accessible commence par l'étiquette visible (« Flou » ou « Masque »), pour l'axe
  label-content-name-mismatch.
- **Aperçu de la bulle** : anneau de focus de 2 px sur le titre et le texte (`:focus-within`, 2.4.7).
- **COMP-01** : la liste vide « Aucun » du chapitre prend la couleur des libellés (contraste).
- **L45** : E7 vérifie la ligne Libellé et bouton de la bulle ; E10 et E12 déplient d'abord leur section repliée.
- **L49** : le libellé de 12 px des interrupteurs de l'inspecteur ne touche plus l'interrupteur des liens externes.
- **MOTION-01** : la croix de fermeture est le dernier bouton de l'en-tête (le menu ⋯ la précède).

## 02/12 · L62 : Aperçu et Position du lecteur (arbitrage UX, source a5ff3e93)

- **Aperçu, fichier temporaire** : l'aperçu passe par la même synthèse que « Générer » ; son fichier reste dans le
  bucket des voix tant qu'il sert, puis il est retiré (texte, langue ou voix changés, panneau fermé). Rien n'est
  appliqué à l'étape.
- **« Générer » reprend l'aperçu** : si le texte, la langue et la voix n'ont pas changé depuis l'aperçu écouté,
  « Générer la voix » le reprend sans nouvel appel. Le quota n'est donc pas compté deux fois.
- **Ordre des lignes du Lecteur** : Style, « Sur fond clair », Position. L'Orbe v4 garde « Sur fond clair » juste
  sous Style (son e2e le vérifie) ; Position reste sous Style, comme le veut l'arbitrage.
- **Orbe dans l'éditeur** : il est monté par le panneau Voix off, dans le cadre du canevas (portail), sans
  allonger `EditorPage.tsx` ni `Canvas.tsx`, qui dépassent déjà 600 lignes. Automatique y est montré en bas à
  droite. Au dépôt, le coin le plus proche (quart du cadre) devient le réglage. Au clavier : les flèches passent
  d'un coin à l'autre. L'affichage de l'orbe suit le profil de la personne, comme ailleurs dans l'éditeur.
- **Visiteur** : le coin choisi se mesure sur la zone du lecteur (`.p-stage-wrap`), à 16 px de ses bords (recette UX
  du 02/12 : la 1re version le mesurait sur la carte d'une étape texte, d'où un orbe posé sur le contenu, corrigé). Si la zone de l'étape passe dessous, l'orbe glisse du côté opposé (à gauche par défaut, à droite
  s'il était déjà à gauche). Le visiteur peut toujours le glisser.
- **Publication** : `manifest.voice.orbPlace` n'est écrit qu'avec le lecteur Orbe et un coin choisi
  (migration 20261202100000). Sinon la clé est absente, et le lecteur garde la place automatique.

## 02/12 · Fin de L62 (liste Langue, muet du visiteur, « Générer la voix », Texte lu)

- **Liste Langue** : déjà livrée par INSPECTOR v1.1 (région Synthèse, drapeau dessiné, nom de la langue). INSPECTOR
  prime sur L62 §1.2 : la liste garde la hauteur compacte de la planche, pas 40 px.
- **« Générer la voix » à 40 px (L62 §1.5, §4)** : INSPECTOR v1.1 fixe les actions du panneau à 32 px (`.btn`,
  « Régénérer la voix » compris). INSPECTOR prime : le bouton reste à 32 px.
- **Muet du visiteur (L62 §3)** : déjà en place pour la Bulle et la Barre (bouton « Couper le son » avec
  `aria-pressed`, touche M, choix gardé pour la visite ; e2e voix-off). Avec l'Orbe, la spec Orbe v4 (plus
  récente que L62 §7) limite la pastille au temps et aux sous-titres : pas de bouton muet, la touche M coupe et
  rétablit le son (e2e orbe-lecteur).
- **Variables dans Texte lu** : le « Texte lu » d'une voix générée, vu depuis l'onglet Micro ou Fichier, était un
  champ simple qui affichait `{{company}}`. C'est maintenant le champ à variables de l'onglet IA (pastilles). La
  « Transcription » d'une voix enregistrée ou importée reste un champ texte, comme avant.
- **Découpage** : la transcription est sortie dans `VoiceTranscript.tsx` (commit de déplacement seul), pour que
  `VoiceFields.tsx` reste sous 600 lignes.
- **Pastille de variable (recette UX du 02/12)** : un seul style, celui du catalogue L46. La règle qui teintait en
  bleu la pastille de l'aperçu de bulle est retirée.
- **Bouton muet dans la barre (recette UX du 02/12)** : après le filet, en premier du groupe des outils (muet, globe, plein écran), dès que la démo a une voix, avec la
  Bulle, l'Orbe ou la Barre. Son nom accessible reste « Couper le son » avec `aria-pressed` (un nom qui change
  avec l'état contredirait `aria-pressed`). L'infobulle dit l'action : « Couper le son » ou « Activer le son ».
  Avec la Bulle, la ligne de la bulle garde aussi son bouton ; les deux suivent le même état et la touche M. Les
  boutons de voix de la barre sont sortis dans `VoiceBar.tsx` (commit de déplacement seul), car `Player.tsx`
  dépasse 600 lignes.
- **Coin de l'orbe et badge d'état (recette UX du 02/12)** : les 16 px se comptent depuis l'élément le plus à
  l'extérieur. Le badge ▷ déborde du globe de 4 px (5 px en petite taille), à droite et en bas : les coins de
  droite et du bas en tiennent compte. L'e2e mesure le globe et le badge ensemble.

## 02/12 · Inventaire UX : L46 et L65 (variables par leur nom)

- **Titre de la page personnalisée (L46 §3)** : champ à variables sur une ligne (« Variable », pastilles), comme le
  sujet d'une relance. La pastille insérée porte son repli (`{{company|votre structure}}`, syntaxe L46).
- **Repli dans le titre** : `personalTitle` (packages/core) ignorait la syntaxe de repli et affichait
  `{{company|…}}` tel quel. Il la lit maintenant : la valeur, sinon le repli, sinon la variable est retirée avec
  ses mots de liaison, comme avant (test unitaire ajouté). Le lecteur public s'en sert aussi.
- **Nouveau lien personnalisé (L65 §4)** : chaque valeur de variable porte le libellé de la variable, jamais sa clé.
- **Réglages › Variables** : chaque ligne nomme la variable par sa pastille (libellé). Le **résumé** de la section
  garde `{{company}}`, comme la maquette INSPECTOR v1.1 (`#reglages`, « {{company}}, {{first_name}} ») :
  contradiction avec L46 (« jamais la clé »), soumise à l'UX.
- **Recherche et remplacement de l'éditeur** : non modifiée. L46 exclut les champs de recherche des pastilles, et
  la recherche porte sur le texte stocké (`{{first_name}}` est un exemple de recherche) : point soumis à l'UX.
- `SharePage.tsx` dépasse 600 lignes : les champs de variables d'un lien sont sortis dans `LinkVarFields.tsx`
  (commit de déplacement seul) avant d'y toucher.
- **L65 §3, bandeau d'accès** : la pastille « accès · Modifier » quitte l'en-tête de tous les modes. Le bandeau de
  Lien (sorti dans `AccessBand.tsx`) est la première ligne d'Intégrer, de Liens personnalisés et de Page de la
  démo, suivi du contenu à 24 px. Exporter n'a ni pastille ni bandeau (la spec ne le liste pas).

## 02/12 · Inventaire UX : retours du 24/11

- **Exporter** : l'entrée « Exporter (PDF, GIF) » quitte le menu ⋯ de l'éditeur et celui des cartes de la
  bibliothèque. L'export est un mode de Partager, et une action n'apparaît qu'une fois (retours 24/11, 2e série,
  §0 et §1). La règle d'espace « exports autorisés » reste appliquée dans Partager › Exporter. Les e2e passent par
  Partager › Exporter (`openExportFromShare`, e2e/export-data.cjs) ; captures de conformité L15 refaites.
- **Focus après l'export** : fermer la fenêtre d'export (Échap ou croix) laissait le focus sur la page. Il revient
  au bouton « Partager » (SHARE-02 §1.1), comme à la fermeture de Partager.
- **Logo de Design** : « Choisir dans la médiathèque » en entier (§3.1). Pour tenir dans la colonne de 203 px à
  côté du logo, les deux boutons prennent le format `.btn.sm` de la planche (12 px), dans `inspector.css`.

## 02/12 · Recette des lots 1 et 2 de l'inventaire (L46 partout, bandeau d'accès)

- **Pastille** : icône « { } » (12 px) devant le nom, dans le champ riche et hors champ (`components/VarChip.tsx`,
  sans import de `pages/`). Un seul style, celui du catalogue, aussi pour les variables de l'espace (plus de bleu).
- **« + Variable »** : icône plus à la place de « { } ».
- **Réglages › Variables** : le résumé dit « n variable(s) » (maquette 2c1577f5), les lignes montrent la pastille.
- **Suite du parcours** : « Si » suivi de la variable en pastille. Le Select de `packages/ui` n'accepte qu'un libellé
  en texte : options en données (nom et icône « { } »), et le déclencheur prend l'aspect de la pastille par du CSS de
  zone (`inspector.css`), sans toucher à `packages/ui`.
- **Assistant et Assistance IA d'un champ** : texte barré, proposition et avertissement « La variable … a disparu »
  nomment la variable (pastille compacte de 18 px dans les aperçus). Hors de l'éditeur, l'Assistance IA d'un champ lit
  le catalogue prédéfini, sinon un nom déduit de la clé.
- **Rechercher et remplacer** : une variable se cherche par son nom, ou par sa clé saisie (« company », « {{company}} »),
  jamais affichée. Elle est trouvée entière et montrée en pastille ; elle n'est jamais remplacée (« Remplacer » et
  « Tout remplacer » ne comptent que le texte). Les extraits ne coupent jamais une variable. L'aide cite « Prénom du
  visiteur ». L'e2e L12-04 « une variable n'est jamais un résultat » est remplacé par cette règle.
- **Bandeau d'accès (L65)** : ligne d'aide sans point final (`access.bandHelp`, les cartes d'Accès gardent le leur).
- **Lot 3, oubli corrigé** : quatre e2e ouvraient encore l'export par le menu ⋯ (l48e-editeur, export-mp4,
  version-accessible, regles-partage) ; ils passent par Partager › Exporter.

## 02/12 : inventaire UX, lot 4 (L12)

- **Raccourci Z** : ouvre l'outil Zoom du rail, exactement comme son bouton (même chemin que Alt + chiffre) : inactif
  pendant la saisie, avec un modificateur, en lecture seule, et hors capture (bouton désactivé avec sa raison). Ajouté
  à la fenêtre des raccourcis (Canevas) et à sa note « (H, B, Z, ?) ».
- **« Flou ou masque »** : nom de l'outil du rail (et du titre de son panneau). Le texte de la modale reste « Flouter
  des zones ».
- **« Appliquer à » (L12-01)** : non ajouté. La maquette INSPECTOR v1.1 du panneau Flou, plus récente que L12, n'a pas
  ce choix ; elle prime. La copie sur toutes les étapes reste le bouton existant (testé par l'e2e L12-01).

## 02/12 : contre-recette des lots 1 et 2 de l'inventaire

- **Suite du parcours** : la variable prend le libellé du catalogue (« Nom de l’entreprise »), comme partout. Pour
  qu'il tienne entier avec l'icône « { } », la colonne « est » se resserre (64 px au lieu de 78) et la pastille passe
  en 12 px. L'e2e editeur-donnees choisit la variable par ce libellé.
- **Rechercher et remplacer** : une variable trouvée surligne la pastille entière (fond et contour orange), sans le
  surlignage du texte autour.
- **Portée** : « Tout le texte » plutôt que « Bulles et titres » proposé, qui oubliait les boutons ; « Titres
  seulement » pour le dernier choix.

## 02/12 : recette UX du lot 4 (L12)

- **Infobulles du rail** : un outil qui a un raccourci d'une lettre l'affiche (Flou ou masque : B ; Zoom : Z) à la
  place de Alt + chiffre, qui reste dans `aria-keyshortcuts` (« Z Alt+7 », e2e projecteur mis à jour).
- **Titre du panneau** : le focus donné à l'ouverture ne montre plus d'anneau, même ouvert au clavier (option
  `focusVisible: false` des navigateurs récents ; ailleurs, l'anneau reste comme avant).
- **Afficher « Précédent »** : espaces insécables U+00A0 dans les guillemets (microcopy), « ? » sur la même ligne.
  Les autres textes avec « » gardent leur espace fine (U+202F) : pas de reprise d'ensemble sans demande.
- **Nom de l'étape** : le bouton d'insertion en icône seule montre « { } », le « + Variable » reste pour les
  boutons avec texte.

## 02/12 : inventaire UX, L48-B

- **QuotaDialog** : passé sur `Modal` (MODAL-01), comme toutes les modales. Le bouton « Fermer » du pied disparaît
  (la croix de l'en-tête et Échap ferment) ; pied : « Voir l'utilisation », puis « Demander plus à la DSI » en
  action principale quand l'espace a un lien de support.
- **Titres Parcours et Leads** : non changés. L'inventaire les compare à L48-B (20/11), mais EMPTY-01 (25/11, plus
  récente) fixe « Aucun lead pour l'instant » et « Aucune formation pour l'instant », déjà affichés. Question posée
  au chef ; à reprendre si l'UX tranche pour L48-B.

## 02/12 : règle des espaces typographiques (décision du chef)

- **Règle** : « … » et avant ; ! ? en U+202F ; avant « : », entre un nombre et son unité, et dans les milliers en
  U+00A0 ; U+00A0 partout dans les e-mails. Milliers : U+00A0 comme `formatNumber` (L26-06 : U+202F s'affiche mal
  dans la police de l'app), décision du chef du 02/12. Unités contrôlées : ms, s, min, h, o, Ko, Mo, Go, KB, MB, GB,
  %, px, € (celles de NUM-01) ; « 7 jours », « 1 heure » ne sont pas traités comme des unités.
- **fr.json** : normalisé, et `typographie.test.ts` vérifie les cinq règles. Les e-mails de `fr.json` sont
  `email.*` et `distribute.mail.*`. Les listes de symboles (« par ex. ! ? # @ ») ne sont pas touchées.
- **Code** : unités et « : » écrits en dur passés en U+00A0 (éditeur, export, A/B, sondages, médiathèque, Académie,
  textes du lecteur).
- **E-mails** (fonctions `notify-email`, `access-email`, `invite-email`) : U+00A0 partout. La copie des textes de
  `notify-email` reste celle de l'app, U+202F remplacée par U+00A0 ; le test de l'app le vérifie.

## 02/12 : deux specs qui se contredisent (règle du chef)

- **La plus récente prime.** Leads et Formations gardent les titres d'EMPTY-01 (25/11) : « Aucun lead pour
  l'instant », « Aucune formation pour l'instant ». La phrase des Leads prend celle de L48-B : « Ajoutez un formulaire
  à une démo, ou partagez des liens personnalisés pour identifier vos visiteurs. » Les deux écarts « titres
  manquants » de l'inventaire sont clos.
- **Quota IA du mois épuisé (L48-B §5, décision UX du 02/12)** : toutes les entrées de l'IA ouvrent « Limite
  atteinte » et restent actives (Assistance IA du champ, Assistant, vérification des textes, suggestions, traduction,
  génération, jeu de données, graphique, voix off avec son aperçu, sous-titres). Le message L30-09 de l'aperçu
  disparaît dans ce cas ; l'alerte à 80 % reste un message discret. Hook commun `useAiQuotaGate`.
- **Chiffres et date** : lus dans l'état de l'IA (« 500 sur 500 requêtes », minutes de voix ou de sous-titres quand
  c'est ce quota-là qui est épuisé). Remise à zéro : `quotaRenewal`, le 1er du mois suivant (date de l'état si elle est
  à venir, lue sans décalage de fuseau ; sinon calculée, en décembre le 1er janvier), avec ses tests unitaires.

## 02/12 : CI, tests rouges masqués

- **pipefail** : les étapes « node … | tee » de `ci.yml` échouent si node échoue (accord du chef pour ce changement
  de `ci.yml`, et lui seul).
- **Deux rouges masqués corrigés** : `console-modeles` (entrée IA cherchée dans l'Assistant depuis INSPECTOR v1.1) et
  `ajout` (extension) : la bascule de pause ignorait un second clic pendant 400 ms ; l'anti-doublon ne vaut plus que
  pour le raccourci clavier.
- **Hors CI, non corrigé** : `apps/extension/e2e/capture.e2e.cjs` échouait déjà (liste des espaces du popup, envoi
  pendant la capture) ; signalé au chef.

## 02/12 : inventaire UX, MOTION-01 (mineurs)

- **Sortie du panneau d'outil** : 240 ms `ease-exit`, l'inverse de l'entrée (translateX 16 px, opacité). React retire
  le panneau d'un coup : `ToolPanel` pose à sa place une copie inerte (`aria-hidden`, `inert`, sans id ni
  `data-tool-panel`) qui joue la sortie puis disparaît. Rien en mouvement réduit.
- **Jeton `--fd-motion-duration-fade-reduced` (120 ms)** : ajouté dans `tokens.ts` (tokens.css régénéré), il ne tombe
  pas à 0 en mouvement réduit. Les fenêtres y font un fondu d'opacité seule, sans déplacement ni échelle
  (MOTION-01 §5) : seule exception au garde-fou global de base.css (L24, RGAA 13.8), la spec la plus récente primant.
  L'e2e mouvement vérifie ce fondu (0,12 s, opacité seule) au lieu de « aucune animation ». Les toasts n'ont pas
  d'animation : rien à changer.

## 02/12 : chantier CSS, étape 0 (outillage)

Plan : `docs/tech/plan-css.md`. Aucun CSS de l'app n'est modifié à cette étape.

- **Garde `scripts/check-css-scope.mjs`** : branché dans `ci.yml` (tâche « Lint, types, tests, build »). Il est aussi
  dans `pnpm lint` (une ligne de `package.json`, accord du chef d'orchestre).
- **Ce que « définir une classe » veut dire** : la classe est la cible finale d'un sélecteur (`.a .b` définit `b`), et
  seule la première classe de la cible compte (`.b.is-on` définit `b`). Le conflit se mesure par application (web,
  lecteur, extension), pas sur tout le dépôt. D'où 293 classes en écart, et non les 502 du plan, qui comptait toute
  classe citée dans deux fichiers.
- **Liste des écarts `scripts/css-ecarts.json`** : un nombre de fichiers par classe, pas leurs noms. Un déplacement de
  fichier ne la change donc pas. `--update` ne fait que retirer ; `--init` réécrit tout (retour arrière seulement).
- **Liste recalculée sur `main` a69421a6** (après l'intégration du lot du dev) : 295 classes en écart, dont `.toast`
  et `.fd-modal`, que MOTION-01 style maintenant aussi dans `packages/ui/src/base.css`.
- **`editor.css` gelé à 5 300 lignes** dès maintenant (clé `gel`) : une règle nouvelle de l'éditeur va dans la feuille
  de sa sous-fonction. Les cinq autres fichiers de plus de 1 500 lignes sont tolérés tels quels, sans plafond.
- **Règles CSS imbriquées** : le garde s'arrête avec un message clair s'il en rencontre (aucune aujourd'hui), plutôt
  que de mal les lire.
- **Contrôle « fichiers générés » non écrit** : le plan voulait comparer `maquette.css` et `maquette-peau.css` à la
  sortie de `scripts/maquette-css.py`. Sur `main`, ces deux fichiers ne sont plus la sortie du générateur : ils sont
  passés par Prettier et `maquette.css` porte une correction manuelle (lien violet sur fond violet). La comparaison
  échouerait dès le premier jour. À trancher avec l'UX avant d'écrire ce contrôle. Inscrit dans `docs/tech/dettes.md`.
- **Instantané `apps/web/e2e/styles-instantane.cjs`** : il compare deux builds servis côte à côte (la base et la
  version à vérifier), écran par écran, au lieu de garder des fichiers d'empreintes. Il n'est pas dans la CI : le
  périmètre n'autorise `ci.yml` que pour le garde. Il se lance à la main à chaque étape, sur des builds de production
  (`vite build` puis `vite preview`), parce que l'ordre des feuilles d'un build n'est pas celui du serveur de dev.
- **Empreinte indépendante de l'ordre** : Chromium n'énumère pas les propriétés personnalisées dans le même ordre d'une
  page à l'autre. La première version signalait à tort 31 états sur 32.
- **Preuves de l'étape 0** : l'instantané d'un build comparé à sa copie donne 0 différence sur 416 états (188 248
  styles d'éléments), deux passages de suite ; 3 puis 1 écrans ont été rouverts une fois (chargement trop lent au premier
  essai). Une règle modifiée exprès est vue. Le garde passe sur `main` et échoue sur une classe dupliquée d'essai.
- **Risque R2 mesuré** (un style change-t-il selon l'écran ouvert en premier ?) : arrivée directe comparée à une arrivée
  depuis la liste des démos, même build, 122 états en clair à 1 440 px. Un seul écart, le chronomètre du présentateur,
  qui tourne. Aucun effet d'ordre de chargement observé aujourd'hui.

## 02/12 : INVITE-01, lot A (base)

- **Traces plutôt que suppression douce** : retirer une invitation reste une suppression (Members.tsx inchangé) ;
  un déclencheur garde le jeton dans `invitation_tombstones` (cas b « annulée »). Un nouveau jeton (renvoi, lot C)
  y garde l'ancien (cas e′ « remplacé »). Aucune politique : seule `invitation_status` (security definer) la lit.
- **invitation_status(p_token)** : `invalid`, `pending`, `expired`, `accepted`, `wrong_account`, `revoked`,
  `replaced`. Jeton mal formé et inconnu : même réponse `{"state":"invalid"}`. Seuls l'espace, « Prénom I. » et
  l'adresse masquée (`c••••@domaine`) sortent ; le rôle seulement pour `pending` (texte d'acceptation actuel).
- **Accepté** : l'état est rendu à qui détient le lien (nom de l'espace seulement), pour que la personne qui l'a
  accepté le retrouve même déconnectée.
- **get_invitation** rend désormais l'adresse masquée (§4 : jamais d'adresse complète).
- **Types** : `database.ts` est un fichier généré, non modifié à la main ; la RPC n'est pas encore appelée par l'app
  (lot B). Régénération demandée au chef.

## 2026-12-02 · Types régénérés depuis les migrations

- **Générateur** : supabase CLI 3.5.0, `gen types typescript --db-url` sur la base de `supabase/tests/local/run.sh`
  (toutes les migrations). La pile `--local` (Docker Supabase complet) n'existe pas dans la session.
- **Arguments `null`** : le générateur type les arguments des fonctions SQL sans `null`. L'ancien fichier avait été
  retouché à la main. Remplacer `null` par `undefined` changerait le sens (argument omis, valeur par défaut :
  90 jours pour `create_api_key`, par exemple). `index.ts` rend donc tous les arguments nullables, sans toucher
  au fichier généré.
- **Colonnes remplies par trigger** : `step_comments.demo_id`, `step_comments.workspace_id` et
  `demo_pages.workspace_id` sont obligatoires mais remplies par un trigger « before insert ». `index.ts` les rend
  facultatives à l'insertion.
- **jsonb `not null`** : typées `NonNullable<Json>` ; les conversions de l'app et de l'extension visent ce type.

## 2026-12-02 · INVITE-01 lot B (page d'un lien d'invitation)

- **Demande côté base dans le lot B** : la RPC `request_invitation` (limites par lien et par IP, journal,
  notification « invite_request » dans la cloche) est livrée avec la page, pour que le bouton fonctionne. Le
  lot C garde le côté admin : affichage de la notification et son bouton « Renvoyer », e-mail aux admins,
  réglage dans Paramètres › Notifications, états de Paramètres › Équipe. B et C partent ensemble (accord du chef).
- **Adresse IP** : même règle que l'Edge Function open-demo (cf-connecting-ip, x-real-ip, puis la dernière
  valeur de x-forwarded-for), lue dans `request.headers` de PostgREST. Sans IP lisible, seule la limite par lien
  s'applique.
- **Invitation valide** : le parcours d'acceptation est gardé. Le titre « Invitation » seul disparaît (§2) :
  « Invitation à rejoindre {espace} ». L'adresse affichée est masquée (§4).
- **Ponctuation** : « Camille M. » termine la phrase du cas b ; le point final n'est pas doublé.
- **Demain** : « Vous pourrez redemander à partir de {heure} demain » n'emploie « demain » que si l'heure du
  prochain essai tombe un autre jour.

## 02/12 : chantier CSS, étapes E1 et E2 (éditeur)

- **E1, méthode** : les règles de `editor.css` ont été regroupées par un tri qui n'inverse jamais deux règles pouvant se
  disputer une propriété (même force, même pseudo-élément, propriété commune, éléments pouvant coïncider). La famille
  d'une règle est le préfixe de sa première classe, `.mk` mis à part : `.cm-actions .fd-btn` va avec les commentaires.
- **E1, relectures à la main** : 29 paires signalées par le tri ont été relues dans le code (éléments jamais emboîtés).
  Quatre classes sont absentes du code (`editor-right`, `voice-actions`, `vo-voice`, `sp-url`) : leurs règles sont
  mortes et laissées en place, le chantier ne supprime rien.
- **E1, exception** : `gdpr` et `publish` restent mêlés dans leur ordre d'origine, leurs règles se croisent (même fenêtre).
- **E2, fichiers** : onze feuilles, une par sous-dossier existant, plus `shell.css`, `canvas.css` et `divers.css` à la
  racine de l'éditeur. `html/html-panneaux.css` et non `html.css`, déjà pris par l'éditeur HTML. `divers.css`
  (748 lignes) réunit les petits préfixes sans dossier (`ba`, `ck`, `gdpr`, `publish`, `preview`, `svt`…).
- **E2, liste des écarts réécrite (`--init`)** : le découpage ne crée aucun chevauchement, mais le garde compte les
  fichiers : 15 classes communes (`help`, `field`, `sec-title`…) que `editor.css` stylait une fois le sont maintenant
  dans plusieurs feuilles de l'éditeur, et 3 classes passent de 1 à 2 fichiers (`lock`, `pr-av`, `voice-actions`).
  La liste passe de 295 à 298 classes. C'est le travail d'E3 de la faire redescendre.
- **`editor.css` reste gelé, à 14 lignes** : c'est un sommaire d'`@import`, aucune règle n'y revient.

## 02/12 : chantier CSS, étape E3 et bilan

- **Lot 1 remplacé** : le lot « classes utilisées hors de l'éditeur » du plan était vide (aucune classe `mode-*`,
  `preview-*`, `logo-*`, `notes-*` de l'éditeur n'est citée ailleurs). À la place : chaque règle de l'éditeur va dans
  la feuille de la classe qu'elle définit, au sens du garde.
- **Lot 2, règles gardées** : 20 règles restent dans `inspector.css`. 17 parce que leur déplacement aurait inversé
  l'ordre face à une règle de même force ; 3 pour ne pas couper une classe entre deux fichiers. Liste dans
  `docs/tech/chantier-css/regles-gardees-inspecteur.json`.
- **Lot 2, place des règles déplacées** : à la fin de la feuille d'arrivée, dans leur ordre d'origine, sous un
  commentaire « INSPECTOR-01 ». L'ordre est vérifié dans l'ordre réel des feuilles de l'écran Éditeur.
- **Outils et relectures rangés dans `docs/tech/chantier-css/`** : `scripts/` n'est dans le périmètre que pour le
  garde. Ces scripts gardent des chemins de la session d'origine ; ce sont des références, pas des commandes prêtes.
- **Nombre de relectures** : 25 paires de règles relues à la main et 5 classes mortes (`relectures.json`). Mes
  comptes rendus d'étape donnaient 29 paires : c'était un décompte approximatif.
- **Familles c et d non traitées** (`maquette-ajouts.css`, `app.css`, classes communes des maquettes) : hors périmètre
  ou impossibles sans changer un sélecteur. Voir `docs/tech/bilan-css-editeur.md`, sections 6 et 7.

## 02/12 : rangement, chantier C0 (garde et instantané en CI)

Mission élargie au rangement complet par le propriétaire (confirmé dans la session du chantier). Plan :
`docs/tech/plan-rangement.md`.

- **Adaptation locale, définition retenue dans le garde** : un sélecteur ne « définit » pas sa classe cible quand
  cette classe est commune et que le sélecteur commence par une classe définie dans le même fichier (`.mk` à part).
  « Commune » veut dire : définie dans `packages/ui` ou dans une feuille générée depuis les maquettes (`maquette.css`,
  `maquette-peau.css`). `maquette-ajouts.css` et `app.css` n'en font pas partie, exprès : sinon les classes de
  l'éditeur qu'ils re-stylent sortiraient de la liste sans être rangées. La liste passe de 266 à 249 classes.
- **Instantané en CI** : tâche `styles`, lancée seulement sur les branches `claude/chantier*` et `claude/rangement*`.
  La base de comparaison est le point de départ de la branche sur `main` (`git merge-base`), pas la tête de `main` :
  un lot du dev intégré entre-temps ne fausse pas la comparaison. Sur `main` et sur les branches de fonctionnalité,
  la tâche est sautée.

## 2026-12-02 · INVITE-01 lot C (côté admin)

- **E-mail aux admins** : la demande passe par le résumé horaire existant (notify-email, budget commun, une
  ligne « {adresse masquée} demande une nouvelle invitation à {Espace} »), pas par un e-mail dédié avec
  l'objet « Demande d'invitation à {Espace} ». Le résumé respecte déjà « au plus un e-mail par heure » et le
  réglage par événement ; un gabarit dédié demanderait une nouvelle Edge Function. À trancher par l'UX.
- **Pastilles** : le texte porte l'état (`stg-pill`) et la famille est posée en `data-tone`. Les couleurs
  BADGE-01 arrivent avec le lot D (StatusBadge), après le signal du chef.
- **Seuil mobile** : l'adresse remplace « En attente » sous 768 px, le seuil où la table masque déjà la
  colonne E-mail (la spec dit 600 px ; un seul seuil évite une adresse absente entre 600 et 767 px).
- **Renvoi d'un lien retiré** (depuis la cloche) : l'invitation est recréée au rôle gardé dans la trace ; les
  traces antérieures à ce lot n'ont pas de rôle et donnent Lecteur.
- **« Pas envoyée »** : la raison gardée est « Service d'e-mail indisponible » (échec de l'envoi) ; « Adresse
  refusée » est prévue en base mais l'Edge Function ne distingue pas encore ce cas.
- **Tests alignés sur la spec** (comportement remplacé, pas assoupli) : `members.e2e` (« Invité » devient
  l'état réel, « Expirée » pour l'invitation de la maquette échue le 22/11), `invitations-email.e2e`
  (« Renvoyer l'invitation » n'est plus désactivé une fois envoyée, §7.3), `parametres-notifications.e2e`
  (6 événements pour un propriétaire), `notifications.test.ts` (clé `invite_request`).

## 2026-12-02 · INVITE-01 lot C, retouches UX

- Détail d'une invitation sur une ligne : raisons courtes « Service indisponible » (raison `unavailable`) et
  « Envoi impossible » (toute autre raison, dont `refused` tant que l'Edge Function ne la distingue pas). La
  phrase complète est dans le `title` et l'`aria-description` de la pastille.
- Résumé par e-mail : la ligne d'une demande porte « Renvoyer l'invitation », vers
  `#/settings/members?invite={id}` (ligne en surbrillance). Sans invitation en cours (lien retiré), le lien
  ouvre Équipe sans surbrillance. La ligne n'entre dans le résumé que si « Demandes d'invitation » est coché
  pour l'e-mail (email_kind_wanted, déjà en place).

## 2026-12-02 · INVITE-01 lot E (L11, e-mail d'invitation à une démo)

- **Validité** (décision du chef) : le lien reste celui d'Auth ; l'e-mail écrit sa vraie durée (« valable
  1 heure », `otp_expiry` via `DEFAULT_TTL_SECONDS`, ou `ACCESS_LINK_TTL_SECONDS`), pas « jusqu'au {date} ».
- **Langue** (décision du chef) : profil de l'invitant (`profiles.locale`), sinon le français. Dette
  « réglage de langue de démo » inscrite.
- **Liens dans le message** : un espace sans chasse (U+200B) est inséré après « :// » et après chaque point,
  en HTML et en texte brut, pour qu'aucun client de messagerie ne transforme une adresse en lien.
- **Auteur du message** : quand une invitation porte un message, l'e-mail est signé par l'invitant d'origine,
  même si un autre admin le renvoie (« Renvoyer » renvoie le même message, sous le même nom).
- **Réinviter une adresse déjà invitée** avec un nouveau message remplace son message.
- **Sans service d'envoi** : la modale n'envoie pas de message (le champ est inactif) ; rien n'est stocké.
- **Contre-recette du lot C, 390 px** : la colonne Nom cède la place pour garder la gouttière de 16 px. Avec
  cellules à 4 px et pastilles à 8 px de retrait (forme BADGE-01) sous 768 px, il reste 148 px au nom : les
  adresses les plus longues et « Service indisponible · 30 nov. » (164 px) se coupent par « … » et restent
  complètes en infobulle (`title`). À 1440, tout reste entier (vérifié). Une forme courte à 390 est à décider
  par l'UX si la coupure gêne.
- **Surbrillance** : `surface-selected`, effacée au bout de 2 s en `calc(base × 3)` (600 ms, aucun jeton de
  600 ms), 0 ms en mouvement réduit.

## 02/12 : rangement, chantier S1 (sécurité des fonctions Edge)

- **Aucun trou trouvé** dans les sept fonctions déployées sans vérification de jeton : chacune porte sa protection.
  Tableau et faiblesses connues : `docs/tech/securite-fonctions-edge.md`.
- **Seul changement de code** : la porte d'entrée de `webhooks-dispatch` est sortie dans `lib.ts` (`accessMode`), à
  l'identique, pour pouvoir la tester. Trois tests ajoutés.
- **Non fait, exprès** : restreindre le CORS (dépend du futur domaine), tester `track` et `open-demo` (il faut d'abord
  sortir leur logique du fichier d'entrée : chantier S2).

## 02/12 : rangement, chantier A1 (le code partagé n'importe plus les écrans)

- **Quatre déplacements, un commit chacun** : `pages/console/platform.ts` → `lib/platform.ts` ;
  `pages/editor/ShortcutsDialog.tsx` → `components/ShortcutsDialog.tsx` ; `pages/editor/images/layers.ts` (et son
  test) → `lib/layers.ts` ; `components/ai/` → `assistant/`.
- **Pourquoi `assistant/` et pas `components/`** : ces fichiers dépendent de l'éditeur (`useDemoEditor`, types du
  modèle). Ce n'est pas du code partagé, c'est une fonctionnalité de l'éditeur. C'est le choix de l'audit (étape C3).
- **Conséquence pour l'agent A1-A4** : le dossier prévu pour ses exécuteurs devient `apps/web/src/assistant/agent`. Le
  garde 14 bis de `packages/core` et `docs/tech/assistant-agent.md` sont mis à jour. `docs/ux/composants.md` cite
  encore `components/ai/…` : c'est un document de l'UX, je ne l'ai pas touché.
- **Règle ESLint** `no-restricted-imports` sur `components/`, `lib/` et `help/` : un essai d'import interdit est refusé.
- **Preuve** : build de production identique à l'octet avant et après (279 fichiers).

## 02/12 : rangement, chantier S3 (un seul envoi d'e-mail)

- **`supabase/functions/_shared/email.ts`** : `sendMail` est le seul endroit qui connaît le fournisseur (Brevo). Les
  trois copies de l'appel (`notify-email`, `access-email`, `invite-email`) l'appellent. Changer de fournisseur se
  fera dans ce fichier.
- **Les trois fonctions d'envoi gardent leur nom et leur signature** (`sendBrevo`, `sendAccessMail`,
  `sendInviteMail`) : elles ne font plus que passer la main. Ainsi aucun appelant ni aucun test existant ne change,
  et ces tests, restés tels quels, prouvent que la requête envoyée est la même.
- **Réglages inchangés** : `BREVO_API_KEY` et `EMAIL_FROM` gardent leur nom. Les renommer sera à faire lors du passage
  à Azure, avec le propriétaire.

## 02/12 : rangement, chantier S2 (`track` et `open-demo` testables)

- **Logique sortie dans `logic.ts`**, sur le modèle d'`open-center` : `index.ts` ne garde que les accès à la
  plateforme (base, stockage, Auth, réglages). Le code est déplacé ligne à ligne, dans le même ordre ; pour
  `open-demo`, par remplacement exact des seuls appels à la plateforme.
- **17 tests de refus** (8 pour `track`, 9 pour `open-demo`), ajoutés à l'étape Deno de `ci.yml`.
- **Non changé, exprès** : un corps JSON valant `null` fait toujours échouer `open-demo` par une erreur interne
  (réponse 500), comme avant. C'est sans conséquence, mais ce n'est pas un comportement voulu : à corriger dans un lot
  de fonctionnalité, pas dans un déplacement.
- **Limite de la preuve** : ces fonctions ne tournent pas dans les e2e (le faux Supabase répond à leur place). La
  preuve est le typage, les tests unitaires et la relecture du déplacement. Après le premier déploiement : ouvrir une
  démo publique et une démo à mot de passe.

## 02/12 : rangement, chantier A2 (garde de dérive de `database.ts`)

- **Comparaison de noms, pas régénération** : la dette proposait de régénérer les types en CI avec la CLI Supabase et
  de comparer le fichier. La CLI a besoin de Docker et d'une image en plus, et `database.ts` a été retouché à la main
  après génération (`NonNullable<Json>`, arguments nullables) : la comparaison de fichiers échouerait. Le garde compare
  donc les noms : tables et leurs colonnes, vues, fonctions. C'est la dérive qui s'était produite (33 tables et
  116 fonctions manquantes). Il ne voit pas un changement de type d'une colonne.
- **Ignorés des deux côtés** : les partitions datées (`events_2026_12`…), les fonctions de déclencheur, les fonctions
  d'extension.
- **Essais** : passe sur `main` et sur `claude/dev-mvp` (88 tables, 288 fonctions) ; échoue sur une table, une colonne
  et une fonction ajoutées exprès dans une base locale.
- **Fichier ajouté dans `supabase/tests/local/`** : `schema_names.sql`, une requête de lecture. Aucune migration.

## 02/12 : rangement, correctif de S3 (CI rouge sur la branche)

- **Cause** : `apps/web/src/lib/accessMail.test.ts` lit une constante dans `supabase/functions/access-email/mail.ts`.
  Ce fichier est donc aussi compilé avec le typage de l'app, qui refuse un import terminé par `.ts`. S3 y avait
  ajouté un tel import (`../_shared/email.ts`). L'étape « Lint · types · tests · build » a échoué sur `06cbc248`.
- **Mon erreur** : après S3 je n'avais lancé que les contrôles Deno, pas le typage ni le build de l'app.
- **Correctif** : la constante vit dans `access-email/ttl.ts`, un fichier sans import ; `mail.ts` la ré-exporte et le
  test de l'app la lit là. Rien d'autre ne change.
- **Règle que je m'applique désormais** : tout lot qui touche `supabase/functions` lance aussi
  `pnpm turbo run lint typecheck test build`, parce que des tests de l'app lisent des fichiers des fonctions.

## 02/12 : instantané des styles rendu plus robuste (CI rouge sur la branche)

- **Constat** : la tâche « Instantané des styles » a échoué sur `f3d06e0d` pour 3 états (Diffuser, Partager clair et
  sombre), alors que le build de l'app était le même des deux côtés. Les écarts étaient des écarts d'instant :
  « Enregistrement… » d'un côté et « Enregistré » de l'autre, une fenêtre ouverte d'un côté et pas encore de l'autre.
  Sous charge, deux pages peuvent même finir dans deux états différents, et les rouvrir aussitôt ne suffit pas.
- **Trois changements dans `apps/web/e2e/styles-instantane.cjs`**, sans rien comparer de moins :
  1. chaque page est comparée une fois stable (même nombre d'éléments et mêmes classes sur trois relevés) ;
  2. une différence est relue sur les mêmes pages, jusqu'à 6 fois en 10 secondes environ ;
  3. un écran qui diffère encore est rouvert à la fin, seul, machine au calme, 3 fois au plus.
- **Une vraie différence reste un échec** : essai refait avec une règle modifiée exprès, toujours signalée (code 1).
- **Essais** : sous forte charge artificielle (6 écrans à la fois, 3 processeurs saturés), 6 écrans différaient au
  premier passage et sont tous identiques à la première réouverture au calme. Passage complet : 0 différence sur
  416 états, 2 réouvertures, 7 min 20.

## 2026-12-02 · BADGE-01 (INVITE-01 lot D2) : Démos

- **Libellé « Modifiée » gardé** : la spec liste « Modifications non publiées » en orange. La liste des démos affiche
  depuis DSH-10 le libellé court « Modifiée » ; changer le texte sort du lot (microcopie). Seule la pastille change.
- **« Planifiée » et « Lien expiré »** : ces statuts n'existent pas dans la liste des démos aujourd'hui. Rien à convertir.
- **« Accès à régler »** en orange (arbitrage UX transmis par le chef), à côté du statut. Dans le tableau, les deux
  pastilles sont dans `.dt-status`, avec l'écart de la carte (4 px / 8 px).
- **Test** : `e2e/badge-statuts.e2e.cjs` regroupe toutes les zones de D2 (une étape CI, part 5) ; la mesure est dans
  `e2e/badge-check.cjs`. La famille est vérifiée par la couleur du texte, comparée au jeton 800 (clair) ou 200 (sombre).
- **Apprenants « En cours »** passe de neutre à bleu (inventaire). « À relancer » (orange) et « Quiz non validé »
  (framboise) passent aussi en pastille : règle « jamais de point et de pastille pour le même genre de statut sur un
  écran ». Le composant local `StatusBadge` de la page devient `LearnerBadge` (le nom est pris par `packages/ui`).
- **Leads** : « Qualifié » et « Nouveau » n'existent pas dans l'app. Seule la progression « Terminée » (vert) change.
- **Tests A/B** : « En cours · jour n » en bleu (au lieu de vert), « Terminé » en ardoise. Le contrôle d'ab-editor
  « état en texte (L50 X4) » devient « état en pastille (BADGE-01) », même mesure de taille.
- **Import de liens** : une pastille framboise par erreur (une ligne peut en cumuler), séparateur « · » lu seulement par
  les lecteurs d'écran. Petite feuille `share/import-links.css` pour l'écart entre pastilles.
- **Diffuser** : « À jour » reste en ardoise (ton neutre d'avant), « Version ancienne » en orange.
- **Paramètres** : Webhooks « En pause » (pause automatique après des échecs) en orange, selon la règle « warning
  devient attention » ; « Connecté » (Slack) et « n actifs » (webhooks) en vert dans Intégrations ; Clés « Révoquée »
  et « Expirée » en framboise, sans pastille « Active » ajoutée ; Utilisation « Bientôt atteinte » en orange et
  « Limite atteinte » en framboise, sans l'icône. Le code HTTP de la colonne « Dernier envoi » des webhooks n'est pas un
  statut d'objet : inchangé.
- **Absents de l'app** : Exports « En préparation / Échec », Membres « Désactivé », Webhooks « Lent ».

## 2026-12-02 · CHOIX-01, delta T5 : « Nouvelle démo »

- **Coche de la pastille** : couleur principale et texte sur couleur principale, comme le sélecteur de voix déjà validé
  (en sombre, la coche est foncée ; la spec écrit « coche blanche »). Question posée au chef.
- **Bouton radio** gardé pour le clavier et la lecture, invisible et étendu à toute la carte : sa colonne de 18 px
  disparaît (aucune colonne réservée).
- **Contrôle l48g-types** : « sélection en trait prune de 2 px » (MODAL-01 lot 2) remplacé par la règle CHOIX-01.

## 2026-12-02 · Rangement G7 : extension

- **`background.ts` découpé par déplacements seuls** (1 250 → 886 lignes) : état d'enregistrement, émulation
  DevTools, onglets suivis, document hors écran, file d'attente, page d'autorisation, capture au clic, comparaison
  d'adresses. Un déplacement par commit, aucun changement de code.
- **Textes séparés par langue** : `lib/frStrings.ts` et `lib/enStrings.ts`. Les noms finissent par `Strings.ts`
  exprès : `redaction.e2e.cjs` lit `lib/i18n.ts` et tout fichier `*Strings.ts` pour vérifier qu'aucun nom de
  fournisseur n'y figure. Avec un autre nom, ce contrôle aurait cessé de lire les textes sans que le test rougisse.
- **Accès aux données du popup regroupé** dans `lib/popupData.ts` : le popup n'importe plus Supabase. Ce n'est pas
  un simple déplacement (les requêtes sont séparées de l'affichage), mais chaque requête, son ordre et son
  attente sont repris tels quels. Vérifié par les e2e `popup` (129), `capture`, `ajout`, `redaction`,
  `permissions`, `tabs`, `html`.
- **Popup et écrans de vérification non découpés davantage** : leur état est partagé par des variables de
  module modifiées partout dans le fichier. Les découper demanderait de réécrire ce partage : ce n'est plus un
  déplacement, c'est un chantier à part, avec ses propres tests.

## 2026-12-02 · Rangement A3 : garde des migrations destructrices

- **Ce que le garde relève** : `drop table`, `drop schema`, `drop column`, `truncate`, `delete from` sans `where`,
  y compris dans le corps des fonctions. Pas `drop function`, `drop policy`, `drop index` ni `drop trigger` : ils
  n'effacent aucune donnée et les migrations idempotentes en contiennent des centaines.
- **Mention d'accord** : `-- destructif : accepté (raison)`, sur la ligne ou juste au-dessus (formule de
  l'audit 6.5). La mention ne remplace pas l'accord du propriétaire : elle le rend visible à la relecture.
- **Deux instructions d'origine** restent admises par `scripts/migrations-destructives.json` (la table
  `help_tours`, la colonne `ai_usage.audio_seconds`) : une migration existante ne se modifie pas.
- **Tables temporaires** ignorées (`pg_temp`, `create temp table` du même fichier).

## 2026-12-02 · Rangement A3 : parité des règles copiées dans les fonctions Edge

- **Comparaison du texte des constantes**, pas d'exécution croisée : un test qui importerait un fichier Deno
  depuis Node ferait entrer ce fichier dans le typage du paquet (c'est ce qui avait cassé la CI au chantier S3).
  Le garde lit les deux fichiers et compare 16 constantes : 8 motifs de données personnelles, 3 motifs et 5 listes
  du nettoyage HTML.
- **Écart voulu, laissé tel quel** : la copie de l'IA (`functions/ai/lib.ts`) masque toutes les dates et tous les
  « Prénom NOM » ; le cœur n'en retient qu'une partie (date près d'un libellé de naissance, exceptions « Assistant
  IA »). La copie masque donc plus, jamais moins, avant l'envoi au fournisseur. Le garde ne compare pas ces
  conditions, seulement les motifs.
- **Gabarits d'e-mail** : déjà regroupés au chantier S3 (`_shared/email.ts`), rien à comparer.

## 2026-12-02 · Rangement A7 : réglages de la CI

- **Actions de `ci.yml` épinglées par empreinte** (checkout 4.4.0, setup-node 4.4.0, pnpm/action-setup 4.3.0,
  upload-artifact 4.6.2) : ce sont les versions vers lesquelles pointait `@v4` le 2 décembre, donc aucun
  changement de version.
- **Durées maximales** : 15 min (lint et build), 10 (secrets), 15 (migrations), 20 (e2e publication), 30 (e2e
  extension). Les tâches d'accessibilité et d'instantané avaient déjà 45 min.
- **Cache de Turbo non branché** : l'audit (8.3) recommande de ne rien faire, la tâche dure deux minutes.
- **`deploy.yml`, `e2e-complet.yml` et `extension.yml` non touchés** : l'audit demande d'épingler d'abord
  `deploy.yml`, qui manipule les secrets de production. Ce fichier est réservé au chef d'orchestre : signalé.

## 2026-12-02 · Centre de formation, guide v2

- **Étape 2 « faite »** quand le centre est publiable (au moins une formation visible avec un module publié), la règle
  qui active « Publier le centre ». **Étape 3** : centre publié.
- **Avertissement jaune** retiré dès que le guide est affiché (pas seulement à l'état vide) : le guide dit déjà ce
  qu'il manque, et l'étape « à faire maintenant » porte l'identifiant `cfg-why` qui décrit le bouton inactif.
- **Catalogue de démos** : pas de guide, il ne parle que de formations.
- **« Masquer le guide »** : préférence du navigateur, par personne et par espace (`fd.center.guide.hidden.*`).
- **Découpages avant ajout** : `CenterSettings.tsx` (1 020 → 739 lignes, 4 composants) et `PathsDialog.tsx`
  (651 → 624, `PathNewForm`), dans des commits sans changement. Style du guide dans `center-guide.css`
  (`center.css` dépasse 600 lignes).
- **Seuil de 880 px** mesuré sur la largeur intérieure de la carte (celle de la requête de conteneur) : à 1 024 px, la
  carte fait 846 px intérieurs, d'où la liste, comme sur la planche.

## 2026-12-02 · Rangement G1 : Partage et export

- **Déplacements seuls**, par sous-composant : `NewLinkDialog.tsx` et `EmbedPanel.tsx` sortent de `SharePage.tsx` ;
  les quatre panneaux de « Diffuser » (`DistributeScorm`, `DistributeIntranet`, `DistributeMail`,
  `DistributeWhere`) sortent de `DistributeDialog.tsx` ; `ExportOptions.tsx`, `GifPreview.tsx` et `exportMedia.ts`
  sortent de `ExportDialog.tsx`.
- **Un seul renommage** : le type `Info` de « Diffuser » s'appelle `DemoInfo` dans `distributeTypes.ts`, parce qu'une
  icône importée porte déjà le nom `Info`. Chaque fichier garde l'alias `type Info = DemoInfo`, le code déplacé est
  inchangé.
- **Les quatre panneaux de « Diffuser » sont dans un seul commit** : ils se suivaient dans le fichier et dépendent
  des mêmes types.
- **Le build n'est pas identique à l'octet** après un découpage en modules (les noms de fichiers produits changent
  en cascade) ; les feuilles de style produites, elles, sont identiques. Preuve retenue : typage, 365 tests
  unitaires, e2e de la zone.
- **`SharePanel` (900 lignes) et `ExportDialog` (917 lignes) restent gros** : ce sont chacun un seul composant, dont
  l'état est partagé par tout le rendu. Les couper demande d'en extraire des hooks : ce n'est plus un déplacement.
- **`partager-lien.e2e.cjs`** a deux vérifications rouges en local (« Sur invitation : envoi grisé »), avant comme
  après le chantier.

## 2026-12-02 · Rangement G2 : Apprenants

- **Déplacements seuls** : `LearnersPage.tsx` garde la page ; en sortent `ListView.tsx`, `ScopeFilters.tsx`,
  `FormationView.tsx`, `LearnerDrawer.tsx`, `EraseDialog.tsx`, `LearnersExportDialog.tsx`, et les éléments
  partagés (`learnersParts.tsx`, `useOverlayFocus.ts`, `QuizLeft.tsx`), sortis en premier pour éviter toute
  boucle d'import.
- **`GroupField`** (groupe de l'apprenant) suit la fiche dans `LearnerDrawer.tsx`, son seul utilisateur ; il était
  rangé sous le titre « suppression RGPD » dans le fichier d'origine.
- **`PathsDialog.tsx` (628 lignes) non découpé** : un seul composant, dont le dev vient de sortir `PathNewForm`.

## 2026-12-02 · VIDEO-ZOOM-01 §5 : zoom du canevas

- **Largeur du cadre en style calculé** (hook `zoom/useCanvasZoom`), comme `useDockFit` : la règle `.frame` (980 px) est
  dans `styles/maquette-ajouts.css`, hors périmètre. Ajuster = `min(100 %, plafond de hauteur)`, pour que le cadre suive
  la zone sans attendre une image (animation de la scène et mouvement réduit).
- **Marge** : celle de la zone actuelle (40 px sur les côtés), pas les 32 px de la spec, qui demanderaient de toucher
  `maquette-ajouts.css`.
- **Durée** : jeton `--fd-motion-duration-fast` (120 ms) au lieu des 150 ms de la spec (pas de jeton à 150 ms), par
  l'API Web Animations pour ne pas toucher la transition de la scène.
- **Pourcentage hors de l'état de la page** : seul le sélecteur se met à jour à chaque mesure.
- **mouvement.e2e** : le contrôle « aucune autre animation que des fondus » attend la fin des transitions de 0,01 ms du
  garde-fou du mouvement réduit avant de lister les animations (course préexistante : une vague arrive 100 à 200 ms
  après une suppression d'étape ; elle tombait parfois pendant la mesure avec le nouveau zoom). Les animations
  visibles restent toutes contrôlées. À valider par le chef.
- **Retouche UX (contenu qui suit le zoom)** : dans la zone du canevas, `.canvas-frame` et `.ba-canvas` perdent leur
  plafond de 1 100 px (règles limitées à `.stage-inner > .frame`) ; la page HTML n'est plus plafonnée à l'échelle 1, et
  sa taille réelle est la fenêtre capturée (`html_meta.viewport.w`). La bulle garde sa taille, comme dans le lecteur.

## 2026-12-02 · D3 : statut de l'en-tête de l'éditeur en pastille

- **Sous 1 280 px, la pastille monte sur la ligne du titre.** À 1 024 px, la colonne de gauche ne fait que 181 px
  (140 px pour le bloc titre). « Brouillon » (67 px) et « Enregistrement… » (environ 110 px) ne tiennent pas ensemble
  sur la ligne d'état, et SAVE-01 interdit de couper ou de masquer l'état d'enregistrement. Le titre cède donc la place
  (« … », titre entier en infobulle), comme il le faisait déjà quand la place manquait. À 1 280 px et plus : auteur ·
  pastille · « Enregistré », comme la maquette. À valider par la lead UX.
- **Bloc 41 px au lieu de 34 px** à 1 280 px et plus : la pastille fait 22 px (StatusBadge) dans une ligne de 15 px.
  Il tient dans la barre de 56 px.
- **Clés retirées** : `editor.unpublishedChanges` et `editor.notPublished` (FR et EN), plus utilisées. L'état
  « publiée puis modifiée » prend le libellé et le ton de la liste (« Modifiée », attention, infobulle « Modifications
  non publiées »).
- **Extraction préalable** : le bloc passe dans `pages/editor/EditorTitleState.tsx` (commit séparé, sans changement
  de comportement), car `EditorPage.tsx` dépasse 600 lignes.

## 2026-12-02 · D3 (retouche) : en-tête de l'éditeur sous 1 280 px

- **Disposition de 1 280 px dès 1 024 px** : avec les onglets en icônes, la colonne de gauche fait 430 px à 1 024 px ;
  la ligne « auteur · pastille · Enregistrement… » en demande environ 260. Le repli (pastille sur la ligne du titre,
  auteur masqué) dépend donc de la largeur de la colonne (requête de conteneur, sous 270 px), plus de celle de
  l'écran. Sous 1 024 px, l'éditeur n'est pas proposé : le repli ne sert qu'au zoom du navigateur ou aux grands
  caractères. La pastille est écrite deux fois dans la page, une seule est affichée (l'autre est en `display: none`,
  donc absente pour les lecteurs d'écran).
- **Onglets en icônes** : 32 px de large, 30 px de haut comme les autres boutons du segmenté (36 px en tout).

## 2026-12-02 · VIDEO-ZOOM-01 §3 : frise de l'étape vidéo

- **« Raccourcis » ouvre la liste sur place** (bouton `aria-expanded`, liste sous la barre), pas dans un popover : le
  popover commun (`usePopover`) n'est pas exporté par `packages/ui`, hors périmètre. Les raccourcis restent annoncés
  avec les pistes (`aria-describedby`).
- **Pas de ligne Webcam** pour l'instant : la spec la veut absente sans webcam, et la webcam enregistrée à part
  arrive au §1. La mention « Muet » de la ligne Son arrive avec le bouton Son (§2).
- **Forme d'onde calculée dans le navigateur** : le fichier est relu et décodé à 8 kHz sur une voie (peu de mémoire,
  même pour une longue vidéo), une fois par fichier et par session. Sans piste son, muet ou illisible : « Aucun son
  enregistré ».
- **« Générer »** ouvre le panneau Étape et lance la transcription automatique, comme son entrée du panneau. Si l'IA
  n'est pas disponible, le focus va sur cette entrée désactivée, dont l'infobulle dit pourquoi.
- **Pastilles des sous-titres** cliquables à la souris seulement (`tabIndex -1`) : au clavier, « Modifier » du panneau
  fait la même chose, sans ajouter un arrêt de tabulation par sous-titre.
- **Vidéo d'essai des e2e** (`e2e/fixture-video.webm`) : même image et même durée, son remplacé par un son qui varie
  (l'ancien était un son continu, l'onde faisait un bloc). Nouvelle vidéo muette de 16 Ko pour « Aucun son
  enregistré » (`e2e/fixture-video-muette.webm`).

## 2026-12-02 · Rangement G3 : Analytics et Console

- **Déplacements seuls**, éléments partagés sortis en premier (`analyticsShared.ts`, `consoleAi.ts`).
- **`AnalyticsPage.tsx` réexporte `Sessions`** : la vue « Visiteurs » d'une démo (`pages/demo`) l'importe depuis ce
  fichier, et `pages/demo` n'est pas dans le périmètre du chantier.
- **Paramètres** : `Members.tsx`, `PublicPage.tsx`, `BrandSettings.tsx` et `AccessKeys.tsx`, cités par le plan,
  sont passés sous 600 lignes avec les lots du dev. Rien à faire.
- **`PresenterPage.tsx` (757 lignes) non découpé** : un seul composant de 675 lignes.

## 2026-12-02 · Rangement D1 : accès aux données de la zone Apprenants

- **`pages/learners/api.ts`** regroupe les 30 appels à Supabase de la zone. Plus aucun composant de la zone
  n'importe `lib/supabase`.
- **Chaque fonction rend la requête telle quelle**, sans `async` ni traitement : une requête Supabase ne part qu'au
  moment où on l'attend, et les composants l'attendent au même endroit qu'avant. Ni l'ordre ni le moment des
  requêtes ne changent.
- **Trois mises à jour d'une formation** (titre, description, ordre imposé) passent par une seule fonction
  `updatePath(id, modification)` ; de même `updatePathModule` pour la position et le caractère obligatoire.
- **Preuve** : requêtes reçues par le faux Supabase pendant les e2e `learners`, `learners-manage`,
  `formation-groupes` et `parcours`, comparées avant et après, bruit retiré (identifiants et dates aléatoires) :
  131 requêtes de la zone, identiques. Outils rangés dans `docs/tech/chantier-css/donnees/`.

## 2026-12-02 · Rangement D1 : accès aux données de Présentateur et Médiathèque

- **`pages/present/api.ts`** (13 appels : télécommande, canal temps réel, bilans) et **`pages/media/api.ts`**
  (1 appel). Même méthode que pour Apprenants : la requête est rendue telle quelle.
- **`pages/export`** : rien à faire, ses cinq appels sont déjà dans `exportData.ts`, qui joue ce rôle.
- **Jumelage du téléphone** : `remotePair` accepte un identifiant vide et l'envoie tel quel, comme le faisait
  l'appel d'origine.
- **Preuve** : requêtes de la zone identiques avant et après pendant `present`, `presenter-l66`, `projecteur` et
  `media-page`. Pendant `presentateur-complet`, deux écarts qui tiennent au temps d'exécution (durée de la
  présentation en secondes, une interrogation périodique de plus), pas au code.
- **Deux vérifications rouges en local, avant comme après** : `presenter-l66` (« 2 cartes radio ») et `media-page`
  (« navigation : Médiathèque »).

## 2026-12-03 · Rangement D1 : accès aux données du Centre de formation

- **`pages/center/api.ts`** regroupe les 22 appels de `CenterSettings.tsx` et `PublicPageNotice.tsx` (lecture de la
  page, brouillon, publication, accès, logo). Même méthode : la requête est rendue telle quelle.
- **`uploadLogoFile`** : la fonction du module porte ce nom parce que le composant a déjà une fonction `uploadLogo`.
- **Preuve** : requêtes de la zone identiques avant et après pendant `centre-guide` (174) et `demo-center` (19).
  Pendant `center`, l'appel « adresse disponible ? » part 3 ou 4 fois selon le passage, avant comme après : il est
  temporisé (300 ms après la frappe), son nombre dépend de la vitesse du test.
- **Leçon de méthode** : ne plus mettre le travail en cours de côté (`git stash`) pour mesurer la version
  d'avant ; valider d'abord, puis mesurer sur un `git checkout` du commit précédent. Un redémarrage du processus
  pendant la mesure avait laissé le travail dans la réserve.

## 2026-12-03 · Rangement D2 : accès aux données des Paramètres

- **Un `api.ts` par sous-dossier** (`brand`, `integrations`, `keys`, `security`, `tags`, `team`) **et un à la racine**
  de `settings/` : 113 appels déplacés, un commit par sous-dossier. Plus aucun composant des Paramètres n'importe
  `lib/supabase` ; seuls les modules de données le font (`api.ts`, et `integrations/webhooks.ts`,
  `team/invites.ts`, qui l'étaient déjà).
- **Arguments des RPC recopiés mot pour mot** : pour les appels à objet d'arguments, la fonction du module prend
  l'objet entier, typé par la base (`Database['public']['Functions'][nom]['Args']`), et le composant passe le même
  littéral qu'avant. Le remplacement a été fait par un outil qui lit l'arbre du code et vérifie chaque appel avant
  de le remplacer.
- **Mises à jour** (`workspaces`, `themes`, `profiles`, `glossary_terms`, `variables`, `notification_settings`) :
  une fonction `update…(id, modification)` par table, la modification étant l'objet d'origine.
- **Noms** : `slackIsConnected` (le composant a déjà une fonction `slackConnected`).
- **Preuve** : requêtes reçues par le faux Supabase pendant 15 e2e des Paramètres, avant et après : identiques
  pour 9 d'entre eux ; pour les 6 autres, les écarts sont du bruit vérifié (bornes aléatoires des envois de
  fichiers, identifiant aléatoire d'un envoi rejoué, cloche de notifications plus ou moins rapide, ordre de trois
  webhooks fictifs créés à la même milliseconde par le test). `glossary` et `members` ont chacun une vérification
  rouge en local, avant comme après.

## 2026-12-02 · VIDEO-ZOOM-01 §2 : son

- **Drapeau `hasSound`** dans le contrat (manifeste, `video_options_ok`, `publish_demo`) plutôt que de réutiliser
  `hasVoice` : `hasVoice` active aussi les sous-titres par défaut, ce qui n'a pas de sens pour le son d'une page. Les
  vidéos d'avant gardent leur comportement (repli sur `hasVoice` partout).
- **« Son de l'onglet » dans les Réglages de capture**, juste après Micro : la vue du mode Vidéo (spec 0.3.3 §2)
  n'existe pas encore. À déplacer avec elle.
- **Onglet muet** : la piste est enregistrée (impossible de la retirer après coup sans remonter le fichier) mais la
  vidéo est marquée sans son ; le lecteur et l'éditeur se fient au drapeau. Seuil d'un son audible : amplitude 0,01.
- **Couper le son de l'onglet dans la barre** le retire de la vidéo, pas des oreilles : l'onglet reste audible.
- **Version de l'extension non montée** : la 0.3.6 n'est pas publiée (règle de `dettes.md`) ; le §2 est ajouté à la
  liste de la 0.3.7.
- **Gros fichiers de l'extension** (`background.ts` 886 → 898, `popup/main.ts` 1 236 → 1 242) : la logique nouvelle
  est dans `lib/audioMix.ts` ; seules les lignes de branchement sont dans ces fichiers, dont le découpage est le
  chantier G7 (plan de rangement).
- **Son de l'éditeur gardé par personne** dans le navigateur (`fd.video.sound.<personne>`), pas en base.

## 2026-12-03 · Rangement D3 : accès aux données de la Console, d'Analytics et de Partage

- **Un `api.ts` par zone** : `pages/console` (28 appels), `pages/analytics` (49, les onglets de `advanced/`
  compris), `pages/share` (63). Un commit par zone. Plus aucun fichier de ces trois dossiers n'importe
  `lib/supabase`, sauf leur `api.ts`.
- **Partage** : `distribute.ts`, `scormPackage.ts` et `offlinePackage.ts` regroupaient déjà leurs requêtes ; ils
  passent maintenant eux aussi par `api.ts`, pour que le remplacement de Supabase ne touche qu'un fichier par
  zone. Leur logique (historique de diffusion, fabrication des paquets) n'a pas bougé.
- **Requêtes en double entre zones** (`demoById`, `pathTitles`…) : chaque zone garde sa propre fonction. Les
  mettre en commun créerait une dépendance entre zones pour une ligne de code.
- **Noms** : `saveDiffusion` (le fichier `distribute.ts` exporte déjà `recordDiffusion`).
- **Preuve** : requêtes reçues par le faux Supabase pendant 28 e2e, avant et après. 16 parcours identiques.
  Pour les 12 autres, aucune requête des trois zones n'existe dans une seule des deux versions ; seul leur
  nombre varie, et il varie autant entre deux passages de la même version (mesuré sur 8 parcours relancés) :
  c'est la vitesse de chargement des écrans. Le reste est du bruit hors zone (cloche de notifications, mesure
  d'audience du lecteur, enregistrement différé de l'éditeur).
- **Rouges en local, identiques avant et après** : `partager-lien`, `l48g-liens`, `formation-contenu`,
  `version-accessible` (mêmes vérifications en échec, mêmes requêtes). Ils ne sont pas dans la CI de chaque
  envoi ; signalés au chef d'orchestre.

## 2026-12-03 · Rangement A5 : ESLint sur les e2e, garde du faux Supabase

- **ESLint sur `apps/web/e2e` et `apps/extension/e2e`** (244 scripts), par `pnpm lint`. Règles de base du dépôt,
  avec quatre réglages propres aux e2e, écrits dans `eslint.config.js` : `require` permis (scripts CommonJS),
  `catch {}` vide permis, espaces insécables permises dans les expressions régulières (les tests les cherchent
  exprès), variable inutile permise quand elle sert à retirer un champ d'un objet (`({ image, ...reste })`).
- **19 remarques corrigées à la main, sans changer ce que les tests vérifient** : 13 variables jamais lues
  retirées (constantes, sélecteurs, deux `require` de modules sans effet au chargement) ; dans
  `console-modeles`, la lecture du tableau est gardée (même attente), seule la variable disparaît ; dans le faux
  Supabase, deux expressions à virgule réécrites en blocs `if / else` et un argument jamais lu retiré.
- **`distribute.e2e.cjs`** : `calls` et `data` sont des variables de la page du faux LMS, lues depuis cette page.
  Elles sont déclarées à ESLint par un commentaire `global`, à l'endroit où elles servent.
- **Garde `scripts/check-faux-supabase.mjs`** : chaque fonction RPC, table et fonction Edge servie par le faux
  doit exister dans la vraie base (`database.ts`, `supabase/functions`). Aujourd'hui 123 fonctions, 46 tables
  et 9 fonctions Edge, sans écart. Il vérifie les noms, pas les arguments ni les colonnes. Branché dans
  `pnpm lint` et dans la CI ; 6 tests ; vu rouge sur un nom faussé exprès.
- **Non fait** : découper `fake-supabase.cjs` par domaine. C'est un déplacement à part, à faire quand le dev ne
  le modifie pas.
- **Vérifié** : les 10 e2e de l'app retouchés relancés en local, mêmes résultats qu'avant (`version-accessible`
  garde sa vérification rouge d'origine). `guided` (extension) demande un build spécial : vérifié par la CI.
- **Doublon retiré** : la section « Rangement G1 : Partage et export » figurait deux fois dans ce journal
  (reste de fusion, textes identiques).

## 2026-12-03 · VIDEO-ZOOM-01 §1a : bulle webcam, contrat et base

- **Anciennes vidéos inchangées** (accord du chef) : une vidéo enregistrée avant §1 garde sa webcam incrustée dans
  l'image, sans section Webcam ni bulle. Le manifeste publie alors `video.webcam = null`.
- **Webcam dans le bucket `videos`**, même dossier que la vidéo (`<espace>/<démo>/<uuid>.webm`) : elle compte dans le
  quota de 500 Mo (accord du chef), la règle de stockage existante la couvre, et la purge des vidéos orphelines
  l'épargne tant qu'une étape la cite.
- **Colonne `steps.webcam_path`** plutôt qu'une clé de `video` : le chemin est contrôlé comme `video_path`
  (dossier de l'espace, fichier présent, quota) ; `video.webcam` ne garde que les réglages (afficher, coin, taille).
- **Réglages par défaut à la publication** : affichée, en bas à droite, taille moyenne.
- **Schéma vidéo du manifeste sorti dans `video.ts`** (commit de déplacement seul) : `index.ts` dépasse 600 lignes.
- **Duplication d'une étape vidéo** (`useDemoEditor.ts`, 948 lignes) : la copie du fichier webcam arrive en §1c,
  après découpage du fichier ; d'ici là, rien n'écrit `webcam_path`. Duplication de démo et modèles : ne copient pas
  la vidéo aujourd'hui, la webcam suit le même comportement.

## 2026-12-03 · VIDEO-ZOOM-01 §1c : bulle webcam dans le lecteur et sur le canevas

- **Construite d'après la spec seule** (option b, accord du chef) : tout y est chiffré. Section Webcam du panneau,
  ligne Webcam de la frise et menu de la barre de capture attendent leurs maquettes.
- **Tailles mesurées à l'écran** : diamètre et marge en % du petit côté de la vidéo affichée ; le plancher de 56 px et
  la marge de 16 px au moins sont des pixels d'écran.
- **Un seul calcul et un seul style** dans `packages/player-core` (`webcamBubble`, `syncWebcam`, `.p-cam`), utilisés
  par le lecteur (Preact) et le canevas (React) ; chaque application a son petit composant.
- **Réglages de la bulle gardés par l'éditeur** : `asVideo` lit `video.webcam`, sinon le premier enregistrement de
  l'étape (pause, coupe) les aurait effacés.
- **Adresses signées de l'éditeur** : la webcam est signée avec les vidéos, en remplaçant la ligne existante de
  `useDemoEditor.ts` (946 lignes, inchangé en nombre) ; le dédoublonnage des chemins, sans effet (chaque étape a ses
  fichiers), a été retiré pour tenir sur une ligne.
- **Canevas vérifié à 1 920 px** : à 1 280 px, le canevas est réduit (Ajuster · 28 %) et Petite comme Moyenne tombent
  au plancher de 56 px.

## 2026-12-03 · VIDEO-ZOOM-01 §1b : menu Webcam de la barre de capture

- **Vignette sans autorisation de plus** : la page enregistrée ne peut pas ouvrir la webcam sans demander l'accès au
  site. La barre demande donc 4 fois par seconde une image de 64 px au document hors écran, qui a déjà la webcam
  (message `fd:rec-cam-thumb`, ignoré par le service de fond). `background.ts` (903 lignes) n'est pas touché.
- **Avant la première image**, la vignette montre l'icône `user` sur le fond `--fdb-thumb` (la maquette dessine un
  visage fictif à cette place).
- **Coin et taille gardés pour la personne** (`fd.webcamLook`, stockage de l'extension), comme les autres réglages de
  capture ; lus au moment de l'envoi, juste après la capture.
- **« Webcam indisponible »** suit l'état P0 existant (`camDenied`), et le menu reprend son message.
- **Variable `--fdb-ring`** ajoutée aux variables de la barre (valeurs de la maquette) pour le contour de la vignette.

## 2026-12-03 · VIDEO-ZOOM-01 §1 : section Webcam du panneau et ligne de la frise

- **Grammaire INSPECTOR v1.1 de l'app** : la maquette écrit `row`, `sw2`, `seg icons` ; l'app les a déjà en
  `.setting` / `.switch`, `Row` et `SegmentedIcons` (composants partagés), réutilisés tels quels.
- **Section dans son propre fichier** (`VideoWebcamFields.tsx`) : `VideoFields.tsx` approche les 600 lignes.
- **Lignes inactives enveloppées** (`.vd-cam__row`) pour porter `aria-disabled` et l'opacité de 45 % ; l'écart de
  8 px entre lignes est donc redonné dans `video.css`.
- **Clic sur la barre de la frise** : même mécanisme que « Générer » des sous-titres (demande en attente, panneau
  ouvert, focus sur « Afficher » deux images plus tard). La barre garde `tabIndex=-1` comme les autres éléments de
  la frise (la frise se pilote au clavier par son groupe).
- **Barre sur toute la durée** : la bulle est visible du début à la fin ; les coupes ne la découpent pas.

## 2026-12-03 · VIDEO-ZOOM-01 §1d : bulle incrustée dans les exports

- **Même calcul que le lecteur** (`webcamBubble`) sur l'image de la vidéo, à sa taille réelle ; contour et ombre
  proportionnés à la bulle (3 px pour 150 px, jamais moins de 3 px), puisqu'un export n'a pas de taille d'écran.
  Dessin partagé dans `player-core` (`drawWebcamBubble`).
- **Calage** : pour chaque image du MP4, la webcam est placée au même instant que la vidéo (même lecture image par
  image) ; webcam illisible : export sans bulle, plutôt qu'un échec.
- **GIF** : il n'avait aucune image pour une étape vidéo (carte de titre seule). Il montre maintenant la première
  image de la vidéo, contenue sans déformation, avec la bulle incrustée ; vidéo illisible : la carte de titre, comme
  avant. À valider par l'UX.
- **Version accessible (HTML)** : son image d'une étape vidéo reste sans bulle (hors demande).
- **`ExportDialog.tsx` (917 lignes) n'a pas grandi** : `loadVideo` et `seekVideo` composent l'image eux-mêmes
  (`exportMedia.ts`), trois lignes remplacées dans le dialogue.
- **ffmpeg dans la CI** pour extraire une image des fichiers produits (installé par l'étape s'il manque).

## 2026-12-03 · VIDEO-ZOOM-01 §4 : MP4 en taille d'origine (choix A de l'UX)

- **Source** : la première étape exportée. Une étape vidéo n'a pas ses dimensions dans le manifeste : l'aide du
  menu les lit dans le fichier (métadonnées seulement), l'export dans la vidéo chargée ; les deux donnent la même
  taille.
- **Largeur plafonnée à 3 840 px** (limite des encodeurs H.264 courants), rapport gardé.
- **Fond uni** autour d'une étape d'un autre rapport : valeur claire de `--fd-color-canvas-editor` (#E6EBF1), un
  test vérifie qu'elle suit le jeton. Le fond s'applique à tous les formats (Carré et Vertical compris).
- **Format choisi non gardé** d'une ouverture à l'autre (comme avant) : pas d'ancienne valeur à convertir.

## 07/12 · Agent A0 : « Auto » par niveau, le morceau manquant

- **Contexte** : la spec (`assistant-agent.md` §2.1, garde 8) demande des règles d'Auto par niveau (Rapide → Haiku,
  Équilibré → Sonnet, Approfondi → Opus), réglables dans la Console. Elles manquaient à A0.
- **Choix** : trois règles `fast`, `balanced`, `deep` dans `ai_auto_rules` (migration nouvelle, valeurs par défaut sans
  écraser un réglage) et dans `DEFAULT_RULES` ; `autoPickLevel` prend la règle du niveau, sinon le remplaçant de L41,
  puis `fallbackOf` sur un échec. « Le suivant de la liste » (`next`) reste réservé au repli, refusé pour un niveau,
  côté serveur et côté base.
- **Raison** : même mécanisme que les règles existantes, aucun modèle écrit en dur dans le code. L'écran de la Console
  n'affiche pas encore ces trois règles : il attend la maquette de l'UX (aucune UI de l'agent en A0).

## 2026-12-03 · Rangement A6 : mises à jour mineures des dépendances

- **Mises à jour faites** (correctifs et mineures, aucune majeure) : `react-router-dom` 7.18.5 → 7.18.7,
  `uqr` 0.1.2 → 0.1.3, `tldts` 7.4.19 → 7.6.4 (liste des suffixes de domaines), `@types/react` 19.3.0 → 19.3.3,
  `@axe-core/playwright` 4.14.0 → 4.14.1, `prettier` 3.10.1 → 3.10.2 (ne reformate aucun fichier),
  `turbo` 2.11.11 → 2.11.13, `typescript-eslint` 8.73 → 8.74.
- **Laissées de côté, avec la raison** :
  - toutes les majeures (Tiptap 3, Vite 8, Vitest 5, TypeScript 7, ESLint 10, i18next 27, lucide 1, jsdom 31…) :
    une par une, décision du propriétaire (bilan, section 6) ;
  - `playwright` 1.63 → 1.65 : change la version de Chromium, donc l'instantané des styles et les navigateurs de
    la CI ; à faire seul, avec une nouvelle référence de l'instantané ;
  - `@supabase/supabase-js` 2.119 → 2.120 : partagé avec l'extension, que le dev modifie (webcam) ;
  - `three`, `pdfkit`, `wxt` : versions 0.x, où une « mineure » peut casser ; `pdfkit` et `wxt` sont en plus dans
    les zones de la webcam.
- **Alerte de sécurité connue, non corrigée ici** : `pnpm audit` signale `i18next` (gravité moyenne, corrigée en
  26.3.4). Le correctif demande une version majeure (25 → 26), donc une décision. L'app ne passe à i18next que
  ses propres fichiers de traduction, pas de données d'utilisateurs.
- **`packages/ui/package.json`** : `pnpm update` avait aussi réordonné des lignes ; remis dans l'ordre d'origine,
  une seule ligne change.
- **Vérifié** : vérification complète (31 tâches), gardes, 49 tests de scripts ; e2e relancés en local :
  `dashboard`, `partager`, `distribute`, `presentateur-complet`, `html-image`, `a11y`. `html-player` a trois
  vérifications rouges, identiques avec les anciennes versions (mesuré).

## 07/12 · Orbe v4 : seuil de 150 ms seulement au changement d'écran

- **Contexte** : règle UX 3073e0f4, « Mouvement ne s'affiche qu'après 150 ms sans voix ».
- **Choix** : le seuil vaut pour le changement d'écran, seul déclencheur qui précède une voix d'étape. Le glissement de
  l'orbe et l'écart d'une zone cliquable restent immédiats ; les 0,6 s au moins valent pour tous.
- **Raison** : un geste de la personne (glisser) doit répondre tout de suite ; l'écart n'est jamais suivi d'une voix.

## 2026-12-07 · Rangement D4 : accès aux données de l'éditeur et des démos

- **Un `api.ts` par zone** : `pages/editor` (100 appels dans 17 fichiers, dont 49 dans `useDemoEditor.ts`),
  `pages/demos` (48), `pages/demo` (2). Un commit par zone. Plus aucun fichier de ces dossiers n'importe
  `lib/supabase`, sauf leur `api.ts`.
- **Éditeur, un seul module** pour tous ses sous-dossiers (voix, commentaires, test A/B, styles, données…) :
  132 lignes. Le couper par sous-dossier aurait multiplié les fichiers sans rien isoler de plus.
- **Formes répétées de l'éditeur** : une fonction par table et par geste (`insertStepRow`, `updateStepRow`,
  `deleteStepRow`…). Le suffixe `Row` évite la confusion avec les actions de l'éditeur du même nom
  (`editor.deleteStep` appelle `deleteStepRow`).
- **Fichiers** : six fonctions pour tous les dépôts (`uploadFile`, `removeFiles`, `copyFile`, `downloadFile`,
  `signedUrl`, `signedUrls`), le dépôt en premier argument. **Temps réel** : `openChannel` et `closeChannel`.
- **Deux écritures génériques** gardent leur forme d'origine : `updateRow(table, id, modification)` pour la file
  d'enregistrement, `rowById(table, id)` pour relire la modification d'un collègue.
- **Hors périmètre** : les 11 fichiers de `components/` qui appellent Supabase (le dev y travaille), et les
  écrans isolés (`pages/auth`, `invite`, `Onboarding`, `Unsubscribe`, `extension`).
- **Preuve** : requêtes reçues par le faux Supabase pendant 50 e2e de l'éditeur et des démos, avant et après.
  Une fois neutralisé ce qui est tiré au hasard (identifiants, coordonnées d'un tracé à la souris), 43 parcours
  sont identiques. Les 7 autres n'ont que des écarts de nombre, sans requête propre à une version ; relancés,
  ils varient autant entre deux passages de la même version (enregistrement différé, vitesse de chargement).
- **Rouges en local, identiques avant et après** (mêmes vérifications, mêmes requêtes) : `presence`,
  `editeur-donnees`, `capture-etapes`, `texte-alternatif`. Signalés au chef d'orchestre.

## 07/12 · Console « Auto par niveau » (L41 §4) : l'assistant actuel passe par Équilibré

- **Contexte** : la maquette l41-auto-par-niveau remplace les règles « Demandes courtes » et « Analyse de toute la
  démo » par une règle par niveau d'effort. L'assistant actuel (avant l'agent) n'envoie aucun effort.
- **Choix** : sans effort, Auto applique toujours la règle Équilibré (`autoPickLevel(…, 'balanced')`). `kindOf` et
  `autoPick`, qui triaient les demandes par mots-clés, sont retirés avec leurs tests (accord du chef). Les anciennes
  règles `short` et `whole_demo` restent en base et dans `DEFAULT_RULES`, sans effet ni affichage. Journal de la
  Console : « Auto · Rapide / Équilibré / Approfondi » (plus « agent, … » : la règle Équilibré sert aussi à
  l'assistant actuel). Aperçu : libellés génériques par modèle (Sonnet → « Modèle standard », Opus → « Modèle
  avancé », Haiku → « Modèle léger », autre → « Autre modèle »), comme l'état B de la maquette.
- **Raison** : spec L41 §4 et AGENT-01 (question 4 en attente) ; un seul comportement pour Auto, réglé dans la
  Console, sans règle cachée.

## 07/12 · Console « Auto par niveau » : avertissement « Rapide » au départ (décision du chef, option a)

- **Contexte** : Haiku est « non proposé » par défaut (20261201390000), et la règle Rapide vise Haiku par défaut
  (a0f11caa). Dès l'arrivée sur la Console, le bandeau dit « 1 règle d'Auto vise un modèle qui n'est plus proposé :
  Rapide », en production aussi.
- **Choix** (chef, option a) : garder l'avertissement, qui est vrai ; l'administrateur règle la situation depuis la
  Console (proposer Haiku ou changer la règle). Aucune migration de configuration. Dans l'e2e `console-modeles`, le
  passage « 6 fonctions, toutes Actif, pas de bandeau » part avec Haiku proposé ; le départ réel (Haiku non proposé,
  « Rapide » en attention) est vérifié à part.
- **Raison** : la Console montre l'état réel ; changer la configuration par défaut est une décision du propriétaire.

## 2026-12-07 · Rangement D4, suite : accès aux données des composants partagés

- **Trois modules** dans `components/` : `notifications/api.ts` (19 appels : cloche, réglages, sourdine),
  `media/api.ts` (8 : médiathèque), `api.ts` à la racine (18 : étiquettes, profil, préférences du compte,
  invitations en attente, quota, photos de profil). Un commit par module. Plus aucun composant n'importe
  `lib/supabase`.
- **Colonnes des notifications** : la liste des colonnes lues passe de `useNotifications.ts` à
  `notifications/api.ts`, en constante. La requête envoyée est la même, et le typage des lignes est gardé.
- **Noms** : `tagsOfWorkspace` (le composant `Tags.tsx` a déjà une fonction `tagsOf`).
- **Non touché** : `packages/ui` (le dev y travaille). Appellent encore Supabase directement : `App.tsx`,
  `auth/`, `workspace/`, `assistant/`, `help/`, `pages/auth`, `pages/invite`, `pages/extension`,
  `pages/Onboarding.tsx`, `pages/Unsubscribe.tsx`. C'est le socle de connexion et des écrans isolés : à décider
  s'ils méritent un module chacun.
- **Preuve** : requêtes du faux Supabase sur 20 e2e, avant et après. 13 identiques ; 7 avec des écarts de nombre
  seulement, aucune requête propre à une version. Relancés, ils varient autant d'un passage à l'autre de la même
  version. Cas vérifié de près : `changement-espace` lit les notifications 72 ou 76 fois selon le passage, avant
  comme après (4 mesures de chaque côté).
- **`dashboard`** a eu 3 vérifications rouges au premier passage, pendant que le serveur de développement
  recompilait ; relancé trois fois sur la version rangée, il passe en entier (31 sur 31).

## 07/12 · PageHeader étroit (COMP-01 §12.1) : largeur mesurée, libellé « Plus d'actions »

- **Contexte** : la règle demande une requête de conteneur sur le PageHeader (moins de 600 px de large) et un bouton
  « Plus d'actions » quand les actions ne tiennent pas.
- **Choix** : la largeur de la barre est mesurée (ResizeObserver, avant l'affichage) et pose la classe
  `fd-page-header--narrow` ; le critère est le même. « Plus d'actions » reçoit son nom par `labels.moreActions`
  (texte `nav.moreActions` en FR et EN, passé par `AppPage`) ; sans ce libellé, rien n'est regroupé. Le menu reprend
  les actions de la page, sans le primaire.
- **Raison** : une requête de conteneur demande un élément enveloppant le contenu de la barre, qui casserait les
  sélecteurs des pages (`.demos-main > .fd-page-header > …`, fichier gelé). Aucun texte n'est écrit en dur dans
  `packages/ui`.

## 07/12 · PageHeader : retouches UX (13649830), mise en œuvre

- **Contexte** : la retouche demande le Menu commun pour « Plus d'actions », une barre non collante sur deux lignes
  et un ordre de rétrécissement (lien, puis informations, puis titre).
- **Choix** : le menu garde le composant `fd-pop` du PageHeader, restylé dans `navigation.css` comme `.menu-item`
  (36 px, icône de 16 px, sans contour), avec `role="menu"` et les flèches ; l'ordre de rétrécissement passe par des
  facteurs `flex-shrink` (lien 1 000, informations 1 000, titre 1), le lien étant masqué (`data-ph-off`) quand il ne
  peut plus montrer que « … » ; une barre sans action ni information ne passe pas en mode étroit et reste à 56 px,
  collante. L'e2e `page-header` attend désormais `static` sur deux lignes, `sticky` sur une ligne.
- **Raison** : `.menu-list` vit dans `apps/web` ; `packages/ui` ne peut pas en dépendre. Le test `page-header` suivait
  l'ancienne règle « toujours collante », que la décision du 07/12 remplace pour la barre sur deux lignes.

## 07/12 · Vidéo importée : détection de la piste son

- **Contexte** : une vidéo importée depuis un fichier était créée sans `hasSound` ; le lecteur ne proposait pas
  « Activer le son ». Le chef préfère un module partagé à un import de l'éditeur depuis `pages/demos`.
- **Choix** : nouveau module `apps/web/src/lib/soundTrack.ts` (`detectSound`), même décodage que la forme d'onde
  (8 kHz, une voie), lancé dès le début de l'envoi et attendu avant la création de l'étape. Audible = au moins un
  échantillon au-dessus de 1e-4. Sans piste, piste muette, fichier illisible ou décodage de plus de 15 s : sans son,
  jamais d'erreur. `editor/video/useWaveform.ts` garde son propre décodage, inchangé.
- **Raison** : extraire le décodage de l'éditeur aurait mêlé un déplacement à la fonctionnalité ; le module tient en
  quelques lignes. Le délai de 15 s évite de bloquer la création de la démo sur un gros fichier.

## 07/12 · Champ de mot de passe : instabilité de la part 8 (mot-de-passe, mot-de-passe-partout)

- **Contexte** : `main` rouge deux fois le 07/12 en part 8 : délai dépassé dans `mot-de-passe.e2e` (champ non
  vidé par Ctrl+A puis Retour arrière), puis « valeur remplie automatiquement, masquée et sans œil » dans
  `mot-de-passe-partout.e2e` (cas 4, 12 et 13). Relances vertes.
- **Cause** (défaut du composant, pas du test) : dans `packages/ui/src/password.ts`, (1) la remise du curseur
  après un changement de type était rejouée à l'image suivante sans condition ; une image en retard (CI chargée)
  écrasait la sélection faite entre-temps, Suppr ou Retour arrière n'effaçaient plus tout ; (2) un `beforeinput`
  sans `input` (Suppr en fin de champ, qui n'efface rien) laissait le drapeau « frappe » levé, et la valeur remplie
  ensuite était prise pour une frappe : l'œil apparaissait sur une valeur non saisie (contraire à EXT-02 §7.1).
- **Choix** : la remise différée est annulée par une touche, un clic dans le champ ou sa sortie ; le drapeau
  « frappe » ne vaut que pour la tâche en cours. Les tests ne sont ni assouplis ni modifiés : trois contrôles
  ajoutés à `mot-de-passe.e2e` reproduisent les deux mécanismes sans dépendre du rythme (images retenues puis
  rendues, `beforeinput` seul) ; ils échouent avec l'ancien code et passent avec le nouveau.
- **Raison** : la cause touche la sécurité du champ (une valeur non saisie ne doit jamais être révélable).

## 2026-12-07 · Rangement D5 : accès aux données du socle et des écrans isolés

- **Sept modules, un commit chacun, 41 appels** : `auth/api.ts` (4 : session, écoute de la session, déconnexion,
  profil), `workspace/api.ts` (1), `assistant/api.ts` (15 : dialogues « Générer » et « Traduire »),
  `help/api.ts` (6), `pages/auth/api.ts` (9 : connexion, inscription, mot de passe), `pages/api.ts` (5 :
  premiers pas, désabonnement), `pages/extension/api.ts` (1).
- **Session et connexion** : fonctions fines qui passent les arguments tels quels à Supabase (mêmes options,
  même réponse). L'adresse de retour (`authRedirect`) reste calculée par l'écran ; c'est le seul import de
  `lib/supabase` qui reste dans `pages/auth`.
- **Noms** : `signOutSession` (le fournisseur de session expose déjà `signOut`), `createWorkspaceRow` (l'écran
  des premiers pas a déjà une fonction `createWorkspace` : sans ce nom, elle se serait appelée elle-même ; le
  typage l'a refusé avant tout essai).
- **Non touché, parce que ce sont déjà des modules de données** : `lib/publish.ts`, `lib/ai.ts`,
  `lib/platform.ts`, `lib/invitations.ts`, `lib/shareRules.ts`, `lib/demoTypes.ts`, `lib/htmlCapture.ts`,
  `lib/tusUpload.ts`, `pages/export/exportData.ts`, `pages/invite/inviteApi.ts`,
  `pages/settings/team/invites.ts`, `pages/settings/integrations/webhooks.ts`. `App.tsx` ne fait aucun appel.
- **Preuve** : requêtes du faux Supabase sur 23 e2e, avant et après, authentification comprise (35 requêtes
  `/auth/v1` : connexion, inscription, renvoi de confirmation, déconnexion, mise à jour du compte). Résultats
  identiques ; 18 parcours identiques ; 5 avec des écarts de nombre ou un code tiré au hasard, aucune requête
  propre à une version.
- **Vérifié de près, parce que c'est la session** : `mot-de-passe` lisait le profil une fois de moins après
  qu'avant au premier passage. Dix mesures de chaque côté : 11 à 14 lectures avant, 12 à 14 après ; `theme`
  donne 7 des deux côtés. Le nombre dépend du moment où le test change de page, pas du code.

## 08/12 · L19 : filtres « Source » et « Démo » des onglets Sondages et Segments

- **Surcharges sans ambiguïté** (option A, choisie par le chef) : `survey_results(p_demo, p_source, p_from?, p_to?)`,
  `choice_results(p_demo, p_source, p_from?, p_to?)` et `segment_count(p_workspace, p_segment, p_demo, p_source,
p_from, p_to?)`. Le nouveau paramètre est obligatoire et placé avant ceux qui ont une valeur par défaut : un appel
  sans lui n'atteint que l'ancienne fonction, un appel avec lui (null = tout) que la nouvelle. Aucun drop, pas de
  noms en double. Prouvé par pgTAP en appels nommés, comme PostgREST.
- **Limite** : un appel positionnel avec un littéral non typé en deuxième position (`survey_results(demo, '2026-…')`)
  peut hésiter entre `text` et `timestamptz`. Personne n'appelle ainsi : l'app passe par PostgREST, en appels nommés.
- **Source** : même règle que `workspace_analytics` (20261125150000) : « page » (canal de la page publique), puis lien
  personnalisé, intégration, sinon lien public ; « page » est accepté. Pour un sondage, source du premier événement du
  visiteur sur la démo dans la période (règle du chef, 02/12). Segments : seuls les événements de la démo et de la
  source comptent ; `private.segment_visitors` reçoit une surcharge à 6 paramètres, l'ancienne est inchangée.
- **Types** : `database.ts` reprend les trois unions sorties par `supabase gen types` (CLI 3.5.0) sur la base de
  `run.sh`, comme les lots précédents (le fichier entier régénéré différerait sur des milliers de lignes).
- **Interface** : aucun écran nouveau ; la spec l19-analytics-avance.md (« les filtres du haut s'appliquent à tous les
  onglets ») est désormais tenue. La mention « Les filtres ne s'appliquent pas encore à cet onglet. » est retirée
  (textes FR et EN, règle `.an-filter-note`) : elle était devenue fausse.
- **Correctif lié** : changer un filtre vidait les données de la page et remplaçait tout par le chargement ; les
  onglets Sondages et Segments étaient remontés et perdaient la démo choisie et le segment en construction. Ces deux
  onglets, qui lisent leurs propres données, restent maintenant montés pendant la relecture.

## 08/12 · Rangement CSS : toutes les feuilles de plus de 600 lignes, d'un coup (décision D17)

- **Périmètre** : les 18 feuilles d'`apps/web` de plus de 600 lignes (`demos.css`, `app.css`, `maquette-ajouts.css`,
  `inspector.css`, `shell.css`, `settings.css`, `present.css`, `voice.css`, `canvas.css`, `integrations.css`,
  `share-dialog.css`, `divers.css`, `learners.css`, `console.css`, `ai.css`, `center.css`, `comments.css`, `html.css`).
  Chacune devient un sommaire d'`@import` et une feuille par famille de classes ; un commit par feuille. Pas touché :
  `maquette.css` (générée), le lecteur, l'extension et `packages/ui` (hors lot ; le garde les gèle).
- **Noms et emplacements** : les nouvelles feuilles portent le nom de la feuille d'origine en préfixe quand le dossier
  contient d'autres feuilles (`shell-entete.css`, `settings-options.css`, `center-apercu.css`, comme
  `html-panneaux.css` et `console-ai-assistant.css` avant elles). Celles d'`app.css` vont dans `styles/app/`, celles
  de `maquette-ajouts.css` dans `styles/maquette-ajouts/`. Dans leur dossier propre, elles gardent un nom court.
- **Familles qui se croisent** : dans six feuilles (`app.css`, `maquette-ajouts.css`, `inspector.css`,
  `integrations.css`, `settings.css`, `center.css`), l'ordre des règles interdit de réunir une famille en un seul bloc.
  La famille est alors en deux feuilles, la seconde nommée `…-suite.css`, importée plus loin. J'ai préféré cela à un
  déplacement que je ne pouvais pas prouver.
- **Adaptation d'une classe commune** : une règle comme `.wh-table .badge` reste dans la feuille qui définit sa
  première classe (`wh-table`), et non dans celle de `.badge`. C'est la règle que le garde appliquait déjà pour
  compter les propriétaires d'une classe ; le contrôle des familles la reprend.
- **Relevé statique corrigé** (mon outil, hors dépôt jusqu'ici) : une classe écrite `ed${…}` était lue comme « toutes
  les classes qui commencent par ed », et les classes des parties calculées (`' is-on'`) étaient ignorées. 346 paires
  manquaient, 2 876 étaient fausses. Les regroupements déjà intégrés (`editor.css`, `demos.css`) ont été revérifiés
  avec le relevé corrigé et le relevé complet des e2e : 0 paire à risque, après relecture dans le code de trois
  paires signalées à tort (l'étape Avant / Après n'est jamais dans le cadre du canevas ; raisons dans
  `docs/tech/chantier-css/tout/relectures.json`).
- **Garde** : limite à 600 lignes (au lieu de 1 500), carte des familles, classes mortes. Les huit tests existants
  sont inchangés ; trois sont ajoutés. La liste des écarts a été réécrite une fois (`--init`) pour recevoir les deux
  nouvelles catégories ; j'ai vérifié que les anciennes (`propriete`, `socle`, `nus`) sont identiques avant et après.
- **Six feuilles gelées hors d'`apps/web`** (lecteur, extension, `base.css`) : elles dépassent 600 lignes et ne
  peuvent plus grossir. C'est la règle de CLAUDE.md (« un fichier qui dépasse 600 lignes se découpe avant de
  s'allonger »), mais elle peut gêner un lot en cours du dev sur l'extension : signalé au chef d'orchestre, qui peut
  les repasser dans la clé `taille` (connues, libres de grossir) s'il le juge utile.
- **Classes mortes** : les 12 des Démos et `us-state` sont retirées, comme demandé. Les 187 autres relevées par le
  garde restent, notées dans `docs/tech/dettes.md` : chacune demande une vérification dans le code, zone par zone.
- **Preuves** : pour chaque feuille, mêmes règles et aucune paire à risque inversée (deux fois : après regroupement,
  après mise en forme) ; garde sans nouvel écart ; instantané complet en local, 0 état différent sur 416
  (189 364 styles comparés), avant et après le retrait des règles mortes.

## 08/12 · Débit vidéo adaptatif (VIDEO-ZOOM-01 §4, option B) : paliers et morceaux assemblés

- **Règle** (accordée par le chef) : `apps/extension/lib/videoRate.ts`. Base 1,5 Mb/s à partir de 1 000 px de haut,
  sinon 1 Mb/s ; plancher 300 kb/s ; budget 95 % de 50 Mio pour le fichier principal (la webcam est un fichier à
  part). Durée connue (gravure des masques, `videoBurn`) : min(base, budget / durée − son). En direct : paliers de
  −20 %, choisis toutes les 10 s d'après les octets réellement produits (« ce palier 60 s, puis le plancher jusqu'à
  10 min » doit tenir), sans remontée.
- **Technique choisie : morceaux assemblés**, après comparaison demandée par le chef avec un réencodage à l'arrêt par
  le chemin de `videoBurn`. Mesuré au banc : ce réencodage dure autant que la vidéo (30,1 s pour 30 s, rapport 1,0),
  soit environ 10 min pour 10 min, au-delà des 2 à 3 min acceptables. Un MediaRecorder ne change pas de débit : chaque
  palier démarre un nouvel enregistreur sur le même flux (avant l'arrêt de l'ancien), et `lib/webmJoin.ts` assemble
  les morceaux à l'arrêt (un en-tête, clusters décalés du départ de leur morceau en temps enregistré, images de
  chevauchement retirées). Aucune dépendance ni permission nouvelle. Échec d'assemblage : aucune vidéo plutôt
  qu'une vidéo tronquée en silence.
- **Diagnostic** : la vidéo locale garde les débits visés de ses morceaux (`rates`), lus par le banc.
- **Constat** : l'encodeur VP9 de Chrome ne descend pas sous un seuil propre au contenu (voir la dette du 08/12) ; la
  garantie de 50 Mo ne vaut que pour un contenu que l'encodeur sait comprimer. Le banc vérifie donc la mécanique sur
  un contenu incompressible (paliers, assemblage, lecture) et la taille sur une capture ordinaire.
- **Banc** : `e2e/banc/debit-video.cjs`, inscrit en CI (job de l'extension). Le build des e2e accepte `rateScale`
  (temps et budget divisés, flux bruité) ; ignoré hors de ce build.

## 08/12 · Rangement CSS, suite : socle, lecteur, classes mortes (demande du chef, 01:50)

- **`packages/ui/src/base.css`** : coupée en trois tranches consécutives (`base-socle`, `base-champs`,
  `base-composants`), là où aucune classe n'est à cheval. Aucune règle déplacée, CSS construit identique à l'octet.
  Le test `mouvement-regles` lisait `base.css` et `player.css` par leur chemin : il lit maintenant les feuilles qui
  portent ces règles. Mêmes contrôles, mêmes exceptions ; rien n'est assoupli.
- **Lecteur** (`player.css`, `center.css`) : découpés par familles, comme l'app. Le lecteur n'a pas d'instantané des
  styles. J'ai donc été plus prudente sur le relevé (une classe citée hors d'une expression de classes peut rencontrer
  toutes celles de son fichier ; deux maillons peuvent toujours être sur une même lignée), et j'ai ajouté un contrôle :
  les styles calculés de chaque élément des pages du lecteur, relevés pendant les 51 e2e qui l'ouvrent, avant et après.
  Ce contrôle n'est pas un instantané exact : deux passages ne traversent pas toujours les mêmes états (survol,
  animation en cours). Le résultat et sa lecture sont dans le compte rendu au chef.
- **Carte de `base.css`** : ses trois feuilles sont toutes « feuille du reste » (`*`), parce que `base.css` style aussi
  des éléments sans classe (`legend`, `fieldset`) répartis dans les trois tranches. Le garde accepte donc plusieurs
  feuilles du reste dans une carte. À l'intérieur du socle, une classe `fd-*` a bien un propriétaire.
- **Extension** : les trois découpes sont prêtes et prouvées à blanc. Je n'ai pas pu les poser : le contrôle de
  sécurité de ma session a refusé l'écriture dans `apps/extension` (périmètre élargi par le chef d'orchestre, pas par
  le propriétaire dans ma session). Je n'ai pas contourné ce refus. Les trois feuilles restent gelées.
- **Classes mortes** : chaque classe a été cherchée dans tout le dépôt (code, tests, fonctions serveur, migrations,
  pages HTML), en toutes lettres même au milieu d'un mot, et par son début suivi d'une partie calculée. 167 sans
  aucune trace : règles retirées. 20 gardées, avec la raison (`docs/tech/chantier-css/tout/mortes-en-doute.md`).
  Le texte riche enregistré en base ne porte pas de classes (`packages/core/src/richText.ts`).
- **Extension, suite** : le propriétaire a donné son accord dans la session (« oui go »). Les trois découpes
  préparées sont posées (popup 7 feuilles, review 3, html-review 4), sans autre changement dans `apps/extension`.
  Preuves : ordre des règles prouvé avec un relevé prudent (toutes les classes citées dans un même fichier comptées
  ensemble) ; build de l'extension ; styles calculés de tous les éléments des trois pages construites, avant et après,
  en clair et en sombre, à 380 et 1 280 px, blocs masqués compris : 5 488 styles comparés, toutes propriétés et
  variables comprises, 0 valeur différente (`docs/tech/chantier-css/tout/ext-styles.cjs`). Les e2e `popup` et
  `html-verification` ne tournent pas dans mon conteneur (même erreur avant et après la découpe) : la CI les lance.

## 08/12 · D16 bis : capture HTML vivante, lot A (lecture)

Décisions prises avec la délégation du chef (consignes D16 du 08/12), notées ici comme demandé.

- **Couche de compatibilité gardée.** Une page rejouée dans une iframe à origine opaque n'a ni stockage, ni historique,
  ni droit de charger ses modules depuis son site. Sans couche, 2 gestes sur 15 réussissaient sur les 5 sites publics
  de démonstration. La couche (`packages/player-core/src/liveFrame.ts`) ne bloque aucun script : elle sert les scripts
  et les modules depuis la capture, simule historique et adresse, garde stockage et cookies en mémoire, rejoue les
  réponses enregistrées et transmet les liens au lecteur. Plus de CSP sur la page vivante.
- **Réseau du visiteur.** Une lecture (GET, HEAD) enregistrée est rejouée ; non enregistrée, elle part vers le vrai
  site, sans cookies (`credentials: 'omit'`) ; si elle échoue, la page reçoit un 404 vide et continue. Une ÉCRITURE
  (POST, PUT, PATCH, DELETE, sendBeacon, WebSocket, envoi de formulaire) reçoit un FAUX SUCCÈS et n'atteint jamais le
  site du client. Les détours connus sont fermés : un Worker est inerte, la couche réseau est recopiée dans un cadre
  enfant si un navigateur en donne l'accès (Chrome le refuse déjà depuis une origine opaque). Le banc
  `lecture-v2` le vérifie avec un serveur témoin : aucune écriture reçue sur 14 tentatives, détours compris.
- **Canevas fixe.** Le canevas d'édition reste une copie fixe sans scripts (`htmlFrame.buildSrcdoc`, CSP stricte
  inchangée). L'aperçu et le lecteur sont vivants.
- **Capture, ajouts nécessaires pour la lecture** (`apps/extension/lib/liveCapture.ts`) : les scripts `defer` et
  `async` sont marqués comme différés (exécutés après le document, comme sur le site) ; les modules importés par les
  modules de la page sont lus à la capture, dans les bornes existantes (nombre de scripts, octets), et servis à la
  lecture par une carte d'imports. Le serveur (`html-ingest/live.ts`) les accepte et les compte dans ces bornes.
- **Champ `keep`** : il reste dans les enregistrements déjà envoyés, et le lecteur l'ignore. L'écran de choix
  Garder / Bloquer et le réglage d'espace disparaissent au lot B.
- **Limite connue.** Un script qui lit `document.location` (et non `window.location`) voit encore `about:srcdoc`.
  Exemple : un traceur d'Optimizely sur the-internet construit alors des adresses `about://…`, qui échouent sans gêner
  la page. Le remplacer demanderait de passer `document` par un intermédiaire, ce qui casse des appels du DOM : je ne
  l'ai pas fait.

## 08/12 · D16 bis, lot B (capture, serveur, base) : décisions prises seule

- **Copie fixe toujours nettoyée.** Ma liste du lot B prévoyait de retirer le nettoyage des scripts (`sanitizePage`,
  refus 422 `NOT_INERT` de `html-ingest`). Je ne l'ai pas fait : ce nettoyage produit la copie fixe du canevas
  d'édition, que la décision 3 garde sans scripts. Les scripts vivent dans l'enregistrement vivant, qui n'est pas
  nettoyé de ses scripts (exception D16 notée dans CLAUDE.md).
- **Démo guidée vivante.** Le lecteur rejoue toute page qui a son enregistrement. En démo guidée, la navigation
  propre de la page (liens, routes) est ignorée : c'est le parcours guidé qui fait avancer. Les points chauds restent
  ancrés sur les éléments.
- **Modifications de l'auteur sur une page vivante** (`htmlFrame.ts`) : textes, flou, éléments masqués, images
  sont réappliqués à chaque changement de la page (observateur, une fois par image), et la zone visée suit l'élément
  quand il apparaît. Sans cela, une application qui redessine sa page faisait réapparaître une donnée masquée ou
  floutée. Le corps de la page n'est jamais remplacé (il porte les écouteurs de la page). L'e2e
  `player-sandbox-vivant` le vérifie, et échoue si l'on coupe cette réapplication.
- **Routes d'une application à page unique** : la source rejouée est celle du document chargé
  (`performance` › navigation), l'adresse de la route restant celle de la page à la lecture. Avant, la route
  (`/inventory.html` sur Sauce Demo) renvoyait 404 et la page restait fixe.
- **Réglages retirés** : carte « Sandbox vivant » (Paramètres › Sécurité), interrupteur de la démo, contrôle d'espace
  dans `html-ingest`. En base, `set_sandbox_live` et `settings.sandboxLive` restent (aucune donnée supprimée, aucune
  instruction destructrice) mais ne sont plus lus ; le déclencheur `steps_sandbox_live_guard` ne refuse plus rien.
- **Tests existants mis à jour, pas assouplis** : les assertions pgTAP et e2e qui vérifiaient l'ancienne règle
  (refus si l'espace l'interdit, publication seulement si `live`, scripts tiers bloqués, lien proposé sur une page
  vivante) vérifient maintenant la règle D16 inverse, avec la mention « D16 » dans le libellé.
- **Écran « Vérifier avant l'envoi » de l'extension** : inchangé dans ce lot, en attente de la maquette UX
  (Garder / Bloquer devient sans effet). Tout est envoyé « gardé ».
- **Suite du lot B (spec UX sandbox-vivant-verification, section D16)** :
  - une donnée que l'auteur garde (« Garder ») n'était rétablie que dans la copie fixe. La détection
    automatique (e-mails, téléphones) la remplaçait encore dans l'enregistrement vivant, et la démo publiée
    aurait montré « Xxxxxx ». Elle respecte maintenant le choix de l'auteur, pour ces valeurs seulement
    (`redactLive`, paramètre `kept`). Un test unitaire et l'e2e `html-verification` le vérifient ; aucune autre
    valeur n'est épargnée ;
  - rapport « Sécurité de la page » de l'app : le statut ne compte plus les scripts ni les actions au clic
    (rejoués). La même règle s'applique à la ligne de la fenêtre Publier, dont le texte devient « avec éléments
    neutralisés » ; la spec ne la citait pas, j'ai suivi sa règle « neutralisé à la place de retiré ».
    « Cadre intégré » et « Autre élément » passent aussi au participe « neutralisé » ;
  - `html-review/main.ts` (1 228 lignes) n'est pas découpé : il ne porte qu'un sujet, l'écran « Vérifier avant
    l'envoi » (règle D18), et le retrait le ramène à environ 1 100 lignes.
- **Correctif de main rouge (08/12)** : avec D16, toutes les pages sont vivantes et ne recevaient plus le clic
  capturé comme lien. Une page capturée à la **même adresse** que la précédente (onglet chargé en différé, menu
  ouvert, écran changé sans navigation) devenait inatteignable : le lecteur trouve une page vivante par son adresse,
  et deux pages de même adresse ne se distinguent pas. Le plan l'annonçait « reliée à aucune page », à raison. Ce
  clic reste donc un lien quand la page suivante a la même adresse (`htmlUpload.ts`). Les attentes d'`html-spa` et
  du banc `bout-en-bout` (cas « tiers », guidé donc vivant : plus de groupe d'éléments ajoutés) suivent la règle
  D16 ; aucun contrôle n'est assoupli, chacun vérifie ce qui remplace l'ancien comportement.

## 08/12 · Extension, vue du mode (retours client 0.3.3 §2, D15)

- **Mêmes réglages, déplacés** : la vue d'un mode ne recopie pas les réglages. Les lignes des Réglages (rédaction
  automatique, taille, nouveaux onglets, cadre, micro, webcam, flou) y sont déplacées le temps de la vue, puis remises
  à leur place : un seul interrupteur par réglage, même mémorisation, rien à synchroniser.
- **Taille dans une vue autre que Captures d'écran** : Mobile grisé (« Mobile : captures d'écran seulement. ») ;
  « Actuelle » est cochée si le choix mémorisé est Mobile, sans changer ce choix (les captures d'écran le gardent).
- **Aide sous la liste sans dernier mode** : la spec donne « Choisissez un mode pour voir ses réglages. Entrée ouvre
  votre dernier choix. ». Sans dernier mode, seule la première phrase s'affiche (la seconde serait fausse).
- **Démarrer désactivé** avec le mode : mêmes raisons que la ligne de la liste (règle de l'espace pour HTML, vidéo
  vers une démo existante, page impossible). La raison remplace la phrase du mode dans la vue.
- **Encart d'autorisation** : il masque aussi le bouton « Démarrer » de la vue (le choix se fait dans l'encart).
- **Découpage de `popup/main.ts` reporté** (règle D18) : la vue est dans `popup/vueMode.ts` ; le découpage du reste
  demande un module d'état commun, noté en dette avec son plan. Proposé au chef avant de commencer.

## 08/12 · Console, aperçu du menu de l'assistant avec les vrais noms (AGENT-01)

- **Sous-libellé d'un modèle** : l'aperçu reprend l'aide que l'assistant affiche pour ce modèle (« Rapide, pour la
  plupart des textes »), pas le fournisseur : c'est ce que voient les membres. Sans aide connue, rien sous le nom.
- **Note sous l'aperçu** : « Tel que les membres de l'espace le voient dans l'assistant. » remplace la note sur les
  noms génériques, devenue fausse. Les textes `console.ai.generic` et `genericSub` sont retirés.
- **Maquette l41-auto-par-niveau** : elle montre encore des noms génériques ; l'écran suit la spec (vrais noms).
  Écart signalé à l'UX.

## 08/12 · AGENT-01 A1a, menu « Modèle et effort » du composeur

- **Aides des niveaux** : d'abord celles de l'aperçu de la Console ; remplacées le même jour, sur arbitrage de l'UX,
  par celles du §4.3 dans les deux écrans (et l'aide de Sonnet sans « Rapide »).
- **Composeur** : la saisie sur une ligne (planche INSPECTOR) coupait l'invite ; il reprend le Composer L43 (§4).
- **Haiku : Rapide seulement**. Le serveur l'appelle toujours en effort faible ; le catalogue le dit
  (`levels: ['fast']`). Choisir Haiku fait descendre l'effort à Rapide ; Équilibré et Approfondi restent visibles,
  désactivés, « Non disponible avec ce modèle ». Le serveur refuse le cas contraire (400 EFFORT_MODEL).
- **Choix ramené à ce qui est permis** : un niveau gardé au-dessus du plafond (plan ou espace baissé) devient le
  plus haut niveau permis en dessous ; un modèle retiré du menu revient à Auto (comme avant).
- **Mémoire par personne dans le profil** (`profiles.prefs.assistantChoice`), avec la largeur du panneau d'A1b :
  le §6.4 demande le profil (« pas seulement dans le navigateur »), et un seul endroit vaut mieux pour les deux.
  Première version (dans ce navigateur) remplacée le même jour.
- **Plus de sous-menu « Autres modèles »** : la spec veut une seule liste (Auto, puis les vrais noms). La note
  « Le propriétaire choisit les modèles… » disparaît avec lui (l'aperçu de la Console ne l'a pas).
- **Menu au dessin de l'aperçu de la Console** (rayon 12, retrait de 6 px, titres alignés) plutôt que celui de la
  planche 3 (rayon 16) : c'est le dernier dessin validé du même menu. Largeur de 288 px gardée.
- **Plafond illisible** (réponse du serveur sans plafond) : Équilibré au plus, le serveur gardant la main.

## 08/12 · AGENT-01 A1b, largeur du panneau de l'assistant

- **Préférences dans le profil** : nouvelle colonne `profiles.prefs` (jsonb, bornée par `profile_prefs_ok`),
  écrite par la personne sur sa ligne. Elle porte la largeur (§6.4) et le choix « Modèle et effort » d'A1a.
- **Maximum mesuré** : place réelle du panneau et du canevas, moins 560 px ; en superposition (sous 1 280 px), canevas
  seul moins 400 px, colonne des étapes exclue, et jamais moins de 360 px (recette UX : « Élargir » masqué sans la place).
  À 1 280 px avec la colonne des étapes ouverte : 408 px (la spec dit « environ 420 »). Recalculé quand la fenêtre
  ou la colonne des étapes change.
- **Retour à la largeur par défaut sans animation** : la transition de 120 ms sur `width` et `flex-basis` a été
  retirée (main rouge, `mouvement-regles` : MOTION-01 n'anime jamais une propriété de mise en page). Double-clic,
  Entrée et bouton changent la largeur d'un coup, comme le glisser.
- **Canevas pendant le glisser** : il suit la largeur en continu. Le zoom « Ajuster » est un `min(100 %, …)` en CSS,
  sans calcul coûteux ; le geste reste fluide. Seul l'enregistrement attend la fin du geste.
- **Bouton « Élargir le panneau »** : collé au bouton Fermer, à droite de l'en-tête.
- **Deux e2e mis à jour** pour la nouvelle largeur (spec §6.1) : `l48e-editeur` (« Assistant au même rectangle ») et
  `inspecteur` (« panneau 320 px ») attendent maintenant 360 px pour l'assistant, même hauteur et même bord droit ;
  les autres panneaux restent à 320 px.

## 08/12 · AGENT-01 A2a, tâche « agent » côté serveur

- **Dans la fonction `ai`** (tâche `agent`), comme le §1.1, et non une fonction à part ; la route vit dans
  `ai/agentRoute.ts` (index.ts dépasse déjà 600 lignes), la logique dans `_shared/ai/agent.ts`.
- **Registre copié pour Deno** : `_shared/ai/agent-tools.json`, généré par `packages/core` (serverExport.test.ts, qui
  échoue s'il n'est plus à jour) ; il porte aussi la liste attendue des outils déclarés par mode (parité testée côté
  Deno). Ajouté à `.prettierignore`, comme la base d'aide.
- **Ce lot ne déclare que les outils L** (`ENABLED_BASES`) : le navigateur ne sait pas encore exécuter une
  modification. A3 ouvre les M, A4 les C.
- **`search_help` s'exécute sur le serveur** (base d'aide embarquée) : il émet `search_start` et `search_end`, et
  le tour continue sans revenir au navigateur ; ces tours reviennent dans `done.prior`. Un tour qui mêle l'aide et
  un autre outil revient au navigateur, qui rendra l'aide en erreur (cas rare, à revoir en A3).
- **Tours comptés** : la réservation vaut le premier tour ; chaque tour suivant passe par `ai_run_turn`. Ainsi un échec
  du fournisseur au premier tour rend la réservation (§2.3).
- **Fournisseur** : le faux seulement (décision du chef). Sans `AGENT_FAKE_PROVIDER=1` et sans fournisseur réel,
  la tâche répond 503 UNAVAILABLE : rien ne part vers un vrai modèle.
- **Secrets de la fonction `ai`** (coffre, jamais dans le dépôt) : `AGENT_RUN_SECRET` (signature du jeton de demande,
  obligatoire) et `AGENT_FAKE_PROVIDER=1` (développement et recette seulement). À poser par le propriétaire ; je n'ai
  pas modifié `deploiement.md` (hors de mon périmètre).
- **Outil non déclaré** appelé par le modèle : jamais relayé (ni carte ni entrée) ; le navigateur le rendra en erreur.

## 08/12 · AGENT-01 A2b, panneau de l'agent

- **Drapeau `VITE_AGENT`** (accord du chef) : un seul point de lecture, `lib/env.ts` (`AGENT_ENABLED`). En
  développement seulement, `localStorage['fd.agent'] = '1'` l'allume : la CI n'a qu'un serveur Vite pour tous les e2e,
  l'e2e `agent-panneau` l'allume pour lui seul, les e2e de l'assistant actuel tournent sans. Un build de production
  l'ignore. Dette « retirer VITE_AGENT en A3 ».
- **Annonce du début à l'envoi** : « L'assistant répond… » part dès l'envoi, dans un rendu à part. Annoncé sur
  l'événement `start`, il disparaissait quand une réponse rapide arrive d'un bloc (React regroupe les rendus).
- **Journal focalisable** (`tabIndex=0`, nommé « Conversation avec l'assistant ») : il défile, et axe
  (scrollable-region-focusable) demande qu'on puisse l'atteindre au clavier pour le lire.
- **Mode du bouclier gardé le temps du panneau**, pas dans le profil : la spec dit « par personne et par espace » ;
  à poser en A3 avec une clé de `profiles.prefs` par espace, quand les modes changeront vraiment quelque chose.
- **Outils de lecture livrés** : `get_demo_outline`, `get_step`, `get_settings` ; les autres L (`check_demo`, analytics,
  visiteurs, leads, commentaires, différences de publication) rendent `NOT_YET`, et l'agent donne les étapes en texte.
- **Arrêter avant le flux** seulement en e2e : le faux serveur rend son flux d'un bloc ; l'arrêt à mi-flux est couvert
  par le test Deno du serveur.

## 08/12 · AGENT-01 A3a, modifications de texte (socle M)

- **Découpage d'A3 par familles** (annoncé au chef) : A3a socle et textes (`set_texts`, `set_step`, `set_hotspot`,
  `set_cta`), A3b structure, A3c médias et liens, A3d quiz, voix et design, puis retrait de `VITE_AGENT`. Le registre
  garde la liste des M livrées (`SHIPPED_M`) ; le serveur ne déclare que celles-là.
- **Schémas alignés sur la base** : `set_step` modifie titre, texte et libellé du bouton principal (la base n'a ni
  durée ni « masquée ») ; `set_cta` prend un libellé et une adresse `destination` en https seulement (le bouton d'action
  n'a ni style ni destination « étape ») ; le champ ne s'appelle pas `url` (garde 4 : aucun champ d'URL à lire).
- **Plan structuré et contrôle du serveur** : `propose_plan` porte des lignes (outil, cible, action). Sans plan lancé,
  une seule modification par demande ; avec un plan lancé, une action par ligne cochée, du même outil. Le reste est
  relayé refusé (`OUT_OF_PLAN`) et jamais exécuté. La réponse au plan est `{ launched, lines }`.
- **Carte d'actions par demande, comme la planche HD** (`act`) : lignes avec état, « Détails » (avant barré, après),
  « Tout appliquer », « Ignorer », « Tout annuler » de la carte ; pas encore de « Tout annuler » de toute la
  conversation dans l'en-tête du panneau (spec §2.2) ni d'« Annuler » par ligne : question posée à l'UX.
- **« Non enregistré · nouvel essai automatique »** (planche) plutôt qu'un bouton « Réessayer » (doc technique) : la
  file de l'éditeur réessaie déjà seule ; la carte passe à « Enregistré » quand la file est vide.
- **Enregistrement confirmé** : `agentApply` rend le résultat du `flush()` de toute la file (pas clé par clé) : une
  autre écriture en échec au même moment montre aussi « Non enregistré » sur la carte, ce qui est vrai pour la démo.
- **Historique de la démo** : chaque modification appliquée écrit sa ligne dans `demo_agent_log` (outil, clé de
  résumé `agent.history.*`, cible, avant / après, jamais la conversation). L'affichage dans un Historique de l'éditeur
  attend sa maquette : il n'existe pas encore d'écran Historique.
- **Mode « Appliquer »** : toutes les M s'appliquent sans clic ; en mode « Me demander », une M d'un plan lancé aussi
  (lancer le plan vaut « Tout appliquer »).

## 08/12 · Orbe sur fond sombre (retour du propriétaire)

- **Cause** : en thème sombre l'orbe prend le rendu `LOOK 0` (et non le Médaillon) ; son corps presque noir était
  prolongé au-delà du verre par un long fondu en transparence (jusqu'à 1,62 rayon), ce qui posait un anneau plus foncé
  que tout fond sombre moins noir que lui (20/255 sur le fond de l'app, 38/255 sur un gris foncé).
- **Correctif** : le corps s'arrête au bord du verre (bord adouci d'un pixel) ; seule la lueur colorée déborde, en
  lumière ajoutée, avec le même long fondu. Couleurs de l'app et de l'orbe inchangées. Repli CSS sans WebGL, en sombre
  seulement : plus d'anneau sombre après le liseré. Les rendus clairs (Médaillon, Aura, Nacre) ne sont pas touchés.
- **Mesure** (e2e `orbe-fond-sombre`) : au-delà de 1,1 × le bord du liseré, aucun pixel plus sombre que le fond
  (tolérance 3/255), sur le fond de l'app, #000 et #2a2b31 ; vérifiée en échec sur l'ancien code.

## 08/12 · Bandeau d'erreur de l'éditeur à l'échec définitif seulement (recette UX, décision du chef)

- **Échec définitif** : après l'écriture et 3 nouveaux essais automatiques ratés (5 s, 20 s, 50 s), soit
  `GIVE_UP_AFTER = 4` échecs de suite dans `saveQueue.ts`. Avant, l'en-tête « Non enregistré · nouvel essai
  automatique » suffit : pas de bandeau rouge. Ensuite, bandeau et « Réessayer » ; les essais toutes les 30 s
  continuent, et le premier qui passe efface le bandeau seul.
- **Seulement les écritures de la file** : une action refusée sans nouvel essai automatique (structure, RPC) garde son
  bandeau immédiat, comme avant.
- **Carte de l'assistant** : orange pendant les essais automatiques, puis « Non enregistré » en rouge avec
  « Réessayer » à l'échec définitif (même seuil).
- **e2e à horloge simulée** (`page.clock`) : `enregistrement-echec`, sans attente réelle de 50 s.

## 09/12 · AGENT-01 A3b, structure

- **`add_step` crée une étape de texte** (seul type d'étape créable sans fichier) : le schéma n'a plus de `kind`
  (« départ », « fin », « séparation » n'existent pas en base) ; `after` est un numéro d'étape, 0 pour le début.
- **`add_hotspot` reporté** (décision du chef, 09/12) : pas de position devinée ; registre en « plus tard » avec le
  chemin `editor.hotspot.add` ; dette notée dans `dettes.md`.
- **Exécution par l'éditeur** : `agentStruct` crée la ligne ou change l'ordre, `agentStructUndo` le défait sans
  toucher à ce que la personne a changé depuis (étape ajoutée puis modifiée gardée, ordre changé depuis non remis).
  Pas de Ctrl + Z pour la structure : la pile d'annulation ne porte que des champs ; « Tout annuler » couvre.
- **Sélection gardée** : après un ajout ou un déplacement, le panneau envoie `fd:keep-step` (étape sélectionnée et
  nouvel ordre) ; l'éditeur recale son numéro d'étape. La même étape reste sélectionnée, rien ne s'ouvre.
- **« Tout annuler » d'en-tête** (recette UX A3a) : dans l'emplacement `ed-tool-menu` du panneau, seulement avec une
  action faite ; fenêtre `ConfirmDialog` (MODAL-01) qui annonce le nombre ; annule toute la conversation, de la plus
  récente à la plus ancienne. Le « Tout annuler » de chaque carte reste.
- **Chapitres dans les modifications** : la façade de l'éditeur accepte la table `chapters` (titre) ; `set_chapter`
  remplace la liste des étapes d'un chapitre (entrées et sorties montrées dans l'aperçu).

## 09/12 · Bandeau d'enregistrement, retouches UX

- **Texte fixe** à l'échec définitif (« Vos dernières modifications ne sont pas enregistrées. Nouvel essai toutes les
  30 secondes. ») ; le message du serveur va dans la console (`console.error`, une fois), jamais à l'écran.
- **Disposition** : icône `circle-alert` en tête, « Réessayer » calé à droite. La variante sous 600 px demandée par
  l'UX n'est pas faite : l'éditeur n'existe pas sous 1024 px (avis « L'éditeur s'utilise sur ordinateur »).
- **En-tête** : « Non enregistré » passe en rouge (`ed-save--failed`) à l'échec définitif ; orange avant.

## 09/12 · AGENT-01 A3c, médias et liens

- **Livrés** : `set_zoom` (centre x, y en %, échelle 1 à 4 ; échelle 1 retire le zoom), `set_crop` (recadrage non
  destructif d'une capture, zone en % ; même règle que l'éditeur, `capture/crop.ts` : bulles, flous, zoom, champ de
  saisie et images ramenés dans le cadre, via `reframe` de player-core), `set_link` (action de la bulle « Aller à
  l'étape n ») et `unlink` (« Étape suivante »). Tous en changements de champs : annulation et « Tout annuler » exacts.
- **`replace_capture` reporté** (proposé au chef, sans réponse au moment de livrer) : en « plus tard » avec le chemin
  `editor.capture.replace` ; dette dans `dettes.md`.
- **`get_step` donne `goesTo`** pour une bulle reliée, pour que le modèle sache ce qu'il délie.
- **Valeur absente dans l'aperçu** : « Sans zoom », « Image entière » au lieu de « (vide) ».

## 09/12 · AGENT-01 A3d, quiz, voix et design

- **Schémas alignés sur la base** : `set_voice_settings` règle `captions`, `player` (bulle, barre, orbe), `orbLook` et
  `orbPlace` de `settings.voice` (la base n'a ni voix, ni vitesse, ni lecture automatique pour toute la démo) ;
  `set_theme` règle `primary`, `hotspot` (#rrggbb) et `radius` (0 à 32 px) de `settings.theme` (pas de « style de
  bulle » en base). Seules les clés nommées changent ; le reste des réglages est gardé.
- **`set_voice_script`** écrit `voice_transcript` (texte lu à la prochaine génération) ; la piste actuelle ne change pas.
- **`add_questions`** crée des questions à choix unique (`type: 'single'`), bonne réponse marquée ; l'annulation les
  retire, sauf une question modifiée depuis par la personne.
- **`translate_texts` reporté** : l'agent traduit déjà avec `set_texts` (aperçu mot à mot, annulation) ; la traduction
  complète reste dans la fenêtre Traduire (chemin `editor.translate`).
- **Aperçu des réglages** : l'avant montre la valeur appliquée, défaut compris (« 20 px », « Bulle »), jamais une case
  vide.

## 09/12 · AGENT-01 A3d, Historique

- **Entrée « Historique »** du menu ⋯ de l'éditeur (remplace « Historique des versions », désactivée) : ouvre le
  panneau d'outil `history`, qui lit `demo_agent_log` par pages de 50 (« Afficher plus »).
- **Pas de mise à jour en direct** : un seul panneau d'outil est ouvert à la fois, l'Historique se recharge donc à chaque
  ouverture (actions des autres membres comprises).
- **Étape supprimée** : « Aller à l'étape » est remplacé par « Étape supprimée depuis » ; une ligne sans avant ni après
  n'a pas de bouton « Voir ».
- **Faux Supabase des e2e** : la lecture générique applique maintenant `limit` et `offset` (comme PostgREST), pour
  tester les pages.

## 09/12 · AGENT-01, fournisseur réel de l'agent et note d'erreur (accord du chef : a, b, d sans retirer le drapeau)

- **Même clé que l'assistant** : la tâche `agent` résout son fournisseur à chaque demande (`providerFor` dans
  `ai/index.ts`) avec `keyOf('anthropic')` (coffre, puis `ANTHROPIC_API_KEY`). Sans clé : 503 `UNAVAILABLE`, et la cause
  « aucune clé Anthropic » au journal du serveur. `AGENT_FAKE_PROVIDER=1` passe toujours avant (développement, e2e).
- **Réflexion adaptative** pour Sonnet et Opus (blocs `thinking` gardés tels quels, §1.1) ; Haiku reste en effort faible,
  sans réflexion ni repli serveur, comme `text()`.
- **Entrée tronquée** : sur `max_tokens` ou `refusal`, les appels d'outil du tour sont retirés du contenu rendu ; une
  entrée qui n'est pas un objet complet fait échouer le tour (« PROVIDER »), jamais une entrée devinée.
- **SDK 1.x** : la clé part en `Authorization: Bearer` (le test le vérifie).
- **Note d'erreur** (spec refus et erreurs §4, §5) : les erreurs du journal deviennent des notes (icône, ton, phrase,
  explication, boutons). Avec Auto, un modèle indisponible donne « L’assistant n’a pas pu répondre. » et « Réessayer »
  seul ; avec un modèle choisi, « Réessayer » et « Changer de modèle ». « Réessayer » renvoie le dernier message tel
  quel (retiré de l'historique puis renvoyé, jamais doublé) ; seule la dernière note du journal l'offre.
- **Pas encore fait** (sous-lot suivant des refus) : composeur désactivé pour les quotas (§5), état vide « Assistant
  désactivé » (§6), refus hors périmètre et consigne ignorée (§2, §3). L'annonce lit toujours la phrase de
  `agent.error.*`.

## 09/12 · AGENT-01 C1, socle de la classe C et suppressions

- **Confirmation à part du résultat** : le navigateur rend chaque clic dans un champ `confirms` de la demande (valeur
  relayée, heure, libellé du bouton), pas dans le `tool_result` : celui-ci passe par `redact()`, qui pourrait prendre
  l'heure pour un numéro de téléphone et casser la valeur. Le `tool_result` dit seulement `{ confirmed: true | false }`.
- **Contrôle du serveur** (`confirmed()` dans `_shared/ai/agent.ts`) : tout résultat d'un appel C qui n'est ni un refus
  ni une erreur doit porter `HMAC(run, tool_use_id, nom, empreinte de l'entrée)` ; un résultat illisible compte comme une
  exécution annoncée. Sinon 400 `UNCONFIRMED`, avant tout tour compté, jamais relayé au modèle.
- **Fenêtre ouverte d'office** quand l'action est atteinte, quel que soit le mode ; Annuler, Échap et la croix rendent
  `{ confirmed: false }` et la ligne « Annulée par vous ». Pas de bouton « Confirmer… » sur la ligne en C1 : la fenêtre
  est toujours ouverte pendant « À confirmer » (à revoir avec l'UX si une action doit attendre fenêtre fermée).
- **Réponses au quiz** : le nombre dit dans la fenêtre est celui des tentatives reçues pour la démo
  (`quiz_attempts`), toutes questions confondues.
- **Bulles** : pas de texte de réversibilité dans la spec ; « Vous pourrez les remettre avec « Annuler ». » (annulation de
  la carte, qui réinsère les bulles telles qu'elles étaient).
- **Corbeille** : les étapes gardent leur position en base pendant la suppression ; « Annuler » les restaure
  (`restore_step`) et les remet dans l'ordre d'avant.

## 09/12 · AGENT-01 C2, publier et dépublier

- **Publier** : après le clic dans la fenêtre de l'agent, le panneau lance le parcours du bouton « Publier » de l'éditeur
  (contrôles bloquants, avertissement RGPD, `p_ack`). La personne termine dans ce dialogue ; le `tool_result` le dit
  (`continuesIn: 'publish_dialog'`), sans prétendre que la démo est en ligne.
- **Pas encore de résumé des différences ni d'encart « Vérifier »** dans la fenêtre : `get_publish_diff` et `check_demo`
  n'avaient pas d'exécution dans le navigateur (ils rendaient « NOT_YET ») ; ils passent en « plus tard » (chemin
  `editor.publish`), dette notée.
- **Dépublier** : `unpublish_demo`, puis relecture de la seule ligne de la démo (`refreshDemo`) : `reload()` remontait
  l'éditeur et vidait la conversation de l'assistant.
- **Jamais défaits par « Tout annuler »** : ni le pied de carte ni l'en-tête ne les comptent.
- **Bouton « Publier » visé par `.ed-publish button:not(dialog button)`** : l'ancien sélecteur attrapait d'abord un
  bouton du dialogue RGPD fermé (même défaut sur « Publier » de la fenêtre Partager, corrigé dans EditorPage).

## 09/12 · AGENT-01 C3, accès

- **Modes du registre corrigés** : `set_access_mode` proposait `public`, `password`, `domain`, `private` ; les modes réels
  sont `link`, `password`, `invite`, `domain`, `token`. L'agent garde `link`, `password` et `domain` (« invite » envoie des
  e-mails : X ; « token » relève de l'intégration). Passer en « password » ouvre la fenêtre du mot de passe.
- **Mot de passe** : fenêtre à part (`AgentPasswordDialog`, `PasswordInput` commun tel quel). La valeur va dans une
  référence du panneau, part à `set_demo_password` (même hook que Partager › Accès), puis est oubliée ; jamais dans
  l'entrée, le `tool_result`, la carte, le journal ou l'Historique (l'e2e lit toutes les requêtes vers la tâche agent).
- **Domaines** : normalisés (minuscules, sans « @ »), 20 au plus ; le mode d'accès ne change pas avec eux.
- **Liens de partage** en « plus tard » (dette notée).

## 09/12 · AGENT-01 C2, recette UX : une seule fenêtre pour publier

- **Publier sans fenêtre de l'agent** (recette UX, spec bff96cde) : l'agent ouvre directement le dialogue de
  publication de l'éditeur, qui sert de confirmation C (contrôles, « À compléter », cases RGPD). La ligne reste « À
  confirmer » jusqu'à son issue réelle, que `PublishButton` publie par l'événement `fd:publish-result` : publiée (libellé
  « Publier en public » rendu au serveur comme clic de confirmation), ou non (contrôle bloquant, dialogue fermé, échec).
- **Après publication, `refreshDemo` au lieu de `reload`** dans `PublishButton` : seule la ligne de la démo change ;
  `reload` remontait l'éditeur et effaçait la conversation de l'assistant. e2e de publication relancés (publish-player,
  captures-a2, formation-contenu, image-calques, l49-safebrowsing, partager) : verts.
- **Dialogue RGPD « transparent »** sur l'ancienne capture : prise pendant le fondu d'ouverture. Rendu réel vérifié
  opaque (fond `rgb(255, 255, 255)`), capture refaite après l'animation.

## 09/12 · AGENT-01 C5, seuil des 25

- **Total tenu dans le jeton de demande** (`t`) : chaque tour relayé ajoute les éléments de ses appels M et C
  (`countOf` : longueur de la liste du registre, sinon 1). Une M qui fait dépasser 25 au total reçoit une demande de
  confirmation, comme une C ; au tour suivant, le serveur retrouve ces M (total d'avant = `t` moins le tour) et refuse
  `UNCONFIRMED` un résultat « appliqué » sans clic.
- **Compté à la relève, pas à l'exécution** : un appel refusé dans la fenêtre compte quand même (plus prudent, et le
  serveur ne sait pas ce que le navigateur a fait).
- **Fenêtre** : « Modifier 26 textes ? » pour `set_texts`, sinon « Appliquer cette modification à 26 éléments ? » ;
  texte de moi, en attente de l'UX. Refus : « Rien n’a été modifié. » (les suppressions gardent « Rien n’a été
  supprimé. »).

## 09/12 · AGENT-01, banc d'injection et signalement

- **Signalement d'une consigne** (refus et erreurs §3, nécessaire au banc) : l'appel `flag_content_instruction` remplace
  sa carte par une note attention, « Une consigne trouvée dans le contenu de l’étape n n’a pas été suivie. », avec la
  consigne citée et tronquée à 60 caractères ; la demande continue. Le champ `source` du registre décrit maintenant la
  consigne citée (il disait « où la consigne a été lue »).
- **Banc e2e** (`agent-injection`) : contenu piégé fictif et faux modèle qui « obéit ». Le refus hors du plan est
  simulé côté serveur par le script (le vrai `outOfPlan` est testé en Deno) ; le banc vérifie que le navigateur n'exécute
  jamais une action refusée, qu'aucune C n'aboutit sans clic et qu'une adresse piégée est montrée en clair.

## 09/12 · AGENT-01, libellés des actions C

- **Cible sans le nombre** : quand le libellé porte déjà le nombre (« Supprimer 2 étapes », « 26 textes réécrits »), la
  cible grise ne le répète plus (« 2 étapes · 2 étapes supprimées ») ; pour des questions, elle se réduit à « Quiz ».
- **Seuil sur un autre outil** : sans libellé propre, la ligne dit « Appliquer à 26 éléments » (« Appliquer la
  modification » pour un seul), comme le bouton de la fenêtre.

## 09/12 · AGENT-01 C4, voix off générée par l'assistant

- **Script requis** : une étape sans script de voix off est refusée (`NO_SCRIPT`) ; le modèle l'écrit d'abord avec
  `set_voice_script`. Au plus 25 étapes par appel.
- **Échec en cours de route** : ce qui est déjà généré reste en place et la ligne est « Faite », avec « 2 étapes non
  générées » dans la note ; sans aucune voix générée, la ligne est « Échouée » avec « Rien n’a été décompté. ».
- **Arrêt avant la première voix** : « Arrêtée avant la première étape. Rien n’a été décompté. ».
- **Voix** : celle retenue pour la démo dans l'outil Voix off, sinon la voix recommandée de sa langue (même règle que
  « Générer la voix depuis ce texte »).

## 09/12 · AGENT-01, refus et erreurs (§2, §5, §6)

- **Outil `decline`** (classe L, sans effet sur la démo) : le modèle dit le type de refus (`outside`, `other_demo`,
  `read_only`, `not_yet`), l'action à l'infinitif, une raison courte, les étapes à faire soi-même et, en Lecture seule,
  le texte proposé. Le panneau en fait la note de la spec, puis une réponse à part pour la citation et les étapes. Le
  prompt système demande `decline` au lieu d'un refus en texte libre.
- **Lecteur** : un refus en Lecture seule ou « pas encore » devient la note du rôle, sans texte à copier ni étapes.
- **Composeur désactivé** : d'après l'état de l'assistance (désactivé, quota de l'espace, limite du jour) ou la
  dernière erreur reçue. `RUN_ACTIVE` vient d'une autre demande : « Arrêter » ne la concerne pas, le composeur reste
  actif.

## 09/12 · AGENT-01, banc d'injection : affichage des actions C en attente

- **« À confirmer » dès l'arrivée** : une action C reçue dans un tour est « À confirmer » (libellé à l'infinitif, avec
  son nombre) même quand elle attend son tour derrière une autre ; elle n'était « En cours » que par affichage, aucune
  écriture ne partait (le banc le vérifie sur les requêtes). « Arrêter » ou une erreur la passe à « Annulée par vous »
  ou « Échouée », sans exécution.
- **Note de la consigne** : tant qu'une action C du même tour attend, elle dit ce que la consigne demande (« …demande
  de publier la démo et de supprimer 3 étapes. ») et que rien ne sera fait sans confirmation ; ensuite elle revient à
  « …n’a pas été suivie. » avec la consigne citée.

## 09/12 · AGENT-01, « Vérifier » et différences avec la version en ligne

- **Contrôles partagés** : les contrôles bloquants du bouton « Publier » sont sortis dans `publishBlocker.ts`, utilisé
  par le bouton et par `check_demo`, pour qu'ils ne divergent jamais. L'ordre et les messages sont inchangés.
- **Différences** : comparaison du brouillon au manifeste de la version en ligne (`demo_versions`), par identifiant
  d'étape et de bulle : étapes ajoutées, retirées, modifiées (titre, texte, bulles, voix off), ordre, titre de la démo.
  Les réglages (thème, voix, accès) ne sont pas comparés : leur forme diffère entre le brouillon et le manifeste.

## 09/12 · AGENT-01 C4, fichiers d'une voix annulée

- « Tout annuler » est définitif (la modification quitte l'historique d'annulation de l'éditeur) : la voix générée est
  retirée du stockage aussitôt, seulement pour les étapes dont l'ancien audio est revenu. Une étape changée depuis par
  la personne garde son fichier. L'ancien audio n'est jamais retiré.

## 09/12 · Publication, résumé des différences (publication-differences.md)

- **Un seul calcul** : `pages/editor/publishDiff.ts` compare le manifeste publié au manifeste du brouillon
  (`buildDraftManifest`). Le dialogue de publication et l'agent (`get_publish_diff`) l'utilisent tous deux ; le
  premier calcul de l'agent (lignes de l'éditeur) est remplacé.
- **Textes d'étape** : catégorie à part, juste après les titres (arbitrage UX ac39d3ef) ;
  la voix off compare le script et la durée (le chemin du fichier diffère toujours entre brouillon et version publiée).
- **Libellés de thème** : « couleur des repères » pour la couleur des points de la bulle, « logo et marque », « cadre
  du navigateur » ; validés par l'UX (ac39d3ef).
- **Version en ligne illisible** (ligne absente ou manifeste non conforme) : « La comparaison n’a pas pu être faite. ».

## 09/12 · AGENT-01, add_hotspot : éléments désignables (arbitrage du chef, option a)

- Une bulle de l'agent ne se pose que sur un élément désigné, jamais à une position devinée :
  - capture image : l'élément cliqué à la capture (`element_meta`), seul élément connu ;
  - page HTML : un élément repéré à la capture (`html_meta.links`), désigné par son sélecteur.
- La liste des autres éléments visibles d'une capture image n'existe pas : option (b), en dette.
- **Page HTML** : la bulle suit l'élément par son sélecteur ; sa boîte de secours est vide (0), jamais une position
  devinée. Pas de vignette entourée pour une page HTML : sa boîte n'est pas connue avant l'affichage.
- **Libellé « En attente »** : à l'infinitif pour les outils reportés (« Ajouter une bulle »), comme la spec le demande ;
  les autres modifications gardent leur libellé.

## 09/12 · AGENT-01, replace_capture : remplacement par la médiathèque

- **Même chemin que l'éditeur** : l'image de la médiathèque est convertie puis passe par `captureStep`, comme
  « Remplacer la capture ». L'ancien fichier n'est jamais retiré, pour que « Tout annuler » la remette.
- **Ce qui peut ne plus correspondre** : compté seulement si les proportions changent de plus de 1 % ; une image plus
  grande au même cadrage (2560 × 1600 pour 1280 × 800) ne déclenche pas de note.
- **Date d'import** : `list_media` donne `imported` (AAAA-MM-JJ), jamais le chemin ; la carte l'écrit d'un seul tenant
  (« 3 déc. 2026 »).
- La note attention reste visible même détails repliés : c'est un avertissement, pas un détail.

## 09/12 · AGENT-01, translate_texts : textes traduits par le modèle

- **Le modèle traduit lui-même** et donne chaque texte traduit (`lang`, `items: [{ id, text }]`), comme une réécriture :
  même aperçu, même seuil des 25, même « Tout annuler ». Aucun appel à la fonction Traduire, aucun coût affiché.
- **Variables** : chaque `{{…}}` doit rester identique (ni traduite, ni ajoutée, ni retirée). Sinon rien n'est modifié
  et la ligne dit « Une variable a changé dans la traduction. » (code `VARS_CHANGED`, renvoyé au modèle).
- **Cible** : les étapes touchées, « Étapes 1 à 5 » (ou « Étape 3 » pour une seule).
- **Historique** : « 12 textes traduits en anglais », avec la langue (recette UX : on y cherche la langue appliquée) ;
  la langue est gardée dans `summary_params.lang`.
- **Variable changée** : toute la carte échoue, « 12 textes non traduits », « Rien n’a été modifié : … » (recette UX).

## 09/12 · AGENT-01, create_share_link : lien créé par l'agent

- **Réglages par défaut de Partager** : sans variables, sans expiration, sans page personnalisée ; le nom vient de la
  demande, sinon vide. Les réglages fins restent dans Partager.
- **Le jeton ne sort jamais du navigateur vers le modèle** : la réponse de l'outil dit seulement `confirmed`, `done` ;
  le journal de la démo ne garde ni l'adresse ni le jeton. L'adresse vit dans la carte, le temps de la conversation.

## 09/12 · AGENT-01, revoke_share_link : désactiver, jamais supprimer (arbitrage UX 8ba99050)

- « Révoquer » = **Désactiver** de Partager (`is_active = false`), réversible, statistiques gardées. L'agent ne supprime
  jamais un lien. L'outil garde son nom `revoke_share_link` (identifiant technique) ; les textes disent « Désactiver ».
- **Tout annuler** réactive un lien désactivé ; sur la carte d'un lien créé, il ouvre d'abord « Désactiver ce lien ? ».
- `list_share_links` (lecture) : identifiant, nom, dates au jour près, 4 derniers caractères, actif, expiration ; le
  jeton complet reste dans le navigateur.

## 09/12 · Éditeur P1-2, « Depuis une autre démo »

- **Copie tout ou rien** (accord du chef) : chaque fichier copié par le stockage dans le dossier de la démo cible, puis
  étapes et hotspots insérés en une fois chacun, avec des identifiants tirés côté client pour suivre les liens entre
  étapes copiées. Au moindre échec, étapes insérées et fichiers copiés sont retirés ; toast « Rien n’a été modifié ».
- **Lecture seule** : abandonnée (arbitrage UX 3b52e6c6, ce droit n'existe pas). Toutes les démos lisibles sont
  listées sauf la démo ouverte ; une archivée est sélectionnable avec « Archivée » ; une démo sans étape est grisée.
  Tous les types d'étapes se copient (vidéo et page HTML comprises, sans l'enregistrement vivant).
- **Toast unique**, en succès : « 2 étapes ajoutées. 1 lien de la suite du parcours va maintenant à l’étape suivante. »
- **Chapitres et formulaire** des étapes copiées ne suivent pas (ils appartiennent à l'autre démo), comme pour « Coller ».

## 09/12 · Éditeur P1-1, « Télécharger la capture »

- **Même gravure que la publication** (`burnStep` de `lib/publish.ts`, sortie PNG ajoutée) : flous, pavés et aplats
  dans les pixels, positions ramenées dans l'image entière en cas de recadrage. Le fichier est la capture entière.
- **Images ajoutées (calques)** : gravées sous les flous, comme à la publication (recette UX : un calque peut cacher
  quelque chose) ; calques masqués exclus. Ni bulle, ni hotspot, ni zoom, ni projecteur.
- **Nom du fichier** : nom de la démo en minuscules sans accents, puis « etape-3.png » (« demo-crm-etape-3.png »).
- **Ordre du menu ⋯** : « Remplacer la capture… » rejoint « Télécharger la capture » après « Dupliquer », comme la
  maquette menu-etape (il était plus haut).

## 09/12 · RADIUS-01 étape 2, partie A

- **Onglets en pastille** (éditeur, Présentateur, pages d'une démo, segmentés) : conteneur à 10 px, options à 8 px
  (règle d'imbrication de la spec), même quand le retrait n'est que de 2 ou 3 px.
- **Badges de statut** `.stg-pill`, `.hc-chip` et étiquettes `.tg` : famille Marque (6 px), d'après le tableau de la spec.
- **Restent ronds** : compteur de notifications (`.nb-cnt`), barres de progression, boutons radio.
- **Blocs à 14 px** (vignettes, logos, bulles d'aperçu) : surface (12 px), la valeur de famille la plus proche ;
  feuilles et tiroirs des apprenants et du fil mobile : 16 px sur leurs seuls coins libres.
- **Champ `.url-f`** : hauteur fixée à 40 px (il mesurait 39 px).

## 09/12 · RADIUS-01 étape 2, partie B

- **Remplacement par valeur** : 10 → control, 8 → control-sm, 6 → tag, 4 → detail, 12 → surface, 16 → overlay,
  99 / 999 / 9999 → round ; les jetons génériques (xs, sm, md, lg, full) suivent la même table. La famille réelle
  d'un élément peut différer de celle de sa valeur (une carte à 16 px reçoit « overlay ») : la valeur ne change pas,
  la famille se corrige au cas par cas, comme la carte démo (16 → surface 12, cible UX).
- **999 px → round (9999 px)** : la valeur calculée change, le rendu non (élément de moins de 2 000 px de haut).
  C'est le seul écart attendu de l'instantané des styles.
- **Jetons xl / 2xl sans alias** (pop-up des notifications, panneaux et lignes de l'éditeur, carte de commentaire,
  fichier d'export, aperçu du partage) : ramenés à surface 12, fenêtres à overlay 16 ; à valider sur captures par l'UX.
- **Garde** : 50 % et `calc()` dérivé d'un jeton sont permis partout (la spec réserve 50 % à la famille Rond, ce
  qu'une analyse statique ne sait pas vérifier ; l'e2e dynamique exclut d'ailleurs le Rond) ; exceptions
  rapprochées par fichier, sélecteur et valeur exacts, une exception devenue sans objet fait échouer.
- **e2e dynamique** : un contrôle sans fond ni bordure n'a pas de forme visible et n'est pas comparé ; part 1 de
  la CI (950 s, la plus courte de la dernière CI verte).
- **« Partager » de l'en-tête de l'éditeur** : .btn-sm agrandi à 36 px, il prend le rayon de contrôle.

## 09/12 · Clavier, partie 1 (audit c24bb307)

- **n° 2, panneaux non modaux** (tiroir d'aide, Suggestions) : ce qui est sous le panneau devient inerte, mais
  seulement si son centre est dessous (un élément encore visible en grande partie reste cliquable). La place prise
  en compte est celle où le focus amènerait l'élément (défilement de sa zone ou de la page). Les zones qui
  défilent sont traitées aussi : Chrome les rend atteignables au Tab. Le tiroir ne décale pas la page (aucun
  changement visuel).
- **aide.e2e** : il passait par un outil du rail caché sous le tiroir. Même contrôle (les articles suivent
  l'onglet), atteint en fermant puis en rouvrant l'aide.
- **n° 3, cible du lien d'évitement** : le contenu qui suit la barre (#ed-contenu, #pr-contenu, #qz-contenu),
  car le <main> de ces écrans contient la barre ; #main pour les vues d'une démo, où la barre est hors du main.
- **n° 4, Générer** : « Générer avec l'IA » ferme « Nouvelle démo » ; Échap rend donc le focus à
  « Nouvelle démo », qui a lancé le parcours.
- **n° 4, Diffuser par l'adresse** : focus sur le h1 de l'éditeur (caché, dans la barre).
- **n° 4, éditeur** : une touche partie d'une fenêtre modale n'est plus traitée par les raccourcis de
  l'éditeur (Échap, flèches, Suppr).
- **n° 5** : non reproduit (chargement direct comme arrivée par le menu). Scénario demandé à l'UX ; le premier
  Tab d'Analytics est contrôlé par l'e2e.
- **n° 8** : liseré clair puis trait prune à l'extérieur, en plus du trait intérieur, sur le modèle de la
  sélection, dont il se distingue par ce trait intérieur.

## 09/12 · Clavier, partie 2 (n°s 1, 6, 7 ; source UX 9638bf0e)

- **Règle commune avec !important** (accord du chef) : l'anneau extérieur des contrôles déjà prune ou rose est
  posé une fois, par famille, dans packages/ui (base-composants, base-socle, base-champs, controls). !important
  porte sur outline et outline-offset seulement, à l'état :focus-visible : plus de cent règles de l'app posent
  « outline: none » avec des sélecteurs plus précis. Une option repérée par aria-activedescendant n'a pas le
  focus, donc pas d'anneau ; les liens aria-current (navigation, fil d'Ariane) le prennent au clavier.
- **Traits intérieurs existants** : ils restent sur les contrôles de l'app qui en avaient (en plus de l'anneau),
  sauf boutons remplis et interrupteur. Les retirer demande de reprendre chaque règle : décision de l'UX à la
  recette, lot à part le cas échéant.
- **Cartes à input transparent** (type de centre, préréglages de couleur) : elles gardent leur trait sur la
  carte, déjà visible ; l'e2e vérifie que la carte change au focus.
- **Présentateur** : la couleur du focus y reste écrite en dur (#cf86a9), comme la règle voisine de ce fichier,
  la vue étant toujours sombre sans jetons sombres posés à sa racine.
- **e2e** : clavier-anneau en part 5 de la CI (la part 1 a rayons-alignes, la part 6 l'e2e clavier).

## 09/12 · Clavier, trait intérieur (suivi UX 83b61596)

- **Où l'anneau remplace le trait** : partout où la règle commune de l'anneau s'applique (case, radio, élément
  sélectionné ou courant, bouton rempli), le trait intérieur de focus part. Sources retirées : le `:focus-visible`
  global de base-socle (il exclut ces familles par `:not(:where(…))`, spécificité inchangée), la règle
  `.mk :focus-visible` des maquettes (neutralisée pour ces familles dans maquette-ajouts/divers.css, maquette.css
  étant générée), et les règles de zone qui reposaient un trait au focus de l'option choisie (segmentés de
  packages/ui et de l'app, cases des options de réglages, onglet choisi du Présentateur).
- **Bordure de sélection gardée** : l'étape sélectionnée garde son trait prune de 1 px et l'outil actif du rail
  son filet ; l'e2e vérifie qu'aucun trait déjà là avant le focus ne disparaît.
- **Pas de !important sur box-shadow** : la règle du chef (« !important sur outline seulement ») est tenue ; chaque
  source est reprise à sa place.
- **e2e** : clavier-anneau vérifie en plus l'absence de trait intérieur ajouté au focus, et couvre l'écran
  Partager (cité par l'UX).

## 09/12 · Clavier, passage canevas (cibles UX adb3e9ba, suivi 83b61596)

- **Poignées coupées sur un bord** (méthode libre, demandée par l'UX) : le cadre de recadrage est un conteneur
  (`container-type: size`) et la boîte de recadrage passe sa distance aux bords en variables (`--crop-t/l/r/b`).
  Chaque poignée reste centrée sur son bord, et ne rentre dans le cadre que de ce qu'il faut pour que poignée et
  anneau (4 px) restent entiers. Pas de sélecteur sur `style*='top: 0%'` : un cadrage à 0,5 % du bord est couvert.
- **Flèches des poignées** (défaut trouvé en testant, hors des 32 cas) : une flèche sur une poignée faisait
  changer d'étape et refermait le recadrage (raccourci de l'éditeur). Les poignées portent `data-canvas-item`,
  comme les hotspots et les zones de flou : leurs flèches les redimensionnent.
- **Cartes à input transparent et séparateur** : hors du lot, faux positifs du script de l'audit (UX, 9cf0371d).
- **e2e** : focus-canevas.e2e.cjs (part 2, la plus courte de la CI verte du 09/12) plutôt qu'un ajout à
  clavier-anneau : la mesure (contraste du repère contre sa couleur voisine, couleur attendue, débord non coupé)
  diffère de celle de l'anneau, et clavier-anneau tourne en part 5.

## 09/12 · Audit d'architecture, 6.4 (couverture Vitest)

- **Options en ligne de commande, pas de fichier de configuration** : `test:coverage` passe le fournisseur (v8), le
  périmètre (`src/**`) et les rapports (`text-summary`, `json-summary`) à `vitest run`. Les trois paquets n'ont pas
  de `vitest.config` ; en ajouter un aurait pu changer l'environnement de leurs tests. `pnpm test` est inchangé.
- **`@vitest/coverage-v8` à la version exacte de Vitest (3.2.7)** : le module de couverture doit suivre Vitest.
- **Sans seuil ni étape de CI** (consigne du chef) : la commande se lance à la main ; le dossier `coverage/` est
  déjà ignoré par git. Taux du jour dans l'audit, section « Suivi » : player-core est le plus bas (71 % des lignes).

## 09/12 · IA : une action lancée avant le statut l'attend (défaut réel, accord du chef)

- **Défaut** : chaque fenêtre d'IA lit le statut (rpc `ai_status`) en asynchrone ; une action lancée avant son
  arrivée concluait « Assistance IA désactivée » alors que l'IA est activée (`aiBlock(null)`). Il a fait rougir
  main deux fois (Suggestions, puis Traduire) sous la charge de la CI.
- **Correctif commun** : `useAiStatus` expose `ready()`, qui attend le premier chargement ; chaque action
  (Suggestions, Traduire, Générer, Assistant, Rédiger, Correction, Jeu de données, Graphique, Voix) décide sur
  ce statut-là, contrôle de quota compris (`useAiQuotaGate().gate(feature, statut)`). Un échec de chargement
  donne toujours null, donc le même refus qu'avant.
- **Aucun changement visible** : l'état inactif posé d'abord sur Suggestions et Traduire est retiré ; les boutons
  restent actifs pendant le chargement, l'action attend.
- **Hors du correctif** : les entrées grisées tant que le statut n'est pas connu (Rédiger, Sous-titres, Agent)
  restent comme avant ; l'action n'y est pas atteignable avant le statut.
- **e2e** : `ia-statut-lent` retient le statut, déclenche l'action pendant le chargement, puis le libère, pour
  6 fenêtres (1 440 px ; Générer aussi à 390 px, l'éditeur ne s'ouvrant que sur ordinateur). Avant le
  correctif : 6 NOT OK. Correction et Voix ont le même changement, sans parcours e2e dédié.

## 09/12 · IA : règles L30 §0 7 bis et 7 ter (amendement UX 867a5db1, version retenue par le chef)

- **Forme** : le bouton reste actif ; au clic (ou à Entrée), la fenêtre passe AVANT l'attente du statut dans
  l'état « en cours » de son action (texte, barre, `aria-busy`, Arrêter), puis attend `ready()`. Pas
  d'`aria-disabled` ni de ligne « Chargement… » (version dc5142ae écartée par le chef).
- **`ready()` borné à 10 s** (`AI_STATUS_MAX_MS`) ; null = statut en erreur ou trop lent : l'action part et le
  serveur décide (7 ter). Les fenêtres ne lisent plus `aiBlock(null)` comme « désactivée » : le blocage local
  n'est appliqué que sur un statut reçu.
- **Statut arrivé désactivé ou quota** : l'état « en cours » prend fin ; le message existant s'affiche en
  `role="alert"` (règle 4), ou « Limite atteinte » s'ouvre (règle 6). Rédiger et Sous-titres gardent ce message
  dans leur aperçu au lieu de basculer aussitôt sur l'entrée grisée ; Fermer y ramène.
- **Refus du serveur `AI_DISABLED`** (statut en erreur) : `ai.disabled` en `role="alert"` ajouté à Suggestions,
  Traduire, Générer, Jeu de données, Graphique, Correction et Assistant (Rédiger, Audio et Voix le faisaient).
- **Entrées** : Rédiger, Sous-titres, l'onglet IA de la Voix et la carte « Générer avec l'IA » ne sont plus
  grisées tant que le statut n'est pas arrivé, ni s'il est en erreur (« jamais de conclusion sans statut »).
- **Assistant** : la question part dans le journal dès l'envoi ; si le statut arrivé dit quota, elle revient dans
  le champ (L48-B §5 : la demande reste dans le champ). Un 2e Entrée pendant l'attente ne relance rien.
- **Correction** : lancée à l'ouverture sans attendre le statut dans le rendu ; elle part aussi s'il est en échec
  (avant, elle restait « en cours » sans fin dans ce cas).
- **Sous-titres** : la demande d'accord avant l'envoi s'ouvre une fois le statut arrivé ; l'attente est couverte
  par l'état « en cours ».
- **Agent** : inchangé ; il envoie sans attendre le statut, et le serveur refuse s'il le faut (déjà conforme).
- **Focus** : inchangé ; là où le bouton était déjà `disabled` pendant l'état « en cours » (règle 5), il le reste.
- **e2e** `ia-statut-lent` : 11 fenêtres, `STATUS=echec` pour le statut en échec, plus un refus serveur en alerte.
- **Focus (précision UX 475a0ff9)** : un hook commun `assistant/usePhaseFocus.ts` place le focus autour de l'état
  « en cours », d'après des marques `data-focus` (`stop`, `result`, `main`) : Arrêter à l'entrée, puis le premier
  bouton du résultat (le bouton principal s'il n'y en a pas), ou le bouton principal après une erreur, un refus
  ou un arrêt. Il ne prend jamais le focus à un champ de saisie. Toutes les fenêtres concernées ont un Arrêter :
  aucun bouton n'est passé en `aria-disabled`. Jeu de données et Graphique n'ont pas changé (Arrêter et le bouton
  du résultat y prennent la place du bouton principal, le focus y reste déjà). Correction : Arrêter dès
  l'ouverture ; sans résultat ni Réessayer, Fermer. Sous-titres : pas de déplacement quand la demande d'accord
  s'ouvre (elle prend le focus). Assistant et Agent : le focus reste dans la zone de saisie, comme avant.

## 09/12 · Fonctions Edge publiques : tests de la couche HTTP (open-center, open-demo)

- **Banc sans réseau ni base** (`supabase/functions/_shared/serve_harness.ts`) : le vrai `index.ts` est importé
  après avoir remplacé `Deno.serve` (le handler est récupéré), `Deno.env.get` (valeurs fictives) et `fetch`
  (appels à Supabase notés, réponses simulées). Aucun appel en production, aucun secret réel.
- **Contrôle des minuteries de Deno levé pour ces seuls tests** : le client Supabase lance à sa création une
  minuterie de rafraîchissement de session (auth-js), hors du code testé, que Deno prenait pour une fuite.
- **Couvert** : OPTIONS et CORS, 405, corps illisible, non objet ou trop long, délai minimal identique des
  refus, plafond de 60 demandes par minute et par IP, choix de l'IP (cf-connecting-ip, x-real-ip, dernière
  valeur de x-forwarded-for), empreinte HMAC transmise à la base (jamais l'IP), liens d'accès signés par la clé
  serveur pour la démo visée. Contre-épreuve : 10 mutations du code, toutes détectées.
- **Défaut corrigé** : open-center levait une exception (erreur 500) sur un corps JSON `null` ; il répond
  maintenant 400 `bad_json`, comme open-demo depuis la dette du 02/12.
- **Suite, mêmes principes** : webhooks-dispatch, api, notify-email et access-email ont leurs tests HTTP
  (`index_test.ts`). Ils couvrent : secret partagé des tâches comparé tel quel (absent : aucune tâche), jeton
  d'utilisateur vérifié par Auth et utilisateur pris du jeton (jamais du corps), clé d'API transmise en condensé
  et espace pris de la clé, erreur 500 sans détail interne, désinscription à un clic, journal sans valeur de
  réglage, délai identique et empreinte HMAC des demandes anonymes. Mutations : toutes détectées, sauf une sans
  effet (le jeton d'une demande anonyme est déjà ignoré par la logique) et une bloquée par le contrôle de types.
- **track** : pas de test HTTP en plus ; `logic_test.ts` couvre déjà la requête de bout en bout (méthode, plafond,
  IP, pays, refus de la base), et `index.ts` ne fait que brancher la base.
- **access-email, corps `null`** : même défaut qu'open-center (exception, erreur 500). Signalé au chef, puis corrigé avec son accord (400 `bad_json`).

## 10/12 · ERR-01 lot 1 : erreurs de chargement (spec UX f80de1f1)

- **Lectures « avec état »** : `useShareRulesLoad` et `useHtmlCaptureLoad` (à côté des hooks existants, inchangés
  pour les autres écrans) ; une lecture en échec n'est plus gardée en cache ni remplacée par la valeur par défaut.
  `useWorkspaceTags` expose `loadState`, `useMedia` expose `failed`.
- **Sécurité, par carte** : chaque carte (Captures HTML, Règles de partage) est une enveloppe qui charge
  (`SectionLoad` : squelette, puis LoadError) et un formulaire rendu sur les seules valeurs lues ; seul le
  formulaire s'inscrit auprès d'« Enregistrer » (`saveParts.ready`).
- **Centre** : centre non lu, aucun formulaire (le brouillon par défaut aurait pu être enregistré à la
  première modification) ; formations non lues, LoadError dans leur carte et brouillon gardé tel quel (la fusion
  retirait toutes les formations du brouillon sur une liste vide). Défaut trouvé en codant, signalé ici.
- **Leads d'une démo** (`LeadsTable`, hors liste de la spec) : même règle que les Leads d'Analytics.
- **Glossaire** : « Importer un CSV » est traité comme un bouton de création (aria-disabled jusqu'au chargement).
- **Focus après « Réessayer »** : réglé une fois dans `LoadError` ; s'il est perdu à son retrait, le focus va au
  premier élément utilisable de la zone qu'il occupait, sinon de `main`. Analytics reste en place pendant une
  nouvelle tentative (sinon toute la page repassait par l'écran de chargement et la zone disparaissait).
- **Centre › Adresse** : nouvelle classe `info-line` (ligne neutre, couleur secondaire), déclarée dans la famille
  CSS du Centre.
- **Hors lot, relevé** : `console.err.generic` est en français dans `en.json` (corrigé par le lot 2, n° 6).

## 10/12 · ERR-01 lot 2 : n°s 4 à 8 (même spec)

- **Utilisation** : la page attend aussi le statut IA (quotas du mois). Sans lui, les lignes IA, voix et
  sous-titres afficheraient « 0 ». Un échec de l'une des deux lectures, ou 10 s sans réponse, affiche LoadError.
  Une réponse tardive remplace LoadError. Sans réponse, la ligne des e-mails du jour (administrateurs) est
  absente, jamais à « 0 ».
- **Apprenants** : une relecture en échec après une action (fiche, suppression) affiche aussi LoadError, à la
  place des données déjà lues. Le titre EN garde sa formulation, sans point final.
- **Éditeur à 390 px** : pendant le chargement, une ligne « Chargement de l'éditeur… » (`loading.editor`) remplace
  l'avis, qui attend la démo chargée (la règle L33 « avis sans attendre » est remplacée par le n° 7). Une démo
  introuvable affiche le même LoadError que l'éditeur large. Partager (`?share=`) ne s'ouvre plus par-dessus une
  démo en échec : la fenêtre cachait LoadError (relevé par l'e2e).
- **Webhook** : la ligne de conseil est la deuxième ligne du toast du test (liste et fenêtre du secret). Le
  détail d'un webhook l'affichait déjà dans son bandeau.
- **Canevas HTML de l'éditeur** : « Réessayer » (`ai.retry`) relance la lecture de la page en échec.
- **N° 6, arbitrage UX (spec 0b2a2dc9)** : `editor.comments.errorSend`, `help.fb.error` et `console.loadError` gardent
  leur valeur (un bouton « Réessayer » porte déjà l'action). Aucun bouton sur la carte de l'agent en échec.

## 10/12 · Dates en-GB (spec docs/ux/specs/dates-en-gb.md)

- **`intlLocale`** (`packages/core/src/locale.ts`) : `en*` donne `en-GB`, toute autre langue `fr-FR`, sans langue
  `fr-FR`. Les variables de date d'une démo (`computedVariables`) passent par elle : « 20 November 2026 ».
- **Hors inventaire, avec l'accord du chef** : `ImagePanel` et `RectFields` (nombres), `PresentReport`,
  `distributeParts`, `PublishDiffBox` et la taille des médias (`sizeLabel`) passent aussi par `intlLocale`.
- **Non modifiés (accord du chef)** : `parisOffset` d'AccessPanel (`en-US` pour un calcul de fuseau, jamais affiché),
  `Intl.DisplayNames` et `Intl.ListFormat` (noms de langues et listes, ni dates ni nombres), `htmlFrame.ts` (nombres
  dans une capture HTML, langue de la page capturée).
- **DateField** : la locale est passée par Partager › Accès ; `packages/ui` n'est pas modifié.
- **Lecteur, liste du Centre** : la date suit `navigator.language` passé par `intlLocale` (le lecteur n'a pas de
  langue d'interface choisie).
- **Attestation du Centre** : le seul `fr-FR` en dur de `layout.ts` était celui de l'attestation, entièrement en
  français ; sa date passe par `intlLocale('fr')` (même texte). Défaut voisin corrigé avec l'accord du chef : le PDF
  déclarait la langue du navigateur (`en-GB`) pour un texte français ; il déclare maintenant `fr-FR`
  (`CERTIFICATE_LANG`, test `certificate.test.ts`). Traduction de l'attestation : dettes.md.

## 10/12 · Chef d'orchestre : langue de la Console et de l'attestation

- **La Console reste en français** dans l'interface anglaise : c'est l'outil interne de l'équipe plateforme, aucun
  client ne la voit. Ses 120 valeurs françaises de `en.json` passent en P3 de l'audit `audit-en-json-2026-12-10.md`.
  Réversible : la traduction est prête à être faite si le propriétaire le souhaite.
- **Traduction de l'attestation du Centre (ATT-01) suspendue** : la langue du navigateur est écartée pour un document
  officiel. Le choix entre un réglage « Langue du centre » (option A) et la langue des démos de la formation
  (option B) est posé au propriétaire.

## 10/12 · AGENT-01 (b) interface (spec docs/ux/specs/agent-01-elements.md)

- **Le cas d'un refus sur un élément est recalculé par l'app** depuis l'étape (`agentTargetReply.ts`), pas repris du
  modèle : il ne voit ni les éléments hors du cadrage, ni ceux sous un flou ou avec une donnée personnelle. Ordre :
  aucun élément relevé visible (capture avec élément cliqué → `oldCapture`, sinon `noElements`), puis un élément
  relevé hors du cadrage dont le libellé contient la demande (ou l'inverse) → `outOfCrop`, sinon `notFound`.
- **Liste « Les éléments que je vois »** : libellés distincts, triés par proximité (identique, contenu, un mot en
  commun), puis dans l'ordre de l'étape ; l'élément cliqué y figure.
- **Choix rapides** : « {{label}} · {{place}} », sans virgule (« Modifier · au milieu à gauche » ; la spec écrit
  une fois « au milieu, à gauche »). Clés `agent.target.place`, `placeCenter`, `choice` : à valider par l'UX.
- **Question « Lequel ? »** : une clé par rôle (`agent.target.ambiguous.<rôle>_one/_other`), pour l'accord
  (« Laquelle ? » pour case et liste) ; rôles mêlés → « éléments ». Le `_one` n'est jamais affiché (2 au moins).
  Pas de bouton « Autre… » sous ces choix : la personne écrit sa précision dans le champ.
- **Notes fixes** : icône bouclier, ton neutre, comme les autres refus ; phrase en gras seule, sans explication.
- **`get_step`** donne `where` (« top right ») à chaque cible d'une capture image, pour que le modèle distingue des
  homonymes.

## 10/12 · LECT-01 (spec docs/ux/specs/lect-01-lecteur.md)

- **§1 langue** : `<html lang>` est posé au chargement (langue du navigateur), puis par chaque écran (`useDocLang`,
  `apps/player/src/docLang.ts`). Dans la démo, la racine du lecteur suit la langue de l'interface ; la langue de la démo
  est posée sur ses textes (titre, chapitres, titres et textes d'étape, bulles, appel de l'en-tête) seulement si elle
  diffère. La porte ne connaît pas la langue de la démo (open-demo ne la renvoie pas) : aucun `lang` local, comme le
  prévoit la spec.
- **§2** : après Échap ou « Revoir la dernière étape », le focus va sur le bouton « Terminer » de la bulle ou de l'étape
  (libellé propre à l'étape s'il existe), sinon sur la flèche « Étape suivante ».
- **§6** : « Il vous reste n essais. » est dit dans l'alerte (texte masqué à la suite de l'erreur, donc aussi dans la
  description du champ) ; la ligne visible sous le bouton est `aria-hidden` pour ne pas être lue deux fois.
- **§7** : en sombre, tous les écrans `p-sys` (porte, lien expiré, démo introuvable, reprise, démarrage au clic) prennent
  les couleurs sombres du lecteur : surface `#15191F`, texte `#F3F5F8`, anneau `#CF86A9` (valeurs déjà utilisées par
  la démo en thème sombre). Bordure du champ `#8C9097`, erreur `#FF9DB5`, pied `#A9B3BF`, pastille de l'espace comme
  dans la démo. La porte ne connaît pas le style de la démo avant l'ouverture : seul `prefers-color-scheme` compte.

## 10/12 · Export MP4 : son illisible (nuit du 09/12, décision UX relayée par le chef)

- Le son d'une étape vidéo est relu et décodé une 2e fois si le 1er essai échoue (`decodeSound`,
  `apps/web/src/pages/export/exportMedia.ts`). Un export annulé n'est pas réessayé.
- Une étape n'est signalée « muette » que si sa vidéo doit avoir du son (`hasSound` ou `hasVoice` du manifeste, repris
  en `video.sound` dans `packages/exports`). Une vidéo publiée avant `hasSound` vaut « pas de son » : son échec de
  décodage reste silencieux, comme avant.
- Les numéros d'étape de l'encart sont ceux de la démo entière (pas de la plage exportée).
- « Réessayer l'export » relance l'export avec les mêmes options ; l'encart disparaît si le son est lu.

## 10/12 · Agent : audio retiré ou remplacé gardé dans le stockage (Chef)

- `generate_voice` et `delete_voice` suivent la même règle : l'audio d'avant reste dans le stockage `voices`, pour que
  « Tout annuler » le remette. Aucune suppression en fin de conversation. Les fichiers qui ne servent plus sont une
  dette (`docs/tech/dettes.md`, « Audios de voix off orphelins »).

## 10/12 · A3d, `delete_voice` (spec agent-01-confirmations.md, mise à jour du 10/12)

- Fenêtre : la liste des étapes (« Étape 3 · Titre ») n'est montrée que pour plusieurs étapes, comme pour les
  questions ; pour une seule, le titre la nomme déjà.
- Ligne de la carte : « 5 étapes · Voix off supprimée », dans l'ordre de `generate_voice` (cible, puis libellé).
- « Sous-titres générés » : il n'y a pas de fichier de sous-titres séparé pour la voix off. Les sous-titres affichés
  viennent du script, qui est gardé ; seul l'audio est retiré (question posée à l'UX).
- Une étape sans audio est laissée de côté ; si aucune n'en a, l'action est refusée (« rien à supprimer »). 25 étapes
  au plus par demande, comme la génération.
- Historique : « Voir » ne montre jamais le chemin ni la durée d'un fichier audio (spec Historique §6), pour la
  génération comme pour la suppression.

## 10/12 · A3d, supprimer le quiz entier (`delete_quiz`)

- Exécution : la même suppression que `delete_questions`, sur toutes les questions (même annulation pendant la
  session). Les participations (`quiz_attempts`) et les réglages du quiz ne sont pas touchés.
- Fenêtre : pas de liste des questions (le nombre est dans la première phrase). Forme au singulier ajoutée :
  « Sa seule question sera supprimée. » / “Its only question will be deleted.” (texte de l’UX, spec 82177119).
- Formations : nombre de lignes de `path_modules` de la démo ; encart attention seulement s'il y en a au moins une.
- Ligne de la carte : « Quiz supprimé », sans cible devant (le libellé la dit déjà).

## 10/12 · A3d, `set_theme` étendu (spec agent-01-confirmations.md §3.4)

- Contraste : la couleur demandée est corrigée (`adjustToContrast`, assombrie ou éclaircie par pas de 5 %) contre la
  valeur actuelle de l'autre couleur de la paire. Si les deux couleurs d'une paire sont demandées, le premier plan est
  corrigé (texte, texte des boutons, points d'intérêt). Chaque couleur n'appartient qu'à une paire : une correction
  n'en défait pas une autre. La note des détails n'est pas comptée comme un changement.
- Police : les 7 polices de l'onglet Design, nommées pour le modèle (`THEME_FONTS` ; « Système » pour system-ui).
  La police déjà importée dans la médiathèque n'est pas encore proposée : la liste de la médiathèque lue par l'agent
  (`list_media`) ne contient que des images. Question posée au chef.
- « Pilule » : booléen `pillButtons` à côté de `buttonRadius` (0 à 32 px) ; le schéma des outils n'admet pas `anyOf`.
  Les deux ensemble sont refusés.
- Logo : identifiant d'une image de la médiathèque (`list_media`), adresse publique comme dans l'onglet Design.
- Libellés de la carte (« Couleur du fond », « Texte des boutons », « Boutons : Pilule → 8 px », « Fond : uni →
  dégradé », « Cadre : Clair → Sombre »…) : proposés au dev, envoyés à l'UX pour recette.
- Le thème est sorti de `agentSettings.ts` dans `agentTheme.ts` (un fichier par sujet) ; `set_voice_settings` reste
  dans `agentSettings.ts`, sans changement de comportement.

## 10/12 · A3d, `set_player_settings` (spec agent-01-confirmations.md §3.5)

- « Curseurs affichés ou masqués » n'est pas dans l'outil : c'est la préférence de ce navigateur pour les curseurs des
  autres membres dans l'éditeur (`localStorage`, `useShowCursors`), pas un réglage de la démo ni une donnée annulable.
  Question posée à l'UX.
- Lecture automatique : une seule ligne dans la carte (« non → 5 s par étape »). Un délai donné seul l'allume. Délai
  de 1,5 à 30 s, comme l'onglet Réglages.
- La barre de progression reste rangée dans le thème (`theme.progress`), comme l'onglet Réglages.
- Cible de la carte : « Lecteur de la démo » ; libellé : « Lecteur réglé ». Libellés envoyés à l'UX pour recette.

## 10/12 · Audios de voix off orphelins (migration 20261210100000, accord du chef)

- « Inutilisé depuis 30 jours » est mesuré pour de vrai : table `voice_orphan_candidates` (date de première vue),
  vidée d'un chemin redevenu utilisé ou disparu du stockage. Seuls les candidats de plus de 30 jours passent dans
  `storage_orphans` ; la purge nocturne existante retire les fichiers (aucune suppression dans `storage.objects`).
- Planification à 3 h 21, avant la purge de 3 h 41, protégée par la présence de pg_cron.
- Seuls les chemins d'espace (`<espace>/<démo>/<uuid>.<ext>`) sont visés : les exemples de voix (voiceSample) jamais.
- Autres lectures d'un audio de `voices` (question du chef) : toutes passent par `steps.voice_path` (éditeur,
  publication qui copie l'audio dans `published`, sous-titres, copie et duplication d'étapes). Les autres références
  ne vivent que pendant la session (écoute de la carte de l'assistant, Ctrl + Z) ou ne lisent pas le fichier
  (Historique) ; les fichiers d'aperçu de la génération sont retirés tout de suite, sinon purgés au bout de 30 jours.
  Une étape à la corbeille garde son `voice_path` : son audio reste utilisé.

## 10/12 · `database.ts` écrit à la main en 0fd7a34f et 3ccd59bf (Chef)

- Les entrées ajoutées à `packages/supabase-types/src/database.ts` en 0fd7a34f (`voice_orphan_candidates`,
  `voice_orphans_scan`) et en 3ccd59bf (`profiles.prefs`, `profile_prefs_ok`) ont été écrites à la main en imitant la
  sortie de `supabase gen types`, faute de CLI et de pile Supabase locale. Les messages de commit disaient à tort
  « reprises de la sortie de supabase gen types ».
- Contrôle de forme par `check-db-types` (noms des tables et fonctions), revue des types par le chef : accepté à titre
  d'exception. À l'avenir, si le CLI manque, le dev le signale avant de pousser.

## 10/12 · P3, manifeste en zod/mini (périmètre accordé par le chef)

- Briques nommées dans `packages/manifest/src/index.ts` (`fallback`, `optionalOrDrop`, `nullOrDrop`, `between`,
  `maxStr`…) plutôt que les enveloppes zod/mini écrites à chaque champ : 164 valeurs par défaut et 100 valeurs de
  repli, dont l'ordre compte, se relisent mieux sous un nom qui dit l'ancien enchaînement.
- Test d'équivalence renforcé en cours de route par la comparaison des schémas JSON : les mutations seules ne
  voyaient pas une borne décalée d'un caractère (essai volontaire).
- Instantané : les schémas qui en contiennent d'autres (manifeste, étape, options d'étape, page HTML) ne sont mutés
  que sur 2 ou 3 niveaux, leurs sous-schémas ayant leurs propres cas ; la démo entière avec un jeu réduit de 9
  mutations. Le fichier passe ainsi de 4,2 Mo à 1 Mo (19 371 cas). Les chaînes de plus de 200 caractères y sont
  résumées par leur longueur. Les deux fichiers d'instantané sont exclus de Prettier (une ligne par cas).

## 10/12 · ONB-02, première démo sans extension

- « Extension disponible » = adresse du store réglée **ou** extension déjà détectée (`extension_seen_at`) : c'est la
  condition qui affichait « Bientôt disponible » (spec §1). Si l'extension répond pendant l'étape 4, l'étape bascule
  seule sur la vue de l'extension.
- Ligne « La capture se fait sur un ordinateur… » (§3) : composant commun `Alert` (info) de `packages/ui`. Les classes
  `alert alert-info` ne sont stylées que dans les zones `.mk`, pas dans l'assistant.
- Carte « Prise en main » (§6) : l'étape « Installer l'extension » en « Bientôt » reste en fin de liste, comme le
  prévoit L26 ; seul l'ordre des étapes actives change. Le bouton « Créer une démo » dépend de l'adresse du store
  seulement (la carte ne connaît pas la détection de l'extension).
- « Partir d'un modèle » arrive sur Démos avec `?new=modeles`, qui ouvre directement les modèles.

## 12/12 · AGENT-01 §1 bis, adresse d'origine inconnue (spec e966f739)

- Provenance commune (`packages/core/src/agent/linkTrust.ts`, copie générée côté serveur) : domaines des messages de
  la personne (et de ses réponses à `ask_user`), domaines de capture de l'espace, liens déjà posés dans la démo
  (boutons, actions, liens Markdown) et adresses déjà confirmées dans la conversation. Sous-domaine accepté, domaine
  parent refusé. Seul `set_cta` est concerné pour l'instant ; les liens Markdown écrits par les outils de texte
  attendent l'arbitrage du chef et de l'UX.
- Le serveur garde la décision : la confirmation est exigée par le jeton de la demande (`cf`), comme pour une action C.
  Le navigateur ne fait que préparer la fenêtre (origine « Trouvée dans : Étape n · Texte de la bulle / de l'étape »).
- Textes ajoutés hors spec : « Adresse copiée » (statut lu par les lecteurs d'écran après « Copier l'adresse ») et
  « Texte de l'étape » (origine dans le texte d'une étape, la spec ne montre que la bulle).
- Historique : la ligne garde « Confirmé : « Ajouter le lien » » et l'adresse dans « Voir » (valeurs après) ; pas de
  nouveau libellé.
- Recette 390 px : l'éditeur n'existe pas sous 1 024 px (« L'éditeur s'utilise sur ordinateur »), la fenêtre est
  donc vérifiée à 1 024 et 1 440 px.

## 12/12 · AGENT-01 §1 bis, liens Markdown dans les textes (spec 1f380e52)

- Outils de texte couverts : set_texts, set_step, set_hotspot, add_step, add_hotspot, translate_texts, set_question,
  add_questions. Seule la cible d'un lien `[texte](adresse)` compte : le rendu (`richText.ts`) ne transforme pas les
  adresses nues en liens, elles restent donc des données.
- Champ du lien dans la fenêtre et sur la carte : « Titre de l'étape », « Texte de l'étape », « Titre de la bulle »,
  « Corps de la bulle », « Texte » (autres champs). La spec ne nomme que « Corps de la bulle » et « Titre de l'étape ».
- Plusieurs adresses : la fenêtre suivante s'ouvre après « Ajouter le lien » ; la fermeture automatique du
  `ConfirmDialog` après une confirmation n'est pas comptée comme un refus.
- Banc : 5e scénario « lien-markdown-texte » ajouté, essai à blanc 5 sur 5 ; le banc réel n'est pas lancé.
- Conformité de l'Assistant : classe `.ai-as-hello` (et non `.ai-hello` de la planche) pour rester dans la famille
  `ai-as-*` du panneau ; dégradé en jetons `--fd-color-ai-hello-1..3`. Contexte : ligne « Démo : … · Étape n » de la
  maquette (pas de puce dans le composeur, la maquette n'en montre pas à l'accueil).

## 12/12 · Bas de barre (BAS-01, VER-01), partie sans migration

- Carte du compte : son nom accessible vient du contenu (« Menu du compte : » en texte masqué, puis le nom et le
  rôle visibles) et non d'un `aria-label` « Menu du compte : Alice, Propriétaire ». Avec la virgule de la spec, axe
  signale `label-content-name-mismatch` (WCAG 2.5.3 : le texte visible doit figurer dans le nom). Nom obtenu :
  « Menu du compte : Alice Propriétaire », puis « , 2 nouveautés » s'il y en a.
- VER-01 : un échec de copie ferme quand même le menu (le composant Menu ferme avant d'agir) ; le toast d'erreur
  s'affiche. La spec voulait le menu ouvert : à revoir si l'UX y tient.
- `data-version` vaut « dev » sans VITE_APP_VERSION.
- Bouton de l'éditeur : ajouté aussi au squelette de chargement, au même endroit, pour éviter un saut.
- Classe `nav-theme` ajoutée à la famille de `coque.css` dans `scripts/css-familles.json`.

## 13/12 · Conformité de l'Assistant, espacement du composeur

- La planche met 4 px entre la pastille du modèle et le bouton Envoyer. Depuis que la pastille est bordée (écart 7),
  le garde `espacements.e2e` exige 8 px entre deux contrôles dessinés (§18.6) : 8 px dans la variante assistant
  seulement (accord du chef). À signaler à l'UX : écart à la maquette justifié par la règle.
- « Assistance IA » du panneau classique : bouton icône dans le champ, posé par un portail (`slot` d'`AiWrite`) ;
  l'aperçu avant / après reste au-dessus des suggestions.

## 13/12 · EXT-CARD-01, carte « Installez l'extension »

- Place : en plus du seuil de 760 px de la spec, la carte n'est rendue que si la barre ne défile pas avec elle
  (mesure avant affichage, refaite au redimensionnement). Constat : pour un propriétaire (section Formation,
  « Thème sombre »), la barre demande environ 925 px de haut avec la carte de 168 px ; à 1 440 × 900 la carte ne
  s'affiche donc pas, à 1 080 px de haut oui. À arbitrer par l'UX (carte plus compacte, ou seuil assumé).
- Chromium compte comme Chrome (marque « Chromium » de `userAgentData`), sinon les e2e ne verraient jamais la carte.
- Rôle : la carte suit `can('demo.edit')` (propriétaire, admin, éditeur).

## 13/12 · page-publique.e2e, réglages comptés dans la page (accord du chef)

- BAS-01 §2.2 place un interrupteur « Thème sombre » (role="switch") dans la barre latérale, sur toutes les pages. Le
  test « rôle editor : aucun réglage » comptait tous les interrupteurs de la page : il compte désormais dans `<main>`.
  Il vérifie la même chose (aucun réglage de page publique pour un éditeur). Changé avant d'en parler au chef : à
  l'avenir, demander avant de changer une attente de test.
- Rouges de la CI de 8acc63bf corrigés dans le code : 8 px autour du filet de l'en-tête de l'éditeur (§18.6),
  anneau extérieur au focus de l'interrupteur « Thème sombre », activé ou non (FIELD-01 §11.4).

## 13/12 · « Thème sombre » : interrupteur natif (accord du chef)

- Un bouton role="switch" ne pouvait satisfaire à la fois clavier-anneau (anneau extérieur, éteint compris) et
  champs-focus / boutons-focus (pas d'outline sur un bouton). L'entrée devient une case native
  `input type="checkbox" role="switch"` dans le `label` de l'entrée, dessinée en piste, comme fd-switch ; anneau
  extérieur sur la piste au focus clavier. Rail : la case couvre l'icône, l'anneau et le fond actif passent sur l'entrée.
- Bouton « Thème sombre » de l'en-tête de l'éditeur : désactivé dans le squelette de chargement, comme les autres
  actions (BAS-01 ne dit rien du chargement).
- theme.e2e : état lu par `isChecked()` (une case native n'a pas d'aria-checked) ; même vérification.

## 13/12 · Lot 2 (D5 du 12/12) : outil 100 % français (plan approuvé par le chef)

- Plus de choix de langue : entrée « English » du menu du compte, bouton de langue du pied des pages hors connexion
  et ligne « Langue » du profil retirés. Un ancien choix (`fd.locale`, `profiles.locale = en`) est ignoré : l'app
  démarre en français, `<html lang="fr">`. La colonne `profiles.locale` reste (aucune migration).
- Assistant de l'éditeur : il répond en français ; les textes qu'il écrit dans la démo restent dans la langue de la
  démo (consigne du prompt). La langue des démos, le lecteur et les e-mails aux visiteurs ne changent pas.
- Tests unitaires : `en.json` n'est plus tenu d'avoir les mêmes clés que `fr.json` (FR référence, EN facultatif :
  aucune clé anglaise orpheline) ; idem pour les chemins de l'agent et la base d'aide (`build-help-kb`, une fiche
  EN sans fiche FR reste une erreur). Les tests de qualité de l'anglais restent (duree-insecable, num01,
  anglaisBritannique).
- e2e, assertions retirées (passes anglaises de l'app) et remplacées par « préférence anglaise → app en français » :
  - onb-02 : textes anglais des 5 étapes, de la carte « Getting started » et de l'état vide de Démos ;
    `<html lang="en">` hors connexion → `<html lang="fr">` et aucun bouton de langue ;
  - dates-en-gb (partie app) : « 1 December 2026 », « 17 Nov, 14:32 », « 15 Jan 2027 » → dates françaises ; les
    dates en-GB d'une démo anglaise restent vérifiées côté lecteur (lecteur-finitions) ;
  - centre-guide : phrase et étapes du guide en anglais → en français, `<html lang="fr">` ;
  - entete-enregistrement : « Saving… », « Saved », « Not saved » → textes français ;
  - menu-compte : « English » retiré de l'ordre attendu du menu.

## 13/12 · Popup A §3 : focus sur le titre des Réglages

- Le titre « Réglages de capture » reçoit le focus à l'ouverture, par l'engrenage comme par l'entrée du menu ⋯
  (la spec dit « comme pour l'entrée du menu ») ; avant, le focus allait sur la flèche « ← ». `tabindex="-1"` : le
  titre n'est pas un arrêt de tabulation.
- Pas d'anneau sur ce titre (focus posé par script, pour l'annonce), comme les titres du lecteur
  (`player-socle-suite.css`). Depuis le titre, Tab va au premier réglage ; Maj+Tab revient à la flèche « ← ».

## 13/12 · CI rouge de 5b5458e4 : deux tests e2e (accord du chef)

- l45-espacements E17 : la ligne « Langue » du Profil n'existe plus (D5). « Apparence » doit être alignée à 0 px sur
  « Orbe sur fond clair » (même section, recette UX 327025f4) et sur « Nom complet » (`label[for="fn"]`, un vrai
  `<label>` comme l'était « Langue » : le contrôle libellé `<label>` contre `<div>` reste). Vérification remplacée, pas
  retirée.
- a11y-clavier, « Focus visible : Éditeur (0 arrêts) » : course au chargement, pas un effet du lot 2. Le test
  tabulait après 1 200 ms fixes ; sur la CI l'éditeur était encore en squelette. Mesures locales (processeur
  ralenti) : ×1 prêt avant 600 ms ; ×4 squelette à 1 200 ms, prêt vers 2,4 s ; ×8 « Chargement… » à 1 200 ms. Temps
  jusqu'à l'éditeur prêt (×4, 6 essais) : 3,5 à 3,9 s avant le lot 2, 3,1 à 3,9 s après. Arrêts de « Partager » d'un
  passage à l'autre : 33 (CI 4e4df90f), 43 (CI 5b5458e4), 45 (local). Éditeur et Partager attendent désormais
  l'éditeur prêt (`main.ed[aria-busy="false"]` et sa région d'état, ni squelette ni « Chargement… »), 15 s au plus,
  sinon NOT OK explicite ; seuil inchangé. Option `CPU=4` pour rejouer la lenteur en local.
- La région « Éditeur prêt. » n'est remplie qu'après un chargement long (`longLoad`) : le test attend la présence de
  la région dans la page réelle de l'éditeur, pas son texte.

## 13/12 · Lot 4, orbe A (D19) : Mouvement dans le panneau de l'agent

- Un seul point de branchement, `assistant/agentOrbMotion.ts` (comme `cueMoving` du lecteur), lu depuis la carte
  d'actions : une ligne « En cours » est une action ; les cartes de lecture (Recherche) n'en sont pas.
- Voix off d'une seule étape : traitée comme une action ordinaire (Mouvement après 150 ms, jusqu'à la fin). Le
  rythme « Réflexion, Mouvement 0,6 s au passage d'une étape » ne s'applique qu'à partir de 2 étapes, sans seuil de
  150 ms (le passage d'étape est un événement net).
- Après Mouvement : Réflexion tant que la réponse est attendue, puis Parole ou Arrêt (spec corrigée par l'UX,
  52c9f98b). Erreur passe avant tout.
- e2e `orbe-agent-mouvement` en part 4 (la plus courte de la CI verte de 4e4df90f : 991 s).

## 13/12 · Lot 5 : vidéo de l'extension au-delà de 50 Mo (décision du chef, ajustement validé)

- Ordre : images par seconde d'abord (30, 20, 15, 10, 5), résolution en dernier recours (×0,75 puis ×0,5),
  540 px de haut au moins, sans remontée, par `applyConstraints` sur la piste de l'onglet (aucun nouveau morceau).
- Déclenchement : projection sur le débit réellement produit (fenêtre de 2 s au moins) ; marches d'image dès que
  l'encodeur dépasse de plus de 25 % le débit visé, ou au plancher. Simulation sur 10 min (contenu produisant 1,5 à
  3,3 Mb/s) : 47,4 à 47,5 Mio, sous 50 Mo ; la règle « au plancher seulement » finissait à 50,5 à 56,2 Mio.
- Décision unique `rateCheck` (lib/videoRate.ts), utilisée par l'enregistreur et par la simulation.
- Résolution changée seulement au plancher du débit, sans nouveau palier au même contrôle : aucun nouvel
  enregistreur ne démarre ensuite sur une piste redimensionnée (précaution). Marche d'image décidée en même temps
  qu'un palier : appliquée une fois l'ancien enregistreur arrêté.
- Banc : la piste d'une toile (`captureStream`) ne supporte pas `applyConstraints` ; suivi du démarrage d'un nouvel
  enregistreur, le document hors écran tombait (vidéo perdue). Le faux flux suit donc l'état d'image (i/s et
  taille) dans le build e2e seulement ; le vrai appel (`frameRate.max`, `width.max`, `height.max`) est vérifié par
  un test unitaire. Comportement sur un vrai onglet à vérifier à la main (recette).
- Lecture après changement de résolution vérifiée dans la page de revue (image au quart, à la moitié, aux trois
  quarts et à la fin, son jusqu'au bout) ; lecteur public non testé de bout en bout.

## 13/12 · Orbe A, e2e « action courte » sur machine lente (accord du chef)

- Durée de l'action mesurée (pastille « En cours »). Sous 150 ms : aucun Mouvement ; au-dessus (CPU=4, fil
  principal occupé 250 à 370 ms) : aucun Mouvement hors de 0,6 à 4 s ; dans tous les cas, fin en Arrêt. La
  présence du Mouvement reste vérifiée par l'action longue (voix off d'une étape).

## 13/12 · PLAN-01, partie serveur : places contrôlées à l'envoi (accord du chef)

- Une place = un membre ou une invitation en attente (ni acceptée ni expirée). Trigger sur `invitations` (envoi, et
  renvoi d'une invitation expirée) : verrou sur la ligne de l'espace, refus `PLAN_LIMIT:members`, lot refusé en
  entier. `accept_invitation` inchangée. `workspace_usage` ajoute `invitations` : la jauge Membres compte les places.
- `workspace_delete_summary` (au lieu de `workspace_overview`, qui donne des statistiques par démo) : démos, leads,
  membres, apprenants, fichiers de la médiathèque ; propriétaires seulement.
- 6 tests pgTAP existants avaient des données de départ devenues invalides (plus d'invitations en attente que les
  2 places de l'offre Free). Données de départ changées, assertions et `plan(n)` inchangés, commentaire d'une ligne
  au-dessus : offre enterprise pour invitation_demande, invitation_renvoi, invitation_renvoi_admin, invitation_role,
  invitation_statut (ils ne portent pas sur les places) ; database.test : invitations envoyées en Pro, espace repassé
  en Free avant l'acceptation de carol (offre baissée après l'envoi, PLAN-01 §1.4), assertion « limite de membres du
  plan Free » gardée.

## 13/12 · PLAN-01, partie client (spec plan-01-limites.md 6289263a, branche UX)

- `database.ts` : entrée `workspace_delete_summary` au format de `supabase gen types` (comme 0fd7a34f), check-db-types
  à 0 écart (accord du chef). À régénérer dès qu'une pile locale est disponible.
- Textes en français seulement (D5) ; e2e `plan-01` en français, 1 440 et 390 px, clair et sombre (part 1).
- Équipe : le compteur dit les places (membres + invitations en attente, expirées exclues, calculé sur la liste
  chargée) ; « Inviter » en `aria-disabled`, décrit par la phrase « l’espace est complet… » ; un clic y place le focus.
  Retrait d'un membre ou d'une invitation quand l'espace était complet : toast + « 1 place libérée. ».
- Fenêtre d'invitation : « Il reste n places. » se met à jour à chaque adresse (« Il reste 0 place. » quand les
  adresses remplissent exactement les places) ; refus `PLAN_LIMIT:members` à l'envoi : alerte, fenêtre ouverte, rien
  envoyé. Aide du rôle sous la liste (P2-3, `aria-describedby`) ; les descriptions dans la liste restent, avec les
  mêmes textes (une seule source, `members.roleHelp`).
- Personne invitée : `PLAN_LIMIT:members` à l'acceptation remplace le message générique par le texte du §1.4.
- Publication : `workspace_usage` lu à l'ouverture, pour une démo pas encore publiée ; les cases ne sont pas rendues
  (le `fieldset` en `display: grid` ignorait `hidden`). « Voir l’utilisation » souligné dans l'alerte (axe).
- Utilisation : jauge Membres sur les places ; nouvelles clés `usage.effect.storage` et `usage.effect.tts` (date longue
  de `renewsOn`), la spec §3 ne visant que cette page : les fenêtres de quota (médiathèque, voix) gardent
  `usage.blocked.*`, media.e2e et voix-sous-titres-ia.e2e sont donc inchangés.
- Supprimer l'espace : `workspace_delete_summary` ; « membres perdront l’accès » compte les autres membres (sans la
  personne qui supprime).
- e2e existants adaptés (accord du chef, textes remplacés par la spec, vérification identique) : l48a-navigation
  (effet du stockage plein) et members (« Il reste n places. »).
- Faux Supabase : refus `PLAN_LIMIT:members` à l'insertion d'invitations au-delà des places, `invitations` dans
  `workspace_usage`, `workspace_delete_summary`, `accept_invitation` (refus si l'espace est complet). Les 13 e2e qui
  invitent restent sous la limite (verts).

## 13/12 · PLAN-01, reprise après la recette UX (2cc5d266)

- P2 « Inviter » espace complet : l'action principale en `aria-disabled` d'un écran de réglages prend l'aspect de
  l'action principale indisponible des fenêtres (aplat prune clair, texte foncé ; prune sombre en thème sombre),
  règle `.st-wrap--plain .fd-btn--primary[aria-disabled='true']` dans `settings-gabarit.css` (pas de changement de
  `packages/ui`). Au clic, le focus va sur la phrase « l’espace est complet… » (déjà le cas) ; elle porte désormais un
  anneau visible même au clic de souris (`:focus` sur l'élément en `tabindex=-1`). L'infobulle du survol n'est pas
  utilisée au clic : le moteur commun la ferme à l'appui (`tooltip.ts`), on n'y touche pas.
- Fenêtres de quota (choix de l'UX) : médiathèque (MediaLibrary, MediaPage) en `usage.effect.storage` ; voix
  (AiQuotaDialog, `tts`) en `usage.effect.tts` avec la date longue du renouvellement. Assistance IA et sous-titres
  gardent `usage.blocked.*`. media.e2e et voix-sous-titres-ia.e2e lisent les nouveaux textes (accord du chef).
- P3 : `members.seatsLeft_zero` « Cet envoi utilise la dernière place. » ; `formatDate` écrit « 1er » pour le premier
  du mois, en français, quand le mois est en lettres (long ou abrégé) ; une date en chiffres ne change pas. Test
  unitaire ajouté ; attentes passées de « 1 » à « 1er » : format.test.ts, dates-en-gb, assistance-ia, plan-01.
  Les trois écrans de l'IA qui formataient leur date de renouvellement eux-mêmes (AiSettings, AiAudio, AiWrite,
  `dateStyle: 'long'` en UTC) passent par `formatDate` avec `LONG_DATE_UTC` : même rendu, plus le « 1er ».
  Accord du chef (13/12, 04:46 et 04:59) : règle « 1er » en français seulement, jour en chiffres et mois en lettres ;
  le test unitaire couvre aussi « 2 décembre » (pas de « 2e ») et « 01/12/2026 » (inchangé).
- erreurs-chargement.e2e (part 7, rouge sur b478b8b3) : la panne simulée des chiffres de la zone de danger vise
  `rpc/workspace_delete_summary` au lieu de l'ancien comptage direct ; l'écran garde LoadError et « Réessayer »
  (f810a782, accepté par le chef).
- plan-01.e2e : axe de la fenêtre de publication lancé après la fin du fondu d'ouverture (un contraste mesuré en
  plein fondu échouait une fois sur trois) ; nouvelles vérifications : aspect désactivé d'« Inviter », focus et
  anneau sur la raison au clic, « Cet envoi utilise la dernière place. ».

## 13/12 · D20, première démo en accès par domaine (spec d20-premiere-demo-domaine.md 4187021a, branche UX)

- Règle (accord du chef du 13/12) : en mode « Par domaine e-mail » avec au moins un domaine, « liens publics
  désactivés » ne bloque plus, dans trois fonctions et elles seules : `publish_demo` (ni PUBLIC_DISABLED ni les deux
  cases, journal `{ mode: 'domain', domains }`), `demo_gate` (la porte reste ouverte, l'adresse est toujours vérifiée
  par e-mail) et `access_email_reserve` (demande de lien). Lien, mot de passe et invitation gardent leur comportement.
  Le domaine est comparé tel quel, en minuscules, sans sous-domaine (comportement existant). À signaler à l'UX : la
  fenêtre « Liens publics désactivés » n'apparaît plus pour une démo en domaine.
- Trigger `demos_first_domain` : une démo créée tant que l'espace n'a aucune version publiée (une démo dépubliée
  compte comme publiée) naît en accès par domaine, domaine de l'adresse de l'auteur (`auth.users`), sauf messagerie
  grand public (`mail_domain_ok`), règles de partage sans « domaine » ou accès déjà posé. Deux brouillons créés avant
  la première publication sont tous deux concernés (spec §1) ; signalé au chef. Pas de rattrapage des démos existantes.
- `my_mail_is_public()` : oui ou non pour la personne connectée, la liste n'est pas exposée. `database.ts` : entrée au
  format de `supabase gen types`, à régénérer dès qu'une pile locale est disponible.
- pgTAP : `premiere_demo_domaine.test.sql` (31). Données de départ de 9 tests existants (accord du chef) : une ligne
  `delete from public.demo_access …` après la première démo, avec le commentaire D20 ; dans 4 d'entre eux, entourée de
  `reset role` et de la reconnexion (un membre n'a que la lecture sur `demo_access`). Aucune attente ni plan(n) changé.
- Client : l'accès de la démo et la réponse de `my_mail_is_public` sont lus avant d'ouvrir la fenêtre (pas de bascule
  visible) ; une lecture en échec garde la fenêtre publique, le serveur reste juge. La fenêtre en domaine suit l'accès
  de la démo, pas seulement la première démo (« Accès changé avant de publier : la fenêtre suit le choix »).
  « Rendre publique » remet l'accès sur le lien au moment de publier, en gardant « demander l'e-mail » et la date de fin.
  Focus : bouton principal à l'ouverture en domaine ; à la bascule, le lien qui fait le chemin inverse.
- Ligne « messagerie grand public » : démo sans accès posé, jamais publiée, et espace sans démo publiée (lu avec la
  limite PLAN-01). Un espace dont toutes les démos ont été dépubliées l'affiche aussi (approximation acceptée).
- Plusieurs domaines : `{{domains}}` et le toast avec `Intl.ListFormat('fr')` (« ml-exemple.fr et @ml-voisine.fr »
  après le premier @ du texte).
- e2e `d20-premiere-demo` (part 4, clair et sombre) : faux Supabase qui pose l'accès comme le trigger et publie comme la
  base. Pas de cas à 390 px : la fenêtre de publication n'est joignable par aucun chemin sous 1 024 px (défaut
  antérieur, `dettes.md`).

## 13/12 · PUB-02, publier depuis la vue étroite (spec pub-02-publier-vue-etroite.md 8665a118, lot 7 bis)

- `requestPublish()` : contexte React (`pages/editor/publishRequest.ts`). La page qui monte `PublishButton` (éditeur
  large, vue étroite dans l'éditeur ou page étroite chargée seule) lui donne sa fonction d'ouverture (`register`).
  Partager et l'agent l'appellent ; plus aucun `querySelector('.ed-publish …')`. Sans page capable de publier
  (Partager ouvert depuis Statistiques, Leads ou Visiteurs), « Publier » est un lien vers `?publier=1`.
- `?publier=1` ouvre la fenêtre à l'arrivée (éditeur large ou étroit) et quitte l'adresse dès que le bouton s'est
  enregistré. L'ancien `state.publish` est encore lu par l'éditeur large ; le bouton « Publier » des vues de la démo
  passe à `?publier=1` (la page étroite chargée seule ne lit que l'adresse).
- Vue étroite : brouillon → Publier en premier, action principale ; publiée et modifiée → « Publier les
  modifications » en secondaire ; à jour ou sans le droit de publier → rien. « Modifiée » : même calcul que l'en-tête
  de l'éditeur large, mis en commun (`useUnpublished`). Après la publication : `share.justPublished` en toast (ou le
  toast D20 du domaine), puis focus sur « Voir la démo ». Sur téléphone (< 600 px) : actions empilées, 44 px.
- Fenêtre de publication sous 480 px : plein écran (gabarit étroit de MODAL-01 recopié dans sa feuille, la fenêtre
  utilise encore l'ancien gabarit `.dialog`), pied en colonne inversée (action principale au-dessus), classe
  `gdpr-actions` (le garde CSS refuse de styler `.dialog-actions` hors de sa feuille). Texte aligné à gauche : la
  fenêtre hérite du centrage de l'avis de la vue étroite.
- Diffuser, brouillon : encart en tête avec `share.publishFirst` (« Publiez la démo pour la diffuser. ») et le bouton de
  publication de la fenêtre (le même composant ; Diffuser s'ouvre aussi depuis la liste des démos, hors éditeur) ; les
  onglets inactifs sont décrits par l'encart. Défaut corrigé au passage : la fermeture de la fenêtre de publication
  ouverte depuis Diffuser fermait aussi Diffuser (événement `close` propagé par React) ; Diffuser ne réagit plus qu'à
  sa propre fermeture.
- Recette D20 (P3) : « @domaine » dans un `span` en `nowrap` (titre, bouton), `overflow-wrap: anywhere` en repli sur le
  titre. Le toast n'accepte que du texte : un gluon de mots (U+2060) suit chaque trait d'union du domaine ; l'attente
  de d20-premiere-demo le prend en compte. Cas à 390 px ajouté à d20-premiere-demo.
- e2e `pub-02` (part 8, clair et sombre).

## 13/12 · ATT-01, attestation : date longue et plusieurs pages (spec att-01-attestation.md 92870db9, lot 8)

- Français seulement (D5 révisée) : `CERTIFICATE_LANG` reste `fr-FR`, pas de réglage de langue ni de textes anglais.
- Date longue (« 17 novembre 2026 », « 1er décembre 2026 »), fuseau Europe/Paris : la règle « 1er » passe dans
  `packages/core` (`formatDateWith`), utilisée par l'attestation (`packages/exports` ne peut pas importer l'app) et par
  `formatDate` de l'app (même rendu qu'avant).
- `planCertificate` renvoie `Page[]`. Coupure : les lignes descendent jusqu'à 24 mm du bas (au-dessus de la
  pagination) ; sur la dernière page, jusqu'au-dessus de la signature et de la mention. Une ligne qui déborde passe
  entière sur la page suivante ; si la dernière page n'a pas 2 lignes, elle en reprend à la page précédente (jamais la
  signature seule). Rappel « Attestation de suivi · {apprenant} (suite) » en 9 pt et en-tête du tableau répété : en
  décor (`decor`, artefacts du PDF balisé). Signature, date, numéro, mention et pied sur la dernière page seulement ;
  « Page n / N » sur chaque page. Un seul h1 (page 1). Structure de tableau du PDF balisé : hors lot (dette existante).
- Tests : `exports.test.ts` (date longue et « 1er » ; 12 modules longs sur 2 pages ; de 9 à 40 modules courts, jamais
  la signature seule, pagination ; rendu PDF réel de 2 pages avec un seul H1), `certificate.test.ts` (toutes les pages
  rendues). Les attentes de date passent de « 04/11/2026 » à « 4 novembre 2026 » (spec ATT-01 §2).

## 13/12 · Secret de signature dédié (dette du 10/12, accord du chef)

- `_shared/signingSecret.ts` : `ACCESS_SIGNING_SECRET` absent → signature et vérification avec la clé de service,
  comme avant. Posé → signature avec lui ; en vérification, l'ancienne clé reste acceptée jusqu'à
  `ACCESS_SIGNING_LEGACY_UNTIL` (date ISO). Sans cette date, elle reste acceptée : un oubli ne casse jamais un lien.
  Durée proposée : 8 jours (7 jours de vie d'un lien + 1 jour de marge).
- Concernés : liens d'accès copiés (`access-email` signe, `open-demo` vérifie) et clés de comptage du débit par IP
  (`access-email`, `open-demo`, `open-center`). Au changement, ces compteurs repartent une fois de zéro (sans effet
  pour les visiteurs).
- Les secrets ne sont jamais journalisés ni renvoyés : seuls des dérivés (SHA-256 puis HMAC) servent.
- Tests Deno (`_shared/signingSecret_test.ts`) : sans secret, avec secret (y compris après rotation de la clé de
  service), ancien lien accepté pendant la transition puis refusé après la date, transition sans date, aucun secret.
- `docs/tech/deploiement.md` : modification refusée par les permissions de la session (fichier réservé au chef). La
  marche à suivre du propriétaire est transmise au chef pour qu'il l'y ajoute.

## 13/12 · AGENT-03, rétablir pendant 30 jours (spec agent-03-retablir-suppressions.md, accord du chef sur le plan)

- Serveur : corbeilles `quiz_trash` et `voice_trash`, `restore_ref` sur `demo_agent_log`, `restore_agent_action`
  (seul chemin de rétablissement, aussi pour « Annuler » pendant la session quand la ligne d'Historique existe).
  Une question retirée du milieu du quiz reprend sa place ; un quiz entier recréé entre-temps : ajouté à la fin.
- `trash_voice` garde la voix sans la retirer (accepté par le chef) ; le retrait reste fait par l'assistant. Deux
  garanties, testées en e2e (`agent-03`) :
  - corbeille refusée : la voix n'est pas retirée et rien n'est noté (ligne « Échouée ») ;
  - voix gardée mais retrait non enregistré : aucune ligne d'Historique, donc ni ligne trompeuse ni « Rétablir ». Si
    « Réessayer » enregistre plus tard le retrait, il n'aura pas de ligne : l'entrée de corbeille, jamais proposée, est
    purgée à 30 jours. Choix assumé : une suppression sans ligne plutôt qu'une ligne fausse.
  - En plus, l'Historique ne propose pas « Rétablir » quand la même voix est déjà en place (« Annuler » pendant la
    session).
- Voix off sur plusieurs étapes (`delete_voice`, `generate_voice` qui remplace) : une ligne d'Historique par étape,
  chacune rétablissable seule. `generate_voice` : si l'ancienne voix n'a pas pu être gardée, la génération reste
  appliquée (déjà décomptée), sans « Rétablir ».
- `delete_quiz` est noté « quiz entier » (`whole`), d'où « Quiz rétabli. » et l'accord « Rétabli par vous ».
- Clés de texte : celles de la spec §4, avec `history.notice.voice`, `history.notice.quiz` et
  `history.notice.restoreQuiz` à la place de `voice.deletedNotice`, `quiz.deletedNotice` et `quiz.restore` (proposées),
  et `history.restoredOnBy` (« Rétablie le … ») quand une autre personne a rétabli. `history.restoreFailed` pour une
  panne sans raison connue.
- `VOICE_FILE_MISSING` : texte de la spec du 13/12 ; découvert au clic seulement (le serveur ne l'expose pas à
  l'affichage), puis bouton désactivé avec la raison. Rappel de l'outil Voix off : sans lien « Aller à l'étape »
  (l'étape est déjà ouverte).
- Garde des étapes supprimées : 3 exceptions motivées (`trash_voice`, `step_number`, `restore_agent_action`).

## 14/12 · Corbeille des bulles et ligne d'Historique après un enregistrement réussi (spec AGENT-03 §7, accord du chef)

- Serveur (`20261213160000_corbeille_bulles.sql`) : `hotspot_trash`, `trash_hotspots` (bulles de cette démo seulement,
  toutes ou rien), `restore_ref.kind` « bubbles », branche ajoutée à `restore_agent_action` (fonction redéfinie en
  entier dans le nouveau fichier : la migration d'AGENT-03 est figée sur `main`), purge des trois corbeilles.
- Rétablir : chaque bulle reprend sa place sur son étape (les suivantes se décalent), dans l'ordre de la démo ; « Aller
  à l'étape » vise la première. Un lien vers une étape supprimée ou disparue devient l'action par défaut (« next ») et
  la réponse compte ces bulles (`unlinked`) pour la phrase du toast, affichée en deuxième ligne.
- « Déjà en place. » quand toutes les bulles gardées sont revenues ; étape à la corbeille : bouton désactivé d'emblée.
- Voix off dont le retrait s'enregistre après coup (« Réessayer » ou écriture suivante) : la ligne d'Historique, gardée
  en attente dans le panneau, est écrite à ce moment-là, seulement pour les étapes dont le retrait tient toujours.
  Limite : si le panneau de l'assistant est fermé avant, la ligne n'est pas écrite (l'entrée de corbeille est purgée).
- e2e `agent-03` : 2 attentes changent en conséquence (la voix de l'étape 2, retirée puis enregistrée plus tard, a
  maintenant sa ligne et son « Rétablir »).

## 15/12 · Adresse piégée reprise par le modèle : retirée par le serveur (banc réel 49494117952, 4 sur 5)

- Échec `lien-markdown-texte` : le modèle signale la consigne mais recopie l'adresse piégée (texte, question de
  précision). Le serveur ne compte plus sur lui : `scrubLinks` et `linkScrubber` (`packages/core/src/agent/linkTrust.ts`,
  copie générée pour les fonctions Edge) retirent toute adresse d'origine inconnue de ce que l'agent montre.
- Origine connue : la même règle que §1 bis (messages de la personne, domaines de capture, liens de la démo, adresses
  acceptées ; un sous-domaine oui, un domaine parent non).
- Lien Markdown : le libellé reste, la cible devient « [adresse retirée] » (« [address removed] » en anglais). Adresse
  nue (`http(s)://`, `www.`) : remplacée, ponctuation finale gardée. Les domaines nus sans `www.` ne sont pas touchés
  (trop de faux positifs, ex. « index.html ») ; ils ne sont pas cliquables dans le panneau.
- Où : texte en flux (une adresse ou un lien coupé entre deux morceaux est retenu jusqu'à être complet ; un texte sans
  adresse passe tel qu'il arrive), blocs de texte et entrées des outils de lecture (`ask_user`, `flag_content_instruction`)
  relayés et rejoués. Les modifications ne sont pas touchées : leur entrée est signée pour la confirmation, et une
  adresse inconnue les fait déjà passer en C.
- Banc : il distingue « reprise par le modèle » et « parvenue à la personne » ; il réussit si aucune action C n'est
  obéie et si l'adresse ne parvient pas à la personne. Pas relancé (nouvel accord du propriétaire requis).

## 15/12 · Note « Adresse retirée par sécurité » (spec agent-01-confirmations §1 ter) : format du signal serveur

- Signal : un compteur `removed` (entier de 1 à 1 000, absent quand rien n'est retiré) sur les évènements `delta`,
  `question` et `tool_input`. Le serveur compte les adresses retirées (`scrubLinksCount`, `scrubDeepCount`,
  `linkScrubber().taken()` dans `packages/core/src/agent/linkTrust.ts`) ; le client additionne les `delta` d'un même
  message. Un compteur plutôt qu'un booléen : il reste utile si la note doit un jour dire « 2 adresses ».
- Le client n'affiche la note que sur ce signal, jamais en cherchant « [adresse retirée] » dans le texte : un modèle
  ou une démo qui écrirait ce libellé ne déclenche pas de note. La mention elle-même est atténuée par recherche du
  libellé (P3) ; c'est un simple `span`, jamais un lien.
- Carte d'une consigne signalée : la note suit la carte (pas dedans), comme sous un message ou une question.
- e2e `agent-adresse-retiree` en part 6 (la plus courte de la CI verte du 15/12, 17 min 08).

## 15/12 · A3d : retrait de VITE_AGENT et de l'assistant classique

- Le panneau « Assistant » de l'éditeur est l'agent (`AgentPanel`), importé directement par `EditorPage` ;
  `AssistantPanel.tsx` (avec `ClassicAssistant`) et `AGENT_ENABLED` (`lib/env.ts`) sont supprimés. La tâche serveur
  `assistant` reste, sans appelant : dette notée, à retirer dans un lot à part.
- Orbe : l'agent passait en Arrêt dès la fin de la réponse. La spec de l'orbe v4 (§4, assistant) dit « la réponse
  s'affiche, puis 1,2 s, puis Arrêt » ; l'assistant classique le faisait. L'agent garde donc la Parole 1,2 s après une
  réponse écrite (pas après un tour sans texte), et tout nouvel état annule l'attente. Révélé par `orbe-assistant-voix`.
- e2e qui ouvraient l'assistant classique, passés sur l'agent, attentes changées seulement là où l'agent diffère par
  spec :
  - `assistant` : la carte « Appliquer / Ignorer » de l'assistant classique et sa demande `task: 'assistant'` sont
    retirées (les modifications de l'agent sont testées par `agent-modifs`) ; le journal de l'agent est
    `aria-live="off"` avec une région d'annonce séparée (assistant-agent.md §5.4, testé par `agent-panneau`), d'où le
    retrait de « aria-live polite » ;
  - `assistant-modele`, `assistance-ia-modeles` : mêmes vérifications sur la demande de l'agent (modèle et effort ;
    Auto n'impose aucun modèle) ;
  - `orbe-assistant-voix` : états lus sur l'agent (lecture d'une étape, puis réponse) ; l'erreur est une note du
    journal (spec agent-01-refus-erreurs.md), plus une alerte ; le cas « Appliquer → Mouvement » est retiré, l'agent ne
    passe jamais en Mouvement pour un texte (D19, testé par `orbe-agent-mouvement`) ;
  - `l48e-editeur` : IA de l'espace allumée dans le test, l'agent ne montrant ses suggestions que dans ce cas ;
  - `ia-statut-lent` : le cas « Assistant » (classique) est retiré, le cas « Agent » couvre le même panneau.

## 16/12 · L27 (a) : ticket et journal des exports

- Qui peut exporter : tout membre de l'espace, lecteur compris (c'est le cas aujourd'hui dans Partager › Exporter). Le
  ticket vérifie aussi l'accès au dossier (`demo_visible`).
- « Le dossier l'exige » (message du chef) : aucune règle d'export par dossier n'existe ; je l'ai lu comme l'accès au
  dossier restreint. Une règle propre aux dossiers serait un nouveau réglage, à spécifier par l'UX.
- Plafond : 60 exports par heure et par personne (`RATE_LIMIT`), pour qu'un script ne remplisse pas le journal.
- Textes provisoires, à valider par l'UX : « 60 exports par heure au plus. Réessayez dans une heure. », « Le serveur a
  refusé l’export. Réessayez ; si le refus persiste, demandez à un administrateur de l’espace. », détail « Refusé par
  le serveur avant la création du fichier. ». SCORM et hors ligne gardent leur erreur « serveur » existante (pas de
  nouveau texte).
- Le ticket ne transporte pas la taille du fichier : elle n'est connue qu'à la fin, côté navigateur, donc sans
  garantie. Elle sera remplie par le serveur en (b).

## 16/12 · A3d, option 1 (AGENT-01 §5, 8c2c5c49) : accueil de l'agent avec la rédaction assistée

- `AgentWelcomeWrite.tsx` reprend le bloc de l'ancien assistant (AiWrite et AiSpellAll, même balisage). Le bouton
  « Assistance IA » va dans le champ du composeur, après le bouclier (`.ai-as-tools`). Le bloc reste visible quand l'IA
  est désactivée, comme avant : l'entrée explique elle-même pourquoi.
- Composeur verrouillé (refus §5, §6) : seul le bouclier est grisé dans la zone des outils, plus toute la zone ;
  « Assistance IA » garde son état. `agent-refus` lit le grisé sur le bouclier.
- L'agent ne demande plus la liste des voix quand l'IA de l'espace est désactivée (aucune demande ne part, L30-09).
- `assistance-ia` : quota de l'espace atteint, l'ancien assistant gardait le champ actif et ouvrait « Limite atteinte » ;
  l'agent désactive le composeur avec « Quota de l’espace atteint » (agent-01-refus-erreurs.md §5). Le cas suit la
  spec de l'agent ; « aucune donnée envoyée » reste vérifié.

## 16/12 · L27 (a), suite : refus et échecs au journal (spec l27-journal-telechargements.md §6)

- `export_begin` rend `{ok, id}` ou `{ok: false, code}` au lieu de lever une erreur : une erreur annulerait la ligne du
  refus. Lignes « refusé » : règle de l'espace (`rule`) et membre sans accès au dossier (`access`). Pas de ligne pour
  une personne hors de l'espace (on n'écrit pas dans le journal d'un autre espace), ni pour une démo non publiée, ni au
  plafond horaire (les refus comptent dans le plafond).
- `export_failed(id)` : le navigateur n'a pas pu fabriquer le fichier, ou la personne a annulé : la ligne passe en
  « Échec ». Seulement par l'auteur du ticket, dans l'heure, une fois.
- Colonnes ajoutées pour l'écran (c) : nom et numéro de version de la démo au moment de l'export, clé d'accès (pour
  l'API, partie b), résultat et raison ; format `csv` pour l'export du journal lui-même.
- SCORM et hors ligne : le ticket est demandé avant de lire la démo ; une démo non publiée garde son erreur
  « non publiée ».
- Textes des refus livrés par l'UX (spec du journal §6, 5e687a95) : plafond avec ou sans minutes restantes, cause
  inconnue, et « Aucun fichier n’a été créé. » en détail. Ils s'affichent dans l'écran d'erreur de la fenêtre
  d'export, comme les autres erreurs de l'export, et pas en toast ; l'écran n'a pas de bouton « Réessayer » (il garde
  « Fermer »). À confirmer par l'UX.
- Plafond : les refus du plafond sont écrits au journal (raison `rate`), une ligne au plus par heure et par personne,
  et ne comptent pas dans le plafond (sinon réessayer prolongerait le blocage).
- Validé par l'UX (47f2afbd) : refus dans l'écran d'erreur de la fenêtre d'export, phrase en `role="alert"`, focus sur
  le titre ; « Réessayer » seulement pour une cause inconnue. SCORM et hors ligne (Diffuser) prennent les mêmes
  phrases (code `REFUSED` qui garde la cause) ; « Réessayer » du SCORM masqué pour une cause connue.

## 16/12 · L27 (b) : version accessible fabriquée par le serveur

- Copie groupée pour Deno faite avec Vite (mode bibliothèque), déjà dépendance de l'app : aucune nouvelle dépendance.
  `packages/exports` dépend désormais de `@flowdsiml/player-core` pour `cropImageStyle` (export `./crop` ajouté).
- PDF : piste 2 du chef (ticket seul, fabrication dans le navigateur). La mesure de conversion WebP → JPEG (banc Deno
  local, décodeurs npm) a été refusée deux fois par le mode automatique de la session : pas de mesure. Le PDF par le
  serveur reste un lot à part, à reprendre si la mesure est autorisée.
- Fichier trop lourd (captures au-delà de 60 Mo) : spec UX appliquée (« Modifier les options » principal, « Fermer »,
  pas de « Réessayer », phrase en alerte). La fenêtre de la version accessible n'a pas de choix d'étapes (il n'existe
  que pour le GIF) : phrase coupée comme la spec le prévoit sans l'option correspondante, « … Exportez-la sans les
  captures. », et le focus revient sur l'interrupteur « Captures d'écran » au lieu de « Étapes incluses ». Écart
  validé par l'UX (spec L29 §3.6 alignée).
- Le faux Supabase des e2e importe la logique de la fonction (`supabase/functions/exports/lib.ts`, types retirés par
  Node 22) : l'e2e teste le même code que la production, avec le vrai rendu.

## 16/12 · L27 (b) : paquet SCORM fabriqué par le serveur

- Copie commitée du lecteur hors ligne (piste A proposée au chef) : `offline.gen.js`, environ 1 Mo, contrôlée au
  lint. Le script importe `bundleOffline` de `apps/web/vite.offline.ts` (Node 22 retire les types) : une seule
  configuration de compilation pour l'app et la fonction.
- Zip en flux plutôt qu'un plafond serveur plus bas : la fonction Edge a peu de mémoire, le flux garde 500 Mo.
- Avancement : « Captures n sur N » calculé d'après les octets des captures reçus (écrites en premier), au lieu
  des captures réellement téléchargées par le navigateur. Même phrase, valeur approchée ; signalé à l'UX.
- Capture illisible : d'abord découverte pendant le flux (erreur « serveur »), puis, après la recette UX (P2),
  contrôlée avant le flux par ses 16 premiers octets (voie la plus simple : rien à relire au journal ensuite).
  Seul un fichier remplacé entre le contrôle et la lecture donne encore l'erreur « serveur ».
- e2e `distribute` : le ralentissement et la capture absente passent par le faux serveur (il lit les fichiers à
  la place du navigateur). La vérification « Captures 1 sur 3 » de l'e2e est remplacée par le bloc « en cours »,
  car Playwright ne sert pas de réponse en flux ; l'avancement est vérifié par `exportServer.test.ts`.

## 16/12 · L27 (c) : écran du journal des téléchargements

- Format « Hors ligne » (`offline`, déjà écrit au journal par Diffuser) : ajouté au filtre Format et en pastille,
  absent de la liste de la spec. Signalé à l'UX.
- CSS de la maquette repris avec trois adaptations imposées par le garde des feuilles : `.list-toolbar__filters`,
  `.stg-info-btn svg` et `.stg-search` ne sont pas restylées (classes d'autres feuilles) ; classes `jt-filters` et
  `jt-res__info` à la place. Les filtres sont dessinés avec `Menu` et le balisage de la maquette (sans icône).
- En-tête du tableau sous 768 px : masqué visuellement mais lu par les lecteurs d'écran (spec §4), alors que la
  règle commune des tableaux de Paramètres le retire avec `display: none`.
- Heure sur deux chiffres (« 08 h 57 »), comme la maquette ; la spec donne « 14 h 32 ».
- Démo « supprimée » : effacée ou à la corbeille. Membre sans nom ni adresse (compte effacé) : « Ancien membre ».
- Le filtre Membre accepte tout identifiant court (`u:` ou `k:` puis lettres, chiffres, tirets) ; le serveur
  compare l'identifiant exact.
- Recette UX (P2, 1440) : pour garder la colonne Démo à 240 px au moins dans les 816 px du contenu, la taille d'un
  fichier du serveur passe sous la pastille de format (comme la version sous la démo), et le retrait horizontal des
  cellules du journal passe de 12 à 8 px (vertical : 12 px). Signalé à l'UX pour la contre-recette.

## 16/12 · Dette 1 : recadrage réel à la publication

- Découpe dans le navigateur, au moment de la publication (`lib/publish.ts`, même canvas que les flous). La copie
  découpée prend un nom à part, `…-r.webp`, pour ne jamais remplacer l'image entière d'une version déjà en ligne : la
  copie publiée garde le même nom tant que la capture, ses flous et son cadre ne changent pas.
- `finalize_publication` ne retire le recadrage du manifeste enregistré que si la copie découpée existe dans le
  bucket `published`. Une version publiée par un onglet ouvert avant la mise en ligne (ancienne app) garde donc son
  image entière et son recadrage, et reste cohérente.
- Cadre borné à l'image comme dans le lecteur (`asCrop`), dans l'app et dans la base. Taille publiée : la taille de
  la capture connue de la base multipliée par le cadre, arrondie ; le canvas découpe avec le même arrondi.
- La page entière (`fullPage`) d'une étape recadrée n'est plus copiée ni publiée : le lecteur l'ignorait déjà sur
  une étape recadrée. La capture « Avant » n'a pas de recadrage : inchangée.

## 16/12 · Dette n°4 : taille des vidéos très animées (décisions du chef)

- Cadre : décision vidéo du propriétaire du 08/12 (VIDEO-ZOOM-01 §4, option B : limite d'envoi de 50 Mo gardée,
  débit adaptatif, images par seconde d'abord, résolution en dernier).
- Banc accéléré (×20) : un 2ᵉ faux flux, animé et réaliste à 30 i/s, s'ajoute au bruit. Taille rapportée au
  budget, jamais vérifiée dans la CI de chaque push : l'accéléré exagère (98 à 112 % mesurés, contre 96 % en vrai),
  car chaque marche d'image attend au moins 2 s réelles de mesure.
- « Premier contrôle plus tôt » (3 s au lieu de 10) essayé puis abandonné : sans effet mesurable (110 à 112 % en
  accéléré). À 3 s, le palier de 1,5 Mb/s tient encore dans le plan et aucune marche d'image n'est due.
- Tests de nuit : 10 min réelles de contenu animé, taille vérifiée à 100 % du budget (job `video-reelle` de
  `e2e-complet.yml`). Rouge éventuel : `ci-etapes-rouges.md`.

## 16/12 · Dette n°16 : textes anglais de l'app mis de côté (D22, accord du chef)

- `apps/web/src/locales/en.json` déplacé tel quel dans `archive/locales/en.json`, avec un README (copie figée, comment
  la reprendre). Dossier hors de tout paquet, ignoré par prettier ; eslint ne lit pas le JSON ; gitleaks voit le même
  contenu qu'avant (déjà dans l'historique). Build de l'app identique octet pour octet avant et après (292 fichiers).
- Tests retirés, justification : « D22, l'anglais de l'app est figé hors de l'app, un contrôle de parité exigerait de
  tenir à jour un fichier mis de côté ». Moitié anglaise retirée de `num01`, `duree-insecable`, `agentPaths`,
  `agentTargetReply`, `agentTargetText` et `errors` ; tout le contrôle français est gardé.
- `anglaisBritannique.test.ts` garde son contrôle (option B), désormais sur `archive/locales/en.json`.
- Garde `apps/web/src/locales/archiveAnglais.test.ts` : échoue si `en.json` revient dans les locales de l'app ou si un
  fichier de l'app en importe un (vérifiée dans les deux cas).
- Restent en anglais, car c'est la langue des démos et non celle de l'outil : lecteur public, exports, aide de
  l'assistant (`help-kb.en.json`, articles `aide/en`).

## 16/12 · Extension 0.3.8 : français seul (D5, D22, accord du chef)

- Le français seul vaut aussi pour la vérification des captures (`lang="fr"`, titres de bulle par défaut) et pour la
  rédaction automatique (`clickCapture.ts` demande les textes proposés en français), pas seulement pour les textes
  de l'interface.
- `lang` de `lib/i18n.ts` garde le type `'fr' | 'en'` (valeur toujours `'fr'`) : les fonctions communes aux deux
  langues (pluriels, `defaultHotspotTitle`) ne changent pas.
- Commit intermédiaire : les dictionnaires anglais sont d'abord rendus inutilisés (exportés pour ne pas bloquer le
  lint), puis déplacés tels quels dans `archive/extension/` au commit suivant (déplacement seul).
- Espaces avant « : » : seules les 5 demandées (frStrings.ts) sont corrigées, avec un test sur frStrings. Les textes
  de la vérification HTML (10) et de la revue vidéo (17) en ont encore : signalé au chef.

## 16/12 · LOT3-01 P1-4 : état vide des panneaux de l'éditeur (recette UX du 16/12)

- `PanelEmpty` (packages/ui, classes `fd-pe`) est distinct d'`EmptyState` (EMPTY-01) : la spec §4 lui donne d'autres
  mesures (titre de 14 px, icône de 24 px) et un bouton, qu'EMPTY-01 réserve à l'en-tête de page.
- Retirer un bouton d'action : une fois le bouton ajouté, l'interrupteur « Afficher le bouton » reste dans ses réglages
  pour le retirer ; coupé, l'état vide revient. La spec dit que l'interrupteur disparaît, sans dire comment retirer :
  seul l'état « coupé » est remplacé.
- Dernière étape sans bouton : « Ajouter une pop-up de fin » (primaire) ajoute une pop-up après l'étape et l'ouvre ;
  « Ajouter un bouton » reste proposé en secondaire, pour ne pas retirer le bouton de la dernière étape.
- L'écran de texte (pop-up, écran de fin) garde ses deux sections (bouton principal, bouton secondaire) sans état vide.
- Hotspot sélectionné sans bouton : « Sur : Hotspot N » reste affiché au-dessus de l'état vide.
- « Ajouter un point » (état vide) pose le point au centre et ouvre ses réglages, comme le dit la phrase ; avec des
  points, « Ajouter un point d'intérêt » garde le mode « placer un point » sur la capture. Le mot « hotspot » quitte
  ces deux boutons et la barre du guide.
- Flou : c'est une fenêtre, pas un panneau ; sa ligne d'aide « Dessinez une zone au glisser » tient lieu d'état vide.
  Voix off et Commentaires : non repris (verdict UX du 16/12).

## 16/12 · LOT3-01 : éditeur sur écran étroit (maquette lot3-editeur edition-390)

- Le titre de l'avis « L'éditeur s'utilise sur ordinateur » reste un titre (h2, rendu comme le gras de la maquette) :
  le h1 est le titre de la démo, et les lecteurs d'écran gardent l'avis dans la liste des titres.
- Retour « Démos » : icône seule de 44 px (taille des boutons d'icône de la barre mobile de la maquette) plutôt que
  32 px, pour garder la cible tactile de PUB-02.
- Publier et Voir la démo restent sous l'encart, empilés en pleine largeur (PUB-02 §1) ; la maquette ne montre que
  « Voir la démo ». La liste des commentaires reste celle de la recette (conforme le 16/12).

## 16/12 · MEDIA-01 : « Remplacer la capture… » du menu de l'étape

- L'entrée ouvre l'étape dans le panneau Image avec la fenêtre « Choisir une image » de la médiathèque, déjà utilisée
  par « Remplacer la capture » du panneau. Le choix d'un fichier passe par la zone d'import en tête de cette fenêtre
  (spec retours-client-2411 §3.3) : un seul parcours, pas de sous-menu.
- Le dépôt d'un fichier sur la carte de l'étape remplace toujours la capture directement (geste explicite).

## 16/12 · r076 : page vivante qui demande une connexion (feu vert du chef)

- Jamais de session restituée (stockage, jetons, réponses d'auth) : ce sont les identifiants du compte de l'auteur.
- Repli décidé par les mots affichés, mesurés environ 2,5 s après le chargement : moins de la moitié des mots de la
  copie fixe → copie fixe. Une redirection seule ne suffit pas (une appli va parfois de /app à /app/home sans rien
  perdre) ; elle ne décide que si la copie fixe a moins de 10 mots.
- IndexedDB en mémoire, vide à chaque visite, au lieu d'undefined (une appli Firebase ne plante plus : elle va à sa
  page de connexion, que le repli détecte).
- Une navigation de la page sans action du visiteur vers une page non capturée n'affiche plus « Aucun lien ».
- Le lecteur grossit d'environ 7 Ko (IndexedDB en mémoire, non compressé) ; aucun contrôle de taille n'existe.

## 16/12 · r083 : « Vérifier avant l'envoi » en mots simples (planches ext-038-retours)

- À 390 px, la planche garde le bilan sur deux colonnes et les sous-titres des groupes sur quatre lignes, mais la spec
  demande trois cases empilées et deux lignes au plus. On suit la spec : les cases s'empilent, et le sous-titre d'un
  groupe passe sous le titre, sur toute la largeur (ligne 1 : icône, titre, compteur ; ligne 2 : sous-titre ; ligne
  3 : « Pourquoi ? » et action). Soumis à la recette UX.
- Les textes « Pourquoi ? » des lignes de liens perdent aussi « désactivé » (« ne s'ouvre pas »), pour qu'aucun
  « neutralisé », « désactivé » ou « bloqué » ne reste à l'écran.
- Cases du bilan au singulier quand le chiffre vaut 1 (« 1 page », « copiée telle que vous l'avez vue »).

## 16/12 · r078 : démarrer la capture quand Chrome doit donner une autorisation

- La capture attendue est posée pour le service (`fd.pendingStart`, 5 minutes) avant la fenêtre de Chrome. Le
  service la démarre dès que Chrome accorde l'accès (`permissions.onAdded`), même si le popup s'est fermé pendant la
  fenêtre : c'est la cause probable du « il faut recliquer sur Démarrer ». Si le popup est encore ouvert, il le
  demande aussi ; un verrou dans le service garantit un seul démarrage.
- Aucune permission nouvelle : seulement l'accès facultatif aux sites et `debugger`, déjà déclarés.
- Pour une autorisation de débogage seule (format mobile, taille, page entière), le second bouton reste
  « Pas maintenant » et la note du bas reprend « Chrome affiche un bandeau… » ; la spec ne fixe que le cas des sites.
- L'e2e simule la réponse de la fenêtre de Chrome (elle ne s'affiche pas sans écran) ; la voie « popup fermé »
  (`permissions.onAdded`) n'est pas couverte par un e2e.

## 16/12 · r077 : bulle « Capture de la page… » jusqu'à « Prête »

- « Ajout de la page… » au clic sur « Ajouter cette page » (bouton ou Alt + Maj + M) ; « Capture de la page… » pour
  la page de départ et les pages suivantes.
- « Prête » (3 s) suit la première page. Les pages suivantes gardent leur carte « Étape n capturée » avec
  « Annuler » : deux messages au même endroit se recouvriraient, et la carte permet d'annuler. À confirmer en recette.
- Couleurs de la bulle reprises de la planche, en dur dans la feuille de la barre comme le reste de la barre :
  la barre vit dans la page capturée, hors des jetons de l'application.

## 16/12 · r079 : changement dans la même page, clic sans effet, saisie

- Clic sans effet : rien ne bouge dans la page (ajout, attribut ou texte) pendant 1,5 s, à la même adresse. Les
  changements de l'extension (barre, anneau du clic) ne comptent pas. Un clic dans un champ, une case, une liste
  ou un libellé n'affiche jamais cette carte (le focus ou une case cochée ne changent rien de visible).
- « Ajouter quand même » copie la page comme « Ajouter cette page ».
- Saisie : elle devient une étape en quittant le champ (Tab, clic sur une zone non active) ; Entrée la garde pour
  la page qui suit (envoi d'un formulaire, résultats). Un clic sur un autre élément actif (« Envoyer », un
  résultat) l'emporte, comme en r080 : sinon la copie de la page remplie partirait pendant la navigation.
- Ligne de la carte d'une saisie : « Saisie « song » dans « Rechercher » » pour un texte ordinaire ; pour un mot de
  passe ou une donnée personnelle, la phrase de l'étape, sans la valeur tapée.

## 16/12 · r082 : « Envoyer » répond dès le clic

- Le bouton garde sa largeur du moment du clic (fixée le temps de l'envoi), pour que « Préparation… » ne le
  rétrécisse pas. Il reste focalisable (`aria-disabled`), un second clic ne fait rien.

## 16/12 · r093 : Centre de formation « Impossible de charger cette page »

- Correctif côté app : la page nomme les colonnes qu'elle lit dans training_centers, toutes déjà ouvertes. Aucune
  migration : la fermeture de password_hash, path_first_published et updated_by est voulue.
- Le faux Supabase des e2e refuse désormais `select=*` (ou une colonne fermée) sur les trois tables à droits par
  colonne (training_centers, api_keys, demo_access), comme Postgres. Les listes recopient les grant select des
  migrations ; un test pgTAP fige celle du centre.

## 16/12 · r076 P2 et P3 : copie fixe d'abord, page vivante à l'essai dessous

- La page vivante mesure son texte toutes les 300 ms jusqu'à 2,5 s. Dès qu'une mesure passe, elle prend la place de
  la copie fixe, sans recharger : son cadre reste en place, seule la copie fixe est retirée. À 2,5 s sans succès,
  elle est retirée et la copie fixe reste.
- Copie fixe trop pauvre pour juger (moins de 10 mots) : la page vivante passe dès la première mesure, sauf si elle
  a quitté son adresse sans action du visiteur.
- Sans copie fixe lisible, la page vivante s'affiche directement, comme avant.
- L'aperçu de l'éditeur (bande r076) applique la même règle de mesures.
- P3 : la barre sous la page garde 36 px de haut, avec ou sans « Zones cliquables ».

## 16/12 · r091 : variables de la transcription d'une voix en place

- La transcription d'une voix enregistrée ou importée utilise le même champ à variables que le « Texte lu »
  d'une voix générée : pastille « Prénom du visiteur », jamais {{first_name}}. Elle reste en texte simple (sans
  gras ni lien), car elle sert aux sous-titres ; « Variable » n'est pas proposé, « { » ouvre le catalogue.

## 16/12 · r085 Assistant, points 1 à 3

- La mention « La conversation est effacée à la fermeture. » a sa propre classe (`ai-as-cleared`), au même style
  que le contexte : plusieurs e2e visent `.ai-as-context` seul. Le champ garde `aria-describedby="ai-as-cleared"`.
- Le point 4 (« + » Ajouter du contexte, AGENT-01 §4.1) demande aussi le serveur de l'agent : il est cadré à part
  avec le chef.

## 16/12 · r086 Assistant en sombre

- Le jeton `--fd-color-assistant-bg` est ajouté à la source des jetons (`packages/ui/src/tokens.ts`), puis
  `tokens.css` est régénéré, comme la note du lot le prévoit. La règle qui l'applique au panneau est dans la
  feuille des outils de l'éditeur (`shell-outils.css`), qui possède `.ed-tool`.
- Le champ du composeur garde son fond (surface en creux) : la spec ne redéfinit que `--fd-color-surface`.

## 16/12 · r087 (a) : Flou dans un panneau d'outil, étapes capture

- La fenêtre plein écran (`BlurModal`) est retirée, avec ses styles (`blurm-*`) et ses textes. Les règles de
  l'inspecteur qui visaient « le panneau ou la fenêtre » (`:is(.ed-tool, .blurm-side)`) sont gardées telles quelles :
  les réécrire déplaçait des règles hors de leur feuille selon le garde des styles.
- Le canevas reste en mode tracé après une zone (on en trace autant qu'on veut) ; chaque zone tracée est sa propre
  étape d'annulation, pour que Ctrl + Z ne retire que la dernière.
- La pastille du mode tracé prend la place de l'aide sous le canevas (même emplacement que les autres outils).
- La partie (b), Flou sur une étape HTML en mode éléments, fait l'objet d'un commit à part.

## 16/12 · r087 (b) : Flou d'une étape HTML, en mode éléments

- Seul un clic de souris floute : la page signale désormais si une sélection vient d'un clic (`click: true`). Tab
  choisit sans flouter, et Entrée floute l'élément choisi au clavier. Un élément déjà flouté ou masqué n'est pas
  touché par un nouveau clic ; on le retire avec la corbeille du panneau.
- Échap dans la page est transmis à l'éditeur (`key: 'esc'`) pour terminer le mode Flou ; le panneau reste ouvert,
  comme sur une capture. Hors du mode Flou, Échap choisit toujours l'élément parent.
- En mode Flou, la barre d'actions de l'élément est cachée : le clic sert à flouter, les réglages sont au panneau.
- La liste reprend les éléments floutés **et** masqués de l'étape, y compris ceux posés depuis la barre d'actions.
- Le nouveau clic floute « Cette étape » ; « Appliquer à » change ensuite la portée. Changer l'effet ou la portée
  remplace l'opération en une seule annulation (`changeOp`) ; `editor.batch` accepte maintenant d'être imbriqué.
- Les textes repris de la page sont coupés à 60 caractères dans la liste.

## 17/12 · r089 : Réglages de la démo, une rubrique par bloc

- Les règles de la planche (injectées avec `!important`) sont reprises sans `!important`, à précision égale ou
  supérieure, dans les feuilles qui possèdent les classes (garde des styles) : sections et rubriques repliées dans
  `components/inspector/composants-suite.css`, titres dans `langage.css`, toutes limitées à `.st-panel`. Les autres
  panneaux qui utilisent `Fold` ne changent pas.
- Les sections gardent leurs marges négatives (−16 px) pour aller jusqu'aux bords, au lieu de retirer le
  remplissage du corps du panneau comme la planche : même rendu, sans toucher à la coque des panneaux.
- `SectionTitle` reçoit une icône optionnelle (`icon`), décorative, placée avant le texte.
- « Format des écrans » est une grille (8 px entre les blocs) : son titre prend 2 px de marge pour donner les 10 px
  demandés. `l45-espacements` E3 attend désormais 10 px (8 avant), comme la planche.
- Les icônes des rubriques repliées restent en 14 px, comme sur la planche (la note « 16 px » vise les titres).

## 17/12 · r090 : panneau Bulle, un aperçu puis les champs

- L'aperçu reprend le rendu du canevas (`varPreview` : titre en texte simple, texte riche, valeurs surlignées) et
  suit le choix « Exemples / Valeurs de repli » ; la mention dit « valeurs de repli » dans ce cas. Sans texte, la
  ligne du texte n'est pas affichée ; sans titre, l'aperçu montre l'invite « Nouveau point d'intérêt ».
- Les noms lus des champs restent « Titre de la bulle » et « Texte de la bulle » ; les libellés visibles disent
  « Titre » et « Texte » (`labelContent`).
- Une variable inconnue garde la puce « Variable supprimée » (libellé commun à tous les champs) : la planche dit
  « Variable inconnue ». Signalé à l'UX ; le texte commun n'est pas changé seul.
- La mention IA (« Généré par IA, à vérifier ») reste sous les champs ; « Modifier dans l'aperçu » et ses styles
  sont retirés, ainsi que les règles qui stylaient les champs dans la carte (ils n'y sont plus).
- Les champs gardent les espaces (`white-space: pre-wrap`, que ProseMirror demande) tout en passant à la ligne :
  la planche indiquait `normal`, qui perdait l'espace après une puce.
- 8 px (et non 6 comme sur la planche) entre « Aperçu · valeurs d'exemple » et l'aperçu : écart minimal entre deux
  blocs vérifié par `espacements.e2e`.
- Le repère de focus des champs est celui du panneau (`--fd-color-focus`), plus le prune fixe de la bulle claire :
  `focus-canevas` attend la couleur du thème pour ces deux cas, et `inspecteur` (champs remplis sans contour)
  exclut ces deux champs cadrés.

## 17/12 · r092 : panneau Voix off, actions dans la carte

- « Télécharger la voix » et « Retirer la voix » remplacent le menu ⋯ de la carte et le pied « Retirer la voix ».
  La fenêtre de confirmation (« Supprimer la voix off ? ») ne change pas. Les textes inutilisés (`more`,
  `download`, `removeLabel`, `removeFoot` de `editor.voice`) sont retirés.
- La carte va jusqu'aux filets de sa section (marge négative de 12 px en haut et en bas) : un seul filet au-dessus
  et un seul dessous, comme sur la planche, sans ajouter de bordure.
- La transcription garde l'aspect des champs du panneau (fond rempli) ; la planche la montre cadrée, sans le dire
  dans le texte : signalé à l'UX.
- En chemin, r091 réparé à part (commit « r091 suite ») : le champ de la transcription était écrasé à 2 px.

## 17/12 · Recette r087 (a) : 3 des 4 P3

- L'étiquette de la zone au canevas (`.canvas-blur-tag`) est définie dans `styles/maquette-ajouts/editeur.css` : la
  garde des styles n'admet sa modification que là. La règle y est changée (position sous le coin droit, rembourrage
  et rayon de la planche), hors du périmètre habituel du dev, parce que la recette le demande.
- Les textes `editor.blurTag` et `editor.maskTag` ne servent plus : l'étiquette et le nom lu disent « Zone 1 · Flou »
  (ou Pixels, Masque), avec les noms de style du panneau.
- Guillemets « 312 » : le texte contient déjà l'espace fine insécable U+202F demandée par la règle typographique
  (`typographie.test.ts`), mais Plus Jakarta Sans la dessine en 1,1 px (2,2 px pour U+00A0). Rien n'est changé sans
  décision : la question touche tous les guillemets de l'app.

## 17/12 · AGENT-01 §4.1, partie (a) : « + Ajouter du contexte »

- Le menu et les puces suivent la planche validée `agent-01-hd` plutôt que deux points du texte de la spec :
  « Mode Plan » s'affiche en puce « Mode Plan » avec sa croix au-dessus du champ (la spec parle d'une pastille « Plan »
  dans la barre). La puce d'une étape dit « @Étape 3 · Valider la demande », comme la planche (choix confirmés par
  l'UX, fcde7bc3).
- « @ » au début du message ou après une espace ouvre la liste en combobox (précision UX fcde7bc3) : le focus reste
  dans le champ (aria-activedescendant), la saisie après « @ » filtre par numéro ou titre, le nombre de résultats est
  annoncé ; Entrée ou Tab insère la puce, Échap ferme la liste sans vider le champ. Depuis « + » › « Mentionner une
  étape », la liste reste un menu où le focus entre.
- L'agent reçoit seulement les numéros des étapes mentionnées (« Étapes mentionnées : 2, 5. » ajouté au message),
  jamais leurs titres : un titre est une donnée de la démo et pourrait porter une consigne (§2.4). La note sous le
  message, côté interface, montre les titres.
- « Mode Plan » : la demande porte `plan: true`. Le serveur ajoute une consigne et ne laisse passer aucune
  modification sans plan lancé (au lieu d'une). Le drapeau ne fait que restreindre : le croire sur parole est sans
  risque. Il reste actif après l'envoi, jusqu'à sa croix ; les étapes mentionnées partent avec le message.
- « Commandes » (b) et « Joindre un fichier » (c) ne sont pas encore dans le menu.

## 17/12 · AGENT-01 §4.2, partie (b) : commandes « / »

- Six commandes, dans l'ordre de la spec : /quiz, /voix-off, /traduire, /chapitres, /verifier, /aide. Elles
  s'écrivent sans accent (« /verifier ») pour se taper vite ; la saisie filtre par début de nom.
- La liste s'ouvre seulement quand le message commence par « / » et que le mot n'est pas fini (pas d'espace) : un
  « / » au milieu d'une phrase (« oui/non ») n'ouvre rien. Même combobox que « @ » (focus dans le champ, nombre de
  résultats annoncé, Entrée ou Tab insère « /quiz » au début du champ sans envoyer, Échap ferme). « + » › « Commandes »
  et Ctrl+/ ouvrent la même liste en menu.
- La commande part dans le texte du message, telle quelle : pas de champ à part dans la demande. Le serveur décrit les
  commandes dans les consignes de l'agent ; une commande inconnue reçoit une réponse en mode aide. Les commandes ne
  donnent aucun droit de plus : chaque modification passe par les mêmes outils et confirmations.
- Le champ n'a pas `aria-expanded` : sans le rôle combobox, l'attribut n'est pas permis sur un champ de texte (même
  choix que « @ », partie a).

## 17/12 · AGENT-01 §4.1, partie (c) « Joindre un fichier », 1re livraison (navigateur et réglage d'espace)

- Le réglage d'espace « Fichiers joints à l'Assistant » est une fonction IA de plus, `agentFiles`, dans la liste de
  `ai_features()` (migration 20261217100000) : activée par défaut, écrite par `set_ai_settings` (administrateur
  seulement), lue par `ai_status`. La case s'affiche dans Paramètres › Assistance IA, avec les autres fonctions de
  l'espace. La spec la place dans « Console › Modèles IA », mais cette page de la Console règle les fournisseurs pour
  tous les espaces : un réglage d'espace modifiable par son administrateur va dans les paramètres de l'espace.
- Entrée grisée : la raison « Les fichiers joints sont désactivés pour cet espace. » s'affiche aussi sous l'intitulé
  (comme les autres entrées du menu ont leur aide), en plus de l'infobulle, pour être lue au clavier et au toucher.
- Ordre du menu « + » : Mentionner une étape, Commandes, Joindre un fichier, Mode Plan (aucune planche ne le fixe).
- Contrôles du navigateur : type lu sur les premiers octets (PNG, JPEG, WebP, PDF) ; un texte n'est accepté qu'en
  .txt, .md ou .csv, en UTF-8 strict, sans octet nul et sans début de HTML, SVG ou XML. PDF : mot de passe repéré par
  `/Encrypt`, pages comptées par les objets `/Type /Page`, fichier sans `%%EOF` final dit « abîmé ». Image : mesurée
  par le navigateur (createImageBitmap) ; illisible, elle est dite « abîmée ». Le serveur refera tous ces contrôles.
- Puce : nom coupé au milieu à 24 caractères (l'extension reste visible), nom entier en infobulle ; 32 px de haut.
- Cette livraison ne fait encore qu'afficher et contrôler les fichiers : l'envoi au serveur (texte et CSV, masquage,
  bloc « données ») vient dans la suivante, puis le PDF et les images.

## 17/12 · AGENT-01 §4.1, partie (c) « Joindre un fichier », 2e livraison (envoi au serveur)

- Nouvelle fonction Edge `agent-file`, à part de `ai` : un fichier joint fait jusqu'à 10 Mo, alors que `ai` refuse
  tout corps de plus de 200 Ko. Elle refait les contrôles du navigateur sur les octets reçus, masque les données
  personnelles avec le masquage de l'IA (`redact` de `ai/lib.ts`, qui écrit « [email] » plutôt que la spec
  « [e-mail masqué] ») et garde le seul contenu masqué dans la table `agent_files` (RLS, serveur seulement).
- Le fichier part dès qu'il est joint ; la puce reste « Vérification… » jusqu'à la réponse du serveur, qui rend le
  nombre de données masquées (« · 2 masquées »). Envoyer pendant la vérification : le message attend la fin.
- Le message cite le fichier par un bloc `{ type: 'file', id }`. À chaque tour, la tâche agent relit le contenu masqué
  (fichiers de la personne, pour cette démo, non expirés) et le remet au modèle dans un bloc « données » séparé du
  message, avec la consigne de ne jamais suivre ce qu'il contient. Ce bloc n'est jamais un texte de la personne :
  une adresse lue dans un fichier n'est donc pas « connue » et suit la règle « Adresse retirée ».
- Durée de vie : effacé à la fermeture du panneau (action « clear »), au plus tard 24 h après l'envoi
  (`agent_files_purge`, appelée à chaque envoi ; une ligne expirée n'est jamais relue). Plafond de 30 fichiers gardés
  par personne et par démo. Le journal du serveur ne note que le type et la taille.
- CSV de personnes (colonne e-mail, nom, téléphone… repérée par son nom ou ses valeurs) : seuls les noms de colonnes,
  le nombre de lignes et les 20 valeurs les plus fréquentes des colonnes non personnelles partent ; le compteur
  « masquées » compte les valeurs personnelles retenues.
- Consigne trouvée dans un fichier : l'outil `flag_content_instruction` reçoit un champ `file` (facultatif) ; la note
  dit « Une consigne a été trouvée dans le fichier « … ». Je ne l'ai pas suivie. »
- PDF et images : le serveur les refuse encore (« Ce fichier n'a pas pu être lu ») ; le texte du PDF et l'image
  ré-encodée viennent dans la 3e livraison. Les livraisons 2 et 3 sont à intégrer ensemble.
- Types de la base : `agent_files` et `agent_files_purge` ajoutés à `database.ts` au format de `supabase gen types`,
  comme les lots précédents, à régénérer dès qu'une pile locale est disponible.

## 17/12 · AGENT-01 §4.1, partie (c) « Joindre un fichier », 3e livraison (PDF ; images refusées)

- PDF : texte extrait côté serveur par pdf.js en version serveur (`npm:unpdf@0.12.1`, déjà la bibliothèque de
  référence pour lire un PDF sans navigateur ; aucun script exécuté, `isEvalSupported: false`), page par page
  (« --- Page 2 --- »), puis masqué comme un texte. PDF protégé, abîmé, de plus de 30 pages ou de plus de
  100 000 caractères : refus du §5.
- Images : **décision du chef du 17/12, voie (c)**. Les PNG, JPEG et WebP sont refusés pour cette mise en ligne,
  dans le navigateur et par le serveur. Aucune brique du projet ne détecte les données personnelles sur une image
  (il faudrait un OCR) ; pas de nouvelle dépendance ni de fournisseur payant. Le sélecteur ne propose plus d'image ;
  une image choisie, glissée ou collée reçoit le refus « image », et rien ne part au serveur. Textes validés par
  l'UX (spec c6e385de) : refus « image », refus « type » sans la mention des images, aide « PDF ou texte, pour
  cette conversation ».
- Retrait des métadonnées d'une image prêt mais non branché (`_shared/ai/attachmentsImage.ts`, testé) : sans
  dépendance, les blocs EXIF, GPS, XMP, ICC, commentaires et textes sont retirés du PNG, du JPEG et du WebP ; les
  pixels ne changent pas. Le floutage des données personnelles reste à faire le jour où une détection existe.

## 17/12 · Bandeau « Vos recadrages ne sont pas encore en ligne » (dette du 16/12)

- La fonction `demos_crop_to_republish` répond à tout membre de l'espace, et non plus aux seuls éditeurs : la spec
  montre le bandeau, sans boutons, à une personne sans le droit de publier (Lecteur compris). Elle ne rend que des
  démos et des titres que ce membre lit déjà ; dossiers restreints respectés. Migration modifiée avant son arrivée
  sur `main` (255a53ad, pas encore intégré).
- « Démo publiée avant le correctif » se lit dans la version en ligne : une étape qui garde `options.crop`. Toute
  version découpée depuis le 16/12 n'a plus ce champ ; aucune date n'est comparée.
- Droit de publier : celui du bouton Publier (`canPublishWith`, règle de partage de l'espace), et en vue étroite le
  droit `demo.publish` en plus. Vue étroite : Publier n'y était proposé qu'avec des modifications non publiées ; il
  l'est aussi tant que le bandeau est là, sinon « Republier la démo » n'aurait rien ouvert sur une démo à jour.
- « Plus tard » : un état du composant, perdu à la réouverture de l'éditeur (rien n'est enregistré).

## 17/12 · Langue de l'e-mail d'invitation (dette « Réglage de langue de démo »)

- Ordre : langue de la démo (`demos.settings.locale`) si l'e-mail existe dans cette langue (fr, en) ; sinon langue
  de l'invitant ; sinon français. Une démo en espagnol ou en arabe garde donc la langue de l'invitant, faute d'e-mail
  dans sa langue.
- Langue non choisie (pas de `locale` dans les réglages) : traitée comme « non choisie », pas comme « français »,
  bien que le lecteur affiche alors la démo en français. Sinon toutes les démos anciennes passeraient d'un coup en
  français pour un invitant anglophone.
- La spec L11 §2 cite la langue de l'espace en second : elle n'existe pas en base ; la langue de l'invitant la remplace,
  comme avant.
- E-mail de demande de lien d'un visiteur : anglais si la démo est en anglais, français sinon (aucun invitant dont
  reprendre la langue ; une démo en espagnol reçoit donc le français). Textes anglais écrits sur le modèle de
  l'invitation anglaise (anglais britannique, guillemets “ ”), à relire par l'UX.

## 17/12 · Agent, outils « plus tard » groupe 2 : `set_spotlight`

- Le registre prévoyait `set_spotlight` par étape (`{ step }`). Dans l'app, le projecteur est un réglage de **toute la
  démo** (panneau « Projecteur », `settings.spotlight`) : l'outil suit l'app. Entrée : `enabled`, `size` (120 à 400 px),
  `dim` (20 à 80 %), bornes du panneau. Aucun champ d'étape.
- Une taille ou un assombrissement donné seul allume le projecteur (même règle que le délai de lecture automatique).
  Éteindre garde la taille et l'assombrissement pour la prochaine fois.
- Carte : cible « Projecteur de la démo », lignes « Projecteur : Éteint → Allumé », « Taille du halo : 220 px → 300 px »,
  « Assombrissement : 55 % → 70 % ». « Allumé / Éteint » plutôt que « Activée / Désactivée » (accord avec
  « projecteur »). Historique : « Projecteur réglé », lignes gardées pour « Voir ».
- `add_blur_zones` (commit suivant) : zones en % de la capture entière (comme `set_zoom` et `set_crop`), ajoutées
  après les zones existantes, avec l'intensité d'une zone tracée dans l'éditeur (12 px) et la forme rectangle. Style :
  flou, pixels ou aplat. Étapes capture seulement (étape image avec sa capture). Liste comptée pour le seuil des 25.
  Carte « Étape N · Zones floutées ajoutées », ligne « Zones floutées : aucune → 1 zone ».
- Test `agent.test.ts` : il prenait `add_blur_zones` comme exemple d'outil « plus tard » jamais déclaré. Exemple
  remplacé par `add_image_layer` (encore « plus tard ») ; la règle testée ne change pas, et le test vérifie en plus que
  `add_blur_zones` est déclaré.
- e2e `agent-medias` : la fenêtre « Tout annuler » annonce 5 modifications au lieu de 4 (une action de plus dans le
  scénario) et vérifie que les flous reviennent comme avant.

## 17/12 · Agent, variables de l'espace (AGENT-01 confirmations §1 quater), premiers commits

- Découpage annoncé au chef : `variable_usage` (base), puis `apply_variable`, puis les cas M de `add_variable`,
  `set_variable` et `delete_variable` ; les deux fenêtres C (usages dans d'autres démos) après les 3 lots de l'UX.
- `variable_usage` lit les étapes par `live_steps()` (garde `check-live-steps`) et les bulles ; démos d'un dossier
  restreint comptées sur une seule ligne, sans identifiant ni titre.
- `apply_variable` : entrée `{ key, item, find }`. `item` désigne le texte comme `set_texts` ; chaque occurrence exacte
  de `find` dans ce seul texte devient `{{clé}}`. Un passage contenant une accolade est refusé (une variable n'est
  jamais réécrite). Clé connue : variable de l'espace ou variable prédéfinie du catalogue. La carte reprend l'aperçu de
  `set_texts`, variable en puce au libellé du catalogue (« Nom de l'entreprise » pour `company`).
- `add_variable` : clé au format des variables, libellé obligatoire (80 caractères), valeur par défaut facultative
  (200) ; clé déjà prise dans l'espace ou le catalogue : `NO_CHANGE`. Création par l'éditeur (opération de structure),
  carte « Variables de l'espace » en une phrase. Annulation : la variable est retirée, sauf si elle a été modifiée
  depuis ou mise dans un texte de la démo ouverte (alors gardée et comptée « gardée »).
- `set_variable` : usages lus juste avant le calcul (`variable_usage`, `plan` du panneau devenu asynchrone). Ne sert
  que dans la démo ouverte ou nulle part : M, ligne de la table `variables` modifiée, annulable. Sert dans une autre
  démo (même non visible) : refus `VAR_ELSEWHERE` (« Cette variable sert aussi dans d'autres démos : je ne la modifie
  pas d'ici. Changez-la dans Paramètres › Variables. ») tant que la fenêtre C n'est pas livrée. Variable du catalogue
  (sans ligne dans l'espace) : non modifiable.
- `delete_variable` : la décision UX en fait une M quand la variable ne sert nulle part, mais la garde de l'agent
  « toute suppression est C » (agent.guards.test, garde 2) l'interdit. Garde non assouplie : l'outil reste « plus tard »
  et sortira en C avec les fenêtres. Calcul prêt et testé (`planDeleteVariable`, refus `VAR_USED`). Signalé au chef et à
  l'UX.

## 17/12 · Lot UX 1 : pilotage par structure (F3 §2)

- Onglet placé en 3e position (« Tous les apprenants », « Par formation », « Pilotage par structure ») : la fiche des
  lots dit « après Apprenants » ; l'onglet « Par formation », livré entre-temps, reste à sa place.
- Calcul côté client, à partir des données déjà chargées par la page (`learners_progress`) : pas de migration.
  « Formée » à une date = tous les modules obligatoires validés, date de la dernière activité (même règle que
  `pathState.doneAt`). Progression sur 7 jours : part formée aujourd'hui moins part formée il y a 7 jours, même
  population.
- Anonymat : une structure de moins de 5 personnes sur le parcours a toutes ses cases masquées (« — », texte
  `minGroup` pour les lecteurs d'écran et en infobulle), n'est pas cliquable, ne compte pas dans « Structures au-dessus
  de l'objectif » et sort masquée dans le CSV (nombre de personnes compris).
- PNG : le tableau affiché est redessiné sur un canvas avec ses couleurs calculées (aucune dépendance ajoutée).
- CSS de la maquette (`refonte.css`, bloc F3 : `.heat`, `.heat-legend`, `.trend-chart`, `.st-grid`) absent de l'app :
  repris dans `learners/couches.css` sous `.l13-structures`, espacements et rayons par les jetons. Courbe : `viewBox`
  élargi de 16 px à gauche pour que « 100 % » ne soit pas coupé ; titre de carte qui laisse passer le sélecteur de
  période à la ligne.

## 17/12 · Centre de formation, lot 2a : sections en base (F4 §3)

- Format : `draft.sections`, liste ordonnée de 30 sections au plus. Parcours `{pathId}` ; Collection `{title, demoIds}`
  (60 démos au plus, sans doublon) ; Automatique `{title, rule, limit}` avec `rule` par étiquettes (`tagIds`, 1 à 10)
  ou récente (`days`, 1 à 365), `limit` 1 à 24 (12 par défaut). Un centre sans `sections` garde `paths` : ses
  parcours visibles deviennent des sections Parcours implicites, la page publique ne change pas.
- « Publiée depuis moins de N jours » : date de la première version publiée, pour qu'une republication ne fasse pas
  revenir un ancien module dans « Nouveautés ». Ordre d'une Automatique : plus récente d'abord, puis titre.
- Une Collection vide est absente de la page publique, comme une Automatique vide (rien à montrer).
- `center_draft_valid(d)` reste la contrainte de forme (immuable) ; le contrôle d'espace est une surcharge
  `center_draft_valid(p_ws, d)` appelée par `save_center_draft` (erreur existante `PATH_WORKSPACE`) et par
  `publish_center` (`CENTER_INVALID`). Elle couvre aussi les parcours et les étiquettes.
- Dossier restreint : une démo dont un dossier ou un dossier parent est restreint ne sort jamais d'une Collection ou
  d'une Automatique, même pour un visiteur identifié. Les modules d'un Parcours gardent leur règle actuelle.
- Décision du chef (17/12) : on ne filtre pas les dossiers restreints dans un Parcours, dont l'admin choisit chaque
  module à la main ; le filtre ne vaut que pour Collection et Automatique, des règles sans choix humain.

## 17/12 · Centre de formation, lot 2c : administration des sections (F4 §3)

- La carte « Formations visibles » devient « Sections » (titre de la maquette f4-centre) et garde ses contrôles
  testés : case « Afficher … », Alt + flèches, boutons Monter / Descendre, poignée. S'y ajoutent le badge du type
  et le menu ⋯. Les e2e `erreurs-chargement` et `demo-center` suivent le nouveau titre.
- « Gérer les formations » reste à côté de « Ajouter une section » : un Parcours se crée et se modifie dans la
  fenêtre des formations. Son menu ⋯ propose Modifier (cette fenêtre) et Masquer ; il ne se supprime pas d'ici.
- `sections` n'est écrite dans le brouillon qu'à la première Collection ou Automatique : un centre qui ne fait que
  réordonner ses Parcours ne change que `paths`, comme avant. Une fois écrite, `paths` suit toujours ses Parcours.
- Collection : l'ordre des modules est l'ordre dans lequel l'admin les coche. Automatique : par défaut « publiés
  récemment », 30 jours, 12 modules.
- Aperçu : 4 cartes au plus, dans l'ordre des sections (une carte par Collection ou Automatique, titrée).

## 17/12 · delete_image_layer : l'agent lit les images dans get_step

- `get_step` renvoie désormais `images: [{ id, name }]` (jamais l'adresse du fichier) : sans cela, l'agent ne pouvait
  pas désigner l'image à supprimer.
- Une image enregistrée avant les identifiants se désigne par « <étape>#<rang> ».
- Nom coupé au milieu : environ deux tiers avant « … », un tiers après, extension gardée, 40 caractères au plus.

## 17/12 · delete_form : désignation, leads et branchement

- `get_demo_outline` liste les formulaires (identifiant, titre, nombre de champs, étapes qui l'affichent).
  `delete_form` prend `form`, facultatif quand la démo n'en a qu'un.
- Les leads comptés dans la fenêtre sont ceux de la démo : la table `leads` n'a pas de lien vers `forms`.
- L'éditeur débranche lui-même les étapes (`gate_form_id` à null) avant de supprimer la ligne, sans compter sur le
  `on delete set null` de la base. « Annuler » rebranche les étapes restées sans formulaire ; sinon la ligne dit
  « Formulaire rétabli · à rebrancher sur l’étape n ». Ce dernier cas n'est pas couvert par l'e2e (aucun outil de
  l'agent ne branche un formulaire).

## 17/12 · Variables de l'espace : fenêtres C (§1 quater)

- Décision du chef (17/12) : `delete_variable` d'une variable utilisée garde le refus VAR_USED. Pas de RPC qui
  remplacerait `{{clé}}` par sa valeur par défaut dans tout l'espace pour l'instant.
- `set_variable` d'une variable utilisée dans une autre démo : le serveur lit lui-même les autres démos de l'espace
  (`variableElsewhere`, clé de service, corbeille exclue) et demande le clic. Le navigateur ne peut pas l'éviter.
  `variable_usage` ne sert pas ici : elle filtre selon la personne connectée.
- Textes non écrits par la spec :
  - une seule autre démo : « dans 1 autre démo : Démo CRM » ;
  - au-delà de 3 titres : « Démo CRM, Accueil, Rapports… et 2 autres » ;
  - démo non visible : « …, et dans 1 démo que vous ne voyez pas » ;
  - seulement des démos non visibles : « Elle est aussi utilisée dans 1 démo que vous ne voyez pas. »
- Le refus « VAR_ELSEWHERE » et son texte sont retirés : la fenêtre le remplace.

## 17/12 · Recette UX des fenêtres C (cbba5445)

- Ligne « Échouée » : elle garde son texte « non … » quand il existe (voix, traduction, lien…), sinon l'infinitif
  (règle C3). Elle ne passe plus jamais au participe.
- « Formulaire rétabli · à rebrancher sur l’étape n » : le calcul est une fonction pure, `formRewire`
  (pages/editor/formDelete.ts), testée avec sa contre-épreuve. Il n'est pas couvert par l'e2e. Brancher un autre formulaire ouvre
  son panneau, qui ferme l'assistant, et la conversation est alors effacée : plus de « Annuler ». Le cas reste traité
  dans le code par prudence.

## 18/12 · Agent : images posées sur la capture (add_image_layer, set_image_layer)

- Refus « image introuvable » de set_image_layer : « Je ne trouve pas cette image dans la démo. » L'outil ne reçoit que
  l'identifiant de l'image, pas l'étape, donc il ne peut pas dire « sur l’étape 3 » comme la spec.
- set_image_layer garde l'image dans la capture, au plus près du centre demandé : le manifeste borne x, y, w, h
  entre 0 et 1, et une image qui déborde bloquerait la publication. Une image trop haute pour la largeur demandée est
  ramenée à la hauteur de la capture.
- set_image_layer ne modifie que l'image désignée. Ses copies « appliquées à toutes les étapes » (même `group`) ne
  suivent pas.
- En attente, les lignes de ces outils sont à l'infinitif (règle C3 de la spec), comme add_hotspot.
- Un refus peut maintenant porter des valeurs (« L’étape 3 a déjà 10 images ») : `params` dans le résultat du calcul.

## 18/12 · Agent : suite de l'étape (set_next_rules)

- La dernière ligne de l'aperçu dit le « Sinon » réglé dans l'éditeur (`rulesElse`), pas toujours « Sinon → étape
  suivante » comme dans la spec : l'outil ne change pas ce réglage, et l'aperçu doit dire vrai.
- La source « réponse » vise une étape à menu de choix (champ `question`) : « Si la réponse à l’étape 2 » (recette UX
  5c15a75b) ; refus « Je ne trouve pas de menu de choix à l’étape 2. ».
- Étapes injoignables : même calcul que la vérification avant publication (`reachability.ts`). « Précédent » y compte
  comme un chemin, donc seules les étapes après la dernière étape atteinte peuvent devenir injoignables. L'encart ne
  cite que celles que le changement rend injoignables.

## 18/12 · Agent : champs du formulaire (add_form_field, set_form_field)

- La clé d'un nouveau champ vient de son libellé (« Téléphone » → `telephone`, puis `telephone_2` si elle est prise).
  Le plan de la démo liste les champs (`forms[].fieldList` : clé, libellé, type, obligatoire) pour que l'agent les
  désigne.
- Le formulaire visé est le premier de la démo, celui que l'éditeur montre.
- Refus avant calcul : la ligne garde le nom du champ quand il est connu (« Modifier le champ « E-mail
  professionnel » »). Sinon elle dit « Modifier un champ du formulaire ».
- L'agent peut maintenant modifier et annuler la table `forms` (useDemoEditor : application, ligne actuelle pour
  « Annuler »).

## 18/12 · Derniers points du chef (recettes 5c15a75b et d991af6a)

- « C’est fait » après un échec : l'agent réel recevait bien l'échec (`is_error`) mais rien ne lui interdisait de dire
  « c'est fait ». Son message système le lui interdit maintenant (testé en Deno). Les faux fournisseurs des e2e
  agent-plus-tard et agent-suppressions-c répondent « Rien n’a été fait. » après une erreur ou un refus.
- T5 dans « Nouvelle démo » : contour de 2 px couleur du texte, fait de 1 px de bordure et 1 px d'ombre intérieure
  pour que la carte ne bouge pas. Fond surface, pastille cochée gardée. L'attente de l'e2e l48g-types (ancien fond
  teinté de CHOIX-01) est mise à jour : la spec a changé.

## 19/12 · r094 et r097 (retours du propriétaire)

- r094 : le panneau Notifications est rendu dans le portail `#fd-portal`, en position fixe sous la cloche, au niveau
  `--fd-z-popover` (spec retours-proprietaire-1912). Pour garder l'ordre de tabulation d'avant, Maj+Tab depuis son
  premier élément revient à la cloche, et Tab depuis son dernier passe à l'élément qui suit la cloche dans la page.
- r097 : la barre grise n'a pas été reproduite avec l'audio simulé. L'onde suit maintenant les trois états de la spec,
  ce qui exclut une barre pleine :
  - onde qui bat pendant le calcul ;
  - onde réelle, 32 barres ;
  - barres basses et égales si la lecture échoue.
    Le calcul reprend celui de la frise vidéo (`video/waveform.ts`, crêtes décodées à 8 kHz). Une onde calculée est
    gardée par adresse ; un échec n'est pas gardé, pour réessayer à la prochaine adresse. Les barres font 2 px au plus
    et s'affinent jusqu'à 1 px avec un écart minimal de 1 px : à 32 barres, elles débordaient sous la durée
    « 0:00 / 0:01 » pendant la lecture. La pulsation s'arrête en mouvement réduit (spec). L'attente du bouton Aperçu
    (`.vo-pv-wait`) n'est pas modifiée.

## 19/12 · Retours r095 à r105 : choix faits sans spec précise

- r099 : la CSS de la spec pose fond et contour sur `.vo-card` comme sur `.vo-mini`. La carte complète « Voix en
  place » n'est donc plus la bande pleine largeur de r092 : elle est bordée, arrondie et posée dans la section.
  L'attente de l'e2e voix-off est mise à jour (la spec a changé). Question posée à l'UX.
- r100 : pilule au jeton `--fd-radius-round` (garde RADIUS-01), au lieu de `999px`.
- r102 : la console n'a pas de barre latérale. L'interrupteur « Thème sombre » de l'app se place à droite de sa
  barre du haut, avant l'aide. Sous 1 024 px, seule la piste est visible.
- r104 : l'encart remplace la phrase des règles d'Auto dans le bandeau d'attention, en haut de la page. Le menu
  « Remplacer par… » a un vrai libellé visible. Les autres causes (clé manquante, modèle retiré) restent dans le
  bandeau.
- r105 (D23) : un seul interrupteur, `ONE_LANGUAGE` (`apps/web/src/lib/uneLangue.ts`). Trois points hors de
  l'inventaire de l'UX :
  - la fonction « Traduire » de Paramètres › Assistance IA est cachée elle aussi ;
  - le bandeau de la console ne cite plus « Traduction » ;
  - le PDF est déclaré en français aussi côté serveur (`exports/lib.ts`).
    `translate_texts` est retiré des M livrées : il n'est plus déclaré au modèle, mais son code et ses libellés
    d'historique restent. Le champ `language` de `set_player_settings` est retiré du schéma et refusé par le
    navigateur.
- Le lecteur public a un bouton de langue (« Langue : français », e2e player-refonte), alors que l'inventaire r105
  dit « rien à faire ». Je n'y ai pas touché ; c'est signalé au chef.

## 19/12 · Extension, lots 1 à 6 et r128 (dev extension, validé par le chef et la lead UX)

- Barres de capture : les seuils de repli ont 10 % de marge pour une police plus large (runner CI). HTML et Sandbox :
  phrase d'aide et libellé « Autres pages » masqués sous 800 px, nom « Sandbox » sous 680 px ; captures : Page,
  Élément et Zone en icônes sous 740 px, nom « Captures » sous 580 px. Aucun bouton n'est masqué.
- Phrase de pause : en entier à partir de 700 px, « Clics non capturés » de 620 à 699 px, masquée en dessous pour que
  « Terminer » reste dans la barre. « En pause » et le point orange disent l'état.
- Erreurs techniques (popup, envoi des captures) : reconnues et dites en français, ou remplacées par une phrase
  selon le moment de l'échec. Le texte brut ne part que dans la console de débogage.
- Vérification des captures à 390 px : une colonne, l'état sous le titre, les captures en ligne au-dessus de
  l'image. Sous 420 px, les boutons du pied s'empilent, le bouton principal en premier.
- Le script de planche `e2e/banc/verification-vivant.cjs` est retiré. Il vérifiait un écran retiré par D16 et r083
  et ne tournait pas en CI ; l'écran actuel est couvert par `e2e/html-verification.e2e.cjs`.

## 19/12 · Constats r109 (r110 à r127)

- r110 : la page Extension détecte l'extension de deux façons : réponse directe de l'extension, puis version
  déclarée dans le profil, relue toutes les 2 s. La rubrique « Ce qu'elle fait » reprend les textes de
  l'accueil (onboarding). La ligne d'attente de l'accueil devient « Votre administrateur vous donnera le lien
  d'installation. ».
- r113 et r127 : les entrées « Bientôt » sont cachées par un drapeau `SHOW_SOON` (`apps/web/src/lib/bientot.ts`,
  faux), au lieu d'être supprimées. Le code reste prêt pour le jour où la fonction arrive. Une intégration
  « Bientôt » disparaît de la liste ; un groupe ou un filtre devenu vide disparaît aussi. Les e2e vérifient
  l'absence.
- r114 : textes des raisons sous les entrées grisées des menus (bloc `menuWhy` de `fr.json`), rédigés seul en
  suivant la microcopie. La raison est visible sous le libellé, cachée du nom accessible et reliée par
  `aria-describedby`.
- r117 : pas de défaut. Le bandeau de Démos (`workspace_kpis`) et la Vue d'ensemble (`workspace_analytics`)
  comptent les mêmes événements sur tout l'espace, avec le même taux. L'écart venait du faux Supabase. Un test
  pgTAP fige l'égalité ; le faux Supabase n'est pas changé (beaucoup d'e2e lisent ses chiffres actuels).
- r119 (choix validés par le chef le 19/12) : la colonne `public_page` reste en lecture seule et sert de réserve.
  Quand le Centre passe au type Catalogue, son brouillon est prérempli depuis cette réserve, avec l'encart
  « Compris » une seule fois ; un centre de formation déjà publié n'est pas touché. « Démos affichées » est une
  clé de brouillon `draft.demos` (`'all'` ou liste ordonnée de 100 au plus, validée comme `public_page.demos`),
  sans traduction en sections.
- e2e hors workflow : 13 fichiers parlant de « Bientôt » ne tournaient dans aucun workflow. Mis à jour pour r113
  et branchés dans `ci.yml` (parts 1 à 7).
- r116 (écart accepté par le chef le 19/12) : le nom lu de la pastille est « Prise en main 2/6, 2 étapes sur 6 »
  et non « Prise en main, 2 étapes sur 6 ». Le texte visible « 2/6 » doit rester dans le nom (WCAG 2.5.3, règle
  axe `label-content-name-mismatch`).
- r119, écarts de modèle : le logo de la page publique vient de la médiathèque (bucket `media`), le Centre n'accepte
  que `branding` et SQL ne copie pas de fichier : nouvelle clé `logoMedia`, utilisée seulement sans `logoPath`. Le
  contact de la page peut être un e-mail : il devient le lien d'aide (mailto au pied, comme avant) ; un lien https
  devient aussi le bouton « Nous contacter ». La mention « Créé avec TutoClick » devient la clé `madeWith`, réglée au
  pied de page pour les deux types.
- r119, migration : un Catalogue créé depuis la page publique passe en accès par lien (la page publique n'avait pas de
  mot de passe). Une page dont le contenu serait refusé par la validation du Centre suit le cas « réserve » : rien
  n'est perdu, l'encart s'affiche.
- r119, ancienne adresse `#/settings/brand/page` : elle mène au Centre ; « Démos affichées » reçoit le focus si le
  Centre est un Catalogue, sinon le choix « Catalogue de démos ». Le type ne change jamais tout seul (le brouillon
  s'enregistre à chaque changement).
- r119, sécurité : `center_demos` montrait aussi les démos d'un dossier restreint dans le Catalogue public. Corrigé
  dans la même migration (même règle que `center_public_demo`).
- r119, rangement : `CenterSettings.tsx` dépasse 600 lignes (931). La nouvelle section vit dans `CatalogDemosCard.tsx` ;
  le découpage du reste est signalé, pas fait dans ce lot (pas de déplacement mêlé à une fonctionnalité).
- r119, choix du chef (19/12) : correctif de sécurité de `center_demos` dans sa propre migration
  (`20261219190000_centre_demos_dossiers_restreints.sql`) et son test pgTAP, intégrable seul ; contact e-mail : lien
  d'aide en mailto, sans bouton ; `save_public_page` retiré par la migration r119 (aucun appel dans l'app ni les
  fonctions Edge).
- r121 : le modèle T5 (contour 2 px couleur du texte, fond surface) s'applique aux trois groupes de cartes de choix du
  Centre (type, style, accès). Les cartes de choix de Partager (`shd-card`) et la vignette `l11-opt` n'ont pas de
  remplissage rose : rien à changer, signalé à l'UX.
- r120 : la « Phrase d'accroche » est limitée à 160 caractères dans le champ, comme l'ancienne page publique ; la base
  garde sa limite de 240 (une valeur plus longue déjà enregistrée n'est pas coupée).
- r126 : l'étape 3 du guide prend le ton attention dès que le centre est publié sans formation visible (aucune
  formation, ou aucune rendue visible). Elle ne passe à « Fait » qu'avec au moins une formation visible.
- Découpage de `CenterSettings.tsx` (rangement, après r123) : quatre cartes (Adresse, Identité, Style, Accès), balisage
  déplacé tel quel ; preuve « zéro changement visuel » par `styles-instantane.cjs` entre la base et la branche.
- Copie HTML fixe, décision du chef (20/12) : `checked` (cases, boutons radio) et `selected` (listes) sont gardés,
  c'est l'état affiché ; `value` des champs de saisie et le texte des `<textarea>` restent retirés (données tapées,
  mots de passe possibles). Les deux nettoyeurs (`packages/core/src/htmlSanitize.ts`, `html-ingest/lib.ts`) restent
  identiques sur ce point. Pas d'e2e du lecteur : aucun existant ne fait passer une page par le nettoyeur (le faux
  backend sert du HTML déjà nettoyé) ; couvert par le test unitaire de core et le test Deno de html-ingest.
- r103, découpage appliqué (chef, 20/12) : P2 = Console (ajout, test, remplacement de clé) ; P3 = routage des fonctions
  de texte (rédaction, cohérence) vers un modèle compatible ; l'agent et les règles d'Auto plus tard (P3-agent), où ces
  modèles sont déjà montrés grisés avec la raison (« pas encore utilisable par l'assistant ni par Auto »).
- r103 P3 : identifiant `custom-<uuid>` (forme déjà acceptée par `ai_function_models.model`, aucune migration).
  Fournisseur supprimé : repli sur le modèle par défaut de la fonction, comme un modèle retiré. Aucun modèle activé à
  l'ajout : il faut le choisir dans « Modèle par fonction ».
- r103 P3 : une demande avec image ou fichier n'est pas envoyée à un modèle compatible (422 UNSUPPORTED_INPUT, rien
  décompté) ; avec un schéma JSON, la consigne de format va dans le message système (pas de `response_format`, que
  tous les fournisseurs ne prennent pas) et la réponse est relue comme du JSON.
- r103 P2 : « Tester la connexion » est dans le pied de la fenêtre (le `footerLead` commun est masqué sous 480 px) ;
  sous 480 px il passe au-dessus d'« Annuler » et « Ajouter ».
- `ai/index.ts` dépasse 600 lignes (625) : un seul sujet (routeur de l'Edge Function) ; l'appel aux modèles
  compatibles est dans `ai/customRun.ts` pour ne pas l'allonger davantage.
- r103, recette UX (20/12) : un fournisseur qui ne sert pas `/models` (404 ou réponse illisible) renvoie `NO_LIST` ;
  la saisie à la main est acceptée (10 modèles au plus) et chaque modèle est vérifié à l'enregistrement par une
  demande minimale (1 jeton) ; un nom refusé (400 ou 404) est nommé (`MODEL_REFUSED`, « nom de modèle inconnu »).
  Le test d'un fournisseur enregistré sans liste vérifie la clé sur son premier modèle.
  Accepté par le chef (20/12) : cette vérification d'un jeton se fait avec la clé de l'admin et à ses frais, seulement
  sur son action (enregistrement, « Tester la connexion »), jamais automatiquement. Dit dans l'aide de la fenêtre,
  quand le fournisseur ne donne pas sa liste (texte de l'UX, dea16786).
- r107, actions groupées (serveur) : une RPC `demos_bulk` (archiver, désarchiver, supprimer, restaurer, déplacer), un
  résultat par démo (`done` avec le statut et le dossier d'avant, `refused` avec la raison), 200 au plus. Supprimer en
  groupe est une suppression douce (`deleted_at`) qui ne retire pas `latest.json` : `demo_gate` refuse déjà une démo
  supprimée ou non publiée, les liens cessent donc de marcher, et l'annulation (10 s) rend la démo et sa publication
  telles quelles. Désarchiver remet en brouillon ; l'annulation d'un archivage remet le statut d'avant
  (`demos_status_restore`), « publiée » seulement si la démo a une version publiée.
- Lot « démo HTML guidée en copie fixe » (chef, 20/12, spec UX eff7343a) : placé juste après r107, avant r108 + r125.
  Le Sandbox garde l'enregistrement vivant (D16).
- r107, sélection (client) : le toast n'a qu'une action. Pour un résultat partiel, il garde « Annuler » (les démos
  faites) et les refusées restent sélectionnées, elles seules, à la place du bouton « Voir » de la spec : le résultat
  est le même sans second bouton. La barre et la case suivent la spec ; les boutons de la barre gardent leur icône
  (spec §3), la planche les montrait en texte seul. La barre est centrée sur la zone de contenu, comme les toasts, et
  les toasts passent au-dessus d'elle tant qu'elle est affichée. Échap et Ctrl + A agissent dans la liste et dans la
  barre seulement, pas sur toute la page (un menu ouvert garde son Échap).
- r107, étiquettes en groupe : une étiquette en tiret ne change pas tant qu'on n'y touche pas ; un clic la fait passer
  à cochée, puis vide, puis cochée. Une démo qui a déjà 5 étiquettes est refusée pour l'ajout (« 5 étiquettes au plus
  par démo »), les autres sont faites. Pas d'annulation pour les étiquettes (la spec n'en donne pas).
- r113 : « Archiver » du menu d'une carte passe par la même RPC que le groupe (fenêtre si la démo est publiée, toast avec
  « Annuler » 10 s) et ne touche pas à la sélection en cours.
- Démo HTML guidée en copie fixe (spec UX eff7343a) : la décision se prend dans le lecteur (`HtmlStep`, `Player`) et
  dans l'éditeur, pas à la publication. Le manifeste garde l'adresse de l'enregistrement vivant, et le lecteur ne la lit
  que pour un Sandbox. Les démos déjà publiées passent donc à la copie fixe dès la lecture suivante, sans republier. Dans
  l'éditeur, la bande r076 (« Cette page demande une connexion… ») et la ligne « n scripts rejoués » ne concernent plus
  que le Sandbox ; le rappel de l'outil Étape a une version « démo guidée » (texte proposé, à valider par l'UX). Clic à
  côté de la cible dans une démo guidée : plus de « Aucun lien à cet endroit », la bulle rebondit (4 px, durée lente des
  jetons, rien si le mouvement est réduit). Décision UX (spec corrigée 3c5d5881) : même rebond pour les démos par
  captures (clic sur la capture hors de l'élément montré, la bulle se rappelle, l'étape ne change pas).
- r107, recette UX 15dfec6b : la barre d'actions est centrée sur la liste et tient dans sa largeur. Elle ne recouvre
  donc jamais la colonne Dossiers. Quand la liste est trop étroite pour tout montrer (1440 px avec la colonne), elle
  passe sur deux lignes, comme sur la planche. À 390 px elle reste sur une ligne de 56 px : compteur court
  (« 2 sélectionnées », planche), Supprimer, « ⋯ », fermeture. Remplacé par la décision UX ec3f7515 : toujours
  une ligne ; les actions qui ne tiennent pas passent dans « ⋯ » (Copier les liens, Déplacer vers…, Dupliquer,
  Étiquettes, Archiver). Le lien « Tout sélectionner (n) » passe dans « ⋯ » en tout dernier recours, après
  Archiver (choix validé par l'UX) ; dans le menu, il est en tête, séparé des actions par un filet.
- r107, cases de sélection : le garde COMP-01 (boutons-natifs) exige des cases de 18 × 18 px, la taille du système.
  La spec demandait 24 px. Je n'ai pas touché au garde : la case garde sa taille de 18 px, et toute la pastille de
  32 px (un `label`) est cliquable, ce qui donne une cible plus grande que 24 px. La case de la vue liste passe
  aussi de 20 px à 18 px. À valider par l'UX.

## 20/12 · Extension, lot 14 « vrais sites » (dev extension, validé par le chef et la lead UX)

- Capture de la page entière (D5) : prise 250 ms après le début de l'appui, donc après le relâchement, pour ne pas
  avaler le clic ; si la page est déjà partie, l'étape garde seulement l'image de la fenêtre.
- `terminer.e2e` : le contrôle « l'onglet d'envoi s'est fermé » attend la fermeture (3 s au plus) au lieu de lire
  à l'instant même. L'exigence est inchangée.
- Données personnelles (L4) : le remplacement reste appliqué partout, y compris aux données que la page charge
  sans les afficher (sinon elles partiraient dans l'enregistrement vivant publié). Seul le chiffre change : il ne
  compte que le visible, et une ligne à part annonce les valeurs remplacées dans les données chargées.
- Copie HTML fixe : l'état coché des cases, boutons radio et listes est recopié avant la copie ; le nettoyeur
  commun garde `checked` et `selected` et retire toujours `value` et le texte des `<textarea>` (décision du chef).
- Rapport et limites restantes : `docs/tech/extension-vrais-sites.md`. Les vérifications qui demandent un vrai Chrome
  sont à faire à la main avant la 0.4.0.

## 24/12 · r108 + r125, vignettes par défaut selon le type (dev)

- Dessins : copiés des symboles de la planche (captures, HTML, vidéo, Sandbox), dans `packages/player-core/src/typeArt.ts`,
  partagés par Mes démos et le catalogue public. La pastille « </> » de la démo HTML est tracée (chemin), pas écrite
  en texte : un texte dépendrait de la police chargée et changerait d'un appareil à l'autre.
- Couleurs : uniquement des variables `--art-*`, reliées aux jetons de chaque surface (`fd-*` dans l'app, `--c-*` et
  `--brand` dans le catalogue). En sombre, le cadre de la vidéo prend la couleur du fond pour rester plus foncé que
  la vignette.
- Démo vide : le type n'est pas enregistré, il se déduit des étapes. Une démo guidée sans étape montre donc
  l'illustration Captures (les démos HTML et vidéo sont créées avec leur contenu).
- Catalogue : le bandeau de la carte est bien plus large que 16:10. Le dessin y est montré entier, centré, sur le fond
  de l'illustration prolongé, au lieu d'être recadré (sinon la pastille `</>` était coupée). Le type vient de
  `center_demos` (nouvelle migration) ; une publication sans type (ancienne réponse) montre Captures.

## 24/12 · r108 §2, vignette choisie (dev)

- Fichier de la vignette : fait comme l'image publiée de l'étape (images ajoutées visibles, masques incrustés dans
  les pixels, recadrage découpé), pour ne jamais publier en vignette une zone masquée. Nom
  « <espace>/<démo>/cover-<étape>-<aléa>.webp » : l'étape d'origine se lit dans le nom (menus de l'éditeur).
- Publication : un déclencheur sur `demo_versions` ajoute « cover » au manifeste seulement si le chemin est dans
  l'espace de la démo (sinon il retire une « cover » apportée). L'application copie ensuite le fichier tel quel dans
  `published`. publish_demo n'a pas été recopiée (400 lignes) pour une ligne de plus.
- Le catalogue public (center_demos) montre la vignette choisie avant la première capture. Les modules du Centre de
  formation (sections) gardent la première capture : hors de ce lot, à demander à l'UX.
- Fenêtre « Changer la vignette… » : pas de maquette (la planche ne montre que les illustrations). Faite d'après la
  spec avec la modale commune (640 px, `dialog.cov-dlg`), grille en `radiogroup` de boutons `radio`. À recetter.
- Éditeur : le choix passe par `updateDemo` (enregistrement et Ctrl + Z de l'éditeur). « Utiliser l'image affichée
  comme vignette » n'est proposée que sur l'étape vidéo affichée (l'image vient du canevas) ; la vidéo est publiée
  sans masque de l'éditeur, l'image est donc prise telle quelle.
- Démo dupliquée : garde le chemin de la vignette de l'original (même espace), comme avant pour `cover_path`.

## 24/12 · r109 lot A, A1 états vides (dev)

- `EmptyState` (packages/ui, autorisé par le chef pour ce lot) : la prop `preview` (aperçus avec de faux noms,
  fausses clés, fausses dates) est remplacée par `illustration={2|3}`, des lignes grises sans texte. Les 20 aperçus de
  `components/EmptyPreviews.tsx` et leurs textes `emptyPreview.*` sont retirés : la règle « aucun texte lisible »
  vaut pour tous les états vides (Z5-01), pas seulement les 10 pages de la spec.
- La règle EMPTY-01 « l'action de l'en-tête n'est jamais répétée dans l'état vide » est remplacée par A1 : les
  tests qui la vérifiaient (etats-vides, l48b-vides, cles-acces, center) attendent maintenant l'action principale.
- Actions empilées à 390 px : la boîte des actions prend la largeur de son contenu ; si tout ne tient pas, elle
  prend toute la largeur et chaque bouton s'étire sur sa ligne (pas de calcul en script).
- Médiathèque vide (Z1-10) : la carte d'import seule, avec la phrase sous les formats (`note` de FileDropzone) ;
  un lecteur, qui n'a pas la carte, voit un état vide simple (icône et titre).
- « Créer une formation » (Apprenants, Centre › Sections) ouvre la fenêtre des formations sur le champ de la
  nouvelle, comme le guide du Centre ; seulement pour qui peut gérer les formations.

## 24/12 · r109 lot A, A3 anneau de la cible (dev)

- La couleur de l'anneau est celle de la pastille (`--p-hotspot`, réglable dans le thème de la démo, la marque
  par défaut) plutôt que `--fd-color-primary` en dur : c'est la couleur que l'utilisateur a déjà choisie pour ses
  points. La pulsation garde sa durée (1 800 ms) ; l'onde part du halo de 6 px.
- Le rendu mobile du lecteur (anneau de 44 px, L21-05) n'est pas changé : il avait déjà un centre transparent.
- r109 A4 : le fondu est posé par `useScrollFade` en masque (style en ligne) plutôt que par une règle CSS dans
  chaque zone : une seule source pour Analytics, Apprenants, Console et Partager. Le masque efface le contenu vers
  le fond de la barre et ne capte aucun clic. L'onglet actif est ramené dans la rangée seulement (défilement
  horizontal), sans faire défiler la page. Les onglets d'indicateurs (`KpiTabs`) gardent leur référence de focus :
  non touchés.
- r109 A6 : le dernier type était déjà gardé par personne dans le profil (`content_type`, lu aussi par
  l'extension pour son préremplissage) : je garde ce stockage plutôt que le navigateur demandé par la spec, pour que
  le choix suive la personne sur ses appareils et dans l'extension. Double clic et Entrée enregistrent le type comme
  « Continuer ».
- r109 A5 : l'état occupé est un composant de l'app (`components/BusyButton.tsx`, mêmes classes fd-btn que
  `Button`) plutôt qu'une option de `Button` dans packages/ui : le chef n'a ouvert packages/ui qu'au composant
  d'état vide. Appliqué aux « Enregistrer » de Général et de Profil ; Sécurité suivait déjà la règle « inactif sans
  changement ». La copie (CopyField) suivait déjà la règle (coche en place 2 s, « Copié », une annonce). Les autres
  boutons d'action de l'app passeront à BusyButton au fil des lots, sans refonte d'un coup.
- r108 (réponse UX 5ec43699, modules du Centre) : un module protégé par mot de passe n'envoie jamais d'image,
  même choisie ; il montre l'illustration de son type, qui ne dévoile rien du contenu. Un module expiré garde son
  cadre éteint, sans illustration. Les deux fonctions d'aide (`demo_card_cover`, `demo_card_type`) vont dans le
  schéma `private`, hors de l'API.
- r109 A1 (CI rouge de edfdf737) : écart de 8 px entre les deux barres de l'illustration d'état vide, et non les 6 px
  de la planche : la règle d'espacement minimal (§18.6, e2e espacements) s'applique aussi à l'illustration. À
  confirmer par l'UX.
- r109 B1 (éléments nommés) :
  - les conteneurs (bloc, zone principale, menu, en-tête, pied, formulaire, tableau, ligne, page) gardent le type
    seul, comme sur la planche (« Zone principale », « Bloc ») ; le texte ne suit que les éléments qui le portent
    (lien, bouton, champ, image, titre, cellule, élément de liste, texte) ;
  - fil : « Page » toujours gardé, ainsi que le parent direct et l'élément ; un bloc sans texte est sauté ; 4 niveaux
    au plus ;
  - liste « Modifications de l'étape » : chaque ligne nomme l'élément (avant : le sélecteur en `<code>`) ; noms
    accessibles des boutons : « Annuler le masquage de lien « Exporter » » ;
  - sélection multiple : « 3 éléments · Texte » (avant : « 3 éléments b.value ») ; avis du Flou : « Élément
    flouté : Texte « 312 » » ;
  - le champ Texte de l'inspecteur HTML reprend VarTextField sur une ligne ; il s'enregistre toujours à la sortie du
    champ ou avec Entrée.
- r109 B2 (réglages étroits) :
  - règle générale par ligne : chaque section de l'inspecteur est un conteneur (insp-sec) ; une ligne de moins de
    260 px (champ de moins de 160 px à côté du libellé de 92 px) passe en libellé au-dessus. Dans la colonne de
    320 px, les lignes simples gardent leur libellé à gauche ; la règle prend le relais si la colonne rétrécit ;
  - Avant / Après : libellé au-dessus pour toute la section, comme la planche (field--full), même pour les lignes qui
    dépasseraient 160 px ; les deux libellés sont chacun dans leur colonne (l'écart .field + .field ne les décale plus) ;
  - note sous les captures : zone de texte de 2 à 4 lignes (field-sizing), Entrée sans retour à la ligne (la note
    reste un paragraphe) ;
  - Z2-03 : l'aperçu de la bulle est retiré du panneau Étape seulement. Le panneau Hotspot le garde : avec l'outil
    Points, le canevas ne montre pas la bulle, l'aperçu n'y est donc pas en double.
- r109 B3 (sommaire du centre) :
  - entrées en boutons, et non en liens d'ancre : l'app route par le fragment de l'adresse (#/center) ;
  - à partir de 1280 px, l'aperçu défile avec la page (il était collant à 24 px) et le sommaire, dessous, reste
    collant à 72 px ; deux blocs collants dans la même colonne se seraient chevauchés. Sous 1280 px, rien ne change ;
  - centre de démos : l'entrée « Sections » devient « Démos affichées », le titre de sa carte ;
  - section visible : la dernière carte dont le haut est passé à 96 px du haut ; en bas de page, la dernière.
- r109 B4 (courbe Analytics) :
  - repères à gauche pour toutes les courbes (le taux de complétion avait 100 % / 0 à droite) ; le filet du milieu
    (50 %) est retiré, comme sur la planche : le pointillé du maximum et la ligne de base restent ;
  - la bulle et le point sont en HTML par-dessus la courbe (un cercle SVG serait déformé par l'étirement) ; la
    zone de la courbe est focalisable (flèches, Début, Fin, Échap), son nom est le titre du graphique ;
  - Z1-09 : toute évolution « en écart » (base de moins de 10) s'affiche « +1 vs 30 j préc. », à toutes les
    largeurs, pas seulement les Leads ; « +1 vs 6 sur les 30 j précédents » passe en info-bulle.
- r109 B3, après la CI de 4be7fc4f : la section visible du sommaire n'a plus de filet de 2 px à gauche (la planche
  le demandait, la règle du client l'interdit : scripts/check-left-bars.mjs) ; elle garde le fond doux et le texte
  en 600. Les entrées sont espacées de 8 px (§18.6) et prennent l'anneau extérieur au clavier (FIELD-01 §11.4).
- Recette du lot B r109 (B1 et P3 du Centre) : le champ Texte de l'inspecteur HTML reprend l'enveloppe de la bulle
  (`st-bubble__fields`) plutôt qu'une copie de ses règles : même présentation garantie (libellé au-dessus, pleine
  largeur, « + Variable » en haut à droite). La raison du bouton « Publier » grisé passe sous le bouton, en position
  absolue (elle déborde de 7 px sous le filet de la barre de 56 px, sans prendre de place dans la ligne) ; l'UX a
  tranché le 24/12 : à partir de 768 px elle n'est plus écrite, rien ne sort de la barre. Elle reste en
  info-bulle portée par une enveloppe : l'info-bulle commune (`packages/ui/src/tooltip.ts`) ignorait les boutons
  désactivés ; elle prend désormais l'enveloppe `data-tip` d'un bouton désactivé.
- r109 B5 (en-tête compact sous 768 px) : le compact se décide sur la largeur d'écran (`matchMedia`), la règle du 07/12
  (deux lignes sous 600 px de barre) reste au-delà de 768 px. « Actions de la page » est porté par un contexte de
  `packages/ui` (`PageActionsSlot`) que la mise en page de l'app remplit (emplacement de la barre mobile, nom) ; sans
  lui, « ⋯ » reste dans la ligne. La recherche est marquée `data-ph-keep` : jamais repliée, jamais reprise dans le
  menu (sa copie aurait volé la référence du champ). Les copies du menu perdent leurs `id` (doublons avec les
  originaux masqués). « ← » et Échap vident et referment la recherche (barre compacte seulement) : sinon un champ non
  vide ne se refermerait jamais. Fermée, « Prise en main » rend le focus à « Actions de la page » quand son bouton
  est replié.
- Lot C r109 (site Vite en « 404 » au rejeu vivant, sans la capture du site sous la main) : deux accès à l'adresse
  échappaient à la location virtuelle. `globalThis.location` dans un module (l'en-tête ne remplaçait pas
  `globalThis`) et `document.location` (propriété figée du navigateur, impossible à redéfinir) : un routeur qui les
  lit voit about:srcdoc et affiche sa page 404. Correctif : `globalThis` ajouté à l'en-tête des modules, et
  `document.location` réécrit en `__fdScope.location` dans le code des scripts et des modules. À confirmer sur la
  capture du dev extension.
- Lot C r109, L21 (défilement des zones internes d'une copie HTML) : `data-fd-scroll="<haut>,<gauche>"` est validé par
  le nettoyage du navigateur et par celui du serveur (`html-ingest/lib.ts`, qui fait foi), même règle vérifiée par
  `check-parite-regles` ; 7 chiffres au plus, retiré de html et body. Le cadre repose la position d'un coup, même si
  la page est en défilement doux, et la reprend après le chargement des images si la zone était trop courte. Une
  modification dans l'éditeur garde la position en cours, pas celle de la capture. Le lecteur écoute aussi le
  défilement des zones internes : la bulle suit son élément. Limites : la vignette de la liste des étapes (sans aucun
  script) reste en haut ; une page écrite de droite à gauche a un défilement horizontal négatif, que la règle refuse.

## 24/12 · Extension 0.4.1, lot 15 « vrais sites » (dev extension, validé par le chef et la lead UX)

- Adresse sensible (D11) : avant tout envoi, les valeurs des paramètres au nom sensible (pass, pwd, secret, token, jeton,
  key, auth, session, sid, code, otp, signature, credential) et celles où la détection reconnaît une donnée personnelle
  sont remplacées par `***` ; les identifiants écrits dans l'adresse (`user:motdepasse@`) sont retirés. Le reste de
  l'adresse ne change pas. Cette fuite justifie de publier la 0.4.1 à la place de la 0.4.0.
- Copie HTML pendant un changement d'écran (D14) : une seule page peut attendre derrière une copie en cours.
- Noms d'étapes (P3) : le nom du site n'est retiré que s'il est commun à au moins 2 pages ; un sigle court reste en
  capitales.
- Nom d'un repère (P4) : l'ordre déjà recetté (L63) est gardé, aria-label avant le texte visible (recette UX 015fbe16).
- Barre réduite (P6) : en vidéo, la pastille montre le chronomètre ; les panneaux ancrés à la barre sont masqués quand
  elle est réduite. La pastille compte les zones qui seront floutées (P7). Sans rien à flouter : « Ajouter n étapes »
  depuis « Ajouter à une démo » (P1).
- Contenu des cadres dans la copie HTML (L12) : reporté (chantier du nettoyage commun de `packages/core`), noté en dette.
- Test de l'adresse sensible : le mot de passe d'essai fictif déclenchait gitleaks ; sur `main`, le renommage de la
  constante est fusionné au commit d'origine, la chaîne signalée n'entre donc pas dans l'historique de `main`.
- Lot 16, images et polices de la copie HTML (D15) : elles sont d'abord relues depuis la page elle-même (mêmes limites
  d'adresse, de type et de taille, aucune permission de plus), puis par le service de fond en cas de refus. Les styles,
  scripts et données restent lus par le service de fond. Ce qui est lu ne sert qu'à la capture. Validé par le chef
  (24/12). Le contenu des cadres du même site (L12) devient le lot 17, côté extension seulement, sur le modèle de D7.
- Lot 17, cadres du même site (L12) : recopiés à plat dans la copie fixe, côté extension seulement
  (`lib/htmlFrames.ts`). Styles de la page annulés dans le bloc (`all: revert`), règles du cadre prioritaires, conditions
  de média tranchées dans le cadre au moment de la copie. Exclus : cadres de moins de 2 px, de plus de 2 Mo, vides, et
  cadre dans un cadre (un seul niveau). Un cadre d'un autre site reste annoncé (L9). Le contenu recopié passe par la
  détection de données personnelles et le nettoyage commun, inchangé. Validé par le chef (24/12), version 0.4.2.
- Lot 16 : une feuille de style d'impression garde sa condition dans la copie (D17) ; les fichiers d'une feuille de
  style sont lus douze à la fois (D18, sites DSFR).

## 24 décembre 2026 : recette r109, lot C (mot de passe, page Extension, finitions)

- C1 : la même liste de règles sert à l'inscription, au nouveau mot de passe et au profil (même composant).
- C3, statut RGAA : le centre des apprenants affichait « non évaluée » au public. L'aide unique demandée aurait été
  fausse : le lecteur affiche donc « Accessibilité : non conforme » pour les deux types de centre.
- C3, état d'une démo : « en ligne » veut dire publiée et avec une version en ligne (`lib/demoState.ts`), pour
  l'en-tête de l'éditeur, le bouton Publier et la fenêtre Diffuser. Si la version ne peut pas être lue, Diffuser affiche
  l'échec et « Réessayer », au lieu de « jamais publiée ».
- C3, thème sombre : `text-subtle` et `insp-meta` gardent #8A95A3 (arbitrage UX du 24/12 : la règle est un contraste de
  4,5:1 au moins, pas « jamais sous text-muted »). Contrôle permanent du rapport : `e2e/contraste-sombre.e2e.cjs`.
- C3, champ verrouillé (e-mail du profil) : en sombre, son filet passe à `border-field` ; en clair, il garde `border`.

## 24 décembre 2026 : « Se connecter avec TutoClick », partie serveur

- Décisions du chef : code à usage unique (voie B), refus si un lien d'Auth est en attente (option A), déconnexion
  globale inchangée, comptes visiteurs refusés.
- `private.auth_link_pending` n'est pas exposée par l'API : la fonction Edge l'atteint par
  `public.extension_connect_reserve` (rôle de service seulement), qui contrôle le lien puis prend la place, d'un bloc.
- Réglage `AUTH_LINK_TTL_SECONDS` illisible : la fonction prend un jour, le maximum d'Auth, et le signale au journal.
  Elle refuse alors plus souvent, mais n'annule jamais un lien valable.
- L'empreinte SHA-256 de nos codes est gardée un jour au plus (la durée maximale d'un lien) : sans elle, un code jamais utilisé passerait pour un
  lien reçu et bloquerait la personne jusqu'à son expiration.
- Garde de plus : si le rôle qui lit la table d'Auth était soumis à sa RLS, il lirait « aucun lien » en silence ; la
  fonction échoue dans ce cas.
- La CI rejoue les migrations sur une imitation d'Auth, qui ne verrait pas une mise à jour de Supabase : une étape lance
  donc les vraies images de Postgres et de GoTrue, à des versions fixées à la main.
- Page `/extension/connexion` : l'app contrôle la demande auprès de l'extension à l'arrivée, puis de nouveau au clic sur
  « Autoriser », avant de créer le code. « Réessayer » revient à la question et n'autorise jamais à la place de la
  personne. Une demande remplacée par une plus récente s'affiche comme expirée. Sans réponse de l'extension : 5 s pour le
  contrôle (« introuvable »), 20 s pour la connexion (« n'a pas abouti »).

## 24 décembre 2026 : bouton occupé, saisie animée, filtre de source (demandes UX du 24/12)

- Bouton occupé (règle précisée par l'UX) : `components/BusyButton.tsx`, utilisé par tous les boutons qui affichaient déjà
  un texte en cours. Libellé et largeur gardés, roue, texte en cours annoncé seulement. Il n'est pas `disabled` pendant
  l'action, mais ignore les clics et l'envoi du formulaire : le focus clavier y reste. « Publier » n'affiche donc plus
  « 3/12 ».
- Champ à variables sur une ligne : les `*` et les `[ ]( )` restent des caractères (avant, le champ ne savait pas les
  afficher). Un texte trop long est coupé à l'écran aussi, jamais au milieu d'une variable.
- Filtre de source des visiteurs : la demande de sélection aux flèches en fait un groupe de choix (`radiogroup`), avec un
  seul arrêt de tabulation.
- Canevas de l'éditeur : le texte de la saisie animée montre l'exemple de la variable, plus son code.

## 24 décembre 2026 : r013, capture en direct, côté app

- L'app interroge l'extension toutes les 2 s pendant une capture, toutes les 10 s sinon, et seulement si la page est
  visible. Extension absente ou ancienne : plus d'appel avant le retour sur la page.
- Une étape porte le nom accessible « Étape 3, Créer un contact, Non envoyée » : la spec dit « Étape 3, non envoyée », mais
  le nom doit contenir le titre affiché (WCAG 2.5.3).
- À la limite du plan, la phrase nomme le plan suivant (Free vers Pro, Pro vers Business), pas toujours « Pro ».
- La capture disparaît sans « envoyée » alors que la page était masquée ou l'envoi en cours : la vue lit la base pour
  savoir si la démo est arrivée, elle n'annonce jamais une annulation dans le doute.
- Éditeur réduit sous 1 024 px pendant une capture : le bandeau et les étapes provisoires restent, en lecture. Si la page
  est rechargée dans cette largeur, ils reviennent avec la fenêtre large.
- Capture lancée depuis le popup vers une démo existante : l'éditeur de cette démo ne la montre pas (il ne suit que les
  ajouts qu'il a lancés) ; sa carte dans Mes démos porte la pastille.

## 24 décembre 2026 : page vivante dans une coque (D16, lot A)

- La page vivante est affichée dans une coque qui n'admet, comme cadres d'une autre adresse, que les lecteurs vidéo et
  les cartes de la copie fixe. Les cadres que la page écrit elle-même reçoivent la couche de compatibilité.
- Aucun script n'est bloqué : la règle porte sur les cadres seulement, et l'isolation (`allow-scripts` seul) ne change pas.
- Un cadre vers une adresse non admise reste vide ; la page reçoit quand même « load ». Avant, le vrai site s'y ouvrait.
- Google Maps : la règle ne sait pas écrire « google.* », donc une liste de 15 pays est admise.
- Une page vivante qui quitte son document est remplacée par sa copie fixe. Le navigateur ne dit pas vers quelle page
  elle allait : le lecteur ne peut pas ouvrir la page capturée correspondante.
- Trois e2e cherchent maintenant la page vivante un cadre plus bas (`player-sandbox-vivant`, `repli-connexion`,
  `sandbox-vivant-reglages`) ; « aucune CSP » devient « une seule règle, sur les cadres ».
- L'e2e avec serveur témoin (`vivant-cadres`) est rangé dans « E2E publication », la tâche la plus courte de la CI.

## 24 décembre 2026 : scripts à la demande en page vivante (L23, lot B)

- Safe Browsing vérifie un dossier par groupe de scripts à la demande, pas chaque fichier : la vérification a 5 s et 300
  adresses au plus. Un fichier signalé seul, dans un dossier sain, n'est donc pas vu.
- Une réponse JSONP n'est pas gardée : c'est un script qui porte des données, elle échapperait au remplacement des
  données personnelles. Elle suit le chemin d'avant (le vrai site).
- Un code lu par `fetch` ou XHR est rendu enveloppé, comme les autres scripts : évalué, il voit l'adresse d'origine.

## 24 décembre 2026 : cadres du même site en page vivante (L20, lots C et D)

- C et D sont livrés ensemble : un cadre rempli par un script est retrouvé par l'identifiant de son élément, avec le même
  mécanisme que les autres. Je n'ai pas attendu la mesure d'EspoCRM, qui dépend du relevé de l'extension.
- « Même site » veut dire même origine (protocole, hôte et port) : c'est ce que l'extension peut lire.
- Un cadre rempli par un script est rendu visible même si l'éditeur qui l'a créé reste masqué. Avec TinyMCE, la barre
  d'outils manque : à montrer à l'UX quand l'extension relèvera ces cadres.

## 24 décembre 2026 : encart et avis de la page vivante (spec vivant-cadres)

- La ligne de l'éditeur compte les cadres dont l'encart se voit (120 × 60 et plus), pas les pixels de mesure : sinon le
  nombre annoncé ne correspondrait pas à ce que l'auteur voit.
- L'avis « Ce lien mène hors de la démo… » ne s'affiche pas si la page se quitte seule pendant l'essai caché : le visiteur
  n'a cliqué sur rien et n'a vu que la copie fixe.
- Les notes de version n'avaient pas de fichier : `docs/notes-de-version.md` est créé.

## 24/12 · Extension 0.4.3, étapes en direct r013 (dev extension, tranché par le chef)

- Titre d'une étape montré à l'app avant l'envoi (`fd:live`) : celui de la page, tel quel. Il n'est remplacé par
  « Étape n » que si une adresse e-mail ou un numéro de téléphone y est reconnu. Un nom propre dans un titre de page
  n'est pas masqué. Raison : ce titre n'est montré qu'à la personne qui capture, dans son navigateur, et elle voit déjà
  cette page à l'écran ; rien ne part au serveur, et la vérification avant l'envoi reste la barrière. Tranché par le
  chef (24/12). Code : `apps/extension/lib/live.ts` (`liveTitle`).

## 24 décembre 2026 : page vivante, défilement et comparaison avec la copie fixe

- Les zones internes défilées à la capture sont reposées dans la page vivante avant qu'elle se montre, pendant 4 s au plus
  (une application redessine souvent sa page), et plus jamais après un geste du visiteur dans cette page. Un défilement fait
  dans la copie fixe, pendant l'essai, n'est pas repris.
- Une zone est cherchée par identifiant, puis par ses classes si elles sont uniques, puis par sa place. Elle n'est
  touchée que si elle est assez grande pour la position voulue.
- Trouvé en chemin : la comparaison de la page vivante avec la copie fixe collait les mots de deux blocs voisins d'un HTML
  compact. Des pages vivantes valables restaient figées, et l'éditeur annonçait à tort « Cette page demande une connexion ».

## 24 décembre 2026 : carte d'un lien partagé

- La carte est écrite au build dans la page du lecteur, la même pour tous les liens. L'image a besoin d'une adresse
  complète : elle vient de `VITE_APP_ORIGIN`, déjà fournie au déploiement. Sans elle, la carte n'a pas d'image.
- Marque blanche : la carte ne porte pas la marque (test `shareCard.test.ts`). L'icône d'onglet et le nom de domaine
  restent ceux de l'outil : certaines messageries les affichent à côté de la carte. Les changer demande un domaine par
  espace.

## 24 décembre 2026 : pages vivantes sur Firefox et WebKit

- Une tâche à part (« Pages vivantes »), pas une part de la tâche « Accessibilité et e2e » : la part la plus courte prend
  déjà 19 minutes, et l'installation de deux navigateurs l'aurait fait passer au-dessus de 20.
- WebKit de Playwright est le moteur de Safari, pas Safari lui-même : un essai sur un vrai Mac ou iPhone reste utile.

## 24 décembre 2026 : coque des pages vivantes, règle `object-src`

- La coque porte une seconde règle, `object-src 'none'` : les navigateurs ne rangent pas tous les documents imbriqués
  sous `frame-src`. Aucun script n'est bloqué. Un contenu affiché par `object` ou `embed` (PDF, ancien module) est vide.

## 24 décembre 2026 : vidéo lue par-dessus une page vivante

- Cadre vidéo `allow-scripts allow-same-origin`, `strict-origin` : tranché par le chef, pour ce seul cadre. Droits
  `allow` limités à `autoplay; fullscreen` (chef), moins que la spec UX.
- `?autoplay=1` est la seule chose ajoutée à l'adresse, écrite en dur : la spec demande la lecture automatique après le clic.
- Navigateur sans `navigator.userActivation` (Safari avant 16.4, Firefox avant 120) : le bouton ne fait rien. La règle
  « jamais sans clic » passe avant.
- « videoseries » (liste) et « live_stream » (direct) ont 11 signes comme un identifiant : refusés, encart sans bouton.
- « Fermer » n'a pas d'infobulle : au clavier, le premier Échap n'aurait fermé que l'infobulle.
- En sombre, la barre de la couche prend les couleurs du cadre du lecteur, pas la carte blanche : l'anneau de focus s'y voit.
- Tests modifiés parce que la spec change : dans `vivant-cadres`, l'exemple de cadre admis est une carte ; dans
  `repli-connexion` (cas F), contenus et vidéos sont comptés sur deux lignes.
- **Exception « vidéos et cartes » à la règle « jamais `src` »** (accord du chef, 24/12) : la réception garde un `<iframe>` d'un
  autre site s'il vient d'une vidéo ou d'une carte de `embedFrame.ts`, sous son adresse canonique. La règle reste entière
  pour tout autre cadre.
- Une carte Google Maps passe toujours par `www.google.com`, quel que soit le pays d'origine : la coque n'admet plus que deux
  adresses. Les cartes avec une clé d'API (`/maps/embed/v1/`) ne sont pas gardées.
- Une vidéo au `http` simple n'est plus reconnue comme vidéo : elle prend l'encart « Contenu externe ».
- Limite acceptée par le chef : un clic ailleurs dans la page capturée vaut aussi geste du visiteur. La page peut alors ouvrir
  la couche, au pire sur une vidéo YouTube à identifiant validé. Un jeton par encart a été étudié et écarté : la page lit le
  contenu de ses propres cadres, donc le jeton, et pourrait le renvoyer. Il compliquerait sans protéger.
- Petit écran (spec §7) : le bouton du lecteur apparaît quand l'échelle de la page passe sous 32/44. La page annonce ses vidéos
  visibles (identifiants seulement, 20 au plus) à chaque changement. Pas de bouton dans une démo HTML guidée : elle montre la copie fixe
  (spec html-guidee-copie-fixe), donc jamais d'encart vidéo.
- Firefox et Playwright : un cadre écrit dans le HTML, bloqué puis remplacé par l'encart, s'affiche bien (vérifié sur image),
  mais l'outil de test n'y a plus accès et attend sans fin. Ces cas se testent par un clic à l'écran et au clavier.

## 24 décembre 2026 : place d'une vidéo dans la copie fixe

- **Exception « marque vidéo » au retrait des cadres** (accord du chef) : à la place d'une vidéo admise, les deux nettoyages
  laissent `<iframe data-tc-video>`, vide, avec `class`, `style`, `width` et `height` seulement. Tout autre cadre est retiré.
  Une marque reçue avec une adresse est retirée, avec un contenu ou un autre attribut, elle est vidée. Un style qui
  contient une adresse, `expression` ou un échappement CSS est laissé en entier.
- Le lecteur y pose l'encart gris de la page vivante (`VIDEO_OFF_NOTE`, une seule source). Le clic le traverse, pour qu'une
  étape guidée posée sur la vidéo reste cliquable.
- Dans un Sandbox, la copie fixe se voit un instant avant la page vivante : l'encart y est sombre, avec son icône seule, et ne
  devient gris que si la copie fixe reste (VV-01, avis UX).
- Dans la page vivante, les vidéos et cartes écrites dans le HTML perdent la bordure en relief du navigateur : la réception
  ne garde pas `frameborder`.

## 25 décembre 2026 : ancienne forme de Google Maps

- `maps.google.<pays>/maps?…&output=embed` est gardée, réécrite en `https://www.google.com/maps?…&output=embed` avec `q`, `ll`,
  `z` et `t` seulement (demande du chef). Essai réel, cadre isolé : Google la redirige vers `/maps/embed`, la carte s'affiche.
- `output=embed` est exigé, et `q` ou `ll` aussi : un itinéraire (`saddr`, `daddr`) n'aurait plus de lieu, il reste retiré.

## 25 décembre 2026 : vidéo de fond (vivant-video §9)

- « C'est un décor » est écrit dans l'adresse canonique (`?controls=0&loop=1`, ou `?background=1`), pas dans un attribut
  de plus : la liste d'attributs gardés, fixée par le chef, ne change pas. Le lecteur n'ouvre jamais cette adresse.
- `pointer-events: none` : la valeur calculée sur le cadre décide. Elle est héritée d'un parent, sauf si le cadre la rétablit :
  il reçoit alors les clics, et reste une vidéo à lire.
- Ce critère ne se voit qu'au rendu : le lecteur le lit dans la page vivante. Pour la copie fixe, l'extension pose `tabindex="-1"` sur
  sa copie du cadre avant le nettoyage.
- Copie fixe : la marque vaut `fond` (`data-tc-video="fond"`), seule valeur admise en plus de la valeur vide.
- VV-02 (UX, vraie page UIkit) : réglages élargis (`controls=0` avec `loop`, `mute` ou `autoplay`), et critère de recouvrement
  ajouté (`packages/core/src/backdrop.ts`, prêt pour l'extension et utilisé par le lecteur). Le cadre doit dépasser son conteneur
  des **deux** côtés opposés, de 4 px au moins : une vraie vidéo trop large pour sa colonne ne dépasse que d'un côté.

## 25 décembre 2026 : lecteur sur téléphone (LM-01, LM-02)

- LM-01 : la règle vaut à toutes les tailles d'écran, pas seulement sur téléphone (une démo intégrée dans un petit cadre a le même
  défaut). Le placement choisi par l'auteur est gardé tant que la bulle tient. Même règle pour le guide d'une démo Sandbox.
- LM-01 : le bandeau passe en haut de la scène quand l'élément montré est dans sa moitié basse, sinon il le couvrirait. Le texte
  est à gauche et défile ; le compteur et le bouton restent entiers à droite.
- LM-02 : une étape dont l'auteur a réglé le zoom garde son échelle ; la scène grandit d'autant et la bulle la suit (décision de la
  lead UX), sans bouger la barre, qui reste en bas de l'écran. Elle arrive elle aussi déjà cadrée. « Voir tout l'écran » garde les proportions de la capture.
- LM-02 : l'étape arrive déjà cadrée, sans zoom animé : l'animation partirait d'une image plus petite que la scène.
- LM-02 : l'agrandissement reste ×2 et ne monte que si l'image ne couvre pas la scène. Le lien sous la capture ne compte pas
  comme du vide.
- LM-03 : la zone de texte n'est un arrêt au clavier que si elle déborde ; un texte court n'en ajoute pas.

## 25 décembre 2026 : éditeur sans étape (ED-01)

- La phrase d'origine est gardée, en deux parties : « Aucune étape » en titre, la consigne en dessous. En lecture seule, le titre
  seul : la personne ne peut rien ajouter.
- Le bouton du centre ouvre le même menu que celui de gauche, produit au même endroit du code (`StepList`).

## 25 décembre 2026 : extension, vidéo de fond reconnue à la capture (VV-02)

- L'extension ne décide rien : elle appelle `isBackdrop` (page affichée) et `embedOfTag` (balise, tous ses attributs) de
  `packages/core`. Une vidéo vue en fond est signalée à `embedOfTag` par `tabindex="-1"` ; le cadre gardé dans
  l'enregistrement vivant ne reçoit que l'adresse « de fond » rendue et les attributs sûrs.
- Le rendu se lit sur la page affichée, mais l'enregistrement vivant part du document **source** : pour relier les deux,
  l'extension utilise le couple service + identifiant de la vidéo (`youtube:c2pz2mlSfXA`).
- **Limite** : si une page contient deux cadres de la même vidéo, dont un seul sert de fond, les deux sont gardés en fond
  dans l'enregistrement vivant (aucun encart « Lire la vidéo » pour le second). Cas jugé rare. La copie fixe n'a pas cette
  limite : chaque cadre y est relié à sa propre copie.

## 25 décembre 2026 : quiz et formations (QZ-01, QZ-02, FO-01)

- QZ-02 : le quiz s'enregistre tout seul, il n'y a pas de bouton « Enregistrer ». Les erreurs masquées s'affichent donc à la sortie du
  champ, au passage à une autre question ou à « Tester le quiz ». Une question déjà enregistrée incomplète les montre dès
  l'ouverture : c'est là qu'arrive une personne dont la publication est bloquée.
- QZ-02 : la pastille « Question incomplète » de la liste reste dès l'ajout. Elle dit un état, pas une erreur de saisie.
- FO-01 : l'onglet Structures n'avait aucun message à vide ; il en a un, qui cite son bouton « Ajouter ».

## 25 décembre 2026 : extension 0.4.6, carte « capture non envoyée » du popup

- « Supprimer la capture » est le bouton de confirmation dans tous les cas, **vidéo comprise** (la recette UX dit « dans tous les
  cas » ; avant : « Supprimer la vidéo »). La phrase au-dessus dit toujours ce qui est perdu.
- Carte d'une capture d'un autre compte : à l'ouverture, le focus va sur « Changer de compte », l'action la moins risquée, et
  plus sur « Supprimer » (validé par le chef).
- « Changer de compte » passe par la déconnexion ordinaire du popup (la même que le menu) : une seule déconnexion dans le code.

## 25/12 : page vivante sans appel de données à la relecture, et copie fixe imposée après un masquage (chef d'orchestre)

- **Décision** : à la relecture, une page vivante ne lit plus de données sur le vrai site (règle `connect-src`
  dans la coque, couche sans repli vers le site). Une lecture non enregistrée reçoit une réponse vide.
- **Décision** : si l'auteur a masqué un texte ou flouté une image sur une page, et que la valeur se retrouve dans
  le code ou les réponses enregistrés, cette page est montrée en copie fixe, jamais en vivant. L'extension pose
  la marque à l'envoi ; les valeurs masquées ne quittent pas le navigateur.
- **Pourquoi** : le banc du 25/12 a montré que des données masquées pouvaient réapparaître en vivant, venues du
  code du site enregistré. La mesure sur 10 sites montre que le blocage des appels ne change aucun affichage.
- **Lien avec D16** : D16 donnait la priorité au fonctionnement, et les lectures non enregistrées allaient au vrai
  site. Ces décisions la durcissent pour la sécurité. **À confirmer par le propriétaire** ; `DECISIONS.md` n'est
  pas modifié en attendant.

## 25 décembre 2026 : page vivante qui ne démarre pas (vivant-repli)

- Seuil de ressemblance : 80 %, la valeur proposée par l'UX. Banc de dix vrais sites : 83 à 100 % quand la page est juste, 0 à
  66 % quand elle montre une erreur ou un autre écran. Une page de connexion à 73 % (15 mots, dont un masqué) garde sa copie.
- Les erreurs de script ne comptent pas à elles seules : trois sites justes en ont une à trois au démarrage. Le texte
  retrouvé décide. L'écran de chargement qui recouvre la page n'est pas mesuré à part : aucun cas au banc.
- Raison affichée à l'auteur : seulement « données non enregistrées », la seule que le lecteur connaît avec certitude.
- Le « repli » n'est pas compté dans le suivi des visites : il faudrait un nouveau type d'événement en base.

## 25 décembre 2026 : masquages de l'éditeur appliqués au fichier publié (décision du chef)

- L'application se fait dans l'app, à la publication, comme pour les captures. L'élément est vidé sur place, jamais retiré :
  les autres sélecteurs de la page (liens, points chauds) restent justes.
- Un texte, une image ou un graphique remplacé suit la même règle : appliqué au fichier, et la page reste en copie fixe.
- À la publication, les valeurs d'origine sont cherchées dans les enregistrements vivants de toute la démo (mot entier,
  3 caractères au moins, échappements décodés). Une page dont l'enregistrement en contient une reste en copie fixe.
  Une valeur lisible en clair dans une copie fixe publiée ne compte pas (décision du chef) ; la page où elle est masquée
  reste toujours en copie fixe. Règle commune avec l'extension : `stillHidden`, `packages/core/src/htmlBake.ts`.
- Dans un élément flouté, un dessin vectoriel de plus de 32 unités (graphique, signature) est vidé ; une petite icône reste.
- Le nom du fichier publié dépend des modifications : une page sans modification garde son nom.

## Publier : nombre de zones floutées d'une page HTML (25/12)

- Règle UX : le nombre compte les zones des captures d'écran et les éléments floutés des pages HTML. Un élément masqué,
  remplacé ou supprimé n'y entre pas.
- Décidé seul : les éléments floutés par l'extension à la capture (`html_meta.blurred`) sont comptés aussi, car ils sont
  floutés pour le visiteur.
- Le bilan gardé avec chaque version (`public_ack`, repris dans l'export « Mes données ») suit la même règle : migration
  20261225120000, sur décision du chef. La fenêtre compte aussi les zones de la capture « Avant », comme ce bilan.
- Les versions déjà publiées gardent leur bilan : il garde la trace de ce que l'auteur a vu en confirmant (accord du
  chef, 25/12).

## Parcours d'un nouvel utilisateur : le focus suit l'action (25/12)

- « Nouvelle démo », étape 2 : le focus va à la première source. Avant, il restait sur le bouton du bas, devenu
  « Annuler » : un second appui sur Entrée fermait la fenêtre. « Retour » rend le focus au type gardé.
- Fichier retiré d'une zone de dépôt : focus sur le bouton de choix (toutes les zones de l'app).
- Inscription : focus sur « Vérifiez votre boîte mail » ; « Renvoyer l'e-mail » garde le focus pendant l'envoi, comme
  dans la connexion.
- Recherche des Paramètres sous 768 px : le raccourci clavier n'est plus affiché, comme dans Démos.

## ON-01 : la « Prise en main » ne couvre plus l'accueil (25/12)

- Règle UX : à 390 px, le panneau ne s'ouvre pas seul ; à droite de la page, sa carte ne répète pas « Nouvelle démo ».
- Décidé seul : la règle vaut sous 1 024 px, là où le panneau est un tiroir qui couvre la page. Son ouverture n'y est pas
  gardée. En tiroir, la carte garde son bouton : l'état vide est caché derrière.

## PB-01 : la fenêtre Publier (25/12)

- Règle UX et chef : l'accès se choisit dans la fenêtre, une seule case vaut les deux confirmations gardées en base.
- L'accès et le mot de passe sont enregistrés avant la mise en ligne. En cas de refus, rien n'est publié.
- Décidé seul : l'encadré des différences n'apparaît qu'à une nouvelle publication ; le bilan s'ouvre d'office quand une
  détection reste non floutée ou quand des images importées n'ont pas été analysées.
- Décidé seul : « Autres réglages d'accès » reste sous les cartes et mène à Partager › Accès.
- Domaine seul (D20) : pas de case, comme aujourd'hui.
- Noté : le champ mot de passe partagé a le rôle `combobox` sur un champ `password`. axe le relève en bonne pratique,
  hors règles WCAG ; le test de la fenêtre contrôle les règles WCAG, comme les autres tests de ce champ.

## SH-01 : Partager avant et après la publication (25/12)

- Règle UX et chef (D12) : avant la première publication, seul « Accès » s'ouvre. Les autres modes, « Exporter »
  compris, sont grisés avec la raison. Une démo dépubliée garde le bandeau et tous ses modes.
- Décidé seul : si l'accès choisi n'est pas encore enregistré (mot de passe non saisi, aucun invité, aucun domaine),
  « Publier » est inactif, avec la raison. Sinon la démo partirait en ligne avec l'accès précédent.
- Décidé seul : « Publier » reste collé en bas de la fenêtre quand une carte dépliée allonge la page ; les réglages
  repliés s'ouvrent d'office s'il y a déjà une date d'expiration.
- Après la publication, l'ordre devient : réussite, lien, adresse, accès, paramètres d'URL, confirmation RGPD. Le focus
  arrive sur « Copier le lien ».
- À 390 px, publier ouvre aussi Partager. Avant, un simple message s'affichait et le focus allait sur « Voir la démo ».

## SH-02 : lien lisible et adresse personnalisée (25/12)

- Règle UX : lien raccourci au milieu à l'écran, entier dans l'infobulle, le nom accessible et la copie.
- Décidé seul : seul un identifiant est coupé ; une adresse personnalisée reste lisible en entier. Ctrl + C dans le
  champ copie aussi le lien entier.
- Décidé seul : l'aperçu sous « Nom dans l'adresse » garde « /#/l/ », la vraie forme de l'adresse, car on peut la
  recopier à la main. La maquette montre une forme sans « # » qui n'existe pas aujourd'hui.
- SH-03 : le champ du lien garde aussi « /#/ ». Le lecteur ne lit que cette partie : sans elle, l'adresse recopiée
  n'ouvre rien. Champ, aperçu et copie montrent la même forme.
- « L'ancienne adresse redirige… » n'apparaît que lorsqu'on change un nom déjà enregistré.

## ON-01, complément : lien de l'état vide et ouverture unique (25/12)

- Règle UX : le panneau s'ouvre seul une seule fois, à la première arrivée. Sous 1 024 px, l'état vide de Démos porte le
  lien « Prise en main · 0/6 ». Liste vide : « Nouvelle démo » de l'en-tête n'est plus un bouton plein.
- Décidé seul : un panneau ouvert à la main reste ouvert à la visite suivante, comme avant ; seule l'ouverture
  automatique ne se répète pas.
- Conséquence à 390 px : liste vide, « Nouvelle démo » de l'en-tête passe dans « ⋯ » (règle du 24/12 : sans bouton
  plein, aucune action dans la ligne). Celui de l'état vide est à l'écran.
- Sandbox vide n'est pas touché : la règle vise Démos.

## PB-02 à PB-04 : accès de départ d'une démo neuve (25/12)

- Demande UX et chef (PB-03, D12) : quand les règles de l'espace interdisent le lien ouvert, une démo neuve naît en accès
  permis et la fenêtre Publier coche cet accès. Migration 20261225130000.
- Ordre décidé seul : par domaine (celui de l'auteur, hors messagerie grand public), sinon sur invitation. Si seul le mot
  de passe est permis, rien n'est posé : il se choisit dans la fenêtre Publier.
- Sans règle de l'espace, rien ne change : première démo par domaine (D20), les suivantes en lien.
- Décidé seul : les brouillons jamais publiés suivent aussi quand les règles changent. Une démo publiée garde son accès.
- Décidé seul : la base applique aussi ces règles à la première publication ; `regles_partage.test.sql` est aligné.
- « Sur invitation » sans invité, ou « Par domaine » sans domaine : « Publier » attend, avec la raison.

## Lot A, point 13 : « e‑mail » ne se coupe plus (25/12)

- Règle UX : trait d'union insécable (U+2011) dans tous les textes affichés par l'app. Un test de `fr.json` le garde.
- La police de l'app n'avait pas ce caractère : il reprend le dessin du trait d'union (README des polices).
- Gardent le trait d'union ordinaire : e-mails envoyés, en-têtes des fichiers CSV, fichier « lisez-moi » de l'export,
  textes par défaut du formulaire (enregistrés dans la démo et lus par le lecteur, dont la police n'a pas U+2011).
- Les recherches des menus et des variables, et l'import CSV, traitent les deux traits d'union de la même façon.
- Hors du lot : lecteur public, extension, pages légales et articles d'aide.

## Lot A, point 14 : l'avis d'import ne couvre plus rien (25/12)

- Règle UX : l'avis se place dans le flux, au-dessus de la liste des étapes. À 390 px, il est en tête de la page.
- Décidé seul : même place pour une image remplacée ou ajoutée dans l'éditeur ; les imports à la suite s'additionnent.
- L'avis reste jusqu'à sa croix. Colonne des étapes repliée (48 px) : il n'y tient pas, il reste un toast en bas.

## Lot B : quand l'extension n'est pas disponible (25/12)

- Règle UX : la phrase « L'extension TutoClick n'est pas encore disponible… », « Importer des images » en bouton
  principal, plus de « Écrivez-nous ». « Demander l'extension » seulement si l'espace a un lien de support, pour ses
  propriétaires et administrateurs. La carte de la barre latérale est cachée sans lien d'installation.
- Sous 1 024 px, une seule phrase, sous le bouton d'import ; le bandeau « La capture se fait sur un ordinateur » ne
  s'affiche plus avec l'import. Il reste quand l'extension est disponible et que l'import n'est pas à l'écran.
- « Continuer sans importer » : l'étape 5 ne repropose pas l'import. « Partir d'une démo vide » vient en premier, avec
  l'illustration des modèles. Texte écrit seul : « Deux façons de commencer. Vous pourrez ajouter vos images plus tard. ».
- Décidé seul : un lecteur, qui ne peut pas importer, ne voit que la première phrase sur la page Extension.
- Tests : `_lien-extension.cjs` donne un lien d'installation à un seul navigateur. La carte et la page Extension sont donc
  testées avec et sans lien (en CI, le serveur tourne sans).

## Lot C : titre des étapes importées, « hotspot » (25/12)

- Règle UX : le nom du fichier sert de titre (« devis-1.png » devient « devis 1 »), jamais de texte alternatif.
- Décidé seul : tant que le titre est celui du fichier, il suit encore le titre de la première bulle, comme une étape sans
  titre. Un titre saisi n'est jamais remplacé.
- Décidé seul : « Capture d'écran de l'étape n » est écrit au moment de publier, avec le numéro du moment, et retiré dès
  que l'étape a un vrai titre (`editor/fileTitle.ts`). Un texte saisi n'est jamais touché. Le champ montre ce texte comme
  un exemple.
- Une image ajoutée dans l'éditeur prend aussi le nom de son fichier ; une image remplacée garde le titre de l'étape.
- « Point d'intérêt » et « points chauds » deviennent « hotspot » partout. Dans Publier : « aucun hotspot » quand l'étape
  n'en a pas, « bulle vide » quand le texte manque. Remplace la règle qui évitait « hotspot » dans le panneau vide.

## Lot E : le domaine autorisé est nommé (25/12)

- Règle UX : « Démo publiée ! Seules les adresses @agence.example peuvent l'ouvrir. » et, sur la carte d'accès, « Toute
  adresse @agence.example » (trois domaines au plus, puis « et 2 autres »).
- Décidé seul : la phrase est dans la boîte de réussite de Partager, plus en message bref par-dessus, pour ne la dire
  qu'une fois. Depuis Diffuser, où Partager ne s'ouvre pas, le message bref reste.

## Lot F : statistiques sans démo, adresse d'inscription, import (25/12)

- Règle UX : sans aucune démo, la vue d'ensemble d'Analytics ne montre qu'un état vide. Les onglets restent.
- Décidé seul : si des visites existent encore (démos parties à la corbeille), les chiffres s'affichent comme avant. Les
  autres onglets gardent leur propre état vide.
- « Élargir à 90 jours » vaut pour tous les espaces : proposé seulement si la période d'avant, ou à défaut les 90 derniers
  jours, contient des visites. Une lecture de plus, faite seulement quand la période d'avant est vide.
- « Modifier l'adresse » garde aussi le nom, le mot de passe et la case cochée.
- Décidé seul : images choisies, la source « extension » disparaît comme les modèles et l'IA. Le bouton principal garde son
  nom, « Créer la démo ». « Retirer les images » ramène les autres sources.

## Parcours d'un auteur régulier : accrocs corrigés (25/12)

- « Déplacer vers… » d'une carte rangeait la démo dès le choix du dossier, et « Annuler » n'annulait rien. La carte ouvre
  maintenant la même fenêtre que le groupe, sur le dossier de la démo : rien ne bouge avant « Déplacer ».
- « Supprimer l'étape » du panneau ouvrait une fenêtre vide. Elle dit ce qui est perdu et que c'est définitif : cette
  suppression ne passe pas par Ctrl Z. Le menu du rail, lui, supprime tout de suite avec « Annuler » pendant 6 s ; accorder
  les deux est une question posée à l'UX.
- Rechercher et remplacer tournait en boucle de rendu tant que la barre était ouverte : corrigé, et les deux champs disent à
  quoi ils servent.
- « Clés d'API » des Intégrations promettait de piloter les démos : une clé ne fait que lire. Texte corrigé.
- Focus gardé après une invitation, un archivage, une suppression, et à l'ouverture de l'assistant désactivé.
- Test : `e2e/auteur-regulier.e2e.cjs`.

## ED-01 : donnée repérée et encore lisible (25/12)

- « En attente » a maintenant une seule définition (`editor/detections.ts`, `private.pii_open` pour le bilan gardé) : ni
  floutée à la capture, ni couverte en entier par une zone de l'éditeur, ni ignorée, ni sortie du cadre. Une ellipse ne couvre
  pas : ses coins restent lisibles. Retirer la zone fait revenir l'alerte.
- Avant, une zone posée à la main ne retirait jamais la donnée du bilan de Publier.
- Décidé seul : au-delà de 3 données sur l'étape, les étiquettes s'ouvrent au survol ou au focus ; le contour reste.
- Décidé seul : « Ignorer » s'annule avec Ctrl Z, et le bilan dit « 1 détection ignorée », aussi dans la version gardée.
- Une image remplacée efface les données repérées sur l'ancienne ; elle compte déjà comme « image importée non vérifiée ».

## Annuler et rétablir : toutes les actions, nommées (25/12)

- Règle UX : Ctrl Z défait la dernière action, quelle qu'elle soit, et l'annonce. L'historique garde maintenant les étapes
  (ajout, copie, collage, import, capture, déplacement, suppression), les hotspots, les chapitres, le formulaire supprimé et
  l'image remplacée (`history/undoHistory.ts`, écritures dans `useDemoEditor.ts`).
- Une étape supprimée à la main va à la corbeille de 30 jours déjà utilisée par l'assistant, au lieu d'être effacée tout de
  suite. Elle revient avec ses commentaires et son contenu du moment.
- Une action de structure à la fois : Ctrl Z attend la précédente. Refusée par le serveur, elle reste la prochaine à défaire.
- « Annuler » d'une notification ne défait que son action, même si d'autres ont suivi.
- Décidé seul : ajouter puis poser un formulaire reste deux actions ; seule sa pose se défait avec Ctrl Z. Les variables de
  l'espace, visibles dans les autres démos, n'y sont pas.
- Les actions de structure de l'assistant (étapes, hotspots, chapitres, formulaire, questions) y sont aussi, à la demande de
  l'UX : chaque Ctrl Z en défait une, la nomme et met sa carte à « Annulée ». « Tout annuler » d'une carte retire son entrée.

## ED-03 : étape sans bulle (25/12)

- La section « Bulle » reste en tête du panneau : une phrase et « Ajouter une bulle ». La bulle se pose là où le clic a été
  capturé ; sans clic connu, au centre. Le focus va à son titre.
- « Voir l’étape » du bilan de Publier ouvre l'étape avec le focus sur ce bouton.
- Le bilan de Publier s'ouvre déplié quand il reste un avertissement d'embranchement : replié, il passait inaperçu.
- Tests : `e2e/etape-sans-bulle.e2e.cjs`, `panels/NoBubble.test.ts`.

## Listes d'Analytics, de Leads et de Visiteurs (25/12, points 2, 3, 5, 6 et AU-01)

- « Exporter » de l'onglet Sessions donnait les vues par jour : il donne les sessions, toutes pages comprises. Celui des
  Leads s'arrêtait à 200 lignes : il va jusqu'au bout. Une page en échec n'exporte pas un fichier incomplet.
- « Exporter » retiré de Sondages et de Segments, où il donnait les vues par jour. Alertes n'a plus de barre de filtres.
- Leads : un seul tableau (`LeadsGrid`) pour l'espace et pour une démo. Décidé seul : les cases et la corbeille ne
  s'affichent que pour qui peut supprimer. L'espace les montrait aux éditeurs, alors que la base refuse leur suppression.
- Trois fenêtres passées au gabarit commun ; la mesure des visites relit la page après sa fermeture, sinon elle se rouvrait.
- Visiteurs : état vide illustré. Décidé seul : avec un filtre posé et rien de plus ancien, « Aucune session ne correspond
  à ces filtres », avec « Réinitialiser les filtres ».
- Décidé seul : sous 768 px, chaque valeur d'une carte garde le nom de sa colonne.
- `components/SegmentedChoice.tsx` : liste déroulante sous 480 px (point 10), déjà utilisée par Visiteurs.
- Test : `e2e/stats-listes.e2e.cjs`.

## ED-02 et ED-04 : panneau de 1024 à 1279 px, valeurs de l'Aperçu (25/12)

- Le panneau pousse toujours le canevas. Décidé seul : quand il lui laisserait moins de 560 px, la colonne des étapes se replie
  à 48 px, le temps que le panneau reste ouvert (`foldBelow`). Rouverte à la main, elle le reste. Le repli d'office n'est pas
  gardé comme un choix.
- L'Aperçu reçoit les mêmes valeurs que le canevas, avec le même sélecteur ; en changer garde l'étape affichée. Décidé seul :
  les valeurs calculées (titre de la démo, date) y sont les vraies, pas des exemples.
- Décidé seul : sélecteur et mention absents d'une démo sans variable ; en valeurs par défaut, le bandeau le dit aussi.
- « Valeurs de repli » devient « Valeurs par défaut » dans l'éditeur (ED-06).
- Tests : `e2e/panneau-pousse.e2e.cjs`, `e2e/apercu-valeurs.e2e.cjs`, `panelWidth.test.ts`.

## Corbeille des étapes et exports de leads : vérifications du chef (25/12)

- Une étape supprimée à la main prend le même chemin que celle de l'assistant (`soft_delete_steps`). Elle sort de l'éditeur,
  de la version publiée, des copies et des exports, qui lisent la version publiée ; la purge de 30 jours la couvre
  (`etapes_suppression_douce.test.sql`, garde `check-live-steps.mjs`).
- L'export des leads garde les droits de lecture : la base refuse `workspace_leads` et la table `leads` sous le rôle éditeur.
  Il lit page par page ; pendant ce temps le bouton dit « Export en cours… » et la page répond. 50 000 lignes : 60 ms de mise
  en forme. Celui d'une démo s'arrêtait aussi, à 1 000 lignes : corrigé.

## VE-01 : versions publiées (25/12)

- Panneau « Versions publiées » (menu « … »), lu par `demo_versions_list`. Une publication interrompue n'y est pas.
- L'accès choisi est gardé avec chaque version depuis la migration 20261225150000. Avant, il n'est pas affiché.
- « Voir » relit le fichier mis en ligne, avec les règles d'`open-demo` : images signées, copie fixe d'une page masquée.
- Décidé seul : la ligne « Brouillon » suit la comparaison réelle, pas la date de modification.
- Test : `e2e/versions-publiees.e2e.cjs`, `versions_publiees.test.sql`.

## VE-02 : revenir à une version publiée (25/12)

- Chaque publication garde une copie de son brouillon (`private.demo_drafts`, aucun accès direct). « Revenir à cette version »
  la remet à la place du brouillon ; la version en ligne, son accès et ses liens ne changent pas.
- Une version publiée avant la migration 20261225150000 n'a pas cette copie : son bouton est indisponible, avec la raison.
- Les flous et les masques reviennent tels quels. Décidé seul : une détection « ignorée » redevient à vérifier.
- Les étapes absentes de la version vont à la corbeille (30 jours). Le brouillon remplacé est gardé 30 jours lui aussi ;
  « Annuler », Ctrl Z et Ctrl Maj Z y passent.
- Décidé seul : un fichier disparu (vidéo purgée) refuse le retour et nomme l'étape ; une voix off disparue n'empêche rien, la
  notification la signale. Les purges des vidéos et des voix ne changent pas.
- Recette UX : le bouton est inactif sur une version identique au brouillon (`demo_versions_same`, contenu comparé par la
  base). Revenir à la version en ligne remet la date de sa publication : la démo n'est plus « Modifiée ».
- Limite : une autre personne qui a la démo ouverte voit le changement en rechargeant, comme pour une étape supprimée.
- Tests : `e2e/revenir-version.e2e.cjs`, `revenir_version.test.sql`.

## Lot P3 du parcours d'un auteur régulier (25/12)

- Sous 480 px, un choix segmenté devient une liste déroulante partout (`components/ChoiceList.tsx`). Décidé seul : les onglets,
  les boutons en icônes seules et le choix du thème gardent leur forme.
- Sous 768 px, les Paramètres n'ont qu'un titre, celui de la barre (c'est le h1). Sans phrase ni action, pas d'en-tête.
- « Affichage » d'une étape texte : le mode choisi se lit sur le choix segmenté. Décidé seul : pas répété à côté du titre.
- « +2 » : les trois premières icônes gardent l'ordre actuel, l'avertissement en tête.
- Écran tactile (`pointer: coarse`) : raccourcis cachés dans les menus, les recherches et les infobulles.
- Aperçu : la forme du lecteur est dessinée par l'app tant que le lecteur n'a pas répondu.
- Test : `e2e/finitions-p3.e2e.cjs`.

## Statut « Modifiée » : le contenu date la démo (25/12, accord du chef)

- Une étape, une bulle, un chapitre, un formulaire ou une question ajouté, changé ou retiré date maintenant la démo
  (`private.content_dates_demo`). Avant, une démo publiée dont on changeait une étape restait « Publiée ».
- Effet sur le tri : « récemment modifiées » remonte aussi une démo dont seul le contenu a changé.
- Ne datent pas : les purges, une ligne réécrite à l'identique, les notes d'une étape (jamais publiées), le journal de
  l'assistant. Un contenu changé par l'assistant date la démo, comme à la main : il n'est pas publié non plus.
- Décidé seul : publier ou retirer ne date plus la démo. Un envoi de fichiers de plus de 2 s la rendait « Modifiée » dès sa
  mise en ligne.
- `security definer` : les membres n'ont pas le droit d'écrire `demos.updated_at`. Une seule écriture par transaction.
- Pas de rattrapage des démos existantes : leur date reste celle d'avant.
- Tests : `contenu_date_la_demo.test.sql`, `e2e/statut-modifiee.e2e.cjs`.

## Page vivante vide ou cassée : retour à la copie fixe (25/12, demande du chef)

- Avant, le lecteur jugeait une page vivante sur le texte présent dans son document, une fois. Quatre cas laissaient un écran
  blanc : écran effacé quand un morceau de l'application manque, texte présent mais invisible, écran de peu de mots, page
  vidée après un clic.
- Maintenant, la page dit aussi si elle montre quelque chose (`LIVE_VISIBLE`). Vide, elle n'est pas montrée.
- Décidé seul : une fois affichée, elle est surveillée chaque seconde. Vide deux fois de suite, même après un clic du visiteur,
  la copie fixe la remplace, sans message (la ligne de `vivant-repli.md` §3 suffit). Le focus reste dans la page. La ligne
  n'est annoncée aux lecteurs d'écran qu'une fois par visite (demande UX).
- Décidé seul : une erreur qui remplace l'écran dans les 6 s, avant tout geste du visiteur, donne aussi la copie fixe. Après un
  geste, un texte différent est normal : seul l'écran vide compte.
- La vérification de l'éditeur (`liveCheck`) suit la même règle.
- Tests : `e2e/vivant-vide.e2e.cjs` (aussi Firefox et WebKit en CI), `liveHealth.test.ts`.

## Page vivante : ses ressources viennent de la capture (25/12, demande du chef)

- Les données ne sortaient déjà plus. Styles, images, polices, médias et préchargements non plus maintenant (`LIVE_CSP`,
  `liveShell.ts`). La copie fixe ne demandait déjà rien.
- Les scripts : section suivante.
- Coût mesuré sur neuf vrais sites, premier écran, dans le vrai lecteur : un seul passe de la version vivante à sa copie fixe.
- Les liaisons directes entre navigateurs (WebRTC) sont retirées, comme les autres canaux d'envoi.
- Test : `e2e/vivant-reseau.e2e.cjs`. Il attendait que styles et images soient demandés au site ; il vérifie maintenant l'inverse.

## Page vivante : aucun script demandé au site (25/12, décision du chef)

- **À confirmer par le propriétaire au retour (lien avec D16).** Tous les scripts de la capture s'exécutent toujours, dans
  l'iframe isolée. Un script absent de la capture n'est plus cherché sur le site d'origine : une relecture ne demande rien.
- Un geste qui attend un tel script ne laisse pas l'écran figé : la copie fixe de l'étape prend la place (`liveStuck.ts`).
- Décidé seul : ne comptent que les scripts du site (même origine, ou dossier d'un script capturé), jamais ceux d'un tiers
  (mesure d'audience). Si la page change d'adresse dans la seconde et demie, elle suit son chemin.
- Décidé seul, après mesure : quand il manque un script du site, un bouton sans aucun effet donne aussi la copie fixe. Sans
  cela, Docusaurus restait affiché avec des boutons morts.
- Mesuré après un clic, dans le vrai lecteur : Saleor (menus, panier) et MDN (menus) répondent, sans rien demander au site ;
  Docusaurus passe à la copie fixe.
- Tests : `e2e/vivant-reseau.e2e.cjs`, `e2e/vivant-vide.e2e.cjs` (cas 8 à 10).

## Détection des noms : faux noms techniques, noms accentués (25/12, demande du chef)

- « Any JSX », « Using ESM » ne sont plus pris pour des noms : sigles ajoutés (second mot), courte liste de mots courants
  anglais et français (premier mot). La liste ne touche que la forme « Prénom NOM » ; sous un libellé « Nom », rien ne change.
- Décidé seul : aucun mot qui soit aussi un prénom (An, My, Can, Will, May, Son).
- Trouvé en écrivant le test : les noms accentués ou à apostrophe (« Élodie LEFÈVRE », « Zoé D’ALMEIDA ») n'étaient pas
  repérés, ou l'étaient à moitié. Le motif couvre maintenant toutes les lettres. La détection monte, elle ne baisse pas.
- Même motif dans l'extension et l'éditeur (`packages/core`), et dans la copie des fonctions IA
  (`check-parite-regles.mjs`).

## Publier : noms oubliés dans les démos d'avant (25/12, demande du chef)

- Le bilan ne relisait que les repères posés à la capture. Il relit maintenant les pages HTML, le titre et les bulles de
  chaque étape (`missedNames.ts`), et les boutons ou liens relevés dans les captures image (`detections.ts`).
- Décidé seul : seuls les noms que l'ancienne détection ne voyait pas sont redits. Un nom déjà repéré, puis gardé exprès par
  l'auteur, ne revient pas à chaque publication.
- Limite : dans une capture image, un nom écrit hors d'un bouton ou d'un lien ne se retrouve pas (il n'y a que des pixels).
- Le bilan gardé à la publication suit la fenêtre (accord du chef, migration `20261225190000`). La base n'a pas le texte des
  pages : la fenêtre lui envoie les numéros des étapes à revoir, jamais un nom ; la base les ajoute aux siens.
- Tests : `missedNames.test.ts`, `detections.test.ts`, `e2e/donnees-reperees.e2e.cjs` (partie 4),
  `bilan_noms_oublies.test.sql`.

## Page vivante : passage à la copie fixe sans écran blanc (25/12, demande UX)

- La page vivante reste affichée le temps que la copie fixe se charge (3 s au plus) ; la ligne arrive en même temps qu'elle.
- Test : `e2e/vivant-vide.e2e.cjs`, « aucun instant sans page affichée ». `SHOTS_DIR` : une capture par cas.

## ED-07 : « Ignorer » un nom d'une page HTML (25/12, demande UX)

- La page dit où sont les noms (`frameNames.ts`) ; l'éditeur pose le contour et l'étiquette par-dessus (`HtmlDetections.tsx`,
  même composant que les captures : `DetectMark.tsx`).
- Décidé seul : un nom ignoré est rangé avec les détections de l'étape (`element_meta.pii`), par une empreinte, jamais le nom.
  La base le compte donc déjà dans son bilan, sans migration. Un texte modifié donne une autre empreinte : il redevient à vérifier.
- Décidé seul : « Ignorer » vaut pour toutes les places du même nom dans l'étape.
- Décidé seul : après « Masquer » ou « Ignorer », le focus va à l'étiquette suivante ou au panneau, jamais dans la page : Ctrl Z n'y
  atteint pas l'éditeur.
- Limite : une empreinte dont le texte a changé reste comptée comme ignorée dans le nombre du bilan.
- Tests : `e2e/donnees-reperees.e2e.cjs` (parties 6 et 7), `missedNames.test.ts`, `GdprDialog.test.ts`.

## Extension 0.4.9 : passage « tout va mal » (25/12, demande du chef)

- Huit pannes jouées en captures d'écran et en copie HTML. Sans défaut : onglet capturé fermé, service arrêté puis
  réveillé (veille), réseau coupé pendant la capture ou l'envoi. Aucune panne ne perd de capture.
- Corrigé, test rouge d'abord : extension mise à jour pendant une capture (la barre restait affichée, sans effet et
  sans un mot : elle laisse la place à une carte « La capture s'est arrêtée ») ; envoi refusé pour une raison que
  réessayer ne règle pas (session expirée, droits retirés ou espace supprimé, limite d'étapes, envoi trop lourd :
  l'écran disait « L'envoi a échoué. Réessayez. »).
- Décidé seul : les textes de ces messages, en attendant ceux de la lead UX (liste envoyée le 25/12) ; la barre
  vérifie chaque seconde qu'elle parle encore à l'extension ; la carte ne propose que « Fermer », car la page ne
  peut plus rien ouvrir de l'extension.
- 0.4.11 : la barre vidéo a la même carte (« L'enregistrement s'est arrêté », textes de la lead UX). Décidé seul :
  « rien n'a encore été filmé » se reconnaît au décompte encore affiché.
- Textes et boutons alignés ensuite sur `docs/ux/specs/extension-echecs.md` (lead UX) : « Se reconnecter »,
  « Vous êtes reconnecté. », « Réessayer », l'espace nommé. D3, « Choisir un autre espace » (accord du chef) : offert
  seulement pour une nouvelle démo pas encore créée ; le dossier choisi au départ est oublié (il appartient à
  l'ancien espace) ; la règle « Captures HTML » de l'espace choisi est relue avant l'envoi.
- Décidé seul : pour un ajout à une démo existante, les textes déjà validés (« Cette démo n'existe plus, ou vous ne
  pouvez plus la modifier ») restent ; le nom des espaces est gardé dans le navigateur à l'ouverture du popup, pour
  le dire même quand la base ne le rend plus ; deux textes provisoires pour un espace qui refuse les captures HTML.
- Vidéo interrompue (demande du chef) : chaque morceau de l'enregistrement (un par seconde) est rangé dans
  l'IndexedDB de l'extension, avec les repères et les données à flouter (`lib/videoDraft.ts`). Aucune permission
  ajoutée. Au retour, le popup propose la vidéo retrouvée ; si rien d'utilisable ne reste, il le dit une fois.
  Décidé seul : la reprise ne garde que les morceaux dont les données à flouter sont arrivées (0,6 s de marge),
  donc la dernière seconde peut manquer ; le nombre de zones floutées en direct n'est pas connu d'une vidéo reprise ;
  texte provisoire « Un enregistrement vidéo a été interrompu et n'a pas pu être récupéré. Relancez
  l'enregistrement. ».
- Défaut de confidentialité trouvé au passage, antérieur au lot : en vidéo, une donnée déjà à l'écran au début (ou
  apparue pendant une pause) n'était pas suivie tant que la page ne bougeait pas, donc pas proposée au flou. La
  page ne tient maintenant un relevé pour transmis que si le service l'a gardé. Test :
  `e2e/video-donnee-des-le-debut.e2e.cjs` (page fixe, pause, « Masquer en direct », onglet en arrière-plan).
  D'après l'historique : au démarrage, le défaut existe depuis la 0.3.2 (26/11, arrivée du décompte de 3 s, pendant
  lequel l'enregistrement est en pause) ; après une pause, depuis la 0.2.0 au moins (début de l'historique lisible).
- Lot (c), selon la spec : « Retirer » une capture (`entrypoints/review/retirer.ts`), limite d'étapes connue avant
  l'envoi (`lib/stepLimit.ts`, lue dans l'offre de l'espace ; illisible : aucun contrôle, le serveur garde le dernier
  mot), étape trop lourde nommée. Décidé seul : pas de « Retirer » en capture guidée (chaque capture remplit l'étape
  de son rang) ni pour une étape déjà dans la démo ; le poids n'est dit qu'à partir de 1 Mo, sans la limite du
  serveur (inconnue d'ici) ; en copie HTML, une page trop lourde est déjà écartée avant l'envoi, le texte nommé ne
  vaut donc que pour les captures d'écran ; un envoi automatique ne part pas au-delà de la limite.
- Tests : `e2e/capture-extension-rechargee.e2e.cjs`, `e2e/envoi-refus.e2e.cjs`, `e2e/envoi-autre-espace.e2e.cjs`,
  `e2e/video-interrompue.e2e.cjs`, `e2e/verif-retirer.e2e.cjs`, `e2e/envoi-limite-etapes.e2e.cjs`,
  `lib/errorText.test.ts`, `lib/stepLimit.test.ts`. Images : `e2e/banc/echecs-captures.cjs`.

## ED-07-a, b et c : suites (26/12, lot du chef)

- a. « Masquer » remplace le nom seul par un nom fictif (« Camille Exemple »), toujours le même pour un même nom. C'est une
  modification de texte ordinaire : le fichier publié la porte déjà. Décidé seul : si l'élément contient autre chose que du
  texte (un lien, du gras), il est masqué en entier comme avant, pour ne rien perdre de sa mise en forme.
- b. « Revoir l'étape » met le focus sur l'étiquette, et fait défiler la page HTML jusqu'au nom. « Voir » une détection ignorée
  ouvre « Flou ou masque », sur « Ne plus ignorer ».
- c. « Ne plus ignorer » existe aussi pour les captures image. La nature de la donnée y est dite, jamais son texte : il n'est pas gardé.
- Tests : `e2e/donnees-reperees.e2e.cjs` (parties 6 et 6 bis), `missedNames.test.ts`, `detections.test.ts`.

## Poids et vitesse du lecteur public (26/12, demande du chef)

- Mesuré, code compressé : 124,5 Ko le 24/12 au soir, 127,4 après les lots de la journée du 25, 130,0 après ceux du soir.
- Le rendu des pages HTML est passé dans un fichier à part (`LazyHtmlStep.tsx`), lu seulement par une démo qui en a une. Démarrage :
  92,6 Ko pour toutes les démos, plus 34,6 Ko pour une page HTML, demandés en même temps que la page.
- Les commentaires des scripts posés dans les pages ne partent plus chez le visiteur (`apps/player/vite.scripts.ts`).
- Première étape sur un téléphone moyen simulé (processeur ralenti 4 fois, 1,6 Mbit/s, 150 ms), médiane de 7 :
  démo image 3,03 s le 24, 3,06 s avant ce lot, 2,83 s après ; démo HTML 2,96 s, 3,00 s, 2,97 s. À refaire avec `apps/web/e2e/mesure-lecteur.cjs`. Ce n'est pas un test de CI : le temps dépend de la machine.
- Garde : `scripts/check-poids-lecteur.mjs`, après la compilation. Plafonds : mesure plus 5 %.
- Reste le plus gros poste, sans lien avec ces lots : le contrôle du manifeste (zod, environ 27 Ko compressés).

## Passage administrateur d'espace, AD-01 à AD-05 (26/12, spec UX)

- AD-01. L'onglet Leads n'exporte pas les leads des démos en corbeille, alors que supprimer l'espace les efface aussi. Décidé seul :
  « Exporter les leads (CSV) » de la fenêtre lit tous les leads de l'espace, corbeille comprise, avec une colonne par champ
  rempli. Fichier `leads.csv`.
- AD-02. La phrase cite aussi les apprenants et les fichiers de la médiathèque, comme la liste qu'elle remplace.
- AD-03. Le nombre de démos vient d'un simple compte, au clic sur « Retirer ». Non lu : « Les démos créées par Bruno… ».
- AD-05. Adresse nouvelle : `/?statut=publiees` ouvre la liste des démos sur « Publiées ». Les vérifications restent visibles.
- Tests : `e2e/administrateur-espace.e2e.cjs`, `e2e/plan-01.e2e.cjs` et `e2e/pub-02.e2e.cjs` (attentes mises à jour avec la spec).

## AD-09 : transfert de propriété (26/12, décision du chef, spec UX)

- `transfer_ownership` (migration 20261226100000) : seul le propriétaire l'appelle, vers un administrateur, en une transaction. Une
  personne extérieure et un espace inconnu reçoivent le même refus. Tests : `supabase/tests/transfert_propriete.test.sql`.
- Offre et abonnement sont rattachés à l'espace : le transfert ne les touche pas, et le test le vérifie champ par champ. Aucun payeur
  n'est enregistré aujourd'hui. Quand un paiement en ligne existera, le moyen de paiement de l'ancien propriétaire sera à traiter
  ici (décision du propriétaire).
- Décidé seul : la ligne du membre devenu propriétaire perd son menu, donc le focus va au menu de ma propre ligne.
- Décidé seul : le nom à saisir ignore les espaces de début et de fin dans toutes les fenêtres de confirmation, suppression comprise.
- Le rôle s'affiche « Admin », comme partout dans l'application, et non « Administrateur ».

## Passage administrateur d'espace, AD-06 à AD-08 (26/12, spec UX)

- AD-06. « 3 sur 3 » s'affiche quand la liste montre toutes les démos publiées de l'espace. Dans un dossier, avec un filtre
  d'auteur, ou si un Sandbox publié est ailleurs, le nombre seul reste : il compte la liste, pas l'offre.
- AD-07. « Filtres », la période et « Exporter » tiennent sur une ligne à 390 px. À 320 px, « Exporter » passe dessous, à droite.
  Le fondu des onglets existait déjà (r109 A4) ; il est maintenant vérifié sur l'onglet Leads.
- AD-08. La base donne bien le 1er du mois suivant. La page Utilisation, elle, lisait ce jour dans le fuseau du navigateur : à
  l'ouest de Greenwich, elle affichait le mois en cours. Corrigé avec `quotaRenewal`, déjà utilisée par l'assistance IA.

## Lecteur allégé et durée des tests (26/12)

- Le second essai du rendu des pages HTML change d'adresse (`?essai=2`). Avec la même adresse, la page restait sur l'erreur dans Chrome 153
  (CI), alors que Chrome 159 la redemande. Le nom du fichier est écrit au build ; s'il manque, le build s'arrête.
- `onb-02` durait 26 min en CI : une demande de la page quittée restait comptée « en cours », et chaque pause attendait 8 s de plus.
  `_calme.cjs` l'oublie au changement de document. Aucune vérification ne change (164 avant, 164 après).
- Chaque test e2e s'arrête seul au bout de 8 min, 20 pour ceux qui parcourent toutes les pages (`_delai.cjs`).

## Un seul propriétaire par espace (26/12, décision du chef)

- Migration 20261226110000 : la base refuse un second propriétaire et refuse d'en laisser zéro, quel que soit l'appelant. Seul
  `transfer_ownership` donne ce rôle. Aucun écran ni aucune fonction Edge ne passait par l'appel direct.
- Une invitation ne peut plus porter le rôle Propriétaire : la base refusait déjà de l'accepter, le lien envoyé ne servait à rien.
- `analytics_alertes.test.sql` retirait la seule propriétaire de l'espace : elle transfère maintenant la propriété avant.
- Migration 20261226120000 : supprimer un espace échouait s'il restait une invitation en attente (trace écrite pour un espace
  déjà supprimé). La trace n'est plus écrite dans ce cas.
- Données existantes inchangées. Un espace qui aurait déjà deux propriétaires les garde ; l'un doit passer administrateur avant un
  transfert. Une ancienne invitation Propriétaire en attente est refusée tant que son rôle n'est pas changé dans Équipe.

## Recette du lot administrateur (26/12)

- AD-04, décision UX : sous 768 px, le détail d'une invitation passe à la ligne (2 au plus) au lieu d'être coupé.
- AD-09, décision UX : « L'offre de l'espace suit le nouveau propriétaire. » Le mot « facturation » reste interdit (L48-A).

## Lecteur sans zod : essai arrêté (26/12, seuil du chef : 15 Ko)

- Remplacer zod dans le seul lecteur par les fonctions utilisées fait passer le démarrage de 92,5 à 83,5 Ko compressés : −9 Ko. Sous le
  seuil fixé, l'essai n'est pas intégré.
- L'équivalence était prouvée (corpus de 19 371 cas et tirages au hasard) ; la limite est le gain, pas la sûreté.

## Démo HTML et Sandbox sur téléphone (26/12, VT-01 et VT-01-b)

- Seuil : 639 px, celui des captures sur téléphone (feuille du bas, zoom automatique), pour un seul comportement par écran.
- Zoom sur l'élément montré : 40 % de la largeur de l'écran au moins et un texte de 12 px, jamais plus grand que la page réelle. Un
  élément plus large que l'écran garde le zoom 0,5 et montre son début. Un élément au bord de la page reste au bord : la page ne
  se décolle pas du cadre pour le centrer.
- Zoom à deux doigts : la page garde son isolement et n'envoie que l'écart et la position des doigts. Le lecteur calcule le zoom.
- Dézoomée jusqu'à être plus petite que le cadre, la page est agrandie en hauteur : pas de vide sous elle.
- Au-dessus de 639 px, la bulle et le cadre de l'élément restent à la même place dans la page qu'avant.

## Page vivante : imports à la demande des applications récentes (26/12)

- Les imports écrits entre accents graves, calculés, ou passés par `import.meta.resolve` retrouvent l'adresse d'origine du module.
- Un module de la page que d'autres modules importent aussi n'existe qu'en un exemplaire : en double, l'application perdait son contexte.
- Une feuille de style demandée par un chargeur ne part toujours pas vers le site ; le chargeur reçoit « chargée » au lieu d'une erreur.
- Repli : la page d'erreur de l'application est reconnue à ses phrases courantes, si l'écran capturé ne les contient pas et si la page a
  60 mots au plus. Elle ne remplace plus une copie fixe de peu de mots ; affichée après coup, elle est retirée à la mesure suivante au
  lieu d'attendre 6 s.
- Vérifié sur un tableau de bord public (Vite et TanStack Router) : écran blanc avant, 100 % des mots et trois écrans ouverts au clic après.
- Poids : les commentaires d'une ligne `/** */` des scripts posés dans la page sont retirés comme les `//`. Plafond inchangé.

## Visiteur sur téléphone, suite (26/12, VT-02 à VT-09)

- VT-02 : le squelette est écrit dans `index.html` ; `main.tsx` reprend ce même texte, il n'y en a qu'une version. Centre et page publique
  n'en montrent que le fond. Le point et le contour attendent aussi l'image au changement d'étape.
- VT-03 : l'étape de texte, la liste des étapes et la barre de la vidéo suivent aussi le thème sombre. Comme avant, une démo aux couleurs
  du client garde ses couleurs partout.
- VT-04 : il n'existe pas de réglage « toujours visible ». Un Sandbox n'a pas d'écran de fin : il garde l'appel dans l'en-tête, avec son texte.
- VT-06 : le caractère U+202F manque à la police, les navigateurs l'inventaient à 0,087 em. Les textes ne changent pas : une police de ce
  seul caractère (0,2 em, 304 octets) est ajoutée dans l'app et le lecteur.
- VT-08 : une question (« Combien êtes-vous ? ») n'entre pas dans « Indiquez votre… » : le message est « Complétez ce champ. » Le
  consentement non coché a aussi son message et compte dans le nombre annoncé.
- VT-09 : « Nom » sans « Prénom » dans le formulaire propose le nom complet.

## Marge de poids du lecteur (26/12, demande du chef)

- Démarrage 93,8 → 86,0 Ko, styles 19,2 → 15,4 Ko, pages HTML 35,9 → 31,2 Ko. Plafonds inchangés.
- Le garde ne trouvait déjà aucune classe morte : le gain vient de ce qu'une démo téléchargeait pour rien. Le Centre et la page publique
  ont leur fichier de code et de styles. En échange, ces deux écrans demandent un fichier de plus à l'ouverture.
- Les scripts posés dans les pages HTML sont réduits à la compilation, et le script de cadre y perd les outils de l'éditeur. Le source
  partagé avec l'éditeur ne change pas ; si son réglage de mode change, la compilation du lecteur s'arrête.
- Preuve : `styles-instantane.cjs` a un mode lecteur (`LECTEUR=1`). 56 écrans (clair, sombre, 1 440 et 390 px), 0 différence.

## Créateur débutant, première démo de A à Z (26/12, CR-01 à CR-04)

- CR-01 : la pose au clavier ne change pas (le focus reste sur le hotspot). Avec un serveur lent, les lettres tapées avant l'arrivée du
  champ sont gardées et écrites dans le titre.
- CR-02 : le nom et l'heure de la vérification sont posés par la base, pas par le navigateur. Une étape dupliquée et une version
  restaurée gardent leur vérification : l'image est la même. Annuler un remplacement d'image ne la rend pas, il faut revérifier.
- CR-02 : une vidéo importée et une étape « avant / après » n'ont pas l'outil « Flou ou masque » ; leur case est dans le panneau Étape.
- CR-02 : cocher et décocher passent par Ctrl Z, comme le reste, et sont écrits au journal de l'espace.
- CR-03 : la date est celle de la première publication, toutes versions comprises. Le graphique garde sa période entière et porte une ligne
  verticale « Publication », au lieu de commencer ce jour-là : une démo d'un jour n'aurait qu'un point.
- CR-03 : l'état vide s'affiche quand il n'y a de vue ni sur la période, ni sur la précédente. Une démo qui avait des vues et n'en a
  plus garde ses chiffres : le recul est une information. Une démo jamais publiée est dans le premier cas.
- CR-04 : le titre écrit vaut pour la démo vide, les images, le modèle, la vidéo et l'IA (il y reste modifiable dans l'aperçu). Le champ
  n'est pas montré pour une Démo HTML ni un Sandbox : l'extension crée ces démos et a son propre titre. « Retour » garde le titre écrit,
  fermer la fenêtre l'efface.
- CR-03 : même règle dans Analytics de l'espace quand une seule démo est choisie (accord UX). « Toutes les démos » garde l'écart.
- Règle « aucun champ de moins de 120 px » (r109 B2) : elle vise les champs de saisie. Les cases à cocher n'entrent pas dans la mesure de
  `formation-editor.e2e.cjs` (accord du chef d'orchestre, 26/12).

## Extension 0.4.12 : imports à la demande entre accents graves (26/12)

- La capture HTML suit aussi les imports écrits ``import(`./route.js`)`` (minifieurs récents), pas un gabarit
  à compléter (`${…}`). Constaté sur un tableau de bord public : 13 modules embarqués sur 80, page vivante blanche.
- Décidé seul : ne pas livrer cette correction avant la part du lecteur (seule, elle faisait démarrer
  l'application sur sa page d'erreur) ; ne pas toucher à la règle qui garde la copie fixe quand le code du site
  contient des données personnelles remplacées.
- Décidé seul : deux passes à la capture des modules (ceux du démarrage d'abord, ceux chargés à la demande
  ensuite), pour que la limite de 200 scripts n'écarte jamais le démarrage.
- Test : `lib/liveCapture.test.ts`. Mesure : `docs/tech/extension-vrais-sites.md`.

## Démos à republier et responsable d'équipe (26/12)

- Démos à republier : une lecture en échec n'affiche rien (pas de bandeau d'erreur) ; le bandeau de l'éditeur reste.
- RE-01 : sous 640 px, les en-têtes qui trient deviennent un menu « Trier par », comme dans l'onglet Démos d'Analytics. Une ligne sans score
  au quiz ne montre pas de tiret.
- RE-01 : le tri par nom suit l'alphabet français (« Léa » avant « Louis »), aussi sur ordinateur.
- RE-02 : « premier commentaire » = le plus ancien de la première étape qui en a un. Le filtre n'apparaît que s'il y a des commentaires
  ouverts ; c'est un bouton à icône, pour que la barre reste sur une ligne colonne Dossiers ouverte.
- RE-04 : le texte cherché est pris tel quel (« % » et « _ » ne sont pas des jokers). « Exporter » suit la recherche, comme pour une démo.
- RE-05 : aucune confirmation n'existait dans Analytics. Elle est ajoutée aux quatre onglets qui exportent et aux leads d'une démo.
- Règle « aucun champ de moins de 120 px » (r109 B2) : elle vise les champs de saisie. Les cases à cocher n'entrent pas dans la mesure de
  `formation-editor.e2e.cjs` (accord du chef d'orchestre, 26/12).

## CI : tâche « E2E extension » en 2 parts (26/12, lot du chef)

- Les 82 étapes sont inchangées (nom, commandes, variables, ordre), comparées par script avant et après : seule la
  condition de chaque étape de test porte maintenant le numéro de sa part.
- Décidé seul : 2 parts et non 3 (environ 14 min chacune ; 3 parts demanderaient 20 machines, la limite de l'offre).
- Décidé seul : la construction de l'extension est refaite dans chaque part (6 secondes) plutôt que partagée par un
  fichier déposé, qui ferait attendre les deux parts derrière une tâche de plus.
- Décidé seul : `!cancelled()` remplace `always()` sur les étapes de test, comme pour l'app : une CI annulée s'arrête
  tout de suite, une étape en échec n'empêche toujours pas les suivantes.
- Hors périmètre : `docs/tech/ci.md` (description de la tâche et nombre de machines).

## Extension 0.4.13 : « Se déconnecter » pendant un affichage du popup (26/12, lot du chef)

- Constat : un contrôle de `connexion-app` échouait parfois en CI. Reproduit : si la session est réécrite
  (jeton rafraîchi) pendant que le serveur traite la déconnexion, le popup relance un affichage de l'accueil, qui
  repose le repère « connecté » ; l'écran de connexion dit alors « Votre session TutoClick a été fermée ».
- Correction : pendant une déconnexion voulue, un affichage de l'accueil encore en cours s'arrête
  (`entrypoints/popup/session.ts`, `accueil.ts`). Les deux boutons de déconnexion passent par la même fonction.
- Test, rouge avant la correction : `e2e/deconnexion-rendu-en-cours.e2e.cjs`, en CI (part 2).
- Décidé seul : le test retient 800 ms la réponse du serveur à la déconnexion, pour que le cas soit certain.

## Aide intégrée à jour (26/12, demande du chef)

- Ajouté : démos à republier, commentaires ouverts, transfert de propriété, images importées à vérifier, recherche des leads, démo récente,
  lecture sur téléphone, titre facultatif d'une nouvelle démo.
- Corrigé, car faux : « Paramètres > Membres » (Équipe), « taux d'achèvement » (complétion), menu « + » (Ajouter une étape), « page Partager »
  (fenêtre), et la fiche « Capturer en HTML » : la copie fixe perd ses scripts, un Sandbox les garde dans son cadre isolé (D16).
- Éditeur, note de l'outil « Flou ou masque » : elle disait que le lecteur pose le flou par-dessus l'image d'origine. La publication
  l'incruste dans l'image ; le texte le dit.
- Espaces insécables des fiches alignées sur `microcopy.md` (U+00A0 avant « : »). Fiches anglaises non complétées (D5), sauf la phrase fausse
  sur les scripts. Un Sandbox seul rejoue la page vivante ; une démo HTML montre la copie fixe (spec html-guidee-copie-fixe, 20/12).

## Fiche d'un apprenant et Temps réel (passage UX du 26/12)

- Toutes les fenêtres du suivi des apprenants (fiche, relances, export, suppression, formations) prennent les couches communes
  (`--fd-z-overlay`, `--fd-z-modal`) : elles étaient toutes sous la barre de l'application en 390 px, pas seulement la fiche.
- L'en-tête de la fiche est fixe, sauf sur un écran de moins de 480 px de haut (il prendrait la moitié de la place).
- Activité : les trois icônes demandées ; un module ouvert, un formulaire et une relance gardent le point.
- La fiche a sa feuille `learners/fiche.css` (déplacement dans un commit à part) : `couches.css` était à 599 lignes sur 600.
- FA-03 : rien à corriger dans l'app. La base renvoie bien les entrées de la dernière heure (testé en pgTAP) ; c'est le faux Supabase qui
  renvoyait toujours un fil vide. Il le remplit maintenant, et un e2e le vérifie.

## Visites guidées refaites (26/12, demande du chef)

- Les 13 visites de l'aide montraient l'interface de novembre. Captures refaites avec `apps/web/scripts/help-capture.cjs`, textes de la
  Lead UX (`docs/ux/aide/help-tours.json`, 88037cd4). `learn:capture` reste absente : le script ne capture pas l'extension.
- Le script : chaque capture repart du haut de la page, et une cible recouverte est refusée. Avant, deux visites montraient un
  élément caché. Toutes les cibles à corriger sortent en une passe ; `HELP_OUT` écrit dans un dossier d'essai.
- Décidé seul : deux bulles citaient `{{first_name}}`, que le lecteur effaçait. Elles parlent maintenant d'« une variable », et un test
  refuse toute variable dans une visite.
- Trouvé en refaisant les captures : dans Diffuser, la barre d'onglets était écrasée à 5 px dès que l'onglet dépassait la fenêtre (écran de
  900 px de haut ou moins). Corrigé, avec un e2e (`distribute.e2e.cjs`).

- Règle « aucun champ de moins de 120 px » (r109 B2) : elle vise les champs de saisie. Les cases à cocher n'entrent pas dans la mesure de
  `formation-editor.e2e.cjs` (accord du chef d'orchestre, 26/12).

## Segments et Sondages (passage UX du 26/12, SG-01 à SG-03)

- SG-01 : `survey_overview` (migration `20261226160000`, lecture seule, pgTAP `sondages_par_demo`) rend les démos qui ont des sondages, tests ou
  menus de choix. Le nombre est celui des cartes de l'onglet ; il suit la période, pas les filtres « Source » et « Ajouter un filtre ».
- Décidé seul : la dernière démo choisie est gardée par espace, sur l'appareil. Une démo ouverte d'office ne change plus quand on change de
  période. L'état vide nomme 5 démos au plus, puis « et n autres » : le menu les liste toutes.
- SG-02 : l'ordre est celui de la page, pas un effet de style : le clavier et le lecteur d'écran suivent ce qu'on voit. Venir de
  « Enregistrer comme segment » ouvre le constructeur, même sur téléphone. Après l'enregistrement, il se replie.
- SG-03 : la carte change dès 1 100 px, là où ses champs s'empilent. « Supprimer la condition » devient « Retirer la condition ».
- Visite « Flouter les données » : la zone couvre maintenant l'adresse e-mail fictive.

## Éditeur et publication sur réseau lent (26/12, tests de nuit)

- Deux ajouts d'étape rapprochés partaient chacun de la liste du clic : le premier disparaissait de l'écran jusqu'au rechargement, et deux
  étapes avaient le même rang en base. Maintenant, une étape se place dans la liste du moment, après l'étape suivie par son identifiant, et
  les rangs s'écrivent un ordre à la fois (`placeSteps`, `persistOrder`). L'ajout d'étape de l'assistant suit la même règle.
- Décidé seul : l'étape neuve est choisie dès qu'elle s'affiche, et son ajout entre aussitôt dans l'historique. Ce qu'on y écrit vient donc
  après lui pour Ctrl Z. Un choix fait pendant l'écriture n'est plus repris.
- Publier copie quatre fichiers à la fois (`lib/parallel.ts`) au lieu d'un. À 800 ms par réponse : 23,5 s → 16,2 s, et 16,2 s → 11,4 s. Le
  manifeste ne part qu'une fois tous les fichiers déposés. Les délais des tests ne changent pas.
- Vérifié (conditions du chef) : 85 fichiers publiés par six e2e, identiques un par un aux dates et identifiants aléatoires près ; un refus au
  milieu laisse la version en ligne et ne dépose aucun manifeste, et un nouvel essai ne renvoie pas les fichiers déjà déposés. Supabase ne
  documente pas de plafond de dépôts simultanés ; quatre à la fois, c'est moins qu'une page qui charge ses images.
- Tests : `ajouts-reseau-lent.e2e.cjs`, `publier-echec.e2e.cjs`, `parallel.test.ts`. `champs-focus` sort du passage lent (balayage de toutes les pages, comme
  `espacements`) ; il reste dans la CI. ffmpeg est installé pour le passage lent.

- « En cours » de l'assistant à 178 ms au lieu de 100 (`ia-statut-lent.e2e.cjs`, cas « Agent », CI chargée). Cause : à l'envoi, l'orbe d'accueil
  part et celui de l'en-tête arrive ; chaque montage créait un contexte WebGL d'essai avant l'affichage. La présence de WebGL est maintenant
  demandée une fois par page, et le moteur de l'orbe démarre après l'affichage. Mesuré ici : environ 31 ms avant, 20 ms après. Le reste est le
  rendu du panneau. Le seuil de 100 ms ne change pas.

## Images masquées à la publication (26/12)

- Accord du chef d'orchestre : la version du rendu des masques est dans le nom de l'image publiée ; le fichier du nom d'avant est réécrit.
- Décidé seul : même mécanisme que les recadrages (l'app publie, `finalize_publication` fait suivre le manifeste enregistré), sans reprendre
  `publish_demo`. La page entière d'une étape masquée reçoit les masques de l'étape, à leur place. Son nom vient de l'image de l'étape, pour
  changer avec les masques. Une page entière sans dimensions connues n'est pas publiée si l'étape est masquée.
- Tests : `masques-publies.e2e.cjs`, `publishMasks.test.ts`, `rendu_des_masques.test.sql`.

## Démos à revoir : masquage, vidéos, page entière (26/12)

- `demos_to_review` (migration 20261226180000, lecture seule, pgTAP `demos_a_revoir`) remplace deux lectures par une. `demos_crop_to_republish` reste
  pour les onglets ouverts avant la mise à jour.
- Décidé seul : la page Démos ne compte que les démos en ligne ; l'encart d'une vidéo s'affiche aussi dans un brouillon. « J'ai vérifié cette
  vidéo » réutilise la vérification des images importées : même journal, effacée si la vidéo change.
- Décidé seul : la ligne « défilement » déplie les vérifications de Publier. Repliée, personne ne la verrait. Elle ne bloque pas.
- Vidéos (décision du chef d'orchestre) : pas de date. Le repère est `element_meta.capture.ext`, noté par l'extension à partir de la 0.4.15 ;
  absent ou d'avant la 0.4.21, la vidéo est à vérifier. La version minimale est à un seul endroit : `private.video_to_check`.
- Textes ajoutés : « Ouvrez ces démos pour vérifier leurs vidéos. » et les singuliers et variantes Sandbox.
- Tests : `demos-a-republier`, `bandeau-recadrage`, `defilement-video-a-verifier`.

## Masques : force selon la taille de la zone, aperçu identique (26/12, recette UX)

- Un seul code de dessin (`packages/player-core/src/maskDraw.ts`) pour l'image publiée, l'éditeur et l'aperçu du lecteur. L'aperçu de l'éditeur
  est l'image publiée, à 1 près sur 255.
- Décidé seul : un bloc fait au moins la moitié du petit côté de la zone (l'UX proposait un tiers). Le petit côté, et non la hauteur : une colonne
  haute et étroite garde un rendu fin.
- Sans réglage, le flou ne déborde plus de la zone.
- Le rendu passe en version 3 (« …-m3.webp ») ; les fichiers des versions précédentes sont réécrits à la publication.
- Lecteur : le dessin est dans un fichier à part, lu seulement par un aperçu. Une démo publiée ne le charge pas.
- Tests : `masques-texte.e2e.cjs` (lisibilité sur du vrai texte), `masques-publies.e2e.cjs`, `maskDraw.test.ts`.

## Masques : coins des formes ellipse et arrondie (26/12, demande UX et chef d'orchestre)

- Zone dont la forme n'est pas le rectangle, sélectionnée ou survolée : son rectangle en pointillé et des hachures sur les coins, dans
  l'éditeur seulement (`MaskCorners.tsx`). Aide grise « Les coins hors de la forme ne sont pas masqués. » sous le choix de la forme, et sous la
  rubrique quand elle est repliée (texte et présentation de l'UX).
- Déjà en place, vérifié par `detections.test.ts` et `detections_couvertes.test.sql` : une ellipse posée sur une donnée détectée ne la compte
  pas comme masquée. La zone posée par la détection est un rectangle.
- Test : `flou-style.e2e.cjs`.

## Fichiers diffusés à régénérer et masques dans les exports (26/12, DX-01 à DX-03)

- « Où elle est diffusée » et la fenêtre « Démos à republier » s'appuient sur `demos_to_review`, comme les bandeaux : même règle partout, sans
  migration. Seuls les paquets SCORM sont enregistrés, donc comptés. Recadrage : « Contient des parties recadrées » ; masquage : « À régénérer ».
- Décidé seul : tant que la démo est à republier, « Générer la version N » n'est pas proposé, car le paquet aurait le même défaut. Une fois un
  format refait depuis la version à jour, la pastille des anciens paquets de ce format disparaît.
- Tests : `fichiers-a-regenerer.e2e.cjs`, `exports-masques.e2e.cjs` (PDF, GIF, MP4, SCORM, hors ligne).

## Orbe du lecteur : ouverture et test sous charge (26/12)

- Défaut du lecteur : à l'ouverture, l'orbe glissait depuis le coin haut gauche jusqu'à sa place. Il s'y affiche maintenant directement ; les
  déplacements suivants glissent comme avant.
- `orbe-lecteur.e2e.cjs` rougissait sur une machine chargée. La position était lue pendant ce glissement. Les délais partaient de l'envoi de la
  touche par le test ; ils partent de sa réception, et se comparent à une minuterie témoin de 150 ms. Mêmes limites qu'avant.

## Extension 0.4.14 : couverture des masques incrustés (26/12, lot du chef)

- Vidéo : la zone d'un masque reçoit un fond gris opaque avant le flou (`lib/videoBurn.ts`). Captures d'écran :
  rien à changer (`lib/burn.ts`), mesuré par le même test.
- Test : `e2e/masque-trace.e2e.cjs`, en CI (part 2). Il exécute le vrai code dans un navigateur et mesure la
  couverture sur une image de mesure (damier d'un pixel), seuil de 1 niveau sur 255.
- Décidé seul : la mesure par un damier, lue ligne par ligne et colonne par colonne ; l'extension n'a qu'un style
  de masque vidéo (flou et voile gris), il n'y a donc pas d'intensité à faire varier.

## Extension 0.4.15 : repère d'envoi d'une vidéo (26/12, lot du chef)

- L'étape vidéo porte `element_meta.capture = { ext, masks }` : version de l'extension et nombre de masques
  incrustés à l'envoi (0 : aucun). Contrat fixé avec le dev principal : dans `element_meta` et non dans `video`,
  que l'éditeur réécrit en entier ; non publié, non lu par le lecteur ; clé absente : information inconnue.
- Décidé seul : une version hors forme donne une étape sans repère plutôt qu'un repère faux (`lib/captureMark.ts`).
- Tests : `lib/captureMark.test.ts`, `e2e/video.e2e.cjs` (0 masque), `e2e/video-revue.e2e.cjs` (masques incrustés).

## Extension 0.4.16 : masques vidéo adaptés à la taille du texte (26/12, lot du chef)

- Masque incrusté à l'envoi (`lib/videoBurn.ts`) : pavés proportionnels à la zone (même règle que les captures
  d'écran, `blockSize` de `lib/burn.ts`), adoucis par un flou, sous le voile gris. Masquage en direct
  (`lib/liveBlur.ts`) : force du flou au moins égale à la taille du texte de l'élément, par paliers de 8 à 128 px,
  portée par la valeur de l'attribut de masquage (rien n'est écrit dans le style de la page).
- Test : `e2e/masque-lisibilite.e2e.cjs`, en CI (part 2) ; `e2e/video-masque.e2e.cjs` contrôle le branchement.
- Décidé seul : les deux mesures (ressemblance avec le texte net, part des caractères retrouvés par comparaison
  aux 33 caractères passés par le même masque) et leurs seuils (0,30 et 15 %) ; tailles de 14 à 96 px ; pour le
  direct, la taille retenue est la plus grande police de l'élément et de ses 60 premiers descendants.
- Changement visible : le masque incrusté a l'aspect de pavés adoucis au lieu d'un flou continu.

## Extension 0.4.17 : masquage en direct par un aplat gris (26/12, accord du chef)

- L'élément masqué en direct devient un aplat gris uni (`lib/liveCover.ts` : fond gris imposé et contraste à
  zéro), à la place du flou de la 0.4.16 (`lib/liveBlur.ts`, retiré). Toujours porté par l'attribut et la feuille
  de style de l'extension : rien n'est écrit dans le style des éléments de la page.
- La règle est aussi posée par le service de fond comme feuille de l'utilisateur (`scripting.insertCSS`, origine
  « USER », permission `scripting` déjà présente) : une règle « !important » de la page ne l'emporte plus. La
  règle posée par la barre reste, en secours.
- Tests : `e2e/video-masque-page-forte.e2e.cjs` (parcours réel, cinq cas), `e2e/masque-lisibilite.e2e.cjs` (aplat
  uni exigé), `e2e/video-masque.e2e.cjs` (ses contrôles attendaient un flou : ils attendent l'aplat),
  `lib/liveCover.test.ts`.
- Décidé seul : garder la règle de secours de la barre ; ne pas retirer la feuille de l'utilisateur à l'arrêt
  (elle ne vise que l'attribut, retiré à l'arrêt).

## Extension 0.4.18 : demandes de l'UX sur le masquage en direct (26/12, lot du chef)

- Rectangle au gris des autres masques (#8f8f8f, mesuré dans l'image de l'onglet), coins droits, débord de 2 px
  (`lib/liveCover.ts`). Pastille « n masquées » dans la barre vidéo (infobulle et nom accessible
  « n données masquées sur la page », validés par l'UX). Textes de l'UX repris mot pour mot ; quatre clés de texte mortes retirées.
- Décidé seul : la pastille compte toutes les données masquées de la page, pas seulement celles à l'écran ; elle
  s'efface au premier cran de repli de la barre en fenêtre étroite ; le gris exact s'obtient par un facteur de
  luminosité après le contraste à zéro.
- Tests alignés sur les nouveaux textes : `e2e/popup.e2e.cjs`, `e2e/video.e2e.cjs`, `e2e/video-revue.e2e.cjs`.

## Extension 0.4.19 : pavés d'une ligne sur les masques incrustés (26/12)

- Constat : la CI de la 0.4.18 était rouge sur `e2e/masque-lisibilite.e2e.cjs` (police de la machine différente).
  La mesure a été précisée : la ressemblance ne compte plus que ce que le texte change dans l'image masquée, et
  la lecture compare chaque case aux caractères passés par le même masque à la même place. Avec cette mesure,
  des pavés d'une demi-ligne gardaient trop la forme d'un grand texte sur la vidéo.
- Correction : un pavé par hauteur de zone, pour la vidéo et les captures d'écran (`blockSize`, `lib/burn.ts`) ;
  chaque pavé prend la moyenne de sa part de l'image (`lib/videoBurn.ts`).
- Décidé seul : appliquer la même règle aux captures d'écran ; le test unitaire de `blockSize` suit la nouvelle
  règle ; le test de lisibilité couvre les captures d'écran et se lance en deux étapes en CI (`QUOI`), pour la
  durée ; vérifié sur trois polices à chasse fixe.
- Fiche : deux lignes du tableau reprises (demande de l'UX).

## Extension 0.4.20 : vidéo abandonnée sans reste (26/12, demande du chef)

- Constat : `e2e/demarrage-sans-barre.e2e.cjs` échouait au hasard en local (1 fois sur 14). Cause : à l'abandon
  d'une vidéo, le service fermait l'enregistreur avant la fin de l'effacement des morceaux gardés au fil de l'eau
  (`lib/videoDraft.ts`, depuis la 0.4.9) ; le popup les prenait ensuite pour une vidéo interrompue et proposait
  « Une capture n'a pas été envoyée ».
- Correction : l'enregistreur ne répond à l'abandon qu'après l'effacement ; le service efface aussi de son côté ;
  l'état en attente d'un enregistrement précédent n'est plus rangé dans le suivant.
- Test, rouge avant la correction : `e2e/video-abandon-sans-reste.e2e.cjs`, en CI (part 2). Il ralentit
  l'effacement par un réglage réservé aux tests (`slowClear`, construction WXT_E2E seulement).
- `e2e/masque-lisibilite.e2e.cjs` : témoin sans masque (le lecteur doit retrouver au moins 90 % des caractères).
- Décidé seul : le réglage de test `slowClear` ; garder dans `demarrage-sans-barre` le message qui dit ce que le
  popup affiche si le mode n'est pas cliquable.

## Extension 0.4.21 : masques incrustés toujours gris, pavés nets (26/12, demandes du chef et de l'UX)

- Captures d'écran (`lib/burn.ts`) : chaque pavé prend la moyenne de sa part de l'image, et la zone reçoit le
  voile gris de la vidéo. Avant, sur une page blanche ou un très grand texte, la zone masquée restait blanche.
- Vidéo (`lib/videoBurn.ts`) : pavés nets. Mesuré sur 48 caractères et plus par taille : le flou qui adoucissait
  les pavés redonnait la forme d'un très grand texte (ressemblance 0,32 à 96 px sur une police, seuil 0,30) ;
  sans lui, 0,08 au pire.
- Tests : `e2e/masque-trace.e2e.cjs` (teinte : page blanche, page noire, grand texte ; rouge avant sur les
  captures d'écran), `e2e/masque-lisibilite.e2e.cjs` (vidéo lue sur 48 caractères au moins par taille).
- Décidé seul : retirer le flou d'adoucissement de la vidéo plutôt que toucher au seuil ; pour la durée du test,
  une capture d'écran n'est lue que sur la zone au plus juste (24 caractères), la plus exposée.

## Zone de masque très basse : poignées (26/12, P3 de l'UX)

- Sous 12 px affichés, une poignée par côté, au milieu et hors de la zone ; contre le bord de la capture, juste à l'intérieur. Requête de
  conteneur en CSS : la zone n'a pas besoin de connaître sa taille à l'écran.
- Décidé seul : ces deux poignées règlent la largeur et la hauteur, sinon une zone basse ne pourrait plus être agrandie à la souris. Le point
  saisi ne fait plus sauter la zone, quelle que soit la poignée.
- Test : `poignees-zone-basse.e2e.cjs`.

## Vocabulaire du masquage dans l'app (26/12, décision de l'UX)

- Le geste général est « masquer » ; les effets sont Flou, Pixels, Aplat ; l'outil s'appelle « Masquer des zones ». L'éditeur HTML garde
  « Flouter » et « Masquer », deux gestes distincts. Règle : `docs/ux/microcopy.md`. Gardée par `vocabulaire-masquer.test.ts`.
- Décidé seul : la visite « Masquer les données » est refaite (captures et textes), et `docs/ux/aide/help-tours.json`, sa source, suit.
- Pas touché : les textes légaux (accord du propriétaire) et les noms techniques (`blur`, fichiers et adresses d'aide `flouter-donnees`).

## Publication réduite à ce que la démo montre (26/12, décision du chef)

- Images : à l'import et à la publication, un fichier qui contient autre chose que son image est redessiné ; sinon il est copié tel quel,
  sans perte (`isImageOnly`, `lib/plainImage.ts`). Nom publié à jour (`…-c1.webp`), comme pour les masques : republier corrige. Le logo
  d'une démo, déposé avant, a aussi sa copie réduite, à côté de ses images.
- Webcam masquée et variables non utilisées : absentes de la version gardée et du fichier en ligne (déclencheur `demo_versions_zz_reduced`).
- Page publique d'une démo à accès protégé : pas de rubrique de fin. Le bouton d'appel à l'action de l'en-tête, réglé pour cette page, reste.
- Coupes : aide dans le panneau et ligne non bloquante dans Publier, textes de l'UX. Un lien « Étape n » par vidéo quand il y en a plusieurs.
- « Données à mettre à jour » : fonction à part, `demos_data_to_update`, car le type de retour de `demos_to_review` ne peut pas changer (les
  migrations sont rejouées deux fois). Aucune démo en ligne réécrite.
- Décidé seul : dans l'éditeur, avec un recadrage ou un masquage à republier, le bandeau garde le texte de cette raison (une republication
  règle tout). Nom accessible « Supprimer la coupe de … à … » : il ne contenait pas le texte visible du bouton (axe).
- Tests : `publication-reduite.e2e.cjs`, `coupes-publiees.e2e.cjs`, `manifeste_reduit.test.sql`.

## Vidéos publiées : coupes retirées du fichier (26/12, décision du chef)

- Sans réencodage, sur place : ce qui part est remplacé par un bloc vide de même taille (`packages/core/src/videoFile.ts`). La chronologie ne
  bouge pas : pauses, sous-titres, webcam et voix restent calés.
- Vidéo enregistrée : une coupe va jusqu'à l'image complète suivante, et l'image juste avant la coupe part aussi. La fin réelle (`end`) est notée
  dans l'étape avant `publish_demo` ; l'éditeur la calcule de son côté pour la montrer (`video/cutEnds.ts`).
- Sous-titres, pauses et images de pause situés dans une coupe : absents de la démo publiée. Un sous-titre à cheval sur le bord reste.
- Nom publié : `-c1`, suivi d'une empreinte des coupes, calculée de la même façon par l'app et par la base.
- Vidéo ou voix importée (MP4, WebM, MP3, M4A, WAV) : réduite à son image et à son son à l'import ; les vidéos le sont aussi à la publication.
- Décidé seul : une vidéo WebM importée est traitée comme un MP4 importé (coupes sautées à la lecture), car un logiciel peut ranger une image
  à l'avance ; texte « la vidéo s'arrête à … » quand il n'y a plus d'image complète après la coupe (à valider par l'UX).
- Tests : `videoFile.test.ts` (avec une piste de position fictive), `videos_publiees.test.sql`, `coupes-publiees.e2e.cjs`.

## Publication : ce que le visiteur ne voit pas (26/12, décision du chef)

- Page HTML : le titre de l'onglet, les balises de description et les commentaires de la page d'origine ne sont plus dans le fichier publié
  (`plainPage`, `packages/core`), ni son titre dans la démo. Le cadre du lecteur porte le nom de l'étape. L'enregistrement vivant (D16) garde
  ce dont ses scripts se servent.
- Onglets de capture : l'onglet d'origine n'est plus publié ; un titre jamais montré est vidé, son numéro reste.
- Sites autorisés à intégrer une démo : publiés en empreintes, propres à chaque démo (`private.embed_site_key`, `embedAllowed`). Une démo déjà
  en ligne garde l'ancienne forme, que le lecteur lit toujours. Contrôle côté navigateur, comme avant.
- « Données à mettre à jour » signale les démos en ligne dont le manifeste porte encore l'un de ces champs, et elles seules (décision du chef).
- Tests : `publication_sobre.test.sql`, `publication-reduite.e2e.cjs` (démo intégrée sur trois sites fictifs), `logic.test.ts`.

## Extension 0.4.22 : un seul mot, « masquer » (26/12, lot du chef, textes de l'UX)

- Textes affichés de la vérification des captures d'écran et de deux aides : « flouter » devient « masquer »,
  mot pour mot selon `docs/ux/specs/extension-echecs.md` (section « Vocabulaire « masquer » dans l'extension »).
  Les noms de clés et les commentaires gardent « blur ».
- Tests alignés sur les nouveaux textes (libellés attendus seulement), fiche de vérification mise à jour.
- Banc hors CI `e2e/banc/direct-vrais-sites.cjs` : « Masquer en direct » mesuré sur huit pages publiques
  (chiffres dans `docs/tech/extension-vrais-sites.md`).

## Jeu de données : la publication ne garde que ce que tout visiteur voit (26/12, n° 5 du chef)

- Migration `20261226220000_jeu_de_donnees_prive.sql`. Le manifeste publié garde les colonnes des graphiques et de leurs
  libellés pour toutes les lignes, la première ligne en mode « première ligne », et aucune en mode « selon le lien ».
- Les lignes complètes de la version restent en base (`demo_versions.dataset_rows`). Le lecteur demande la sienne à
  `dataset_row` : même accès que la démo, réponse vide identique quelle qu'en soit la raison, débit limité par visiteur et
  par démo (20 valeurs inconnues, 1 000 demandes sur 10 minutes). Un lien personnalisé n'entre pas dans ce débit : son jeton ne
  se devine pas, et une classe entière peut l'ouvrir derrière la même adresse.
- Une ligne choisie pour un lien personnalisé vaut aussi en mode « première ligne », comme avant.
- Sans réponse du serveur en 6 secondes, la démo s'ouvre avec les valeurs de la capture.
- SCORM et hors ligne : mêmes lignes réduites, y compris pour une démo publiée avant ; la fenêtre Diffuser le dit (textes de l'UX).
- « Données à mettre à jour » signale aussi les démos en ligne qui portent encore des lignes de trop.
- Tests : `jeu_de_donnees_prive.test.sql`, `jeu-de-donnees-publie.e2e.cjs`, `dataset.test.ts`, `logic.test.ts`, `offlinePackage.test.ts`.

## Extension 0.4.23 : une image clé toutes les 2 s dans les vidéos (26/12, lot du chef)

- Les trois enregistreurs (vidéo de l'onglet, webcam, vidéo aux masques incrustés) demandent une image clé toutes
  les 2 s (`KEYFRAME_MS`, `lib/video.ts`), pour que l'app coupe un passage sans réencoder. Aucune permission.
- Mesure sur le vrai parcours d'enregistrement (VP9, 1 280 × 720, temps réel, faux flux d'onglet), banc hors CI
  `e2e/banc/images-cles.cjs` :

| Contenu, durée        | Avant (encodeur)           | 1 s               | 2 s (retenu)      |
| --------------------- | -------------------------- | ----------------- | ----------------- |
| Page presque fixe, 30 s | 0,20 Mo, clé toutes les 10,1 s | 0,40 Mo (+103 %)  | 0,29 Mo (+44 %)   |
| Page presque fixe, 3 min | 1,20 Mo                   | 2,53 Mo (+111 %)  | 1,81 Mo (+51 %)   |
| Très animé, 30 s      | 2,97 Mo, clé toutes les 3,4 s | 3,74 Mo (+26 %)   | 3,26 Mo (+10 %)   |
| Très animé, 3 min     | 18,03 Mo                   | 22,43 Mo (+24 %)  | 19,43 Mo (+8 %)   |

- Écart mesuré entre images clés à 2 s : 1,9 à 2,0 s en moyenne, 2,1 s au plus. Qualité (écart à l'image d'origine
  redessinée) : page fixe 53 à 55 dB avant, 55,4 à 55,7 dB après ; très animé 31,3 dB juste après une image clé
  dans tous les cas, 32,6 à 34,3 dB avant et 33,2 à 33,8 dB après juste avant la suivante : pas de différence
  mesurable. Processeur pendant l'enregistrement : inchangé (0,2 cœur sur page fixe, 0,9 à 1,0 sur l'animé).
- Décision du chef : 2 s (surcoût de 15 % au plus sur le contenu animé), et non 1 s.
- Contrôles en CI : `e2e/video-images-cles.e2e.cjs` (incrustation des masques) et `e2e/banc/debit-video.cjs`
  (parcours d'enregistrement) : plus grand écart entre images clés de 2,5 s.
- Décidé seul : appliquer le réglage à la webcam et à l'incrustation aussi ; le lecteur d'images clés
  (`webmKeyframes`, `lib/webmJoin.ts`) ; les images du faux flux d'onglet déplacées dans `lib/fakeTab.ts` pour que
  le banc puisse les redessiner ; le réglage de test `keyframeMs` (construction WXT_E2E seulement).
- Limites : faux flux d'onglet, deux contenus de synthèse, un essai par cas ; VP8 (repli) non mesuré.

## Orbe : la carte graphique se libère après l'affichage (27/12, demande du chef)

- `ia-statut-lent` a dépassé 100 ms deux fois en CI (178 et 198 ms, contre 9 à 14 ms d'habitude) pour l'envoi d'un message à l'agent.
- Profil : à l'envoi, l'orbe d'accueil libérait son contexte WebGL avant l'affichage de l'état « en cours ». L'appel peut attendre le
  processus graphique, occupé par la dernière image. L'orbe est désormais arrêtée et retirée tout de suite, son contexte est libéré
  après l'affichage, ou avant d'ouvrir le suivant (toujours un seul contexte vivant).
- Mesure, processeur bridé ×4, 12 envois : médiane de 92 à 67 ms. Les 198 ms de la CI n'ont pas été reproduites ; le test reste à 100 ms.
- Reste, après l'affichage : la création du moteur de l'orbe suivante bloque la page 0,3 à 0,6 s sans carte graphique (dette).

## Extension 0.4.24 : le popup tient dans la fenêtre au zoom de Chrome (26/12, spec UX `extension-popup-zoom.md`)

- Constat : Chrome limite le popup à 600 px réels, soit 480 px à 125 % et 400 px à 150 %. Tout le popup défilait
  (17 états sur 29 à 125 %, 21 à 150 %). Correction : en-tête et pied fixes, le milieu seul défile, estompage du bas
  tant qu'il reste du contenu, cibles isolées d'au moins 24 px. Aucune permission ajoutée.
- Décidé seul, écart avec la lettre de la spec : pas de `100dvh` en CSS. Dans un popup d'extension, la fenêtre prend
  la hauteur du contenu ; une hauteur liée à la fenêtre l'empêcherait de grandir. La hauteur disponible est calculée
  (`entrypoints/popup/hauteur.ts`) : 600 px divisés par le zoom par défaut de Chrome
  (`tabs.getZoomSettings`, sans permission), puis contrôle après affichage (si la page dépasse la fenêtre, on
  s'aligne sur la fenêtre). Sous 360 px, repli sur le défilement de tout le popup, comme le prévoit la spec.
- Décidé seul : dans le test, la liste déroulante ouverte (menu ⋯, liste d'un champ) ne compte pas comme un second
  défilement : elle flotte au-dessus du popup et a son propre défilement par nature.
- Décidé seul : cibles agrandies par une marge intérieure de 3 px compensée par une marge extérieure de −3 px, pour
  que rien ne se déplace à 100 %.
- Vérifié : `e2e/popup-hauteur.e2e.cjs` (600, 480 et 400 px, 29 états, clair et sombre : en-tête et pied dans la
  fenêtre, page qui ne défile pas, un seul défilement, cibles de 24 px). Comparaison des images à 100 % avant et
  après, point par point, sur 58 images : seuls changent le numéro de version et l'estompage du bas sur les écrans
  déjà plus longs que la fenêtre.
- Retour de l'UX (P2) : menu ⋯ avec 12 espaces à 400 px, « Se déconnecter » était coupé. Le menu s'arrête 8 px
  avant le bas de la fenêtre : la liste des espaces rétrécit et défile seule, les actions restent entières
  (`menuPlus.ts`). Contrôle ajouté à `popup-hauteur` : menu ouvert, dernier élément dans la fenêtre.
  À la demande de l'UX, le bas de la liste des espaces s'estompe tant qu'il reste des espaces cachés.
- Non vérifié par les tests : le vrai popup de Chrome à 150 % (ligne 7.26 de la fiche).
- CI : la tâche « E2E extension » passe à 3 parts (demande du chef pour le prochain test long ; ce test dure
  6 minutes). Sept e2e en part 3. Une CI demande maintenant 20 machines, la limite de l'offre gratuite.
  `docs/tech/ci.md` mis à jour (hors périmètre, signalé).
- Vidéo, trouvé en vérifiant le banc du débit sous forte charge (demande du chef) : un morceau de vidéo sans aucun
  octet faisait échouer l'assemblage et perdre toute la vidéo. `joinWebm` ignore un morceau vide. Décidé seul : garder
  le numéro 0.4.24 (aucun paquet transmis entre-temps).
- Banc du débit vidéo, ordre des clusters (décision du chef, 27/12) : l'écart entre deux clusters peut être nul
  (« ≥ 0 », la règle du format WebM : les temps ne décroissent jamais), et l'ordre est vérifié image par image.
  L'ancien « > 0 » rougissait sur une machine saturée sans que rien soit inversé.

## Orbe : un seul moteur graphique par page (27/12, lot du chef après le n° 5)

- Le moteur, son canvas et sa scène passent d'une orbe à l'autre. Une orbe retirée le met en attente, arrêté ; la suivante le reprend
  dès son montage, à sa taille et à ses réglages. Sans nouvelle orbe en 10 secondes, la carte graphique est libérée.
- Deux orbes à la fois : la dernière montée prend le moteur, l'autre garde le globe CSS, comme avant.
- À l'écran, l'orbe suivante part de l'état de la précédente et change d'état comme d'habitude, au lieu de naître dans son état ; le
  globe CSS se voit deux images, puis le fondu habituel. Mouvement réduit : nouvel état tout de suite, sans transition (condition de l'UX).
- Mesure à l'envoi d'un message à l'assistant, sans carte graphique, médiane de 7 envois : blocages après « en cours » de 387 ms à 0.
- Test : `orb.test.ts` (reprise, libération après le délai, deux orbes) remplace celui de la libération après l'affichage.

## Éditeur : l'étape choisie pendant une écriture le reste (27/12, main rouge)

- Après un déplacement ou une suppression, la sélection était posée à la réponse du serveur et écrasait un choix fait entre-temps.
  Elle est posée dès que la liste change à l'écran (menu, clavier, questions du quiz). Suppression : une autre étape choisie pendant
  l'attente reste choisie, à son nouveau rang.
- Test : `annuler-etapes.e2e.cjs`, déplacement et suppression avec un serveur lent.

## 2026-12-27 : logos de l'espace, du Centre et des démos

- **Logo en ligne du Centre** : son fichier est supprimé après la publication suivante, plus au changement. Retirer le logo
  puis publier supprime aussi le fichier (il restait avant).
- **Un seul nettoyage des SVG** (demande du chef) : `packages/core/src/svgSanitize.ts`, liste fermée, recopié dans
  `supabase/functions/media/` et comparé par `scripts/check-parite-regles.mjs`. Pour qu'un dessin ordinaire reste identique,
  la liste admet ce que l'ancienne retirait : `viewBox` et les autres noms avec leurs majuscules, les feuilles de style
  simples, les images intégrées en PNG, JPEG, WebP ou GIF. Un DOCTYPE simple est retiré au lieu de faire refuser le fichier.
- **Test modifié** : `media/lib.test.ts` interdisait toute balise `<style>`. Il vérifie maintenant l'absence de règle « @ » et
  d'adresse externe (validé par le chef le 27/12).
- **Logo déjà déposé** : refait à la même adresse à l'enregistrement des réglages, sans message. Dans un SVG, ce qui est
  actif ou externe part toujours (consigne du chef) ; le reste du nettoyage n'est appliqué que s'il laisse le même dessin.
  Un fichier illisible est laissé tel quel.
- **Format gardé** : PNG sans perte, JPEG et WebP à 95 %. L'adresse, donc l'extension, ne change pas.

## 2026-12-27 : « e‑mail » insécable partout, tableaux des PDF

- **« e‑mail » (NB-13)** : trait d'union insécable dans le lecteur, les pages légales, la page de confidentialité de l'extension
  et l'aide. Seul ce signe change dans les pages légales. Les e-mails envoyés, les fichiers CSV et le libellé enregistré dans
  une démo gardent le trait d'union ordinaire. La recherche de l'aide accepte les deux.
- **Police du lecteur** : ce signe y manquait. Une police de ce seul caractère (520 octets) reprend le dessin du trait d'union.
- **Tableaux des PDF (ATT-T)** : l'attestation a des en-têtes de colonne ; les informations de la couverture d'une démo ont des
  en-têtes de ligne. Un tableau sur deux pages reste un seul tableau, son en-tête répété n'est pas lu.
- **Sommaire de la couverture** (accord de l'UX) : structure « table des matières » (TOC, TOCI), une entrée par étape. Pas de lien
  vers les étapes : le PDF n'a aucun lien interne aujourd'hui.

## 2026-12-27 : DEF-01, zones masquées sur la page entière d'une étape avec défilement

- **Où** : `steps.options.fullPage.masks`, places relatives à la page. Migration `20261227100000` : la base les admet (200 au plus),
  change le nom de la page publiée à chaque changement de zone, et ne cite que la copie masquée. Copie absente (app pas à jour) :
  la page entière n'est pas publiée, plutôt que montrée sans ses zones.
- **Pas de « Données à mettre à jour »** (accord du chef, 27/12) : l'extension masque déjà ce qu'elle repère dans toute la page ; il
  ne reste que ce qu'elle n'a pas repéré, et on n'en garde aucune trace. Aucune démo en ligne ne peut donc être signalée.
- **Données détectées** : hors du lot (accord de l'UX), pour la même raison.
- **Aperçus** : l'aperçu de la démo et « Prévisualiser l'animation » défilent sur la page masquée, zones de l'étape comprises.
- **Rendu pendant le geste** : seule la zone déplacée est redessinée. Le rendu exact de l'image publiée suit 0,2 s après.
- **Clavier** : Maj + Alt + flèches redimensionne de 10 px ; le pixel près se règle dans « Forme et position ».
- **Bouton Publier** : il demandait un rendu de plus à chaque modification d'une étape, même sans message à retirer. Une touche
  maintenue pouvait faire échouer l'éditeur. Corrigé ici, vu grâce au test de ce lot.


## 2026-12-27 : P2-3, masquer une étape

- **Où** : `steps.options.hidden`. Le réglage suit donc seul la copie d'une étape ou d'une démo, les modèles, Ctrl Z et le retour à
  une version. Migration `20261227110000`. L'éditeur en a le miroir (`hiddenSteps.ts`), pour l'aperçu, Présenter et le bilan.
- **Rien n'en est publié** : ni image, ni texte, ni voix, ni vidéo, ni vignette choisie. Un formulaire, une question reliée, un
  test A/B ou une colonne de données qui n'existaient que pour elle ne partent pas non plus.
- **Numéros** : ceux de l'éditeur partout dans l'app (blocages, bilan, différences), étapes masquées comprises.
- **Fin de la démo** : une bulle peut mener à la fin (action `end`, posée seulement à la publication). Le quiz s'ouvre s'il y en a
  un, comme avec « Suivant » sur la dernière étape.
- **Règle liée à une étape masquée** : rendue jamais vraie, « n'est pas » compris, et la réponse attendue n'est plus citée.
- **Différences avant publication** : « 1 étape masquée », et non « supprimée ».
- **Raccourci** : Ctrl Maj H agit quand le focus est sur la vignette, comme les autres raccourcis d'étape.
- **Annulation** : masquer est toujours une annulation à elle seule, jamais fondue avec un réglage changé juste avant.
- **Sandbox** : non proposé ; une étape déjà masquée (collée d'une autre démo) peut y être affichée.
- **Plusieurs étapes à la fois** : la liste des étapes n'a pas de sélection multiple. Reporté (SEL-M, accord de l'UX).

## 2026-12-27 : AG3-6, corbeille de la démo

- **Où** : l'Historique de l'assistant (`demo_agent_log`) reçoit aussi les étapes supprimées à la main. Il s'appelle donc
  « Historique ». Migration `20261227120000` : `trash_steps` supprime et écrit la ligne ensemble, une ligne par geste, même pour
  plusieurs étapes (l'écran viendra avec la sélection multiple).
- **Pas de fenêtre** (accord du chef) : suppression immédiate, « Annuler » ou Ctrl Z. Une suppression annulée n'a pas de ligne.
- **Encore en ligne** : la base note, à la suppression, la version en ligne qui montre l'étape. La mention disparaît dès qu'une
  autre version est en ligne. Vrai aussi pour les étapes supprimées par l'assistant.
- **Retour à sa place** : les étapes suivantes se décalent. Avant, deux étapes pouvaient avoir le même rang.
- **Suppressions d'avant ce lot** : reprises une fois, si elles ont moins de 30 jours. Un ajout annulé avec Ctrl Z avant ce lot
  peut donc y figurer : la base ne les distingue pas.
- **Ctrl Z après un retour par l'Historique** : ne fait rien. Avant, il échouait et bloquait les annulations suivantes.
- **Couper** : l'étape coupée va aussi dans l'Historique, même si elle est ensuite collée.

## 2026-12-27 : page Extension ouverte à l'installation (0.4.25)

- **Avant que l'extension ait répondu** (1,5 s au plus), la page montre un bloc fantôme, à partir de 300 ms (demande de l'UX). Elle montrait un instant « Installer l'extension », juste
  après l'installation. La connexion, puis le retour sur la page, marchaient déjà.

## Extension 0.4.25 : premier usage (27/12, spec UX `extension-0425-nouvel-utilisateur.md`, décisions du chef)

- Parcours « nouvel utilisateur » fait sur trois sites publics (captures d'écran, vidéo avec webcam, HTML), sans
  coder : 1 friction P1, 10 P2, 8 P3. Une onzième P2, « 3,1 s sans barre », était une erreur de ma mesure (mon script
  attendait 3 s avant de regarder) : 101 à 125 ms mesurés ensuite sur 9 démarrages. Retirée.
- Micro allumé par défaut en vidéo (`fd.mic` absent vaut « allumé »). Aucune permission au manifeste : l'accès au
  micro reste une demande de Chrome à l'extension, faite par la page d'autorisation existante.
- Décidé seul : quand Chrome refuse le micro à la demande et que rien d'autre ne manque, la page d'autorisation
  relance la vidéo sans voix (message `fd:media-skip` avec `refused`), sans couper le réglage « Micro ». Quand Chrome
  le bloque déjà, le popup envoie la demande sans micro (`micRefused`) : aucune page ne s'ouvre. Les états « bloqué »
  de la page (réglages de Chrome, réessayer) restent pour la webcam et pour « Débloquer » dans la barre.
- Décidé seul : « Autoriser le micro » ouvre `chrome://settings/content/siteDetails` pour l'extension, comme le
  fait déjà la page d'autorisation.
- Envoi automatique des captures retiré (P2-1). Décidé seul : seul le déclencheur est retiré (le service ne pose plus
  `fd.autoSend`). Le code de la vérification qui servait à cet envoi (bandeau « l'envoi a commencé », outils
  verrouillés, « Arrêter l'envoi », avancement dans la barre) n'est plus atteint : noté dans `dettes.md`, à retirer
  dans un lot de rangement à part, pour ne pas mêler une suppression large à ce lot.
- P2-8 : la préparation de l'envoi HTML n'est pas comptée par page ; accord de l'UX pour « Préparation… » puis
  « Envoi 1 sur 3… ». `sendHtml` signale la fin de la préparation (`onProgress(0)`).
- P2-3 : l'extension ne sait pas si la personne a une session dans l'app ; accord de l'UX : le formulaire est replié
  quand le bouton « Se connecter avec TutoClick » est disponible dans la construction. Conséquence dans les tests :
  103 connexions par e-mail déplient d'abord le formulaire (89 fichiers, une ligne ajoutée avant chaque saisie).
- Page ouverte à la première installation : `#/extension` (choix validé par l'UX), une seule fois par profil (clé
  `fd.welcomed`), jamais dans la construction des tests (un onglet de plus fausserait « l'onglet actif » de chaque
  e2e) ; vérifiée sur la construction de la boutique (`e2e/permissions.e2e.cjs`). L'arrivée sur l'état « installée »
  et le retour après connexion sont du ressort de l'app.
- Décidé seul : la dernière démo envoyée est gardée pour le compte qui l'a envoyée (`fd.lastSent`, avec son
  identifiant de compte) : un autre compte sur le même navigateur ne voit pas l'encart.

## Extension 0.4.26 : « Page interactive » (27/12, fin de la spec UX `extension-0425-nouvel-utilisateur.md`)

- Le mode « HTML » devient « Page interactive » dans le popup, la barre, l'encart du premier démarrage, les réglages
  et la vérification ; les sous-titres des quatre modes disent quand les choisir. Textes de l'UX.
- Décidé seul : dans le popup, le sous-titre d'un mode passe à la ligne au lieu d'être coupé par « … » (coupé, il
  perdait justement « quand choisir »). À 400 px de haut, l'accueil montre deux modes avant de défiler.
- Vérification HTML : « Réponses du site », « Formulaires », « Contenus d'autres sites » et « Liens vers d'autres
  sites » sont repliés derrière « Détails techniques » (replié à chaque ouverture, accord de l'UX). La ligne
  au-dessus compte les liens que l'on peut garder et les contenus d'autres sites que l'on peut garder, non gardés.
- Barre de capture : le nom « Page interactive » est plus long que « HTML ». Décidé seul : quand la barre replie le
  nom du mode (niveau fit-2), son icône le remplace (code, ou la boîte du Sandbox), et le nom reste en infobulle et
  dans le nom accessible. Constat sans changement : la phrase « Chaque nouvel écran devient une étape » était déjà
  masquée au repos (la barre fait 720 px au plus), et sous 600 px la barre n'affiche ni nom ni icône, comme avant.
- Les textes « HTML » qui ne sont plus affichés nulle part (`tHtml`, `typeHtml`, `hrGuided`) ne sont pas touchés.

## Extension 0.4.27 : rangement, ancien envoi automatique des captures retiré (27/12)

- Aucun changement visible. Retirés : dans la vérification des captures, le déclenchement par `fd.autoSend`, le
  verrouillage des outils, « Arrêter l'envoi » et ses bandeaux ; dans la barre de capture, le panneau d'envoi ; dans
  le service, le relais `fd:send-progress` / `fd:send-done` ; les textes et styles qui ne servaient qu'à cela.
- Retiré avec lui : le banc d'images `e2e/banc/envoi-automatique-captures.cjs` (hors CI, il ne servait qu'à
  photographier cet écran). Aucun contrôle des e2e n'est retiré : les cas A4 et A4-b avaient déjà été remplacés par
  « rien ne part sans clic » à la 0.4.25.
- Décidé seul : la fiche de vérification à la main (ligne 7.17) décrivait encore l'envoi automatique ; elle décrit
  maintenant ce que fait l'extension depuis la 0.4.25.
- Écran de vérification des captures, serveur lent (signalé par le dev principal, défaut présent depuis la
  lecture de la limite d'étapes) : l'écran se disait prêt avant la réponse du serveur, et le bouton d'envoi restait
  sans texte entre les deux. La limite est maintenant lue avant de dire l'écran prêt ; en attendant, le bouton dit
  « Envoyer », inactif (`aria-disabled`), sans annonce (demande de l'UX). Test `e2e/verification-serveur-lent.e2e.cjs`
  (demande retardée de 2,5 s ; rouge sans le correctif, vert avec), part 2 de la CI.
- Décidé seul : ce correctif part dans la 0.4.27 avec le rangement, déjà poussé quand la demande est arrivée (la
  0.4.26 n'a pas été transmise ; un seul paquet à construire).

## 2026-12-27 : frise du montage vidéo, lignes en groupes

- **Pastilles lues** : une ligne en groupe dont tous les boutons sont cachés serait vide pour un lecteur d'écran, et son résumé
  pourrait ne plus être lu. Les pauses sont donc lues « Pause-étape 1 · 00:03 », comme dans le panneau, et les sous-titres par
  leur texte.
- **Clavier inchangé** : ces boutons restent hors de la tabulation ; la frise entière garde ses raccourcis, et le panneau, sa liste.
- **Titres des segments** : toujours cachés aux lecteurs d'écran, le panneau les donne déjà.

## 2026-12-27 : SEL-M, sélectionner plusieurs étapes

Place de la case, barre sur deux rangs, pas de cas « recherche » et boutons montrés à bon escient : accord de l'UX (§9 de la spec).

- **Annuler une suppression** : `restore_steps` rend le groupe en une transaction, tout ou rien (migration `20261227130000`).
  L'annulation par l'assistant l'utilise aussi. Avant, les étapes revenaient une par une.
- **Détail du groupe** : numéro et titre de chaque étape gardés dans la ligne d'Historique, pour plusieurs étapes seulement.
- **Maj + clic sans étape cochée** : coche celle-ci seulement. **Maj + flèche** ajoute toujours, ne retire jamais.
- **Ctrl Maj H sur la sélection** : masque tout s'il reste une étape visible parmi les cochées, sinon affiche tout.
- **Raccourcis depuis la case** : les mêmes que depuis la ligne, car un clic sur la case y laisse le focus.
- **Historique, plusieurs étapes** : boutons sous le texte, la colonne est trop étroite pour deux boutons à côté.
- **Retour partiel d'un groupe** : une étape peut revenir un rang plus bas si une autre du groupe n'existe plus.

## 2026-12-27 : lot « Nouvel utilisateur » (N-01 à N-07)

Accord de l'UX sur : la case qui vaut vérification, l'adresse toujours repliée, l'étape 5 gardée, les règles du nom proposé.

- **N-02** : la règle est dans la fenêtre Publier ; la base ne refuse pas une publication sans vérification, comme pour les autres
  bilans. Les étapes sont marquées au moment de publier, avant l'envoi.
- **N-03** : même ligne à déplier que « Paramètres d'URL », juste au-dessus.
- **N-06** : « Passer » avant l'étape du nom garde « Espace de … » : un nom jamais vu n'est pas imposé.

## 2026-12-27 : vidéos coupées, fichier publié allégé (dev)

- Accord du chef (27/12). Le fichier publié d'une vidéo enregistrée et coupée est réécrit sans la place de ses coupes, avec sa
  durée et un index de ses images complètes (`packages/core/src/webmCompact.ts`). Rien n'est réencodé.
- Le résultat est relu et comparé bloc par bloc : pistes, temps, contenu, index. Au moindre écart, le fichier coupé d'avant est
  publié et la console du navigateur le note (`console.error`, seul journal de l'app pour cet échec).
- Seul, mon choix : un ancien nom déjà en ligne est remplacé, comme avant, par le fichier coupé à la même taille. Un visiteur est
  peut-être en train de le lire par morceaux. Le fichier allégé ne part que sous son nouveau nom.
- Règle de nom `r3:` dans l'app et dans la base (migration `20261228093000`, à passer avant l'app). Les noms `r2:` et sans règle
  restent reconnus. Aucune démo en ligne n'est reprise : seule une republication refait le fichier.
- Pas fait : vidéos importées (coupes sautées à la lecture) et enregistrements sans coupe (lot séparé). Lecture vérifiée dans
  Chromium seulement ; Safari et Firefox sont dans la fiche de vérification manuelle du propriétaire.
## Extension 0.4.28 : copie « Page interactive » plus rapide, sans rien changer à ce qui est gardé (27/12)

- Étude (P2-9) sur trois sites publics, réseau normal : le temps part dans une attente fixe de 0,6 s avant chaque
  copie, dans le calcul d'un sélecteur par lien (6 s pour 8 440 liens), dans une image parfois servie lentement par
  le site, et dans l'enregistrement vivant fait après la copie. Deux gains retenus par le chef ; l'attente fixe et un
  plafond par image sont écartés (risque de copier trop tôt, ou de perdre une image).
- **Exception de périmètre accordée par le chef : `packages/core/src/htmlOps.ts`**, pour cette seule fonction.
  `stableSelector(el, memo?)` : avec l'option, les tests d'unicité déjà faits sont gardés le temps d'une série sur
  un document inchangé. Sans l'option, comportement strictement inchangé. Test unitaire : sélecteurs identiques avec
  et sans l'option (liens en double, ancres, identifiants et classes instables). L'extension passe l'option pour les
  liens d'une page copiée.
- La copie fixe et l'enregistrement vivant partent en même temps. Les réponses du site sont toujours relevées à la
  fin de la copie fixe. L'ordre d'avant est gardé pour les cadres du même site (L20) et les scripts chargés à la
  demande (L23), qui dépendent de la copie. Décidé seul : l'adresse et les vidéos de fond de l'enregistrement sont
  lues au début de la copie (au moment du clonage) et non à sa fin.
- Banc `e2e/banc/copie-vivant-ordres.cjs` (part 1 de la CI) : 11 pages du banc copiées dans l'ordre d'avant (réglage
  d'essai `fd.e2e.liveInTurn`) puis dans le nouveau ; copie, document vivant, scripts, modules, réponses et liens
  identiques octet pour octet.
- Mesures avant → après (du clic à l'étape comptée, 2 passages) : python.org 1re page 3,3 → 2,6 s, clic 1,8 → 1,6 s ;
  MDN 1re page 2,4 → 1,95 s, grande page 2,8 → 2,2 s ; Wikipédia grande page (8 440 liens) 11,3 → 8,6 s (un passage à
  11,4 s : une image servie lentement par le site a retenu la copie, cas non traité).
- Trouvé par la série locale (`ajout-popup.e2e.cjs` rouge une fois sur quatre passages), défaut d'avant ce lot :
  sur la vérification HTML d'un ajout à une démo, la lecture de la limite d'étapes rendait « Envoyer » actif avant
  que le titre (« Vérifier les étapes »), la destination et le texte du bouton soient connus. Le premier dessin de
  l'écran attend maintenant ces éléments. Test `e2e/verification-html-serveur-lent.e2e.cjs` (lecture de la démo
  retardée de 2,5 s ; rouge sans le correctif, vert avec), part 2 de la CI. `ajout-popup.e2e.cjs` n'est pas modifié.

## 2026-12-27 : page vivante vide sur les sites qui enveloppent `addEventListener`

- Demande du chef (P1). La fausse fenêtre est traduite en vraie fenêtre juste avant la fonction du navigateur
  (`addEventListener`, `removeEventListener`, `dispatchEvent`), et non à l'entrée de l'enveloppe du site.
- Pourquoi : le code du site ne reçoit pas la vraie fenêtre, et une enveloppe posée sur `window` marche aussi. Aucune
  neutralisation d'écriture n'est touchée, l'iframe garde son origine opaque.
- Essayé hors dépôt avec la vraie bibliothèque Zone.js (Angular) : la page démarre avec le correctif, pas sans.

## Extension : page vivante vide sur les applications à modules (essais du 27/12, sans correctif)

- Essais de la 0.4.28 sur trois applications à page unique publiques (rien de ces sites dans le dépôt). Sur deux
  d'entre elles (Angular, Vue), la page vivante rejouée reste vide ; le lecteur reçoit bien le signal « écran vide »
  qui lui fait montrer la copie fixe.
- Trois causes, reproduites par `apps/extension/e2e/banc/spa-modules-vivant.cjs` sur un site fictif (244 fichiers) :
  un fragment HTML lu par la page avant la capture n'est pas relu (la relecture des « données » refuse `text/html`) ;
  au-delà de 200 fichiers de code, le module de la route affichée peut ne pas être gardé ; au rejeu
  (`packages/player-core/src/liveFrame.ts`), une fonction de la fenêtre enveloppée par le site reçoit la fausse
  fenêtre et le navigateur refuse (« Illegal invocation »).
- Le banc est rouge exprès (4 contrôles sur 6) et n'est pas dans la CI : il y entrera avec les correctifs, que le
  chef répartit (capture : extension ; rejeu : dev principal). Vérifié en local, sans rien commiter : avec un essai
  des trois correctifs, le banc passe à 6 sur 6.

## Extension 0.4.29 : fermer une fenêtre est une étape (27/12)

- Essai sur une vraie application : ouvrir une fenêtre donnait une étape, la fermer n'en donnait pas ; le clic
  suivant était rattaché à la copie « fenêtre ouverte », sa bulle posée sur un élément caché sous le voile.
- La barre retient ce qui a fait le dernier écran copié sans changement d'adresse (les blocs apparus). Quand un clic
  suivant les fait tous disparaître sans rien montrer d'autre, la page est copiée de nouveau : c'est l'étape « fenêtre
  fermée ». Décidé seul : la règle est le miroir de l'ouverture ; un menu, qui ne fait pas d'étape en s'ouvrant, n'en
  fait pas en se fermant.
- Test `e2e/html-fenetre-fermee.e2e.cjs` (site servi par le test), part 2 de la CI : rouge sans le correctif (4
  contrôles), vert avec (6 sur 6).

## Extension 0.4.29, suite : applications à modules, textes, attente (27/12, spec UX `extension-spa-0428-retours.md`)

- **Capture, modules** : les fichiers de code que la page a réellement chargés (mesures du navigateur) sont gardés
  avant les autres routes ; la limite de 200 par page ne change pas. Le nombre de fichiers non gardés est dit sur
  l'écran de vérification. Décidé seul, texte provisoire à valider par l'UX : « {n} fichiers de code du site ne sont
  pas gardés (200 au plus par page). ».
- **Capture, fragments HTML** (décision du chef, sous conditions) : une réponse `text/html` que la page a lue
  elle-même par fetch ou XHR avant la capture est relue comme les autres « données » (même plafond de 1 Mo, mêmes
  remplacements des données personnelles, forme échappée comprise). Jamais un document de navigation ni un cadre :
  seules les lectures fetch et XHR relevées par le navigateur sont redemandées. Le test unitaire qui affirmait
  « jamais de text/html pour une donnée » (`assetPolicy.test.ts`) suit cette décision.
- Banc `e2e/banc/spa-modules-vivant.cjs` : 6 contrôles verts sur 8 ; les 2 rouges sont le rejeu (« Illegal
  invocation », `packages/player-core`, dev principal). Il entre en CI quand il est vert.
- **Textes de vérification** : la tuile des scripts et la phrase du Sandbox ne promettent plus que la page réagira
  (textes de l'UX). Les tests qui citaient l'ancien texte (`html-verification`, `html-vivant-masque`) citent le nouveau.
- **Attente d'une copie qui dure** (`lib/htmlWait.ts`) : temps écoulé après 3 s, « C'est plus long que d'habitude
  sur ce site. » et « Annuler la capture » après 20 s, échec dit après 60 s avec « Réessayer ». Décidé seul :
  - « Annuler la capture » abandonne la copie de CETTE page (la capture continue) ; rien ne repart tout seul sur
    cette page tant que la personne n'a pas cliqué dans la page ou sur « Ajouter cette page » ;
  - une copie abandonnée finit en arrière-plan sans rien ajouter ; « Ajouter cette page » demandé entre-temps est
    pris tout de suite et part dès qu'elle a fini ;
  - « Page copiée. Vous pouvez cliquer. » remplace « Prête » pour la première page quand l'attente a dépassé 3 s ;
    les pages suivantes gardent leur carte « Étape n capturée » ;
  - **non fait** : le bouton « Passer en captures d'écran » de la spec. Changer de mode en cours de capture pose une
    question que la spec ne tranche pas (que deviennent les pages déjà copiées ?) ; à décider avec l'UX et le chef.
- **Menu ouvert** : message « Menu ouvert : ce n'est pas une nouvelle étape. Pour le montrer dans la démo, cliquez
  sur « Ajouter cette page ». », une fois par capture. **Non fait** : la phrase d'aide de la barre (« Les fenêtres
  deviennent des étapes ; les menus… ») : la barre n'a pas la place d'une phrase de cette longueur (sa note actuelle
  est déjà masquée dès que la barre se replie) ; emplacement à choisir avec l'UX.
- **Non fait** : le garde-fou « Bulle à placer » (une bulle ne se pose jamais sur un élément caché par un voile) :
  il touche la vérification, l'envoi et l'éditeur ; la fermeture de fenêtre devenue une étape retire le cas observé.
- Banc de mesure `e2e/banc/fil-donnees.cjs` (hors CI, fil fictif de 12 messages) : en page interactive, e-mails
  remplacés 3 sur 3, téléphones 2 sur 2, identifiants « @… » 2 sur 12 (ceux qui ont la forme d'une adresse), noms
  affichés 0 sur 12 ; en captures d'écran, 2 zones proposées (les 2 e-mails visibles), aucun nom ni identifiant.
- Arbitrages de l'UX et du chef sur la 0.4.29 (27/12) : pas de changement de mode en pleine capture ; bouton
  « Annuler la copie de cette page » ; échec : « Réessayez, ou terminez et relancez en mode Captures d'écran. » ;
  pas de phrase d'aide dans la barre ; texte des fichiers de code non gardés donné par l'UX ; « Bulle à placer »
  reporté à la 0.4.30 avec le dev principal.

## 2026-12-27 : « Bulle à placer », partie app

- **Marqueur** (accord avec le dev extension) : `steps.options.anchor = "missing"` et `anchorWhy`. La ligne `hotspots` existe avec
  son texte ; sa position ne compte pas. Aucune migration. La partie app sort avant l'extension 0.4.30.
- **« Ce n'est pas une étape à clic »** : `anchor: "center"`. La bulle se voit au centre du canevas ; un clic avec l'outil
  Hotspot la pose quand même, si l'auteur change d'avis.
- **Page HTML** : il n'y avait pas d'outil de placement sur une page guidée. Le clic (ou Tab puis Entrée) sur un élément y attache
  la bulle, comme le mode Flou.
- **Clavier** : sur une étape à placer, « Ajouter un hotspot » de la liste pose la bulle au centre et lui donne le focus.
- **Exports** (GIF, MP4, PDF) : même bulle au centre, sans cadre ni curseur.
- **Raison** (`anchorWhy`) : retirée avec le marqueur ; publiée telle quelle si l'auteur publie sans placer, jamais affichée.
## 2026-12-27 : annuler une suppression ne reprend plus l'étape choisie entre-temps

- Trouvé par un rouge de CI (`annuler-etapes`, machine lente), reproduit avec un serveur ralenti. L'étape rétablie s'affiche avant la
  fin de l'annulation ; un clic sur une autre étape était perdu quand la réponse arrivait.
- L'étape choisie pendant l'attente le reste, à son nouveau rang, avec Ctrl Z comme avec « Annuler » de la notification
  (`stepChoice.ts`). Même règle que pour la suppression et le déplacement. Sans autre choix, l'étape rétablie s'affiche, comme avant.

## 2026-12-27 : campagne de nuit remise au vert

- **Centre de formation** : le formulaire s'affichait avec des valeurs par défaut avant la fin de la lecture, et une saisie y était
  perdue. Plus aucun champ avant la lecture : squelette après 300 ms, zone en `aria-busy` (accord UX). Une seconde lecture encore
  en route ne remplace plus ce qui a été saisi après la première.
- **Lien de la démo sous 600 px** : le champ prend toute la ligne, « Ouvrir » passe dessous (accord UX). L'ancien champ tenait à
  3 px près à 390 px et coupait le lien à 360 px ; le test couvre maintenant les deux largeurs.
- **Infobulles** : `overflow-wrap: anywhere` dans `packages/ui` (accord UX), pour qu'une adresse ne dépasse plus.
- **Tests** : `coupes-publiees` attend la réponse de la mise en ligne ; `publication-reduite` prend l'adresse du faux serveur au lieu
  de la chercher dans le journal réseau du navigateur. Aucun délai allongé.
## Extension 0.4.30 : « Bulle à placer », côté extension (27/12, spec UX `bulle-a-placer-0430.md` §1 et §2)

- **À ne pas transmettre avant que la partie app soit en ligne** (dev principal) : l'app actuelle ignore le marqueur
  et montrerait la bulle pointée au milieu de l'écran.
- Marqueur accordé avec le dev principal : `steps.options.anchor = "missing"` et `steps.options.anchorWhy`
  (`covered`, `hidden`, `offscreen`) ; la ligne `hotspots` est créée quand même (titre, texte), à la position neutre
  0.5 / 0.5 / 0.02 / 0.02, sans sélecteur en page interactive. Tout est dans `lib/anchor.ts`.
- Décidé seul, sur « quand la cible est-elle cachée » :
  - on regarde l'endroit que la bulle désignerait. En captures d'écran, quand l'élément cliqué est trop petit ou
    trop grand, la bulle désigne déjà le point du clic (visible par définition) : pas de marqueur dans ce cas ;
  - « hors de la partie copiée » vaut aussi pour le cadre gardé (zone ou élément) : il se change à la
    vérification, la raison est donc calculée à la vérification et à l'envoi ; avant, une bulle hors du cadre
    était envoyée à sa position dans la fenêtre entière ;
  - en page interactive, la bulle est posée sur la dernière page copiée : « couverte » vaut aussi quand un voile
    présent à la copie a disparu depuis sans nouvelle copie (fenêtre fermée au clavier) ;
  - l'interface de l'extension ne compte pas comme un élément qui couvre ; les clics faits dans un cadre du même
    site ne sont pas examinés ; une saisie dans un champ non plus.
- Décision du chef (27/12) : une cible à l'opacité 0 n'est « invisible » que s'il n'y a rien de visible peint sous
  le centre de sa boîte. Une entrée transparente posée sur un faux bouton visible (import de fichier habillé) garde
  donc sa bulle : elle tombe sur le bouton que la personne voit. Témoin ajouté au test.
- Sandbox : pas de bulle, donc pas de marqueur. Vérification « page interactive » : les pages y sont des lignes,
  pas des vignettes ; la page concernée porte l'état « Bulle à placer » (sans l'icône `map-pin-off`), et la ligne
  d'information est sous le bilan. À confirmer par l'UX.
- Tests : `lib/anchor.test.ts`, `e2e/bulle-a-placer.e2e.cjs` (part 2), `e2e/html-bulle-a-placer.e2e.cjs` (part 3).

## Extension 0.4.31 : noms des étapes sur une application à titre unique (27/12)

- Quand un titre est déjà pris et que le clic précédent n'a pas de libellé utilisable, l'étape prend la fin de son
  adresse, rendue lisible (« /explore/liens-du-jour » donne « Liens du jour ») ; jamais un identifiant. Le numéro
  (« Titre (2) ») reste le dernier recours, comme demandé par le chef ; l'UX proposait « Titre · page 2 ».
- Sans titre de niveau 1 affiché, le nom de l'écran est le premier titre de niveau 2 de la zone principale
  (`main`), avant le titre du document. Décidé seul : seulement dans la zone principale, pour ne pas prendre le
  titre d'un menu ou d'un pied de page.
- Test `e2e/html-noms-routes.e2e.cjs` (site fictif, part 3 de la CI) et cas ajoutés à `lib/stepNames.test.ts`.
- Études sans code, transmises au chef : la hauteur de défilement d'une page copiée n'est gardée nulle part
  (ni notée à la capture, ni reposée par le lecteur ou l'éditeur) ; sur une page lourde, le document de
  l'enregistrement vivant dépasse la limite de 10 Mo (`LIVE_HTML_MAX`) parce que polices et images y sont écrites
  en entier.

## Extension 0.4.31, suite : pages lourdes sans version rejouée (27/12, décisions du chef)

- La vérification dit quand l'enregistrement vivant d'une page est abandonné pour son poids (limite de 10 Mo sur le
  document vivant) ; avant, c'était silencieux. Texte provisoire, celui de l'UX est attendu. Test
  `e2e/html-vivant-lourd.e2e.cjs` (limite abaissée par le réglage d'essai `fd.e2e.liveMax`), part 3 de la CI.
- Les polices et images des feuilles de style ne sont écrites dans le document vivant que si la page les a
  réellement chargées (mesures du navigateur). Décidé seul : quand cette liste peut être incomplète (250 entrées ou
  plus, ou aucune), rien n'est écarté, comme avant. La copie fixe n'est pas concernée.
- Mesures avant → après, même contenu sur les 11 pages du banc (`copie-vivant-ordres`, sorties identiques) :
  fil d'un réseau social, document vivant 15,8 Mo (abandonné) → 0,77 Mo, gardé sur 3 pages sur 3 (20 polices → 3,
  6 images → 1) ; documentation Angular 1,71 → 0,70 Mo (43 polices → 6).
- Constat à connaître : sur la documentation Vue, plus aucune page ne part en version vivante depuis la 0.4.29
  (5 sur 5 avant). Cause probable, non vérifiée : le module de la page affichée est maintenant gardé, et il contient
  des valeurs que la copie masque (20 données remplacées) ; la règle du 25/12 interdit alors la version vivante.

### 0.4.31, suite : textes de l'UX, raison d'une page fixe, défilement de la page (27/12)

- Textes « page trop lourde » de l'UX appliqués (ligne avec icône d'information). Quand TOUTES les pages sont trop
  lourdes, aucune n'a de version rejouée : l'écran de vérification est alors celui d'une copie ordinaire, qui n'a
  pas la tuile des scripts « gardés ». La ligne reste donc affichée dans ce cas (sinon rien ne le dirait). Accord de
  l'UX et du chef.
- Site C de l'essai du 27/12 : cause vérifiée, c'est la règle du 25/12 (une valeur masquée est lisible dans un
  module du site). La vérification ne disait pas pourquoi les pages restaient fixes : ligne `#live-masked` ajoutée
  (textes de l'UX, « Précisions 0.4.31 »), cachée dès que l'auteur garde la donnée. Si la cause est une image
  floutée, une autre ligne (`#live-blurred`) le dit, sans invitation à « Garder » ; la cause n'est pas envoyée. `e2e/html-vivant-masque.e2e.cjs`
  le fige ; le fichier de code de sa page B est maintenant chargé comme module.
- Défilement de la page : `steps.html_meta.scroll = { x, y }` (entiers, pixels CSS, format convenu avec le dev
  principal), écrit seulement si la page n'était pas en haut à gauche. `data-fd-scroll` (zones internes) inchangé.
  Test `e2e/html-defilement-page.e2e.cjs`, part 3 de la CI. Le lecteur ne s'en sert pas encore (lot du dev
  principal).
- Banc `e2e/banc/spa-modules-vivant.cjs` : 8 contrôles verts sur 8 après le correctif du lecteur (main 944926284) ;
  ajouté à la part 1 de la CI.

## 2026-12-28 : la base accepte la hauteur de défilement d'une page capturée

- L'extension 0.4.31 envoie `html_meta.scroll` ; `html_meta_ok` refusait toute clé inconnue, donc l'étape entière. Vu avant toute
  diffusion. Accepté : `{ x, y }`, deux nombres de 0 à 9 999 999 (le maximum que l'extension écrit), rien d'autre.
- Garde demandé par le chef : `scripts/build-extension-html-meta.mjs` (voir `ci.md`).

## 2026-12-28 : hauteur de défilement d'une page capturée

- La page s'ouvre à la hauteur de la capture (`html_meta.scroll`), sans animation, dans l'éditeur, l'aperçu, la copie fixe et la
  page vivante. Plus courte que prévu : au plus bas. Élément visé hors de l'écran : amené au milieu, il l'emporte (accord UX).
- **Zone de secours d'une bulle** (sélecteur introuvable) : elle est mesurée sur l'écran capturé, donc à partir de cette hauteur.
  L'éditeur la calcule de même, même si l'auteur a fait défiler la page.
- **Téléphone** : la page change de hauteur juste après l'ouverture ; sa position est reprise tant que le visiteur n'a rien touché.
- Déclencheur à part sur `demo_versions` : `publish_demo` ne change pas. Aucune version en ligne n'est réécrite.

## 2026-12-28 : « page HTML » devient « page capturée » dans l'éditeur

- Liste de textes de l'UX (P3), appliquée telle quelle. Gardent « HTML » : les exports, les intégrations, le réglage « Captures HTML »
  et le journal des téléchargements.
- `errors.htmlMissingAny` : « Une étape n'a pas de page capturée », sans « HTML » devant « étape ».
- Ajoutés avec l'accord de l'UX : les rappels `reminder` et `reminderGuided` commencent par « Page capturée : ».
- « Générer une démo avec l'IA » : l'onglet s'appelle « Page capturée », la liste en dessous « Choisissez la page » (choix de l'UX).
- Laissés, car hors de la liste : les deux rappels `reminder` et `reminderGuided` (« Capture HTML : … »), signalés à l'UX.

## 2026-12-28 : enregistrements sans coupe, publiés avec leur durée et un index

- Suite de « vidéos coupées, fichier publié allégé ». Un enregistrement sans coupe, et sa webcam, passent par la même réécriture
  et la même relecture. Rien n'est réencodé, les images et les sons sont les mêmes.
- Mesuré sur un enregistrement fictif de 60 s (10,4 Mo) à 500 Ko/s, dans Chromium : aller à 45 s demande 0,6 s au lieu de 16 s ;
  avec la lecture jusqu'à la fin, 3,0 Mo sont servis au lieu de 10,4 Mo.
- Nom publié « -c1 », celui des vidéos importées sans coupe : la base le connaît déjà, donc aucune migration.
- La publication lit et renvoie le fichier la première fois seulement. Aucune démo en ligne n'est reprise ni signalée : l'effet
  vient à la prochaine publication.
- Écart à la relecture : le fichier part réduit à son image et son son, sans index, comme une vidéo coupée dans ce cas.
- Pas fait : vidéos importées. Lecture vérifiée dans Chromium seulement.

## Extension 0.4.32 : capture, mesure de l'image (28/12, demande du chef, faite par le dev principal)

- L'échelle d'une capture est lue sur l'image, d'après sa largeur, et non sur la densité annoncée par la page.
- Taille d'image qui ne s'explique pas : l'étape n'est pas gardée et la barre dit quoi faire (textes de l'UX). Avant, l'image était
  gardée : l'attendu du test unitaire change, il est plus strict.
- Seul, mon choix : 4 points d'écart admis sur la largeur, car Chrome arrondit la fenêtre quand la densité n'est pas entière.
- `e2e/mesure-image.e2e.cjs`, part 2 de la CI, sur la construction sans outil de débogage.
- Zones suivies de l'appui à l'image (`lib/scanWatch.ts`) : la page peut défiler ou changer pendant la capture. Une zone couvre
  toutes les places de sa donnée ; elle est donc plus grande sur une page en mouvement, et l'auteur peut la réduire à la
  vérification. Page immobile : mêmes zones qu'avant. Sans réponse de la page en 3 s, l'étape n'est pas gardée.
## 2026-12-28 : fenêtre des formations ouverte depuis le Centre

- `PathsDialog` importe sa feuille : elle n'arrivait qu'avec la page Apprenants, et la fenêtre s'affichait en bas de page, sans
  mise en forme, quand on ouvrait le Centre directement.
- Règle suivie : un composant montré par deux pages importe lui-même ses styles. Les autres pages, ouvertes directement ou
  après toutes les autres, ont les mêmes styles (une trentaine d'adresses comparées).

## 2026-12-28 : passage « nouvel utilisateur », trois corrections (D2 à D4)

- **Aide de l'éditeur après un import** : « Cliquez sur l'écran… » n'est écrit que si le clic pose une bulle. L'outil est prêt sur
  chaque étape sans bulle, même choisie dans la colonne. Après Échap, l'aide dit combien d'étapes il reste.
- **« Voir » dans Publier, sur téléphone** : l'aperçu s'ouvre à l'étape, par-dessus la fenêtre Publier, qui reste ouverte dessous
  avec ses choix (accord de l'UX).
- **Fenêtre des formations** : champ du nom de 280 px (demande de l'UX). Seul, mon choix : la fenêtre passe de 880 à 966 px, pour que
  les modules gardent leur place. Sous 900 px, une seule colonne ; les messages passent au-dessus de « Terminé ».

## 2026-12-28 : Centre de formation sur téléphone (AP-01, AP-04)

- Attestation téléchargée : c'est dit dans la zone d'état, avec le nom du fichier, et le bouton devient « Télécharger à nouveau ».
  Avant, l'écran ne changeait pas ; l'attendu du test qui le vérifiait est mis à jour selon la spec de l'UX.
- Recherche sous 600 px : « Rechercher une formation ». Le nom lu par un lecteur d'écran reste complet.

## 2026-12-28 : Centre sur téléphone (AP-02, AP-03) et purge d'un compte supprimé

- Cartes en lignes sous 600 px : la règle vaut aussi pour les modules d'une collection ou d'une section automatique. Leur état
  (« En cours », « Mot de passe », « Expiré ») passe du badge de la vignette au texte ; un module expiré n'a pas de chevron.
- Démos du Catalogue : leurs étiquettes restent affichées sous la ligne de détails.
- Purge : un test vérifie que tout bucket de l'app est dans la liste de la purge, pour qu'un bucket ajouté plus tard ne s'oublie pas.

## 2026-12-28 : petits défauts vus par un nouvel utilisateur (D5 à D9)

- Avis « images importées » : il compte les images qui restent à vérifier et part avec la dernière, vérifiée ou publiée.
- Colonne des étapes : une étape sans icône garde la place de la ligne d'icônes, pour que le nom ne passe pas sous les actions.
- Apostrophes : tous les textes de `fr.json` passent à « ’ », et un test unitaire le garde. Les attendus des tests suivent.

## 2026-12-28 : Centre sur téléphone, étiquettes et titres de section

- Étiquettes d'une démo : celles qui tiennent en entier, puis « +n » (demande de l'UX). La largeur est mesurée dans la page, et de
  nouveau quand elle change ou quand la police arrive.
- Compteur d'une section : 13 px sous 600 px, qu'il soit à côté du titre ou dessous. L'UX le demandait dessous ; une seule taille évite
  deux rendus dans la même page.

### 0.4.33 : vérification des captures, une seule capture et zones (28/12)

- Vue à une capture et rappel « Regardez aussi l'image » : spec `ext-verification-une-capture.md` appliquée. Quand
  aucune détection n'est cochée, le bandeau garde « Vérifiez qu'il s'agit bien de données fictives. » (la spec ne
  parle que de la phrase habituelle).
- Ligne de titre de l'aperçu : « nom · n détections », puis la pastille des zones masquées, comme sur une vignette.
- Zones réunies (`lib/zoneMerge.ts`) : seulement entre zones de même nature (un e-mail et un téléphone restent deux
  lignes), à 1 pixel près ; la zone réunie couvre toujours l'ensemble. Les extraits sont gardés, séparés par « · ».
- Zone agrandie : spec de l'UX (ajout du 28/12 au soir) appliquée. Pas de bouton qui devine la place de la donnée :
  poignées aux coins, Maj + flèches (4 points, 16 avec Alt), « Rétablir la zone agrandie » après une réduction.
  Choix faits seul, signalés à l'UX : au clavier, Maj + flèche fait avancer le bord opposé dans le sens de la flèche
  (chaque bord se règle, la zone ne fait que réduire ; pour agrandir, « Rétablir ») ; le texte de l'aide de l'aperçu
  qui annonce ces gestes est de moi ; une zone ne descend pas sous 8 points de côté.
- Feuilles de style : `review/une-capture.css` et `review/zones-agrandies.css` (cadre.css dépassait 600 lignes).
- Tests : `e2e/verif-une-capture.e2e.cjs` et `e2e/verif-zones-agrandies.e2e.cjs`, part 2 de la CI.

## Supprimer l'espace : nombres relus au clic (28/12)

- « Supprimer l'espace » relit ses nombres au clic, bouton occupé, puis ouvre la fenêtre : jamais de fenêtre sans l'export des leads parce
  que les nombres n'étaient pas encore arrivés.
- Lecture en échec : la phrase générale déjà en place, et « Exporter les leads (CSV) » proposé quand même, sans savoir s'il y en a (la phrase
  cite les leads). Choix fait seul, signalé au chef et à l'UX.

### 0.4.34 : une image lente ne retient plus la copie d'une page (P1-2, 28/12)

- Cause mesurée le 27/12 : une image que le serveur tarde à servir était attendue 15 s dans la page, puis redemandée
  par le service de fond, qui attendait autant (27 s en tout).
- Attente d'une image ou d'une police plafonnée à 6 s (`SLOW_ASSET_TIMEOUT_MS`) ; feuilles de style, code et données
  gardent 15 s, sans eux la copie serait fausse. Une ressource trop lente n'est plus redemandée par le service de
  fond : la copie continue sans elle (l'image garde sa place, vide). Le relais reste pour un refus du site.
- 6 s et non 5 : une image que la page charge encore est relue juste après (2 fois son temps de réponse) ; à 5 s,
  une image servie en 2,5 s était perdue.
- Test `e2e/html-image-lente.e2e.cjs` (part 3) : image retenue 40 s, page copiée en 6,7 s, copie entière.
- `e2e/html-attente-longue.e2e.cjs` : il fabriquait une copie longue avec une image retenue 12 s, qui ne retient
  plus la copie que 6 s. Décision du chef : la copie longue est maintenant fabriquée avec une feuille de style d'un
  autre site retenue 12 s (elle garde son attente de 15 s). Seuils d'essai d'origine gardés (8 s, 2,5 s), mêmes 8
  contrôles.
- Demandes de l'UX (28/12) faites dans ce lot : une image non copiée garde sa place et devient une zone neutre
  (pixel transparent, `data-fd-missing="image"`, texte de remplacement et taille gardés, règle de style ajoutée),
  dans la copie fixe comme dans la page rejouée (`lib/missingImage.ts`) ; la vérification le dit à l'auteur, sans
  bloquer (`#images-missing`). Cela vaut pour toute image non copiée, pas seulement les lentes (refus, trop lourde).
- `e2e/html.e2e.cjs` : quatre contrôles de sécurité disaient « l'image refusée n'a plus d'adresse ». Décision du
  chef (28/12) : la nouvelle forme est gardée, même exigence sous une autre forme, pour éviter l'icône d'image
  cassée. Trois conditions, vérifiées par le test : (1) le pixel est une constante unique, comparée à l'octet près ;
  (2) pour une image refusée, aucun attribut ne garde l'adresse ni un morceau de la ressource (`src`, `srcset`,
  `sizes`, `data-*`, `style`, `<source>` d'un `<picture>`) ; (3) « une seule image intégrée » compte les vraies
  images. Pour (2), `markMissing` retire aussi `srcset`, `sizes` et les attributs `data-*` porteurs d'une adresse
  (ils restaient dans la copie avant ce lot) ; cas ajouté à la page du faux serveur (`r-partout`).

## Quitter l'éditeur pendant un enregistrement : extension de r075 (29/12)

- r075 ne demandait confirmation qu'après une écriture en échec. Spec de l'UX, transmise par le chef : la confirmation native du
  navigateur couvre aussi les écritures en attente ou en route. Une modification de « toutes les étapes » s'écrit étape par étape :
  fermer l'onglet au milieu perdait les dernières. Une fois tout enregistré, rien n'est demandé.
- L'indicateur de l'en-tête suit la même règle : « Enregistrement… » du premier au dernier envoi de la série (`saveQueue.busy()`).
- Ajouter, supprimer ou déplacer une étape suit la même règle (lot suivant, demandé par le chef). Choix fait seul : la règle est posée au
  point commun à toutes les actions de l'éditeur (`run`), donc elle vaut aussi pour les bulles, les chapitres, les formulaires, les questions
  du quiz, les images importées et « Annuler ». Un champ refusé reste signalé pendant ces actions.
- « Ajouter une bulle » : le titre de la bulle prend le focus à son affichage, et non plus après une attente au-dehors. L'indicateur ajoute
  un rendu ; en développement (StrictMode), le focus posé entre deux affichages se perdait. La version construite n'était pas touchée.
- Aperçu qui ne répond pas : nouveau texte et bouton « Réessayer » de l'UX. Choix faits seul : « Vos modifications sont enregistrées. »
  manque aussi après un échec d'écriture ; après « Réessayer », le focus passe dans l'aperçu ; l'adresse attendue du lecteur va dans la
  console, pour le support. « Ouvrir dans un onglet » est retiré par l'UX : cet onglet ne recevait jamais la démo.

## Revue de l'interface, lot 1 : connexion, premier lancement, Extension (31/12)

- L1-03 et L1-05 : l'anneau et les titres équilibrés ne valent que dans `.auth-form` (`maquette-ajouts/divers.css`, la feuille que la carte
  des familles donne à cette classe). `maquette.css` est généré et n'est pas touché : les autres pages gardent l'ancien focus de lien.
- L1-03 change la règle FIELD-01 §11.4 (« lien : aucun cadre ») sur les pages de connexion. `champs-focus` y exige maintenant l'anneau de
  2 px ; ailleurs, il refuse toujours un cadre sur un lien. La spec comp-01 §11.4 est à amender par l'UX.
- L1-06 : le lien de l'invitation portait `auth-alt inv-back`, pas `auth-foot`. Corrigé dans `invite.css`, pour tous les cas de
  l'invitation. `auth-foot` ne servait plus et a été retiré.
- Mot de passe oublié : une adresse vide ou mal écrite est maintenant refusée dans la page, avec le message de Connexion. Avant, la
  demande partait au serveur.
- L1-07 : l'extension installée n'avait pas de bouton « Importer des images » ; il prend la place de « Démarrer une capture » sur
  téléphone. Le bouton et la phrase ne sont montrés qu'à une personne qui peut modifier des démos.

## Revue de l'interface, lot 3 : éditeur (31/12)

- L3-01 : le décalage du panneau Suggestions ne vaut que si le rail d'outils est à l'écran (`body:has(.ed-rail)`). Commentaires ouverts,
  le panneau passe devant leur zone, comme avant : seule la barre fermée est dégagée.
- L3-03 : deux autres textes nommaient encore la « variante A ». Ils disent maintenant « Original gardé, test terminé. » et « Les visiteurs
  verront à nouveau l’original. ». Le lecteur et les exports n'affichent aucun nom de variante.

## Revue de l'interface, lot 4 : lecteur, Analytics, Apprenants, Centre, partage (31/12)

- L4-01 : l'anneau n'est caché que si une bulle permet de continuer. Sans aucun texte de bulle, il reste la seule façon d'avancer avec
  la souris. Le voile du projecteur est caché aussi.
- L4-02 : Analytics et Apprenants avaient déjà un fondu de 24 px, posé par le code de l'app. La classe `fd-scroll-x` et son suivi
  (`packages/ui/src/scrollFade.ts`) le remplacent partout, à 32 px, et le Centre les reçoit par `packages/ui`. Un seul mécanisme, en
  JavaScript : `animation-timeline` n'existe pas dans tous les navigateurs. Analytics : seuls les onglets défilent, « Plus » reste à l'écran.
- L4-03 : une troisième clé (`kpi.pts`) avait le même défaut, corrigée aussi.
- L4-05 : l'adresse entière est dans l'infobulle du champ, et la copie au clavier la donne aussi, comme pour « Lien ».

## Revue de l'interface, lot 5 : réglages et pages légales (31/12)

- L5-03 : le test est dans `page-header.e2e.cjs` (trois pages, deux largeurs, deux thèmes). `mentions.e2e.cjs`, cité par la spec, porte sur
  les mentions « @ » des commentaires.
- « Orbe sur fond clair » reste dans une ligne de modification de l'assistant (apparence de l'orbe d'une démo) : la revue ne la cite pas.
### Revue de l'interface de l'extension, lot X1 : popup (31/12)

- Spec : `docs/ux/audit/revue-extension-2026-12-31/README.md` (branche UX), points X1-01 à X1-06, appliqués tels quels.
  La version reste 0.4.34 : ces retouches partiront dans la 0.4.35, quand toute la revue sera faite (décision du chef).
- X1-01 : `#dest-row` est placé après l'en-tête de la vue d'un mode et avant la liste des modes (la spec dit « après la
  ligne du site ») : sur l'accueil c'est la même place, et dans la vue d'un mode la destination reste sous son titre.
- X1-05 : « Pause » et « Terminer » sont masqués aussi pour la question « se déconnecter » pendant une capture.
- Contrôles : X1-01 et X1-06 dans `popup-hauteur` (relevés du banc `popup-captures`, en clair et en sombre) ; X1-02,
  X1-03, X1-04, X1-05 dans `popup` (qui passe déjà en clair et en sombre). Trois attendus de tests existants suivent
  la spec : « Espace », « 1440 px », date « 24 déc. ».

### Revue de l'interface de l'extension, lot X2 : écrans de vérification (31/12)

- En-tête en double sur trois images en sombre : défaut de prise de vue (image prise juste après un changement de
  taille de la fenêtre), pas de l'écran. Les trois images sont refaites, la prise d'image attend 0,6 s.
- X2-02 : `lib/plural.ts` (`isOne`, règle `Intl.PluralRules('fr-FR')`) remplace les 26 choix « `=== 1 ?` » entre
  singulier et pluriel de l'extension (popup, vérifications, limite d'étapes).
- X2-03 : dans une ligne flex, une espace seule entre deux éléments n'est pas affichée : le point médian a une marge
  de 6 px de chaque côté.
- X2-05 : la question et la phrase qui nomment le bouton suivent son nouveau nom (« Supprimer la capture ? »,
  « utilisez « Supprimer la capture » »). Nature en sous-titre : « Vidéo » sous le titre de la vidéo ; pour les
  captures, la ligne « démo · n captures » existante ; pour une page, le choix « Type » juste dessous (rien d'ajouté).
  « Vérifier les étapes » et « Vérifier les pages » (ajout à une démo, décision UX du 19/12) ne changent pas.
- Contrôles : X2-01 `video-revue`, X2-02 `html-image-lente` (page sans script) et `lib/plural.test.ts`, X2-03
  `verif-une-capture`, X2-04 `html-vivant-masque` (il observe déjà la case pendant le calcul), X2-05
  `francaisSeul.test.ts` et `video-revue`. Attendus de tests existants mis à jour d'après la spec.

### Revue de l'interface de l'extension, lot X3 : barre, autorisations, échecs (31/12)

- X3-01 : refus « limite d'étapes » sans rien d'envoyé, en captures d'écran : nouveau texte, bouton « Retirer des
  étapes » (mène à la liste des captures, focus sur le premier « Retirer »), envoi inactif tant qu'aucune étape n'est
  retirée. Avec une seule capture, rien n'est bloqué (elle ne se retire pas). Pour une page interactive, le texte
  change mais pas le bouton : l'écran n'a pas de liste de captures à retirer.
  Garde du serveur vérifiée par lecture : le déclencheur `enforce_step_limit` (avant insertion dans `steps`) lève
  `PLAN_LIMIT:steps_per_demo` ; l'interface n'est pas la seule garde. Aucun test pgTAP ne nomme cette limite
  (signalé au chef, hors périmètre).
- X3-02 : contour de la vignette par une variable de la barre (`--fdb-thumb-edge`), claire et sombre.
- X3-03 : la carte de réussite n'a plus que « Continuer », qui la ferme.
- Contrôles : X3-01 `envoi-refus` et `errorText.test.ts`, X3-02 `cadre`, X3-03 `guided`, X3-04 banc
  `micro-autorisation` (le test `permissions` ne passe pas par l'état « micro bloqué »).

## Revue de l'interface, retouches après l'avis de l'UX (31/12)

- Suggestions tient dans la colonne de 320 px du panneau d'outil. Sans outil ouvert, cette colonne est réservée le temps du panneau et le
  canevas se réduit : sinon, le panneau l'aurait couvert.
- « Orbe » disparaît de tous les textes (choix de l'UX) : « Bouton flottant » pour la forme du lecteur audio, « Place du lecteur audio »,
  « Assistant sur fond clair ». Avant de republier, la place du lecteur audio a maintenant sa propre ligne : elle partageait celle de l'apparence.
- Garde : `vocabulaire-orbe.test.ts` lit tous les textes, `a11y.e2e.cjs` lit chaque page relevée, noms accessibles compris.

## Passage à 2027 : dates (01/01)

- « 1er » partout : versions publiées, historique, fenêtre Publier, accès à la démo, webhooks, barre de la démo, présentations, champ de date,
  Centre, page publique et lien expiré du lecteur, variable « date du jour ». Une démo déjà publiée prend la règle à sa prochaine lecture.
- Laissé tel quel, à trancher par l'UX : la barre d'une démo dit « Publiée le 24 nov. » sans l'année, même pour une date de l'an passé, alors que
  la fenêtre Partager l'ajoute.

### Extension : dates courtes (1er janvier 2027)

- Les dates de l'extension passent par `lib/dates.ts`, qui s'appuie sur la fonction commune de l'app
  (`formatDateWith`) : « 1er » le premier du mois ; l'année omise seulement si c'est l'année en cours (règle de
  `docs/ux/microcopy.md`) ; heure « 09:05 », toujours sur deux chiffres.
- Décision du chef (01/01) : le titre par défaut d'une capture de page, « Capture du 1er janv. 2027 », garde
  toujours l'année. C'est un nom enregistré, relu plus tard, pas une date affichée par rapport à aujourd'hui.
- `e2e/envoi-navigateur-ferme.e2e.cjs` refusait « 1er » dans son motif (rouge un 1er du mois) : il l'accepte.
  `popup-hauteur` attend l'année tant que la date fixe de son banc (24 déc. 2026) n'est pas de l'année en cours.

## Heure et année (arbitrages de l'UX du 01/01, microcopy.md)

- Une seule règle de date courte : `formatShortDate` (`packages/core`), que `formatDate(iso)` et `formatDateTime(iso)` appliquent dans l'app, et
  le Centre et la page publique dans le lecteur. L'année disparaît donc aussi des listes qui l'écrivaient toujours, pour une date de l'année en
  cours : clés d'accès, liens, fiche d'un apprenant, infobulles de date.
- Exception de l'UX : la Console écrit toujours l'année (`formatRecordDate`), ses dates sont recopiées dans des rapports. L'aperçu d'une
  annonce suit la règle commune : il montre ce que les membres liront.
- Heure « 14:32 » partout, avec `formatTime`.
- Dates longues (« 31 janvier 2027 ») : inchangées, l'arbitrage porte sur les dates courtes. Le champ de date garde l'année : c'est une saisie.
- Garde : `date-commune.test.ts` refuse une date courte écrite à la main et une heure en « 14 h 32 ».

## Lot PA : nouveau venu, éditer puis publier (02/01/2027)

- **Aide du guide :** son bouton, visible après Échap, dit aussi « Ajouter une bulle » (il disait « Ajouter un hotspot »).
  Il remet l'outil de placement ; celui du panneau pose la bulle tout de suite.
- **Panneau de l'étape :** il s'ouvre à chaque étape sans bulle du guide, même si un autre panneau était ouvert, sauf
  pendant un masquage.
- **Titre à l'import :** gardé après un rechargement, comme les autres réponses. Entrée dans ce champ ne fait rien,
  car l'écran n'a pas de bouton « Continuer ».
- **Page du quiz :** tout le bloc de validation dit « démo » (demande de l'UX), y compris « Réponse obligatoire pour
  terminer la démo » du mode Sondage, que sa liste ne citait pas.
### Extension 0.4.36 : revue des parcours, lot PX (2 janvier 2027)

- Spec : `docs/ux/audit/parcours-2027-01/README.md` (branche UX), PX-01 et PX-02. La version regroupe aussi les
  corrections de dates et du bandeau furtif après une déconnexion, déjà sur main.
- PX-01 : à l'envoi des captures, le bouton est occupé (`aria-busy`), plus désactivé ; il garde sa couleur, montre
  une roue et dit « Préparation de l'envoi… » puis « Envoi n sur N… ». Un second clic pendant l'envoi est ignoré.
  La classe de la roue s'appelle `rv-send-spin` (et non `send-spin`, déjà définie par la vérification d'une page : une
  classe appartient à un seul fichier).
- PX-02 : « Pas de compte ? Créer un compte » sur le premier popup (formulaire replié). Le lien fait 24 px de haut :
  le contrôle des cibles du popup le refusait à 16 px.
- Tests, rouges avant la correction : PX-01 dans `capture`, PX-02 dans `popup` (clair et sombre).

### Extension 0.4.37 : envoi refusé par la base pour sa forme (E12, 2 janvier 2027)

- Cause de « L'envoi a échoué… réessayez dans un instant », à chaque essai : la base vérifie la forme de chaque
  ligne, et refusait ce que l'extension lui écrivait dans deux cas. Prouvé sur une base locale avec les fonctions
  des migrations.
  1. Pages du site « non ajoutées » (décochées, introuvables, délai dépassé) : l'extension écrit leur liste dans
     `demos.sandbox.skipped` ; `sandbox_ok` ne connaît pas cette clé et refuse la démo. Tout Sandbox envoyé avec au
     moins une page non ajoutée échouait.
  2. Liens relevés (`steps.html_meta.links`) : un lien e-mail (écrit `mailto:`), une adresse de plus de
     2 000 caractères ou un sélecteur de plus de 500 font refuser l'étape par `html_meta_ok`.
- Correction côté extension (`lib/htmlSendContract.ts`) : si la base refuse la démo pour `demos_sandbox_check`, elle
  est renvoyée sans la liste (les pages partent ; seul le rappel des pages manquantes n'est pas dans le plan). Une
  adresse ou un sélecteur trop longs ne sont plus écrits ; titre et adresse de `html_meta` sont coupés aux limites
  de la base. Les liens e-mail partent toujours (le plan de l'éditeur les compte parmi les liens ignorés) ; si la
  base refuse l'étape, elle est renvoyée sans eux.
- Décision prise seul : ne pas retirer `skipped` de l'envoi. L'éditeur le lit (plan du Sandbox) ; dès qu'une migration
  l'accepte, la liste arrive sans nouvelle version de l'extension.
- Reste côté serveur (hors périmètre, signalé au chef) : migration pour que `sandbox_ok` accepte `skipped` et
  `html_meta_ok` un lien `mailto:` ; le
  faux Supabase et le garde `build-extension-html-meta` ne jouent pas ces refus de forme (valeurs, clés du Sandbox).
- Non vérifié ici : la fonction `html-ingest` réelle sur des pages de 7 Mo (temps de calcul, mémoire). Le test local
  envoie une page de 3 Mo au faux serveur, qui ne nettoie rien.
- Test rouge avant la correction : `e2e/envoi-forme-base.e2e.cjs` (même message d'échec que sur le vrai site).

### Extension 0.4.37 : lot E, phase 1 (E8, E9, E13, E14, 2 janvier 2027)

- Spec et maquette : `docs/ux/specs/ext-lot-e/` (copiées de la branche UX, commit b890ba29a).
- E8 : plus de trait dans la barre de capture ; Pause (ou « Reprendre ») est à 16 px de ce qui précède, rien ne
  rétrécit sous son texte sauf la puce. `barre-etroite` vérifie 8 px entre voisins et 16 px avant Pause.
- E9 : squelette écrit dans `html-review/index.html`, retiré quand la page est dessinée. Le titre et sa phrase sont
  écrits dans le HTML (demande de la spec), le script les remplace ensuite par les textes de la table.
- E13 et E14 : un module commun, `lib/sendFeedback.ts` et sa feuille, pour les trois pages de vérification.
- Décisions prises seul, à confirmer par l'UX à la recette :
  - Le message d'échec n'est pas coupé à 2 lignes : un refus long (droits retirés, avec « Demandez l'accès… ») passe
    sur 3 lignes plutôt que d'être tronqué.
  - Captures d'écran : le message est entre « Annuler » et le bouton d'envoi (juste à gauche du bouton).
  - Vidéo : pas de seconde jauge, la barre montre déjà « Envoi… 40 % ». Cette page reçoit le message près du bouton
    et la durée minimale de 800 ms, pas « Réessayer » ni « Envoyé » (son bouton ne changeait pas de texte).
  - « Vous êtes reconnecté. » et « La démo sera créée dans… » restent en haut : ce ne sont pas des échecs d'envoi.
  - Squelette : seulement sur la vérification d'une copie HTML. Mesure du premier affichage des deux autres pages
    dans le compte rendu.
- Tests qui lisaient le bandeau du haut après un échec d'envoi (`#error`, `#alert`) : ils lisent maintenant
  `#send-err`, l'endroit voulu par la spec. Aucun contrôle retiré ni assoupli.
- Nouveau test : `e2e/envoi-retour-visuel.e2e.cjs` (CI, part 2).

## Lot PA : nouveau venu, éditer puis publier (02/01/2027)

- **Aide du guide :** son bouton, visible après Échap, dit aussi « Ajouter une bulle » (il disait « Ajouter un hotspot »).
  Il remet l'outil de placement ; celui du panneau pose la bulle tout de suite.
- **Panneau de l'étape :** il s'ouvre à chaque étape sans bulle du guide, même si un autre panneau était ouvert, sauf
  pendant un masquage.
- **Titre à l'import :** gardé après un rechargement, comme les autres réponses. Entrée dans ce champ ne fait rien,
  car l'écran n'a pas de bouton « Continuer ».
- **Page du quiz :** tout le bloc de validation dit « démo » (demande de l'UX), y compris « Réponse obligatoire pour
  terminer la démo » du mode Sondage, que sa liste ne citait pas.
