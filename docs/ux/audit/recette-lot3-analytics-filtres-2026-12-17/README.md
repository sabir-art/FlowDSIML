# Recette · Lot 3, filtres d'Analytics sur Sondages et Segments (L19 §1) · 17/12

Code : `claude/dev-mvp` à a1a233fa. J'ai lancé l'e2e `analytics-filtres-sondages` en local, en clair et en sombre : 0 échec, axe sans violation. Les données sont fictives. La CI du dev tournait encore pendant la recette.

**Verdict : OK, avec 1 P2 et 3 P3.** Rien de bloquant.

## Conforme

- **La barre de filtres.** Elle est au-dessus de « Sondages et tests » : démo, source, puces, « Ajouter un filtre », période. Les chiffres suivent (40 réponses sur 7 jours au lieu de 96), et chaque carte dit sur combien de réponses elle porte.
- **L'état vide.** Il suit EMPTY-01 : « Aucune réponse avec ces filtres », avec une explication et « Retirer les filtres ». Ce bouton retire la source et les puces, et garde la démo et la période.
- **Segments.** Quand la source ne retient aucun visiteur, le message et le même bouton s'affichent (vérifiés par l'e2e ; la capture montre l'état après « Retirer les filtres »).
- **Temps réel et Alertes** n'ont pas de barre de filtres.
- **Le libellé du test A/B est validé :** « depuis le début du test ». La décision du dev est validée aussi : un onglet qui contient un test A/B n'est jamais vide sous filtre.

## P2 · Deux réglages « Démo » visibles en même temps

Quand la barre dit « Démo : Toutes les démos », l'onglet ajoute son propre menu, sans libellé, qui affiche « Démo CRM ». À l'écran, on lit deux choses contraires. Les sondages se lisent démo par démo : le menu est donc utile, mais il doit dire ce qu'il fait.
- Mettre un libellé visible à gauche du menu : « Sondages de la démo ». C'est aussi son nom pour les lecteurs d'écran.
- Mettre une ligne d'aide en atténué sous le menu : « Les sondages se lisent démo par démo. Choisissez une démo en haut pour ne plus voir ce menu. »
- Quand la barre a une démo choisie, le menu reste caché, comme aujourd'hui.

## P3

1. **« Enregistrer comme segment »** tombe seul sur une deuxième ligne, plus grand que les puces. Le placer dans la ligne des filtres, juste après « Ajouter un filtre ». Il prend le style d'un bouton discret (texte avec l'icône `bookmark-plus`), à la hauteur des puces (40 px).
2. **Test A/B quand des filtres sont actifs.** Sous « depuis le début du test », ajouter en atténué : « La période et les filtres ne s’appliquent pas à un test A/B. » Sans filtre ni période différente de celle par défaut, la ligne ne s'affiche pas.
3. **Segments.** Ajouter à l'e2e une capture du message « Aucun visiteur ne correspond… » lui-même. Je ne l'ai vu qu'en texte.

## Captures

`analytics-sondages-filtre-vide(-sombre).png`, `analytics-segments-filtre(-sombre).png`.

## Seconde passe · 18ec7cb7 (correctifs 3cc96b4d)

J'ai relancé les e2e `analytics-filtres-sondages` et `agent-suppressions-c` en clair et en sombre : 0 échec. La CI tournait encore pendant la passe.

**Verdict : OK.** Le P2 et les 3 P3 sont levés.

- **P2, levé.** Le menu a son libellé visible « Sondages de la démo » et l'aide en atténué en dessous (capture `analytics-sondages-filtre-vide-v2.png`).
- **P3 1, levé.** « Enregistrer comme segment » est devenu un bouton discret avec l'icône `bookmark-plus`. À 1440 px, il passe à la ligne parce que la ligne des filtres est pleine : c'est accepté, il reste juste sous « Ajouter un filtre ».
- **P3 2, levé.** Sur la carte A/B, la mention n'apparaît qu'avec un filtre ou une période autre que celle par défaut.
- **P3 3, levé.** La capture `analytics-segments-aucun-visiteur(-sombre).png` montre le message et « Retirer les filtres » dans la carte, sous le compteur « 0 visiteur correspond ».

## Aussi recetté : fenêtre C `delete_cta` (agent-01-confirmations §1 quinquies)

**OK.** Les éléments correspondent à la spec :
- le titre « Supprimer le bouton d’action de l’étape 1 ? » ;
- le libellé du bouton et le domaine seul (acme.example), jamais l'adresse complète ;
- la phrase « Annuler » ;
- le bouton danger « Supprimer le bouton ».

Le comportement aussi :
- le focus s'ouvre sur « Annuler » ;
- Échap donne « Annulée par vous » ;
- la ligne devient « Bouton d’action supprimé » ;
- « Tout annuler » remet le bouton.

Capture : `agent-c-bouton-action(-sombre).png`.
