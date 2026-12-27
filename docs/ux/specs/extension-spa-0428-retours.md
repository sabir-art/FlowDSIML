# Extension : retours UX sur les applications à page unique (essais 0.4.28)

27/12/2026 · UX. Ce document répond aux essais du dev extension sur trois applications à page unique (React, Angular, Vue), en modes Page interactive et Sandbox. Les priorités et le calendrier relèvent du chef.

Principe : **un texte ne promet jamais ce que la démo ne tient pas.** Quand on ne sait pas, on le dit.

## P1-1 — La vérification promet des menus qui réagissent

Constat : la version vivante reste vide à la relecture, mais la vérification écrit « 10 scripts gardés et rejoués : menus et onglets réagissent comme sur le site ».

**Révisé le 27/12 avec le dev extension.** L'extension ne peut pas savoir, au moment de la vérification, si la page redémarrera dans le lecteur. Le texte dit donc ce qui est vrai à ce moment-là, sans promettre.

**Tuile des scripts** (`tileScriptsD`). Le chiffre et le nom (« 10 scripts ») ne changent pas. La description devient :
- au singulier : « gardé : la démo essaiera de rejouer la page. Si elle ne redémarre pas, elle s’affichera telle qu’à la capture. » ;
- au pluriel : « gardés : la démo essaiera de rejouer la page. Si elle ne redémarre pas, elle s’affichera telle qu’à la capture. ».

**Phrase longue du Sandbox** (`live`) : « Les scripts des pages sont gardés : dans la démo, menus, onglets et formulaires réagiront si la page redémarre. Sinon, elle s’affichera telle qu’à la capture. »

**Variantes « pour k pages sur n : les autres s’afficheront telles qu’à la capture » :** elles restent. Elles sont justes.

**Plus tard (app) :** c'est l'aperçu de l'éditeur qui peut savoir si la page redémarre. Il pourra alors afficher « Page fixe : menus et fenêtres ne réagissent pas », avec l'icône `info`. C'est hors de la 0.4.29.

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

## Arbitrages pour la 0.4.29 (27/12, avec le dev extension)

1. **Pas de « Passer en captures d’écran » dans cette version.** Les pages déjà copiées sont gardées, et seul « Réessayer » reste. Le texte de l'échec devient : « La page n’a pas pu être copiée. » / « Réessayez, ou terminez et relancez en mode Captures d’écran. »
2. **Le bouton dit ce qu'il fait :** « Annuler la copie de cette page ». La capture continue ensuite.
3. **« Page copiée. Vous pouvez cliquer. »** ne s'affiche que pour la première page, et seulement si l'attente a dépassé 3 s. Sinon, c'est « Prête », comme avant. Les pages suivantes gardent leur carte « Étape n capturée ».
4. **Pas de phrase d'aide dans la barre :** elle n'a pas la place. Le message « Menu ouvert… » s'affiche une fois par capture, et cela suffit. La règle « les fenêtres deviennent des étapes ; les menus, seulement avec « Ajouter cette page » » ira dans l'article d'aide « Capturer en Page interactive », au prochain lot de textes de l'app.
5. **Fichiers de code non gardés** (texte du dev, ajusté) :
   - au singulier : « 1 fichier de code du site n’est pas gardé : au-delà de 200 par page, ils sont ignorés. Une partie de la page peut ne pas réagir. » ;
   - au pluriel : « {n} fichiers de code du site ne sont pas gardés : au-delà de 200 par page, ils sont ignorés. Une partie de la page peut ne pas réagir. ».
6. **« Bulle à placer » :** attend la décision du chef.

## 0.4.31 — Page trop lourde pour être rejouée (27/12, demandé par le chef)

Quand le document rejoué d'une page dépasse la limite (10 Mo), l'extension garde la copie fixe. La vérification le dit, sans alarme. Icône `info`, au même endroit et sur le même ton que la ligne des fichiers de code non gardés.

- **Ligne d'information :**
  - au singulier : « 1 page est trop lourde pour être rejouée (plus de 10 Mo) : elle s’affichera telle qu’à la capture. Ses étapes restent cliquables. » ;
  - au pluriel : « {n} pages sont trop lourdes pour être rejouées (plus de 10 Mo) : elles s’afficheront telles qu’à la capture. Leurs étapes restent cliquables. ».
- **Toutes les pages sont concernées :** la tuile des scripts ne doit pas promettre un rejeu qui n'aura pas lieu. Sa description devient « non rejoués : la page est trop lourde. Elle s’affichera telle qu’à la capture. », et la ligne d'information ci-dessus n'est pas affichée, pour ne pas le dire deux fois.
- **Une partie seulement des pages :** la tuile garde son texte habituel, et la ligne d'information s'affiche.

Noms d'étapes (0.4.31, décision du chef) : la fin de l'adresse rendue lisible, puis le premier titre de la zone principale. En dernier recours, « (2) » est gardé.

### Précisions 0.4.31 (27/12, avec le dev extension)

- **Toutes les pages trop lourdes :** l'écran redevient celui d'une copie ordinaire, et la tuile « scripts gardés » n'y existe pas. La ligne « page trop lourde » reste donc affichée : c'est elle qui dit pourquoi.
- **Page non rejouée pour protéger une donnée** (règle de sécurité du 25/12). Ligne d'information, icône `info`, cachée dès que l'auteur clique « Garder » sur la donnée :
  - au singulier : « 1 page ne sera pas rejouée : une donnée masquée resterait lisible dans le code du site. Elle s’affichera telle qu’à la capture. Si la donnée est fictive, « Garder » permet de la rejouer. » ;
  - au pluriel : « {n} pages ne seront pas rejouées : des données masquées resteraient lisibles dans le code du site. Elles s’afficheront telles qu’à la capture. Si ces données sont fictives, « Garder » permet de les rejouer. ».
- **Si la cause est une image floutée** (et non une donnée) :
  - au singulier : « 1 page ne sera pas rejouée : une image floutée y resterait nette. Elle s’affichera telle qu’à la capture. » ;
  - au pluriel : « {n} pages ne seront pas rejouées : des images floutées y resteraient nettes. Elles s’afficheront telles qu’à la capture. ».
  - On n'ajoute pas l'invitation à « Garder », sauf si l'image se garde aussi.
