# Recette extension 0.3.9 et r088 (claude/dev-mvp 9b0aae66)

Planches de référence : `propositions/ext-038-retours/` (r083, r078, r077, r079, r082). Le faux Supabase et les sites fictifs servent de données.

| Banc | Résultat |
| --- | --- |
| `html-verification.e2e` (r083, r082) | 61 ok |
| `html.e2e` (r077, r079) | 52 ok |
| `html-spa.e2e` (r079, écran changé) | 22 ok |
| `permissions.e2e`, version publiée (r078) | 16 ok ; manifeste figé 9 ok, aucune nouvelle permission |
| `zoom-stable.e2e` (r088), clair et sombre | 10 ok chacun |

## Verdicts

- **r088 zoom « Ajuster » stable : OK.** Le zoom ne bouge plus quand on redimensionne les Commentaires.
- **r083 « Vérifier avant l'envoi » en mots simples : OK, avec un P2.** L'intro, le bilan (nombre et mot, puis une ligne d'explication), les sous-titres et « Ne s'ouvre pas » sont conformes à la planche (`r083-verifier-1440.png`). Aucun « neutralisé », « désactivé » ni « bloqué » ne reste à l'écran.
  - **P2** : la pastille « Remplacé par un encadré » (Contenus d'autres sites) est trop longue. À 1440, elle touche « Pourquoi ? » ; à 390, elle dépasse de la carte (`r083-verifier-390.png`). Correction : la pastille dit **« Encadré »**, au même format court que « Prête », « Remplacé » ou « Simulé ». L'explication complète reste dans le sous-titre du groupe et dans « Pourquoi ? ». Aucune pastille ne doit avoir de largeur fixe plus petite que son texte.
- **r078 démarrer sans second clic : OK.** Les écrans « La capture n'a pas encore démarré » et « Chrome n'a pas donné l'autorisation » sont identiques à la planche (`r078-*.png`).
- **r077 bulle jusqu'à « Prête » : OK.** La bulle « Ajout de la page… » reste au moins 600 ms, le point est orange et « Ajouter cette page » est indisponible pendant la copie. Ensuite vient « Prête », avec une coche.
- **r079 : OK.** « Clic sur « Réglages » : l'écran a changé » ; « Ce clic n'a rien changé · Aucune étape ajoutée · Ajouter quand même », qui reste 5 s ; la saisie devient une étape en quittant le champ.
- **r082 « Préparation… » : OK.** Le texte change dès le clic, avec la même largeur et `aria-busy`, et « Supprimer la capture » devient indisponible. On passe ensuite à « Envoi… n sur N ».

## Décisions du dev

1. **r083 à 390 : validée.** La spec prime sur ma planche : chaque case est empilée, avec à la ligne 1 l'icône, le titre et le compteur ; à la ligne 2 le sous-titre sur toute la largeur ; à la ligne 3 « Pourquoi ? » et l'action. C'est plus lisible que mes 2 colonnes.
2. **r077, « Prête » seulement pour la première page : validée.** Ensuite, la carte « Étape n capturée » avec « Annuler » en dit plus, et une bulle de plus ferait du bruit.
3. **r079, saisie : validée.**
   - La saisie devient une étape en quittant le champ.
   - Entrée la garde pour la page suivante.
   - Un clic sur Envoyer juste après l'emporte.
   - Carte : « Saisie « song » dans « Rechercher » » ; avec un mot de passe ou une donnée personnelle, la phrase de l'étape, sans la valeur.
   - « Ce clic n'a rien changé » ne s'affiche jamais pour un clic dans un champ, une case, une liste ou un libellé.
4. **r078 : validée.**
   - La capture démarre dès que Chrome accorde l'accès, même si le popup s'est fermé : c'est ce que promet l'étape 2.
   - Pour une autorisation de débogage seule (format mobile, taille), le second bouton reste « Pas maintenant », et la note dit « Chrome affiche un bandeau… ». Je l'ajoute à la spec.
5. **r083, « Pourquoi ? » des liens réécrit en « ne s'ouvre pas » : validée.**
