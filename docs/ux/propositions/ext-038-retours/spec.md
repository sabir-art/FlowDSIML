# Extension 0.3.8 : retours du propriétaire du 16/12 (capture HTML)

Cinq planches, faites dans les vraies pages de l'extension (build e2e, faux Supabase, données fictives). Elles sont injectées par `r083-injection.cjs` et `capture-injection.cjs`.

| Retour | Sujet | Planches |
|---|---|---|
| r083 | « Vérifier avant l'envoi » en mots simples | `planche-r083-verifier.png` (avant / après, clair, sombre), `planche-r083-390.png` |
| r078 | Démarrer la capture quand une autorisation manque | `planche-r078-demarrer.png` |
| r077 | État « capture en cours » visible jusqu'à « Prête » | `planche-r077-capture-en-cours.png` |
| r079 | Changement dans une même page, saisie, clic sans effet | `planche-r079-dans-la-page.png` |
| r082 | « Envoyer » : chargement immédiat | `planche-r082-envoyer.png` |

Règle commune : on dit ce qui se passe et ce que la personne peut faire, en mots simples. Pas de « bloqué », « neutralisé » ni « désactivé » : on dit ce que voit le visiteur de la démo.

## r083 · Vérifier avant l'envoi

**Type** : « Démo guidée » devient « Démo HTML » (accordé par le chef). Le segmenté propose « Démo HTML » et « Sandbox ».

**Phrase d'introduction** : « Voici ce que contient votre démo, et ce que TutoClick a changé pour qu’elle se comporte comme le site sans rien publier de réel. Vous n’avez rien à faire, sauf si vous voulez garder un élément. »

**Bilan** : trois cases. Chacune a un chiffre en 24 px, un nom simple en 15 px et une ligne d'explication en 13 px atténué.

| Chiffre | Nom | Explication |
|---|---|---|
| {{n}} | pages | copiées telles que vous les avez vues |
| {{n}} | scripts | gardés et rejoués : menus et onglets réagissent comme sur le site |
| {{n}} | données personnelles | remplacées par des données fictives, pour ne pas les publier |

Au singulier : « page », « script », « donnée personnelle », « copiée », « gardé et rejoué », « remplacée ». Les grands nombres prennent une espace fine insécable (« 1 204 »).

**Groupes** : un titre et un sous-titre. « Pourquoi ? » et « Voir » ne changent pas.

