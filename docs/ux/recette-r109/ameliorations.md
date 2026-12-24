# Recette r109 — Améliorations UI/UX, classées par gain (24/12)

C'est la demande du propriétaire : « Et surtout améliorer le UI/UX ». Les améliorations viennent par petits lots, chacun livrable et vérifiable, sans refonte générale.

Le dev copie la maquette ou la spec (règle D13). Je fais la recette de chaque lot. Le chef n'intègre que ce que j'ai validé.

**Gain** : ce que l'utilisateur gagne au quotidien.
- **Fort** : un parcours fréquent devient plus court ou plus clair.
- **Moyen** : confort ou cohérence.
- **Léger** : finition.

## Vue d'ensemble, toutes zones

| Lot | Amélioration | Zones | Gain | Couvre les constats |
| --- | --- | --- | --- | --- |
| **A** | A1 · États vides engageants : une seule forme partout | 1, 4, 5 | Fort | Z1-01, Z4-02, Z5-01, Z1-10 |
| **A** | A2 · Mes démos sur téléphone : une bande de chiffres | 1 | Fort | Z1-02 |
| **A** | A3 · Point de la cible en anneau | 2, 3 | Fort | Z2-01, Z3-04 |
| **A** | A4 · Onglets qui défilent : fondu et onglet actif visible | 1, 4, 5 | Moyen | Z1-07, Z4-04, Z5-03 |
| **A** | A5 · Retours visuels communs (chargement, succès, erreur) | toutes | Fort | Z3-02, Z5-02 |
| **A** | A6 · Créer une démo en un clic de moins | 1 | Fort | — |
| B | B1 · Éditeur HTML : éléments nommés pour un humain | 2 | Fort | Z2-02, Z2-04 |
| B | B2 · Réglages étroits : libellé au-dessus du champ | 2, 4 | Moyen | Z4-01, Z2-03 |
| B | B3 · Centre de formation : sommaire collant | 4 | Moyen | Z4-06 |
| B | B4 · Analytics : graphique lisible (axe, valeur au toucher) | 1 | Moyen | Z1-08, Z1-09 |
| C | C1 · Inscription : règles du mot de passe visibles dès le focus | 1 | Moyen | Z1-04, Z1-05 |
| C | C2 · Extension : texte selon le rôle | 1 | Moyen | Z1-03 |
| C | C3 · Finitions : rythme des espacements des Paramètres, contrastes du sombre | 5 | Léger | — |
| B | B5 · En-tête de page compact à 390 px (titre et actions sur une ligne, recherche en icône) | toutes | Moyen | — |

Le lot A est spécifié ci-dessous, avec sa planche. Les lots B et C viendront après la recette du lot A.

**Planche du lot A :** [`../propositions/r109-lot-a/planche.png`](../propositions/r109-lot-a/planche.png), source `planche.html`, avec les jetons réels.

---

## A1 · États vides engageants

**Pourquoi :** c'est le premier écran de chaque nouvel utilisateur. Aujourd'hui, l'action est loin du message, et les illustrations montrent de faux noms et de fausses clés.

**Composant unique** `EmptyState`, sur toutes les pages : Mes démos, Sandbox, Apprenants, Sections du Centre, Équipe, Clés d'accès, Téléchargements, Étiquettes, Glossaire, Médiathèque.
- **Illustration :** 260 px de large, fond `--fd-color-surface-sunken`, rayon `--fd-radius-surface`. Elle contient 2 ou 3 lignes faites d'un carré de 28 × 20 et de deux barres de 8 px, en `--fd-color-border` (gris des barres). Elle n'a **aucun texte**, et porte `aria-hidden="true"`. Les icônes propres à chaque page sont permises, en `--fd-color-text-subtle`.
- **Titre :** 16 px, graisse 600, 16 px sous l'illustration.
- **Phrase :** une seule, en `--fd-color-text-muted`, 420 px au plus.
- **Actions :** l'action principale (bouton primaire), puis une secondaire au plus. Elles sont centrées, 8 px entre elles, 16 px sous la phrase. À 390 px, elles restent sur une ligne si elles tiennent, sinon elles s'empilent en pleine largeur.
- **Bouton de l'en-tête :** il reste en place, et ouvre la même action.

