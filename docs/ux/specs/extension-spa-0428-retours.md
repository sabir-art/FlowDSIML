# Extension : retours UX sur les applications à page unique (essais 0.4.28)

27/12/2026 · UX. Ce document répond aux essais du dev extension sur trois applications à page unique (React, Angular, Vue), en modes Page interactive et Sandbox. Les priorités et le calendrier relèvent du chef.

Principe : **un texte ne promet jamais ce que la démo ne tient pas.** Quand on ne sait pas, on le dit.

## P1-1 — La vérification promet des menus qui réagissent

Constat : la version vivante reste vide à la relecture, mais la vérification écrit « 10 scripts gardés et rejoués : menus et onglets réagissent comme sur le site ».

- La phrase « … réagissent comme sur le site » n'est écrite **que si la relecture a réussi** : la version vivante s'est affichée et elle a un contenu.
- **Si la relecture échoue ou reste vide :**
  - case du résumé : « Page fixe » ;
  - description : « La page sera montrée telle qu’à la capture : menus et fenêtres ne réagiront pas. Les étapes restent cliquables. » ;
  - pas de ton d'erreur. Icône `info`, pas `circle-alert` : la démo reste utilisable.
- **Si la relecture n'a pas encore été essayée :** la case reste vide, comme pendant le calcul, et on ne promet rien.

## P1-2 — Première copie longue, sans avancement

Constat : 6 à 38 s, avec « Capture de la page… Attendez la fin avant de cliquer », sans durée. Sur un site, rien n'était copié au bout de 20 s.

Textes de la barre :
- **0 à 3 s :** inchangé.
- **Après 3 s :** « Capture de la page… 12 s. Attendez la fin avant de cliquer. » Le compteur avance chaque seconde, à largeur fixe, sans annonce à chaque seconde. Une annonce polie seulement au début et à la fin.
- **Après 20 s :** une seconde ligne, « C’est plus long que d’habitude sur ce site. », avec le bouton « Annuler la capture ».
- **Fin :** « Page copiée. Vous pouvez cliquer. », en annonce polie.
- **Échec, ou rien de copié après 60 s :** « La page n’a pas pu être copiée. Essayez en mode Captures d’écran. », avec « Réessayer » et « Passer en captures d’écran ».

## P2-1 — Menu ouvert : pas une étape, alors qu'une fenêtre en est une

- **La règle reste celle du dev :** une fenêtre (dialogue) devient une étape. Un menu n'en devient pas une seul.
- **Message de la barre**, pour dire pourquoi et comment faire : « Menu ouvert : ce n’est pas une nouvelle étape. Pour le montrer dans la démo, cliquez sur « Ajouter cette page ». »
- **Aide de la barre :** une phrase, « Les fenêtres deviennent des étapes ; les menus, seulement si vous cliquez sur « Ajouter cette page ». »

## P2-2 — Fermer une fenêtre ne crée pas d'étape

Constat : l'étape « fenêtre ouverte » porte la bulle du clic suivant, posée sur un onglet caché sous le voile.

- **Règle :** fermer une fenêtre change l'écran, et devient donc une étape, comme l'ouvrir.
- **Garde-fou :** une bulle ne se pose jamais sur un élément caché par un voile ou une fenêtre. Si la cible n'est pas visible sur l'écran copié, l'étape est marquée « Bulle à placer » dans la vérification, et l'éditeur la montre comme une étape sans bulle.

## P3 — Divers

- **Aucune donnée repérée** sur un fil avec des noms de vraies personnes. C'est une limite de la détection : je la signale au chef, et je ne propose pas de texte. La vérification doit continuer de rappeler « Regardez chaque page : TutoClick ne repère pas tout. ».
- **Noms d'étapes du Sandbox** quand le site garde un seul titre :
  - prendre le premier titre visible de la page (h1, sinon h2) ;
  - à défaut, la fin de l'adresse, lisible (« /docs/examples » donne « Examples ») ;
  - en dernier recours, « Explorer · page 2 » plutôt que « Explorer (2) ».
