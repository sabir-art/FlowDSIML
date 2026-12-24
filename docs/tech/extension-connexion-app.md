# Extension : « Se connecter avec TutoClick » (conception validée, voie B)

Recette UX 0.4.3, constat EXT-043-01. Demande du chef d'orchestre du 24/12, avec ses exigences de sécurité.
Le chef a choisi la **voie B** (section 7) : un code à usage unique, échangé par l'extension contre sa
propre session. Interface et textes : `docs/ux/specs/extension-connexion-app.md` (lead UX).

État : la part de l'extension est codée et testée (`lib/appConnect.ts`, `lib/appConnectFlow.ts`,
`entrypoints/popup/connexion.ts`, `e2e/connexion-app.e2e.cjs`). La fonction Edge et la page de l'app sont
faites par le dev principal. Tant que la page n'est pas en ligne, le bouton du popup reste masqué
(`WXT_APP_CONNECT=1` au build pour le montrer).

### Proposition pour le paquet 0.4.4 : activer le bouton, à trois conditions

La page de l'app (`apps/web/src/pages/extension/ConnectPage.tsx`) et la fonction `extension-connect` sont sur
`main`. Côté extension, le parcours est couvert par `e2e/connexion-app.e2e.cjs` (34 contrôles) et par l'essai de
bout en bout du dev (20 sur 20) ; la revue de sécurité du 24 décembre n'y a rien trouvé à corriger
(`extension-securite.md`, section 2).

**Proposition : construire la 0.4.4 avec `WXT_APP_CONNECT=1`**, si ces trois points sont vrais en production au
moment de construire. Sinon, construire sans : le bouton reste masqué et rien d'autre ne change.

1. La page `/#/extension/connexion` répond dans l'app en ligne (version de `main` déployée).
2. La fonction `extension-connect` est déployée, et la durée des liens est de 3600 s (ou
   `AUTH_LINK_TTL_SECONDS` est réglée), comme le demande `extension-verif.md`.
3. Le propriétaire fait les deux essais du point 7.11 de `extension-verif.md` (Google, lien par e-mail) avec
   ce paquet, avant toute publication sur le Chrome Web Store.

Banc à jouer avant de construire un paquet avec le bouton : `apps/extension/e2e/banc/connexion-app-boutique.cjs`
(13 contrôles). Il prend la construction de la boutique elle-même, sans crochet de test, contre le faux serveur,
et joue tout le parcours : bouton, page de l'app (jouée par le banc), « Autoriser », échange unique du code,
popup connecté, « Annuler », second clic refusé, autre origine sans canal, déconnexion partout.

Pourquoi l'activer : c'est la seule vraie solution pour une personne inscrite avec Google, qui n'a pas de mot de
passe. Pourquoi ces conditions : un bouton qui ouvre une page absente ou une fonction non déployée laisserait la
personne sans issue, alors que le message actuel (« définissez un mot de passe dans votre profil ») en donne une.
Le bouton est le seul changement : la réception du code est déjà en place dans toutes les constructions et
refuse tout sans demande ouverte par le popup.

## 1. Le besoin

Le popup de l'extension ne connaît que l'e-mail et le mot de passe. Une personne inscrite avec Google n'a
pas de mot de passe : elle ne peut pas se connecter à l'extension. Depuis la 0.4.3, le popup lui dit de
définir un mot de passe dans son profil. C'est une issue, pas une solution.

But : un bouton « Se connecter avec TutoClick » dans le popup. La personne est déjà connectée à l'app dans
son navigateur (par Google, par lien, par mot de passe) ; elle autorise l'extension d'un clic.

## 2. Ce qui ne change pas

