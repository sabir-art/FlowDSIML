# Étapes qui arrivent une par une pendant la capture (r013) : conception

Demande du propriétaire : voir la démo se remplir étape par étape pendant la capture, l'éditeur restant ouvert si la
personne l'a ouvert. Conception faite sur la lecture du code du 24/12/2026.

## 0. Décisions (24/12/2026)

- **Voie A** (chef, au nom du propriétaire) : l'app montre, rien ne part avant la vérification. Les étapes montrées ne
  vont jamais dans le stockage du site, même temporairement.
- **Écrans** : `docs/ux/specs/capture-en-direct.md` (UX). Sur téléphone, rien à montrer : il n'y a ni extension ni capture.
- **Contrat** : relu par le dev extension. La section 4.2 est la version finale. La vignette est faite à la demande,
  jamais pendant la capture ; HTML et Sandbox n'en ont pas (l'extension n'a que la copie de la page).
- **Section 3** : les deux défauts sont confirmés. L'extension fixe les identifiants et reprend l'envoi ; `html-ingest`
  accepte `stepId`.

## 1. En bref

- **Le point à trancher.** Aujourd'hui, rien ne quitte le navigateur avant la vérification. C'est écrit dans
  l'extension, dans la fiche de la boutique, dans l'aide et au premier lancement. Envoyer chaque étape dès le clic
  rompt cette promesse.
- **Voie A, recommandée : montrer sans envoyer.** L'app affiche les étapes que l'extension garde dans le navigateur. La
  personne voit sa démo se remplir ; l'envoi reste à la fin, après vérification. La promesse tient, sans migration.
- **Voie B : envoyer à chaque étape.** Les collègues et les autres appareils voient aussi la démo se remplir. Des images
  partent avant toute relecture : c'est une décision du propriétaire, pas une décision technique.
- **À faire dans les deux cas : un envoi qui reprend.** L'envoi actuel a deux défauts (section 3).

## 2. Ce qui se passe aujourd'hui

| Moment | Captures d'écran, mobile | HTML, Sandbox | Vidéo |
|---|---|---|---|
| Pendant la capture | image et détections gardées dans IndexedDB (`fd-pending`) | copie de la page gardée dans IndexedDB | enregistrement gardé dans IndexedDB |
| « Terminer » | page de vérification ; sans donnée repérée, l'envoi part tout de suite | page de vérification | page de vérification |
| « Envoyer » | flou incrusté, démo créée, puis étape par étape | démo créée, puis `html-ingest` page par page | une seule étape |

- Capture lancée depuis l'éditeur (« Capturer de nouvelles étapes ») : l'app demande déjà l'état à l'extension toutes les
  2 secondes (`fd:add-status`), mais ne reçoit que le **nombre** d'étapes. Le bandeau dit « elles arriveront à la fin de
  la capture ». À l'envoi, l'éditeur adopte les étapes et les place après l'étape choisie (`adoptSteps`).
- Nouvelle démo : l'app ne sait rien de la capture avant l'envoi.

**La vidéo n'est pas concernée** : elle fait une seule étape, connue à la fin.

## 3. Deux défauts de l'envoi actuel, à corriger quelle que soit la voie

Lus dans le code (`lib/upload.ts`, `lib/htmlUpload.ts`, `entrypoints/background.ts`), confirmés par le dev extension.

1. **Coupure pendant l'envoi d'une nouvelle démo.** Les identifiants de la démo et des étapes sont tirés à chaque
   essai. Si le réseau coupe à l'étape 6 sur 10, une démo de 5 étapes reste dans l'espace, et « Envoyer » en crée une
   **seconde**. Dans une démo existante, les étapes déjà parties sont ajoutées deux fois.
2. **Navigateur fermé avant l'envoi.** Les captures restent dans le navigateur, mais rien ne propose de les reprendre, et
   la capture suivante les efface (`pending.clear()` au démarrage).

**Remède : des identifiants fixés à la capture.**

- L'identifiant de la démo est tiré au démarrage, celui de chaque étape et de sa bulle à la capture. Ils sont gardés dans
  IndexedDB avec les captures, ainsi que la destination (espace, dossier, démo visée).
- L'envoi est rejouable. Une image déjà présente à son chemin compte comme envoyée ; une ligne déjà présente est laissée
  telle quelle (`on conflict do nothing`). Reprendre ne crée ni doublon ni seconde démo.
- Une étape supprimée dans l'app entre deux essais n'est pas recréée : sa ligne existe encore, en corbeille.
- Au réseau revenu, « Envoyer » reprend là où l'envoi s'est arrêté. Rien n'est effacé du navigateur tant que tout n'est
  pas arrivé.
