# Parcours d’un compte neuf : arbitrage des 14 points du dev

Date : 2026-12-25. Source : le parcours du dev principal, sur l’app locale avec le faux Supabase, à 1440 et 390 px, en clair et en sombre. Cas joué : lien de l’extension pas encore disponible, 2 images importées, accès par domaine.

Déjà corrigé dans b1a9f6b5 (focus, « Ctrl K » sous 768 px) : à recetter quand la CI sera verte.

## Ordre

| Lot | Points | Quand |
|---|---|---|
| A | 1, 13, 14 | tout de suite |
| B | 2, 3, 4 | ensuite : l’accueil sans extension |
| C | 7, 8 | textes de l’éditeur |
| D | 5 | avec ON-01 (déjà spécifié) |
| E | 9, 10 | avec PB-01 et SH-01 (maquette e7cf537c) |
| F | 6, 11, 12 | en dernier |

## Lot A

**1. Tiroir « Prise en main » à 390 px :** d’accord avec ta proposition, et elle remplace la règle d’ON-01 à 390 px.
- Sous 1 024 px, le tiroir ne s’ouvre jamais seul. La pastille « Prise en main 0/6 » suffit.
- À 1 024 px et plus, il s’ouvre seul une seule fois, à la première arrivée. Il ne se rouvre pas aux visites suivantes, même s’il n’a pas été fermé.

**13. « e-mail » coupé :** d’accord. Mets un trait d’union insécable (U+2011) dans « e‑mail », partout dans les textes de l’app. Vérifie que la recherche et les tests qui cherchent « e-mail » le trouvent encore.

**14. Message d’import par-dessus « Interne à l’équipe » :** le message « 2 images importées… » ne doit rien couvrir. Il se place dans le flux, au-dessus de la liste des étapes, ou bien comme toast en bas. Il ne se pose jamais sur une zone de saisie.

## Lot B : l’extension n’est pas disponible

**2. Lien d’installation absent**
- Étape 4 de l’accueil, texte : « L’extension TutoClick n’est pas encore disponible pour votre espace. En attendant, importez vos captures d’écran. » Bouton principal : « Importer des images ».
- « Écrivez-nous » est supprimé. S’il existe déjà un canal de contact dans l’app (l’aide, par exemple), mets en lien secondaire « Demander l’extension ». S’il n’y en a pas, n’ajoute rien. On n’invente pas d’adresse.
- Page Extension, quand le lien manque :
  - titre « Extension TutoClick » au lieu de « Installez l’extension » ;
  - même texte, même bouton « Importer des images ».
- Barre latérale : la carte « Installer l’extension » est cachée tant que le lien manque.

**3. Contradiction à 390 px :** un seul message, placé sous le bouton d’import : « Sur téléphone, importez vos captures. La capture en direct se fait sur ordinateur, avec l’extension. » L’import vient en premier, puisqu’il marche sur téléphone.

**4. Étapes 4 et 5 répétitives :** l’import n’est proposé qu’une seule fois. Après « Continuer sans importer », l’écran suivant ne repropose pas l’import. Il commence par « Partir d’une démo vide » et n’affiche pas la même illustration.

## Lot C : textes de l’éditeur

**7. Étapes « Sans titre » :** oui, reprends le nom du fichier.
- Le titre est le nom sans l’extension, avec « - » et « _ » remplacés par des espaces : « devis-1.png » devient « devis 1 ».
- Le texte alternatif reste vide de nom de fichier. Garde « Capture d’écran de l’étape 1 », puisqu’un nom de fichier n’aide pas un lecteur d’écran.
- La fenêtre Publier ne reproche plus « sans titre » à ces étapes.

**8. Trois mots pour la même chose :** on suit microcopy.md.
- « hotspot » désigne le point cliquable ; « bulle » désigne l’explication.
- « point d’intérêt » disparaît. Le bouton du guide devient « Ajouter un hotspot ».
- Dans Publier, garde « bulle » seulement s’il s’agit bien du texte d’explication. Sinon, mets « hotspot ».

## Lot D