- **Aucune permission nouvelle.** Le manifeste reste celui que fige `e2e/manifeste.cjs`.
- Le canal est celui qui existe déjà : `externally_connectable`, une seule origine exacte (l'adresse de
  l'app de la construction), sans joker. Il sert aussi à « Capturer depuis l'éditeur » (`onExternal` dans
  `entrypoints/background.ts`).
- L'identifiant de l'extension est fixe (clé de la boutique). L'app le connaît déjà (`EXTENSION_ID`).
- **La déconnexion reste globale** (décision du chef, 24/12) : « Se déconnecter » dans l'extension ferme
  toutes les sessions de la personne, donc aussi celle de l'app, et l'inverse. Voir section 6.

## 3. Le parcours

1. Popup, écran de connexion : la personne clique sur « Se connecter avec TutoClick ».
2. L'extension tire un **nonce** de 128 bits (`crypto.getRandomValues`), le garde dans
   `chrome.storage.session` avec l'heure, et ouvre un onglet sur
   `/#/extension/connexion?n=<nonce>&ext=<identifiant de l'extension>`. Le popup montre l'attente :
   « Autorisez la connexion dans l'onglet TutoClick qui vient de s'ouvrir. » et « Annuler ».
3. L'app, si la personne n'est pas connectée, la fait d'abord se connecter comme d'habitude, puis revient
   sur cette page.
4. La page compare `ext` à l'identifiant de sa construction (différent : refus), puis demande à l'extension
   si la demande est encore valable (`fd:connect-check`).
5. La page montre le compte connecté (nom, adresse) et deux boutons : « Autoriser » et « Annuler ».
   **Aucun code n'est créé ni envoyé tant que la personne n'a pas cliqué sur « Autoriser ».**
6. Au clic : nouveau contrôle, puis la page demande un **code à usage unique** à la fonction Edge et
   l'envoie à l'identifiant fixe de l'extension (`fd:connect`).
7. L'extension vérifie (section 5), échange le code contre **sa propre session**, répond `{ ok: true }`.
8. La page dit « L'extension est connectée ». Le popup, s'il est ouvert, passe seul au choix du mode.

« Annuler » dans la page : rien n'est envoyé, la demande expire seule. « Annuler » dans le popup : la
demande est retirée tout de suite.

## 4. Messages (format convenu avec le dev principal)

Tous partent de la page de l'app vers l'identifiant fixe de l'extension, par
`chrome.runtime.sendMessage`. Les clés sont strictes : une clé en trop ou en moins est un refus (`schema`).

| Message | Réponse |
|---|---|
| `{ type: 'fd:connect-check', v: 1, nonce }` | `{ ok: true }`, ou `{ ok: false, error }` avec `origin`, `schema`, `no-request`, `expired`, `nonce`. **Aucun effet** : la demande n'est pas consommée, rien n'est connecté. Il évite de créer un code pour une demande déjà périmée. |
| `{ type: 'fd:connect', v: 1, nonce, code }` | `{ ok: true }` une fois la session ouverte, ou `{ ok: false, error }` avec les mêmes refus, plus `code`. |

- `nonce` : 32 caractères hexadécimaux en minuscules.
- `code` : le `hashed_token` rendu par `auth.admin.generateLink({ type: 'magiclink' })`, opaque. Forme
  contrôlée : `/^[A-Za-z0-9_-]{20,200}$/`.
- Ni e-mail ni jeton de session dans un message.

## 5. Ce que l'extension vérifie, dans cet ordre

Un seul échec et c'est un refus, sans rien ouvrir.

| | Vérification | Refus |
|---|---|---|
| 1 | `sender.origin` est **exactement** l'origine de l'app de la construction (`APP_URL`). Pas de repli sur `sender.url`, pas de comparaison par préfixe. | `origin` |
| 2 | Le message a exactement les clés attendues, du bon type. | `schema` |
| 3 | Une demande est en attente dans `chrome.storage.session`. | `no-request` |
| 4 | La demande a moins de **5 minutes**. Périmée, elle est retirée (le contrôle suivant répond `no-request`). | `expired` |
| 5 | Le nonce reçu est identique à celui gardé (comparaison à temps constant). Un mauvais nonce ne consomme pas la demande. | `nonce` |
| 6 | (`fd:connect`) Le code a la forme attendue. Une forme refusée ne consomme pas la demande. | `code` |
| 7 | (`fd:connect`) La demande est **effacée avant** l'échange : elle ne sert qu'une fois, même si l'échange échoue. | `no-request` au second essai |

Puis l'extension appelle `supabase.auth.verifyOtp({ token_hash: code, type: 'magiclink' })`. La session
obtenue est rangée comme aujourd'hui (stockage de l'extension, `lib/supabase.ts`). Si le serveur refuse le
code : `code`.

