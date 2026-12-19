# Recette extension, lots 5 et 6 (claude/dev-extension 77070662, be45dcd7) · 19/12

- **Lot 5** (77070662) : 8 e2e branchés en CI, rien à l'écran. Je n'ai rien à recetter.
- **Lot 6** (be45dcd7) : l'erreur d'envoi des captures dit « L’envoi a échoué. Réessayez. », comme en HTML et en vidéo, et plus le texte brut du serveur (planche `lot6-erreur-envoi.png`, 390 px, clair).

**Verdict sur le lot 6 : OK, avec 2 P3.**

1. **Une erreur ne doit pas reposer sur la couleur seule.** L'encart d'erreur n'a qu'un fond rose et un texte rouge. Il faut ajouter l'icône `circle-alert` devant, comme les autres encarts, et garder `role="alert"`.
2. **Bouton principal sur 3 lignes à 390 px.** « Flouter et envoyer 1 capture » se coupe en trois lignes dans la pilule. Sous 420 px, les deux boutons du pied s'empilent, en pleine largeur : d'abord « Flouter et envoyer 1 capture » sur une ligne, puis « Annuler la capture ».

**Intégration bloquée par r128**, comme le chef l'exige. Sur la tête de `claude/dev-extension` (be45dcd7), `frStrings.ts` a toujours les anciens textes `errEmailUnconfirmed` et `errLoad`, « Clics non capturés » n'y est pas, et le logo de la vérification est toujours centré (on le voit sur la planche).
