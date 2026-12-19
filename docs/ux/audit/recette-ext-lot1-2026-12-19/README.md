# Recette extension, lot 1 : barres de capture en fenêtre étroite (claude/dev-extension 1515819b) · 19/12

Banc : faux Supabase (`mock-supabase.cjs`), build `WXT_E2E=1`, e2e `barre-etroite` lancé par moi : **44 ok, 0 échec**. Il couvre 4 modes (captures, HTML, Sandbox, vidéo), 5 largeurs (1280, 900, 640, 600, 500 px), au repos et en pause. Planche du dev : `lot1-barres-etroites.png`.

**Verdict : OK, avec 1 P3.**

- **Plus de chevauchement.** Entre 600 et 650 px, « Ajouter cette page » ne passe plus sous Pause et Terminer, et en pause, Terminer reste dans la barre. C'est vrai pour les 4 modes.
- **De 600 à 640 px**, la phrase d'aide disparaît. « Autres pages » garde son icône et son compteur, et **son nom accessible** : le libellé reste lisible pour les lecteurs d'écran, avec `title` et `aria-label` « Autres pages (1) ». C'est conforme à l'esprit d'ext-02 : aucune icône seule sans nom.
- **Sous 600 px**, la règle B (pages liées) s'applique toujours.

## P3 · Phrase de pause coupée

En fenêtre étroite, la phrase de pause se coupe avec des points de suspension : « Vos clics ne sont pas capt… ». Une phrase coupée au milieu d'un mot se lit mal. Sous 650 px, il faut une version courte, écrite en entier : « **Clics non capturés** ». Sous 600 px, la règle B la masque déjà. On garde la règle générale : jamais de phrase d'état coupée au milieu d'un mot. On écrit une version courte, ou on la masque.