Un nouveau clic sur « Se connecter avec TutoClick » remplace la demande en attente : l'ancien nonce ne
vaut plus rien (`nonce`).

## 6. Déconnexion

- Décision du chef : **déconnexion globale**. Se déconnecter de l'extension déconnecte l'app, et se
  déconnecter de l'app déconnecte l'extension. La page de réussite de l'app le dit.
- L'extension ne doit pas échouer en silence quand sa session a été fermée ailleurs. À chaque ouverture du
  popup, elle demande au serveur si sa session vaut encore (`sessionAlive`, `lib/popupData.ts`). Si le
  serveur la refuse (session introuvable, 401, 403), elle retire sa session et affiche une fois
  « Votre session TutoClick a été fermée. » Une panne de réseau ne déconnecte personne.
- Une déconnexion voulue, depuis le menu de l'extension, n'affiche pas ce message.

## 7. Voie retenue, et ce qu'elle implique

Voie écartée (A) : envoyer le jeton de rafraîchissement de l'app. L'extension aurait partagé la session de
l'app, les deux se prenant le jeton tour à tour.

Voie retenue (B) : au clic sur « Autoriser », une fonction Edge crée pour la personne connectée un code de
connexion à usage unique ; l'extension l'échange contre **sa propre session**. Aucun jeton de session ne
transite. Vérifié par le dev principal sur un Supabase local : l'échange ouvre une session distincte de la
même personne, une seule fois.

### Lien reçu par e-mail en attente

Le service d'authentification ne garde qu'un jeton de ce type par personne. Créer un code annulerait un
lien encore valable reçu par e-mail (accès à une démo, connexion, mot de passe oublié). La fonction
**refuse donc de créer un code tant qu'un tel lien est valable** (échec fermé). C'est la page de l'app qui
l'explique (« Un lien reçu par e-mail est en attente ») ; aucun message n'arrive à l'extension dans ce cas,
et sa demande expire seule.

### Comptes visiteurs

Un compte qui ne sert qu'à consulter des démos est refusé par la fonction. La page de l'app le dit.

### Risques résiduels

| Risque | Ce qui le limite |
|---|---|
| Un code créé mais jamais échangé reste utilisable aussi longtemps que les liens par e-mail du projet (3600 s : `config.toml`, à vérifier dans le projet en ligne, voir `docs/tech/extension-verif.md`). Supabase n'a pas de durée par code. | Usage unique ; créé seulement au clic sur « Autoriser » ; 5 par heure et par personne ; gardé en mémoire le temps de l'envoi, jamais affiché ni stocké ; il ne sert à l'extension que si le nonce de 5 minutes correspond. |
| Un lien envoyé par e-mail dans les millisecondes entre le contrôle « lien en attente » et la création du code est annulé. | Fenêtre très courte ; la personne redemande son lien. |
| Faille de script dans l'app. | Elle donne déjà accès à la session de l'app ; ce parcours n'y ajoute rien. |

## 8. Menaces regardées