- Au démarrage suivant, si une capture n'a pas été envoyée, le popup propose « Reprendre » ou « Supprimer » avant
  d'en commencer une autre.
- **Contenu changé entre deux essais** (un flou ajouté, par exemple) : tant que la ligne de l'étape n'existe pas, le
  nouveau contenu remplace l'ancien. Garder l'image déjà partie enverrait la moins floutée des deux.
- La limite d'étapes du plan est contrôlée avant la clé : une étape déjà présente, renvoyée sur un espace à sa limite,
  rend « limite atteinte » et non « doublon ». L'extension lit donc les identifiants présents avant d'écrire.
- Pages HTML : `html-ingest` accepte `stepId`, qui devient le nom du fichier. Il remplace la page tant que l'étape n'existe
  pas, puis répond 409 `STEP_EXISTS`. Sans `stepId` (extensions déjà installées), rien ne change.

La base accepte déjà un identifiant donné par le client. Une seule migration : le rôle de service peut remplacer le rapport
d'analyse d'une page renvoyée (`20261224140000_html_envoi_rejouable.sql`).

## 4. Voie A : montrer sans envoyer (recommandée)

### 4.1 Ce que voit la personne

- **Mes démos :** une carte « Capture en cours », avec les vignettes et le nombre d'étapes. Elle n'existe que dans ce
  navigateur. Au clic, elle ouvre la vue de la capture.
- **Éditeur ouvert, ajout d'étapes :** les nouvelles étapes apparaissent une à une à l'endroit choisi, marquées « pas
  encore envoyée ». On peut les regarder, pas les modifier.
- **Nouvelle démo :** une vue de la même forme que l'éditeur, en lecture seule, qui se remplit.
- **« Terminer » :** vérification et envoi comme aujourd'hui, puis le véritable éditeur s'ouvre. Les étapes provisoires
  laissent la place aux vraies, sans saut, parce qu'elles portent déjà leurs identifiants définitifs.

### 4.2 Contrat avec l'extension

Le canal existant (`externally_connectable`, origine exacte de l'app, identifiant figé), schéma strict, aucune
permission de plus. L'app interroge ; l'extension ne pousse rien.

`{ type: 'fd:live', v: 1, demoId: string | null, have: string[] }`

- `demoId` : la démo ouverte dans l'éditeur (`state: 'none'` si la capture en vise une autre), ou `null` depuis Mes démos
  et la vue de la capture.
- `have` : identifiants des étapes dont l'app a déjà la vignette, 200 au plus.

Réponse :

```ts
{ ok: true,
  state: 'none' | 'recording' | 'paused' | 'review' | 'sending' | 'stopped' | 'sent',
  demoId: string,            // définitif, fixé au démarrage
  newDemo: boolean,          // faux : étapes ajoutées à une démo qui existe déjà
  workspaceId: string,
  mode: 'clicks' | 'mobile' | 'html' | 'sandbox',
  afterStepId: string | null,
  steps: Array<{ id: string; title: string; thumb?: string }>,  // ordre de la capture, liste complète
  done: number }             // étapes envoyées ('sending', 'stopped')
| { ok: false, error: 'origin' | 'schema' | 'signed-out' }
```

- `state: 'none'` ne porte aucun autre champ. `stopped` : envoi coupé, à reprendre. `sent` est rendu pendant 10 secondes,
  puis tout est effacé. Une capture qui passe à `none` sans `sent` a été annulée.
- **Liste complète des identifiants à chaque réponse.** Une étape annulée dans la barre disparaît donc d'elle-même, et une
  réponse perdue ne décale rien.
- `thumb` : adresse `data:`, 320 px de large, pour les étapes absentes de `have` ; 20 par réponse et 1 Mo au plus, les
  autres au message suivant. Absente en HTML et Sandbox : l'app montre le nom et une icône de page.

`{ type: 'fd:live-image', v: 1, id: string }` rend `{ ok: true, image: string }` : l'étape choisie, pour le canevas (320 px
n'y suffisent pas). Même flou que la vignette, 1 280 px de large et 1 Mo au plus.

`{ type: 'fd:live-focus', v: 1 }` rend `{ ok: boolean }` : met devant l'onglet de la capture (`recording`, `paused`) ou
celui de la vérification (`review`, `sending`, `stopped`). Sert à « Revenir à la capture », « Ouvrir la vérification » et
« Réessayer ».

- **Compte :** les trois messages portent aussi `user`, l'identifiant du compte ouvert dans l'app. Si ce n'est pas celui de
  l'extension, elle répond `{ ok: false, error: 'account' }` et l'app ne montre rien. Une extension plus ancienne refuse
  cette clé (`schema`) : l'app redemande alors sans elle.
- **Rythme :** toutes les 2 secondes, comme `fd:add-status`, et seulement si la page est visible. Un message réveille le
  service de l'extension ; l'état vient de son stockage, il survit à son arrêt.
- `fd:add-status` reste pour les extensions plus anciennes : l'app garde alors l'affichage actuel.

### 4.3 Confidentialité

- **Vignettes déjà floutées.** Toutes les zones repérées sont incrustées dans l'image avant qu'elle aille à la page. La
  vraie image ne sort pas de l'extension.
- Une donnée que la détection a manquée est visible sur la vignette, mais seulement sur l'écran de la personne qui
  capture, dans son navigateur. Rien ne part au serveur.
- **Titres :** un titre de page peut contenir un nom (« Dossier de Mme X »). La vignette porte le titre masqué par la même
  détection, ou « Étape n » dans le doute.
- L'app garde ces données en mémoire seulement : ni stockage local, ni journal, ni statistiques.
- **Compte différent :** si l'app et l'extension ne sont pas connectées au même compte, l'app n'affiche rien. La réponse
  porte `workspaceId` ; un espace dont la personne connectée n'est pas membre est ignoré.

### 4.4 Coupures

| Événement | Effet |
|---|---|
| Réseau coupé pendant la capture | aucun : rien n'est envoyé |
| Page de l'app rechargée ou fermée | la liste revient au premier message |
| Service de l'extension arrêté par Chrome | l'état et les images sont dans son stockage |
| Navigateur fermé | captures gardées, « Reprendre » proposé (section 3) |
| Coupure pendant l'envoi | reprise sans doublon (section 3) |

### 4.5 Droits et limites

- Aucun droit nouveau, aucune table, aucune règle RLS à changer : tout passe par l'envoi actuel (rôle éditeur, dossier
  visible).