| Groupe | Titre | Sous-titre |
|---|---|---|
| Pages | Pages copiées | Prêtes à l’envoi |
| Données | Données personnelles remplacées | Noms, e-mails, numéros… remplacés par des données fictives |
| Réponses (nouveau groupe, visible dès qu'il y a au moins une réponse ; icône `repeat-2`) | Réponses du site | Ce que le site a répondu pendant la capture (listes, résultats), rejoué dans la démo |
| Formulaires | Formulaires | Ils se remplissent comme sur le site ; l’envoi est simulé, rien ne part |
| Cadres | Contenus d’autres sites | Vidéos, cartes, discussions intégrées : un encadré les remplace dans la démo |
| Liens | Liens vers d’autres sites | Visibles, mais ils ne s’ouvrent pas : le visiteur reste dans la démo |

**« Pourquoi ? »** (les textes changés, les autres restent) :
- **Réponses du site** : « Pendant la capture, la page a demandé des informations au site (une liste, des résultats de recherche). Ces réponses sont rejouées dans la démo, avec des données fictives à la place des données personnelles. Rien n’est redemandé au site. »
- **Contenus d’autres sites** : « Ces contenus viennent d’un autre site (une vidéo, une carte, une fenêtre de discussion). Dans la démo, un encadré les remplace : ils ne se chargeraient pas hors du site d’origine. »
- **Liens vers d’autres sites** : « Ces liens mènent hors de votre démo. Ils restent visibles mais ne s’ouvrent pas, pour que le visiteur reste dans la démo. « Garder » les rend cliquables : le visiteur verra d’abord « Vous quittez la démo ». »

**États dans les listes** : « Neutralisé » devient « Remplacé par un encadré », et « Désactivé » devient « Ne s’ouvre pas ».

**390 px** : les trois cases du bilan s'empilent ; chaque groupe garde son titre et son sous-titre sur deux lignes au plus.

## r078 · Démarrer la capture

**Problème** : au premier « Démarrer », un message apparaît sans dire que rien n'a démarré. Après « OK », il faut recliquer. Un second message demande ensuite d'autoriser dans Chrome.

**Règle** : **un seul encart, une seule décision, et jamais de second clic sur « Démarrer »**.

1. **Autorisation manquante** :
   - le popup remplace la vue du mode par un encart (`role="alertdialog"`) ;
   - titre : « La capture n’a pas encore démarré » ;
   - phrase : « Pour suivre vos clics quand vous changez de page, Chrome doit autoriser TutoClick à lire les pages de ce site. » ;
   - deux étapes numérotées : « Cliquez sur « Continuer », puis sur « Autoriser » dans la fenêtre de Chrome. » ; « La capture démarre toute seule. Vous n’avez pas à recliquer sur « Démarrer ». » ;
   - boutons : « Continuer » (principal, il ouvre la demande de Chrome) et « Capturer seulement cette page » (secondaire, il démarre tout de suite, sans suivre les autres pages) ;
   - note en bas : « Rien n’est lu en dehors d’une capture, et rien n’est envoyé avant votre vérification. »
2. **Chrome refuse**, ou sa fenêtre est fermée :
   - titre : « Chrome n’a pas donné l’autorisation » ;
   - phrase : « La capture n’a pas démarré. Vous pouvez la démarrer quand même : elle restera sur cette page et ne suivra pas les autres pages du site. » ;
   - boutons : « Démarrer sur cette page » (principal) et « Redemander l’autorisation ».
3. **Chrome accepte** :
   - titre : « Autorisation accordée » ;
   - étape 1 cochée : « Chrome a autorisé TutoClick sur ce site. » ;
   - étape 2 : « La capture démarre… » ;
   - bouton en chargement « Démarrage… » (`aria-busy="true"`). La capture démarre sans autre clic, puis le popup se ferme comme aujourd'hui.

Les autres autorisations (débogage pour le format mobile, la taille ou la page entière) suivent le même schéma : titre « La capture n’a pas encore démarré », phrase propre à l'autorisation (textes `dbgWhy*` existants), puis « Continuer ».

## r077 · Pendant la capture

**Règle** : la bulle au-dessus de la barre **reste affichée tant que la page se capture**, à la première page comme après « Ajouter cette page ». Elle porte un indicateur de chargement :
- titre : « Capture de la page… » ou « Ajout de la page… » ;
- seconde ligne : « Attendez la fin avant de cliquer, saisir ou changer de page. »

Pendant ce temps :
- le point de la barre passe à l'orange ;
- « Ajouter cette page » est en `aria-disabled` ;
- la bulle est en `role="status"`.

À la fin, la bulle devient « Prête », avec la seconde ligne « Cliquez, saisissez ou changez de page. » et une coche verte. Elle reste 3 s, puis disparaît. Le compteur passe à « 1 page ». La bulle reste visible 600 ms au moins, pour ne pas clignoter sur une page rapide.

## r079 · Changement dans une même page, saisie, clic sans effet

- **Clic qui change l'écran sans changer d'adresse** (onglets Vidéo / Image, accordéon, fenêtre) : c'est une étape, comme un changement de page.
  - Détection : après le clic, le contenu visible change nettement dans les 1,5 s.
  - Carte : « Étape 3 capturée », puis « Clic sur « Image » : l’écran a changé ».
- **Clic sans effet** : aucun changement dans les 1,5 s.
  - Pas d'étape ; une carte d'information : « Ce clic n’a rien changé », puis « Aucune étape ajoutée », avec le bouton « Ajouter quand même ».
  - La carte reste 5 s.
- **Saisie** : un clic dans un champ ne fait pas d'étape seul. La saisie devient une étape quand on quitte le champ ou qu'on appuie sur Entrée. Carte : « Étape 4 capturée », puis « Saisie « song » dans « Rechercher » ».
- **Texte de l'étape de saisie** : voir la table de la recette `audit/recette-r080-r081-r084-2026-12-16/README.md` (16/12), qui remplace les lignes ci-dessous ; titre sans point final.
  - **Champ** : son libellé, sinon son `aria-label`, sinon son texte indicatif (placeholder).
  - **Sans nom** : « Saisissez « song » dans le champ de recherche. » pour un champ de recherche, sinon « dans ce champ ».
  - **Mot de passe** : la valeur n'est jamais reprise. « Saisissez votre mot de passe dans « Mot de passe ». »
  - **Donnée personnelle** (e-mail, téléphone, nom) : la valeur est remplacée par la donnée fictive de la démo, par exemple « Saisissez « camille@example.com » dans « E-mail ». ».

## r082 · Envoyer

Au clic, **dans les 100 ms** :
- le bouton passe à « Préparation… » avec un indicateur (`aria-busy="true"`, `aria-disabled="true"`) ;
- le texte d'état à sa gauche dit « Préparation de l’envoi… » ;
- « Supprimer la capture » est indisponible.

Dès le premier fichier, on passe au texte existant « Envoi… 2 sur 8 ». Le bouton garde la même largeur.

## r076 · Page qui demande une connexion (aperçu HTML)

Décision du chef : si la page rejouée redirige vers la connexion ou reste presque vide, le lecteur affiche la copie fixe, sans scripts. Le visiteur n'est pas prévenu. L'auteur, lui, l'est.

**Dans l'aperçu de l'éditeur** (`r076-editeur-{clair,sombre}.png`)
- **Place** : une bande d'information au-dessus du cadre du navigateur, sous « Aperçu avec ». Elle fait partie de l'éditeur, jamais de la page capturée.
- **Forme** : même largeur que le cadre, fond info doux, icône `circle-alert` de 16 px, texte de 13 px, `role="status"`. Elle ne se ferme pas, et ne s'affiche que sur les étapes concernées.
- **Texte** : « Cette page demande une connexion : l’aperçu montre sa copie fixe, sans menus ni onglets animés. Vos visiteurs verront la même chose. »
  - La seconde phrase compte : l'auteur doit savoir que la démo publiée sera pareille.
- **Lien « Pourquoi ? »** (popover) : « Le site garde votre session dans votre navigateur. TutoClick ne publie jamais vos identifiants : sans eux, le site renverrait vers sa page de connexion. La démo montre donc la page telle que vous l’avez capturée. »
- **Lecteur public** : rien ne s'affiche.

**Option : sur « Vérifier avant l'envoi », dès la capture** (`r076-option-verifier-{clair,sombre}.png`)
- **Condition** : seulement si c'est détectable à la capture (session dans IndexedDB ou dans localStorage, redirection vers une page de connexion).
- **Place** : un encart d'information sous le bilan, avant les groupes.
- **Titre** : « {{n}} pages demandent une connexion » (« 1 page demande une connexion »).
- **Phrase** : « Sans votre session, le site renverrait vers sa page de connexion. Ces pages sont envoyées en copie fixe : elles s’affichent telles que vous les avez vues, sans menus ni onglets animés. »
- **Dans la liste des pages copiées**, ces pages portent l'état « Copie fixe ».
- Il n'y a rien à décider : pas de bouton.

## Recette

1. Capture d'une page qui a des réponses, des cadres et des liens :
   - les trois cases du bilan s'affichent avec leur ligne d'explication ;
   - les six groupes s'affichent avec ces textes ;
   - aucun des mots « neutralisé », « désactivé » ou « bloqué » n'est à l'écran.
2. Démarrer sans autorisation des sites : un seul encart. « Continuer », puis « Autoriser » dans Chrome : la capture démarre sans autre clic. Refus : « Démarrer sur cette page » démarre.
3. Pendant la capture de la première page, et après « Ajouter cette page » :
   - la bulle reste affichée jusqu'à « Prête » ;
   - « Ajouter cette page » n'agit pas pendant ce temps.
4. Onglet « Image » dans une page sans changement d'adresse : une étape. Clic sur un fond vide : « Ce clic n’a rien changé », et « Ajouter quand même » ajoute l'étape.
5. Saisie de « song » dans un champ « Rechercher » : étape « Saisissez « song » dans « Rechercher ». ». Avec un mot de passe, la valeur n'apparaît nulle part.
6. « Envoyer » : « Préparation… » s'affiche avant toute requête, puis « Envoi… n sur N ».
7. Page qui demande une connexion : la bande s’affiche dans l’aperçu de l’éditeur, jamais dans le lecteur public ; elle annonce son texte (status).
8. axe sans violation sur le popup, la barre et la page de vérification, en clair et en sombre.


## Décisions du 16/12 (recette 0.3.9, `audit/recette-ext-039-2026-12-16/`)

- r083 à 390 : cases empilées (ligne 1 icône, titre, compteur ; ligne 2 sous-titre ; ligne 3 « Pourquoi ? » et action). La pastille des contenus d'autres sites dit « Encadré ».
- r077 : « Prête » seulement après la première page ; les suivantes montrent « Étape n capturée » avec « Annuler ».
- r078 : autorisation de débogage seule (format mobile, taille) : second bouton « Pas maintenant », note « Chrome affiche un bandeau… ». La capture démarre dès l'accord de Chrome, même si le popup s'est fermé.
- r079 : une saisie devient une étape en quittant le champ ; Entrée la garde pour la page suivante ; carte « Saisie « … » dans « … » ».
