# Recette extension, lot 3 : accessibilité (claude/dev-extension 5da43760) · 19/12

Banc : build `WXT_E2E=1` et faux Supabase. J'ai lancé l'e2e `a11y` moi-même : **56 ok en clair, 56 ok en sombre, 0 échec**. Il passe axe sur le popup, les barres et la vérification des captures.

**Verdict : OK.**

- **Bouton danger en sombre.** « Oui, annuler » a maintenant un texte `--fd-color-on-danger` (#080808) sur le rouge : le contraste passe de 2,79:1 à 7,19:1, comme dans l'app (planche `lot3-contraste-annuler-sombre.png`).
- **Cartes de mode.** Leur nom accessible commence par le texte visible : un utilisateur de commande vocale peut les appeler par ce qu'il lit (WCAG 2.5.3).
- **« Autres pages ».** Le nom vient du contenu. Avec l'icône seule (lot 1), il reste « Autres pages (1) ».

**Toujours pas livré** (reprises des lots 1 et 2, rappelées au dev) :
- la phrase de pause courte, « Clics non capturés » ;
- `errEmailUnconfirmed` : « …Ouvrez le lien de l’e-mail de confirmation, puis reconnectez-vous. » ;
- `errLoad` : « …Fermez l’extension, puis rouvrez-la. ».

Le commit 5da43760 a encore les anciens textes dans `frStrings.ts`.
