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