| Page | Titre | Phrase | Principale | Secondaire |
| --- | --- | --- | --- | --- |
| Mes démos | Créez votre première démo | Capturez votre logiciel avec l’extension, ou importez des écrans. | Nouvelle démo | Voir un exemple |
| Sandbox | Aucun Sandbox | Capturez quelques pages en HTML avec l’extension : leurs liens sont reliés automatiquement. | Nouveau Sandbox | — |
| Apprenants | Aucune formation pour l’instant | Une formation regroupe des démos à suivre dans l’ordre. Créez-en une pour suivre la progression. | Créer une formation | — |
| Centre › Sections | Aucune formation à afficher | Créez une formation pour la proposer dans le centre. | Créer une formation | — |
| Équipe (seule) | Invitez votre équipe | Chaque personne reçoit un e-mail d’invitation, avec le rôle que vous choisissez. | Inviter | — |
| Clés d’accès | Aucune clé pour l’instant | Une clé permet à un outil de l’espace de lire vos démos, leurs statistiques ou leurs leads. | Créer une clé | — |
| Téléchargements | Aucun téléchargement pour l’instant | Chaque export en PDF, HTML, SCORM ou MP4 s’affichera ici. | — | — |
| Médiathèque | (la carte d'import seule, voir Z1-10) | — | Importer… | — |

**Recette :**
- les 10 pages, à 1440 et 390 px, en clair et en sombre ;
- aucun texte lisible dans les illustrations, `aria-hidden` présent ;
- l'action de l'état vide ouvre la même fenêtre que le bouton de l'en-tête.

## A2 · Mes démos sur téléphone

Sous 768 px, les 4 tuiles deviennent une **bande de 64 px** :
- grille de 4 colonnes égales, fond `--fd-color-surface`, filet `--fd-color-border`, rayon `--fd-radius-surface` ;
- un filet vertical de 1 px entre les valeurs ;
- valeur en 18 px, graisse 700 ;
- libellé court en 12 px `--fd-color-text-subtle` : Vues, Visiteurs, Complétion, Leads ;
- pas de variations.

La bande entière est un lien vers Analytics, avec `aria-label="Statistiques des 30 derniers jours : 267 vues, 174 visiteurs, 64 % de complétion, 7 leads. Ouvrir Analytics"`. Au-dessus de 768 px, rien ne change.

**Recette :**
- à 390 px, la bande est **au-dessus** des cartes, et la première carte commence avant **360 px** du haut. Avec l'en-tête réel sur deux lignes, on mesure 349 px. Le titre de la première carte est visible sans défiler. Le critère de 300 px venait d'un en-tête d'une seule ligne, qui n'existe pas ; il est corrigé le 24/12 ;
- la bande mesure 64 px ;
- un toucher ouvre Analytics.

## A3 · Point de la cible en anneau

Le rendu est commun à l'éditeur, à l'aperçu et au lecteur (`packages/orb` ou son équivalent) :
- **Taille :** 16 px, trait de 2 px en `--fd-color-primary` (couleur de la marque de l'espace dans le lecteur), centre **transparent**.
- **Halo :** `box-shadow: 0 0 0 6px` de la même couleur, à 22 %.
- **Pulsation :** elle reste telle qu'aujourd'hui (même durée, mêmes jetons). Avec `prefers-reduced-motion`, l'anneau et le halo restent fixes.
- **Position :** inchangée, au point du clic.

**Recette :**
- le libellé sous le point se lit en entier, sur un bouton foncé et sur un bouton clair ;
- même rendu dans l'éditeur et dans le lecteur ;
- en clair et en sombre.

## A4 · Onglets qui défilent

Pour toute barre d'onglets qui défile, à toute largeur (Analytics, Apprenants, Console, Partager si besoin) :
- **Fondu :** un fondu de 24 px au bord droit, de transparent à la couleur du fond de la barre, tant qu'il reste des onglets cachés à droite. Même chose à gauche si l'on a défilé. Le fondu ne capte pas les clics.
- **Onglet actif :** à l'ouverture et à chaque changement, il est ramené dans la vue avec `scrollIntoView({ block: 'nearest', inline: 'nearest' })`, sans animation si le mouvement est réduit.

**Recette :**
- Analytics, Apprenants et Console à 390 px : le fondu est présent, et l'onglet « Leads » choisi est visible en entier.

## A5 · Retours visuels communs

Une seule règle pour toute l'app :

| Situation | Retour |
| --- | --- |
| Chargement de moins de 300 ms | Rien. |
| Chargement plus long, dans une zone | Squelette de la forme finale (barres `--fd-color-border`), pas de roue au centre d'une page vide. |
| Action sur un bouton (Enregistrer, Publier, Inviter…) | Le bouton passe en état occupé : roue `loader-circle` de 16 px à gauche, libellé « …en cours » (« Enregistrement… »), `aria-busy`, désactivé. Sa largeur ne bouge pas. |
| Succès d'une action qui ne change pas d'écran | Toast de succès, 4 s, avec « Annuler » si l'action se défait. |
| Copie (lien, code, clé) | La coche remplace l'icône de copie pendant 2 s, avec « Copié » à côté. Une seule annonce `aria-live`. Pas de toast. |
| Erreur d'un champ | Sous le champ, en mots, avec `aria-invalid`. Le focus va au premier champ en erreur. |
| Erreur d'une action | Toast d'avertissement qui reste jusqu'à fermeture, avec « Réessayer » quand c'est possible. |
| Formulaires de réglages | « Annuler » et « Enregistrer » ne s'activent qu'au premier changement (règle de Sécurité, Z5-02). |

**Recette :**
- Général, Profil, Sécurité : boutons inactifs tant que rien ne change ;
- Partager › Lien : une seule confirmation de copie ;
- Enregistrer dans Général : état occupé puis toast de succès.

## A6 · Créer une démo en un clic de moins

Dans la fenêtre « Nouvelle démo », étape 1 sur 2 (type de contenu) :
- **Double clic** sur une carte de type, ou **Entrée** sur la carte qui a le focus : le type est choisi et l'on passe à l'étape 2, sans passer par « Continuer ». « Continuer » reste là.
- **Dernier type utilisé :** il est présélectionné à la prochaine ouverture, et mémorisé par personne dans le navigateur (repli : « Démo par captures »).
- **Clavier :** les flèches haut et bas passent d'une carte à l'autre (`role="radiogroup"`, déjà en place à vérifier).

**Recette :**
- créer une démo vidéo deux fois de suite : à la seconde ouverture, « Démo vidéo » est déjà choisie ;
- Entrée mène à l'étape 2 ;
- un double clic sur « Démo HTML » mène à l'étape 2.

---

## Choix faits seule

- **A1 :** un seul composant d'état vide, pour la cohérence entre les zones. Les textes de chaque page sont fixés ici.
- **A5 :** pas de toast pour une copie. Le retour en place suffit, et un toast masquerait la barre d'actions.
- **A6 :** on mémorise le dernier type, pas un « type préféré » à régler. C'est sans réglage de plus.
