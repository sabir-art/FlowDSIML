# « Vérifier avant l'envoi » en mode Sandbox vivant (Sandbox v2, à brancher en 3c)

Planche : `planche-verification-sandbox-vivant.png` (avant 3b annoté, après en clair et en sombre, après avec chat.js gardé). Captures pleine taille : `apres-clair.png`, `apres-sombre.png`, `apres-chat-garde-clair.png`.

L'après garde **les mêmes composants** que l'écran actuel (`.sumbar`, `.note`, `section.grp`, `.gh2`, `li.el2`, `.st2`, `.wy`, `.bt.ac2`). Seuls les textes, l'ordre des groupes et le contenu des lignes changent. La copie inerte (démo guidée) ne change pas.

## Règles

1. **Mode vivant** (Sandbox avec enregistrement) : on n'affiche plus aucun texte de la copie inerte (« copie fixe », « non copiés », « la démo n'en a pas besoin »).
2. **Compteurs** : Pages copiées · Scripts rejoués · Scripts bloqués · Gardés par vous.
3. **Groupes, dans cet ordre** :
   1. Pages copiées ;
   2. Scripts ;
   3. Réponses du site ;
   4. Éléments ajoutés par un script ;
   5. Données personnelles remplacées ;
   6. Formulaires ;
   7. Liens externes.

   « Sandbox vivant », « Scripts de la page » et « Scripts de suivi » disparaissent en mode vivant.
4. **Scripts** : une ligne par script et par page.
   - Nom ou source en `code`, puis catégorie et page en meta.
   - État en pastille : Rejoué (coche) ou Bloqué.
   - Action inverse : Bloquer ou Garder. « Pourquoi ? » reprend les textes actuels `live.why.*`.
   - La mesure d'audience garde sa catégorie « Mesure d'audience » quand elle est reconnue.
5. **Pastilles** : l'état par défaut est **neutre** (`.st2`). L'orange (`.st2.kp`) est réservé à un **choix de l'auteur** : « Gardé » pour un script d'un autre site rétabli, « Affiché » pour un élément dont le script est gardé. Ces choix sont ceux que compte « Gardés par vous ».
6. **Réponses du site** : un groupe à part, une ligne par page, avec « n réponses lues par la page · n données remplacées » (ou « aucune donnée personnelle ») et la pastille Rejouées. Pas d'action.
7. **Éléments ajoutés par un script** : pas d'action propre, ils suivent leur script.
   - Pastille « Absent » si le script est bloqué, « Affiché » s'il est gardé.
   - Meta : « Ajouté par {source} · {page} ».
8. **Données personnelles remplacées** : dans les pages **et** dans les réponses, avec « Garder », comme aujourd'hui.

## Textes (FR)

| Clé (proposée) | Texte |
| --- | --- |
| `introLive` | Votre Sandbox rejoue les pages avec leurs scripts et les données qu’elles ont lues : menus, onglets et formulaires réagissent comme sur le site. Tout se passe dans une boîte fermée, sans aucune sortie réseau. Voici ce que TutoClick a bloqué ou protégé. Vous n’avez rien à faire, sauf si vous voulez changer un choix. |
| `sumPlayed` / `sumBlocked` | Scripts rejoués / Scripts bloqués |
| `noteLive_one` | 1 script d’un autre site est bloqué : « Garder » le rejoue, toujours sans accès au réseau. Si la page envoie quelque chose au site, elle reçoit un succès fictif. |
| `noteLive_other` | {{n}} scripts d’autres sites sont bloqués ({{kinds}}) : « Garder » en rejoue un, toujours sans accès au réseau. Si la page envoie quelque chose au site, elle reçoit un succès fictif. |
| `noteLiveNone` | Aucun script n’est bloqué. Si la page envoie quelque chose au site, elle reçoit un succès fictif. |
| `group.scripts` | Scripts — « {{played}} rejoués · {{blocked}} bloqués » |
| `group.responses` | Réponses du site — « Rejouées dans la démo, avec des valeurs fictives » |
| `group.widgetsLive` | Éléments ajoutés par un script — « Ils suivent leur script : absents tant qu’il est bloqué » |
| `group.piiLive` | Données personnelles remplacées — « Dans les pages et les réponses du site » |
| `group.formsLive` | Formulaires — « Envoi simulé : succès fictif, rien ne part vers le site » |
| `status.absent` / `status.shown` / `status.kept` | Absent / Affiché / Gardé |
| `whyWidgetLive` | Ajouté à la page par {{source}}. Dans le Sandbox, il apparaît seulement si ce script est gardé ; il réagit alors comme sur le site, sans accès au réseau. |

L'anglais suit la même structure.

## e2e à ajouter (html-verification ou capture-v2)

1. En Sandbox vivant, l'écran ne contient ni « copie fixe » ni « non copié ».
2. Il y a un seul groupe de scripts. « Scripts de la page » et « Scripts de suivi » sont absents.
3. « Garder » sur un script d'un autre site :
   - la pastille passe à « Gardé » (`.kp`) ;
   - le compteur « Gardés par vous » augmente de 1 ;
   - l'élément ajouté par ce script passe d'« Absent » à « Affiché ».
4. Les réponses du site forment leur propre groupe, et aucune ligne de réponse n'apparaît dans les scripts.
5. Axe : aucune violation grave, en clair et en sombre.

## D16 (08/12) : toute capture HTML est vivante

