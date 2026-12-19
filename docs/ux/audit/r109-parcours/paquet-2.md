# r109 · Parcours en vrai utilisateur, paquet 2 (19/12)

Code : `claude/dev-mvp` à d244bca4, faux Supabase, données fictives, Chromium.

**Parcours rejoués de bout en bout**, en clair et en sombre :
- premier lancement et création de l'espace, avec l'étape Extension ;
- éditeur HTML, guide Sandbox ;
- Centre de formation, dont l'assistant de création et le type « Catalogue de démos » ;
- page publique ;
- lecteur public : formulaire, fin et mobile.

Au total : 61 captures, 0 échec. Un seul contrôle échoue, `publish-player` (« adresse publique du lecteur ») : il dépend d'une variable de mon banc local, pas de l'app.

| # | Gravité | Écran | Constat | Décision |
| --- | --- | --- | --- | --- |
| r118 | **P1** | Lecteur public, barre du bas | Un bouton `globe` fait passer le lecteur du français à l'anglais (`Player.tsx`, `p-lang`, visible sur `player-end.png`). Cela contredit D23, et c'est l'entrée de langue vue par **tous les visiteurs**. Je l'avais manquée dans l'inventaire r105. | **Cacher** le bouton (le code reste). Le lecteur reste en français. r105 est corrigé (entrée 16). |
| r119 | P2 (à arbitrer par le chef) | Paramètres › Page publique, et Centre › Type « Catalogue de démos » | Deux fonctions font la même chose, un catalogue public des démos sans compte, **à la même adresse** `/c/acme`. La page Page publique doit même prévenir qu'elle « prend la place » du centre (`page-publique-centre-1440.png`, `centre-type.png`). On ne sait pas laquelle utiliser. | Proposé : **une seule** fonction, le Centre, avec ses deux types. Paramètres › Page publique est retiré du menu et renvoie vers Centre › Type « Catalogue de démos ». Ses réglages utiles (Démos affichées : toutes ou choisies ; pied de page ; « Créé avec TutoClick ») passent dans ce type. Comme cela retire un écran, je te le remonte avant de spécifier. |
| r120 | P3 | Centre › Type « Catalogue de démos » | Les libellés « Titre du **héros** » et « Sous-titre du **héros** » sont du jargon. « Bouton « Nous contacter » » est suivi d'un « Libellé » collé dessous. | « Titre de la page », « Phrase d’accroche ». Un groupe « Bouton de contact », avec deux champs : « Texte du bouton » et « Lien ». |
| r121 | P3 | Centre › Type de centre, et toutes les cartes de choix | La carte choisie est en rose plein (`primary-soft`), comme dans « Nouvelle démo » avant T5. | T5 partout : la carte choisie a un contour de 2 px `text` et un fond `surface`, et garde sa coche. C'est à vérifier sur toutes les cartes de choix : type de centre, type de démo, mode d'accès, style du lecteur. |
| r122 | P2 | Extension : premier lancement et page `#/extension` | Le premier lancement dit « Extension détectée » et guide l'installation, alors que la page Extension du menu dit « Bientôt disponible » (r110). Les deux se contredisent. | Confirme r110. La page Extension reprend le même texte et la même détection que l'étape 4 du premier lancement (`l48c-4-extension.png`). |

Les entrées « Formulaire de lead à la place du lien · Bientôt » et « Par domaine e-mail · Bientôt » relèvent de r113 : elles sont cachées.

## Ordre conseillé

- **P1 :** r118. Il est court, et à faire avec r105.
- **P2 :** r122, avec r110.
- **À arbitrer :** r119.
- **P3 :** r121, r120.

## Paquet suivant

- Voix off de bout en bout (IA, micro, fichier) ;
- publication et partage, avec un vrai lien de lecteur ;
- côté apprenant : inscription, progression, attestation ;
- console d'administration.

## r119 · Spec de la fusion (validée par le chef le 19/12)

On ne garde que le **Centre**, avec ses deux types (Centre de formation, Catalogue de démos). Paramètres › Page publique est retiré.

**Conditions du chef.**
1. Aucune perte de données. Un test le vérifie : on part d'une Page publique remplie, on migre, puis on vérifie chaque champ du Catalogue.
2. L'ancienne adresse `#/settings/brand/page` redirige vers `#/center`, avec le type Catalogue affiché et la section « Démos affichées » en vue.
3. L'adresse publique `/c/<espace>` ne change pas.

**Où va chaque réglage de Page publique**

| Page publique (aujourd'hui) | Centre › Catalogue (demain) |
| --- | --- |
| Page publique, interrupteur on/off | La publication du Centre (« Publier le centre », « Retirer la publication ») |
| Adresse `/c/acme` | Centre › Adresse (déjà la même) |
| Logo | Centre › Identité. On le reprend seulement si le logo du centre est vide. |
| Titre | « Titre de la page » (r120) |
| Phrase d’accueil (160 car.) | « Phrase d’accroche », avec la même limite |
| Démos affichées : toutes les publiées, ou démos choisies et leur ordre | **Nouvelle section du Catalogue** « Démos affichées », avec les deux mêmes choix et la même liste ordonnée |
| Lien de contact | « Bouton de contact » › Lien. Le texte vaut « Nous contacter » par défaut s'il était vide. |
| Afficher « Créé avec TutoClick » | Centre › Pied de page (même interrupteur, partagé par les deux types) |

**Migration, cas par cas**
- **Page publique active, aucun centre de formation publié** : le Centre passe au type Catalogue, publié, avec les réglages ci-dessus. Le visiteur voit la même page, à la même adresse.
- **Page publique active et centre de formation publié** (le centre affiché aujourd'hui à cette adresse) : le centre de formation reste en ligne. Les réglages de l'ancienne Page publique sont copiés dans le type Catalogue, non publié. Un encart d'information, en haut du Centre, le dit une fois : « Les réglages de votre ancienne page publique sont gardés dans le type « Catalogue de démos ». » Il se ferme avec « Compris ».
- **Page publique jamais activée** : rien ne change, à part la disparition de l'entrée.

**Ce qui change ailleurs**
- **Menu ⋯ d'une carte de démo.** « Afficher sur la page publique » devient « **Afficher dans le catalogue** ». Il n'est rendu que si le Centre est de type Catalogue avec « Démos choisies ». Sinon, l'entrée n'est pas rendue : ni grisée, ni « Bientôt ».
- **Paramètres › Marque.** L'entrée « Page publique » disparaît du menu. « Thème et couleurs » reste.
- **Aide et liens internes** qui pointaient vers Page publique : ils pointent vers Centre de formation.

**Recette**
- Le test de migration couvre les trois cas.
- La redirection de l'ancienne adresse marche.
- `/c/acme` affiche la même page avant et après, en clair et en sombre, à 1440 et 390 px.
- L'entrée Page publique n'apparaît plus nulle part.
