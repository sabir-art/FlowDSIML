# Étapes qui arrivent une par une pendant la capture (r013) : conception, à valider avant de coder

Demande du propriétaire : voir la démo se remplir étape par étape pendant la capture, l'éditeur restant ouvert si la
personne l'a ouvert. Rien de ce document n'est codé. Il s'appuie sur la lecture du code du 24/12/2026.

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

Lus dans le code (`lib/upload.ts`, `lib/htmlUpload.ts`, `entrypoints/background.ts`), pas encore reproduits.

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
- Pages HTML : le fichier est nommé par le serveur (`html-ingest`). Pour rejouer sans fichier en double, la fonction doit
  accepter l'identifiant de l'étape comme nom.

Pas de migration : la base accepte déjà un identifiant donné par le client.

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

- `demoId` : la démo ouverte dans l'éditeur, ou `null` depuis Mes démos.
- `have` : identifiants des étapes déjà reçues, 200 au plus. Seules les vignettes manquantes sont renvoyées.

Réponse :

```ts
{ ok: true,
  state: 'none' | 'recording' | 'paused' | 'review' | 'sending' | 'sent',
  demoId: string,            // définitif, fixé au démarrage
  workspaceId: string,
  mode: 'clicks' | 'mobile' | 'html' | 'sandbox',
  afterStepId: string | null,
  steps: Array<{ id: string; title: string; thumb?: string }>,  // ordre de la capture, liste complète
  done: number }             // étapes envoyées, pendant 'sending'
| { ok: false, error: 'origin' | 'schema' | 'signed-out' }
```

- **Liste complète des identifiants à chaque réponse.** Une étape annulée dans la barre disparaît donc d'elle-même, et une
  réponse perdue ne décale rien.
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

## 9. Questions ouvertes

1. **Propriétaire :** voir la démo se remplir dans **son** navigateur suffit-il, ou les collègues doivent-ils la voir
   aussi ? C'est ce qui choisit la voie.
2. **UX :** la maquette de « Capture en cours » dans Mes démos, dans l'éditeur ouvert, et pour une nouvelle démo. Et
   celle de « Reprendre » dans le popup.
3. **Dev extension :** préparer la vignette floutée pendant la capture ralentit-il les clics rapides ? Le titre peut-il
   passer par la détection existante ?
