# D20 : la première démo d'un espace, réservée au domaine e-mail de la personne

Décision du propriétaire du 12/12 (D20, `docs/DECISIONS.md`) : la **première démo** publiée d'un espace est d'office en accès **« Par domaine e-mail »**, au lieu de « Toute personne avec le lien », et on peut la rendre publique en un clic. Source : audit `audit-premiere-demo-2026-12-10.md`, P3-2. Mode d'accès existant : L11 et L39, `access.mode.domain`.

**Français seulement** (D5 révisée). Données fictives.

## 1. Quand la règle s'applique

- **Démo concernée** : à sa création, une démo est « première démo » si l'espace n'a **aucune démo publiée**, ni maintenant ni avant (une démo dépubliée compte comme déjà publiée).
- **Effet** : cette démo naît avec l'accès « Par domaine e-mail » déjà réglé (§2). Partager › Accès l'affiche donc dès le départ, et la personne peut le changer avant de publier.
- **Si la personne a déjà choisi un accès** dans Partager › Accès, son choix est gardé : la règle ne s'applique qu'à la valeur par défaut.
- **Démos suivantes** : le défaut actuel ne change pas.

## 2. D'où vient le domaine

- **Source** : le domaine de l'adresse e-mail de la personne qui crée la démo. Par exemple `camille@ml-exemple.fr` donne `ml-exemple.fr`.
- **Un seul domaine** au départ. On en ajoute d'autres dans Partager › Accès › « Domaines autorisés » (réglage par démo existant). La liste des domaines autorisés pour la capture HTML est un autre réglage : elle ne sert pas ici.
- **Messagerie grand public** (gmail.com, orange.fr…, la liste déjà utilisée par « Les messageries grand public ne sont pas acceptées. ») : ce mode est refusé. La démo garde alors l'accès public actuel, avec les deux vérifications de la fenêtre de publication. Voir le §3, cas B.

## 3. Fenêtre de publication de la première démo

### Cas A : accès par domaine (cas normal)

| Élément | Contenu |
|---|---|
| Titre | « Publier pour les adresses @ml-exemple.fr ? » Plusieurs domaines : « Publier pour vos domaines e-mail ? » |
| Encart de tête | « Première publication · 3 étapes seront mises en ligne. » (existant) |
| Explication | « Seules les personnes qui confirment une adresse en @ml-exemple.fr pourront voir la démo : elles reçoivent un lien par e-mail. L’aperçu de l’éditeur reste ouvert aux membres de l’espace. » Vérifié par le dev le 12/12 : sur le lien publié, un membre connecté passe la **même porte** que tout le monde (lecteur sur une autre origine, pas de test « membre » dans `demo_gate`) ; seul l’aperçu de l’éditeur n’y est pas soumis. |
| À compléter | Résultat de « Vérifier », comme aujourd'hui (non bloquant) |
| Cases de confirmation | **Aucune** : la démo ne sort pas du domaine. C'est le « publiable en un clic » de D20. |
| Lien secondaire | « Rendre publique » : la fenêtre bascule sur la version publique actuelle (cas B). L'accès de la démo ne change qu'au moment où l'on publie. |
| Lien d'information | « Autres réglages d’accès » ouvre Partager › Accès. |
| Pied | « Annuler » puis **« Publier pour @ml-exemple.fr »** (« Publier pour vos domaines » s'il y en a plusieurs). Focus sur le bouton principal, comme la fenêtre de publication actuelle. |

**Pourquoi un titre qui nomme le domaine** plutôt que « Publier pour votre réseau ? », proposé par le chef : « réseau » peut se lire « tout le réseau des Missions Locales ». Le domaine écrit en toutes lettres dit exactement qui verra la démo.

### Cas B : accès public

C'est le cas d'une messagerie grand public, ou de « Rendre publique ».
- **Fenêtre actuelle sans changement** : « Publier en accès public ? », les deux cases de confirmation, « Publier en public ».
- **Si l'on vient de « Rendre publique »** : un lien « Revenir à l’accès @ml-exemple.fr » ramène au cas A.
- **Messagerie grand public**, une ligne d'information en tête : « Votre adresse est une messagerie grand public : la démo ne peut pas être réservée à un domaine. Ajoutez le domaine de votre structure dans Partager › Accès, ou publiez en accès public. »

### Après la publication (cas A)

- **Toast** : « Démo publiée pour les adresses @ml-exemple.fr. »
- **Partager › Lien** affiche l'adresse comme aujourd'hui, avec la mention d'accès existante « Par domaine e-mail ».

## 4. Textes (FR)

| Clé (proposée) | Texte |
|---|---|
| `publish.domainTitle` | Publier pour les adresses @{{domain}} ? |
| `publish.domainTitleMany` | Publier pour vos domaines e-mail ? |
| `publish.domainBody` | Seules les personnes qui confirment une adresse en @{{domain}} pourront voir la démo : elles reçoivent un lien par e-mail. L’aperçu de l’éditeur reste ouvert aux membres de l’espace. |
| `publish.domainBodyMany` | Seules les personnes qui confirment une adresse de vos domaines ({{domains}}) pourront voir la démo : elles reçoivent un lien par e-mail. L’aperçu de l’éditeur reste ouvert aux membres de l’espace. |
| `publish.domainCta` | Publier pour @{{domain}} |
| `publish.domainCtaMany` | Publier pour vos domaines |
| `publish.makePublic` | Rendre publique |
| `publish.backToDomain` | Revenir à l’accès @{{domain}} |
| `publish.otherAccess` | Autres réglages d’accès |
| `publish.publicMailbox` | Votre adresse est une messagerie grand public : la démo ne peut pas être réservée à un domaine. Ajoutez le domaine de votre structure dans Partager › Accès, ou publiez en accès public. |
| `publish.doneDomain` | Démo publiée pour les adresses @{{domain}}. |

`{{domains}}` : la liste des domaines, séparés par « , » et « et » (`Intl.ListFormat` fr).

## 5. Check-list de recette

Faux Supabase, nouvel espace sans démo publiée. Clair et sombre, 1 440 px. À 390 px, seule la fenêtre de publication est concernée : elle s'ouvre depuis Partager, l'éditeur n'étant pas utilisable sur téléphone.

- [ ] **Adresse en ml-exemple.fr** :
  - la première démo naît en « Par domaine e-mail · ml-exemple.fr » (visible dans Partager › Accès) ;
  - la fenêtre est « Publier pour les adresses @ml-exemple.fr ? », sans case, avec le bouton « Publier pour @ml-exemple.fr » ;
  - publication en un clic, puis le toast.
- [ ] **« Rendre publique »** : on passe à la fenêtre publique avec ses deux cases, et « Revenir à l’accès @ml-exemple.fr » ramène. Publier en public met l'accès sur « Toute personne avec le lien ».
- [ ] **Adresse grand public** (camille@gmail.com) : la démo reste en public, la fenêtre publique s'affiche avec la ligne d'information.
- [ ] **Deux domaines** ajoutés dans Partager › Accès avant de publier : titre, texte et bouton au pluriel, avec « ml-exemple.fr et ml-voisine.fr ».
- [ ] **Deuxième démo** : défaut actuel, pas de règle D20.
- [ ] **Accès changé avant de publier** : la fenêtre suit le choix de la personne.
- [ ] **Visiteur hors domaine** : la porte « Par domaine e-mail » du lecteur, telle qu'elle existe. Un membre de l'espace connecté passe la même porte (adresse d'un domaine autorisé) ; l'aperçu de l'éditeur, lui, s'ouvre sans porte.
- [ ] axe vert sur la fenêtre, dans ses deux cas.
