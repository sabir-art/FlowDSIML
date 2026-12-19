# Recette extension, lot 7 : repli des barres à la mesure (claude/dev-extension f4981e3b) · 19/12

Banc : build `WXT_E2E=1 WXT_DEBUGGER=1` et faux Supabase. J'ai lancé moi-même :
- `barre-etroite` : **278 ok**, avec chaque largeur en police normale puis en police 20 % plus large ;
- `a11y` : **56 ok**.

Aucun échec.

**Verdict : OK.**

1. **Nom accessible de la barre** (mon P3) : fait. Les noms sont « Capture d’écrans en cours », « Capture HTML en cours », « Sandbox en cours » et « Vidéo en cours ». Le nom du mode, quand il ne s'affiche plus, est masqué à l'œil seulement.
2. **Repli à la mesure plutôt qu'à des largeurs fixes : validé.** C'est mieux que les seuils validés plus tôt (ils n'existent plus). La barre reste complète tant qu'elle tient : par exemple, la Sandbox complète à 720 px et la phrase de pause entière à 640 px. Elle se replie dans l'ordre convenu : jamais de phrase coupée, d'abord une version courte, puis le texte masqué. « En pause » et le point restent toujours (`lot7-barres-repli-mesure.png`).

## Réponses aux 3 questions du dev (décisions UX, D24)

- **A. Vidéo en pause.** « L’enregistrement est en pause » répéterait « En pause », qui est déjà dans la barre. La phrase doit dire ce que la pause change, comme « Vos clics ne sont pas capturés » dans les autres modes :
  - version entière : « **L’écran et le son ne sont pas enregistrés** » ;
  - version courte : « **Rien n’est enregistré** » ;
  - les mêmes règles de repli s'appliquent.
- **B. « Avant votre première capture HTML ».** Une case à cocher ne doit pas lancer d'action. La case est remplacée par **un bouton principal « J’ai compris, démarrer la capture »**. Le rappel ne s'affiche qu'au premier usage, comme aujourd'hui. Il n'y a pas de case « Ne plus afficher » : le rappel ne revient pas de lui-même.
- **C. Bulles en apparence claire.** Elles suivent l'apparence, comme le dit L64 §4 (« le réglage Apparence s'applique… à la barre de capture »). En clair, la bulle « Prête » et les bulles d'information sont blanches, avec un contour de 1 px à 8 % et l'ombre de menu, comme la barre et la carte « Étape capturée ». En sombre : #16181d, comme aujourd'hui. Les icônes et les couleurs d'état (point orange, coche verte) gardent leur sens dans les deux apparences.

## Suite · lots 7 (complément) et 8 sur 32835180

J'ai lancé moi-même :
- `barre-etroite` : **272 ok**, en police normale puis 25 % plus large ;
- `clic-navigation` : **6 ok** ;
- `a11y` : **56 ok**.

Aucun échec.

- **Lot 7, troisième cran de repli : validé.** En dernier recours (500 px avec une police très large), le compteur s'efface ; Pause et « Terminer » restent. On ne le voit jamais avec une police normale.
- **Lot 8, étape manquée signalée : OK**, avec 2 décisions et 1 ajout.
  - La carte s'affiche une seule fois sur la page suivante, avec `role="status"`. Titre : « La dernière étape n’a pas été capturée » ; ligne : « Refaites le clic. » (planche `lot8-etape-non-capturee.png`).
  - **Icône : `circle-alert`**, en `--fd-color-warning` (l'orange du point de pause), sur la tuile. C'est un raté, pas une simple information : l'icône de clic laisserait croire que tout va bien.
  - **Bouton : « Compris »**, gardé. C'est le même mot que l'avertissement HTML. « OK » n'apporte rien.
  - **Ajout, durée.** Un raté ne doit pas disparaître sans avoir été vu. La carte reste jusqu'à « Compris » ou jusqu'à la prochaine étape capturée, et non 8 s. Le message `role="status"` reste annoncé une fois.
