# Extension : « Se connecter avec TutoClick » — page de l'app et textes (24/12)

La conception technique est dans `docs/tech/extension-connexion-app.md` (branche `claude/dev-extension`), validée par le chef. Ce document fixe l'interface et les textes.

**Maquette à copier :** [`../propositions/extension-connexion-app/planche.png`](../propositions/extension-connexion-app/planche.png).

## Dans le popup de l'extension

- **Bouton principal** en tête du formulaire, en pleine largeur : « Se connecter avec TutoClick ». Dessous, le séparateur « ou avec votre e-mail », puis le formulaire actuel avec « Mot de passe oublié ? ».
- **En attente**, après le clic : la vue de connexion est remplacée par une roue et « **Autorisez la connexion** », avec la ligne « dans l’onglet TutoClick qui vient de s’ouvrir. » et le bouton « Annuler ».
  - La vue est en `aria-live="polite"`.
  - Après 5 minutes, le popup revient au formulaire avec le bandeau « La demande a expiré. Recommencez. ».
- **Réussite :** le popup passe au choix du mode, comme après une connexion par mot de passe.
- La ligne d'aide « Inscrit avec Google ? … » (EXT-043-01) est **retirée** une fois ce bouton en place, car le bouton règle ce cas.
- **Ton des bandeaux du popup (décision UX du 24/12).** Le rouge est réservé aux vraies erreurs : mauvais mot de passe, réseau, serveur.
  - **Demande expirée :** bandeau **Attention** (ambre, icône `triangle-alert`), comme l'état 6 de la page. Le texte reste « La demande a expiré. Recommencez. ». Le focus va sur « Se connecter avec TutoClick ».
  - **Session fermée ailleurs :** bandeau **Information** (neutre, icône `info`). Texte : « Votre session TutoClick a été fermée. Reconnectez-vous pour continuer. » (formule neutre, sans accord de genre). Le focus va sur le premier champ du formulaire.
  - Les deux bandeaux ont `role="status"` (lus sans couper la parole), pas `role="alert"`. Aucun ne se ferme seul : chacun disparaît à la prochaine tentative de connexion.

## La page de l'app `/extension/connexion`

C'est un **écran seul**, comme la connexion : pas de barre latérale ni d'en-tête de l'app, logo au-dessus, carte centrée de 420 px au plus. On n'y ajoute pas de navigation, pour que la personne reste sur la question.

### Gabarit des états d'échec

Une icône de 36 px sur fond doux, puis un titre de 18 px, une phrase en `text-muted`, et une action au plus. Les icônes sont des Lucide :

| Ton | Icône | Fond |
| --- | --- | --- |
| Information | `info` | `surface-sunken` |
| Attention | `triangle-alert` | `warning` doux |
| Erreur | `circle-alert` | `danger` doux |
| Réussite | `circle-check` | `success` doux |

Le titre reçoit le focus à l'affichage de chaque état (`tabindex=-1`). La zone est en `aria-live="polite"`.

### Les 12 états

| N° | État | Ton | Titre | Phrase | Action |
| --- | --- | --- | --- | --- | --- |
| 1 | Vérification de la demande | — | (squelette de la carte, aucun texte avant 300 ms) | Après 300 ms : roue et « Vérification de la demande… » | — |
| 2 | Question | — | Autoriser l’extension TutoClick à se connecter à votre compte ? | « L’extension pourra créer des démos dans vos espaces, en votre nom. » Puis le bloc du compte : avatar, **nom**, adresse. | « Autoriser » (primaire), « Annuler ». Dessous : « Ce n’est pas vous ? **Changer de compte** » |
| 3 | Connexion en cours | — | (titre de la question gardé) | — | « Autoriser » devient « Connexion… » (roue, `aria-busy`), « Annuler » disparaît |
| 4 | Réussite | Réussite | L’extension est connectée | « Rouvrez-la avec l’icône TutoClick, à droite de la barre d’adresse. Vous pouvez fermer cet onglet. » Ligne discrète : « Se déconnecter de TutoClick, ici ou dans l’extension, déconnecte les deux. » | — |
| 5 | Annulé | Information | Connexion annulée | « L’extension n’a pas été connectée. Vous pouvez fermer cet onglet. » | — |
| 6 | Expirée ou déjà utilisée | Attention | Cette demande a expiré | « Elle n’est valable que 5 minutes, une seule fois, et seule la plus récente compte. Recommencez depuis l’extension : « Se connecter avec TutoClick ». » (couvre aussi une demande remplacée par une plus récente) | — |
| 7 | Non valable | Erreur | Cette demande n’est pas valable | « Le lien est incomplet, ou ne vient pas de l’extension TutoClick. Recommencez depuis l’extension. » | — |
| 8 | Extension absente | Information | Extension introuvable dans ce navigateur | « Ouvrez cette page dans le navigateur où l’extension est installée, ou installez-la. » | « Installer l’extension » si le lien existe, sinon rien |
| 9 | Trop d'essais | Attention | Trop d’essais | « Par sécurité, 5 demandes par heure au plus. Réessayez dans une heure. » | — |
| 10 | Réseau ou serveur | Erreur | La connexion n’a pas abouti | « Problème de réseau ou de serveur. Vos données ne sont pas touchées. » | « Réessayer » (primaire) |
| 11 | Lien e-mail en attente | Attention | Un lien reçu par e-mail est en attente | « Pour votre sécurité, un seul lien peut être actif à la fois, et connecter l’extension annulerait celui de l’e-mail. Utilisez-le d’abord, ou réessayez dans une heure. » | « Réessayer » |
| 12 | Compte visiteur | Information | Ce compte sert seulement à consulter des démos | « L’extension demande un compte membre d’un espace. Connectez-vous avec ce compte-là. » | « Changer de compte » |

**Changer de compte :** déconnecte de l'app, ouvre la connexion de l'app, puis revient sur `/extension/connexion` avec la même demande, si elle est encore valable. Sinon, on arrive à l'état 6.

**Personne non connectée à l'app :** la connexion habituelle (Google, e-mail ou lien), puis le retour automatique sur la question (état 2).

## Recette

- Les 12 états à 1440 et 390 px, en clair et en sombre.
- Le focus est sur le titre à chaque état.
- « Changer de compte » revient sur la question avec l'autre compte.
- Après une réussite, le popup est sur le choix du mode sans rouvrir la connexion.
- Une déconnexion dans l'app déconnecte l'extension.
- Aucune adresse e-mail réelle dans les tests : `@example` seulement.

## Décisions du 24/12, à la construction

- **« Autoriser » :** 136 px au moins, pour que « Connexion… » et sa roue tiennent sans bouger.
- **Marges de la carte :** 24 px, sur la grille.
- **« Réessayer » :** il revient sur la question, et la personne reconfirme.
- **Focus :** il est posé sur le titre, sans anneau visible, car ce n'est pas un contrôle.
- **Hors banc :** le retour après Google ou un lien par e-mail va sur la page de vérifications à la main.
