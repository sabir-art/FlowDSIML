# Extension : « Se connecter avec TutoClick » (conception, à valider avant de coder)

Recette UX 0.4.3, constat EXT-043-01. Demande du chef d'orchestre du 24/12, avec ses exigences de sécurité.
Rien de ce document n'est codé. Il sert à la revue de sécurité, puis au dev principal pour la page de l'app.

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
5. Au clic, l'app envoie à l'identifiant fixe de l'extension, par `chrome.runtime.sendMessage` :
   `{ type: 'fd:connect', nonce, refreshToken }`.
6. L'extension vérifie (section 4), ouvre sa session, répond `{ ok: true }`.
7. La page dit « L'extension est connectée. Rouvrez-la pour capturer. » Le popup, rouvert, est connecté.

## 4. Ce que l'extension vérifie, dans cet ordre

Un seul échec et c'est un refus, avec une raison courte (`{ ok: false, error }`), sans rien ouvrir.

| | Vérification | Refus |
|---|---|---|
| 1 | `sender.origin` est **exactement** l'origine de l'app de la construction (`APP_URL`). Pas de repli sur `sender.url`, pas de comparaison par préfixe. | `origin` |
| 2 | Une demande est en attente dans `chrome.storage.session` (un nonce existe). | `no-request` |
| 3 | La demande a moins de **5 minutes**. | `expired` |
| 4 | Le nonce reçu est identique à celui gardé (comparaison à temps constant). | `nonce` |
| 5 | Le nonce est **effacé avant** d'utiliser le jeton : il ne sert qu'une fois, même si la suite échoue. | `no-request` au second essai |
| 6 | Le jeton a la forme attendue (chaîne courte, sans espace). | `token` |

Puis l'extension appelle `supabase.auth.refreshSession({ refresh_token })`. La session obtenue est rangée
comme aujourd'hui (stockage de l'extension, `lib/supabase.ts`).

Un nouveau clic sur « Se connecter avec TutoClick » remplace la demande en attente : l'ancien nonce ne
vaut plus rien.

## 5. Ce qui ne doit jamais arriver

- Un jeton dans une adresse, un journal, la console ou le stockage local de la page. Le nonce, lui, peut
  être dans l'adresse : seul, il ne donne accès à rien.
- Un envoi automatique à l'ouverture de la page.
- Un message `fd:connect` accepté sans demande en attente (connexion non sollicitée).
- Le jeton d'accès envoyé : seul le jeton de rafraîchissement part, et l'extension ouvre sa session avec.

## 6. Menaces regardées

| Menace | Réponse |
|---|---|
| Un autre site envoie `fd:connect`. | Chrome ne laisse passer que l'origine de l'app (manifeste), et l'extension revérifie `sender.origin`. |
| Une autre extension se fait passer pour TutoClick. | L'app envoie à un identifiant fixe ; une autre extension ne peut pas avoir le même. |
| Connecter l'extension de la victime au compte de l'attaquant (pour récupérer ses captures). | Il faut un nonce que seule l'extension de la victime connaît, créé par un clic dans son popup, valable 5 minutes, une seule fois. |
| Rejouer un message intercepté. | Nonce à usage unique, effacé avant usage. |
| Lien piégé vers `/#/extension/connexion?n=…`. | Sans demande en attente côté extension, refus. Avec une demande en attente, le nonce du lien ne correspond pas. Et il faut toujours le clic sur « Autoriser ». |
| Faille de script dans l'app. | Elle donne déjà accès à la session de l'app ; ce parcours n'ajoute rien à ce risque. |

## 7. Point à trancher avant de coder : une session partagée

L'exigence « on n'envoie que le jeton de rafraîchissement » a une conséquence à connaître. Un jeton de
rafraîchissement Supabase appartient à **une session**. En l'utilisant, l'extension ne crée pas une
session à elle : elle **partage celle de l'app**.

- Chaque rafraîchissement remplace le jeton. L'app et l'extension se le prendront tour à tour. Supabase
  tolère qu'on représente le jeton précédent (il rend alors le jeton courant), mais ce comportement est à
  **vérifier sur notre projet** (réglages de rotation et de détection de réutilisation) avant de s'engager.
  Si la détection est stricte, l'une des deux se retrouve déconnectée.
- Se déconnecter de l'extension déconnecte aussi l'app, et l'inverse.

Deux voies :

| | Voie | Pour | Contre |
|---|---|---|---|
| A | Jeton de rafraîchissement de l'app (l'exigence actuelle). | Rien à ajouter côté serveur. | Session partagée, comportement de rotation à vérifier, déconnexions liées. |
| B | **Code à usage unique** : au clic sur « Autoriser », une fonction Edge crée pour la personne connectée un code de connexion valable une minute ; l'app envoie ce code à l'extension, qui l'échange contre **sa propre session** (`verifyOtp`). | Deux sessions indépendantes ; aucun jeton de session ne transite ; le code ne sert qu'une fois. | Une fonction Edge à écrire et à tester (dev principal), avec la clé `service_role` qui ne quitte pas la fonction. |

Recommandation du dev extension : la voie B si le dev principal peut écrire la fonction ; sinon la voie A,
après un essai réel de la rotation sur le projet de préproduction. Le reste du document (nonce, origine,
clic, usage unique, 5 minutes) est identique dans les deux voies : seul le contenu du message change
(`refreshToken` ou `code`).

## 8. Répartition du travail

- **Extension** (`apps/extension`) : bouton du popup, nonce, vérifications, ouverture de session, textes.
  Code dans un fichier à part (`lib/appConnect.ts` pour les vérifications, pures et testées), branché dans
  `onExternal`.
- **App** (dev principal) : page `/#/extension/connexion`, avec le compte affiché, « Autoriser » et
  « Annuler », l'envoi du message, les trois états de fin (connectée, refusée, extension absente).
- **Lead UX** : textes et maquette du bouton du popup et de la page de l'app.

## 9. Tests prévus côté extension (e2e, faux Supabase)

1. Parcours complet : demande, « Autoriser », le popup rouvert est connecté.
2. Refus d'une **mauvaise origine** (page d'un autre site qui envoie le bon nonce).
3. Refus d'un **mauvais nonce**.
4. Refus d'un nonce **rejoué** (second envoi du même message).
5. Refus d'un nonce **expiré** (plus de 5 minutes).
6. Refus **sans demande en attente**.
7. Aucun jeton dans l'adresse de l'onglet ouvert, ni dans les journaux du service.
8. `manifeste.cjs` et `permissions.e2e.cjs` inchangés et verts.

Tests unitaires de `lib/appConnect.ts` : chaque ligne du tableau de la section 4.
