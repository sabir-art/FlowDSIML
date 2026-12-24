# Extension : « Se connecter avec TutoClick » (conception validée, voie B)

Recette UX 0.4.3, constat EXT-043-01. Demande du chef d'orchestre du 24/12, avec ses exigences de sécurité.
Le chef a choisi la **voie B** (section 7) : un code à usage unique, deux sessions indépendantes.

État : la part de l'extension est codée et testée (`lib/appConnect.ts`, `lib/appConnectFlow.ts`,
`e2e/connexion-app.e2e.cjs`). La fonction Edge et la page de l'app sont à faire par le dev principal, sur
le contrat de la section 8. Tant que la page n'existe pas, le bouton du popup reste masqué
(`WXT_APP_CONNECT=1` au build pour le montrer).

## 1. Le besoin

Le popup de l'extension ne connaît que l'e-mail et le mot de passe. Une personne inscrite avec Google n'a
pas de mot de passe : elle ne peut pas se connecter à l'extension. Depuis la 0.4.3, le popup lui dit de
définir un mot de passe dans son profil. C'est une issue, pas une solution.

But : un bouton « Se connecter avec TutoClick » dans le popup. La personne est déjà connectée à l'app dans
son navigateur (par Google, par lien, par mot de passe) ; elle autorise l'extension d'un clic.

## 2. Ce qui ne change pas

- **Aucune permission nouvelle.** Le manifeste reste celui que fige `e2e/manifeste.cjs`.
- Le canal est celui qui existe déjà : `externally_connectable`, une seule origine exacte (l'adresse de
  l'app de la construction), sans joker. Il sert aujourd'hui à « Capturer depuis l'éditeur » (`onExternal`
  dans `entrypoints/background.ts`).
- L'identifiant de l'extension est fixe (clé de la boutique). L'app le connaît déjà (`EXTENSION_ID`,
  `apps/web/src/lib/env`).

## 3. Le parcours

1. Popup, écran de connexion : la personne clique sur « Se connecter avec TutoClick ».
2. L'extension tire un **nonce** au hasard (128 bits au moins, `crypto.getRandomValues`), le garde dans
   `chrome.storage.session` avec l'heure, et ouvre un onglet sur la page de l'app
   `/#/extension/connexion?n=<nonce>`.
3. L'app, si la personne n'est pas connectée, la fait d'abord se connecter comme d'habitude, puis revient
   sur cette page.
4. La page montre le compte connecté (nom, adresse) et deux boutons : « Autoriser » et « Annuler ».
   **Rien n'est envoyé tant que la personne n'a pas cliqué sur « Autoriser ».**
5. Au clic, l'app demande un **code à usage unique** à la fonction Edge (section 8), puis l'envoie à
   l'identifiant fixe de l'extension, par `chrome.runtime.sendMessage` :
   `{ type: 'fd:connect', v: 1, nonce, tokenHash }`. Aucun autre champ (pas d'e-mail).
6. L'extension vérifie (section 4), échange le code contre **sa propre session**, répond `{ ok: true }`.
7. La page dit « L'extension est connectée. Rouvrez-la pour capturer. » Le popup, rouvert, est connecté.

## 4. Ce que l'extension vérifie, dans cet ordre

Un seul échec et c'est un refus, avec une raison courte (`{ ok: false, error }`), sans rien ouvrir.

| | Vérification | Refus |
|---|---|---|
| 1 | `sender.origin` est **exactement** l'origine de l'app de la construction (`APP_URL`). Pas de repli sur `sender.url`, pas de comparaison par préfixe. | `origin` |
| 2 | Le message a exactement les champs `type`, `v`, `nonce`, `tokenHash`. Un champ en trop (un e-mail, par exemple) est un refus. | `schema` |
| 3 | Une demande est en attente dans `chrome.storage.session` (un nonce existe). | `no-request` |
| 4 | La demande a moins de **5 minutes**. Périmée, elle est retirée. | `expired` |
| 5 | Le nonce reçu est identique à celui gardé (comparaison à temps constant). Un mauvais nonce ne consomme pas la demande. | `nonce` |
| 6 | Le code a la forme attendue (lettres, chiffres, tirets ; jamais une adresse). | `token` |
| 7 | La demande est **effacée avant** l'échange du code : elle ne sert qu'une fois, même si l'échange échoue. | `no-request` au second essai |

Puis l'extension appelle `supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })`. La session obtenue
est rangée comme aujourd'hui (stockage de l'extension, `lib/supabase.ts`). Si le serveur refuse le code :
`refused`.

Un nouveau clic sur « Se connecter avec TutoClick » remplace la demande en attente : l'ancien nonce ne
vaut plus rien.

## 5. Ce qui ne doit jamais arriver

- Un jeton dans une adresse, un journal, la console ou le stockage local de la page. Le nonce, lui, peut
  être dans l'adresse : seul, il ne donne accès à rien.
- Un envoi automatique à l'ouverture de la page.
- Un message `fd:connect` accepté sans demande en attente (connexion non sollicitée).
- Un jeton de session (accès ou rafraîchissement) qui quitte l'app : seul le code à usage unique part.
- Un code créé pour un autre compte que celui de la personne connectée (section 8).

## 6. Menaces regardées