| Menace | Réponse |
|---|---|
| Un autre site envoie `fd:connect`. | Chrome ne laisse passer que l'origine de l'app (manifeste), et l'extension revérifie `sender.origin`. |
| Une autre extension se fait passer pour TutoClick. | L'app envoie à un identifiant fixe, et refuse si `ext` diffère de cet identifiant. |
| Connecter l'extension de la victime au compte de l'attaquant (pour récupérer ses captures). | Il faut un nonce que seule l'extension de la victime connaît, créé par un clic dans son popup, valable 5 minutes, une seule fois. |
| Rejouer un message intercepté. | Demande à usage unique, effacée avant l'échange. |
| Lien piégé vers `/#/extension/connexion?n=…`. | Sans demande en attente côté extension, refus. Avec une demande en attente, le nonce du lien ne correspond pas. Et il faut toujours le clic sur « Autoriser ». |
| Demander un code pour le compte de quelqu'un d'autre. | La fonction lit l'adresse dans le JWT vérifié, jamais dans la requête ; le message n'a pas de champ e-mail (une clé en trop est refusée). |

## 9. Répartition

### Fonction Edge `extension-connect` (dev principal)

- Exige le JWT de la personne. L'adresse vient du JWT, jamais de la requête.
- `auth.admin.generateLink({ type: 'magiclink' })` côté serveur : aucun e-mail envoyé ; ne rend que le code.
- Refus : lien par e-mail en attente, compte visiteur, plus de 5 demandes par heure et par personne.
- Aucun code dans les journaux. La clé `service_role` ne quitte pas la fonction.
- Durée des liens lue dans `AUTH_LINK_TTL_SECONDS` si le projet n'est pas à 3600 s.

### Page de l'app `/#/extension/connexion` (dev principal, 12 états de la spec UX)

### Extension (fait)

- `lib/appConnect.ts` : nonce, adresse de la page, vérifications des deux messages (pures, testées une à une).
- `lib/appConnectFlow.ts` : demande ouverte, annulée ou expirée ; réception dans `onExternal`.
- `entrypoints/popup/connexion.ts` : bouton principal en tête du formulaire, « ou avec votre e-mail »,
  attente avec « Annuler », « La demande a expiré. Recommencez. » après 5 minutes. La ligne « Inscrit avec
  Google ? » disparaît quand le bouton est montré.
- Bouton masqué tant que `WXT_APP_CONNECT` n'est pas à 1 au build (les constructions de test le montrent).

## 10. Tests

Extension, `e2e/connexion-app.e2e.cjs` (faux Supabase ; la page de l'app est jouée par le test) :

1. Bouton principal en tête, pleine largeur ; la page de l'app s'ouvre avec le nonce et l'identifiant ;
   aucun jeton dans l'adresse ; le popup passe en attente.
2. « Annuler » retire la demande ; le nonce annulé ne vaut plus rien.
3. Contrôle (`fd:connect-check`) : oui si valable, sans consommer ; refus d'un mauvais nonce.
4. Refus d'une **mauvaise origine**, même avec le bon nonce (le canal n'existe pas pour elle).
5. Refus d'un **mauvais nonce**, d'une clé en trop (un e-mail), d'un code mal formé ; aucun échange avec le
   serveur, la demande reste en attente.
6. Message valide : un seul échange (`verify`, `magiclink`), le popup en attente passe au choix du mode.
7. Refus du même message **rejoué**, et de tout message **sans demande en attente**.
8. Refus d'une demande **expirée**, qui est retirée ; le popup rouvert dit « La demande a expiré. »
9. Déconnexion globale ; « Votre session TutoClick a été fermée. » une seule fois quand la session est fermée ailleurs ;
   réseau coupé : la personne reste connectée.

Unitaires : `lib/appConnect.test.ts` (chaque refus, origines voisines comprises).
`manifeste.cjs` et `permissions.e2e.cjs` : inchangés et verts.

Côté fonction (dev principal) : pas de code pour un autre e-mail que celui du JWT ; refus d'un lien en
attente, d'un compte visiteur, de la sixième demande de l'heure.