- Vignette : 320 px de large, WebP, 40 Ko au plus. Une réponse porte 20 vignettes au plus (moins de 1 Mo) ; les autres
  viennent aux messages suivants.
- **Limite d'étapes du plan** (30 en Free, 100 en Pro) : aujourd'hui, la base refuse à l'envoi, donc après tout le
  travail. L'app connaît la limite et peut prévenir pendant la capture.

### 4.6 Ce que la voie A ne fait pas

- Les collègues ne voient pas la démo se remplir, ni la personne sur un autre appareil ou un autre navigateur.
- On ne modifie pas une étape avant l'envoi.

## 5. Voie B : envoyer à chaque étape

À n'ouvrir que si le propriétaire veut l'affichage chez les collègues ou sur un autre appareil.

### 5.1 Ce que cela change

- **La promesse.** « Rien n'est envoyé avant votre vérification » devient faux. Il faut réécrire les textes de
  l'extension, la fiche de la boutique (avec une nouvelle déclaration sur les données), l'aide, le premier lancement, et
  faire relire la page de confidentialité.
- **Le risque.** Les zones repérées seraient floutées, mais une donnée manquée partirait au serveur sans relecture. Une
  suppression ensuite n'efface pas le fait qu'elle soit partie.

### 5.2 Garde-fous minimaux

- **Choix de l'espace, désactivé par défaut**, réservé aux administrateurs, rappelé dans le popup au démarrage.
- **Étape « à vérifier »** visible de son auteur seulement, jusqu'à sa vérification. Cela contredit l'intérêt principal de
  la voie (les collègues) : ils ne verraient que le nombre d'étapes, pas les images.
- **Publication refusée** tant qu'une étape est à vérifier ou qu'une capture est en cours.
- Capture abandonnée : la démo passe en « interrompue » après 10 minutes sans signe de vie ; les étapes jamais vérifiées
  sont effacées, images comprises, après 7 jours.

### 5.3 Contrat et base

- **Une étape par envoi, pas de lot :** image floutée, puis ligne de l'étape, puis bulle, avec les identifiants de la
  section 3. La file attend si le réseau coupe et reprend dans l'ordre ; la capture ne s'arrête jamais pour l'envoi.
- Une étape annulée dans la barre est supprimée du serveur, image comprise.
- **Table `capture_sessions`** (démo, auteur, état, début, dernier signe de vie), RLS active : lecture par les membres,
  écriture par l'auteur seulement.
- **Colonne `steps.unverified_by`**, avec une règle restrictive de lecture : l'auteur seul. **La même règle sur le bucket
  `captures`**, aujourd'hui lisible par tout membre de l'espace : c'est le point le plus délicat, car le chemin d'une
  image ne dit pas si elle est vérifiée. Un bucket séparé, puis une copie à la vérification, serait plus sûr.