| Menace | Réponse |
|---|---|
| Un autre site envoie `fd:connect`. | Chrome ne laisse passer que l'origine de l'app (manifeste), et l'extension revérifie `sender.origin`. |
| Une autre extension se fait passer pour TutoClick. | L'app envoie à un identifiant fixe ; une autre extension ne peut pas avoir le même. |
| Connecter l'extension de la victime au compte de l'attaquant (pour récupérer ses captures). | Il faut un nonce que seule l'extension de la victime connaît, créé par un clic dans son popup, valable 5 minutes, une seule fois. |
| Rejouer un message intercepté. | Nonce à usage unique, effacé avant usage. |
| Lien piégé vers `/#/extension/connexion?n=…`. | Sans demande en attente côté extension, refus. Avec une demande en attente, le nonce du lien ne correspond pas. Et il faut toujours le clic sur « Autoriser ». |
| Faille de script dans l'app. | Elle donne déjà accès à la session de l'app ; ce parcours n'ajoute rien à ce risque. |

## 7. Voie retenue : un code à usage unique (voie B)

Voie écartée (A) : envoyer le jeton de rafraîchissement de l'app. Un jeton de rafraîchissement Supabase
appartient à une session : l'extension aurait **partagé** celle de l'app, les deux se seraient pris le jeton
tour à tour, et se déconnecter de l'une aurait déconnecté l'autre.

Voie retenue (B), décision du chef du 24/12 : au clic sur « Autoriser », une fonction Edge crée pour la
personne connectée un code de connexion à usage unique ; l'app l'envoie à l'extension, qui l'échange contre
**sa propre session**. Deux sessions indépendantes ; aucun jeton de session ne transite.

Conséquence côté extension : « Se déconnecter » ne ferme que la session de l'extension
(`signOut({ scope: 'local' })`, `lib/popupData.ts`). Avant, la déconnexion fermait toutes les sessions de la
personne, donc aussi celle de l'app.

## 8. Contrat pour le dev principal

### Fonction Edge (nom proposé : `extension-connect`)

- Exige le JWT de la personne (en-tête `Authorization`). Sans JWT valide : 401.
- **Ne lit aucun e-mail dans la requête.** L'adresse vient du JWT vérifié : la fonction ne peut créer un code
  que pour le compte de la personne connectée. Corps de requête vide (ou ignoré).
- Crée le code côté serveur avec `auth.admin.generateLink({ type: 'magiclink', email })` : **aucun e-mail
  n'est envoyé**. Elle ne rend que `{ token_hash }` (le champ `hashed_token` de la réponse), jamais le lien.
- Limite : 5 codes par heure et par personne (429 au-delà).
- Aucun code ni lien dans les journaux. La clé `service_role` ne quitte pas la fonction.
- Test attendu : une requête qui nomme un autre e-mail (dans le corps ou l'adresse) obtient quand même un
  code pour le compte du JWT, jamais pour l'autre.

### Page de l'app `/#/extension/connexion?n=<nonce>`

- Si la personne n'est pas connectée : connexion habituelle, puis retour sur cette page avec le même `n`.
- Affiche le compte connecté, « Autoriser » et « Annuler ». Rien n'est demandé au serveur ni envoyé avant
  le clic sur « Autoriser ».
- Au clic : appel de la fonction, puis
  `chrome.runtime.sendMessage(EXTENSION_ID, { type: 'fd:connect', v: 1, nonce, tokenHash })`.
- Le code n'est gardé nulle part (ni adresse, ni stockage, ni journal) ; `n` est retiré de l'adresse après
  l'envoi.
- Réponses de l'extension à dire en mots simples : `{ ok: true }` (connectée, « rouvrez l'extension »),
  `expired` ou `no-request` (« recommencez depuis l'extension »), autres refus (erreur générique),
  extension absente (`chrome.runtime` indisponible).

### Extension (fait)

- `lib/appConnect.ts` : nonce, adresse de la page, vérifications (pures, testées une à une).
- `lib/appConnectFlow.ts` : ouverture de la demande depuis le popup, réception dans `onExternal`.
- Popup : bouton « Se connecter avec TutoClick » en tête du formulaire de connexion, masqué tant que
  `WXT_APP_CONNECT` n'est pas à 1 au build (les constructions de test le montrent).
- Textes et place du bouton : à valider par la lead UX.

## 9. Tests

Extension, `e2e/connexion-app.e2e.cjs` (faux Supabase ; la page de l'app est jouée par le test) :

1. Le bouton ouvre la page de l'app avec un nonce de 256 bits ; aucun jeton dans l'adresse.
2. Refus d'une **mauvaise origine**, même avec le bon nonce (le canal n'existe pas pour elle).
3. Refus d'un **mauvais nonce**, d'un champ en trop, d'un code mal formé ; aucun échange avec le serveur.
4. Message valide : un seul échange (`verify`), le popup rouvert est connecté.
5. Refus du même message **rejoué**, et de tout message **sans demande en attente**.
6. Refus d'une demande **expirée** (plus de 5 minutes), qui est retirée.
7. La déconnexion ne ferme que la session de l'extension (`scope=local`).

Unitaires : `lib/appConnect.test.ts` (chaque refus de la section 4, origines voisines comprises).
`manifeste.cjs` et `permissions.e2e.cjs` : inchangés et verts.

Côté fonction (dev principal) : le test « pas de code pour un autre e-mail » de la section 8.
