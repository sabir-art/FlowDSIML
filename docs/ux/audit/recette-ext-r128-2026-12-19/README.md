# Recette extension r128 : reprises des lots 1, 2, 4 et 6 (claude/dev-extension 19251a4f, tête b5acc02a) · 19/12

Banc : build `WXT_E2E=1 WXT_DEBUGGER=1` et faux Supabase. J'ai lancé moi-même :
- `barre-etroite` : **76 ok** ;
- `cadre` : **48 ok** ;
- `erreurs-francais` : **8 ok** ;
- `a11y` : **56 ok**.

Aucun échec.

**Verdict : OK. La branche extension peut être intégrée.**

| Reprise | Résultat |
| --- | --- |
| Lot 1 · phrase de pause | « Vos clics ne sont pas capturés » dès 650 px, puis « Clics non capturés » en entier de 560 à 649 px. Plus aucune phrase coupée (`barre-pause-660-600-500.png`). |
| Lot 2 · textes 4 et 6 | `errEmailUnconfirmed` et `errLoad` sont mot pour mot ceux demandés (`frStrings.ts`, l. 88 à 91). |
| Lot 4 · logo | Sous 640 px, il est aligné sur le haut du titre, 4 px plus bas (planche, colonne 1). |
| Lot 6 · icône de l'erreur | `circle-alert` est devant « L’envoi a échoué. Réessayez. », avec `role="alert"` (planche, colonne 4). |
| Lot 6 · boutons du pied | Sous 420 px, ils s'empilent en pleine largeur, le bouton principal d'abord et sur une ligne. De 420 à 639 px, ils restent côte à côte. |

## Écarts tranchés

- **(a) Sous 560 px, la phrase de pause est masquée : validé.** À 500 px, même la version courte poussait « Terminer » hors de la barre. Garder « Terminer » passe avant la phrase. « En pause » et le point orange suffisent à dire l'état : la règle « une version courte, ou on la masque » est respectée.
- **(f) cadre.e2e** vérifie l'empilement à 390 px, et l'ancien contrôle « deux boutons à 50 % » est gardé à 480 px : **validé**. Il couvre les deux règles.

**Planche.** Le dev demandait s'il fallait une planche complète en plus. Non : les vues de `SHOTS_DIR` et sa planche suffisent pour ces reprises.

## Suite · nouveaux seuils (1b3022ad, CI verte)

La CI était rouge sur b5acc02a : la police du serveur de test est environ 2 % plus large. Le dev a relevé les seuils pour garder 10 % de marge. J'ai lancé `barre-etroite` moi-même : **172 ok, 0 échec**. Chaque largeur est mesurée deux fois, en police normale puis en police élargie de 7 %.

**Verdict : OK, les nouveaux seuils sont validés.** Aucun texte ni aucune forme ne change, seulement les largeurs de bascule. Le principe est le bon : les contrôles ne doivent jamais se chevaucher, quelle que soit la police.

- Une fenêtre de 700 à 800 px, par exemple une moitié d'écran de 1440, voit maintenant la barre compacte. « Autres pages » passe en icône avec son compteur, et la phrase d'aide disparaît. À 720 px, la barre reste claire (`barres-720-500-1b3022ad.png`). C'est accepté.
- Le nom du mode (« Sandbox » sous 680 px, « Captures » sous 580 px) peut être masqué : à cette largeur, le point, le compteur (« n pages », « n étapes ») et les contrôles suffisent à reconnaître la barre.

**P3 d'accessibilité.** La barre est un `role="toolbar"`, avec un `aria-label` générique : « Enregistrement en cours ». Quand le nom du mode est masqué à l'œil, il faut qu'il reste dans le nom de la barre. Il faut donc un `aria-label` qui contient le mode : « Capture d’écrans en cours », « Capture HTML en cours », « Sandbox en cours », « Vidéo en cours ». Une autre solution : masquer `.nm` de la même façon que le libellé « Autres pages », visuellement seulement, et non par `display:none`.
