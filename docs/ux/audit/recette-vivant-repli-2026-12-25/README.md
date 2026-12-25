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

## Copie fixe imposée (§8) et avis de publication (§9) — tête c13e8d90

- **Test :** `html-masquages-publies` donne 22 ok, lancé deux fois. Il couvre :
  - les bandes de l’éditeur, dont celle qui nomme la page d’origine et non le texte ;
  - l’avis de la fenêtre Publier, « 3 pages en copie fixe », avec la raison de chaque page ;
  - aucun texte ni aucune image d’origine dans les fichiers publiés.
- **§8, OK :**
  - la bande dit « flouté, masqué, remplacé ou supprimé » ;
  - à 390 px, la ligne du visiteur passe sous « Zones cliquables », sur deux lignes, sans débordement.
- **§9, OK :**
  - « 3 pages s’afficheront en copie fixe, sans menus ni onglets animés. », avec « Voir les pages » ;
  - la liste est cliquable, avec la raison de chaque page ;
  - « Son code contient encore un texte masqué ou remplacé sur la page « fiche ». » nomme la page, sans le texte.
  - **Écart accepté :** la place de l’avis est réservée dès l’ouverture, plutôt qu’ajoutée au-dessus des boutons. C’est mieux : rien ne bouge.
- **Changement de règle du chef, noté :** une valeur masquée ici mais lisible dans la copie fixe d’une autre page n’empêche plus cette autre page d’être vivante. La page où elle est masquée reste en copie fixe.
- **Limite :** ce test ne prend pas `THEME`. Ses captures « sombre » sont en clair, donc le sombre n’a pas été vu pour ces écrans. Le reste de l’éditeur et le lecteur sont vus en sombre dans les autres recettes.
- **Capture :** `captures/copie-fixe-imposee.png`.
- **Verdict :** OK, à valider avec la CI verte de c13e8d90.

**§8 et §9 validés :** la CI de c13e8d90 est entièrement verte (15 contrôles réussis, 1 ignoré, vérifiés par l’UX).

## Tête 70c0efdb : sombre, info-bulle et nombre de zones floutées

- **Test :** `html-masquages-publies` donne 23 ok en clair et 23 ok en sombre.
- **Fenêtre Publier en sombre :** lisible. L’avis « 3 pages… » et la liste sont conformes. Le bilan affiche « 1 zone floutée » : l’élément flouté de la page HTML est compté (b445b43e). Capture : `captures/publier-sombre.png`.
- **Info-bulle « Pourquoi ? » en sombre :** opaque et lisible, prise après son apparition. Capture : `captures/pourquoi-sombre.png`.
- **Verdict :** OK, à valider avec la CI verte de 70c0efdb.

**70c0efdb validé :** CI entièrement verte (15 contrôles réussis, 1 ignoré, vérifiés par l’UX). Suite sans changement visible : f210ba59, qui compte aussi les zones floutées de la capture « Avant » d’une étape Avant / Après. Rien à recetter à l’écran.
