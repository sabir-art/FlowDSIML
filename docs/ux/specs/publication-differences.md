# Publication · résumé des différences avec la version en ligne

Maquette : `docs/ux/maquettes/refonte/publication-differences/differences.html`. Captures : `differences-clair.png`, `differences-sombre.png`. Données fictives.

Ce document règle la dette de la spec `agent-01-confirmations.md` (ligne « Publier »). Le résumé s'affiche dans le **dialogue de publication de l'éditeur**, qu'il soit ouvert par la personne ou par l'agent. L'agent lit les mêmes données avec `get_publish_diff`.

## 1. Place et dessin

- **Premier bloc** du dialogue, avant « À compléter » : on dit d'abord ce qui change, puis ce qu'il faut vérifier.
- Encart bordé, fond surface, icône `file-diff` 16 px atténuée, titre en gras.
- Deux lignes :
  - une ligne de résumé : le total, puis la date de la version en ligne ;
  - le lien « Voir le détail » (`chevron-right`), **replié par défaut**, `aria-expanded`. Ouvert, il devient « Masquer le détail » (`chevron-down`).
- Le détail est une liste. Chaque ligne a une icône de 20 px dans une tuile teintée, puis un texte :
  - ajouté : `plus`, succès ;
  - modifié : `pencil`, info ;
  - déplacé : `arrow-up-down`, neutre ;
  - supprimé : `minus`, danger.
  La couleur n'est jamais seule : le texte dit toujours « ajoutée », « modifiée », etc.
- **5 lignes au plus**, puis « et {n} autre(s) : … » en atténué, qui cite la première ligne masquée quand il n'en reste qu'une.

## 2. Ce que le résumé compte

On compare la démo à sa **version publiée** (même source que « Versions publiées »). Les catégories s'affichent dans cet ordre, une ligne par catégorie non vide :

| Catégorie | Texte de la ligne (FR) | Cible |
| --- | --- | --- |
| Étapes ajoutées | « {n} étape(s) ajoutée(s) » | « Étape 4 « Exporter » » si 1, sinon rien |
| Étapes supprimées | « {n} étape(s) supprimée(s) » | idem, avec l'ancien titre |
| Étapes déplacées | « {n} étape(s) déplacée(s) » | — |
| Bulles | « {n} bulle(s) modifiée(s) » (texte, place ou action) | « Étapes 1 et 3 », « Étapes 1, 3 et 5 », ou « 6 étapes » au-delà de 3 |
| Titres d'étape | « {n} titre(s) d’étape modifié(s) » | idem |
| Textes d'étape (corps d'une étape Texte) | « {n} texte(s) d’étape modifié(s) » | idem |
| Chapitres | « {n} chapitre(s) ajouté(s) / modifié(s) / supprimé(s) » | — |
| Zones floutées | « {n} zone(s) floutée(s) ajoutée(s) / retirée(s) » | — |
| Quiz | « Quiz : {n} question(s) ajoutée(s) / modifiée(s) / supprimée(s) » | — |
| Formulaire | « Formulaire modifié » | — |
| Voix off | « Voix off de {n} étape(s) » (script ou audio changé) | — |
| Thème | « Thème : couleur principale, arrondi des bulles » (les réglages changés, séparés par des virgules). Libellés : couleur principale, couleur des repères, fond, couleur du texte, police, arrondi des bulles, arrondi des boutons, logo et marque, barre de progression, cadre du navigateur | — |
| Réglages du lecteur | « Lecteur : sous-titres, orbe ». Libellés : sous-titres, lecteur audio, orbe | — |

**Le total** du résumé est la somme des éléments comptés : 2 bulles et 1 titre font « 3 modifications ». Le thème et les réglages comptent pour 1 chacun.

**N'apparaissent pas** :
- l'accès, le mot de passe, les liens et les domaines, qui s'appliquent déjà sans publier ;
- les commentaires internes et les notes d'étape, jamais publiés ;
- l'historique.

## 3. Cas particuliers

| Cas | Titre de l'encart | Ligne | Lien |
| --- | --- | --- | --- |
| Modifications | « Depuis la version en ligne » | « {n} modification(s) · publiée le 3 déc. 2026 » | « Voir le détail » |
| Première publication | « Première publication » | « {n} étape(s) seront mises en ligne. » | aucun |
| Aucune modification | « Aucune modification » | « Rien n’a changé depuis la publication du 3 déc. 2026. Publier de nouveau ne change rien pour les personnes qui ont le lien. » | aucun |
| Comparaison impossible (erreur de lecture) | « Depuis la version en ligne » | « La comparaison n’a pas pu être faite. Vous pouvez publier quand même. » en atténué | aucun |

- Le bouton de publication ne change pas, même sans modification : la personne peut republier.
- La date suit la règle d'affichage habituelle : « aujourd’hui à 10 h 42 », « hier », puis « 3 déc. 2026 ».
- Pendant le calcul, la ligne affiche « Comparaison avec la version en ligne… », sans animation si le mouvement est réduit. Le reste du dialogue est déjà utilisable.

## 4. Accessibilité

- L'encart est une `region` nommée par son titre.
- Le lien « Voir le détail » porte `aria-expanded` et `aria-controls`.
- Le total est lu une fois. Les icônes sont décoratives (`aria-hidden`).

## 5. Textes EN (britannique)

« Since the live version » · « {n} change(s) · published on 3 Dec 2026 » · « Show details » / « Hide details » · « {n} step(s) added / deleted / moved » · « {n} hotspot(s) changed » · « {n} step title(s) changed » · « {n} step text(s) changed » · « {n} chapter(s) added / changed / deleted » · « {n} blur area(s) added / removed » · « Quiz: {n} question(s) added / changed / deleted » · « Form changed » · « Voice-over for {n} step(s) » · « Theme: main colour, hotspot corner radius » · « Player: subtitles, orb » · « and {n} more » · « First publication » · « {n} step(s) will go live. » · « No changes » · « Nothing has changed since the version published on 3 Dec 2026. Publishing again changes nothing for people who have the link. » · « The comparison could not be made. You can still publish. » · « Comparing with the live version… »
