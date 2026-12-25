# Recette UX — repli de la page vivante (f01ca20f)

- **Date :** 25/12/2026.
- **Branche :** `claude/dev-mvp`, tête `f01ca20f`, avec la correction de Sakai et d’Ant Design Pro en 90cd4b88.
- **Spec :** `docs/ux/specs/vivant-repli.md`, §1 à §7.

## Verdict

**OK, sans P1 ni P2,** à valider définitivement avec la CI verte.

## Ce qui a été vérifié

- **Test :** `repli-connexion` donne 46 ok × 4 (1440 et 390, clair et sombre). Il couvre les cas A à G :
  - la bande « connexion » ou « hors de son site », chacune avec son « Pourquoi ? » et sans violation axe ;
  - la ligne du visiteur affichée en repli, et absente quand la page vivante montre l’écran.
- **Captures :** l’aperçu montre la ligne « Cette page s’affiche telle qu’à la capture : certains éléments ne réagissent pas. » dans la rangée de « Pages clés vues », en clair et en sombre. Voir `captures/apercu-repli-1440.png`.
- **Vrais sites, mesure du dev, non refaite par l’UX :**
  - Grafana et Plausible passent en copie fixe avec la ligne ;
  - Sakai et Ant Design Pro passent en vivant, après la correction des deux causes ;
  - OrangeHRM passe en vivant, sauf sa page de connexion, qui reste en copie fixe (73 % de 15 mots).
  - Le critère du §5 (« 4 sites en repli ») est dépassé dans le bon sens : deux sites marchent maintenant en vivant.

## Écarts du dev, validés

1. **Une erreur au démarrage ne suffit pas à elle seule.** Au banc, des sites qui s’affichent bien ont 1 à 3 erreurs. Le texte retrouvé suffit.
2. **Pas de mesure à part de l’écran de chargement.** Le texte retrouvé l’écarte quand il remplace le contenu.
3. **Une seule raison affichée sous la bande,** celle qui est sûre : « Le site redemande des données qui n’ont pas été enregistrées. »
4. **Pas de compte des replis dans le suivi des visites.** Ce n’est pas nécessaire pour l’interface, et je retire ce point de la spec. On le rouvrira si l’analyse en a besoin.

## Limites

- Le lecteur à 390 px n’a pas été vu en capture par l’UX : le test fait ses captures à 1440 px. Le dev a mesuré à 390 px que la ligne passe sous la rangée et que la scène ne bouge pas.
- La page de connexion d’OrangeHRM reste en copie fixe. C’est accepté : une page de connexion n’a rien à faire en vivant dans une démo.

**Validation finale :** c1550a68 contient f01ca20f et sa CI est entièrement verte (15 contrôles réussis, 1 ignoré, vérifiés par l’UX). Le repli de la page vivante est validé sans réserve.