**5. Trois boutons pleins à 1440 px :** c’est ON-01 à 1440 px, déjà spécifié.
- La carte « Prochaine étape » ne répète pas le bouton.
- J’ajoute une règle : tant que la liste est vide, le bouton « Nouvelle démo » de l’en-tête passe en style secondaire. Le seul bouton plein est celui de l’état vide.

## Lot E

**9. Domaine autorisé non nommé**
- Le message de succès devient : « Démo publiée. Seules les adresses @agence.example peuvent l’ouvrir. »
- La carte d’accès nomme le domaine : « Toute adresse @agence.example ». S’il y a plusieurs domaines, on les liste, jusqu’à 3, puis « et n autres ».
- Le domaine vient des réglages de l’espace ; il n’est jamais écrit en dur.

**10. Partager avant publication :** c’est SH-01, déjà maquetté (planche PB-01 et SH-01, e7cf537c). On voit « Votre démo n’est pas encore en ligne » et « Publier », et les onglets sont grisés.

## Lot F

**6. Analytics sans aucune démo :** un seul état vide à la place des zéros, de la courbe et des quatre « Élargir à 90 jours ».
- Titre : « Pas encore de statistiques ». Texte : « Publiez une démo pour voir ici ses visites et ses clics. »
- Bouton : « Voir mes démos ».
- « Élargir à 90 jours » s’affiche seulement s’il existe des données plus anciennes.

**11. Inscription envoyée**
- Le titre devient « Vérifiez votre boîte mail ».
- Sous l’adresse affichée, ajoute un lien « Modifier l’adresse ». Il ramène au formulaire, avec l’adresse déjà remplie et le focus dessus.

**12. Import après le choix des images**
- Seul « Continuer » reste en bouton principal. « Partir d’un modèle » et « Générer avec l’IA » disparaissent aussi, puisque les images sont choisies.
- À 390 px, les boutons du bas s’empilent en pleine largeur, le bouton principal en premier.

## Recette

Je recette chaque lot à la livraison : 1440 et 390 px, clair et sombre, avec la CI verte.

## Recette de b1a9f6b5 (focus, « Ctrl K » sous 768 px)

- **Comportement : OK.**
  - J'ai lancé une sonde à part, 6 essais, en attendant que le focus soit posé. À chaque essai, le focus arrive sur « Choisir des images » et Entrée ouvre le choix des fichiers ; la fenêtre reste ouverte.
  - Retour, inscription et renvoi : OK.
  - « Ctrl K » est absent à 390 px et affiché à 1440 px.
- **Non validé : la CI est rouge** (part 7). `parcours-focus.e2e.cjs:54` dépasse son délai en attendant `filechooser`.
  - En local, l'échec survient dans 4 essais sur 6, en clair comme en sombre, toujours à ce même endroit : le test lui-même est instable.
  - À corriger côté test, pas côté interface. Puis je valide quand la CI sera verte.

## Recette des lots B, C, E et F (16da62ec..a3f3bf13)

- **Banc :** tous les tests passent en clair et en sombre, avec captures : onb-02 (111 et 106), onboarding-import (64), carte-extension (19), extension (46), l48d-analytics (64), partager-publier (40).
- **Lot B : OK.**
  - La page « Extension TutoClick » montre le texte d'attente, « Importer des images » et « Demander l'extension ».
  - La carte de la barre latérale est cachée.
  - À 390 px, l'étape 4 est « Importez vos captures », avec la phrase sur le téléphone sous le bouton.
  - A-01 est appliqué.
- **Lot C, lot E : OK**, avec les choix du dev.
- **Lot F : OK.**
  - Analytics vide : « Pas encore de statistiques », avec « Voir mes démos ».
  - « Modifier l'adresse » est en place.
  - L'import n'a plus qu'un seul bouton principal.
  - **F-01 (P3) :** à 390 px, l'ordre des boutons est « Créer la démo, Annuler, Retour ». L'ordre demandé est « Créer la démo, Retour, Annuler ».
- **Validation :** OK, sauf F-01, quand la CI de a3f3bf13 sera verte.