Plus aucun script n'est bloqué, et une démo guidée reçoit aussi l'enregistrement vivant. Ce qui précède change ainsi. Il n'y a pas d'écran nouveau, seulement des retraits et des textes.

1. **Groupe « Scripts »** : retiré, avec ses lignes, « Pourquoi ? », Garder / Bloquer et l'état « n rejoués · n bloqués ». Il n'y a plus de choix, donc plus de groupe. Le nombre reste dans les compteurs.
2. **Compteurs** : Pages copiées · Scripts rejoués · Données remplacées. « Scripts bloqués » et « Gardés par vous » sont retirés.
3. **« Éléments ajoutés par un script » et « Scripts non copiés »** : retirés, tuile, comptage, groupe et `whyWidgetLive` compris. Ces éléments réapparaissent d'eux-mêmes à la lecture.
4. **Notes** : `noteLive_one`, `noteLive_other` et `noteLiveNone` sont retirées. Le succès fictif est dit dans l'intro et dans le groupe Formulaires.
5. **Démo guidée** : on n'ajoute pas de groupe Scripts. En revanche, ses textes de copie inerte deviennent faux et suivent ceux ci-dessous (même règle 1 qu'en Sandbox : ni « scripts retirés », ni « copie fixe », ni « non copiés »).
6. **Analyse de sécurité** : une ligne `sec_*` n'apparaît que pour ce qui est encore réellement retiré ou neutralisé. `sec_scripts` (« Scripts retirés ») est supprimée. Il en va de même pour `sec_handlers` si les actions au clic ne sont plus retirées.
7. Les groupes restants gardent leur ordre : Pages copiées, Réponses du site, Données personnelles remplacées, Formulaires, Liens externes.

| Clé | FR | EN |
| --- | --- | --- |
| `htmlHelp` (popup) | Chaque page visitée après un clic est copiée avec ses scripts : champs vidés, données personnelles remplacées. Pour une application à page unique, utilisez « Capturer cette page ». | Each page you open after a click is copied with its scripts: fields emptied, personal data replaced. For a single-page application, use “Capture this page”. |
| `hrHelp` | Pages protégées : champs vidés, données personnelles remplacées par « Xxxxxx » et floutées. Rien n’est envoyé avant « Envoyer ». | Protected pages: fields emptied, personal data replaced with “Xxxxxx” and blurred. Nothing is sent until you click “Send”. |
| `introLive` (Sandbox et guidée) | Votre démo rejoue les pages avec leurs scripts et les données qu’elles ont lues : menus, onglets et formulaires réagissent comme sur le site. Ce que la page envoie au site ne part pas : elle reçoit un succès fictif. Voici ce que TutoClick a protégé. Vous n’avez rien à faire, sauf si vous voulez garder une donnée. | Your demo replays the pages with their scripts and the data they read: menus, tabs and forms respond as they do on the site. Anything the page sends to the site stays here and gets a simulated success. Here is what TutoClick protected. There is nothing to do unless you want to keep a value. |
| `secSafeBody` / `secSafeBodyMany` | Rien à neutraliser sur cette page. / Rien à neutraliser sur ces pages. | Nothing to neutralise on this page. / Nothing to neutralise on these pages. |
| `secRemovedBody` / `secRemovedBodyMany` | Ce qui pouvait envoyer des données au site est neutralisé. La page est publiable. / … Les pages sont publiables. | Anything that could send data to the site has been neutralised. The page can be published. / … The pages can be published. |
| `secRemoved` | Éléments neutralisés | Items neutralised |
| `secSummary_one` / `_other` | 1 page vérifiée : {{removed}} éléments neutralisés / {{pages}} pages vérifiées : {{removed}} éléments neutralisés | 1 page checked: {{removed}} items neutralised / {{pages}} pages checked: {{removed}} items neutralised |

Le reste ne change pas (`group.responses`, `group.piiLive`, `group.formsLive`, Pages copiées).

### D16, textes de l'app (08/12)

Le canevas d'édition reste une copie fixe. L'aperçu et la démo publiée sont vivants. Les textes décrivent ce que voit le visiteur.

| Où | FR | EN |
| --- | --- | --- |
| Inspecteur d'une étape HTML (aide) | Capture HTML : copie de la page servie depuis le domaine des contenus, champs vidés et données personnelles remplacées. Fixe dans l’éditeur ; dans l’aperçu et la démo publiée, elle garde ses scripts et réagit comme sur le site. Vos modifications ne touchent jamais le vrai site. | HTML capture: a copy of the page served from the content domain, with fields emptied and personal data replaced. Static in the editor; in the preview and the published demo it keeps its scripts and responds as it does on the site. Your edits never touch the real site. |
| « Sécurité de la page », éléments traités | Ce que la page envoie au site ne part pas : elle reçoit un succès fictif. La page est publiable. | Anything the page sends to the site stays here and gets a simulated success. The page can be published. |
| « Sécurité de la page », rien à traiter | Rien à neutraliser sur cette page. | Nothing to neutralise on this page. |
| Compteurs du rapport | « Script(s) retiré(s) » et « Action(s) au clic retirée(s) » sont retirés. Une ligne neutre « {{n}} script(s) rejoué(s) » les remplace, sans pastille d’alerte. Les autres compteurs restent (formulaires neutralisés, liens externes désactivés, données remplacées), au participe « neutralisé ». | “Script(s) removed” and “Click action(s) removed” go. A neutral line “{{n}} script(s) replayed” replaces them, with no warning badge. The other counters stay. |
