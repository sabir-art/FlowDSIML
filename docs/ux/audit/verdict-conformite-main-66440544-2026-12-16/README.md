# Verdict de conformité sur main 66440544 (16/12)

Demande du chef : statuer, écran par écran, sur les fiches restées ouvertes ou au statut « fait » dans l'onglet « Suivi détaillé », et sur 4 lots encore marqués « ensuite ».

**Preuves**
- **CI de main sur 66440544** : run CI 2558 (49843713105), entièrement verte, avec les 8 parts « Accessibilité et e2e de l'app », l'e2e de publication et l'e2e de l'extension (run Extension 14).
- **Relances locales** sur ce commit (faux Supabase, données fictives) : voir `e2e-local.txt`.
  - Plusieurs échecs locaux viennent de l'environnement : lecteur absent sur :5174 au premier passage, délais dépassés sous charge. Relancés seuls, media et variables passent ; espacements, infobulles et prise-en-main sont verts en CI.
- **Contrôles faits pour ce verdict** :
  - captures de l'éditeur à 390 px et des panneaux vides ;
  - mesures des couleurs des colonnes ;
  - contrôle 5 de NUM-01 passé sur les 57 pages de l'app (`num01-57-pages.txt`) ;
  - lecture du code.

## 1. Fiches

| Code | Verdict | Preuve et écart |
|---|---|---|
| NAV-04 | **Conforme** | barre-laterale-rail 37 ok. Logo à 16,16, « Replier » à 208,30, sur une ligne. Le rail ne se déplie ni au survol ni au focus, et « Déplier » remplace le symbole. Le logo mène à Démos, au clic comme avec Entrée. |
| ONB-PANEL | **Conforme** | prise-en-main.e2e est vert en CI 2558. onb-02 passe à 152 ok en local. |
| COL-01 | **Conforme** | Mesure à 1440. Clair : barre principale #F7F7F8, colonne Paramètres #FFFFFF, comme le contenu. Sombre : barre #101317, colonne #15191F, comme le contenu. Seule la barre principale est teintée. |
| COL-02 | **Conforme** | colonne-poignee 84 ok, colonne-dossiers 32 ok. |
| PAGE-01 | **Conforme** | page-header 46 ok, navigation 270 ok. Les finitions non bloquantes (pastille du Backlog, Console en 2 × 2 sur mobile) n'ont pas été revues ici. |
| ALIGN-01 | **Conforme** | Contrôle ALIGN-01 d'espacements.e2e vert en CI 2558, à 1440 et à 390. Le passage local a été interrompu par un délai dépassé, ce n'est pas un écart. |
| SPLIT-01 | **Conforme** | separation 25 ok : pas de chevauchement, pas de débordement, tableaux de toutes les pages. |
| NUM-01, contrôle 5 étendu ? | **Non dans l'e2e ; 1 écart P3** | Le contrôle 5 (nombres insécables) ne tourne que sur la page Webhook ; seul le contrôle 2 parcourt les autres pages. Je l'ai passé sur les 57 pages de l'app : 1 écart, sur la page légale Accessibilité (« sur 9 », « (0 %) » avec une espace ordinaire). À corriger, et à étendre le contrôle 5 à APP_PAGES comme le contrôle 2. |
| RET-2411 | **Conforme** | Tous les points ont été recettés en ligne (voir la fiche) ; rien d'ouvert. |
| RET-2411B | **Conforme** | Idem, avec les deux écarts acceptés notés dans la fiche. |
| MEDIA-01 | **Conforme, suite faite, 1 écart P3** | Page `/media` : media-page 26 ok. Fenêtre de sélection : media 30 ok, sur Design (logo, fond, police), Marque, Centre et images ajoutées. Écart : « Remplacer la capture… » (menu d'étape) ouvre directement le choix de fichier, sans « Choisir dans la médiathèque » (spec retours-client-2411 §3.1). |
| VAR-REPLI | **Conforme** | `packages/core/src/variables.ts` (resolve) : valeur, puis repli de la pastille, puis défaut de l'espace, puis disparition. variables 28 ok. |
| EXT-02 | **Conforme** | §1 popup B, §5 cadre et §8 nouvelles étapes sont livrés (RET-2411B). §2, cadres autorisés côté serveur : bandeau « Démo envoyée. 1 élément gardé a été retiré par le serveur. » avec la raison par élément (`verifyStrings.ts`), couvert par html-verification.e2e (job Extension vert). |
| LOT3-01 | **Non conforme : 2 écarts P2** | Voir le §2. |

## 2. LOT3-01 en détail

- **« Depuis une autre démo » : conforme.** Fenêtre de 720 px, liste des démos à gauche, pied avec le compte et les actions (`lot3-depuis-une-autre-demo.png`).
- **Commentaires : conformes.** Panneau du bas : commentaires-dock 40 ok, comments 26 ok.
- **PanelEmpty (P1-4) : écart P2.**
  - Aucun composant `PanelEmpty` dans packages/ui.
  - Une étape sans bouton n'affiche que l'interrupteur « Afficher le bouton », sur un grand vide (`lot3-panneau-bouton-vide.png`), soit exactement le défaut que P1-4 devait corriger.
  - « Points d'intérêt » vide n'affiche que « Ajouter un hotspot », un mot à remplacer par « point d'intérêt » (`lot3-panneau-points-vide.png`).
  - À faire : spec editeur-densite-p1.md §4, textes compris.
  - Le panneau Voix off, refait depuis (sources IA, Micro, Fichier), n'en a plus besoin.
- **Mobile à 390 px : écart P2.** L'app affiche l'avis plein écran sans la barre de la maquette edition-*-390 (retour « Démos », titre de la démo, « Partager ») ; l'avis doit être un encart sous cette barre (`lot3-editeur-390.png`). Les actions (Publier, Voir la démo, Partager) et les commentaires sont bien là.
- **« Améliorer avec l'IA » : clos par décision.**
  - Le bouton d'en-tête et sa fenêtre n'existent pas sur main : la clé `editor.improveAi` est inutilisée.
  - L'Assistant (AGENT-01, outil du rail), avec le bloc AiWrite / AiSpellAll de l'accueil (A3d, 15/12), le remplace.
  - La feuille de route L47 (« En ligne : Améliorer avec l'IA ») est à corriger.

## 3. Lots marqués « ensuite »

| Lot | Verdict | Preuve |
|---|---|---|
| L42 Assistant à la place des outils de droite | **Livré, conforme** | « Assistant » est un outil du rail. Il s'ouvre dans le panneau de 320 px, à la place des autres outils, avec le même en-tête (e2e agent-* verts en CI). |
| L43 Navigation et Paramètres aérés | **Livré, conforme** | Précision : COL-01 (22/11) a remplacé « colonnes de gauche en gris », et seule la barre principale est teintée. Élément actif pâle, groupes espacés, fil d'Ariane fixe, « Domaine » retiré. navigation 270 ok, l48a-navigation 46 ok, page-header 46 ok. |
| L44 Icônes Lucide harmonisées | **Livré, conforme** | 260 imports, tous lucide-react, aucune autre bibliothèque. Les seuls SVG maison sont l'icône panneau (ICON-01), le logo Google du bouton de connexion et les graphiques. infobulles : 0 bouton à icône sans nom sur 1 742 (122 pages). |
| L49 Refonte de A à Z | **Livré sauf le lot 3** | Lots 1, 2 et 4 à 8, et les transverses (COMP-01, RADIUS-01, FIELD-01, MODAL-01, EMPTY-01), sont recettés. Le lot 3 Éditeur garde les 2 écarts de LOT3-01 (PanelEmpty, mobile). Le lot reste « en cours » jusqu'à ces 2 points. |

## Contre-recette 02a9b827 (16/12) — OK

Commits b9574fd7..02a9b827 sur claude/dev-mvp. Captures dans `contre-recette-02a9b827/`.

- **P2 PanelEmpty (c9d805ab) : conforme.** panneau-vide 30 ok en clair et 30 ok en sombre.
  - Panneau « Bouton d'action » vide : pastille de 48 px avec l'icône, « Aucun bouton sur cette étape », phrase, bouton principal « Ajouter un bouton ».
  - Panneau « Points d'intérêt » vide : « Aucun point d'intérêt », « Ajouter un point ».
  - Une étape qui a déjà un bouton affiche ses réglages, sans état vide.
- **P2 éditeur à 390 px (f278ed6f) : conforme.** editeur-390 40 ok en clair et 40 ok en sombre.
  - Barre avec le retour, « Démo CRM » et « Partager ».
  - L'avis est un encart, suivi de « Publier » et « Voir la démo ». Partager n'est pas répété.
  - Commentaires dessous.
- **P3 NUM-01 (b9574fd7) : conforme.** separation 82 ok, contrôle 5 sur toutes les pages, dont « Nombres insécables · Accessibilité (page légale) ».
- **P3 MEDIA-01 (9aeb6c13) : conforme.** « Remplacer la capture… » ouvre le panneau Image et la fenêtre « Choisir une image », avec le sous-titre « Capture de l’étape « Écran 2 » ».

### Décisions du dev, tranchées
1. L'interrupteur reste pour masquer un bouton déjà réglé : **OK**. On masque sans perdre le libellé ni la cible ; l'état vide ne vaut que pour une étape sans bouton.
2. « Ajouter un bouton » reste en secondaire sur la dernière étape, sous « Ajouter une pop-up de fin » : **OK**.
3. Pas d'état vide pour l'écran de texte ni pour le Flou : **OK**. Le Flou a déjà sa consigne « Tracez un rectangle sur la capture », qui joue ce rôle (EMPTY-01, sorte 3 compacte). La ligne Flou de la spec P1-4 §4 est retirée.
4. Retour de 44 px au lieu de 32 px à 390 px : **OK**, cible tactile.
5. L'avis garde son titre h2 : **OK**, il garde la structure des titres de la page.

### Points restants
- **P3** : dans le panneau « Bouton d'action » vide, la phrase est coupée par « … » au bout de deux lignes (« … vers une page ou l’étape… »). Le texte devient « Envoyez le visiteur vers une page ou vers l’étape suivante. », qui tient en deux lignes dans 320 px. Pas de coupure par « … » dans un état vide.
- **P3, signalé par le dev** : au survol du champ « Libellé », la puce « Variable » descend à 4,41:1. Il faut 4,5:1 au moins pour son texte : garder la couleur de la puce au survol, ou ne pas changer le fond du champ sous la puce.