- **Ordre des étapes :** l'éditeur réécrit toutes les positions quand on déplace une étape. Deux auteurs de positions en
  même temps se marcheraient dessus : l'extension ajoute toujours à la fin, et seul l'éditeur place.
- **Affichage :** lecture toutes les 3 secondes des étapes ajoutées depuis la dernière. Le temps réel n'est pas ouvert
  sur `steps` ; l'ouvrir enverrait chaque frappe de l'éditeur à tous les membres.
- **HTML et Sandbox :** les noms distincts et le lien vers la page suivante se calculent aujourd'hui sur l'ensemble. Ils
  devraient être corrigés après coup, à chaque page.
- Limites : 10 Mo par image et par page HTML ; la limite d'étapes du plan arrête l'envoi au milieu de la capture.

## 6. Comparaison

| | Voie A | Voie B |
|---|---|---|
| Voir la démo se remplir, éditeur ouvert | oui, même navigateur | oui |
| Collègues, autre appareil | non | le nombre seulement, ou un risque accepté |
| Promesse « rien n'est envoyé avant » | tenue | à réécrire partout |
| Base | aucune migration | une table, une colonne, règles RLS, stockage à part |
| Hors réseau | marche | file d'attente à gérer |
| Travail | extension et app | extension, app, base, textes, juridique |

**Recommandation : la section 3, puis la voie A.** La voie B peut venir plus tard sans rien jeter : les identifiants, la
reprise et les écrans sont les mêmes.

## 7. Découpage proposé (voie A)

1. **Envoi qui reprend** (extension ; `html-ingest` côté serveur). Utile seul, livrable seul.
2. **Contrat `fd:live`** (extension) et sa lecture dans l'app, avec un faux canal dans les tests.
3. **Éditeur ouvert :** étapes provisoires à leur place.
4. **Mes démos et nouvelle démo :** carte et vue « Capture en cours ».

## 8. Tests prévus

- **Envoi :** coupure à chaque point (démo créée, image envoyée, ligne de l'étape, bulle), puis reprise : une seule démo,
  une fois chaque étape, une bulle par étape. Étape supprimée entre deux essais : elle ne revient pas.
- **Navigateur fermé puis rouvert :** « Reprendre » retrouve toutes les captures ; une nouvelle capture ne les efface pas
  sans accord.
- **Contrat :** autre origine, clé en trop, étape annulée, plus de 200 étapes, service arrêté entre deux messages.
- **Confidentialité :** aucune requête vers Supabase pendant la capture ; aucune valeur repérée dans une réponse
  `fd:live` ; rien dans les stockages de l'app.
- **App :** deux comptes différents, extension trop ancienne, page rechargée, étapes provisoires remplacées sans doublon,
  à 1440 et 390 px, en clair et en sombre.

## 9. Questions posées (réponses en section 0)

1. **Propriétaire :** voir la démo se remplir dans **son** navigateur suffit-il, ou les collègues doivent-ils la voir
   aussi ? C'est ce qui choisit la voie.
2. **UX :** la maquette de « Capture en cours » dans Mes démos, dans l'éditeur ouvert, et pour une nouvelle démo. Et
   celle de « Reprendre » dans le popup.
3. **Dev extension :** préparer la vignette floutée pendant la capture ralentit-il les clics rapides ? Le titre peut-il
   passer par la détection existante ?

## 10. Essai de bout en bout (24/12/2026)

Extension `9d111e75`, app de `claude/dev-mvp`, et les vraies images de Postgres (17.12.0.000, toutes nos migrations), Auth
(2.198.0), Storage (1.96.0) et PostgREST (12.2.12), avec `html-ingest` sous Deno. Tout est local, données fictives. Les
versions de la production ne sont pas connues d'ici.

- **Nouvelle démo :** les étapes arrivent une à une dans l'app, sans aucun envoi. Coupure entre l'image et son étape, puis
  flou ajouté : à la reprise, l'image floutée remplace l'autre dans le stockage. Une démo, deux étapes, deux images.
- **Ajout à la limite du plan (30 étapes) :** coupure entre l'étape et sa bulle, puis reprise : ni refus, ni doublon.
- **Copie HTML :** réponse du dépôt perdue, puis réponse de l'étape perdue : une démo, deux pages, aucun fichier orphelin.
- **Trouvé et corrigé dans l'app :** la vue de la capture, ouverte dans les 10 s après un envoi fini, renvoyait vers l'éditeur.
- **Trouvé dans l'extension, à corriger :** pendant un ajout, toute erreur d'envoi, coupure de réseau comprise, affiche « Cette
  démo n'existe plus… annulez l'ajout » (`review/main.ts`, `strings.addGone`).
- **Non essayé :** la vidéo, la capture guidée, le navigateur fermé en plein envoi, la version de la boutique.
